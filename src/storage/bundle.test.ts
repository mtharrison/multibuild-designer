import { describe, expect, test } from 'bun:test';
import { createDefaultProject } from '../store/useProjectStore';
import { exportProjectBundle, importProjectBundle, sanitizeBundleFileName } from './bundle';
import { loadActiveProject, loadMeshBinary, saveActiveProject, saveMeshBinary } from './db';

describe('persistence and .mbdesign.zip bundle round-trip', () => {
  test('saves and loads project and mesh binaries via storage layer', async () => {
    const project = createDefaultProject();
    project.name = 'Garage Wall';
    await saveActiveProject(project);
    const loaded = await loadActiveProject();
    expect(loaded?.name).toBe('Garage Wall');

    const rawBytes = new TextEncoder().encode('solid test\nendsolid test').buffer;
    await saveMeshBinary('asset-1', rawBytes, 'stl');
    const loadedMesh = await loadMeshBinary('asset-1');
    expect(loadedMesh?.format).toBe('stl');
    expect(new Uint8Array(loadedMesh!.buffer)).toEqual(new Uint8Array(rawBytes));
  });

  test('exports and imports a complete .mbdesign.zip with parent-child MultiBin and binary STL assets', async () => {
    const project = createDefaultProject();
    project.name = 'Desk Pegboard Pro';
    project.plates.push({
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
    });
    project.components.push(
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
        id: 'dr1',
        kind: 'simple-drawer',
        gx: 2,
        gy: 2,
        rotationDeg: 0,
        parentId: 'sh1',
        childSlot: 'interior',
        openRatio: 0.5,
        params: { widthLu: 2, depthLu: 1, heightLu: 1 },
        colorHex: '#F97316',
        layerId: 'planned',
        buildStatus: 'printed',
      },
      {
        id: 'c1',
        kind: 'custom-mesh',
        gx: 6,
        gy: 4,
        rotationDeg: 90,
        params: {},
        customAssetId: 'stl-mount-1',
        colorHex: '#2563EB',
        layerId: 'planned',
        buildStatus: 'planned',
      }
    );
    project.customAssets.push({
      id: 'stl-mount-1',
      name: 'Router Mount',
      format: 'stl',
      fileName: 'router.stl',
      sourceUnit: 'mm',
      unitScale: 1,
      rotationDeg: [90, 0, 0],
      alignBackFace: true,
      anchorOffsetMm: [0, 0],
      attachmentMode: 'multihole',
      boundsMm: [80, 60, 40],
      triangleCount: 256,
      createdAt: 12345,
    });

    const stlPayload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).buffer;

    const zipBytes = await exportProjectBundle(project, async (id) =>
      id === 'stl-mount-1' ? { buffer: stlPayload, format: 'stl' } : null
    );
    expect(zipBytes.byteLength).toBeGreaterThan(100);

    const restored = await importProjectBundle(zipBytes);
    expect(restored.project.name).toBe('Desk Pegboard Pro');
    expect(restored.project.plates).toHaveLength(1);
    expect(restored.project.components).toHaveLength(3);
    expect(restored.project.components.find((c) => c.id === 'dr1')?.parentId).toBe('sh1');
    expect(restored.project.components.find((c) => c.id === 'dr1')?.openRatio).toBe(0.5);
    expect(restored.project.customAssets[0].name).toBe('Router Mount');

    const restoredBin = restored.binaries['stl-mount-1'];
    expect(restoredBin).toBeDefined();
    expect(restoredBin.format).toBe('stl');
    expect(new Uint8Array(restoredBin.buffer)).toEqual(new Uint8Array(stlPayload));

    expect(sanitizeBundleFileName('Desk Pegboard Pro!')).toBe('desk-pegboard-pro.mbdesign.zip');
  });

  test('rejects invalid zip files cleanly', async () => {
    const garbage = new TextEncoder().encode('not a zip file');
    await expect(importProjectBundle(garbage)).rejects.toThrow('valid .mbdesign.zip');
  });
});
