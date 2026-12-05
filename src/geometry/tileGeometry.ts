import * as THREE from 'three';
import { LU_MM, MU_MM, PLATE_THICKNESS_MM, type PlateStyle } from '../domain/types';

const plateGeoCache = new Map<string, THREE.BufferGeometry>();
const mountGeoCache = new Map<string, THREE.BufferGeometry>();

function createChamferedRectShape(width: number, height: number, chamfer = 2.2): THREE.Shape {
  const c = Math.min(chamfer, width * 0.2, height * 0.2);
  const shape = new THREE.Shape();
  shape.moveTo(c, 0);
  shape.lineTo(width - c, 0);
  shape.lineTo(width, c);
  shape.lineTo(width, height - c);
  shape.lineTo(width - c, height);
  shape.lineTo(c, height);
  shape.lineTo(0, height - c);
  shape.lineTo(0, c);
  shape.closePath();
  return shape;
}

function createOctagonHole(cx: number, cy: number, apothem = 7.8): THREE.Path {
  // Regular flat-top octagon (clockwise winding for hole inside CCW outer shape)
  const r = apothem / Math.cos(Math.PI / 8);
  const path = new THREE.Path();
  for (let i = 0; i < 8; i++) {
    const angle = Math.PI / 8 - (i * Math.PI) / 4;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function createSmallPegHole(cx: number, cy: number, radius = 3.0): THREE.Path {
  const path = new THREE.Path();
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const angle = -(i / segs) * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function createRoundedSquareHole(cx: number, cy: number, size = 35, radius = 5): THREE.Path {
  const half = size / 2;
  const r = Math.min(radius, half * 0.45);
  const x0 = cx - half;
  const x1 = cx + half;
  const y0 = cy - half;
  const y1 = cy + half;

  // Clockwise rounded rectangle hole
  const path = new THREE.Path();
  path.moveTo(x0 + r, y1);
  path.lineTo(x1 - r, y1);
  path.quadraticCurveTo(x1, y1, x1, y1 - r);
  path.lineTo(x1, y0 + r);
  path.quadraticCurveTo(x1, y0, x1 - r, y0);
  path.lineTo(x0 + r, y0);
  path.quadraticCurveTo(x0, y0, x0, y0 + r);
  path.lineTo(x0, y1 - r);
  path.quadraticCurveTo(x0, y1, x0 + r, y1);
  path.closePath();
  return path;
}

/**
 * Generates (or retrieves from cache) a procedural MultiBoard plate BufferGeometry.
 * Local coordinates span X in [0, widthMu * 25], Y in [0, heightMu * 25], Z in [0, 6.4].
 */
export function getPlateGeometry(
  style: PlateStyle,
  widthMu: number,
  heightMu: number
): THREE.BufferGeometry {
  const key = `${style}:${widthMu}x${heightMu}`;
  const cached = plateGeoCache.get(key);
  if (cached) return cached;

  const widthMm = widthMu * MU_MM;
  const heightMm = heightMu * MU_MM;
  const holeCount = widthMu * heightMu;

  let geo: THREE.BufferGeometry;

  if (holeCount > 256) {
    // Lightweight fallback for very large custom plates (> 16x16 MU)
    geo = new THREE.BoxGeometry(widthMm, heightMm, PLATE_THICKNESS_MM);
    geo.translate(widthMm / 2, heightMm / 2, PLATE_THICKNESS_MM / 2);
  } else {
    const outer = createChamferedRectShape(widthMm, heightMm, 2.2);

    if (style === 'octagon') {
      // 25 mm pitch large octagonal Multiholes
      for (let ix = 0; ix < widthMu; ix++) {
        for (let iy = 0; iy < heightMu; iy++) {
          outer.holes.push(createOctagonHole((ix + 0.5) * MU_MM, (iy + 0.5) * MU_MM, 7.6));
        }
      }
      // +12.5 mm interstitial small circular peg holes between Multiholes
      for (let ix = 1; ix < widthMu; ix++) {
        for (let iy = 1; iy < heightMu; iy++) {
          outer.holes.push(createSmallPegHole(ix * MU_MM, iy * MU_MM, 3.0));
        }
      }
    } else {
      // Square Plate: 50 mm (1 LU) rounded-square grid openings
      const cols = Math.max(1, Math.floor(widthMu / 2));
      const rows = Math.max(1, Math.floor(heightMu / 2));
      for (let cx = 0; cx < cols; cx++) {
        for (let cy = 0; cy < rows; cy++) {
          outer.holes.push(createRoundedSquareHole((cx + 0.5) * LU_MM, (cy + 0.5) * LU_MM, 35, 5));
        }
      }
    }

    // Note: three@0.175.0 has an upstream bug where bevelEnabled:false skips cap triangulation;
    // bevelEnabled:true with zero size/thickness generates exact-dimension front & back caps.
    geo = new THREE.ExtrudeGeometry(outer, {
      depth: PLATE_THICKNESS_MM,
      bevelEnabled: true,
      bevelThickness: 0,
      bevelSize: 0,
      bevelSegments: 1,
      curveSegments: 4,
      steps: 1,
    });
  }

  geo.computeBoundingBox();
  geo.computeVertexNormals();
  plateGeoCache.set(key, geo);
  return geo;
}

/**
 * Generates (or retrieves from cache) a procedural corner standoff pillar spanning Z in [0, offsetMm].
 */
export function getMountPillarGeometry(
  offsetMm: number,
  kind: 'single' | 'dual' | 'quad'
): THREE.BufferGeometry {
  const height = Math.max(0.5, offsetMm);
  const key = `${kind}:${height}`;
  const cached = mountGeoCache.get(key);
  if (cached) return cached;

  const radius = kind === 'quad' ? 11.5 : kind === 'dual' ? 9.5 : 7.5;
  const cyl = new THREE.CylinderGeometry(radius, radius * 1.08, height, 8);
  // Rotate so cylinder axis runs along +Z from 0 to offsetMm
  cyl.rotateX(Math.PI / 2);
  cyl.translate(0, 0, height / 2);
  cyl.computeBoundingBox();
  mountGeoCache.set(key, cyl);
  return cyl;
}

export function getPlateGeometryCacheSize(): number {
  return plateGeoCache.size;
}
