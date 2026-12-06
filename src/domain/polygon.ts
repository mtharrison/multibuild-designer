import type { Point2D } from './types';

const EPS = 1e-6;

export interface Bounds2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function createRectangularWall(widthMm: number, heightMm: number): Point2D[] {
  const w = Math.max(50, widthMm);
  const h = Math.max(50, heightMm);
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
}

export function createLShapedWall(
  widthMm: number,
  heightMm: number,
  cutoutWidthMm: number,
  cutoutHeightMm: number
): Point2D[] {
  const w = Math.max(200, widthMm);
  const h = Math.max(200, heightMm);
  const cw = Math.max(50, Math.min(w - 100, cutoutWidthMm));
  const ch = Math.max(50, Math.min(h - 100, cutoutHeightMm));
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h - ch },
    { x: w - cw, y: h - ch },
    { x: w - cw, y: h },
    { x: 0, y: h },
  ];
}

export function createSlopedWall(
  widthMm: number,
  leftHeightMm: number,
  rightHeightMm: number
): Point2D[] {
  const w = Math.max(100, widthMm);
  const lh = Math.max(100, leftHeightMm);
  const rh = Math.max(100, rightHeightMm);
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: rh },
    { x: 0, y: lh },
  ];
}

/**
 * Signed area via Shoelace formula. Positive => CCW, Negative => CW.
 */
export function signedPolygonArea(poly: Point2D[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(poly: Point2D[]): number {
  return Math.abs(signedPolygonArea(poly));
}

/**
 * Ensures polygon vertices are ordered counter-clockwise (CCW).
 */
export function normalizeCCW(poly: Point2D[]): Point2D[] {
  if (poly.length < 3) return [...poly];
  return signedPolygonArea(poly) < 0 ? [...poly].reverse() : [...poly];
}

export function getPolygonBounds(poly: Point2D[]): Bounds2D {
  if (poly.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function cross(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: Point2D, b: Point2D, p: Point2D): boolean {
  return (
    Math.abs(cross(a, b, p)) <= EPS &&
    p.x >= Math.min(a.x, b.x) - EPS &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    p.y >= Math.min(a.y, b.y) - EPS &&
    p.y <= Math.max(a.y, b.y) + EPS
  );
}

/**
 * Checks whether closed segments AB and CD intersect (including collinear overlap).
 */
export function segmentsIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);

  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
      ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    return true;
  }
  if (Math.abs(d1) <= EPS && onSegment(c, d, a)) return true;
  if (Math.abs(d2) <= EPS && onSegment(c, d, b)) return true;
  if (Math.abs(d3) <= EPS && onSegment(a, b, c)) return true;
  if (Math.abs(d4) <= EPS && onSegment(a, b, d)) return true;
  return false;
}

/**
 * Checks whether open segments AB and CD strictly cross each other (used for rectangle edge checks).
 */
export function segmentsProperlyIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return (
    ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
    ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))
  );
}

/**
 * Detects whether a polygon is self-intersecting, has duplicate/collapsed edges, or zero area.
 */
export function isSelfIntersectingPolygon(poly: Point2D[]): boolean {
  const n = poly.length;
  if (n < 3) return true;
  if (polygonArea(poly) <= 1) return true;

  // Reject zero-length edges
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (Math.hypot(b.x - a.x, b.y - a.y) <= EPS) {
      return true;
    }
  }

  // Check every non-adjacent edge pair for intersection
  for (let i = 0; i < n; i++) {
    const a1 = poly[i];
    const a2 = poly[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Skip adjacent edges sharing a vertex
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const b1 = poly[j];
      const b2 = poly[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return true;
      }
    }
  }
  return false;
}

export function isValidSimplePolygon(poly: Point2D[]): boolean {
  return poly.length >= 3 && !isSelfIntersectingPolygon(poly);
}

/**
 * Ray-casting point-in-polygon test. Points on the boundary are treated as inside.
 */
export function pointInPolygon(point: Point2D, poly: Point2D[]): boolean {
  const n = poly.length;
  if (n < 3) return false;

  for (let i = 0; i < n; i++) {
    if (onSegment(poly[i], poly[(i + 1) % n], point)) {
      return true;
    }
  }

  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks whether an axis-aligned rectangle [x, x+w] × [y, y+h] is completely contained inside a simple polygon.
 * Handles concave polygons (such as L-shaped walls) by verifying:
 * 1) all 4 corners and center are inside/on boundary,
 * 2) no rectangle edge properly crosses a polygon edge,
 * 3) no polygon vertex lies strictly inside the rectangle,
 * 4) edge midpoints are inside/on boundary (catches chord grazing across concave notches).
 */
export function rectInsidePolygon(
  rect: { x: number; y: number; width: number; height: number },
  poly: Point2D[]
): boolean {
  if (poly.length < 3 || rect.width <= 0 || rect.height <= 0) return false;

  // Shrink slightly inward by 0.01 mm to prevent floating-point boundary rejections on exact wall edges
  const inset = Math.min(0.01, rect.width * 0.01, rect.height * 0.01);
  const x0 = rect.x + inset;
  const y0 = rect.y + inset;
  const x1 = rect.x + rect.width - inset;
  const y1 = rect.y + rect.height - inset;

  const corners: Point2D[] = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];

  // 1. All 4 corners, 4 edge midpoints, and center must be inside polygon
  const samplePoints: Point2D[] = [
    ...corners,
    { x: (x0 + x1) / 2, y: y0 },
    { x: x1, y: (y0 + y1) / 2 },
    { x: (x0 + x1) / 2, y: y1 },
    { x: x0, y: (y0 + y1) / 2 },
    { x: (x0 + x1) / 2, y: (y0 + y1) / 2 },
  ];
  for (const pt of samplePoints) {
    if (!pointInPolygon(pt, poly)) return false;
  }

  // 2. No polygon vertex strictly inside rectangle
  for (const v of poly) {
    if (v.x > x0 + EPS && v.x < x1 - EPS && v.y > y0 + EPS && v.y < y1 - EPS) {
      return false;
    }
  }

  // 3. No rectangle edge properly crosses any polygon edge
  const rectEdges: [Point2D, Point2D][] = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ];
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    for (const [r1, r2] of rectEdges) {
      if (segmentsProperlyIntersect(r1, r2, p1, p2)) {
        return false;
      }
    }
  }

  return true;
}

export function createRectPolygonAt(
  x: number,
  y: number,
  widthMm: number,
  heightMm: number
): Point2D[] {
  const w = Math.max(20, widthMm);
  const h = Math.max(20, heightMm);
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

/**
 * Checks whether an axis-aligned rectangle overlaps a simple 2D polygon (with small inset tolerance
 * so flush-touching edges do not trigger false positives).
 */
export function rectOverlapsPolygon(
  rect: { x: number; y: number; width: number; height: number },
  poly: Point2D[],
  eps = 0.25
): boolean {
  if (poly.length < 3 || rect.width <= eps * 2 || rect.height <= eps * 2) return false;

  // Fast AABB reject
  const b = getPolygonBounds(poly);
  if (
    rect.x + rect.width - eps <= b.minX ||
    rect.x + eps >= b.maxX ||
    rect.y + rect.height - eps <= b.minY ||
    rect.y + eps >= b.maxY
  ) {
    return false;
  }

  const x0 = rect.x + eps;
  const y0 = rect.y + eps;
  const x1 = rect.x + rect.width - eps;
  const y1 = rect.y + rect.height - eps;

  const corners: Point2D[] = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];

  // 1. Any corner or center of rect inside polygon
  const samples: Point2D[] = [...corners, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }];
  for (const pt of samples) {
    if (pointInPolygon(pt, poly)) return true;
  }

  // 2. Any vertex of polygon strictly inside rect
  for (const v of poly) {
    if (v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1) return true;
  }

  // 3. Any edge of rect intersects any edge of polygon
  const rectEdges: [Point2D, Point2D][] = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ];
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    for (const [r1, r2] of rectEdges) {
      if (segmentsProperlyIntersect(r1, r2, p1, p2)) return true;
    }
  }

  return false;
}

export function edgeLength(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Resizes polygon edge `edgeIdx` (connecting vertex `edgeIdx` -> `(edgeIdx + 1) % n`) to `newLengthMm`.
 * For axis-aligned orthogonal edges, keeps adjacent 90° corners square when valid; for diagonal edges,
 * moves the endpoint along the edge's unit vector. Returns null if the resulting polygon would be invalid.
 */
export function resizePolygonEdge(
  poly: Point2D[],
  edgeIdx: number,
  newLengthMm: number
): Point2D[] | null {
  const n = poly.length;
  if (n < 3 || edgeIdx < 0 || edgeIdx >= n) return null;
  if (!Number.isFinite(newLengthMm) || newLengthMm < 50) return null;

  const nextIdx = (edgeIdx + 1) % n;
  const a = poly[edgeIdx];
  const b = poly[nextIdx];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const curLen = Math.hypot(dx, dy);
  if (curLen <= EPS) return null;

  const delta = newLengthMm - curLen;
  if (Math.abs(delta) <= 1e-4) return [...poly];

  const isHorizontal = Math.abs(dy) <= 1e-3;
  const isVertical = Math.abs(dx) <= 1e-3;

  const roundCoord = (v: number) => Math.round(v * 100) / 100;

  if (isHorizontal) {
    // Anchor smaller-X endpoint so left wall stays anchored when resizing rectangles
    const movingIdx = a.x <= b.x ? nextIdx : edgeIdx;
    const otherIdx = movingIdx === nextIdx ? edgeIdx : nextIdx;
    const oldX = poly[movingIdx].x;
    const newX = roundCoord(oldX + delta);
    const adjIdx = movingIdx === nextIdx ? (nextIdx + 1) % n : (edgeIdx - 1 + n) % n;

    // Try preserving 90° corner if adjacent edge is vertical
    if (adjIdx !== otherIdx && Math.abs(poly[adjIdx].x - oldX) <= 1e-3) {
      const orthoCandidate = poly.map((p, idx) =>
        idx === movingIdx || idx === adjIdx ? { ...p, x: newX } : { ...p }
      );
      if (isValidSimplePolygon(orthoCandidate)) return normalizeCCW(orthoCandidate);
    }

    const singleCandidate = poly.map((p, idx) =>
      idx === movingIdx ? { ...p, x: newX } : { ...p }
    );
    return isValidSimplePolygon(singleCandidate) ? normalizeCCW(singleCandidate) : null;
  }

  if (isVertical) {
    // Anchor smaller-Y endpoint so bottom baseline stays anchored
    const movingIdx = a.y <= b.y ? nextIdx : edgeIdx;
    const otherIdx = movingIdx === nextIdx ? edgeIdx : nextIdx;
    const oldY = poly[movingIdx].y;
    const newY = roundCoord(oldY + delta);
    const adjIdx = movingIdx === nextIdx ? (nextIdx + 1) % n : (edgeIdx - 1 + n) % n;

    // Try preserving 90° corner if adjacent edge is horizontal
    if (adjIdx !== otherIdx && Math.abs(poly[adjIdx].y - oldY) <= 1e-3) {
      const orthoCandidate = poly.map((p, idx) =>
        idx === movingIdx || idx === adjIdx ? { ...p, y: newY } : { ...p }
      );
      if (isValidSimplePolygon(orthoCandidate)) return normalizeCCW(orthoCandidate);
    }

    const singleCandidate = poly.map((p, idx) =>
      idx === movingIdx ? { ...p, y: newY } : { ...p }
    );
    return isValidSimplePolygon(singleCandidate) ? normalizeCCW(singleCandidate) : null;
  }

  // Diagonal / sloped edge: extend or retract endpoint B along edge direction
  const ux = dx / curLen;
  const uy = dy / curLen;
  const candB = poly.map((p, idx) =>
    idx === nextIdx
      ? { x: roundCoord(a.x + ux * newLengthMm), y: roundCoord(a.y + uy * newLengthMm) }
      : { ...p }
  );
  if (isValidSimplePolygon(candB)) return normalizeCCW(candB);

  const candA = poly.map((p, idx) =>
    idx === edgeIdx
      ? { x: roundCoord(b.x - ux * newLengthMm), y: roundCoord(b.y - uy * newLengthMm) }
      : { ...p }
  );
  return isValidSimplePolygon(candA) ? normalizeCCW(candA) : null;
}
