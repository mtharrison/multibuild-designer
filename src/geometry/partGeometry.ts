import * as THREE from 'three';
import { getCatalogItem } from '../domain/catalog';
import { LU_MM, type ComponentKind, type ComponentParams } from '../domain/types';

export interface ProceduralPartGeometryResult {
  geometry: THREE.BufferGeometry;
  boundsMm: [number, number, number];
}

const partGeoCache = new Map<string, ProceduralPartGeometryResult>();

/**
 * Safely merges multiple BufferGeometries into one non-indexed geometry with position + normal.
 */
export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (!out.getAttribute('normal')) {
      out.computeVertexNormals();
    }
    return out;
  });

  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.getAttribute('position').count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const idx = (offset + i) * 3;
      positions[idx] = pos.getX(i);
      positions[idx + 1] = pos.getY(i);
      positions[idx + 2] = pos.getZ(i);
      normals[idx] = norm.getX(i);
      normals[idx + 1] = norm.getY(i);
      normals[idx + 2] = norm.getZ(i);
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingBox();
  return merged;
}

function box(w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.max(0.5, w), Math.max(0.5, h), Math.max(0.5, d));
  g.translate(x, y, z);
  return g;
}

function cyl(
  rTop: number,
  rBot: number,
  len: number,
  x = 0,
  y = 0,
  z = 0,
  rotX = 0,
  rotZ = 0,
  segs = 12
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, Math.max(0.5, len), segs);
  if (rotX) g.rotateX(rotX);
  if (rotZ) g.rotateZ(rotZ);
  g.translate(x, y, z);
  return g;
}

function buildHollowBox(
  w: number,
  h: number,
  d: number,
  wall = 2.6,
  openFront = false,
  frontLipHeight = 0
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  // Bottom
  parts.push(box(w, wall, d, 0, -h / 2 + wall / 2, 0));
  // Back wall (-Z)
  parts.push(box(w, h, wall, 0, 0, -d / 2 + wall / 2));
  // Left & Right walls
  parts.push(box(wall, h, d, -w / 2 + wall / 2, 0, 0));
  parts.push(box(wall, h, d, w / 2 - wall / 2, 0, 0));
  // Front wall (+Z)
  if (!openFront) {
    parts.push(box(w, h, wall, 0, 0, d / 2 - wall / 2));
  } else if (frontLipHeight > 0) {
    const lipH = Math.min(h, frontLipHeight);
    parts.push(box(w, lipH, wall, 0, -h / 2 + lipH / 2, d / 2 - wall / 2));
  }
  return parts;
}

function buildComponentParts(
  kind: ComponentKind,
  w: number,
  h: number,
  d: number,
  params: ComponentParams
): THREE.BufferGeometry[] {
  switch (kind) {
    case 'hook': {
      const armLen = Math.max(12, d - 10);
      return [
        // Back peg mount flange
        cyl(8, 8.5, 6, 0, 0, -d / 2 + 3, Math.PI / 2, 0, 8),
        // Horizontal shaft
        cyl(3.6, 3.6, armLen, 0, -3, -d / 2 + 6 + armLen / 2, Math.PI / 2),
        // Upturned front hook tip
        cyl(3.4, 3.6, Math.min(18, h * 0.65), 0, 4, d / 2 - 4, -0.25),
      ];
    }

    case 'peg': {
      const armLen = Math.max(14, d - 6);
      return [
        cyl(8, 8.5, 6, 0, 0, -d / 2 + 3, Math.PI / 2, 0, 8),
        cyl(4.2, 4.6, armLen, 0, 0, -d / 2 + 6 + armLen / 2, Math.PI / 2 - 0.08),
      ];
    }

    case 'swivel-hook': {
      const armLen = Math.max(14, d - 12);
      return [
        cyl(8.5, 8.5, 6, 0, 0, -d / 2 + 3, Math.PI / 2, 0, 8),
        box(w * 0.85, 6, 7, 0, -2, -d / 2 + 9),
        cyl(3.2, 3.2, armLen, -w * 0.3, -2, -d / 2 + 9 + armLen / 2, Math.PI / 2),
        cyl(3.2, 3.2, armLen, w * 0.3, -2, -d / 2 + 9 + armLen / 2, Math.PI / 2),
        cyl(3, 3.2, 14, -w * 0.3, 4, d / 2 - 4, -0.2),
        cyl(3, 3.2, 14, w * 0.3, 4, d / 2 - 4, -0.2),
      ];
    }

    case 'bolt-locked-shelf':
    case 'modular-shelf': {
      const deckThick = 6;
      const lipH = 9;
      const backThick = 6;
      const parts: THREE.BufferGeometry[] = [
        // Back flange
        box(w, h, backThick, 0, 0, -d / 2 + backThick / 2),
        // Shelf horizontal deck at top or lower middle
        box(w, deckThick, d, 0, -h / 2 + deckThick / 2, 0),
        // Front lip
        box(w, lipH, 3.5, 0, -h / 2 + deckThick + lipH / 2 - 1, d / 2 - 1.75),
        // Left & right side gussets
        box(4.5, h, d * 0.72, -w / 2 + 2.25, 0, -d * 0.14),
        box(4.5, h, d * 0.72, w / 2 - 2.25, 0, -d * 0.14),
      ];
      if (kind === 'modular-shelf') {
        // Center stiffening rib
        parts.push(box(4, h * 0.8, d * 0.65, 0, 0, -d * 0.16));
      }
      return parts;
    }

    case 'bracket': {
      return [
        // Vertical wall strip
        box(w, h, 8, 0, 0, -d / 2 + 4),
        // Top support arm
        box(w, 10, d, 0, h / 2 - 5, 0),
        // Diagonal gusset rib
        box(Math.max(6, w * 0.42), h * 0.75, d * 0.75, 0, 0, -d * 0.1),
      ];
    }

    case 'tray': {
      return buildHollowBox(w, h, d, 3, false);
    }

    case 'rail': {
      return [
        box(w, h, 6, 0, 0, -d / 2 + 3),
        box(w, h * 0.55, d - 6, 0, 0, 3),
      ];
    }

    case 'rail-slider': {
      return [
        box(w, h, d * 0.55, 0, 0, -d * 0.22),
        box(w * 0.7, h * 0.6, d * 0.45, 0, 0, d * 0.27),
      ];
    }

    case 'rail-plate': {
      return [
        box(w, h, 6, 0, 0, -d / 2 + 3),
        box(w, 12, d - 6, 0, 0, 3),
      ];
    }

    case 'beam': {
      const shape = params.beamShape ?? 'L';
      const flange = Math.min(8, h * 0.35, d * 0.35);
      if (shape === 'I') {
        return [
          box(w, flange, d, 0, h / 2 - flange / 2, 0),
          box(w, flange, d, 0, -h / 2 + flange / 2, 0),
          box(w, h, flange, 0, 0, 0),
        ];
      }
      if (shape === 'T') {
        return [
          box(w, flange, d, 0, h / 2 - flange / 2, 0),
          box(w, h, flange, 0, 0, -d / 2 + flange / 2),
        ];
      }
      if (shape === 'X') {
        return [
          box(w, flange, d, 0, 0, 0),
          box(w, h, flange, 0, 0, 0),
        ];
      }
      // L-beam
      return [
        box(w, h, flange, 0, 0, -d / 2 + flange / 2),
        box(w, flange, d, 0, -h / 2 + flange / 2, 0),
      ];
    }

    case 'bar': {
      const armLen = Math.max(12, d - 10);
      return [
        box(14, h, armLen, -w / 2 + 7, 0, -d / 2 + armLen / 2),
        box(14, h, armLen, w / 2 - 7, 0, -d / 2 + armLen / 2),
        cyl(5.5, 5.5, w, 0, 0, d / 2 - 6, 0, Math.PI / 2, 10),
      ];
    }

    case 'snap-mount': {
      return [
        cyl(w * 0.45, w * 0.48, d * 0.6, 0, 0, -d * 0.2, Math.PI / 2, 0, 8),
        cyl(w * 0.3, w * 0.32, d * 0.4, 0, 0, d * 0.3, Math.PI / 2, 0, 8),
      ];
    }

    case 'multibin-shell':
    case 'multibin-extension': {
      const style = params.shellWallStyle ?? 'topped-rail';
      const wall = 3;
      const parts = buildHollowBox(w, h, d, wall, true, Math.min(12, h * 0.22));
      if (style !== 'simple') {
        // External MultiBin clicking rail rims along left/right sides
        parts.push(box(2.2, 6, d * 0.92, -w / 2 - 0.2, 0, 0));
        parts.push(box(2.2, 6, d * 0.92, w / 2 + 0.2, 0, 0));
      }
      if (style === 'topped-rail') {
        // Top rim rail collar
        parts.push(box(w, 4, 4, 0, h / 2 - 2, -d / 2 + 2));
        parts.push(box(4, 4, d, -w / 2 + 2, h / 2 - 2, 0));
        parts.push(box(4, 4, d, w / 2 - 2, h / 2 - 2, 0));
      }
      return parts;
    }

    case 'multibin-insert': {
      const style = params.insertStyle ?? 'bin';
      const parts = buildHollowBox(w, h, d, 2.4, false);
      if (style === 'divided' || style === 'tool-card') {
        const count = Math.max(2, Math.min(6, params.dividerCount ?? 2));
        for (let i = 1; i < count; i++) {
          const x = -w / 2 + (w * i) / count;
          parts.push(box(2, h * 0.85, d - 4, x, -h * 0.05, 0));
        }
      }
      return parts;
    }

    case 'simple-drawer':
    case 'multibin-drawer': {
      const parts = buildHollowBox(w, h, d - 4, 2.5, false);
      // Shift hollow body slightly back so front faceplate sits at +d/2
      for (const p of parts) p.translate(0, 0, -2);
      // Front faceplate
      parts.push(box(w, h, 4, 0, 0, d / 2 - 2));
      // Ergonomic pull handle
      parts.push(box(Math.min(w * 0.55, 42), 8, 7, 0, h * 0.12, d / 2 + 1.5));
      if (kind === 'multibin-drawer') {
        const divs = Math.max(2, Math.min(4, params.dividerCount ?? 2));
        for (let i = 1; i < divs; i++) {
          const x = -w / 2 + (w * i) / divs;
          parts.push(box(2, h * 0.72, d - 10, x, -h * 0.1, -2));
        }
      }
      return parts;
    }

    case 'multibin-top': {
      const topStyle = params.topStyle ?? 'marker';
      const parts: THREE.BufferGeometry[] = [
        box(w, h * 0.55, d, 0, -h * 0.22, 0),
      ];
      // Visual socket bosses matching the top organizer style
      const cols = topStyle === 'usb-sd' ? 4 : topStyle === 'breadboard' ? 2 : 3;
      for (let i = 0; i < cols; i++) {
        const x = -w * 0.34 + (w * 0.68 * i) / (cols - 1);
        if (topStyle === 'usb-sd' || topStyle === 'breadboard') {
          parts.push(box(w * 0.18, h * 0.45, d * 0.65, x, h * 0.25, 0));
        } else {
          parts.push(cyl(7, 7.5, h * 0.5, x, h * 0.25, 0, 0, 0, 10));
        }
      }
      return parts;
    }

    case 'bin-divider': {
      const divs = Math.max(1, Math.min(6, params.dividerCount ?? 2));
      const parts: THREE.BufferGeometry[] = [
        box(w, 2.5, d, 0, -h / 2 + 1.25, 0),
      ];
      for (let i = 1; i <= divs; i++) {
        const x = -w / 2 + (w * i) / (divs + 1);
        parts.push(box(2.4, h, d, x, 0, 0));
      }
      return parts;
    }

    case 'drop-in-lid': {
      return [
        box(w, h * 0.6, d, 0, h * 0.2, 0),
        box(w * 0.9, h * 0.4, d * 0.9, 0, -h * 0.3, 0),
        box(Math.min(24, w * 0.35), 2.5, 8, 0, h * 0.45, d * 0.28),
      ];
    }

    case 'stacking-plate': {
      return [
        box(w, h * 0.55, d, 0, -h * 0.2, 0),
        box(w, h * 0.45, 4, 0, h * 0.25, -d / 2 + 2),
        box(w, h * 0.45, 4, 0, h * 0.25, d / 2 - 2),
        box(4, h * 0.45, d, -w / 2 + 2, h * 0.25, 0),
        box(4, h * 0.45, d, w / 2 - 2, h * 0.25, 0),
      ];
    }

    case 'multibin-grid': {
      const cols = Math.max(1, Math.round(w / LU_MM));
      const rows = Math.max(1, Math.round(h / LU_MM));
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i <= cols; i++) {
        const x = -w / 2 + (w * i) / cols;
        parts.push(box(5, h, d, x, 0, 0));
      }
      for (let j = 0; j <= rows; j++) {
        const y = -h / 2 + (h * j) / rows;
        parts.push(box(w, 5, d, 0, y, 0));
      }
      return parts;
    }

    case 'label-holder': {
      return [
        box(w, h, 2.5, 0, 0, -d / 2 + 1.25),
        box(w, 3, d, 0, h / 2 - 1.5, 0),
        box(w, 3, d, 0, -h / 2 + 1.5, 0),
      ];
    }

    case 'gridfinity-adapter': {
      const parts: THREE.BufferGeometry[] = [
        box(w, h, 6, 0, 0, -d / 2 + 3),
        box(w, 6, d, 0, -h / 2 + 3, 0),
      ];
      const gridCols = Math.max(1, Math.floor(w / 42));
      for (let i = 0; i <= gridCols; i++) {
        const x = -w / 2 + (w * i) / gridCols;
        parts.push(box(3, 5, d, x, -h / 2 + 8.5, 0));
      }
      parts.push(box(w, 5, 3, 0, -h / 2 + 8.5, d / 2 - 1.5));
      return parts;
    }

    case 'hsw-adapter': {
      return [
        box(w, h, 5, 0, 0, -d / 2 + 2.5),
        cyl(Math.min(w, h) * 0.38, Math.min(w, h) * 0.4, d - 5, 0, 0, 2.5, Math.PI / 2, 0, 6),
      ];
    }

    case 'klippt-adapter': {
      const parts: THREE.BufferGeometry[] = [
        box(w, h, 5, 0, 0, -d / 2 + 2.5),
      ];
      const slots = Math.max(2, Math.floor(w / 20));
      for (let i = 0; i < slots; i++) {
        const x = -w * 0.36 + (w * 0.72 * i) / Math.max(1, slots - 1);
        parts.push(box(6, h * 0.75, d - 5, x, 0, 2.5));
      }
      return parts;
    }

    case 'placeholder':
    default: {
      return [box(w, h, d, 0, 0, 0)];
    }
  }
}

/**
 * Returns a cached procedural BufferGeometry centered at (0, 0, 0) plus exact millimeter bounds.
 */
export function getProceduralPartGeometry(
  kind: ComponentKind,
  params: ComponentParams
): ProceduralPartGeometryResult {
  const def = getCatalogItem(kind);
  const resolvedParams: ComponentParams = { ...(def?.defaultParams ?? {}), ...params };
  const key = `${kind}:${JSON.stringify(resolvedParams)}`;
  const cached = partGeoCache.get(key);
  if (cached) return cached;

  const [w, h, d] = def ? def.computeDimensionsMm(resolvedParams) : [50, 50, 50];
  const parts = buildComponentParts(kind, w, h, d, resolvedParams);
  const merged = mergeParts(parts);

  // Normalize exact centering if any sub-part extended slightly outside nominal box
  merged.computeBoundingBox();
  const result: ProceduralPartGeometryResult = {
    geometry: merged,
    boundsMm: [w, h, d],
  };
  partGeoCache.set(key, result);
  return result;
}
