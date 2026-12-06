import { create } from 'zustand';
import { getCatalogItem } from '../domain/catalog';
import { DEFAULT_COMPONENT_COLOR, DEFAULT_PLATE_COLOR } from '../domain/filamentPalette';
import {
  createRectangularWall,
  createRectPolygonAt,
  isValidSimplePolygon,
  normalizeCCW,
} from '../domain/polygon';
import type {
  BuildStatus,
  ComponentKind,
  ComponentParams,
  CustomMeshAssetMeta,
  DisplayUnit,
  Layer,
  MountConfig,
  PlacedComponent,
  Plate,
  PlateOuterShape,
  PlateRole,
  PlateStyle,
  Point2D,
  PrinterBedConfig,
  ProjectDocument,
  ShellChildSlot,
  WallObstacle,
} from '../domain/types';
import { clampPlateDimensionMu } from '../domain/units';

const MAX_HISTORY = 100;

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultProject(): ProjectDocument {
  return {
    id: makeId('proj'),
    name: 'My MultiBuild Wall',
    schemaVersion: 1,
    updatedAt: Date.now(),
    wallPolygon: createRectangularWall(1400, 900),
    displayUnit: 'mm',
    printerBedMm: {
      widthMm: 220,
      heightMm: 220,
      label: '220×220 mm',
    },
    mountConfig: {
      mountType: 'screw-on',
      tileConnection: 'mounting-pillar',
      offsetMm: 6.25,
    },
    gridOriginMm: { x: 50, y: 50 },
    obstacles: [],
    layers: [
      { id: 'completed', name: 'Completed', visible: true, locked: false, ghost: false, order: 0 },
      { id: 'planned', name: 'Planned', visible: true, locked: false, ghost: true, order: 1 },
    ],
    plates: [],
    components: [],
    customAssets: [],
  };
}

export function getDescendantComponentIds(
  components: PlacedComponent[],
  rootIds: string[]
): Set<string> {
  const result = new Set<string>();
  const queue = [...rootIds];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const c of components) {
      if (c.parentId === current && !result.has(c.id)) {
        result.add(c.id);
        queue.push(c.id);
      }
    }
  }
  return result;
}

export function isLayerLockedInDoc(doc: ProjectDocument, layerId: string): boolean {
  return Boolean(doc.layers.find((l) => l.id === layerId)?.locked);
}

interface MutationOptions {
  recordHistory?: boolean;
  force?: boolean;
}

export interface ProjectStoreState {
  past: ProjectDocument[];
  present: ProjectDocument;
  future: ProjectDocument[];
  batchSnapshot: ProjectDocument | null;

  // History & Document lifecycle
  loadDocument: (doc: ProjectDocument) => void;
  resetProject: () => void;
  setProjectName: (name: string) => void;
  beginBatch: () => void;
  endBatch: () => void;
  undo: () => void;
  redo: () => void;

  // Wall & Settings
  setWallPolygon: (poly: Point2D[], opts?: MutationOptions) => boolean;
  setDisplayUnit: (unit: DisplayUnit) => void;
  setPrinterBed: (bed: PrinterBedConfig) => void;
  setMountConfig: (patch: Partial<MountConfig>) => void;
  setGridOrigin: (origin: Point2D, opts?: MutationOptions) => void;

  // Obstacles (polygon keep-out zones)
  addObstacle: (obs: Omit<WallObstacle, 'id'>) => string;
  updateObstacle: (id: string, patch: Partial<Omit<WallObstacle, 'id'>>, opts?: MutationOptions) => void;
  setObstaclePolygon: (id: string, poly: Point2D[], opts?: MutationOptions) => boolean;
  deleteObstacle: (id: string) => void;

  // Layers
  addLayer: (name: string) => string;
  updateLayer: (id: string, patch: Partial<Omit<Layer, 'id'>>) => void;
  reorderLayer: (id: string, direction: 'up' | 'down') => void;
  deleteLayer: (id: string, mode: 'reassign' | 'delete', fallbackLayerId?: string) => boolean;

  // Plates
  addPlate: (plate: {
    style: PlateStyle;
    outerShape: PlateOuterShape;
    role: PlateRole;
    gx: number;
    gy: number;
    widthMu: number;
    heightMu: number;
    colorHex?: string;
    layerId: string;
    buildStatus?: BuildStatus;
  }) => string;
  updatePlate: (id: string, patch: Partial<Omit<Plate, 'id'>>, opts?: MutationOptions) => boolean;
  duplicatePlates: (ids: string[]) => string[];
  deletePlates: (ids: string[], opts?: MutationOptions) => void;

  // Components
  addComponent: (comp: {
    kind: ComponentKind;
    gx: number;
    gy: number;
    rotationDeg?: 0 | 90 | 180 | 270;
    params?: ComponentParams;
    parentId?: string | null;
    childSlot?: ShellChildSlot;
    customAssetId?: string;
    label?: string;
    colorHex?: string;
    layerId: string;
    buildStatus?: BuildStatus;
  }) => string;
  updateComponent: (
    id: string,
    patch: Partial<Omit<PlacedComponent, 'id'>>,
    opts?: MutationOptions
  ) => boolean;
  setDrawerOpenRatio: (id: string, ratio: number, opts?: MutationOptions) => void;
  rotateComponent: (id: string) => boolean;
  duplicateComponents: (ids: string[]) => string[];
  deleteComponents: (ids: string[], opts?: MutationOptions) => void;
  detachComponentFromParent: (id: string) => void;

  // Multi-item batch operations
  assignItemsColor: (ids: string[], colorHex: string) => void;
  assignItemsBuildStatus: (ids: string[], status: BuildStatus) => void;
  assignItemsLayer: (ids: string[], targetLayerId: string) => void;

  // Custom Assets
  addCustomAsset: (asset: CustomMeshAssetMeta) => void;
  updateCustomAsset: (id: string, patch: Partial<Omit<CustomMeshAssetMeta, 'id'>>) => void;
  deleteCustomAsset: (id: string) => void;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => {
  const commit = (
    updater: (doc: ProjectDocument) => ProjectDocument,
    opts: MutationOptions = {}
  ) => {
    const { recordHistory = true } = opts;
    set((state) => {
      const next = updater(state.present);
      if (next === state.present) return state;
      const stamped: ProjectDocument = { ...next, updatedAt: Date.now() };
      if (!recordHistory || state.batchSnapshot !== null) {
        return { present: stamped };
      }
      const nextPast = [...state.past, state.present].slice(-MAX_HISTORY);
      return {
        past: nextPast,
        present: stamped,
        future: [],
      };
    });
  };

  return {
    past: [],
    present: createDefaultProject(),
    future: [],
    batchSnapshot: null,

    loadDocument: (doc) => {
      // Gracefully migrate legacy rectangular obstacles (xMm/yMm/widthMm/heightMm) from prior IndexedDB saves
      const migratedObstacles: WallObstacle[] = (doc.obstacles ?? []).map((raw) => {
        const legacy = raw as WallObstacle & {
          xMm?: number;
          yMm?: number;
          widthMm?: number;
          heightMm?: number;
        };
        if (Array.isArray(legacy.polygon) && legacy.polygon.length >= 3) {
          return {
            id: legacy.id,
            label: legacy.label || 'Obstacle',
            polygon: normalizeCCW(legacy.polygon),
            depthMm: legacy.depthMm ?? 10,
          };
        }
        return {
          id: legacy.id,
          label: legacy.label || 'Obstacle',
          polygon: createRectPolygonAt(
            legacy.xMm ?? 200,
            legacy.yMm ?? 200,
            legacy.widthMm ?? 120,
            legacy.heightMm ?? 120
          ),
          depthMm: legacy.depthMm ?? 10,
        };
      });
      set({
        past: [],
        present: {
          ...doc,
          obstacles: migratedObstacles,
          updatedAt: doc.updatedAt || Date.now(),
        },
        future: [],
        batchSnapshot: null,
      });
    },

    resetProject: () =>
      set({
        past: [],
        present: createDefaultProject(),
        future: [],
        batchSnapshot: null,
      }),

    setProjectName: (name) =>
      commit((doc) => ({ ...doc, name: name.trim() || 'Untitled Wall' })),

    beginBatch: () =>
      set((state) => ({
        batchSnapshot: state.batchSnapshot ?? state.present,
      })),

    endBatch: () =>
      set((state) => {
        if (!state.batchSnapshot) return state;
        if (state.batchSnapshot === state.present) {
          return { batchSnapshot: null };
        }
        const nextPast = [...state.past, state.batchSnapshot].slice(-MAX_HISTORY);
        return {
          past: nextPast,
          future: [],
          batchSnapshot: null,
        };
      }),

    undo: () =>
      set((state) => {
        if (state.past.length === 0) return state;
        const previous = state.past[state.past.length - 1];
        const nextPast = state.past.slice(0, -1);
        return {
          past: nextPast,
          present: previous,
          future: [state.present, ...state.future].slice(0, MAX_HISTORY),
          batchSnapshot: null,
        };
      }),

    redo: () =>
      set((state) => {
        if (state.future.length === 0) return state;
        const next = state.future[0];
        const nextFuture = state.future.slice(1);
        return {
          past: [...state.past, state.present].slice(-MAX_HISTORY),
          present: next,
          future: nextFuture,
          batchSnapshot: null,
        };
      }),

    setWallPolygon: (poly, opts) => {
      if (!isValidSimplePolygon(poly)) return false;
      const normalized = normalizeCCW(poly);
      commit((doc) => ({ ...doc, wallPolygon: normalized }), opts);
      return true;
    },

    setDisplayUnit: (displayUnit) =>
      commit((doc) => ({ ...doc, displayUnit })),

    setPrinterBed: (printerBedMm) =>
      commit((doc) => ({ ...doc, printerBedMm })),

    setMountConfig: (patch) =>
      commit((doc) => ({
        ...doc,
        mountConfig: { ...doc.mountConfig, ...patch },
      })),

    setGridOrigin: (gridOriginMm, opts) =>
      commit((doc) => ({ ...doc, gridOriginMm }), opts),

    addObstacle: (obs) => {
      const id = makeId('obs');
      const poly = isValidSimplePolygon(obs.polygon)
        ? normalizeCCW(obs.polygon)
        : createRectPolygonAt(200, 200, 120, 120);
      commit((doc) => ({
        ...doc,
        obstacles: [...doc.obstacles, { ...obs, id, polygon: poly }],
      }));
      return id;
    },

    updateObstacle: (id, patch, opts) =>
      commit(
        (doc) => ({
          ...doc,
          obstacles: doc.obstacles.map((o) => (o.id === id ? { ...o, ...patch } : o)),
        }),
        opts
      ),

    setObstaclePolygon: (id, poly, opts) => {
      if (!isValidSimplePolygon(poly)) return false;
      const normalized = normalizeCCW(poly);
      commit(
        (doc) => ({
          ...doc,
          obstacles: doc.obstacles.map((o) =>
            o.id === id ? { ...o, polygon: normalized } : o
          ),
        }),
        opts
      );
      return true;
    },

    deleteObstacle: (id) =>
      commit((doc) => ({
        ...doc,
        obstacles: doc.obstacles.filter((o) => o.id !== id),
      })),

    addLayer: (name) => {
      const id = makeId('layer');
      commit((doc) => {
        const maxOrder = doc.layers.reduce((m, l) => Math.max(m, l.order), -1);
        return {
          ...doc,
          layers: [
            ...doc.layers,
            {
              id,
              name: name.trim() || `Layer ${doc.layers.length + 1}`,
              visible: true,
              locked: false,
              ghost: false,
              order: maxOrder + 1,
            },
          ],
        };
      });
      return id;
    },

    updateLayer: (id, patch) =>
      commit((doc) => ({
        ...doc,
        layers: doc.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      })),

    reorderLayer: (id, direction) =>
      commit((doc) => {
        const sorted = [...doc.layers].sort((a, b) => a.order - b.order);
        const idx = sorted.findIndex((l) => l.id === id);
        if (idx === -1) return doc;
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= sorted.length) return doc;
        const next = [...sorted];
        [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
        return {
          ...doc,
          layers: next.map((l, order) => ({ ...l, order })),
        };
      }),

    deleteLayer: (id, mode, fallbackLayerId) => {
      const doc = get().present;
      if (doc.layers.length <= 1) return false;
      const remaining = doc.layers.filter((l) => l.id !== id);
      if (remaining.length === doc.layers.length) return false;
      const targetFallback =
        fallbackLayerId && remaining.some((l) => l.id === fallbackLayerId)
          ? fallbackLayerId
          : remaining[0].id;

      commit((current) => {
        const nextLayers = current.layers
          .filter((l) => l.id !== id)
          .map((l, idx) => ({ ...l, order: idx }));

        if (mode === 'reassign') {
          return {
            ...current,
            layers: nextLayers,
            plates: current.plates.map((p) =>
              p.layerId === id ? { ...p, layerId: targetFallback } : p
            ),
            components: current.components.map((c) =>
              c.layerId === id ? { ...c, layerId: targetFallback } : c
            ),
          };
        } else {
          const removingCompIds = current.components
            .filter((c) => c.layerId === id)
            .map((c) => c.id);
          const descendants = getDescendantComponentIds(current.components, removingCompIds);
          const removeSet = new Set([...removingCompIds, ...descendants]);
          return {
            ...current,
            layers: nextLayers,
            plates: current.plates.filter((p) => p.layerId !== id),
            components: current.components.filter((c) => !removeSet.has(c.id)),
          };
        }
      });
      return true;
    },

    addPlate: (input) => {
      const id = makeId('plate');
      const widthMu = clampPlateDimensionMu(input.widthMu, input.style);
      const heightMu = clampPlateDimensionMu(input.heightMu, input.style);
      commit((doc) => {
        const layerExists = doc.layers.some((l) => l.id === input.layerId);
        const layerId = layerExists ? input.layerId : doc.layers[0].id;
        return {
          ...doc,
          plates: [
            ...doc.plates,
            {
              id,
              style: input.style,
              outerShape: input.outerShape,
              role: input.role,
              gx: Math.round(input.gx),
              gy: Math.round(input.gy),
              widthMu,
              heightMu,
              colorHex: input.colorHex ?? DEFAULT_PLATE_COLOR,
              layerId,
              buildStatus: input.buildStatus ?? 'planned',
            },
          ],
        };
      });
      return id;
    },

    updatePlate: (id, patch, opts = {}) => {
      const doc = get().present;
      const plate = doc.plates.find((p) => p.id === id);
      if (!plate) return false;
      if (!opts.force && isLayerLockedInDoc(doc, plate.layerId)) return false;

      commit((current) => {
        return {
          ...current,
          plates: current.plates.map((p) => {
            if (p.id !== id) return p;
            const style = patch.style ?? p.style;
            const widthMu =
              patch.widthMu !== undefined || patch.style !== undefined
                ? clampPlateDimensionMu(patch.widthMu ?? p.widthMu, style)
                : p.widthMu;
            const heightMu =
              patch.heightMu !== undefined || patch.style !== undefined
                ? clampPlateDimensionMu(patch.heightMu ?? p.heightMu, style)
                : p.heightMu;
            return {
              ...p,
              ...patch,
              style,
              widthMu,
              heightMu,
              gx: patch.gx !== undefined ? Math.round(patch.gx) : p.gx,
              gy: patch.gy !== undefined ? Math.round(patch.gy) : p.gy,
            };
          }),
        };
      }, opts);
      return true;
    },

    duplicatePlates: (ids) => {
      const created: string[] = [];
      commit((doc) => {
        const idSet = new Set(ids);
        const clones: Plate[] = [];
        for (const p of doc.plates) {
          if (!idSet.has(p.id)) continue;
          if (isLayerLockedInDoc(doc, p.layerId)) continue;
          const newId = makeId('plate');
          created.push(newId);
          clones.push({
            ...p,
            id: newId,
            gx: p.gx + p.widthMu,
          });
        }
        if (clones.length === 0) return doc;
        return { ...doc, plates: [...doc.plates, ...clones] };
      });
      return created;
    },

    deletePlates: (ids, opts = {}) =>
      commit((doc) => {
        const idSet = new Set(ids);
        const nextPlates = doc.plates.filter((p) => {
          if (!idSet.has(p.id)) return true;
          if (!opts.force && isLayerLockedInDoc(doc, p.layerId)) return true;
          return false;
        });
        if (nextPlates.length === doc.plates.length) return doc;
        return { ...doc, plates: nextPlates };
      }, opts),

    addComponent: (input) => {
      const id = makeId('comp');
      const catalogDef = getCatalogItem(input.kind);
      commit((doc) => {
        const parent = input.parentId
          ? doc.components.find((c) => c.id === input.parentId)
          : undefined;
        const layerId = parent
          ? parent.layerId
          : doc.layers.some((l) => l.id === input.layerId)
            ? input.layerId
            : doc.layers[0].id;
        const mergedParams: ComponentParams = {
          ...(catalogDef?.defaultParams ?? {}),
          ...(input.params ?? {}),
        };
        // If attaching to a MultiBin shell, default child widthLu/depthLu to match parent shell when unspecified
        if (parent && input.params?.widthLu === undefined && parent.params.widthLu !== undefined) {
          mergedParams.widthLu = parent.params.widthLu;
        }
        if (parent && input.params?.depthLu === undefined && parent.params.depthLu !== undefined) {
          mergedParams.depthLu = parent.params.depthLu;
        }
        const placed: PlacedComponent = {
          id,
          kind: input.kind,
          label: input.label,
          gx: parent ? parent.gx : input.gx,
          gy: parent ? parent.gy : input.gy,
          rotationDeg: input.rotationDeg ?? 0,
          params: mergedParams,
          parentId: parent ? parent.id : null,
          childSlot: parent ? (input.childSlot ?? catalogDef?.childSlot ?? 'interior') : undefined,
          openRatio: catalogDef?.isDrawer ? 0 : undefined,
          customAssetId: input.customAssetId,
          colorHex: input.colorHex ?? DEFAULT_COMPONENT_COLOR,
          layerId,
          buildStatus: input.buildStatus ?? 'planned',
        };
        return {
          ...doc,
          components: [...doc.components, placed],
        };
      });
      return id;
    },

    updateComponent: (id, patch, opts = {}) => {
      const doc = get().present;
      const comp = doc.components.find((c) => c.id === id);
      if (!comp) return false;
      if (!opts.force && isLayerLockedInDoc(doc, comp.layerId)) return false;

      commit((current) => {
        const target = current.components.find((c) => c.id === id);
        if (!target) return current;
        const moved =
          (patch.gx !== undefined && patch.gx !== target.gx) ||
          (patch.gy !== undefined && patch.gy !== target.gy);
        const reLayered = patch.layerId !== undefined && patch.layerId !== target.layerId;
        const descendants =
          moved || reLayered ? getDescendantComponentIds(current.components, [id]) : new Set<string>();

        const nextGx = patch.gx ?? target.gx;
        const nextGy = patch.gy ?? target.gy;
        const nextLayerId = patch.layerId ?? target.layerId;

        return {
          ...current,
          components: current.components.map((c) => {
            if (c.id === id) {
              return {
                ...c,
                ...patch,
                params: patch.params ? { ...c.params, ...patch.params } : c.params,
              };
            }
            if (descendants.has(c.id)) {
              return {
                ...c,
                gx: moved ? nextGx : c.gx,
                gy: moved ? nextGy : c.gy,
                layerId: reLayered ? nextLayerId : c.layerId,
              };
            }
            return c;
          }),
        };
      }, opts);
      return true;
    },

    setDrawerOpenRatio: (id, ratio, opts = {}) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      commit(
        (doc) => ({
          ...doc,
          components: doc.components.map((c) =>
            c.id === id ? { ...c, openRatio: clamped } : c
          ),
        }),
        opts
      );
    },

    rotateComponent: (id) => {
      const doc = get().present;
      const comp = doc.components.find((c) => c.id === id);
      if (!comp || isLayerLockedInDoc(doc, comp.layerId)) return false;
      const nextRot = (((comp.rotationDeg ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
      return get().updateComponent(id, { rotationDeg: nextRot });
    },

    duplicateComponents: (ids) => {
      const created: string[] = [];
      commit((doc) => {
        const rootSet = new Set(ids);
        // Only clone selected roots (plus their descendants) to avoid duplicating children twice
        const roots = doc.components.filter(
          (c) => rootSet.has(c.id) && (!c.parentId || !rootSet.has(c.parentId))
        );
        const clones: PlacedComponent[] = [];
        for (const root of roots) {
          if (isLayerLockedInDoc(doc, root.layerId)) continue;
          const descIds = getDescendantComponentIds(doc.components, [root.id]);
          const idMap = new Map<string, string>();
          const newRootId = makeId('comp');
          idMap.set(root.id, newRootId);
          created.push(newRootId);
          for (const dId of descIds) {
            idMap.set(dId, makeId('comp'));
          }

          clones.push({
            ...root,
            id: newRootId,
            gx: root.gx + 2,
            params: { ...root.params },
          });

          for (const c of doc.components) {
            if (!descIds.has(c.id)) continue;
            clones.push({
              ...c,
              id: idMap.get(c.id)!,
              parentId: c.parentId ? idMap.get(c.parentId) ?? c.parentId : null,
              gx: c.gx + 2,
              params: { ...c.params },
            });
          }
        }
        if (clones.length === 0) return doc;
        return { ...doc, components: [...doc.components, ...clones] };
      });
      return created;
    },

    deleteComponents: (ids, opts = {}) =>
      commit((doc) => {
        const allowedRoots = ids.filter((id) => {
          const c = doc.components.find((x) => x.id === id);
          if (!c) return false;
          if (!opts.force && isLayerLockedInDoc(doc, c.layerId)) return false;
          return true;
        });
        if (allowedRoots.length === 0) return doc;
        const descendants = getDescendantComponentIds(doc.components, allowedRoots);
        const removeSet = new Set([...allowedRoots, ...descendants]);
        return {
          ...doc,
          components: doc.components.filter((c) => !removeSet.has(c.id)),
        };
      }, opts),

    detachComponentFromParent: (id) =>
      commit((doc) => ({
        ...doc,
        components: doc.components.map((c) =>
          c.id === id ? { ...c, parentId: null, childSlot: undefined } : c
        ),
      })),

    assignItemsColor: (ids, colorHex) =>
      commit((doc) => {
        const idSet = new Set(ids);
        return {
          ...doc,
          plates: doc.plates.map((p) =>
            idSet.has(p.id) && !isLayerLockedInDoc(doc, p.layerId) ? { ...p, colorHex } : p
          ),
          components: doc.components.map((c) =>
            idSet.has(c.id) && !isLayerLockedInDoc(doc, c.layerId) ? { ...c, colorHex } : c
          ),
        };
      }),

    assignItemsBuildStatus: (ids, buildStatus) =>
      commit((doc) => {
        const idSet = new Set(ids);
        return {
          ...doc,
          plates: doc.plates.map((p) => (idSet.has(p.id) ? { ...p, buildStatus } : p)),
          components: doc.components.map((c) => (idSet.has(c.id) ? { ...c, buildStatus } : c)),
        };
      }),

    assignItemsLayer: (ids, targetLayerId) =>
      commit((doc) => {
        if (!doc.layers.some((l) => l.id === targetLayerId)) return doc;
        const idSet = new Set(ids);
        const compIds = doc.components.filter((c) => idSet.has(c.id)).map((c) => c.id);
        const descendants = getDescendantComponentIds(doc.components, compIds);
        return {
          ...doc,
          plates: doc.plates.map((p) => (idSet.has(p.id) ? { ...p, layerId: targetLayerId } : p)),
          components: doc.components.map((c) =>
            idSet.has(c.id) || descendants.has(c.id) ? { ...c, layerId: targetLayerId } : c
          ),
        };
      }),

    addCustomAsset: (asset) =>
      commit((doc) => ({
        ...doc,
        customAssets: [...doc.customAssets.filter((a) => a.id !== asset.id), asset],
      })),

    updateCustomAsset: (id, patch) =>
      commit((doc) => ({
        ...doc,
        customAssets: doc.customAssets.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      })),

    deleteCustomAsset: (id) =>
      commit((doc) => {
        const affectedCompIds = doc.components
          .filter((c) => c.customAssetId === id)
          .map((c) => c.id);
        const descendants = getDescendantComponentIds(doc.components, affectedCompIds);
        const removeSet = new Set([...affectedCompIds, ...descendants]);
        return {
          ...doc,
          customAssets: doc.customAssets.filter((a) => a.id !== id),
          components: doc.components.filter((c) => !removeSet.has(c.id)),
        };
      }),
  };
});
