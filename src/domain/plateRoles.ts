import type { EffectivePlateRole, Plate } from './types';

export type MountJunctionKind = 'single' | 'dual' | 'quad';

export interface MountJunction {
  key: string;
  gx: number;
  gy: number;
  kind: MountJunctionKind;
  plateIds: string[];
}

export interface MountJunctionSummary {
  single: number;
  dual: number;
  quad: number;
  junctions: MountJunction[];
}

export const PLATE_ROLE_LABELS: Record<EffectivePlateRole, string> = {
  center: 'Center',
  'top-edge': 'Top Edge',
  'right-edge': 'Right Edge',
  'bottom-edge': 'Bottom Edge',
  'left-edge': 'Left Edge',
  'top-left-corner': 'Top-Left Corner',
  'top-right-corner': 'Top-Right Corner',
  'bottom-left-corner': 'Bottom-Left Corner',
  'bottom-right-corner': 'Bottom-Right Corner',
};

function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(a1, b1) > Math.max(a0, b0);
}

/**
 * Infers each plate's effective interfitted role from 4-neighbor adjacency when `plate.role === 'auto'`.
 * Honors manual role overrides and assigns `'center'` to regular plates set to `'auto'`.
 */
export function computeEffectivePlateRoles(plates: Plate[]): Record<string, EffectivePlateRole> {
  const result: Record<string, EffectivePlateRole> = {};

  for (const p of plates) {
    if (p.role !== 'auto') {
      result[p.id] = p.role;
      continue;
    }
    if (p.outerShape === 'regular') {
      result[p.id] = 'center';
      continue;
    }

    const pLeft = p.gx;
    const pRight = p.gx + p.widthMu;
    const pBottom = p.gy;
    const pTop = p.gy + p.heightMu;

    let hasTop = false;
    let hasBottom = false;
    let hasLeft = false;
    let hasRight = false;

    for (const q of plates) {
      if (q.id === p.id) continue;
      const qLeft = q.gx;
      const qRight = q.gx + q.widthMu;
      const qBottom = q.gy;
      const qTop = q.gy + q.heightMu;

      if (qBottom === pTop && rangesOverlap(pLeft, pRight, qLeft, qRight)) {
        hasTop = true;
      }
      if (qTop === pBottom && rangesOverlap(pLeft, pRight, qLeft, qRight)) {
        hasBottom = true;
      }
      if (qLeft === pRight && rangesOverlap(pBottom, pTop, qBottom, qTop)) {
        hasRight = true;
      }
      if (qRight === pLeft && rangesOverlap(pBottom, pTop, qBottom, qTop)) {
        hasLeft = true;
      }
    }

    const neighborCount = Number(hasTop) + Number(hasBottom) + Number(hasLeft) + Number(hasRight);

    if (neighborCount === 0 || neighborCount === 4) {
      result[p.id] = 'center';
    } else if (neighborCount === 3) {
      if (!hasTop) result[p.id] = 'top-edge';
      else if (!hasRight) result[p.id] = 'right-edge';
      else if (!hasBottom) result[p.id] = 'bottom-edge';
      else result[p.id] = 'left-edge';
    } else if (neighborCount === 2) {
      if (hasBottom && hasRight) result[p.id] = 'top-left-corner';
      else if (hasBottom && hasLeft) result[p.id] = 'top-right-corner';
      else if (hasTop && hasRight) result[p.id] = 'bottom-left-corner';
      else if (hasTop && hasLeft) result[p.id] = 'bottom-right-corner';
      else result[p.id] = 'center'; // Strip middle (top+bottom or left+right)
    } else {
      // Single neighbor (end of a row, column, or L-arm)
      if (hasRight) result[p.id] = 'left-edge';
      else if (hasLeft) result[p.id] = 'right-edge';
      else if (hasBottom) result[p.id] = 'top-edge';
      else result[p.id] = 'bottom-edge';
    }
  }

  return result;
}

function pointOnPlatePerimeter(gx: number, gy: number, plate: Plate): boolean {
  const x0 = plate.gx;
  const x1 = plate.gx + plate.widthMu;
  const y0 = plate.gy;
  const y1 = plate.gy + plate.heightMu;
  const onXEdge = (gx === x0 || gx === x1) && gy >= y0 && gy <= y1;
  const onYEdge = (gy === y0 || gy === y1) && gx >= x0 && gx <= x1;
  return onXEdge || onYEdge;
}

/**
 * Computes all unique wall-mount corner junctions across placed plates and classifies each
 * as Single (1 plate), Dual (2 plates), or Quad (3+ plates).
 */
export function computePlateMountJunctions(plates: Plate[]): MountJunctionSummary {
  const coordMap = new Map<string, { gx: number; gy: number }>();

  for (const p of plates) {
    const corners: [number, number][] = [
      [p.gx, p.gy],
      [p.gx + p.widthMu, p.gy],
      [p.gx, p.gy + p.heightMu],
      [p.gx + p.widthMu, p.gy + p.heightMu],
    ];
    for (const [gx, gy] of corners) {
      const key = `${gx},${gy}`;
      if (!coordMap.has(key)) {
        coordMap.set(key, { gx, gy });
      }
    }
  }

  const junctions: MountJunction[] = [];
  let single = 0;
  let dual = 0;
  let quad = 0;

  for (const [key, { gx, gy }] of coordMap.entries()) {
    const touchingIds: string[] = [];
    for (const p of plates) {
      if (pointOnPlatePerimeter(gx, gy, p)) {
        touchingIds.push(p.id);
      }
    }
    if (touchingIds.length === 0) continue;

    let kind: MountJunctionKind;
    if (touchingIds.length === 1) {
      kind = 'single';
      single++;
    } else if (touchingIds.length === 2) {
      kind = 'dual';
      dual++;
    } else {
      kind = 'quad';
      quad++;
    }

    junctions.push({
      key,
      gx,
      gy,
      kind,
      plateIds: touchingIds,
    });
  }

  return { single, dual, quad, junctions };
}
