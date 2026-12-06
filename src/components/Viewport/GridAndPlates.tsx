import { useEffect, useMemo, useState } from 'react';
import { Edges } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getCatalogItem, getComponentAttachmentMode } from '../../domain/catalog';
import { computePlateMountJunctions } from '../../domain/plateRoles';
import { getPolygonBounds } from '../../domain/polygon';
import {
  MU_MM,
  PLATE_THICKNESS_MM,
  type BuildStatus,
  type ValidationMap,
} from '../../domain/types';
import {
  clampPlateDimensionMu,
  getPlateFrontZ,
  gridToWorldMm,
  snapWorldToMultiholeGrid,
  snapWorldToPegholeGrid,
} from '../../domain/units';
import { getMountPillarGeometry, getPlateGeometry } from '../../geometry/tileGeometry';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

export const STATUS_COLORS: Record<BuildStatus, string> = {
  planned: '#38bdf8',
  printed: '#f59e0b',
  mounted: '#22c55e',
};

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

interface GridAndPlatesProps {
  validationMap: ValidationMap;
  onDragChange: (dragging: boolean) => void;
}

export function GridAndPlates({ validationMap, onDragChange }: GridAndPlatesProps) {
  const doc = useProjectStore((s) => s.present);
  const addPlate = useProjectStore((s) => s.addPlate);
  const updatePlate = useProjectStore((s) => s.updatePlate);
  const addComponent = useProjectStore((s) => s.addComponent);
  const beginBatch = useProjectStore((s) => s.beginBatch);
  const endBatch = useProjectStore((s) => s.endBatch);

  const activeTool = useUiStore((s) => s.activeTool);
  const showGrid = useUiStore((s) => s.showGrid);
  const statusVisualization = useUiStore((s) => s.statusVisualization);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const setSelection = useUiStore((s) => s.setSelection);
  const toggleSelection = useUiStore((s) => s.toggleSelection);
  const activeLayerId = useUiStore((s) => s.activeLayerId);
  const activePlateColorHex = useUiStore((s) => s.activePlateColorHex);
  const activeComponentColorHex = useUiStore((s) => s.activeComponentColorHex);
  const platePreset = useUiStore((s) => s.platePreset);
  const componentPreset = useUiStore((s) => s.componentPreset);
  const activeCustomAssetId = useUiStore((s) => s.activeCustomAssetId);
  const addRulerPoint = useUiStore((s) => s.addRulerPoint);
  const showToast = useUiStore((s) => s.showToast);

  const [hoverCell, setHoverCell] = useState<{ gx: number; gy: number } | null>(null);
  const [draggingPlate, setDraggingPlate] = useState<{
    id: string;
    grabOffsetGx: number;
    grabOffsetGy: number;
  } | null>(null);

  const layerMap = useMemo(
    () => new Map(doc.layers.map((l) => [l.id, l])),
    [doc.layers]
  );

  const visiblePlates = useMemo(
    () => doc.plates.filter((p) => layerMap.get(p.layerId)?.visible !== false),
    [doc.plates, layerMap]
  );

  const mountJunctions = useMemo(
    () => computePlateMountJunctions(visiblePlates),
    [visiblePlates]
  );

  const bounds = useMemo(() => getPolygonBounds(doc.wallPolygon), [doc.wallPolygon]);

  // 25 mm MU minor grid + 50 mm LU major grid aligned to gridOriginMm
  const { minorGridGeo, majorGridGeo } = useMemo(() => {
    const pad = 100;
    const minX = bounds.minX - pad;
    const maxX = bounds.maxX + pad;
    const minY = bounds.minY - pad;
    const maxY = bounds.maxY + pad;

    const startGx = Math.floor((minX - doc.gridOriginMm.x) / MU_MM);
    const endGx = Math.ceil((maxX - doc.gridOriginMm.x) / MU_MM);
    const startGy = Math.floor((minY - doc.gridOriginMm.y) / MU_MM);
    const endGy = Math.ceil((maxY - doc.gridOriginMm.y) / MU_MM);

    const minorVerts: number[] = [];
    const majorVerts: number[] = [];

    for (let gx = startGx; gx <= endGx; gx++) {
      const x = doc.gridOriginMm.x + gx * MU_MM;
      const target = gx % 2 === 0 ? majorVerts : minorVerts;
      target.push(x, minY, 0.8, x, maxY, 0.8);
    }
    for (let gy = startGy; gy <= endGy; gy++) {
      const y = doc.gridOriginMm.y + gy * MU_MM;
      const target = gy % 2 === 0 ? majorVerts : minorVerts;
      target.push(minX, y, 0.8, maxX, y, 0.8);
    }

    const minor = new THREE.BufferGeometry();
    minor.setAttribute('position', new THREE.Float32BufferAttribute(minorVerts, 3));
    const major = new THREE.BufferGeometry();
    major.setAttribute('position', new THREE.Float32BufferAttribute(majorVerts, 3));
    return { minorGridGeo: minor, majorGridGeo: major };
  }, [bounds, doc.gridOriginMm]);

  useEffect(() => {
    return () => {
      minorGridGeo.dispose();
      majorGridGeo.dispose();
    };
  }, [minorGridGeo, majorGridGeo]);

  // End plate drag on pointerup
  useEffect(() => {
    if (!draggingPlate) return;
    const onUp = () => {
      endBatch();
      setDraggingPlate(null);
      onDragChange(false);
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, [draggingPlate, endBatch, onDragChange]);

  const plateFrontZ = getPlateFrontZ(doc.mountConfig.offsetMm);
  const ignoreMultiBoardClicks = activeTool === 'wall-edit';
  const activeCompDef = getCatalogItem(componentPreset.kind);
  const activeCustomMeta = doc.customAssets.find((a) => a.id === activeCustomAssetId);

  const isBoardPlacementTool =
    activeTool === 'place-plate' ||
    (activeTool === 'place-component' && activeCompDef?.attachmentMode !== 'shell-child') ||
    (activeTool === 'place-custom' && Boolean(activeCustomMeta));

  const computeSnappedHover = (xMm: number, yMm: number) => {
    if (activeTool === 'place-plate') {
      const wMu = clampPlateDimensionMu(platePreset.widthMu, platePreset.style);
      const hMu = clampPlateDimensionMu(platePreset.heightMu, platePreset.style);
      const snapped = snapWorldToMultiholeGrid(
        xMm - (wMu * MU_MM) / 2,
        yMm - (hMu * MU_MM) / 2,
        doc.gridOriginMm
      );
      return snapped;
    }

    const attachMode =
      activeTool === 'place-custom'
        ? getComponentAttachmentMode('custom-mesh', activeCustomMeta?.attachmentMode)
        : getComponentAttachmentMode(componentPreset.kind);

    if (attachMode === 'peghole') {
      return snapWorldToPegholeGrid(xMm - MU_MM * 0.5, yMm - MU_MM * 0.5, doc.gridOriginMm);
    }
    return snapWorldToMultiholeGrid(xMm, yMm, doc.gridOriginMm);
  };

  const handlePlaneMove = (e: ThreeEvent<PointerEvent>) => {
    if (draggingPlate) {
      e.stopPropagation();
      const snapped = snapWorldToMultiholeGrid(e.point.x, e.point.y, doc.gridOriginMm);
      updatePlate(draggingPlate.id, {
        gx: snapped.gx - draggingPlate.grabOffsetGx,
        gy: snapped.gy - draggingPlate.grabOffsetGy,
      });
      return;
    }
    if (isBoardPlacementTool) {
      setHoverCell(computeSnappedHover(e.point.x, e.point.y));
    } else if (hoverCell) {
      setHoverCell(null);
    }
  };

  const handlePlaneClick = (e: ThreeEvent<MouseEvent>) => {
    if (activeTool === 'ruler') {
      e.stopPropagation();
      addRulerPoint([e.point.x, e.point.y, plateFrontZ]);
      return;
    }

    if (!isBoardPlacementTool) return;
    e.stopPropagation();
    const cell = computeSnappedHover(e.point.x, e.point.y);

    if (activeTool === 'place-plate') {
      const newId = addPlate({
        style: platePreset.style,
        outerShape: platePreset.outerShape,
        role: platePreset.role,
        gx: cell.gx,
        gy: cell.gy,
        widthMu: platePreset.widthMu,
        heightMu: platePreset.heightMu,
        colorHex: activePlateColorHex,
        layerId: activeLayerId,
      });
      setSelection([newId], 'plate');
    } else if (activeTool === 'place-component') {
      const newId = addComponent({
        kind: componentPreset.kind,
        gx: cell.gx,
        gy: cell.gy,
        params: componentPreset.params,
        colorHex: activeComponentColorHex,
        layerId: activeLayerId,
      });
      setSelection([newId], 'component');
    } else if (activeTool === 'place-custom' && activeCustomMeta) {
      const newId = addComponent({
        kind: 'custom-mesh',
        gx: cell.gx,
        gy: cell.gy,
        customAssetId: activeCustomMeta.id,
        label: activeCustomMeta.name,
        colorHex: activeComponentColorHex,
        layerId: activeLayerId,
      });
      setSelection([newId], 'component');
    }
  };

  const ghostPlateGeo = useMemo(() => {
    if (activeTool !== 'place-plate') return null;
    return getPlateGeometry(
      platePreset.style,
      clampPlateDimensionMu(platePreset.widthMu, platePreset.style),
      clampPlateDimensionMu(platePreset.heightMu, platePreset.style)
    );
  }, [activeTool, platePreset.style, platePreset.widthMu, platePreset.heightMu]);

  return (
    <group>
      {/* 25 mm MU Minor Grid & 50 mm LU Major Grid */}
      {showGrid && (
        <group>
          <lineSegments geometry={minorGridGeo}>
            <lineBasicMaterial color="#64748b" transparent opacity={0.22} />
          </lineSegments>
          <lineSegments geometry={majorGridGeo}>
            <lineBasicMaterial color="#38bdf8" transparent opacity={0.34} />
          </lineSegments>
        </group>
      )}

      {/* Wall Mounting Standoff Pillars (rendered when mount offset > 0) */}
      {doc.mountConfig.offsetMm > 0 &&
        mountJunctions.junctions.map((j) => {
          const pos = gridToWorldMm(j.gx, j.gy, doc.gridOriginMm);
          const pillarGeo = getMountPillarGeometry(doc.mountConfig.offsetMm, j.kind);
          return (
            <mesh
              key={j.key}
              geometry={pillarGeo}
              position={[pos.x, pos.y, 0]}
              raycast={ignoreMultiBoardClicks ? NOOP_RAYCAST : THREE.Mesh.prototype.raycast}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color="#94a3b8" roughness={0.55} metalness={0.25} />
            </mesh>
          );
        })}

      {/* Placed MultiBoard Plates */}
      {visiblePlates.map((plate) => {
        const layer = layerMap.get(plate.layerId);
        const isLocked = Boolean(layer?.locked);
        const isGhost = Boolean(layer?.ghost) && statusVisualization === 'by-layer';
        const isSelected = selectedIds.includes(plate.id);
        const issues = validationMap[plate.id] ?? [];
        const hasError = issues.some((i) => i.severity === 'error');
        const hasWarn = !hasError && issues.some((i) => i.severity === 'warning');

        const world = gridToWorldMm(plate.gx, plate.gy, doc.gridOriginMm);
        const geo = getPlateGeometry(plate.style, plate.widthMu, plate.heightMu);
        const displayColor =
          statusVisualization === 'by-status' ? STATUS_COLORS[plate.buildStatus] : plate.colorHex;
        const opacity =
          statusVisualization === 'by-status' && plate.buildStatus === 'planned'
            ? 0.48
            : isGhost
              ? 0.36
              : 1;

        return (
          <mesh
            key={plate.id}
            geometry={geo}
            position={[world.x, world.y, doc.mountConfig.offsetMm]}
            raycast={ignoreMultiBoardClicks ? NOOP_RAYCAST : THREE.Mesh.prototype.raycast}
            castShadow
            receiveShadow
            onPointerDown={(e) => {
              if (activeTool !== 'select') return;
              e.stopPropagation();
              if (isLocked) {
                showToast(`Layer "${layer?.name}" is locked.`);
                return;
              }
              if (e.shiftKey) {
                toggleSelection(plate.id, 'plate');
                return;
              }
              setSelection([plate.id], 'plate');
              const snapped = snapWorldToMultiholeGrid(e.point.x, e.point.y, doc.gridOriginMm);
              beginBatch();
              setDraggingPlate({
                id: plate.id,
                grabOffsetGx: snapped.gx - plate.gx,
                grabOffsetGy: snapped.gy - plate.gy,
              });
              onDragChange(true);
            }}
            onClick={(e) => {
              if (activeTool === 'ruler') {
                e.stopPropagation();
                addRulerPoint([e.point.x, e.point.y, plateFrontZ]);
              } else if (activeTool === 'select') {
                e.stopPropagation();
              }
            }}
          >
            <meshStandardMaterial
              color={displayColor}
              roughness={0.58}
              metalness={0.08}
              transparent={opacity < 1}
              opacity={opacity}
            />
            {(isSelected || hasError || hasWarn || isGhost) && (
              <Edges
                threshold={18}
                color={
                  hasError
                    ? '#ef4444'
                    : hasWarn
                      ? '#f59e0b'
                      : isSelected
                        ? '#38bdf8'
                        : '#94a3b8'
                }
              />
            )}
          </mesh>
        );
      })}

      {/* Placement Hover Ghost Preview */}
      {hoverCell && activeTool === 'place-plate' && ghostPlateGeo && (
        <mesh
          geometry={ghostPlateGeo}
          position={[
            gridToWorldMm(hoverCell.gx, hoverCell.gy, doc.gridOriginMm).x,
            gridToWorldMm(hoverCell.gx, hoverCell.gy, doc.gridOriginMm).y,
            doc.mountConfig.offsetMm + 0.5,
          ]}
        >
          <meshStandardMaterial
            color={activePlateColorHex}
            transparent
            opacity={0.45}
            depthWrite={false}
          />
          <Edges color="#38bdf8" />
        </mesh>
      )}

      {hoverCell && (activeTool === 'place-component' || activeTool === 'place-custom') && isBoardPlacementTool && (() => {
        const dims =
          activeTool === 'place-custom' && activeCustomMeta
            ? activeCustomMeta.boundsMm
            : activeCompDef
              ? activeCompDef.computeDimensionsMm(componentPreset.params)
              : ([50, 50, 50] as [number, number, number]);
        const world = gridToWorldMm(hoverCell.gx, hoverCell.gy, doc.gridOriginMm);
        const attachMode =
          activeTool === 'place-custom'
            ? getComponentAttachmentMode('custom-mesh', activeCustomMeta?.attachmentMode)
            : getComponentAttachmentMode(componentPreset.kind);
        const cx = attachMode === 'peghole' ? world.x + MU_MM * 0.5 : world.x + dims[0] / 2;
        const cy = attachMode === 'peghole' ? world.y + MU_MM * 0.5 : world.y + dims[1] / 2;
        return (
          <mesh position={[cx, cy, plateFrontZ + dims[2] / 2]}>
            <boxGeometry args={dims} />
            <meshStandardMaterial
              color={attachMode === 'peghole' ? '#a855f7' : '#38bdf8'}
              transparent
              opacity={0.35}
              depthWrite={false}
            />
            <Edges color={attachMode === 'peghole' ? '#e879f9' : '#7dd3fc'} />
          </mesh>
        );
      })()}

      {/* Invisible Raycast Interaction Plane for Placement, Ruler, & Plate Dragging */}
      {(isBoardPlacementTool || draggingPlate !== null || activeTool === 'ruler') && (
        <mesh
          position={[
            (bounds.minX + bounds.maxX) / 2,
            (bounds.minY + bounds.maxY) / 2,
            activeTool === 'ruler'
              ? 0.5
              : activeTool === 'place-plate'
                ? doc.mountConfig.offsetMm + PLATE_THICKNESS_MM / 2
                : plateFrontZ,
          ]}
          onPointerMove={handlePlaneMove}
          onPointerOut={() => setHoverCell(null)}
          onClick={handlePlaneClick}
          visible={false}
        >
          <planeGeometry args={[16000, 16000]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      )}
    </group>
  );
}
