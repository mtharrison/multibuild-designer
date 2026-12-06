import { useEffect, useMemo, useState } from 'react';
import { Edges, Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCatalogItem,
  getComponentAttachmentMode,
  isShellParentKind,
} from '../../domain/catalog';
import { MU_MM, type PlacedComponent, type ValidationMap } from '../../domain/types';
import {
  getPlateFrontZ,
  snapWorldToMultiholeGrid,
  snapWorldToPegholeGrid,
} from '../../domain/units';
import { resolveAllComponentSpatials } from '../../domain/validation';
import {
  getCustomAssetGeometry,
  parseAndNormalizeMesh,
  setCustomAssetGeometry,
} from '../../geometry/meshLoader';
import { getProceduralPartGeometry } from '../../geometry/partGeometry';
import { loadMeshBinary } from '../../storage/db';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';
import { STATUS_COLORS } from './GridAndPlates';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

interface ComponentsLayerProps {
  validationMap: ValidationMap;
  onDragChange: (dragging: boolean) => void;
}

export function ComponentsLayer({ validationMap, onDragChange }: ComponentsLayerProps) {
  const doc = useProjectStore((s) => s.present);
  const addComponent = useProjectStore((s) => s.addComponent);
  const updateComponent = useProjectStore((s) => s.updateComponent);
  const beginBatch = useProjectStore((s) => s.beginBatch);
  const endBatch = useProjectStore((s) => s.endBatch);

  const activeTool = useUiStore((s) => s.activeTool);
  const statusVisualization = useUiStore((s) => s.statusVisualization);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const setSelection = useUiStore((s) => s.setSelection);
  const toggleSelection = useUiStore((s) => s.toggleSelection);
  const activeComponentColorHex = useUiStore((s) => s.activeComponentColorHex);
  const componentPreset = useUiStore((s) => s.componentPreset);
  const addRulerPoint = useUiStore((s) => s.addRulerPoint);
  const showToast = useUiStore((s) => s.showToast);

  const [hoveredShellId, setHoveredShellId] = useState<string | null>(null);
  const [geoRevision, setGeoRevision] = useState(0);
  const [draggingComp, setDraggingComp] = useState<{
    id: string;
    attachMode: 'multihole' | 'peghole';
    grabOffsetGx: number;
    grabOffsetGy: number;
  } | null>(null);

  // Lazy-hydrate persisted custom STL/3MF geometries from IndexedDB after page reload
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      let hydratedAny = false;
      for (const meta of doc.customAssets) {
        if (getCustomAssetGeometry(meta)) continue;
        const stored = await loadMeshBinary(meta.id);
        if (!stored || cancelled) continue;
        try {
          const norm = parseAndNormalizeMesh(stored.buffer, stored.format, {
            unitScale: meta.unitScale,
            rotationDeg: meta.rotationDeg,
            alignBackFace: meta.alignBackFace,
          });
          setCustomAssetGeometry(meta, norm.geometry);
          hydratedAny = true;
        } catch {
          // Ignore corrupted stored binary during hydration
        }
      }
      if (hydratedAny && !cancelled) {
        setGeoRevision((r) => r + 1);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [doc.customAssets]);

  // End component drag on window pointerup
  useEffect(() => {
    if (!draggingComp) return;
    const onUp = () => {
      endBatch();
      setDraggingComp(null);
      onDragChange(false);
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, [draggingComp, endBatch, onDragChange]);

  const layerMap = useMemo(() => new Map(doc.layers.map((l) => [l.id, l])), [doc.layers]);
  const spatials = useMemo(() => resolveAllComponentSpatials(doc), [doc]);
  const activePresetDef = getCatalogItem(componentPreset.kind);
  const ignoreMultiBoardClicks = activeTool === 'wall-edit';
  const placingShellChild =
    activeTool === 'place-component' && activePresetDef?.attachmentMode === 'shell-child';

  const visibleComponents = useMemo(
    () => doc.components.filter((c) => layerMap.get(c.layerId)?.visible !== false),
    [doc.components, layerMap]
  );

  const handleDragPlaneMove = (e: ThreeEvent<PointerEvent>) => {
    if (!draggingComp) return;
    e.stopPropagation();
    const snapped =
      draggingComp.attachMode === 'peghole'
        ? snapWorldToPegholeGrid(e.point.x - MU_MM * 0.5, e.point.y - MU_MM * 0.5, doc.gridOriginMm)
        : snapWorldToMultiholeGrid(e.point.x, e.point.y, doc.gridOriginMm);
    updateComponent(draggingComp.id, {
      gx: snapped.gx - draggingComp.grabOffsetGx,
      gy: snapped.gy - draggingComp.grabOffsetGy,
    });
  };

  const renderComponentMesh = (comp: PlacedComponent) => {
    const sp = spatials[comp.id];
    if (!sp) return null;

    const layer = layerMap.get(comp.layerId);
    const isLocked = Boolean(layer?.locked);
    const isGhost = Boolean(layer?.ghost) && statusVisualization === 'by-layer';
    const isSelected = selectedIds.includes(comp.id);
    const issues = validationMap[comp.id] ?? [];
    const hasError = issues.some((i) => i.severity === 'error');
    const hasWarn = !hasError && issues.some((i) => i.severity === 'warning');
    const isSnapTarget = placingShellChild && isShellParentKind(comp.kind);
    const isHoveredTarget = isSnapTarget && hoveredShellId === comp.id;

    const displayColor =
      statusVisualization === 'by-status' ? STATUS_COLORS[comp.buildStatus] : comp.colorHex;
    const opacity =
      statusVisualization === 'by-status' && comp.buildStatus === 'planned'
        ? 0.48
        : isGhost
          ? 0.36
          : 1;

    let geometry: THREE.BufferGeometry | null = null;
    let position: [number, number, number] = sp.center;
    if (comp.kind === 'custom-mesh') {
      const meta = doc.customAssets.find((a) => a.id === comp.customAssetId);
      // Use geoRevision in render path so hydrated geometries re-render immediately
      void geoRevision;
      geometry = meta ? getCustomAssetGeometry(meta) : null;
      // Custom normalized meshes have minZ = 0, centered X/Y
      if (geometry) {
        position = [sp.center[0], sp.center[1], sp.box.minZ];
      }
    } else {
      geometry = getProceduralPartGeometry(comp.kind, comp.params).geometry;
    }

    const customAssetMeta =
      comp.kind === 'custom-mesh'
        ? doc.customAssets.find((a) => a.id === comp.customAssetId)
        : undefined;
    const attachMode = getComponentAttachmentMode(comp.kind, customAssetMeta?.attachmentMode);

    return (
      <group
        key={comp.id}
        position={position}
        rotation={[0, 0, THREE.MathUtils.degToRad(comp.rotationDeg)]}
      >
        <mesh
          geometry={geometry ?? undefined}
          raycast={ignoreMultiBoardClicks ? NOOP_RAYCAST : THREE.Mesh.prototype.raycast}
          castShadow
          receiveShadow
          onPointerOver={(e) => {
            if (isSnapTarget) {
              e.stopPropagation();
              setHoveredShellId(comp.id);
            }
          }}
          onPointerOut={() => {
            if (hoveredShellId === comp.id) setHoveredShellId(null);
          }}
          onPointerDown={(e) => {
            if (activeTool === 'ruler') return;
            if (isSnapTarget) {
              e.stopPropagation();
              const newId = addComponent({
                kind: componentPreset.kind,
                gx: comp.gx,
                gy: comp.gy,
                parentId: comp.id,
                childSlot: activePresetDef?.childSlot,
                params: componentPreset.params,
                colorHex: activeComponentColorHex,
                layerId: comp.layerId,
              });
              setSelection([newId], 'component');
              showToast(`Attached ${activePresetDef?.shortName ?? componentPreset.kind} to MultiBin Shell.`);
              return;
            }
            if (activeTool !== 'select') return;
            e.stopPropagation();
            if (isLocked) {
              showToast(`Layer "${layer?.name}" is locked.`);
              return;
            }
            if (e.shiftKey) {
              toggleSelection(comp.id, 'component');
              return;
            }
            setSelection([comp.id], 'component');
            // Board-mounted components can be dragged across the grid
            if (!comp.parentId && (attachMode === 'multihole' || attachMode === 'peghole')) {
              const snapped =
                attachMode === 'peghole'
                  ? snapWorldToPegholeGrid(
                      e.point.x - MU_MM * 0.5,
                      e.point.y - MU_MM * 0.5,
                      doc.gridOriginMm
                    )
                  : snapWorldToMultiholeGrid(e.point.x, e.point.y, doc.gridOriginMm);
              beginBatch();
              setDraggingComp({
                id: comp.id,
                attachMode,
                grabOffsetGx: snapped.gx - comp.gx,
                grabOffsetGy: snapped.gy - comp.gy,
              });
              onDragChange(true);
            }
          }}
          onClick={(e) => {
            if (activeTool === 'ruler') {
              e.stopPropagation();
              addRulerPoint([e.point.x, e.point.y, e.point.z]);
            } else if (activeTool === 'select' || isSnapTarget) {
              e.stopPropagation();
            }
          }}
        >
          {!geometry && <boxGeometry args={sp.size} />}
          <meshStandardMaterial
            color={displayColor}
            roughness={0.48}
            metalness={0.08}
            emissive={isHoveredTarget ? '#0284c7' : hasError ? '#7f1d1d' : '#000000'}
            emissiveIntensity={isHoveredTarget ? 0.45 : hasError ? 0.35 : 0}
            transparent={opacity < 1}
            opacity={opacity}
          />
          {(isSelected || hasError || hasWarn || isHoveredTarget || isGhost) && (
            <Edges
              threshold={20}
              color={
                hasError
                  ? '#ef4444'
                  : hasWarn
                    ? '#f59e0b'
                    : isHoveredTarget
                      ? '#38bdf8'
                      : isSelected
                        ? '#38bdf8'
                        : '#94a3b8'
              }
            />
          )}
        </mesh>

        {/* Text badge for Label Holders and Placeholder Blocks */}
        {(comp.kind === 'label-holder' || comp.kind === 'placeholder') &&
          comp.params.labelText && (
            <Html
              position={[0, 0, sp.size[2] / 2 + 2]}
              center
              wrapperClass="pointer-events-none select-none"
              zIndexRange={[20, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div className="max-w-[120px] truncate rounded bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-slate-100 ring-1 ring-slate-600/80">
                {comp.params.labelText}
              </div>
            </Html>
          )}
      </group>
    );
  };

  return (
    <group>
      {visibleComponents.map(renderComponentMesh)}

      {draggingComp && (
        <mesh
          position={[700, 450, getPlateFrontZ(doc.mountConfig.offsetMm) + 2]}
          onPointerMove={handleDragPlaneMove}
          onClick={(e) => e.stopPropagation()}
          visible={false}
        >
          <planeGeometry args={[16000, 16000]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      )}
    </group>
  );
}
