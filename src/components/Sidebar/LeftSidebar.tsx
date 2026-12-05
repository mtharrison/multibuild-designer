import { useState } from 'react';
import {
  Box,
  Cpu,
  Grid3X3,
  Plus,
  Search,
  Settings2,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { filterCatalog, getCatalogItem } from '../../domain/catalog';
import { FILAMENT_PALETTE } from '../../domain/filamentPalette';
import {
  createLShapedWall,
  createRectangularWall,
  createSlopedWall,
} from '../../domain/polygon';
import type {
  BeamShape,
  CatalogSubsystem,
  InsertStyle,
  MountOffsetMm,
  MountType,
  PlateOuterShape,
  PlateRole,
  PlateStyle,
  ShellWallStyle,
  TileConnectionType,
  TopStyle,
} from '../../domain/types';
import { displayToMm, formatLength, mmToDisplay } from '../../domain/units';
import { disposeCustomAssetGeometry } from '../../geometry/meshLoader';
import { deleteMeshBinary } from '../../storage/db';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore, type SidebarTab } from '../../store/useUiStore';

const PRINTER_BEDS = [
  { label: '180×180 mm (A1 Mini)', widthMm: 180, heightMm: 180 },
  { label: '220×220 mm (Prusa / Ender)', widthMm: 220, heightMm: 220 },
  { label: '256×256 mm (Bambu P1/X1)', widthMm: 256, heightMm: 256 },
  { label: '300×300 mm (Voron / CR-10)', widthMm: 300, heightMm: 300 },
];

export function LeftSidebar() {
  const doc = useProjectStore((s) => s.present);
  const setWallPolygon = useProjectStore((s) => s.setWallPolygon);
  const setGridOrigin = useProjectStore((s) => s.setGridOrigin);
  const setMountConfig = useProjectStore((s) => s.setMountConfig);
  const setPrinterBed = useProjectStore((s) => s.setPrinterBed);
  const addObstacle = useProjectStore((s) => s.addObstacle);
  const deleteObstacle = useProjectStore((s) => s.deleteObstacle);
  const addReferenceObject = useProjectStore((s) => s.addReferenceObject);
  const deleteReferenceObject = useProjectStore((s) => s.deleteReferenceObject);
  const deleteCustomAsset = useProjectStore((s) => s.deleteCustomAsset);

  const sidebarTab = useUiStore((s) => s.sidebarTab);
  const setSidebarTab = useUiStore((s) => s.setSidebarTab);
  const setActiveTool = useUiStore((s) => s.setActiveTool);
  const setViewMode = useUiStore((s) => s.setViewMode);
  const setSelection = useUiStore((s) => s.setSelection);
  const platePreset = useUiStore((s) => s.platePreset);
  const setPlatePreset = useUiStore((s) => s.setPlatePreset);
  const activePlateColorHex = useUiStore((s) => s.activePlateColorHex);
  const setActivePlateColorHex = useUiStore((s) => s.setActivePlateColorHex);
  const activeComponentColorHex = useUiStore((s) => s.activeComponentColorHex);
  const setActiveComponentColorHex = useUiStore((s) => s.setActiveComponentColorHex);
  const catalogTier = useUiStore((s) => s.catalogTier);
  const setCatalogTier = useUiStore((s) => s.setCatalogTier);
  const catalogSubsystem = useUiStore((s) => s.catalogSubsystem);
  const setCatalogSubsystem = useUiStore((s) => s.setCatalogSubsystem);
  const catalogSearch = useUiStore((s) => s.catalogSearch);
  const setCatalogSearch = useUiStore((s) => s.setCatalogSearch);
  const componentPreset = useUiStore((s) => s.componentPreset);
  const setComponentPreset = useUiStore((s) => s.setComponentPreset);
  const updateComponentPresetParams = useUiStore((s) => s.updateComponentPresetParams);
  const activeCustomAssetId = useUiStore((s) => s.activeCustomAssetId);
  const setActiveCustomAssetId = useUiStore((s) => s.setActiveCustomAssetId);
  const openImportModal = useUiStore((s) => s.openImportModal);
  const showToast = useUiStore((s) => s.showToast);

  const [rectW, setRectW] = useState(1400);
  const [rectH, setRectH] = useState(900);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);

  const catalogItems = filterCatalog({
    tier: catalogTier,
    subsystem: catalogSubsystem,
    query: catalogSearch,
  });

  const activeCatalogDef = getCatalogItem(componentPreset.kind);

  const tabs: { id: SidebarTab; label: string; icon: typeof Square }[] = [
    { id: 'wall', label: 'Wall', icon: Square },
    { id: 'plates', label: 'Plates', icon: Grid3X3 },
    { id: 'catalog', label: 'Parts', icon: Box },
    { id: 'my-parts', label: 'My STL', icon: Cpu },
  ];

  const handleDeleteAsset = async (assetId: string) => {
    const usageCount = doc.components.filter((c) => c.customAssetId === assetId).length;
    if (usageCount > 0 && confirmDeleteAssetId !== assetId) {
      setConfirmDeleteAssetId(assetId);
      return;
    }
    deleteCustomAsset(assetId);
    disposeCustomAssetGeometry(assetId);
    await deleteMeshBinary(assetId);
    if (activeCustomAssetId === assetId) setActiveCustomAssetId(null);
    setConfirmDeleteAssetId(null);
    showToast('Deleted custom part from library.');
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-950 text-xs text-slate-200">
      {/* Sidebar Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-900/50 p-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = sidebarTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSidebarTab(t.id)}
              className={`flex flex-col items-center gap-0.5 rounded py-1.5 text-[11px] font-medium transition ${
                active
                  ? 'bg-slate-800 text-sky-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* ================= WALL TAB ================= */}
        {sidebarTab === 'wall' && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-300">Wall Boundary</h3>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('2d');
                    setActiveTool('wall-edit');
                  }}
                  className="rounded bg-sky-600/20 px-2 py-0.5 text-[11px] font-medium text-sky-300 ring-1 ring-sky-500/40 hover:bg-sky-600/30"
                >
                  Edit Polygon
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Width ({doc.displayUnit})</span>
                  <input
                    type="number"
                    value={Number(mmToDisplay(rectW, doc.displayUnit).toFixed(1))}
                    onChange={(e) =>
                      setRectW(Math.max(200, displayToMm(Number(e.target.value) || 0, doc.displayUnit)))
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono text-slate-100 ring-1 ring-slate-700"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Height ({doc.displayUnit})</span>
                  <input
                    type="number"
                    value={Number(mmToDisplay(rectH, doc.displayUnit).toFixed(1))}
                    onChange={(e) =>
                      setRectH(Math.max(200, displayToMm(Number(e.target.value) || 0, doc.displayUnit)))
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono text-slate-100 ring-1 ring-slate-700"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setWallPolygon(createRectangularWall(rectW, rectH))}
                  className="rounded bg-slate-800 px-2 py-1.5 font-medium hover:bg-slate-700"
                >
                  Rectangle
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setWallPolygon(
                      createLShapedWall(rectW, rectH, Math.round(rectW * 0.35), Math.round(rectH * 0.4))
                    )
                  }
                  className="rounded bg-slate-800 px-2 py-1.5 font-medium hover:bg-slate-700"
                >
                  L-Shape
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setWallPolygon(createSlopedWall(rectW, rectH, Math.round(rectH * 0.55)))
                  }
                  className="rounded bg-slate-800 px-2 py-1.5 font-medium hover:bg-slate-700"
                >
                  Sloped
                </button>
              </div>
            </section>

            {/* Keep-out Obstacles */}
            <section className="space-y-2 border-t border-slate-800 pt-3">
              <h3 className="font-semibold text-slate-300">Wall Keep-Out Obstacles</h3>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const id = addObstacle({
                      label: 'Power Outlet',
                      kind: 'outlet',
                      xMm: 220,
                      yMm: 140,
                      widthMm: 80,
                      heightMm: 120,
                      depthMm: 12,
                    });
                    setSelection([id], 'obstacle');
                  }}
                  className="flex items-center justify-center gap-1 rounded bg-rose-950/70 px-2 py-1.5 text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900/70"
                >
                  <Plus className="h-3 w-3" /> Outlet
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = addObstacle({
                      label: 'Light Switch',
                      kind: 'switch',
                      xMm: 120,
                      yMm: 350,
                      widthMm: 75,
                      heightMm: 115,
                      depthMm: 15,
                    });
                    setSelection([id], 'obstacle');
                  }}
                  className="flex items-center justify-center gap-1 rounded bg-rose-950/70 px-2 py-1.5 text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900/70"
                >
                  <Plus className="h-3 w-3" /> Switch
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = addObstacle({
                      label: 'Window',
                      kind: 'window',
                      xMm: 800,
                      yMm: 350,
                      widthMm: 450,
                      heightMm: 450,
                      depthMm: 0,
                    });
                    setSelection([id], 'obstacle');
                  }}
                  className="flex items-center justify-center gap-1 rounded bg-rose-950/70 px-2 py-1.5 text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900/70"
                >
                  <Plus className="h-3 w-3" /> Window
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = addObstacle({
                      label: 'Vent',
                      kind: 'vent',
                      xMm: 500,
                      yMm: 650,
                      widthMm: 220,
                      heightMm: 140,
                      depthMm: 15,
                    });
                    setSelection([id], 'obstacle');
                  }}
                  className="flex items-center justify-center gap-1 rounded bg-rose-950/70 px-2 py-1.5 text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900/70"
                >
                  <Plus className="h-3 w-3" /> Vent
                </button>
              </div>
              {doc.obstacles.length > 0 && (
                <div className="space-y-1">
                  {doc.obstacles.map((o) => (
                    <div
                      key={o.id}
                      onClick={() => setSelection([o.id], 'obstacle')}
                      className="flex cursor-pointer items-center justify-between rounded bg-slate-900 px-2 py-1.5 hover:bg-slate-800"
                    >
                      <span className="truncate font-medium">{o.label}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteObstacle(o.id);
                        }}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3D Reference Furniture */}
            <section className="space-y-2 border-t border-slate-800 pt-3">
              <h3 className="font-semibold text-slate-300">3D Reference Furniture</h3>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const id = addReferenceObject({
                      label: 'Desk Surface',
                      kind: 'desk',
                      xMm: 0,
                      yMm: -40,
                      zMm: 0,
                      widthMm: 1400,
                      heightMm: 40,
                      depthMm: 650,
                      colorHex: '#785A40',
                    });
                    setSelection([id], 'reference');
                    setViewMode('3d');
                  }}
                  className="rounded bg-slate-800 px-2 py-1.5 font-medium hover:bg-slate-700"
                >
                  + Desk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = addReferenceObject({
                      label: 'Monitor',
                      kind: 'monitor',
                      xMm: 350,
                      yMm: 110,
                      zMm: 150,
                      widthMm: 620,
                      heightMm: 380,
                      depthMm: 45,
                      colorHex: '#1E293B',
                    });
                    setSelection([id], 'reference');
                    setViewMode('3d');
                  }}
                  className="rounded bg-slate-800 px-2 py-1.5 font-medium hover:bg-slate-700"
                >
                  + Monitor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = addReferenceObject({
                      label: 'Workbench',
                      kind: 'workbench',
                      xMm: 0,
                      yMm: -60,
                      zMm: 0,
                      widthMm: 1400,
                      heightMm: 60,
                      depthMm: 750,
                      colorHex: '#926F4B',
                    });
                    setSelection([id], 'reference');
                    setViewMode('3d');
                  }}
                  className="rounded bg-slate-800 px-2 py-1.5 font-medium hover:bg-slate-700"
                >
                  + Bench
                </button>
              </div>
              {doc.referenceObjects.length > 0 && (
                <div className="space-y-1">
                  {doc.referenceObjects.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => setSelection([r.id], 'reference')}
                      className="flex cursor-pointer items-center justify-between rounded bg-slate-900 px-2 py-1.5 hover:bg-slate-800"
                    >
                      <span className="truncate font-medium">{r.label}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteReferenceObject(r.id);
                        }}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* ================= PLATES TAB ================= */}
        {sidebarTab === 'plates' && (
          <>
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-300">Plate Preset</h3>
                <span className="font-mono text-[11px] text-sky-400">
                  {platePreset.widthMu * 25}×{platePreset.heightMu * 25} mm
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['octagon', 'square'] as PlateStyle[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      setPlatePreset({
                        style: st,
                        widthMu: st === 'square' ? Math.max(2, Math.round(platePreset.widthMu / 2) * 2) : platePreset.widthMu,
                        heightMu: st === 'square' ? Math.max(2, Math.round(platePreset.heightMu / 2) * 2) : platePreset.heightMu,
                      })
                    }
                    className={`rounded px-2 py-1.5 font-medium ring-1 transition ${
                      platePreset.style === st
                        ? 'bg-sky-600/25 text-sky-200 ring-sky-500'
                        : 'bg-slate-900 text-slate-400 ring-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {st === 'octagon' ? 'Octagon (MU)' : 'Square (LU)'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Width (MU)</span>
                  <input
                    type="number"
                    min={platePreset.style === 'square' ? 2 : 1}
                    max={16}
                    step={platePreset.style === 'square' ? 2 : 1}
                    value={platePreset.widthMu}
                    onChange={(e) => setPlatePreset({ widthMu: Number(e.target.value) || 4 })}
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Height (MU)</span>
                  <input
                    type="number"
                    min={platePreset.style === 'square' ? 2 : 1}
                    max={16}
                    step={platePreset.style === 'square' ? 2 : 1}
                    value={platePreset.heightMu}
                    onChange={(e) => setPlatePreset({ heightMu: Number(e.target.value) || 4 })}
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-1">
                {[
                  [4, 4],
                  [6, 6],
                  [8, 8],
                  [8, 6],
                  [10, 10],
                ].map(([w, h]) => (
                  <button
                    key={`${w}x${h}`}
                    type="button"
                    onClick={() => setPlatePreset({ widthMu: w, heightMu: h })}
                    className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800"
                  >
                    {w}×{h}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Outer Shape</span>
                  <select
                    value={platePreset.outerShape}
                    onChange={(e) =>
                      setPlatePreset({ outerShape: e.target.value as PlateOuterShape })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
                  >
                    <option value="interfitted">Interfitted</option>
                    <option value="regular">Regular</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Grid Role</span>
                  <select
                    value={platePreset.role}
                    onChange={(e) => setPlatePreset({ role: e.target.value as PlateRole })}
                    className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
                  >
                    <option value="auto">Auto-Infer</option>
                    <option value="center">Center</option>
                    <option value="top-edge">Top Edge</option>
                    <option value="bottom-edge">Bottom Edge</option>
                    <option value="left-edge">Left Edge</option>
                    <option value="right-edge">Right Edge</option>
                    <option value="top-left-corner">Top-Left Corner</option>
                    <option value="top-right-corner">Top-Right Corner</option>
                    <option value="bottom-left-corner">Bottom-Left Corner</option>
                    <option value="bottom-right-corner">Bottom-Right Corner</option>
                  </select>
                </label>
              </div>

              {/* Active Filament Swatch for Plates */}
              <div className="space-y-1">
                <span className="text-[11px] text-slate-400">Plate Filament Color</span>
                <div className="flex flex-wrap gap-1.5">
                  {FILAMENT_PALETTE.slice(0, 10).map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.name}
                      onClick={() => setActivePlateColorHex(sw.hex)}
                      style={{ backgroundColor: sw.hex }}
                      className={`h-5 w-5 rounded-full ring-2 transition ${
                        activePlateColorHex.toLowerCase() === sw.hex.toLowerCase()
                          ? 'ring-sky-400 scale-110'
                          : 'ring-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTool('place-plate')}
                className="w-full rounded-md bg-sky-600 py-2 font-semibold text-white shadow hover:bg-sky-500"
              >
                Stamp Plate on Wall
              </button>
            </section>

            {/* Grid Origin Offset */}
            <section className="space-y-2 border-t border-slate-800 pt-3">
              <h3 className="font-semibold text-slate-300">25 mm Grid Origin Offset</h3>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Origin X (mm)</span>
                  <input
                    type="number"
                    step={5}
                    value={doc.gridOriginMm.x}
                    onChange={(e) =>
                      setGridOrigin({ ...doc.gridOriginMm, x: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Origin Y (mm)</span>
                  <input
                    type="number"
                    step={5}
                    value={doc.gridOriginMm.y}
                    onChange={(e) =>
                      setGridOrigin({ ...doc.gridOriginMm, y: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  />
                </label>
              </div>
            </section>

            {/* Wall Mounting System */}
            <section className="space-y-2 border-t border-slate-800 pt-3">
              <h3 className="font-semibold text-slate-300">Wall Mounting System</h3>
              <div className="grid grid-cols-3 gap-1">
                {([6.25, 12.5, 0] as MountOffsetMm[]).map((off) => (
                  <button
                    key={off}
                    type="button"
                    onClick={() => setMountConfig({ offsetMm: off })}
                    className={`rounded py-1.5 text-[11px] font-medium ring-1 ${
                      doc.mountConfig.offsetMm === off
                        ? 'bg-sky-600/25 text-sky-200 ring-sky-500'
                        : 'bg-slate-900 text-slate-400 ring-slate-800'
                    }`}
                  >
                    {off === 0 ? 'Flush' : `${off} mm`}
                  </button>
                ))}
              </div>
              <select
                value={doc.mountConfig.mountType}
                onChange={(e) => setMountConfig({ mountType: e.target.value as MountType })}
                className="w-full rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-700"
              >
                <option value="screw-on">Screw-on</option>
                <option value="command-strip">Adhesive Command Strip</option>
                <option value="vhb-tape">VHB Tape</option>
                <option value="cleat">Cleat</option>
                <option value="free-standing">Free Standing</option>
              </select>
              <select
                value={doc.mountConfig.tileConnection}
                onChange={(e) =>
                  setMountConfig({ tileConnection: e.target.value as TileConnectionType })
                }
                className="w-full rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-700"
              >
                <option value="mounting-pillar">Mounting Pillar</option>
                <option value="ds-snaps">DS Snaps</option>
                <option value="regular-snaps">Regular Snaps</option>
                <option value="bolt-locked">Bolt-Locked</option>
              </select>
            </section>

            {/* Printer Bed Limit */}
            <section className="space-y-2 border-t border-slate-800 pt-3">
              <h3 className="font-semibold text-slate-300">Printer Bed Limit</h3>
              <select
                value={`${doc.printerBedMm.widthMm}x${doc.printerBedMm.heightMm}`}
                onChange={(e) => {
                  const found = PRINTER_BEDS.find(
                    (b) => `${b.widthMm}x${b.heightMm}` === e.target.value
                  );
                  if (found) setPrinterBed(found);
                }}
                className="w-full rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-700"
              >
                {PRINTER_BEDS.map((b) => (
                  <option key={b.label} value={`${b.widthMm}x${b.heightMm}`}>
                    {b.label}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={doc.printerBedMm.widthMm}
                  onChange={(e) =>
                    setPrinterBed({
                      ...doc.printerBedMm,
                      widthMm: Math.max(100, Number(e.target.value) || 220),
                      label: 'Custom Bed',
                    })
                  }
                  className="rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  aria-label="Printer bed width mm"
                />
                <input
                  type="number"
                  value={doc.printerBedMm.heightMm}
                  onChange={(e) =>
                    setPrinterBed({
                      ...doc.printerBedMm,
                      heightMm: Math.max(100, Number(e.target.value) || 220),
                      label: 'Custom Bed',
                    })
                  }
                  className="rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  aria-label="Printer bed height mm"
                />
              </div>
            </section>
          </>
        )}

        {/* ================= MULTIBUILD CATALOG TAB ================= */}
        {sidebarTab === 'catalog' && (
          <>
            {/* Core / All Parts Toggle & Search */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 rounded-md bg-slate-900 p-0.5 ring-1 ring-slate-800">
                <button
                  type="button"
                  onClick={() => setCatalogTier('core')}
                  className={`rounded py-1 font-medium transition ${
                    catalogTier === 'core' ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Core
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogTier('all')}
                  className={`rounded py-1 font-medium transition ${
                    catalogTier === 'all' ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  All Parts
                </button>
              </div>

              <div className="flex gap-1 overflow-x-auto">
                {(
                  [
                    ['all', 'All'],
                    ['multiboard', 'MultiBoard'],
                    ['multibin', 'MultiBin'],
                    ['cross-compat', 'Cross'],
                  ] as [CatalogSubsystem | 'all', string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCatalogSubsystem(id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium ${
                      catalogSubsystem === id
                        ? 'bg-slate-700 text-sky-300'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search parts…"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  className="w-full rounded bg-slate-900 py-1.5 pl-7 pr-2 text-xs text-slate-100 ring-1 ring-slate-800 focus:outline-none focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Active Part Parameter Configurator */}
            {activeCatalogDef && (
              <div className="space-y-2 rounded-md bg-slate-900/90 p-2.5 ring-1 ring-sky-500/40">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sky-300">{activeCatalogDef.name}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {activeCatalogDef.attachmentMode === 'peghole'
                      ? '+12.5mm Peg'
                      : activeCatalogDef.attachmentMode === 'shell-child'
                        ? `Shell ${activeCatalogDef.childSlot}`
                        : '25mm MU'}
                  </span>
                </div>

                {/* LU dimensions */}
                {activeCatalogDef.defaultParams.widthLu !== undefined && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">W (LU)</span>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        step={1}
                        value={componentPreset.params.widthLu ?? activeCatalogDef.defaultParams.widthLu}
                        onChange={(e) =>
                          updateComponentPresetParams({ widthLu: Number(e.target.value) || 1 })
                        }
                        className="w-full rounded bg-slate-950 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                      />
                    </label>
                    {activeCatalogDef.defaultParams.depthLu !== undefined && (
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-slate-400">D (LU)</span>
                        <input
                          type="number"
                          min={1}
                          max={4}
                          step={1}
                          value={
                            componentPreset.params.depthLu ?? activeCatalogDef.defaultParams.depthLu
                          }
                          onChange={(e) =>
                            updateComponentPresetParams({ depthLu: Number(e.target.value) || 1 })
                          }
                          className="w-full rounded bg-slate-950 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                        />
                      </label>
                    )}
                    {activeCatalogDef.defaultParams.heightLu !== undefined && (
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-slate-400">H (LU)</span>
                        <input
                          type="number"
                          min={0.25}
                          max={4}
                          step={0.25}
                          value={
                            componentPreset.params.heightLu ?? activeCatalogDef.defaultParams.heightLu
                          }
                          onChange={(e) =>
                            updateComponentPresetParams({ heightLu: Number(e.target.value) || 1 })
                          }
                          className="w-full rounded bg-slate-950 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                        />
                      </label>
                    )}
                  </div>
                )}

                {/* MU + Depth dimensions */}
                {activeCatalogDef.defaultParams.widthMu !== undefined &&
                  activeCatalogDef.defaultParams.widthLu === undefined &&
                  activeCatalogDef.attachmentMode !== 'peghole' && (
                    <div className="grid grid-cols-3 gap-1.5">
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-slate-400">W (MU)</span>
                        <input
                          type="number"
                          min={1}
                          max={16}
                          value={componentPreset.params.widthMu ?? activeCatalogDef.defaultParams.widthMu}
                          onChange={(e) =>
                            updateComponentPresetParams({ widthMu: Number(e.target.value) || 2 })
                          }
                          className="w-full rounded bg-slate-950 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] text-slate-400">H (MU)</span>
                        <input
                          type="number"
                          min={1}
                          max={16}
                          value={
                            componentPreset.params.heightMu ?? activeCatalogDef.defaultParams.heightMu
                          }
                          onChange={(e) =>
                            updateComponentPresetParams({ heightMu: Number(e.target.value) || 1 })
                          }
                          className="w-full rounded bg-slate-950 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                        />
                      </label>
                      {activeCatalogDef.defaultParams.depthMm !== undefined && (
                        <label className="space-y-0.5">
                          <span className="text-[10px] text-slate-400">D (mm)</span>
                          <input
                            type="number"
                            min={10}
                            max={300}
                            step={5}
                            value={
                              componentPreset.params.depthMm ?? activeCatalogDef.defaultParams.depthMm
                            }
                            onChange={(e) =>
                              updateComponentPresetParams({ depthMm: Number(e.target.value) || 50 })
                            }
                            className="w-full rounded bg-slate-950 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                          />
                        </label>
                      )}
                    </div>
                  )}

                {/* Style Variants */}
                {activeCatalogDef.defaultParams.shellWallStyle && (
                  <select
                    value={
                      componentPreset.params.shellWallStyle ??
                      activeCatalogDef.defaultParams.shellWallStyle
                    }
                    onChange={(e) =>
                      updateComponentPresetParams({
                        shellWallStyle: e.target.value as ShellWallStyle,
                      })
                    }
                    className="w-full rounded bg-slate-950 px-2 py-1 ring-1 ring-slate-700"
                  >
                    <option value="topped-rail">Topped Rail</option>
                    <option value="topless-rail">Topless Rail</option>
                    <option value="simple">Simple Wall</option>
                  </select>
                )}

                {activeCatalogDef.defaultParams.insertStyle && (
                  <select
                    value={
                      componentPreset.params.insertStyle ?? activeCatalogDef.defaultParams.insertStyle
                    }
                    onChange={(e) =>
                      updateComponentPresetParams({ insertStyle: e.target.value as InsertStyle })
                    }
                    className="w-full rounded bg-slate-950 px-2 py-1 ring-1 ring-slate-700"
                  >
                    <option value="bin">Bin</option>
                    <option value="bowl">Bowl</option>
                    <option value="divided">Divided</option>
                    <option value="tool-card">Tool / Card</option>
                  </select>
                )}

                {activeCatalogDef.defaultParams.topStyle && (
                  <select
                    value={componentPreset.params.topStyle ?? activeCatalogDef.defaultParams.topStyle}
                    onChange={(e) =>
                      updateComponentPresetParams({ topStyle: e.target.value as TopStyle })
                    }
                    className="w-full rounded bg-slate-950 px-2 py-1 ring-1 ring-slate-700"
                  >
                    <option value="marker">Marker / Sharpie</option>
                    <option value="usb-sd">USB / SD Card</option>
                    <option value="driver">Screwdriver</option>
                    <option value="dremel">Dremel Bits</option>
                    <option value="breadboard">Breadboard</option>
                  </select>
                )}

                {activeCatalogDef.defaultParams.beamShape && (
                  <select
                    value={componentPreset.params.beamShape ?? activeCatalogDef.defaultParams.beamShape}
                    onChange={(e) =>
                      updateComponentPresetParams({ beamShape: e.target.value as BeamShape })
                    }
                    className="w-full rounded bg-slate-950 px-2 py-1 ring-1 ring-slate-700"
                  >
                    <option value="L">L-Beam</option>
                    <option value="I">I-Beam</option>
                    <option value="T">T-Beam</option>
                    <option value="X">X-Beam</option>
                  </select>
                )}

                {activeCatalogDef.defaultParams.hookLengthMm !== undefined && (
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Length (mm)</span>
                    <input
                      type="number"
                      min={20}
                      max={140}
                      step={5}
                      value={
                        componentPreset.params.hookLengthMm ??
                        activeCatalogDef.defaultParams.hookLengthMm
                      }
                      onChange={(e) =>
                        updateComponentPresetParams({ hookLengthMm: Number(e.target.value) || 45 })
                      }
                      className="w-full rounded bg-slate-950 px-2 py-1 font-mono ring-1 ring-slate-700"
                    />
                  </label>
                )}

                {/* Part Filament Color */}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {FILAMENT_PALETTE.slice(0, 8).map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.name}
                      onClick={() => setActiveComponentColorHex(sw.hex)}
                      style={{ backgroundColor: sw.hex }}
                      className={`h-4 w-4 rounded-full ring-2 ${
                        activeComponentColorHex.toLowerCase() === sw.hex.toLowerCase()
                          ? 'ring-sky-400 scale-110'
                          : 'ring-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Catalog List */}
            <div className="space-y-1">
              {catalogItems.map((item) => {
                const isSelected = componentPreset.kind === item.kind;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => setComponentPreset(item.kind, { ...item.defaultParams })}
                    className={`w-full rounded-md p-2 text-left transition ring-1 ${
                      isSelected
                        ? 'bg-sky-950/70 text-sky-100 ring-sky-500/70'
                        : 'bg-slate-900/70 text-slate-200 ring-slate-800 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium">{item.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-medium uppercase ${
                          item.attachmentMode === 'peghole'
                            ? 'bg-purple-950 text-purple-300'
                            : item.attachmentMode === 'shell-child'
                              ? 'bg-emerald-950 text-emerald-300'
                              : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {item.attachmentMode === 'peghole'
                          ? 'Peg'
                          : item.attachmentMode === 'shell-child'
                            ? item.childSlot
                            : 'MU'}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-400">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* ================= MY PARTS (CUSTOM STL / 3MF) TAB ================= */}
        {sidebarTab === 'my-parts' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => openImportModal(null)}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-600 py-2 font-semibold text-white shadow hover:bg-sky-500"
            >
              <Upload className="h-3.5 w-3.5" />
              Import .STL / .3MF
            </button>

            {doc.customAssets.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-800 p-4 text-center text-[11px] text-slate-400">
                No custom parts yet. Drop a Fusion 360 `.STL` or `.3MF` export to orient, scale, and
                stamp it onto your wall.
              </div>
            ) : (
              <div className="space-y-2">
                {doc.customAssets.map((asset) => {
                  const inUseCount = doc.components.filter(
                    (c) => c.customAssetId === asset.id
                  ).length;
                  const isSelected = activeCustomAssetId === asset.id;
                  const confirming = confirmDeleteAssetId === asset.id;

                  return (
                    <div
                      key={asset.id}
                      className={`rounded-md p-2.5 ring-1 transition ${
                        isSelected
                          ? 'bg-sky-950/60 ring-sky-500'
                          : 'bg-slate-900 ring-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div>
                          <div className="font-semibold text-slate-100">{asset.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {formatLength(asset.boundsMm[0], doc.displayUnit, 0)} ×{' '}
                            {formatLength(asset.boundsMm[1], doc.displayUnit, 0)} ×{' '}
                            {formatLength(asset.boundsMm[2], doc.displayUnit, 0)} ·{' '}
                            {asset.format.toUpperCase()}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {asset.triangleCount.toLocaleString()} tris · {inUseCount} placed
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveCustomAssetId(asset.id)}
                          className="flex-1 rounded bg-sky-600/25 py-1 text-[11px] font-medium text-sky-200 ring-1 ring-sky-500/40 hover:bg-sky-600/40"
                        >
                          Stamp
                        </button>
                        <button
                          type="button"
                          onClick={() => openImportModal(asset.id)}
                          title="Re-orient or adjust units"
                          className="rounded bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAsset(asset.id)}
                          title="Delete from library"
                          className="rounded bg-slate-800 p-1.5 text-slate-400 hover:bg-rose-950 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {confirming && (
                        <div className="mt-2 rounded bg-rose-950/90 p-2 text-[11px] text-rose-200 ring-1 ring-rose-500/50">
                          <p>
                            Used by {inUseCount} placed instance{inUseCount === 1 ? '' : 's'}. Delete
                            asset and all instances?
                          </p>
                          <div className="mt-1.5 flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteAsset(asset.id)}
                              className="rounded bg-rose-600 px-2 py-0.5 font-semibold text-white"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAssetId(null)}
                              className="rounded bg-slate-800 px-2 py-0.5 text-slate-200"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
