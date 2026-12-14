import * as THREE from 'three';

export interface SharedPhotoTextureOptions {
  /** Optional target canvas size (defaults to native image dimensions, capped at 1024px) */
  width?: number;
  height?: number;
  /** Warm neutral fallback fill while the static asset finishes loading asynchronously */
  fallbackColor?: string;
  /** Rotate image 90° clockwise (e.g. horizontal velvet seat side stripes from a vertical swatch) */
  rotated90?: boolean;
  /** Texture wrapping mode (defaults to ClampToEdgeWrapping for atlases/posters) */
  wrap?: THREE.Wrapping;
  /** Optional UV repeat for tiling swatches */
  repeat?: [number, number];
  /** Anisotropy level (defaults to 8) */
  anisotropy?: number;
}

const sharedPhotoCache = new Map<string, THREE.CanvasTexture>();

/**
 * Tags a cached procedural or photo texture as shared across furniture/wall instances
 * so `disposeObject3D()` frees per-instance GPU resources without breaking shared caches.
 */
export function markSharedTexture<T extends THREE.Texture | null>(tex: T): T {
  if (tex) {
    tex.userData = { ...tex.userData, sharedResource: true };
  }
  return tex;
}

/**
 * Helper to avoid passing `{ map: undefined }` into Three.js materials during headless Node/Vitest runs.
 */
export function texMapProps(
  tex: THREE.Texture | null | undefined,
  includeEmissive = false
): Record<string, THREE.Texture> {
  if (!tex) return {};
  return includeEmissive ? { map: tex, emissiveMap: tex } : { map: tex };
}

/**
 * Loads a standard Vite static image URL asynchronously into a cached, shared CanvasTexture.
 * Keeping images as external hashed Vite assets (instead of `?inline` base64 inside JS) slashes
 * initial bundle size by ~2.5 MB while guaranteeing smooth non-blocking load & HTTP caching.
 */
export function loadSharedPhotoTexture(
  assetUrl: string,
  opts: SharedPhotoTextureOptions = {}
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || !assetUrl) return null;

  const {
    width = 1024,
    height = 1024,
    fallbackColor = '#d8cbb8',
    rotated90 = false,
    wrap = THREE.ClampToEdgeWrapping,
    repeat,
    anisotropy = 8,
  } = opts;

  const cacheKey = `${assetUrl}|${width}x${height}|${rotated90 ? 'r90' : 'n'}|${wrap}|${repeat ? repeat.join(',') : ''}`;
  const existing = sharedPhotoCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = fallbackColor;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (repeat) {
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = anisotropy;
  markSharedTexture(tex);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.save();
    if (rotated90) {
      ctx.translate(width, 0);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(img, 0, 0, height, width);
    } else {
      ctx.drawImage(img, 0, 0, width, height);
    }
    ctx.restore();
    tex.needsUpdate = true;
  };
  img.src = assetUrl;

  sharedPhotoCache.set(cacheKey, tex);
  return tex;
}

const MATERIAL_TEXTURE_SLOTS = [
  'map',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'envMap',
  'lightMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularMap',
  'transmissionMap',
  'thicknessMap',
] as const;

function disposeMaterial(mat: THREE.Material): void {
  if (mat.userData?.sharedResource) return;

  const matAny = mat as unknown as Record<string, unknown>;
  for (const slot of MATERIAL_TEXTURE_SLOTS) {
    const tex = matAny[slot];
    if (tex instanceof THREE.Texture && !tex.userData?.sharedResource) {
      tex.dispose();
    }
  }
  mat.dispose();
}

/**
 * Marks every BufferGeometry, Material, and Texture inside a reusable template Object3D
 * (e.g. a cached `.glb` prop cloned across furniture & characters) as shared so
 * `disposeObject3D()` on any individual clone never corrupts GPU resources used elsewhere.
 */
export function markSharedObject3D<T extends THREE.Object3D>(root: T): T {
  root.traverse((node) => {
    if (
      node instanceof THREE.Mesh ||
      node instanceof THREE.Line ||
      node instanceof THREE.LineSegments ||
      node instanceof THREE.Points ||
      node instanceof THREE.Sprite
    ) {
      const geo = node.geometry;
      if (geo instanceof THREE.BufferGeometry) {
        geo.userData.sharedResource = true;
      }
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        m.userData.sharedResource = true;
        const matAny = m as unknown as Record<string, unknown>;
        for (const slot of MATERIAL_TEXTURE_SLOTS) {
          const tex = matAny[slot];
          if (tex instanceof THREE.Texture) {
            tex.userData.sharedResource = true;
          }
        }
      }
    }
  });
  return root;
}

/**
 * Recursively frees WebGL geometries, materials, and per-instance textures (such as an
 * individual PC monitor CanvasTexture) while strictly preserving shared cached textures.
 * Call whenever deleting furniture, resetting layouts, or clearing Build Mode previews.
 */
export function disposeObject3D(root: THREE.Object3D | null | undefined): number {
  if (!root) return 0;

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((node) => {
    node.userData.disposed = true;
    if (
      node instanceof THREE.Mesh ||
      node instanceof THREE.Line ||
      node instanceof THREE.LineSegments ||
      node instanceof THREE.Points ||
      node instanceof THREE.Sprite
    ) {
      if (node instanceof THREE.InstancedMesh) {
        node.dispose();
      }
      const geo = node.geometry;
      if (geo instanceof THREE.BufferGeometry && !geo.userData?.sharedResource && !disposedGeos.has(geo)) {
        geo.dispose();
        disposedGeos.add(geo);
      }

      const mat = node.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !disposedMats.has(m)) {
            disposeMaterial(m);
            disposedMats.add(m);
          }
        }
      } else if (mat && !disposedMats.has(mat)) {
        disposeMaterial(mat);
        disposedMats.add(mat);
      }
    }
  });

  return disposedGeos.size;
}

/**
 * Disables shadow casting on tiny decorative micro-props (`<= maxExtentMeters` in all 3 axes,
 * such as knobs, keys, cat ears, miniature figurines, and pegboard pins) so the 2048x2048
 * shadow-map pass stays lean and fast while major furniture silhouettes keep full shadows.
 */
export function disableMicroPropShadows(
  root: THREE.Object3D,
  maxExtentMeters = 0.065
): number {
  const size = new THREE.Vector3();
  let trimmed = 0;

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !node.castShadow) return;
    const geo = node.geometry;
    if (!(geo instanceof THREE.BufferGeometry)) return;
    if (!geo.boundingBox) {
      geo.computeBoundingBox();
    }
    if (!geo.boundingBox) return;

    geo.boundingBox.getSize(size);
    const sx = Math.abs(node.scale.x);
    const sy = Math.abs(node.scale.y);
    const sz = Math.abs(node.scale.z);
    const maxDim = Math.max(size.x * sx, size.y * sy, size.z * sz);
    if (maxDim <= maxExtentMeters) {
      node.castShadow = false;
      trimmed++;
    }
  });

  return trimmed;
}
