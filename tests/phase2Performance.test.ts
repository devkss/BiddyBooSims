import * as THREE from 'three';
import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CharacterRig } from '../src/render/CharacterRig';
import { DollhouseScene } from '../src/render/DollhouseScene';
import { computeAncestorLocalQuat } from '../src/render/HumanoidGlbAdapter';
import {
  clearGltfAssetPoolCache,
  loadGltfShared,
} from '../src/render/gltfAssetPool';
import { buildGardenCandyStickMesh } from '../src/render/models/gardenLife';
import { buildOakWhiteDresserMesh } from '../src/render/models/oakWhiteDresser';

function stubMockCanvasDocument() {
  const makeGrad = () => ({ addColorStop: vi.fn() });
  const makeCtx = () =>
    new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        shadowColor: '',
        shadowBlur: 0,
        createLinearGradient: vi.fn(makeGrad),
        createRadialGradient: vi.fn(makeGrad),
        measureText: vi.fn(() => ({ width: 40 })),
      } as Record<string, unknown>,
      {
        get(target, prop: string) {
          if (prop in target) return target[prop];
          return vi.fn();
        },
      }
    );
  vi.stubGlobal('document', {
    createElement: vi.fn(() => ({
      width: 256,
      height: 256,
      getContext: vi.fn(makeCtx),
    })),
  });
  vi.stubGlobal(
    'Image',
    class MockImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      set src(_v: string) {
        // No-op image decode in unit test
      }
    }
  );
}

describe('Phase 2 — Asset Optimization, Lazy GLBs, Fast Matrix/Rig Ticks & Pooled VFX Lights', () => {
  afterEach(() => {
    clearGltfAssetPoolCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('gltfAssetPool deduplicates concurrent URL loads and evicts failed promises for retry', async () => {
    let calls = 0;
    const fakeGltf = { scene: new THREE.Group(), animations: [] } as unknown as GLTF;
    const mockLoader = {
      load: vi.fn((_url: string, onLoad: (g: GLTF) => void) => {
        calls++;
        queueMicrotask(() => onLoad(fakeGltf));
      }),
    } as unknown as GLTFLoader;

    const [a, b, c] = await Promise.all([
      loadGltfShared('./assets/models/mixamo_anims.glb', mockLoader),
      loadGltfShared('./assets/models/mixamo_anims.glb', mockLoader),
      loadGltfShared('./assets/models/mixamo_anims.glb', mockLoader),
    ]);
    expect(calls).toBe(1);
    expect(a).toBe(fakeGltf);
    expect(b).toBe(fakeGltf);
    expect(c).toBe(fakeGltf);

    // Failed load must evict from cache so a subsequent retry succeeds
    let failFirst = true;
    const retryLoader = {
      load: vi.fn(
        (_url: string, onLoad: (g: GLTF) => void, _onProg?: unknown, onErr?: (e: Error) => void) => {
          if (failFirst) {
            failFirst = false;
            queueMicrotask(() => onErr?.(new Error('transient net error')));
          } else {
            queueMicrotask(() => onLoad(fakeGltf));
          }
        }
      ),
    } as unknown as GLTFLoader;

    await expect(loadGltfShared('./assets/models/retry_test.glb', retryLoader)).rejects.toThrow(
      'transient net error'
    );
    const recovered = await loadGltfShared('./assets/models/retry_test.glb', retryLoader);
    expect(recovered).toBe(fakeGltf);
    expect(retryLoader.load).toHaveBeenCalledTimes(2);
  });

  it('defers Ginger base GLB, lazy-loads hero costumes, and skips hidden Classic mixer ticks when GLB is active', () => {
    // 1. Deferred Ginger rig does not trigger load on construction
    const gingerRig = new CharacterRig('ginger', { deferGlbLoad: true });
    expect(gingerRig.isBaseGlbRequested).toBe(false);

    // 2. Everyday Kandy rig never eagerly requests Thor costume on construction
    const kandyRig = new CharacterRig('kandy');
    expect(kandyRig.isCostumeGlbRequested).toBe(false);

    // 3. When GLB pilot is active, Classic AnimationMixer.update is SKIPPED while GLB update & smoke exhale still run!
    const mixer = (kandyRig as unknown as { mixer: THREE.AnimationMixer }).mixer;
    const mixerSpy = vi.spyOn(mixer, 'update');
    const mockAdapterUpdate = vi.fn();
    const mockHumanoidAdapter = {
      root: new THREE.Group(),
      setVisible: vi.fn(),
      update: mockAdapterUpdate,
      getHeadWorldPosition: vi.fn(() => new THREE.Vector3(0, 1.8, 0)),
      getMouthWorldPosition: vi.fn(() => new THREE.Vector3(0, 1.6, 0.14)),
      getMjolnirHeadWorldPosition: vi.fn(() => new THREE.Vector3(0, 2.1, 0)),
    };
    (kandyRig as unknown as { glbAdapter: unknown }).glbAdapter = mockHumanoidAdapter;
    kandyRig.setGlbPilotEnabled(true);
    expect(kandyRig.isGlbPilotActive).toBe(true);

    let smokeExhales = 0;
    kandyRig.onSmokeExhale = () => smokeExhales++;
    kandyRig.setSmoking(true);

    for (let i = 0; i < 32; i++) {
      kandyRig.syncAndUpdate(0.1, { x: 8, y: 0, z: 4 }, 0, 'sitting', 0);
    }
    expect(mixerSpy).not.toHaveBeenCalled();
    expect(mockAdapterUpdate).toHaveBeenCalledTimes(32);
    expect(smokeExhales).toBeGreaterThanOrEqual(1);

    // Switching back to Classic Cast immediately resumes Classic AnimationMixer ticks!
    kandyRig.setGlbPilotEnabled(false);
    kandyRig.syncAndUpdate(0.05, { x: 8, y: 0, z: 4 }, 0, 'walking', 1.2);
    expect(mixerSpy).toHaveBeenCalledTimes(1);
  });

  it('computeAncestorLocalQuat matches Three.js world quaternion math to < 1e-5 across a 5-deep rotated chain', () => {
    const world = new THREE.Group();
    world.rotation.set(0.3, -0.7, 0.2);

    const charRoot = new THREE.Group();
    charRoot.rotation.set(-0.2, 1.1, 0.4);
    world.add(charRoot);

    const chain: THREE.Object3D[] = [charRoot];
    const rotations: Array<[number, number, number]> = [
      [0.45, -0.32, 0.18],
      [-0.28, 0.64, -0.51],
      [0.72, 0.15, -0.39],
      [-0.61, -0.44, 0.27],
      [0.19, 0.88, -0.12],
    ];
    for (const [rx, ry, rz] of rotations) {
      const b = new THREE.Bone();
      b.rotation.set(rx, ry, rz);
      chain[chain.length - 1].add(b);
      chain.push(b);
    }

    const leaf = chain[chain.length - 1];
    const fastQ = computeAncestorLocalQuat(leaf, charRoot, new THREE.Quaternion());

    world.updateMatrixWorld(true);
    const refQ = charRoot
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(leaf.getWorldQuaternion(new THREE.Quaternion()));

    // Quaternions q and -q represent identical rotations -> |dot| === 1
    expect(Math.abs(fastQ.dot(refQ))).toBeGreaterThan(1 - 1e-5);
  });

  it('DollhouseScene uses a fixed 4-PointLight setup (2 fills + 2 pooled VFX lights) and Billie rig has 0 PointLights', () => {
    stubMockCanvasDocument();
    const dollhouse = new DollhouseScene();
    const pointLights: THREE.PointLight[] = [];
    dollhouse.scene.traverse((obj) => {
      if (obj instanceof THREE.PointLight) {
        pointLights.push(obj);
      }
    });

    // Strictly 2 interior fills + 2 always-visible pooled VFX lights (zero visibility-toggled PointLights!)
    expect(pointLights.length).toBe(4);
    expect(pointLights.every((l) => l.visible)).toBe(true);

    // Billie rig should have 0 embedded PointLights (strobe light lives in DollhouseScene's pool!)
    const billieRig = new CharacterRig('billie');
    let billieLights = 0;
    billieRig.root.traverse((obj) => {
      if (obj instanceof THREE.PointLight) billieLights++;
    });
    expect(billieLights).toBe(0);

    // Drive simultaneous primary + secondary VFX (Thor Lightning + Police Light)
    const cam = new THREE.PerspectiveCamera();
    dollhouse.setThorLightning(true, { x: 8, y: 2, z: 3 });
    dollhouse.setPoliceLightState(true, { x: 4, y: 0, z: 5 }, true);
    dollhouse.update(0.05, cam);

    const pooledPrimary = dollhouse.scene.getObjectByName('PooledVfxLight_Primary') as THREE.PointLight;
    const pooledSecondary = dollhouse.scene.getObjectByName('PooledVfxLight_Secondary') as THREE.PointLight;
    expect(pooledPrimary.visible).toBe(true);
    expect(pooledSecondary.visible).toBe(true);
    expect(pooledPrimary.intensity).toBeGreaterThan(0);
    expect(pooledSecondary.intensity).toBeGreaterThan(0);

    // Turning VFX off dials intensity to 0 while keeping `.visible === true` (zero GLSL shader recompiles!)
    dollhouse.setThorLightning(false);
    dollhouse.setPoliceLightState(false);
    dollhouse.update(0.05, cam);
    expect(pooledPrimary.visible).toBe(true);
    expect(pooledSecondary.visible).toBe(true);
    expect(pooledPrimary.intensity).toBe(0);
    expect(pooledSecondary.intensity).toBe(0);
  });

  it('caches and shares procedural CanvasTextures across repeated candy-stick and dresser builds', () => {
    stubMockCanvasDocument();
    const stick1 = buildGardenCandyStickMesh();
    const stick2 = buildGardenCandyStickMesh();

    const extractMaps = (root: THREE.Object3D): THREE.Texture[] => {
      const maps: THREE.Texture[] = [];
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial && m.map) {
              maps.push(m.map);
            }
          }
        }
      });
      return maps;
    };

    const s1Maps = extractMaps(stick1);
    const s2Maps = extractMaps(stick2);
    expect(s1Maps.length).toBeGreaterThan(0);
    expect(s1Maps[0]).toBe(s2Maps[0]);
    expect(s1Maps[0].userData.sharedResource).toBe(true);

    const d1Maps = extractMaps(buildOakWhiteDresserMesh(3, 1));
    const d2Maps = extractMaps(buildOakWhiteDresserMesh(3, 1));
    expect(d1Maps.length).toBeGreaterThan(0);
    expect(d1Maps[0]).toBe(d2Maps[0]);
    expect(d1Maps[0].userData.sharedResource).toBe(true);
  });
});
