import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { attachWebGlContextGuard } from '../src/app/WebGlContextGuard';
import {
  CharacterRig,
  registerClassicCharacterBuilder,
} from '../src/render/CharacterRig';
import { buildClassicCharacter } from '../src/render/classic/ClassicCharacterBuilders';
import { FurnitureCutawayController } from '../src/render/FurnitureCutaway';
import { getSharedGltfLoader, isMeshoptDecoderConfigured } from '../src/render/gltfAssetPool';
import { HumanoidGlbAdapter } from '../src/render/HumanoidGlbAdapter';
import { buildMjolnirHandheldMesh } from '../src/render/models/marvelCollectorFurniture';
import { normalizeQuadrupedBoneName } from '../src/render/QuadrupedGlbAdapter';
import { disposeObject3D } from '../src/render/resourceManager';
import {
  DollhouseVfxController,
  type GardenFlowerKind,
} from '../src/render/vfx/DollhouseVfxController';
import { NavGrid } from '../src/sim/NavGrid';
import { WorldRegistry } from '../src/sim/WorldRegistry';

interface NodeFs {
  existsSync(p: string): boolean;
  statSync(p: string): { size: number };
  readdirSync(p: string): string[];
  readFileSync(p: string): Uint8Array;
  readFileSync(p: string, enc: 'utf8'): string;
}

interface NodePath {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
}

const NODE_FS_ID = 'node:fs';
const NODE_PATH_ID = 'node:path';
const fs = (await import(/* @vite-ignore */ NODE_FS_ID)) as NodeFs;
const path = (await import(/* @vite-ignore */ NODE_PATH_ID)) as NodePath;

const ROOT = path.resolve(
  decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')
);

function parseGlbJson(filePath: string): {
  extensionsUsed?: string[];
  meshes?: Array<{ primitives?: Array<{ indices?: number; attributes?: Record<string, number> }> }>;
  accessors?: Array<{ count: number }>;
  animations?: Array<{ name?: string }>;
  nodes?: Array<{ name?: string }>;
  skins?: Array<unknown>;
  images?: Array<unknown>;
} {
  const bytes = fs.readFileSync(filePath);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error(`Invalid GLB magic in ${filePath}`);
  const chunkLen = view.getUint32(12, true);
  const jsonStr = new TextDecoder('utf-8').decode(bytes.subarray(20, 20 + chunkLen));
  return JSON.parse(jsonStr);
}

function countGlbTriangles(g: ReturnType<typeof parseGlbJson>): number {
  let tris = 0;
  for (const m of g.meshes ?? []) {
    for (const p of m.primitives ?? []) {
      if (p.indices !== undefined && g.accessors?.[p.indices]) {
        tris += Math.floor(g.accessors[p.indices].count / 3);
      } else if (p.attributes?.POSITION !== undefined && g.accessors?.[p.attributes.POSITION]) {
        tris += Math.floor(g.accessors[p.attributes.POSITION].count / 3);
      }
    }
  }
  return tris;
}

describe('Track 2 (V2.47) — Assets, Meshopt GLBs & 60fps Rendering Perf', () => {
  it('archives the 6 unused pose reference JPGs in Docs/references/ and converts lacy_mirror_face to compact WebP', () => {
    const archivedPhotos = [
      'KandyPetFamily.jpg',
      'Ginger_3D_Pose.jpg',
      'Rani_3D_Pose.jpg',
      'Milo_3d_Pose.jpg',
      'Raja_3D_Pose.jpg',
      'Billie_3D_Pose.jpg',
    ];

    for (const fn of archivedPhotos) {
      expect(
        fs.existsSync(path.join(ROOT, 'Docs', 'references', fn)),
        `Expected ${fn} in Docs/references/`
      ).toBe(true);
      expect(
        fs.existsSync(path.join(ROOT, 'src', 'assets', fn)),
        `Expected ${fn} removed from src/assets/`
      ).toBe(false);
    }

    const webpPath = path.join(ROOT, 'src', 'assets', 'lacy_mirror_face.webp');
    const pngPath = path.join(ROOT, 'src', 'assets', 'lacy_mirror_face.png');
    expect(fs.existsSync(webpPath)).toBe(true);
    expect(fs.existsSync(pngPath)).toBe(false);
    expect(fs.statSync(webpPath).size).toBeLessThan(150 * 1024);

    const vfxSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'render', 'vfx', 'DollhouseVfxController.ts'),
      'utf8'
    );
    expect(vfxSrc).toContain("assets/lacy_mirror_face.webp");
    expect(vfxSrc).not.toContain("assets/lacy_mirror_face.png");
  });

  it('wires MeshoptDecoder onto the shared GLTFLoader', () => {
    expect(isMeshoptDecoderConfigured(getSharedGltfLoader())).toBe(true);
  });

  it('optimizes all 21 GLBs (15 core + 6 lazy Phase 3 visitors) with EXT_meshopt_compression, micro-prop triangle caps, < 8.5 MB boot payload, and preserved bones/clips', () => {
    const modelsDir = path.join(ROOT, 'public', 'assets', 'models');
    const glbFiles = fs
      .readdirSync(modelsDir)
      .filter((f) => f.endsWith('.glb'))
      .sort();
    expect(glbFiles.length).toBe(21);

    for (const fn of glbFiles) {
      const json = parseGlbJson(path.join(modelsDir, fn));
      expect(
        json.extensionsUsed ?? [],
        `${fn} should use EXT_meshopt_compression`
      ).toContain('EXT_meshopt_compression');
    }

    const bootFiles = [
      'kandy_avaturn.glb',
      'mixamo_anims.glb',
      'kandy_mocap_pack.glb',
      'rani_meshy.glb',
      'raja_meshy.glb',
      'billie_meshy.glb',
      'milo_meshy.glb',
      'mjolnir_meshy.glb',
      'rani_tiara_meshy.glb',
    ];
    const bootBytes = bootFiles.reduce(
      (sum, fn) => sum + fs.statSync(path.join(modelsDir, fn)).size,
      0
    );
    expect(bootBytes).toBeLessThan(8.5 * 1024 * 1024);

    // Micro-props simplified to <= 2500 triangles
    expect(countGlbTriangles(parseGlbJson(path.join(modelsDir, 'rani_tiara_meshy.glb')))).toBeLessThanOrEqual(2500);
    expect(countGlbTriangles(parseGlbJson(path.join(modelsDir, 'mjolnir_meshy.glb')))).toBeLessThanOrEqual(2500);

    // Kandy Avaturn topology kept sharp (unsimplified), skin & 16 WebP textures preserved; animation packs preserve all clips & skin joints
    const kandyJson = parseGlbJson(path.join(modelsDir, 'kandy_avaturn.glb'));
    expect(countGlbTriangles(kandyJson)).toBeGreaterThan(20000);
    expect(kandyJson.skins?.length).toBe(1);
    expect(kandyJson.images?.length).toBe(16);
    const mixamoJson = parseGlbJson(path.join(modelsDir, 'mixamo_anims.glb'));
    const mocapJson = parseGlbJson(path.join(modelsDir, 'kandy_mocap_pack.glb'));
    expect(mixamoJson.animations?.length).toBe(7);
    expect(mixamoJson.skins?.length).toBe(1);
    expect(mocapJson.animations?.length).toBe(10);
    expect(mocapJson.skins?.length).toBe(1);

    // Everyday quadruped GLBs preserve skin, WebP textures, canonical hips/head bones & >= 7 animations
    for (const fn of ['rani_meshy.glb', 'raja_meshy.glb', 'billie_meshy.glb', 'milo_meshy.glb', 'ginger_meshy.glb']) {
      const json = parseGlbJson(path.join(modelsDir, fn));
      expect(json.skins?.length, `${fn} skin count`).toBe(1);
      expect(json.images?.length, `${fn} image count`).toBeGreaterThanOrEqual(3);
      expect(json.animations?.length ?? 0, `${fn} animation count`).toBeGreaterThanOrEqual(7);
      const canonBones = new Set(
        (json.nodes ?? [])
          .map((n) => (n.name ? normalizeQuadrupedBoneName(n.name) : null))
          .filter(Boolean)
      );
      expect(canonBones.has('hips'), `${fn} missing canonical hips bone`).toBe(true);
      expect(canonBones.has('head'), `${fn} missing canonical head bone`).toBe(true);
    }
  });

  it('disables castShadow on sculpted tiara and Mjolnir micro-prop meshes', () => {
    const mjolnir = buildMjolnirHandheldMesh();
    const shadowCasters: string[] = [];
    mjolnir.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.castShadow) {
        shadowCasters.push(obj.name || obj.type);
      }
    });
    expect(shadowCasters).toEqual([]);

    const quadSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'render', 'QuadrupedGlbAdapter.ts'),
      'utf8'
    );
    const tiaraBlock = quadSrc.slice(
      quadSrc.indexOf('function loadSculptedTiaraTemplate'),
      quadSrc.indexOf('export interface QuadrupedUpdateState')
    );
    expect(tiaraBlock).toContain('obj.castShadow = false');
    expect(tiaraBlock).not.toContain('obj.castShadow = true');

    const marvelSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'render', 'models', 'marvelCollectorFurniture.ts'),
      'utf8'
    );
    const mjolnirBlock = marvelSrc.slice(
      marvelSrc.indexOf('function loadSculptedMjolnirTemplate'),
      marvelSrc.indexOf('function getFridgeFrontTexture')
    );
    expect(mjolnirBlock).toContain('obj.castShadow = false');
    expect(mjolnirBlock).not.toContain('obj.castShadow = true');
  });

  it('instances up to 64 mixed lawn flowers into <= 4 InstancedMeshes with zero shadow casters and exact FIFO kind eviction', () => {
    const scene = new THREE.Scene();
    const vfx = new DollhouseVfxController(
      scene,
      new THREE.PointLight(),
      new THREE.PointLight()
    );

    const kinds: GardenFlowerKind[] = ['yellow_flower', 'red_rose', 'candy_stick'];
    for (let i = 0; i < 75; i++) {
      vfx.spawnGardenFlower(kinds[i % 3], -2 - (i % 8) * 0.4, 2 + Math.floor(i / 8) * 0.4);
    }

    const flowersGroup = scene.getObjectByName('Outdoor_GardenFlowers')!;
    expect(flowersGroup).toBeDefined();
    const instanced: THREE.InstancedMesh[] = [];
    let shadowCasters = 0;
    flowersGroup.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) instanced.push(obj);
      if (obj instanceof THREE.Mesh && obj.castShadow) shadowCasters++;
    });

    expect(instanced.length).toBeGreaterThanOrEqual(3);
    expect(instanced.length).toBeLessThanOrEqual(4);
    expect(flowersGroup.children.length).toBe(instanced.length);
    expect(shadowCasters).toBe(0);

    // Remaining 64 FIFO entries are indices 11..74: 21 yellow, 21 red_rose, 22 candy_stick
    const yellow = flowersGroup.getObjectByName('GardenFlowers_YellowInstanced') as THREE.InstancedMesh;
    const rose = flowersGroup.getObjectByName('GardenFlowers_RedRoseInstanced') as THREE.InstancedMesh;
    const candyStick = flowersGroup.getObjectByName('GardenFlowers_CandyStickInstanced') as THREE.InstancedMesh;
    const candyAccent = flowersGroup.getObjectByName('GardenFlowers_CandyAccentInstanced') as THREE.InstancedMesh;
    expect(yellow.count).toBe(21);
    expect(rose.count).toBe(21);
    expect(candyStick.count).toBe(22);
    expect(candyAccent.count).toBe(22);

    // Spring-pop animation ticks scale up smoothly from 0.01 to 1.0
    const m0 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scaleEarly = new THREE.Vector3();
    const scaleSettled = new THREE.Vector3();
    yellow.getMatrixAt(0, m0);
    m0.decompose(pos, quat, scaleEarly);
    expect(scaleEarly.x).toBeLessThan(0.1);

    vfx.update(0.6);
    yellow.getMatrixAt(0, m0);
    m0.decompose(pos, quat, scaleSettled);
    expect(scaleSettled.x).toBeCloseTo(1.0, 3);

    vfx.clearGardenFlowers();
    expect(yellow.count).toBe(0);
    expect(rose.count).toBe(0);
    expect(candyStick.count).toBe(0);
    expect(candyAccent.count).toBe(0);
  });

  it('merges solid furniture blueprint outlines into 1 LineSegments, avoids original-material shader recompiles, preserves Material[] arrays, and disposes on pruneMissing', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const cooker = world.get('kitchen_cooker_1')!;

    const matA = new THREE.MeshStandardMaterial({ color: 0xb47843 });
    const matB = new THREE.MeshStandardMaterial({ color: 0x334155 });
    const matC = new THREE.MeshStandardMaterial({ color: 0xd6d3d1 });
    const multiMats = [
      new THREE.MeshStandardMaterial({ color: 0x475569 }),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 }),
    ];
    const allOrigMats = [matA, matB, matC, ...multiMats];
    const initVersions = allOrigMats.map((m) => m.version);

    const group = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.6), matA);
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.62), matB);
    m2.position.y = 0.45;
    const m3 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.55), matC);
    m3.position.x = -0.35;
    const m4 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.55), multiMats);
    m4.position.x = 0.35;
    group.add(m1, m2, m3, m4);

    const meshes = new Map<string, THREE.Group>([[cooker.instanceId, group]]);
    const cutaway = new FurnitureCutawayController();
    const cam = new THREE.PerspectiveCamera();

    // Repeated South -> North -> South -> North orbit flips
    const orbitPositions: Array<[number, number, number]> = [
      [6.25, 4.5, 14.0],
      [6.25, 4.5, -8.0],
      [6.25, 4.5, 14.0],
      [6.25, 4.5, -8.0],
    ];
    for (const [cx, cy, cz] of orbitPositions) {
      cam.position.set(cx, cy, cz);
      for (let i = 0; i < 40; i++) {
        cutaway.update(cam, 'auto', [cooker], meshes, null, 0.05);
      }
    }

    // Faded on North side: zero original material version bumps & exactly 1 merged LineSegments!
    expect(cutaway.isFaded(cooker.instanceId)).toBe(true);
    allOrigMats.forEach((m, idx) => {
      expect(m.version).toBe(initVersions[idx]);
      expect(m.transparent).toBe(false);
    });
    const activeGhostMat = m1.material as THREE.MeshStandardMaterial;
    expect(activeGhostMat).not.toBe(matA);
    expect(activeGhostMat.transparent).toBe(true);
    expect(activeGhostMat.opacity).toBeCloseTo(0.08, 1);

    const outlineGroup = group.getObjectByName('FurnitureCutaway_BlueprintOutline')!;
    expect(outlineGroup).toBeDefined();
    expect(outlineGroup.visible).toBe(true);
    const lineSegments: THREE.LineSegments[] = [];
    outlineGroup.traverse((obj) => {
      if (obj instanceof THREE.LineSegments) lineSegments.push(obj);
    });
    expect(lineSegments.length).toBe(1);

    // Walls: Up restores exact original materials (including Material[] array!) with still zero shader version bumps
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'up', [cooker], meshes, null, 0.05);
    }
    expect(cutaway.isFaded(cooker.instanceId)).toBe(false);
    expect(m1.material).toBe(matA);
    expect(m2.material).toBe(matB);
    expect(m3.material).toBe(matC);
    expect(m4.material).toBe(multiMats);
    allOrigMats.forEach((m, idx) => {
      expect(m.version).toBe(initVersions[idx]);
    });

    // Pruning missing furniture disposes merged outline geometry, outline material, and ghost material
    const outlineGeoSpy = vi.spyOn(lineSegments[0].geometry, 'dispose');
    const outlineMatSpy = vi.spyOn(lineSegments[0].material as THREE.Material, 'dispose');
    const ghostMatSpy = vi.spyOn(activeGhostMat, 'dispose');
    cutaway.pruneMissing(new Set());
    expect(outlineGeoSpy).toHaveBeenCalledTimes(1);
    expect(outlineMatSpy).toHaveBeenCalledTimes(1);
    expect(ghostMatSpy).toHaveBeenCalledTimes(1);
  });

  it('handles webglcontextlost with preventDefault(), pauses state, recovers on webglcontextrestored, and detaches cleanly', () => {
    const listeners = new Map<string, Set<(e: Event) => void>>();
    const fakeCanvas = {
      addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn as (e: Event) => void);
      },
      removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
        listeners.get(type)?.delete(fn as (e: Event) => void);
      },
    };
    const dispatch = (type: string) => {
      const preventDefault = vi.fn();
      const ev = { type, preventDefault } as unknown as Event;
      for (const fn of listeners.get(type) ?? []) fn(ev);
      return preventDefault;
    };

    const onLost = vi.fn();
    const onRestored = vi.fn();
    const guard = attachWebGlContextGuard(fakeCanvas, { onLost, onRestored });
    expect(guard.isContextLost()).toBe(false);

    const preventLost = dispatch('webglcontextlost');
    expect(preventLost).toHaveBeenCalledTimes(1);
    expect(guard.isContextLost()).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);

    dispatch('webglcontextrestored');
    expect(guard.isContextLost()).toBe(false);
    expect(onRestored).toHaveBeenCalledTimes(1);

    guard.detach();
    dispatch('webglcontextlost');
    expect(guard.isContextLost()).toBe(false);
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it('supports lazy dynamic ClassicCharacterBuilders loading without crashing pre-load and syncs costume/clip/visibility on Classic toggle', async () => {
    registerClassicCharacterBuilder(null);
    try {
      const rig = new CharacterRig('kandy', { deferGlbLoad: true });
      expect(rig.hasClassicRigLoaded).toBe(false);

      // Setting costume, Mjolnir mode, smoking, and ticking syncAndUpdate before classic rig mounts must never throw
      rig.setCostume('thor');
      rig.setMjolnirMode('raise');
      rig.setSmoking(true);
      // Critical #3: Kandy_SmokingVFX must NOT float on the floor at root (0,0,0) when classic rig/right hand isn't active!
      const smokingVfx = rig.root.getObjectByName('Kandy_SmokingVFX');
      expect(smokingVfx?.visible).toBe(false);
      expect(() =>
        rig.syncAndUpdate(0.05, { x: 8, y: 0, z: 4 }, 0, 'walking', 1.2)
      ).not.toThrow();
      expect(rig.getMjolnirHeadWorldPosition()).toBeInstanceOf(THREE.Vector3);

      // Switching to Classic Cast lazily imports ClassicCharacterBuilders and applies active Thor/Mjolnir/clip state!
      rig.setGlbPilotEnabled(false);
      await rig.ensureClassicRigLoaded();
      expect(rig.hasClassicRigLoaded).toBe(true);

      const torso = rig.root.getObjectByName('k_torso');
      const mjolnir = rig.root.getObjectByName('Mjolnir_Handheld');
      expect(torso).toBeDefined();
      expect(mjolnir).toBeDefined();
      expect(mjolnir!.visible).toBe(true);
      // Critical #3: Thor costume parts must be visible and casual parts hidden after lazy Classic mount!
      const thorParts = (rig as unknown as { thorCostumeParts: THREE.Object3D[] }).thorCostumeParts;
      const casualParts = (rig as unknown as { kandyCasualParts: THREE.Object3D[] }).kandyCasualParts;
      expect(thorParts.length).toBeGreaterThan(0);
      expect(thorParts.every((p) => p.visible)).toBe(true);
      expect(casualParts.length).toBeGreaterThan(0);
      expect(casualParts.every((p) => !p.visible)).toBe(true);
      expect(smokingVfx?.visible).toBe(true);

      // Critical #3: Kandy toilet trousers-down & Milo Superdog + laser eyes sync cleanly on lazy Classic mount
      const toiletRig = new CharacterRig('kandy', { deferGlbLoad: true });
      toiletRig.setKandyTrousersDown(true);
      toiletRig.setGlbPilotEnabled(false);
      await toiletRig.ensureClassicRigLoaded();
      const jeansParts = (toiletRig as unknown as { kandyJeansParts: THREE.Object3D[] }).kandyJeansParts;
      const bareParts = (toiletRig as unknown as { kandyBareLegParts: THREE.Object3D[] }).kandyBareLegParts;
      expect(jeansParts.length).toBeGreaterThan(0);
      expect(jeansParts.every((p) => !p.visible)).toBe(true);
      expect(bareParts.length).toBeGreaterThan(0);
      expect(bareParts.every((p) => p.visible)).toBe(true);

      const miloRig = new CharacterRig('milo', { deferGlbLoad: true });
      miloRig.setCostume('superdog');
      miloRig.setLaserEyes(true);
      miloRig.setGlbPilotEnabled(false);
      await miloRig.ensureClassicRigLoaded();
      const superdogParts = (miloRig as unknown as { superdogCostumeParts: THREE.Object3D[] }).superdogCostumeParts;
      const laserGlow = (miloRig as unknown as { miloLaserEyeGlow: THREE.Group | null }).miloLaserEyeGlow;
      expect(superdogParts.length).toBeGreaterThan(0);
      expect(superdogParts.every((p) => p.visible)).toBe(true);
      expect(laserGlow?.visible).toBe(true);

      // Post-load syncAndUpdate runs Classic AnimationMixer cleanly
      expect(() =>
        rig.syncAndUpdate(0.05, { x: 8, y: 0, z: 4 }, 0, 'walking', 1.2)
      ).not.toThrow();
    } finally {
      registerClassicCharacterBuilder(buildClassicCharacter);
    }
  });

  it('decodes Meshopt humanoid animation packs with real SkeletonHelper bones and splits quantized kandy_avaturn trousers', async () => {
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const modelsDir = path.join(ROOT, 'public', 'assets', 'models');

    const parseGlbFile = (fn: string): Promise<GLTF> =>
      new Promise((resolve, reject) => {
        const bytes = fs.readFileSync(path.join(modelsDir, fn));
        const ab = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ) as ArrayBuffer;
        loader.parse(ab, '', resolve, reject);
      });

    // Critical #1: Animation-only GLBs must decode real THREE.Bone skeletons for HumanoidGlbAdapter retargeting
    for (const fn of ['mixamo_anims.glb', 'kandy_mocap_pack.glb']) {
      const gltf = await parseGlbFile(fn);
      const helper = new THREE.SkeletonHelper(gltf.scene);
      expect(helper.bones.length, `${fn} must decode > 50 THREE.Bones`).toBeGreaterThan(50);
      helper.dispose();
    }

    // Critical #2: Quantized SkinnedMesh (positions in [-0.85, +0.81], bone bind matrix mapping to [0.13, 1.66]m)
    // must still cleanly split hoodie vs jeans in HumanoidGlbAdapter.prepareOutfitTrousersSplit!
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    const spine = new THREE.Bone();
    spine.name = 'Spine2';
    spine.position.set(0, 0.5, 0);
    const upLeg = new THREE.Bone();
    upLeg.name = 'LeftUpLeg';
    upLeg.position.set(0, -0.1, 0);
    hips.add(spine, upLeg);

    // Build 2 triangles: tri 0 is hoodie (quantized y = +0.5 -> bone-transformed y = 1.45m),
    // tri 1 is jeans (quantized y = -0.5 -> bone-transformed y = 0.45m)
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          0, 0.5, 0,  0.1, 0.5, 0,  0, 0.6, 0,   // hoodie vertices (raw y < 0.87 because quantized!)
          0, -0.5, 0, 0.1, -0.5, 0, 0, -0.4, 0,  // jeans vertices
        ],
        3
      )
    );
    geo.setAttribute(
      'skinIndex',
      new THREE.Uint16BufferAttribute(
        [
          1, 0, 0, 0,  1, 0, 0, 0,  1, 0, 0, 0,  // Spine2 (not leg)
          2, 0, 0, 0,  2, 0, 0, 0,  2, 0, 0, 0,  // LeftUpLeg
        ],
        4
      )
    );
    geo.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(
        [
          1, 0, 0, 0,  1, 0, 0, 0,  1, 0, 0, 0,
          1, 0, 0, 0,  1, 0, 0, 0,  1, 0, 0, 0,
        ],
        4
      )
    );
    geo.setIndex([0, 1, 2, 3, 4, 5]);

    const skinned = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    skinned.name = 'avaturn_look_0';
    const invBase = new THREE.Matrix4().makeTranslation(0, 0.95, 0);
    const invHips = invBase.clone();
    const invSpine = new THREE.Matrix4().makeTranslation(0, 0.45, 0); // spine world (0,0.5,0) * invSpine = +0.95m shift
    const invLeg = new THREE.Matrix4().makeTranslation(0, 1.05, 0);   // leg world (0,-0.1,0) * invLeg = +0.95m shift
    const skeleton = new THREE.Skeleton([hips, spine, upLeg], [invHips, invSpine, invLeg]);
    skinned.add(hips);
    skinned.bind(skeleton, new THREE.Matrix4());
    skinned.updateMatrixWorld(true);

    const fakeAdapter = Object.create(HumanoidGlbAdapter.prototype) as {
      prepareOutfitTrousersSplit(m: THREE.SkinnedMesh): void;
      outfitSkinnedMesh: THREE.SkinnedMesh | null;
      outfitHoodieOnlyIndex: THREE.BufferAttribute | null;
      outfitFullIndex: THREE.BufferAttribute | null;
    };
    fakeAdapter.outfitSkinnedMesh = null;
    fakeAdapter.outfitHoodieOnlyIndex = null;
    fakeAdapter.outfitFullIndex = null;
    fakeAdapter.prepareOutfitTrousersSplit(skinned);
    const hoodieIdx = fakeAdapter.outfitHoodieOnlyIndex as THREE.BufferAttribute | null;
    const fullIdx = fakeAdapter.outfitFullIndex as THREE.BufferAttribute | null;
    expect(fakeAdapter.outfitSkinnedMesh).toBe(skinned);
    expect(hoodieIdx?.count).toBe(3);
    expect(fullIdx?.count).toBe(6);
  });

  it('FurnitureCutaway release() and clear() restore origMaterial before Build Mode disposeObject3D so original materials are never leaked', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const cooker = world.get('kitchen_cooker_1')!;
    const sofa = world.get('navy_sofa_1')!;

    const cookerMat = new THREE.MeshStandardMaterial({ color: 0xb47843 });
    const cookerMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.6), cookerMat);
    const cookerGroup = new THREE.Group();
    cookerGroup.add(cookerMesh);

    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x3b4f6e });
    const sofaMesh = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.8), sofaMat);
    const sofaGroup = new THREE.Group();
    sofaGroup.add(sofaMesh);

    const meshes = new Map<string, THREE.Group>([
      [cooker.instanceId, cookerGroup],
      [sofa.instanceId, sofaGroup],
    ]);
    const cutaway = new FurnitureCutawayController();
    const cam = new THREE.PerspectiveCamera();

    // Fade cooker from North
    cam.position.set(6.25, 4.5, -8.0);
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'auto', [cooker, sofa], meshes, null, 0.05);
    }
    expect(cutaway.isFaded(cooker.instanceId)).toBe(true);
    expect(cookerMesh.material).not.toBe(cookerMat);

    // Release cooker before deleting it -> origMaterial restored & disposed cleanly by disposeObject3D!
    const cookerMatDispose = vi.spyOn(cookerMat, 'dispose');
    cutaway.release(cooker.instanceId);
    expect(cookerMesh.material).toBe(cookerMat);
    disposeObject3D(cookerGroup);
    expect(cookerMatDispose).toHaveBeenCalledTimes(1);

    // Fade sofa from South, then clear() before Reset Layout rebuild
    cam.position.set(6.25, 4.5, 14.0);
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'auto', [sofa], meshes, null, 0.05);
    }
    expect(cutaway.isFaded(sofa.instanceId)).toBe(true);
    const sofaMatDispose = vi.spyOn(sofaMat, 'dispose');
    cutaway.clear();
    expect(sofaMesh.material).toBe(sofaMat);
    disposeObject3D(sofaGroup);
    expect(sofaMatDispose).toHaveBeenCalledTimes(1);
  });
});
