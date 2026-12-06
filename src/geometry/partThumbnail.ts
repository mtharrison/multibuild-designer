import * as THREE from 'three';
import { getCatalogItem } from '../domain/catalog';
import type { ComponentKind, ComponentParams } from '../domain/types';
import { getProceduralPartGeometry } from './partGeometry';

const THUMBNAIL_SIZE_PX = 160;
const CAMERA_FOV_DEG = 32;
const CAMERA_FILL_RATIO = 0.8;
const MAX_CACHE_ENTRIES = 240;

// 3/4 isometric-style direction viewing front (+Z), right (+X), and slightly above (+Y)
const VIEW_DIRECTION = new THREE.Vector3(0.76, 0.56, 1.05).normalize();

const thumbnailCache = new Map<string, string>();

interface SharedThumbnailContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  edgeMaterial: THREE.LineBasicMaterial;
}

let sharedCtx: SharedThumbnailContext | null = null;
let webglUnavailable = false;

function getSharedContext(): SharedThumbnailContext | null {
  if (webglUnavailable) return null;
  if (sharedCtx) return sharedCtx;
  if (typeof document === 'undefined') {
    webglUnavailable = true;
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMBNAIL_SIZE_PX;
    canvas.height = THUMBNAIL_SIZE_PX;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMBNAIL_SIZE_PX, THUMBNAIL_SIZE_PX, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();

    // Balanced studio lighting so both dark (Charcoal) and bright (Arctic White) filaments read clearly
    const hemi = new THREE.HemisphereLight('#f1f5f9', '#334155', 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.35);
    keyLight.position.set(1.5, 2.0, 2.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.7);
    rimLight.position.set(-1.8, 0.9, -1.3);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#cbd5e1', 0.35);
    fillLight.position.set(0.2, -1.6, 1.0);
    scene.add(fillLight);

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 0.1, 10000);

    const material = new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.44,
      metalness: 0.08,
    });

    const edgeMaterial = new THREE.LineBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.28,
    });

    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    scene.add(mesh);

    sharedCtx = {
      renderer,
      scene,
      camera,
      mesh,
      material,
      edgeMaterial,
    };
    return sharedCtx;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

/**
 * Computes the minimum distance along `viewDir` so all 8 corners of an axis-aligned
 * bounding box (centered at the origin) fit inside `fillRatio` of a square PerspectiveCamera frame.
 */
export function computeCameraFitDistance(
  size: THREE.Vector3,
  fovDeg = CAMERA_FOV_DEG,
  fillRatio = CAMERA_FILL_RATIO,
  viewDir = VIEW_DIRECTION
): number {
  const dir = viewDir.clone().normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const halfTan = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
  const denom = Math.max(1e-4, halfTan * fillRatio);

  const hx = Math.max(0.5, size.x / 2);
  const hy = Math.max(0.5, size.y / 2);
  const hz = Math.max(0.5, size.z / 2);

  let requiredDist = 1;
  const corner = new THREE.Vector3();
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        corner.set(sx * hx, sy * hy, sz * hz);
        const px = Math.abs(corner.dot(right));
        const py = Math.abs(corner.dot(up));
        const pz = corner.dot(dir);
        const dist = pz + Math.max(px, py) / denom;
        if (dist > requiredDist) {
          requiredDist = dist;
        }
      }
    }
  }
  return requiredDist;
}

function pickEdgeStyle(colorHex: string): { color: string; opacity: number } {
  const c = new THREE.Color(colorHex);
  const luminance = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (luminance < 0.22) {
    return { color: '#cbd5e1', opacity: 0.42 };
  }
  if (luminance > 0.72) {
    return { color: '#334155', opacity: 0.32 };
  }
  return { color: '#0f172a', opacity: 0.24 };
}

function setCacheEntry(key: string, dataUrl: string): void {
  if (thumbnailCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (oldestKey !== undefined) {
      thumbnailCache.delete(oldestKey);
    }
  }
  thumbnailCache.set(key, dataUrl);
}

/**
 * Renders any centered or uncentered BufferGeometry into a crisp PNG data URL using
 * the single shared offscreen WebGLRenderer.
 */
export function renderGeometryThumbnail(
  geometry: THREE.BufferGeometry,
  colorHex: string,
  cacheKey?: string
): string | null {
  if (cacheKey) {
    const cached = thumbnailCache.get(cacheKey);
    if (cached) return cached;
  }

  const ctx = getSharedContext();
  if (!ctx) return null;

  if (!geometry.boundingBox) {
    geometry.computeBoundingBox();
  }
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) return null;

  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const dist = computeCameraFitDistance(size);
  const maxDim = Math.max(size.x, size.y, size.z, 1);

  ctx.camera.position.copy(VIEW_DIRECTION).multiplyScalar(dist);
  ctx.camera.near = Math.max(0.1, dist - maxDim * 4);
  ctx.camera.far = dist + maxDim * 6;
  ctx.camera.lookAt(0, 0, 0);
  ctx.camera.updateProjectionMatrix();

  ctx.material.color.set(colorHex);
  const edgeStyle = pickEdgeStyle(colorHex);
  ctx.edgeMaterial.color.set(edgeStyle.color);
  ctx.edgeMaterial.opacity = edgeStyle.opacity;

  ctx.mesh.geometry = geometry;
  ctx.mesh.position.set(-center.x, -center.y, -center.z);

  // Skip edge overlay on very high-poly custom STL meshes to keep thumbnail generation instant
  const posAttr = geometry.getAttribute('position');
  const vertCount = posAttr ? posAttr.count : 0;
  let edgesObj: THREE.LineSegments | null = null;
  let edgesGeo: THREE.EdgesGeometry | null = null;

  if (vertCount > 0 && vertCount <= 45_000) {
    edgesGeo = new THREE.EdgesGeometry(geometry, 26);
    edgesObj = new THREE.LineSegments(edgesGeo, ctx.edgeMaterial);
    edgesObj.position.copy(ctx.mesh.position);
    ctx.scene.add(edgesObj);
  }

  ctx.renderer.render(ctx.scene, ctx.camera);
  const dataUrl = ctx.renderer.domElement.toDataURL('image/png');

  if (edgesObj) {
    ctx.scene.remove(edgesObj);
  }
  edgesGeo?.dispose();

  if (cacheKey) {
    setCacheEntry(cacheKey, dataUrl);
  }
  return dataUrl;
}

/**
 * Returns a cached 3D preview PNG data URL for any procedural MultiBuild catalog part.
 */
export function getProceduralPartThumbnail(
  kind: ComponentKind,
  params: ComponentParams,
  colorHex: string
): string | null {
  const def = getCatalogItem(kind);
  const resolvedParams: ComponentParams = { ...(def?.defaultParams ?? {}), ...params };
  const normalizedColor = colorHex.trim().toLowerCase();
  const cacheKey = `proc:${kind}:${JSON.stringify(resolvedParams)}:${normalizedColor}`;

  const cached = thumbnailCache.get(cacheKey);
  if (cached) return cached;

  const { geometry } = getProceduralPartGeometry(kind, resolvedParams);
  return renderGeometryThumbnail(geometry, normalizedColor, cacheKey);
}
