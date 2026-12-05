import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import {
  detectMeshFormat,
  normalizeMeshGeometry,
  parseAndNormalizeMesh,
  parseRawMeshBuffer,
} from './meshLoader';

function makeAsciiStlCube(w: number, h: number, d: number): ArrayBuffer {
  // Simple ASCII STL with 2 triangles forming a diagonal wedge/box spanning [0..w]x[0..h]x[0..d]
  const stl = `solid testbox
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex ${w} 0 0
      vertex ${w} ${h} ${d}
    endloop
  endfacet
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex ${w} ${h} ${d}
      vertex 0 ${h} 0
    endloop
  endfacet
endsolid testbox`;
  return new TextEncoder().encode(stl).buffer;
}

function makeBinaryStlTriangle(p1: [number, number, number], p2: [number, number, number], p3: [number, number, number]): ArrayBuffer {
  const buf = new ArrayBuffer(84 + 50);
  const view = new DataView(buf);
  view.setUint32(80, 1, true); // 1 triangle
  let off = 84;
  // normal (0, 0, 1)
  view.setFloat32(off, 0, true); off += 4;
  view.setFloat32(off, 0, true); off += 4;
  view.setFloat32(off, 1, true); off += 4;
  for (const pt of [p1, p2, p3]) {
    view.setFloat32(off, pt[0], true); off += 4;
    view.setFloat32(off, pt[1], true); off += 4;
    view.setFloat32(off, pt[2], true); off += 4;
  }
  view.setUint16(off, 0, true);
  return buf;
}

describe('custom STL/3MF mesh parser and normalizer', () => {
  test('detects .stl and .3mf formats and rejects unsupported extensions', () => {
    expect(detectMeshFormat('bracket.STL')).toBe('stl');
    expect(detectMeshFormat('mount.3mf')).toBe('3mf');
    expect(detectMeshFormat('model.obj')).toBeNull();
  });

  test('parses ASCII STL, scales inches to mm, rotates 90° X, and aligns back face to Z=0', () => {
    // Modeled in inches lying flat on print bed: 2 in wide (X), 4 in deep (Y), 1 in tall (Z)
    const buf = makeAsciiStlCube(2, 4, 1);
    const res = parseAndNormalizeMesh(buf, 'stl', {
      unitScale: 25.4,
      rotationDeg: [90, 0, 0],
      alignBackFace: true,
    });

    // After 25.4x scale: X=50.8, Y=101.6, Z=25.4
    // After +90° X rotation: Y becomes Z (depth=101.6), Z becomes Y (height=25.4)
    expect(res.triangleCount).toBe(2);
    expect(res.boundsMm[0]).toBeCloseTo(50.8, 1);
    expect(res.boundsMm[1]).toBeCloseTo(25.4, 1);
    expect(res.boundsMm[2]).toBeCloseTo(101.6, 1);

    res.geometry.computeBoundingBox();
    expect(res.geometry.boundingBox!.min.z).toBeCloseTo(0, 3);
    expect(res.geometry.boundingBox!.max.z).toBeCloseTo(101.6, 1);
    res.geometry.dispose();
  });

  test('parses binary STL accurately', () => {
    const bin = makeBinaryStlTriangle([0, 0, 10], [40, 0, 10], [0, 60, 35]);
    const raw = parseRawMeshBuffer(bin, 'stl');
    const norm = normalizeMeshGeometry(raw, {
      unitScale: 1,
      rotationDeg: [0, 0, 0],
      alignBackFace: true,
    });
    expect(norm.triangleCount).toBe(1);
    expect(norm.boundsMm).toEqual([40, 60, 25]);
    norm.geometry.computeBoundingBox();
    expect(norm.geometry.boundingBox!.min.z).toBeCloseTo(0, 3);
    const center = new THREE.Vector3();
    norm.geometry.boundingBox!.getCenter(center);
    expect(center.x).toBeCloseTo(0, 3);
    expect(center.y).toBeCloseTo(0, 3);
    raw.dispose();
    norm.geometry.dispose();
  });

  test('rejects empty or corrupt STL and 3MF buffers with clear errors', () => {
    expect(() => parseRawMeshBuffer(new ArrayBuffer(4), 'stl')).toThrow('too small');
    const garbage = new TextEncoder().encode('this is not a valid mesh file at all').buffer;
    expect(() => parseRawMeshBuffer(garbage, 'stl')).toThrow();
    expect(() => parseRawMeshBuffer(garbage, '3mf')).toThrow('Failed to parse 3MF');
  });
});
