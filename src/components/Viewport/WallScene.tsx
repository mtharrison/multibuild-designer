import { useEffect, useMemo, useRef, useState } from 'react';
import { Edges, Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  edgeLength,
  getPolygonBounds,
  isValidSimplePolygon,
  resizePolygonEdge,
} from '../../domain/polygon';
import {
  WALL_THICKNESS_MM,
  type DisplayUnit,
  type Point2D,
  type WallObstacle,
} from '../../domain/types';
import { displayToMm, formatLength, mmToDisplay } from '../../domain/units';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

interface PolygonEditorProps {
  polygon: Point2D[];
  displayUnit: DisplayUnit;
  zLayer: number;
  editable: boolean;
  showDimensions: boolean;
  accentColor: string;
  labelClassName: string;
  onDraftChange?: (draft: Point2D[] | null, invalid: boolean) => void;
  onCommitPolygon: (next: Point2D[]) => boolean;
  onDragChange: (dragging: boolean) => void;
  onToast: (msg: string) => void;
}

function PolygonHandlesOverlay({
  polygon,
  displayUnit,
  zLayer,
  editable,
  showDimensions,
  accentColor,
  labelClassName,
  onDraftChange,
  onCommitPolygon,
  onDragChange,
  onToast,
}: PolygonEditorProps) {
  const beginBatch = useProjectStore((s) => s.beginBatch);
  const endBatch = useProjectStore((s) => s.endBatch);

  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [draftPoly, setDraftPoly] = useState<Point2D[] | null>(null);
  const [draftInvalid, setDraftInvalid] = useState(false);
  const [editingEdgeIdx, setEditingEdgeIdx] = useState<number | null>(null);
  const [editingEdgeValue, setEditingEdgeValue] = useState('');

  const activePoly = draftPoly ?? polygon;

  useEffect(() => {
    if (draggingIdx === null) return;
    const handleUp = () => {
      if (draftPoly) {
        if (isValidSimplePolygon(draftPoly)) {
          onCommitPolygon(draftPoly);
        } else {
          onToast('Rejected self-intersecting polygon.');
        }
      }
      endBatch();
      setDraggingIdx(null);
      setDraftPoly(null);
      setDraftInvalid(false);
      onDraftChange?.(null, false);
      onDragChange(false);
    };
    window.addEventListener('pointerup', handleUp);
    return () => window.removeEventListener('pointerup', handleUp);
  }, [
    draggingIdx,
    draftPoly,
    onCommitPolygon,
    endBatch,
    onDraftChange,
    onDragChange,
    onToast,
  ]);

  const handleVertexMove = (e: ThreeEvent<PointerEvent>) => {
    if (draggingIdx === null) return;
    e.stopPropagation();
    const snappedX = Math.round(e.point.x / 10) * 10;
    const snappedY = Math.round(e.point.y / 10) * 10;
    const next = (draftPoly ?? polygon).map((pt, i) =>
      i === draggingIdx ? { x: snappedX, y: snappedY } : pt
    );
    const invalid = !isValidSimplePolygon(next);
    setDraftPoly(next);
    setDraftInvalid(invalid);
    onDraftChange?.(next, invalid);
  };

  const handleInsertVertex = (edgeIdx: number) => {
    const a = polygon[edgeIdx];
    const b = polygon[(edgeIdx + 1) % polygon.length];
    const mid: Point2D = {
      x: Math.round((a.x + b.x) / 2 / 10) * 10,
      y: Math.round((a.y + b.y) / 2 / 10) * 10,
    };
    const next = [
      ...polygon.slice(0, edgeIdx + 1),
      mid,
      ...polygon.slice(edgeIdx + 1),
    ];
    if (!onCommitPolygon(next)) {
      onToast('Could not insert vertex at this edge.');
    }
  };

  const handleDeleteVertex = (idx: number) => {
    if (polygon.length <= 3) {
      onToast('A polygon must have at least 3 vertices.');
      return;
    }
    const next = polygon.filter((_, i) => i !== idx);
    if (!onCommitPolygon(next)) {
      onToast('Deleting this vertex would create a self-intersecting polygon.');
    }
  };

  const commitEdgeLengthEdit = (edgeIdx: number) => {
    const parsed = Number.parseFloat(editingEdgeValue);
    setEditingEdgeIdx(null);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onToast('Enter a positive dimension value.');
      return;
    }
    const newLenMm = displayToMm(parsed, displayUnit);
    const updated = resizePolygonEdge(polygon, edgeIdx, newLenMm);
    if (!updated) {
      onToast('Dimension is too small or would create a self-intersecting polygon.');
      return;
    }
    onCommitPolygon(updated);
  };

  return (
    <group>
      {/* Drag capture plane while dragging a vertex */}
      {draggingIdx !== null && (
        <mesh
          position={[700, 450, zLayer + 1]}
          onPointerMove={handleVertexMove}
          onClick={(e) => e.stopPropagation()}
          visible={false}
        >
          <planeGeometry args={[20000, 20000]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      )}

      {/* Edge Dimension Labels & Midpoint Insert Handles */}
      {(showDimensions || editable) &&
        activePoly.map((a, i) => {
          const b = activePoly[(i + 1) % activePoly.length];
          const len = edgeLength(a, b);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const normLen = Math.hypot(dx, dy) || 1;
          const nx = dy / normLen;
          const ny = -dx / normLen;
          const ox = nx * 24;
          const oy = ny * 24;
          const tx = (-0.5 + nx * 0.5) * 100;
          const ty = (-0.5 - ny * 0.5) * 100;

          return (
            <group key={`edge-${i}`}>
              {showDimensions && (
                <Html
                  position={[mx + ox, my + oy, zLayer]}
                  wrapperClass="pointer-events-none select-none"
                  zIndexRange={[20, 0]}
                  style={{ pointerEvents: 'none' }}
                >
                  <div style={{ transform: `translate(${tx}%, ${ty}%)` }}>
                    {editingEdgeIdx === i ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitEdgeLengthEdit(i);
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="pointer-events-auto flex items-center gap-1 rounded bg-slate-950 px-1.5 py-0.5 text-[10px] font-mono text-sky-100 ring-2 ring-sky-400 shadow-lg"
                      >
                        <input
                          type="number"
                          step="any"
                          autoFocus
                          value={editingEdgeValue}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setEditingEdgeValue(e.target.value)}
                          onBlur={() => commitEdgeLengthEdit(i)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingEdgeIdx(null);
                            }
                          }}
                          className="w-16 bg-transparent text-right text-[10px] font-mono text-white focus:outline-none"
                        />
                        <span className="text-slate-400">{displayUnit}</span>
                      </form>
                    ) : (
                      <div
                        title="Double-click to edit dimension"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          const val = mmToDisplay(len, displayUnit);
                          setEditingEdgeValue(
                            String(Number(val.toFixed(displayUnit === 'mm' ? 1 : 2)))
                          );
                          setEditingEdgeIdx(i);
                        }}
                        className={`pointer-events-auto cursor-text select-none whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-mono font-medium shadow transition ${labelClassName}`}
                      >
                        {formatLength(len, displayUnit)}
                      </div>
                    )}
                  </div>
                </Html>
              )}

              {/* Clickable midpoint handle to insert a new vertex */}
              {editable && (
                <mesh
                  position={[mx, my, zLayer + 2]}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleInsertVertex(i);
                  }}
                >
                  <circleGeometry args={[10, 16]} />
                  <meshBasicMaterial color={accentColor} />
                </mesh>
              )}
            </group>
          );
        })}

      {/* Draggable Corner Vertex Handles */}
      {editable &&
        activePoly.map((pt, i) => (
          <mesh
            key={`vert-${i}`}
            position={[pt.x, pt.y, zLayer + 3]}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.shiftKey || e.button === 2) {
                handleDeleteVertex(i);
                return;
              }
              beginBatch();
              setDraggingIdx(i);
              setDraftPoly(polygon);
              onDragChange(true);
            }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.stopPropagation();
              handleDeleteVertex(i);
            }}
          >
            <circleGeometry args={[14, 20]} />
            <meshBasicMaterial
              color={draggingIdx === i ? '#f97316' : draftInvalid ? '#ef4444' : '#f8fafc'}
            />
          </mesh>
        ))}
    </group>
  );
}

function buildExtrudedPolygonGeometry(poly: Point2D[], depth: number, zStart: number): THREE.BufferGeometry {
  const safe = poly.length >= 3 ? poly : [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  const shape = new THREE.Shape();
  shape.moveTo(safe[0].x, safe[0].y);
  for (let i = 1; i < safe.length; i++) {
    shape.lineTo(safe[i].x, safe[i].y);
  }
  shape.closePath();
  // Note: three@0.175.0 requires bevelEnabled:true with zero bevel thickness/size to triangulate caps
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1, depth),
    bevelEnabled: true,
    bevelThickness: 0,
    bevelSize: 0,
    bevelSegments: 1,
  });
  if (zStart !== 0) {
    geo.translate(0, 0, zStart);
  }
  geo.computeVertexNormals();
  return geo;
}

function ObstacleMesh({
  obs,
  isSelected,
  displayUnit,
  activeTool,
  onSelect,
  onRulerPoint,
  onDragChange,
  onToast,
}: {
  obs: WallObstacle;
  isSelected: boolean;
  displayUnit: DisplayUnit;
  activeTool: string;
  onSelect: () => void;
  onRulerPoint: (pt: [number, number, number]) => void;
  onDragChange: (dragging: boolean) => void;
  onToast: (msg: string) => void;
}) {
  const setObstaclePolygon = useProjectStore((s) => s.setObstaclePolygon);
  const beginBatch = useProjectStore((s) => s.beginBatch);
  const endBatch = useProjectStore((s) => s.endBatch);

  const [draftPoly, setDraftPoly] = useState<Point2D[] | null>(null);
  const [draftInvalid, setDraftInvalid] = useState(false);
  const [draggingBody, setDraggingBody] = useState<{
    startX: number;
    startY: number;
    origPoly: Point2D[];
  } | null>(null);

  const activePoly = draftPoly ?? obs.polygon;
  const depth = Math.max(4, obs.depthMm);

  const geo = useMemo(
    () => buildExtrudedPolygonGeometry(activePoly, depth, 0),
    [activePoly, depth]
  );

  useEffect(() => {
    return () => geo.dispose();
  }, [geo]);

  useEffect(() => {
    if (!draggingBody) return;
    const onUp = () => {
      endBatch();
      setDraggingBody(null);
      onDragChange(false);
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, [draggingBody, endBatch, onDragChange]);

  const bounds = getPolygonBounds(activePoly);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const canEditPoly = isSelected && (activeTool === 'select' || activeTool === 'wall-edit');

  return (
    <group>
      <mesh
        geometry={geo}
        onPointerDown={(e) => {
          if (activeTool === 'ruler') return;
          if (activeTool !== 'select' && activeTool !== 'wall-edit') return;
          e.stopPropagation();
          onSelect();
          beginBatch();
          setDraggingBody({
            startX: e.point.x,
            startY: e.point.y,
            origPoly: obs.polygon,
          });
          onDragChange(true);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (activeTool === 'ruler') {
            onRulerPoint([e.point.x, e.point.y, e.point.z]);
          } else {
            onSelect();
          }
        }}
      >
        <meshStandardMaterial
          color={draftInvalid ? '#991b1b' : isSelected ? '#fb7185' : '#ef4444'}
          transparent
          opacity={0.44}
          roughness={0.5}
        />
        <Edges color={draftInvalid ? '#ef4444' : isSelected ? '#fef08a' : '#fca5a5'} />
      </mesh>

      {/* Drag body capture plane */}
      {draggingBody && (
        <mesh
          position={[cx, cy, depth + 2]}
          onPointerMove={(e) => {
            e.stopPropagation();
            const dx = Math.round((e.point.x - draggingBody.startX) / 10) * 10;
            const dy = Math.round((e.point.y - draggingBody.startY) / 10) * 10;
            const shifted = draggingBody.origPoly.map((p) => ({ x: p.x + dx, y: p.y + dy }));
            setObstaclePolygon(obs.id, shifted);
          }}
          onClick={(e) => e.stopPropagation()}
          visible={false}
        >
          <planeGeometry args={[20000, 20000]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      )}

      {/* Obstacle Label */}
      <Html
        position={[cx, cy, depth + 2]}
        center
        wrapperClass="pointer-events-none select-none"
        zIndexRange={[20, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div className="pointer-events-none select-none whitespace-nowrap rounded bg-rose-950/90 px-1.5 py-0.5 text-[10px] font-medium text-rose-200 ring-1 ring-rose-500/60">
          {obs.label}
        </div>
      </Html>

      {/* Interactive Polygon Editor Handles + Double-Click Edge Dimensions when selected */}
      {canEditPoly && (
        <PolygonHandlesOverlay
          polygon={obs.polygon}
          displayUnit={displayUnit}
          zLayer={depth + 5}
          editable={true}
          showDimensions={true}
          accentColor="#f43f5e"
          labelClassName="bg-rose-950/95 text-rose-100 ring-1 ring-rose-400/70 hover:bg-rose-900 hover:ring-rose-300"
          onDraftChange={(d, inv) => {
            setDraftPoly(d);
            setDraftInvalid(inv);
          }}
          onCommitPolygon={(next) => setObstaclePolygon(obs.id, next)}
          onDragChange={onDragChange}
          onToast={onToast}
        />
      )}
    </group>
  );
}

interface WallSceneProps {
  onDragChange: (dragging: boolean) => void;
}

export function WallScene({ onDragChange }: WallSceneProps) {
  const wallPolygon = useProjectStore((s) => s.present.wallPolygon);
  const displayUnit = useProjectStore((s) => s.present.displayUnit);
  const obstacles = useProjectStore((s) => s.present.obstacles);
  const setWallPolygon = useProjectStore((s) => s.setWallPolygon);

  const activeTool = useUiStore((s) => s.activeTool);
  const viewMode = useUiStore((s) => s.viewMode);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const selectedEntityKind = useUiStore((s) => s.selectedEntityKind);
  const setSelection = useUiStore((s) => s.setSelection);
  const addRulerPoint = useUiStore((s) => s.addRulerPoint);
  const showToast = useUiStore((s) => s.showToast);

  const [draftWallPoly, setDraftWallPoly] = useState<Point2D[] | null>(null);
  const [draftWallInvalid, setDraftWallInvalid] = useState(false);
  const wallPointerDownRef = useRef(false);

  const activeWallPoly = draftWallPoly ?? wallPolygon;

  const wallGeo = useMemo(
    () => buildExtrudedPolygonGeometry(activeWallPoly, WALL_THICKNESS_MM, -WALL_THICKNESS_MM),
    [activeWallPoly]
  );

  useEffect(() => {
    return () => wallGeo.dispose();
  }, [wallGeo]);

  const obstacleSelected = selectedEntityKind === 'obstacle' && selectedIds.length > 0;
  const isWallEdit = activeTool === 'wall-edit' && !obstacleSelected;
  const showWallDimensions = isWallEdit || viewMode === '2d';

  return (
    <group>
      {/* Main Extruded Wall */}
      <mesh
        geometry={wallGeo}
        receiveShadow
        onPointerDown={() => {
          wallPointerDownRef.current = activeTool === 'select' || activeTool === 'wall-edit';
        }}
        onClick={(e) => {
          const startedOnWall = wallPointerDownRef.current;
          wallPointerDownRef.current = false;
          if (activeTool === 'ruler') {
            e.stopPropagation();
            addRulerPoint([e.point.x, e.point.y, e.point.z]);
          } else if (
            (activeTool === 'select' || activeTool === 'wall-edit') &&
            startedOnWall &&
            e.delta <= 4
          ) {
            e.stopPropagation();
            setSelection([], null);
          }
        }}
      >
        <meshStandardMaterial
          color={draftWallInvalid ? '#5c2626' : '#334155'}
          roughness={0.88}
          metalness={0.04}
        />
        <Edges
          threshold={15}
          color={draftWallInvalid ? '#ef4444' : isWallEdit ? '#38bdf8' : '#64748b'}
        />
      </mesh>

      {/* Wall Polygon Editor & Edge Dimensions */}
      <PolygonHandlesOverlay
        polygon={wallPolygon}
        displayUnit={displayUnit}
        zLayer={6}
        editable={isWallEdit}
        showDimensions={showWallDimensions}
        accentColor="#0ea5e9"
        labelClassName="bg-slate-900/90 text-sky-200 ring-1 ring-slate-700/80 hover:bg-slate-800 hover:ring-sky-400"
        onDraftChange={(d, inv) => {
          setDraftWallPoly(d);
          setDraftWallInvalid(inv);
        }}
        onCommitPolygon={(next) => setWallPolygon(next)}
        onDragChange={onDragChange}
        onToast={showToast}
      />

      {/* Polygon Keep-Out Obstacles */}
      {obstacles.map((obs) => (
        <ObstacleMesh
          key={obs.id}
          obs={obs}
          isSelected={selectedIds.includes(obs.id)}
          displayUnit={displayUnit}
          activeTool={activeTool}
          onSelect={() => setSelection([obs.id], 'obstacle')}
          onRulerPoint={addRulerPoint}
          onDragChange={onDragChange}
          onToast={showToast}
        />
      ))}
    </group>
  );
}
