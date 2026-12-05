import { describe, expect, test } from 'bun:test';
import { computeEffectivePlateRoles, computePlateMountJunctions } from './plateRoles';
import type { Plate } from './types';

function makePlate(
  id: string,
  gx: number,
  gy: number,
  widthMu = 8,
  heightMu = 8,
  overrides: Partial<Plate> = {}
): Plate {
  return {
    id,
    style: 'octagon',
    outerShape: 'interfitted',
    role: 'auto',
    gx,
    gy,
    widthMu,
    heightMu,
    colorHex: '#2B303A',
    layerId: 'planned',
    buildStatus: 'planned',
    ...overrides,
  };
}

describe('interfitted plate roles and wall-mount junction inference', () => {
  test('single isolated plate gets center role and 4 single mounts', () => {
    const plates = [makePlate('p1', 0, 0, 8, 8)];
    expect(computeEffectivePlateRoles(plates)).toEqual({ p1: 'center' });

    const mounts = computePlateMountJunctions(plates);
    expect(mounts.single).toBe(4);
    expect(mounts.dual).toBe(0);
    expect(mounts.quad).toBe(0);
  });

  test('2x2 grid infers 4 corners, 4 single + 4 dual + 1 quad mount', () => {
    const plates = [
      makePlate('bl', 0, 0),
      makePlate('br', 8, 0),
      makePlate('tl', 0, 8),
      makePlate('tr', 8, 8),
    ];

    expect(computeEffectivePlateRoles(plates)).toEqual({
      bl: 'bottom-left-corner',
      br: 'bottom-right-corner',
      tl: 'top-left-corner',
      tr: 'top-right-corner',
    });

    const mounts = computePlateMountJunctions(plates);
    expect(mounts.single).toBe(4);
    expect(mounts.dual).toBe(4);
    expect(mounts.quad).toBe(1);
    expect(mounts.junctions).toHaveLength(9);
  });

  test('3x3 grid infers center, 4 edges, and 4 corners', () => {
    const plates: Plate[] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        plates.push(makePlate(`p_${col}_${row}`, col * 8, row * 8));
      }
    }
    const roles = computeEffectivePlateRoles(plates);
    expect(roles['p_1_1']).toBe('center');
    expect(roles['p_1_2']).toBe('top-edge');
    expect(roles['p_1_0']).toBe('bottom-edge');
    expect(roles['p_0_1']).toBe('left-edge');
    expect(roles['p_2_1']).toBe('right-edge');
    expect(roles['p_0_2']).toBe('top-left-corner');
    expect(roles['p_2_2']).toBe('top-right-corner');
    expect(roles['p_0_0']).toBe('bottom-left-corner');
    expect(roles['p_2_0']).toBe('bottom-right-corner');

    const mounts = computePlateMountJunctions(plates);
    expect(mounts.single).toBe(4);
    expect(mounts.dual).toBe(8);
    expect(mounts.quad).toBe(4);
  });

  test('L-shaped plate cluster infers roles and 3-plate inner quad junction', () => {
    const plates = [
      makePlate('bl', 0, 0),
      makePlate('br', 8, 0),
      makePlate('tl', 0, 8),
    ];
    expect(computeEffectivePlateRoles(plates)).toEqual({
      bl: 'bottom-left-corner',
      br: 'right-edge',
      tl: 'top-edge',
    });

    const mounts = computePlateMountJunctions(plates);
    // 8 unique corners: (0,0)S, (8,0)D, (16,0)S, (0,8)D, (8,8)Q(3 plates), (16,8)S, (0,16)S, (8,16)S
    expect(mounts.single).toBe(5);
    expect(mounts.dual).toBe(2);
    expect(mounts.quad).toBe(1);
  });

  test('honors manual role override and regular plate defaults', () => {
    const plates = [
      makePlate('p1', 0, 0, 8, 8, { role: 'top-right-corner' }),
      makePlate('p2', 8, 0, 8, 8, { outerShape: 'regular', role: 'auto' }),
    ];
    expect(computeEffectivePlateRoles(plates)).toEqual({
      p1: 'top-right-corner',
      p2: 'center',
    });
  });
});
