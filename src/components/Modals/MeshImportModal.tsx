import { useEffect, useMemo, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { AlertTriangle, RotateCw, Upload, X } from 'lucide-react';
import * as THREE from 'three';
import type { CustomMeshAssetMeta, DisplayUnit } from '../../domain/types';
import { UNIT_TO_MM } from '../../domain/units';
import {
  detectMeshFormat,
  normalizeMeshGeometry,
  parseRawMeshBuffer,
  setCustomAssetGeometry,
} from '../../geometry/meshLoader';
import { loadMeshBinary, saveMeshBinary } from '../../storage/db';
import { makeId, useProjectStore } from '../../store/useProjectStore';
import { useUiStore } from '../../store/useUiStore';

function PreviewScene({
  geometry,
  boundsMm,
}: {
  geometry: THREE.BufferGeometry;
  boundsMm: [number, number, number];
}) {
  const maxDim = Math.max(boundsMm[0], boundsMm[1], boundsMm[2], 40);
  const planeSize = Math.max(maxDim * 2.2, 120);

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[maxDim * 2, maxDim * 2, maxDim * 3]} intensity={1.1} />
      <directionalLight position={[-maxDim * 2, -maxDim, maxDim]} intensity={0.4} color="#7dd3fc" />

      {/* Wall / Tile Plane at Z = 0 */}
      <mesh position={[0, 0, -0.5]}>
        <planeGeometry args={[planeSize, planeSize]} />
        <meshStandardMaterial color="#1e293b" transparent opacity={0.75} side={THREE.DoubleSide} />
      </mesh>
      <gridHelper
        args={[planeSize, Math.max(4, Math.round(planeSize / 25)), '#38bdf8', '#334155']}
        rotation={[Math.PI / 2, 0, 0]}
      />

      {/* Normalized Custom Part Preview */}
      <mesh geometry={geometry}>
        <meshStandardMaterial color="#f97316" roughness={0.45} metalness={0.1} />
      </mesh>

      <OrbitControls makeDefault target={[0, 0, boundsMm[2] / 2]} />
    </>
  );
}

export function MeshImportModal() {
  const importModalOpen = useUiStore((s) => s.importModalOpen);
  const editingAssetId = useUiStore((s) => s.editingAssetId);
  const closeImportModal = useUiStore((s) => s.closeImportModal);
  const setActiveCustomAssetId = useUiStore((s) => s.setActiveCustomAssetId);
  const setSidebarTab = useUiStore((s) => s.setSidebarTab);
  const showToast = useUiStore((s) => s.showToast);

  const customAssets = useProjectStore((s) => s.present.customAssets);
  const addCustomAsset = useProjectStore((s) => s.addCustomAsset);
  const updateCustomAsset = useProjectStore((s) => s.updateCustomAsset);

  const existingMeta = editingAssetId
    ? customAssets.find((a) => a.id === editingAssetId)
    : undefined;

  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [rawGeometry, setRawGeometry] = useState<THREE.BufferGeometry | null>(null);
  const [format, setFormat] = useState<'stl' | '3mf'>('stl');
  const [fileName, setFileName] = useState('');
  const [name, setName] = useState('');
  const [sourceUnit, setSourceUnit] = useState<DisplayUnit>('mm');
  const [rotationDeg, setRotationDeg] = useState<[number, number, number]>([0, 0, 0]);
  const [alignBackFace, setAlignBackFace] = useState(true);
  const [attachmentMode, setAttachmentMode] = useState<'multihole' | 'peghole'>('multihole');
  const [anchorX, setAnchorX] = useState(0);
  const [anchorY, setAnchorY] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reset or load existing asset when modal opens
  useEffect(() => {
    if (!importModalOpen) return;
    setError(null);
    if (existingMeta) {
      setName(existingMeta.name);
      setFileName(existingMeta.fileName);
      setFormat(existingMeta.format);
      setSourceUnit(existingMeta.sourceUnit);
      setRotationDeg([...existingMeta.rotationDeg]);
      setAlignBackFace(existingMeta.alignBackFace);
      setAttachmentMode(existingMeta.attachmentMode);
      setAnchorX(existingMeta.anchorOffsetMm[0]);
      setAnchorY(existingMeta.anchorOffsetMm[1]);
      void (async () => {
        const stored = await loadMeshBinary(existingMeta.id);
        if (stored) {
          try {
            const raw = parseRawMeshBuffer(stored.buffer, stored.format);
            setRawBuffer(stored.buffer);
            setRawGeometry(raw);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load stored mesh');
          }
        }
      })();
    } else {
      setRawBuffer(null);
      setRawGeometry(null);
      setFileName('');
      setName('');
      setSourceUnit('mm');
      setRotationDeg([0, 0, 0]);
      setAlignBackFace(true);
      setAttachmentMode('multihole');
      setAnchorX(0);
      setAnchorY(0);
    }
  }, [importModalOpen, existingMeta]);

  useEffect(() => {
    return () => {
      rawGeometry?.dispose();
    };
  }, [rawGeometry]);

  const normalized = useMemo(() => {
    if (!rawGeometry) return null;
    try {
      return normalizeMeshGeometry(rawGeometry, {
        unitScale: UNIT_TO_MM[sourceUnit],
        rotationDeg,
        alignBackFace,
      });
    } catch {
      return null;
    }
  }, [rawGeometry, sourceUnit, rotationDeg, alignBackFace]);

  useEffect(() => {
    return () => {
      normalized?.geometry.dispose();
    };
  }, [normalized]);

  if (!importModalOpen) return null;

  const handleFile = async (file: File) => {
    setError(null);
    const detected = detectMeshFormat(file.name);
    if (!detected) {
      setError('Unsupported file type. Please choose a .STL or .3MF file.');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const raw = parseRawMeshBuffer(buf, detected);
      rawGeometry?.dispose();
      setRawBuffer(buf);
      setRawGeometry(raw);
      setFormat(detected);
      setFileName(file.name);
      if (!name) {
        setName(file.name.replace(/\.(stl|3mf)$/i, ''));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse mesh file.');
    }
  };

  const rotateAxis = (axis: 0 | 1 | 2) => {
    setRotationDeg((prev) => {
      const next: [number, number, number] = [...prev];
      next[axis] = (next[axis] + 90) % 360;
      return next;
    });
  };

  const handleSave = async () => {
    if (!rawBuffer || !normalized) return;
    const assetId = existingMeta?.id ?? makeId('mesh');
    const cleanName = name.trim() || fileName.replace(/\.(stl|3mf)$/i, '') || 'Custom Part';

    const meta: CustomMeshAssetMeta = {
      id: assetId,
      name: cleanName,
      format,
      fileName: fileName || `${cleanName}.${format}`,
      sourceUnit,
      unitScale: UNIT_TO_MM[sourceUnit],
      rotationDeg,
      alignBackFace,
      anchorOffsetMm: [anchorX, anchorY],
      attachmentMode,
      boundsMm: normalized.boundsMm,
      triangleCount: normalized.triangleCount,
      createdAt: existingMeta?.createdAt ?? Date.now(),
    };

    await saveMeshBinary(assetId, rawBuffer, format);
    // Store a dedicated clone in the shared runtime cache (modal preview disposes its own copy on close)
    setCustomAssetGeometry(meta, normalized.geometry.clone());

    if (existingMeta) {
      updateCustomAsset(assetId, meta);
      showToast(`Updated "${cleanName}" orientation & settings.`);
    } else {
      addCustomAsset(meta);
      showToast(`Saved "${cleanName}" to My Parts. Click the wall to stamp!`);
    }

    setSidebarTab('my-parts');
    setActiveCustomAssetId(assetId);
    closeImportModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-xs text-slate-200 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              {existingMeta ? `Edit Custom Part: ${existingMeta.name}` : 'Import Custom .STL / .3MF Part'}
            </h2>
            <p className="text-[11px] text-slate-400">
              Scale units, orient Fusion 360 flat exports upright, and align the mounting face to Z = 0.
            </p>
          </div>
          <button
            type="button"
            onClick={closeImportModal}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-2">
          {/* Left: Upload & 3D Preview */}
          <div className="flex flex-col gap-3">
            {!normalized ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex h-72 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition ${
                  isDraggingFile
                    ? 'border-sky-400 bg-sky-950/40'
                    : 'border-slate-700 bg-slate-950/60 hover:border-sky-500/70'
                }`}
              >
                <Upload className="h-8 w-8 text-sky-400" />
                <div className="mt-2 font-semibold text-slate-100">
                  Drop .STL or .3MF file here
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  or click to browse local Fusion 360 / CAD exports
                </div>
              </div>
            ) : (
              <div className="relative h-72 overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
                <Canvas camera={{ position: [140, 110, 180], fov: 40 }}>
                  <color attach="background" args={['#090f1d']} />
                  <PreviewScene geometry={normalized.geometry} boundsMm={normalized.boundsMm} />
                </Canvas>
                <div className="pointer-events-none absolute left-2 top-2 rounded bg-slate-900/90 px-2 py-1 font-mono text-[10px] text-sky-300 ring-1 ring-slate-700">
                  {normalized.boundsMm[0]} × {normalized.boundsMm[1]} × {normalized.boundsMm[2]} mm
                  {' · '}
                  {normalized.triangleCount.toLocaleString()} tris
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2 right-2 rounded bg-slate-800/90 px-2 py-1 text-[11px] text-slate-200 ring-1 ring-slate-600 hover:bg-slate-700"
                >
                  Replace File
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".stl,.3mf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />

            {error && (
              <div className="flex items-start gap-2 rounded-md bg-rose-950/80 p-2.5 text-rose-200 ring-1 ring-rose-500/50">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {normalized?.highPolyWarning && (
              <div className="flex items-start gap-2 rounded-md bg-amber-950/80 p-2.5 text-amber-200 ring-1 ring-amber-500/50">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  High triangle count ({normalized.triangleCount.toLocaleString()} tris). Consider
                  simplifying in Fusion 360 if viewport FPS drops.
                </span>
              </div>
            )}
          </div>

          {/* Right: Configuration Controls */}
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Display Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Caliper Wall Mount"
                className="w-full rounded bg-slate-950 px-2.5 py-1.5 text-slate-100 ring-1 ring-slate-700 focus:outline-none focus:ring-sky-500"
              />
            </label>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Source CAD Units</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['mm', 'cm', 'in'] as DisplayUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setSourceUnit(u)}
                    className={`rounded py-1.5 font-mono uppercase ring-1 ${
                      sourceUnit === u
                        ? 'bg-sky-600 text-white ring-sky-500'
                        : 'bg-slate-950 text-slate-400 ring-slate-700'
                    }`}
                  >
                    {u} (×{UNIT_TO_MM[u]})
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">
                  90° Orientation ({rotationDeg.join('° / ')}°)
                </span>
                <button
                  type="button"
                  onClick={() => setRotationDeg([0, 0, 0])}
                  className="text-[10px] text-sky-400 hover:underline"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    [0, 'Rotate X +90°'],
                    [1, 'Rotate Y +90°'],
                    [2, 'Rotate Z +90°'],
                  ] as const
                ).map(([axis, label]) => (
                  <button
                    key={axis}
                    type="button"
                    onClick={() => rotateAxis(axis)}
                    className="flex items-center justify-center gap-1 rounded bg-slate-800 py-1.5 font-medium text-slate-100 hover:bg-slate-700"
                  >
                    <RotateCw className="h-3 w-3" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 rounded bg-slate-950/80 px-2.5 py-2 ring-1 ring-slate-800">
              <input
                type="checkbox"
                checked={alignBackFace}
                onChange={(e) => setAlignBackFace(e.target.checked)}
                className="accent-sky-500"
              />
              <span>Align back mounting face flush to wall plane (Z = 0)</span>
            </label>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Snap Grid Attachment</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAttachmentMode('multihole')}
                  className={`rounded py-1.5 font-medium ring-1 ${
                    attachmentMode === 'multihole'
                      ? 'bg-sky-600/25 text-sky-200 ring-sky-500'
                      : 'bg-slate-950 text-slate-400 ring-slate-700'
                  }`}
                >
                  25 mm Multihole
                </button>
                <button
                  type="button"
                  onClick={() => setAttachmentMode('peghole')}
                  className={`rounded py-1.5 font-medium ring-1 ${
                    attachmentMode === 'peghole'
                      ? 'bg-purple-600/25 text-purple-200 ring-purple-500'
                      : 'bg-slate-950 text-slate-400 ring-slate-700'
                  }`}
                >
                  +12.5 mm Peg Hole
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Anchor Offset X (mm)</span>
                <input
                  type="number"
                  step={2.5}
                  value={anchorX}
                  onChange={(e) => setAnchorX(Number(e.target.value) || 0)}
                  className="w-full rounded bg-slate-950 px-2 py-1 font-mono ring-1 ring-slate-700"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-400">Anchor Offset Y (mm)</span>
                <input
                  type="number"
                  step={2.5}
                  value={anchorY}
                  onChange={(e) => setAnchorY(Number(e.target.value) || 0)}
                  className="w-full rounded bg-slate-950 px-2 py-1 font-mono ring-1 ring-slate-700"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-4 py-3">
          <button
            type="button"
            onClick={closeImportModal}
            className="rounded-md bg-slate-800 px-3 py-1.5 font-medium text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!normalized}
            onClick={() => void handleSave()}
            className="rounded-md bg-sky-600 px-4 py-1.5 font-semibold text-white shadow hover:bg-sky-500 disabled:opacity-40"
          >
            {existingMeta ? 'Save Changes' : 'Save to My Parts'}
          </button>
        </div>
      </div>
    </div>
  );
}
