import JSZip from 'jszip';
import type { ProjectDocument } from '../domain/types';

export interface BundleManifestV1 {
  schemaVersion: 1;
  exportedAt: number;
  project: ProjectDocument;
}

export interface ImportedBundleResult {
  project: ProjectDocument;
  binaries: Record<string, { buffer: ArrayBuffer; format: 'stl' | '3mf' }>;
}

export async function exportProjectBundle(
  project: ProjectDocument,
  getAssetBinary: (assetId: string) => Promise<{ buffer: ArrayBuffer; format: 'stl' | '3mf' } | null>
): Promise<Uint8Array> {
  const zip = new JSZip();
  const manifest: BundleManifestV1 = {
    schemaVersion: 1,
    exportedAt: Date.now(),
    project,
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const assetsFolder = zip.folder('assets');
  if (assetsFolder) {
    for (const asset of project.customAssets) {
      const bin = await getAssetBinary(asset.id);
      if (bin) {
        assetsFolder.file(`${asset.id}.${asset.format}`, new Uint8Array(bin.buffer));
      }
    }
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function importProjectBundle(
  zipBytes: ArrayBuffer | Uint8Array
): Promise<ImportedBundleResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(zipBytes);
  } catch {
    throw new Error('Selected file is not a valid .mbdesign.zip archive.');
  }

  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error('Archive is missing manifest.json.');
  }

  let parsed: BundleManifestV1;
  try {
    const text = await manifestFile.async('string');
    parsed = JSON.parse(text) as BundleManifestV1;
  } catch {
    throw new Error('manifest.json inside archive is corrupted or unreadable.');
  }

  if (parsed.schemaVersion !== 1 || !parsed.project) {
    throw new Error(`Unsupported bundle schema version: ${String(parsed?.schemaVersion)}`);
  }

  const project = parsed.project;
  if (!Array.isArray(project.wallPolygon) || project.wallPolygon.length < 3) {
    throw new Error('Archive project is missing a valid wall polygon.');
  }
  if (!Array.isArray(project.layers) || project.layers.length === 0) {
    throw new Error('Archive project is missing layers.');
  }

  const binaries: Record<string, { buffer: ArrayBuffer; format: 'stl' | '3mf' }> = {};
  for (const asset of project.customAssets ?? []) {
    const entry = zip.file(`assets/${asset.id}.${asset.format}`);
    if (entry) {
      const u8 = await entry.async('uint8array');
      const copy = u8.slice().buffer;
      binaries[asset.id] = {
        buffer: copy,
        format: asset.format,
      };
    }
  }

  return { project, binaries };
}

export function sanitizeBundleFileName(projectName: string): string {
  const slug = projectName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'multibuild-wall'}.mbdesign.zip`;
}
