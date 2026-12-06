import { useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { getCatalogItem } from '../../domain/catalog';
import { getPolygonBounds } from '../../domain/polygon';
import { getAllValidationIssues, validateProject } from '../../domain/validation';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';
import { CameraRig } from './CameraRig';
import { ComponentsLayer } from './ComponentsLayer';
import { GridAndPlates } from './GridAndPlates';
import { RulerOverlay } from './RulerOverlay';
import { WallScene } from './WallScene';

export function ViewportCanvas() {
  const doc = useProjectStore((s) => s.present);
  const activeTool = useUiStore((s) => s.activeTool);
  const viewMode = useUiStore((s) => s.viewMode);
  const statusVisualization = useUiStore((s) => s.statusVisualization);
  const componentPreset = useUiStore((s) => s.componentPreset);
  const rulerPoints = useUiStore((s) => s.rulerPoints);
  const clearRuler = useUiStore((s) => s.clearRuler);
  const clearSelection = useUiStore((s) => s.clearSelection);

  const [isDragging, setIsDragging] = useState(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const validationMap = useMemo(() => validateProject(doc), [doc]);
  const allIssues = useMemo(() => getAllValidationIssues(validationMap), [validationMap]);
  const errorCount = allIssues.filter((i) => i.severity === 'error').length;
  const warnCount = allIssues.filter((i) => i.severity === 'warning').length;

  const bounds = useMemo(() => getPolygonBounds(doc.wallPolygon), [doc.wallPolygon]);
  const cx = (bounds.minX + bounds.maxX) / 2 || 700;
  const cy = (bounds.minY + bounds.maxY) / 2 || 450;
  const shadowExtent = Math.max(bounds.width, bounds.height, 1200) * 0.9;

  const activePresetDef = getCatalogItem(componentPreset.kind);

  const toolHint = (() => {
    switch (activeTool) {
      case 'wall-edit':
        return 'Drag white corner handles to reshape wall · Click blue midpoints to insert vertex · Shift+Click vertex to delete';
      case 'place-plate':
        return 'Click wall to stamp a MultiBoard plate on the 25 mm MU grid';
      case 'place-component':
        if (activePresetDef?.attachmentMode === 'shell-child') {
          return `Click any placed MultiBin Shell to snap ${activePresetDef.name} into its ${activePresetDef.childSlot} slot`;
        }
        return activePresetDef?.attachmentMode === 'peghole'
          ? `Click plate to snap ${activePresetDef.name} onto +12.5 mm small peg holes`
          : `Click plate to snap ${activePresetDef?.name ?? 'part'} onto 25 mm Multiholes`;
      case 'place-custom':
        return 'Click plate to stamp your custom .STL/.3MF part onto the 25 mm MU grid';
      case 'ruler':
        return rulerPoints.length === 0
          ? 'Click first point in the viewport to start measuring'
          : rulerPoints.length === 1
            ? 'Click second point to measure 3D clearance distance'
            : 'Click anywhere to start a new measurement';
      default:
        return viewMode === '3d'
          ? 'Drag to orbit · Right-drag to pan · Scroll to zoom · Click or drag plates & parts'
          : 'Drag to pan · Scroll to zoom · Click or drag plates & parts';
    }
  })();

  return (
    <div
      className="relative h-full w-full select-none bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950"
      onPointerDown={(e) => {
        pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onPointerMissed={(e) => {
          if (activeTool !== 'select' && activeTool !== 'wall-edit') return;
          const down = pointerDownPosRef.current;
          if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
          clearSelection();
        }}
      >
        <color attach="background" args={['#0b1120']} />

        {/* Dynamic Studio Lighting */}
        <ambientLight intensity={0.62} />
        <hemisphereLight args={['#e2e8f0', '#1e293b', 0.45]} />
        <directionalLight
          position={[cx + shadowExtent * 0.65, cy + shadowExtent * 0.85, shadowExtent * 1.4]}
          intensity={1.15}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-shadowExtent}
          shadow-camera-right={shadowExtent}
          shadow-camera-top={shadowExtent}
          shadow-camera-bottom={-shadowExtent}
          shadow-camera-near={100}
          shadow-camera-far={shadowExtent * 4}
          shadow-bias={-0.0005}
        />
        <directionalLight
          position={[cx - shadowExtent, cy - shadowExtent * 0.4, shadowExtent * 0.7]}
          intensity={0.35}
          color="#bae6fd"
        />

        <CameraRig orbitEnabled={!isDragging} />

        <WallScene onDragChange={setIsDragging} />
        <GridAndPlates validationMap={validationMap} onDragChange={setIsDragging} />
        <ComponentsLayer validationMap={validationMap} onDragChange={setIsDragging} />
        <RulerOverlay />
      </Canvas>

      {/* Top-Left Status & Hint HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <div className="rounded-md bg-slate-900/90 px-2.5 py-1 text-xs text-slate-200 ring-1 ring-slate-700/80 backdrop-blur">
          {toolHint}
        </div>
        {activeTool === 'ruler' && rulerPoints.length > 0 && (
          <button
            type="button"
            onClick={clearRuler}
            className="pointer-events-auto rounded-md bg-cyan-950/90 px-2 py-1 text-xs font-medium text-cyan-200 ring-1 ring-cyan-500/50 hover:bg-cyan-900"
          >
            Clear Ruler
          </button>
        )}
      </div>

      {/* Bottom-Left Validation Summary & Status Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2">
        {errorCount > 0 && (
          <div className="rounded-md bg-rose-950/90 px-2.5 py-1 text-xs font-medium text-rose-200 ring-1 ring-rose-500/60">
            {errorCount} conflict{errorCount === 1 ? '' : 's'}
          </div>
        )}
        {warnCount > 0 && (
          <div className="rounded-md bg-amber-950/90 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/60">
            {warnCount} warning{warnCount === 1 ? '' : 's'}
          </div>
        )}
        {errorCount === 0 && warnCount === 0 && (doc.plates.length > 0 || doc.components.length > 0) && (
          <div className="rounded-md bg-emerald-950/90 px-2.5 py-1 text-xs font-medium text-emerald-200 ring-1 ring-emerald-500/50">
            All clearances valid
          </div>
        )}

        {statusVisualization === 'by-status' && (
          <div className="flex items-center gap-3 rounded-md bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-200 ring-1 ring-slate-700/80">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400/70" /> Planned
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Printed
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Mounted
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
