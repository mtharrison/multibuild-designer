import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { PLATE_THICKNESS_MM } from '../domain/types';
import { getMountPillarGeometry, getPlateGeometry } from './tileGeometry';

describe('procedural MultiBoard plate and mount pillar geometry', () => {
  test('Octagon Plate 8x8 MU has exact 200x200x6.4 mm bounds and reuses cache', () => {
    const g1 = getPlateGeometry('octagon', 8, 8);
    const g2 = getPlateGeometry('octagon', 8, 8);
    expect(g1).toBe(g2);

    g1.computeBoundingBox();
    const size = new THREE.Vector3();
    g1.boundingBox!.getSize(size);
    expect(size.x).toBeCloseTo(200, 2);
    expect(size.y).toBeCloseTo(200, 2);
    expect(size.z).toBeCloseTo(PLATE_THICKNESS_MM, 2);
    expect(g1.attributes.position.count).toBeGreaterThan(100);

    // Ensure front and back cap faces were actually triangulated (guards against three@0.175 bevelEnabled:false bug)
    const norm = g1.attributes.normal;
    let frontCapTris = 0;
    let backCapTris = 0;
    for (let i = 0; i < norm.count; i += 3) {
      if (norm.getZ(i) > 0.5) frontCapTris++;
      else if (norm.getZ(i) < -0.5) backCapTris++;
    }
    expect(frontCapTris).toBeGreaterThan(100);
    expect(backCapTris).toBeGreaterThan(100);
  });

  test('Square Plate 6x4 MU has exact 150x100x6.4 mm bounds', () => {
    const geo = getPlateGeometry('square', 6, 4);
    geo.computeBoundingBox();
    const size = new THREE.Vector3();
    geo.boundingBox!.getSize(size);
    expect(size.x).toBeCloseTo(150, 2);
    expect(size.y).toBeCloseTo(100, 2);
    expect(size.z).toBeCloseTo(PLATE_THICKNESS_MM, 2);
  });

  test('large plate fallback (>256 holes) preserves exact bounds', () => {
    const geo = getPlateGeometry('octagon', 18, 16);
    geo.computeBoundingBox();
    const size = new THREE.Vector3();
    geo.boundingBox!.getSize(size);
    expect(size.x).toBeCloseTo(450, 2);
    expect(size.y).toBeCloseTo(400, 2);
    expect(size.z).toBeCloseTo(PLATE_THICKNESS_MM, 2);
  });

  test('mount pillar spans Z in [0, offsetMm]', () => {
    const pillar = getMountPillarGeometry(6.25, 'quad');
    pillar.computeBoundingBox();
    expect(pillar.boundingBox!.min.z).toBeCloseTo(0, 3);
    expect(pillar.boundingBox!.max.z).toBeCloseTo(6.25, 3);
  });
});
