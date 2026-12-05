import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import type { CustomMeshAssetMeta } from '../domain/types';
import { mergeParts } from './partGeometry';

export const HIGH_POLY_TRIANGLE_THRESHOLD = 250_000;

export interface MeshNormalizationOptions {
  unitScale: number;
  rotationDeg: [number, number, number];
  alignBackFace: boolean;
}

export interface NormalizedMeshResult {
  geometry: THREE.BufferGeometry;
  boundsMm: [number, number, number];
  triangleCount: number;
  highPolyWarning: boolean;
}

export function detectMeshFormat(fileName: string): 'stl' | '3mf' | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.stl')) return 'stl';
  if (lower.endsWith('.3mf')) return '3mf';
  return null;
}

function validateGeometry(geo: THREE.BufferGeometry): number {
  const pos = geo.getAttribute('position');
  if (!pos || pos.count < 3) {
    throw new Error('Mesh contains no valid triangle geometry.');
  }
  for (let i = 0; i < Math.min(pos.count, 300); i++) {
    if (
      !Number.isFinite(pos.getX(i)) ||
      !Number.isFinite(pos.getY(i)) ||
      !Number.isFinite(pos.getZ(i))
    ) {
      throw new Error('Mesh contains corrupted non-finite vertex coordinates.');
    }
  }
  const triCount = geo.index ? Math.floor(geo.index.count / 3) : Math.floor(pos.count / 3);
  if (triCount < 1) {
    throw new Error('Mesh contains zero triangles.');
  }
  return triCount;
}

/**
 * Parses an ASCII/binary .STL or .3MF ArrayBuffer into a single raw BufferGeometry.
 * Flattens multi-mesh .3MF Group hierarchies with world transforms baked in.
 */
export function parseRawMeshBuffer(
  buffer: ArrayBuffer,
  format: 'stl' | '3mf'
): THREE.BufferGeometry {
  if (!buffer || buffer.byteLength < 15) {
    throw new Error('File is empty or too small to be a valid 3D mesh.');
  }

  if (format === 'stl') {
    let geo: THREE.BufferGeometry;
    try {
      const loader = new STLLoader();
      geo = loader.parse(buffer);
    } catch (err) {
      throw new Error(
        `Failed to parse STL file: ${err instanceof Error ? err.message : 'invalid syntax'}`
      );
    }
    validateGeometry(geo);
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    return geo;
  }

  if (format === '3mf') {
    let group: THREE.Group;
    try {
      const loader = new ThreeMFLoader();
      group = loader.parse(buffer);
    } catch (err) {
      throw new Error(
        `Failed to parse 3MF archive: ${err instanceof Error ? err.message : 'invalid 3MF file'}`
      );
    }

    group.updateMatrixWorld(true);
    const meshes: THREE.BufferGeometry[] = [];
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
        const cloned = obj.geometry.clone();
        cloned.applyMatrix4(obj.matrixWorld);
        meshes.push(cloned);
      }
    });

    if (meshes.length === 0) {
      throw new Error('3MF file does not contain any mesh objects.');
    }

    const merged = mergeParts(meshes);
    validateGeometry(merged);
    return merged;
  }

  throw new Error(`Unsupported mesh format: ${String(format)}`);
}

/**
 * Normalizes a raw parsed BufferGeometry by applying:
 * 1) unitScale (1 for mm, 10 for cm, 25.4 for in)
 * 2) 90-degree X/Y/Z Euler rotations
 * 3) Centering X and Y around 0, and shifting minZ to 0 when alignBackFace is true.
 */
export function normalizeMeshGeometry(
  rawGeo: THREE.BufferGeometry,
  options: MeshNormalizationOptions
): NormalizedMeshResult {
  const geo = rawGeo.clone();
  const scale = Number.isFinite(options.unitScale) && options.unitScale > 0 ? options.unitScale : 1;
  geo.scale(scale, scale, scale);

  const [rx, ry, rz] = options.rotationDeg;
  if (rx !== 0) geo.rotateX(THREE.MathUtils.degToRad(rx));
  if (ry !== 0) geo.rotateY(THREE.MathUtils.degToRad(ry));
  if (rz !== 0) geo.rotateZ(THREE.MathUtils.degToRad(rz));

  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) {
    throw new Error('Unable to compute bounding box for normalized mesh.');
  }

  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  if (options.alignBackFace) {
    // Center X and Y, place back face flush on Z = 0 protruding toward +Z
    geo.translate(-center.x, -center.y, -box.min.z);
  } else {
    geo.translate(-center.x, -center.y, -center.z + size.z / 2);
  }

  geo.computeBoundingBox();
  geo.computeVertexNormals();

  const triangleCount = validateGeometry(geo);
  return {
    geometry: geo,
    boundsMm: [
      Math.max(1, Number(size.x.toFixed(2))),
      Math.max(1, Number(size.y.toFixed(2))),
      Math.max(1, Number(size.z.toFixed(2))),
    ],
    triangleCount,
    highPolyWarning: triangleCount > HIGH_POLY_TRIANGLE_THRESHOLD,
  };
}

export function parseAndNormalizeMesh(
  buffer: ArrayBuffer,
  format: 'stl' | '3mf',
  options: MeshNormalizationOptions
): NormalizedMeshResult {
  const raw = parseRawMeshBuffer(buffer, format);
  try {
    return normalizeMeshGeometry(raw, options);
  } finally {
    raw.dispose();
  }
}

// Shared runtime geometry cache for custom assets so multiple placed instances share one BufferGeometry
const customGeoCache = new Map<string, { signature: string; geometry: THREE.BufferGeometry }>();

function assetSignature(meta: CustomMeshAssetMeta): string {
  return `${meta.unitScale}:${meta.rotationDeg.join(',')}:${meta.alignBackFace}`;
}

export function setCustomAssetGeometry(
  meta: CustomMeshAssetMeta,
  geometry: THREE.BufferGeometry
): void {
  const prev = customGeoCache.get(meta.id);
  if (prev && prev.geometry !== geometry) {
    prev.geometry.dispose();
  }
  customGeoCache.set(meta.id, { signature: assetSignature(meta), geometry });
}

export function getCustomAssetGeometry(meta: CustomMeshAssetMeta): THREE.BufferGeometry | null {
  const entry = customGeoCache.get(meta.id);
  if (!entry) return null;
  if (entry.signature !== assetSignature(meta)) return null;
  return entry.geometry;
}

export function disposeCustomAssetGeometry(assetId: string): void {
  const entry = customGeoCache.get(assetId);
  if (entry) {
    entry.geometry.dispose();
    customGeoCache.delete(assetId);
  }
}
