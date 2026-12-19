import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PROP_ASSET_MANIFEST } from '../config/assetManifest';
import type { AgentActivityState } from '../sim/CharacterAgent';
import type {
  CarriedPropKind,
  CatRoutineAction,
  CharacterRigId,
  MiloRoutineAction,
  RigClipName,
  ScenePose,
} from './CharacterRig';
import {
  animateHeldCatFeatherWand,
  buildHeldCatFeatherWandMesh,
  evaluateFeatherPlayCycle,
} from './models/householdProps';
import { loadGltfShared } from './gltfAssetPool';
import { computeAncestorLocalQuat } from './HumanoidGlbAdapter';
import {
  evaluatePetWakeStretch,
  evaluateQuadrupedLayeredIdle,
  PET_WAKE_STRETCH_DURATION,
} from './poses/layeredIdle';
import { markSharedObject3D, markSharedTexture } from './resourceManager';

const _tmpHeadLocal = new THREE.Vector3();

export type StandardQuadrupedBoneName =
  | 'root'
  | 'hips'
  | 'spine'
  | 'spineUpper'
  | 'chest'
  | 'neck'
  | 'head'
  | 'tailBase'
  | 'tailTip'
  | 'frontLegL'
  | 'frontLegR'
  | 'rearLegL'
  | 'rearLegR'
  | 'earL'
  | 'earR';

/**
 * Normalizes Meshy Quadruped, Blender Rigify, or Sketchfab bone names onto
 * canonical quadruped slots used by `QuadrupedGlbAdapter`.
 */
export function normalizeQuadrupedBoneName(raw: string): StandardQuadrupedBoneName | null {
  const s = raw.trim().toLowerCase().replace(/^def[-_.]/, '');
  if (s === 'root' || s === 'armature_root') return 'root';
  if (s === 'hips' || s === 'pelvis' || s === 'hip') return 'hips';
  if (s === 'chest' || s === 'thorax' || s === 'upperchest') return 'chest';
  if (s === 'spine_03' || s === 'spine3' || s === 'spine_upper') return 'spineUpper';
  if (s === 'spine2' || s === 'spine1' || s === 'spine' || s === 'spine_01' || s === 'spine_02') {
    return 'spine';
  }
  if (s === 'neck2' || s === 'neck1' || s === 'neck') return 'neck';
  if (s === 'head' || s === 'skull') return 'head';
  if (s === 'tail_01' || s === 'tail1' || s === 'tail_base' || s === 'tailbase') return 'tailBase';
  if (s === 'tail_06' || s === 'tail6' || s === 'tail_tip' || s === 'tailtip') return 'tailTip';
  if (s === 'frontuprl' || s === 'frontupr.l' || s === 'frontleg.l' || s === 'front_leg_l' || s === 'leftfrontleg') {
    return 'frontLegL';
  }
  if (s === 'frontuprr' || s === 'frontupr.r' || s === 'frontleg.r' || s === 'front_leg_r' || s === 'rightfrontleg') {
    return 'frontLegR';
  }
  if (
    s === 'rearupr.l' ||
    s === 'rearuprl' ||
    s === 'rearlegl_01' ||
    s === 'rearleg.l_01' ||
    s === 'rearleg.l' ||
    s === 'back_leg_l' ||
    s === 'leftbackleg'
  ) {
    return 'rearLegL';
  }
  if (
    s === 'rearupr.r' ||
    s === 'rearuprr' ||
    s === 'rearlegr_01' ||
    s === 'rearleg.r_01' ||
    s === 'rearleg.r' ||
    s === 'back_leg_r' ||
    s === 'rightbackleg'
  ) {
    return 'rearLegR';
  }
  if (s === 'ear.l' || s === 'ear_l' || s === 'earl' || s === 'ear.l_01' || s === 'leftear') {
    return 'earL';
  }
  if (s === 'ear.r' || s === 'ear_r' || s === 'earr' || s === 'ear.r_01' || s === 'rightear') {
    return 'earR';
  }
  return null;
}

/**
 * Traverses a loaded quadruped GLB scene and collects canonical bone references.
 */
export function findStandardQuadrupedBones(
  root: THREE.Object3D
): Partial<Record<StandardQuadrupedBoneName, THREE.Bone>> {
  const found: Partial<Record<StandardQuadrupedBoneName, THREE.Bone>> = {};
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const canon = normalizeQuadrupedBoneName(obj.name);
    if (!canon) return;
    // Prefer `neck2` over `neck1`, `tail_01` over `tail1`, and base `ear.l`/`ear.r` over `_01` tips
    const lower = obj.name.toLowerCase();
    if (
      !found[canon] ||
      lower === 'neck2' ||
      lower === 'tail_01' ||
      lower === 'ear.l' ||
      lower === 'ear.r'
    ) {
      found[canon] = obj;
    }
  });
  return found;
}

/**
 * Calibrates Meshy / Blender PBR animal fur materials for BiddyBooSims' warm
 * indoor dollhouse lighting: clears glTF default `metalness: 1` darkening,
 * softens harsh normal shadow crush, and adds a subtle albedo-preserving bounce lift.
 */
export function polishQuadrupedFurMaterial(
  mat: THREE.MeshStandardMaterial,
  characterId?: CharacterRigId,
  isFullCostumeModel = false
): void {
  mat.metalness = isFullCostumeModel ? Math.min(mat.metalness, 0.28) : 0.0;
  mat.roughness = Math.min(
    mat.roughness,
    isFullCostumeModel ? 0.72 : characterId === 'billie' ? 0.78 : 0.84
  );
  if (mat.normalScale) {
    mat.normalScale.multiplyScalar(0.62);
  }
  if (mat.aoMap) {
    mat.aoMapIntensity = 0.42;
  }
  if (mat.map) {
    mat.emissiveMap = mat.map;
    mat.emissive.setHex(characterId === 'billie' ? 0xfff8f0 : 0xfff6ec);
    mat.emissiveIntensity = characterId === 'billie' ? 0.34 : 0.24;
  }
  mat.needsUpdate = true;
}

let sculptedTiaraPromise: Promise<THREE.Group> | null = null;
function loadSculptedTiaraTemplate(loader: GLTFLoader): Promise<THREE.Group> | null {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  if (!sculptedTiaraPromise) {
    sculptedTiaraPromise = loadGltfShared(PROP_ASSET_MANIFEST.rani_tiara, loader).then((gltf: GLTF) => {
      const tpl = gltf.scene;
      tpl.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.metalness = 0.54;
              m.roughness = 0.24;
              if (m.map) {
                m.emissiveMap = m.map;
                m.emissive.setHex(0xfef08a);
                m.emissiveIntensity = 0.36;
              }
              m.needsUpdate = true;
            }
          }
        }
      });
      markSharedObject3D(tpl);
      return tpl;
    });
  }
  return sculptedTiaraPromise;
}

export interface QuadrupedUpdateState {
  dt: number;
  elapsed: number;
  state: AgentActivityState;
  clip: RigClipName;
  speed: number;
  playBoost: boolean;
  leapProgress: number;
  catAction: CatRoutineAction;
  catActionElapsed: number;
  miloAction: MiloRoutineAction;
  miloActionElapsed: number;
  carriedItem?: CarriedPropKind;
  scenePose: ScenePose;
  isGreekGoddess: boolean;
  isToastedCrisp: boolean;
  isSpeedster?: boolean;
  isCommander?: boolean;
  isSuperdog?: boolean;
  isSecurityMode?: boolean;
  isLaserEyes?: boolean;
  /** Optional relative peer look-at yaw in radians (-0.45..+0.45) from LayeredIdleSystem. */
  lookAtYaw?: number;
  /** Snap smoothed blends & clip transitions immediately (paused Replay scrub / Live resume). */
  instantSnap?: boolean;
}

let cachedSparkleTex: THREE.CanvasTexture | null = null;
function getQuadSparkleTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  if (cachedSparkleTex) return cachedSparkleTex;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  const mid = size / 2;
  const core = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.65);
  core.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.28, 'rgba(255, 248, 210, 0.88)');
  core.addColorStop(0.65, 'rgba(253, 224, 71, 0.25)');
  core.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(mid, mid);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(i * (Math.PI / 2));
    const ray = ctx.createLinearGradient(-mid, 0, mid, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.42, 'rgba(255,252,235,0.72)');
    ray.addColorStop(0.5, 'rgba(255,255,255,1)');
    ray.addColorStop(0.58, 'rgba(255,252,235,0.72)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(-mid + 2, 0);
    ctx.quadraticCurveTo(0, -3.2, mid - 2, 0);
    ctx.quadraticCurveTo(0, 3.2, -mid + 2, 0);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSparkleTex = markSharedTexture(tex);
  return tex;
}

const _tmpQuat = new THREE.Quaternion();
const _tmpParentQuat = new THREE.Quaternion();
const _tmpDeltaQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpSnoutHeadPos = new THREE.Vector3();
const _tmpSnoutJawPos = new THREE.Vector3();
const _tmpSnoutDir = new THREE.Vector3();

/**
 * Reusable 3D Quadruped GLB Adapter (Meshy / Blender / Sketchfab rigged cats & dogs):
 * - Auto-detects the `hips → chest` forward vector and aligns the model cleanly to `+Z`
 * - Grounds paws at `y = 0` and normalizes to realistic household pet scale
 * - Plays embedded quadruped clips (`idle`, `idleAlt`, `walk`, `run`, `sleep`, `play`) with smooth crossfades
 * - Mounts Queen Rani's upgraded curved filigree gold Royal Tiara, draped silk Greek Goddess outfit,
 *   laurel crown + sunburst halo, and Toasted Crisp smoke directly onto real 3D skeleton bones!
 */
export class QuadrupedGlbAdapter {
  readonly root = new THREE.Group();

  private readonly characterId: CharacterRigId;
  private readonly modelPivot = new THREE.Group();
  private readonly modelRoot: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly bones: Partial<Record<StandardQuadrupedBoneName, THREE.Bone>>;
  private readonly furMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
    baseEmissiveIntensity: number;
  }> = [];

  private readonly clipActions = new Map<
    'idle' | 'idle1' | 'idle2' | 'walk' | 'run' | 'play' | 'sleep' | 'eat' | 'sit',
    THREE.AnimationAction
  >();
  private activeClipKey:
    | 'idle'
    | 'idle1'
    | 'idle2'
    | 'walk'
    | 'run'
    | 'play'
    | 'sleep'
    | 'eat'
    | 'sit' = 'idle';
  private idleVariantTimer = 0;
  private currentIdleVariant: 'idle' | 'idle1' | 'idle2' = 'idle';

  private readonly headTopSocket = new THREE.Object3D();
  private readonly muzzleSocket = new THREE.Object3D();
  private miloJawTipBone: THREE.Object3D | null = null;
  private miloHeldFeatherWand: THREE.Group | null = null;
  private miloEyeSocketL: THREE.Object3D | null = null;
  private miloEyeSocketR: THREE.Object3D | null = null;
  private miloLaserEyeGlow: THREE.Group | null = null;
  private sleepingEyelidsGroup: THREE.Group | null = null;
  private eyesClosedState = false;
  private wasNapping = false;
  private wakeStretchElapsed = -1;

  // Queen Rani accessories
  private tiaraGroup: THREE.Group | null = null;
  private tiaraGoldMat: THREE.MeshStandardMaterial | null = null;
  private tiaraGemMat: THREE.MeshStandardMaterial | null = null;
  private tiaraSparkles: THREE.Sprite[] = [];
  private tiaraActivity = 0;
  private tiaraPhase = 0;

  private goddessBodyGroup: THREE.Group | null = null;
  private goddessShawlPivot: THREE.Group | null = null;
  private goddessCrownGroup: THREE.Group | null = null;
  private goddessHaloRing: THREE.Group | null = null;

  private crispSmokeGroup: THREE.Group | null = null;
  private crispSmokePuffs: THREE.Mesh[] = [];
  private lastCrispState = false;

  // Raja & Billie Angel Halos + Billie spinning Red/Blue Police Halo
  private haloGroup: THREE.Group | null = null;
  private haloNormalRing: THREE.Mesh | null = null;
  private haloMat: THREE.MeshStandardMaterial | null = null;
  private haloAuraMesh: THREE.Mesh | null = null;
  private haloAuraMat: THREE.MeshBasicMaterial | null = null;
  private haloGlintSprite: THREE.Sprite | null = null;
  private policeHaloGroup: THREE.Group | null = null;
  private policeBlueMat: THREE.MeshStandardMaterial | null = null;
  private policeRedMat: THREE.MeshStandardMaterial | null = null;
  private policeBlueAuraMat: THREE.MeshBasicMaterial | null = null;
  private policeRedAuraMat: THREE.MeshBasicMaterial | null = null;
  private haloBaseY = 0.145;
  private haloSpinAngle = 0;
  private haloSpinRate = 0;
  private haloGlowAmount = 0;

  // Raja Speedster, Billie Commander, and Milo Superdog Set Scene costumes!
  private speedsterBodyGroup: THREE.Group | null = null;
  private speedsterHeadGroup: THREE.Group | null = null;
  private commanderBodyGroup: THREE.Group | null = null;
  private commanderCapePivot: THREE.Group | null = null;
  private commanderHeadGroup: THREE.Group | null = null;
  private commanderVisorMat: THREE.MeshBasicMaterial | null = null;
  private superdogBodyGroup: THREE.Group | null = null;
  private superdogCapePivot: THREE.Group | null = null;
  private superdogHeadGroup: THREE.Group | null = null;

  private basePivotY = 0;
  private basePivotZ = 0;
  private smoothLookAtYaw = 0;
  private cachedMeshCount = 0;
  private cachedTriCount = 0;
  private readonly extraScale: number;
  private readonly isFullCostumeModel: boolean;
  private readonly loaderRef: GLTFLoader;

  private constructor(
    loader: GLTFLoader,
    characterId: CharacterRigId,
    gltf: GLTF,
    targetHeight: number,
    extraScale = 1,
    yOffset = 0,
    isFullCostumeModel = false
  ) {
    this.loaderRef = loader;
    this.characterId = characterId;
    this.extraScale = extraScale;
    this.isFullCostumeModel = isFullCostumeModel;
    this.root.name = `QuadrupedGlbAdapter_${characterId}${isFullCostumeModel ? '_Costume' : ''}`;
    this.modelRoot = gltf.scene;
    this.bones = findStandardQuadrupedBones(this.modelRoot);

    // 1. Set up AnimationMixer & register embedded quadruped animations
    this.mixer = new THREE.AnimationMixer(this.modelRoot);
    const findClip = (patterns: string[]): THREE.AnimationClip | undefined => {
      for (const pat of patterns) {
        const lower = pat.toLowerCase();
        const exact = gltf.animations.find((c) => c.name.toLowerCase() === lower);
        if (exact) return exact;
      }
      for (const pat of patterns) {
        const lower = pat.toLowerCase();
        const partial = gltf.animations.find((c) => c.name.toLowerCase().includes(lower));
        if (partial) return partial;
      }
      return undefined;
    };

    const mapped: Array<
      ['idle' | 'idle1' | 'idle2' | 'walk' | 'run' | 'play' | 'sleep' | 'eat' | 'sit', string[]]
    > = [
      ['idle', ['cat_idle', 'dog_idle', 'dog_idle01', 'idle']],
      ['idle1', ['cat_idle1', 'dog_idle1', 'dog_idle02']],
      ['idle2', ['cat_idle2', 'dog_idle03', 'sniff']],
      ['walk', ['cat_walk', 'dog_walk', 'walk']],
      ['run', ['cat_run', 'dog_run', 'run']],
      ['play', ['cat_sajiao', 'dog_wag', 'sajiao', 'wag', 'play']],
      ['sleep', ['cat_shuijiao', 'dog_sleep', 'shuijiao', 'sleep', 'lie', 'nap']],
      ['eat', ['dog_eat', 'cat_eat', 'eat']],
      ['sit', ['dog_sit', 'cat_sit', 'sit', 'squat']],
    ];
    for (const [key, pats] of mapped) {
      const clip = findClip(pats);
      if (clip) {
        const action = this.mixer.clipAction(clip);
        action.loop = THREE.LoopRepeat;
        this.clipActions.set(key, action);
      }
    }

    // Play idle for one tiny tick so bones sit in their clean standing pose while measuring alignment!
    const idleAction = this.clipActions.get('idle') ?? this.clipActions.values().next().value;
    if (idleAction) {
      idleAction.play();
      this.mixer.update(0.05);
    }

    // 2. Enable shadows, disable frustum culling on skinned mesh, and polish fur PBR materials
    this.modelRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            polishQuadrupedFurMaterial(m, this.characterId, this.isFullCostumeModel);
            this.furMaterials.push({
              mat: m,
              baseColor: m.color.clone(),
              baseEmissiveIntensity: m.emissiveIntensity,
            });
          }
        }
      }
    });

    // 3. Auto-align facing axis onto +Z using hips → chest horizontal spine direction!
    this.modelRoot.updateMatrixWorld(true);
    let yawOffset = 0;
    if (this.bones.hips && (this.bones.chest || this.bones.head)) {
      const pHips = this.bones.hips.getWorldPosition(new THREE.Vector3());
      const pFront = (this.bones.chest ?? this.bones.head)!.getWorldPosition(new THREE.Vector3());
      const fwd = pFront.sub(pHips);
      fwd.y = 0;
      if (fwd.lengthSq() > 0.0001) {
        fwd.normalize();
        yawOffset = -Math.atan2(fwd.x, fwd.z);
      }
    }

    this.modelPivot.name = `QuadrupedPivot_${characterId}`;
    this.modelPivot.rotation.y = yawOffset;
    this.modelPivot.add(this.modelRoot);
    this.root.add(this.modelPivot);
    this.root.updateMatrixWorld(true);

    // 4. Scale to exact realistic house-pet height, center XZ on spine midpoint, ground paws at y = 0!
    const rawBox = new THREE.Box3().setFromObject(this.modelPivot);
    const rawHeight = Math.max(0.15, rawBox.max.y - rawBox.min.y);
    const normScale = (targetHeight / rawHeight) * extraScale;
    this.modelPivot.scale.setScalar(normScale);
    this.root.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(this.modelPivot);
    let centerX = (scaledBox.min.x + scaledBox.max.x) * 0.5;
    let centerZ = (scaledBox.min.z + scaledBox.max.z) * 0.5;
    if (this.bones.hips && this.bones.chest) {
      const ph = this.bones.hips.getWorldPosition(new THREE.Vector3());
      const pc = this.bones.chest.getWorldPosition(new THREE.Vector3());
      centerX = (ph.x + pc.x) * 0.5;
      centerZ = (ph.z + pc.z) * 0.5;
    }

    this.basePivotY = -scaledBox.min.y + yOffset;
    this.basePivotZ = -centerZ;
    this.modelPivot.position.set(-centerX, this.basePivotY, this.basePivotZ);
    this.root.updateMatrixWorld(true);

    // 5. Attach real-scale bone-mounted head socket, Royal Tiara, Silk Greek Goddess Dress & Crisp Smoke!
    this.attachSocketsAndAccessories(normScale);
  }

  static async load(
    loader: GLTFLoader,
    characterId: CharacterRigId,
    glbUrl: string,
    options?: {
      scale?: number;
      yOffset?: number;
      targetHeight?: number;
      isFullCostumeModel?: boolean;
    }
  ): Promise<QuadrupedGlbAdapter> {
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.load(glbUrl, resolve, undefined, reject);
    });
    const defaultHeight = characterId === 'milo' ? 0.437 : 0.46;
    return new QuadrupedGlbAdapter(
      loader,
      characterId,
      gltf,
      options?.targetHeight ?? defaultHeight,
      options?.scale ?? 1,
      options?.yOffset ?? 0,
      options?.isFullCostumeModel ?? false
    );
  }

  /**
   * Creates a real-world-meter anchor child on a bone, oriented to match character-root space
   * (`+X` = left, `+Y` = up, `+Z` = forward) regardless of the GLB's native bone/export angle!
   */
  private createMeterAnchorOnBone(bone: THREE.Bone, normScale: number, name: string): THREE.Group {
    this.root.updateMatrixWorld(true);
    const rootQInv = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const boneCharQ = rootQInv.multiply(bone.getWorldQuaternion(new THREE.Quaternion()));

    const anchor = new THREE.Group();
    anchor.name = name;
    anchor.quaternion.copy(boneCharQ).invert();
    // Scale bone-mounted accessories proportionally with extraScale (e.g. 1.20x) so tiaras, costumes & eyes fit snugly!
    anchor.scale.setScalar(this.extraScale / Math.max(0.001, normScale));
    bone.add(anchor);
    return anchor;
  }

  private attachSocketsAndAccessories(normScale: number): void {
    const headBone = this.bones.head;
    const chestBone = this.bones.chest ?? this.bones.spineUpper ?? this.bones.spine ?? this.bones.hips;

    if (headBone) {
      const headAnchor = this.createMeterAnchorOnBone(headBone, normScale, `${this.characterId}_HeadAnchor`);

      // Floating speech-bubble anchor cleanly above ears, tiara, or angel halo!
      this.headTopSocket.name = `${this.characterId}_GlbHeadTopSocket`;
      this.headTopSocket.position.set(
        0,
        this.characterId === 'milo' ? 0.265 : 0.28,
        0.02
      );
      headAnchor.add(this.headTopSocket);

      // Muzzle socket for carried toys (Milo's blanket, lime ball, teddy, etc.)
      this.muzzleSocket.name = `${this.characterId}_GlbMuzzleSocket`;
      this.muzzleSocket.position.set(
        0,
        this.characterId === 'milo' ? -0.012 : -0.015,
        this.characterId === 'milo' ? 0.088 : 0.095
      );
      headAnchor.add(this.muzzleSocket);

      // Calibrated fur-matched closed sleeping eyelids + curved lash creases (`◡ ◡`) for napping pets!
      // Note: On Meshy Rani & Raja, the head/eye mesh is skinned directly to `neck2` (`this.bones.neck`)
      // rather than the leaf `head` bone — mounting their eyelids on `neck2` guarantees zero drift during `cat_shuijiao`!
      const eyeBone =
        (this.characterId === 'rani' || this.characterId === 'raja') && this.bones.neck
          ? this.bones.neck
          : headBone;
      const sleepEyeAnchor =
        eyeBone === headBone
          ? headAnchor
          : this.createMeterAnchorOnBone(eyeBone, normScale, `${this.characterId}_SleepEyeAnchor`);
      this.buildSmoothSleepingEyelids(sleepEyeAnchor);

      if (this.characterId === 'rani') {
        if (!this.isFullCostumeModel) {
          this.buildSmoothRoyalTiara(headAnchor);
        }
        this.buildSmoothGoddessCrown(headAnchor);
      } else if (this.characterId === 'raja') {
        this.buildSmoothAngelHalo(0.148, false);
        if (!this.isFullCostumeModel) {
          this.buildSmoothSpeedsterHead(headAnchor);
        }
      } else if (this.characterId === 'billie') {
        this.buildSmoothAngelHalo(0.142, true);
        if (!this.isFullCostumeModel) {
          this.buildSmoothCommanderHead(headAnchor);
        }
      } else if (this.characterId === 'milo') {
        this.buildSmoothSuperdogHeadAndLaserEyes(headAnchor);
        // V2.58 Articulated Cat Feather Stick mounted directly at Milo's real 3D jaw bone (`jaw_04`/`jaw_03`),
        // oriented strictly along Milo's true snout forward axis (`head -> jawTip`) so the grip stays clamped squarely
        // between his teeth regardless of `milo_meshy.glb`'s sculpt/idle head turn!
        const jawTip =
          this.modelRoot.getObjectByName('jaw_04') ??
          this.modelRoot.getObjectByName('jaw_03') ??
          this.modelRoot.getObjectByName('jaw');
        this.miloJawTipBone = jawTip ?? null;

        const miloWand = buildHeldCatFeatherWandMesh('milo');
        miloWand.name = 'GlbMilo_HeldFeatherWand';
        miloWand.visible = false;

        if (jawTip) {
          this.root.updateMatrixWorld(true);
          const pHeadW = headBone.getWorldPosition(new THREE.Vector3());
          const pJawW = jawTip.getWorldPosition(new THREE.Vector3());
          const snoutFwdW = pJawW.clone().sub(pHeadW);
          snoutFwdW.y = 0;
          if (snoutFwdW.lengthSq() > 1e-6) {
            snoutFwdW.normalize();
          } else {
            snoutFwdW.set(0, 0, 1);
          }
          // Build exact world-meter mouth anchor on headBone right at Milo's real lips/teeth cleft!
          const mouthWorldPos = pJawW.clone().add(new THREE.Vector3(0, 0.014, 0));
          const mouthLocalPos = headBone.worldToLocal(mouthWorldPos);
          const worldRotMat = new THREE.Matrix4().lookAt(
            new THREE.Vector3(0, 0, 0),
            snoutFwdW.clone().negate(),
            new THREE.Vector3(0, 1, 0)
          );
          const desiredWorldQ = new THREE.Quaternion().setFromRotationMatrix(worldRotMat);
          const headWorldQ = headBone.getWorldQuaternion(new THREE.Quaternion());
          const mouthAnchor = new THREE.Group();
          mouthAnchor.name = 'Milo_TrueJawWandAnchor';
          mouthAnchor.position.copy(mouthLocalPos);
          mouthAnchor.quaternion.copy(headWorldQ).invert().multiply(desiredWorldQ);
          mouthAnchor.scale.setScalar(this.extraScale / Math.max(0.001, normScale));
          headBone.add(mouthAnchor);

          miloWand.position.set(0, 0, -0.018);
          miloWand.rotation.set(-0.22, 0, 0);
          mouthAnchor.add(miloWand);
        } else {
          miloWand.position.set(0, -0.012, 0.032);
          miloWand.rotation.set(-0.22, 0, 0);
          this.muzzleSocket.add(miloWand);
        }
        this.miloHeldFeatherWand = miloWand;
      }
    }

    if (chestBone) {
      if (this.characterId === 'rani') {
        const bodyAnchor = this.createMeterAnchorOnBone(chestBone, normScale, 'Rani_BodyAnchor');
        if (!this.isFullCostumeModel) {
          this.buildSmoothGreekGoddessDress(bodyAnchor);
        }
        this.buildToastedCrispSmoke(bodyAnchor);
      } else if (this.characterId === 'raja' && !this.isFullCostumeModel) {
        const bodyAnchor = this.createMeterAnchorOnBone(chestBone, normScale, 'Raja_BodyAnchor');
        this.buildSmoothSpeedsterBody(bodyAnchor);
      } else if (this.characterId === 'billie' && !this.isFullCostumeModel) {
        const bodyAnchor = this.createMeterAnchorOnBone(chestBone, normScale, 'Billie_BodyAnchor');
        this.buildSmoothCommanderBody(bodyAnchor);
      } else if (this.characterId === 'milo' && !this.isFullCostumeModel) {
        const bodyAnchor = this.createMeterAnchorOnBone(chestBone, normScale, 'Milo_BodyAnchor');
        this.buildSmoothSuperdogBody(bodyAnchor);
      }
    }
  }

  /** Live closed-eye sleep state (true while napping). */
  get isEyesClosed(): boolean {
    return this.eyesClosedState;
  }

  /** Manually triggers the 1.9s post-nap wake-up bow stretch (also auto-triggers when waking from nap!). */
  triggerWakeStretch(): void {
    this.wakeStretchElapsed = 0;
  }

  /** True while performing the post-nap wake-up bow stretch. */
  get isWakeStretching(): boolean {
    return this.wakeStretchElapsed >= 0 && this.wakeStretchElapsed < PET_WAKE_STRETCH_DURATION;
  }

  /** Builds fur-matched closed sleeping eyelid shells + soft curved lash crescents (`◡ ◡`) on the pet's true face bone anchor. */
  private buildSmoothSleepingEyelids(faceAnchor: THREE.Group): void {
    interface ExactEyeSocket {
      pos: [number, number, number];
      nrm: [number, number, number];
      rx: number;
      ry: number;
    }
    const EXACT_CAT_SLEEP_EYES: Record<
      string,
      {
        furHex: number;
        lashHex: number;
        sockets: [ExactEyeSocket, ExactEyeSocket];
      }
    > = {
      // Exact skinned-mesh eye surface centers + outward normals measured in `neck2` / `head` anchor space!
      rani: {
        furHex: 0x6b5745,
        lashHex: 0x160f0b,
        sockets: [
          { pos: [-0.0841, 0.0425, -0.004], nrm: [-0.935, 0.121, 0.334], rx: 0.015, ry: 0.012 },
          { pos: [-0.055, 0.0582, 0.0448], nrm: [-0.593, 0.25, 0.765], rx: 0.017, ry: 0.0135 },
        ],
      },
      raja: {
        furHex: 0x736b61,
        lashHex: 0x1b1917,
        sockets: [
          { pos: [-0.052, 0.006, 0.01], nrm: [-0.912, 0.225, 0.344], rx: 0.0185, ry: 0.015 },
          { pos: [-0.028, 0.0095, 0.032], nrm: [-0.295, 0.509, 0.809], rx: 0.0185, ry: 0.015 },
        ],
      },
      billie: {
        furHex: 0x191614,
        lashHex: 0x5a524d,
        sockets: [
          { pos: [-0.0368, 0.0163, -0.0227], nrm: [-0.811, 0.102, 0.577], rx: 0.014, ry: 0.0115 },
          { pos: [-0.0002, 0.0198, 0.0191], nrm: [-0.624, 0.121, 0.772], rx: 0.014, ry: 0.0115 },
        ],
      },
    };

    const exactSpec = EXACT_CAT_SLEEP_EYES[this.characterId];
    if (exactSpec) {
      const sleepEyes = new THREE.Group();
      sleepEyes.name = `GlbPet_${this.characterId}_SleepingEyelids`;
      sleepEyes.visible = false;

      const furMat = new THREE.MeshStandardMaterial({
        color: exactSpec.furHex,
        roughness: 0.85,
        metalness: 0.0,
      });
      const lashMat = new THREE.MeshStandardMaterial({
        color: exactSpec.lashHex,
        roughness: 0.55,
        metalness: 0.0,
      });

      const zeroVec = new THREE.Vector3(0, 0, 0);
      const upVec = new THREE.Vector3(0, 1, 0);
      for (const sock of exactSpec.sockets) {
        const nrm = new THREE.Vector3(sock.nrm[0], sock.nrm[1], sock.nrm[2]).normalize();
        const wrap = new THREE.Group();
        wrap.position.set(
          sock.pos[0] - nrm.x * 0.0022,
          sock.pos[1] - nrm.y * 0.0022,
          sock.pos[2] - nrm.z * 0.0022
        );
        const lookMat = new THREE.Matrix4().lookAt(zeroVec, nrm.clone().negate(), upVec);
        wrap.quaternion.setFromRotationMatrix(lookMat);

        const depthZ = Math.max(0.0042, sock.ry * 0.38);
        const lid = new THREE.Mesh(
          new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          furMat
        );
        lid.scale.set(sock.rx, depthZ, sock.ry);
        lid.rotation.x = Math.PI * 0.5;

        const lashArc = new THREE.Mesh(
          new THREE.TorusGeometry(sock.rx * 0.64, Math.max(0.001, sock.ry * 0.1), 6, 14, Math.PI * 0.72),
          lashMat
        );
        lashArc.rotation.z = Math.PI + Math.PI * 0.14;
        lashArc.scale.set(1.0, 0.34, 0.5);
        lashArc.position.set(0, sock.ry * 0.18, depthZ + 0.0005);

        wrap.add(lid, lashArc);
        sleepEyes.add(wrap);
      }

      faceAnchor.add(sleepEyes);
      this.sleepingEyelidsGroup = sleepEyes;
      return;
    }

    const PET_SLEEP_EYES: Record<
      string,
      {
        eyeX: number;
        eyeY: number;
        eyeZ: number;
        rx: number;
        ry: number;
        rotY: number;
        furHex: number;
        lashHex: number;
      }
    > = {
      milo: { eyeX: 0.03, eyeY: 0.014, eyeZ: 0.024, rx: 0.016, ry: 0.012, rotY: 0.46, furHex: 0x4c443e, lashHex: 0x140f0c },
      ginger: { eyeX: 0.032, eyeY: -0.006, eyeZ: 0.034, rx: 0.017, ry: 0.013, rotY: 0.42, furHex: 0xd47d38, lashHex: 0x3b2110 },
    };
    const spec = PET_SLEEP_EYES[this.characterId];
    if (!spec) return;

    const sleepEyes = new THREE.Group();
    sleepEyes.name = `GlbPet_${this.characterId}_SleepingEyelids`;
    sleepEyes.visible = false;

    const furMat = new THREE.MeshStandardMaterial({
      color: spec.furHex,
      roughness: 0.85,
      metalness: 0.0,
    });
    const lashMat = new THREE.MeshStandardMaterial({
      color: spec.lashHex,
      roughness: 0.55,
      metalness: 0.0,
    });

    const depthZ = spec.ry * 0.45;
    for (const side of [-1, 1]) {
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        furMat
      );
      lid.rotation.order = 'YXZ';
      lid.scale.set(spec.rx, depthZ, spec.ry);
      lid.rotation.x = Math.PI * 0.5;
      lid.rotation.y = side * spec.rotY;
      lid.position.set(side * spec.eyeX, spec.eyeY, spec.eyeZ);

      const lashArc = new THREE.Mesh(
        new THREE.TorusGeometry(spec.rx * 0.74, Math.max(0.0012, spec.ry * 0.13), 6, 14, Math.PI * 0.76),
        lashMat
      );
      lashArc.rotation.order = 'YXZ';
      lashArc.rotation.y = side * spec.rotY;
      lashArc.rotation.z = Math.PI + Math.PI * 0.12;
      lashArc.scale.set(1.0, 0.5, 0.5);
      const lashOffset = depthZ + 0.0012;
      lashArc.position.set(
        side * (spec.eyeX + Math.sin(spec.rotY) * lashOffset),
        spec.eyeY - spec.ry * 0.14,
        spec.eyeZ + Math.cos(spec.rotY) * lashOffset
      );
      sleepEyes.add(lid, lashArc);
    }

    faceAnchor.add(sleepEyes);
    this.sleepingEyelidsGroup = sleepEyes;
  }

  /**
   * Upgraded high-detail filigreed 24k gold Royal Tiara contoured smoothly to sit
   * cleanly between 3D Queen Rani's sculpted cat ears!
   */
  private buildSmoothRoyalTiara(headAnchor: THREE.Group): void {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfad24d,
      metalness: 0.78,
      roughness: 0.18,
      emissive: 0xb87400,
      emissiveIntensity: 0.24,
    });
    const roseRubyMat = new THREE.MeshStandardMaterial({
      color: 0xf43f8e,
      metalness: 0.22,
      roughness: 0.1,
      emissive: 0xec4899,
      emissiveIntensity: 0.36,
    });
    const diamondMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.18,
      roughness: 0.08,
      emissive: 0xfef9c3,
      emissiveIntensity: 0.3,
    });
    const pearlMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      metalness: 0.14,
      roughness: 0.22,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.16,
    });
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      metalness: 0.25,
      roughness: 0.12,
      emissive: 0x34d399,
      emissiveIntensity: 0.26,
    });
    this.tiaraGoldMat = goldMat;
    this.tiaraGemMat = roseRubyMat;

    const tiara = new THREE.Group();
    tiara.name = 'GlbRani_SmoothRoyalTiara';
    // Seated flush on 3D Rani's skull crown (+0.022m above head bone) nestled cleanly between her ears!
    tiara.position.set(0, 0.024, -0.022);
    tiara.rotation.x = -0.1;

    const R = 0.037;
    // 1. Curved smooth base circlet arc (filigree lower & beaded upper rim)
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = THREE.MathUtils.lerp(-Math.PI * 0.52, Math.PI * 0.52, i / 16);
      arcPts.push(new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R - R * 0.45));
    }
    const baseCurve = new THREE.CatmullRomCurve3(arcPts);
    const baseBand = new THREE.Mesh(new THREE.TubeGeometry(baseCurve, 24, 0.0046, 10, false), goldMat);
    baseBand.castShadow = true;
    tiara.add(baseBand);

    // 2. Sculpted curved filigree double-arch rising gracefully to the central peak!
    const archPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const a = THREE.MathUtils.lerp(-Math.PI * 0.46, Math.PI * 0.46, u);
      const lift = Math.pow(Math.cos(a * 1.05), 1.6) * 0.036;
      archPts.push(new THREE.Vector3(Math.sin(a) * (R * 0.98), 0.005 + lift, Math.cos(a) * (R * 0.98) - R * 0.45));
    }
    const filigreeArch = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 24, 0.0032, 8, false),
      goldMat
    );
    tiara.add(filigreeArch);

    // 3. Delicate twin scrollwork curls flanking the center crest
    for (const side of [-1, 1]) {
      const scrollPts = [
        new THREE.Vector3(side * 0.005, 0.007, R * 0.54),
        new THREE.Vector3(side * 0.015, 0.026, R * 0.46),
        new THREE.Vector3(side * 0.025, 0.02, R * 0.32),
        new THREE.Vector3(side * 0.031, 0.005, R * 0.16),
      ];
      const scroll = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(scrollPts), 16, 0.002, 8, false),
        goldMat
      );
      tiara.add(scroll);
    }

    // 4. Five tapered smooth spires crowned with lustrous pearls!
    const spires: Array<{ a: number; h: number; pearlR: number }> = [
      { a: 0, h: 0.046, pearlR: 0.0052 },
      { a: -0.44, h: 0.034, pearlR: 0.004 },
      { a: 0.44, h: 0.034, pearlR: 0.004 },
      { a: -0.84, h: 0.022, pearlR: 0.003 },
      { a: 0.84, h: 0.022, pearlR: 0.003 },
    ];
    for (const sp of spires) {
      const sx = Math.sin(sp.a) * (R * 0.96);
      const sz = Math.cos(sp.a) * (R * 0.96) - R * 0.45;
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0012, 0.0032, sp.h, 10),
        goldMat
      );
      rod.position.set(sx, sp.h * 0.5 + 0.002, sz);
      rod.rotation.z = -sp.a * 0.16;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(sp.pearlR, 12, 10), pearlMat);
      pearl.position.set(sx - Math.sin(sp.a) * 0.002, sp.h + sp.pearlR * 0.55, sz);
      tiara.add(rod, pearl);
    }

    // 5. Center faceted rose-ruby gem in a gold bezel + twin diamond & sage-emerald accent gems
    const centerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.0088, 0.0019, 8, 18), goldMat);
    centerBezel.position.set(0, 0.019, R * 0.56);
    const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0088, 1), roseRubyMat);
    centerGem.scale.set(0.95, 1.15, 0.6);
    centerGem.position.set(0, 0.019, R * 0.58);
    tiara.add(centerBezel, centerGem);

    for (const side of [-1, 1]) {
      const sideDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.0056, 1), diamondMat);
      sideDiamond.scale.set(0.9, 1.1, 0.6);
      sideDiamond.position.set(side * 0.017, 0.014, R * 0.47);
      sideDiamond.rotation.y = side * 0.42;

      const sideEmerald = new THREE.Mesh(new THREE.OctahedronGeometry(0.0042, 1), emeraldMat);
      sideEmerald.position.set(side * 0.029, 0.009, R * 0.24);
      sideEmerald.rotation.y = side * 0.8;
      tiara.add(sideDiamond, sideEmerald);
    }

    // 6. Movement-driven 4-point star sparkle sprites!
    const sparkleTex = getQuadSparkleTexture();
    const sparkleAnchors = [
      new THREE.Vector3(0, 0.064, R * 0.58),
      new THREE.Vector3(-0.022, 0.048, R * 0.48),
      new THREE.Vector3(0.022, 0.048, R * 0.48),
    ];
    for (const anchorPos of sparkleAnchors) {
      const sMat = new THREE.SpriteMaterial({
        ...(sparkleTex ? { map: sparkleTex } : {}),
        color: 0xfff8dc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sMat);
      sp.position.copy(anchorPos);
      sp.scale.set(0.001, 0.001, 1);
      sp.visible = false;
      tiara.add(sp);
      this.tiaraSparkles.push(sp);
    }

    headAnchor.add(tiara);
    this.tiaraGroup = tiara;

    // Upgrade seamlessly to the real Meshy-sculpted 24k gold jeweled filigree tiara GLB while keeping sparkle sprites!
    const tiaraPromise = loadSculptedTiaraTemplate(this.loaderRef);
    if (tiaraPromise) {
      const proceduralChildren = [...tiara.children].filter((c) => !(c instanceof THREE.Sprite));
      void tiaraPromise
        .then((tpl) => {
          if (tiara.userData?.disposed) return;
          const sculpted = tpl.clone(true);
          sculpted.name = 'GlbRani_SculptedRoyalTiara';
          // Measured bounds: width 0.923, height 0.396, minY -0.197, front ruby crest facing +Z!
          const s = 0.098;
          sculpted.scale.setScalar(s);
          sculpted.position.set(0, 0.197 * s + 0.002, 0.006);
          tiara.add(sculpted);
          for (const child of proceduralChildren) {
            child.visible = false;
          }
        })
        .catch(() => {
          // Retain smooth procedural filigree tiara fallback
        });
    }
  }

  /**
   * Sculpted 24k Gold Olive-Leaf Laurel Wreath + Luminous Sunburst Halo behind Goddess Rani's head!
   */
  private buildSmoothGoddessCrown(headAnchor: THREE.Group): void {
    const olympusGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.84,
    });
    const haloGlowMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    const crown = new THREE.Group();
    crown.name = 'GlbRani_SmoothGoddessCrown';
    // Hugs the crown of Rani's head around her ears/tiara (not out over her brow!)
    crown.position.set(0, 0.022, -0.022);
    crown.visible = false;

    if (!this.isFullCostumeModel) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0038, 10, 28), olympusGoldMat);
      band.rotation.x = Math.PI / 2 - 0.14;
      crown.add(band);

      // 14 delicately tapered gold olive laurel leaves curving smoothly along the wreath
      for (let i = 0; i < 14; i++) {
        const side = i < 7 ? -1 : 1;
        const idx = i % 7;
        const ang = (idx / 6) * Math.PI * 0.78 - Math.PI * 0.24;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), olympusGoldMat);
        leaf.scale.set(0.45, 1.5, 0.25);
        leaf.position.set(
          side * Math.cos(ang * 0.55) * 0.058,
          0.006 + idx * 0.0055,
          Math.sin(ang) * 0.05
        );
        leaf.rotation.z = -side * (0.48 + idx * 0.08);
        leaf.rotation.y = side * 0.36;
        crown.add(leaf);
      }
    }

    // Radiant spinning double-ring sunburst halo cleanly behind & above Goddess Rani's ears
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 0.072, -0.058);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.006, 10, 36), olympusGoldMat);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.0035, 8, 28), haloGlowMat);
    haloGroup.add(outerRing, innerRing);
    for (let r = 0; r < 12; r++) {
      const a = (r / 12) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.038, 6), olympusGoldMat);
      ray.position.set(Math.cos(a) * 0.128, Math.sin(a) * 0.128, 0);
      ray.rotation.z = a - Math.PI / 2;
      haloGroup.add(ray);
    }
    crown.add(haloGroup);

    headAnchor.add(crown);
    this.goddessCrownGroup = crown;
    this.goddessHaloRing = haloGroup;
  }

  /**
   * Upgraded smoothly contoured Ivory-Silk Greek Goddess Chiton Saddle Drape,
   * 24k Gold Collar Necklace, Curved Waist Belt & Undulating Flowing Olympian Shawl!
   */
  private buildSmoothGreekGoddessDress(bodyAnchor: THREE.Group): void {
    const chitonSilkMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.18,
      roughness: 0.42,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const olympusGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.84,
    });
    const flowingShawlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 0.24,
      roughness: 0.3,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });

    const dress = new THREE.Group();
    dress.name = 'GlbRani_SmoothGreekGoddessDress';
    // Centered directly on 3D Rani's torso centerline (y=0.238m, chest bone at y=0.302m -> delta -0.064m!)
    dress.position.set(0, -0.064, -0.095);
    dress.visible = false;

    // 1. Smooth curved silk mantle arching snugly over Rani's back (y=0.319m) & draping down both flanks!
    const mantleGeo = new THREE.CylinderGeometry(
      0.077,
      0.082,
      0.215,
      24,
      6,
      true,
      -Math.PI * 0.68,
      Math.PI * 1.36
    );
    // Subtle vertical pleat ripple along the draped flanks for sculpted cloth folds!
    const pos = mantleGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vx, vz);
      const pleat = Math.sin(vy * 44 + ang * 2) * 0.003;
      const r = Math.hypot(vx, vz) + pleat;
      pos.setX(i, Math.sin(ang) * r);
      pos.setZ(i, Math.cos(ang) * r);
    }
    mantleGeo.computeVertexNormals();
    const mantle = new THREE.Mesh(mantleGeo, chitonSilkMat);
    // Rx(-PI/2) places open-arc apex (theta=0, +Z) strictly UP (+Y) over her spine & drapes down both flanks!
    mantle.rotation.x = -Math.PI / 2;
    mantle.scale.set(1.0, 1.0, 0.94);
    mantle.castShadow = true;
    dress.add(mantle);

    // 2. Sculpted 24k gold trim edging along both lower silk skirt hems & shoulder brooches
    for (const side of [-1, 1]) {
      const hemPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const z = THREE.MathUtils.lerp(-0.106, 0.106, u);
        const wave = Math.sin(u * Math.PI * 3) * 0.0035;
        hemPts.push(new THREE.Vector3(side * 0.069, -0.042 + wave, z));
      }
      const hemTrim = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hemPts), 20, 0.004, 8, false),
        olympusGoldMat
      );
      dress.add(hemTrim);

      // Golden Olympian shoulder brooches/clasps resting snugly on her shoulders
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), olympusGoldMat);
      clasp.scale.set(1, 0.65, 1.15);
      clasp.position.set(side * 0.048, 0.062, 0.082);
      dress.add(clasp);
    }

    // 3. Curved 24k gold waist girdle cincture & Olympian jeweled neck collar hugging her torso!
    const beltArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.081, 0.0055, 10, 28, Math.PI * 1.32),
      olympusGoldMat
    );
    beltArch.rotation.z = -Math.PI * 0.16;
    beltArch.position.set(0, 0, 0.004);
    dress.add(beltArch);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.006, 10, 26), olympusGoldMat);
    collar.rotation.x = Math.PI / 2 - 0.36;
    collar.position.set(0, 0.036, 0.105);
    const chestMedallion = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 1), olympusGoldMat);
    chestMedallion.scale.set(0.9, 1.15, 0.45);
    chestMedallion.position.set(0, -0.004, 0.158);
    dress.add(collar, chestMedallion);

    // 4. Contoured translucent silk Olympian cape/shawl resting right on her shoulders & curving down her back!
    const shawlPivot = new THREE.Group();
    shawlPivot.name = 'GlbRani_GoddessShawlPivot';
    shawlPivot.position.set(0, 0.079, 0.068);

    const shawlGeo = new THREE.PlaneGeometry(0.165, 0.25, 14, 16);
    const sPos = shawlGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const px = sPos.getX(i);
      const py = sPos.getY(i); // Under Rx(-PI/2): py=-0.125 maps to +Z (shoulders), py=+0.125 maps to -Z (haunches)!
      const t = (py + 0.125) / 0.25; // 0 at shoulders -> 1 at trailing hem
      const widthScale = 0.7 + t * 0.4;
      // Curves smoothly DOWN over her rounded spine & hindquarters instead of sticking up like a board!
      const archDrop = -(px * px) * 4.2 - t * t * 0.038;
      const flutter = Math.sin(t * Math.PI * 2.4) * 0.005 * t;
      sPos.setX(i, px * widthScale);
      sPos.setZ(i, archDrop + flutter);
    }
    shawlGeo.computeVertexNormals();
    const shawlMesh = new THREE.Mesh(shawlGeo, flowingShawlMat);
    shawlMesh.rotation.x = -Math.PI / 2;
    shawlMesh.position.set(0, 0.004, -0.125);
    shawlPivot.add(shawlMesh);

    const hemBarPts = [
      new THREE.Vector3(-0.088, -0.066, -0.246),
      new THREE.Vector3(0, -0.036, -0.25),
      new THREE.Vector3(0.088, -0.066, -0.246),
    ];
    const shawlGoldTrim = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hemBarPts), 16, 0.0038, 8, false),
      olympusGoldMat
    );
    shawlPivot.add(shawlGoldTrim);

    dress.add(shawlPivot);
    bodyAnchor.add(dress);
    this.goddessBodyGroup = dress;
    this.goddessShawlPivot = shawlPivot;
  }

  private buildToastedCrispSmoke(bodyAnchor: THREE.Group): void {
    const group = new THREE.Group();
    group.name = 'GlbRani_CrispSmoke';
    group.visible = false;
    const puffGeo = new THREE.SphereGeometry(0.042, 8, 8);
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(
        puffGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0x334155 : 0x64748b,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        })
      );
      group.add(puff);
      this.crispSmokePuffs.push(puff);
    }
    bodyAnchor.add(group);
    this.crispSmokeGroup = group;
  }

  /**
   * Floating glowing golden Angel Halo cleanly above Raja & Billie's sculpted ears,
   * plus Billie's fast-spinning glowing Red & Blue Police Halo during Intruder alerts!
   */
  private buildSmoothAngelHalo(yPos: number, includePolice: boolean): void {
    const group = new THREE.Group();
    group.name = `${this.characterId}_GlbAngelHalo`;
    group.position.set(0, 0.48 * this.extraScale, 0.18 * this.extraScale);
    group.scale.setScalar(this.extraScale);
    this.haloBaseY = yPos * this.extraScale;

    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.34,
      metalness: 0.55,
      roughness: 0.24,
    });
    // Slim, refined golden halo sized to match realistic 3D pet fur cleanly!
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.0072, 12, 32), haloMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    // Subtle whisper-thin soft glow sheath (same slim silhouette whether standing OR spinning!)
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const aura = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.0112, 10, 28), auraMat);
    aura.rotation.x = Math.PI / 2;
    group.add(aura);

    const glintTex = getQuadSparkleTexture();
    const glintMat = new THREE.SpriteMaterial({
      ...(glintTex ? { map: glintTex } : {}),
      color: 0xfffbeb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glint = new THREE.Sprite(glintMat);
    glint.position.set(0.078, 0.006, 0);
    glint.scale.set(0.001, 0.001, 1);
    glint.visible = false;
    group.add(glint);

    if (includePolice) {
      const policeGroup = new THREE.Group();
      policeGroup.name = 'GlbBillie_PoliceHalo';
      policeGroup.visible = false;

      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x2563eb,
        emissiveIntensity: 2.4,
        metalness: 0.25,
        roughness: 0.15,
      });
      const redMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 2.4,
        metalness: 0.25,
        roughness: 0.15,
      });
      const blueAuraMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const redAuraMat = new THREE.MeshBasicMaterial({
        color: 0xf87171,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const halfGeo = new THREE.TorusGeometry(0.088, 0.015, 10, 24, Math.PI);
      const halfAuraGeo = new THREE.TorusGeometry(0.088, 0.028, 8, 24, Math.PI);
      const blueArc = new THREE.Mesh(halfGeo, blueMat);
      blueArc.rotation.x = Math.PI / 2;
      const blueAura = new THREE.Mesh(halfAuraGeo, blueAuraMat);
      blueAura.rotation.x = Math.PI / 2;

      const redArc = new THREE.Mesh(halfGeo, redMat);
      redArc.rotation.x = Math.PI / 2;
      redArc.rotation.z = Math.PI;
      const redAura = new THREE.Mesh(halfAuraGeo, redAuraMat);
      redAura.rotation.x = Math.PI / 2;
      redAura.rotation.z = Math.PI;

      const orbGeo = new THREE.SphereGeometry(0.022, 10, 10);
      const blueOrb = new THREE.Mesh(orbGeo, blueMat);
      blueOrb.position.set(0, 0.01, 0.088);
      const redOrb = new THREE.Mesh(orbGeo, redMat);
      redOrb.position.set(0, 0.01, -0.088);

      // Police strobe glow uses DollhouseScene's always-visible pooled VFX light (zero runtime shader stalls!)
      policeGroup.add(blueArc, blueAura, redArc, redAura, blueOrb, redOrb);
      group.add(policeGroup);

      this.policeHaloGroup = policeGroup;
      this.policeBlueMat = blueMat;
      this.policeRedMat = redMat;
      this.policeBlueAuraMat = blueAuraMat;
      this.policeRedAuraMat = redAuraMat;
    }

    // Mounted directly to adapter root so the celestial halo always floats horizontally level above the head bone!
    this.root.add(group);
    this.haloGroup = group;
    this.haloNormalRing = ring;
    this.haloMat = haloMat;
    this.haloAuraMesh = aura;
    this.haloAuraMat = auraMat;
    this.haloGlintSprite = glint;
  }

  /** Smooth aerodynamic Flash Speedster head goggles & golden ear-wings for 3D Raja! */
  private buildSmoothSpeedsterHead(headAnchor: THREE.Group): void {
    const speedRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.24,
    });
    const speedGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.78,
    });
    const goggleMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
    });

    const headG = new THREE.Group();
    headG.name = 'GlbRaja_SpeedsterHead';
    headG.visible = false;

    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.009, 10, 26, Math.PI * 1.15),
      speedRedMat
    );
    strap.rotation.x = Math.PI / 2;
    strap.rotation.z = -Math.PI * 0.075;
    strap.position.set(0, 0.015, 0.01);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.028, 18, 1, true, -0.78, 1.56),
      goggleMat
    );
    visor.position.set(0, 0.015, 0.012);
    headG.add(strap, visor);

    for (const sx of [-1, 1]) {
      const earWing = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.088, 6), speedGoldMat);
      earWing.position.set(sx * 0.068, 0.048, -0.01);
      earWing.rotation.z = -sx * 0.85;
      earWing.rotation.x = -0.35;
      headG.add(earWing);
    }

    headAnchor.add(headG);
    this.speedsterHeadGroup = headG;
  }

  /** Smooth contoured Flash Speedster racing saddle & gold lightning bolts for 3D Raja! */
  private buildSmoothSpeedsterBody(bodyAnchor: THREE.Group): void {
    const speedRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
    const speedGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.68,
      roughness: 0.2,
      metalness: 0.78,
    });

    const bodyG = new THREE.Group();
    bodyG.name = 'GlbRaja_SpeedsterBody';
    bodyG.position.set(0, -0.02, -0.085);
    bodyG.visible = false;

    const suit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.082, 0.23, 22, 1, true, -Math.PI * 0.68, Math.PI * 1.36),
      speedRedMat
    );
    suit.rotation.x = -Math.PI / 2;
    bodyG.add(suit);

    for (const sx of [-1, 1]) {
      const boltPts = [
        new THREE.Vector3(sx * 0.079, 0.018, 0.09),
        new THREE.Vector3(sx * 0.083, -0.008, 0.02),
        new THREE.Vector3(sx * 0.083, 0.015, -0.03),
        new THREE.Vector3(sx * 0.079, -0.015, -0.1),
      ];
      const bolt = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(boltPts), 16, 0.007, 8, false),
        speedGoldMat
      );
      bodyG.add(bolt);
    }

    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.007, 10, 26, Math.PI * 1.32),
      speedGoldMat
    );
    belt.rotation.z = -Math.PI * 0.16;
    const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), speedGoldMat);
    chestCrest.scale.set(0.95, 1.3, 0.36);
    chestCrest.position.set(0, 0.008, 0.125);
    bodyG.add(belt, chestCrest);

    bodyAnchor.add(bodyG);
    this.speedsterBodyGroup = bodyG;
  }

  /** Smooth glowing holographic cyan Security Commander visor & gold crest for 3D Billie! */
  private buildSmoothCommanderHead(headAnchor: THREE.Group): void {
    const cmdNavyMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x0f172a,
      emissiveIntensity: 0.28,
      roughness: 0.34,
      metalness: 0.45,
    });
    const cmdGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.48,
      roughness: 0.2,
      metalness: 0.82,
    });
    const cmdCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });
    this.commanderVisorMat = cmdCyanMat;

    const headG = new THREE.Group();
    headG.name = 'GlbBillie_CommanderHead';
    headG.visible = false;

    const frame = new THREE.Mesh(
      new THREE.TorusGeometry(0.066, 0.009, 10, 26, Math.PI * 1.1),
      cmdNavyMat
    );
    frame.rotation.x = Math.PI / 2;
    frame.rotation.z = -Math.PI * 0.05;
    frame.position.set(0, 0.016, 0.015);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.028, 20, 1, true, -0.78, 1.56),
      cmdCyanMat
    );
    visor.position.set(0, 0.016, 0.018);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), cmdGoldMat);
    crest.scale.set(0.85, 1.4, 0.45);
    crest.position.set(0, 0.054, 0.052);
    headG.add(frame, visor, crest);

    headAnchor.add(headG);
    this.commanderHeadGroup = headG;
  }

  /** Smooth contoured Security Commander navy tactical vest, gold epaulettes & royal cape for 3D Billie! */
  private buildSmoothCommanderBody(bodyAnchor: THREE.Group): void {
    const cmdNavyMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x0f172a,
      emissiveIntensity: 0.3,
      roughness: 0.34,
      metalness: 0.4,
      side: THREE.DoubleSide,
    });
    const cmdGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.48,
      roughness: 0.2,
      metalness: 0.82,
    });
    const cmdCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });

    const bodyG = new THREE.Group();
    bodyG.name = 'GlbBillie_CommanderBody';
    bodyG.position.set(0, -0.01, -0.105);
    bodyG.visible = false;

    const vest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.092, 0.096, 0.24, 22, 1, true, -Math.PI * 0.68, Math.PI * 1.36),
      cmdNavyMat
    );
    vest.rotation.x = -Math.PI / 2;
    bodyG.add(vest);

    for (const sx of [-1, 1]) {
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.016, 0.075), cmdGoldMat);
      ep.position.set(sx * 0.072, 0.088, 0.068);
      ep.rotation.z = -sx * 0.32;
      bodyG.add(ep);
    }

    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), cmdGoldMat);
    star.scale.set(1, 1, 0.35);
    star.position.set(0, 0.01, 0.132);
    const starGlow = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 8, 20), cmdCyanMat);
    starGlow.position.set(0, 0.01, 0.128);
    bodyG.add(star, starGlow);

    const capePivot = new THREE.Group();
    capePivot.name = 'GlbBillie_CommanderCapePivot';
    capePivot.position.set(0, 0.095, 0.072);
    const capeGeo = new THREE.PlaneGeometry(0.2, 0.3, 12, 14);
    const cPos = capeGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const px = cPos.getX(i);
      const py = cPos.getY(i);
      const t = (py + 0.15) / 0.3;
      cPos.setX(i, px * (0.76 + t * 0.38));
      cPos.setZ(i, -(px * px) * 3.4 - t * t * 0.032);
    }
    capeGeo.computeVertexNormals();
    const cape = new THREE.Mesh(capeGeo, cmdNavyMat);
    cape.rotation.x = -Math.PI / 2;
    cape.position.set(0, 0.004, -0.15);
    const trim = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.105, -0.055, -0.296),
          new THREE.Vector3(0, -0.03, -0.3),
          new THREE.Vector3(0.105, -0.055, -0.296),
        ]),
        14,
        0.005,
        8,
        false
      ),
      cmdGoldMat
    );
    capePivot.add(cape, trim);
    bodyG.add(capePivot);

    bodyAnchor.add(bodyG);
    this.commanderBodyGroup = bodyG;
    this.commanderCapePivot = capePivot;
  }

  /** Smooth Super Milo domino mask + twin calibrated Laser Eye sockets & blazing crimson glows! */
  private buildSmoothSuperdogHeadAndLaserEyes(headAnchor: THREE.Group): void {
    const superRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.32,
      roughness: 0.36,
    });
    const superGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.56,
      roughness: 0.2,
      metalness: 0.8,
    });

    if (!this.isFullCostumeModel) {
      const headG = new THREE.Group();
      headG.name = 'GlbMilo_SuperdogHead';
      headG.visible = false;

      const mask = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.022, 18, 1, true, -0.82, 1.64),
        superRedMat
      );
      mask.position.set(0, 0.015, 0.014);
      const browStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), superGoldMat);
      browStar.position.set(0, 0.038, 0.056);
      headG.add(mask, browStar);
      headAnchor.add(headG);
      this.superdogHeadGroup = headG;
    }

    // Exact Chihuahua eye sockets for Super Milo's twin heat-vision laser beams!
    const eyeSocketL = new THREE.Object3D();
    eyeSocketL.position.set(0.026, 0.014, 0.058);
    const eyeSocketR = new THREE.Object3D();
    eyeSocketR.position.set(-0.026, 0.014, 0.058);
    headAnchor.add(eyeSocketL, eyeSocketR);
    this.miloEyeSocketL = eyeSocketL;
    this.miloEyeSocketR = eyeSocketR;

    const laserGlow = new THREE.Group();
    laserGlow.name = 'GlbMilo_LaserEyeGlow';
    laserGlow.visible = false;
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff1f2 });
    for (const sx of [-1, 1]) {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), laserMat);
      glow.position.set(sx * 0.026, 0.014, 0.056);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), coreMat);
      core.position.set(sx * 0.026, 0.014, 0.066);
      laserGlow.add(glow, core);
    }
    headAnchor.add(laserGlow);
    this.miloLaserEyeGlow = laserGlow;
  }

  /** Smooth Super Milo royal-blue tunic saddle & fluttering crimson cape (keeps bow-tie proud!) */
  private buildSmoothSuperdogBody(bodyAnchor: THREE.Group): void {
    const superBlueMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.28,
      roughness: 0.36,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
    const superRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.3,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    const superGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.56,
      roughness: 0.2,
      metalness: 0.8,
    });

    const bodyG = new THREE.Group();
    bodyG.name = 'GlbMilo_SuperdogBody';
    bodyG.position.set(0, -0.026, -0.072);
    bodyG.visible = false;

    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.065, 0.175, 20, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
      superBlueMat
    );
    tunic.rotation.x = -Math.PI / 2;
    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(0.066, 0.0055, 8, 24, Math.PI * 1.3),
      superGoldMat
    );
    belt.rotation.z = -Math.PI * 0.15;
    const medallion = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), superGoldMat);
    medallion.scale.set(1.1, 1.0, 0.32);
    medallion.position.set(0, 0.068, 0.062);
    bodyG.add(tunic, belt, medallion);

    const capePivot = new THREE.Group();
    capePivot.name = 'GlbMilo_SuperdogCapePivot';
    capePivot.position.set(0, 0.066, 0.056);
    const capeGeo = new THREE.PlaneGeometry(0.155, 0.26, 12, 14);
    const cPos = capeGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const px = cPos.getX(i);
      const py = cPos.getY(i);
      const t = (py + 0.13) / 0.26;
      cPos.setX(i, px * (0.72 + t * 0.42));
      cPos.setZ(i, -(px * px) * 4.2 - t * t * 0.025);
    }
    capeGeo.computeVertexNormals();
    const cape = new THREE.Mesh(capeGeo, superRedMat);
    cape.rotation.x = -Math.PI / 2;
    cape.position.set(0, 0.004, -0.13);
    const trim = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.084, -0.044, -0.256),
          new THREE.Vector3(0, -0.022, -0.26),
          new THREE.Vector3(0.084, -0.044, -0.256),
        ]),
        14,
        0.0042,
        8,
        false
      ),
      superGoldMat
    );
    capePivot.add(cape, trim);
    bodyG.add(capePivot);

    bodyAnchor.add(bodyG);
    this.superdogBodyGroup = bodyG;
    this.superdogCapePivot = capePivot;
  }

  private isCurrentlyUpsideDown = false;

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /** Returns the live skinned skeleton root for the Admin Rig & Action Inspector's SkeletonHelper. */
  getSkeletonRoot(): THREE.Object3D {
    return this.modelRoot;
  }

  /** Live telemetry snapshot for the Admin Rig & Action Inspector. */
  getDebugInfo(): {
    activeClip: string;
    clipTime: number;
    clipDuration: number;
    actionBlend: number;
    meshCount: number;
    triangleCount: number;
  } {
    if (this.cachedMeshCount === 0) {
      this.modelRoot.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          this.cachedMeshCount++;
          const geom = obj.geometry;
          if (geom) {
            this.cachedTriCount += geom.index
              ? Math.round(geom.index.count / 3)
              : geom.attributes.position
                ? Math.round(geom.attributes.position.count / 3)
                : 0;
          }
        }
      });
    }
    const act = this.clipActions.get(this.activeClipKey);
    return {
      activeClip: this.activeClipKey,
      clipTime: act ? act.time : 0,
      clipDuration: act ? act.getClip().duration : 0,
      actionBlend: 1,
      meshCount: this.cachedMeshCount,
      triangleCount: this.cachedTriCount,
    };
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.bones.head) {
      this.headTopSocket.updateWorldMatrix(true, false);
      this.headTopSocket.getWorldPosition(out);
      if (this.isCurrentlyUpsideDown) {
        this.root.updateWorldMatrix(true, false);
        const rootY = this.root.getWorldPosition(_tmpHeadLocal).y;
        out.y = Math.max(out.y, rootY + 0.32);
      }
      return out;
    }
    this.root.updateWorldMatrix(true, false);
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 0.65, 0));
  }

  getMuzzleWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.bones.head) {
      this.muzzleSocket.updateWorldMatrix(true, false);
      return this.muzzleSocket.getWorldPosition(out);
    }
    this.root.updateWorldMatrix(true, false);
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 0.22, 0.22));
  }

  getLaserEyeWorldPositions(): [THREE.Vector3, THREE.Vector3] | null {
    if (!this.miloEyeSocketL || !this.miloEyeSocketR) return null;
    this.miloEyeSocketL.updateWorldMatrix(true, false);
    this.miloEyeSocketR.updateWorldMatrix(true, false);
    return [
      this.miloEyeSocketL.getWorldPosition(new THREE.Vector3()),
      this.miloEyeSocketR.getWorldPosition(new THREE.Vector3()),
    ];
  }

  private addBoneCharDelta(
    boneName: StandardQuadrupedBoneName,
    rx: number,
    ry: number,
    rz: number
  ): void {
    const bone = this.bones[boneName];
    if (!bone) return;
    computeAncestorLocalQuat(bone.parent, this.root, _tmpParentQuat);
    const curCharQ = _tmpQuat.copy(_tmpParentQuat).multiply(bone.quaternion);
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpDeltaQuat.setFromEuler(_tmpEuler);
    curCharQ.premultiply(_tmpDeltaQuat);
    bone.quaternion.copy(_tmpParentQuat.invert().multiply(curCharQ));
  }

  private switchClip(
    target: 'idle' | 'idle1' | 'idle2' | 'walk' | 'run' | 'play' | 'sleep' | 'eat' | 'sit',
    fadeDuration = 0.24
  ): boolean {
    const resolvedKey = this.clipActions.has(target) ? target : 'idle';
    if (resolvedKey === this.activeClipKey) return false;
    const next = this.clipActions.get(resolvedKey);
    const prev = this.clipActions.get(this.activeClipKey);
    if (!next) return false;

    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prev && prev !== next) {
      if (fadeDuration <= 0) {
        prev.stop();
      } else {
        prev.crossFadeTo(next, fadeDuration, false);
      }
    }
    this.activeClipKey = resolvedKey;
    return true;
  }

  update(p: QuadrupedUpdateState): void {
    const isMoving =
      (p.state === 'walking' || p.state === 'climbing_up' || p.state === 'climbing_down') &&
      p.speed > 0.05;

    // 1. Choose & advance the best embedded Meshy cat/dog quadruped animation clip!
    let targetClip: 'idle' | 'idle1' | 'idle2' | 'walk' | 'run' | 'play' | 'sleep' | 'eat' | 'sit' =
      'idle';
    if (p.state === 'napping' && p.scenePose === 'none') {
      targetClip = this.clipActions.has('sleep') ? 'sleep' : 'idle';
    } else if (isMoving || p.scenePose === 'speed_run') {
      const wantRun = p.playBoost || p.speed > 1.65 || p.scenePose === 'speed_run';
      targetClip = wantRun && this.clipActions.has('run') ? 'run' : 'walk';
    } else if (p.scenePose === 'super_fly') {
      targetClip = this.clipActions.has('run') ? 'run' : 'idle';
    } else if (
      p.state === 'sitting' &&
      p.scenePose === 'none' &&
      (p.catAction === 'none' || p.catAction === 'watch_washer') &&
      this.clipActions.has('sit')
    ) {
      targetClip = 'sit';
    } else if (p.clip === 'eat') {
      targetClip = this.clipActions.has('eat')
        ? 'eat'
        : this.clipActions.has('idle2')
          ? 'idle2'
          : 'idle';
    } else if (
      p.clip === 'talk' ||
      p.catAction === 'mirror_admire' ||
      p.miloAction === 'happy_prance'
    ) {
      targetClip = this.clipActions.has('play') ? 'play' : 'idle';
    } else if (p.catAction !== 'none' || p.miloAction !== 'none' || p.state === 'standing_use') {
      // Pin neutral standing idle during bespoke procedural actions so idle1/idle2 variants never fight our bones.
      targetClip = 'idle';
    } else {
      // Gently vary between idle variants when relaxing so every pet feels genuinely alive!
      this.idleVariantTimer += p.dt;
      if (this.idleVariantTimer > 8.0) {
        this.idleVariantTimer = 0;
        const variants: Array<'idle' | 'idle1' | 'idle2'> = ['idle', 'idle1', 'idle2'].filter(
          (k) => this.clipActions.has(k as 'idle' | 'idle1' | 'idle2')
        ) as Array<'idle' | 'idle1' | 'idle2'>;
        if (variants.length > 1) {
          const nextIdx = (variants.indexOf(this.currentIdleVariant) + 1) % variants.length;
          this.currentIdleVariant = variants[nextIdx];
        }
      }
      targetClip = this.currentIdleVariant;
    }

    const snap = Boolean(p.instantSnap);
    const clipChanged = this.switchClip(
      targetClip,
      snap || p.scenePose === 'speed_run' ? 0.0 : 0.24
    );

    const activeAction = this.clipActions.get(this.activeClipKey);
    if (activeAction) {
      if (targetClip === 'walk') {
        activeAction.timeScale = THREE.MathUtils.clamp(p.speed * 1.15, 0.65, 2.35);
      } else if (targetClip === 'run') {
        activeAction.timeScale =
          p.scenePose === 'super_fly' ? 0.35 : THREE.MathUtils.clamp(p.speed * 0.72, 0.85, 2.2);
      } else {
        activeAction.timeScale = 1.0;
      }
    }

    this.mixer.update(snap && clipChanged ? Math.max(p.dt, 0.016) : p.dt);

    // 2. Smooth body pitch/height adjustments for sitting, napping, leaps, pet actions & Set Scenes!
    let extraY = 0;
    let extraPitch = 0;
    let extraRoll = 0;
    let rootLiftY = 0;
    let upsideDown = false;

    if (
      p.state === 'sitting' &&
      p.scenePose === 'none' &&
      (p.catAction === 'none' || p.catAction === 'watch_washer') &&
      targetClip !== 'sit'
    ) {
      extraY = -0.045;
      extraPitch = -0.18;
    } else if (p.state === 'napping' && p.scenePose === 'none') {
      if (targetClip === 'sleep' && this.characterId !== 'milo') {
        extraY = -0.025;
      } else {
        // Procedural cozy curled/resting nap pose (Milo's embedded `dog_sleep` clip stays standing on all 4 legs!):
        const breathe = Math.sin(p.elapsed * 1.45) * 0.012;
        extraY = -0.135 + breathe * 0.4;
        extraPitch = 0.04;
        this.addBoneCharDelta('spine', 0.04 + breathe, 0.1, 0);
        this.addBoneCharDelta('neck', 0.34, 0.14, 0);
        this.addBoneCharDelta('head', 0.24 + breathe * 0.8, 0.18, 0.14);
        this.addBoneCharDelta('frontLegL', -1.24, 0, 0.2);
        this.addBoneCharDelta('frontLegR', -1.24, 0, -0.2);
        this.addBoneCharDelta('rearLegL', 0.92, 0, 0.24);
        this.addBoneCharDelta('rearLegR', 0.92, 0, -0.24);
        this.addBoneCharDelta('tailBase', -0.78, 0.35, 0);
      }
    }

    if (p.leapProgress >= 0 && p.scenePose === 'none') {
      extraPitch += -Math.cos(p.leapProgress * Math.PI) * 0.28;
    }

    if (p.scenePose === 'none') {
      const ct = p.catActionElapsed;
      const mt = p.miloActionElapsed;
      if (p.miloAction === 'teddy_hump') {
        const pulse = Math.sin(mt * 21.0);
        extraY += Math.abs(pulse) * 0.04;
        extraPitch = -0.45 + pulse * 0.18;
        extraRoll = Math.cos(mt * 10.5) * 0.08;
      } else if (p.miloAction === 'happy_prance') {
        const hop = Math.abs(Math.sin(mt * 11.5));
        extraY += hop * 0.075;
        extraPitch = -0.1 + Math.sin(mt * 11.5) * 0.07;
        extraRoll = Math.sin(mt * 6) * 0.08;
      } else if (
        p.miloAction === 'belly_roll' ||
        p.miloAction === 'belly_roll_bliss' ||
        p.catAction === 'belly_roll' ||
        p.catAction === 'belly_roll_bliss'
      ) {
        const t = this.characterId === 'milo' ? mt : ct;
        const bliss = p.miloAction === 'belly_roll_bliss' || p.catAction === 'belly_roll_bliss';
        const rock = Math.sin(t * (bliss ? 9.0 : 3.8)) * (bliss ? 0.22 : 0.14);
        upsideDown = true;
        // Lift pivot cleanly by torso height so rolled back rests flush ON y = 0 & belly/paws face UP!
        rootLiftY = this.characterId === 'milo' ? 0.34 : 0.37;
        extraRoll = Math.PI + rock;
        this.addBoneCharDelta('head', 0.3, Math.sin(t * 3.0) * 0.16, 0);
        this.addBoneCharDelta('frontLegL', -0.48 + Math.sin(t * 6.5) * 0.16, 0, 0.22);
        this.addBoneCharDelta('frontLegR', -0.48 - Math.sin(t * 6.5) * 0.16, 0, -0.22);
        const kick = bliss ? Math.sin(t * 20.0) * 0.45 : Math.sin(t * 4.0) * 0.12;
        this.addBoneCharDelta('rearLegL', 0.32 + kick, 0, 0.18);
        this.addBoneCharDelta('rearLegR', 0.32 - kick * 0.5, 0, -0.18);
      } else if (p.miloAction === 'tug_dragged_upside_down') {
        upsideDown = true;
        rootLiftY = 0.34;
        extraRoll = Math.PI + Math.sin(mt * 11.0) * 0.16;
        extraPitch = 0.04;
        this.addBoneCharDelta('head', 0.28, Math.sin(mt * 8.0) * 0.18, 0);
        this.addBoneCharDelta('frontLegL', -0.55 + Math.sin(mt * 14.0) * 0.28, 0, 0.22);
        this.addBoneCharDelta('frontLegR', -0.55 - Math.sin(mt * 14.0) * 0.28, 0, -0.22);
        this.addBoneCharDelta('rearLegL', 0.45 + Math.cos(mt * 14.0) * 0.22, 0, 0.18);
        this.addBoneCharDelta('rearLegR', 0.45 - Math.cos(mt * 14.0) * 0.22, 0, -0.18);
      } else if (p.miloAction === 'affection_nuzzle' || p.catAction === 'affection_nuzzle') {
        const t = this.characterId === 'milo' ? mt : ct;
        const nuz = Math.sin(t * 6.8);
        extraY = -0.04;
        extraPitch = 0.18;
        this.addBoneCharDelta('neck', 0.22, nuz * 0.16, 0);
        this.addBoneCharDelta('head', 0.26 + Math.abs(nuz) * 0.1, nuz * 0.22, 0);
      } else if (p.miloAction === 'tug_pull' || p.catAction === 'tug_pull') {
        const t = this.characterId === 'milo' ? mt : ct;
        const yank = Math.sin(t * 15.5);
        extraY = -0.045;
        extraPitch = -0.16;
        extraRoll = yank * 0.09;
        this.addBoneCharDelta('head', 0.12, yank * 0.26, yank * 0.12);
        this.addBoneCharDelta('frontLegL', -0.35, 0, 0.1);
        this.addBoneCharDelta('frontLegR', -0.35, 0, -0.1);
      } else if (p.miloAction === 'sulk') {
        extraY = -0.065;
        extraPitch = 0.12;
        this.addBoneCharDelta('neck', 0.28, 0, 0);
        this.addBoneCharDelta('head', 0.34, Math.sin(mt * 1.4) * 0.08, 0.1);
      } else if (p.miloAction === 'feather_tease') {
        // V2.58 Milo holding the Cat Feather Stick in his mouth:
        // First measure Milo's live sculpted/idle snout yaw (`head -> jaw_04`) in character-root space and
        // counter-rotate neck/head cleanly to face DEAD-ON toward the cat (0°), then wave left <-> right!
        const { cycleT, teaseSweep, baitAmt, whipAwayAmt } = evaluateFeatherPlayCycle(mt);
        const hopU = cycleT >= 2.2 && cycleT < 2.75 ? (cycleT - 2.2) / 0.55 : 0;
        const hopArc = hopU > 0 ? Math.sin(hopU * Math.PI) : 0;

        let corrYaw = 0;
        if (this.bones.head && this.miloJawTipBone) {
          this.root.updateMatrixWorld(true);
          this.bones.head.getWorldPosition(_tmpSnoutHeadPos);
          this.miloJawTipBone.getWorldPosition(_tmpSnoutJawPos);
          this.root.worldToLocal(_tmpSnoutHeadPos);
          this.root.worldToLocal(_tmpSnoutJawPos);
          _tmpSnoutDir.subVectors(_tmpSnoutJawPos, _tmpSnoutHeadPos);
          _tmpSnoutDir.y = 0;
          if (_tmpSnoutDir.lengthSq() > 1e-6) {
            const liveSnoutYaw = Math.atan2(_tmpSnoutDir.x, _tmpSnoutDir.z);
            corrYaw = Math.atan2(Math.sin(-liveSnoutYaw), Math.cos(-liveSnoutYaw));
          }
        }

        extraY = hopArc * 0.068;
        extraPitch = -hopArc * 0.09;
        extraRoll = teaseSweep * 0.045 * (1 - whipAwayAmt) - whipAwayAmt * 0.07;

        const targetWaveYaw = teaseSweep * 0.44 * (1 - whipAwayAmt * 0.35) + whipAwayAmt * 0.36;
        // Playful low bow on bait, springy lift on last-second yank!
        this.addBoneCharDelta('spine', 0.12 * baitAmt - 0.08 * whipAwayAmt, teaseSweep * 0.06, 0);
        this.addBoneCharDelta(
          'neck',
          -0.04 + 0.14 * baitAmt - 0.28 * whipAwayAmt,
          corrYaw * 0.38 + targetWaveYaw * 0.38,
          0
        );
        this.addBoneCharDelta(
          'head',
          -0.06 + 0.08 * baitAmt - 0.38 * whipAwayAmt,
          corrYaw * 0.62 + targetWaveYaw * 0.62,
          teaseSweep * 0.1 - whipAwayAmt * 0.14
        );
        if (hopArc > 0.04) {
          this.addBoneCharDelta('frontLegL', -0.4 * hopArc, 0, 0.1 * hopArc);
          this.addBoneCharDelta('frontLegR', -0.4 * hopArc, 0, -0.1 * hopArc);
        }
        // Super-happy rapid Chihuahua tail wag throughout!
        this.addBoneCharDelta('tailBase', -0.34, Math.sin(mt * 19.0) * 0.44, 0);
        this.addBoneCharDelta('tailTip', -0.12, Math.sin(mt * 19.0 - 0.4) * 0.48, 0);
      } else if (p.miloAction === 'swat_recoil') {
        // V2.57 Instant startle pop (0..0.18s) -> hunched defensive flinch & Chihuahua tremor (0.18..0.76s) -> nervous scramble crouch!
        const rCycle = mt % 1.4;
        const tremor = Math.sin(mt * 44.0) * 0.036;
        if (rCycle < 0.18) {
          // Sharp zero-anticipation airborne startle hop + head jerk back!
          const pop = Math.sin((rCycle / 0.18) * Math.PI);
          extraY = pop * 0.082;
          extraPitch = -0.14 * pop;
          extraRoll = tremor;
          this.addBoneCharDelta('neck', -0.24 * pop, 0, 0);
          this.addBoneCharDelta('head', -0.28 * pop, Math.sin(mt * 28) * 0.2, tremor * 1.4);
          this.addBoneCharDelta('frontLegL', -0.58 * pop, 0, 0.14 * pop);
          this.addBoneCharDelta('frontLegR', -0.58 * pop, 0, -0.14 * pop);
        } else if (rCycle < 0.76) {
          // Hunched recoil flinch grounded cleanly on y = 0 with rapid darting Chihuahua glance & tucked tail!
          const flinch = Math.sin(((rCycle - 0.18) / 0.58) * Math.PI);
          extraY = -0.012 * flinch;
          extraPitch = 0.04 * flinch;
          extraRoll = tremor * 1.25;
          this.addBoneCharDelta('spine', 0.22 * flinch, 0, 0);
          this.addBoneCharDelta('neck', 0.28, Math.sin(mt * 15) * 0.22, 0);
          this.addBoneCharDelta('head', 0.2, Math.sin(mt * 19) * 0.3, tremor * 1.6);
          this.addBoneCharDelta('frontLegL', -0.16 * flinch, 0, 0.08);
          this.addBoneCharDelta('frontLegR', -0.16 * flinch, 0, -0.08);
          this.addBoneCharDelta('tailBase', 0.68, 0, 0);
        } else {
          // Nervous low fidget ready to bolt to his blanket — paws lift cleanly rather than clipping floor!
          const pad = Math.sin(mt * 26.0);
          extraY = -0.014;
          extraPitch = 0.05;
          extraRoll = tremor;
          this.addBoneCharDelta('spine', 0.16, 0, 0);
          this.addBoneCharDelta('neck', 0.26, 0, 0);
          this.addBoneCharDelta('head', 0.14, Math.sin(mt * 12) * 0.22, 0);
          this.addBoneCharDelta('frontLegL', -0.24 - Math.max(0, pad) * 0.24, 0, 0.06);
          this.addBoneCharDelta('frontLegR', -0.24 - Math.max(0, -pad) * 0.24, 0, -0.06);
          this.addBoneCharDelta('tailBase', 0.72, 0, 0);
        }
      } else if (p.catAction === 'feather_pounce') {
        // V2.58 Authentic slow-motion feline feather-wand hunt cycle (locked to evaluateFeatherPlayCycle):
        // 0..1.45s low grounded stalk tracking moving feather -> 1.45..2.20s hip butt-wiggle w/ locked head ->
        // 2.20..2.85s ballistic hind-leg spring pounce swiping empty air -> 2.85..3.60s baffled landing recovery!
        const { cycleT, teaseSweep, baitAmt } = evaluateFeatherPlayCycle(ct);
        if (cycleT < 1.45) {
          // Low predator stalk with eyes/head tracking the swinging feather (negated because cat faces teaser!)
          extraY = -0.022;
          extraPitch = 0.03;
          this.addBoneCharDelta('spine', 0.16, -teaseSweep * 0.06, 0);
          this.addBoneCharDelta('neck', 0.1, -teaseSweep * 0.24, 0);
          this.addBoneCharDelta('head', -0.14, -teaseSweep * 0.42, -teaseSweep * 0.08);
          this.addBoneCharDelta('frontLegL', -0.14, 0, 0.05);
          this.addBoneCharDelta('frontLegR', -0.14, 0, -0.05);
          this.addBoneCharDelta('tailBase', 0.24, Math.sin(ct * 6.5) * 0.16, 0);
          this.addBoneCharDelta('tailTip', 0.12, Math.sin(ct * 8.5) * 0.38, 0);
        } else if (cycleT < 2.2) {
          // Iconic traction-testing hip butt-wiggle with gyro-stabilized laser-locked head!
          const wiggle = Math.sin(ct * 24.0) * baitAmt;
          extraY = -0.032 * baitAmt;
          extraPitch = 0.04 * baitAmt;
          extraRoll = wiggle * 0.14;
          this.addBoneCharDelta('spine', 0.22 * baitAmt, wiggle * 0.2, 0);
          this.addBoneCharDelta('neck', 0.14 * baitAmt, -wiggle * 0.08, 0);
          this.addBoneCharDelta('head', -0.22 * baitAmt, -wiggle * 0.12, -wiggle * 0.06);
          this.addBoneCharDelta('frontLegL', -0.22 * baitAmt, 0, 0.08);
          this.addBoneCharDelta('frontLegR', -0.22 * baitAmt, 0, -0.08);
          this.addBoneCharDelta('rearLegL', 0.28 * baitAmt + wiggle * 0.16, 0, 0.06);
          this.addBoneCharDelta('rearLegR', 0.28 * baitAmt - wiggle * 0.16, 0, -0.06);
          this.addBoneCharDelta('tailBase', 0.34, wiggle * 0.22, 0);
          this.addBoneCharDelta('tailTip', 0.18, Math.sin(ct * 26.0) * 0.34, 0);
        } else if (cycleT < 2.85) {
          // Explosive ballistic spring pounce (launches 0.04s after whip-away -> swipes empty air right under escaped feather!)
          const pounceU = Math.max(0, Math.min(1, (cycleT - 2.24) / 0.56));
          const arc = Math.sin(pounceU * Math.PI);
          const pawSwipe = Math.sin(ct * 26.0) * 0.18 * arc;
          extraY = arc * 0.215;
          extraPitch = -0.26 * Math.sin(pounceU * Math.PI * 1.12);
          this.addBoneCharDelta('spine', -0.18 * arc, 0, 0);
          this.addBoneCharDelta('neck', -0.14 * arc, 0, 0);
          this.addBoneCharDelta('head', -0.34 * arc, 0, 0);
          this.addBoneCharDelta('frontLegL', -1.22 * arc + pawSwipe, 0, 0.16 * arc);
          this.addBoneCharDelta('frontLegR', -1.16 * arc - pawSwipe, 0, -0.16 * arc);
          this.addBoneCharDelta('rearLegL', 0.66 * arc, 0, 0.06);
          this.addBoneCharDelta('rearLegR', 0.66 * arc, 0, -0.06);
          this.addBoneCharDelta('tailBase', 0.16 * arc, 0, 0);
        } else {
          // Grounded bewildered landing looking up & side-to-side ("Wait — where'd the birdie go?!")
          const u = (cycleT - 2.85) / 0.75;
          const lookUp = Math.sin((1 - u) * Math.PI * 0.5);
          extraY = 0;
          extraPitch = 0;
          this.addBoneCharDelta('neck', -0.14 * lookUp, Math.sin(u * Math.PI * 2) * 0.12, 0);
          this.addBoneCharDelta('head', -0.3 * lookUp, Math.sin(u * Math.PI * 2) * 0.24, 0.08 * lookUp);
          this.addBoneCharDelta('tailBase', -0.15, Math.sin(u * Math.PI * 1.5) * 0.28, 0);
        }
      } else if (p.catAction === 'feather_disdain') {
        // V2.58 Queen Rani refusing Milo's feather play with icy royal disdain:
        // All 4 paws grounded cleanly (zero root pitch tilt!) -> unimpressed sniff -> slow chin-up 65° head turn away + single annoyed tail flick!
        const dCycle = ct % 3.2;
        const smooth = (u: number) => {
          const c = Math.max(0, Math.min(1, u));
          return c * c * (3 - 2 * c);
        };
        extraY = 0;
        extraPitch = 0;
        if (dCycle < 0.95) {
          // Brief unimpressed sniff at Milo's waving wand
          const sniff = Math.sin((dCycle / 0.95) * Math.PI);
          this.addBoneCharDelta('neck', 0.15 * sniff, 0, 0);
          this.addBoneCharDelta('head', 0.2 * sniff, Math.sin(ct * 8.0) * 0.05 * sniff, 0);
          this.addBoneCharDelta('tailBase', -0.16, 0, 0);
        } else if (dCycle < 1.8) {
          // Slow dramatic chin-up + 65° cold-shoulder turn away (keep spine pitch gentle so all 4 paws stay flush on y = 0!)
          const turn = smooth((dCycle - 0.95) / 0.85);
          this.addBoneCharDelta('spine', -0.025 * turn, 0.12 * turn, 0);
          this.addBoneCharDelta('neck', -0.24 * turn, 0.38 * turn, 0);
          this.addBoneCharDelta('head', -0.32 * turn, 0.78 * turn, -0.14 * turn);
          this.addBoneCharDelta('tailBase', -0.22, 0, 0);
        } else {
          // Aloof nose-in-the-air hold + single slow aristocratic annoyed tail-tip flick!
          const flick =
            dCycle >= 1.9 && dCycle <= 2.48
              ? Math.sin(((dCycle - 1.9) / 0.58) * Math.PI)
              : 0;
          this.addBoneCharDelta('spine', -0.025, 0.12, 0);
          this.addBoneCharDelta('neck', -0.24, 0.38, 0);
          this.addBoneCharDelta('head', -0.32, 0.78, -0.14);
          this.addBoneCharDelta('tailBase', -0.22, flick * 0.24, 0);
          this.addBoneCharDelta('tailTip', 0.08, flick * 0.68, 0);
        }
      } else if (p.catAction === 'watch_washer') {
        // V2.62 Raja / Billie hypnotized sitting in front of the Kitchen washing machine porthole!
        const spinTrack = ct * 4.4;
        const glassTap =
          ct % 3.6 > 2.9 ? Math.sin(((ct % 3.6) - 2.9) / 0.7 * Math.PI) : 0;
        extraY = -0.012;
        this.addBoneCharDelta('neck', -0.06 + Math.sin(spinTrack) * 0.1, Math.cos(spinTrack) * 0.16, 0);
        this.addBoneCharDelta(
          'head',
          -0.08 + Math.sin(spinTrack) * 0.15,
          Math.cos(spinTrack) * 0.28,
          Math.sin(spinTrack * 0.5) * 0.22
        );
        if (glassTap > 0.02) {
          this.addBoneCharDelta('frontLegL', -0.58 * glassTap, 0, 0.08 * glassTap);
        }
        this.addBoneCharDelta('tailBase', -0.12, Math.sin(ct * 3.1) * 0.22, 0);
        this.addBoneCharDelta('tailTip', 0.06, Math.sin(ct * 4.2) * 0.36, 0);
      } else if (p.catAction === 'scold_swat') {
        // V2.57 Queen Rani telling off & swatting Milo (feline slow-motion swat biomechanics):
        // Keep planted paws firmly grounded (small root pitch <= 0.07) and drive coil/whip through spine, head & creamy left paw!
        const sCycle = ct % 2.0;
        const tailWhip = Math.sin(ct * 16.0) * 0.44;
        this.addBoneCharDelta('tailBase', -0.25, tailWhip, 0);
        this.addBoneCharDelta('tailTip', 0.15, tailWhip * 1.2, 0);

        if (sCycle < 0.65) {
          const coil = Math.min(1, sCycle / 0.48);
          extraY = -0.006 * coil;
          extraPitch = -0.06 * coil;
          this.addBoneCharDelta('spine', -0.18 * coil, 0, 0);
          this.addBoneCharDelta('neck', 0.16 * coil, Math.sin(ct * 8) * 0.1, 0);
          this.addBoneCharDelta('head', 0.24 * coil, Math.sin(ct * 9) * 0.14, 0.08 * coil);
          // Cock creamy front-left paw tightly back against chest ready to strike!
          this.addBoneCharDelta('frontLegL', -0.88 * coil, 0, 0.24 * coil);
        } else if (sCycle < 1.28) {
          // Two whip-fast lateral swats (BAP! BAP!) with rapid feline recoil!
          const inSwat1 = sCycle < 0.94;
          const u = inSwat1 ? (sCycle - 0.65) / 0.29 : (sCycle - 0.94) / 0.34;
          const strike = u < 0.35 ? Math.sin((u / 0.35) * (Math.PI * 0.5)) : Math.cos(((u - 0.35) / 0.65) * (Math.PI * 0.5));
          extraY = -0.006 + strike * 0.008;
          extraPitch = -0.06 + strike * 0.11;
          extraRoll = -strike * 0.09;
          this.addBoneCharDelta('spine', -0.14 + strike * 0.2, -strike * 0.2, 0);
          this.addBoneCharDelta('neck', 0.18, -strike * 0.16, 0);
          this.addBoneCharDelta('head', 0.24, -strike * 0.2, 0.06);
          // Whip creamy front-left paw sharply forward & across!
          this.addBoneCharDelta('frontLegL', -0.84 - strike * 0.68, strike * 0.26, -strike * 0.48);
        } else {
          // Indignant puffed-up royal boundary hold glaring after Milo!
          const settle = Math.min(1, (sCycle - 1.28) / 0.32);
          extraY = -0.004 * (1 - settle * 0.5);
          extraPitch = -0.04 * (1 - settle * 0.3);
          this.addBoneCharDelta('spine', -0.16 * (1 - settle * 0.2), 0, 0);
          this.addBoneCharDelta('head', 0.16, Math.sin(ct * 3.5) * 0.12, 0.06);
          this.addBoneCharDelta('frontLegL', -0.45 * (1 - settle), 0, 0);
        }
      } else if (p.catAction === 'protect_milo') {
        // V2.57 Raja standing protective sentinel beside Milo's blanket — ALL 4 paws grounded cleanly (zero root pitch tilt)!
        const pCycle = ct % 2.8;
        extraY = 0;
        extraPitch = 0;
        if (pCycle < 1.65) {
          // Protective sentinel stance: proud chest, vigilant scan toward Queen Rani!
          const scan = Math.sin(pCycle * 3.2);
          this.addBoneCharDelta('spine', -0.08, scan * 0.06, 0);
          this.addBoneCharDelta('neck', -0.14, scan * 0.2, 0);
          this.addBoneCharDelta('head', -0.1, scan * 0.28, 0);
          this.addBoneCharDelta('tailBase', -0.35, Math.sin(ct * 5.2) * 0.18, 0);
        } else {
          // Warm reassuring lean & gentle nuzzle-dip toward trembling Milo strictly through spine/neck/head!
          const u = (pCycle - 1.65) / 1.15;
          const dip = Math.sin(u * Math.PI);
          this.addBoneCharDelta('spine', 0.1 * dip, 0, 0);
          this.addBoneCharDelta('neck', 0.38 * dip, Math.sin(ct * 6.5) * 0.14 * dip, 0);
          this.addBoneCharDelta('head', 0.34 * dip, Math.sin(ct * 6.5) * 0.2 * dip, 0.08 * dip);
          this.addBoneCharDelta('tailBase', -0.2, Math.sin(ct * 4.5) * 0.14, 0);
        }
      } else if (p.catAction === 'warn_rani') {
        // V2.57 Officer/Big-Brother Billie squared-up stern warning facing Queen Rani — planted paws grounded (zero root pitch tilt)!
        const wCycle = ct % 2.2;
        extraY = 0;
        extraPitch = 0;
        this.addBoneCharDelta('spine', -0.09, 0, 0);
        this.addBoneCharDelta('tailBase', -0.18, Math.sin(ct * 4.5) * 0.24, 0);
        if (wCycle > 0.55 && wCycle < 1.1) {
          // Single firm authoritative warning paw-tap!
          const tap = Math.sin(((wCycle - 0.55) / 0.55) * Math.PI);
          this.addBoneCharDelta('frontLegR', -0.74 * tap, 0, 0.12 * tap);
          this.addBoneCharDelta('head', 0.16, Math.sin(ct * 8.0) * 0.14, 0);
        } else {
          // Slow disapproving side-to-side head shake ("Leave little Milo alone.")
          this.addBoneCharDelta('neck', 0.12, Math.sin(ct * 4.8) * 0.16, 0);
          this.addBoneCharDelta('head', 0.16, Math.sin(ct * 4.8) * 0.26, 0);
        }
      } else if (p.catAction === 'mirror_admire') {
        extraPitch = -0.22;
        this.addBoneCharDelta(
          'head',
          0.14 + Math.sin(ct * 2.1) * 0.06,
          Math.sin(ct * 1.8) * 0.24,
          Math.cos(ct * 1.8) * 0.14
        );
      } else if (p.catAction === 'mirror_pee') {
        extraPitch = 0.18;
        extraRoll = Math.sin(ct * 18) * 0.03;
        this.addBoneCharDelta('head', -0.16, Math.sin(ct * 3.5) * 0.2, 0);
      } else if (p.catAction === 'paw_swipe') {
        const swipe = Math.sin(Math.min(1, ct / 0.48) * Math.PI);
        extraPitch = 0.12 * swipe;
        this.addBoneCharDelta('frontLegL', -0.85 * swipe, 0, -0.16 * swipe);
        this.addBoneCharDelta('head', 0.22 * swipe, 0, 0);
      } else if (p.catAction === 'laser_crouch') {
        const wiggle = Math.sin(ct * 24.0);
        extraY = -0.055;
        extraPitch = 0.16;
        extraRoll = wiggle * 0.14;
        this.addBoneCharDelta('head', -0.22, -wiggle * 0.08, 0);
      } else if (p.clip === 'eat' && targetClip !== 'eat') {
        this.addBoneCharDelta('neck', 0.32, 0, 0);
        this.addBoneCharDelta('head', 0.34 + Math.sin(p.elapsed * 6.5) * 0.08, 0, 0);
      }
    } else if (p.scenePose === 'super_fly') {
      extraY = Math.sin(p.elapsed * 5.2) * 0.035;
      extraPitch = -0.14;
      this.addBoneCharDelta('frontLegL', -1.05, 0, 0);
      this.addBoneCharDelta('frontLegR', -1.05, 0, 0);
      this.addBoneCharDelta('rearLegL', 0.95, 0, 0);
      this.addBoneCharDelta('rearLegR', 0.95, 0, 0);
      this.addBoneCharDelta('head', -0.12, 0, 0);
    } else if (p.scenePose === 'extend_paw') {
      extraPitch = -0.14;
      this.addBoneCharDelta('frontLegL', -0.95 + Math.sin(p.elapsed * 3.8) * 0.06, 0, 0.06);
      this.addBoneCharDelta('head', 0.06, 0, Math.sin(p.elapsed * 2.2) * 0.04);
    } else if (p.scenePose === 'bipedal_touch') {
      extraY = 0.14;
      extraPitch = -0.95;
      this.addBoneCharDelta('head', 0.72, 0, Math.sin(p.elapsed * 2.8) * 0.05);
      this.addBoneCharDelta('frontLegL', -0.35 + Math.sin(p.elapsed * 7.2) * 0.14, 0, 0);
    } else if (p.scenePose === 'bow' || p.scenePose === 'bow_and_toss') {
      const bowWave = (1 - Math.cos(p.elapsed * 3.1)) * 0.5;
      extraPitch = 0.08 + bowWave * 0.32;
      extraY = -bowWave * 0.035;
      this.addBoneCharDelta('head', 0.12 + bowWave * 0.2, 0, 0);
    } else if (p.scenePose === 'kiss_paw') {
      const dip = 0.5 + 0.5 * Math.sin(p.elapsed * 5.2);
      extraPitch = 0.18 + dip * 0.1;
      this.addBoneCharDelta('head', 0.24 + dip * 0.12, 0, 0);
    } else if (p.scenePose === 'look_up') {
      extraPitch = -0.14;
      this.addBoneCharDelta('head', -0.46, Math.sin(p.elapsed * 2.8) * 0.1, 0);
    }

    // 2b. Natural post-nap wake-up stretch (auto-triggers when rising from `napping` -> awake!)
    const activePetActionNow = this.characterId === 'milo' ? p.miloAction : p.catAction;
    if (p.state === 'napping' || p.scenePose !== 'none' || activePetActionNow !== 'none') {
      if (p.state === 'napping') this.wasNapping = true;
      this.wakeStretchElapsed = -1;
    } else {
      if (this.wasNapping) {
        this.wasNapping = false;
        if (!isMoving) {
          this.wakeStretchElapsed = 0;
        }
      }
      if (this.wakeStretchElapsed >= 0) {
        this.wakeStretchElapsed += p.dt;
        if (this.wakeStretchElapsed >= PET_WAKE_STRETCH_DURATION || isMoving) {
          this.wakeStretchElapsed = -1;
        } else {
          const st = evaluatePetWakeStretch(this.wakeStretchElapsed);
          if (st.active) {
            extraPitch += st.pitch;
            extraY += st.dropY;
            this.addBoneCharDelta('spine', st.spineArchX, 0, 0);
            this.addBoneCharDelta('neck', st.headLiftX * 0.65, 0, 0);
            this.addBoneCharDelta('head', st.headLiftX * 0.45, 0, 0);
            this.addBoneCharDelta('frontLegL', st.frontLegExtendX, 0, 0.08 * st.amount);
            this.addBoneCharDelta('frontLegR', st.frontLegExtendX, 0, -0.08 * st.amount);
            this.addBoneCharDelta('tailBase', st.tailLiftX, 0, 0);
            this.addBoneCharDelta('tailTip', st.tailLiftX * 0.6, 0, 0);
          }
        }
      }
    }

    this.isCurrentlyUpsideDown = upsideDown;
    this.eyesClosedState = p.state === 'napping' && p.scenePose === 'none';
    if (this.sleepingEyelidsGroup) {
      this.sleepingEyelidsGroup.visible = this.eyesClosedState;
    }
    this.modelPivot.position.y = this.basePivotY + extraY;
    this.modelPivot.position.z = this.basePivotZ;
    this.root.position.y = rootLiftY;
    this.root.rotation.x = extraPitch;
    this.root.rotation.z = extraRoll;

    // 3. Movement-driven Royal Tiara sparkle & shimmer!
    if (this.tiaraGoldMat && this.tiaraGemMat && this.tiaraSparkles.length > 0) {
      const smooth = snap ? 1 : 1 - Math.exp(-6.0 * p.dt);
      const targetAct = isMoving || p.isGreekGoddess ? 1 : 0;
      this.tiaraActivity += (targetAct - this.tiaraActivity) * smooth;

      let shimmerPeak = 0;
      if (this.tiaraActivity > 0.02) {
        this.tiaraPhase += p.dt * 2.1;
        for (let i = 0; i < this.tiaraSparkles.length; i++) {
          const sp = this.tiaraSparkles[i];
          const mat = sp.material as THREE.SpriteMaterial;
          const wave = Math.sin(this.tiaraPhase + i * ((Math.PI * 2) / 3));
          const env = wave > 0 ? Math.pow(wave, 2.2) * this.tiaraActivity : 0;
          if (env > shimmerPeak) shimmerPeak = env;
          if (env > 0.03) {
            sp.visible = true;
            const sz = 0.018 + env * 0.095;
            sp.scale.set(sz, sz, 1);
            mat.opacity = env * 0.94;
            mat.rotation = this.tiaraPhase * 0.6 + i;
          } else {
            sp.visible = false;
            mat.opacity = 0;
          }
        }
      } else {
        for (const sp of this.tiaraSparkles) {
          sp.visible = false;
          (sp.material as THREE.SpriteMaterial).opacity = 0;
        }
      }
      this.tiaraGoldMat.emissiveIntensity = 0.24 + this.tiaraActivity * 0.22 + shimmerPeak * 0.34;
      this.tiaraGemMat.emissiveIntensity = 0.34 + this.tiaraActivity * 0.28 + shimmerPeak * 0.62;
    }

    if (this.tiaraGroup) {
      this.tiaraGroup.rotation.z = p.isToastedCrisp ? 0.38 : 0;
    }

    // 4. Greek Goddess Silk Dress, Billowing Shawl & Spinning Sunburst Halo!
    if (this.goddessBodyGroup) this.goddessBodyGroup.visible = p.isGreekGoddess;
    if (this.goddessCrownGroup) this.goddessCrownGroup.visible = p.isGreekGoddess;
    if (this.goddessShawlPivot && p.isGreekGoddess) {
      this.goddessShawlPivot.rotation.x = Math.sin(p.elapsed * 3.8) * 0.09;
      this.goddessShawlPivot.rotation.z = Math.cos(p.elapsed * 2.6) * 0.06;
    }
    if (this.goddessHaloRing && p.isGreekGoddess) {
      this.goddessHaloRing.rotation.z = p.elapsed * 0.85;
      this.goddessHaloRing.scale.setScalar(1 + Math.sin(p.elapsed * 4.2) * 0.05);
    }

    // 5. Toasted Crisp Soot Tint + Rising Wispy Smoke Puffs (when Super Milo lasers Rani!)
    if (this.lastCrispState !== p.isToastedCrisp) {
      this.lastCrispState = p.isToastedCrisp;
      for (const entry of this.furMaterials) {
        if (p.isToastedCrisp) {
          entry.mat.color.setHex(0x282422);
          entry.mat.emissiveIntensity = 0.02;
        } else {
          entry.mat.color.copy(entry.baseColor);
          entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
        }
      }
    }
    if (this.crispSmokeGroup) {
      this.crispSmokeGroup.visible = p.isToastedCrisp;
      if (p.isToastedCrisp) {
        for (let i = 0; i < this.crispSmokePuffs.length; i++) {
          const puff = this.crispSmokePuffs[i];
          const phase = (p.elapsed * 0.72 + i * 0.2) % 1;
          puff.position.set(
            Math.sin(p.elapsed * 2.5 + i * 1.4) * 0.065,
            0.08 + phase * 0.42,
            -0.06 + (i % 2 === 0 ? 0.08 : -0.06) + Math.cos(p.elapsed * 2.1 + i) * 0.035
          );
          puff.scale.setScalar(0.45 + phase * 1.15);
          (puff.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.54;
        }
      }
    }

    // 6. Floating Celestial Angel Halos (Raja & Billie) + Spinning Red/Blue Police Halo (Billie)!
    if (this.haloGroup && this.haloMat && this.haloAuraMesh && this.haloAuraMat) {
      // Track live head bone XZ/Y in adapter-root local space so halo hovers magically level even when looking up or sniffing!
      let anchorX = 0;
      let anchorY = 0.36;
      let anchorZ = 0.16;
      if (this.bones.head) {
        // Walk ONLY head's 4-6 ancestors to adapter root (zero full-skeleton updateMatrixWorld + zero Vector3 alloc!)
        _tmpHeadLocal.set(0, 0, 0);
        let cur: THREE.Object3D | null = this.bones.head;
        while (cur && cur !== this.root) {
          _tmpHeadLocal.multiply(cur.scale).applyQuaternion(cur.quaternion).add(cur.position);
          cur = cur.parent;
        }
        anchorX = _tmpHeadLocal.x;
        anchorY = _tmpHeadLocal.y;
        anchorZ = _tmpHeadLocal.z - 0.01;
      }

      const policeActive =
        this.characterId === 'billie' && Boolean(p.isSecurityMode) && this.policeHaloGroup !== null;
      if (this.policeHaloGroup) this.policeHaloGroup.visible = policeActive;
      if (this.haloNormalRing) this.haloNormalRing.visible = !policeActive;
      this.haloAuraMesh.visible = !policeActive;

      if (policeActive) {
        const fastSmooth = snap ? 1 : 1 - Math.exp(-14.0 * p.dt);
        this.haloGlowAmount += (1.8 - this.haloGlowAmount) * fastSmooth;
        this.haloSpinRate += (22.0 - this.haloSpinRate) * fastSmooth;
        this.haloSpinAngle += this.haloSpinRate * p.dt;

        this.haloGroup.position.set(
          anchorX,
          anchorY + this.haloBaseY + 0.018 + Math.sin(p.elapsed * 16.0) * 0.01,
          anchorZ
        );
        this.haloGroup.rotation.set(
          Math.sin(p.elapsed * 12.0) * 0.09,
          this.haloSpinAngle,
          Math.cos(p.elapsed * 12.0) * 0.09
        );

        const strobe = Math.sin(p.elapsed * 22.0) >= 0;
        if (this.policeBlueMat && this.policeRedMat) {
          this.policeBlueMat.emissiveIntensity = strobe ? 3.8 : 0.85;
          this.policeRedMat.emissiveIntensity = strobe ? 0.85 : 3.8;
        }
        if (this.policeBlueAuraMat && this.policeRedAuraMat) {
          this.policeBlueAuraMat.opacity = strobe ? 0.65 : 0.16;
          this.policeRedAuraMat.opacity = strobe ? 0.16 : 0.65;
        }
        if (this.haloGlintSprite) this.haloGlintSprite.visible = false;
      } else {
        const smooth = snap ? 1 : 1 - Math.exp(-5.5 * p.dt);
        const wantActive = isMoving || p.playBoost || p.isSpeedster || p.isCommander ? 1 : 0;
        this.haloGlowAmount += (wantActive - this.haloGlowAmount) * smooth;
        const targetSpin = wantActive ? (p.playBoost || p.isSpeedster ? 7.5 : 3.2) : 0.65;
        this.haloSpinRate += (targetSpin - this.haloSpinRate) * smooth;
        this.haloSpinAngle += this.haloSpinRate * p.dt;

        const haloY = upsideDown
          ? rootLiftY - 0.52 + Math.sin(p.elapsed * 2.6) * 0.008
          : anchorY + this.haloBaseY + Math.sin(p.elapsed * 2.6) * 0.009 + this.haloGlowAmount * 0.006;
        this.haloGroup.position.set(anchorX, haloY, anchorZ);
        // Same slim size when spinning/running — just gentle spin + light tilt matching realistic pet skins!
        const tilt = 0.03 + this.haloGlowAmount * 0.075;
        this.haloGroup.rotation.set(
          Math.sin(p.elapsed * 2.3) * tilt,
          this.haloSpinAngle,
          (upsideDown ? Math.PI : 0) + Math.cos(p.elapsed * 1.9) * tilt * 0.85
        );
        this.haloMat.emissiveIntensity = 0.34 + this.haloGlowAmount * 0.28;
        this.haloAuraMat.opacity = 0.07 + this.haloGlowAmount * 0.1;
        this.haloAuraMesh.scale.set(1, 1, 1);
        if (this.haloGlintSprite) {
          const showGlint = this.haloGlowAmount > 0.16;
          this.haloGlintSprite.visible = showGlint;
          if (showGlint) {
            const sz = 0.018 + this.haloGlowAmount * 0.032;
            this.haloGlintSprite.scale.set(sz, sz, 1);
            (this.haloGlintSprite.material as THREE.SpriteMaterial).opacity =
              this.haloGlowAmount * 0.45;
          }
        }
      }
    }

    // 7. Raja Speedster, Billie Commander, and Milo Superdog Set Scene Costumes + Milo Laser Eyes!
    if (this.speedsterBodyGroup) this.speedsterBodyGroup.visible = Boolean(p.isSpeedster);
    if (this.speedsterHeadGroup) this.speedsterHeadGroup.visible = Boolean(p.isSpeedster);

    if (this.commanderBodyGroup) this.commanderBodyGroup.visible = Boolean(p.isCommander);
    if (this.commanderHeadGroup) this.commanderHeadGroup.visible = Boolean(p.isCommander);
    if (this.commanderCapePivot && p.isCommander) {
      const flutter = isMoving ? 0.16 : 0.06;
      this.commanderCapePivot.rotation.x = flutter + Math.sin(p.elapsed * 8.5) * 0.08;
      this.commanderCapePivot.rotation.z = Math.cos(p.elapsed * 5.2) * 0.05;
    }
    if (this.commanderVisorMat && p.isCommander) {
      this.commanderVisorMat.opacity = 0.72 + Math.abs(Math.sin(p.elapsed * 6.5)) * 0.24;
    }

    if (this.superdogBodyGroup) this.superdogBodyGroup.visible = Boolean(p.isSuperdog);
    if (this.superdogHeadGroup) this.superdogHeadGroup.visible = Boolean(p.isSuperdog);
    if (this.superdogCapePivot && p.isSuperdog) {
      const flyBillow = p.scenePose === 'super_fly' ? 0.24 : isMoving ? 0.14 : 0.05;
      this.superdogCapePivot.rotation.x =
        flyBillow + Math.sin(p.elapsed * (p.scenePose === 'super_fly' ? 16 : 7.5)) * 0.09;
      this.superdogCapePivot.rotation.z = Math.cos(p.elapsed * 6.4) * 0.06;
    }
    if (this.miloLaserEyeGlow) {
      this.miloLaserEyeGlow.visible = Boolean(p.isLaserEyes);
    }

    // 7b. V2.59 Layered Micro-Idle & Room-Aware Peer Look-At for 3D GLB Pets
    const lookK = snap ? 1 : 1 - Math.exp(-6.5 * p.dt);
    const targetLook = p.lookAtYaw ?? 0;
    this.smoothLookAtYaw += (targetLook - this.smoothLookAtYaw) * lookK;
    const activePetAction = this.characterId === 'milo' ? p.miloAction : p.catAction;
    const quadIdle = evaluateQuadrupedLayeredIdle(
      p.elapsed,
      p.state,
      activePetAction,
      this.smoothLookAtYaw,
      p.scenePose,
      this.characterId === 'milo' ? 'dog' : 'cat'
    );
    if (quadIdle.enabled) {
      if (this.bones.spine) this.addBoneCharDelta('spine', quadIdle.breathePitch, 0, 0);
      if (this.bones.head) {
        this.addBoneCharDelta('head', 0, quadIdle.headYaw, quadIdle.headTiltZ);
      }
      if (this.bones.tailBase) {
        this.addBoneCharDelta('tailBase', quadIdle.tailCurlX * 0.5, quadIdle.tailWagY, 0);
      }
      if (this.bones.tailTip) {
        this.addBoneCharDelta('tailTip', quadIdle.tailCurlX, quadIdle.tailWagY * 0.65, 0);
      }
    }
    // Crisp intermittent ear twitches (direct ear bones on Milo; subtle ear-perk micro-tilt on cats during idle & naps!)
    if (Math.abs(quadIdle.earTwitchL) > 0.002 || Math.abs(quadIdle.earTwitchR) > 0.002) {
      if (this.bones.earL) {
        this.addBoneCharDelta('earL', -quadIdle.earTwitchL * 0.55, 0, quadIdle.earTwitchL);
      }
      if (this.bones.earR) {
        this.addBoneCharDelta('earR', -quadIdle.earTwitchR * 0.55, 0, -quadIdle.earTwitchR);
      }
      if (!this.bones.earL && !this.bones.earR) {
        const perkBone =
          (this.characterId === 'rani' || this.characterId === 'raja') && this.bones.neck
            ? 'neck'
            : 'head';
        const netTwitch = quadIdle.earTwitchL - quadIdle.earTwitchR;
        this.addBoneCharDelta(perkBone, -Math.abs(netTwitch) * 0.14, netTwitch * 0.18, netTwitch * 0.22);
      }
    }

    // 8. V2.58 Milo Mouth-Held Cat Feather Stick Toy + Live Articulated Gravity Whip-String Physics!
    if (this.miloHeldFeatherWand) {
      const featherVisible =
        p.carriedItem === 'feather_wand' || p.miloAction === 'feather_tease';
      this.miloHeldFeatherWand.visible = featherVisible;
      if (featherVisible) {
        const teasing = p.miloAction === 'feather_tease';
        if (teasing) {
          const { whipAwayAmt } = evaluateFeatherPlayCycle(p.miloActionElapsed);
          this.miloHeldFeatherWand.rotation.set(
            THREE.MathUtils.lerp(-0.2, -0.44, whipAwayAmt),
            0,
            0
          );
        } else {
          this.miloHeldFeatherWand.rotation.set(-0.2, 0, 0);
        }
        animateHeldCatFeatherWand(
          this.miloHeldFeatherWand,
          teasing ? p.miloActionElapsed : p.elapsed,
          teasing,
          'milo'
        );
      }
    }
  }
}
