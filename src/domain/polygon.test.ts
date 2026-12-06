import { describe, expect, test } from 'bun:test';
import {
  createLShapedWall,
  createRectangularWall,
  createSlopedWall,
  edgeLength,
  getPolygonBounds,
  isSelfIntersectingPolygon,
  isValidSimplePolygon,
  normalizeCCW,
  pointInPolygon,
  polygonArea,
  rectInsidePolygon,
  rectOverlapsPolygon,
  resizePolygonEdge,
  signedPolygonArea,
} from './polygon';

describe('2D wall polygon geometry', () => {
  test('rectangular preset creation, CCW winding, area, and bounds', () => {
    const rect = createRectangularWall(1200, 800);
    expect(rect).toHaveLength(4);
    expect(signedPolygonArea(rect)).toBe(960000);
    expect(polygonArea(rect)).toBe(960000);
    expect(isValidSimplePolygon(rect)).toBe(true);
    expect(getPolygonBounds(rect)).toEqual({
      minX: 0,
      minY: 0,
      maxX: 1200,
      maxY: 800,
      width: 1200,
      height: 800,
    });

    // Reversed CW polygon normalizes back to CCW
    const cw = [...rect].reverse();
    expect(signedPolygonArea(cw)).toBe(-960000);
    expect(signedPolygonArea(normalizeCCW(cw))).toBe(960000);
  });

  test('detects invalid self-intersecting bowtie and zero-area polygons', () => {
    const bowtie = [
      { x: 0, y: 0 },
      { x: 1000, y: 1000 },
      { x: 1000, y: 0 },
      { x: 0, y: 1000 },
    ];
    expect(isSelfIntersectingPolygon(bowtie)).toBe(true);
    expect(isValidSimplePolygon(bowtie)).toBe(false);

    const collapsed = [
      { x: 0, y: 0 },
      { x: 500, y: 0 },
      { x: 1000, y: 0 },
    ];
    expect(isSelfIntersectingPolygon(collapsed)).toBe(true);
  });

  test('L-shaped concave wall containment catches notch overhang', () => {
    // 1000x800 with 400x300 top-right cutout (x in 600..1000, y in 500..800 is OUTSIDE)
    const lWall = createLShapedWall(1000, 800, 400, 300);
    expect(isValidSimplePolygon(lWall)).toBe(true);
    expect(polygonArea(lWall)).toBe(1000 * 800 - 400 * 300);

    expect(pointInPolygon({ x: 200, y: 700 }, lWall)).toBe(true);
    expect(pointInPolygon({ x: 800, y: 700 }, lWall)).toBe(false);

    // Fully inside left wing
    expect(rectInsidePolygon({ x: 50, y: 50, width: 500, height: 700 }, lWall)).toBe(true);
    // Fully inside bottom wing
    expect(rectInsidePolygon({ x: 100, y: 50, width: 850, height: 400 }, lWall)).toBe(true);
    // Spans into top-right notch -> outside
    expect(rectInsidePolygon({ x: 400, y: 400, width: 400, height: 300 }, lWall)).toBe(false);
    // Exact fit up to notch corner -> inside
    expect(rectInsidePolygon({ x: 0, y: 0, width: 600, height: 800 }, lWall)).toBe(true);
  });

  test('sloped attic wall containment validates diagonal ceiling edge', () => {
    // 1000 wide, 1000 tall on left, 500 tall on right -> top edge y = 1000 - 0.5*x
    const sloped = createSlopedWall(1000, 1000, 500);
    expect(isValidSimplePolygon(sloped)).toBe(true);
    expect(polygonArea(sloped)).toBe(750000);

    // Fits under slope at x=0..400 (slope height at x=400 is 800)
    expect(rectInsidePolygon({ x: 0, y: 0, width: 400, height: 800 }, sloped)).toBe(true);
    // Exceeds slope at x=400 (top-right corner at (400, 850) > 800)
    expect(rectInsidePolygon({ x: 0, y: 0, width: 400, height: 850 }, sloped)).toBe(false);
  });

  test('resizePolygonEdge preserves 90° rectangle corners and updates sloped edges accurately', () => {
    const rect = createRectangularWall(1400, 900);
    // Resize bottom edge (idx 0) from 1400 -> 1600
    const wider = resizePolygonEdge(rect, 0, 1600)!;
    expect(getPolygonBounds(wider)).toMatchObject({ width: 1600, height: 900 });
    expect(edgeLength(wider[0], wider[1])).toBeCloseTo(1600, 1);
    expect(edgeLength(wider[2], wider[3])).toBeCloseTo(1600, 1);

    // Resize left edge (idx 3) from 900 -> 1050
    const taller = resizePolygonEdge(wider, 3, 1050)!;
    expect(getPolygonBounds(taller)).toMatchObject({ width: 1600, height: 1050 });
    expect(edgeLength(taller[1], taller[2])).toBeCloseTo(1050, 1);

    // Resize sloped ceiling edge (idx 2)
    const sloped = createSlopedWall(1000, 1000, 600);
    const resizedSlope = resizePolygonEdge(sloped, 2, 1200)!;
    expect(resizedSlope).not.toBeNull();
    expect(edgeLength(resizedSlope[2], resizedSlope[3])).toBeCloseTo(1200, 1);

    // Reject tiny/negative lengths
    expect(resizePolygonEdge(rect, 0, 10)).toBeNull();
    expect(resizePolygonEdge(rect, 0, -50)).toBeNull();
  });

  test('rectOverlapsPolygon handles concave L-shaped obstacle footprints accurately', () => {
    // L-shaped obstacle: 200x200 at (0,0) with 100x100 top-right cutout (x:100..200, y:100..200 is open)
    const lObs = createLShapedWall(200, 200, 100, 100);
    // Plate sitting cleanly inside the open top-right cutout -> NO overlap
    expect(rectOverlapsPolygon({ x: 105, y: 105, width: 90, height: 90 }, lObs)).toBe(false);
    // Plate overlapping bottom-right arm of L -> overlap
    expect(rectOverlapsPolygon({ x: 110, y: 50, width: 80, height: 80 }, lObs)).toBe(true);
    // Plate far outside -> NO overlap
    expect(rectOverlapsPolygon({ x: 300, y: 300, width: 100, height: 100 }, lObs)).toBe(false);
  });
});
