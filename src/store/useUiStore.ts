import { create } from 'zustand';
import { DEFAULT_COMPONENT_COLOR, DEFAULT_PLATE_COLOR } from '../domain/filamentPalette';
import type {
  BuildStatus,
  CatalogSubsystem,
  CatalogTier,
  ComponentKind,
  ComponentParams,
  PlateOuterShape,
  PlateRole,
  PlateStyle,
  Vec3,
} from '../domain/types';

export type ActiveTool =
  | 'select'
  | 'wall-edit'
  | 'place-plate'
  | 'place-component'
  | 'place-custom'
  | 'ruler';

export type ViewMode = '2d' | '3d';
export type StatusVisualizationMode = 'by-layer' | 'by-status';
export type SidebarTab = 'wall' | 'plates' | 'catalog' | 'my-parts';

export interface ActivePlatePreset {
  style: PlateStyle;
  outerShape: PlateOuterShape;
  role: PlateRole;
  widthMu: number;
  heightMu: number;
}

export interface ActiveComponentPreset {
  kind: ComponentKind;
  params: ComponentParams;
}

export interface UiStoreState {
  viewMode: ViewMode;
  activeTool: ActiveTool;
  sidebarTab: SidebarTab;
  catalogTier: CatalogTier;
  catalogSubsystem: CatalogSubsystem | 'all';
  catalogSearch: string;
  statusVisualization: StatusVisualizationMode;
  showGrid: boolean;

  selectedIds: string[];
  selectedEntityKind: 'plate' | 'component' | 'obstacle' | 'reference' | null;
  activeLayerId: string;
  activePlateColorHex: string;
  activeComponentColorHex: string;

  platePreset: ActivePlatePreset;
  componentPreset: ActiveComponentPreset;
  activeCustomAssetId: string | null;

  rulerPoints: Vec3[];

  // Panels & Modals
  bomOpen: boolean;
  bomStatusFilter: 'all' | BuildStatus;
  bomLayerFilter: string[]; // empty => all layers
  importModalOpen: boolean;
  editingAssetId: string | null;
  toastMessage: string | null;

  // Actions
  setViewMode: (mode: ViewMode) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setCatalogTier: (tier: CatalogTier) => void;
  setCatalogSubsystem: (sub: CatalogSubsystem | 'all') => void;
  setCatalogSearch: (q: string) => void;
  setStatusVisualization: (mode: StatusVisualizationMode) => void;
  setShowGrid: (show: boolean) => void;

  setSelection: (
    ids: string[],
    kind?: 'plate' | 'component' | 'obstacle' | 'reference' | null
  ) => void;
  toggleSelection: (
    id: string,
    kind: 'plate' | 'component' | 'obstacle' | 'reference'
  ) => void;
  clearSelection: () => void;

  setActiveLayerId: (layerId: string) => void;
  setActivePlateColorHex: (hex: string) => void;
  setActiveComponentColorHex: (hex: string) => void;

  setPlatePreset: (patch: Partial<ActivePlatePreset>) => void;
  setComponentPreset: (kind: ComponentKind, params?: ComponentParams) => void;
  updateComponentPresetParams: (patch: Partial<ComponentParams>) => void;
  setActiveCustomAssetId: (assetId: string | null) => void;

  addRulerPoint: (pt: Vec3) => void;
  clearRuler: () => void;

  setBomOpen: (open: boolean) => void;
  setBomStatusFilter: (filter: 'all' | BuildStatus) => void;
  setBomLayerFilter: (layerIds: string[]) => void;
  openImportModal: (editingAssetId?: string | null) => void;
  closeImportModal: () => void;
  showToast: (msg: string | null) => void;
}

export const useUiStore = create<UiStoreState>((set) => ({
  viewMode: '3d',
  activeTool: 'select',
  sidebarTab: 'plates',
  catalogTier: 'core',
  catalogSubsystem: 'all',
  catalogSearch: '',
  statusVisualization: 'by-layer',
  showGrid: true,

  selectedIds: [],
  selectedEntityKind: null,
  activeLayerId: 'planned',
  activePlateColorHex: DEFAULT_PLATE_COLOR,
  activeComponentColorHex: DEFAULT_COMPONENT_COLOR,

  platePreset: {
    style: 'octagon',
    outerShape: 'interfitted',
    role: 'auto',
    widthMu: 8,
    heightMu: 8,
  },

  componentPreset: {
    kind: 'multibin-shell',
    params: { widthLu: 2, depthLu: 1, heightLu: 1.5, shellWallStyle: 'topped-rail' },
  },

  activeCustomAssetId: null,
  rulerPoints: [],

  bomOpen: false,
  bomStatusFilter: 'all',
  bomLayerFilter: [],
  importModalOpen: false,
  editingAssetId: null,
  toastMessage: null,

  setViewMode: (viewMode) => set({ viewMode }),
  setActiveTool: (activeTool) =>
    set((s) => ({
      activeTool,
      rulerPoints: activeTool === 'ruler' ? s.rulerPoints : [],
    })),
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  setCatalogTier: (catalogTier) => set({ catalogTier }),
  setCatalogSubsystem: (catalogSubsystem) => set({ catalogSubsystem }),
  setCatalogSearch: (catalogSearch) => set({ catalogSearch }),
  setStatusVisualization: (statusVisualization) => set({ statusVisualization }),
  setShowGrid: (showGrid) => set({ showGrid }),

  setSelection: (selectedIds, kind = null) =>
    set({
      selectedIds,
      selectedEntityKind: selectedIds.length > 0 ? kind : null,
    }),

  toggleSelection: (id, kind) =>
    set((s) => {
      const exists = s.selectedIds.includes(id);
      const nextIds = exists
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id];
      return {
        selectedIds: nextIds,
        selectedEntityKind: nextIds.length > 0 ? kind : null,
      };
    }),

  clearSelection: () => set({ selectedIds: [], selectedEntityKind: null }),

  setActiveLayerId: (activeLayerId) => set({ activeLayerId }),
  setActivePlateColorHex: (activePlateColorHex) => set({ activePlateColorHex }),
  setActiveComponentColorHex: (activeComponentColorHex) => set({ activeComponentColorHex }),

  setPlatePreset: (patch) =>
    set((s) => ({
      platePreset: { ...s.platePreset, ...patch },
    })),

  setComponentPreset: (kind, params) =>
    set({
      componentPreset: { kind, params: params ?? {} },
      activeTool: 'place-component',
    }),

  updateComponentPresetParams: (patch) =>
    set((s) => ({
      componentPreset: {
        ...s.componentPreset,
        params: { ...s.componentPreset.params, ...patch },
      },
    })),

  setActiveCustomAssetId: (activeCustomAssetId) =>
    set({
      activeCustomAssetId,
      activeTool: activeCustomAssetId ? 'place-custom' : 'select',
    }),

  addRulerPoint: (pt) =>
    set((s) => ({
      rulerPoints: s.rulerPoints.length >= 2 ? [pt] : [...s.rulerPoints, pt],
    })),

  clearRuler: () => set({ rulerPoints: [] }),

  setBomOpen: (bomOpen) => set({ bomOpen }),
  setBomStatusFilter: (bomStatusFilter) => set({ bomStatusFilter }),
  setBomLayerFilter: (bomLayerFilter) => set({ bomLayerFilter }),
  openImportModal: (editingAssetId = null) =>
    set({ importModalOpen: true, editingAssetId }),
  closeImportModal: () => set({ importModalOpen: false, editingAssetId: null }),
  showToast: (toastMessage) => set({ toastMessage }),
}));
