import { describe, expect, test } from 'bun:test';
import {
  clampPlateDimensionMu,
  displayToMm,
  formatArea,
  formatLength,
  getPlateFrontZ,
  gridToWorldMm,
  luToMm,
  luToMu,
  mmToDisplay,
  mmToLu,
  mmToMu,
  muToLu,
  muToMm,
  snapWorldToMultiholeGrid,
  snapWorldToPegholeGrid,
} from './units';
import { LU_MM, MU_MM, PLATE_THICKNESS_MM } from './types';

describe('units and MU/LU math', () => {
  test('canonical MultiBuild MU and LU constants', () => {
    expect(MU_MM).toBe(25);
    expect(LU_MM).toBe(50);
    expect(muToMm(8)).toBe(200);
    expect(luToMm(2)).toBe(100);
    expect(luToMu(1.5)).toBe(3);
    expect(muToLu(6)).toBe(3);
    expect(mmToMu(200)).toBe(8);
    expect(mmToLu(150)).toBe(3);
  });

  test('mm/cm/in display conversions and formatting', () => {
    expect(mmToDisplay(254, 'in')).toBeCloseTo(10, 6);
    expect(displayToMm(10, 'in')).toBeCloseTo(254, 6);
    expect(mmToDisplay(125, 'cm')).toBeCloseTo(12.5, 6);
    expect(displayToMm(12.5, 'cm')).toBeCloseTo(125, 6);
    expect(formatLength(250, 'mm')).toBe('250 mm');
    expect(formatLength(250, 'cm')).toBe('25 cm');
    expect(formatLength(254, 'in')).toBe('10 in');
    expect(formatArea(10000, 'cm')).toBe('100.0 cm²');
  });

  test('plate front Z accounts for mount offset and 6.4 mm plate thickness', () => {
    expect(getPlateFrontZ(0)).toBeCloseTo(PLATE_THICKNESS_MM, 5);
    expect(getPlateFrontZ(6.25)).toBeCloseTo(12.65, 5);
    expect(getPlateFrontZ(12.5)).toBeCloseTo(18.9, 5);
  });

  test('dual hole grid snapping differentiates multihole vs +12.5 mm peghole', () => {
    const origin = { x: 10, y: 20 };
    const multi = snapWorldToMultiholeGrid(62, 71, origin);
    expect(multi).toEqual({ gx: 2, gy: 2 });
    expect(gridToWorldMm(multi.gx, multi.gy, origin)).toEqual({ x: 60, y: 70 });

    const peg = snapWorldToPegholeGrid(72, 83, origin);
    expect(peg).toEqual({ gx: 2.5, gy: 2.5 });
    expect(gridToWorldMm(peg.gx, peg.gy, origin)).toEqual({ x: 72.5, y: 82.5 });
  });

  test('clamps square plates to even MU (LU) multiples', () => {
    expect(clampPlateDimensionMu(7, 'octagon')).toBe(7);
    expect(clampPlateDimensionMu(7, 'square')).toBe(8);
    expect(clampPlateDimensionMu(1, 'square')).toBe(2);
    expect(clampPlateDimensionMu(20, 'octagon')).toBe(16);
  });
});
