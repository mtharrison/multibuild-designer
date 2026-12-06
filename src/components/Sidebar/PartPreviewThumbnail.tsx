import { useEffect, useMemo, useState } from 'react';
import { Box } from 'lucide-react';
import type { ComponentKind, ComponentParams, CustomMeshAssetMeta } from '../../domain/types';
import {
  getCustomAssetGeometry,
  parseAndNormalizeMesh,
  setCustomAssetGeometry,
} from '../../geometry/meshLoader';
import {
  getProceduralPartThumbnail,
  renderGeometryThumbnail,
} from '../../geometry/partThumbnail';
import { loadMeshBinary } from '../../storage/db';

interface BaseProps {
  alt: string;
  colorHex: string;
  selected?: boolean;
  className?: string;
}

interface ProceduralPreviewProps extends BaseProps {
  kind: ComponentKind;
  params: ComponentParams;
  customAsset?: undefined;
}

interface CustomAssetPreviewProps extends BaseProps {
  customAsset: CustomMeshAssetMeta;
  kind?: undefined;
  params?: undefined;
}

export type PartPreviewThumbnailProps = ProceduralPreviewProps | CustomAssetPreviewProps;

export function PartPreviewThumbnail({
  alt,
  colorHex,
  selected = false,
  className = 'h-14 w-14',
  kind,
  params,
  customAsset,
}: PartPreviewThumbnailProps) {
  const [hydratedRev, setHydratedRev] = useState(0);

  // Ensure custom mesh geometry is hydrated from IndexedDB when viewing the My STL tab
  useEffect(() => {
    if (!customAsset) return;
    if (getCustomAssetGeometry(customAsset)) return;

    let cancelled = false;
    void (async () => {
      const stored = await loadMeshBinary(customAsset.id);
      if (!stored || cancelled) return;
      try {
        const norm = parseAndNormalizeMesh(stored.buffer, stored.format, {
          unitScale: customAsset.unitScale,
          rotationDeg: customAsset.rotationDeg,
          alignBackFace: customAsset.alignBackFace,
        });
        setCustomAssetGeometry(customAsset, norm.geometry);
        if (!cancelled) {
          setHydratedRev((r) => r + 1);
        }
      } catch {
        // Ignore corrupted mesh binaries in thumbnail preview
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [customAsset]);

  const dataUrl = useMemo(() => {
    if (customAsset) {
      void hydratedRev;
      const geo = getCustomAssetGeometry(customAsset);
      if (!geo) return null;
      const key = `custom:${customAsset.id}:${customAsset.unitScale}:${customAsset.rotationDeg.join(',')}:${customAsset.alignBackFace}:${colorHex.toLowerCase()}`;
      return renderGeometryThumbnail(geo, colorHex, key);
    }
    if (kind) {
      return getProceduralPartThumbnail(kind, params ?? {}, colorHex);
    }
    return null;
  }, [customAsset, hydratedRev, kind, params, colorHex]);

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md ring-1 transition ${className} ${
        selected
          ? 'bg-[radial-gradient(circle_at_35%_28%,rgba(56,189,248,0.22),rgba(15,23,42,0.96))] ring-sky-500/60'
          : 'bg-[radial-gradient(circle_at_35%_28%,rgba(148,163,184,0.14),rgba(15,23,42,0.96))] ring-slate-800'
      }`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={alt}
          draggable={false}
          className="h-full w-full object-contain p-0.5 select-none"
        />
      ) : (
        <Box className="h-5 w-5 text-slate-600" />
      )}
    </div>
  );
}
