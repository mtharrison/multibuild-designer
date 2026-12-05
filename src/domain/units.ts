import { LU_MM, MU_MM, PLATE_THICKNESS_MM, type DisplayUnit, type MountOffsetMm, type Point2D } from './types';

export const UNIT_TO_MM: Record<DisplayUnit, number> = {
  mm: 1,
  cm: 10,
  in: 25.4,
};

export function mmToDisplay(mm: number, unit: DisplayUnit): number {
  return mm / UNIT_TO_MM[unit];
}

export function displayToMm(value: number, unit: DisplayUnit): number {
  return value * UNIT_TO_MM[unit];
}

export function formatLength(mm: number, unit: DisplayUnit, decimals?: number): string {
  const val = mmToDisplay(mm, unit);
  const precision = decimals ?? (unit === 'mm' ? 1 : 2);
  const rounded = Number(val.toFixed(precision));
  return `${rounded} ${unit}`;
}

export function formatArea(mmSq: number, unit: DisplayUnit): string {
  const factor = UNIT_TO_MM[unit];
  const converted = mmSq / (factor * factor);
  const unitLabel = unit === 'mm' ? 'mm²' : unit === 'cm' ? 'cm²' : 'in²';
  return `${converted.toFixed(unit === 'mm' ? 0 : 1)} ${unitLabel}`;
}

export function muToMm(mu: number): number {
  return mu * MU_MM;
}

export function luToMm(lu: number): number {
  return lu * LU_MM;
}

export function mmToMu(mm: number): number {
  return mm / MU_MM;
}

export function mmToLu(mm: number): number {
  return mm / LU_MM;
}

export function luToMu(lu: number): number {
  return lu * 2;
}

export function muToLu(mu: number): number {
  return mu / 2;
}

export function getPlateFrontZ(mountOffsetMm: MountOffsetMm): number {
  return mountOffsetMm + PLATE_THICKNESS_MM;
}

/**
 * Snap world (xMm, yMm) to integer MU grid coordinates for multihole attachments and plates.
 */
export function snapWorldToMultiholeGrid(
  xMm: number,
  yMm: number,
  gridOrigin: Point2D
): { gx: number; gy: number } {
  const gx = Math.round((xMm - gridOrigin.x) / MU_MM);
  const gy = Math.round((yMm - gridOrigin.y) / MU_MM);
  return { gx, gy };
}

/**
 * Snap world (xMm, yMm) to +12.5 mm (+0.5 MU) offset small peg-hole coordinates.
 * Returns half-integer MU coordinates (n + 0.5) so a 1-MU-centered peg lands directly
 * on the interstitial small peg hole between four large Multiholes.
 */
export function snapWorldToPegholeGrid(
  xMm: number,
  yMm: number,
  gridOrigin: Point2D
): { gx: number; gy: number } {
  const gx = Math.round((xMm - gridOrigin.x) / MU_MM - 0.5) + 0.5;
  const gy = Math.round((yMm - gridOrigin.y) / MU_MM - 0.5) + 0.5;
  return { gx, gy };
}

/**
 * Convert MU grid coordinates (gx, gy) to world millimeter position.
 */
export function gridToWorldMm(gx: number, gy: number, gridOrigin: Point2D): Point2D {
  return {
    x: gridOrigin.x + gx * MU_MM,
    y: gridOrigin.y + gy * MU_MM,
  };
}

export function clampPlateDimensionMu(mu: number, style: 'octagon' | 'square'): number {
  const clamped = Math.max(1, Math.min(16, Math.round(mu)));
  if (style === 'square') {
    const even = Math.max(2, Math.min(16, Math.round(clamped / 2) * 2));
    return even;
  }
  return clamped;
}
