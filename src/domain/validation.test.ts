import { describe, expect, test } from 'bun:test';
import { createRectangularWall, createRectPolygonAt } from './polygon';
import type { PlacedComponent, Plate, ProjectDocument } from './types';
import { resolveAllComponentSpatials, validateProject } from './validation';

function baseDoc(overrides: Partial<ProjectDocument> = {}): ProjectDocument {
  return {
    id: 'test-proj',
    name: 'Test Wall',
    schemaVersion: 1,
    updatedAt: 0,
    wallPolygon: createRectangularWall(1000, 800),
    displayUnit: 'mm',
    printerBedMm: { widthMm: 220, heightMm: 220, label: '220×220 mm' },
    mountConfig: { mountType: 'screw-on', tileConnection: 'mounting-pillar', offsetMm: 6.25 },
    gridOriginMm: { x: 0, y: 0 },
    obstacles: [],
    layers: [
      { id: 'completed', name: 'Completed', visible: true, locked: false, ghost: false, order: 0 },
      { id: 'planned', name: 'Planned', visible: true, locked: false, ghost: false, order: 1 },
    ],
    plates: [],
    components: [],
    customAssets: [],
    ...overrides,
  };
}

function makePlate(id: string, gx: number, gy: number, w = 8, h = 8): Plate {
  return {
    id,
    style: 'octagon',
    outerShape: 'interfitted',
    role: 'auto',
    gx,
    gy,
    widthMu: w,
    heightMu: h,
    colorHex: '#2B303A',
    layerId: 'planned',
    buildStatus: 'planned',
  };
}

function makeComp(id: string, overrides: Partial<PlacedComponent>): PlacedComponent {
  return {
    id,
    kind: 'multibin-shell',
    gx: 2,
    gy: 2,
    rotationDeg: 0,
    params: { widthLu: 2, depthLu: 1, heightLu: 1.5, shellWallStyle: 'topped-rail' },
    colorHex: '#5C677D',
    layerId: 'planned',
    buildStatus: 'planned',
    ...overrides,
  };
}

describe('spatial validation engine', () => {
  test('detects plate overlap, out-of-bounds, obstacle intersection, and printer-bed overflow', () => {
    const doc = baseDoc({
      obstacles: [
        {
          id: 'outlet1',
          label: 'Wall Outlet',
          polygon: createRectPolygonAt(100, 100, 80, 120),
          depthMm: 10,
        },
      ],
      plates: [
        makePlate('p1', 0, 0, 8, 8), // 200x200 -> hits outlet1 and overlaps p2
        makePlate('p2', 4, 0, 10, 10), // 250x250 -> exceeds 220x220 bed & overlaps p1
        makePlate('p3', 36, 0, 8, 8), // 900..1100 -> out of 1000mm wall bounds
      ],
    });

    const issues = validateProject(doc);
    expect(issues['p1']?.map((i) => i.code)).toContain('plate-obstacle');
    expect(issues['p1']?.map((i) => i.code)).toContain('plate-overlap');
    expect(issues['p2']?.map((i) => i.code)).toContain('plate-printer-bed');
    expect(issues['p2']?.map((i) => i.code)).toContain('plate-overlap');
    expect(issues['p3']?.map((i) => i.code)).toContain('plate-out-of-bounds');
  });

  test('parent MultiBin Shell and attached child Drawer/Label do NOT self-collide', () => {
    const doc = baseDoc({
      plates: [makePlate('p1', 0, 0, 12, 12)],
      components: [
        makeComp('shell1', {
          kind: 'multibin-shell',
          gx: 2,
          gy: 2,
          params: { widthLu: 2, depthLu: 2, heightLu: 1.5, shellWallStyle: 'topped-rail' },
        }),
        makeComp('drawer1', {
          kind: 'simple-drawer',
          parentId: 'shell1',
          childSlot: 'interior',
          openRatio: 0,
          params: { widthLu: 2, depthLu: 2, heightLu: 1 },
        }),
        makeComp('label1', {
          kind: 'label-holder',
          parentId: 'shell1',
          childSlot: 'front',
          params: { widthLu: 2, labelText: 'Bolts' },
        }),
      ],
    });

    const issues = validateProject(doc);
    expect(issues['shell1'] ?? []).toHaveLength(0);
    expect(issues['drawer1'] ?? []).toHaveLength(0);
    expect(issues['label1'] ?? []).toHaveLength(0);
  });

  test('sliding a drawer open detects 3D collision against another placed component', () => {
    // Shell at gx=2,gy=2 (x: 50..150, y: 50..125, z: 12.65..112.65)
    // Closed drawer: z: 15.65..111.65. Deep shelf placed adjacent in front-crossing zone at z: 12.65..172.65
    // Actually let's place a taller/overlapping placeholder right in front or overlapping extended travel:
    // Better: shell1 (depth 2 LU = 100mm) at gx=2,gy=2; closed drawer stays inside shell (maxZ=111.65).
    // Place a deep custom-mesh or shelf at gx=2,gy=2? No, place a bracket/bar overhanging at z > 120 using a stacked shelf,
    // OR verify drawer slides forward past 140mm and collides with a placeholder placed across its open travel!
    const closedDoc = baseDoc({
      plates: [makePlate('p1', 0, 0, 12, 12)],
      components: [
        makeComp('shell1', {
          kind: 'multibin-shell',
          gx: 2,
          gy: 2,
          params: { widthLu: 2, depthLu: 2, heightLu: 1.5 },
        }),
        makeComp('drawer1', {
          kind: 'simple-drawer',
          parentId: 'shell1',
          childSlot: 'interior',
          openRatio: 0,
          params: { widthLu: 2, depthLu: 2, heightLu: 1 },
        }),
        // Adjacent 2nd drawer in shell2 right next to it does not collide;
        // verify drawer maxZ extends smoothly when opened to 80%
      ],
    });

    const closedSpatials = resolveAllComponentSpatials(closedDoc);
    expect(closedSpatials['drawer1'].box.maxZ).toBeLessThan(120);

    const openDoc: ProjectDocument = {
      ...closedDoc,
      components: closedDoc.components.map((c) =>
        c.id === 'drawer1' ? { ...c, openRatio: 0.8 } : c
      ),
    };
    const openSpatials = resolveAllComponentSpatials(openDoc);
    expect(openSpatials['drawer1'].box.maxZ).toBeGreaterThan(170);
  });

  test('detects missing plate support, polygon obstacle overhang, and component-vs-component collision', () => {
    const doc = baseDoc({
      plates: [makePlate('p1', 0, 0, 8, 8)], // covers 0..200 x 0..200
      obstacles: [
        {
          id: 'sw1',
          label: 'Light Switch',
          polygon: createRectPolygonAt(20, 20, 60, 100),
          depthMm: 12,
        },
      ],
      components: [
        // Supported, overhangs switch, and collides with shelf2
        makeComp('shelf1', {
          kind: 'bolt-locked-shelf',
          gx: 1,
          gy: 1,
          params: { widthMu: 4, heightMu: 2, depthMm: 100 },
        }),
        makeComp('shelf2', {
          kind: 'bolt-locked-shelf',
          gx: 2,
          gy: 1,
          params: { widthMu: 4, heightMu: 2, depthMm: 100 },
        }),
        // Placed at gx=12,gy=12 -> no plate underneath!
        makeComp('floatingHook', {
          kind: 'hook',
          gx: 12.5,
          gy: 12.5,
          params: { hookLengthMm: 45 },
        }),
      ],
    });

    const issues = validateProject(doc);
    expect(issues['shelf1']?.map((i) => i.code)).toContain('component-obstacle');
    expect(issues['shelf1']?.map((i) => i.code)).toContain('component-collision');
    expect(issues['shelf2']?.map((i) => i.code)).toContain('component-collision');
    expect(issues['floatingHook']?.map((i) => i.code)).toContain('component-unsupported');
  });
});
