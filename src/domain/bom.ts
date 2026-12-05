import { getCatalogItem } from './catalog';
import { getFilamentName } from './filamentPalette';
import {
  computeEffectivePlateRoles,
  computePlateMountJunctions,
  PLATE_ROLE_LABELS,
} from './plateRoles';
import {
  MU_MM,
  type BomLineItem,
  type BuildStatus,
  type HardwareKind,
  type MountType,
  type ProjectDocument,
  type TileConnectionType,
} from './types';
import { resolveAllComponentSpatials } from './validation';

export interface BomFilterOptions {
  statusFilter?: 'all' | BuildStatus;
  layerIds?: string[] | null;
}

const MOUNT_TYPE_LABELS: Record<MountType, string> = {
  'screw-on': 'Screw-on',
  'command-strip': 'Adhesive Command Strip',
  'vhb-tape': 'VHB Tape',
  cleat: 'Cleat',
  'free-standing': 'Free Standing',
};

const TILE_CONNECTION_LABELS: Record<TileConnectionType, string> = {
  'mounting-pillar': 'Mounting Pillar',
  'ds-snaps': 'DS Snaps',
  'regular-snaps': 'Regular Snaps',
  'bolt-locked': 'Bolt-Locked',
};

const HARDWARE_LABELS: Record<Exclude<HardwareKind, 'none'>, { name: string; detail: string }> = {
  'fix-point': {
    name: 'Fix Point / Mounting Snap',
    detail: '25 mm Multihole Fix Point connector',
  },
  'weight-bearing-snap': {
    name: 'Weight-Bearing Snap',
    detail: '25 mm Multihole load-bearing snap',
  },
  'bolt-lock': {
    name: 'Bolt-Lock Insert',
    detail: '25 mm Multihole threaded bolt-lock mount',
  },
  'peg-click': {
    name: 'Peg Click Connector',
    detail: '+12.5 mm small peg-hole clip',
  },
};

function emptyStatuses(): Record<BuildStatus, number> {
  return { planned: 0, printed: 0, mounted: 0 };
}

function formatOffsetLabel(offsetMm: number): string {
  return offsetMm === 0 ? 'Flush (0 mm)' : `${offsetMm} mm Offset`;
}

/**
 * Generates the live, filterable Bill of Materials for a project document, including
 * grouped plates with inferred interfitted roles, inferred wall-mounting hardware,
 * inferred component snaps/Fix Points & Bin-to-Bin Clicking Rails, procedural parts,
 * and custom imported STL/3MF parts.
 */
export function generateBom(
  doc: ProjectDocument,
  options: BomFilterOptions = {}
): BomLineItem[] {
  const { statusFilter = 'all', layerIds = null } = options;
  const layerSet = layerIds && layerIds.length > 0 ? new Set(layerIds) : null;

  const matchesFilter = (layerId: string, status: BuildStatus): boolean => {
    if (layerSet && !layerSet.has(layerId)) return false;
    if (statusFilter !== 'all' && status !== statusFilter) return false;
    return true;
  };

  // Compute effective plate roles across the entire wall so filtering preserves true edge/corner roles
  const allRoles = computeEffectivePlateRoles(doc.plates);
  const filteredPlates = doc.plates.filter((p) => matchesFilter(p.layerId, p.buildStatus));
  const filteredComponents = doc.components.filter((c) => matchesFilter(c.layerId, c.buildStatus));

  const items: BomLineItem[] = [];

  // 1. Plates grouped by (style, outerShape, effectiveRole, widthMu, heightMu, colorHex)
  const plateGroups = new Map<string, BomLineItem>();
  for (const p of filteredPlates) {
    const role = allRoles[p.id] ?? 'center';
    const colorKey = p.colorHex.toLowerCase();
    const key = `plate:${p.style}:${p.outerShape}:${role}:${p.widthMu}x${p.heightMu}:${colorKey}`;
    const existing = plateGroups.get(key);
    if (existing) {
      existing.quantity++;
      existing.entityIds.push(p.id);
      existing.statuses[p.buildStatus]++;
    } else {
      const styleLabel = p.style === 'octagon' ? 'Octagon Plate' : 'Square Plate';
      const shapeDetail =
        p.outerShape === 'interfitted'
          ? `Interfitted · ${PLATE_ROLE_LABELS[role]}`
          : 'Regular';
      const dimDetail = `${p.widthMu * MU_MM}×${p.heightMu * MU_MM} mm`;
      const statuses = emptyStatuses();
      statuses[p.buildStatus] = 1;
      plateGroups.set(key, {
        key,
        category: 'plate',
        name: `${styleLabel} ${p.widthMu}×${p.heightMu} MU`,
        detail: `${shapeDetail} (${dimDetail})`,
        colorHex: p.colorHex,
        colorName: getFilamentName(p.colorHex),
        quantity: 1,
        entityIds: [p.id],
        statuses,
      });
    }
  }
  items.push(...plateGroups.values());

  // 2. Inferred wall-mounting hardware (Single / Dual / Quad junctions)
  if (filteredPlates.length > 0) {
    const mounts = computePlateMountJunctions(filteredPlates);
    const offsetLabel = formatOffsetLabel(doc.mountConfig.offsetMm);
    const mountDetail = `${offsetLabel} · ${MOUNT_TYPE_LABELS[doc.mountConfig.mountType]} · ${TILE_CONNECTION_LABELS[doc.mountConfig.tileConnection]}`;

    const addMountLine = (kind: 'single' | 'dual' | 'quad', count: number, label: string) => {
      if (count <= 0) return;
      const statuses = emptyStatuses();
      if (statusFilter !== 'all') {
        statuses[statusFilter] = count;
      } else {
        statuses.planned = count;
      }
      items.push({
        key: `wall-mount:${kind}:${doc.mountConfig.offsetMm}:${doc.mountConfig.mountType}:${doc.mountConfig.tileConnection}`,
        category: 'wall-mount',
        name: `${label} Wall Mount (${offsetLabel})`,
        detail: mountDetail,
        colorHex: null,
        colorName: 'Inferred Hardware',
        quantity: count,
        entityIds: [],
        statuses,
      });
    };

    addMountLine('single', mounts.single, 'Single');
    addMountLine('dual', mounts.dual, 'Dual');
    addMountLine('quad', mounts.quad, 'Quad');
  }

  // 3. Inferred component attachment hardware (Fix Points, Weight-Bearing Snaps, Bolt-Locks, Peg Clicks)
  const hardwareTotals = new Map<Exclude<HardwareKind, 'none'>, number>();
  for (const comp of filteredComponents) {
    if (comp.parentId || comp.kind === 'custom-mesh') continue;
    const def = getCatalogItem(comp.kind);
    if (!def || def.hardwareKind === 'none') continue;
    const qty = def.hardwareCount(comp.params);
    if (qty > 0) {
      hardwareTotals.set(def.hardwareKind, (hardwareTotals.get(def.hardwareKind) ?? 0) + qty);
    }
  }

  for (const [hwKind, qty] of hardwareTotals.entries()) {
    const meta = HARDWARE_LABELS[hwKind];
    const statuses = emptyStatuses();
    statuses[statusFilter !== 'all' ? statusFilter : 'planned'] = qty;
    items.push({
      key: `hardware:${hwKind}`,
      category: 'hardware',
      name: meta.name,
      detail: meta.detail,
      colorHex: null,
      colorName: 'Inferred Hardware',
      quantity: qty,
      entityIds: [],
      statuses,
    });
  }

  // 4. Inferred Bin-to-Bin Clicking Rails between adjoining MultiBin shells
  const shells = filteredComponents.filter(
    (c) =>
      (c.kind === 'multibin-shell' || c.kind === 'multibin-extension') &&
      c.params.shellWallStyle !== 'simple'
  );
  if (shells.length >= 2) {
    const spatials = resolveAllComponentSpatials(doc);
    let clickingRailCount = 0;
    for (let i = 0; i < shells.length; i++) {
      const a = spatials[shells[i].id];
      if (!a) continue;
      for (let j = i + 1; j < shells.length; j++) {
        const b = spatials[shells[j].id];
        if (!b) continue;
        const touchX =
          Math.abs(a.box.maxX - b.box.minX) <= 1.5 ||
          Math.abs(b.box.maxX - a.box.minX) <= 1.5;
        const overlapY =
          Math.min(a.box.maxY, b.box.maxY) - Math.max(a.box.minY, b.box.minY) > 5;
        const alignedZ = Math.abs(a.box.minZ - b.box.minZ) <= 5;
        if (touchX && overlapY && alignedZ) {
          clickingRailCount++;
        }
      }
    }
    if (clickingRailCount > 0) {
      const statuses = emptyStatuses();
      statuses[statusFilter !== 'all' ? statusFilter : 'planned'] = clickingRailCount;
      items.push({
        key: 'hardware:bin-to-bin-clicking-rail',
        category: 'hardware',
        name: 'Bin-to-Bin Clicking Rail',
        detail: 'Connects adjoining MultiBin Shell side rails',
        colorHex: null,
        colorName: 'Inferred Hardware',
        quantity: clickingRailCount,
        entityIds: [],
        statuses,
      });
    }
  }

  // 5. Procedural components (including MultiBin children) & Custom imported parts
  const compGroups = new Map<string, BomLineItem>();
  const customGroups = new Map<string, BomLineItem>();

  for (const comp of filteredComponents) {
    const colorKey = comp.colorHex.toLowerCase();
    if (comp.kind === 'custom-mesh') {
      const asset = doc.customAssets.find((a) => a.id === comp.customAssetId);
      const assetName = asset?.name ?? comp.label ?? 'Custom Mesh';
      const dimDetail = asset
        ? `${Math.round(asset.boundsMm[0])}×${Math.round(asset.boundsMm[1])}×${Math.round(asset.boundsMm[2])} mm (${asset.format.toUpperCase()})`
        : 'Custom Imported Mesh';
      const key = `custom:${comp.customAssetId ?? 'unknown'}:${colorKey}`;
      const existing = customGroups.get(key);
      if (existing) {
        existing.quantity++;
        existing.entityIds.push(comp.id);
        existing.statuses[comp.buildStatus]++;
      } else {
        const statuses = emptyStatuses();
        statuses[comp.buildStatus] = 1;
        customGroups.set(key, {
          key,
          category: 'custom',
          name: assetName,
          detail: dimDetail,
          colorHex: comp.colorHex,
          colorName: getFilamentName(comp.colorHex),
          quantity: 1,
          entityIds: [comp.id],
          statuses,
        });
      }
    } else {
      const def = getCatalogItem(comp.kind);
      const partName = def?.name ?? comp.kind;
      const summary = def ? def.formatParamSummary(comp.params) : '';
      const key = `component:${comp.kind}:${summary}:${colorKey}`;
      const existing = compGroups.get(key);
      if (existing) {
        existing.quantity++;
        existing.entityIds.push(comp.id);
        existing.statuses[comp.buildStatus]++;
      } else {
        const statuses = emptyStatuses();
        statuses[comp.buildStatus] = 1;
        compGroups.set(key, {
          key,
          category: 'component',
          name: partName,
          detail: summary,
          colorHex: comp.colorHex,
          colorName: getFilamentName(comp.colorHex),
          quantity: 1,
          entityIds: [comp.id],
          statuses,
        });
      }
    }
  }

  items.push(...compGroups.values(), ...customGroups.values());
  return items;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportBomToCsv(items: BomLineItem[]): string {
  const header = ['Category', 'Item', 'Details', 'Color', 'Hex', 'Quantity', 'Planned', 'Printed', 'Mounted'];
  const rows = items.map((item) => [
    item.category,
    item.name,
    item.detail,
    item.colorName ?? '',
    item.colorHex ?? '',
    item.quantity,
    item.statuses.planned,
    item.statuses.printed,
    item.statuses.mounted,
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function exportBomToMarkdown(items: BomLineItem[], projectName = 'MultiBuild Wall'): string {
  const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
  const lines: string[] = [
    `# ${projectName} — Bill of Materials`,
    '',
    `Total line items: **${items.length}** | Total pieces: **${totalQty}**`,
    '',
    '| Category | Item | Details | Filament / Type | Qty | Status (P/Pr/M) |',
    '| --- | --- | --- | --- | ---: | --- |',
  ];

  for (const item of items) {
    const colorCol = item.colorHex
      ? `${item.colorName ?? ''} (${item.colorHex})`
      : item.colorName ?? '—';
    const statusCol = `${item.statuses.planned}/${item.statuses.printed}/${item.statuses.mounted}`;
    lines.push(
      `| ${item.category} | ${item.name} | ${item.detail} | ${colorCol} | ${item.quantity} | ${statusCol} |`
    );
  }

  return lines.join('\n');
}
