import { useRef } from 'react';
import {
  Box,
  ClipboardList,
  Download,
  Grid3X3,
  Layers,
  MousePointer2,
  PackagePlus,
  PenTool,
  Redo2,
  Ruler,
  Square,
  Undo2,
  Upload,
} from 'lucide-react';
import { generateBom } from '../../domain/bom';
import type { DisplayUnit } from '../../domain/types';
import { parseAndNormalizeMesh, setCustomAssetGeometry } from '../../geometry/meshLoader';
import {
  exportProjectBundle,
  importProjectBundle,
  sanitizeBundleFileName,
} from '../../storage/bundle';
import { loadMeshBinary, saveMeshBinary } from '../../storage/db';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore, type ActiveTool } from '../../store/useUiStore';

export function TopToolbar() {
  const doc = useProjectStore((s) => s.present);
  const pastLen = useProjectStore((s) => s.past.length);
  const futureLen = useProjectStore((s) => s.future.length);
  const setProjectName = useProjectStore((s) => s.setProjectName);
  const setDisplayUnit = useProjectStore((s) => s.setDisplayUnit);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const loadDocument = useProjectStore((s) => s.loadDocument);

  const viewMode = useUiStore((s) => s.viewMode);
  const setViewMode = useUiStore((s) => s.setViewMode);
  const activeTool = useUiStore((s) => s.activeTool);
  const setActiveTool = useUiStore((s) => s.setActiveTool);
  const setSidebarTab = useUiStore((s) => s.setSidebarTab);
  const selectedEntityKind = useUiStore((s) => s.selectedEntityKind);
  const showGrid = useUiStore((s) => s.showGrid);
  const setShowGrid = useUiStore((s) => s.setShowGrid);
  const statusVisualization = useUiStore((s) => s.statusVisualization);
  const setStatusVisualization = useUiStore((s) => s.setStatusVisualization);
  const bomOpen = useUiStore((s) => s.bomOpen);
  const setBomOpen = useUiStore((s) => s.setBomOpen);
  const showToast = useUiStore((s) => s.showToast);
  const clearSelection = useUiStore((s) => s.clearSelection);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const bomCount = generateBom(doc).reduce((sum, line) => sum + line.quantity, 0);

  const tools: { id: ActiveTool; label: string; icon: typeof MousePointer2 }[] = [
    { id: 'select', label: 'Select', icon: MousePointer2 },
    { id: 'wall-edit', label: 'Edit Wall', icon: PenTool },
    { id: 'place-plate', label: 'Plate', icon: Grid3X3 },
    { id: 'place-component', label: 'Part', icon: PackagePlus },
    { id: 'ruler', label: 'Ruler', icon: Ruler },
  ];

  const handleExportZip = async () => {
    try {
      const bytes = await exportProjectBundle(doc, async (assetId) => {
        const stored = await loadMeshBinary(assetId);
        return stored ? { buffer: stored.buffer, format: stored.format } : null;
      });
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sanitizeBundleFileName(doc.name);
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${sanitizeBundleFileName(doc.name)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleImportZip = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const { project, binaries } = await importProjectBundle(buf);
      for (const meta of project.customAssets) {
        const bin = binaries[meta.id];
        if (!bin) continue;
        await saveMeshBinary(meta.id, bin.buffer, bin.format);
        try {
          const norm = parseAndNormalizeMesh(bin.buffer, bin.format, {
            unitScale: meta.unitScale,
            rotationDeg: meta.rotationDeg,
            alignBackFace: meta.alignBackFace,
          });
          setCustomAssetGeometry(meta, norm.geometry);
        } catch {
          // Non-fatal if a mesh fails immediate parse
        }
      }
      loadDocument(project);
      clearSelection();
      showToast(`Imported "${project.name}" (${project.plates.length} plates, ${project.components.length} parts)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import project bundle');
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-3 text-xs">
      {/* Left: Brand & Project Title */}
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-1.5 font-semibold tracking-tight text-sky-400">
          <Box className="h-4 w-4" />
          <span className="hidden sm:inline">MultiBuild</span>
        </div>
        <div className="h-4 w-px bg-slate-800" />
        <input
          type="text"
          value={doc.name}
          onChange={(e) => setProjectName(e.target.value)}
          aria-label="Project name"
          className="w-40 rounded bg-transparent px-1.5 py-1 text-xs font-medium text-slate-100 hover:bg-slate-900 focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
      </div>

      {/* Center: View Mode & Active Tool */}
      <div className="flex items-center gap-2">
        <div className="flex rounded-md bg-slate-900 p-0.5 ring-1 ring-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`flex items-center gap-1 rounded px-2 py-1 font-medium transition ${
              viewMode === '2d'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Square className="h-3.5 w-3.5" />
            2D Front
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`flex items-center gap-1 rounded px-2 py-1 font-medium transition ${
              viewMode === '3d'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            3D Orbit
          </button>
        </div>

        <div className="flex items-center gap-0.5 rounded-md bg-slate-900 p-0.5 ring-1 ring-slate-800">
          {tools.map((t) => {
            const Icon = t.icon;
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTool(t.id);
                  if (t.id === 'wall-edit') {
                    setViewMode('2d');
                    setSidebarTab('wall');
                    if (selectedEntityKind !== 'obstacle') clearSelection();
                  }
                }}
                title={t.label}
                className={`flex items-center gap-1 rounded px-2 py-1 font-medium transition ${
                  active
                    ? 'bg-slate-700 text-sky-300 ring-1 ring-sky-500/50'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowGrid(!showGrid)}
          title="Toggle 25 mm MU / 50 mm LU Grid"
          className={`rounded-md px-2 py-1.5 font-medium ring-1 transition ${
            showGrid
              ? 'bg-slate-800 text-sky-300 ring-slate-700'
              : 'bg-slate-900 text-slate-500 ring-slate-800 hover:text-slate-300'
          }`}
        >
          Grid
        </button>
      </div>

      {/* Right: Units, Status Mode, Undo/Redo, BOM, Bundle Export/Import */}
      <div className="flex items-center gap-1.5">
        <div className="flex rounded-md bg-slate-900 p-0.5 ring-1 ring-slate-800">
          {(['mm', 'cm', 'in'] as DisplayUnit[]).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setDisplayUnit(u)}
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] uppercase transition ${
                doc.displayUnit === u
                  ? 'bg-slate-700 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setStatusVisualization(statusVisualization === 'by-layer' ? 'by-status' : 'by-layer')
          }
          title="Toggle Color by Filament/Layer vs Build Status"
          className={`flex items-center gap-1 rounded-md px-2 py-1.5 font-medium ring-1 transition ${
            statusVisualization === 'by-status'
              ? 'bg-emerald-950/90 text-emerald-300 ring-emerald-500/50'
              : 'bg-slate-900 text-slate-300 ring-slate-800 hover:bg-slate-800'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">
            {statusVisualization === 'by-status' ? 'Status View' : 'Filament View'}
          </span>
        </button>

        <div className="flex items-center rounded-md bg-slate-900 p-0.5 ring-1 ring-slate-800">
          <button
            type="button"
            onClick={undo}
            disabled={pastLen === 0}
            title="Undo (Cmd/Ctrl+Z)"
            className="rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={futureLen === 0}
            title="Redo (Cmd/Ctrl+Shift+Z)"
            className="rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setBomOpen(!bomOpen)}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium ring-1 transition ${
            bomOpen
              ? 'bg-sky-600 text-white ring-sky-500'
              : 'bg-slate-900 text-slate-200 ring-slate-700 hover:bg-slate-800'
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span>BOM</span>
          <span className="rounded-full bg-slate-950/60 px-1.5 py-0.2 text-[10px] font-mono">
            {bomCount}
          </span>
        </button>

        <button
          type="button"
          onClick={handleExportZip}
          title="Export .mbdesign.zip"
          className="flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Import .mbdesign.zip"
          className="flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-white"
        >
          <Upload className="h-3.5 w-3.5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,.mbdesign.zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportZip(file);
            e.target.value = '';
          }}
        />
      </div>
    </header>
  );
}
