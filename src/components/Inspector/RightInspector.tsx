import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Ghost,
  Lock,
  Plus,
  RotateCw,
  Trash2,
  Unlink,
  Unlock,
} from 'lucide-react';
import { getCatalogItem, isDrawerKind, isShellParentKind } from '../../domain/catalog';
import { FILAMENT_PALETTE, getFilamentName } from '../../domain/filamentPalette';
import { computeEffectivePlateRoles, PLATE_ROLE_LABELS } from '../../domain/plateRoles';
import { polygonArea } from '../../domain/polygon';
import type {
  BuildStatus,
  PlateOuterShape,
  PlateRole,
  PlateStyle,
  ShellWallStyle,
} from '../../domain/types';
import { displayToMm, formatArea, mmToDisplay } from '../../domain/units';
import { getAllValidationIssues, validateProject } from '../../domain/validation';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

export function RightInspector() {
  const doc = useProjectStore((s) => s.present);
  const updatePlate = useProjectStore((s) => s.updatePlate);
  const duplicatePlates = useProjectStore((s) => s.duplicatePlates);
  const deletePlates = useProjectStore((s) => s.deletePlates);
  const addComponent = useProjectStore((s) => s.addComponent);
  const updateComponent = useProjectStore((s) => s.updateComponent);
  const setDrawerOpenRatio = useProjectStore((s) => s.setDrawerOpenRatio);
  const rotateComponent = useProjectStore((s) => s.rotateComponent);
  const duplicateComponents = useProjectStore((s) => s.duplicateComponents);
  const deleteComponents = useProjectStore((s) => s.deleteComponents);
  const detachComponentFromParent = useProjectStore((s) => s.detachComponentFromParent);
  const assignItemsColor = useProjectStore((s) => s.assignItemsColor);
  const assignItemsBuildStatus = useProjectStore((s) => s.assignItemsBuildStatus);
  const assignItemsLayer = useProjectStore((s) => s.assignItemsLayer);
  const updateObstacle = useProjectStore((s) => s.updateObstacle);
  const deleteObstacle = useProjectStore((s) => s.deleteObstacle);
  const updateReferenceObject = useProjectStore((s) => s.updateReferenceObject);
  const deleteReferenceObject = useProjectStore((s) => s.deleteReferenceObject);
  const addLayer = useProjectStore((s) => s.addLayer);
  const updateLayer = useProjectStore((s) => s.updateLayer);
  const reorderLayer = useProjectStore((s) => s.reorderLayer);
  const deleteLayer = useProjectStore((s) => s.deleteLayer);

  const selectedIds = useUiStore((s) => s.selectedIds);
  const setSelection = useUiStore((s) => s.setSelection);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const activeLayerId = useUiStore((s) => s.activeLayerId);
  const setActiveLayerId = useUiStore((s) => s.setActiveLayerId);
  const showToast = useUiStore((s) => s.showToast);

  const [newLayerName, setNewLayerName] = useState('');
  const [pendingDeleteLayerId, setPendingDeleteLayerId] = useState<string | null>(null);

  const validationMap = useMemo(() => validateProject(doc), [doc]);
  const allIssues = useMemo(() => getAllValidationIssues(validationMap), [validationMap]);
  const effectiveRoles = useMemo(() => computeEffectivePlateRoles(doc.plates), [doc.plates]);

  const sortedLayers = useMemo(
    () => [...doc.layers].sort((a, b) => a.order - b.order),
    [doc.layers]
  );

  const selectedPlates = doc.plates.filter((p) => selectedIds.includes(p.id));
  const selectedComps = doc.components.filter((c) => selectedIds.includes(c.id));
  const selectedObstacle =
    selectedIds.length === 1 ? doc.obstacles.find((o) => o.id === selectedIds[0]) : undefined;
  const selectedRef =
    selectedIds.length === 1
      ? doc.referenceObjects.find((r) => r.id === selectedIds[0])
      : undefined;

  const singlePlate =
    selectedPlates.length === 1 && selectedComps.length === 0 ? selectedPlates[0] : undefined;
  const singleComp =
    selectedComps.length === 1 && selectedPlates.length === 0 ? selectedComps[0] : undefined;
  const isMultiSelect = selectedPlates.length + selectedComps.length > 1;

  const renderColorPicker = (currentHex: string, targetIds: string[]) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-400">Filament Color</span>
        <span className="text-[10px] text-slate-300">{getFilamentName(currentHex)}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FILAMENT_PALETTE.map((sw) => (
          <button
            key={sw.id}
            type="button"
            title={sw.name}
            onClick={() => assignItemsColor(targetIds, sw.hex)}
            style={{ backgroundColor: sw.hex }}
            className={`h-5 w-5 rounded-full ring-2 transition ${
              currentHex.toLowerCase() === sw.hex.toLowerCase()
                ? 'ring-sky-400 scale-110'
                : 'ring-slate-700'
            }`}
          />
        ))}
        <label
          title="Custom hex color"
          className="flex h-5 w-5 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-2 ring-slate-600"
        >
          <input
            type="color"
            value={currentHex}
            onChange={(e) => assignItemsColor(targetIds, e.target.value)}
            className="h-7 w-7 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
      </div>
    </div>
  );

  const renderBuildStatus = (currentStatus: BuildStatus, targetIds: string[]) => (
    <div className="space-y-1">
      <span className="text-[11px] text-slate-400">Build Status</span>
      <div className="grid grid-cols-3 gap-1">
        {(['planned', 'printed', 'mounted'] as BuildStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => assignItemsBuildStatus(targetIds, st)}
            className={`rounded py-1 text-[11px] font-medium capitalize ring-1 transition ${
              currentStatus === st
                ? st === 'mounted'
                  ? 'bg-emerald-600/30 text-emerald-200 ring-emerald-500'
                  : st === 'printed'
                    ? 'bg-amber-600/30 text-amber-200 ring-amber-500'
                    : 'bg-sky-600/30 text-sky-200 ring-sky-500'
                : 'bg-slate-900 text-slate-400 ring-slate-800'
            }`}
          >
            {st}
          </button>
        ))}
      </div>
    </div>
  );

  const renderValidationBadges = (entityId: string) => {
    const issues = validationMap[entityId] ?? [];
    if (issues.length === 0) return null;
    return (
      <div className="space-y-1 rounded-md bg-rose-950/60 p-2 ring-1 ring-rose-500/40">
        {issues.map((iss) => (
          <div
            key={iss.id}
            className={`flex items-start gap-1.5 text-[11px] ${
              iss.severity === 'error' ? 'text-rose-200' : 'text-amber-200'
            }`}
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{iss.message}</span>
          </div>
        ))}
      </div>
    );
  };

  const handleRequestDeleteLayer = (layerId: string) => {
    if (doc.layers.length <= 1) return;
    const itemCount =
      doc.plates.filter((p) => p.layerId === layerId).length +
      doc.components.filter((c) => c.layerId === layerId).length;
    if (itemCount === 0) {
      deleteLayer(layerId, 'delete');
      if (activeLayerId === layerId) {
        const next = doc.layers.find((l) => l.id !== layerId);
        if (next) setActiveLayerId(next.id);
      }
      return;
    }
    setPendingDeleteLayerId(layerId);
  };

  return (
    <aside className="flex h-full w-76 shrink-0 flex-col border-l border-slate-800 bg-slate-950 text-xs text-slate-200">
      {/* ================= TOP: CONTEXTUAL INSPECTOR ================= */}
      <div className="flex-1 overflow-y-auto border-b border-slate-800 p-3 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Inspector
          </h2>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={clearSelection}
              className="text-[11px] text-slate-500 hover:text-slate-300"
            >
              Clear
            </button>
          )}
        </div>

        {/* Multi-Selection Inspector */}
        {isMultiSelect && (
          <div className="space-y-3">
            <div className="rounded bg-slate-900 px-2.5 py-2 font-medium text-sky-300 ring-1 ring-slate-800">
              {selectedIds.length} items selected ({selectedPlates.length} plates,{' '}
              {selectedComps.length} parts)
            </div>
            {renderColorPicker(
              selectedPlates[0]?.colorHex ?? selectedComps[0]?.colorHex ?? '#2B303A',
              selectedIds
            )}
            {renderBuildStatus(
              selectedPlates[0]?.buildStatus ?? selectedComps[0]?.buildStatus ?? 'planned',
              selectedIds
            )}
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Move to Layer</span>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) assignItemsLayer(selectedIds, e.target.value);
                }}
                className="w-full rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-700"
              >
                <option value="">Choose layer…</option>
                {sortedLayers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                deletePlates(selectedIds);
                deleteComponents(selectedIds);
                clearSelection();
              }}
              className="flex w-full items-center justify-center gap-1 rounded bg-rose-950 py-1.5 text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-900"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Selected
            </button>
          </div>
        )}

        {/* Single Plate Inspector */}
        {singlePlate && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-100">
                  {singlePlate.style === 'octagon' ? 'Octagon Plate' : 'Square Plate'}{' '}
                  {singlePlate.widthMu}×{singlePlate.heightMu} MU
                </div>
                <div className="text-[10px] text-sky-400">
                  Effective Role: {PLATE_ROLE_LABELS[effectiveRoles[singlePlate.id] ?? 'center']}
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  title="Duplicate Plate"
                  onClick={() => {
                    const clones = duplicatePlates([singlePlate.id]);
                    if (clones.length) setSelection(clones, 'plate');
                  }}
                  className="rounded bg-slate-800 p-1.5 hover:bg-slate-700"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Delete Plate"
                  onClick={() => {
                    deletePlates([singlePlate.id]);
                    clearSelection();
                  }}
                  className="rounded bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-950"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {renderValidationBadges(singlePlate.id)}

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Grid X (MU)</span>
                <input
                  type="number"
                  value={singlePlate.gx}
                  onChange={(e) => updatePlate(singlePlate.id, { gx: Number(e.target.value) || 0 })}
                  className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Grid Y (MU)</span>
                <input
                  type="number"
                  value={singlePlate.gy}
                  onChange={(e) => updatePlate(singlePlate.id, { gy: Number(e.target.value) || 0 })}
                  className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Width (MU)</span>
                <input
                  type="number"
                  min={singlePlate.style === 'square' ? 2 : 1}
                  max={16}
                  step={singlePlate.style === 'square' ? 2 : 1}
                  value={singlePlate.widthMu}
                  onChange={(e) =>
                    updatePlate(singlePlate.id, { widthMu: Number(e.target.value) || 4 })
                  }
                  className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Height (MU)</span>
                <input
                  type="number"
                  min={singlePlate.style === 'square' ? 2 : 1}
                  max={16}
                  step={singlePlate.style === 'square' ? 2 : 1}
                  value={singlePlate.heightMu}
                  onChange={(e) =>
                    updatePlate(singlePlate.id, { heightMu: Number(e.target.value) || 4 })
                  }
                  className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Style</span>
                <select
                  value={singlePlate.style}
                  onChange={(e) =>
                    updatePlate(singlePlate.id, { style: e.target.value as PlateStyle })
                  }
                  className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
                >
                  <option value="octagon">Octagon</option>
                  <option value="square">Square</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Outer Shape</span>
                <select
                  value={singlePlate.outerShape}
                  onChange={(e) =>
                    updatePlate(singlePlate.id, { outerShape: e.target.value as PlateOuterShape })
                  }
                  className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
                >
                  <option value="interfitted">Interfitted</option>
                  <option value="regular">Regular</option>
                </select>
              </label>
            </div>

            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Interfitted Role</span>
              <select
                value={singlePlate.role}
                onChange={(e) =>
                  updatePlate(singlePlate.id, { role: e.target.value as PlateRole })
                }
                className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
              >
                <option value="auto">
                  Auto ({PLATE_ROLE_LABELS[effectiveRoles[singlePlate.id] ?? 'center']})
                </option>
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

            {renderColorPicker(singlePlate.colorHex, [singlePlate.id])}
            {renderBuildStatus(singlePlate.buildStatus, [singlePlate.id])}

            <label className="block space-y-0.5">
              <span className="text-[10px] text-slate-400">Layer</span>
              <select
                value={singlePlate.layerId}
                onChange={(e) => assignItemsLayer([singlePlate.id], e.target.value)}
                className="w-full rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-700"
              >
                {sortedLayers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Single Component Inspector */}
        {singleComp && (() => {
          const def = getCatalogItem(singleComp.kind);
          const children = doc.components.filter((c) => c.parentId === singleComp.id);
          const parent = singleComp.parentId
            ? doc.components.find((c) => c.id === singleComp.parentId)
            : undefined;
          const isDrawer = isDrawerKind(singleComp.kind);
          const isShell = isShellParentKind(singleComp.kind);

          return (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-1">
                <div>
                  <div className="font-semibold text-slate-100">
                    {singleComp.kind === 'custom-mesh'
                      ? singleComp.label ?? 'Custom Mesh'
                      : def?.name ?? singleComp.kind}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {parent ? `Attached to Shell (${singleComp.childSlot})` : `MU (${singleComp.gx}, ${singleComp.gy}) · ${singleComp.rotationDeg}°`}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    title="Rotate 90°"
                    onClick={() => rotateComponent(singleComp.id)}
                    className="rounded bg-slate-800 p-1.5 hover:bg-slate-700"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Duplicate"
                    onClick={() => {
                      const clones = duplicateComponents([singleComp.id]);
                      if (clones.length) setSelection(clones, 'component');
                    }}
                    className="rounded bg-slate-800 p-1.5 hover:bg-slate-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    onClick={() => {
                      deleteComponents([singleComp.id]);
                      clearSelection();
                    }}
                    className="rounded bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-950"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {renderValidationBadges(singleComp.id)}

              {/* Drawer Open % Slider */}
              {isDrawer && (
                <div className="space-y-1 rounded-md bg-sky-950/50 p-2.5 ring-1 ring-sky-500/40">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sky-200">Drawer Open %</span>
                    <span className="font-mono font-bold text-sky-300">
                      {Math.round((singleComp.openRatio ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round((singleComp.openRatio ?? 0) * 100)}
                    onChange={(e) =>
                      setDrawerOpenRatio(singleComp.id, Number(e.target.value) / 100)
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
              )}

              {/* Parent / Child MultiBin Composition Controls */}
              {parent && (
                <div className="flex items-center justify-between rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelection([parent.id], 'component')}
                    className="text-sky-300 hover:underline"
                  >
                    Parent: {getCatalogItem(parent.kind)?.shortName ?? 'Shell'}
                  </button>
                  <button
                    type="button"
                    onClick={() => detachComponentFromParent(singleComp.id)}
                    title="Detach from shell"
                    className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                  >
                    <Unlink className="h-3 w-3" /> Detach
                  </button>
                </div>
              )}

              {isShell && (
                <div className="space-y-1.5 rounded bg-slate-900/90 p-2 ring-1 ring-slate-800">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                    MultiBin Composition ({children.length} attached)
                  </div>
                  {children.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelection([ch.id], 'component')}
                      className="flex w-full items-center justify-between rounded bg-slate-950 px-2 py-1 text-left hover:bg-slate-800"
                    >
                      <span>{getCatalogItem(ch.kind)?.name ?? ch.kind}</span>
                      <span className="text-[10px] text-emerald-400">{ch.childSlot}</span>
                    </button>
                  ))}
                  <div className="grid grid-cols-2 gap-1 pt-1">
                    {(
                      [
                        ['simple-drawer', '+ Drawer'],
                        ['multibin-insert', '+ Insert'],
                        ['label-holder', '+ Label'],
                        ['drop-in-lid', '+ Lid'],
                      ] as const
                    ).map(([childKind, label]) => (
                      <button
                        key={childKind}
                        type="button"
                        onClick={() => {
                          const cid = addComponent({
                            kind: childKind,
                            gx: singleComp.gx,
                            gy: singleComp.gy,
                            parentId: singleComp.id,
                            colorHex: childKind === 'simple-drawer' ? '#F97316' : '#EEF2F6',
                            layerId: singleComp.layerId,
                          });
                          setSelection([cid], 'component');
                          showToast(`Snapped ${label.slice(2)} into MultiBin Shell.`);
                        }}
                        className="rounded bg-slate-800 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Grid coordinates if board-mounted */}
              {!parent && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Grid X (MU)</span>
                    <input
                      type="number"
                      step={0.5}
                      value={singleComp.gx}
                      onChange={(e) =>
                        updateComponent(singleComp.id, { gx: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Grid Y (MU)</span>
                    <input
                      type="number"
                      step={0.5}
                      value={singleComp.gy}
                      onChange={(e) =>
                        updateComponent(singleComp.id, { gy: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                    />
                  </label>
                </div>
              )}

              {/* Parametric overrides */}
              {singleComp.params.widthLu !== undefined && (
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">W (LU)</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={singleComp.params.widthLu}
                      onChange={(e) =>
                        updateComponent(singleComp.id, {
                          params: { widthLu: Number(e.target.value) || 1 },
                        })
                      }
                      className="w-full rounded bg-slate-900 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                    />
                  </label>
                  {singleComp.params.depthLu !== undefined && (
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">D (LU)</span>
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={singleComp.params.depthLu}
                        onChange={(e) =>
                          updateComponent(singleComp.id, {
                            params: { depthLu: Number(e.target.value) || 1 },
                          })
                        }
                        className="w-full rounded bg-slate-900 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                      />
                    </label>
                  )}
                  {singleComp.params.heightLu !== undefined && (
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">H (LU)</span>
                      <input
                        type="number"
                        min={0.25}
                        max={4}
                        step={0.25}
                        value={singleComp.params.heightLu}
                        onChange={(e) =>
                          updateComponent(singleComp.id, {
                            params: { heightLu: Number(e.target.value) || 1 },
                          })
                        }
                        className="w-full rounded bg-slate-900 px-1.5 py-1 font-mono ring-1 ring-slate-700"
                      />
                    </label>
                  )}
                </div>
              )}

              {singleComp.params.shellWallStyle && (
                <select
                  value={singleComp.params.shellWallStyle}
                  onChange={(e) =>
                    updateComponent(singleComp.id, {
                      params: { shellWallStyle: e.target.value as ShellWallStyle },
                    })
                  }
                  className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
                >
                  <option value="topped-rail">Topped Rail</option>
                  <option value="topless-rail">Topless Rail</option>
                  <option value="simple">Simple Wall</option>
                </select>
              )}

              {(singleComp.kind === 'label-holder' || singleComp.kind === 'placeholder') && (
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Label Text</span>
                  <input
                    type="text"
                    value={singleComp.params.labelText ?? ''}
                    onChange={(e) =>
                      updateComponent(singleComp.id, {
                        params: { labelText: e.target.value },
                      })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
                  />
                </label>
              )}

              {renderColorPicker(singleComp.colorHex, [singleComp.id])}
              {renderBuildStatus(singleComp.buildStatus, [singleComp.id])}

              <label className="block space-y-0.5">
                <span className="text-[10px] text-slate-400">Layer</span>
                <select
                  value={singleComp.layerId}
                  onChange={(e) => assignItemsLayer([singleComp.id], e.target.value)}
                  className="w-full rounded bg-slate-900 px-2 py-1.5 ring-1 ring-slate-700"
                >
                  {sortedLayers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          );
        })()}

        {/* Obstacle Inspector */}
        {selectedObstacle && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-rose-300">Keep-Out Obstacle</span>
              <button
                type="button"
                onClick={() => {
                  deleteObstacle(selectedObstacle.id);
                  clearSelection();
                }}
                className="rounded bg-slate-800 p-1 text-rose-300 hover:bg-rose-950"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={selectedObstacle.label}
              onChange={(e) => updateObstacle(selectedObstacle.id, { label: e.target.value })}
              className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['xMm', 'X'],
                  ['yMm', 'Y'],
                  ['widthMm', 'Width'],
                  ['heightMm', 'Height'],
                  ['depthMm', 'Depth'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">
                    {label} ({doc.displayUnit})
                  </span>
                  <input
                    type="number"
                    value={Number(mmToDisplay(selectedObstacle[field], doc.displayUnit).toFixed(1))}
                    onChange={(e) =>
                      updateObstacle(selectedObstacle.id, {
                        [field]: displayToMm(Number(e.target.value) || 0, doc.displayUnit),
                      })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Reference Furniture Inspector */}
        {selectedRef && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">3D Reference Object</span>
              <button
                type="button"
                onClick={() => {
                  deleteReferenceObject(selectedRef.id);
                  clearSelection();
                }}
                className="rounded bg-slate-800 p-1 text-rose-300 hover:bg-rose-950"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={selectedRef.label}
              onChange={(e) => updateReferenceObject(selectedRef.id, { label: e.target.value })}
              className="w-full rounded bg-slate-900 px-2 py-1 ring-1 ring-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['xMm', 'X'],
                  ['yMm', 'Y'],
                  ['zMm', 'Wall Gap Z'],
                  ['widthMm', 'Width'],
                  ['heightMm', 'Height'],
                  ['depthMm', 'Depth'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="space-y-0.5">
                  <span className="text-[10px] text-slate-400">
                    {label} ({doc.displayUnit})
                  </span>
                  <input
                    type="number"
                    value={Number(mmToDisplay(selectedRef[field], doc.displayUnit).toFixed(1))}
                    onChange={(e) =>
                      updateReferenceObject(selectedRef.id, {
                        [field]: displayToMm(Number(e.target.value) || 0, doc.displayUnit),
                      })
                    }
                    className="w-full rounded bg-slate-900 px-2 py-1 font-mono ring-1 ring-slate-700"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Empty Selection Summary */}
        {!isMultiSelect && !singlePlate && !singleComp && !selectedObstacle && !selectedRef && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-900 p-2.5 ring-1 ring-slate-800">
              <div>
                <div className="text-[10px] text-slate-400">Wall Area</div>
                <div className="font-mono font-semibold text-slate-100">
                  {formatArea(polygonArea(doc.wallPolygon), doc.displayUnit)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Placed Items</div>
                <div className="font-mono font-semibold text-slate-100">
                  {doc.plates.length} plates · {doc.components.length} parts
                </div>
              </div>
            </div>

            {allIssues.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase text-amber-400">
                  Validation Warnings ({allIssues.length})
                </div>
                {allIssues.slice(0, 6).map((iss) => (
                  <button
                    key={iss.id}
                    type="button"
                    onClick={() => setSelection([iss.entityId], iss.entityType)}
                    className={`flex w-full items-start gap-1.5 rounded p-1.5 text-left text-[11px] ring-1 ${
                      iss.severity === 'error'
                        ? 'bg-rose-950/60 text-rose-200 ring-rose-500/40'
                        : 'bg-amber-950/50 text-amber-200 ring-amber-500/40'
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{iss.message}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================= BOTTOM: LAYERS PANEL ================= */}
      <div className="flex max-h-64 shrink-0 flex-col p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Layers
          </h2>
          <span className="text-[10px] text-slate-500">Click row to set active</span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1">
          {sortedLayers.map((layer, idx) => {
            const isActive = activeLayerId === layer.id;
            const count =
              doc.plates.filter((p) => p.layerId === layer.id).length +
              doc.components.filter((c) => c.layerId === layer.id).length;
            const fallbackLayer = sortedLayers.find((l) => l.id !== layer.id);

            return (
              <div
                key={layer.id}
                className={`rounded-md p-1.5 ring-1 transition ${
                  isActive
                    ? 'bg-sky-950/50 ring-sky-500/60'
                    : 'bg-slate-900/70 ring-slate-800'
                }`}
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveLayerId(layer.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isActive ? 'bg-sky-400' : 'bg-slate-600'
                      }`}
                    />
                    <input
                      type="text"
                      value={layer.name}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveLayerId(layer.id);
                      }}
                      onChange={(e) => updateLayer(layer.id, { name: e.target.value })}
                      className="min-w-0 flex-1 bg-transparent font-medium text-slate-100 focus:outline-none"
                    />
                    <span className="font-mono text-[10px] text-slate-500">{count}</span>
                  </button>

                  <button
                    type="button"
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                    onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                    className={`rounded p-1 ${
                      layer.visible ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600'
                    }`}
                  >
                    {layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                    onClick={() => updateLayer(layer.id, { locked: !layer.locked })}
                    className={`rounded p-1 ${
                      layer.locked ? 'text-amber-400 bg-amber-950/60' : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    title={layer.ghost ? 'Disable ghost mode' : 'Enable ghost translucent mode'}
                    onClick={() => updateLayer(layer.id, { ghost: !layer.ghost })}
                    className={`rounded p-1 ${
                      layer.ghost ? 'text-sky-300 bg-sky-950/70' : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    <Ghost className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => reorderLayer(layer.id, 'up')}
                    className="rounded p-0.5 text-slate-500 hover:text-slate-200 disabled:opacity-25"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedLayers.length - 1}
                    onClick={() => reorderLayer(layer.id, 'down')}
                    className="rounded p-0.5 text-slate-500 hover:text-slate-200 disabled:opacity-25"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={sortedLayers.length <= 1}
                    onClick={() => handleRequestDeleteLayer(layer.id)}
                    className="rounded p-0.5 text-slate-500 hover:text-rose-400 disabled:opacity-25"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {pendingDeleteLayerId === layer.id && fallbackLayer && (
                  <div className="mt-1.5 rounded bg-slate-950 p-1.5 text-[10px] ring-1 ring-amber-500/50">
                    <div className="text-amber-200">Layer has {count} items:</div>
                    <div className="mt-1 flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          deleteLayer(layer.id, 'reassign', fallbackLayer.id);
                          if (activeLayerId === layer.id) setActiveLayerId(fallbackLayer.id);
                          setPendingDeleteLayerId(null);
                        }}
                        className="rounded bg-sky-700 px-1.5 py-0.5 text-white"
                      >
                        Move to {fallbackLayer.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteLayer(layer.id, 'delete');
                          if (activeLayerId === layer.id) setActiveLayerId(fallbackLayer.id);
                          setPendingDeleteLayerId(null);
                        }}
                        className="rounded bg-rose-700 px-1.5 py-0.5 text-white"
                      >
                        Delete All
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteLayerId(null)}
                        className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300"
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newLayerName.trim()) return;
            const id = addLayer(newLayerName.trim());
            setActiveLayerId(id);
            setNewLayerName('');
          }}
          className="flex gap-1"
        >
          <input
            type="text"
            placeholder="New layer name…"
            value={newLayerName}
            onChange={(e) => setNewLayerName(e.target.value)}
            className="flex-1 rounded bg-slate-900 px-2 py-1 text-xs ring-1 ring-slate-800 focus:outline-none focus:ring-sky-500"
          />
          <button
            type="submit"
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 font-medium text-slate-200 hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </aside>
  );
}
