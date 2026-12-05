import { describe, expect, test } from 'bun:test';
import { MULTIBUILD_CATALOG } from '../domain/catalog';
import { getProceduralPartGeometry } from './partGeometry';

describe('procedural MultiBuild component geometry builders', () => {
  test('every catalog part kind produces valid non-empty BufferGeometry and accurate boundsMm', () => {
    for (const item of MULTIBUILD_CATALOG) {
      const res = getProceduralPartGeometry(item.kind, item.defaultParams);
      expect(res.geometry).toBeDefined();
      expect(res.geometry.getAttribute('position').count).toBeGreaterThan(0);
      expect(res.geometry.getAttribute('normal').count).toBe(
        res.geometry.getAttribute('position').count
      );
      expect(res.boundsMm[0]).toBeGreaterThan(0);
      expect(res.boundsMm[1]).toBeGreaterThan(0);
      expect(res.boundsMm[2]).toBeGreaterThan(0);
    }
  });

  test('MultiBin Shell 2x1x1.5 LU reports exact 100x75x50 mm bounds and reuses cache', () => {
    const params = { widthLu: 2, depthLu: 1, heightLu: 1.5, shellWallStyle: 'topped-rail' as const };
    const r1 = getProceduralPartGeometry('multibin-shell', params);
    const r2 = getProceduralPartGeometry('multibin-shell', params);
    expect(r1.geometry).toBe(r2.geometry);
    expect(r1.boundsMm).toEqual([100, 75, 50]);
  });

  test('Bolt-Locked Shelf and Beam shape variants generate cleanly', () => {
    const shelf = getProceduralPartGeometry('bolt-locked-shelf', {
      widthMu: 6,
      heightMu: 2,
      depthMm: 100,
    });
    expect(shelf.boundsMm).toEqual([150, 50, 100]);

    for (const beamShape of ['L', 'I', 'X', 'T'] as const) {
      const beam = getProceduralPartGeometry('beam', { widthMu: 4, heightMu: 1, depthMm: 25, beamShape });
      expect(beam.geometry.getAttribute('position').count).toBeGreaterThan(24);
    }
  });
});
