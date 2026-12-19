import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getHumanOutfitSpec, type HumanOutfitId } from '../config/outfits';
import type { AgentActivityState } from '../sim/CharacterAgent';
import type {
  CarriedPropKind,
  KandyRoutineAction,
  MjolnirMode,
  RigClipName,
  ScenePose,
} from './CharacterRig';
import {
  applyGlbHumanOutfitState,
  buildGlbOutfitAttachments,
  partitionGlbOutfitMesh,
  updateSimsPrivacyBlurGroup,
  type GlbOutfitAttachments,
  type PartitionedGlbOutfitMesh,
} from './CharacterOutfitSystem';
import {
  buildFoldedCleanLaundryMesh,
  buildFreshLinensMesh,
  buildLaundryBundleMesh,
  buildOldBedSheetsMesh,
} from './models/bedroomSuite';
import { buildToothbrushMesh } from './models/bathroomSuite';
import { buildLacyParcelPropMesh } from './models/lacyParcel';
import { synthesizeAvaturnFacialMorphs } from './humanoidFacialMorphs';
import { buildDumbbellsPropMesh, buildKettlebellPropMesh } from './models/spareRoomGym';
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
  buildGameControllerMesh,
  buildHandheldGlassesMesh,
  buildMetaQuestControllerMesh,
  buildMetaQuestHeadsetMesh,
  buildSmartphoneMesh,
  buildTvRemoteMesh,
} from './models/gamingTechProps';
import {
  applyHumanActionPose,
  isGlassesInHandDuringClean,
  type HumanPoseContext,
} from './poses';
import { evaluateGymExertion } from './poses/humanGymPoses';
import { evaluateHumanLayeredIdle } from './poses/layeredIdle';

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
  /** Active human wardrobe outfit (V2.61 CharacterOutfitSystem) */
  outfit?: HumanOutfitId;
  /** Animated 3D Sims pixel privacy blur (V2.61 / M5 Shower) */
  privacyBlur?: boolean;
  /** Optional relative peer look-at yaw in radians (-0.42..+0.42) from LayeredIdleSystem. */
  lookAtYaw?: number;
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
  mat: THREE.MeshStandardMaterial,
  isFullCostumeModel = true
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

  // Generic baked single-atlas Meshy character/armor material:
  // Full-costume armor (Thor) keeps satin metallic sheen; everyday Meshy human visitors get warm low-metalness skin/cloth calibration!
  if (key.includes('material_0') || key.includes('baked')) {
    if (isFullCostumeModel) {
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
    } else {
      mat.metalness = Math.min(mat.metalness, 0.08);
      mat.roughness = Math.max(0.55, Math.min(mat.roughness, 0.8));
      if (mat.normalScale) {
        mat.normalScale.multiplyScalar(0.58);
      }
      if (mat.map) {
        mat.emissiveMap = mat.map;
        mat.emissive.setHex(0xfff5ec);
        mat.emissiveIntensity = 0.2;
      }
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
  effortGrimaceIdx: number;
}

const _tmpQuat = new THREE.Quaternion();
const _tmpParentQuat = new THREE.Quaternion();
const _tmpDeltaQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpVecD = new THREE.Vector3();
const _tmpVecE = new THREE.Vector3();
const _tmpMat4 = new THREE.Matrix4();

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
  private rightHandPropAnchor: THREE.Object3D | null = null;
  private leftHandPropAnchor: THREE.Object3D | null = null;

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
  private heldGlassesProp: THREE.Group | null = null;
  private heldGamepadP1: THREE.Group | null = null;
  private heldGamepadP2: THREE.Group | null = null;
  private heldTvRemote: THREE.Group | null = null;
  private heldLaundryBundle: THREE.Group | null = null;
  private heldOldBedSheets: THREE.Group | null = null;
  private heldFreshLinens: THREE.Group | null = null;
  private heldFoldedCleanLaundry: THREE.Group | null = null;
  private heldToothbrush: THREE.Group | null = null;
  private heldDumbbellRight: THREE.Group | null = null;
  private heldDumbbellLeft: THREE.Group | null = null;
  private heldKettlebell: THREE.Group | null = null;
  private heldLacyParcel: THREE.Group | null = null;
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
  private builtInGlassesMeshes: THREE.Object3D[] = [];
  private builtInShoeMeshes: THREE.Mesh[] = [];
  private hasBuiltInGlasses = false;
  private readonly showDefaultGlasses: boolean;
  private glassesGroup: THREE.Group | null = null;
  private sleepingEyelidsGroup: THREE.Group | null = null;
  private eyesClosedState = false;
  private readonly characterId: string;

  // 3D Avaturn outfit partitioning (V2.61 Bigger Wardrobe + toilet trousers-down + Sims privacy blur!)
  private partitionedOutfit: PartitionedGlbOutfitMesh | null = null;
  // Legacy V2.47 quantized-mesh compatibility aliases synced inside `prepareOutfitTrousersSplit`
  protected outfitSkinnedMesh: THREE.SkinnedMesh | null = null;
  protected outfitHoodieOnlyIndex: THREE.BufferAttribute | null = null;
  protected outfitFullIndex: THREE.BufferAttribute | null = null;
  private outfitAttachments: GlbOutfitAttachments | null = null;
  private boxerShortsGroup: THREE.Group | null = null;
  private bunchedTrousersGroups: THREE.Group[] = [];
  private toiletAnkleFoldGroups: THREE.Group[] = [];
  private toiletTrouserMat: THREE.MeshStandardMaterial | null = null;
  private toiletTrouserFoldMat: THREE.MeshStandardMaterial | null = null;
  private lastTrousersDown = false;
  private lastOutfitId: HumanOutfitId = 'default_hoodie_jeans';
  private lastPrivacyBlur = false;
  private lastOutfitThor = false;

  private smoothMouthOpen = 0;
  private smoothMouthSmile = 0.68;
  private smoothEffortGrimace = 0;
  private sitBlend = 0;
  private napBlend = 0;
  private actionBlend = 0;
  private lastPoseAction: KandyRoutineAction = 'none';
  private lastActivePoseElapsed = 0;
  private smoothLookAtYaw = 0;
  private cachedMeshCount = 0;
  private cachedTriCount = 0;

  // Mutable zero-allocation backing state for modular `applyHumanActionPose` evaluators
  private poseStateAction: KandyRoutineAction = 'none';
  private poseStateT = 0;
  private poseStateElapsed = 0;
  private poseStateActivity: AgentActivityState = 'idle';
  private poseStateTargetClip = 'idle';
  private poseStateCarriedItem: CarriedPropKind = 'none';
  private poseStateLunchSipBeat = false;
  private poseStateBlendScale = 1;
  private readonly poseCtx: HumanPoseContext = {
    get action() {
      return 'none' as KandyRoutineAction;
    },
    get t() {
      return 0;
    },
    get elapsed() {
      return 0;
    },
    get state() {
      return 'idle' as AgentActivityState;
    },
    get targetClip() {
      return 'idle';
    },
    get carriedItem() {
      return 'none' as CarriedPropKind;
    },
    get lunchSipBeat() {
      return false;
    },
    get restHipsCharPos() {
      return _tmpVecB;
    },
    setBoneCharPose: () => {},
    addBoneCharDelta: () => {},
    setHipsCharPosition: () => {},
    straightenLeftWrist: () => {},
    straightenRightWrist: () => {},
  };

  private constructor(
    modelRoot: THREE.Object3D,
    bones: Partial<Record<StandardHumanoidBoneName, THREE.Bone>>,
    retargetedClips: Partial<Record<HumanoidClipKey, THREE.AnimationClip>>,
    targetHeight = 1.80,
    extraScale = 1,
    yOffset = 0,
    isFullCostumeModel = false,
    showDefaultGlasses = true,
    characterId = 'kandy'
  ) {
    this.root.name = isFullCostumeModel ? 'HumanoidGlbThorRoot' : 'HumanoidGlbAdapterRoot';
    this.modelRoot = modelRoot;
    this.bones = bones;
    this.isFullCostumeModel = isFullCostumeModel;
    this.showDefaultGlasses = showDefaultGlasses;
    this.characterId = characterId;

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
        this.cachedMeshCount++;
        const geom = obj.geometry;
        if (geom) {
          this.cachedTriCount += geom.index
            ? Math.round(geom.index.count / 3)
            : geom.attributes.position
              ? Math.round(geom.attributes.position.count / 3)
              : 0;
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        if (obj.name.toLowerCase().includes('headwear')) {
          this.headwearMeshes.push(obj);
        }
        if (obj.name.toLowerCase().includes('glasses')) {
          this.hasBuiltInGlasses = true;
          this.builtInGlassesMeshes.push(obj);
        }
        if (obj.name.toLowerCase().includes('shoe')) {
          this.builtInShoeMeshes.push(obj);
        }
        // Gently brighten & calibrate skin/hair/clothing PBR materials for dollhouse lighting FIRST
        // so `prepareOutfitTrousersSplit` copies calibrated `normalScale` & `aoMap` onto `topMat`/`bottomMat`!
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            polishHumanoidMaterial(obj.name, m, this.isFullCostumeModel);
          }
        }

        if (
          !this.isFullCostumeModel &&
          obj instanceof THREE.SkinnedMesh &&
          obj.name.toLowerCase().includes('look') &&
          obj.geometry.index
        ) {
          this.prepareOutfitTrousersSplit(obj);
        }

        // Synthesize smooth GPU smile/brow/open morph targets on Avaturn body meshes & single-mesh Meshy visitors
        if (!this.isFullCostumeModel && obj instanceof THREE.SkinnedMesh) {
          const lowerMeshName = obj.name.toLowerCase();
          if (lowerMeshName.includes('body')) {
            synthesizeAvaturnFacialMorphs(obj);
          } else if (
            !lowerMeshName.includes('look') &&
            !lowerMeshName.includes('hair') &&
            !lowerMeshName.includes('shoe') &&
            !lowerMeshName.includes('glasses') &&
            !lowerMeshName.includes('headwear')
          ) {
            synthesizeAvaturnFacialMorphs(obj, { singleMeshMeshy: true });
          }
        }

        // Collect facial blendshapes (supports ReadyPlayerMe `mouthOpen`/`mouthSmile`, ARKit targets, & synthesized `effortGrimace`)
        const dict = obj.morphTargetDictionary;
        if (dict && obj.morphTargetInfluences) {
          const openIdx = dict['mouthOpen'] ?? dict['jawOpen'] ?? -1;
          const smileIdx = dict['mouthSmile'] ?? dict['mouthSmileLeft'] ?? -1;
          const smileRightIdx = dict['mouthSmileRight'] ?? -1;
          const effortIdx = dict['effortGrimace'] ?? dict['browDownLeft'] ?? -1;
          if (openIdx >= 0 || smileIdx >= 0 || smileRightIdx >= 0 || effortIdx >= 0) {
            this.morphRefs.push({
              mesh: obj,
              mouthOpenIdx: openIdx,
              mouthSmileIdx: smileIdx,
              mouthSmileRightIdx: smileRightIdx,
              effortGrimaceIdx: effortIdx,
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

    // Bind zero-allocation reusable HumanPoseContext delegates to `this`
    const self = this;
    Object.defineProperties(this.poseCtx, {
      action: { get: () => self.poseStateAction },
      t: { get: () => self.poseStateT },
      elapsed: { get: () => self.poseStateElapsed },
      state: { get: () => self.poseStateActivity },
      targetClip: { get: () => self.poseStateTargetClip },
      carriedItem: { get: () => self.poseStateCarriedItem },
      lunchSipBeat: { get: () => self.poseStateLunchSipBeat },
      restHipsCharPos: { get: () => self.restHipsCharPos },
    });
    this.poseCtx.setBoneCharPose = (boneName, rx, ry, rz, weight = 1, isArm = false) => {
      self.setBoneCharPose(
        boneName as StandardHumanoidBoneName,
        rx,
        ry,
        rz,
        weight * self.poseStateBlendScale,
        isArm
      );
    };
    this.poseCtx.addBoneCharDelta = (boneName, dx, dy, dz) => {
      const b = self.poseStateBlendScale;
      self.addBoneCharDelta(boneName as StandardHumanoidBoneName, dx * b, dy * b, dz * b);
    };
    this.poseCtx.setHipsCharPosition = (x, y, z, weight = 1) => {
      self.setHipsCharPosition(x, y, z, weight * self.poseStateBlendScale);
    };
    this.poseCtx.straightenLeftWrist = () => self.straightenLeftWrist(self.poseStateBlendScale);
    this.poseCtx.straightenRightWrist = () => self.straightenRightWrist(self.poseStateBlendScale);
  }

  /** Returns the live skinned skeleton root for the Admin Rig & Action Inspector's SkeletonHelper. */
  getSkeletonRoot(): THREE.Object3D {
    return this.modelRoot;
  }

  /** Live closed-eye sleep state (true while napping or splashing face). */
  get isEyesClosed(): boolean {
    return this.eyesClosedState;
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
    const act = this.clipActions.get(this.activeClipKey);
    return {
      activeClip: this.activeClipKey,
      clipTime: act ? act.time : 0,
      clipDuration: act ? act.getClip().duration : 0,
      actionBlend: this.actionBlend,
      meshCount: this.cachedMeshCount,
      triangleCount: this.cachedTriCount,
    };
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
      characterId?: string;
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

    const inferredCharId =
      options?.characterId ??
      (/suky/i.test(glbUrl)
        ? 'suky'
        : /lacy/i.test(glbUrl)
          ? 'lacy'
          : /hope/i.test(glbUrl)
            ? 'hope'
            : /maggie/i.test(glbUrl)
              ? 'maggie'
              : /max/i.test(glbUrl)
                ? 'max'
                : /gavin/i.test(glbUrl)
                  ? 'gavin'
                  : 'kandy');

    return new HumanoidGlbAdapter(
      modelRoot,
      bones,
      retargeted,
      options?.targetHeight ?? 1.80,
      options?.scale ?? 1,
      options?.yOffset ?? 0,
      options?.isFullCostumeModel ?? false,
      options?.showDefaultGlasses ?? true,
      inferredCharId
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

      // Calibrated closed sleeping eyelids + curved dark lash creases (`◡ ◡`) mounted on Head bone
      // (tucked cleanly behind glasses for Kandy & Lacy; omitted for Gavin whose dark sunglasses cover his eyes).
      const HUMAN_SLEEP_EYES: Record<
        string,
        {
          eyeX: number;
          eyeY: number;
          eyeZ: number;
          rx: number;
          ry: number;
          skinHex: number;
          lashHex: number;
        }
      > = {
        kandy: { eyeX: 0.032, eyeY: 0.082, eyeZ: 0.106, rx: 0.019, ry: 0.014, skinHex: 0xbb7d61, lashHex: 0x261812 },
        suky: { eyeX: 0.034, eyeY: 0.168, eyeZ: 0.117, rx: 0.02, ry: 0.014, skinHex: 0xd89d82, lashHex: 0x1e1310 },
        lacy: { eyeX: 0.04, eyeY: 0.034, eyeZ: 0.252, rx: 0.02, ry: 0.014, skinHex: 0xd89f83, lashHex: 0x241712 },
        hope: { eyeX: 0.042, eyeY: 0.095, eyeZ: 0.147, rx: 0.022, ry: 0.015, skinHex: 0xdca486, lashHex: 0x251812 },
        maggie: { eyeX: 0.037, eyeY: 0.184, eyeZ: 0.116, rx: 0.023, ry: 0.015, skinHex: 0xdc987b, lashHex: 0x2c1d16 },
        max: { eyeX: 0.035, eyeY: 0.158, eyeZ: 0.107, rx: 0.02, ry: 0.014, skinHex: 0xdba084, lashHex: 0x221611 },
      };
      const eyeSpec = !this.isFullCostumeModel ? HUMAN_SLEEP_EYES[this.characterId] : undefined;
      if (eyeSpec) {
        const sleepEyes = new THREE.Group();
        sleepEyes.name = 'GlbHuman_SleepingEyelids';
        sleepEyes.visible = false;
        const lidMat = stdMat(eyeSpec.skinHex, 0.78, 0.0);
        const lashMat = stdMat(eyeSpec.lashHex, 0.55, 0.0);
        const depthZ = 0.0056;
        for (const side of [-1, 1]) {
          // Contoured opaque skin-toned closed eyelid shell covering the entire painted eye cleanly.
          // Note: SphereGeometry hemisphere dome pole is +Y, so with `YXZ` + `rotX = +PI/2`,
          // local Y becomes forward +Z thickness (`depthZ`) and local Z becomes vertical ±Y height (`ry`)!
          const lid = new THREE.Mesh(
            new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
            lidMat
          );
          lid.rotation.order = 'YXZ';
          lid.scale.set(eyeSpec.rx, depthZ, eyeSpec.ry);
          lid.rotation.x = Math.PI * 0.5;
          lid.rotation.y = side * 0.14;
          lid.position.set(side * eyeSpec.eyeX, eyeSpec.eyeY, eyeSpec.eyeZ);
          // Delicate downward-curved closed eyelash crease (`◡`) flush along lower lid rim
          const lashArc = new THREE.Mesh(
            new THREE.TorusGeometry(eyeSpec.rx * 0.72, Math.max(0.0013, eyeSpec.ry * 0.12), 6, 14, Math.PI * 0.76),
            lashMat
          );
          lashArc.rotation.order = 'YXZ';
          lashArc.rotation.y = side * 0.14;
          lashArc.rotation.z = Math.PI + Math.PI * 0.12;
          lashArc.scale.set(1.0, 0.45, 0.45);
          lashArc.position.set(
            side * (eyeSpec.eyeX + Math.sin(0.14) * (depthZ + 0.001)),
            eyeSpec.eyeY - eyeSpec.ry * 0.15,
            eyeSpec.eyeZ + Math.cos(0.14) * (depthZ + 0.001)
          );
          sleepEyes.add(lid, lashArc);
        }
        headBone.add(sleepEyes);
        this.sleepingEyelidsGroup = sleepEyes;
      }

      const eyeY = 0.096;
      const frontZ = 0.114;

      // Sleek bold black rectangular glasses matching Kandy's signature look!
      // Only mount procedural overlay glasses when explicitly requested (`showDefaultGlasses === true`)
      // and the GLB does not already carry built-in glasses or a full costume.
      if (this.showDefaultGlasses && !this.hasBuiltInGlasses && !this.isFullCostumeModel) {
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
        glasses.visible = true;
        headBone.add(glasses);
        this.glassesGroup = glasses;
      }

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
      this.rightHandPropAnchor = anchor;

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

      // 10. V2.60 Held Wireless Console Game Controllers (P1 White/Cyan & P2 Midnight/Amber for 2P Sofa Gaming!)
      const padP1 = buildGameControllerMesh('white');
      padP1.name = 'GlbKandy_GamepadP1';
      padP1.position.set(0.056, 0.012, 0.036);
      padP1.rotation.set(-0.28, Math.PI, -0.38);
      padP1.scale.setScalar(1.06);
      padP1.visible = false;
      anchor.add(padP1);
      this.heldGamepadP1 = padP1;

      const padP2 = buildGameControllerMesh('midnight');
      padP2.name = 'GlbKandy_GamepadP2';
      padP2.position.set(0.056, 0.012, 0.036);
      padP2.rotation.set(-0.28, Math.PI, -0.38);
      padP2.scale.setScalar(1.06);
      padP2.visible = false;
      anchor.add(padP2);
      this.heldGamepadP2 = padP2;

      // 10b. Handheld Matte-Black Smart TV Remote (right palm grip, IR nose aiming straight forward along +Z toward TV!)
      const tvRemote = buildTvRemoteMesh();
      tvRemote.name = 'GlbKandy_TvRemote';
      tvRemote.position.set(0.0, 0.016, 0.016);
      tvRemote.rotation.set(-0.32, 0.0, 0.0);
      tvRemote.visible = false;
      anchor.add(tvRemote);
      this.heldTvRemote = tvRemote;

      // 11. V2.61 Held Worn/Folded Laundry Bundle (centered horizontally between both cradling forearms!)
      const laundry = buildLaundryBundleMesh();
      laundry.name = 'GlbKandy_LaundryBundle';
      laundry.position.set(0.085, 0.025, 0.068);
      laundry.rotation.set(-0.24, 0.18, 0.12);
      laundry.scale.setScalar(0.92);
      laundry.visible = false;
      anchor.add(laundry);
      this.heldLaundryBundle = laundry;

      // V2.62 Held Stripped Old Bed Sheets, Fresh Linens & Warm Folded Clean Laundry Stack!
      const oldSheets = buildOldBedSheetsMesh();
      oldSheets.name = 'GlbKandy_OldBedSheets';
      oldSheets.position.set(0.085, 0.022, 0.072);
      oldSheets.rotation.set(-0.2, 0.12, 0.08);
      oldSheets.scale.setScalar(0.92);
      oldSheets.visible = false;
      anchor.add(oldSheets);
      this.heldOldBedSheets = oldSheets;

      const freshLinens = buildFreshLinensMesh();
      freshLinens.name = 'GlbKandy_FreshLinens';
      freshLinens.position.set(0.085, 0.022, 0.072);
      freshLinens.rotation.set(-0.24, 0.16, 0.1);
      freshLinens.scale.setScalar(0.9);
      freshLinens.visible = false;
      anchor.add(freshLinens);
      this.heldFreshLinens = freshLinens;

      const foldedClean = buildFoldedCleanLaundryMesh();
      foldedClean.name = 'GlbKandy_FoldedCleanLaundry';
      foldedClean.position.set(0.085, 0.022, 0.072);
      foldedClean.rotation.set(-0.24, 0.16, 0.1);
      foldedClean.scale.setScalar(0.9);
      foldedClean.visible = false;
      anchor.add(foldedClean);
      this.heldFoldedCleanLaundry = foldedClean;

      // V2.63 Held Toothbrush (bristle tip angled squarely inward toward center lips matching eat_meal spoon grip!)
      const toothbrush = buildToothbrushMesh();
      toothbrush.name = 'GlbKandy_Toothbrush';
      toothbrush.position.set(0.015, 0.014, 0.025);
      toothbrush.rotation.set(0.18, 1.25, -0.2);
      toothbrush.visible = false;
      anchor.add(toothbrush);
      this.heldToothbrush = toothbrush;

      // V2.64 Right-hand Hex Dumbbell & Two-Handed Cast-Iron Kettlebell!
      const dbRight = buildDumbbellsPropMesh();
      dbRight.name = 'GlbKandy_DumbbellRight';
      dbRight.position.set(0.0, -0.008, 0.02);
      dbRight.visible = false;
      anchor.add(dbRight);
      this.heldDumbbellRight = dbRight;

      const kb = buildKettlebellPropMesh();
      kb.name = 'GlbKandy_Kettlebell';
      kb.position.set(-0.048, -0.012, 0.028);
      kb.visible = false;
      anchor.add(kb);
      this.heldKettlebell = kb;

      // V2.65 Held Cardboard Courier Parcel for Neighbour Lacy (centered squarely inside both cradling palms!)
      const parcel = buildLacyParcelPropMesh();
      parcel.name = 'GlbKandy_LacyParcel';
      parcel.position.set(0.115, 0.032, 0.032);
      parcel.rotation.set(-0.08, 0.1, 0.04);
      parcel.scale.setScalar(0.95);
      parcel.visible = false;
      anchor.add(parcel);
      this.heldLacyParcel = parcel;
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
      this.leftHandPropAnchor = leftAnchor;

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

      // V2.60 Held Eyeglasses prop shown in LeftHand while wiping lenses during `clean_glasses`!
      const heldGlasses = buildHandheldGlassesMesh();
      heldGlasses.name = 'GlbKandy_HeldGlassesClean';
      heldGlasses.position.set(-0.048, 0.018, 0.042);
      heldGlasses.rotation.set(0.28, 0.16, -0.1);
      heldGlasses.visible = false;
      leftAnchor.add(heldGlasses);
      this.heldGlassesProp = heldGlasses;

      // V2.64 Left-hand Hex Dumbbell paired with Right-hand Dumbbell during `dumbbell_curls`!
      const dbLeft = buildDumbbellsPropMesh();
      dbLeft.name = 'GlbKandy_DumbbellLeft';
      dbLeft.position.set(0.0, -0.008, 0.02);
      dbLeft.visible = false;
      leftAnchor.add(dbLeft);
      this.heldDumbbellLeft = dbLeft;
    }

    // ---- SKIN-MATCHED UNDERWEAR, BARE 3D LEGS & BUNCHED ANKLE TROUSER CUFFS (Toilet Trousers-Down on 3D Avaturn Kandy!) ----
    if (!this.isFullCostumeModel && this.partitionedOutfit) {
      const denimMat = stdMat(0x38597a, 0.84, 0.04);
      const denimFoldMat = stdMat(0x2b4560, 0.88, 0.04);
      this.toiletTrouserMat = denimMat;
      this.toiletTrouserFoldMat = denimFoldMat;
      // Matched closely to Avaturn Kandy's real GLB hands & neck warm golden-rose skin tone!
      const bareSkinMat = new THREE.MeshStandardMaterial({
        color: 0xb57a5c,
        roughness: 0.66,
        metalness: 0.0,
        emissive: 0x4a2414,
        emissiveIntensity: 0.09,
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

        // 3 stacked organic rumpled trouser folds bunched cleanly around each ankle right above the shoes!
        // Placed in a dedicated child group so gym shorts & shower mode never sprout ankle trouser cuffs,
        // and tinted dynamically to the active outfit's `bottomHex` (jeans, chinos, black/navy joggers)!
        const ankleFolds = new THREE.Group();
        ankleFolds.name = `GlbKandy_TrouserAnkleFolds_${legKey}`;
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
        ankleFolds.add(fold1, fold2, fold3);
        shinGroup.add(ankleFolds);
        this.toiletAnkleFoldGroups.push(ankleFolds);

        legBone.add(shinGroup);
        this.bunchedTrousersGroups.push(shinGroup);
      }

      // V2.61 Multi-Outfit Wardrobe & Sims Privacy Blur attachments (bare forearms/upper arms/torso/shins, Man Utd crest, slippers, bare feet!)
      this.outfitAttachments = buildGlbOutfitAttachments(
        this.modelRoot,
        this.bones,
        this.builtInShoeMeshes,
        bareSkinMat
      );
    }
  }

  /**
   * Partitions Avaturn's merged outfit `SkinnedMesh` into 5 clean anatomical regions
   * (upper torso, upper sleeves, forearm sleeves, upper legs, lower legs) while keeping
   * legacy `outfitSkinnedMesh`, `outfitFullIndex`, and `outfitHoodieOnlyIndex` fields synced.
   */
  private prepareOutfitTrousersSplit(mesh: THREE.SkinnedMesh): void {
    const partitioned = partitionGlbOutfitMesh(mesh);
    if (!partitioned) return;
    this.partitionedOutfit = partitioned;
    this.outfitSkinnedMesh = mesh;
    this.outfitFullIndex = partitioned.masks.full.index;
    this.outfitHoodieOnlyIndex = partitioned.masks.hoodie_only_toilet.index;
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

  private straightenRightWrist(weight = 1): void {
    const rightHand = this.bones.RightHand;
    if (!rightHand || weight <= 0.001) return;
    const rest = this.restLocalQuat.get(rightHand);
    if (rest) {
      if (weight >= 0.999) rightHand.quaternion.copy(rest);
      else rightHand.quaternion.slerp(rest, weight);
    }
  }

  private straightenLeftWrist(weight = 1): void {
    const leftHand = this.bones.LeftHand;
    if (!leftHand || weight <= 0.001) return;
    const rest = this.restLocalQuat.get(leftHand);
    if (rest) {
      if (weight >= 0.999) leftHand.quaternion.copy(rest);
      else leftHand.quaternion.slerp(rest, weight);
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
    } else if (
      p.kandyAction === 'pilates_exercise' ||
      p.kandyAction === 'dumbbell_curls' ||
      p.kandyAction === 'kettlebell_swings' ||
      p.kandyAction === 'place_parcel'
    ) {
      targetClip = 'idle';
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
    // Brisk Sims 360° spin-change rotation & mini-hop during `change_clothes_spin`!
    let spinHopY = 0;
    let spinYaw = 0;
    if (p.kandyAction === 'change_clothes_spin') {
      const u = Math.min(1, (p.kandyActionElapsed % 1.6) / 1.6);
      if (u > 0.14 && u < 0.78) {
        const s = (u - 0.14) / 0.64;
        const ease = s * s * (3 - 2 * s);
        spinYaw = ease * Math.PI * 2;
        spinHopY = Math.sin(s * Math.PI) * 0.085;
      }
    }
    this.modelRoot.position.y = this.baseModelY + this.sitYOffset + spinHopY;
    this.modelRoot.rotation.y = spinYaw;

    // 2. Clean Natural Upright Sitting Posture Override + Fallback Procedural Sit & Nap!
    // The raw Meshy/Mixamo `sit` clip hunches 45° forward with one floating elbow & one limp dangling arm;
    // keep its grounded seated legs/feet while straightening the spine, opening the chest, leveling gaze,
    // and resting both forearms/hands comfortably on Kandy's thighs/lap (cleanly overridden below by any
    // seated routine action like smoking, coffee, eating, reading, TV, console gaming, phone, or toilet!).
    if (
      usingMocapSit &&
      p.scenePose === 'none' &&
      p.mjolnirMode === 'none' &&
      targetClip !== 'sit_drink'
    ) {
      const breathe = Math.sin(p.elapsed * 1.75) * 0.012;
      const swayZ = Math.sin(p.elapsed * 0.42) * 0.015;
      // Straighten hunched spine into comfortable relaxed upright-reclined sofa/chair posture
      this.setBoneCharPose('Spine', -0.08 + breathe * 0.6, 0, swayZ * 0.5, 1.0);
      this.setBoneCharPose('Spine1', -0.05 + breathe * 0.4, 0, swayZ * 0.4, 1.0);
      this.setBoneCharPose('Spine2', -0.02, 0, swayZ * 0.3, 1.0);
      this.setBoneCharPose('LeftShoulder', 0, 0, 0, 1.0);
      this.setBoneCharPose('RightShoulder', 0, 0, 0, 1.0);

      // Ladylike modest knees-together seated leg posture for skirted/dress visitors
      // (closes the wide Mixamo thigh gap under dresses so skirts drape smoothly and modestly!)
      if (
        this.characterId === 'maggie' ||
        this.characterId === 'lacy' ||
        this.characterId === 'suky'
      ) {
        const kneeAdduct = this.characterId === 'maggie' ? 0.132 : 0.1;
        this.addBoneCharDelta('LeftUpLeg', 0, -kneeAdduct, 0);
        this.addBoneCharDelta('RightUpLeg', 0, kneeAdduct, 0);
        this.addBoneCharDelta('LeftLeg', 0, kneeAdduct * 0.65, 0);
        this.addBoneCharDelta('RightLeg', 0, -kneeAdduct * 0.65, 0);
      }

      if (targetClip === 'sit') {
        const glanceY = Math.sin(p.elapsed * 0.28) * 0.11;
        const headTiltZ = Math.sin(p.elapsed * 0.21) * 0.025;
        const handShift = Math.sin(p.elapsed * 0.55) * 0.022;
        this.setBoneCharPose('Neck', 0.04, glanceY * 0.4, headTiltZ * 0.5, 1.0);
        this.setBoneCharPose('Head', 0.06 + breathe * 0.5, glanceY, headTiltZ, 1.0);
        // Relaxed natural arms: upper arms hang gently beside ribs, elbows softly bent ~68°,
        // forearms angled slightly inward with palms pronated down resting comfortably ON mid-thighs!
        this.setBoneCharPose('LeftArm', 0.02, 0, 0.07, 1.0, true);
        this.setBoneCharPose('LeftForeArm', -1.16 + handShift, -0.95, -0.22, 1.0, true);
        this.straightenLeftWrist(0.92);
        this.setBoneCharPose('RightArm', 0.0, 0, -0.07, 1.0, true);
        this.setBoneCharPose('RightForeArm', -1.20 - handShift * 0.7, 0.92, 0.24, 1.0, true);
        this.straightenRightWrist(0.92);
      }
    }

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
      // Relaxed arms resting palms-down on thighs while seated
      this.setBoneCharPose('LeftArm', 0.02, 0, 0.07, b, true);
      this.setBoneCharPose('LeftForeArm', -1.16, -0.95, -0.22, b, true);
      this.setBoneCharPose('RightArm', 0.0, 0, -0.07, b, true);
      this.setBoneCharPose('RightForeArm', -1.20, 0.92, 0.24, b, true);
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
    const glassesInHand =
      p.kandyAction === 'clean_glasses' &&
      !vrHeadsetWorn &&
      !p.isThorCostume &&
      isGlassesInHandDuringClean(p.kandyActionElapsed);
    if (this.wornVrHeadset) {
      this.wornVrHeadset.visible = vrHeadsetWorn && !p.isThorCostume;
    }
    for (const gm of this.builtInGlassesMeshes) {
      gm.visible = !vrHeadsetWorn && !glassesInHand && !p.isThorCostume;
    }
    if (this.glassesGroup) {
      this.glassesGroup.visible =
        this.showDefaultGlasses &&
        !this.hasBuiltInGlasses &&
        !this.isFullCostumeModel &&
        !vrHeadsetWorn &&
        !glassesInHand;
    }
    if (this.heldGlassesProp) {
      this.heldGlassesProp.visible = glassesInHand;
    }
    const isSofaGameAction =
      p.kandyAction === 'sofa_game_racing' ||
      p.kandyAction === 'sofa_game_fps' ||
      p.kandyAction === 'sofa_game_poker';
    if (this.heldGamepadP1) {
      this.heldGamepadP1.visible =
        p.carriedItem === 'gamepad_p1' || (isSofaGameAction && p.carriedItem !== 'gamepad_p2');
    }
    if (this.heldGamepadP2) {
      this.heldGamepadP2.visible = p.carriedItem === 'gamepad_p2';
    }
    if (this.heldTvRemote) {
      this.heldTvRemote.visible =
        p.carriedItem === 'tv_remote' || p.kandyAction === 'watch_tv';
    }
    if (this.heldLaundryBundle) {
      this.heldLaundryBundle.visible = p.carriedItem === 'laundry_bundle';
    }
    if (this.heldOldBedSheets) {
      this.heldOldBedSheets.visible = p.carriedItem === 'old_bed_sheets';
    }
    if (this.heldFreshLinens) {
      this.heldFreshLinens.visible = p.carriedItem === 'fresh_linens';
    }
    if (this.heldFoldedCleanLaundry) {
      this.heldFoldedCleanLaundry.visible = p.carriedItem === 'folded_clean_laundry';
    }
    if (this.heldToothbrush) {
      this.heldToothbrush.visible =
        p.carriedItem === 'toothbrush' || p.kandyAction === 'brush_teeth';
    }
    const showDumbbells =
      p.carriedItem === 'dumbbells' || p.kandyAction === 'dumbbell_curls';
    if (this.heldDumbbellRight) {
      this.heldDumbbellRight.visible = showDumbbells;
    }
    if (this.heldDumbbellLeft) {
      this.heldDumbbellLeft.visible = showDumbbells;
    }
    if (this.heldKettlebell) {
      this.heldKettlebell.visible =
        p.carriedItem === 'kettlebell' || p.kandyAction === 'kettlebell_swings';
    }
    if (this.heldLacyParcel) {
      this.heldLacyParcel.visible = p.carriedItem === 'lacy_parcel';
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

    // 6. Modular Routine Action Poses with Smooth Entry/Exit Blending (`actionBlend`)!
    const poseGateOpen = p.scenePose === 'none' && p.mjolnirMode === 'none' && !p.isSmoking;
    const blendK = snap ? 1 : 1 - Math.exp(-12 * p.dt);
    if (poseGateOpen && p.kandyAction !== 'none') {
      if (p.kandyAction !== this.lastPoseAction) {
        const enteringFromNone = this.lastPoseAction === 'none';
        this.lastPoseAction = p.kandyAction;
        // Only ramp up from 0 when entering from neutral; chained actions (e.g. phone_pull_out -> phone_doom_scroll,
        // toilet_sit -> toilet_wipe, vr_put_on -> vr_play) keep full weight without dipping back to base clip!
        if (enteringFromNone) {
          this.actionBlend = snap ? 1 : Math.max(this.actionBlend, 0.08);
        } else if (snap) {
          this.actionBlend = 1;
        }
      }
      this.actionBlend += (1 - this.actionBlend) * blendK;
      if (this.actionBlend > 0.994) this.actionBlend = 1;
      this.lastActivePoseElapsed = p.kandyActionElapsed;
    } else {
      this.actionBlend += (0 - this.actionBlend) * blendK;
      if (this.actionBlend < 0.01) {
        this.actionBlend = 0;
        this.lastPoseAction = 'none';
      }
    }

    if (poseGateOpen) {
      let ranModularPose = false;
      if (this.lastPoseAction !== 'none' && this.actionBlend > 0.01) {
        this.poseStateAction = this.lastPoseAction;
        this.poseStateT =
          p.kandyAction === this.lastPoseAction ? p.kandyActionElapsed : this.lastActivePoseElapsed;
        this.poseStateElapsed = p.elapsed;
        this.poseStateActivity = p.state;
        this.poseStateTargetClip = targetClip;
        this.poseStateCarriedItem = p.carriedItem;
        this.poseStateLunchSipBeat = lunchSipBeat;
        this.poseStateBlendScale = this.actionBlend;
        ranModularPose = applyHumanActionPose(this.lastPoseAction, this.poseCtx);
      }

      // Smoothly cross-blend into carried-item hold as an action fades out (zero snap when exiting eat/drink/read/phone!)
      const carryWeight =
        p.kandyAction === 'none'
          ? ranModularPose
            ? Math.max(0, 1 - this.actionBlend)
            : 1
          : ranModularPose
            ? 0
            : 1;

      if (
        carryWeight > 0.01 &&
        (p.carriedItem === 'comic_book' ||
          p.carriedItem === 'it_manual' ||
          p.carriedItem === 'sport_book')
      ) {
        // Carried open/closed book rides cleanly in Left hand while walking
        this.setBoneCharPose('LeftArm', -0.34, -0.06, 0.1, carryWeight, true);
        this.setBoneCharPose('LeftForeArm', -1.26, -0.08, 0, carryWeight, true);
        this.straightenLeftWrist(carryWeight);
      } else if (
        carryWeight > 0.01 &&
        (p.carriedItem === 'kettle' ||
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
          p.carriedItem === 'feather_wand' ||
          p.carriedItem === 'laundry_bundle' ||
          p.carriedItem === 'old_bed_sheets' ||
          p.carriedItem === 'fresh_linens' ||
          p.carriedItem === 'folded_clean_laundry' ||
          p.carriedItem === 'toothbrush' ||
          p.carriedItem === 'tv_remote' ||
          p.carriedItem === 'dumbbells' ||
          p.carriedItem === 'kettlebell' ||
          p.carriedItem === 'lacy_parcel')
      ) {
        this.setBoneCharPose('RightArm', -0.34, 0.06, -0.1, carryWeight, true);
        this.setBoneCharPose('RightForeArm', -1.32, 0.08, 0, carryWeight, true);
        if (
          p.carriedItem === 'milk_and_bowl' ||
          p.carriedItem === 'lunch_and_coffee_ham' ||
          p.carriedItem === 'lunch_and_coffee_cheese' ||
          p.carriedItem === 'vr_gear' ||
          p.carriedItem === 'vr_controllers' ||
          p.carriedItem === 'laundry_bundle' ||
          p.carriedItem === 'old_bed_sheets' ||
          p.carriedItem === 'fresh_linens' ||
          p.carriedItem === 'folded_clean_laundry' ||
          p.carriedItem === 'dumbbells' ||
          p.carriedItem === 'kettlebell' ||
          p.carriedItem === 'lacy_parcel'
        ) {
          this.setBoneCharPose('LeftArm', -0.34, -0.06, 0.1, carryWeight, true);
          this.setBoneCharPose('LeftForeArm', -1.26, -0.08, 0, carryWeight, true);
          this.straightenLeftWrist(carryWeight);
        }
        this.straightenRightWrist(carryWeight);
      }
    }

    // Keep right wrist steady during active handheld-prop actions too (scaled cleanly by actionBlend!)
    if (p.mjolnirMode !== 'none') {
      this.straightenRightWrist(1);
    } else if (
      this.actionBlend > 0.01 &&
      (p.kandyAction === 'drink_coffee' ||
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
        p.kandyAction === 'vr_take_off' ||
        p.kandyAction === 'pc_typing')
    ) {
      this.straightenRightWrist(this.actionBlend);
    }

    // 6b. V2.61 CharacterOutfitSystem + Toilet Trousers-Down + Animated Sims Pixel Privacy Blur
    const desiredOutfit: HumanOutfitId = p.outfit ?? 'default_hoodie_jeans';
    const showTrousersDown = p.trousersDown && !p.isThorCostume && !this.isFullCostumeModel;
    const wantBlur = Boolean(p.privacyBlur) && !p.isThorCostume && !this.isFullCostumeModel;
    if (
      showTrousersDown !== this.lastTrousersDown ||
      desiredOutfit !== this.lastOutfitId ||
      wantBlur !== this.lastPrivacyBlur ||
      p.isThorCostume !== this.lastOutfitThor
    ) {
      this.lastTrousersDown = showTrousersDown;
      this.lastOutfitId = desiredOutfit;
      this.lastPrivacyBlur = wantBlur;
      this.lastOutfitThor = p.isThorCostume;
      applyGlbHumanOutfitState(
        this.partitionedOutfit,
        this.outfitAttachments,
        this.builtInShoeMeshes,
        desiredOutfit,
        showTrousersDown,
        wantBlur,
        p.isThorCostume || this.isFullCostumeModel || !this.partitionedOutfit
      );
      const spec = getHumanOutfitSpec(desiredOutfit);
      const isBareNude = spec.bottomKind === 'bare_nude';
      const hasLongTrousers =
        spec.bottomKind === 'jeans' ||
        spec.bottomKind === 'joggers' ||
        spec.bottomKind === 'chinos';
      if (this.toiletTrouserMat && this.toiletTrouserFoldMat) {
        this.toiletTrouserMat.color.setHex(spec.bottomHex);
        this.toiletTrouserFoldMat.color.setHex(spec.bottomHex).multiplyScalar(0.76);
      }
      if (this.boxerShortsGroup) {
        this.boxerShortsGroup.visible = showTrousersDown && !isBareNude;
      }
      for (const cuff of this.bunchedTrousersGroups) {
        cuff.visible = showTrousersDown && !isBareNude;
      }
      for (const folds of this.toiletAnkleFoldGroups) {
        folds.visible = showTrousersDown && hasLongTrousers;
      }
    }
    updateSimsPrivacyBlurGroup(this.outfitAttachments?.privacyBlur ?? null, p.elapsed);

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

    // 8b. V2.59 Layered Micro-Idle Breathing, Subtle Weight Sway & Room-Aware Peer Look-At!
    const lookK = snap ? 1 : 1 - Math.exp(-6.5 * p.dt);
    const targetLook = p.lookAtYaw ?? 0;
    this.smoothLookAtYaw += (targetLook - this.smoothLookAtYaw) * lookK;
    const humanIdle = evaluateHumanLayeredIdle(
      p.elapsed,
      p.state,
      p.kandyAction,
      this.smoothLookAtYaw,
      p.isSmoking,
      p.scenePose
    );
    if (humanIdle.enabled) {
      this.addBoneCharDelta('Spine1', humanIdle.breatheSpineX, 0, humanIdle.swaySpineZ);
      this.addBoneCharDelta('Spine2', humanIdle.breatheSpineX * 0.6, 0, 0);
      this.addBoneCharDelta('Neck', 0, humanIdle.neckYaw, 0);
      this.addBoneCharDelta('Head', humanIdle.headPitch, humanIdle.headYaw, 0);
    }

    // 9. Expressive Facial Blendshapes (warm resting smile, talking, napping closed eyes, & phase-synced gym exertion!)
    const washFaceRubbing =
      p.kandyAction === 'wash_face' && ((p.kandyActionElapsed % 2.4) / 2.4 >= 0.28 && (p.kandyActionElapsed % 2.4) / 2.4 < 0.8);
    const wantEyesClosed = (p.state === 'napping' && p.scenePose === 'none') || washFaceRubbing;
    this.eyesClosedState = wantEyesClosed;
    if (this.sleepingEyelidsGroup) {
      this.sleepingEyelidsGroup.visible = wantEyesClosed;
    }

    let targetMouthOpen = 0;
    let targetMouthSmile = 0.68 + Math.sin(p.elapsed * 0.65) * 0.05;
    let targetEffortGrimace = 0;
    const gymFace = evaluateGymExertion(p.kandyAction, p.kandyActionElapsed);

    if (p.state === 'napping' && p.scenePose === 'none') {
      targetMouthOpen = 0;
      targetMouthSmile = 0;
    } else if (p.isStartled) {
      targetMouthOpen = 0.62;
      targetMouthSmile = 0;
    } else if (gymFace.active) {
      // Realistic exercise exertion: determined furrowed brow + clenched jaw on hard reps & heavy panting!
      targetMouthOpen = gymFace.breathOpen;
      targetMouthSmile = gymFace.smile;
      targetEffortGrimace = gymFace.effort;
    } else if (
      p.kandyAction === 'spray_bottle' ||
      p.kandyAction === 'arcade_moan' ||
      p.kandyAction === 'cough'
    ) {
      targetMouthOpen = p.kandyAction === 'cough' ? 0.45 : 0.16;
      targetMouthSmile = 0.04;
      targetEffortGrimace = p.kandyAction === 'cough' ? 0.55 : 0.35;
    } else if (p.clip === 'talk' || p.kandyAction === 'take_shower') {
      targetMouthOpen =
        0.1 + Math.abs(Math.sin(p.elapsed * 11.2)) * 0.48 * (0.55 + 0.45 * Math.sin(p.elapsed * 3.9));
      targetMouthSmile = 0.72;
    } else if (p.kandyAction === 'brush_teeth') {
      // Open mouth cleanly during brushing beats so the toothbrush bristle head brushes teeth inside mouth!
      const spitBeat = (p.kandyActionElapsed % 4.6) > 3.7;
      targetMouthOpen = spitBeat ? 0.24 : 0.36;
      targetMouthSmile = spitBeat ? 0.1 : 0.14;
    } else if (
      p.kandyAction === 'drink_coffee' ||
      p.kandyAction === 'eat_meal' ||
      p.kandyAction === 'eat_lunch'
    ) {
      targetMouthOpen = 0.14;
      targetMouthSmile = 0.68;
    } else if (p.isSmoking && p.smokePhase >= 0.44 && p.smokePhase <= 0.72) {
      targetMouthOpen = 0.22;
      targetMouthSmile = 0.28;
    } else if (
      p.kandyAction === 'belly_rub' ||
      p.kandyAction === 'comfort_milo' ||
      p.kandyAction === 'feather_tease' ||
      p.kandyAction === 'arcade_cheer' ||
      p.kandyAction === 'vr_play' ||
      p.kandyAction === 'sofa_game_racing' ||
      p.kandyAction === 'sofa_game_fps' ||
      p.kandyAction === 'sofa_game_poker' ||
      p.kandyAction === 'play_arcade'
    ) {
      targetMouthSmile = 0.96;
    } else if (p.kandyAction === 'toilet_sit') {
      targetMouthSmile = 0.36;
    } else if (p.isThorCostume || p.isInAwe || p.playBoost) {
      targetMouthSmile = 0.85;
    }

    const morphK = snap ? 1 : 1 - Math.exp(-14 * p.dt);
    this.smoothMouthOpen += (targetMouthOpen - this.smoothMouthOpen) * morphK;
    this.smoothMouthSmile += (targetMouthSmile - this.smoothMouthSmile) * morphK;
    this.smoothEffortGrimace += (targetEffortGrimace - this.smoothEffortGrimace) * morphK;
    for (const ref of this.morphRefs) {
      const infl = ref.mesh.morphTargetInfluences;
      if (!infl) continue;
      if (ref.mouthOpenIdx >= 0) infl[ref.mouthOpenIdx] = this.smoothMouthOpen;
      if (ref.mouthSmileIdx >= 0) infl[ref.mouthSmileIdx] = this.smoothMouthSmile;
      if (ref.mouthSmileRightIdx >= 0) infl[ref.mouthSmileRightIdx] = this.smoothMouthSmile;
      if (ref.effortGrimaceIdx >= 0) infl[ref.effortGrimaceIdx] = this.smoothEffortGrimace;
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

    // 9c. Live FK-Aligned Toothbrush Bristle-to-Mouth & Centered Two-Handed Kettlebell Pendulum (evaluated AFTER final arm pose!)
    if (this.heldToothbrush && this.heldToothbrush.visible && this.rightHandPropAnchor) {
      const cycle = p.kandyActionElapsed % 4.6;
      const spitDip = p.kandyAction === 'brush_teeth' && cycle > 3.7 ? Math.sin(((cycle - 3.7) / 0.9) * Math.PI) : 0;
      if (p.kandyAction === 'brush_teeth' && spitDip < 0.35) {
        this.root.updateMatrixWorld(true);
        this.rightHandPropAnchor.getWorldPosition(_tmpVecA);
        this.mouthSocket.getWorldPosition(_tmpVecB);
        // Subtle lateral brush sweep right inside open mouth opening (2.4cm below mouthSocket nose-base!)
        const scrubOffset = Math.sin(p.kandyActionElapsed * 17.5) * 0.012;
        _tmpVecB.x += scrubOffset;
        _tmpVecB.y -= 0.024;
        // Aim toothbrush +Z (bristle head at z = +0.166m) directly from right palm grip straight onto mouthSocket!
        _tmpVecC.copy(_tmpVecB).sub(_tmpVecA);
        const distToMouth = _tmpVecC.length();
        if (distToMouth > 0.03) {
          _tmpVecC.multiplyScalar(1 / distToMouth);
          // Place handle grip slightly shifted along aim axis so bristle tip (z=+0.166m) meets mouth surface cleanly
          const pullBack = THREE.MathUtils.clamp(distToMouth - 0.162, -0.025, 0.035);
          _tmpVecD.copy(_tmpVecA).addScaledVector(_tmpVecC, pullBack);
          this.rightHandPropAnchor.worldToLocal(_tmpVecD);
          this.heldToothbrush.position.copy(_tmpVecD);

          this.rightHandPropAnchor.getWorldQuaternion(_tmpParentQuat).invert();
          _tmpVecE.copy(_tmpVecC).applyQuaternion(_tmpParentQuat).normalize();
          _tmpQuat.setFromUnitVectors(_tmpVecA.set(0, 0, 1), _tmpVecE);
          this.heldToothbrush.quaternion.copy(_tmpQuat);
        }
      } else {
        this.heldToothbrush.position.set(0.015, 0.014, 0.025);
        this.heldToothbrush.rotation.set(0.18, 1.25, -0.2);
      }
    }

    if (
      this.heldKettlebell &&
      this.heldKettlebell.visible &&
      this.rightHandPropAnchor &&
      this.leftHandPropAnchor
    ) {
      if (p.kandyAction === 'kettlebell_swings') {
        this.root.updateMatrixWorld(true);
        // Center handle midpoint strictly between Left & Right palms (`x = 0.000`)!
        this.rightHandPropAnchor.getWorldPosition(_tmpVecA);
        this.leftHandPropAnchor.getWorldPosition(_tmpVecB);
        _tmpVecC.copy(_tmpVecA).add(_tmpVecB).multiplyScalar(0.5);
        // Pendulum axis: extends straight outward from shoulder midpoint through hands midpoint (centrifugal swing!)
        const shL = this.bones.LeftArm;
        const shR = this.bones.RightArm;
        if (shL && shR) {
          shL.getWorldPosition(_tmpVecD);
          shR.getWorldPosition(_tmpVecE);
          _tmpVecD.add(_tmpVecE).multiplyScalar(0.5);
          _tmpVecE.copy(_tmpVecC).sub(_tmpVecD).normalize();
        } else {
          _tmpVecE.set(0, -1, 0);
        }
        // Build clean world basis: X along Left->Right handle bar, -Y along pendulum outward axis (`armDir`), Z cross!
        _tmpVecD.copy(_tmpVecB).sub(_tmpVecA);
        if (_tmpVecD.lengthSq() > 1e-5) {
          _tmpVecD.normalize();
        } else {
          _tmpVecD.set(1, 0, 0);
        }
        // In `buildKettlebellPropMesh()`, handle spans along X and cast-iron sphere hangs at -Y!
        // So local +Y points BACK toward shoulders (`-_tmpVecE`), local +X points toward left hand (`_tmpVecD`).
        const upAxis = _tmpVecA.copy(_tmpVecE).negate();
        const fwdAxis = _tmpVecB.crossVectors(_tmpVecD, upAxis).normalize();
        const orthoX = _tmpVecD.crossVectors(upAxis, fwdAxis).normalize();
        _tmpMat4.makeBasis(orthoX, upAxis, fwdAxis);
        _tmpQuat.setFromRotationMatrix(_tmpMat4);

        this.rightHandPropAnchor.getWorldQuaternion(_tmpParentQuat).invert();
        this.heldKettlebell.quaternion.copy(_tmpParentQuat).multiply(_tmpQuat);
        // Convert world hand-midpoint `_tmpVecC` into rightHandPropAnchor local position
        this.rightHandPropAnchor.worldToLocal(_tmpVecC);
        this.heldKettlebell.position.copy(_tmpVecC);
      } else {
        this.heldKettlebell.position.set(-0.048, -0.012, 0.028);
        this.heldKettlebell.rotation.set(0, 0, 0);
      }
    }

    // Keep world matrices crisp for socket world-position queries
    _tmpVecB.set(0, 0, 0);
  }

  /**
   * Restores original GLB materials onto live meshes (so `disposeObject3D(this.root)` frees them
   * cleanly without leaking detached WebP textures) and disposes all outfit-cloned materials/textures!
   */
  disposeExtraResources(): void {
    if (this.partitionedOutfit) {
      this.partitionedOutfit.mesh.material = this.partitionedOutfit.originalMaterial;
      this.partitionedOutfit.mesh.geometry.setIndex(this.partitionedOutfit.masks.full.index);
      this.partitionedOutfit.lumMap?.dispose();
      this.partitionedOutfit.gymVestLumMap?.dispose();
      this.partitionedOutfit.topMat.dispose();
      this.partitionedOutfit.bottomMat.dispose();
      this.partitionedOutfit = null;
    }
    if (this.outfitAttachments) {
      for (const [sm, orig] of this.outfitAttachments.originalShoeMats.entries()) {
        sm.material = orig;
      }
      this.outfitAttachments.originalShoeMats.clear();
      this.outfitAttachments.shoeAltMat.dispose();
      this.outfitAttachments.gymShortTrimMat.dispose();
      this.outfitAttachments.shortSleeveCuffMat.dispose();
      this.outfitAttachments.tshirtCollarMat.dispose();
      this.outfitAttachments.slipperCuffMat.dispose();
      this.outfitAttachments.manUtdBackPrintTex?.dispose();
      this.outfitAttachments = null;
    }
  }
}
