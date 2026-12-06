import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { MULTIBUILD_CATALOG } from '../domain/catalog';
import { computeCameraFitDistance, getProceduralPartThumbnail } from './partThumbnail';

describe('partThumbnail camera framing & fallback', () => {
  test('computeCameraFitDistance keeps all 8 bounding-box corners inside the target fill ratio', () => {
    const viewDir = new THREE.Vector3(0.76, 0.56, 1.05).normalize();
    const fovDeg = 32;
    const fillRatio = 0.8;

    for (const item of MULTIBUILD_CATALOG) {
      const [w, h, d] = item.computeDimensionsMm(item.defaultParams);
      const size = new THREE.Vector3(w, h, d);
      const dist = computeCameraFitDistance(size, fovDeg, fillRatio, viewDir);

      expect(dist).toBeGreaterThan(0);

      const camera = new THREE.PerspectiveCamera(fovDeg, 1, 0.1, 10000);
      camera.position.copy(viewDir).multiplyScalar(dist);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();

      // Project all 8 corners and assert they fit within [-fillRatio, fillRatio] NDC (with float epsilon)
      for (const sx of [-0.5, 0.5]) {
        for (const sy of [-0.5, 0.5]) {
          for (const sz of [-0.5, 0.5]) {
            const p = new THREE.Vector3(sx * w, sy * h, sz * d).project(camera);
            expect(Math.abs(p.x)).toBeLessThanOrEqual(fillRatio + 1e-4);
            expect(Math.abs(p.y)).toBeLessThanOrEqual(fillRatio + 1e-4);
          }
        }
      }
    }
  });

  test('getProceduralPartThumbnail returns null gracefully when WebGL is unavailable in headless test env', () => {
    const res = getProceduralPartThumbnail('hook', { hookLengthMm: 45 }, '#f97316');
    expect(res).toBeNull();
  });
});
