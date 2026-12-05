import { describe, expect, test } from 'bun:test';
import { exportBomToCsv, exportBomToMarkdown, generateBom } from './bom';
import { createRectangularWall } from './polygon';
import type { ProjectDocument } from './types';

function makeSampleDoc(): ProjectDocument {
  return {
    id: 'p-bom',
    name: 'Workshop Wall',
    schemaVersion: 1,
    updatedAt: 0,
    wallPolygon: createRectangularWall(1200, 800),
    displayUnit: 'mm',
    printerBedMm: { widthMm: 220, heightMm: 220, label: '220×220 mm' },
    mountConfig: {
      mountType: 'screw-on',
      tileConnection: 'mounting-pillar',
      offsetMm: 6.25,
    },
    gridOriginMm: { x: 0, y: 0 },
    obstacles: [],
    referenceObjects: [],
    layers: [
      { id: 'completed', name: 'Completed', visible: true, locked: false, ghost: false, order: 0 },
      { id: 'planned', name: 'Planned', visible: true, locked: false, ghost: true, order: 1 },
    ],
    plates: [
      {
        id: 'pl1',
        style: 'octagon',
        outerShape: 'interfitted',
        role: 'auto',
        gx: 0,
        gy: 0,
        widthMu: 8,
        heightMu: 8,
        colorHex: '#2B303A',
        layerId: 'completed',
        buildStatus: 'mounted',
      },
      {
        id: 'pl2',
        style: 'octagon',
        outerShape: 'interfitted',
        role: 'auto',
        gx: 8,
        gy: 0,
        widthMu: 8,
        heightMu: 8,
        colorHex: '#2B303A',
        layerId: 'planned',
        buildStatus: 'planned',
      },
    ],
    components: [
      // Two adjoining 2x1x1.5 LU shells -> should infer 8 Fix Points + 1 Bin-to-Bin Clicking Rail
      {
        id: 'sh1',
        kind: 'multibin-shell',
        gx: 2,
        gy: 2,
        rotationDeg: 0,
        params: { widthLu: 2, depthLu: 1, heightLu: 1.5, shellWallStyle: 'topped-rail' },
        colorHex: '#5C677D',
        layerId: 'planned',
        buildStatus: 'planned',
      },
      {
        id: 'sh2',
        kind: 'multibin-shell',
        gx: 6, // 2 + 2 LU (4 MU) = 6 -> directly adjacent to sh1!
        gy: 2,
        rotationDeg: 0,
        params: { widthLu: 2, depthLu: 1, heightLu: 1.5, shellWallStyle: 'topped-rail' },
        colorHex: '#5C677D',
        layerId: 'planned',
        buildStatus: 'planned',
      },
      {
        id: 'dr1',
        kind: 'simple-drawer',
        gx: 2,
        gy: 2,
        rotationDeg: 0,
        parentId: 'sh1',
        childSlot: 'interior',
        openRatio: 0,
        params: { widthLu: 2, depthLu: 1, heightLu: 1 },
        colorHex: '#F97316',
        layerId: 'planned',
        buildStatus: 'planned',
      },
      {
        id: 'cust1',
        kind: 'custom-mesh',
        gx: 10,
        gy: 4,
        rotationDeg: 0,
        params: {},
        customAssetId: 'asset-caliper',
        colorHex: '#F97316',
        layerId: 'completed',
        buildStatus: 'printed',
      },
    ],
    customAssets: [
      {
        id: 'asset-caliper',
        name: 'Caliper Holder',
        format: 'stl',
        fileName: 'caliper.stl',
        sourceUnit: 'mm',
        unitScale: 1,
        rotationDeg: [0, 0, 0],
        alignBackFace: true,
        anchorOffsetMm: [0, 0],
        attachmentMode: 'multihole',
        boundsMm: [60, 120, 35],
        triangleCount: 1200,
        createdAt: 0,
      },
    ],
  };
}

describe('Bill of Materials engine', () => {
  test('aggregates plates with inferred roles, wall mounts, Fix Points, Bin-to-Bin Clicking Rails, children, and custom parts', () => {
    const doc = makeSampleDoc();
    const bom = generateBom(doc);

    // 2 side-by-side interfitted plates -> Left Edge + Right Edge (separate BOM lines)
    const plates = bom.filter((i) => i.category === 'plate');
    expect(plates).toHaveLength(2);
    expect(plates.map((p) => p.detail)).toContain('Interfitted · Left Edge (200×200 mm)');
    expect(plates.map((p) => p.detail)).toContain('Interfitted · Right Edge (200×200 mm)');

    // 2 side-by-side plates -> 4 Single mounts, 2 Dual mounts, 0 Quad mounts
    const singleMount = bom.find((i) => i.key.startsWith('wall-mount:single'));
    const dualMount = bom.find((i) => i.key.startsWith('wall-mount:dual'));
    expect(singleMount?.quantity).toBe(4);
    expect(singleMount?.name).toContain('6.25 mm Offset');
    expect(dualMount?.quantity).toBe(2);

    // 2 adjacent shells -> 8 Fix Points + 1 Bin-to-Bin Clicking Rail
    const fixPoints = bom.find((i) => i.key === 'hardware:fix-point');
    const clickingRails = bom.find((i) => i.key === 'hardware:bin-to-bin-clicking-rail');
    expect(fixPoints?.quantity).toBe(8);
    expect(clickingRails?.quantity).toBe(1);

    // Grouped shells (qty 2), drawer (qty 1), custom caliper holder (qty 1)
    const shells = bom.find((i) => i.name === 'MultiBin Shell');
    const drawer = bom.find((i) => i.name === 'Simple Drawer');
    const custom = bom.find((i) => i.category === 'custom');
    expect(shells?.quantity).toBe(2);
    expect(drawer?.quantity).toBe(1);
    expect(drawer?.colorName).toBe('Safety Orange');
    expect(custom?.name).toBe('Caliper Holder');
  });

  test('filters accurately by build status and layer, and formats CSV and Markdown exports', () => {
    const doc = makeSampleDoc();
    const remaining = generateBom(doc, { statusFilter: 'planned' });

    // Only pl2 (planned), sh1, sh2, dr1, plus inferred hardware for planned items — excludes mounted pl1 and printed cust1
    expect(remaining.some((i) => i.name === 'Caliper Holder')).toBe(false);
    const remainingPlates = remaining.filter((i) => i.category === 'plate');
    expect(remainingPlates).toHaveLength(1);
    expect(remainingPlates[0].detail).toContain('Right Edge');

    const csv = exportBomToCsv(remaining);
    expect(csv.split('\n')[0]).toBe('Category,Item,Details,Color,Hex,Quantity,Planned,Printed,Mounted');
    expect(csv).toContain('Bin-to-Bin Clicking Rail');
    expect(csv).not.toContain('Caliper Holder');

    const md = exportBomToMarkdown(remaining, 'Workshop Wall');
    expect(md).toContain('# Workshop Wall — Bill of Materials');
    expect(md).toContain('| hardware | Bin-to-Bin Clicking Rail |');
    expect(md).not.toContain('Caliper Holder');
  });
});
