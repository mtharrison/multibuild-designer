import { useEffect, useMemo, useRef, useState } from 'react';
import { Edges, Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { edgeLength, isValidSimplePolygon, resizePolygonEdge } from '../../domain/polygon';
import { WALL_THICKNESS_MM, type Point2D } from '../../domain/types';
import { displayToMm, formatLength, mmToDisplay } from '../../domain/units';
import { useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

interface WallSceneProps {
  onDragChange: (dragging: boolean) => void;
}

export function WallScene({ onDragChange }: WallSceneProps) {
  const wallPolygon = useProjectStore((s) => s.present.wallPolygon);
  const displayUnit = useProjectStore((s) => s.present.displayUnit);
  const obstacles = useProjectStore((s) => s.present.obstacles);
  const referenceObjects = useProjectStore((s) => s.present.referenceObjects);
  const setWallPolygon = useProjectStore((s) => s.setWallPolygon);
  const beginBatch = useProjectStore((s) => s.beginBatch);
  const endBatch = useProjectStore((s) => s.endBatch);

  const activeTool = useUiStore((s) => s.activeTool);
  const viewMode = useUiStore((s) => s.viewMode);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const setSelection = useUiStore((s) => s.setSelection);
  const addRulerPoint = useUiStore((s) => s.addRulerPoint);
  const showToast = useUiStore((s) => s.showToast);

  const [draggingVertexIdx, setDraggingVertexIdx] = useState<number | null>(null);
  const [draftPolygon, setDraftPolygon] = useState<Point2D[] | null>(null);
  const [draftInvalid, setDraftInvalid] = useState(false);
  const [editingEdgeIdx, setEditingEdgeIdx] = useState<number | null>(null);
  const [editingEdgeValue, setEditingEdgeValue] = useState('');
  const wallPointerDownRef = useRef(false);

  const activePoly = draftPolygon ?? wallPolygon;

  const wallGeo = useMemo(() => {
    const poly = activePoly.length >= 3 ? activePoly : wallPolygon;
    const shape = new THREE.Shape();
    shape.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      shape.lineTo(poly[i].x, poly[i].y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: WALL_THICKNESS_MM,
      bevelEnabled: true,
      bevelThickness: 0,
      bevelSize: 0,
      bevelSegments: 1,
    });
    // Wall front face lies strictly on Z = 0, body extends backward to Z = -80
    geo.translate(0, 0, -WALL_THICKNESS_MM);
    geo.computeVertexNormals();
    return geo;
  }, [activePoly, wallPolygon]);

  useEffect(() => {
    return () => wallGeo.dispose();
  }, [wallGeo]);

  // Finish vertex drag on global pointerup
  useEffect(() => {
    if (draggingVertexIdx === null) return;
    const handleUp = () => {
      if (draftPolygon) {
        if (isValidSimplePolygon(draftPolygon)) {
          setWallPolygon(draftPolygon);
        } else {
          showToast('Rejected self-intersecting wall polygon.');
        }
      }
      endBatch();
      setDraggingVertexIdx(null);
      setDraftPolygon(null);
      setDraftInvalid(false);
      onDragChange(false);
    };
    window.addEventListener('pointerup', handleUp);
    return () => window.removeEventListener('pointerup', handleUp);
  }, [draggingVertexIdx, draftPolygon, setWallPolygon, endBatch, onDragChange, showToast]);

  const handleVertexPointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (draggingVertexIdx === null) return;
    e.stopPropagation();
    const snappedX = Math.round(e.point.x / 10) * 10;
    const snappedY = Math.round(e.point.y / 10) * 10;
    const next = (draftPolygon ?? wallPolygon).map((pt, i) =>
      i === draggingVertexIdx ? { x: snappedX, y: snappedY } : pt
    );
    setDraftPolygon(next);
    setDraftInvalid(!isValidSimplePolygon(next));
  };

  const handleInsertVertex = (edgeIdx: number) => {
    const a = wallPolygon[edgeIdx];
    const b = wallPolygon[(edgeIdx + 1) % wallPolygon.length];
    const mid: Point2D = {
      x: Math.round(((a.x + b.x) / 2) / 10) * 10,
      y: Math.round(((a.y + b.y) / 2) / 10) * 10,
    };
    const next = [
      ...wallPolygon.slice(0, edgeIdx + 1),
      mid,
      ...wallPolygon.slice(edgeIdx + 1),
    ];
    if (!setWallPolygon(next)) {
      showToast('Could not insert vertex at this edge.');
    }
  };

  const handleDeleteVertex = (idx: number) => {
    if (wallPolygon.length <= 3) {
      showToast('A wall polygon must have at least 3 vertices.');
      return;
    }
    const next = wallPolygon.filter((_, i) => i !== idx);
    if (!setWallPolygon(next)) {
      showToast('Deleting this vertex would create a self-intersecting wall.');
    }
  };

  const commitEdgeLengthEdit = (edgeIdx: number) => {
    const parsed = Number.parseFloat(editingEdgeValue);
    setEditingEdgeIdx(null);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      showToast('Enter a positive dimension value.');
      return;
    }
    const newLenMm = displayToMm(parsed, displayUnit);
    const updated = resizePolygonEdge(wallPolygon, edgeIdx, newLenMm);
    if (!updated) {
      showToast('Dimension is too small or would create a self-intersecting wall.');
      return;
    }
    setWallPolygon(updated);
  };

  const isWallEdit = activeTool === 'wall-edit';
  const showDimensions = isWallEdit || viewMode === '2d';

  return (
    <group>
      {/* Main Extruded Wall */}
      <mesh
        geometry={wallGeo}
        receiveShadow
        onPointerDown={() => {
          wallPointerDownRef.current = activeTool === 'select';
        }}
        onClick={(e) => {
          const startedOnWall = wallPointerDownRef.current;
          wallPointerDownRef.current = false;
          if (activeTool === 'ruler') {
            e.stopPropagation();
            addRulerPoint([e.point.x, e.point.y, e.point.z]);
          } else if (activeTool === 'select' && startedOnWall && e.delta <= 4) {
            e.stopPropagation();
            setSelection([], null);
          }
        }}
      >
        <meshStandardMaterial
          color={draftInvalid ? '#5c2626' : '#334155'}
          roughness={0.88}
          metalness={0.04}
        />
        <Edges
          threshold={15}
          color={draftInvalid ? '#ef4444' : isWallEdit ? '#38bdf8' : '#64748b'}
        />
      </mesh>

      {/* Drag capture plane while dragging a wall vertex */}
      {draggingVertexIdx !== null && (
        <mesh
          position={[700, 450, 2]}
          onPointerMove={handleVertexPointerMove}
          visible={false}
        >
          <planeGeometry args={[20000, 20000]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      )}

      {/* Edge Dimension Labels (2D view or Wall Edit mode) */}
      {showDimensions &&
        activePoly.map((a, i) => {
          const b = activePoly[(i + 1) % activePoly.length];
          const len = edgeLength(a, b);
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          // Outward unit normal for CCW polygon
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const normLen = Math.hypot(dx, dy) || 1;
          const nx = dy / normLen;
          const ny = -dx / normLen;
          const ox = nx * 26;
          const oy = ny * 26;
          // Anchor label strictly outside the edge along its outward normal so it never overlaps midpoint handles
          const tx = (-0.5 + nx * 0.5) * 100;
          const ty = (-0.5 - ny * 0.5) * 100;

          return (
            <group key={`edge-${i}`}>
              <Html
                position={[mx + ox, my + oy, 6]}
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
                        setEditingEdgeValue(String(Number(val.toFixed(displayUnit === 'mm' ? 1 : 2))));
                        setEditingEdgeIdx(i);
                      }}
                      className="pointer-events-auto cursor-text select-none whitespace-nowrap rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-mono font-medium text-sky-200 ring-1 ring-slate-700/80 shadow transition hover:bg-slate-800 hover:ring-sky-400"
                    >
                      {formatLength(len, displayUnit)}
                    </div>
                  )}
                </div>
              </Html>

              {/* Clickable midpoint handle to insert a new vertex */}
              {isWallEdit && (
                <mesh
                  position={[mx, my, 8]}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleInsertVertex(i);
                  }}
                >
                  <circleGeometry args={[12, 16]} />
                  <meshBasicMaterial color="#0ea5e9" />
                </mesh>
              )}
            </group>
          );
        })}

      {/* Draggable Corner Vertex Handles in Wall Edit mode */}
      {isWallEdit &&
        activePoly.map((pt, i) => (
          <mesh
            key={`vert-${i}`}
            position={[pt.x, pt.y, 6]}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.shiftKey || e.button === 2) {
                handleDeleteVertex(i);
                return;
              }
              beginBatch();
              setDraggingVertexIdx(i);
              setDraftPolygon(wallPolygon);
              onDragChange(true);
            }}
            onContextMenu={(e) => {
              e.stopPropagation();
              handleDeleteVertex(i);
            }}
          >
            <circleGeometry args={[16, 20]} />
            <meshBasicMaterial
              color={draggingVertexIdx === i ? '#f97316' : draftInvalid ? '#ef4444' : '#f8fafc'}
            />
          </mesh>
        ))}

      {/* Wall Keep-Out Obstacles */}
      {obstacles.map((obs) => {
        const depth = Math.max(4, obs.depthMm);
        const isSelected = selectedIds.includes(obs.id);
        return (
          <group
            key={obs.id}
            position={[obs.xMm + obs.widthMm / 2, obs.yMm + obs.heightMm / 2, depth / 2]}
          >
            <mesh
              onPointerDown={(e) => {
                if (activeTool === 'select') e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (activeTool === 'ruler') {
                  addRulerPoint([e.point.x, e.point.y, e.point.z]);
                } else {
                  setSelection([obs.id], 'obstacle');
                }
              }}
            >
              <boxGeometry args={[obs.widthMm, obs.heightMm, depth]} />
              <meshStandardMaterial
                color={isSelected ? '#fb7185' : '#ef4444'}
                transparent
                opacity={0.42}
                roughness={0.5}
              />
              <Edges color={isSelected ? '#fef08a' : '#fca5a5'} />
            </mesh>
            <Html
              position={[0, 0, depth / 2 + 2]}
              center
              wrapperClass="pointer-events-none select-none"
              zIndexRange={[20, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div className="whitespace-nowrap rounded bg-rose-950/90 px-1.5 py-0.5 text-[10px] font-medium text-rose-200 ring-1 ring-rose-500/60">
                {obs.label}
              </div>
            </Html>
          </group>
        );
      })}

      {/* 3D Reference Furniture Objects (Desk, Monitor, Workbench) */}
      {referenceObjects.map((ref) => {
        const isSelected = selectedIds.includes(ref.id);
        return (
          <group
            key={ref.id}
            position={[
              ref.xMm + ref.widthMm / 2,
              ref.yMm + ref.heightMm / 2,
              ref.zMm + ref.depthMm / 2,
            ]}
          >
            <mesh
              castShadow
              receiveShadow
              onPointerDown={(e) => {
                if (activeTool === 'select') e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (activeTool === 'ruler') {
                  addRulerPoint([e.point.x, e.point.y, e.point.z]);
                } else {
                  setSelection([ref.id], 'reference');
                }
              }}
            >
              <boxGeometry args={[ref.widthMm, ref.heightMm, ref.depthMm]} />
              <meshStandardMaterial
                color={ref.colorHex}
                roughness={0.75}
                metalness={0.08}
                transparent
                opacity={0.88}
              />
              <Edges color={isSelected ? '#38bdf8' : '#94a3b8'} />
            </mesh>
            <Html
              position={[0, ref.heightMm / 2 + 12, 0]}
              center
              wrapperClass="pointer-events-none select-none"
              zIndexRange={[20, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div className="whitespace-nowrap rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 ring-1 ring-slate-600/70">
                {ref.label}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
