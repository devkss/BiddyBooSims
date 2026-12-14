import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Shared singleton GLTFLoader + in-flight/completed URL Promise cache.
 *
 * Guarantees every `.glb` URL (character models, animation libraries like
 * `mixamo_anims.glb` / `kandy_mocap_pack.glb`, and sculpted props) is fetched
 * and parsed at most ONCE even when multiple callers request it concurrently.
 */
const sharedLoader = new GLTFLoader();
sharedLoader.setMeshoptDecoder(MeshoptDecoder);
const gltfCache = new Map<string, Promise<GLTF>>();

/** Returns the shared singleton `GLTFLoader` instance (with `MeshoptDecoder` pre-wired). */
export function getSharedGltfLoader(): GLTFLoader {
  return sharedLoader;
}

/** Returns true when a `GLTFLoader` has `MeshoptDecoder` configured for `EXT_meshopt_compression`. */
export function isMeshoptDecoderConfigured(loader: GLTFLoader = sharedLoader): boolean {
  return Boolean((loader as unknown as { meshoptDecoder?: unknown }).meshoptDecoder);
}

/**
 * Loads a `.glb` URL through the shared cache.
 * - Concurrent calls for the same URL share one network fetch & parse.
 * - Failed loads evict themselves from cache so subsequent retries can succeed.
 * - Callers that mutate the returned scene graph (re-parenting, material edits)
 *   on a URL loaded more than once should clone the scene (`gltf.scene.clone(true)`).
 */
export function loadGltfShared(url: string, loader: GLTFLoader = sharedLoader): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) {
    return existing;
  }

  const promise = new Promise<GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  }).catch((err) => {
    gltfCache.delete(url);
    throw err;
  });

  gltfCache.set(url, promise);
  return promise;
}

/**
 * Fires a best-effort background preload of a `.glb` URL into the shared cache
 * without throwing unhandled rejections.
 */
export function preloadGltfUrl(url: string): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  void loadGltfShared(url).catch(() => {
    // Ignore transient preload errors; on-demand load will retry cleanly.
  });
}

/** Returns true if `url` has been requested (in-flight or cached). */
export function isGltfCached(url: string): boolean {
  return gltfCache.has(url);
}

/** Test-only helper to reset the shared URL promise cache between test runs. */
export function clearGltfAssetPoolCache(): void {
  gltfCache.clear();
}
