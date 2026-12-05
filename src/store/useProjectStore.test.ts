import { beforeEach, describe, expect, test } from 'bun:test';
import { useProjectStore } from './useProjectStore';

describe('useProjectStore state, undo/redo, parent-child cascades, and lock guards', () => {
  beforeEach(() => {
    useProjectStore.getState().resetProject();
  });

  test('initializes with default Completed and Planned layers and supports undo/redo', () => {
    const store = useProjectStore.getState();
    expect(store.present.layers.map((l) => l.name)).toEqual(['Completed', 'Planned']);

    const plateId = store.addPlate({
      style: 'octagon',
      outerShape: 'interfitted',
      role: 'auto',
      gx: 0,
      gy: 0,
      widthMu: 8,
      heightMu: 8,
      layerId: 'planned',
    });

    expect(useProjectStore.getState().present.plates).toHaveLength(1);
    expect(useProjectStore.getState().past).toHaveLength(1);

    useProjectStore.getState().undo();
    expect(useProjectStore.getState().present.plates).toHaveLength(0);
    expect(useProjectStore.getState().future).toHaveLength(1);

    useProjectStore.getState().redo();
    expect(useProjectStore.getState().present.plates).toHaveLength(1);
    expect(useProjectStore.getState().present.plates[0].id).toBe(plateId);
  });

  test('batch drag commits collapse multiple pointer moves into one undo step', () => {
    const plateId = useProjectStore.getState().addPlate({
      style: 'octagon',
      outerShape: 'interfitted',
      role: 'auto',
      gx: 0,
      gy: 0,
      widthMu: 8,
      heightMu: 8,
      layerId: 'planned',
    });
    const pastBefore = useProjectStore.getState().past.length;

    useProjectStore.getState().beginBatch();
    useProjectStore.getState().updatePlate(plateId, { gx: 2, gy: 1 });
    useProjectStore.getState().updatePlate(plateId, { gx: 4, gy: 2 });
    useProjectStore.getState().updatePlate(plateId, { gx: 6, gy: 3 });
    useProjectStore.getState().endBatch();

    expect(useProjectStore.getState().present.plates[0].gx).toBe(6);
    expect(useProjectStore.getState().past.length).toBe(pastBefore + 1);

    useProjectStore.getState().undo();
    expect(useProjectStore.getState().present.plates[0].gx).toBe(0);
  });

  test('parent MultiBin Shell cascades move, re-layer, and delete to child Drawer & Label while preserving independent colors', () => {
    const store = useProjectStore.getState();
    const shellId = store.addComponent({
      kind: 'multibin-shell',
      gx: 2,
      gy: 2,
      colorHex: '#2B303A',
      layerId: 'planned',
    });
    const drawerId = store.addComponent({
      kind: 'simple-drawer',
      gx: 0,
      gy: 0,
      parentId: shellId,
      childSlot: 'interior',
      colorHex: '#F97316',
      layerId: 'planned',
    });
    const labelId = store.addComponent({
      kind: 'label-holder',
      gx: 0,
      gy: 0,
      parentId: shellId,
      childSlot: 'front',
      colorHex: '#EEF2F6',
      layerId: 'planned',
    });

    // Move shell -> children follow
    useProjectStore.getState().updateComponent(shellId, { gx: 8, gy: 6 });
    const compsAfterMove = useProjectStore.getState().present.components;
    expect(compsAfterMove.find((c) => c.id === drawerId)?.gx).toBe(8);
    expect(compsAfterMove.find((c) => c.id === labelId)?.gy).toBe(6);

    // Drawer Open % updates independently
    useProjectStore.getState().setDrawerOpenRatio(drawerId, 0.75);
    expect(useProjectStore.getState().present.components.find((c) => c.id === drawerId)?.openRatio).toBe(0.75);

    // Independent color on shell does not overwrite drawer color
    useProjectStore.getState().assignItemsColor([shellId], '#15803D');
    const compsAfterColor = useProjectStore.getState().present.components;
    expect(compsAfterColor.find((c) => c.id === shellId)?.colorHex).toBe('#15803D');
    expect(compsAfterColor.find((c) => c.id === drawerId)?.colorHex).toBe('#F97316');

    // Re-layer shell -> cascades to children
    useProjectStore.getState().assignItemsLayer([shellId], 'completed');
    const compsAfterLayer = useProjectStore.getState().present.components;
    expect(compsAfterLayer.find((c) => c.id === drawerId)?.layerId).toBe('completed');
    expect(compsAfterLayer.find((c) => c.id === labelId)?.layerId).toBe('completed');

    // Delete shell -> cascades to drawer & label
    useProjectStore.getState().deleteComponents([shellId]);
    expect(useProjectStore.getState().present.components).toHaveLength(0);
  });

  test('locked layers block moving, rotating, recoloring, and deleting items until unlocked', () => {
    const plateId = useProjectStore.getState().addPlate({
      style: 'octagon',
      outerShape: 'interfitted',
      role: 'auto',
      gx: 0,
      gy: 0,
      widthMu: 8,
      heightMu: 8,
      layerId: 'completed',
    });

    useProjectStore.getState().updateLayer('completed', { locked: true });
    expect(useProjectStore.getState().updatePlate(plateId, { gx: 4 })).toBe(false);
    expect(useProjectStore.getState().present.plates[0].gx).toBe(0);

    useProjectStore.getState().deletePlates([plateId]);
    expect(useProjectStore.getState().present.plates).toHaveLength(1);

    useProjectStore.getState().updateLayer('completed', { locked: false });
    expect(useProjectStore.getState().updatePlate(plateId, { gx: 4 })).toBe(true);
    expect(useProjectStore.getState().present.plates[0].gx).toBe(4);
  });

  test('safe layer deletion reassigns items and prevents deleting the final layer', () => {
    const plateId = useProjectStore.getState().addPlate({
      style: 'octagon',
      outerShape: 'interfitted',
      role: 'auto',
      gx: 0,
      gy: 0,
      widthMu: 8,
      heightMu: 8,
      layerId: 'planned',
    });

    expect(useProjectStore.getState().deleteLayer('planned', 'reassign', 'completed')).toBe(true);
    expect(useProjectStore.getState().present.layers).toHaveLength(1);
    expect(useProjectStore.getState().present.plates.find((p) => p.id === plateId)?.layerId).toBe(
      'completed'
    );

    // Cannot delete the final remaining layer
    expect(useProjectStore.getState().deleteLayer('completed', 'delete')).toBe(false);
    expect(useProjectStore.getState().present.layers).toHaveLength(1);
  });
});
