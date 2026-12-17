import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AgentActivityState } from '../sim/CharacterAgent';
import type {
  CarriedPropKind,
  KandyRoutineAction,
  MjolnirMode,
  RigClipName,
  ScenePose,
} from './CharacterRig';
import { loadGltfShared } from './gltfAssetPool';
import {
  animateHeldCatFeatherWand,
  buildCoffeeMugMesh,
  buildHeldCatFeatherWandMesh,
  buildKettleMesh,
  evaluateFeatherPlayCycle,
} from './models/householdProps';
import { buildOpenBookMesh, type BookGenre } from './models/arcadeAndBookshelf';
import {
  buildBreadLoafMesh,
  buildBreakfastPlateMesh,
  buildCerealBowlMesh,
  buildCerealBoxMesh,
  buildCheeseBlockMesh,
  buildChickenVegTrayMesh,
  buildCleanDishMesh,
  buildDinnerPlateMesh,
  buildEatingForkMesh,
  buildEatingSpoonMesh,
  buildEggsAndSausagesMesh,
  buildFryingPanMesh,
  buildHamPackMesh,
  buildLunchSandwichPlateMesh,
  buildMilkJugMesh,
  buildSandwichHalfMesh,
} from './models/breakfastAndSinkProps';
import { buildMjolnirHandheldMesh } from './models/marvelCollectorFurniture';
import {
  buildMetaQuestControllerMesh,
  buildMetaQuestHeadsetMesh,
  buildSmartphoneMesh,
} from './models/gamingTechProps';

export type StandardHumanoidBoneName =
  | 'Hips'
  | 'Spine'
  | 'Spine1'
  | 'Spine2'
  | 'Neck'
  | 'Head'
  | 'LeftShoulder'
  | 'LeftArm'
  | 'LeftForeArm'
  | 'LeftHand'
  | 'RightShoulder'
  | 'RightArm'
  | 'RightForeArm'
  | 'RightHand'
  | 'LeftUpLeg'
  | 'LeftLeg'
  | 'LeftFoot'
  | 'RightUpLeg'
  | 'RightLeg'
  | 'RightFoot';

const STANDARD_BONE_NAMES: readonly StandardHumanoidBoneName[] = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
];

const STANDARD_BONE_LOOKUP = new Map<string, StandardHumanoidBoneName>(
  STANDARD_BONE_NAMES.map((name) => [name.toLowerCase(), name])
);

const BONE_ALIAS_LOOKUP: Record<string, StandardHumanoidBoneName> = {
  pelvis: 'Hips',
  root: 'Hips',
  hips: 'Hips',
  chest: 'Spine1',
  upperchest: 'Spine2',
  upper_chest: 'Spine2',
  leftupperarm: 'LeftArm',
  leftlowerarm: 'LeftForeArm',
  rightupperarm: 'RightArm',
  rightlowerarm: 'RightForeArm',
  leftthigh: 'LeftUpLeg',
  leftshin: 'LeftLeg',
  leftcalf: 'LeftLeg',
  rightthigh: 'RightUpLeg',
  rightshin: 'RightLeg',
  rightcalf: 'RightLeg',
};

/**
 * Strips common rig prefixes (`mixamorig:`, `mixamorig`, `Armature_`, `CC_Base_`, etc.)
 * and maps common aliases onto canonical Mixamo/ReadyPlayerMe PascalCase bone names.
 */
export function normalizeHumanoidBoneName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/^(?:mixamorig[:_]?|armature[_:.]?|wolf3d[_:.]?|cc_base[_:.]?|bip01[_ ]?)/i, '')
    .replace(/^[^a-zA-Z]+/, '');
  const lower = cleaned.toLowerCase();
  return STANDARD_BONE_LOOKUP.get(lower) ?? BONE_ALIAS_LOOKUP[lower] ?? cleaned;
}

/**
 * Sanitizes bone names containing Three.js `PropertyBinding` reserved characters
 * (notably Mixamo's `mixamorig:Hips` colon namespace in `kandy_thor.glb`) so
 * `AnimationMixer` tracks bind cleanly onto `modelRoot` without `No target node found`!
 */
export function sanitizeHumanoidSkeletonNames(
  root: THREE.Object3D,
  embeddedClips?: readonly THREE.AnimationClip[]
): void {
  const used = new Set<string>();
  const renamed = new Map<string, string>();
  root.traverse((obj) => {
    if (obj.name) used.add(obj.name);
  });
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone) || !obj.name) return;
    const safe = THREE.PropertyBinding.sanitizeNodeName(obj.name);
    if (safe && safe !== obj.name && !used.has(safe)) {
      renamed.set(obj.name, safe);
      used.add(safe);
      obj.name = safe;
    }
  });
  if (embeddedClips && renamed.size > 0) {
    for (const clip of embeddedClips) {
      for (const track of clip.tracks) {
        const dotIdx = track.name.indexOf('.');
        if (dotIdx <= 0) continue;
        const nodePart = track.name.slice(0, dotIdx);
        const mapped = renamed.get(nodePart);
        if (mapped) {
          track.name = `${mapped}${track.name.slice(dotIdx)}`;
        }
      }
    }
  }
}

/**
 * Scans an Object3D hierarchy and returns a lookup map of standard humanoid bones.
 */
export function findStandardHumanoidBones(
  root: THREE.Object3D
): Partial<Record<StandardHumanoidBoneName, THREE.Bone>> {
  const found: Partial<Record<StandardHumanoidBoneName, THREE.Bone>> = {};
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const canonical = normalizeHumanoidBoneName(obj.name);
    if (STANDARD_BONE_LOOKUP.has(canonical.toLowerCase())) {
      const std = STANDARD_BONE_LOOKUP.get(canonical.toLowerCase())!;
      if (!found[std]) {
        found[std] = obj;
      }
    }
  });
  return found;
}

interface ExtendedRetargetClipOptions extends SkeletonUtils.RetargetClipOptions {
  localOffsets?: Record<string, THREE.Matrix4>;
  preserveBonePositions?: boolean;
}

export interface HumanoidUpdateState {
  dt: number;
  elapsed: number;
  state: AgentActivityState;
  clip: RigClipName;
  speed: number;
  playBoost: boolean;
  stepOverProgress: number;
  carriedItem: CarriedPropKind;
  kandyAction: KandyRoutineAction;
  kandyActionElapsed: number;
  isSmoking: boolean;
  smokePhase: number;
  smokeLiftAmt: number;
  smokeInhaling: boolean;
  isThorCostume: boolean;
  mjolnirMode: MjolnirMode;
  mjolnirRaiseBlend: number;
  scenePose: ScenePose;
  isStartled: boolean;
  isInAwe: boolean;
  trousersDown: boolean;
  /** Snap smoothed blends & clip transitions immediately (used for paused Replay scrubbing & Live resume). */
  instantSnap?: boolean;
}

function stdMat(color: number, roughness = 0.72, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/**
 * Calibrates imported Avaturn / ReadyPlayerMe / Mixamo PBR materials for BiddyBooSims'
 * stylized indoor dollhouse lighting: eliminates metallic darkening on skin/fabric,
 * softens harsh normal/AO shadows, and adds a gentle albedo-preserving bounce lift so
 * Kandy's face, beard, hair, and clothes stay clear and vibrant from every camera angle.
 */
export function polishHumanoidMaterial(
  meshName: string,
  mat: THREE.MeshStandardMaterial
): void {
  const key = `${meshName} ${mat.name}`.toLowerCase();

  // Keep transparent glass lenses crisp & untouched
  if (key.includes('glasses_1') || (mat.transparent && mat.opacity < 0.6)) {
    return;
  }

  // Dark eyeglass frames: keep crisp satin sheen without washing out
  if (key.includes('glasses')) {
    mat.metalness = 0.22;
    mat.roughness = 0.34;
    mat.needsUpdate = true;
    return;
  }

  // Skin / Head / Body: remove metallic darkening & add warm subsurface-like bounce lift
  if (key.includes('body') || key.includes('skin') || key.includes('head')) {
    mat.metalness = 0.0;
    mat.roughness = Math.min(mat.roughness, 0.72);
    if (mat.normalScale) {
      mat.normalScale.multiplyScalar(0.58);
    }
    if (mat.aoMap) {
      mat.aoMapIntensity = 0.4;
    }
    if (mat.map) {
      mat.emissiveMap = mat.map;
      mat.emissive.setHex(0xfff1e6);
      mat.emissiveIntensity = 0.24;
    } else {
      mat.color.offsetHSL(0, 0, 0.06);
    }
    mat.needsUpdate = true;
    return;
  }

  // Hair & Beard: lift crushed darks so sculpted strands stay clearly readable indoors
  if (key.includes('hair') || key.includes('beard')) {
    mat.metalness = 0.02;
    mat.roughness = 0.68;
    if (mat.normalScale) {
      mat.normalScale.multiplyScalar(0.7);
    }
    if (mat.map) {
      mat.emissiveMap = mat.map;
      mat.emissive.setHex(0xf1f5f9);
      mat.emissiveIntensity = 0.16;
    }
    mat.needsUpdate = true;
    return;
  }

  // Clothing / Hoodie / Jeans / Trainers: remove unintended high metalness & brighten AO shadows
  if (
    key.includes('look') ||
    key.includes('outfit') ||
    key.includes('shoe') ||
    key.includes('footwear')
  ) {
    mat.metalness = Math.min(mat.metalness, 0.08);
    mat.roughness = Math.min(mat.roughness, 0.82);
    if (mat.aoMap) {
      mat.aoMapIntensity = 0.45;
    }
    if (mat.normalScale) {
      mat.normalScale.multiplyScalar(0.75);
    }
    if (mat.map) {
      mat.emissiveMap = mat.map;
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 0.12;
    }
    mat.needsUpdate = true;
    return;
  }

  // Generic baked single-atlas Meshy character/armor material (e.g. sculpted 3D Thor Kandy)
  if (key.includes('material_0') || key.includes('baked')) {
    mat.metalness = Math.min(mat.metalness, 0.24);
    mat.roughness = Math.min(mat.roughness, 0.72);
    if (mat.normalScale) {
      mat.normalScale.multiplyScalar(0.65);
    }
    if (mat.map) {
      mat.emissiveMap = mat.map;
      mat.emissive.setHex(0xf4f8ff);
      mat.emissiveIntensity = 0.22;
    }
    mat.needsUpdate = true;
  }
}

export type HumanoidClipKey =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'sit_talk'
  | 'talk'
  | 'stand_drink'
  | 'sit_drink'
  | 'sleep'
  | 'bow'
  | 'cheer'
  | 'wave'
  | 'confused';

interface MorphMeshRef {
  mesh: THREE.Mesh;
  mouthOpenIdx: number;
  mouthSmileIdx: number;
  mouthSmileRightIdx: number;
}

const _tmpQuat = new THREE.Quaternion();
const _tmpParentQuat = new THREE.Quaternion();
const _tmpDeltaQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();

/**
 * Reusable humanoid GLB character adapter:
 * - Loads a standard rigged humanoid `.glb` (ReadyPlayerMe / Mixamo / Blender / Meshy)
 * - Retargets real motion-captured Mixamo clips (`idle`, `walk`, `run`) onto its skeleton
 *   with automatic A-pose ↔ T-pose offset alignment and dynamic hip-height scaling
 * - Drives smooth skeletal `sit`, `nap`, `climb`, facial blendshapes (`mouthOpen`, `mouthSmile`),
 *   additive upper-body routine poses, and real bone-mounted handheld props + Thor costume overlays!
 */
/**
 * Computes `node`'s orientation in `stopRoot` local space by walking ONLY its direct
 * ancestor chain (~4–7 quaternion multiplies) — mathematically identical to
 * `stopRoot.worldQuat^-1 * node.worldQuat` with ZERO full-skeleton `updateMatrixWorld(true)` traversal!
 */
export function computeAncestorLocalQuat(
  node: THREE.Object3D | null,
  stopRoot: THREE.Object3D,
  out = new THREE.Quaternion()
): THREE.Quaternion {
  out.identity();
  let cur = node;
  while (cur && cur !== stopRoot) {
    out.premultiply(cur.quaternion);
    cur = cur.parent;
  }
  return out;
}

export class HumanoidGlbAdapter {
  readonly root = new THREE.Group();

  private readonly modelRoot: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clipActions = new Map<HumanoidClipKey, THREE.AnimationAction>();
  private activeClipKey: HumanoidClipKey = 'idle';
  private readonly isFullCostumeModel: boolean;
  private readonly baseModelY: number;
  private sitYOffset = 0;

  private readonly bones: Partial<Record<StandardHumanoidBoneName, THREE.Bone>>;
  private readonly restLocalPos = new Map<THREE.Bone, THREE.Vector3>();
  private readonly restLocalQuat = new Map<THREE.Bone, THREE.Quaternion>();
  private readonly restCharQuat = new Map<StandardHumanoidBoneName, THREE.Quaternion>();
  private readonly hangingCharQuat = new Map<
    'LeftArm' | 'LeftForeArm' | 'RightArm' | 'RightForeArm',
    THREE.Quaternion
  >();
  private readonly restHipsCharPos = new THREE.Vector3(0, 1.0, 0);
  private readonly hipsParentScale: number = 1;
  private readonly morphRefs: MorphMeshRef[] = [];

  // Bone-attached sockets & props
  private readonly headTopSocket = new THREE.Object3D();
  private readonly mouthSocket = new THREE.Object3D();
  private readonly laserTipSocket = new THREE.Object3D();
  private mjolnirHeadSocket: THREE.Object3D | null = null;

  private smokingGroup: THREE.Group | null = null;
  private cigaretteEmberMat: THREE.MeshStandardMaterial | null = null;
  private smokePuffs: THREE.Mesh[] = [];
  private heldKettle: THREE.Group | null = null;
  private heldMug: THREE.Group | null = null;
  private mugSteamPuffs: THREE.Mesh[] = [];
  private heldSprayBottle: THREE.Group | null = null;
  private heldLaserPointer: THREE.Group | null = null;
  private heldToiletPaper: THREE.Group | null = null;
  private heldBooks: Partial<Record<BookGenre, THREE.Group>> = {};
  private heldKitchenProps: Partial<Record<string, THREE.Group>> = {};
  private heldLeftMilkJug: THREE.Group | null = null;
  private heldLeftCarryLunchPlateHam: THREE.Group | null = null;
  private heldLeftCarryLunchPlateCheese: THREE.Group | null = null;
  private heldLeftEatBowl: THREE.Group | null = null;
  private heldLeftEatPlate: THREE.Group | null = null;
  private heldLeftEatDinnerPlate: THREE.Group | null = null;
  private heldEatingSpoon: THREE.Group | null = null;
  private heldEatingFork: THREE.Group | null = null;
  private heldSandwichHam: THREE.Group | null = null;
  private heldSandwichCheese: THREE.Group | null = null;
  private heldSmartphone: THREE.Group | null = null;
  private wornVrHeadset: THREE.Group | null = null;
  private heldLeftVrHeadset: THREE.Group | null = null;
  private heldLeftVrCtrl: THREE.Group | null = null;
  private heldRightVrCtrl: THREE.Group | null = null;
  private heldFeatherWand: THREE.Group | null = null;
  private readonly cigRestQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0.35, -0.22, 0.2, 'XYZ')
  );
  private readonly cigDragQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(1.908, -0.293, 0.411, 'XYZ')
  );
  private mjolnirGroup: THREE.Group | null = null;
  private mjolnirAuraMat: THREE.MeshBasicMaterial | null = null;
  private thorTorsoGroup: THREE.Group | null = null;
  private thorCapePivot: THREE.Group | null = null;
  private thorHeadGroup: THREE.Group | null = null;
  private headwearMeshes: THREE.Object3D[] = [];
  private hasBuiltInGlasses = false;
  private readonly showDefaultGlasses: boolean;
  private glassesGroup: THREE.Group | null = null;

  // 3D Avaturn toilet trousers-down support (hides jeans below waist, shows modest boxers + bunched ankle cuffs!)
  private outfitSkinnedMesh: THREE.SkinnedMesh | null = null;
  private outfitFullIndex: THREE.BufferAttribute | null = null;
  private outfitHoodieOnlyIndex: THREE.BufferAttribute | null = null;
  private boxerShortsGroup: THREE.Group | null = null;
  private bunchedTrousersGroups: THREE.Group[] = [];
  private lastTrousersDown = false;

  private smoothMouthOpen = 0;
  private smoothMouthSmile = 0.14;
  private sitBlend = 0;
  private napBlend = 0;

  private constructor(
    modelRoot: THREE.Object3D,
    bones: Partial<Record<StandardHumanoidBoneName, THREE.Bone>>,
    retargetedClips: Partial<Record<HumanoidClipKey, THREE.AnimationClip>>,
    targetHeight = 1.80,
    extraScale = 1,
    yOffset = 0,
    isFullCostumeModel = false,
    showDefaultGlasses = true
  ) {
    this.root.name = isFullCostumeModel ? 'HumanoidGlbThorRoot' : 'HumanoidGlbAdapterRoot';
    this.modelRoot = modelRoot;
    this.bones = bones;
    this.isFullCostumeModel = isFullCostumeModel;
    this.showDefaultGlasses = showDefaultGlasses;

    // Normalize ground contact (minY = 0) & height (~1.80m matching classic Kandy!)
    this.modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.modelRoot);
    const rawHeight = Math.max(0.2, box.max.y - box.min.y);
    const normScale = (targetHeight / rawHeight) * extraScale;
    this.modelRoot.scale.multiplyScalar(normScale);
    this.baseModelY = -box.min.y * normScale + yOffset;
    this.modelRoot.position.y = this.baseModelY;
    this.root.add(this.modelRoot);
    this.root.updateMatrixWorld(true);

    // Enable shadows, prevent skinned frustum culling, collect morph targets & tune PBR materials
    this.modelRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        if (obj.name.toLowerCase().includes('headwear')) {
          this.headwearMeshes.push(obj);
        }
        if (obj.name.toLowerCase().includes('glasses')) {
          this.hasBuiltInGlasses = true;
        }
        if (
          !this.isFullCostumeModel &&
          obj instanceof THREE.SkinnedMesh &&
          obj.name.toLowerCase().includes('look') &&
          obj.geometry.index
        ) {
          this.prepareOutfitTrousersSplit(obj);
        }

        // Gently brighten & calibrate skin/hair/clothing PBR materials for dollhouse lighting
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            polishHumanoidMaterial(obj.name, m);
          }
        }

        // Collect facial blendshapes (supports ReadyPlayerMe `mouthOpen`/`mouthSmile` AND ARKit `jawOpen`/`mouthSmileLeft`/`mouthSmileRight`)
        const dict = obj.morphTargetDictionary;
        if (dict && obj.morphTargetInfluences) {
          const openIdx = dict['mouthOpen'] ?? dict['jawOpen'] ?? -1;
          const smileIdx = dict['mouthSmile'] ?? dict['mouthSmileLeft'] ?? -1;
          const smileRightIdx = dict['mouthSmileRight'] ?? -1;
          if (openIdx >= 0 || smileIdx >= 0 || smileRightIdx >= 0) {
            this.morphRefs.push({
              mesh: obj,
              mouthOpenIdx: openIdx,
              mouthSmileIdx: smileIdx,
              mouthSmileRightIdx: smileRightIdx,
            });
          }
        }
      }
    });

    // Cache bind-pose local & character-space quaternions for procedural upper-body/sit/nap overlays
    this.modelRoot.updateMatrixWorld(true);
    const rootWorldQuatInv = this.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const allBones: THREE.Bone[] = [];
    this.modelRoot.traverse((o) => {
      if (o instanceof THREE.Bone) allBones.push(o);
    });
    for (const b of allBones) {
      this.restLocalPos.set(b, b.position.clone());
      this.restLocalQuat.set(b, b.quaternion.clone());
    }
    for (const key of STANDARD_BONE_NAMES) {
      const b = this.bones[key];
      if (!b) continue;
      const wq = b.getWorldQuaternion(new THREE.Quaternion());
      this.restCharQuat.set(key, rootWorldQuatInv.clone().multiply(wq));
    }

    if (this.bones.Hips) {
      this.bones.Hips.getWorldPosition(this.restHipsCharPos);
      this.root.worldToLocal(this.restHipsCharPos);
      if (this.bones.Hips.parent) {
        const s = new THREE.Vector3();
        this.bones.Hips.parent.getWorldScale(s);
        this.hipsParentScale = s.y > 0.0001 ? s.y : 1;
      }
    }

    // Compute neutral "arms hanging straight down (-Y)" orientations in character space
    // so routine poses (coffee, smoking, laser, Mjölnir, etc.) work identically regardless of A-pose/T-pose!
    this.computeHangingArmReference('LeftArm', 'LeftForeArm', 'LeftHand');
    this.computeHangingArmReference('RightArm', 'RightForeArm', 'RightHand');

    // Attach real bone-mounted props, glasses, mouth/head sockets & Thor costume overlays
    this.attachSocketsAndProps();

    // Set up AnimationMixer on modelRoot using retargeted Mixamo + Meshy mocap clips
    this.mixer = new THREE.AnimationMixer(this.modelRoot);
    const allClipKeys: HumanoidClipKey[] = [
      'idle',
      'walk',
      'run',
      'sit',
      'sit_talk',
      'talk',
      'stand_drink',
      'sit_drink',
      'sleep',
      'bow',
      'cheer',
      'wave',
      'confused',
    ];
    for (const key of allClipKeys) {
      const clip = retargetedClips[key];
      if (clip) {
        const action = this.mixer.clipAction(clip);
        action.loop = THREE.LoopRepeat;
        this.clipActions.set(key, action);
      }
    }
    const startAction = this.clipActions.get('idle') ?? this.clipActions.values().next().value;
    if (startAction) {
      startAction.play();
    }
  }

  private computeHangingArmReference(
    upperKey: 'LeftArm' | 'RightArm',
    foreKey: 'LeftForeArm' | 'RightForeArm',
    handKey: 'LeftHand' | 'RightHand'
  ): void {
    const upper = this.bones[upperKey];
    const fore = this.bones[foreKey];
    const hand = this.bones[handKey];
    if (!upper || !fore) return;

    const pUpper = upper.getWorldPosition(new THREE.Vector3());
    const pFore = fore.getWorldPosition(new THREE.Vector3());
    const upperDir = pFore.clone().sub(pUpper).normalize();
    const downDir = new THREE.Vector3(0, -1, 0);

    const alignUpper = new THREE.Quaternion().setFromUnitVectors(upperDir, downDir);
    const upperRestChar = this.restCharQuat.get(upperKey);
    if (upperRestChar) {
      this.hangingCharQuat.set(upperKey, alignUpper.clone().multiply(upperRestChar));
    }

    const foreRestChar = this.restCharQuat.get(foreKey);
    if (foreRestChar && hand) {
      const pHand = hand.getWorldPosition(new THREE.Vector3());
      const foreDir = pHand.clone().sub(pFore).normalize();
      const alignFore = new THREE.Quaternion().setFromUnitVectors(foreDir, downDir);
      this.hangingCharQuat.set(foreKey, alignFore.clone().multiply(foreRestChar));
    } else if (foreRestChar) {
      this.hangingCharQuat.set(foreKey, alignUpper.clone().multiply(foreRestChar));
    }
  }

  /**
   * Async loader: loads the character `.glb` and optional external Mixamo animation library `.glb`,
   * auto-retargets `idle`, `walk`, and `run`, and returns a ready-to-render `HumanoidGlbAdapter`.
   */
  static async load(
    loader: GLTFLoader,
    glbUrl: string,
    animLibraryUrl?: string | null,
    options?: {
      extraAnimLibraries?: string[];
      isFullCostumeModel?: boolean;
      showDefaultGlasses?: boolean;
      scale?: number;
      yOffset?: number;
      targetHeight?: number;
      clipMap?: Partial<Record<HumanoidClipKey, string>>;
    }
  ): Promise<HumanoidGlbAdapter> {
    const loadUniqueGltf = (url: string) =>
      new Promise<GLTF>((resolve, reject) => {
        loader.load(url, resolve, undefined, reject);
      });

    const animUrls = [
      ...(animLibraryUrl ? [animLibraryUrl] : []),
      ...(options?.extraAnimLibraries ?? []),
    ];

    // Fetch & parse shared animation libraries ONCE via gltfAssetPool (prevents double-downloading
    // mixamo_anims.glb & kandy_mocap_pack.glb for everyday Kandy + lazy Thor Kandy!)
    const [charGltf, ...animGltfs] = await Promise.all([
      loadUniqueGltf(glbUrl),
      ...animUrls.map((u) => loadGltfShared(u, loader).catch(() => null)),
    ]);

    const modelRoot = charGltf.scene;
    modelRoot.updateMatrixWorld(true);

    // Strip Three.js PropertyBinding reserved chars (e.g. `mixamorig:Hips` -> `mixamorigHips` on kandy_thor.glb)
    // BEFORE bone lookup & SkeletonUtils.retargetClip so all retargeted tracks resolve cleanly!
    sanitizeHumanoidSkeletonNames(modelRoot, charGltf.animations);
    const bones = findStandardHumanoidBones(modelRoot);

    // Pick a SkinnedMesh whose skeleton contains the full humanoid bone hierarchy
    let primarySkin: THREE.SkinnedMesh | null = null;
    modelRoot.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
        if (!primarySkin || obj.skeleton.bones.length > primarySkin.skeleton.bones.length) {
          primarySkin = obj;
        }
      }
    });

    const retargeted: Partial<Record<HumanoidClipKey, THREE.AnimationClip>> = {};
    const clipTargets: Array<{ key: HumanoidClipKey; candidates: string[] }> = [
      { key: 'idle', candidates: [options?.clipMap?.idle ?? '', 'idle', 'standing', 'breathe'] },
      { key: 'walk', candidates: [options?.clipMap?.walk ?? '', 'walk', 'walking'] },
      { key: 'run', candidates: [options?.clipMap?.run ?? '', 'run', 'running', 'sprint'] },
      { key: 'sit', candidates: [options?.clipMap?.sit ?? '', 'sit', 'chair_sit'] },
      { key: 'sit_talk', candidates: ['sit_talk', 'sitting_answering'] },
      { key: 'talk', candidates: [options?.clipMap?.talk ?? '', 'talk', 'talking'] },
      { key: 'stand_drink', candidates: ['stand_drink', 'stand_and_drink'] },
      { key: 'sit_drink', candidates: ['sit_drink', 'sit_and_drink'] },
      { key: 'sleep', candidates: ['sleep', 'sleep_normally', 'nap'] },
      { key: 'bow', candidates: ['bow', 'formal_bow'] },
      { key: 'cheer', candidates: ['cheer', 'cheer_with_both_hands'] },
      { key: 'wave', candidates: ['wave', 'big_wave_hello'] },
      { key: 'confused', candidates: ['confused', 'confused_scratch'] },
    ];

    const findClipByCandidates = (
      clips: THREE.AnimationClip[],
      candidates: string[]
    ): THREE.AnimationClip | undefined => {
      for (const cand of candidates) {
        if (!cand) continue;
        const lower = cand.toLowerCase();
        const exact = clips.find((c) => c.name.toLowerCase() === lower);
        if (exact) return exact;
      }
      for (const cand of candidates) {
        if (!cand) continue;
        const lower = cand.toLowerCase();
        const partial = clips.find((c) => c.name.toLowerCase().includes(lower));
        if (partial) return partial;
      }
      return undefined;
    };

    const validAnimGltfs = animGltfs.filter(
      (g): g is GLTF => g !== null && g.animations.length > 0
    );

    if (charGltf.animations.length > 0 && validAnimGltfs.length === 0) {
      for (const { key, candidates } of clipTargets) {
        const found = findClipByCandidates(charGltf.animations, candidates);
        if (found) retargeted[key] = found;
      }
    } else if (validAnimGltfs.length > 0 && primarySkin) {
      const targetSkin = primarySkin as THREE.SkinnedMesh;

      // Snapshot target bind pose so we can restore cleanly after retargetClip mutates bones
      const savedPos = new Map<THREE.Bone, THREE.Vector3>();
      const savedQuat = new Map<THREE.Bone, THREE.Quaternion>();
      for (const b of targetSkin.skeleton.bones) {
        savedPos.set(b, b.position.clone());
        savedQuat.set(b, b.quaternion.clone());
      }

      for (const animGltf of validAnimGltfs) {
        const sourceScene = animGltf.scene;
        sourceScene.updateMatrixWorld(true);
        const sourceHelper = new THREE.SkeletonHelper(sourceScene);
        const sourceBones = [...sourceHelper.bones];
        sourceHelper.dispose();
        const sourceSkeleton = new THREE.Skeleton(sourceBones);

        // Snapshot shared source skeleton bind pose so caching animGltf across lazy costume
        // loads (e.g. kandy_thor later) ALWAYS sees the exact pristine bind pose!
        const savedSrcPos = new Map<THREE.Bone, THREE.Vector3>();
        const savedSrcQuat = new Map<THREE.Bone, THREE.Quaternion>();
        for (const b of sourceSkeleton.bones) {
          savedSrcPos.set(b, b.position.clone());
          savedSrcQuat.set(b, b.quaternion.clone());
        }

        const sourceBoneByCanonical = new Map<string, THREE.Bone>();
        for (const obj of sourceSkeleton.bones) {
          const canon = normalizeHumanoidBoneName(obj.name);
          if (!sourceBoneByCanonical.has(canon)) {
            sourceBoneByCanonical.set(canon, obj);
          }
        }
        if (sourceBoneByCanonical.size === 0) continue;

        const sourceHip = sourceBoneByCanonical.get('Hips');
        const targetHip = bones.Hips;
        const sourceHipWorldY = sourceHip
          ? sourceHip.getWorldPosition(new THREE.Vector3()).y
          : 1.0;
        const targetHipWorldY = targetHip
          ? targetHip.getWorldPosition(new THREE.Vector3()).y
          : 1.0;
        const retargetScale =
          sourceHipWorldY > 0.01 ? targetHipWorldY / sourceHipWorldY : 1.0;

        // Restore clean bind pose before computing offsets against each animation library
        for (const b of targetSkin.skeleton.bones) {
          const p = savedPos.get(b);
          const q = savedQuat.get(b);
          if (p) b.position.copy(p);
          if (q) b.quaternion.copy(q);
        }
        modelRoot.updateMatrixWorld(true);

        const localOffsets = HumanoidGlbAdapter.computeLocalOffsets(
          targetSkin,
          bones,
          sourceBoneByCanonical
        );

        const retargetOptions: ExtendedRetargetClipOptions = {
          hip: sourceHip?.name ?? 'mixamorigHips',
          hipInfluence: new THREE.Vector3(0, 1, 0),
          scale: retargetScale,
          fps: 30,
          preserveBonePositions: true,
          localOffsets,
          getBoneName: (bone: THREE.Bone) => {
            const canon = normalizeHumanoidBoneName(bone.name);
            return sourceBoneByCanonical.get(canon)?.name ?? bone.name;
          },
        };

        for (const { key, candidates } of clipTargets) {
          if (retargeted[key]) continue;
          const srcClip = findClipByCandidates(animGltf.animations, candidates);
          if (!srcClip || srcClip.duration <= 0) continue;

          const rawRetargeted = SkeletonUtils.retargetClip(
            targetSkin,
            sourceSkeleton,
            srcClip,
            retargetOptions
          );

          const normalizedTracks = rawRetargeted.tracks.map((track) => {
            const match = /^\.bones\[(.+?)\]\.(.+)$/.exec(track.name);
            if (match) {
              track.name = `${match[1]}.${match[2]}`;
            }
            return track;
          });
          retargeted[key] = new THREE.AnimationClip(key, rawRetargeted.duration, normalizedTracks);
        }

        // Restore shared source skeleton bind pose cleanly for future lazy costume retargets!
        for (const b of sourceSkeleton.bones) {
          const p = savedSrcPos.get(b);
          const q = savedSrcQuat.get(b);
          if (p) b.position.copy(p);
          if (q) b.quaternion.copy(q);
        }
        sourceScene.updateMatrixWorld(true);
      }

      // Restore clean target bind pose before constructing adapter
      for (const b of targetSkin.skeleton.bones) {
        const p = savedPos.get(b);
        const q = savedQuat.get(b);
        if (p) b.position.copy(p);
        if (q) b.quaternion.copy(q);
      }
      modelRoot.updateMatrixWorld(true);
    }

    return new HumanoidGlbAdapter(
      modelRoot,
      bones,
      retargeted,
      options?.targetHeight ?? 1.80,
      options?.scale ?? 1,
      options?.yOffset ?? 0,
      options?.isFullCostumeModel ?? false,
      options?.showDefaultGlasses ?? true
    );
  }

  /**
   * Computes per-bone `localOffsets` for `SkeletonUtils.retargetClip` that map each
   * source bind-pose bone frame cleanly onto the target skeleton's T-pose-aligned bind frame.
   */
  private static computeLocalOffsets(
    targetSkin: THREE.SkinnedMesh,
    targetBones: Partial<Record<StandardHumanoidBoneName, THREE.Bone>>,
    sourceByCanonical: Map<string, THREE.Bone>
  ): Record<string, THREE.Matrix4> {
    const offsets: Record<string, THREE.Matrix4> = {};

    // Compute world-space shortest-arc alignment for arms if target is in A-pose while source is in T-pose
    const armAlignMap = new Map<string, THREE.Quaternion>();
    const alignArmSide = (
      upperName: 'LeftArm' | 'RightArm',
      foreName: 'LeftForeArm' | 'RightForeArm',
      handName: 'LeftHand' | 'RightHand',
      sidePrefix: 'LeftHand' | 'RightHand'
    ) => {
      const tUpper = targetBones[upperName];
      const tFore = targetBones[foreName];
      const tHand = targetBones[handName];
      const sUpper = sourceByCanonical.get(upperName);
      const sFore = sourceByCanonical.get(foreName);
      const sHand = sourceByCanonical.get(handName);
      if (!tUpper || !tFore || !sUpper || !sFore) return;

      const tUpperDir = tFore
        .getWorldPosition(new THREE.Vector3())
        .sub(tUpper.getWorldPosition(new THREE.Vector3()))
        .normalize();
      const sUpperDir = sFore
        .getWorldPosition(new THREE.Vector3())
        .sub(sUpper.getWorldPosition(new THREE.Vector3()))
        .normalize();
      const qUpper = new THREE.Quaternion().setFromUnitVectors(tUpperDir, sUpperDir);
      armAlignMap.set(upperName, qUpper);

      let qFore = qUpper;
      if (tHand && sHand) {
        const tForeDir = tHand
          .getWorldPosition(new THREE.Vector3())
          .sub(tFore.getWorldPosition(new THREE.Vector3()))
          .normalize();
        const sForeDir = sHand
          .getWorldPosition(new THREE.Vector3())
          .sub(sFore.getWorldPosition(new THREE.Vector3()))
          .normalize();
        qFore = new THREE.Quaternion().setFromUnitVectors(tForeDir, sForeDir);
      }
      armAlignMap.set(foreName, qFore);
      armAlignMap.set(handName, qFore);

      // Apply the same forearm/hand T-pose alignment to all finger bones on that side
      for (const b of targetSkin.skeleton.bones) {
        const c = normalizeHumanoidBoneName(b.name);
        if (c.startsWith(sidePrefix) && c !== handName) {
          armAlignMap.set(c, qFore);
        }
      }
    };

    alignArmSide('LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHand');
    alignArmSide('RightArm', 'RightForeArm', 'RightHand', 'RightHand');

    for (const tBone of targetSkin.skeleton.bones) {
      const canon = normalizeHumanoidBoneName(tBone.name);
      const sBone = sourceByCanonical.get(canon);
      if (!sBone) continue;

      const qSrcBind = sBone.getWorldQuaternion(new THREE.Quaternion());
      const qTgtBind = tBone.getWorldQuaternion(new THREE.Quaternion());
      const qAlign = armAlignMap.get(canon);
      const qTgtAligned = qAlign ? qAlign.clone().multiply(qTgtBind) : qTgtBind;

      const qOffset = qSrcBind.clone().invert().multiply(qTgtAligned);
      offsets[tBone.name] = new THREE.Matrix4().makeRotationFromQuaternion(qOffset);
    }

    return offsets;
  }

  private attachSocketsAndProps(): void {
    // ---- HEAD SOCKETS, KANDY GLASSES & THOR HELMET ----
    const headBone = this.bones.Head;
    if (headBone) {
      this.headTopSocket.name = 'GlbKandy_HeadTopSocket';
      this.headTopSocket.position.set(0, this.isFullCostumeModel ? 0.36 : 0.25, 0);
      headBone.add(this.headTopSocket);

      this.mouthSocket.name = 'GlbKandy_MouthSocket';
      this.mouthSocket.position.set(0, 0.032, 0.118);
      headBone.add(this.mouthSocket);

      // Sleek bold black rectangular glasses matching Kandy's signature look!
      const glasses = new THREE.Group();
      glasses.name = 'GlbKandy_Glasses';
      const frameMat = stdMat(0x181512, 0.26, 0.28);
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.28,
        roughness: 0.08,
        metalness: 0.1,
      });
      const eyeY = 0.096;
      const frontZ = 0.114;
      for (const side of [-1, 1]) {
        const rimTop = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.006, 0.008), frameMat);
        rimTop.position.set(side * 0.036, eyeY + 0.017, frontZ);
        const rimBot = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.006, 0.008), frameMat);
        rimBot.position.set(side * 0.036, eyeY - 0.017, frontZ);
        const rimOut = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.038, 0.008), frameMat);
        rimOut.position.set(side * 0.062, eyeY, frontZ);
        const rimIn = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.038, 0.008), frameMat);
        rimIn.position.set(side * 0.01, eyeY, frontZ);
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.03, 0.004), lensMat);
        lens.position.set(side * 0.036, eyeY, frontZ - 0.001);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.11), frameMat);
        arm.position.set(side * 0.066, eyeY + 0.008, frontZ - 0.056);
        glasses.add(rimTop, rimBot, rimOut, rimIn, lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.008), frameMat);
      bridge.position.set(0, eyeY + 0.005, frontZ);
      glasses.add(bridge);
      // Skip duplicate overlay glasses automatically if non-Kandy GLB, built-in sculpted glasses, OR full Thor costume!
      glasses.visible = this.showDefaultGlasses && !this.hasBuiltInGlasses && !this.isFullCostumeModel;
      headBone.add(glasses);
      this.glassesGroup = glasses;

      // Winged Silver Asgardian Thor Helmet + Electric-Blue Lightning Eyes
      const thorSilverMat = stdMat(0xdbe4ee, 0.22, 0.84);
      const thorHead = new THREE.Group();
      thorHead.name = 'GlbKandy_ThorHelmet';
      thorHead.visible = false;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.118, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        thorSilverMat
      );
      dome.position.set(0, 0.125, -0.006);
      dome.scale.set(0.95, 1.0, 1.08);
      dome.castShadow = true;
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.05, 0.21), thorSilverMat);
      crest.position.set(0, 0.225, -0.01);
      thorHead.add(dome, crest);

      const thorEyeMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      for (const side of [-1, 1]) {
        const wingMain = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11, 0.13), thorSilverMat);
        wingMain.position.set(side * 0.122, 0.195, -0.03);
        wingMain.rotation.z = -side * 0.34;
        wingMain.rotation.x = 0.26;
        const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.072, 0.095), thorSilverMat);
        wingTip.position.set(side * 0.158, 0.255, -0.068);
        wingTip.rotation.z = -side * 0.48;
        wingTip.rotation.x = 0.32;
        const glowEye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), thorEyeMat);
        glowEye.position.set(side * 0.034, eyeY, frontZ - 0.01);
        thorHead.add(wingMain, wingTip, glowEye);
      }
      headBone.add(thorHead);
      this.thorHeadGroup = thorHead;

      // Worn Meta Quest 3 VR Headset (rides squarely over eyes/glasses during vr_play & put-on/take-off!)
      const wornVr = buildMetaQuestHeadsetMesh();
      wornVr.name = 'GlbKandy_WornVrHeadset';
      wornVr.position.set(0, eyeY - 0.072, frontZ - 0.02);
      wornVr.scale.set(1.07, 1.08, 1.16);
      wornVr.visible = false;
      headBone.add(wornVr);
      this.wornVrHeadset = wornVr;
    }

    // ---- SPINE2 THOR CAPE, PAULDRONS & GLOWING DISCS (skip on dedicated sculpted 3D Thor GLB!) ----
    const spine2 = this.bones.Spine2 ?? this.bones.Spine1 ?? this.bones.Spine;
    if (spine2 && !this.isFullCostumeModel) {
      const thorSilverMat = stdMat(0xdbe4ee, 0.22, 0.84);
      const thorGoldMat = stdMat(0xeab308, 0.25, 0.8);
      const thorDiscMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.85,
      });
      const thorCapeMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.72,
        metalness: 0.05,
        side: THREE.DoubleSide,
      });

      const thorTorso = new THREE.Group();
      thorTorso.name = 'GlbKandy_ThorTorso';
      thorTorso.visible = false;

      for (const sx of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10), thorSilverMat);
        pauldron.scale.set(1.05, 0.72, 1.15);
        pauldron.position.set(sx * 0.21, 0.16, -0.02);
        pauldron.castShadow = true;
        const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 12), thorGoldMat);
        clasp.rotation.x = Math.PI / 2;
        clasp.position.set(sx * 0.125, 0.14, 0.125);
        thorTorso.add(pauldron, clasp);

        for (const dy of [-0.04, 0.055]) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.018, 14), thorDiscMat);
          disc.rotation.x = Math.PI / 2;
          disc.position.set(sx * 0.088, dy, 0.132);
          thorTorso.add(disc);
        }
      }

      const capePivot = new THREE.Group();
      capePivot.name = 'GlbKandy_ThorCapePivot';
      capePivot.position.set(0, 0.15, -0.14);
      const capeMain = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.15, 0.025), thorCapeMat);
      capeMain.position.set(0, -0.58, -0.02);
      capeMain.castShadow = true;
      capePivot.add(capeMain);
      capePivot.rotation.x = 0.14;
      thorTorso.add(capePivot);

      spine2.add(thorTorso);
      this.thorTorsoGroup = thorTorso;
      this.thorCapePivot = capePivot;
    }

    // ---- RIGHT HAND PROP ANCHOR (Cigarette, Kettle, Mug, Spray Bottle, Laser Pointer, Mjölnir!) ----
    const rightHand = this.bones.RightHand;
    if (rightHand) {
      // Model-agnostic local palm anchor: aligns anchor (+X=inward, +Y=forward/thumb, +Z=along-fingers/down)
      // identically in hanging-arm pose across both Avaturn and Meshy Mixamo rigs!
      const anchor = new THREE.Group();
      anchor.name = 'GlbKandy_RightHandPropAnchor';
      anchor.position.set(
        this.isFullCostumeModel ? 0.006 : 0.008,
        this.isFullCostumeModel ? 0.084 : 0.070,
        this.isFullCostumeModel ? 0.012 : 0.018
      );
      const hangingFore = this.hangingCharQuat.get('RightForeArm');
      const restHandLocal = this.restLocalQuat.get(rightHand);
      if (hangingFore && restHandLocal) {
        const handHangingCharQuat = hangingFore.clone().multiply(restHandLocal);
        const targetHangingAnchor = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(
            new THREE.Vector3(1, 0, 0),
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(0, -1, 0)
          )
        );
        anchor.quaternion.copy(handHangingCharQuat.invert().multiply(targetHangingAnchor));
      } else {
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, 1, 0)
        );
        anchor.quaternion.setFromRotationMatrix(basis);
      }
      rightHand.add(anchor);

      // 1. Lit Cigarette + Ember + Smoke Puffs (pinched at finger anchor so filter meets center lips on drag
      //    and ember points cleanly forward-outward at both rest & drag — never backward toward ear!)
      const cig = new THREE.Group();
      cig.name = 'GlbKandy_SmokingVFX';
      cig.position.set(0.003, 0.02, 0.021);
      cig.quaternion.copy(this.cigRestQuat);
      cig.visible = false;
      const filter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.024, 6),
        stdMat(0xd99b52, 0.8)
      );
      filter.rotation.x = Math.PI / 2;
      filter.position.set(0, 0, 0.012);
      const paper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0042, 0.0042, 0.054, 6),
        stdMat(0xf8fafc, 0.85)
      );
      paper.rotation.x = Math.PI / 2;
      paper.position.set(0, 0, 0.051);
      const emberMat = new THREE.MeshStandardMaterial({
        color: 0xff5a1f,
        emissive: 0xff4500,
        emissiveIntensity: 2.0,
        roughness: 0.4,
      });
      this.cigaretteEmberMat = emberMat;
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 8, 8), emberMat);
      ember.position.set(0, 0, 0.082);
      cig.add(filter, paper, ember);
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 8, 8),
          new THREE.MeshBasicMaterial({
            color: 0xe2e8f0,
            transparent: true,
            opacity: 0.3,
            depthWrite: false,
          })
        );
        cig.add(puff);
        this.smokePuffs.push(puff);
      }
      anchor.add(cig);
      this.smokingGroup = cig;

      // 2. Held Kettle
      const kettle = buildKettleMesh();
      kettle.name = 'GlbKandy_HeldKettle';
      kettle.scale.setScalar(0.88);
      kettle.position.set(0.01, -0.08, 0.06);
      kettle.visible = false;
      anchor.add(kettle);
      this.heldKettle = kettle;

      // 3. Held Steaming Coffee Mug
      const mug = buildCoffeeMugMesh(0xd97706);
      mug.name = 'GlbKandy_HeldCoffeeMug';
      mug.position.set(0.01, -0.02, 0.045);
      mug.rotation.y = Math.PI / 2;
      for (let s = 0; s < 2; s++) {
        const wisp = new THREE.Mesh(
          new THREE.SphereGeometry(0.02, 8, 8),
          new THREE.MeshBasicMaterial({
            color: 0xf8fafc,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          })
        );
        wisp.position.set(0, 0.11 + s * 0.05, 0);
        mug.add(wisp);
        this.mugSteamPuffs.push(wisp);
      }
      mug.visible = false;
      anchor.add(mug);
      this.heldMug = mug;

      // 4. Held Water Spray Bottle
      const spray = new THREE.Group();
      spray.name = 'GlbKandy_SprayBottle';
      const bottleMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.25,
        metalness: 0.08,
        transparent: true,
        opacity: 0.82,
      });
      const nozzleMat = stdMat(0xf8fafc, 0.45, 0.05);
      const triggerMat = stdMat(0xef4444, 0.4, 0.05);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.14, 12), bottleMat);
      body.position.set(0, -0.03, 0.03);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.035, 10), nozzleMat);
      neck.position.set(0, 0.055, 0.03);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.03, 0.072), nozzleMat);
      head.position.set(0, 0.08, 0.048);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.01, 0.018, 8), triggerMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(0, 0.08, 0.09);
      spray.add(body, neck, head, tip);
      spray.visible = false;
      anchor.add(spray);
      this.heldSprayBottle = spray;

      // 5. Held Red Laser Pointer (+ live beam tip socket!)
      const laserPen = new THREE.Group();
      laserPen.name = 'GlbKandy_LaserPointer';
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.14, 10),
        stdMat(0xcbd5e1, 0.25, 0.72)
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0, 0.055);
      const penTip = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 8, 8),
        new THREE.MeshStandardMaterial({
          color: 0xff2244,
          emissive: 0xff1122,
          emissiveIntensity: 2.6,
          roughness: 0.15,
        })
      );
      penTip.position.set(0, 0, 0.13);
      this.laserTipSocket.position.set(0, 0, 0.138);
      laserPen.add(barrel, penTip, this.laserTipSocket);
      laserPen.visible = false;
      anchor.add(laserPen);
      this.heldLaserPointer = laserPen;

      // 5b. Held Silver Eating Spoon & Fork (right hand during `eat_meal` — dips into centered left-hand dish & lifts to lips!)
      const eatSpoon = buildEatingSpoonMesh();
      eatSpoon.name = 'GlbKandy_EatingSpoon';
      eatSpoon.rotation.set(-0.964, 0.542, 0.288);
      eatSpoon.visible = false;
      anchor.add(eatSpoon);
      this.heldEatingSpoon = eatSpoon;

      const eatFork = buildEatingForkMesh();
      eatFork.name = 'GlbKandy_EatingFork';
      eatFork.rotation.set(-0.964, 0.542, 0.288);
      eatFork.visible = false;
      anchor.add(eatFork);
      this.heldEatingFork = eatFork;

      // 5b2. Held Triangular Sandwich Halves (right hand during `eat_lunch` Beat 1 at the Oak Pedestal Table!)
      const hamHalf = buildSandwichHalfMesh('ham');
      hamHalf.name = 'GlbKandy_SandwichHalf_ham';
      hamHalf.position.set(0.0, 0.014, 0.046);
      hamHalf.rotation.set(0.35, 0.25, 0.15);
      hamHalf.visible = false;
      anchor.add(hamHalf);
      this.heldSandwichHam = hamHalf;

      const cheeseHalf = buildSandwichHalfMesh('cheese');
      cheeseHalf.name = 'GlbKandy_SandwichHalf_cheese';
      cheeseHalf.position.set(0.0, 0.014, 0.046);
      cheeseHalf.rotation.set(0.35, 0.25, 0.15);
      cheeseHalf.visible = false;
      anchor.add(cheeseHalf);
      this.heldSandwichCheese = cheeseHalf;

      // 5c. Held Kitchen Breakfast, Lunch & Dinner Props (right hand walking/carrying!)
      const kitchenBuilders: Array<[string, () => THREE.Group, [number, number, number], [number, number, number]]> = [
        ['milk_jug', buildMilkJugMesh, [0, -0.02, 0.04], [0, 0, 0]],
        ['cereal_box', buildCerealBoxMesh, [-0.02, -0.04, 0.05], [0, 0.2, 0]],
        ['cereal_bowl', () => buildCerealBowlMesh(true), [-0.03, 0.02, 0.07], [0, 0, 0]],
        ['eggs_and_sausages', buildEggsAndSausagesMesh, [-0.02, 0.01, 0.06], [0, 0, 0]],
        ['frying_pan', () => buildFryingPanMesh('empty'), [0, 0.01, 0.16], [0, Math.PI, 0]],
        ['breakfast_plate', () => buildBreakfastPlateMesh(true), [-0.02, 0.02, 0.09], [0, 0, 0]],
        ['ham_pack', buildHamPackMesh, [-0.02, 0.01, 0.06], [0, 0, 0]],
        ['cheese_block', buildCheeseBlockMesh, [-0.02, 0.01, 0.06], [0, 0.2, 0]],
        ['bread_loaf', buildBreadLoafMesh, [-0.02, -0.01, 0.07], [0, 0.15, 0]],
        ['lunch_plate_ham', () => buildLunchSandwichPlateMesh('ham', true), [-0.02, 0.02, 0.08], [0, 0, 0]],
        ['lunch_plate_cheese', () => buildLunchSandwichPlateMesh('cheese', true), [-0.02, 0.02, 0.08], [0, 0, 0]],
        ['chicken_and_veg', () => buildChickenVegTrayMesh('raw'), [-0.02, 0.01, 0.09], [0, 0, 0]],
        ['roast_tray_cooked', () => buildChickenVegTrayMesh('cooked'), [-0.02, 0.01, 0.09], [0, 0, 0]],
        ['clean_roast_tray', () => buildChickenVegTrayMesh('clean'), [-0.02, 0.01, 0.09], [0, 0, 0]],
        ['dinner_plate', () => buildDinnerPlateMesh(true), [-0.02, 0.02, 0.09], [0, 0, 0]],
        ['clean_dish', buildCleanDishMesh, [-0.02, 0.02, 0.08], [0, 0, 0]],
      ];
      for (const [key, build, pos, rot] of kitchenBuilders) {
        const mesh = build();
        mesh.name = `GlbKitchenProp_${key}`;
        mesh.position.set(pos[0], pos[1], pos[2]);
        mesh.rotation.set(rot[0], rot[1], rot[2]);
        mesh.visible = false;
        anchor.add(mesh);
        this.heldKitchenProps[key] = mesh;
      }

      // 6. Handheld Mjölnir (Thor's Hammer + live head lightning socket!)
      const mjolnir = buildMjolnirHandheldMesh();
      mjolnir.name = 'GlbKandy_Mjolnir';
      mjolnir.position.set(0, 0.005, 0);
      mjolnir.visible = false;
      anchor.add(mjolnir);
      this.mjolnirGroup = mjolnir;
      const auraMesh = mjolnir.getObjectByName('MjolnirElectricAura') as THREE.Mesh | undefined;
      this.mjolnirAuraMat = (auraMesh?.material as THREE.MeshBasicMaterial) ?? null;
      this.mjolnirHeadSocket = mjolnir.getObjectByName('MjolnirHeadSocket') ?? null;

      // 7. Held Flagship Smartphone (screen faces Kandy's eyes along anchor +Y, top toward anchor +Z!)
      const phone = buildSmartphoneMesh();
      phone.name = 'GlbKandy_HeldSmartphone';
      phone.position.set(0.012, 0.014, 0.044);
      phone.rotation.set(-Math.PI / 2, 0, Math.PI);
      phone.visible = false;
      anchor.add(phone);
      this.heldSmartphone = phone;

      // 8. Held Right Meta Quest Touch Controller (grip nestled in right palm, thumb-plate +Y, trigger +Z!)
      const rightVrCtrl = buildMetaQuestControllerMesh('right');
      rightVrCtrl.name = 'GlbKandy_RightVrController';
      rightVrCtrl.position.set(-0.008, -0.026, 0.028);
      rightVrCtrl.rotation.set(0.18, 0, 0);
      rightVrCtrl.visible = false;
      anchor.add(rightVrCtrl);
      this.heldRightVrCtrl = rightVrCtrl;

      // 9. V2.58 Held Articulated Cat Feather Stick Toy (right palm grip, rod extends +Z, 3-segment string + 5-feather plume hangs -Y!)
      const featherWand = buildHeldCatFeatherWandMesh('kandy');
      featherWand.name = 'GlbKandy_HeldFeatherWand';
      featherWand.position.set(0, -0.004, 0.022);
      featherWand.rotation.set(0.14, 0, 0);
      featherWand.visible = false;
      anchor.add(featherWand);
      this.heldFeatherWand = featherWand;
    }

    // ---- LEFT HAND PROP (Toilet Paper during toilet_wipe) ----
    const leftHand = this.bones.LeftHand;
    if (leftHand) {
      const tp = new THREE.Group();
      tp.name = 'GlbKandy_ToiletPaper';
      const tpMat = stdMat(0xfbfbfa, 0.9, 0.01);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.008), tpMat);
      sheet.position.set(0, 0.075, 0.025);
      tp.add(sheet);
      tp.visible = false;
      leftHand.add(tp);
      this.heldToiletPaper = tp;

      // Model-agnostic LeftHand palm anchor (mirrors RightHandPropAnchor so dual-hand milk jug stays upright!)
      const leftAnchor = new THREE.Group();
      leftAnchor.name = 'GlbKandy_LeftHandPropAnchor';
      leftAnchor.position.set(
        this.isFullCostumeModel ? -0.006 : -0.008,
        this.isFullCostumeModel ? 0.084 : 0.070,
        this.isFullCostumeModel ? 0.012 : 0.018
      );
      const hangingLeftFore = this.hangingCharQuat.get('LeftForeArm');
      const restLeftHandLocal = this.restLocalQuat.get(leftHand);
      if (hangingLeftFore && restLeftHandLocal) {
        const leftHandHangingCharQuat = hangingLeftFore.clone().multiply(restLeftHandLocal);
        const targetLeftHangingAnchor = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(
            new THREE.Vector3(1, 0, 0),
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(0, -1, 0)
          )
        );
        leftAnchor.quaternion.copy(leftHandHangingCharQuat.invert().multiply(targetLeftHangingAnchor));
      }
      leftHand.add(leftAnchor);

      // Left-hand UK milk jug for dual-hand carry (`milk_and_bowl` -> cereal bowl in right hand, milk in left!)
      const leftMilk = buildMilkJugMesh();
      leftMilk.name = 'GlbKitchenPropLeft_milk_jug';
      leftMilk.position.set(0, -0.02, 0.04);
      leftMilk.visible = false;
      leftAnchor.add(leftMilk);
      this.heldLeftMilkJug = leftMilk;

      // Left-hand lunch sandwich plates for dual-hand carry (`lunch_and_coffee_ham` / `_cheese` -> mug in right hand, matching plate in left!)
      const leftLunchHam = buildLunchSandwichPlateMesh('ham', true);
      leftLunchHam.name = 'GlbKitchenPropLeft_lunch_plate_ham';
      leftLunchHam.position.set(0.01, 0.01, 0.07);
      leftLunchHam.visible = false;
      leftAnchor.add(leftLunchHam);
      this.heldLeftCarryLunchPlateHam = leftLunchHam;

      const leftLunchCheese = buildLunchSandwichPlateMesh('cheese', true);
      leftLunchCheese.name = 'GlbKitchenPropLeft_lunch_plate_cheese';
      leftLunchCheese.position.set(0.01, 0.01, 0.07);
      leftLunchCheese.visible = false;
      leftAnchor.add(leftLunchCheese);
      this.heldLeftCarryLunchPlateCheese = leftLunchCheese;

      // Left-hand Open Books (Comic / IT Manual / Sport Book) — held ROCK-STEADY in left hand while right hand flips pages!
      for (const genre of ['comic_book', 'it_manual', 'sport_book'] as const) {
        const book = buildOpenBookMesh(genre);
        book.position.set(-0.082, 0.036, 0.072);
        book.rotation.set(2.525, -0.281, 2.948);
        book.scale.setScalar(0.95);
        book.visible = false;
        leftAnchor.add(book);
        this.heldBooks[genre] = book;
      }

      // Left-hand Centered Eating Dishes (`eat_meal`): held DEAD-CENTER & strictly level in front of Kandy's lap/chest!
      const leftEatBowl = buildCerealBowlMesh(true, false);
      leftEatBowl.name = 'GlbLeftEat_cereal_bowl';
      leftEatBowl.position.set(0.004, 0.017, 0.038);
      leftEatBowl.rotation.set(-0.061, 0.579, 0.033);
      leftEatBowl.visible = false;
      leftAnchor.add(leftEatBowl);
      this.heldLeftEatBowl = leftEatBowl;

      const leftEatPlate = buildBreakfastPlateMesh(true, false);
      leftEatPlate.name = 'GlbLeftEat_breakfast_plate';
      leftEatPlate.position.set(0.004, 0.017, 0.038);
      leftEatPlate.rotation.set(-0.061, 0.579, 0.033);
      leftEatPlate.visible = false;
      leftAnchor.add(leftEatPlate);
      this.heldLeftEatPlate = leftEatPlate;

      const leftEatDinnerPlate = buildDinnerPlateMesh(true, false);
      leftEatDinnerPlate.name = 'GlbLeftEat_dinner_plate';
      leftEatDinnerPlate.position.set(0.004, 0.017, 0.038);
      leftEatDinnerPlate.rotation.set(-0.061, 0.579, 0.033);
      leftEatDinnerPlate.visible = false;
      leftAnchor.add(leftEatDinnerPlate);
      this.heldLeftEatDinnerPlate = leftEatDinnerPlate;

      // Left-hand carried Meta Quest VR Headset (held slightly proud so lift clears chin & beard cleanly!)
      const leftVrHeadset = buildMetaQuestHeadsetMesh();
      leftVrHeadset.name = 'GlbKandy_HeldLeftVrHeadset';
      leftVrHeadset.position.set(0.06, 0.03, 0.12);
      leftVrHeadset.rotation.set(0.22, 0, 0);
      leftVrHeadset.visible = false;
      leftAnchor.add(leftVrHeadset);
      this.heldLeftVrHeadset = leftVrHeadset;

      // Left-hand Meta Quest Touch Controller (gripped in left palm during VR gameplay!)
      const leftVrCtrl = buildMetaQuestControllerMesh('left');
      leftVrCtrl.name = 'GlbKandy_LeftVrController';
      leftVrCtrl.position.set(0.008, -0.026, 0.028);
      leftVrCtrl.rotation.set(0.18, 0, 0);
      leftVrCtrl.visible = false;
      leftAnchor.add(leftVrCtrl);
      this.heldLeftVrCtrl = leftVrCtrl;
    }

    // ---- SKIN-MATCHED UNDERWEAR, BARE 3D LEGS & BUNCHED ANKLE TROUSER CUFFS (Toilet Trousers-Down on 3D Avaturn Kandy!) ----
    if (!this.isFullCostumeModel) {
      const denimMat = stdMat(0x38597a, 0.84, 0.04);
      const denimFoldMat = stdMat(0x2b4560, 0.88, 0.04);
      const bareSkinMat = new THREE.MeshStandardMaterial({
        color: 0xb87248,
        roughness: 0.68,
        metalness: 0.0,
        emissive: 0x8f502d,
        emissiveIntensity: 0.16,
      });
      // Exact same material & color as Kandy's bare legs so underwear blends seamlessly!
      const boxerMat = bareSkinMat;
      const waistbandMat = bareSkinMat;

      if (this.bones.Hips) {
        const boxers = new THREE.Group();
        boxers.name = 'GlbKandy_ModestBoxerShorts';
        boxers.visible = false;
        const pelvisWrap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.156, 0.16, 0.155, 20),
          boxerMat
        );
        pelvisWrap.scale.set(1.1, 1.0, 0.78);
        pelvisWrap.position.set(0, -0.015, 0.004);
        pelvisWrap.castShadow = true;
        const waistband = new THREE.Mesh(
          new THREE.CylinderGeometry(0.158, 0.158, 0.032, 20),
          waistbandMat
        );
        waistband.scale.set(1.1, 1.0, 0.78);
        waistband.position.set(0, 0.065, 0.004);
        boxers.add(pelvisWrap, waistband);
        this.bones.Hips.add(boxers);
        this.boxerShortsGroup = boxers;
      }

      // Articulated boxer-short leg cuffs + bare 3D thighs & knees on LeftUpLeg / RightUpLeg
      // (Avaturn culls underlying leg triangles beneath jeans, so we attach bone-driven bare 3D limbs!)
      for (const upKey of ['LeftUpLeg', 'RightUpLeg'] as const) {
        const upBone = this.bones[upKey];
        const kneeBone = this.bones[upKey === 'LeftUpLeg' ? 'LeftLeg' : 'RightLeg'];
        if (!upBone) continue;
        const thighLen = kneeBone ? Math.max(0.32, kneeBone.position.length()) : 0.415;
        const dir =
          kneeBone && kneeBone.position.lengthSq() > 0.0001
            ? kneeBone.position.clone().normalize()
            : new THREE.Vector3(0, 1, 0);
        const alignQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

        const thighGroup = new THREE.Group();
        thighGroup.name = `GlbKandy_BareThigh_${upKey}`;
        thighGroup.quaternion.copy(alignQ);
        thighGroup.visible = false;

        // Articulated boxer-short thigh cuff that bends naturally forward when seated!
        const boxerLeg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.082, 0.092, 0.17, 18),
          boxerMat
        );
        boxerLeg.position.y = 0.08;
        boxerLeg.castShadow = true;

        // Smooth skin-toned bare thigh extending down into the knee!
        const bareThighLen = Math.max(0.18, thighLen - 0.12);
        const bareThigh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.056, 0.075, bareThighLen, 18),
          bareSkinMat
        );
        bareThigh.position.y = 0.12 + bareThighLen * 0.5;
        bareThigh.castShadow = true;
        bareThigh.receiveShadow = true;

        // Rounded anatomical knee joint
        const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.057, 16, 14), bareSkinMat);
        kneeCap.position.y = thighLen;
        kneeCap.castShadow = true;

        thighGroup.add(boxerLeg, bareThigh, kneeCap);
        upBone.add(thighGroup);
        this.bunchedTrousersGroups.push(thighGroup);
      }

      // Articulated bare 3D calves/shins + bunched blue-denim trouser cuffs at the ankles!
      for (const legKey of ['LeftLeg', 'RightLeg'] as const) {
        const legBone = this.bones[legKey];
        const footBone = this.bones[legKey === 'LeftLeg' ? 'LeftFoot' : 'RightFoot'];
        if (!legBone) continue;
        const shinLen = footBone ? Math.max(0.28, footBone.position.length()) : 0.43;
        const dir =
          footBone && footBone.position.lengthSq() > 0.0001
            ? footBone.position.clone().normalize()
            : new THREE.Vector3(0, 1, 0);
        const alignQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

        const shinGroup = new THREE.Group();
        shinGroup.name = `GlbKandy_BareShinAndJeans_${legKey}`;
        shinGroup.quaternion.copy(alignQ);
        shinGroup.visible = false;

        // Smooth skin-toned bare calf/shin connecting knee cleanly down into ankle cuffs & trainers!
        const bareShinLen = Math.max(0.24, shinLen - 0.03);
        const bareShin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.057, bareShinLen, 18),
          bareSkinMat
        );
        bareShin.position.y = bareShinLen * 0.5;
        bareShin.castShadow = true;
        bareShin.receiveShadow = true;
        shinGroup.add(bareShin);

        // 3 stacked organic rumpled denim folds bunched cleanly around each ankle right above the trainers!
        const ankleY = shinLen - 0.068;
        const fold1 = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.032, 10, 18), denimMat);
        fold1.rotation.x = Math.PI / 2;
        fold1.position.y = ankleY + 0.028;
        const fold2 = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.034, 10, 18), denimFoldMat);
        fold2.rotation.x = Math.PI / 2 + 0.08;
        fold2.position.y = ankleY;
        const fold3 = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.03, 10, 18), denimMat);
        fold3.rotation.x = Math.PI / 2 - 0.07;
        fold3.position.y = ankleY - 0.028;
        shinGroup.add(fold1, fold2, fold3);

        legBone.add(shinGroup);
        this.bunchedTrousersGroups.push(shinGroup);
      }
    }
  }

  /**
   * Splits a combined Avaturn outfit mesh (`avaturn_look_0`) into full indices vs hoodie-only
   * indices using bone skin weights so Kandy can cleanly pull his jeans down on the loo!
   */
  private prepareOutfitTrousersSplit(mesh: THREE.SkinnedMesh): void {
    const geom = mesh.geometry;
    const idxAttr = geom.index;
    const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
    const skinIdx = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
    const skinWgt = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
    if (!idxAttr || !posAttr || !skinIdx || !skinWgt || !mesh.skeleton) return;

    const legJointSet = new Set<number>();
    mesh.skeleton.bones.forEach((b, i) => {
      if (/upleg|leg|foot|toe/i.test(b.name)) {
        legJointSet.add(i);
      }
    });
    if (legJointSet.size === 0) return;

    const isJeansVert = new Uint8Array(posAttr.count);
    const tmpVert = new THREE.Vector3();
    for (let v = 0; v < posAttr.count; v++) {
      let legW = 0;
      if (legJointSet.has(skinIdx.getX(v))) legW += skinWgt.getX(v);
      if (legJointSet.has(skinIdx.getY(v))) legW += skinWgt.getY(v);
      if (legJointSet.has(skinIdx.getZ(v))) legW += skinWgt.getZ(v);
      if (legJointSet.has(skinIdx.getW(v))) legW += skinWgt.getW(v);
      // Use applyBoneTransform so KHR_mesh_quantization normalized [-1, 1] vertices
      // evaluate at true metric bind-pose Y rather than raw quantized buffer coordinates!
      tmpVert.fromBufferAttribute(posAttr, v);
      mesh.applyBoneTransform(v, tmpVert);
      if (legW > 0.35 || tmpVert.y < 0.87) {
        isJeansVert[v] = 1;
      }
    }

    const hoodieTris: number[] = [];
    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      const b = idxAttr.getX(i + 1);
      const c = idxAttr.getX(i + 2);
      if (!isJeansVert[a] && !isJeansVert[b] && !isJeansVert[c]) {
        hoodieTris.push(a, b, c);
      }
    }
    if (hoodieTris.length > 0 && hoodieTris.length < idxAttr.count) {
      this.outfitSkinnedMesh = mesh;
      this.outfitFullIndex = idxAttr;
      const TypedArr = idxAttr.array instanceof Uint32Array ? Uint32Array : Uint16Array;
      this.outfitHoodieOnlyIndex = new THREE.BufferAttribute(new TypedArr(hoodieTris), 1);
    }
  }

  /**
   * Hides or shows headwear mesh on the GLB (e.g. if the test avatar wears a cap/beanie).
   */
  setHeadwearVisible(visible: boolean): void {
    for (const mesh of this.headwearMeshes) {
      mesh.visible = visible;
    }
  }

  setGlassesVisible(visible: boolean): void {
    if (this.glassesGroup) {
      this.glassesGroup.visible = visible;
    }
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.bones.Head) {
      this.headTopSocket.updateWorldMatrix(true, false);
      return this.headTopSocket.getWorldPosition(out);
    }
    this.root.updateWorldMatrix(true, false);
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 1.88, 0));
  }

  getMouthWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.bones.Head) {
      this.mouthSocket.updateWorldMatrix(true, false);
      return this.mouthSocket.getWorldPosition(out);
    }
    this.root.updateWorldMatrix(true, false);
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 1.62, 0.14));
  }

  getLaserPointerTipWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.bones.RightHand) {
      this.laserTipSocket.updateWorldMatrix(true, false);
      return this.laserTipSocket.getWorldPosition(out);
    }
    return this.getHeadWorldPosition(out).add(new THREE.Vector3(0, -0.55, 0.25));
  }

  getMjolnirHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    if (this.mjolnirHeadSocket) {
      this.mjolnirHeadSocket.updateWorldMatrix(true, false);
      return this.mjolnirHeadSocket.getWorldPosition(out);
    }
    return this.getHeadWorldPosition(out).add(new THREE.Vector3(-0.28, 0.42, 0));
  }

  /**
   * Computes a bone's parent orientation in `this.root` character space (top-down safe)
   * without triggering a full 66-bone `updateMatrixWorld(true)` traversal.
   */
  private getParentCharQuat(bone: THREE.Bone, out: THREE.Quaternion): THREE.Quaternion {
    return computeAncestorLocalQuat(bone.parent, this.root, out);
  }

  /**
   * Sets a bone's absolute orientation in character space relative to its neutral reference
   * (`restCharQuat` for spine/head/legs, or `hangingCharQuat` for arms).
   */
  private setBoneCharPose(
    boneName: StandardHumanoidBoneName,
    rx: number,
    ry: number,
    rz: number,
    blend = 1,
    useHangingArmRef = false
  ): void {
    const bone = this.bones[boneName];
    if (!bone || blend <= 0.001) return;

    const refQuat =
      useHangingArmRef &&
      (boneName === 'LeftArm' ||
        boneName === 'LeftForeArm' ||
        boneName === 'RightArm' ||
        boneName === 'RightForeArm')
        ? this.hangingCharQuat.get(boneName) ?? this.restCharQuat.get(boneName)
        : this.restCharQuat.get(boneName);
    if (!refQuat) return;

    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpDeltaQuat.setFromEuler(_tmpEuler);
    const desiredCharQuat = _tmpQuat.copy(_tmpDeltaQuat).multiply(refQuat);

    const parentCharQuat = this.getParentCharQuat(bone, _tmpParentQuat);
    const desiredLocalQuat = parentCharQuat.invert().multiply(desiredCharQuat);

    if (blend >= 0.999) {
      bone.quaternion.copy(desiredLocalQuat);
    } else {
      bone.quaternion.slerp(desiredLocalQuat, blend);
    }
  }

  /**
   * Applies an additive character-space delta rotation on top of whatever the AnimationMixer produced.
   */
  private addBoneCharDelta(
    boneName: StandardHumanoidBoneName,
    rx: number,
    ry: number,
    rz: number
  ): void {
    const bone = this.bones[boneName];
    if (!bone) return;

    const parentCharQuat = this.getParentCharQuat(bone, _tmpParentQuat);
    const currentCharQuat = _tmpQuat.copy(parentCharQuat).multiply(bone.quaternion);
    _tmpEuler.set(rx, ry, rz, 'XYZ');
    _tmpDeltaQuat.setFromEuler(_tmpEuler);
    currentCharQuat.premultiply(_tmpDeltaQuat);
    bone.quaternion.copy(parentCharQuat.invert().multiply(currentCharQuat));
  }

  private straightenRightWrist(): void {
    const rightHand = this.bones.RightHand;
    if (!rightHand) return;
    const rest = this.restLocalQuat.get(rightHand);
    if (rest) {
      rightHand.quaternion.copy(rest);
    }
  }

  private straightenLeftWrist(): void {
    const leftHand = this.bones.LeftHand;
    if (!leftHand) return;
    const rest = this.restLocalQuat.get(leftHand);
    if (rest) {
      leftHand.quaternion.copy(rest);
    }
  }

  private setHipsCharPosition(x: number, y: number, z: number, blend = 1): void {
    const hips = this.bones.Hips;
    if (!hips || blend <= 0.001) return;

    // Convert character-space offset from restHipsCharPos into Hips local space
    const restLocal = this.restLocalPos.get(hips);
    if (!restLocal) return;
    const invS = 1 / this.hipsParentScale;
    _tmpVecA.set(
      restLocal.x + (x - this.restHipsCharPos.x) * invS,
      restLocal.y + (y - this.restHipsCharPos.y) * invS,
      restLocal.z + (z - this.restHipsCharPos.z) * invS
    );
    if (blend >= 0.999) {
      hips.position.copy(_tmpVecA);
    } else {
      hips.position.lerp(_tmpVecA, blend);
    }
  }

  private switchClip(target: HumanoidClipKey, fadeDuration = 0.22): boolean {
    const resolved = this.clipActions.has(target) ? target : 'idle';
    if (resolved === this.activeClipKey) return false;
    const next = this.clipActions.get(resolved) ?? this.clipActions.get('idle');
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
    this.activeClipKey = resolved;
    return true;
  }

  update(p: HumanoidUpdateState): void {
    const isMoving =
      (p.state === 'walking' || p.state === 'climbing_up' || p.state === 'climbing_down') &&
      p.speed > 0.05;

    // 1. Select & advance retargeted Mixamo + 10-clip Meshy Daily-Life & Emote mocap!
    let targetClip: HumanoidClipKey = 'idle';
    const hasSitMocap = this.clipActions.has('sit');
    const hasSitTalkMocap = this.clipActions.has('sit_talk');
    const hasSleepMocap = this.clipActions.has('sleep');
    const hasTalkMocap = this.clipActions.has('talk');
    const hasStandDrinkMocap = this.clipActions.has('stand_drink');
    const hasSitDrinkMocap = this.clipActions.has('sit_drink');
    const hasBowMocap = this.clipActions.has('bow');
    const hasCheerMocap = this.clipActions.has('cheer');
    const hasWaveMocap = this.clipActions.has('wave');
    const hasConfusedMocap = this.clipActions.has('confused');

    if (p.scenePose !== 'none') {
      if ((p.scenePose === 'bow' || p.scenePose === 'bow_and_toss') && hasBowMocap) {
        targetClip = 'bow';
      } else {
        targetClip = 'idle';
      }
    } else if (isMoving) {
      targetClip =
        p.playBoost && this.clipActions.has('run') && p.state === 'walking' ? 'run' : 'walk';
    } else if (p.state === 'napping' && hasSleepMocap) {
      targetClip = 'sleep';
    } else if (p.state === 'sitting' && hasSitMocap) {
      if (p.kandyAction === 'drink_coffee' && !p.isSmoking && hasSitDrinkMocap) {
        targetClip = 'sit_drink';
      } else if (p.clip === 'talk' && p.kandyAction === 'none' && !p.isSmoking && hasSitTalkMocap) {
        targetClip = 'sit_talk';
      } else {
        targetClip = 'sit';
      }
    } else if (p.kandyAction === 'drink_coffee' && !p.isSmoking && hasStandDrinkMocap) {
      targetClip = 'stand_drink';
    } else if (
      p.isInAwe &&
      p.mjolnirMode === 'none' &&
      !p.isSmoking &&
      p.kandyAction === 'none' &&
      hasCheerMocap
    ) {
      targetClip = 'cheer';
    } else if (
      p.isStartled &&
      p.mjolnirMode === 'none' &&
      !p.isSmoking &&
      p.kandyAction === 'none' &&
      hasConfusedMocap
    ) {
      targetClip = 'confused';
    } else if (
      p.clip === 'talk' &&
      p.kandyAction === 'none' &&
      !p.isSmoking &&
      p.mjolnirMode === 'none' &&
      (hasTalkMocap || hasWaveMocap)
    ) {
      // Alternate warm wave-hello and open-hand talk gestures naturally across conversations!
      targetClip = hasWaveMocap && Math.floor(p.elapsed / 5.5) % 4 === 0 ? 'wave' : hasTalkMocap ? 'talk' : 'wave';
    }
    const snap = Boolean(p.instantSnap);
    const clipChanged = this.switchClip(targetClip, snap ? 0 : 0.24);

    const activeAction = this.clipActions.get(this.activeClipKey);
    if (activeAction) {
      if (targetClip === 'walk') {
        activeAction.timeScale = THREE.MathUtils.clamp(
          p.speed * (p.state === 'walking' ? 0.78 : 0.98),
          0.55,
          2.2
        );
      } else if (targetClip === 'run') {
        activeAction.timeScale = THREE.MathUtils.clamp(p.speed * 0.55, 0.75, 1.85);
      } else {
        activeAction.timeScale = 1.0;
      }
    }

    this.mixer.update(snap && clipChanged ? Math.max(p.dt, 0.016) : p.dt);

    // Smooth vertical seat alignment when playing real Meshy sitting mocap
    // (slightly higher on the porcelain toilet seat so boxers & bare thighs rest cleanly on the rim!)
    const usingMocapSit =
      targetClip === 'sit' || targetClip === 'sit_drink' || targetClip === 'sit_talk';
    const onToiletSeat =
      p.trousersDown || p.kandyAction === 'toilet_sit' || p.kandyAction === 'toilet_wipe';
    const targetSitOffsetY = usingMocapSit ? (onToiletSeat ? -0.35 : -0.45) : 0;
    const offsetK = snap ? 1 : 1 - Math.exp(-12 * p.dt);
    this.sitYOffset += (targetSitOffsetY - this.sitYOffset) * offsetK;
    if (Math.abs(this.sitYOffset - targetSitOffsetY) < 0.002) {
      this.sitYOffset = targetSitOffsetY;
    }
    this.modelRoot.position.y = this.baseModelY + this.sitYOffset;

    // 2. Fallback procedural Sit & Nap overrides ONLY when mocap clips are not loaded!
    const sitK = snap ? 1 : 1 - Math.exp(-10 * p.dt);
    const wantSit = p.state === 'sitting' && p.scenePose === 'none' && !usingMocapSit ? 1 : 0;
    const wantNap =
      p.state === 'napping' && p.scenePose === 'none' && targetClip !== 'sleep' ? 1 : 0;
    this.sitBlend += (wantSit - this.sitBlend) * sitK;
    this.napBlend += (wantNap - this.napBlend) * sitK;
    if (this.sitBlend < 0.005) this.sitBlend = 0;
    if (this.napBlend < 0.005) this.napBlend = 0;

    if (this.sitBlend > 0.01) {
      const b = this.sitBlend;
      const breathe = Math.sin(p.elapsed * 2.1) * 0.012;
      this.setHipsCharPosition(0, 0.22 + breathe * 0.4, 0.02, b);
      this.setBoneCharPose('Hips', 0, 0, 0, b);
      this.setBoneCharPose('Spine', -0.05 + breathe, 0, 0, b);
      this.setBoneCharPose('Spine1', -0.03, 0, 0, b);
      this.setBoneCharPose('Spine2', -0.02, 0, 0, b);
      this.setBoneCharPose('LeftUpLeg', -1.46, 0.05, 0.06, b);
      this.setBoneCharPose('RightUpLeg', -1.46, -0.05, -0.06, b);
      this.setBoneCharPose('LeftLeg', 0.06, 0, 0, b);
      this.setBoneCharPose('RightLeg', 0.06, 0, 0, b);
      this.setBoneCharPose('LeftFoot', 0.02, 0, 0, b);
      this.setBoneCharPose('RightFoot', 0.02, 0, 0, b);
      // Relaxed arms resting near lap while seated
      this.setBoneCharPose('LeftArm', -0.34, 0, 0.14, b, true);
      this.setBoneCharPose('LeftForeArm', -1.12, -0.25, 0.06, b, true);
      this.setBoneCharPose('RightArm', -0.34, 0, -0.14, b, true);
      this.setBoneCharPose('RightForeArm', -1.12, 0.25, -0.06, b, true);
    }

    if (this.napBlend > 0.01) {
      const b = this.napBlend;
      const breathe = Math.sin(p.elapsed * 1.8) * 0.015;
      this.setHipsCharPosition(0, 0.22 + breathe * 0.5, -0.2, b);
      this.setBoneCharPose('Hips', -1.52, 0, 0, b);
      this.setBoneCharPose('Spine', -1.52 + breathe, 0, 0, b);
      this.setBoneCharPose('Spine1', -1.50 + breathe, 0, 0, b);
      this.setBoneCharPose('Spine2', -1.48, 0, 0, b);
      this.setBoneCharPose('Head', -1.36, Math.sin(p.elapsed * 0.7) * 0.05, 0, b);
      this.setBoneCharPose('LeftUpLeg', -1.50, 0, 0.05, b);
      this.setBoneCharPose('RightUpLeg', -1.50, 0, -0.05, b);
      this.setBoneCharPose('LeftLeg', -1.50, 0, 0.03, b);
      this.setBoneCharPose('RightLeg', -1.50, 0, -0.03, b);
      this.setBoneCharPose('LeftArm', -1.42, 0, 0.22, b, true);
      this.setBoneCharPose('LeftForeArm', -1.35, 0, 0.16, b, true);
      this.setBoneCharPose('RightArm', -1.42, 0, -0.22, b, true);
      this.setBoneCharPose('RightForeArm', -1.35, 0, -0.16, b, true);
    }

    // 3. Stair climbing slight forward torso lean + fallback talking gestures (when real Talk mocap isn't playing!)
    if ((p.state === 'climbing_up' || p.state === 'climbing_down') && p.scenePose === 'none') {
      this.addBoneCharDelta('Spine1', 0.14, 0, 0);
    } else if (
      p.clip === 'talk' &&
      targetClip !== 'talk' &&
      targetClip !== 'wave' &&
      targetClip !== 'sit_talk' &&
      p.kandyAction === 'none' &&
      !p.isSmoking &&
      p.scenePose === 'none' &&
      p.mjolnirMode === 'none'
    ) {
      const nod = Math.sin(p.elapsed * 4.2) * 0.07;
      const look = Math.sin(p.elapsed * 2.1) * 0.11;
      this.addBoneCharDelta('Head', nod, look, Math.cos(p.elapsed * 2.6) * 0.04);
      const gest = 0.5 + 0.5 * Math.sin(p.elapsed * 4.6);
      this.setBoneCharPose('RightArm', -0.28 - gest * 0.32, 0.08, -0.14, 0.75, true);
      this.setBoneCharPose('RightForeArm', -1.15 - gest * 0.42, 0.15, -0.08, 0.75, true);
    }

    // 4. Graceful raised-knee stride when stepping cleanly over a cat or Milo!
    if (p.stepOverProgress >= 0 && p.scenePose === 'none') {
      const stepLift = Math.sin(p.stepOverProgress * Math.PI);
      this.addBoneCharDelta('RightUpLeg', -0.68 * stepLift, 0, 0);
      this.addBoneCharDelta('RightLeg', 0.58 * stepLift, 0, 0);
      this.addBoneCharDelta('Spine1', 0.12 * stepLift, 0, 0);
    }

    // 5. Smoking cigarette VFX & exact-FK Sims-4 raise-to-center-lips pose!
    // CRITICAL ORDER: Pose Spine/Neck/Head/Shoulders FIRST so child arms are NEVER yanked back toward the ear!
    if (this.smokingGroup) {
      this.smokingGroup.visible = p.isSmoking;
      if (p.isSmoking) {
        const lift = p.smokeLiftAmt;
        const exT =
          p.smokePhase >= 0.44 && p.smokePhase <= 0.84
            ? Math.sin(((p.smokePhase - 0.44) / 0.4) * Math.PI)
            : 0;
        const exGlance = exT * Math.sin(p.elapsed * 0.7) * 0.14;

        // 1) Relaxed upright torso & subtle exhale chin lift FIRST (eliminates sit-mocap slump before arm FK!)
        const sitRecline = p.state === 'sitting' ? -0.02 : -0.01;
        this.setBoneCharPose('Spine', sitRecline, 0, 0, 0.92);
        this.setBoneCharPose('Spine1', sitRecline - exT * 0.04, 0, 0, 0.92);
        this.setBoneCharPose('Spine2', -exT * 0.03, 0, 0, 0.92);
        this.setBoneCharPose('Neck', -0.02 - exT * 0.08, exGlance * 0.35, 0, 0.92);
        this.setBoneCharPose('Head', -0.03 - exT * 0.16, exGlance, 0, 0.95);
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);

        // 2) Left arm rests casually down across lap/thigh (matching Sims 4 smoking reference)
        if (p.state === 'sitting') {
          this.setBoneCharPose('LeftArm', -0.36, 0, 0.08, 0.9, true);
          this.setBoneCharPose('LeftForeArm', -1.08, 0, -0.22, 0.9, true);
          this.straightenLeftWrist();
        }

        // 3) Right arm: elbow stays tucked forward-down by ribcage, forearm pivots smoothly INWARD to center lips!
        const restUpperX = p.state === 'sitting' ? -0.34 : -0.22;
        const restUpperZ = -0.1;
        const restForeX = p.state === 'sitting' ? -2.05 : -1.55;
        const restForeZ = 0.14;
        this.setBoneCharPose(
          'RightArm',
          THREE.MathUtils.lerp(restUpperX, -1.1, lift),
          0,
          THREE.MathUtils.lerp(restUpperZ, 0.05, lift),
          1,
          true
        );
        this.setBoneCharPose(
          'RightForeArm',
          THREE.MathUtils.lerp(restForeX, -3.35, lift),
          0,
          THREE.MathUtils.lerp(restForeZ, 0.5, lift),
          1,
          true
        );
        this.straightenRightWrist();
        this.smokingGroup.quaternion.slerpQuaternions(this.cigRestQuat, this.cigDragQuat, lift);

        if (this.cigaretteEmberMat) {
          this.cigaretteEmberMat.emissiveIntensity = p.smokeInhaling
            ? 4.4 + Math.sin(p.elapsed * 18) * 0.45
            : 1.85;
        }
        for (let i = 0; i < this.smokePuffs.length; i++) {
          const puff = this.smokePuffs[i];
          const pPhase = (p.elapsed * 0.62 + i / this.smokePuffs.length) % 1;
          puff.position.set(
            Math.sin(p.elapsed * 2.4 + i * 2) * 0.02 * pPhase,
            0.01 + pPhase * 0.14,
            0.082 + pPhase * 0.08 + Math.cos(p.elapsed * 1.8 + i) * 0.015 * pPhase
          );
          puff.scale.setScalar(0.55 + pPhase * 1.35);
          (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(pPhase * Math.PI) * 0.35;
        }
      }
    }

    // 6. Kandy Routine Props & Upper-Body Poses (Kettle, Coffee Sip, Spray Bottle, Laser Pointer, Toilet, Hand Wash, Clean TP)
    if (this.heldToiletPaper) {
      this.heldToiletPaper.visible = p.kandyAction === 'toilet_wipe';
    }
    if (this.heldKettle) {
      this.heldKettle.visible = p.carriedItem === 'kettle';
    }
    if (this.heldSprayBottle) {
      this.heldSprayBottle.visible =
        p.carriedItem === 'spray_bottle' || p.kandyAction === 'spray_bottle';
    }
    if (this.heldLaserPointer) {
      this.heldLaserPointer.visible =
        p.carriedItem === 'laser_pointer' || p.kandyAction === 'laser_pointer';
    }
    const isEatingLunch = p.kandyAction === 'eat_lunch';
    const lunchSipBeat = isEatingLunch && (p.kandyActionElapsed % 6.4) >= 3.2;
    if (this.heldMug) {
      this.heldMug.visible =
        p.carriedItem === 'coffee_mug' ||
        p.carriedItem === 'lunch_and_coffee_ham' ||
        p.carriedItem === 'lunch_and_coffee_cheese' ||
        lunchSipBeat;
      if (this.heldMug.visible) {
        for (let i = 0; i < this.mugSteamPuffs.length; i++) {
          const puff = this.mugSteamPuffs[i];
          const phase = (p.elapsed * 0.72 + i * 0.5) % 1;
          puff.position.set(Math.sin(p.elapsed * 2.5 + i) * 0.014, 0.1 + phase * 0.14, 0);
          puff.scale.setScalar(0.5 + phase * 1.05);
          (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.32;
        }
      }
    }
    for (const genre of ['comic_book', 'it_manual', 'sport_book'] as const) {
      const book = this.heldBooks[genre];
      if (!book) continue;
      book.visible = p.carriedItem === genre;
      if (book.visible) {
        if (p.kandyAction === 'read_book') {
          book.position.set(-0.082, 0.036, 0.072);
          book.rotation.set(2.525, -0.281, 2.948);
          const pagePivot = book.getObjectByName('Book_TurningPage');
          if (pagePivot) {
            const cycle = p.kandyActionElapsed % 3.8;
            const flipT = cycle < 0.65 ? cycle / 0.65 : 0;
            const ease = flipT * flipT * (3 - 2 * flipT);
            pagePivot.rotation.z = 0.18 + ease * (Math.PI - 0.36);
          }
        } else {
          // Compact walking carry orientation in left hand & reset any mid-flip turning page flat
          book.position.set(-0.02, 0.015, 0.055);
          book.rotation.set(0.35, Math.PI, 0);
          const pagePivot = book.getObjectByName('Book_TurningPage');
          if (pagePivot) pagePivot.rotation.z = 0.18;
        }
      }
    }
    const isEatingMeal = p.kandyAction === 'eat_meal';
    for (const key in this.heldKitchenProps) {
      const mesh = this.heldKitchenProps[key];
      if (!mesh) continue;
      const hideForEating =
        (isEatingMeal && (key === 'cereal_bowl' || key === 'breakfast_plate' || key === 'dinner_plate')) ||
        (isEatingLunch && (key === 'lunch_plate_ham' || key === 'lunch_plate_cheese'));
      mesh.visible =
        !hideForEating &&
        (p.carriedItem === key || (p.carriedItem === 'milk_and_bowl' && key === 'cereal_bowl'));
    }
    if (this.heldLeftMilkJug) {
      this.heldLeftMilkJug.visible = p.carriedItem === 'milk_and_bowl';
    }
    if (this.heldLeftCarryLunchPlateHam) {
      this.heldLeftCarryLunchPlateHam.visible = p.carriedItem === 'lunch_and_coffee_ham';
    }
    if (this.heldLeftCarryLunchPlateCheese) {
      this.heldLeftCarryLunchPlateCheese.visible = p.carriedItem === 'lunch_and_coffee_cheese';
    }
    if (this.heldLeftEatBowl) {
      this.heldLeftEatBowl.visible = isEatingMeal && p.carriedItem === 'cereal_bowl';
    }
    if (this.heldLeftEatPlate) {
      this.heldLeftEatPlate.visible = isEatingMeal && p.carriedItem === 'breakfast_plate';
    }
    if (this.heldLeftEatDinnerPlate) {
      this.heldLeftEatDinnerPlate.visible = isEatingMeal && p.carriedItem === 'dinner_plate';
    }
    if (this.heldEatingSpoon) {
      this.heldEatingSpoon.visible = isEatingMeal && p.carriedItem === 'cereal_bowl';
    }
    if (this.heldEatingFork) {
      this.heldEatingFork.visible =
        isEatingMeal && (p.carriedItem === 'breakfast_plate' || p.carriedItem === 'dinner_plate');
    }
    if (this.heldSandwichHam) {
      this.heldSandwichHam.visible =
        isEatingLunch && !lunchSipBeat && p.carriedItem !== 'lunch_plate_cheese';
    }
    if (this.heldSandwichCheese) {
      this.heldSandwichCheese.visible =
        isEatingLunch && !lunchSipBeat && p.carriedItem === 'lunch_plate_cheese';
    }

    // Smartphone & Meta Quest VR visibility (timed accurately to pocket extraction/stowing & headset don/doff!)
    const phoneVisible =
      p.kandyAction === 'phone_doom_scroll' ||
      (p.kandyAction === 'phone_pull_out' && p.kandyActionElapsed >= 0.34) ||
      (p.kandyAction === 'phone_put_away' && p.kandyActionElapsed < 0.58) ||
      (p.kandyAction === 'none' && p.carriedItem === 'smartphone');
    if (this.heldSmartphone) {
      this.heldSmartphone.visible = phoneVisible;
    }
    const vrHeadsetWorn =
      p.kandyAction === 'vr_play' ||
      (p.kandyAction === 'vr_put_on' && p.kandyActionElapsed >= 1.25) ||
      (p.kandyAction === 'vr_take_off' && p.kandyActionElapsed < 1.05);
    const vrHeadsetCarried =
      !vrHeadsetWorn &&
      (p.carriedItem === 'vr_gear' ||
        p.kandyAction === 'vr_put_on' ||
        p.kandyAction === 'vr_take_off');
    const vrCtrlsVisible =
      p.kandyAction === 'vr_play' ||
      (p.kandyAction === 'vr_put_on' && p.kandyActionElapsed >= 1.55) ||
      (p.kandyAction === 'vr_take_off' && p.kandyActionElapsed < 0.35) ||
      (p.kandyAction === 'none' &&
        (p.carriedItem === 'vr_controllers' || p.carriedItem === 'vr_gear'));
    if (this.wornVrHeadset) {
      this.wornVrHeadset.visible = vrHeadsetWorn && !p.isThorCostume;
    }
    if (this.glassesGroup) {
      this.glassesGroup.visible =
        this.showDefaultGlasses &&
        !this.hasBuiltInGlasses &&
        !this.isFullCostumeModel &&
        !vrHeadsetWorn;
    }
    if (this.heldLeftVrHeadset) {
      this.heldLeftVrHeadset.visible = vrHeadsetCarried;
    }
    if (this.heldLeftVrCtrl) {
      this.heldLeftVrCtrl.visible = vrCtrlsVisible && !vrHeadsetCarried;
    }
    if (this.heldRightVrCtrl) {
      this.heldRightVrCtrl.visible = vrCtrlsVisible;
    }
    if (this.heldFeatherWand) {
      this.heldFeatherWand.visible =
        p.carriedItem === 'feather_wand' || p.kandyAction === 'feather_tease';
    }

    if (p.scenePose === 'none' && p.mjolnirMode === 'none' && !p.isSmoking) {
      const t = p.kandyActionElapsed;
      if (p.kandyAction === 'pull_trousers_down' || p.kandyAction === 'pull_trousers_up') {
        const prog = Math.min(1, t / 0.78);
        const w = p.kandyAction === 'pull_trousers_down' ? prog : 1 - prog;
        this.addBoneCharDelta('Spine1', 0.14 + w * 0.2, 0, 0);
        this.setBoneCharPose('LeftArm', -0.32 - w * 0.35, 0, -0.1, 1, true);
        this.setBoneCharPose('RightArm', -0.32 - w * 0.35, 0, 0.1, 1, true);
        this.setBoneCharPose('LeftForeArm', -0.58 - w * 0.3, 0, -0.12, 1, true);
        this.setBoneCharPose('RightForeArm', -0.58 - w * 0.3, 0, 0.12, 1, true);
      } else if (p.kandyAction === 'toilet_sit') {
        // Upright relaxed seated toilet pose (~3-5 deg, completely overriding sit-mocap forward slump!)
        // with both hands resting calmly forward over upper thighs/lap (matching Sims 1-3 reference!)
        this.setBoneCharPose('Spine', 0.02, 0, 0, 0.96);
        this.setBoneCharPose('Spine1', 0.03 + Math.sin(t * 1.5) * 0.015, 0, 0, 0.96);
        this.setBoneCharPose('Spine2', 0.02, 0, 0, 0.96);
        this.setBoneCharPose('Neck', 0.03, 0, 0, 0.94);
        this.setBoneCharPose(
          'Head',
          0.08 + Math.sin(t * 1.1) * 0.03,
          Math.sin(t * 0.85) * 0.14,
          0,
          0.95
        );
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('LeftArm', -0.26, 0, 0.06, 0.95, true);
        this.setBoneCharPose('LeftForeArm', -0.95, 0, -0.18, 0.95, true);
        this.setBoneCharPose('RightArm', -0.26, 0, -0.06, 0.95, true);
        this.setBoneCharPose('RightForeArm', -0.95, 0, 0.18, 0.95, true);
        this.straightenLeftWrist();
        this.straightenRightWrist();
      } else if (p.kandyAction === 'toilet_wipe') {
        const prog = Math.min(1, t / 1.55);
        if (prog < 0.42) {
          // Phase 1: gentle upright reach to side for toilet paper while right hand rests calmly on thigh!
          const r = Math.sin((prog / 0.42) * Math.PI * 0.5);
          this.setBoneCharPose('Spine', 0.03, 0.06 * r, 0, 0.95);
          this.setBoneCharPose('Spine1', 0.04, 0.12 * r, 0.02 * r, 0.95);
          this.setBoneCharPose('Spine2', 0.03, 0.08 * r, 0, 0.95);
          this.setBoneCharPose('Neck', 0.03, 0.08 * r, 0, 0.94);
          this.setBoneCharPose('Head', 0.07, 0.18 * r, 0, 0.94);
          this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('LeftArm', -0.22 * r, 0, 0.42 * r, 1, true);
          this.setBoneCharPose('LeftForeArm', -0.78 * r, 0, 0.18 * r, 1, true);
          this.setBoneCharPose('RightArm', -0.26, 0, -0.06, 0.95, true);
          this.setBoneCharPose('RightForeArm', -0.95, 0, 0.18, 0.95, true);
          this.straightenLeftWrist();
          this.straightenRightWrist();
        } else {
          // Phase 2: tidy discreet seated hip/lap wipe (TP hand stays tucked near hip z<=0.20m clear of radiator,
          // while right hand stays calmly resting on right thigh — NEVER raised toward mouth/chin!)
          const sweep = Math.sin(((prog - 0.42) / 0.58) * Math.PI * 2);
          this.setBoneCharPose('Spine', 0.05, -0.04, 0, 0.95);
          this.setBoneCharPose('Spine1', 0.07, -0.05, -0.02, 0.95);
          this.setBoneCharPose('Spine2', 0.05, -0.04, -0.02, 0.95);
          this.setBoneCharPose('Neck', 0.04, 0, 0, 0.94);
          this.setBoneCharPose('Head', 0.1, 0.05, 0, 0.94);
          this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('LeftArm', -0.2 + sweep * 0.06, 0, -0.04, 1, true);
          this.setBoneCharPose('LeftForeArm', -0.55 + sweep * 0.1, 0, -0.45, 1, true);
          this.setBoneCharPose('RightArm', -0.26, 0, -0.06, 0.95, true);
          this.setBoneCharPose('RightForeArm', -0.95, 0, 0.18, 0.95, true);
          this.straightenLeftWrist();
          this.straightenRightWrist();
        }
      } else if (p.kandyAction === 'toilet_flush') {
        const press = Math.sin(Math.min(1, t / 0.9) * Math.PI);
        this.addBoneCharDelta('Spine1', 0.12 * press, 0, 0);
        this.setBoneCharPose('RightArm', -0.86 * press, 0, -0.08, press, true);
        this.setBoneCharPose('RightForeArm', -1.2 * press, 0, 0, press, true);
      } else if (p.kandyAction === 'toilet_pee') {
        this.addBoneCharDelta('Spine1', 0.05 + Math.sin(t * 2.2) * 0.02, 0, 0);
        this.addBoneCharDelta('Head', 0.14, Math.sin(t * 0.9) * 0.08, 0);
        this.setBoneCharPose('LeftArm', -0.32, 0, -0.1, 1, true);
        this.setBoneCharPose('RightArm', -0.32, 0, 0.1, 1, true);
        this.setBoneCharPose('LeftForeArm', -0.88, -0.22, -0.22, 1, true);
        this.setBoneCharPose('RightForeArm', -0.88, 0.22, 0.22, 1, true);
      } else if (p.kandyAction === 'wash_hands') {
        this.addBoneCharDelta('Spine1', 0.14, 0, 0);
        this.addBoneCharDelta('Head', 0.2, 0, 0);
        const scrub = t < 0.32 ? 0 : Math.sin(t * 16.0);
        this.setBoneCharPose('LeftArm', -0.72 + scrub * 0.08, 0, -0.18, 1, true);
        this.setBoneCharPose('RightArm', -0.72 - scrub * 0.08, 0, 0.18, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.35 - scrub * 0.14, -0.24, -0.25, 1, true);
        this.setBoneCharPose('RightForeArm', -1.35 + scrub * 0.14, 0.24, 0.25, 1, true);
      } else if (p.kandyAction === 'fill_kettle') {
        this.addBoneCharDelta('Spine1', 0.1, 0, 0);
        this.addBoneCharDelta('Head', 0.16, 0, 0);
        this.setBoneCharPose('RightArm', -0.82, 0.08, -0.06, 1, true);
        this.setBoneCharPose('RightForeArm', -1.22, 0.06, 0, 1, true);
        const tapReach = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) : 0;
        this.setBoneCharPose('LeftArm', -0.42 - tapReach * 0.5, 0, 0.08, 1, true);
        this.setBoneCharPose('LeftForeArm', -0.92 - tapReach * 0.35, 0, 0, 1, true);
      } else if (
        p.kandyAction === 'drink_coffee' &&
        targetClip !== 'stand_drink' &&
        targetClip !== 'sit_drink'
      ) {
        const SIP_CYCLE = 2.5;
        const phase = (t % SIP_CYCLE) / SIP_CYCLE;
        const smooth = (x: number) => x * x * (3 - 2 * x);
        let lift = 0;
        if (phase < 0.34) lift = smooth(phase / 0.34);
        else if (phase < 0.54) lift = 1;
        else if (phase < 0.86) lift = 1 - smooth((phase - 0.54) / 0.32);

        const restUpperX = p.state === 'sitting' ? -0.34 : -0.26;
        const restForeX = p.state === 'sitting' ? -1.18 : -1.05;
        this.setBoneCharPose(
          'RightArm',
          THREE.MathUtils.lerp(restUpperX, -1.12, lift),
          THREE.MathUtils.lerp(0, 0.22, lift),
          THREE.MathUtils.lerp(-0.12, 0.18, lift),
          1,
          true
        );
        this.setBoneCharPose(
          'RightForeArm',
          THREE.MathUtils.lerp(restForeX, -2.25, lift),
          THREE.MathUtils.lerp(0.08, 0.34, lift),
          THREE.MathUtils.lerp(0, 0.3, lift),
          1,
          true
        );
        if (lift > 0.05) {
          this.addBoneCharDelta('Head', -0.09 * lift, 0, 0);
        }
      } else if (p.kandyAction === 'spray_bottle') {
        const pump = Math.sin(t * 16.0) * 0.08;
        this.addBoneCharDelta('Spine1', 0.12, 0, 0);
        this.addBoneCharDelta('Head', 0.22, 0, 0);
        this.setBoneCharPose('RightArm', -0.92 + pump, 0.08, -0.06, 1, true);
        this.setBoneCharPose('RightForeArm', -1.25 - pump * 0.5, 0.04, 0, 1, true);
      } else if (p.kandyAction === 'laser_pointer') {
        this.addBoneCharDelta('Spine1', 0.08, 0, 0);
        this.addBoneCharDelta('Head', 0.16, Math.sin(t * 2.2) * 0.22, 0);
        this.setBoneCharPose(
          'RightArm',
          -0.84 + Math.sin(t * 2.1) * 0.14,
          Math.sin(t * 2.6) * 0.32,
          -0.08,
          1,
          true
        );
        this.setBoneCharPose(
          'RightForeArm',
          -1.15 + Math.cos(t * 2.8) * 0.12,
          Math.sin(t * 2.6) * 0.38,
          0,
          1,
          true
        );
      } else if (p.kandyAction === 'feather_tease') {
        // V2.58 Cat Feather Stick Tease: nimble wrist-flick figure-8 sweep -> low trembling bait ->
        // EXPLOSIVE last-second high upward-back snatch-away right as the cat leaps through empty air!
        const { teaseSweep, baitAmt, whipAwayAmt } = evaluateFeatherPlayCycle(t);
        const figure8Lift = Math.cos(t * 9.8) * 0.07 * (1 - baitAmt) * (1 - whipAwayAmt);
        const baitJitter = Math.sin(t * 18.0) * 0.09 * baitAmt;

        // Playful relaxed forward lean -> amused lean-back chuckle on whip-away!
        this.setBoneCharPose('Spine', 0.07 - whipAwayAmt * 0.06, teaseSweep * 0.04, 0, 0.92);
        this.setBoneCharPose('Spine1', 0.12 - whipAwayAmt * 0.09, teaseSweep * 0.06, 0, 0.92);
        this.setBoneCharPose('Neck', 0.08 - whipAwayAmt * 0.08, teaseSweep * 0.06, 0, 0.92);
        this.setBoneCharPose(
          'Head',
          0.26 - whipAwayAmt * 0.24,
          teaseSweep * 0.14 + whipAwayAmt * 0.1,
          -whipAwayAmt * 0.06,
          0.95
        );
        // Relaxed left arm at hip/side for natural balance
        this.setBoneCharPose('LeftArm', -0.18, 0, 0.14, 0.9, true);
        this.setBoneCharPose('LeftForeArm', -0.46, -0.06, 0.08, 0.9, true);

        // Right arm: steady teasing shoulder + nimble wrist-flick sweep -> low bait dip -> crisp chest/chin-level whip-away!
        // (Keeps both Kandy's face AND the soaring wand/feathers cleanly framed just above the leaping cat's paws!)
        const baseArmX = THREE.MathUtils.lerp(-0.66, -0.52, baitAmt);
        const baseForeX = THREE.MathUtils.lerp(-1.14, -0.88, baitAmt);
        const rArmX = THREE.MathUtils.lerp(baseArmX + figure8Lift, -1.16, whipAwayAmt);
        const rArmY = teaseSweep * 0.24 * (1 - whipAwayAmt * 0.5) + whipAwayAmt * 0.24;
        const rArmZ = THREE.MathUtils.lerp(-0.12, -0.26, whipAwayAmt);
        const rForeX = THREE.MathUtils.lerp(baseForeX - figure8Lift * 1.4, -1.78, whipAwayAmt);
        const rForeY =
          (teaseSweep * 0.44 + baitJitter) * (1 - whipAwayAmt * 0.4) + whipAwayAmt * 0.34;

        this.setBoneCharPose('RightArm', rArmX, rArmY, rArmZ, 1, true);
        this.setBoneCharPose('RightForeArm', rForeX, rForeY, -whipAwayAmt * 0.1, 1, true);
        this.straightenRightWrist();
      } else if (p.kandyAction === 'clean_tp') {
        const sweep = Math.sin(t * 9.5);
        this.addBoneCharDelta('Spine1', 0.36 + Math.abs(sweep) * 0.08, 0, 0);
        this.addBoneCharDelta('Head', 0.22, sweep * 0.12, 0);
        this.setBoneCharPose('LeftArm', -0.82 + sweep * 0.18, 0, -0.14, 1, true);
        this.setBoneCharPose('RightArm', -0.82 - sweep * 0.18, 0, 0.14, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.12, -0.16, -0.15, 1, true);
        this.setBoneCharPose('RightForeArm', -1.12, 0.16, 0.15, 1, true);
      } else if (p.kandyAction === 'belly_rub') {
        // Kneeling warmly beside a belly-up pet (front shoe & knee flush on floor, hands reaching right down to tummy!)
        const rub = Math.sin(t * 14.0);
        const sway = Math.sin(t * 3.8);
        this.setHipsCharPosition(0, 0.56, 0, 1);
        this.setBoneCharPose('Spine', 0.56, sway * 0.04, 0, 1);
        this.setBoneCharPose('Spine1', 0.66, sway * 0.05, 0, 1);
        this.setBoneCharPose('Head', 0.44, sway * 0.08, 0, 1);
        this.setBoneCharPose('LeftUpLeg', -1.32, 0, 0.16, 1);
        this.setBoneCharPose('LeftLeg', 0.04, 0, 0, 1);
        this.setBoneCharPose('RightUpLeg', 0.34, 0, -0.14, 1);
        this.setBoneCharPose('RightLeg', 1.62, 0, 0, 1);
        this.setBoneCharPose('LeftArm', -0.24 + rub * 0.1, 0.14, -0.14, 1, true);
        this.setBoneCharPose('RightArm', -0.24 - rub * 0.1, -0.14, 0.14, 1, true);
        this.setBoneCharPose('LeftForeArm', -0.34 - rub * 0.14, -0.18, -0.12, 1, true);
        this.setBoneCharPose('RightForeArm', -0.34 + rub * 0.14, 0.18, 0.12, 1, true);
      } else if (p.kandyAction === 'comfort_milo') {
        // V2.57 Grounded single-knee kneel beside Milo's trembling plaid blanket:
        // Character-space FK (matching belly_rub/superhero_knee): Left thigh horizontal (-1.40),
        // Left shin VERTICAL DOWN (0.04) with flat sneaker on y = 0, Right knee grounded on floor
        // (RightUpLeg 0.34, RightLeg 1.62), warm forward lean so Right palm reaches straight down
        // onto the top of Milo's plaid dome (~0.21m height) for slow soothing 1.6s ease-in-out pats!
        const patCycle = (t % 1.6) / 1.6;
        const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
        const patPress =
          patCycle < 0.45
            ? ease(patCycle / 0.45)
            : patCycle < 0.58
              ? 1.0
              : 1.0 - ease((patCycle - 0.58) / 0.42);
        const warmSway = Math.sin(t * 2.1);

        // Grounded kneeling pelvis (y = 0.50m -> right knee rests flush on oak floor;
        // LeftUpLeg = -1.64 lifts left knee ~9cm so full Adidas sneaker & white sole sit flat ON y = 0!)
        this.setHipsCharPosition(0, 0.5, 0, 1);
        this.setBoneCharPose('Spine', 0.94 + patPress * 0.06, warmSway * 0.025, 0, 1);
        this.setBoneCharPose('Spine1', 1.02 + patPress * 0.06, warmSway * 0.035, 0, 1);
        this.setBoneCharPose('Spine2', 0.96 + patPress * 0.05, warmSway * 0.025, 0, 1);
        this.setBoneCharPose('Neck', 0.42 + patPress * 0.03, warmSway * 0.03, 0, 1);
        this.setBoneCharPose('Head', 0.52 + patPress * 0.04, warmSway * 0.05, warmSway * 0.03, 1);
        // Grounded single-knee kneel: Left thigh pitched slightly above horizontal (-1.64) + Left shin vertical (0.04) -> sneaker sole flush on y = 0!
        this.setBoneCharPose('LeftUpLeg', -1.64, 0, 0.22, 1);
        this.setBoneCharPose('LeftLeg', 0.04, 0, 0, 1);
        this.setBoneCharPose('LeftFoot', 0.0, 0, 0, 1);
        this.setBoneCharPose('RightUpLeg', 0.32, 0, -0.14, 1);
        this.setBoneCharPose('RightLeg', 1.62, 0, 0, 1);
        // Left arm rests calmly braced down on Kandy's raised left knee for natural kneeling balance
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('LeftArm', -0.22, 0.06, 0.06, 1, true);
        this.setBoneCharPose('LeftForeArm', -0.52, -0.06, -0.04, 1, true);
        // Right arm reaches warmly forward & down right onto the crown of Milo's plaid dome (hover -> gentle pat contact!)
        this.setBoneCharPose(
          'RightArm',
          THREE.MathUtils.lerp(-0.42, -0.54, patPress),
          -0.06,
          0.22,
          1,
          true
        );
        this.setBoneCharPose(
          'RightForeArm',
          THREE.MathUtils.lerp(-0.84, -0.26, patPress),
          0.08,
          0.12,
          1,
          true
        );
        this.straightenLeftWrist();
        this.straightenRightWrist();
      } else if (p.kandyAction === 'play_arcade') {
        // Focused 2-hand joystick & button-mashing stance facing the arcade control deck!
        const stick = Math.sin(t * 11.5);
        const mash = Math.sin(t * 22.0);
        this.addBoneCharDelta('Spine1', 0.11 + Math.sin(t * 3.8) * 0.03, Math.sin(t * 2.6) * 0.04, 0);
        this.addBoneCharDelta('Head', 0.08, Math.sin(t * 3.1) * 0.07, 0);
        this.setBoneCharPose('LeftArm', -0.68 + stick * 0.06, 0.12, -0.14, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.24 + stick * 0.12, -0.14, -0.18, 1, true);
        this.setBoneCharPose('RightArm', -0.66 - mash * 0.04, -0.12, 0.14, 1, true);
        this.setBoneCharPose('RightForeArm', -1.22 + mash * 0.09, 0.14, 0.18, 1, true);
      } else if (p.kandyAction === 'arcade_cheer') {
        // Both arms fist-pumping high celebrating a NEW HIGH SCORE!
        const pump = Math.sin(t * 10.5);
        this.addBoneCharDelta('Spine1', -0.08, 0, 0);
        this.addBoneCharDelta('Head', -0.12 + pump * 0.05, Math.sin(t * 4.0) * 0.08, 0);
        this.setBoneCharPose('LeftArm', -2.55 + pump * 0.16, 0.12, -0.26, 1, true);
        this.setBoneCharPose('LeftForeArm', -2.85 + pump * 0.22, 0, -0.18, 1, true);
        this.setBoneCharPose('RightArm', -2.55 - pump * 0.16, -0.12, 0.26, 1, true);
        this.setBoneCharPose('RightForeArm', -2.85 - pump * 0.22, 0, 0.18, 1, true);
      } else if (p.kandyAction === 'arcade_moan') {
        // Slumped shoulders & slow head shake groaning on Game Over!
        const shake = Math.sin(t * 7.2);
        this.addBoneCharDelta('Spine1', 0.22, 0, 0);
        this.addBoneCharDelta('Head', 0.24, shake * 0.28, 0);
        this.setBoneCharPose('LeftArm', -0.45, 0.1, -0.12, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.12, -0.1, -0.1, 1, true);
        this.setBoneCharPose('RightArm', -1.32, -0.16, 0.22, 1, true);
        this.setBoneCharPose('RightForeArm', -2.12, 0.18, 0.16, 1, true);
      } else if (p.kandyAction === 'read_book') {
        // Seated cozy Sims-4 reading posture: upright torso FIRST, Left hand holds open book rock-steady centered
        // in front of chest (pages angled up toward eyes!), while Right hand cradles bottom-right & sweeps smoothly
        // right-to-left every 3.8s in exact lockstep with the turning page!
        const cycle = t % 3.8;
        const flip = cycle < 0.65 ? Math.sin((cycle / 0.65) * Math.PI) : 0;
        this.setBoneCharPose('Spine', 0.03, 0, 0, 0.95);
        this.setBoneCharPose('Spine1', 0.05, 0, 0, 0.95);
        this.setBoneCharPose('Spine2', 0.04, 0, 0, 0.95);
        this.setBoneCharPose('Neck', 0.12, 0, 0, 0.94);
        this.setBoneCharPose(
          'Head',
          0.28 + Math.sin(t * 1.1) * 0.03,
          Math.sin(t * 0.85) * 0.06,
          0,
          0.95
        );
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.9);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.9);
        // Steady left hand cradling centered open book
        this.setBoneCharPose('LeftArm', -0.42, 0, 0.06, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.68, 0, -0.34, 1, true);
        // Right hand cradles bottom-right edge & sweeps cleanly across the V-trough to turn page
        this.setBoneCharPose(
          'RightArm',
          THREE.MathUtils.lerp(-0.42, -0.52, flip),
          0,
          THREE.MathUtils.lerp(-0.06, 0.08, flip),
          1,
          true
        );
        this.setBoneCharPose(
          'RightForeArm',
          THREE.MathUtils.lerp(-1.68, -1.86, flip),
          0,
          THREE.MathUtils.lerp(0.34, 0.62, flip),
          1,
          true
        );
        this.straightenLeftWrist();
        this.straightenRightWrist();
      } else if (p.kandyAction === 'reach_high_cupboard') {
        // Reaching gracefully up to head-height oak wall cupboard for cereal box, bowl, or plate!
        const lift = Math.sin(Math.min(1, t / 0.65) * Math.PI * 0.5);
        this.addBoneCharDelta('Spine1', -0.06 * lift, 0, 0);
        this.addBoneCharDelta('Head', -0.24 * lift, 0, 0);
        this.setBoneCharPose('RightArm', -0.4 - lift * 1.85, -0.06, 0.14, 1, true);
        this.setBoneCharPose('RightForeArm', -0.65 - lift * 0.25, 0.06, 0.08, 1, true);
      } else if (p.kandyAction === 'reach_low_cupboard') {
        // Bending neatly toward floor-level oak base cupboard for frying pan!
        const bend = Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.5);
        this.addBoneCharDelta('Spine1', 0.44 * bend, 0, 0);
        this.addBoneCharDelta('Head', 0.26 * bend, 0, 0);
        this.setBoneCharPose('RightArm', -0.78 * bend, 0, 0.08, 1, true);
        this.setBoneCharPose('RightForeArm', -0.42 * bend, 0, 0, 1, true);
        this.setBoneCharPose('LeftArm', -0.32 * bend, 0, -0.14, 1, true);
      } else if (p.kandyAction === 'cook_hob') {
        // Standing at stove gently stirring/shaking sausages & eggs in frying pan!
        const stir = Math.sin(t * 6.4);
        this.addBoneCharDelta('Spine1', 0.12, 0, 0);
        this.addBoneCharDelta('Head', 0.24, Math.sin(t * 1.4) * 0.06, 0);
        this.setBoneCharPose('RightArm', -0.64 + stir * 0.07, -0.12, 0.12, 1, true);
        this.setBoneCharPose('RightForeArm', -1.2 + stir * 0.14, 0.14, 0.1, 1, true);
        this.setBoneCharPose('LeftArm', -0.52, 0.14, -0.14, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.08, -0.12, -0.1, 1, true);
      } else if (p.kandyAction === 'eat_meal') {
        // Sims-4 seated eating cycle (3.2s): Left hand holds Cereal Bowl or Breakfast Plate DEAD-CENTER
        // & strictly level right in front of Kandy; Right hand dips Silver Spoon/Fork into the center of
        // the dish, tucks elbow cleanly, lifts straight to center lips, then lowers to chew!
        const EAT_CYCLE = 3.2;
        const phase = (t % EAT_CYCLE) / EAT_CYCLE;
        const smooth = (x: number) => x * x * (3 - 2 * x);
        let lift = 0;
        let scoopDip = 0;
        let chewNod = 0;
        if (phase < 0.28) {
          scoopDip = Math.sin((phase / 0.28) * Math.PI);
        } else if (phase < 0.44) {
          lift = smooth((phase - 0.28) / 0.16);
        } else if (phase < 0.58) {
          lift = 1;
        } else if (phase < 0.76) {
          lift = 1 - smooth((phase - 0.58) / 0.18);
        } else {
          chewNod = Math.sin(((phase - 0.76) / 0.24) * Math.PI * 4) * 0.035;
        }

        // 1) Upright relaxed seated spine FIRST + gentle downward gaze on scoop, upright on bite!
        this.setBoneCharPose('Spine', 0.03, 0, 0, 0.95);
        this.setBoneCharPose('Spine1', 0.04 + (1 - lift) * 0.03, 0, 0, 0.95);
        this.setBoneCharPose('Spine2', 0.03, 0, 0, 0.95);
        this.setBoneCharPose('Neck', 0.04 + (1 - lift) * 0.04, 0, 0, 0.94);
        this.setBoneCharPose(
          'Head',
          0.08 + (1 - lift) * 0.14 + chewNod,
          Math.sin(t * 0.85) * 0.04,
          0,
          0.95
        );
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.9);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.9);

        // 2) Left arm holds bowl/plate rock-steady dead-center & level in front of chest/lap
        this.setBoneCharPose('LeftArm', -0.34, 0, 0.04, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.52, 0, -0.58, 1, true);
        this.straightenLeftWrist();

        // 3) Right arm scoops from center of dish and lifts silver spoon/fork straight to center lips
        this.setBoneCharPose(
          'RightArm',
          THREE.MathUtils.lerp(-0.45, -0.85, lift),
          0,
          THREE.MathUtils.lerp(-0.2, 0.0, lift),
          1,
          true
        );
        this.setBoneCharPose(
          'RightForeArm',
          THREE.MathUtils.lerp(-1.6 + scoopDip * 0.08, -3.05, lift),
          0,
          THREE.MathUtils.lerp(0.55, 0.4, lift),
          1,
          true
        );
        this.straightenRightWrist();
      } else if (p.kandyAction === 'eat_lunch') {
        // Seated Lunch at Round Oak Pedestal Table (6.4s 2-beat cycle):
        // Beat 1 (0..3.2s): right hand lifts triangular ham/cheese sandwich straight to center lips & chews;
        // Beat 2 (3.2..6.4s): right hand lifts steaming coffee mug for a relaxed midday sip!
        const BEAT = 3.2;
        const beatLocal = t % BEAT;
        const phase = beatLocal / BEAT;
        const smooth = (x: number) => x * x * (3 - 2 * x);
        let lift = 0;
        let chewNod = 0;
        if (phase >= 0.16 && phase < 0.36) {
          lift = smooth((phase - 0.16) / 0.2);
        } else if (phase >= 0.36 && phase < 0.56) {
          lift = 1;
        } else if (phase >= 0.56 && phase < 0.76) {
          lift = 1 - smooth((phase - 0.56) / 0.2);
        } else if (phase >= 0.76) {
          chewNod = Math.sin(((phase - 0.76) / 0.24) * Math.PI * 4) * 0.032;
        }

        // Upright seated dining posture FIRST
        this.setBoneCharPose('Spine', 0.03, 0, 0, 0.95);
        this.setBoneCharPose('Spine1', 0.04 + (1 - lift) * 0.03, 0, 0, 0.95);
        this.setBoneCharPose('Spine2', 0.02, 0, 0, 0.95);
        this.setBoneCharPose('Neck', 0.03 + (1 - lift) * 0.04, 0, 0, 0.94);
        this.setBoneCharPose(
          'Head',
          (lunchSipBeat ? -0.05 * lift : 0.05) + (1 - lift) * 0.12 + chewNod,
          Math.sin(t * 0.75) * 0.05,
          0,
          0.95
        );
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.9);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.9);

        // Left arm rests comfortably by oak tabletop edge
        this.setBoneCharPose('LeftArm', -0.36, 0, 0.08, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.24, 0, -0.26, 1, true);
        this.straightenLeftWrist();

        // Right arm raises sandwich half (Beat 1) OR upright steaming coffee mug matching drink_coffee calibration (Beat 2)!
        if (lunchSipBeat) {
          this.setBoneCharPose(
            'RightArm',
            THREE.MathUtils.lerp(-0.42, -1.12, lift),
            THREE.MathUtils.lerp(0, 0.22, lift),
            THREE.MathUtils.lerp(-0.14, 0.18, lift),
            1,
            true
          );
          this.setBoneCharPose(
            'RightForeArm',
            THREE.MathUtils.lerp(-1.22, -2.25, lift),
            THREE.MathUtils.lerp(0.08, 0.34, lift),
            THREE.MathUtils.lerp(0, 0.3, lift),
            1,
            true
          );
        } else {
          this.setBoneCharPose(
            'RightArm',
            THREE.MathUtils.lerp(-0.46, -0.85, lift),
            0,
            THREE.MathUtils.lerp(-0.18, 0.0, lift),
            1,
            true
          );
          this.setBoneCharPose(
            'RightForeArm',
            THREE.MathUtils.lerp(-1.42, -3.05, lift),
            0,
            THREE.MathUtils.lerp(0.32, 0.4, lift),
            1,
            true
          );
        }
        this.straightenRightWrist();
      } else if (p.kandyAction === 'wash_dishes') {
        // Standing over kitchen sink scrubbing dishes briskly under running tap!
        const scrub = Math.sin(t * 10.5);
        this.addBoneCharDelta('Spine1', 0.18, 0, 0);
        this.addBoneCharDelta('Head', 0.28, scrub * 0.04, 0);
        this.setBoneCharPose('LeftArm', -0.68 + scrub * 0.08, 0.16, -0.16, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.16 - scrub * 0.14, -0.18, -0.14, 1, true);
        this.setBoneCharPose('RightArm', -0.68 - scrub * 0.08, -0.16, 0.16, 1, true);
        this.setBoneCharPose('RightForeArm', -1.16 + scrub * 0.14, 0.18, 0.14, 1, true);
      } else if (p.kandyAction === 'phone_pull_out' || p.kandyAction === 'phone_put_away') {
        // Biomechanically accurate right trouser pocket extraction (1.1s) / stowing (1.0s)!
        const dur = p.kandyAction === 'phone_pull_out' ? 1.1 : 1.0;
        const raw = THREE.MathUtils.clamp(t / dur, 0, 1);
        const prog = p.kandyAction === 'phone_pull_out' ? raw : 1 - raw;
        const smooth = (x: number) => x * x * (3 - 2 * x);
        const seated = p.state === 'sitting';

        if (seated) {
          // Keep seated torso relaxed & upright (never hunched over knees!) and keep left hand cleanly above left thigh!
          this.setBoneCharPose('Spine', 0.04, 0, 0, 0.94);
          this.setBoneCharPose('Spine1', 0.06, -0.04 * (1 - prog), -0.03 * (1 - prog), 0.94);
          this.setBoneCharPose('Spine2', 0.04, 0, 0, 0.94);
          this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
          const leftRaise = prog > 0.55 ? smooth((prog - 0.55) / 0.45) : 0;
          this.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.34, -0.44, leftRaise), THREE.MathUtils.lerp(0, -0.1, leftRaise), THREE.MathUtils.lerp(0.12, -0.06, leftRaise), 0.95, true);
          this.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-1.18, -1.82, leftRaise), THREE.MathUtils.lerp(0, -0.22, leftRaise), THREE.MathUtils.lerp(-0.18, -0.24, leftRaise), 0.95, true);
          this.straightenLeftWrist();
        }

        if (prog < 0.35) {
          // Anticipation & smooth reach right to the side trouser hip pocket (never down by shins!)
          const r = smooth(prog / 0.35);
          if (!seated) {
            this.addBoneCharDelta('Spine1', 0.04 * r, -0.05 * r, -0.04 * r);
            this.addBoneCharDelta('Head', 0.12 * r, -0.1 * r, 0);
          } else {
            this.setBoneCharPose('Neck', 0.06 * r, -0.06 * r, 0, 0.94);
            this.setBoneCharPose('Head', 0.1 * r, -0.1 * r, 0, 0.94);
          }
          this.setBoneCharPose(
            'RightArm',
            THREE.MathUtils.lerp(seated ? -0.24 : -0.08, seated ? -0.14 : 0.14, r),
            0,
            THREE.MathUtils.lerp(-0.1, -0.22, r),
            1,
            true
          );
          this.setBoneCharPose(
            'RightForeArm',
            THREE.MathUtils.lerp(seated ? -0.82 : -0.24, seated ? -0.62 : -0.62, r),
            0,
            THREE.MathUtils.lerp(0.06, 0.18, r),
            1,
            true
          );
        } else if (prog < 0.6) {
          // Extraction tug clearing pocket lip smoothly upward
          const e = smooth((prog - 0.35) / 0.25);
          if (!seated) {
            this.addBoneCharDelta('Spine1', THREE.MathUtils.lerp(0.04, 0.06, e), THREE.MathUtils.lerp(-0.05, 0, e), THREE.MathUtils.lerp(-0.04, 0, e));
            this.addBoneCharDelta('Head', THREE.MathUtils.lerp(0.12, 0.2, e), THREE.MathUtils.lerp(-0.1, 0, e), 0);
          } else {
            this.setBoneCharPose('Neck', THREE.MathUtils.lerp(0.06, 0.12, e), THREE.MathUtils.lerp(-0.06, 0, e), 0, 0.94);
            this.setBoneCharPose('Head', THREE.MathUtils.lerp(0.1, 0.18, e), THREE.MathUtils.lerp(-0.1, 0, e), 0, 0.94);
          }
          this.setBoneCharPose('RightArm', THREE.MathUtils.lerp(seated ? -0.14 : 0.14, -0.34, e), 0, THREE.MathUtils.lerp(-0.22, -0.1, e), 1, true);
          this.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.62, -1.36, e), THREE.MathUtils.lerp(0, 0.16, e), THREE.MathUtils.lerp(0.18, 0.22, e), 1, true);
        } else {
          // Smooth curved arc up to chest viewing height with natural text-neck gaze!
          const l = smooth((prog - 0.6) / 0.4);
          if (!seated) {
            this.addBoneCharDelta('Spine1', 0.06 + 0.02 * l, 0, 0);
            this.addBoneCharDelta('Neck', 0.14 * l, 0, 0);
            this.addBoneCharDelta('Head', 0.2 + 0.12 * l, 0, 0);
          } else {
            this.setBoneCharPose('Neck', THREE.MathUtils.lerp(0.12, 0.19, l), 0, 0, 0.94);
            this.setBoneCharPose('Head', THREE.MathUtils.lerp(0.18, 0.24, l), 0, 0, 0.95);
          }
          this.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.34, seated ? -0.52 : -0.46, l), THREE.MathUtils.lerp(0, 0.12, l), THREE.MathUtils.lerp(-0.1, 0.08, l), 1, true);
          this.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-1.36, seated ? -2.08 : -1.96, l), THREE.MathUtils.lerp(0.16, 0.26, l), THREE.MathUtils.lerp(0.22, 0.28, l), 1, true);
        }
        this.straightenRightWrist();
      } else if (p.kandyAction === 'phone_doom_scroll') {
        // Real human smartphone doom-scrolling (seated relaxed slouch OR walking stabilized chest-hold + road glances!)
        const seated = p.state === 'sitting';
        const walking = p.state === 'walking';
        // Rhythmic thumb-flick scroll cycle every 1.95s + slow reading posture micro-sway every 5.2s
        const scrollCycle = (t % 1.95) / 1.95;
        const thumbFlick =
          scrollCycle >= 0.72 && scrollCycle < 0.9
            ? Math.sin(((scrollCycle - 0.72) / 0.18) * Math.PI)
            : 0;
        // Occasional amused nod or subtle head-shake at Man Utd scores / AI news (~every 6.5s)
        const reactCycle = (t % 6.5) / 6.5;
        const headReactionYaw =
          reactCycle >= 0.65 && reactCycle < 0.88
            ? Math.sin(((reactCycle - 0.65) / 0.23) * Math.PI * 3) * 0.09
            : Math.sin(t * 0.7) * 0.025;
        // While strolling, briefly glance up every ~4.6s to check path ahead!
        const glanceCycle = (t % 4.6) / 4.6;
        const walkGlanceUp =
          walking && glanceCycle >= 0.78 && glanceCycle < 0.94
            ? Math.sin(((glanceCycle - 0.78) / 0.16) * Math.PI)
            : 0;
        const microSway = Math.sin(t * 1.15);

        if (seated) {
          // Relaxed seated kyphotic reading posture (~36° combined neck/head tilt onto screen!)
          this.setBoneCharPose('Spine', 0.06 + microSway * 0.015, 0, microSway * 0.015, 0.94);
          this.setBoneCharPose('Spine1', 0.09 + microSway * 0.015, 0, 0, 0.94);
          this.setBoneCharPose('Spine2', 0.05, 0, 0, 0.94);
          this.setBoneCharPose('Neck', 0.19, 0, 0, 0.94);
          this.setBoneCharPose('Head', 0.24 + thumbFlick * 0.025, headReactionYaw, 0.02 * microSway, 0.95);
          this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
          // Tighter seated elbows (~80°), left hand gently supporting bottom-left corner while right thumb flicks!
          this.setBoneCharPose('RightArm', -0.52 + microSway * 0.02, 0.12, 0.08, 1, true);
          this.setBoneCharPose('RightForeArm', -2.08 + thumbFlick * 0.09, 0.26, 0.28 + thumbFlick * 0.05, 1, true);
          this.setBoneCharPose('LeftArm', -0.44 - microSway * 0.015, -0.1, -0.06, 0.96, true);
          this.setBoneCharPose('LeftForeArm', -1.82 + thumbFlick * 0.02, -0.22, -0.24, 0.96, true);
          this.straightenLeftWrist();
          this.straightenRightWrist();
        } else {
          // Strolling/standing idle doom-scroll: right arm locked steady in front of chest (no arm swing!),
          // slightly steeper 42° downward gaze with periodic quick look-ahead glances while walking!
          this.addBoneCharDelta('Spine1', 0.07, 0, 0);
          this.setBoneCharPose('Neck', 0.21 - walkGlanceUp * 0.12, 0, 0, 0.9);
          this.setBoneCharPose('Head', 0.27 - walkGlanceUp * 0.22 + thumbFlick * 0.02, headReactionYaw, 0, 0.92);
          this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
          this.setBoneCharPose('RightArm', -0.46 + microSway * 0.02, 0.12, 0.08, 1, true);
          this.setBoneCharPose('RightForeArm', -1.96 + thumbFlick * 0.09, 0.24, 0.26 + thumbFlick * 0.05, 1, true);
          // Dampen left arm slightly while walking so gait looks absorbed in phone
          if (walking) {
            this.setBoneCharPose('LeftArm', -0.14 + Math.sin(t * 4.2) * 0.08, 0, 0.08, 0.55, true);
            this.setBoneCharPose('LeftForeArm', -0.42, 0, 0, 0.55, true);
          } else {
            this.setBoneCharPose('LeftArm', -0.34, -0.08, -0.04, 0.9, true);
            this.setBoneCharPose('LeftForeArm', -1.58, -0.18, -0.2, 0.9, true);
            this.straightenLeftWrist();
          }
          this.straightenRightWrist();
        }
      } else if (p.kandyAction === 'vr_put_on' || p.kandyAction === 'vr_take_off') {
        // Putting on (2.4s) / taking off (2.1s) the Meta Quest 3 VR headset cleanly over head & straps!
        const isPutOn = p.kandyAction === 'vr_put_on';
        const dur = isPutOn ? 2.4 : 2.1;
        const raw = THREE.MathUtils.clamp(t / dur, 0, 1);
        const prog = isPutOn ? raw : 1 - raw;
        const smooth = (x: number) => x * x * (3 - 2 * x);

        if (prog < 0.48) {
          // Lift Meta Quest headset in a wide forward arc (well clear of chin & beard!) while head tilts slightly back!
          const a = smooth(prog / 0.48);
          this.addBoneCharDelta('Spine1', -0.04 * a, 0, 0);
          this.setBoneCharPose('Head', -0.16 * a, 0, 0, 0.9);
          this.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.48, -1.36, a), 0, THREE.MathUtils.lerp(0.04, 0.34, a), 1, true);
          this.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-1.18, -1.98, a), 0, THREE.MathUtils.lerp(-0.08, -0.26, a), 1, true);
          this.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.48, -1.36, a), 0, THREE.MathUtils.lerp(-0.04, -0.34, a), 1, true);
          this.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-1.18, -1.98, a), 0, THREE.MathUtils.lerp(0.08, 0.26, a), 1, true);
        } else if (prog < 0.72) {
          // Settle visor onto face & smooth side arms / rear elastic strap!
          const s = smooth((prog - 0.48) / 0.24);
          const settle = Math.sin(s * Math.PI);
          this.setBoneCharPose('Head', THREE.MathUtils.lerp(-0.16, 0.04, s), 0, 0, 0.92);
          this.setBoneCharPose('LeftArm', -1.36 - settle * 0.08, 0, 0.38, 1, true);
          this.setBoneCharPose('LeftForeArm', -1.98 - settle * 0.36, 0, -0.32, 1, true);
          this.setBoneCharPose('RightArm', -1.36 - settle * 0.08, 0, -0.38, 1, true);
          this.setBoneCharPose('RightForeArm', -1.98 - settle * 0.36, 0, 0.32, 1, true);
        } else {
          // Drop both hands smoothly into VR Ready Box holding left & right Meta Quest Touch controllers!
          const d = smooth((prog - 0.72) / 0.28);
          this.setBoneCharPose('Head', THREE.MathUtils.lerp(0.04, 0.0, d), Math.sin(d * Math.PI) * 0.14, 0, 0.9);
          this.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-1.36, -0.58, d), 0, THREE.MathUtils.lerp(0.38, 0.14, d), 1, true);
          this.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-1.98, -1.58, d), 0, THREE.MathUtils.lerp(-0.32, -0.06, d), 1, true);
          this.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-1.36, -0.58, d), 0, THREE.MathUtils.lerp(-0.38, -0.14, d), 1, true);
          this.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-1.98, -1.58, d), 0, THREE.MathUtils.lerp(0.32, 0.06, d), 1, true);
        }
        this.straightenLeftWrist();
        this.straightenRightWrist();
      } else if (p.kandyAction === 'vr_play') {
        // Joyful, biomechanically-grounded 12s 3-move Meta Quest VR gameplay choreography:
        // Move 1 (0.0-4.5s): Beat-Saber dual rhythm slashing w/ kinetic spine twist & knee bounce
        // Move 2 (4.5-8.0s): 3D virtual world scanning, right-hand aim/trigger + left-hand virtual grab
        // Move 3 (8.0-12.0s): Obstacle crouch-duck squat, lateral dodge & double-controller fist pump!
        const cycle = t % 12.0;
        const smooth = (x: number) => x * x * (3 - 2 * x);

        let hipDrop = 0.04;
        let hipSwayX = 0;
        let kneeFlex = 0.22;
        let torsoPitch = 0.06;
        let torsoYaw = 0;
        let torsoRoll = 0;
        let headPitch = 0;
        let headYaw = 0;
        let lArmX = -0.6;
        let lArmZ = 0.14;
        let lForeX = -1.6;
        let lForeZ = -0.08;
        let rArmX = -0.6;
        let rArmZ = -0.14;
        let rForeX = -1.6;
        let rForeZ = 0.08;

        if (cycle < 4.5) {
          // Move 1: Crisp alternating Beat-Saber diagonal slashes (high-to-low alternating rhythm!)
          const beat = cycle * 3.6;
          const rSwing = Math.sin(beat);
          const lSwing = Math.sin(beat + Math.PI);
          const bounce = Math.abs(Math.sin(beat));
          hipSwayX = Math.sin(beat * 0.5) * 0.045;
          kneeFlex = 0.24 + bounce * 0.14;
          torsoPitch = 0.09;
          torsoYaw = (rSwing - lSwing) * 0.14;
          torsoRoll = Math.sin(beat * 0.5) * 0.06;
          headPitch = -0.04 + Math.sin(beat * 0.5) * 0.05;
          headYaw = torsoYaw * 0.9;

          rArmX = -0.95 - rSwing * 0.68;
          rArmZ = -0.26 - Math.max(0, rSwing) * 0.24;
          rForeX = -1.45 - rSwing * 0.72;
          rForeZ = 0.16 - rSwing * 0.22;

          lArmX = -0.95 - lSwing * 0.68;
          lArmZ = 0.26 + Math.max(0, lSwing) * 0.24;
          lForeX = -1.45 - lSwing * 0.72;
          lForeZ = -0.16 + lSwing * 0.22;
        } else if (cycle < 8.0) {
          // Move 2: Scanning virtual 3D scene + right-hand target aiming (double recoil!) + left-hand virtual grab
          const u = (cycle - 4.5) / 3.5;
          const scanYaw = Math.sin(u * Math.PI * 2.0) * 0.42;
          const scanPitch = -0.14 * Math.sin(u * Math.PI);
          const recoil =
            (u > 0.28 && u < 0.38) || (u > 0.62 && u < 0.72)
              ? Math.sin((((u > 0.5 ? u - 0.62 : u - 0.28) / 0.1)) * Math.PI)
              : 0;
          const leftReach = Math.sin(Math.min(1, Math.max(0, (u - 0.15) / 0.7)) * Math.PI);

          hipSwayX = scanYaw * 0.07;
          kneeFlex = 0.18;
          torsoPitch = 0.05;
          torsoYaw = scanYaw * 0.48;
          headYaw = scanYaw * 0.95;
          headPitch = scanPitch;

          // Right arm extended steadily forward aiming Touch controller + crisp trigger recoil!
          rArmX = -1.38 - recoil * 0.14;
          rArmZ = -0.08 + scanYaw * 0.18;
          rForeX = -1.52 - recoil * 0.2;
          rForeZ = 0.06;

          // Left arm reaches forward & slightly up to press/pull virtual holographic UI!
          lArmX = THREE.MathUtils.lerp(-0.58, -1.24, leftReach);
          lArmZ = THREE.MathUtils.lerp(0.16, 0.22, leftReach);
          lForeX = THREE.MathUtils.lerp(-1.62, -1.78, leftReach);
          lForeZ = -0.14;
        } else {
          // Move 3: Incoming VR wall dodge! Athletic crouch-squat + side lean -> victory double fist-pump!
          const u = (cycle - 8.0) / 4.0;
          if (u < 0.68) {
            const duckPhase = u / 0.68;
            const duck =
              duckPhase < 0.25
                ? smooth(duckPhase / 0.25)
                : duckPhase < 0.72
                  ? 1
                  : 1 - smooth((duckPhase - 0.72) / 0.28);
            const dodgeLean = Math.sin(duckPhase * Math.PI) * 0.16;
            hipSwayX = dodgeLean * 0.45;
            kneeFlex = 0.22 + duck * 0.85;
            torsoPitch = 0.06 + duck * 0.28;
            torsoRoll = dodgeLean;
            torsoYaw = -dodgeLean * 0.5;
            headPitch = -0.18 * duck; // Look forward-up under the virtual wall!
            headYaw = dodgeLean * 0.8;

            // Both controller hands raised in protective guard close to chest/temples
            lArmX = THREE.MathUtils.lerp(-0.62, -1.12, duck);
            lArmZ = THREE.MathUtils.lerp(0.16, 0.26, duck);
            lForeX = THREE.MathUtils.lerp(-1.6, -2.32, duck);
            lForeZ = -0.22;
            rArmX = THREE.MathUtils.lerp(-0.62, -1.12, duck);
            rArmZ = THREE.MathUtils.lerp(-0.16, -0.26, duck);
            rForeX = THREE.MathUtils.lerp(-1.6, -2.32, duck);
            rForeZ = 0.22;
          } else {
            // Victory pop-up & wide double Touch-controller fist pump (strictly clear of Quest visor!)
            const v = (u - 0.68) / 0.32;
            const pump = Math.sin(v * Math.PI * 2.0) * 0.5 + 0.5;
            const rise = Math.sin(v * Math.PI);
            kneeFlex = 0.12;
            torsoPitch = -0.04 * rise;
            headPitch = -0.12 * rise;
            lArmX = -1.55 - pump * 0.38;
            lArmZ = 0.52;
            lForeX = -1.85 - pump * 0.32;
            lForeZ = -0.04;
            rArmX = -1.55 - pump * 0.38;
            rArmZ = -0.52;
            rForeX = -1.85 - pump * 0.32;
            rForeZ = 0.04;
          }
        }

        // Compute exact geometric pelvis drop from thigh/shin flexion so sneaker soles NEVER sink into the floor!
        const thighAng = kneeFlex * 0.68;
        const shinAng = kneeFlex * 0.58;
        hipDrop = Math.min(0.165, 0.39 * (1 - Math.cos(thighAng)) + 0.39 * (1 - Math.cos(shinAng)));

        // Apply athletic VR pelvis drop, knee flexion, spine kinetic chain, head scan & dual controllers!
        this.setHipsCharPosition(
          this.restHipsCharPos.x + hipSwayX,
          this.restHipsCharPos.y - hipDrop,
          this.restHipsCharPos.z,
          1
        );
        this.setBoneCharPose('LeftUpLeg', -thighAng, 0, 0.08, 0.92);
        this.setBoneCharPose('LeftLeg', thighAng + shinAng, 0, 0, 0.92);
        this.setBoneCharPose('RightUpLeg', -thighAng, 0, -0.08, 0.92);
        this.setBoneCharPose('RightLeg', thighAng + shinAng, 0, 0, 0.92);
        this.setBoneCharPose('Spine', torsoPitch * 0.45, torsoYaw * 0.4, torsoRoll * 0.45, 0.94);
        this.setBoneCharPose('Spine1', torsoPitch * 0.55, torsoYaw * 0.6, torsoRoll * 0.55, 0.94);
        this.setBoneCharPose('Spine2', torsoPitch * 0.25, torsoYaw * 0.35, 0, 0.92);
        this.setBoneCharPose('Neck', headPitch * 0.35, headYaw * 0.35, 0, 0.94);
        this.setBoneCharPose('Head', headPitch, headYaw, torsoRoll * 0.3, 0.96);
        this.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
        this.setBoneCharPose('LeftArm', lArmX, 0, lArmZ, 1, true);
        this.setBoneCharPose('LeftForeArm', lForeX, 0, lForeZ, 1, true);
        this.setBoneCharPose('RightArm', rArmX, 0, rArmZ, 1, true);
        this.setBoneCharPose('RightForeArm', rForeX, 0, rForeZ, 1, true);
        this.straightenLeftWrist();
        this.straightenRightWrist();
      } else if (
        p.carriedItem === 'comic_book' ||
        p.carriedItem === 'it_manual' ||
        p.carriedItem === 'sport_book'
      ) {
        // Carried open/closed book rides cleanly in Left hand while walking
        this.setBoneCharPose('LeftArm', -0.34, -0.06, 0.1, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.26, -0.08, 0, 1, true);
        this.straightenLeftWrist();
      } else if (
        p.carriedItem === 'kettle' ||
        p.carriedItem === 'coffee_mug' ||
        p.carriedItem === 'spray_bottle' ||
        p.carriedItem === 'laser_pointer' ||
        p.carriedItem === 'milk_jug' ||
        p.carriedItem === 'cereal_box' ||
        p.carriedItem === 'cereal_bowl' ||
        p.carriedItem === 'milk_and_bowl' ||
        p.carriedItem === 'eggs_and_sausages' ||
        p.carriedItem === 'frying_pan' ||
        p.carriedItem === 'breakfast_plate' ||
        p.carriedItem === 'ham_pack' ||
        p.carriedItem === 'cheese_block' ||
        p.carriedItem === 'bread_loaf' ||
        p.carriedItem === 'lunch_plate_ham' ||
        p.carriedItem === 'lunch_plate_cheese' ||
        p.carriedItem === 'lunch_and_coffee_ham' ||
        p.carriedItem === 'lunch_and_coffee_cheese' ||
        p.carriedItem === 'chicken_and_veg' ||
        p.carriedItem === 'roast_tray_cooked' ||
        p.carriedItem === 'clean_roast_tray' ||
        p.carriedItem === 'dinner_plate' ||
        p.carriedItem === 'clean_dish' ||
        p.carriedItem === 'smartphone' ||
        p.carriedItem === 'vr_gear' ||
        p.carriedItem === 'vr_controllers' ||
        p.carriedItem === 'feather_wand'
      ) {
        this.setBoneCharPose('RightArm', -0.34, 0.06, -0.1, 1, true);
        this.setBoneCharPose('RightForeArm', -1.32, 0.08, 0, 1, true);
        if (
          p.carriedItem === 'milk_and_bowl' ||
          p.carriedItem === 'lunch_and_coffee_ham' ||
          p.carriedItem === 'lunch_and_coffee_cheese' ||
          p.carriedItem === 'vr_gear' ||
          p.carriedItem === 'vr_controllers'
        ) {
          this.setBoneCharPose('LeftArm', -0.34, -0.06, 0.1, 1, true);
          this.setBoneCharPose('LeftForeArm', -1.26, -0.08, 0, 1, true);
          this.straightenLeftWrist();
        }
        this.straightenRightWrist();
      }
    }

    // Keep right wrist steady during active handheld-prop actions too
    if (
      p.mjolnirMode !== 'none' ||
      p.kandyAction === 'drink_coffee' ||
      p.kandyAction === 'fill_kettle' ||
      p.kandyAction === 'spray_bottle' ||
      p.kandyAction === 'laser_pointer' ||
      p.kandyAction === 'feather_tease' ||
      p.kandyAction === 'eat_meal' ||
      p.kandyAction === 'eat_lunch' ||
      p.kandyAction === 'reach_high_cupboard' ||
      p.kandyAction === 'reach_low_cupboard' ||
      p.kandyAction === 'phone_pull_out' ||
      p.kandyAction === 'phone_doom_scroll' ||
      p.kandyAction === 'phone_put_away' ||
      p.kandyAction === 'vr_put_on' ||
      p.kandyAction === 'vr_play' ||
      p.kandyAction === 'vr_take_off'
    ) {
      this.straightenRightWrist();
    }

    // 6b. Toilet Trousers-Down toggle on 3D Avaturn Kandy (hoodie stays on, jeans swap to modest boxers + bunched ankle cuffs!)
    const showTrousersDown = p.trousersDown && !p.isThorCostume && !this.isFullCostumeModel;
    if (showTrousersDown !== this.lastTrousersDown) {
      this.lastTrousersDown = showTrousersDown;
      if (this.outfitSkinnedMesh && this.outfitFullIndex && this.outfitHoodieOnlyIndex) {
        this.outfitSkinnedMesh.geometry.setIndex(
          showTrousersDown ? this.outfitHoodieOnlyIndex : this.outfitFullIndex
        );
      }
      if (this.boxerShortsGroup) {
        this.boxerShortsGroup.visible = showTrousersDown;
      }
      for (const cuff of this.bunchedTrousersGroups) {
        cuff.visible = showTrousersDown;
      }
    }

    // 7. Thor Costume overlays (only on non-costume everyday model; sculpted 3D Thor GLB already has full helmet & cape!)
    if (this.thorTorsoGroup) {
      this.thorTorsoGroup.visible = p.isThorCostume && !this.isFullCostumeModel;
    }
    if (this.thorHeadGroup) {
      this.thorHeadGroup.visible = p.isThorCostume && !this.isFullCostumeModel;
    }
    if (this.thorCapePivot && p.isThorCostume) {
      const airborne = p.scenePose === 'thor_flight' || p.scenePose === 'thor_hover_spin';
      const stormBillow = airborne ? 0.52 : p.mjolnirMode === 'raise' ? 0.38 : isMoving ? 0.24 : 0.08;
      this.thorCapePivot.rotation.x =
        0.12 + stormBillow + Math.sin(p.elapsed * (airborne || p.mjolnirMode === 'raise' ? 16 : 5)) * 0.1;
      this.thorCapePivot.rotation.z =
        Math.cos(p.elapsed * (airborne || p.mjolnirMode === 'raise' ? 12 : 3.5)) * 0.065;
    }

    if (this.mjolnirGroup) {
      const holding = p.mjolnirMode !== 'none';
      this.mjolnirGroup.visible = holding;
      if (holding) {
        const r = p.mjolnirRaiseBlend;
        if (p.scenePose === 'thor_crouch') {
          // Coiled anticipation stance right before jumping — Mjölnir held low/back, NOT spinning!
          this.setBoneCharPose('RightArm', 0.42, 0, -0.34, 1, true);
          this.setBoneCharPose('RightForeArm', -0.45, 0, -0.18, 1, true);
          this.mjolnirGroup.rotation.set(Math.PI - 0.22, 0, -0.2);
        } else if (p.scenePose === 'thor_hover_spin') {
          // Floating at the apex: hold arm proudly out beside shoulder & spin Mjölnir furiously ONLY at the top!
          const spinAng = p.elapsed * 22.0;
          this.setBoneCharPose(
            'RightArm',
            -2.18 + Math.sin(spinAng) * 0.06,
            0.12,
            -0.62 + Math.cos(spinAng) * 0.04,
            1,
            true
          );
          this.setBoneCharPose(
            'RightForeArm',
            -2.36 + Math.cos(spinAng) * 0.08,
            0.08,
            -0.42 + Math.sin(spinAng) * 0.06,
            1,
            true
          );
          this.mjolnirGroup.rotation.set(spinAng, 0.16, -0.22);
        } else {
          this.setBoneCharPose(
            'RightArm',
            THREE.MathUtils.lerp(-0.42, -2.95, r),
            0,
            THREE.MathUtils.lerp(-0.14, -0.12, r),
            1,
            true
          );
          this.setBoneCharPose(
            'RightForeArm',
            THREE.MathUtils.lerp(-1.12, -3.02, r),
            0,
            THREE.MathUtils.lerp(0, -0.06, r),
            1,
            true
          );
          // Hold Mjölnir heroically UPRIGHT with the Uru hammer head ABOVE Kandy's fist,
          // angled slightly off-center (~20° forward & ~10° outward), smoothly cocking skyward on raise (NO spin!)
          this.mjolnirGroup.rotation.set(
            THREE.MathUtils.lerp(Math.PI - 0.1, Math.PI * 1.5 - 0.06, r),
            0,
            THREE.MathUtils.lerp(-0.18, -0.08, r)
          );
          if (r > 0.05) {
            this.addBoneCharDelta('Head', -0.2 * r, 0, 0);
          }
        }
      }
      if (this.mjolnirAuraMat) {
        if (p.isThorCostume && holding) {
          this.mjolnirAuraMat.opacity =
            p.scenePose === 'thor_hover_spin'
              ? 0.58 + Math.abs(Math.sin(p.elapsed * 32)) * 0.4
              : p.mjolnirMode === 'raise'
                ? 0.42 + Math.abs(Math.sin(p.elapsed * 26)) * 0.38
                : 0.16 + Math.abs(Math.sin(p.elapsed * 10)) * 0.12;
        } else {
          this.mjolnirAuraMat.opacity = 0;
        }
      }
    }

    // 8. Set Scene Choreography Poses (thor_crouch, thor_flight, thor_hover_spin, superhero_knee, kiss_paw, salute, look_up, bow, bow_and_toss) + Startled!
    if (p.scenePose === 'thor_crouch') {
      // Deep knee-bend anticipation crouch before rocketing upward into Thor flight!
      this.setHipsCharPosition(0, 0.64, 0, 1);
      this.setBoneCharPose('Spine', 0.32, -0.08, 0, 1);
      this.setBoneCharPose('Spine1', 0.38, -0.1, 0, 1);
      this.setBoneCharPose('Neck', -0.12, 0, 0, 1);
      this.setBoneCharPose('Head', -0.34, 0.08, 0, 1);
      this.setBoneCharPose('LeftUpLeg', -0.94, 0, 0.14, 1);
      this.setBoneCharPose('LeftLeg', 0.44, 0, 0, 1);
      this.setBoneCharPose('RightUpLeg', -0.84, 0, -0.14, 1);
      this.setBoneCharPose('RightLeg', 0.46, 0, 0, 1);
      this.setBoneCharPose('LeftArm', 0.34, 0, 0.42, 1, true);
      this.setBoneCharPose('LeftForeArm', -0.42, 0, 0.32, 1, true);
    } else if (p.scenePose === 'thor_flight' || p.scenePose === 'thor_hover_spin') {
      // Iconic superhero flight leg pose: front left knee raised & bent high forward, right leg extended straight back with pointed toes!
      const sway = p.scenePose === 'thor_hover_spin' ? Math.sin(p.elapsed * 4.6) * 0.06 : 0;
      this.setBoneCharPose('Spine', -0.1, 0, 0, 1);
      this.setBoneCharPose('Spine1', -0.12, 0, 0, 1);
      this.setBoneCharPose('Neck', -0.04, 0, 0, 1);
      this.setBoneCharPose('Head', -0.14, -0.22, 0, 1);
      this.setBoneCharPose('LeftUpLeg', -1.32 + sway, 0.16, 0.24, 1);
      this.setBoneCharPose('LeftLeg', 0.72 + sway * 0.5, 0, -0.06, 1);
      this.setBoneCharPose('LeftFoot', 0.52, 0, 0, 1);
      this.setBoneCharPose('RightUpLeg', 0.38 - sway * 0.5, 0, -0.1, 1);
      this.setBoneCharPose('RightLeg', 0.56, 0, 0, 1);
      this.setBoneCharPose('RightFoot', 0.7, 0, 0, 1);
      this.setBoneCharPose('LeftArm', 0.42, 0, 0.42, 1, true);
      this.setBoneCharPose('LeftForeArm', 0.16, 0, 0.32, 1, true);
    } else if (p.scenePose === 'superhero_knee') {
      this.setHipsCharPosition(0, 0.56, 0, 1);
      this.setBoneCharPose('Spine', 0.36, -0.18, 0.04, 1);
      this.setBoneCharPose('Spine1', 0.42, -0.2, 0.05, 1);
      this.setBoneCharPose('Head', -0.1, 0.22, 0, 1);
      this.setBoneCharPose('LeftUpLeg', -1.38, 0, 0.14, 1);
      this.setBoneCharPose('LeftLeg', 0.04, 0, 0, 1);
      this.setBoneCharPose('RightUpLeg', 0.34, 0, -0.12, 1);
      this.setBoneCharPose('RightLeg', 1.68, 0, 0, 1);
      this.setBoneCharPose('LeftArm', -0.98, 0, 0.12, 1, true);
      this.setBoneCharPose('LeftForeArm', -0.82, 0, 0.08, 1, true);
      this.setBoneCharPose('RightArm', 0.58, 0, -0.58, 1, true);
      this.setBoneCharPose('RightForeArm', 0.25, 0, -0.45, 1, true);
    } else if (p.scenePose === 'kiss_paw') {
      const dip = 0.5 + 0.5 * Math.sin(p.elapsed * 5.2);
      this.setHipsCharPosition(0, 0.66, 0, 1);
      this.setBoneCharPose('Spine', 0.44 + dip * 0.1, 0, 0, 1);
      this.setBoneCharPose('Spine1', 0.54 + dip * 0.12, 0, 0, 1);
      this.setBoneCharPose('Head', 0.35 + dip * 0.1, 0, 0, 1);
      this.setBoneCharPose('LeftUpLeg', -1.16, 0, 0.1, 1);
      this.setBoneCharPose('LeftLeg', 0.04, 0, 0, 1);
      this.setBoneCharPose('RightUpLeg', 0.3, 0, -0.1, 1);
      this.setBoneCharPose('RightLeg', 1.52, 0, 0, 1);
      this.setBoneCharPose('RightArm', -0.85, 0.12, -0.14, 1, true);
      this.setBoneCharPose('RightForeArm', -1.42, 0.14, 0, 1, true);
    } else if (p.scenePose === 'salute') {
      this.addBoneCharDelta('Spine1', -0.04, 0, 0);
      this.setBoneCharPose('RightArm', -1.65, -0.2, -0.58, 1, true);
      this.setBoneCharPose('RightForeArm', -2.55, 0.25, 0.55, 1, true);
    } else if (p.scenePose === 'look_up') {
      this.addBoneCharDelta('Head', -0.52, Math.sin(p.elapsed * 2.5) * 0.1, 0);
    } else if (p.scenePose === 'bow' || p.scenePose === 'bow_and_toss') {
      const bowWave = (1 - Math.cos(p.elapsed * 3.1)) * 0.5;
      const tossWave = Math.max(0, Math.sin(p.elapsed * 3.1 + 0.65));
      if (targetClip !== 'bow') {
        this.addBoneCharDelta('Spine', 0.08 + bowWave * 0.28, 0, 0);
        this.addBoneCharDelta('Spine1', 0.08 + bowWave * 0.32, 0, 0);
        this.addBoneCharDelta('Head', 0.12 + bowWave * 0.22, 0, 0);
      }
      if (p.scenePose === 'bow_and_toss') {
        this.setBoneCharPose('RightArm', -0.55 - tossWave * 1.05, 0, -0.2, 1, true);
        this.setBoneCharPose('LeftArm', -0.45 - tossWave * 0.9, 0, 0.2, 1, true);
        this.setBoneCharPose('RightForeArm', -1.1 - tossWave * 0.65, 0, 0, 1, true);
        this.setBoneCharPose('LeftForeArm', -1.1 - tossWave * 0.65, 0, 0, 1, true);
      }
    } else if (p.isStartled && p.mjolnirMode === 'none' && targetClip !== 'confused') {
      this.setBoneCharPose('LeftArm', -1.35, 0, 0.42, 1, true);
      this.setBoneCharPose('RightArm', -1.35, 0, -0.42, 1, true);
      this.setBoneCharPose('LeftForeArm', -2.25, 0, 0.25, 1, true);
      this.setBoneCharPose('RightForeArm', -2.25, 0, -0.25, 1, true);
    }

    // 9. Expressive Facial Blendshapes (mouthOpen / mouthSmile)
    let targetMouthOpen = 0;
    let targetMouthSmile = 0.14 + Math.sin(p.elapsed * 0.7) * 0.04;
    if (p.isStartled) {
      targetMouthOpen = 0.62;
      targetMouthSmile = 0;
    } else if (p.clip === 'talk') {
      targetMouthOpen =
        0.1 + Math.abs(Math.sin(p.elapsed * 11.2)) * 0.48 * (0.55 + 0.45 * Math.sin(p.elapsed * 3.9));
      targetMouthSmile = 0.28;
    } else if (p.kandyAction === 'drink_coffee') {
      targetMouthOpen = 0.14;
      targetMouthSmile = 0.25;
    } else if (p.isSmoking && p.smokePhase >= 0.44 && p.smokePhase <= 0.72) {
      targetMouthOpen = 0.22;
      targetMouthSmile = 0.08;
    } else if (
      p.kandyAction === 'belly_rub' ||
      p.kandyAction === 'comfort_milo' ||
      p.kandyAction === 'feather_tease'
    ) {
      targetMouthSmile = 0.7;
    } else if (p.isThorCostume || p.isInAwe || p.playBoost) {
      targetMouthSmile = 0.45;
    }

    const morphK = snap ? 1 : 1 - Math.exp(-14 * p.dt);
    this.smoothMouthOpen += (targetMouthOpen - this.smoothMouthOpen) * morphK;
    this.smoothMouthSmile += (targetMouthSmile - this.smoothMouthSmile) * morphK;
    for (const ref of this.morphRefs) {
      const infl = ref.mesh.morphTargetInfluences;
      if (!infl) continue;
      if (ref.mouthOpenIdx >= 0) infl[ref.mouthOpenIdx] = this.smoothMouthOpen;
      if (ref.mouthSmileIdx >= 0) infl[ref.mouthSmileIdx] = this.smoothMouthSmile;
      if (ref.mouthSmileRightIdx >= 0) infl[ref.mouthSmileRightIdx] = this.smoothMouthSmile;
    }

    // 9b. Live Gravity-Aligned Cat Feather Wand String & Feather Plume Physics (evaluated AFTER final arm pose!)
    if (this.heldFeatherWand && this.heldFeatherWand.visible) {
      const teasing = p.kandyAction === 'feather_tease';
      if (teasing) {
        const { whipAwayAmt } = evaluateFeatherPlayCycle(p.kandyActionElapsed);
        this.heldFeatherWand.rotation.set(THREE.MathUtils.lerp(0.24, -0.28, whipAwayAmt), 0, 0);
      } else {
        this.heldFeatherWand.rotation.set(0.08, 0, 0);
      }
      animateHeldCatFeatherWand(
        this.heldFeatherWand,
        teasing ? p.kandyActionElapsed : p.elapsed,
        teasing,
        'kandy'
      );
    }

    // Keep world matrices crisp for socket world-position queries
    _tmpVecB.set(0, 0, 0);
  }
}
