import { getCatalogItem, getComponentAttachmentMode, isDrawerKind } from './catalog';
import { rectInsidePolygon } from './polygon';
import {
  MU_MM,
  type AABB3D,
  type CustomMeshAssetMeta,
  type PlacedComponent,
  type Plate,
  type ProjectDocument,
  type ReferenceObject,
  type ValidationIssue,
  type ValidationMap,
  type WallObstacle,
} from './types';
import { getPlateFrontZ, gridToWorldMm } from './units';

const COLLISION_EPS = 0.5; // 0.5 mm tolerance so flush-touching MultiBin shells don't false-positive

export interface ResolvedComponentSpatial {
  component: PlacedComponent;
  box: AABB3D;
  center: [number, number, number];
  size: [number, number, number];
  drawerSlideMm: number;
}

export function getPlateRectMm(
  plate: Plate,
  gridOrigin: { x: number; y: number }
): { x: number; y: number; width: number; height: number } {
  const origin = gridToWorldMm(plate.gx, plate.gy, gridOrigin);
  return {
    x: origin.x,
    y: origin.y,
    width: plate.widthMu * MU_MM,
    height: plate.heightMu * MU_MM,
  };
}

export function getReferenceObjectAABB(ref: ReferenceObject): AABB3D {
  return {
    minX: ref.xMm,
    maxX: ref.xMm + ref.widthMm,
    minY: ref.yMm,
    maxY: ref.yMm + ref.heightMm,
    minZ: ref.zMm,
    maxZ: ref.zMm + ref.depthMm,
  };
}

export function getComponentLocalSizeMm(
  comp: PlacedComponent,
  customAssets: CustomMeshAssetMeta[]
): [number, number, number] {
  if (comp.kind === 'custom-mesh') {
    const asset = customAssets.find((a) => a.id === comp.customAssetId);
    const [w, h, d] = asset?.boundsMm ?? [50, 50, 50];
    return comp.rotationDeg === 90 || comp.rotationDeg === 270 ? [h, w, d] : [w, h, d];
  }
  const def = getCatalogItem(comp.kind);
  const [w, h, d] = def ? def.computeDimensionsMm(comp.params) : [50, 50, 50];
  return comp.rotationDeg === 90 || comp.rotationDeg === 270 ? [h, w, d] : [w, h, d];
}

export function getDrawerUsableTravelMm(depthMm: number): number {
  return Math.max(10, depthMm * 0.9);
}

/**
 * Resolves exact 3D world-space AABBs and centers for every component (including
 * parent-child MultiBin composition, vertical shell stacking, and open drawer extension).
 */
export function resolveAllComponentSpatials(
  doc: Pick<ProjectDocument, 'components' | 'customAssets' | 'gridOriginMm' | 'mountConfig'>
): Record<string, ResolvedComponentSpatial> {
  const byId = new Map<string, PlacedComponent>(doc.components.map((c) => [c.id, c]));
  const cache: Record<string, ResolvedComponentSpatial> = {};
  const plateFrontZ = getPlateFrontZ(doc.mountConfig.offsetMm);

  const resolve = (comp: PlacedComponent, visiting: Set<string>): ResolvedComponentSpatial => {
    if (cache[comp.id]) return cache[comp.id];

    const [w, h, d] = getComponentLocalSizeMm(comp, doc.customAssets);
    const catalogDef = getCatalogItem(comp.kind);
    const parent = comp.parentId && !visiting.has(comp.parentId) ? byId.get(comp.parentId) : undefined;

    let minX: number;
    let minY: number;
    let minZ: number;
    let drawerSlideMm = 0;

    if (parent) {
      visiting.add(comp.id);
      const pSpatial = resolve(parent, visiting);
      visiting.delete(comp.id);
      const pb = pSpatial.box;
      const pCenterX = (pb.minX + pb.maxX) / 2;
      const slot = comp.childSlot ?? catalogDef?.childSlot ?? 'interior';

      if (slot === 'top') {
        minX = pCenterX - w / 2;
        minY = pb.maxY;
        minZ = pb.minZ;
      } else if (slot === 'front') {
        minX = pCenterX - w / 2;
        minY = Math.max(pb.minY + 4, pb.maxY - h - 4);
        minZ = pb.maxZ;
      } else {
        // 'interior' (inserts, drawers, dividers)
        minX = pCenterX - w / 2;
        minY = pb.minY + 3;
        const baseMinZ = pb.minZ + 3;
        if (isDrawerKind(comp.kind)) {
          const ratio = Math.max(0, Math.min(1, comp.openRatio ?? 0));
          drawerSlideMm = ratio * getDrawerUsableTravelMm(d);
        }
        minZ = baseMinZ + drawerSlideMm;
      }
    } else {
      const world = gridToWorldMm(comp.gx, comp.gy, doc.gridOriginMm);
      const customAsset =
        comp.kind === 'custom-mesh'
          ? doc.customAssets.find((a) => a.id === comp.customAssetId)
          : undefined;
      const attachMode = getComponentAttachmentMode(comp.kind, customAsset?.attachmentMode);

      if (attachMode === 'peghole') {
        // Peg-hole center sits at (world.x + 12.5, world.y + 12.5) = ((n + 1)*25, (m + 1)*25)
        const pegCenterX = world.x + MU_MM * 0.5;
        const pegCenterY = world.y + MU_MM * 0.5;
        minX = pegCenterX - w / 2;
        minY = pegCenterY - h / 2;
      } else {
        minX = world.x;
        minY = world.y;
      }

      if (customAsset) {
        minX += customAsset.anchorOffsetMm[0];
        minY += customAsset.anchorOffsetMm[1];
      }

      if (isDrawerKind(comp.kind)) {
        const ratio = Math.max(0, Math.min(1, comp.openRatio ?? 0));
        drawerSlideMm = ratio * getDrawerUsableTravelMm(d);
      }

      minZ = plateFrontZ + drawerSlideMm;
    }

    const box: AABB3D = {
      minX,
      minY,
      minZ,
      maxX: minX + w,
      maxY: minY + h,
      maxZ: minZ + d,
    };

    const resolved: ResolvedComponentSpatial = {
      component: comp,
      box,
      center: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2],
      size: [w, h, d],
      drawerSlideMm,
    };
    cache[comp.id] = resolved;
    return resolved;
  };

  for (const c of doc.components) {
    resolve(c, new Set());
  }

  return cache;
}

function rectsOverlap2D(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  eps = 0.01
): boolean {
  return (
    a.x < b.x + b.width - eps &&
    a.x + a.width > b.x + eps &&
    a.y < b.y + b.height - eps &&
    a.y + a.height > b.y + eps
  );
}

export function aabbIntersects3D(a: AABB3D, b: AABB3D, eps = COLLISION_EPS): boolean {
  return (
    a.minX < b.maxX - eps &&
    a.maxX > b.minX + eps &&
    a.minY < b.maxY - eps &&
    a.maxY > b.minY + eps &&
    a.minZ < b.maxZ - eps &&
    a.maxZ > b.minZ + eps
  );
}

function isAncestor(
  potentialAncestorId: string,
  nodeId: string,
  byId: Map<string, PlacedComponent>
): boolean {
  let curr = byId.get(nodeId);
  const seen = new Set<string>();
  while (curr?.parentId && !seen.has(curr.id)) {
    seen.add(curr.id);
    if (curr.parentId === potentialAncestorId) return true;
    curr = byId.get(curr.parentId);
  }
  return false;
}

function pointCoveredByPlates(
  xMm: number,
  yMm: number,
  plateRects: { x: number; y: number; width: number; height: number }[]
): boolean {
  const tol = 0.5;
  for (const r of plateRects) {
    if (
      xMm >= r.x - tol &&
      xMm <= r.x + r.width + tol &&
      yMm >= r.y - tol &&
      yMm <= r.y + r.height + tol
    ) {
      return true;
    }
  }
  return false;
}

function checkComponentPlateSupport(
  spatial: ResolvedComponentSpatial,
  plateRects: { x: number; y: number; width: number; height: number }[]
): boolean {
  if (plateRects.length === 0) return false;
  const { box } = spatial;
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;

  // Sample mounting points across the component's back footprint
  const samplesX = Math.max(1, Math.min(4, Math.round(w / MU_MM)));
  const samplesY = Math.max(1, Math.min(4, Math.round(h / MU_MM)));
  const insetX = Math.min(6, w * 0.25);
  const insetY = Math.min(6, h * 0.25);

  for (let ix = 0; ix < samplesX; ix++) {
    const tx = samplesX === 1 ? 0.5 : ix / (samplesX - 1);
    const px = box.minX + insetX + tx * Math.max(0, w - insetX * 2);
    for (let iy = 0; iy < samplesY; iy++) {
      const ty = samplesY === 1 ? 0.5 : iy / (samplesY - 1);
      const py = box.minY + insetY + ty * Math.max(0, h - insetY * 2);
      if (!pointCoveredByPlates(px, py, plateRects)) {
        return false;
      }
    }
  }
  return true;
}

function addIssue(map: ValidationMap, issue: ValidationIssue): void {
  if (!map[issue.entityId]) map[issue.entityId] = [];
  map[issue.entityId].push(issue);
}

/**
 * Runs complete spatial validation across plates, wall polygon, obstacles, printer bed,
 * placed components (including open drawer extensions), and 3D reference furniture.
 */
export function validateProject(doc: ProjectDocument): ValidationMap {
  const map: ValidationMap = {};
  const plateRects = doc.plates.map((p) => ({
    plate: p,
    rect: getPlateRectMm(p, doc.gridOriginMm),
  }));

  // 1. Plate checks
  for (let i = 0; i < plateRects.length; i++) {
    const { plate: p, rect } = plateRects[i];

    // 1a. Printer bed fit (allow 90-degree rotation on print bed)
    const bedW = doc.printerBedMm.widthMm;
    const bedH = doc.printerBedMm.heightMm;
    const fitsBed =
      (rect.width <= bedW + 0.01 && rect.height <= bedH + 0.01) ||
      (rect.width <= bedH + 0.01 && rect.height <= bedW + 0.01);
    if (!fitsBed) {
      addIssue(map, {
        id: `${p.id}:printer-bed`,
        entityId: p.id,
        entityType: 'plate',
        code: 'plate-printer-bed',
        severity: 'warning',
        message: `Plate (${rect.width}×${rect.height} mm) exceeds ${doc.printerBedMm.label} (${bedW}×${bedH} mm).`,
      });
    }

    // 1b. Wall polygon boundary containment
    if (!rectInsidePolygon(rect, doc.wallPolygon)) {
      addIssue(map, {
        id: `${p.id}:out-of-bounds`,
        entityId: p.id,
        entityType: 'plate',
        code: 'plate-out-of-bounds',
        severity: 'error',
        message: 'Plate extends outside the wall boundary.',
      });
    }

    // 1c. Keep-out obstacle intersections
    for (const obs of doc.obstacles) {
      const obsRect = {
        x: obs.xMm,
        y: obs.yMm,
        width: obs.widthMm,
        height: obs.heightMm,
      };
      if (rectsOverlap2D(rect, obsRect)) {
        addIssue(map, {
          id: `${p.id}:obstacle:${obs.id}`,
          entityId: p.id,
          entityType: 'plate',
          code: 'plate-obstacle',
          severity: 'error',
          message: `Plate overlaps keep-out obstacle "${obs.label}".`,
          relatedIds: [obs.id],
        });
      }
    }

    // 1d. Plate-vs-plate MU overlap
    for (let j = i + 1; j < plateRects.length; j++) {
      const { plate: q, rect: qRect } = plateRects[j];
      if (rectsOverlap2D(rect, qRect)) {
        addIssue(map, {
          id: `${p.id}:overlap:${q.id}`,
          entityId: p.id,
          entityType: 'plate',
          code: 'plate-overlap',
          severity: 'error',
          message: 'Plate overlaps another MultiBoard plate.',
          relatedIds: [q.id],
        });
        addIssue(map, {
          id: `${q.id}:overlap:${p.id}`,
          entityId: q.id,
          entityType: 'plate',
          code: 'plate-overlap',
          severity: 'error',
          message: 'Plate overlaps another MultiBoard plate.',
          relatedIds: [p.id],
        });
      }
    }
  }

  // 2. Component checks
  const spatials = resolveAllComponentSpatials(doc);
  const compById = new Map<string, PlacedComponent>(doc.components.map((c) => [c.id, c]));
  const rawPlateRects = plateRects.map((pr) => pr.rect);

  for (let i = 0; i < doc.components.length; i++) {
    const c = doc.components[i];
    const sp = spatials[c.id];
    if (!sp) continue;

    // 2a. Underlying plate support (board-mounted components only)
    if (!c.parentId) {
      if (!checkComponentPlateSupport(sp, rawPlateRects)) {
        addIssue(map, {
          id: `${c.id}:unsupported`,
          entityId: c.id,
          entityType: 'component',
          code: 'component-unsupported',
          severity: 'warning',
          message: 'Component mounting footprint is not fully supported by MultiBoard plates.',
        });
      }
    }

    // 2b. Obstacle overhang check
    const compRect2D = {
      x: sp.box.minX,
      y: sp.box.minY,
      width: sp.box.maxX - sp.box.minX,
      height: sp.box.maxY - sp.box.minY,
    };
    for (const obs of doc.obstacles as WallObstacle[]) {
      const obsRect = {
        x: obs.xMm,
        y: obs.yMm,
        width: obs.widthMm,
        height: obs.heightMm,
      };
      if (rectsOverlap2D(compRect2D, obsRect, COLLISION_EPS)) {
        addIssue(map, {
          id: `${c.id}:obstacle:${obs.id}`,
          entityId: c.id,
          entityType: 'component',
          code: 'component-obstacle',
          severity: 'warning',
          message: `Component overhangs keep-out obstacle "${obs.label}".`,
          relatedIds: [obs.id],
        });
      }
    }

    // 2c. 3D Reference furniture collisions (desk, monitor, workbench)
    const isOpenDrawer = isDrawerKind(c.kind) && (c.openRatio ?? 0) > 0.001;
    for (const ref of doc.referenceObjects) {
      const refBox = getReferenceObjectAABB(ref);
      if (aabbIntersects3D(sp.box, refBox)) {
        addIssue(map, {
          id: `${c.id}:ref:${ref.id}`,
          entityId: c.id,
          entityType: 'component',
          code: isOpenDrawer ? 'drawer-collision' : 'component-reference-collision',
          severity: 'error',
          message: isOpenDrawer
            ? `Open drawer (${Math.round((c.openRatio ?? 0) * 100)}%) collides with "${ref.label}".`
            : `Component collides in 3D space with "${ref.label}".`,
          relatedIds: [ref.id],
        });
      }
    }

    // 2d. Component-vs-component 3D AABB collisions (skipping parent-child lineage)
    for (let j = i + 1; j < doc.components.length; j++) {
      const other = doc.components[j];
      const otherSp = spatials[other.id];
      if (!otherSp) continue;

      if (isAncestor(c.id, other.id, compById) || isAncestor(other.id, c.id, compById)) {
        continue;
      }

      if (aabbIntersects3D(sp.box, otherSp.box)) {
        const otherOpenDrawer = isDrawerKind(other.kind) && (other.openRatio ?? 0) > 0.001;
        const drawerInvolved = isOpenDrawer || otherOpenDrawer;
        const code = drawerInvolved ? 'drawer-collision' : 'component-collision';
        const msg = drawerInvolved
          ? 'Open drawer collides with another component.'
          : 'Component collides with another placed component in 3D space.';

        addIssue(map, {
          id: `${c.id}:collision:${other.id}`,
          entityId: c.id,
          entityType: 'component',
          code,
          severity: 'error',
          message: msg,
          relatedIds: [other.id],
        });
        addIssue(map, {
          id: `${other.id}:collision:${c.id}`,
          entityId: other.id,
          entityType: 'component',
          code,
          severity: 'error',
          message: msg,
          relatedIds: [c.id],
        });
      }
    }
  }

  return map;
}

export function getAllValidationIssues(map: ValidationMap): ValidationIssue[] {
  return Object.values(map).flat();
}
