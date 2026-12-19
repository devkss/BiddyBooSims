import * as THREE from 'three';
import { CHARACTER_ASSET_MANIFEST } from '../config/assetManifest';
import { getSimConfig } from '../config/simConfig';
import {
  getCastDescriptor,
  type CastMemberId,
  type CoreResidentId,
  type RigDescriptor,
} from '../config/castRegistry';
import { getHumanOutfitSpec, type HumanOutfitId } from '../config/outfits';
import type { AgentActivityState } from '../sim/CharacterAgent';
import { updateSimsPrivacyBlurGroup } from './CharacterOutfitSystem';
import {
  buildFoldedCleanLaundryMesh,
  buildFreshLinensMesh,
  buildLaundryBundleMesh,
  buildOldBedSheetsMesh,
} from './models/bedroomSuite';
import { buildToothbrushMesh } from './models/bathroomSuite';
import { buildLacyParcelPropMesh } from './models/lacyParcel';
import { buildDumbbellsPropMesh, buildKettlebellPropMesh } from './models/spareRoomGym';
import type { ClassicRigRefs } from './classic/ClassicCharacterBuilders';
import { getSparkleTexture, stdMat } from './classic/classicMaterials';
import { getSharedGltfLoader } from './gltfAssetPool';
import { disposeObject3D } from './resourceManager';
import {
  animateHeldCatFeatherWand,
  buildCoffeeMugMesh,
  buildHeldCatFeatherWandMesh,
  buildKettleMesh,
  buildMiloBallMesh,
  buildMiloBlanketMesh,
  buildMiloTeddyMesh,
  buildMiloTugRopeMesh,
  evaluateFeatherPlayCycle,
} from './models/householdProps';
import { buildOpenBookMesh, type BookGenre } from './models/arcadeAndBookshelf';
import {
  buildGameControllerMesh,
  buildHandheldGlassesMesh,
  buildMetaQuestControllerMesh,
  buildMetaQuestHeadsetMesh,
  buildSmartphoneMesh,
  buildTvRemoteMesh,
} from './models/gamingTechProps';
import { isGlassesInHandDuringClean } from './poses';
import {
  evaluateBicepCurlRep,
  evaluateGymExertion,
  evaluateKettlebellSwingPhase,
  evaluatePressUpRep,
} from './poses/humanGymPoses';
import {
  evaluateHumanLayeredIdle,
  evaluatePetWakeStretch,
  evaluateQuadrupedLayeredIdle,
  PET_WAKE_STRETCH_DURATION,
} from './poses/layeredIdle';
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
import { HumanoidGlbAdapter } from './HumanoidGlbAdapter';
import { QuadrupedGlbAdapter } from './QuadrupedGlbAdapter';

const _tmpCarryWorld = new THREE.Vector3();
const _tmpLunchArmQ = new THREE.Quaternion();
const _tmpLunchPartQ = new THREE.Quaternion();
const _tmpLunchDesQ = new THREE.Quaternion();
const _tmpLunchEuler = new THREE.Euler();

export type RigClipName = 'idle' | 'walk' | 'climb' | 'sit' | 'nap' | 'eat' | 'talk';
export type HouseholdCharacterId = CoreResidentId;
export type CharacterRigId = CastMemberId;
export type CarriedPropKind =
  | 'none'
  | 'milo_blanket'
  | 'milo_ball'
  | 'milo_teddy'
  | 'milo_tug_rope'
  | 'coffee_mug'
  | 'kettle'
  | 'spray_bottle'
  | 'laser_pointer'
  | 'comic_book'
  | 'it_manual'
  | 'sport_book'
  | 'milk_jug'
  | 'cereal_box'
  | 'cereal_bowl'
  | 'milk_and_bowl'
  | 'eggs_and_sausages'
  | 'frying_pan'
  | 'breakfast_plate'
  | 'ham_pack'
  | 'cheese_block'
  | 'bread_loaf'
  | 'lunch_plate_ham'
  | 'lunch_plate_cheese'
  | 'lunch_and_coffee_ham'
  | 'lunch_and_coffee_cheese'
  | 'chicken_and_veg'
  | 'roast_tray_cooked'
  | 'clean_roast_tray'
  | 'dinner_plate'
  | 'clean_dish'
  | 'smartphone'
  | 'vr_gear'
  | 'vr_controllers'
  | 'feather_wand'
  | 'gamepad_p1'
  | 'gamepad_p2'
  | 'tv_remote'
  | 'laundry_bundle'
  | 'old_bed_sheets'
  | 'fresh_linens'
  | 'folded_clean_laundry'
  | 'toothbrush'
  | 'dumbbells'
  | 'kettlebell'
  | 'lacy_parcel';
export type KandyRoutineAction =
  | 'none'
  | 'pull_trousers_down'
  | 'toilet_sit'
  | 'toilet_wipe'
  | 'pull_trousers_up'
  | 'toilet_flush'
  | 'toilet_pee'
  | 'wash_hands'
  | 'fill_kettle'
  | 'drink_coffee'
  | 'spray_bottle'
  | 'laser_pointer'
  | 'clean_tp'
  | 'belly_rub'
  | 'comfort_milo'
  | 'play_arcade'
  | 'arcade_cheer'
  | 'arcade_moan'
  | 'read_book'
  | 'reach_high_cupboard'
  | 'reach_low_cupboard'
  | 'cook_hob'
  | 'eat_meal'
  | 'eat_lunch'
  | 'wash_dishes'
  | 'phone_pull_out'
  | 'phone_doom_scroll'
  | 'phone_put_away'
  | 'vr_put_on'
  | 'vr_play'
  | 'vr_take_off'
  | 'feather_tease'
  | 'pc_typing'
  | 'groom_beard'
  | 'scratch_head'
  | 'clean_glasses'
  | 'scratch_bum'
  | 'cough'
  | 'watch_tv'
  | 'sofa_game_racing'
  | 'sofa_game_fps'
  | 'sofa_game_poker'
  | 'browse_wardrobe'
  | 'change_clothes_spin'
  | 'toss_hamper'
  | 'strip_bed_sheets'
  | 'make_bed_sheets'
  | 'load_unload_washer'
  | 'put_away_dresser'
  | 'wash_face'
  | 'brush_teeth'
  | 'take_shower'
  | 'pilates_exercise'
  | 'press_ups'
  | 'burpees'
  | 'dumbbell_curls'
  | 'kettlebell_swings'
  | 'carry_parcel'
  | 'place_parcel';
export type MiloRoutineAction =
  | 'none'
  | 'teddy_hump'
  | 'happy_prance'
  | 'belly_roll'
  | 'belly_roll_bliss'
  | 'affection_nuzzle'
  | 'tug_pull'
  | 'tug_dragged_upside_down'
  | 'sulk'
  | 'swat_recoil'
  | 'blanket_cower'
  | 'feather_tease';
export type CatRoutineAction =
  | 'none'
  | 'tp_bat'
  | 'tp_pounce'
  | 'laser_crouch'
  | 'paw_swipe'
  | 'scold_swat'
  | 'protect_milo'
  | 'warn_rani'
  | 'mirror_admire'
  | 'mirror_pee'
  | 'belly_roll'
  | 'belly_roll_bliss'
  | 'affection_nuzzle'
  | 'tug_pull'
  | 'feather_pounce'
  | 'feather_disdain'
  | 'watch_washer';
export type MjolnirMode = 'none' | 'carry' | 'raise';
export type CostumeKind =
  | 'normal'
  | 'thor'
  | 'greek_goddess'
  | 'toasted_crisp'
  | 'speedster'
  | 'security_commander'
  | 'superdog';
export type ScenePose =
  | 'none'
  | 'bipedal_touch'
  | 'bow'
  | 'bow_and_toss'
  | 'salute'
  | 'speed_run'
  | 'super_fly'
  | 'look_up'
  | 'superhero_knee'
  | 'thor_crouch'
  | 'thor_flight'
  | 'thor_hover_spin'
  | 'extend_paw'
  | 'kiss_paw';

/** Canonical option arrays shared by the Admin Rig & Action Inspector (zero duplicated drift!). */
export const ALL_ACTIVITY_STATES: readonly AgentActivityState[] = [
  'idle',
  'walking',
  'climbing_up',
  'climbing_down',
  'sitting',
  'napping',
  'eating',
  'standing_use',
  'talking',
];

export const ALL_KANDY_ACTIONS: readonly KandyRoutineAction[] = [
  'none',
  'pc_typing',
  'watch_tv',
  'sofa_game_racing',
  'sofa_game_fps',
  'sofa_game_poker',
  'browse_wardrobe',
  'change_clothes_spin',
  'toss_hamper',
  'strip_bed_sheets',
  'make_bed_sheets',
  'load_unload_washer',
  'put_away_dresser',
  'wash_face',
  'brush_teeth',
  'take_shower',
  'pilates_exercise',
  'press_ups',
  'burpees',
  'dumbbell_curls',
  'kettlebell_swings',
  'carry_parcel',
  'place_parcel',
  'groom_beard',
  'scratch_head',
  'clean_glasses',
  'scratch_bum',
  'cough',
  'pull_trousers_down',
  'toilet_sit',
  'toilet_wipe',
  'pull_trousers_up',
  'toilet_flush',
  'toilet_pee',
  'wash_hands',
  'fill_kettle',
  'drink_coffee',
  'spray_bottle',
  'laser_pointer',
  'clean_tp',
  'belly_rub',
  'comfort_milo',
  'play_arcade',
  'arcade_cheer',
  'arcade_moan',
  'read_book',
  'reach_high_cupboard',
  'reach_low_cupboard',
  'cook_hob',
  'eat_meal',
  'eat_lunch',
  'wash_dishes',
  'phone_pull_out',
  'phone_doom_scroll',
  'phone_put_away',
  'vr_put_on',
  'vr_play',
  'vr_take_off',
  'feather_tease',
];

export const ALL_CAT_ACTIONS: readonly CatRoutineAction[] = [
  'none',
  'tp_bat',
  'tp_pounce',
  'laser_crouch',
  'paw_swipe',
  'scold_swat',
  'protect_milo',
  'warn_rani',
  'mirror_admire',
  'mirror_pee',
  'belly_roll',
  'belly_roll_bliss',
  'affection_nuzzle',
  'tug_pull',
  'feather_pounce',
  'feather_disdain',
  'watch_washer',
];

export const ALL_MILO_ACTIONS: readonly MiloRoutineAction[] = [
  'none',
  'teddy_hump',
  'happy_prance',
  'belly_roll',
  'belly_roll_bliss',
  'affection_nuzzle',
  'tug_pull',
  'tug_dragged_upside_down',
  'sulk',
  'swat_recoil',
  'blanket_cower',
  'feather_tease',
];

export const ALL_CARRIED_PROPS: readonly CarriedPropKind[] = [
  'none',
  'laundry_bundle',
  'old_bed_sheets',
  'fresh_linens',
  'folded_clean_laundry',
  'toothbrush',
  'dumbbells',
  'kettlebell',
  'lacy_parcel',
  'gamepad_p1',
  'gamepad_p2',
  'tv_remote',
  'feather_wand',
  'smartphone',
  'vr_gear',
  'vr_controllers',
  'comic_book',
  'it_manual',
  'sport_book',
  'coffee_mug',
  'kettle',
  'spray_bottle',
  'laser_pointer',
  'milk_jug',
  'cereal_box',
  'cereal_bowl',
  'milk_and_bowl',
  'eggs_and_sausages',
  'frying_pan',
  'breakfast_plate',
  'ham_pack',
  'cheese_block',
  'bread_loaf',
  'lunch_plate_ham',
  'lunch_plate_cheese',
  'lunch_and_coffee_ham',
  'lunch_and_coffee_cheese',
  'chicken_and_veg',
  'roast_tray_cooked',
  'clean_roast_tray',
  'dinner_plate',
  'clean_dish',
  'milo_blanket',
  'milo_ball',
  'milo_teddy',
  'milo_tug_rope',
];

export const ALL_SCENE_POSES: readonly ScenePose[] = [
  'none',
  'bipedal_touch',
  'bow',
  'bow_and_toss',
  'salute',
  'speed_run',
  'super_fly',
  'look_up',
  'superhero_knee',
  'thor_crouch',
  'thor_flight',
  'thor_hover_spin',
  'extend_paw',
  'kiss_paw',
];

export const ALL_COSTUMES: readonly CostumeKind[] = [
  'normal',
  'thor',
  'greek_goddess',
  'toasted_crisp',
  'speedster',
  'security_commander',
  'superdog',
];

export interface RigInspectorDebugInfo {
  mode: '3d_glb' | 'classic';
  activeClip: string;
  clipTime: number;
  clipDuration: number;
  actionBlend: number;
  actionElapsed: number;
  meshCount: number;
  triangleCount: number;
}

export interface BuiltClassicRigResult {
  mesh: THREE.Group;
  clips: Record<RigClipName, THREE.AnimationClip>;
  refs: ClassicRigRefs;
}

export type ClassicCharacterBuilderFn = (id: CharacterRigId) => BuiltClassicRigResult;

let syncClassicBuilder: ClassicCharacterBuilderFn | null = null;

/**
 * Registers an optional synchronous Classic procedural rig builder (used in Vitest setup
 * so unit tests can inspect classic rigs synchronously while production browser builds
 * code-split `ClassicCharacterBuilders` behind dynamic `import()`).
 */
export function registerClassicCharacterBuilder(fn: ClassicCharacterBuilderFn | null): void {
  syncClassicBuilder = fn;
}

export interface CharacterRigOptions {
  /** Defer loading even the everyday base GLB until `ensureBaseGlbLoaded()` is called (used for hidden visiting Ginger). */
  deferGlbLoad?: boolean;
}

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly headSocket = new THREE.Object3D();

  private rigContainer = new THREE.Group();
  private classicVisualMesh: THREE.Group | null = null;
  private classicRigPromise: Promise<void> | null = null;
  private glbAdapter: HumanoidGlbAdapter | null = null;
  private thorGlbAdapter: HumanoidGlbAdapter | null = null;
  private quadGlbAdapter: QuadrupedGlbAdapter | null = null;
  private costumeQuadGlbAdapter: QuadrupedGlbAdapter | null = null;
  private glbPilotEnabled = true;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<RigClipName, THREE.AnimationAction>();
  private currentClip: RigClipName = 'idle';
  private characterId: CharacterRigId;
  private readonly descriptor: RigDescriptor;
  private readonly isHumanoid: boolean;

  /** Optional callback fired when a zero-risk external GLB pilot finishes loading */
  onGlbPilotReady?: () => void;

  // Movement-driven celestial glow & spin for Raja & Billie's angel halos (+ Billie Police Red/Blue Halo!)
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
  private haloBaseY = 0;
  private haloGlowAmount = 0;
  private haloSpinRate = 0;
  private haloSpinAngle = 0;

  // Movement-driven royal sparkle for Queen Rani's tiara
  private tiaraGoldMat: THREE.MeshStandardMaterial | null = null;
  private tiaraGemMat: THREE.MeshStandardMaterial | null = null;
  private tiaraSparkles: Array<{ sprite: THREE.Sprite; anchor: THREE.Vector3 }> = [];
  private tiaraActivity = 0;
  private tiaraPhase = 0;

  // Lightweight carried-prop socket (Milo blanket/ball/teddy, Kandy/visitor coffee mug) & smoking VFX
  readonly carrySocket = new THREE.Group();
  private carriedItem: CarriedPropKind = 'none';
  private carriedMeshes: Partial<Record<Exclude<CarriedPropKind, 'none'>, THREE.Group>> = {};
  private smokingGroup: THREE.Group | null = null;
  private cigaretteEmberMat: THREE.MeshStandardMaterial | null = null;
  private smokePuffs: THREE.Mesh[] = [];
  private smokeRings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
    active: boolean;
    origin: THREE.Vector3;
    vel: THREE.Vector3;
  }> = [];
  private smokeCycleTimer = 0;
  private smokeRingCount = 0;
  private exhaledInCycle = false;
  private isSmoking = false;
  private tuckedUnderBlanket = false;

  // Kandy articulated bone refs for animated smoking arm, Thor costume & Mjölnir poses!
  private kandyHips: THREE.Group | null = null;
  private kandyTorso: THREE.Group | null = null;
  private kandyHead: THREE.Group | null = null;
  private kandyClassicGlassesGroup: THREE.Group | null = null;
  private kandyArmLUpper: THREE.Group | null = null;
  private kandyArmLFore: THREE.Group | null = null;
  private kandyArmRUpper: THREE.Group | null = null;
  private kandyArmRFore: THREE.Group | null = null;
  private kandyLegLThigh: THREE.Group | null = null;
  private kandyLegLShin: THREE.Group | null = null;
  private kandyLegRThigh: THREE.Group | null = null;
  private kandyLegRShin: THREE.Group | null = null;
  private kandyRightHand: THREE.Group | null = null;
  private kandyMouthSocket: THREE.Object3D | null = null;
  private kandyCasualParts: THREE.Object3D[] = [];
  // Kept populated from ClassicCharacterBuilders for V2.47 toilet trousers-down regression tests
  protected kandyJeansParts: THREE.Object3D[] = [];
  private kandyBareLegParts: THREE.Object3D[] = [];
  private kandyToiletPaperMesh: THREE.Group | null = null;
  private kandyHeldKettle: THREE.Group | null = null;
  private kandyHeldMug: THREE.Group | null = null;
  private kandyHeldSprayBottle: THREE.Group | null = null;
  private kandyHeldLaserPointer: THREE.Group | null = null;
  private kandyHeldBooks: Partial<Record<BookGenre, THREE.Group>> = {};
  private kandyHeldKitchenProps: Partial<Record<string, THREE.Group>> = {};
  private kandyHeldLeftMilkJug: THREE.Group | null = null;
  private kandyHeldLeftCarryLunchPlateHam: THREE.Group | null = null;
  private kandyHeldLeftCarryLunchPlateCheese: THREE.Group | null = null;
  private kandyHeldLeftEatBowl: THREE.Group | null = null;
  private kandyHeldLeftEatPlate: THREE.Group | null = null;
  private kandyHeldLeftEatDinnerPlate: THREE.Group | null = null;
  private kandyHeldEatingSpoon: THREE.Group | null = null;
  private kandyHeldEatingFork: THREE.Group | null = null;
  private kandyHeldSandwichHam: THREE.Group | null = null;
  private kandyHeldSandwichCheese: THREE.Group | null = null;
  private kandyHeldSmartphone: THREE.Group | null = null;
  private kandyWornVrHeadset: THREE.Group | null = null;
  private kandyHeldLeftVrHeadset: THREE.Group | null = null;
  private kandyHeldLeftVrCtrl: THREE.Group | null = null;
  private kandyHeldRightVrCtrl: THREE.Group | null = null;
  private kandyHeldFeatherWand: THREE.Group | null = null;
  private kandyClassicHeldGlasses: THREE.Group | null = null;
  private kandyClassicGamepadP1: THREE.Group | null = null;
  private kandyClassicGamepadP2: THREE.Group | null = null;
  private kandyClassicTvRemote: THREE.Group | null = null;
  private kandyClassicLaundryBundle: THREE.Group | null = null;
  private kandyClassicOldBedSheets: THREE.Group | null = null;
  private kandyClassicFreshLinens: THREE.Group | null = null;
  private kandyClassicFoldedLaundry: THREE.Group | null = null;
  private kandyClassicToothbrush: THREE.Group | null = null;
  private kandyClassicDumbbellRight: THREE.Group | null = null;
  private kandyClassicDumbbellLeft: THREE.Group | null = null;
  private kandyClassicKettlebell: THREE.Group | null = null;
  private kandyClassicLacyParcel: THREE.Group | null = null;
  private kandyTopMat: THREE.MeshStandardMaterial | null = null;
  private kandyTopAccentMat: THREE.MeshStandardMaterial | null = null;
  private kandyBottomMat: THREE.MeshStandardMaterial | null = null;
  private kandyShoeMat: THREE.MeshStandardMaterial | null = null;
  private kandyClassicChestMesh: THREE.Object3D | null = null;
  private kandyClassicBareChestMesh: THREE.Object3D | null = null;
  private kandyClassicUpperSleeveMeshes: THREE.Object3D[] = [];
  private kandyClassicBareUpperArmMeshes: THREE.Object3D[] = [];
  private kandyClassicLowerSleeveMeshes: THREE.Object3D[] = [];
  private kandyClassicBareForearmMeshes: THREE.Object3D[] = [];
  private kandyClassicPelvisMesh: THREE.Object3D | null = null;
  private kandyClassicThighClothMeshes: THREE.Object3D[] = [];
  private kandyClassicLowerLegClothMeshes: THREE.Object3D[] = [];
  private kandyClassicBareGymShinMeshes: THREE.Object3D[] = [];
  private kandyClassicShoeMeshes: THREE.Object3D[] = [];
  private kandyClassicSlipperMeshes: THREE.Object3D[] = [];
  private kandyClassicSlipperMats: THREE.MeshStandardMaterial[] = [];
  private kandyClassicBareFootMeshes: THREE.Object3D[] = [];
  private kandyClassicManUtdCrest: THREE.Group | null = null;
  private kandyClassicGymVestTrim: THREE.Group | null = null;
  private kandyClassicSmile: THREE.Mesh | null = null;
  private kandyClassicEffortMouth: THREE.Mesh | null = null;
  private kandyClassicBrowL: THREE.Mesh | null = null;
  private kandyClassicBrowR: THREE.Mesh | null = null;
  private kandyClassicPrivacyBlur: THREE.Group | null = null;
  private outfit: HumanOutfitId = 'default_hoodie_jeans';
  private privacyBlur = false;
  private miloClassicHeldFeatherWand: THREE.Group | null = null;
  private readonly classicCigRestQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(1.374, 0.321, -0.019, 'XYZ')
  );
  private readonly classicCigDragQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-2.919, 0.804, -0.696, 'XYZ')
  );
  private kandyLaserTipSocket: THREE.Object3D | null = null;
  private kandyMugSteamPuffs: THREE.Mesh[] = [];
  private kandyTrousersDown = false;
  private kandyAction: KandyRoutineAction = 'none';
  private kandyActionElapsed = 0;
  private miloAction: MiloRoutineAction = 'none';
  private miloActionElapsed = 0;
  private catAction: CatRoutineAction = 'none';
  private catActionElapsed = 0;
  private thorCostumeParts: THREE.Object3D[] = [];
  private thorCapePivot: THREE.Group | null = null;
  private kandyMjolnirGroup: THREE.Group | null = null;
  private mjolnirAuraMat: THREE.MeshBasicMaterial | null = null;
  private mjolnirHeadSocket: THREE.Object3D | null = null;
  private isThorCostume = false;
  private mjolnirMode: MjolnirMode = 'none';
  private mjolnirRaiseBlend = 0;

  // Quadruped articulated bone refs + Goddess Rani costume & universal Set Scene pose/scale controls!
  private quadBody: THREE.Group | null = null;
  private quadHead: THREE.Group | null = null;
  private quadLegFL: THREE.Group | null = null;
  private quadLegFR: THREE.Group | null = null;
  private quadLegBL: THREE.Group | null = null;
  private quadLegBR: THREE.Group | null = null;
  private goddessCostumeParts: THREE.Object3D[] = [];
  private goddessShawlPivot: THREE.Group | null = null;
  private goddessHaloRing: THREE.Mesh | null = null;
  private isGreekGoddess = false;
  private raniTiaraGroup: THREE.Group | null = null;
  private toastedCrispParts: THREE.Object3D[] = [];
  private crispSmokePuffs: THREE.Mesh[] = [];
  private isToastedCrisp = false;
  private speedsterCostumeParts: THREE.Object3D[] = [];
  private isSpeedster = false;
  private commanderCostumeParts: THREE.Object3D[] = [];
  private billieCapePivot: THREE.Group | null = null;
  private billieVisorMat: THREE.MeshBasicMaterial | null = null;
  private isCommander = false;
  private superdogCostumeParts: THREE.Object3D[] = [];
  private miloCapePivot: THREE.Group | null = null;
  private miloEyeSocketL: THREE.Object3D | null = null;
  private miloEyeSocketR: THREE.Object3D | null = null;
  private miloLaserEyeGlow: THREE.Group | null = null;
  private classicOpenEyes: THREE.Object3D[] = [];
  private classicClosedEyes: THREE.Object3D[] = [];
  private classicEyesClosedState = false;
  private classicPetWasNapping = false;
  private classicPetWakeStretchElapsed = -1;
  private isSuperdog = false;
  private isLaserEyes = false;
  private scenePose: ScenePose = 'none';
  private scenePitch = 0;
  private sceneRoll = 0;
  private smoothedPitch = 0;
  private smoothedRoll = 0;
  private baseHeadY = 0.76;
  private targetScale = 1.0;
  private currentScale = 1.0;

  // Expressive emotional state VFX (Angry Milo, Startled Thief Shake, Starry-Eyed Awe, Billie Security Shield!)
  private isAngry = false;
  private isStartled = false;
  private isInAwe = false;
  private isSecurityMode = false;
  private angerGroup: THREE.Group | null = null;
  private securityShieldGroup: THREE.Group | null = null;
  private aweStars: THREE.Sprite[] = [];

  /** Optional hook fired right when Kandy exhales a smoke ring */
  onSmokeExhale?: () => void;

  private elapsed = 0;
  private disposed = false;
  private targetLookAtYaw = 0;
  private smoothLookAtYaw = 0;
  private lastLayeredHumanTorsoX = 0;
  private lastLayeredHumanTorsoZ = 0;
  private lastLayeredHumanHeadX = 0;
  private lastLayeredHumanHeadY = 0;
  private lastLayeredQuadBodyX = 0;
  private lastLayeredQuadHeadY = 0;
  private lastLayeredQuadHeadZ = 0;
  private baseGlbRequested = false;
  private costumeGlbRequested = false;

  constructor(characterId: CharacterRigId, options?: CharacterRigOptions) {
    this.characterId = characterId;
    this.descriptor = getCastDescriptor(characterId);
    this.isHumanoid = this.descriptor.archetype === 'humanoid';
    this.root.name = `Character_${characterId}`;
    this.root.add(this.rigContainer);
    this.root.add(this.headSocket);
    this.root.add(this.carrySocket);
    this.carrySocket.position.set(
      this.descriptor.carrySocketPos.x,
      this.descriptor.carrySocketPos.y,
      this.descriptor.carrySocketPos.z
    );

    this.baseHeadY = this.descriptor.headSocketY;
    this.headSocket.position.set(0, this.baseHeadY, 0);

    if (syncClassicBuilder) {
      this.mountClassicRig(syncClassicBuilder(characterId));
    }

    if (this.descriptor.capabilities.canSmoke) {
      this.buildSmokingEffect();
    } else if (!this.isHumanoid) {
      this.buildPetEmotionEffects();
    }

    // Attempt hot-swap if an external Mixamo/Blender/Meshy .glb is configured in assetManifest.ts
    // (Hero costume GLBs & deferred visiting characters like Ginger load lazily on demand!)
    if (!options?.deferGlbLoad) {
      this.ensureBaseGlbLoaded();
    }
  }

  get hasClassicRigLoaded(): boolean {
    return this.classicVisualMesh !== null;
  }

  /** True whenever this character's eyes are closed (napping or face-wash splash) on the active rig. */
  get isEyesClosed(): boolean {
    if (this.isGlbPilotActive) {
      const h = this.isThorCostume && this.thorGlbAdapter ? this.thorGlbAdapter : this.glbAdapter;
      if (h) return h.isEyesClosed;
      const q = this.isQuadHeroCostumeActive && this.costumeQuadGlbAdapter
        ? this.costumeQuadGlbAdapter
        : this.quadGlbAdapter;
      if (q) return q.isEyesClosed;
    }
    return this.classicEyesClosedState;
  }

  /** Triggers the 1.9s post-nap cat/dog wake-up stretch on the active pet rig (auto-triggers on nap -> awake!). */
  triggerPetWakeStretch(): void {
    if (this.descriptor.species === 'human') return;
    if (this.quadGlbAdapter) this.quadGlbAdapter.triggerWakeStretch();
    if (this.costumeQuadGlbAdapter) this.costumeQuadGlbAdapter.triggerWakeStretch();
    this.classicPetWakeStretchElapsed = 0;
  }

  /** True while this pet is performing its post-nap wake-up bow stretch. */
  get isPetWakeStretching(): boolean {
    if (this.descriptor.species === 'human') return false;
    if (this.isGlbPilotActive) {
      const q =
        this.isQuadHeroCostumeActive && this.costumeQuadGlbAdapter
          ? this.costumeQuadGlbAdapter
          : this.quadGlbAdapter;
      if (q) return q.isWakeStretching;
    }
    return (
      this.classicPetWakeStretchElapsed >= 0 &&
      this.classicPetWakeStretchElapsed < PET_WAKE_STRETCH_DURATION
    );
  }

  /**
   * Lazily imports `ClassicCharacterBuilders` (splitting ~100 KB out of the boot bundle)
   * and mounts the articulated procedural rig on demand when Classic Cast is enabled or a GLB fails.
   */
  ensureClassicRigLoaded(): Promise<void> {
    if (this.disposed || this.classicVisualMesh) return Promise.resolve();
    if (syncClassicBuilder) {
      this.mountClassicRig(syncClassicBuilder(this.characterId));
      return Promise.resolve();
    }
    if (!this.classicRigPromise) {
      this.classicRigPromise = import('./classic/ClassicCharacterBuilders')
        .then((mod) => {
          if (this.disposed) return;
          if (!this.classicVisualMesh) {
            this.mountClassicRig(mod.buildClassicCharacter(this.characterId));
          }
        })
        .catch((err) => {
          this.classicRigPromise = null;
          if (!this.disposed) {
            console.warn(`[CharacterRig] Failed to lazy-load Classic rig for ${this.characterId}:`, err);
          }
        });
    }
    return this.classicRigPromise;
  }

  private mountClassicRig(built: BuiltClassicRigResult): void {
    if (this.classicVisualMesh) return;
    this.classicVisualMesh = built.mesh;
    this.applyClassicRefs(built.refs);
    this.rigContainer.add(built.mesh);

    // Cache universal bone refs for procedural Set Scene poses (bowing, knee slam, paw kiss, bipedal tap!)
    if (this.isHumanoid) {
      this.kandyHips = (built.mesh.getObjectByName('k_hips') as THREE.Group) ?? null;
      this.kandyTorso = (built.mesh.getObjectByName('k_torso') as THREE.Group) ?? null;
      this.kandyLegLThigh = (built.mesh.getObjectByName('k_legL_thigh') as THREE.Group) ?? null;
      this.kandyLegLShin = (built.mesh.getObjectByName('k_legL_shin') as THREE.Group) ?? null;
      this.kandyLegRThigh = (built.mesh.getObjectByName('k_legR_thigh') as THREE.Group) ?? null;
      this.kandyLegRShin = (built.mesh.getObjectByName('k_legR_shin') as THREE.Group) ?? null;
      if (this.smokingGroup && this.kandyRightHand) {
        this.smokingGroup.position.set(-0.042, -0.028, 0.037);
        this.smokingGroup.quaternion.copy(this.classicCigRestQuat);
        this.kandyRightHand.add(this.smokingGroup);
      }
    } else {
      const p =
        this.characterId === 'rani'
          ? 'r'
          : this.characterId === 'raja'
            ? 'rj'
            : this.characterId === 'billie'
              ? 'b'
              : this.characterId === 'milo'
                ? 'm'
                : 'gn';
      this.quadBody = (built.mesh.getObjectByName(`${p}_body`) as THREE.Group) ?? null;
      this.quadHead = (built.mesh.getObjectByName(`${p}_head`) as THREE.Group) ?? null;
      this.quadLegFL = (built.mesh.getObjectByName(`${p}_legFL`) as THREE.Group) ?? null;
      this.quadLegFR = (built.mesh.getObjectByName(`${p}_legFR`) as THREE.Group) ?? null;
      this.quadLegBL = (built.mesh.getObjectByName(`${p}_legBL`) as THREE.Group) ?? null;
      this.quadLegBR = (built.mesh.getObjectByName(`${p}_legBR`) as THREE.Group) ?? null;
    }

    const mixer = new THREE.AnimationMixer(built.mesh);
    this.mixer = mixer;
    this.actions.clear();
    for (const [name, clip] of Object.entries(built.clips) as Array<
      [RigClipName, THREE.AnimationClip]
    >) {
      this.actions.set(name, mixer.clipAction(clip));
    }

    const activeAction = this.actions.get(this.currentClip) ?? this.actions.get('idle');
    if (activeAction) {
      activeAction.play();
    }

    // Re-sync all active runtime state directly onto the newly mounted Classic meshes!
    this.syncClassicVisualState();
  }

  private syncClassicVisualState(): void {
    if (this.descriptor.capabilities.hasBespokeKandyRoutines) {
      for (const part of this.kandyCasualParts) {
        part.visible = !this.isThorCostume;
      }
      for (const part of this.thorCostumeParts) {
        part.visible = this.isThorCostume;
      }
      this.syncClassicHumanOutfit();
      if (this.kandyMjolnirGroup) {
        this.kandyMjolnirGroup.visible = this.mjolnirMode !== 'none';
      }
    } else if (this.characterId === 'rani') {
      for (const part of this.goddessCostumeParts) {
        part.visible = this.isGreekGoddess;
      }
      for (const part of this.toastedCrispParts) {
        part.visible = this.isToastedCrisp;
      }
    } else if (this.characterId === 'raja') {
      for (const part of this.speedsterCostumeParts) {
        part.visible = this.isSpeedster;
      }
    } else if (this.characterId === 'billie') {
      for (const part of this.commanderCostumeParts) {
        part.visible = this.isCommander;
      }
      if (this.policeHaloGroup) {
        this.policeHaloGroup.visible = this.isSecurityMode;
        if (this.haloNormalRing) this.haloNormalRing.visible = !this.isSecurityMode;
        if (this.haloAuraMesh) this.haloAuraMesh.visible = !this.isSecurityMode;
      }
    } else if (this.characterId === 'milo') {
      for (const part of this.superdogCostumeParts) {
        part.visible = this.isSuperdog;
      }
      if (this.miloLaserEyeGlow) {
        this.miloLaserEyeGlow.visible = this.isLaserEyes;
      }
    }
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanProps(false);
    }
    this.syncGlbPilotVisibility();
  }

  /**
   * Unconditionally lazily mounts and syncs all Classic human held props (books, breakfast dishes,
   * eating utensils, kettle, mug, toilet paper, spray bottle, laser pointer) so visibility never
   * leaks across `setKandyAction`, `scenePose`, `mjolnirMode`, or `setGlbPilotEnabled(false)`.
   */
  private syncClassicHumanProps(animateDynamicProps: boolean): void {
    if (this.descriptor.species !== 'human') return;
    if (this.kandyToiletPaperMesh) {
      this.kandyToiletPaperMesh.visible = this.kandyAction === 'toilet_wipe';
    }
    if (this.kandyHeldKettle) {
      this.kandyHeldKettle.visible = this.carriedItem === 'kettle';
    }
    if (this.kandyHeldSprayBottle) {
      this.kandyHeldSprayBottle.visible =
        this.carriedItem === 'spray_bottle' || this.kandyAction === 'spray_bottle';
    }
    if (this.kandyHeldLaserPointer) {
      this.kandyHeldLaserPointer.visible =
        this.carriedItem === 'laser_pointer' || this.kandyAction === 'laser_pointer';
    }
    // Lazily attach Classic held open books on the LEFT forearm so book stays rock-steady while right hand flips pages!
    if (
      this.kandyArmLFore &&
      (this.carriedItem === 'comic_book' ||
        this.carriedItem === 'it_manual' ||
        this.carriedItem === 'sport_book') &&
      !this.kandyHeldBooks[this.carriedItem]
    ) {
      const book = buildOpenBookMesh(this.carriedItem);
      book.position.set(0.106, -0.324, 0.0);
      book.rotation.set(0.93, -0.224, -0.415);
      this.kandyArmLFore.add(book);
      this.kandyHeldBooks[this.carriedItem] = book;
    }
    for (const genre of ['comic_book', 'it_manual', 'sport_book'] as const) {
      const book = this.kandyHeldBooks[genre];
      if (!book) continue;
      book.visible = this.carriedItem === genre;
      if (book.visible) {
        const pivot = book.getObjectByName('Book_TurningPage');
        if (this.kandyAction === 'read_book') {
          book.position.set(0.106, -0.324, 0.0);
          book.rotation.set(0.93, -0.224, -0.415);
          if (pivot && animateDynamicProps) {
            const cycle = this.kandyActionElapsed % 3.8;
            const flipT = cycle < 0.65 ? cycle / 0.65 : 0;
            const ease = flipT * flipT * (3 - 2 * flipT);
            pivot.rotation.z = 0.18 + ease * (Math.PI - 0.36);
          }
        } else {
          book.position.set(0.04, -0.24, 0.12);
          book.rotation.set(0.35, 0, 0);
          if (pivot) pivot.rotation.z = 0.18;
        }
      }
    }
    // Lazily attach Classic held kitchen breakfast, lunch & dinner props on right (+ left for dual-hand carries)!
    const kitchenRightKey =
      this.carriedItem === 'milk_and_bowl'
        ? 'cereal_bowl'
        : this.carriedItem === 'milk_jug' ||
            this.carriedItem === 'cereal_box' ||
            this.carriedItem === 'cereal_bowl' ||
            this.carriedItem === 'eggs_and_sausages' ||
            this.carriedItem === 'frying_pan' ||
            this.carriedItem === 'breakfast_plate' ||
            this.carriedItem === 'ham_pack' ||
            this.carriedItem === 'cheese_block' ||
            this.carriedItem === 'bread_loaf' ||
            this.carriedItem === 'lunch_plate_ham' ||
            this.carriedItem === 'lunch_plate_cheese' ||
            this.carriedItem === 'chicken_and_veg' ||
            this.carriedItem === 'roast_tray_cooked' ||
            this.carriedItem === 'clean_roast_tray' ||
            this.carriedItem === 'dinner_plate' ||
            this.carriedItem === 'clean_dish'
          ? this.carriedItem
          : null;
    if (this.kandyArmRFore && kitchenRightKey && !this.kandyHeldKitchenProps[kitchenRightKey]) {
      const mesh =
        kitchenRightKey === 'milk_jug'
          ? buildMilkJugMesh()
          : kitchenRightKey === 'cereal_box'
            ? buildCerealBoxMesh()
            : kitchenRightKey === 'cereal_bowl'
              ? buildCerealBowlMesh(true)
              : kitchenRightKey === 'eggs_and_sausages'
                ? buildEggsAndSausagesMesh()
                : kitchenRightKey === 'frying_pan'
                  ? buildFryingPanMesh('empty')
                  : kitchenRightKey === 'breakfast_plate'
                    ? buildBreakfastPlateMesh(true)
                    : kitchenRightKey === 'ham_pack'
                      ? buildHamPackMesh()
                      : kitchenRightKey === 'cheese_block'
                        ? buildCheeseBlockMesh()
                        : kitchenRightKey === 'bread_loaf'
                          ? buildBreadLoafMesh()
                          : kitchenRightKey === 'lunch_plate_ham'
                            ? buildLunchSandwichPlateMesh('ham', true)
                            : kitchenRightKey === 'lunch_plate_cheese'
                              ? buildLunchSandwichPlateMesh('cheese', true)
                              : kitchenRightKey === 'chicken_and_veg'
                                ? buildChickenVegTrayMesh('raw')
                                : kitchenRightKey === 'roast_tray_cooked'
                                  ? buildChickenVegTrayMesh('cooked')
                                  : kitchenRightKey === 'clean_roast_tray'
                                    ? buildChickenVegTrayMesh('clean')
                                    : kitchenRightKey === 'dinner_plate'
                                      ? buildDinnerPlateMesh(true)
                                      : buildCleanDishMesh();
      mesh.name = `ClassicKitchenProp_${kitchenRightKey}`;
      mesh.position.set(-0.04, -0.24, 0.14);
      this.kandyArmRFore.add(mesh);
      this.kandyHeldKitchenProps[kitchenRightKey] = mesh;
    }
    if (this.kandyArmLFore && this.carriedItem === 'milk_and_bowl' && !this.kandyHeldLeftMilkJug) {
      const leftMilk = buildMilkJugMesh();
      leftMilk.name = 'ClassicKitchenPropLeft_milk_jug';
      leftMilk.position.set(0.04, -0.24, 0.12);
      this.kandyArmLFore.add(leftMilk);
      this.kandyHeldLeftMilkJug = leftMilk;
    }
    if (
      this.kandyArmLFore &&
      this.carriedItem === 'lunch_and_coffee_ham' &&
      !this.kandyHeldLeftCarryLunchPlateHam
    ) {
      const leftLunchHam = buildLunchSandwichPlateMesh('ham', true);
      leftLunchHam.name = 'ClassicKitchenPropLeft_lunch_plate_ham';
      leftLunchHam.position.set(0.04, -0.24, 0.12);
      this.kandyArmLFore.add(leftLunchHam);
      this.kandyHeldLeftCarryLunchPlateHam = leftLunchHam;
    }
    if (
      this.kandyArmLFore &&
      this.carriedItem === 'lunch_and_coffee_cheese' &&
      !this.kandyHeldLeftCarryLunchPlateCheese
    ) {
      const leftLunchCheese = buildLunchSandwichPlateMesh('cheese', true);
      leftLunchCheese.name = 'ClassicKitchenPropLeft_lunch_plate_cheese';
      leftLunchCheese.position.set(0.04, -0.24, 0.12);
      this.kandyArmLFore.add(leftLunchCheese);
      this.kandyHeldLeftCarryLunchPlateCheese = leftLunchCheese;
    }
    const classicEating = this.kandyAction === 'eat_meal';
    const classicLunch = this.kandyAction === 'eat_lunch';
    const classicLunchSipBeat = classicLunch && (this.kandyActionElapsed % 6.4) >= 3.2;
    if (this.kandyArmLFore && classicEating) {
      if (this.carriedItem === 'cereal_bowl' && !this.kandyHeldLeftEatBowl) {
        const bowl = buildCerealBowlMesh(true, false);
        bowl.name = 'ClassicLeftEat_cereal_bowl';
        bowl.position.set(0.065, -0.304, 0.0);
        bowl.rotation.set(1.451, -0.535, -0.314);
        this.kandyArmLFore.add(bowl);
        this.kandyHeldLeftEatBowl = bowl;
      }
      if (this.carriedItem === 'breakfast_plate' && !this.kandyHeldLeftEatPlate) {
        const plate = buildBreakfastPlateMesh(true, false);
        plate.name = 'ClassicLeftEat_breakfast_plate';
        plate.position.set(0.065, -0.304, 0.0);
        plate.rotation.set(1.451, -0.535, -0.314);
        this.kandyArmLFore.add(plate);
        this.kandyHeldLeftEatPlate = plate;
      }
      if (this.carriedItem === 'dinner_plate' && !this.kandyHeldLeftEatDinnerPlate) {
        const dinnerPlate = buildDinnerPlateMesh(true, false);
        dinnerPlate.name = 'ClassicLeftEat_dinner_plate';
        dinnerPlate.position.set(0.065, -0.304, 0.0);
        dinnerPlate.rotation.set(1.451, -0.535, -0.314);
        this.kandyArmLFore.add(dinnerPlate);
        this.kandyHeldLeftEatDinnerPlate = dinnerPlate;
      }
    }
    if (this.kandyArmRFore && classicEating) {
      if (this.carriedItem === 'cereal_bowl' && !this.kandyHeldEatingSpoon) {
        const sp = buildEatingSpoonMesh();
        sp.name = 'ClassicKandy_EatingSpoon';
        sp.position.set(-0.0146, -0.2433, 0.002);
        sp.rotation.set(1.419, -0.826, -1.496);
        this.kandyArmRFore.add(sp);
        this.kandyHeldEatingSpoon = sp;
      }
      if (
        (this.carriedItem === 'breakfast_plate' || this.carriedItem === 'dinner_plate') &&
        !this.kandyHeldEatingFork
      ) {
        const fk = buildEatingForkMesh();
        fk.name = 'ClassicKandy_EatingFork';
        fk.position.set(-0.0146, -0.2433, 0.002);
        fk.rotation.set(1.419, -0.826, -1.496);
        this.kandyArmRFore.add(fk);
        this.kandyHeldEatingFork = fk;
      }
    }
    if (this.kandyArmRFore && classicLunch) {
      if (this.carriedItem !== 'lunch_plate_cheese' && !this.kandyHeldSandwichHam) {
        const sh = buildSandwichHalfMesh('ham');
        sh.name = 'ClassicKandy_SandwichHalf_ham';
        sh.position.set(-0.02, -0.24, 0.03);
        sh.rotation.set(0.45, 0.25, 0.1);
        this.kandyArmRFore.add(sh);
        this.kandyHeldSandwichHam = sh;
      }
      if (this.carriedItem === 'lunch_plate_cheese' && !this.kandyHeldSandwichCheese) {
        const sc = buildSandwichHalfMesh('cheese');
        sc.name = 'ClassicKandy_SandwichHalf_cheese';
        sc.position.set(-0.02, -0.24, 0.03);
        sc.rotation.set(0.45, 0.25, 0.1);
        this.kandyArmRFore.add(sc);
        this.kandyHeldSandwichCheese = sc;
      }
    }
    for (const key in this.kandyHeldKitchenProps) {
      const mesh = this.kandyHeldKitchenProps[key];
      if (mesh) {
        const hideForEat =
          (classicEating &&
            (key === 'cereal_bowl' || key === 'breakfast_plate' || key === 'dinner_plate')) ||
          (classicLunch && (key === 'lunch_plate_ham' || key === 'lunch_plate_cheese'));
        mesh.visible = !hideForEat && key === kitchenRightKey;
      }
    }
    if (this.kandyHeldLeftMilkJug) {
      this.kandyHeldLeftMilkJug.visible = this.carriedItem === 'milk_and_bowl';
    }
    if (this.kandyHeldLeftCarryLunchPlateHam) {
      this.kandyHeldLeftCarryLunchPlateHam.visible = this.carriedItem === 'lunch_and_coffee_ham';
    }
    if (this.kandyHeldLeftCarryLunchPlateCheese) {
      this.kandyHeldLeftCarryLunchPlateCheese.visible = this.carriedItem === 'lunch_and_coffee_cheese';
    }
    if (this.kandyHeldLeftEatBowl) {
      this.kandyHeldLeftEatBowl.visible = classicEating && this.carriedItem === 'cereal_bowl';
    }
    if (this.kandyHeldLeftEatPlate) {
      this.kandyHeldLeftEatPlate.visible = classicEating && this.carriedItem === 'breakfast_plate';
    }
    if (this.kandyHeldLeftEatDinnerPlate) {
      this.kandyHeldLeftEatDinnerPlate.visible = classicEating && this.carriedItem === 'dinner_plate';
    }
    if (this.kandyHeldEatingSpoon) {
      this.kandyHeldEatingSpoon.visible = classicEating && this.carriedItem === 'cereal_bowl';
    }
    if (this.kandyHeldEatingFork) {
      this.kandyHeldEatingFork.visible =
        classicEating &&
        (this.carriedItem === 'breakfast_plate' || this.carriedItem === 'dinner_plate');
    }
    if (this.kandyHeldSandwichHam) {
      this.kandyHeldSandwichHam.visible =
        classicLunch && !classicLunchSipBeat && this.carriedItem !== 'lunch_plate_cheese';
    }
    if (this.kandyHeldSandwichCheese) {
      this.kandyHeldSandwichCheese.visible =
        classicLunch && !classicLunchSipBeat && this.carriedItem === 'lunch_plate_cheese';
    }
    // Lazily mount Classic Smartphone on anatomical right arm (`kandyArmLFore`, -X) to match 3D GLB handedness!
    const classicPhoneVisible =
      this.kandyAction === 'phone_doom_scroll' ||
      (this.kandyAction === 'phone_pull_out' && this.kandyActionElapsed >= 0.34) ||
      (this.kandyAction === 'phone_put_away' && this.kandyActionElapsed < 0.58) ||
      (this.kandyAction === 'none' && this.carriedItem === 'smartphone');
    if (this.kandyArmLFore && classicPhoneVisible && !this.kandyHeldSmartphone) {
      const phone = buildSmartphoneMesh();
      phone.name = 'ClassicKandy_HeldSmartphone';
      phone.position.set(0.02, -0.25, 0.055);
      this.kandyArmLFore.add(phone);
      this.kandyHeldSmartphone = phone;
    }
    if (this.kandyHeldSmartphone) {
      this.kandyHeldSmartphone.visible = classicPhoneVisible;
    }

    const classicVrWorn =
      this.kandyAction === 'vr_play' ||
      (this.kandyAction === 'vr_put_on' && this.kandyActionElapsed >= 1.25) ||
      (this.kandyAction === 'vr_take_off' && this.kandyActionElapsed < 1.05);
    const classicVrCarried =
      !classicVrWorn &&
      (this.carriedItem === 'vr_gear' ||
        this.kandyAction === 'vr_put_on' ||
        this.kandyAction === 'vr_take_off');
    const classicVrCtrls =
      this.kandyAction === 'vr_play' ||
      (this.kandyAction === 'vr_put_on' && this.kandyActionElapsed >= 1.55) ||
      (this.kandyAction === 'vr_take_off' && this.kandyActionElapsed < 0.35) ||
      (this.kandyAction === 'none' &&
        (this.carriedItem === 'vr_controllers' || this.carriedItem === 'vr_gear'));

    const classicGlassesInHand =
      this.kandyAction === 'clean_glasses' &&
      !classicVrWorn &&
      !this.isThorCostume &&
      isGlassesInHandDuringClean(this.kandyActionElapsed);
    if (this.kandyClassicGlassesGroup) {
      this.kandyClassicGlassesGroup.visible =
        !classicVrWorn && !classicGlassesInHand && !this.isThorCostume;
    }
    if (this.kandyArmRFore && classicGlassesInHand && !this.kandyClassicHeldGlasses) {
      const heldG = buildHandheldGlassesMesh();
      heldG.name = 'ClassicKandy_HeldGlassesClean';
      heldG.position.set(-0.04, -0.25, 0.045);
      heldG.scale.setScalar(1.35);
      this.kandyArmRFore.add(heldG);
      this.kandyClassicHeldGlasses = heldG;
    }
    if (this.kandyClassicHeldGlasses) {
      this.kandyClassicHeldGlasses.visible = classicGlassesInHand;
    }
    const classicSofaGaming =
      this.kandyAction === 'sofa_game_racing' ||
      this.kandyAction === 'sofa_game_fps' ||
      this.kandyAction === 'sofa_game_poker';
    const wantPadP1 =
      this.carriedItem === 'gamepad_p1' ||
      (classicSofaGaming && this.carriedItem !== 'gamepad_p2');
    const wantPadP2 = this.carriedItem === 'gamepad_p2';
    if (this.kandyArmLFore && wantPadP1 && !this.kandyClassicGamepadP1) {
      const p1 = buildGameControllerMesh('white');
      p1.name = 'ClassicKandy_GamepadP1';
      p1.position.set(0.08, -0.24, 0.06);
      p1.rotation.set(Math.PI / 2 - 0.18, Math.PI, 0);
      p1.scale.setScalar(1.12);
      this.kandyArmLFore.add(p1);
      this.kandyClassicGamepadP1 = p1;
    }
    if (this.kandyClassicGamepadP1) {
      this.kandyClassicGamepadP1.visible = wantPadP1;
    }
    if (this.kandyArmLFore && wantPadP2 && !this.kandyClassicGamepadP2) {
      const p2 = buildGameControllerMesh('midnight');
      p2.name = 'ClassicKandy_GamepadP2';
      p2.position.set(0.08, -0.24, 0.06);
      p2.rotation.set(Math.PI / 2 - 0.18, Math.PI, 0);
      p2.scale.setScalar(1.12);
      this.kandyArmLFore.add(p2);
      this.kandyClassicGamepadP2 = p2;
    }
    if (this.kandyClassicGamepadP2) {
      this.kandyClassicGamepadP2.visible = wantPadP2;
    }
    const wantTvRemote =
      this.carriedItem === 'tv_remote' || this.kandyAction === 'watch_tv';
    if (this.kandyArmLFore && wantTvRemote && !this.kandyClassicTvRemote) {
      const rem = buildTvRemoteMesh();
      rem.name = 'ClassicKandy_TvRemote';
      rem.position.set(0.0, -0.25, 0.04);
      rem.rotation.set(0.22, 0, 0);
      this.kandyArmLFore.add(rem);
      this.kandyClassicTvRemote = rem;
    }
    if (this.kandyClassicTvRemote) {
      this.kandyClassicTvRemote.visible = wantTvRemote;
    }
    const wantLaundry = this.carriedItem === 'laundry_bundle';
    if (this.kandyArmLFore && wantLaundry && !this.kandyClassicLaundryBundle) {
      const lb = buildLaundryBundleMesh();
      lb.name = 'ClassicKandy_LaundryBundle';
      lb.position.set(0.06, -0.24, 0.08);
      lb.scale.setScalar(0.92);
      this.kandyArmLFore.add(lb);
      this.kandyClassicLaundryBundle = lb;
    }
    if (this.kandyClassicLaundryBundle) {
      this.kandyClassicLaundryBundle.visible = wantLaundry;
    }
    const wantOldSheets = this.carriedItem === 'old_bed_sheets';
    if (this.kandyArmLFore && wantOldSheets && !this.kandyClassicOldBedSheets) {
      const os = buildOldBedSheetsMesh();
      os.name = 'ClassicKandy_OldBedSheets';
      os.position.set(0.06, -0.2, 0.14);
      os.scale.setScalar(0.92);
      this.kandyArmLFore.add(os);
      this.kandyClassicOldBedSheets = os;
    }
    if (this.kandyClassicOldBedSheets) {
      this.kandyClassicOldBedSheets.visible = wantOldSheets;
    }
    const wantFreshLinens = this.carriedItem === 'fresh_linens';
    if (this.kandyArmLFore && wantFreshLinens && !this.kandyClassicFreshLinens) {
      const fl = buildFreshLinensMesh();
      fl.name = 'ClassicKandy_FreshLinens';
      fl.position.set(0.06, -0.2, 0.14);
      fl.scale.setScalar(0.92);
      this.kandyArmLFore.add(fl);
      this.kandyClassicFreshLinens = fl;
    }
    if (this.kandyClassicFreshLinens) {
      this.kandyClassicFreshLinens.visible = wantFreshLinens;
    }
    const wantFoldedClean = this.carriedItem === 'folded_clean_laundry';
    if (this.kandyArmLFore && wantFoldedClean && !this.kandyClassicFoldedLaundry) {
      const fc = buildFoldedCleanLaundryMesh();
      fc.name = 'ClassicKandy_FoldedCleanLaundry';
      fc.position.set(0.06, -0.2, 0.14);
      fc.scale.setScalar(0.92);
      this.kandyArmLFore.add(fc);
      this.kandyClassicFoldedLaundry = fc;
    }
    if (this.kandyClassicFoldedLaundry) {
      this.kandyClassicFoldedLaundry.visible = wantFoldedClean;
    }
    const wantToothbrush = this.carriedItem === 'toothbrush' || this.kandyAction === 'brush_teeth';
    if (this.kandyArmLFore && wantToothbrush && !this.kandyClassicToothbrush) {
      const tb = buildToothbrushMesh();
      tb.name = 'ClassicKandy_Toothbrush';
      tb.position.set(0.01, -0.24, 0.03);
      tb.rotation.set(0.18, -0.22, 0);
      this.kandyArmLFore.add(tb);
      this.kandyClassicToothbrush = tb;
    }
    if (this.kandyClassicToothbrush) {
      this.kandyClassicToothbrush.visible = wantToothbrush;
    }
    const wantDumbbells =
      this.carriedItem === 'dumbbells' || this.kandyAction === 'dumbbell_curls';
    if (this.kandyArmLFore && wantDumbbells && !this.kandyClassicDumbbellRight) {
      const dbR = buildDumbbellsPropMesh();
      dbR.name = 'ClassicKandy_DumbbellRight';
      dbR.position.set(0.0, -0.245, 0.02);
      this.kandyArmLFore.add(dbR);
      this.kandyClassicDumbbellRight = dbR;
    }
    if (this.kandyArmRFore && wantDumbbells && !this.kandyClassicDumbbellLeft) {
      const dbL = buildDumbbellsPropMesh();
      dbL.name = 'ClassicKandy_DumbbellLeft';
      dbL.position.set(0.0, -0.245, 0.02);
      this.kandyArmRFore.add(dbL);
      this.kandyClassicDumbbellLeft = dbL;
    }
    if (this.kandyClassicDumbbellRight) {
      this.kandyClassicDumbbellRight.visible = wantDumbbells;
    }
    if (this.kandyClassicDumbbellLeft) {
      this.kandyClassicDumbbellLeft.visible = wantDumbbells;
    }
    const wantKettlebell =
      this.carriedItem === 'kettlebell' || this.kandyAction === 'kettlebell_swings';
    if (this.kandyArmLFore && wantKettlebell && !this.kandyClassicKettlebell) {
      const kb = buildKettlebellPropMesh();
      kb.name = 'ClassicKandy_Kettlebell';
      kb.position.set(0.06, -0.245, 0.03);
      this.kandyArmLFore.add(kb);
      this.kandyClassicKettlebell = kb;
    }
    if (this.kandyClassicKettlebell) {
      this.kandyClassicKettlebell.visible = wantKettlebell;
    }
    const wantLacyParcel = this.carriedItem === 'lacy_parcel';
    if (this.kandyArmLFore && wantLacyParcel && !this.kandyClassicLacyParcel) {
      const box = buildLacyParcelPropMesh();
      box.name = 'ClassicKandy_LacyParcel';
      box.position.set(0.14, -0.22, 0.14);
      box.rotation.set(0.08, 0.1, 0);
      this.kandyArmLFore.add(box);
      this.kandyClassicLacyParcel = box;
    }
    if (this.kandyClassicLacyParcel) {
      this.kandyClassicLacyParcel.visible = wantLacyParcel;
    }

    if (this.kandyHead && classicVrWorn && !this.kandyWornVrHeadset) {
      const worn = buildMetaQuestHeadsetMesh();
      worn.name = 'ClassicKandy_WornVrHeadset';
      worn.position.set(0, 0.148, 0.11);
      worn.scale.set(1.52, 1.42, 1.45);
      this.kandyHead.add(worn);
      this.kandyWornVrHeadset = worn;
    }
    if (this.kandyWornVrHeadset) {
      this.kandyWornVrHeadset.visible = classicVrWorn && !this.isThorCostume;
    }
    if (this.kandyArmLFore && classicVrCarried && !this.kandyHeldLeftVrHeadset) {
      const leftVr = buildMetaQuestHeadsetMesh();
      leftVr.name = 'ClassicKandy_HeldLeftVrHeadset';
      leftVr.position.set(0.06, -0.24, 0.1);
      this.kandyArmLFore.add(leftVr);
      this.kandyHeldLeftVrHeadset = leftVr;
    }
    if (this.kandyHeldLeftVrHeadset) {
      this.kandyHeldLeftVrHeadset.visible = classicVrCarried;
    }
    if (this.kandyArmLFore && classicVrCtrls && !this.kandyHeldLeftVrCtrl) {
      const lc = buildMetaQuestControllerMesh('right');
      lc.name = 'ClassicKandy_LeftVrController';
      lc.position.set(0.0, -0.245, 0.065);
      lc.rotation.set(Math.PI / 2 - 0.28, 0, 0);
      this.kandyArmLFore.add(lc);
      this.kandyHeldLeftVrCtrl = lc;
    }
    if (this.kandyHeldLeftVrCtrl) {
      this.kandyHeldLeftVrCtrl.visible = classicVrCtrls && !classicVrCarried;
    }
    if (this.kandyArmRFore && classicVrCtrls && !this.kandyHeldRightVrCtrl) {
      const rc = buildMetaQuestControllerMesh('left');
      rc.name = 'ClassicKandy_RightVrController';
      rc.position.set(0.0, -0.245, 0.065);
      rc.rotation.set(Math.PI / 2 - 0.28, 0, 0);
      this.kandyArmRFore.add(rc);
      this.kandyHeldRightVrCtrl = rc;
    }
    if (this.kandyHeldRightVrCtrl) {
      this.kandyHeldRightVrCtrl.visible = classicVrCtrls;
    }
    // Lazily mount Classic Cat Feather Stick Toy on anatomical right arm (`kandyArmLFore`, -X) to match 3D GLB!
    const classicFeatherVisible =
      this.carriedItem === 'feather_wand' || this.kandyAction === 'feather_tease';
    if (this.kandyArmLFore && classicFeatherVisible && !this.kandyHeldFeatherWand) {
      const wand = buildHeldCatFeatherWandMesh('kandy');
      wand.name = 'ClassicKandy_HeldFeatherWand';
      wand.position.set(0, -0.23, 0.025);
      wand.rotation.set(0.32, 0, 0);
      this.kandyArmLFore.add(wand);
      this.kandyHeldFeatherWand = wand;
    }
    if (this.kandyHeldFeatherWand) {
      this.kandyHeldFeatherWand.visible = classicFeatherVisible;
    }
    if (this.kandyHeldMug) {
      this.kandyHeldMug.visible =
        this.carriedItem === 'coffee_mug' ||
        this.carriedItem === 'lunch_and_coffee_ham' ||
        this.carriedItem === 'lunch_and_coffee_cheese' ||
        classicLunchSipBeat;
      if (!classicLunch) {
        this.kandyHeldMug.rotation.set(0, Math.PI / 2, 0);
      }
      if (this.kandyHeldMug.visible && animateDynamicProps) {
        for (let i = 0; i < this.kandyMugSteamPuffs.length; i++) {
          const p = this.kandyMugSteamPuffs[i];
          const phase = (this.elapsed * 0.72 + i * 0.5) % 1;
          p.position.set(Math.sin(this.elapsed * 2.5 + i) * 0.015, 0.1 + phase * 0.15, 0);
          p.scale.setScalar(0.5 + phase * 1.1);
          (p.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.34;
        }
      }
    }
  }

  private syncSmokingVisibility(): void {
    if (this.smokingGroup) {
      // Only show the Classic hand cigarette when Classic Kandy's right hand is mounted & visible
      // (GLB Kandy renders his own bone-attached cigarette in HumanoidGlbAdapter!)
      this.smokingGroup.visible =
        this.isSmoking && Boolean(this.kandyRightHand) && !this.isGlbPilotActive;
    }
  }

  private applyClassicRefs(refs: ClassicRigRefs): void {
    this.haloGroup = refs.haloGroup;
    this.haloNormalRing = refs.haloNormalRing;
    this.haloMat = refs.haloMat;
    this.haloAuraMesh = refs.haloAuraMesh;
    this.haloAuraMat = refs.haloAuraMat;
    this.haloGlintSprite = refs.haloGlintSprite;
    this.policeHaloGroup = refs.policeHaloGroup;
    this.policeBlueMat = refs.policeBlueMat;
    this.policeRedMat = refs.policeRedMat;
    this.policeBlueAuraMat = refs.policeBlueAuraMat;
    this.policeRedAuraMat = refs.policeRedAuraMat;
    this.haloBaseY = refs.haloBaseY;
    this.tiaraGoldMat = refs.tiaraGoldMat;
    this.tiaraGemMat = refs.tiaraGemMat;
    this.tiaraSparkles = refs.tiaraSparkles;
    this.kandyHead = refs.kandyHead;
    this.kandyClassicGlassesGroup = refs.kandyClassicGlassesGroup;
    this.kandyArmLUpper = refs.kandyArmLUpper;
    this.kandyArmLFore = refs.kandyArmLFore;
    this.kandyArmRUpper = refs.kandyArmRUpper;
    this.kandyArmRFore = refs.kandyArmRFore;
    this.kandyRightHand = refs.kandyRightHand;
    this.kandyMouthSocket = refs.kandyMouthSocket;
    this.kandyCasualParts = refs.kandyCasualParts;
    this.kandyJeansParts = refs.kandyJeansParts;
    this.kandyBareLegParts = refs.kandyBareLegParts;
    this.kandyTopMat = refs.kandyTopMat;
    this.kandyTopAccentMat = refs.kandyTopAccentMat;
    this.kandyBottomMat = refs.kandyBottomMat;
    this.kandyShoeMat = refs.kandyShoeMat;
    this.kandyClassicChestMesh = refs.kandyClassicChestMesh;
    this.kandyClassicBareChestMesh = refs.kandyClassicBareChestMesh;
    this.kandyClassicUpperSleeveMeshes = refs.kandyClassicUpperSleeveMeshes;
    this.kandyClassicBareUpperArmMeshes = refs.kandyClassicBareUpperArmMeshes;
    this.kandyClassicLowerSleeveMeshes = refs.kandyClassicLowerSleeveMeshes;
    this.kandyClassicBareForearmMeshes = refs.kandyClassicBareForearmMeshes;
    this.kandyClassicPelvisMesh = refs.kandyClassicPelvisMesh;
    this.kandyClassicThighClothMeshes = refs.kandyClassicThighClothMeshes;
    this.kandyClassicLowerLegClothMeshes = refs.kandyClassicLowerLegClothMeshes;
    this.kandyClassicBareGymShinMeshes = refs.kandyClassicBareGymShinMeshes;
    this.kandyClassicShoeMeshes = refs.kandyClassicShoeMeshes;
    this.kandyClassicSlipperMeshes = refs.kandyClassicSlipperMeshes;
    this.kandyClassicSlipperMats = refs.kandyClassicSlipperMats;
    this.kandyClassicBareFootMeshes = refs.kandyClassicBareFootMeshes;
    this.kandyClassicManUtdCrest = refs.kandyClassicManUtdCrest;
    this.kandyClassicGymVestTrim = refs.kandyClassicGymVestTrim;
    this.kandyClassicSmile = refs.kandyClassicSmile;
    this.kandyClassicEffortMouth = refs.kandyClassicEffortMouth;
    this.kandyClassicBrowL = refs.kandyClassicBrowL;
    this.kandyClassicBrowR = refs.kandyClassicBrowR;
    this.kandyClassicPrivacyBlur = refs.kandyClassicPrivacyBlur;
    this.kandyToiletPaperMesh = refs.kandyToiletPaperMesh;
    this.kandyHeldKettle = refs.kandyHeldKettle;
    this.kandyHeldMug = refs.kandyHeldMug;
    this.kandyHeldSprayBottle = refs.kandyHeldSprayBottle;
    this.kandyHeldLaserPointer = refs.kandyHeldLaserPointer;
    this.kandyLaserTipSocket = refs.kandyLaserTipSocket;
    this.kandyMugSteamPuffs = refs.kandyMugSteamPuffs;
    this.thorCostumeParts = refs.thorCostumeParts;
    this.thorCapePivot = refs.thorCapePivot;
    this.kandyMjolnirGroup = refs.kandyMjolnirGroup;
    this.mjolnirAuraMat = refs.mjolnirAuraMat;
    this.mjolnirHeadSocket = refs.mjolnirHeadSocket;
    this.goddessCostumeParts = refs.goddessCostumeParts;
    this.goddessShawlPivot = refs.goddessShawlPivot;
    this.goddessHaloRing = refs.goddessHaloRing;
    this.raniTiaraGroup = refs.raniTiaraGroup;
    this.toastedCrispParts = refs.toastedCrispParts;
    this.crispSmokePuffs = refs.crispSmokePuffs;
    this.speedsterCostumeParts = refs.speedsterCostumeParts;
    this.commanderCostumeParts = refs.commanderCostumeParts;
    this.billieCapePivot = refs.billieCapePivot;
    this.billieVisorMat = refs.billieVisorMat;
    this.superdogCostumeParts = refs.superdogCostumeParts;
    this.miloCapePivot = refs.miloCapePivot;
    this.miloEyeSocketL = refs.miloEyeSocketL;
    this.miloEyeSocketR = refs.miloEyeSocketR;
    this.miloLaserEyeGlow = refs.miloLaserEyeGlow;
    this.classicOpenEyes = refs.classicOpenEyes;
    this.classicClosedEyes = refs.classicClosedEyes;
  }

  /**
   * Loads the everyday base 3D GLB model once (safe & idempotent).
   * Hero costume GLBs are intentionally NOT fetched here — they load lazily via `preloadCostumeGlb()`
   * when a Set Scene gathers or when `setCostume(...)` activates a hero costume!
   */
  ensureBaseGlbLoaded(): void {
    if (this.disposed || this.baseGlbRequested) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    const entry = CHARACTER_ASSET_MANIFEST[this.characterId];
    if (!entry?.glbUrl) {
      // Cast members without an external GLB (e.g. Phase 3 parametric human visitors) render via Classic rig immediately.
      void this.ensureClassicRigLoaded();
      return;
    }
    this.baseGlbRequested = true;
    const loader = getSharedGltfLoader();

    // Humanoid GLB pilot (Kandy & any future GLB human visitors): scale to descriptor.targetHeight!
    if (this.isHumanoid || entry.animLibraryUrl) {
      void HumanoidGlbAdapter.load(loader, entry.glbUrl, entry.animLibraryUrl, {
        characterId: this.characterId,
        extraAnimLibraries: entry.extraAnimLibraries,
        showDefaultGlasses: Boolean(this.descriptor.capabilities.hasBespokeKandyRoutines),
        scale: entry.scale ?? 1,
        yOffset: entry.yOffset ?? 0,
        targetHeight: this.descriptor.targetHeight,
        clipMap: entry.clipMap,
      })
        .then((adapter) => {
          if (this.disposed) {
            disposeObject3D(adapter.root);
            return;
          }
          this.glbAdapter = adapter;
          this.rigContainer.add(adapter.root);
          this.syncGlbPilotVisibility();
          this.onGlbPilotReady?.();
        })
        .catch((err) => {
          this.baseGlbRequested = false;
          if (this.disposed) return;
          console.warn('[CharacterRig] Humanoid GLB pilot load failed; falling back to Classic rig:', err);
          void this.ensureClassicRigLoaded();
        });
      return;
    }

    // Quadruped GLB pilot (Queen Rani, Raja, Billie, Milo, Ginger): load non-destructively alongside Classic pet rig!
    const targetPetHeight = this.descriptor.targetHeight;
    void QuadrupedGlbAdapter.load(loader, this.characterId, entry.glbUrl, {
      scale: entry.scale ?? 1,
      yOffset: entry.yOffset ?? 0,
      targetHeight: targetPetHeight,
    })
      .then((adapter) => {
        if (this.disposed) {
          disposeObject3D(adapter.root);
          return;
        }
        this.quadGlbAdapter = adapter;
        this.rigContainer.add(adapter.root);
        this.syncGlbPilotVisibility();
        this.onGlbPilotReady?.();
      })
      .catch((err) => {
        this.baseGlbRequested = false;
        if (this.disposed) return;
        console.warn(`[CharacterRig] Quadruped GLB load failed for ${this.characterId}; falling back to Classic rig:`, err);
        void this.ensureClassicRigLoaded();
      });
  }

  /**
   * Lazily fetches & compiles this character's dedicated Meshy-sculpted Hero Costume GLB
   * (Thor Kandy, Goddess Rani, Speedster Raja, Commander Billie, Super Milo).
   * Called automatically on `setCostume(...)` and preloaded during Set Scene gathering so the
   * costume is ready before transformation without bloating cold startup!
   */
  preloadCostumeGlb(): void {
    if (this.disposed || this.costumeGlbRequested) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    const entry = CHARACTER_ASSET_MANIFEST[this.characterId];
    if (!entry) return;
    const loader = getSharedGltfLoader();

    if ((this.isHumanoid || entry.animLibraryUrl) && entry.thorGlbUrl) {
      this.costumeGlbRequested = true;
      void HumanoidGlbAdapter.load(loader, entry.thorGlbUrl, entry.animLibraryUrl, {
        characterId: this.characterId,
        extraAnimLibraries: entry.extraAnimLibraries,
        isFullCostumeModel: true,
        scale: entry.scale ?? 1,
        yOffset: entry.yOffset ?? 0,
        targetHeight: 1.86,
        clipMap: entry.clipMap,
      })
        .then((thorAdapter) => {
          if (this.disposed) {
            disposeObject3D(thorAdapter.root);
            return;
          }
          this.thorGlbAdapter = thorAdapter;
          this.rigContainer.add(thorAdapter.root);
          this.syncGlbPilotVisibility();
        })
        .catch((err) => {
          this.costumeGlbRequested = false;
          if (!this.disposed) {
            console.warn('[CharacterRig] 3D Thor Kandy GLB load failed; using standard Thor overlay:', err);
          }
        });
      return;
    }

    if (entry.costumeGlbUrl) {
      this.costumeGlbRequested = true;
      const targetPetHeight = this.descriptor.targetHeight;
      void QuadrupedGlbAdapter.load(loader, this.characterId, entry.costumeGlbUrl, {
        scale: entry.scale ?? 1,
        yOffset: entry.yOffset ?? 0,
        targetHeight: targetPetHeight,
        isFullCostumeModel: true,
      })
        .then((costumeAdapter) => {
          if (this.disposed) {
            disposeObject3D(costumeAdapter.root);
            return;
          }
          this.costumeQuadGlbAdapter = costumeAdapter;
          this.rigContainer.add(costumeAdapter.root);
          this.syncGlbPilotVisibility();
        })
        .catch((err) => {
          this.costumeGlbRequested = false;
          if (!this.disposed) {
            console.warn(`[CharacterRig] Costume Quadruped GLB load failed for ${this.characterId}; using overlay:`, err);
          }
        });
    }
  }

  get isBaseGlbRequested(): boolean {
    return this.baseGlbRequested;
  }

  get isCostumeGlbRequested(): boolean {
    return this.costumeGlbRequested;
  }

  /** Zero-risk live toggle between the skinned 3D GLB pilot and Classic procedural rig */
  setGlbPilotEnabled(enabled: boolean): void {
    this.glbPilotEnabled = enabled;
    if (!enabled) {
      void this.ensureClassicRigLoaded();
      if (this.classicVisualMesh && this.descriptor.species === 'human') {
        this.syncClassicHumanProps(false);
      }
    }
    this.syncGlbPilotVisibility();
  }

  get isGlbPilotEnabled(): boolean {
    return this.glbPilotEnabled;
  }

  get isGlbPilotReady(): boolean {
    return this.glbAdapter !== null || this.quadGlbAdapter !== null;
  }

  get isGlbPilotActive(): boolean {
    return this.glbPilotEnabled && (this.glbAdapter !== null || this.quadGlbAdapter !== null);
  }

  private get activeHumanoidAdapter(): HumanoidGlbAdapter | null {
    if (this.isThorCostume && this.thorGlbAdapter) {
      return this.thorGlbAdapter;
    }
    return this.glbAdapter;
  }

  private get isQuadHeroCostumeActive(): boolean {
    if (this.characterId === 'rani') return this.isGreekGoddess;
    if (this.characterId === 'raja') return this.isSpeedster;
    if (this.characterId === 'billie') return this.isCommander;
    if (this.characterId === 'milo') return this.isSuperdog;
    return false;
  }

  private get activeQuadGlbAdapter(): QuadrupedGlbAdapter | null {
    if (this.isQuadHeroCostumeActive && this.costumeQuadGlbAdapter) {
      return this.costumeQuadGlbAdapter;
    }
    return this.quadGlbAdapter;
  }

  private syncGlbPilotVisibility(): void {
    const active = this.isGlbPilotActive;
    const useThorGlb = active && this.isThorCostume && this.thorGlbAdapter !== null;
    const useCostumeQuadGlb =
      active && this.isQuadHeroCostumeActive && this.costumeQuadGlbAdapter !== null;
    if (this.classicVisualMesh) {
      this.classicVisualMesh.visible = !active;
    }
    if (this.glbAdapter) {
      this.glbAdapter.setVisible(active && !useThorGlb);
    }
    if (this.thorGlbAdapter) {
      this.thorGlbAdapter.setVisible(useThorGlb);
    }
    if (this.quadGlbAdapter) {
      this.quadGlbAdapter.setVisible(active && !useCostumeQuadGlb);
    }
    if (this.costumeQuadGlbAdapter) {
      this.costumeQuadGlbAdapter.setVisible(useCostumeQuadGlb);
    }
    this.syncSmokingVisibility();
  }

  private mapActivityToClip(state: AgentActivityState): RigClipName {
    switch (state) {
      case 'walking':
        return 'walk';
      case 'climbing_up':
      case 'climbing_down':
        return 'climb';
      case 'sitting':
        return 'sit';
      case 'napping':
        return 'nap';
      case 'eating':
        return 'eat';
      case 'talking':
        return 'talk';
      default:
        return 'idle';
    }
  }

  playClip(next: RigClipName, fadeDuration = 0.22): boolean {
    if (next === this.currentClip) return false;
    const prevAction = this.actions.get(this.currentClip);
    const nextAction = this.actions.get(next);
    if (!nextAction) return false;

    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prevAction) {
      if (fadeDuration <= 0) {
        prevAction.stop();
      } else {
        prevAction.crossFadeTo(nextAction, fadeDuration, false);
      }
    }
    this.currentClip = next;
    return true;
  }

  syncAndUpdate(
    dt: number,
    position: { x: number; y: number; z: number },
    yaw: number,
    state: AgentActivityState,
    speed: number,
    playBoost = false,
    leapHeight = 0,
    leapProgress = -1,
    stepOverProgress = -1,
    instantSnap = false
  ): void {
    this.root.position.set(position.x, position.y + leapHeight, position.z);
    this.root.rotation.y = yaw;

    const desiredClip = this.mapActivityToClip(state);
    this.elapsed += dt;
    const isMoving =
      (state === 'walking' || state === 'climbing_up' || state === 'climbing_down') &&
      speed > 0.05;
    const glbActive = this.isGlbPilotActive;

    // Shared smoking cycle state & 3D smoke rings (runs for BOTH Classic & 3D GLB Kandy!)
    let smokePhase = 0;
    let smokeLiftAmt = 0;
    let smokeInhaling = false;
    if (this.descriptor.capabilities.canSmoke && this.isSmoking) {
      const CYCLE = 3.1;
      this.smokeCycleTimer += dt;
      if (this.smokeCycleTimer >= CYCLE) {
        this.smokeCycleTimer -= CYCLE;
        this.exhaledInCycle = false;
      }
      const phase = this.smokeCycleTimer / CYCLE;
      smokePhase = phase;
      const smooth = (t: number) => t * t * (3 - 2 * t);
      if (phase < 0.24) {
        smokeLiftAmt = smooth(phase / 0.24);
      } else if (phase < 0.42) {
        smokeLiftAmt = 1;
        smokeInhaling = true;
      } else if (phase < 0.66) {
        smokeLiftAmt = 1 - smooth((phase - 0.42) / 0.24);
      }
      if (phase >= 0.47 && !this.exhaledInCycle) {
        this.exhaledInCycle = true;
        this.smokeRingCount++;
        if (this.smokeRingCount % 3 !== 2) {
          this.spawnSmokeRing(0);
          if (this.smokeRingCount % 3 === 1) {
            this.spawnSmokeRing(0.18);
          }
        }
        this.onSmokeExhale?.();
      }
    }

    // Update any active floating 3D smoke rings (mounted on this.root so they float cleanly for GLB Kandy too!)
    for (const ring of this.smokeRings) {
      if (!ring.active) continue;
      ring.age += dt;
      if (ring.age < 0) {
        ring.mesh.visible = false;
        continue;
      }
      const t = ring.age / ring.maxAge;
      if (t >= 1) {
        ring.active = false;
        ring.mesh.visible = false;
        continue;
      }
      ring.mesh.visible = true;
      ring.mesh.position.set(
        ring.origin.x + ring.vel.x * ring.age + Math.sin(ring.age * 3.1) * 0.018,
        ring.origin.y + ring.vel.y * ring.age,
        ring.origin.z + ring.vel.z * ring.age
      );
      const scale = 0.72 + t * 2.95;
      ring.mesh.scale.set(scale, scale, 0.75 + t * 0.65);
      ring.mesh.rotation.x = -0.52 - t * 0.42;
      ring.mat.opacity = Math.sin(Math.min(1, t) * Math.PI) * 0.56 * (1 - t * 0.35);
    }

    // Shared action elapsed timers & Mjölnir raise blend (read by BOTH Classic & GLB adapters —
    // runs for ALL human cast members so Classic visitors animate read_book & play_arcade!)
    if (this.descriptor.species === 'human') {
      if (this.scenePose === 'none' && this.mjolnirMode === 'none' && this.kandyAction !== 'none') {
        const isFiniteTransition =
          this.kandyAction === 'phone_pull_out' ||
          this.kandyAction === 'phone_put_away' ||
          this.kandyAction === 'vr_put_on' ||
          this.kandyAction === 'vr_take_off';
        const tempoScale = isFiniteTransition ? Math.max(0.4, getSimConfig().global.actionTempo) : 1.0;
        this.kandyActionElapsed += dt * tempoScale;
      }
      if (this.descriptor.capabilities.hasBespokeKandyRoutines) {
        const targetRaise = this.mjolnirMode === 'raise' ? 1 : 0;
        const raiseK = instantSnap ? 1 : 1 - Math.exp(-9 * dt);
        this.mjolnirRaiseBlend += (targetRaise - this.mjolnirRaiseBlend) * raiseK;
      }
    } else if (this.characterId === 'milo') {
      if (this.scenePose === 'none' && this.miloAction !== 'none') {
        const tempoScale =
          this.miloAction === 'swat_recoil' ? Math.max(0.4, getSimConfig().global.actionTempo) : 1.0;
        this.miloActionElapsed += dt * tempoScale;
      }
    } else if (
      (this.characterId === 'raja' || this.characterId === 'rani' || this.characterId === 'billie') &&
      this.scenePose === 'none' &&
      this.catAction !== 'none'
    ) {
      const tempoScale =
        this.catAction === 'scold_swat' ? Math.max(0.4, getSimConfig().global.actionTempo) : 1.0;
      this.catActionElapsed += dt * tempoScale;
    }

    // Smooth Set Scene Scale Interpolation (e.g. Goddess Rani doubling cleanly to 2.0x!)
    const scaleK = instantSnap ? 1 : 1 - Math.exp(-5.5 * dt);
    this.currentScale += (this.targetScale - this.currentScale) * scaleK;
    if (Math.abs(this.currentScale - this.targetScale) < 0.004) {
      this.currentScale = this.targetScale;
    }
    this.rigContainer.scale.setScalar(this.currentScale);
    this.headSocket.position.y = this.baseHeadY * this.currentScale;

    if (glbActive) {
      // Skip hidden Classic AnimationMixer & ~750 lines of procedural Classic bone updates!
      this.currentClip = desiredClip;
      if (this.haloGroup) {
        const targetSpinRate =
          this.characterId === 'billie' && this.isSecurityMode
            ? 22.0
            : isMoving
              ? playBoost
                ? 8.4
                : 2.6
              : 0;
        const spinSmooth = instantSnap
          ? 1
          : 1 - Math.exp(-(this.isSecurityMode ? 14.0 : 5.5) * dt);
        this.haloSpinRate += (targetSpinRate - this.haloSpinRate) * spinSmooth;
      }
    } else {
      // Remove previous frame's additive layered-idle offsets BEFORE `mixer.update` so sparse
      // Classic clips (which omit `k_head`/`k_torso`/`quadHead`/`quadBody` tracks) never drift!
      this.clearPreviousClassicLayeredOffsets();

      const clipChanged = this.playClip(desiredClip, instantSnap ? 0 : 0.22);

      const activeAction = this.actions.get(this.currentClip);
      if (activeAction && (desiredClip === 'walk' || desiredClip === 'climb')) {
        activeAction.timeScale = THREE.MathUtils.clamp(speed * 0.82, 0.6, 2.45);
      } else if (activeAction) {
        activeAction.timeScale = 1;
      }

      if (this.mixer) {
        this.mixer.update(instantSnap && clipChanged ? Math.max(dt, 0.016) : dt);
      }

      // Energetic airborne bounding arc pose during zoomie leaps & safe flat-floor cat hop-overs!
      if (leapProgress >= 0 && this.scenePose === 'none' && this.quadBody) {
        const pitch = -Math.cos(leapProgress * Math.PI) * 0.34;
        const spread = Math.sin(leapProgress * Math.PI);
        this.quadBody.rotation.x += pitch;
        if (this.quadLegFL) this.quadLegFL.rotation.x = -0.78 * spread;
        if (this.quadLegFR) this.quadLegFR.rotation.x = -0.66 * spread;
        if (this.quadLegBL) this.quadLegBL.rotation.x = 0.72 * spread;
        if (this.quadLegBR) this.quadLegBR.rotation.x = 0.62 * spread;
      }

      // Kandy graceful raised-knee high stride when stepping cleanly over a cat or Milo!
      if (stepOverProgress >= 0 && this.scenePose === 'none' && this.kandyLegRThigh && this.kandyLegRShin) {
        const stepLift = Math.sin(stepOverProgress * Math.PI);
        this.kandyLegRThigh.rotation.x = -0.82 * stepLift;
        this.kandyLegRShin.rotation.x = 0.72 * stepLift;
        if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.x = 0.28 * stepLift;
        if (this.kandyTorso) this.kandyTorso.rotation.x += 0.14 * stepLift;
        if (this.kandyHips) this.kandyHips.position.y += 0.04 * stepLift;
      }

    // 0b. Classic Sleeping Closed Eyes (humans + cats + Milo close their eyes when napping!)
    const washFaceEyes =
      this.descriptor.species === 'human' &&
      this.kandyAction === 'wash_face' &&
      (this.kandyActionElapsed % 2.4) / 2.4 >= 0.28 &&
      (this.kandyActionElapsed % 2.4) / 2.4 < 0.8;
    const closeClassicEyes = (state === 'napping' && this.scenePose === 'none') || washFaceEyes;
    this.classicEyesClosedState = closeClassicEyes;
    if (this.classicOpenEyes.length > 0 || this.classicClosedEyes.length > 0) {
      for (const e of this.classicOpenEyes) e.visible = !closeClassicEyes;
      for (const c of this.classicClosedEyes) c.visible = closeClassicEyes;
    }

    // 1. Raja & Billie: calm floating gold halo when idle; glows & spins while moving;
    //    Billie's halo transforms into a blazing fast-spinning Police Red & Blue Halo in Security Mode!
    if (this.haloGroup && this.haloMat && this.haloAuraMesh && this.haloAuraMat) {
      const policeActive =
        this.characterId === 'billie' && this.isSecurityMode && this.policeHaloGroup !== null;

      if (this.policeHaloGroup) {
        this.policeHaloGroup.visible = policeActive;
      }
      if (this.haloNormalRing) {
        this.haloNormalRing.visible = !policeActive;
      }
      this.haloAuraMesh.visible = !policeActive;

      if (policeActive) {
        const fastSmooth = 1 - Math.exp(-14.0 * dt);
        this.haloGlowAmount += (1.8 - this.haloGlowAmount) * fastSmooth;
        this.haloSpinRate += (22.0 - this.haloSpinRate) * fastSmooth;
        this.haloSpinAngle += this.haloSpinRate * dt;

        this.haloGroup.position.y =
          this.haloBaseY + 0.022 + Math.sin(this.elapsed * 16.0) * 0.012;
        this.haloGroup.rotation.set(
          Math.sin(this.elapsed * 12.0) * 0.1,
          this.haloSpinAngle,
          Math.cos(this.elapsed * 12.0) * 0.1
        );

        // Rapid alternating red/blue police strobe pulse + live PointLight glow!
        const blueHot = Math.sin(this.elapsed * 24.0) >= 0;
        if (this.policeBlueMat && this.policeRedMat) {
          this.policeBlueMat.emissiveIntensity = blueHot ? 3.5 : 1.15;
          this.policeRedMat.emissiveIntensity = blueHot ? 1.15 : 3.5;
        }
        if (this.policeBlueAuraMat && this.policeRedAuraMat) {
          this.policeBlueAuraMat.opacity = blueHot ? 0.68 : 0.22;
          this.policeRedAuraMat.opacity = blueHot ? 0.22 : 0.68;
        }
        if (this.haloGlintSprite) {
          this.haloGlintSprite.visible = false;
        }
      } else {
        const smooth = 1 - Math.exp(-5.5 * dt);
        const targetGlow = isMoving ? (playBoost ? 1.25 : 0.88) : 0;
        const targetSpinRate = isMoving ? (playBoost ? 8.4 : 2.6) : 0;

        this.haloGlowAmount += (targetGlow - this.haloGlowAmount) * smooth;
        this.haloSpinRate += (targetSpinRate - this.haloSpinRate) * smooth;
        this.haloSpinAngle += this.haloSpinRate * dt;

        const glow = this.haloGlowAmount;
        const tiltStrength = Math.min(1, this.haloSpinRate / 4.2);
        const wobbleX = Math.sin(this.haloSpinAngle) * 0.085 * tiltStrength;
        const wobbleZ = Math.cos(this.haloSpinAngle) * 0.065 * tiltStrength;

        this.haloGroup.position.y =
          this.haloBaseY + Math.sin(this.elapsed * 2.4) * 0.01 + glow * 0.008;
        this.haloGroup.rotation.set(wobbleX, this.haloSpinAngle, wobbleZ);

        // Subtle realistic gold halo: soft gentle glow while standing, same slim size spinning & lightly tilting while moving!
        this.haloMat.emissiveIntensity = 0.34 + glow * 0.28;
        this.haloAuraMat.opacity = 0.06 + glow * 0.1;
        this.haloAuraMesh.scale.set(1, 1, 1);

        if (this.haloGlintSprite) {
          const gMat = this.haloGlintSprite.material as THREE.SpriteMaterial;
          if (glow > 0.08) {
            this.haloGlintSprite.visible = true;
            const rimAngle = this.haloSpinAngle * 1.4;
            this.haloGlintSprite.position.set(
              Math.cos(rimAngle) * 0.086,
              0.008,
              Math.sin(rimAngle) * 0.086
            );
            const s = 0.018 + Math.min(1.0, glow) * 0.032;
            this.haloGlintSprite.scale.set(s, s, 1);
            gMat.opacity = Math.min(0.5, glow * 0.45);
            gMat.rotation = this.haloSpinAngle * 0.5;
          } else {
            this.haloGlintSprite.visible = false;
            gMat.opacity = 0;
          }
        }
      }
    }

    // 2. Queen Rani: calm regal crown when idle; subtle sparkling star glints & shimmer while moving!
    if (this.tiaraGoldMat && this.tiaraGemMat && this.tiaraSparkles.length > 0) {
      const smooth = 1 - Math.exp(-6.0 * dt);
      const targetActivity = isMoving ? 1 : 0;
      this.tiaraActivity += (targetActivity - this.tiaraActivity) * smooth;

      let shimmerPeak = 0;
      if (this.tiaraActivity > 0.02) {
        this.tiaraPhase += dt * 2.1;
        for (let i = 0; i < this.tiaraSparkles.length; i++) {
          const sp = this.tiaraSparkles[i].sprite;
          const mat = sp.material as THREE.SpriteMaterial;
          // Staggered delicate twinkle wave across the 3 crown jewel points while Rani struts
          const wave = Math.sin(this.tiaraPhase + i * ((Math.PI * 2) / 3));
          const env = wave > 0 ? Math.pow(wave, 2.2) * this.tiaraActivity : 0;
          if (env > shimmerPeak) shimmerPeak = env;

          if (env > 0.03) {
            sp.visible = true;
            const sz = 0.02 + env * 0.11;
            sp.scale.set(sz, sz, 1);
            mat.opacity = env * 0.94;
            mat.rotation = this.tiaraPhase * 0.6 + i;
          } else {
            sp.visible = false;
            mat.opacity = 0;
          }
        }
      } else {
        for (const item of this.tiaraSparkles) {
          item.sprite.visible = false;
          (item.sprite.material as THREE.SpriteMaterial).opacity = 0;
        }
      }

      this.tiaraGoldMat.emissiveIntensity =
        0.26 + this.tiaraActivity * 0.22 + shimmerPeak * 0.34;
      this.tiaraGemMat.emissiveIntensity =
        0.34 + this.tiaraActivity * 0.28 + shimmerPeak * 0.62;
    }

    // Smoothly damp Classic Kandy's head back toward neutral on clips that don't keyframe k_head
    // ('sit', 'walk', 'climb') — eliminates abrupt head snaps when leaving smoke / look_up / actions!
    if (
      this.kandyHead &&
      (this.currentClip === 'sit' || this.currentClip === 'walk' || this.currentClip === 'climb')
    ) {
      const headK = instantSnap ? 1 : 1 - Math.exp(-10 * dt);
      this.kandyHead.rotation.x += (0 - this.kandyHead.rotation.x) * headK;
      this.kandyHead.rotation.y += (0 - this.kandyHead.rotation.y) * headK;
      this.kandyHead.rotation.z += (0 - this.kandyHead.rotation.z) * headK;
    }

    // 3. Classic Kandy Animated Smoking Arm (uses shared smokePhase/smokeLiftAmt computed above!)
    if (this.smokingGroup && this.kandyArmRUpper && this.kandyArmRFore) {
      this.smokingGroup.visible = this.isSmoking;
      if (this.isSmoking) {
        const phase = smokePhase;
        const liftAmt = smokeLiftAmt;
        const inhaling = smokeInhaling;

        // Relaxed upright seated back + gentle upward head tilt while exhaling smoke rings!
        const exT =
          phase >= 0.44 && phase <= 0.82
            ? Math.sin(((phase - 0.44) / 0.38) * Math.PI)
            : 0;
        if (this.kandyTorso) {
          this.kandyTorso.rotation.x = -0.02 - exT * 0.04;
        }
        if (this.kandyHead) {
          this.kandyHead.rotation.set(-0.02 - exT * 0.16, exT * Math.sin(this.elapsed * 0.7) * 0.12, 0);
        }

        // Left arm rests casually across lap while seated
        if (state === 'sitting' && this.kandyArmLUpper && this.kandyArmLFore) {
          this.kandyArmLUpper.rotation.set(-0.34, 0, -0.08);
          this.kandyArmLFore.rotation.set(-0.72, 0, 0.18);
        }

        // Interpolate right shoulder & elbow cleanly from relaxed chest-side rest INWARD to center lips!
        // Note: Classic Kandy right arm sits at +X, so NEGATIVE rz swings inward toward center mouth (x=0)!
        const restUpperX = state === 'sitting' ? -0.36 : -0.22;
        const restUpperZ = 0.08;
        const restForeX = state === 'sitting' ? -1.15 : -0.78;
        const restForeZ = -0.14;

        const mouthUpperX = -1.71;
        const mouthUpperY = 0;
        const mouthUpperZ = -0.55;
        const mouthForeX = -1.22;
        const mouthForeZ = -0.47;

        this.kandyArmRUpper.rotation.set(
          THREE.MathUtils.lerp(restUpperX, mouthUpperX, liftAmt),
          THREE.MathUtils.lerp(0, mouthUpperY, liftAmt),
          THREE.MathUtils.lerp(restUpperZ, mouthUpperZ, liftAmt)
        );
        this.kandyArmRFore.rotation.set(
          THREE.MathUtils.lerp(restForeX, mouthForeX, liftAmt),
          0,
          THREE.MathUtils.lerp(restForeZ, mouthForeZ, liftAmt)
        );
        this.smokingGroup.quaternion.slerpQuaternions(
          this.classicCigRestQuat,
          this.classicCigDragQuat,
          liftAmt
        );

        // Ember flares bright orange while taking a drag!
        if (this.cigaretteEmberMat) {
          this.cigaretteEmberMat.emissiveIntensity = inhaling
            ? 4.4 + Math.sin(this.elapsed * 18) * 0.45
            : 1.85;
        }

        // Continuous wispy ember smoke puffs rising from the lit cigarette tip
        for (let i = 0; i < this.smokePuffs.length; i++) {
          const puff = this.smokePuffs[i];
          const pPhase = (this.elapsed * 0.62 + i / this.smokePuffs.length) % 1;
          puff.position.set(
            Math.sin(this.elapsed * 2.4 + i * 2) * 0.025 * pPhase,
            0.02 + pPhase * 0.24,
            0.09 + Math.cos(this.elapsed * 1.8 + i) * 0.02 * pPhase
          );
          puff.scale.setScalar(0.55 + pPhase * 1.45);
          (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(pPhase * Math.PI) * 0.36;
        }
      }
    }

    // 3b. Classic Human Held Prop Visibility (unconditional so Set Scene / Replay transitions never leak props!)
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanProps(true);
    }

    // 3c. Classic Human Routine Poses (Kandy routines + shared Arcade & Reading poses for ALL humans!)
    if (this.descriptor.species === 'human' && this.scenePose === 'none' && this.mjolnirMode === 'none') {
      if (
        this.kandyArmLUpper &&
        this.kandyArmLFore &&
        this.kandyArmRUpper &&
        this.kandyArmRFore &&
        !this.isSmoking
      ) {
        const t = this.kandyActionElapsed;
        if (this.kandyAction === 'pull_trousers_down' || this.kandyAction === 'pull_trousers_up') {
          const prog = Math.min(1, t / 0.78);
          const dirWave = this.kandyAction === 'pull_trousers_down' ? prog : 1 - prog;
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.16 + dirWave * 0.24;
          this.kandyArmLUpper.rotation.set(-0.35 - dirWave * 0.45, 0, -0.14);
          this.kandyArmRUpper.rotation.set(-0.35 - dirWave * 0.45, 0, 0.14);
          this.kandyArmLFore.rotation.set(-0.25 - dirWave * 0.22, 0, 0);
          this.kandyArmRFore.rotation.set(-0.25 - dirWave * 0.22, 0, 0);
        } else if (this.kandyAction === 'toilet_sit') {
          // Upright relaxed seated toilet pose (~2-4 deg, matching Sims 1-3!) with hands calmly over upper thighs
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.04 + Math.sin(t * 1.5) * 0.015;
          if (this.kandyHead) {
            this.kandyHead.rotation.set(0.07 + Math.sin(t * 1.1) * 0.03, Math.sin(t * 0.85) * 0.14, 0);
          }
          this.kandyArmLUpper.rotation.set(-0.34, 0, -0.06);
          this.kandyArmRUpper.rotation.set(-0.34, 0, 0.06);
          this.kandyArmLFore.rotation.set(-0.56, 0, 0.16);
          this.kandyArmRFore.rotation.set(-0.56, 0, -0.16);
        } else if (this.kandyAction === 'toilet_wipe') {
          // Phase 1 (0..0.44): gentle upright reach to side for tissue while right arm rests calmly on thigh!
          // Phase 2 (0.44..1.0): modest upright torso & discreet hip-level wipe!
          const p = Math.min(1, t / 1.55);
          if (p < 0.44) {
            const r = Math.sin((p / 0.44) * Math.PI * 0.5);
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.05, -0.14 * r, 0.05 * r);
            if (this.kandyHead) this.kandyHead.rotation.set(0.08, -0.22 * r, 0);
            this.kandyArmLUpper.rotation.set(-0.28 * r, 0, -0.48 * r);
            this.kandyArmLFore.rotation.set(-0.32 * r, 0, 0);
            this.kandyArmRUpper.rotation.set(-0.34, 0, 0.06);
            this.kandyArmRFore.rotation.set(-0.56, 0, -0.16);
          } else {
            const w = (p - 0.44) / 0.56;
            const sweep = Math.sin(w * Math.PI * 2);
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.08, 0.05, -0.03);
            if (this.kandyHead) this.kandyHead.rotation.set(0.1, 0.04, 0);
            this.kandyArmLUpper.rotation.set(-0.28 + sweep * 0.08, 0, 0.08);
            this.kandyArmLFore.rotation.set(-0.52 + sweep * 0.1, 0, 0.32);
            this.kandyArmRUpper.rotation.set(-0.34, 0, 0.06);
            this.kandyArmRFore.rotation.set(-0.56, 0, -0.16);
          }
        } else if (this.kandyAction === 'toilet_flush') {
          const press = Math.sin(Math.min(1, t / 0.9) * Math.PI);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14 * press;
          this.kandyArmRUpper.rotation.set(-0.88 * press, 0, -0.06);
          this.kandyArmRFore.rotation.set(-0.36 * press, 0, 0);
        } else if (this.kandyAction === 'toilet_pee') {
          // Tasteful standing pose facing toilet bowl with hands neatly tucked close in front of groin
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.06 + Math.sin(t * 2.2) * 0.015;
          if (this.kandyHead) this.kandyHead.rotation.set(0.18, Math.sin(t * 0.9) * 0.06, 0);
          this.kandyArmLUpper.rotation.set(-0.18, 0, -0.04);
          this.kandyArmRUpper.rotation.set(-0.18, 0, 0.04);
          this.kandyArmLFore.rotation.set(-0.34, 0, 0.44);
          this.kandyArmRFore.rotation.set(-0.34, 0, -0.44);
        } else if (this.kandyAction === 'wash_hands') {
          // Reach briefly to turn tap ON, then animated two-handed soapy scrub under running stream!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14;
          if (this.kandyHead) this.kandyHead.rotation.set(0.22, 0, 0);
          if (t < 0.32) {
            const reach = Math.sin((t / 0.32) * Math.PI);
            this.kandyArmRUpper.rotation.set(-0.85 - reach * 0.25, 0, -0.06);
            this.kandyArmRFore.rotation.set(-0.45, 0, 0.15);
            this.kandyArmLUpper.rotation.set(-0.65, 0, 0.1);
            this.kandyArmLFore.rotation.set(-0.55, 0, -0.12);
          } else {
            const scrub = Math.sin(t * 16.0);
            this.kandyArmLUpper.rotation.set(-0.78 + scrub * 0.08, 0, 0.24);
            this.kandyArmRUpper.rotation.set(-0.78 - scrub * 0.08, 0, -0.24);
            this.kandyArmLFore.rotation.set(-0.68 - scrub * 0.14, 0, -0.28);
            this.kandyArmRFore.rotation.set(-0.68 + scrub * 0.14, 0, 0.28);
          }
        } else if (this.kandyAction === 'fill_kettle') {
          // Hold electric kettle steadily out beneath the kitchen chrome swan-neck tap!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.1;
          if (this.kandyHead) this.kandyHead.rotation.set(0.18, 0, 0);
          this.kandyArmRUpper.rotation.set(-0.82, 0.12, -0.08);
          this.kandyArmRFore.rotation.set(-0.36, 0, 0.12);
          const tapReach = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) : 0;
          this.kandyArmLUpper.rotation.set(-0.45 - tapReach * 0.55, 0, 0.12);
          this.kandyArmLFore.rotation.set(-0.42 - tapReach * 0.2, 0, -0.1);
        } else if (this.kandyAction === 'drink_coffee') {
          // Leisurely 2.5s slow arm-to-mouth sipping cycle repeating smoothly across the 5s coffee break!
          const SIP_CYCLE = 2.5;
          const phase = (t % SIP_CYCLE) / SIP_CYCLE;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          let lift = 0;
          if (phase < 0.34) {
            lift = smooth(phase / 0.34);
          } else if (phase < 0.54) {
            lift = 1;
          } else if (phase < 0.86) {
            lift = 1 - smooth((phase - 0.54) / 0.32);
          }
          const restUpperX = state === 'sitting' ? -0.34 : -0.28;
          const restForeX = state === 'sitting' ? -0.56 : -0.48;
          this.kandyArmRUpper.rotation.set(
            THREE.MathUtils.lerp(restUpperX, -1.24, lift),
            THREE.MathUtils.lerp(0.06, -0.28, lift),
            THREE.MathUtils.lerp(-0.1, 0.24, lift)
          );
          this.kandyArmRFore.rotation.set(
            THREE.MathUtils.lerp(restForeX, -1.26, lift),
            0,
            THREE.MathUtils.lerp(0.08, 0.26, lift)
          );
          if (this.kandyHead) {
            this.kandyHead.rotation.set(-0.1 * lift, 0, 0);
          }
        } else if (this.kandyAction === 'spray_bottle') {
          // Aim water spray bottle gently downward at Milo with crisp double trigger-squeeze pumps!
          const pump = Math.sin(t * 16.0) * 0.1;
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14;
          if (this.kandyHead) this.kandyHead.rotation.set(0.24, 0, 0);
          this.kandyArmRUpper.rotation.set(-0.96 + pump, 0.08, -0.08);
          this.kandyArmRFore.rotation.set(-0.24 - pump * 0.6, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.25, 0, 0.18);
          this.kandyArmLFore.rotation.set(-0.45, 0, 0);
        } else if (this.kandyAction === 'laser_pointer') {
          // Playfully sweep the handheld red laser pointer across the Living Room floor for Raja!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.08;
          if (this.kandyHead) this.kandyHead.rotation.set(0.18, Math.sin(t * 2.2) * 0.24, 0);
          this.kandyArmRUpper.rotation.set(
            -0.88 + Math.sin(t * 2.1) * 0.14,
            Math.sin(t * 2.6) * 0.34,
            -0.08
          );
          this.kandyArmRFore.rotation.set(-0.22 + Math.cos(t * 2.8) * 0.1, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.18, 0, 0.16);
          this.kandyArmLFore.rotation.set(-0.35, 0, 0);
        } else if (this.kandyAction === 'clean_tp') {
          // Bend forward briskly gathering up Raja's shredded toilet paper ribbon in the Bathroom!
          const sweep = Math.sin(t * 9.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.42 + Math.abs(sweep) * 0.08;
          if (this.kandyHead) this.kandyHead.rotation.set(0.26, sweep * 0.12, 0);
          this.kandyArmLUpper.rotation.set(-0.82 + sweep * 0.18, 0, 0.22);
          this.kandyArmRUpper.rotation.set(-0.82 - sweep * 0.18, 0, -0.22);
          this.kandyArmLFore.rotation.set(-0.42, 0, -0.18);
          this.kandyArmRFore.rotation.set(-0.42, 0, 0.18);
        } else if (this.kandyAction === 'belly_rub') {
          // Kneeling warmly beside a belly-up pet giving extra-affectionate two-handed tummy scritches!
          const rub = Math.sin(t * 14.0);
          if (this.kandyHips) this.kandyHips.position.set(0, 0.5, 0);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.54 + Math.sin(t * 4.5) * 0.04, 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.32, Math.sin(t * 3.2) * 0.1, 0);
          if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.28, 0, 0.12);
          if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.32, 0, 0);
          if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.36, 0, -0.12);
          if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.42, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.56 + rub * 0.12, 0, 0.16);
          this.kandyArmRUpper.rotation.set(-0.56 - rub * 0.12, 0, -0.16);
          this.kandyArmLFore.rotation.set(-0.34 - rub * 0.14, 0, -0.14);
          this.kandyArmRFore.rotation.set(-0.34 + rub * 0.14, 0, 0.14);
        } else if (this.kandyAction === 'comfort_milo') {
          // V2.57 Grounded single-knee kneel beside Milo's blanket with slow soothing right-hand blanket pats!
          // (Note: Classic anatomical right arm is `kandyArmLUpper/LFore` at -X, left arm is `kandyArmR` at +X;
          // Classic legs: `kandyLegRThigh` (+X, anatomical left front foot flat on y=0), `kandyLegLThigh` (-X, anatomical right knee on floor!))
          const patCycle = (t % 1.6) / 1.6;
          const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
          const patPress =
            patCycle < 0.45
              ? ease(patCycle / 0.45)
              : patCycle < 0.58
                ? 1.0
                : 1.0 - ease((patCycle - 0.58) / 0.42);
          if (this.kandyHips) this.kandyHips.position.set(0, 0.5, 0);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.84 + patPress * 0.06, 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.32 + patPress * 0.05, Math.sin(t * 2.1) * 0.08, 0);
          // Front left foot planted flat on floor (`kandyLegR` at +X, angled cleanly outward +0.22 clear of blanket mat!)
          if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-1.54, 0, 0.22);
          if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.54, 0, 0);
          if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(0.08, 0, -0.1);
          if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.52, 0, 0);
          // Anatomical right arm (`kandyArmL`) reaches forward & down onto Milo's blanket dome (hover -> gentle pat!)
          this.kandyArmLUpper.rotation.set(
            THREE.MathUtils.lerp(-0.82, -0.96, patPress),
            0,
            0.22
          );
          this.kandyArmLFore.rotation.set(
            THREE.MathUtils.lerp(-0.62, -0.1, patPress),
            0,
            -0.08
          );
          // Anatomical left arm (`kandyArmR`) rests steadily braced down on raised left knee
          this.kandyArmRUpper.rotation.set(-0.34, 0, 0.06);
          this.kandyArmRFore.rotation.set(-0.56, 0, 0.04);
        } else if (this.kandyAction === 'play_arcade') {
          const stick = Math.sin(t * 11.5);
          const mash = Math.sin(t * 22.0);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.1;
          if (this.kandyHead) this.kandyHead.rotation.set(0.08, Math.sin(t * 3.1) * 0.08, 0);
          this.kandyArmLUpper.rotation.set(-0.72 + stick * 0.08, 0.1, 0.12);
          this.kandyArmLFore.rotation.set(-0.55 + stick * 0.14, 0, -0.1);
          this.kandyArmRUpper.rotation.set(-0.7 - mash * 0.05, -0.1, -0.12);
          this.kandyArmRFore.rotation.set(-0.52 + mash * 0.1, 0, 0.1);
        } else if (this.kandyAction === 'arcade_cheer') {
          const pump = Math.sin(t * 10.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = -0.06;
          if (this.kandyHead) this.kandyHead.rotation.set(-0.12 + pump * 0.05, 0, 0);
          this.kandyArmLUpper.rotation.set(-2.55 + pump * 0.18, 0, 0.25);
          this.kandyArmLFore.rotation.set(-0.35 + pump * 0.14, 0, 0);
          this.kandyArmRUpper.rotation.set(-2.55 - pump * 0.18, 0, -0.25);
          this.kandyArmRFore.rotation.set(-0.35 - pump * 0.14, 0, 0);
        } else if (this.kandyAction === 'arcade_moan') {
          const shake = Math.sin(t * 6.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.16;
          if (this.kandyHead) this.kandyHead.rotation.set(0.2, shake * 0.16, 0);
          // Anatomical right hand (`kandyArmLUpper/LFore` at -X) presses directly against forehead!
          this.kandyArmLUpper.rotation.set(-1.68, 0, 0.18);
          this.kandyArmLFore.rotation.set(-1.85, 0, 0.44);
          this.kandyArmRUpper.rotation.set(-0.24, 0, 0.14);
          this.kandyArmRFore.rotation.set(-0.45, 0, -0.1);
        } else if (this.kandyAction === 'read_book') {
          const cycle = t % 3.8;
          const flip = cycle < 0.65 ? Math.sin((cycle / 0.65) * Math.PI) : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.06;
          if (this.kandyHead) this.kandyHead.rotation.set(0.24, Math.sin(t * 0.9) * 0.06, 0);
          // Left arm holds open book steady centered in front of chest; Right arm cradles edge & sweeps to turn page!
          this.kandyArmLUpper.rotation.set(-0.46, 0, 0.22);
          this.kandyArmLFore.rotation.set(-1.18, 0, 0.34);
          this.kandyArmRUpper.rotation.set(-0.46 - flip * 0.12, 0, -0.22 - flip * 0.12);
          this.kandyArmRFore.rotation.set(-1.18 - flip * 0.18, 0, -0.34 - flip * 0.28);
        } else if (this.kandyAction === 'reach_high_cupboard') {
          const lift = Math.sin(Math.min(1, t / 0.65) * Math.PI * 0.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = -0.05 * lift;
          if (this.kandyHead) this.kandyHead.rotation.set(-0.22 * lift, 0, 0);
          this.kandyArmRUpper.rotation.set(-0.4 - lift * 1.9, 0, -0.14);
          this.kandyArmRFore.rotation.set(-0.35 - lift * 0.25, 0, 0);
        } else if (this.kandyAction === 'reach_low_cupboard') {
          const bend = Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.44 * bend;
          if (this.kandyHead) this.kandyHead.rotation.set(0.24 * bend, 0, 0);
          this.kandyArmRUpper.rotation.set(-0.78 * bend, 0, -0.08);
          this.kandyArmRFore.rotation.set(-0.36 * bend, 0, 0);
        } else if (this.kandyAction === 'cook_hob') {
          const stir = Math.sin(t * 6.4);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.12;
          if (this.kandyHead) this.kandyHead.rotation.set(0.22, Math.sin(t * 1.4) * 0.06, 0);
          this.kandyArmRUpper.rotation.set(-0.64 + stir * 0.08, -0.1, -0.12);
          this.kandyArmRFore.rotation.set(-0.62 + stir * 0.14, 0, 0.1);
          this.kandyArmLUpper.rotation.set(-0.5, 0.1, 0.14);
          this.kandyArmLFore.rotation.set(-0.52, 0, -0.1);
        } else if (this.kandyAction === 'eat_meal') {
          // Sims-4 seated eating cycle (3.2s): Left arm holds centered bowl/plate level in front;
          // Right arm scoops from center of dish & lifts spoon/fork cleanly inward to center lips!
          const EAT_CYCLE = 3.2;
          const phase = (t % EAT_CYCLE) / EAT_CYCLE;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          let lift = 0;
          let scoopDip = 0;
          let chewNod = 0;
          if (phase >= 0.06 && phase < 0.28) scoopDip = Math.sin(((phase - 0.06) / 0.22) * Math.PI);
          else if (phase >= 0.28 && phase < 0.44) lift = smooth((phase - 0.28) / 0.16);
          else if (phase >= 0.44 && phase < 0.58) lift = 1;
          else if (phase >= 0.58 && phase < 0.76) lift = 1 - smooth((phase - 0.58) / 0.18);
          else if (phase >= 0.76) chewNod = Math.sin(((phase - 0.76) / 0.24) * Math.PI * 4) * 0.035;

          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.04 + (1 - lift) * 0.04;
          if (this.kandyHead) this.kandyHead.rotation.set(0.08 + (1 - lift) * 0.14 + chewNod, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.36, 0, 0.28);
          this.kandyArmLFore.rotation.set(-1.12, 0, 0.44);
          this.kandyArmRUpper.rotation.set(
            THREE.MathUtils.lerp(-0.86, -1.42, lift) + scoopDip * 0.06,
            0,
            THREE.MathUtils.lerp(0, -0.55, lift)
          );
          this.kandyArmRFore.rotation.set(
            THREE.MathUtils.lerp(-0.64, -1.52, lift) - scoopDip * 0.05,
            0,
            THREE.MathUtils.lerp(-0.95, -0.39, lift)
          );
        } else if (this.kandyAction === 'eat_lunch') {
          // Classic Lunch at Round Oak Pedestal Table (6.4s 2-beat cycle: upright sandwich bite -> upright coffee sip!)
          const BEAT = 3.2;
          const phase = (t % BEAT) / BEAT;
          const isSip = (t % 6.4) >= 3.2;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          let lift = 0;
          let chewNod = 0;
          if (phase >= 0.16 && phase < 0.36) lift = smooth((phase - 0.16) / 0.2);
          else if (phase >= 0.36 && phase < 0.56) lift = 1;
          else if (phase >= 0.56 && phase < 0.76) lift = 1 - smooth((phase - 0.56) / 0.2);
          else if (phase >= 0.76) chewNod = Math.sin(((phase - 0.76) / 0.24) * Math.PI * 4) * 0.032;

          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.04 + (1 - lift) * 0.03;
          if (this.kandyHead) {
            this.kandyHead.rotation.set(
              (isSip ? -0.06 * lift : 0.06) + (1 - lift) * 0.12 + chewNod,
              0,
              0
            );
          }
          this.kandyArmLUpper.rotation.set(-0.36, 0, 0.12);
          this.kandyArmLFore.rotation.set(-0.88, 0, 0.2);
          if (isSip) {
            // Beat 2: Drink Coffee arm trajectory + keep steaming mug strictly upright with gentle 18° lip tilt!
            this.kandyArmRUpper.rotation.set(
              THREE.MathUtils.lerp(-0.34, -1.24, lift),
              THREE.MathUtils.lerp(0.06, -0.28, lift),
              THREE.MathUtils.lerp(-0.1, 0.24, lift)
            );
            this.kandyArmRFore.rotation.set(
              THREE.MathUtils.lerp(-0.56, -1.26, lift),
              0,
              THREE.MathUtils.lerp(0.08, 0.26, lift)
            );
          } else {
            // Beat 1: Raise triangular sandwich half smoothly toward mouth!
            this.kandyArmRUpper.rotation.set(
              THREE.MathUtils.lerp(-0.56, -1.32, lift),
              0,
              THREE.MathUtils.lerp(-0.12, -0.46, lift)
            );
            this.kandyArmRFore.rotation.set(
              THREE.MathUtils.lerp(-0.82, -1.42, lift),
              0,
              THREE.MathUtils.lerp(-0.35, -0.36, lift)
            );
          }

          // Counter-rotate held sandwich half / coffee mug against forearm chain so BOTH stay strictly upright!
          _tmpLunchArmQ.identity();
          if (this.kandyTorso) {
            _tmpLunchPartQ.setFromEuler(this.kandyTorso.rotation);
            _tmpLunchArmQ.multiply(_tmpLunchPartQ);
          }
          _tmpLunchPartQ.setFromEuler(this.kandyArmRUpper.rotation);
          _tmpLunchArmQ.multiply(_tmpLunchPartQ);
          _tmpLunchPartQ.setFromEuler(this.kandyArmRFore.rotation);
          _tmpLunchArmQ.multiply(_tmpLunchPartQ);
          _tmpLunchArmQ.invert();

          if (isSip) {
            if (this.kandyHeldMug) {
              _tmpLunchDesQ.setFromEuler(_tmpLunchEuler.set(0.28 * lift, Math.PI / 2, 0, 'XYZ'));
              this.kandyHeldMug.quaternion.copy(_tmpLunchArmQ).multiply(_tmpLunchDesQ);
            }
          } else {
            _tmpLunchDesQ.setFromEuler(_tmpLunchEuler.set(0.22 * lift, 0.25, 0, 'XYZ'));
            if (this.kandyHeldSandwichHam) {
              this.kandyHeldSandwichHam.quaternion.copy(_tmpLunchArmQ).multiply(_tmpLunchDesQ);
            }
            if (this.kandyHeldSandwichCheese) {
              this.kandyHeldSandwichCheese.quaternion.copy(_tmpLunchArmQ).multiply(_tmpLunchDesQ);
            }
          }
        } else if (this.kandyAction === 'wash_dishes') {
          const scrub = Math.sin(t * 10.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.18;
          if (this.kandyHead) this.kandyHead.rotation.set(0.26, scrub * 0.05, 0);
          this.kandyArmLUpper.rotation.set(-0.68 + scrub * 0.08, 0.12, 0.14);
          this.kandyArmLFore.rotation.set(-0.58 - scrub * 0.14, 0, -0.12);
          this.kandyArmRUpper.rotation.set(-0.68 - scrub * 0.08, -0.12, -0.14);
          this.kandyArmRFore.rotation.set(-0.58 + scrub * 0.14, 0, 0.12);
        } else if (this.kandyAction === 'phone_pull_out' || this.kandyAction === 'phone_put_away') {
          // Note: Classic Kandy's anatomical right arm (-X in +Z facing) is kandyArmLUpper / kandyArmLFore!
          const dur = this.kandyAction === 'phone_pull_out' ? 1.1 : 1.0;
          const raw = THREE.MathUtils.clamp(t / dur, 0, 1);
          const prog = this.kandyAction === 'phone_pull_out' ? raw : 1 - raw;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          if (prog < 0.4) {
            const r = smooth(prog / 0.4);
            if (this.kandyTorso) this.kandyTorso.rotation.x = 0.05 * r;
            if (this.kandyHead) this.kandyHead.rotation.set(0.14 * r, -0.08 * r, 0);
            this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(0, 0.14, r), 0, THREE.MathUtils.lerp(0, 0.16, r));
            this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-0.15, -0.52, r), 0, -0.12 * r);
          } else {
            const l = smooth((prog - 0.4) / 0.6);
            if (this.kandyTorso) this.kandyTorso.rotation.x = 0.05 + 0.04 * l;
            if (this.kandyHead) this.kandyHead.rotation.set(0.14 + 0.24 * l, 0, 0);
            this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(0.14, -0.56, l), 0, THREE.MathUtils.lerp(0.16, 0.22, l));
            this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-0.52, -1.16, l), 0, THREE.MathUtils.lerp(-0.12, 0.16, l));
          }
          if (this.kandyHeldSmartphone) {
            _tmpLunchArmQ.identity();
            if (this.kandyTorso) {
              _tmpLunchPartQ.setFromEuler(this.kandyTorso.rotation);
              _tmpLunchArmQ.multiply(_tmpLunchPartQ);
            }
            _tmpLunchPartQ.setFromEuler(this.kandyArmLUpper.rotation);
            _tmpLunchArmQ.multiply(_tmpLunchPartQ);
            _tmpLunchPartQ.setFromEuler(this.kandyArmLFore.rotation);
            _tmpLunchArmQ.multiply(_tmpLunchPartQ);
            _tmpLunchArmQ.invert();
            _tmpLunchDesQ.setFromEuler(_tmpLunchEuler.set(-0.58, Math.PI, 0, 'XYZ'));
            this.kandyHeldSmartphone.quaternion.copy(_tmpLunchArmQ).multiply(_tmpLunchDesQ);
          }
        } else if (this.kandyAction === 'phone_doom_scroll') {
          const seated = state === 'sitting';
          const walking = state === 'walking';
          const scrollCycle = (t % 1.95) / 1.95;
          const thumbFlick =
            scrollCycle >= 0.72 && scrollCycle < 0.9
              ? Math.sin(((scrollCycle - 0.72) / 0.18) * Math.PI)
              : 0;
          const reactCycle = (t % 6.5) / 6.5;
          const headYaw =
            reactCycle >= 0.65 && reactCycle < 0.88
              ? Math.sin(((reactCycle - 0.65) / 0.23) * Math.PI * 3) * 0.09
              : Math.sin(t * 0.7) * 0.025;
          const glanceCycle = (t % 4.6) / 4.6;
          const glanceUp =
            walking && glanceCycle >= 0.78 && glanceCycle < 0.94
              ? Math.sin(((glanceCycle - 0.78) / 0.16) * Math.PI)
              : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.x = seated ? 0.1 : 0.07;
          if (this.kandyHead) {
            this.kandyHead.rotation.set((seated ? 0.36 : 0.42) - glanceUp * 0.24 + thumbFlick * 0.02, headYaw, 0);
          }
          // Anatomical right arm (-X = kandyArmL) holds smartphone steady; anatomical left (+X = kandyArmR) supports when seated!
          this.kandyArmLUpper.rotation.set(seated ? -0.56 : -0.52, 0, 0.24);
          this.kandyArmLFore.rotation.set((seated ? -1.16 : -1.06) + thumbFlick * 0.08, 0, 0.18);
          if (seated) {
            this.kandyArmRUpper.rotation.set(-0.48, 0, -0.22);
            this.kandyArmRFore.rotation.set(-0.98, 0, -0.16);
          }
          if (this.kandyHeldSmartphone) {
            _tmpLunchArmQ.identity();
            if (this.kandyTorso) {
              _tmpLunchPartQ.setFromEuler(this.kandyTorso.rotation);
              _tmpLunchArmQ.multiply(_tmpLunchPartQ);
            }
            _tmpLunchPartQ.setFromEuler(this.kandyArmLUpper.rotation);
            _tmpLunchArmQ.multiply(_tmpLunchPartQ);
            _tmpLunchPartQ.setFromEuler(this.kandyArmLFore.rotation);
            _tmpLunchArmQ.multiply(_tmpLunchPartQ);
            _tmpLunchArmQ.invert();
            // Screen faces Kandy's eyes (tilted back ~32° toward face!)
            _tmpLunchDesQ.setFromEuler(_tmpLunchEuler.set(-0.56 + thumbFlick * 0.06, Math.PI, 0, 'XYZ'));
            this.kandyHeldSmartphone.quaternion.copy(_tmpLunchArmQ).multiply(_tmpLunchDesQ);
          }
        } else if (this.kandyAction === 'vr_put_on' || this.kandyAction === 'vr_take_off') {
          const isPutOn = this.kandyAction === 'vr_put_on';
          const dur = isPutOn ? 2.4 : 2.1;
          const raw = THREE.MathUtils.clamp(t / dur, 0, 1);
          const prog = isPutOn ? raw : 1 - raw;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          if (prog < 0.52) {
            const a = smooth(prog / 0.52);
            if (this.kandyHead) this.kandyHead.rotation.set(-0.14 * a, 0, 0);
            this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.4, -1.55, a), 0, THREE.MathUtils.lerp(0.1, 0.45, a));
            this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-0.55, -1.25, a), 0, -0.35 * a);
            this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-0.4, -1.55, a), 0, THREE.MathUtils.lerp(-0.1, -0.45, a));
            this.kandyArmRFore.rotation.set(THREE.MathUtils.lerp(-0.55, -1.25, a), 0, 0.35 * a);
          } else {
            const d = smooth((prog - 0.52) / 0.48);
            if (this.kandyHead) this.kandyHead.rotation.set(THREE.MathUtils.lerp(-0.14, 0, d), Math.sin(d * Math.PI) * 0.14, 0);
            this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-1.55, -0.68, d), 0, THREE.MathUtils.lerp(0.45, 0.18, d));
            this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-1.25, -0.82, d), 0, THREE.MathUtils.lerp(-0.35, -0.1, d));
            this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-1.55, -0.68, d), 0, THREE.MathUtils.lerp(-0.45, -0.18, d));
            this.kandyArmRFore.rotation.set(THREE.MathUtils.lerp(-1.25, -0.82, d), 0, THREE.MathUtils.lerp(0.35, 0.1, d));
          }
        } else if (this.kandyAction === 'vr_play') {
          const cycle = t % 12.0;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          if (cycle < 4.5) {
            const beat = cycle * 3.6;
            const rSwing = Math.sin(beat);
            const lSwing = Math.sin(beat + Math.PI);
            const bounce = Math.abs(Math.sin(beat));
            if (this.kandyHips) this.kandyHips.position.y = 0.84 - bounce * 0.03;
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.08, (rSwing - lSwing) * 0.14, 0);
            if (this.kandyHead) this.kandyHead.rotation.set(-0.04, (rSwing - lSwing) * 0.16, 0);
            this.kandyArmRUpper.rotation.set(-0.98 - rSwing * 0.62, 0, -0.28);
            this.kandyArmRFore.rotation.set(-0.78 - rSwing * 0.45, 0, 0.14);
            this.kandyArmLUpper.rotation.set(-0.98 - lSwing * 0.62, 0, 0.28);
            this.kandyArmLFore.rotation.set(-0.78 - lSwing * 0.45, 0, -0.14);
          } else if (cycle < 8.0) {
            const u = (cycle - 4.5) / 3.5;
            const scanYaw = Math.sin(u * Math.PI * 2.0) * 0.42;
            const leftReach = Math.sin(Math.min(1, Math.max(0, (u - 0.15) / 0.7)) * Math.PI);
            if (this.kandyHips) this.kandyHips.position.y = 0.85;
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.05, scanYaw * 0.42, 0);
            if (this.kandyHead) this.kandyHead.rotation.set(-0.12 * Math.sin(u * Math.PI), scanYaw * 0.85, 0);
            this.kandyArmRUpper.rotation.set(-1.35, 0, -0.1);
            this.kandyArmRFore.rotation.set(-0.45, 0, 0.08);
            this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.62, -1.25, leftReach), 0, 0.22);
            this.kandyArmLFore.rotation.set(-0.75, 0, -0.12);
          } else {
            const u = (cycle - 8.0) / 4.0;
            const duckPhase = Math.min(1, u / 0.68);
            const duck =
              u < 0.68
                ? duckPhase < 0.25
                  ? smooth(duckPhase / 0.25)
                  : duckPhase < 0.72
                    ? 1
                    : 1 - smooth((duckPhase - 0.72) / 0.28)
                : 0;
            const thighAng = 0.78 * duck;
            const shinAng = 0.54 * duck;
            const classicHipDrop = Math.min(
              0.165,
              0.42 * (1 - Math.cos(thighAng)) + 0.42 * (1 - Math.cos(shinAng))
            );
            if (this.kandyHips) this.kandyHips.position.y = 0.88 - classicHipDrop;
            if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.x = -thighAng;
            if (this.kandyLegLShin) this.kandyLegLShin.rotation.x = thighAng + shinAng;
            if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.x = -thighAng;
            if (this.kandyLegRShin) this.kandyLegRShin.rotation.x = thighAng + shinAng;
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.06 + duck * 0.28, 0, u < 0.68 ? Math.sin(duckPhase * Math.PI) * 0.15 : 0);
            if (this.kandyHead) this.kandyHead.rotation.set(-0.18 * duck, 0, 0);
            if (u < 0.68) {
              this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.65, -1.15, duck), 0, 0.24);
              this.kandyArmLFore.rotation.set(-1.15, 0, -0.18);
              this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-0.65, -1.15, duck), 0, -0.24);
              this.kandyArmRFore.rotation.set(-1.15, 0, 0.18);
            } else {
              const pump = Math.sin(((u - 0.68) / 0.32) * Math.PI * 2.0) * 0.5 + 0.5;
              this.kandyArmLUpper.rotation.set(-1.75 - pump * 0.35, 0, 0.34);
              this.kandyArmLFore.rotation.set(-0.75, 0, -0.16);
              this.kandyArmRUpper.rotation.set(-1.75 - pump * 0.35, 0, -0.34);
              this.kandyArmRFore.rotation.set(-0.75, 0, 0.16);
            }
          }
        } else if (this.kandyAction === 'feather_tease') {
          // V2.58 Classic Kandy Cat Feather Stick Tease (anatomical right arm = `kandyArmLUpper/LFore` at -X!)
          const { teaseSweep, baitAmt, whipAwayAmt } = evaluateFeatherPlayCycle(t);
          const fig8 = Math.cos(t * 9.8) * 0.08 * (1 - baitAmt) * (1 - whipAwayAmt);
          const jitter = Math.sin(t * 18.0) * 0.1 * baitAmt;
          if (this.kandyTorso) {
            this.kandyTorso.rotation.set(0.12 - whipAwayAmt * 0.1, teaseSweep * 0.06, 0);
          }
          if (this.kandyHead) {
            this.kandyHead.rotation.set(
              0.24 - whipAwayAmt * 0.24,
              teaseSweep * 0.14 + whipAwayAmt * 0.1,
              0
            );
          }
          const baseUpperX = THREE.MathUtils.lerp(-0.66, -0.52, baitAmt);
          const baseForeX = THREE.MathUtils.lerp(-0.48, -0.32, baitAmt);
          this.kandyArmLUpper.rotation.set(
            THREE.MathUtils.lerp(baseUpperX + fig8, -1.14, whipAwayAmt),
            teaseSweep * 0.24 * (1 - whipAwayAmt * 0.4) + whipAwayAmt * 0.24,
            THREE.MathUtils.lerp(0.12, 0.26, whipAwayAmt)
          );
          this.kandyArmLFore.rotation.set(
            THREE.MathUtils.lerp(baseForeX - fig8 * 1.2, -0.68, whipAwayAmt),
            (teaseSweep * 0.38 + jitter) * (1 - whipAwayAmt * 0.4) + whipAwayAmt * 0.3,
            0
          );
          this.kandyArmRUpper.rotation.set(-0.18, 0, -0.14);
          this.kandyArmRFore.rotation.set(-0.36, 0, 0);
        } else if (this.kandyAction === 'pc_typing') {
          // V2.59 Classic Seated PC Keyboard Typing + Periodic Mouse Glide!
          const cycle = t % 4.2;
          const mousePhase = cycle >= 2.9 ? Math.sin(((cycle - 2.9) / 1.3) * Math.PI) : 0;
          const typeActive = 1 - mousePhase;
          const keyL = Math.sin(t * 14.5) * 0.08 * typeActive;
          const keyR = Math.sin(t * 16.8 + 1.3) * 0.08 * typeActive;
          const mouseSweep = Math.sin(t * 5.2) * 0.1 * mousePhase;
          if (this.kandyTorso) {
            this.kandyTorso.rotation.set(0.06 + Math.sin(t * 1.4) * 0.015, 0, 0);
          }
          if (this.kandyHead) {
            this.kandyHead.rotation.set(
              0.08 + Math.sin(t * 0.9) * 0.025,
              Math.sin(t * 1.15) * 0.08,
              0
            );
          }
          // Anatomical left arm (`kandyArmRUpper`, +X) on keyboard, right arm (`kandyArmLUpper`, -X) typing / mousing!
          // Note: positive Z on +X (`kandyArmRUpper`) and negative Z on -X (`kandyArmLUpper`) abduct slightly outward.
          this.kandyArmRUpper.rotation.set(-0.56 + keyL * 0.4, 0, 0.06);
          this.kandyArmRFore.rotation.set(-0.92 + keyL, 0, 0.12);
          this.kandyArmLUpper.rotation.set(
            -0.56 + keyR * 0.4,
            -mousePhase * 0.12 + mouseSweep,
            -0.06 - mousePhase * 0.06
          );
          this.kandyArmLFore.rotation.set(-0.92 + keyR, -mouseSweep * 0.7, -0.12);
        } else if (this.kandyAction === 'groom_beard') {
          const u = (t % 4.2) / 4.2;
          const lift = u < 0.16 ? u / 0.16 : u < 0.82 ? 1 : (1 - u) / 0.18;
          const stroke = u >= 0.16 && u < 0.82 ? Math.sin(((u - 0.16) / 0.66) * Math.PI * 5) : 0;
          if (this.kandyHead) {
            this.kandyHead.rotation.set(0.1 * lift, -0.06 * lift, -0.05 * lift);
          }
          // Anatomical right arm (`kandyArmLUpper`, -X) touches & strokes chin/beard directly
          this.kandyArmLUpper.rotation.set(-1.18 * lift, 0, -0.14 * lift);
          this.kandyArmLFore.rotation.set((-1.95 + stroke * 0.14) * lift, 0, 0.48 * lift);
        } else if (this.kandyAction === 'scratch_head') {
          const u = (t % 3.4) / 3.4;
          const lift = u < 0.18 ? u / 0.18 : u < 0.8 ? 1 : (1 - u) / 0.2;
          const rub = u >= 0.18 && u < 0.8 ? Math.sin(t * 16) : 0;
          if (this.kandyHead) {
            this.kandyHead.rotation.set(0.06 * lift, 0.08 * lift, (-0.14 + rub * 0.025) * lift);
          }
          this.kandyArmLUpper.rotation.set((-2.15 + rub * 0.05) * lift, 0, -0.52 * lift);
          this.kandyArmLFore.rotation.set((-2.05 + rub * 0.1) * lift, 0, 0.72 * lift);
        } else if (this.kandyAction === 'clean_glasses') {
          const u = (t % 5.6) / 5.6;
          if (u < 0.18) {
            const a = Math.sin(Math.min(1, Math.max(0, u / 0.18)) * Math.PI * 0.5);
            this.kandyArmLUpper.rotation.set(-1.45 * a, 0, -0.34 * a);
            this.kandyArmLFore.rotation.set(-1.42 * a, 0, 0.34 * a);
            this.kandyArmRUpper.rotation.set(-1.45 * a, 0, 0.34 * a);
            this.kandyArmRFore.rotation.set(-1.42 * a, 0, -0.34 * a);
          } else if (u < 0.64) {
            const settle = Math.min(1, (u - 0.18) / 0.08);
            const wipe = Math.sin(t * 14.5) * 0.18;
            if (this.kandyHead) this.kandyHead.rotation.set(0.28 * settle, 0, 0);
            this.kandyArmRUpper.rotation.set(
              THREE.MathUtils.lerp(-1.45, -0.62, settle),
              0,
              THREE.MathUtils.lerp(0.34, 0.16, settle)
            );
            this.kandyArmRFore.rotation.set(
              THREE.MathUtils.lerp(-1.42, -1.05, settle),
              0,
              THREE.MathUtils.lerp(-0.34, -0.32, settle)
            );
            this.kandyArmLUpper.rotation.set(
              THREE.MathUtils.lerp(-1.45, -0.62 + wipe * 0.4, settle),
              0,
              THREE.MathUtils.lerp(-0.34, -0.16, settle)
            );
            this.kandyArmLFore.rotation.set(
              THREE.MathUtils.lerp(-1.42, -1.08 + wipe, settle),
              0,
              THREE.MathUtils.lerp(0.34, 0.38, settle)
            );
          } else if (u < 0.8) {
            const raise = Math.min(1, (u - 0.64) / 0.07);
            if (this.kandyHead) this.kandyHead.rotation.set(THREE.MathUtils.lerp(0.28, -0.08, raise), Math.sin(t * 4) * 0.14, 0);
            this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-0.62, -1.05, raise), 0, THREE.MathUtils.lerp(0.16, 0.12, raise));
            this.kandyArmRFore.rotation.set(THREE.MathUtils.lerp(-1.05, -1.25, raise), 0, THREE.MathUtils.lerp(-0.32, -0.22, raise));
            this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.62, -0.28, raise), 0, THREE.MathUtils.lerp(-0.16, -0.08, raise));
            this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-1.08, -0.52, raise), 0, THREE.MathUtils.lerp(0.38, 0.08, raise));
          } else {
            const p = (u - 0.8) / 0.2;
            if (p < 0.38) {
              const up = Math.sin((p / 0.38) * Math.PI * 0.5);
              this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-1.05, -1.45, up), 0, THREE.MathUtils.lerp(0.12, 0.34, up));
              this.kandyArmRFore.rotation.set(THREE.MathUtils.lerp(-1.25, -1.42, up), 0, THREE.MathUtils.lerp(-0.22, -0.34, up));
              this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.28, -1.45, up), 0, THREE.MathUtils.lerp(-0.08, -0.34, up));
              this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-0.52, -1.42, up), 0, THREE.MathUtils.lerp(0.08, 0.34, up));
            } else {
              const down = Math.min(1, (p - 0.38) / 0.62);
              const hold = Math.cos(down * Math.PI * 0.5);
              this.kandyArmRUpper.rotation.set(-1.45 * hold, 0, 0.34 * hold);
              this.kandyArmRFore.rotation.set(-1.42 * hold, 0, -0.34 * hold);
              this.kandyArmLUpper.rotation.set(-1.45 * hold, 0, -0.34 * hold);
              this.kandyArmLFore.rotation.set(-1.42 * hold, 0, 0.34 * hold);
            }
          }
        } else if (this.kandyAction === 'scratch_bum') {
          const u = (t % 3.2) / 3.2;
          const reach = u < 0.2 ? u / 0.2 : u < 0.78 ? 1 : (1 - u) / 0.22;
          const wiggle = u >= 0.22 && u < 0.76 ? Math.sin(t * 20) : 0;
          const glance =
            u < 0.28 ? Math.sin((u / 0.28) * Math.PI) * 0.42 : u < 0.62 ? -Math.sin(((u - 0.28) / 0.34) * Math.PI) * 0.42 : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.05 * reach, -0.1 * reach, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.04 * reach, glance, 0);
          // Outward (-Z on -X arm) & backward (+X) reach strictly BEHIND right buttock — zero torso clipping!
          this.kandyArmLUpper.rotation.set((0.46 + wiggle * 0.05) * reach, 0, -0.22 * reach);
          this.kandyArmLFore.rotation.set((0.2 + wiggle * 0.08) * reach, 0, 0.46 * reach);
        } else if (this.kandyAction === 'cough') {
          const u = (t % 2.6) / 2.6;
          const lift = u < 0.16 ? u / 0.16 : u < 0.78 ? 1 : (1 - u) / 0.22;
          const j1 = Math.exp(-Math.pow((u - 0.28) / 0.065, 2));
          const j2 = Math.exp(-Math.pow((u - 0.56) / 0.075, 2));
          const jolt = Math.max(j1, j2 * 0.9);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.05 * lift + jolt * 0.15, -0.05 * lift, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.05 * lift + jolt * 0.14, -0.08 * lift, 0);
          this.kandyArmLUpper.rotation.set((-1.26 + jolt * 0.1) * lift, 0, 0.06 * lift);
          this.kandyArmLFore.rotation.set((-1.88 + jolt * 0.1) * lift, 0, 0.56 * lift);
        } else if (this.kandyAction === 'watch_tv') {
          const cycle = t % 6.0;
          const remoteLift = cycle >= 3.8 && cycle < 5.3 ? Math.sin(((cycle - 3.8) / 1.5) * Math.PI) : 0;
          const clickFlick = cycle >= 4.4 && cycle < 4.7 ? Math.sin(((cycle - 4.4) / 0.3) * Math.PI) * 0.08 : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.set(-0.05, 0, Math.sin(t * 0.7) * 0.025);
          if (this.kandyHead) this.kandyHead.rotation.set(-0.02, Math.sin(t * 0.65) * 0.09, 0);
          this.kandyArmRUpper.rotation.set(-0.28, 0, 0.14);
          this.kandyArmRFore.rotation.set(-0.72, 0, -0.12);
          this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.28, -0.86 + clickFlick * 0.4, remoteLift), 0, -0.06);
          this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-0.74, -1.24 - clickFlick, remoteLift), 0, 0.1);
        } else if (this.kandyAction === 'sofa_game_racing') {
          const steer = Math.sin(t * 1.65);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.14, steer * 0.09, steer * 0.16);
          if (this.kandyHead) this.kandyHead.rotation.set(-0.04, steer * 0.12, steer * 0.14);
          this.kandyArmLUpper.rotation.set(-0.56 + steer * 0.1, 0, -0.05 + steer * 0.07);
          this.kandyArmLFore.rotation.set(-1.16 + steer * 0.12, 0, 0.48);
          this.kandyArmRUpper.rotation.set(-0.56 - steer * 0.1, 0, 0.05 + steer * 0.07);
          this.kandyArmRFore.rotation.set(-1.16 - steer * 0.12, 0, -0.48);
        } else if (this.kandyAction === 'sofa_game_fps') {
          const aim = Math.sin(t * 2.8) * 0.08;
          const jitter = Math.sin(t * 24) * 0.04;
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.22, aim * 0.5, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(-0.14, aim, 0);
          this.kandyArmLUpper.rotation.set(-0.72 + jitter, 0, -0.14);
          this.kandyArmLFore.rotation.set(-1.18 + jitter, 0, 0.38);
          this.kandyArmRUpper.rotation.set(-0.72 - jitter, 0, 0.14);
          this.kandyArmRFore.rotation.set(-1.18 - jitter, 0, -0.38);
        } else if (this.kandyAction === 'sofa_game_poker') {
          const cycle = t % 6.4;
          const push = cycle >= 4.4 && cycle < 5.6 ? Math.sin(((cycle - 4.4) / 1.2) * Math.PI) : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.set(THREE.MathUtils.lerp(-0.06, 0.15, push), 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0, Math.sin(t * 1.05) * 0.14, 0);
          this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.46, -0.68, push), 0, -0.12);
          this.kandyArmLFore.rotation.set(-1.08, 0, 0.34);
          this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-0.46, -0.68, push), 0, 0.12);
          this.kandyArmRFore.rotation.set(-1.08, 0, -0.34);
        } else if (this.kandyAction === 'browse_wardrobe') {
          const flick = Math.sin(t * 4.2);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.06, Math.sin(t * 2.1) * 0.06, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(-0.06, Math.sin(t * 2.1) * 0.15, -0.05);
          this.kandyArmLUpper.rotation.set(-1.25 + flick * 0.08, 0, -0.14 + flick * 0.12);
          this.kandyArmLFore.rotation.set(-1.1 - flick * 0.12, 0, 0.22);
          this.kandyArmRUpper.rotation.set(-0.24, 0, 0.28);
          this.kandyArmRFore.rotation.set(-1.12, 0, -0.38);
        } else if (this.kandyAction === 'change_clothes_spin') {
          const u = Math.min(1, (t % 1.6) / 1.6);
          const hop = u > 0.14 && u < 0.78 ? Math.sin(((u - 0.14) / 0.64) * Math.PI) : 0;
          const flourish = u >= 0.72 ? Math.min(1, (u - 0.72) / 0.22) : 0;
          const armRx = THREE.MathUtils.lerp(-0.42, -0.82, hop) * (1 - flourish) + -0.36 * flourish;
          const armRz = THREE.MathUtils.lerp(0.18, 0.34, hop) * (1 - flourish) + 0.68 * flourish;
          this.kandyArmLUpper.rotation.set(armRx, 0, -armRz);
          this.kandyArmLFore.rotation.set(-1.25, 0, 0.28 * hop);
          this.kandyArmRUpper.rotation.set(armRx, 0, armRz);
          this.kandyArmRFore.rotation.set(-1.25, 0, -0.28 * hop);
        } else if (this.kandyAction === 'toss_hamper') {
          const u = Math.min(1, (t % 1.4) / 1.4);
          const lean = u < 0.38 ? u / 0.38 : u < 0.72 ? 1 : (1 - u) / 0.28;
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.28 * lean, 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.24 * lean, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.68 * lean, 0, -0.12 * lean);
          this.kandyArmLFore.rotation.set(-0.85 * lean, 0, 0.16 * lean);
          this.kandyArmRUpper.rotation.set(-0.68 * lean, 0, 0.12 * lean);
          this.kandyArmRFore.rotation.set(-0.85 * lean, 0, -0.16 * lean);
        } else if (this.kandyAction === 'strip_bed_sheets') {
          const tug = Math.sin(t * 4.4);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.32, tug * 0.08, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.28, tug * 0.1, 0);
          this.kandyArmLUpper.rotation.set(-0.92 + tug * 0.22, 0, -0.2);
          this.kandyArmLFore.rotation.set(-0.86, 0, 0.2);
          this.kandyArmRUpper.rotation.set(-0.92 - tug * 0.22, 0, 0.2);
          this.kandyArmRFore.rotation.set(-0.86, 0, -0.2);
        } else if (this.kandyAction === 'make_bed_sheets') {
          const cycle = (t % 2.4) / 2.4;
          const billow = cycle < 0.42 ? Math.sin((cycle / 0.42) * Math.PI) : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.set(THREE.MathUtils.lerp(0.26, -0.05, billow), 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(THREE.MathUtils.lerp(0.25, -0.08, billow), 0, 0);
          this.kandyArmLUpper.rotation.set(THREE.MathUtils.lerp(-0.88, -1.72, billow), 0, -0.3);
          this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-0.85, -0.35, billow), 0, 0.15);
          this.kandyArmRUpper.rotation.set(THREE.MathUtils.lerp(-0.88, -1.72, billow), 0, 0.3);
          this.kandyArmRFore.rotation.set(THREE.MathUtils.lerp(-0.85, -0.35, billow), 0, -0.15);
        } else if (this.kandyAction === 'load_unload_washer') {
          const reach = Math.sin(t * 3.4) * 0.5 + 0.5;
          if (this.kandyHips) this.kandyHips.position.y = 0.66;
          if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.9, 0, 0);
          if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.2, 0, 0);
          if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.9, 0, 0);
          if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.2, 0, 0);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.45, 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.2, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.78 - reach * 0.25, 0, -0.14);
          this.kandyArmLFore.rotation.set(-0.82 + reach * 0.3, 0, 0.16);
          this.kandyArmRUpper.rotation.set(-0.78 - reach * 0.25, 0, 0.14);
          this.kandyArmRFore.rotation.set(-0.82 + reach * 0.3, 0, -0.16);
        } else if (this.kandyAction === 'put_away_dresser') {
          const tuck = Math.sin(t * 3.8);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.22, tuck * 0.05, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.2, tuck * 0.08, 0);
          this.kandyArmLUpper.rotation.set(-0.68 + tuck * 0.1, 0, -0.16);
          this.kandyArmLFore.rotation.set(-0.95, 0, 0.18);
          this.kandyArmRUpper.rotation.set(-0.68 - tuck * 0.1, 0, 0.16);
          this.kandyArmRFore.rotation.set(-0.95, 0, -0.18);
        } else if (this.kandyAction === 'wash_face') {
          const phase = (t % 2.4) / 2.4;
          const lift = phase < 0.28 ? phase / 0.28 : phase < 0.8 ? 1 : (1 - phase) / 0.2;
          const rub = phase >= 0.28 && phase < 0.8 ? Math.sin(t * 12.5) : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.set(THREE.MathUtils.lerp(0.24, 0.12, lift), 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(THREE.MathUtils.lerp(0.26, 0.14, lift), rub * 0.05, 0);
          this.kandyArmLUpper.rotation.set(-0.78 - lift * 0.48, 0, -0.12 + lift * 0.06);
          this.kandyArmLFore.rotation.set(-1.1 - lift * 1.15 + rub * 0.12, 0, 0.46 * lift);
          this.kandyArmRUpper.rotation.set(-0.78 - lift * 0.48, 0, 0.12 - lift * 0.06);
          this.kandyArmRFore.rotation.set(-1.1 - lift * 1.15 - rub * 0.12, 0, -0.46 * lift);
        } else if (this.kandyAction === 'brush_teeth') {
          const cycle = t % 4.6;
          const spitDip = cycle > 3.7 ? Math.sin(((cycle - 3.7) / 0.9) * Math.PI) : 0;
          const scrub = spitDip < 0.15 ? Math.sin(t * 17.5) : 0;
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.05 + spitDip * 0.3, 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.05 + spitDip * 0.32, 0, 0);
          // Anatomical right arm (`kandyArmLUpper` at -X) shifted slightly to Kandy's right so bristle end enters mouth!
          this.kandyArmLUpper.rotation.set(-1.05 * (1 - spitDip * 0.45), 0, -0.26);
          this.kandyArmLFore.rotation.set(-1.95 * (1 - spitDip * 0.45) + scrub * 0.1, scrub * 0.16, 0.32);
          this.kandyArmRUpper.rotation.set(-0.38, 0, 0.14);
          this.kandyArmRFore.rotation.set(-0.55, 0, -0.1);
        } else if (this.kandyAction === 'take_shower') {
          const phase = (t % 5.2) / 5.2;
          const hairWash = phase < 0.5 ? Math.sin((phase / 0.5) * Math.PI) : 0;
          const lather = Math.sin(t * 11.5);
          if (this.kandyTorso) this.kandyTorso.rotation.set(-0.04, Math.sin(t * 2.1) * 0.08, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(-0.26 - hairWash * 0.12, Math.sin(t * 2.1) * 0.14, 0);
          if (hairWash > 0.15) {
            this.kandyArmLUpper.rotation.set(-2.1 + lather * 0.08, 0, -0.36);
            this.kandyArmLFore.rotation.set(-1.65 + lather * 0.15, 0, 0.32);
            this.kandyArmRUpper.rotation.set(-2.1 - lather * 0.08, 0, 0.36);
            this.kandyArmRFore.rotation.set(-1.65 - lather * 0.15, 0, -0.32);
          } else {
            this.kandyArmLUpper.rotation.set(-0.82 + lather * 0.12, 0, -0.2);
            this.kandyArmLFore.rotation.set(-1.35 + lather * 0.18, 0, 0.32);
            this.kandyArmRUpper.rotation.set(-0.82 - lather * 0.12, 0, 0.2);
            this.kandyArmRFore.rotation.set(-1.35 - lather * 0.18, 0, -0.32);
          }
        } else if (
          this.kandyAction === 'press_ups' ||
          this.kandyAction === 'burpees' ||
          this.kandyAction === 'pilates_exercise'
        ) {
          const armLU = this.kandyArmLUpper;
          const armLF = this.kandyArmLFore;
          const armRU = this.kandyArmRUpper;
          const armRF = this.kandyArmRFore;
          const applyClassicPressUp = (down: number) => {
            const pitch = THREE.MathUtils.lerp(1.26, 1.50, down);
            if (this.kandyHips) {
              this.kandyHips.position.set(0, THREE.MathUtils.lerp(0.36, 0.16, down), THREE.MathUtils.lerp(-0.04, 0.01, down));
              this.kandyHips.rotation.set(pitch, 0, 0);
            }
            if (this.kandyTorso) this.kandyTorso.rotation.set(-0.02, 0, 0);
            if (this.kandyHead) this.kandyHead.rotation.set(-0.42 - down * 0.14, 0, 0);
            armLU.rotation.set(THREE.MathUtils.lerp(-1.28, -0.18, down), 0, THREE.MathUtils.lerp(-0.12, -0.58, down));
            armLF.rotation.set(THREE.MathUtils.lerp(-0.06, -1.55, down), 0, 0);
            armRU.rotation.set(THREE.MathUtils.lerp(-1.28, -0.18, down), 0, THREE.MathUtils.lerp(0.12, 0.58, down));
            armRF.rotation.set(THREE.MathUtils.lerp(-0.06, -1.55, down), 0, 0);
            if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(0, 0, 0.04);
            if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.05, 0, 0);
            if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0, 0, -0.04);
            if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.05, 0, 0);
          };

          const applyClassicBurpee = (u: number) => {
            if (u < 0.15) {
              const p = u / 0.15;
              if (this.kandyHips) {
                this.kandyHips.position.set(0, THREE.MathUtils.lerp(0.88, 0.48, p), -0.1 * p);
                this.kandyHips.rotation.set(0.2 * p, 0, 0);
              }
              if (this.kandyTorso) this.kandyTorso.rotation.set(0.62 * p, 0, 0);
              if (this.kandyHead) this.kandyHead.rotation.set(-0.22 * p, 0, 0);
              if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.25 * p, 0, 0.08 * p);
              if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.38 * p, 0, 0);
              if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-1.25 * p, 0, -0.08 * p);
              if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.38 * p, 0, 0);
              armLU.rotation.set(-0.48 * p, 0, -0.12);
              armLF.rotation.set(-0.18 * p, 0, 0);
              armRU.rotation.set(-0.48 * p, 0, 0.12);
              armRF.rotation.set(-0.18 * p, 0, 0);
            } else if (u < 0.27) {
              applyClassicPressUp(0);
            } else if (u < 0.53) {
              const pu = (u - 0.27) / 0.26;
              const down = pu < 0.5 ? pu / 0.5 : 1 - (pu - 0.5) / 0.5;
              applyClassicPressUp(down);
            } else if (u < 0.66) {
              const p = (u - 0.53) / 0.13;
              if (this.kandyHips) {
                this.kandyHips.position.set(0, THREE.MathUtils.lerp(0.36, 0.48, p), -0.08);
                this.kandyHips.rotation.set(THREE.MathUtils.lerp(1.26, 0.2, p), 0, 0);
              }
              if (this.kandyTorso) this.kandyTorso.rotation.set(0.62 * p, 0, 0);
              if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.25 * p, 0, 0.08);
              if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.38 * p, 0, 0);
              if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-1.25 * p, 0, -0.08);
              if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.38 * p, 0, 0);
            } else if (u < 0.86) {
              const p = (u - 0.66) / 0.20;
              const air = Math.sin(p * Math.PI);
              if (this.kandyHips) {
                this.kandyHips.position.set(0, 0.88 + air * 0.34, 0);
                this.kandyHips.rotation.set(-0.04 * air, 0, 0);
              }
              if (this.kandyTorso) this.kandyTorso.rotation.set(-0.06 * air, 0, 0);
              if (this.kandyHead) this.kandyHead.rotation.set(-0.12 * air, 0, 0);
              if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(0.06 * air, 0, 0.05);
              if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.14 * air, 0, 0);
              if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.06 * air, 0, -0.05);
              if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.14 * air, 0, 0);
              armLU.rotation.set(-2.82 * Math.min(1, p * 2.2), 0, -0.24);
              armLF.rotation.set(-0.1, 0, 0);
              armRU.rotation.set(-2.82 * Math.min(1, p * 2.2), 0, 0.24);
              armRF.rotation.set(-0.1, 0, 0);
            } else {
              const lp = (u - 0.86) / 0.14;
              const absorb = Math.sin(lp * Math.PI) * 0.42;
              if (this.kandyHips) {
                this.kandyHips.position.set(0, 0.88 - absorb * 0.28, -0.06 * absorb);
                this.kandyHips.rotation.set(0.12 * absorb, 0, 0);
              }
              if (this.kandyTorso) this.kandyTorso.rotation.set(0.32 * absorb, 0, 0);
              if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.7 * absorb, 0, 0.06);
              if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.85 * absorb, 0, 0);
              if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.7 * absorb, 0, -0.06);
              if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.85 * absorb, 0, 0);
              armLU.rotation.set(-0.3 * absorb, 0, -0.14);
              armLF.rotation.set(-0.25 * absorb, 0, 0);
              armRU.rotation.set(-0.3 * absorb, 0, 0.14);
              armRF.rotation.set(-0.25 * absorb, 0, 0);
            }
          };

          if (this.kandyAction === 'press_ups') {
            applyClassicPressUp(evaluatePressUpRep((t % 2.0) / 2.0).down);
          } else if (this.kandyAction === 'burpees') {
            applyClassicBurpee((t % 3.4) / 3.4);
          } else {
            const c = t % 14.0;
            if (c < 6.0) {
              applyClassicPressUp(evaluatePressUpRep((c % 2.0) / 2.0).down);
            } else if (c < 13.4) {
              applyClassicBurpee(((Math.max(0, c - 6.6)) % 3.4) / 3.4);
            } else {
              applyClassicPressUp(0);
            }
          }
        } else if (this.kandyAction === 'dumbbell_curls') {
          const cycle = t % 7.6;
          if (cycle < 4.4) {
            const isLeft = cycle < 2.2;
            const { curl } = evaluateBicepCurlRep((cycle % 2.2) / 2.2);
            const lCurl = isLeft ? curl : 0;
            const rCurl = isLeft ? 0 : curl;
            const diff = lCurl - rCurl;
            if (this.kandyHips) {
              this.kandyHips.position.set(diff * 0.018, 0.86, 0);
              this.kandyHips.rotation.set(0, -diff * 0.05, 0);
            }
            if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.08, 0, 0.07);
            if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.12, 0, 0);
            if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.08, 0, -0.07);
            if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.12, 0, 0);
            if (this.kandyTorso) this.kandyTorso.rotation.set(-0.03 - curl * 0.04, diff * 0.07, -diff * 0.04);
            if (this.kandyHead) this.kandyHead.rotation.set(0.05, diff * 0.14, 0);
            this.kandyArmLUpper.rotation.set(-0.12 - lCurl * 0.28, 0, -0.18);
            this.kandyArmLFore.rotation.set(-0.28 - lCurl * 2.05, -0.55 * lCurl, 0.04);
            this.kandyArmRUpper.rotation.set(-0.12 - rCurl * 0.28, 0, 0.18);
            this.kandyArmRFore.rotation.set(-0.28 - rCurl * 2.05, 0.55 * rCurl, -0.04);
          } else {
            const p = cycle - 4.4;
            const rack = p < 0.62 ? p / 0.62 : p > 2.65 ? Math.max(0, 1 - (p - 2.65) / 0.55) : 1;
            const kneeDip = p >= 0.62 && p < 0.92 ? Math.sin(((p - 0.62) / 0.30) * Math.PI) : 0;
            const press =
              p < 0.92 ? 0 : p < 1.95 ? Math.min(1, (p - 0.92) / 0.72) : p < 2.65 ? 1 - (p - 1.95) / 0.70 : 0;
            if (this.kandyHips) {
              this.kandyHips.position.set(0, 0.86 - kneeDip * 0.06, -kneeDip * 0.02);
              this.kandyHips.rotation.set(0.08 * kneeDip, 0, 0);
            }
            if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.08 - kneeDip * 0.32, 0, 0.08);
            if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.12 + kneeDip * 0.42, 0, 0);
            if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.08 - kneeDip * 0.32, 0, -0.08);
            if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.12 + kneeDip * 0.42, 0, 0);
            if (this.kandyTorso) this.kandyTorso.rotation.set(-0.05 * press + 0.06 * kneeDip, 0, 0);
            if (this.kandyHead) this.kandyHead.rotation.set(-0.02 - press * 0.1, 0, 0);
            const armX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.12, -1.06, rack), -2.8, press);
            const armZ = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.18, 0.5, rack), 0.22, press);
            const foreX = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.28, -1.35, rack), -0.14, press);
            this.kandyArmLUpper.rotation.set(armX, 0, -armZ);
            this.kandyArmLFore.rotation.set(foreX, 0, 0);
            this.kandyArmRUpper.rotation.set(armX, 0, armZ);
            this.kandyArmRFore.rotation.set(foreX, 0, 0);
          }
        } else if (this.kandyAction === 'kettlebell_swings') {
          const u = (t % 1.48) / 1.48;
          const { hinge, armSwing } = evaluateKettlebellSwingPhase(u);
          if (this.kandyHips) {
            this.kandyHips.position.set(0, 0.86 - hinge * 0.14, -hinge * 0.16 + (1 - hinge) * 0.02);
            this.kandyHips.rotation.set(0, 0, 0);
          }
          // Wide athletic kettlebell stance so bell swings cleanly BETWEEN the knees/thighs!
          if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.58 * hinge, 0.18, -0.32);
          if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.56 * hinge, 0, 0);
          if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.58 * hinge, -0.18, 0.32);
          if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.56 * hinge, 0, 0);
          if (this.kandyTorso) this.kandyTorso.rotation.set(THREE.MathUtils.lerp(-0.04, 0.88, hinge), 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(THREE.MathUtils.lerp(-0.02, -0.38, hinge), 0, 0);
          const armX = THREE.MathUtils.lerp(0.22, -1.50, (armSwing + 0.36) / 1.36);
          this.kandyArmLUpper.rotation.set(armX, 0, 0.22);
          this.kandyArmLFore.rotation.set(-0.06, 0, 0.18);
          this.kandyArmRUpper.rotation.set(armX, 0, -0.22);
          this.kandyArmRFore.rotation.set(-0.06, 0, -0.18);
        } else if (this.kandyAction === 'carry_parcel') {
          const sway = Math.sin(t * 4.2) * 0.025;
          if (this.kandyTorso) this.kandyTorso.rotation.set(-0.05, 0, sway * 0.4);
          if (this.kandyHead) this.kandyHead.rotation.set(0.05, Math.sin(t * 1.4) * 0.06, 0);
          this.kandyArmLUpper.rotation.set(-0.44 + sway, 0, -0.1);
          this.kandyArmLFore.rotation.set(-1.12, 0, 0.22);
          this.kandyArmRUpper.rotation.set(-0.44 - sway, 0, 0.1);
          this.kandyArmRFore.rotation.set(-1.12, 0, -0.22);
        } else if (this.kandyAction === 'place_parcel') {
          const p = Math.min(1, t / 1.25);
          const bend = Math.sin(p * Math.PI);
          if (this.kandyHips) {
            this.kandyHips.position.set(0, 0.88 - bend * 0.16, -bend * 0.05);
            this.kandyHips.rotation.set(0, 0, 0);
          }
          if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.55 * bend, 0, 0);
          if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0.68 * bend, 0, 0);
          if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.55 * bend, 0, 0);
          if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.68 * bend, 0, 0);
          if (this.kandyTorso) this.kandyTorso.rotation.set(0.5 * bend, 0, 0);
          if (this.kandyHead) this.kandyHead.rotation.set(0.24 * bend, 0, 0);
          const armX = THREE.MathUtils.lerp(-0.44, -0.82, bend);
          this.kandyArmLUpper.rotation.set(armX, 0, -0.1);
          this.kandyArmLFore.rotation.set(THREE.MathUtils.lerp(-1.12, -0.48, bend), 0, 0.2);
          this.kandyArmRUpper.rotation.set(armX, 0, 0.1);
          this.kandyArmRFore.rotation.set(THREE.MathUtils.lerp(-1.12, -0.48, bend), 0, -0.2);
        } else if (
          this.carriedItem === 'comic_book' ||
          this.carriedItem === 'it_manual' ||
          this.carriedItem === 'sport_book' ||
          this.carriedItem === 'smartphone' ||
          this.carriedItem === 'feather_wand' ||
          this.carriedItem === 'laundry_bundle' ||
          this.carriedItem === 'old_bed_sheets' ||
          this.carriedItem === 'fresh_linens' ||
          this.carriedItem === 'folded_clean_laundry' ||
          this.carriedItem === 'toothbrush' ||
          this.carriedItem === 'dumbbells' ||
          this.carriedItem === 'kettlebell' ||
          this.carriedItem === 'lacy_parcel'
        ) {
          this.kandyArmLUpper.rotation.set(-0.36, -0.06, 0.1);
          this.kandyArmLFore.rotation.set(-0.56, 0, -0.08);
          if (this.carriedItem === 'dumbbells' || this.carriedItem === 'lacy_parcel') {
            this.kandyArmRUpper.rotation.set(-0.36, 0.06, -0.1);
            this.kandyArmRFore.rotation.set(-0.56, 0, 0.08);
          }
          if (this.kandyHeldSmartphone) {
            this.kandyHeldSmartphone.quaternion.identity();
          }
        } else if (
          this.carriedItem === 'kettle' ||
          this.carriedItem === 'coffee_mug' ||
          this.carriedItem === 'spray_bottle' ||
          this.carriedItem === 'laser_pointer' ||
          this.carriedItem === 'milk_jug' ||
          this.carriedItem === 'cereal_box' ||
          this.carriedItem === 'cereal_bowl' ||
          this.carriedItem === 'milk_and_bowl' ||
          this.carriedItem === 'eggs_and_sausages' ||
          this.carriedItem === 'frying_pan' ||
          this.carriedItem === 'breakfast_plate' ||
          this.carriedItem === 'ham_pack' ||
          this.carriedItem === 'cheese_block' ||
          this.carriedItem === 'bread_loaf' ||
          this.carriedItem === 'lunch_plate_ham' ||
          this.carriedItem === 'lunch_plate_cheese' ||
          this.carriedItem === 'lunch_and_coffee_ham' ||
          this.carriedItem === 'lunch_and_coffee_cheese' ||
          this.carriedItem === 'chicken_and_veg' ||
          this.carriedItem === 'roast_tray_cooked' ||
          this.carriedItem === 'clean_roast_tray' ||
          this.carriedItem === 'dinner_plate' ||
          this.carriedItem === 'clean_dish' ||
          this.carriedItem === 'vr_gear' ||
          this.carriedItem === 'vr_controllers'
        ) {
          // Hold carried kettle, mug, book, phone, VR gear, or meal prop level & upright while walking!
          this.kandyArmRUpper.rotation.set(-0.36, 0.06, -0.1);
          this.kandyArmRFore.rotation.set(-0.56, 0, 0.08);
          if (
            this.carriedItem === 'milk_and_bowl' ||
            this.carriedItem === 'lunch_and_coffee_ham' ||
            this.carriedItem === 'lunch_and_coffee_cheese' ||
            this.carriedItem === 'vr_gear' ||
            this.carriedItem === 'vr_controllers'
          ) {
            this.kandyArmLUpper.rotation.set(-0.36, -0.06, 0.1);
            this.kandyArmLFore.rotation.set(-0.56, 0, -0.08);
          }
        }
      }

      // Energetic slight forward run-lean when Kandy sprints downstairs for Queen Rani!
      if (playBoost && isMoving && this.kandyTorso && this.kandyAction === 'none') {
        this.kandyTorso.rotation.x += 0.14;
      }

      // Classic Kandy facial exertion brows & heavy-breathing mouth synced with gym rep cadence!
      if (this.kandyClassicBrowL && this.kandyClassicBrowR) {
        const gf = evaluateGymExertion(this.kandyAction, this.kandyActionElapsed);
        const furrow = gf.active ? gf.effort : 0;
        this.kandyClassicBrowL.rotation.z = furrow * 0.28;
        this.kandyClassicBrowR.rotation.z = -furrow * 0.28;
        this.kandyClassicBrowL.position.y = 0.272 - furrow * 0.009;
        this.kandyClassicBrowR.position.y = 0.272 - furrow * 0.009;
        if (this.kandyClassicEffortMouth && this.kandyClassicSmile) {
          const showPant = gf.active && gf.breathOpen > 0.22;
          this.kandyClassicEffortMouth.visible = showPant;
          this.kandyClassicSmile.visible = !showPant;
          if (showPant) {
            this.kandyClassicEffortMouth.scale.set(
              1.15 + gf.effort * 0.35,
              0.45 + gf.breathOpen * 0.95,
              0.35
            );
          }
        }
      }

      // Gravity-aligned live string physics on Classic Kandy's held Feather Wand (evaluated AFTER arm pose!)
      if (this.kandyHeldFeatherWand && this.kandyHeldFeatherWand.visible) {
        const teasing = this.kandyAction === 'feather_tease';
        if (teasing) {
          const { whipAwayAmt } = evaluateFeatherPlayCycle(this.kandyActionElapsed);
          this.kandyHeldFeatherWand.rotation.set(
            THREE.MathUtils.lerp(0.68, 0.16, whipAwayAmt),
            0,
            0
          );
        } else {
          this.kandyHeldFeatherWand.rotation.set(0.55, 0, 0);
        }
        animateHeldCatFeatherWand(
          this.kandyHeldFeatherWand,
          teasing ? this.kandyActionElapsed : this.elapsed,
          teasing,
          'kandy'
        );
      }
    }

    // 3c. Milo Cartoonish Teddy-Hump & Celebratory Happy-Prance Animations!
    if (this.characterId === 'milo' && this.quadHead) {
      const miloFeatherVisible =
        this.carriedItem === 'feather_wand' || this.miloAction === 'feather_tease';
      if (miloFeatherVisible && !this.miloClassicHeldFeatherWand) {
        const mWand = buildHeldCatFeatherWandMesh('milo');
        mWand.name = 'ClassicMilo_HeldFeatherWand';
        mWand.position.set(0, 0.025, 0.142);
        mWand.scale.setScalar(0.82);
        mWand.rotation.set(-0.34, 0, 0);
        this.quadHead.add(mWand);
        this.miloClassicHeldFeatherWand = mWand;
      }
      if (this.miloClassicHeldFeatherWand) {
        this.miloClassicHeldFeatherWand.visible = miloFeatherVisible;
      }
    }
    if (this.characterId === 'milo' && this.scenePose === 'none' && this.quadBody && this.quadHead) {
      const mt = this.miloActionElapsed;
      if (this.miloAction === 'teddy_hump') {
        // Cheeky PG slapstick dog-hugging-teddy bounce + vigorous wagging tail!
        const pulse = Math.sin(mt * 21.0);
        const bounce = Math.abs(pulse);
        this.quadBody.position.y = 0.25 + bounce * 0.045;
        this.quadBody.rotation.set(-0.56 + pulse * 0.22, 0, Math.cos(mt * 10.5) * 0.08);
        this.quadHead.rotation.set(0.32 + pulse * 0.1, Math.sin(mt * 7.0) * 0.08, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.84, 0, 0.12);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.84, 0, -0.12);
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.56 - pulse * 0.18, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.56 - pulse * 0.18, 0, 0);
      } else if (this.miloAction === 'happy_prance') {
        // Proud, super happy bouncy celebration prance right after finishing!
        const hop = Math.abs(Math.sin(mt * 11.5));
        this.quadBody.position.y += hop * 0.09;
        this.quadBody.rotation.set(-0.14 + Math.sin(mt * 11.5) * 0.08, 0, Math.sin(mt * 6) * 0.09);
        this.quadHead.rotation.set(-0.24, Math.sin(mt * 7.5) * 0.16, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.55 * hop, 0, 0);
        if (this.quadLegFR) this.quadLegFR.rotation.set(0.45 * hop, 0, 0);
      } else if (this.miloAction === 'belly_roll' || this.miloAction === 'belly_roll_bliss') {
        // Rolled adorably belly-up on the floor begging for rubs (with happy hind-leg thump in bliss!)
        const bliss = this.miloAction === 'belly_roll_bliss';
        const rock = Math.sin(mt * (bliss ? 9.5 : 4.2)) * (bliss ? 0.24 : 0.15);
        this.quadBody.position.y = 0.16;
        this.quadBody.rotation.set(0, 0, Math.PI + rock);
        this.quadHead.rotation.set(0.22, Math.sin(mt * 3.5) * 0.18, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.45 + Math.sin(mt * 7) * 0.18, 0, 0.22);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.45 - Math.sin(mt * 7) * 0.18, 0, -0.22);
        const kick = bliss ? Math.sin(mt * 22.0) * 0.55 : Math.sin(mt * 4.5) * 0.14;
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.32 + kick, 0, 0.18);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.32 - kick * 0.5, 0, -0.18);
      } else if (this.miloAction === 'affection_nuzzle') {
        const nuz = Math.sin(mt * 7.5);
        this.quadBody.position.y -= 0.04;
        this.quadBody.rotation.set(0.18, nuz * 0.1, 0);
        this.quadHead.rotation.set(0.28 + Math.abs(nuz) * 0.12, nuz * 0.26, 0);
      } else if (this.miloAction === 'tug_pull') {
        const yank = Math.sin(mt * 16.0);
        this.quadBody.position.y -= 0.05;
        this.quadBody.rotation.set(-0.22, yank * 0.14, yank * 0.1);
        this.quadHead.rotation.set(0.12, yank * 0.32, yank * 0.16);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.42, 0, 0.12);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.42, 0, -0.12);
      } else if (this.miloAction === 'tug_dragged_upside_down') {
        const wob = Math.sin(mt * 11.0) * 0.16;
        this.quadBody.position.y = 0.15;
        this.quadBody.rotation.set(0.05, 0, Math.PI + wob);
        this.quadHead.rotation.set(0.25, Math.sin(mt * 8) * 0.2, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.6 + Math.sin(mt * 14) * 0.3, 0, 0.25);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.6 - Math.sin(mt * 14) * 0.3, 0, -0.25);
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.5 + Math.cos(mt * 14) * 0.25, 0, 0.2);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.5 - Math.cos(mt * 14) * 0.25, 0, -0.2);
      } else if (this.miloAction === 'sulk') {
        this.quadBody.position.y -= 0.07;
        this.quadBody.rotation.set(0.14, 0, 0);
        this.quadHead.rotation.set(0.38, Math.sin(mt * 1.4) * 0.08, 0.12);
      } else if (this.miloAction === 'feather_tease') {
        const { cycleT, teaseSweep, baitAmt, whipAwayAmt } = evaluateFeatherPlayCycle(mt);
        const hopU = cycleT >= 2.2 && cycleT < 2.75 ? (cycleT - 2.2) / 0.55 : 0;
        const hopArc = hopU > 0 ? Math.sin(hopU * Math.PI) : 0;
        this.quadBody.position.y += hopArc * 0.075 - baitAmt * 0.022;
        this.quadBody.rotation.set(
          0.12 * baitAmt - hopArc * 0.14,
          teaseSweep * 0.12,
          teaseSweep * 0.06 - whipAwayAmt * 0.08
        );
        this.quadHead.rotation.set(
          -0.14 + 0.12 * baitAmt - 0.56 * whipAwayAmt,
          teaseSweep * 0.62 * (1 - whipAwayAmt * 0.35) + whipAwayAmt * 0.48,
          teaseSweep * 0.14 - whipAwayAmt * 0.18
        );
        if (hopArc > 0.04) {
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.45 * hopArc, 0, 0.1 * hopArc);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-0.45 * hopArc, 0, -0.1 * hopArc);
        }
      } else if (this.miloAction === 'swat_recoil') {
        const rCycle = mt % 1.4;
        const tremor = Math.sin(mt * 42.0) * 0.05;
        if (rCycle < 0.18) {
          const pop = Math.sin((rCycle / 0.18) * Math.PI);
          this.quadBody.position.y += pop * 0.095;
          this.quadBody.rotation.set(-0.26 * pop, 0, tremor);
          this.quadHead.rotation.set(-0.26 * pop, Math.sin(mt * 28) * 0.24, tremor * 1.5);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.65 * pop, 0, 0.18 * pop);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-0.65 * pop, 0, -0.18 * pop);
        } else if (rCycle < 0.76) {
          const flinch = Math.sin(((rCycle - 0.18) / 0.58) * Math.PI);
          this.quadBody.position.y -= 0.065 + flinch * 0.025;
          this.quadBody.rotation.set(0.16 + flinch * 0.12, 0, tremor * 1.5);
          this.quadHead.rotation.set(0.24, Math.sin(mt * 19) * 0.32, tremor * 1.6);
          if (this.quadLegFL) this.quadLegFL.rotation.set(0.32 * flinch, 0, 0.12);
          if (this.quadLegFR) this.quadLegFR.rotation.set(0.32 * flinch, 0, -0.12);
        } else {
          const pad = Math.sin(mt * 28.0);
          this.quadBody.position.y -= 0.082;
          this.quadBody.rotation.set(0.18, 0, tremor);
          this.quadHead.rotation.set(0.18, Math.sin(mt * 12) * 0.22, 0);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.38 + pad * 0.28, 0, 0.1);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-0.38 - pad * 0.28, 0, -0.1);
        }
      }
    }
    if (
      this.characterId === 'milo' &&
      this.miloClassicHeldFeatherWand &&
      this.miloClassicHeldFeatherWand.visible
    ) {
      const teasing = this.miloAction === 'feather_tease';
      if (teasing) {
        const { whipAwayAmt } = evaluateFeatherPlayCycle(this.miloActionElapsed);
        this.miloClassicHeldFeatherWand.rotation.set(
          THREE.MathUtils.lerp(-0.2, -0.44, whipAwayAmt),
          0,
          0
        );
      } else {
        this.miloClassicHeldFeatherWand.rotation.set(-0.2, 0, 0);
      }
      animateHeldCatFeatherWand(
        this.miloClassicHeldFeatherWand,
        teasing ? this.miloActionElapsed : this.elapsed,
        teasing,
        'milo'
      );
    }

    // 3d. Cat Specialty Animations (Raja TP Unravel Bat, TP Snowstorm Pounce, Butt-Wiggle Laser Crouch & Rani Secret Swipe!)
    if (
      (this.characterId === 'raja' || this.characterId === 'rani' || this.characterId === 'billie') &&
      this.scenePose === 'none' &&
      this.quadBody &&
      this.quadHead
    ) {
      const ct = this.catActionElapsed;
      if (this.catAction === 'tp_bat') {
        // Stands eagerly on hind legs rapidly batting the Bathroom wall toilet roll with alternating paws!
        this.quadBody.position.y = 0.42 + Math.abs(Math.sin(ct * 12)) * 0.025;
        this.quadBody.rotation.set(-1.08, 0, Math.sin(ct * 11) * 0.08);
        this.quadHead.rotation.set(0.84, Math.sin(ct * 9) * 0.1, 0);
        if (this.quadLegBL) this.quadLegBL.rotation.set(1.06, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(1.06, 0, 0);
        const flurry = Math.sin(ct * 26.0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.34 + flurry * 0.52, 0, -0.1);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.34 - flurry * 0.52, 0, 0.1);
      } else if (this.catAction === 'tp_pounce') {
        // Joyful bouncy pounces & paw-bats inside the shredded paper snowstorm on the Bathroom floor!
        const hop = Math.abs(Math.sin(ct * 9.5));
        this.quadBody.position.y += hop * 0.13;
        this.quadBody.rotation.set(-0.18 + Math.sin(ct * 9.5) * 0.22, 0, Math.sin(ct * 7) * 0.14);
        this.quadHead.rotation.set(0.22, Math.sin(ct * 8) * 0.18, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.72 * hop, 0, -0.14);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.62 * hop, 0, 0.14);
      } else if (this.catAction === 'laser_crouch') {
        // Classic cat low stalking crouch + rapid side-to-side butt wiggle before pouncing on the red laser dot!
        const wiggle = Math.sin(ct * 24.0);
        this.quadBody.position.y -= 0.095;
        this.quadBody.rotation.set(0.24, wiggle * 0.14, wiggle * 0.2);
        this.quadHead.rotation.set(-0.26, -wiggle * 0.08, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.48, 0, 0.08);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.48, 0, -0.08);
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.55 + wiggle * 0.12, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.55 - wiggle * 0.12, 0, 0);
      } else if (this.catAction === 'paw_swipe') {
        // Crisp dainty one-paw secret swipe at the red laser dot (Queen Rani pretending nobody saw!)
        const swipe = Math.sin(Math.min(1, ct / 0.48) * Math.PI);
        this.quadBody.rotation.set(0.14 * swipe, 0, 0);
        this.quadHead.rotation.set(0.28 * swipe, 0, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.98 * swipe, 0, -0.18 * swipe);
      } else if (this.catAction === 'feather_pounce') {
        const { cycleT, teaseSweep, baitAmt } = evaluateFeatherPlayCycle(ct);
        if (cycleT < 1.45) {
          this.quadBody.position.y -= 0.032;
          this.quadBody.rotation.set(0.14, -teaseSweep * 0.08, 0);
          this.quadHead.rotation.set(-0.16, -teaseSweep * 0.44, -teaseSweep * 0.08);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.18, 0, 0.05);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-0.18, 0, -0.05);
        } else if (cycleT < 2.2) {
          const wiggle = Math.sin(ct * 24.0) * baitAmt;
          this.quadBody.position.y -= 0.062 * baitAmt;
          this.quadBody.rotation.set(0.2 * baitAmt, wiggle * 0.16, wiggle * 0.16);
          this.quadHead.rotation.set(-0.24 * baitAmt, -wiggle * 0.1, -wiggle * 0.06);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.34 * baitAmt, 0, 0.08);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-0.34 * baitAmt, 0, -0.08);
          if (this.quadLegBL) this.quadLegBL.rotation.set(0.42 * baitAmt + wiggle * 0.14, 0, 0);
          if (this.quadLegBR) this.quadLegBR.rotation.set(0.42 * baitAmt - wiggle * 0.14, 0, 0);
        } else if (cycleT < 2.85) {
          const pounceU = Math.max(0, Math.min(1, (cycleT - 2.24) / 0.56));
          const arc = Math.sin(pounceU * Math.PI);
          const pawSwipe = Math.sin(ct * 26.0) * 0.18 * arc;
          this.quadBody.position.y += arc * 0.21;
          this.quadBody.rotation.set(-0.28 * Math.sin(pounceU * Math.PI * 1.12), 0, 0);
          this.quadHead.rotation.set(-0.32 * arc, 0, 0);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-1.18 * arc + pawSwipe, 0, 0.16 * arc);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-1.12 * arc - pawSwipe, 0, -0.16 * arc);
          if (this.quadLegBL) this.quadLegBL.rotation.set(0.68 * arc, 0, 0.06);
          if (this.quadLegBR) this.quadLegBR.rotation.set(0.68 * arc, 0, -0.06);
        } else {
          const u = (cycleT - 2.85) / 0.75;
          const lookUp = Math.sin((1 - u) * Math.PI * 0.5);
          this.quadBody.rotation.set(0, 0, 0);
          this.quadHead.rotation.set(-0.3 * lookUp, Math.sin(u * Math.PI * 2) * 0.24, 0.08 * lookUp);
        }
      } else if (this.catAction === 'feather_disdain') {
        const dCycle = ct % 3.2;
        const smooth = (u: number) => {
          const c = Math.max(0, Math.min(1, u));
          return c * c * (3 - 2 * c);
        };
        if (dCycle < 0.95) {
          const sniff = Math.sin((dCycle / 0.95) * Math.PI);
          this.quadBody.rotation.set(0.06 * sniff, 0, 0);
          this.quadHead.rotation.set(0.22 * sniff, Math.sin(ct * 8.0) * 0.05 * sniff, 0);
        } else if (dCycle < 1.8) {
          const turn = smooth((dCycle - 0.95) / 0.85);
          this.quadBody.rotation.set(-0.08 * turn, 0.14 * turn, 0);
          this.quadHead.rotation.set(-0.32 * turn, 0.95 * turn, -0.14 * turn);
        } else {
          this.quadBody.rotation.set(-0.08, 0.14, 0);
          this.quadHead.rotation.set(-0.32, 0.95, -0.14);
        }
      } else if (this.catAction === 'scold_swat') {
        // Queen Rani telling off & double-swatting Milo with her creamy front-left paw!
        const sCycle = ct % 2.0;
        if (sCycle < 0.65) {
          const coil = Math.min(1, sCycle / 0.48);
          this.quadBody.position.y -= 0.025 * coil;
          this.quadBody.rotation.set(-0.18 * coil, 0, 0);
          this.quadHead.rotation.set(0.26 * coil, Math.sin(ct * 9) * 0.16, 0.08 * coil);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.85 * coil, 0, 0.22 * coil);
        } else if (sCycle < 1.28) {
          const inSwat1 = sCycle < 0.94;
          const u = inSwat1 ? (sCycle - 0.65) / 0.29 : (sCycle - 0.94) / 0.34;
          const strike =
            u < 0.35
              ? Math.sin((u / 0.35) * (Math.PI * 0.5))
              : Math.cos(((u - 0.35) / 0.65) * (Math.PI * 0.5));
          this.quadBody.position.y -= 0.028 - strike * 0.015;
          this.quadBody.rotation.set(-0.18 + strike * 0.3, -strike * 0.16, -strike * 0.14);
          this.quadHead.rotation.set(0.28, -strike * 0.18, 0.06);
          if (this.quadLegFL) {
            this.quadLegFL.rotation.set(-0.82 - strike * 0.72, strike * 0.24, -strike * 0.48);
          }
        } else {
          const settle = Math.min(1, (sCycle - 1.28) / 0.32);
          this.quadBody.position.y -= 0.02 * (1 - settle * 0.4);
          this.quadBody.rotation.set(-0.14 * (1 - settle * 0.3), 0, 0);
          this.quadHead.rotation.set(0.18, Math.sin(ct * 3.5) * 0.14, 0.06);
          if (this.quadLegFL) this.quadLegFL.rotation.set(-0.45 * (1 - settle), 0, 0);
        }
      } else if (this.catAction === 'protect_milo') {
        const pCycle = ct % 2.8;
        if (pCycle < 1.65) {
          const scan = Math.sin(pCycle * 3.2);
          this.quadBody.rotation.set(-0.08, scan * 0.08, 0);
          this.quadHead.rotation.set(-0.08, scan * 0.28, 0);
        } else {
          const dip = Math.sin(((pCycle - 1.65) / 1.15) * Math.PI);
          this.quadBody.position.y -= 0.036 * dip;
          this.quadBody.rotation.set(0.2 * dip, 0, 0);
          this.quadHead.rotation.set(0.32 * dip, Math.sin(ct * 6.5) * 0.2 * dip, 0.08 * dip);
        }
      } else if (this.catAction === 'warn_rani') {
        const wCycle = ct % 2.2;
        this.quadBody.position.y -= 0.018;
        this.quadBody.rotation.set(-0.06, 0, 0);
        if (wCycle > 0.55 && wCycle < 1.1) {
          const tap = Math.sin(((wCycle - 0.55) / 0.55) * Math.PI);
          if (this.quadLegFR) this.quadLegFR.rotation.set(-0.68 * tap, 0, 0.12 * tap);
          this.quadHead.rotation.set(0.2, Math.sin(ct * 8.0) * 0.16, 0);
        } else {
          this.quadHead.rotation.set(0.18, Math.sin(ct * 4.8) * 0.26, 0);
        }
      } else if (this.catAction === 'mirror_admire') {
        // Queen Rani perched regally on the Bathroom sink vainly tilting her head side-to-side admiring her tiara!
        this.quadBody.position.y -= 0.03;
        this.quadBody.rotation.set(-0.32, Math.sin(ct * 1.4) * 0.08, 0);
        this.quadHead.rotation.set(0.22 + Math.sin(ct * 2.1) * 0.06, Math.sin(ct * 1.8) * 0.24, Math.cos(ct * 1.8) * 0.14);
        if (this.quadLegBL) this.quadLegBL.rotation.set(-0.85, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(-0.85, 0, 0);
      } else if (this.catAction === 'mirror_pee') {
        // Indignant Queen Rani facing away from the mirror with rear angled back & quivering royal spray posture!
        this.quadBody.rotation.set(0.22, 0, Math.sin(ct * 18) * 0.03);
        this.quadHead.rotation.set(-0.18, Math.sin(ct * 3.5) * 0.22, 0);
        if (this.quadLegBL) this.quadLegBL.rotation.set(-0.28, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(-0.28, 0, 0);
      } else if (this.catAction === 'belly_roll' || this.catAction === 'belly_roll_bliss') {
        const bliss = this.catAction === 'belly_roll_bliss';
        const rock = Math.sin(ct * (bliss ? 8.5 : 3.6)) * (bliss ? 0.22 : 0.14);
        this.quadBody.position.y = 0.18;
        this.quadBody.rotation.set(0, 0, Math.PI + rock);
        this.quadHead.rotation.set(0.2, Math.sin(ct * 3.0) * 0.16, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.52 + Math.sin(ct * 6.5) * 0.16, 0, 0.22);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.52 - Math.sin(ct * 6.5) * 0.16, 0, -0.22);
        const kick = bliss ? Math.sin(ct * 18.0) * 0.42 : Math.sin(ct * 4.0) * 0.12;
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.32 + kick, 0, 0.18);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.32 - kick * 0.6, 0, -0.18);
      } else if (this.catAction === 'affection_nuzzle') {
        const nuz = Math.sin(ct * 6.5);
        this.quadBody.position.y -= 0.045;
        this.quadBody.rotation.set(0.18, nuz * 0.1, 0);
        this.quadHead.rotation.set(0.28 + Math.abs(nuz) * 0.12, nuz * 0.25, 0);
      } else if (this.catAction === 'tug_pull') {
        const yank = Math.sin(ct * 15.0);
        this.quadBody.position.y -= 0.055;
        this.quadBody.rotation.set(-0.2, yank * 0.14, yank * 0.1);
        this.quadHead.rotation.set(0.1, yank * 0.3, yank * 0.15);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.42, 0, 0.12);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.42, 0, -0.12);
      } else if (this.catAction === 'watch_washer') {
        // Mesmerized cat sitting transfixed watching the Kitchen washing machine's spinning drum!
        const spinTrack = ct * 4.2;
        this.quadBody.position.y -= 0.04;
        this.quadBody.rotation.set(-0.22, 0, 0);
        this.quadHead.rotation.set(
          -0.06 + Math.sin(spinTrack) * 0.14,
          Math.cos(spinTrack) * 0.24,
          Math.sin(spinTrack * 0.5) * 0.18
        );
        const glassTap = ct % 3.6 > 2.9 ? Math.sin(((ct % 3.6) - 2.9) / 0.7 * Math.PI) : 0;
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.55 * glassTap, 0, 0);
        if (this.quadLegBL) this.quadLegBL.rotation.set(-0.78, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(-0.78, 0, 0);
      }
    }

    // 4. Kandy Handheld Mjölnir (Carry & Skyward Raise Pose) + Billowing Thor Cape!
    if (this.kandyMjolnirGroup && this.kandyArmRUpper && this.kandyArmRFore) {
      const holding = this.mjolnirMode !== 'none';
      this.kandyMjolnirGroup.visible = holding;

      if (holding) {
        const r = this.mjolnirRaiseBlend;
        if (this.scenePose === 'thor_crouch') {
          // Coiled low & back before leaping skyward — hammer held steady (NOT spinning!)
          this.kandyArmRUpper.rotation.set(0.45, 0, -0.34);
          this.kandyArmRFore.rotation.set(-0.52, 0, 0);
          this.kandyMjolnirGroup.rotation.set(-Math.PI * 0.45, 0, -0.18);
        } else if (this.scenePose === 'thor_hover_spin') {
          // Floating at the top: arm held high/out to the side whipping Mjölnir in a blazing whirlwind spin!
          const spinAng = this.elapsed * 22.0;
          this.kandyArmRUpper.rotation.set(-2.15 + Math.sin(spinAng) * 0.06, 0.14, -0.42);
          this.kandyArmRFore.rotation.set(-0.28 + Math.cos(spinAng) * 0.08, 0, -0.14);
          this.kandyMjolnirGroup.rotation.set(spinAng, 0.14, -0.18);
          if (this.kandyHead) {
            this.kandyHead.rotation.x = -0.18;
          }
        } else {
          // Carry pose at side/front -> Thrust straight UP skyward overhead (static, NO spin!)
          this.kandyArmRUpper.rotation.set(
            THREE.MathUtils.lerp(-0.42, -3.02, r),
            0,
            THREE.MathUtils.lerp(-0.14, -0.1, r)
          );
          this.kandyArmRFore.rotation.set(
            THREE.MathUtils.lerp(-0.5, -0.06, r),
            0,
            0
          );
          // Hold Mjölnir upright with hammer head above fist (slightly off-center forward/outward), cocking skyward on raise!
          this.kandyMjolnirGroup.rotation.set(
            THREE.MathUtils.lerp(-Math.PI * 0.58, 0, r),
            0,
            THREE.MathUtils.lerp(-0.16, -0.06, r)
          );
          if (this.kandyHead && r > 0.05) {
            this.kandyHead.rotation.x = -0.2 * r;
          }
        }
      }
      if (this.mjolnirAuraMat) {
        if (this.isThorCostume && holding) {
          this.mjolnirAuraMat.opacity =
            this.scenePose === 'thor_hover_spin'
              ? 0.58 + Math.abs(Math.sin(this.elapsed * 32)) * 0.4
              : this.mjolnirMode === 'raise'
                ? 0.42 + Math.abs(Math.sin(this.elapsed * 26)) * 0.38
                : 0.16 + Math.abs(Math.sin(this.elapsed * 10)) * 0.12;
        } else {
          this.mjolnirAuraMat.opacity = 0;
        }
      }
    }

    if (this.thorCapePivot && this.isThorCostume) {
      const airborne = this.scenePose === 'thor_flight' || this.scenePose === 'thor_hover_spin';
      const stormBillow = airborne ? 0.52 : this.mjolnirMode === 'raise' ? 0.38 : isMoving ? 0.24 : 0.08;
      this.thorCapePivot.rotation.x =
        0.1 + stormBillow + Math.sin(this.elapsed * (airborne || this.mjolnirMode === 'raise' ? 16 : 5)) * 0.1;
      this.thorCapePivot.rotation.z =
        Math.cos(this.elapsed * (airborne || this.mjolnirMode === 'raise' ? 12 : 3.5)) * 0.065;
    }

    if (this.goddessShawlPivot && this.isGreekGoddess) {
      this.goddessShawlPivot.rotation.x = Math.sin(this.elapsed * 3.8) * 0.09;
      this.goddessShawlPivot.rotation.z = Math.cos(this.elapsed * 2.6) * 0.06;
    }
    if (this.goddessHaloRing && this.isGreekGoddess) {
      this.goddessHaloRing.rotation.z = this.elapsed * 0.85;
      const hs = 1 + Math.sin(this.elapsed * 4.2) * 0.06;
      this.goddessHaloRing.scale.setScalar(hs);
    }
    if (this.billieCapePivot && this.isCommander) {
      this.billieCapePivot.rotation.x = 0.08 + Math.sin(this.elapsed * 4.2) * 0.07;
      this.billieCapePivot.rotation.z = Math.cos(this.elapsed * 2.8) * 0.04;
    }
    if (this.billieVisorMat && this.isCommander) {
      this.billieVisorMat.opacity = 0.72 + Math.abs(Math.sin(this.elapsed * 6.5)) * 0.28;
    }
    if (this.miloCapePivot && this.isSuperdog) {
      const flying = this.scenePose === 'super_fly';
      this.miloCapePivot.rotation.x = flying
        ? 0.04 + Math.sin(this.elapsed * 18.0) * 0.14
        : 0.12 + Math.sin(this.elapsed * 5.0) * 0.06;
      this.miloCapePivot.rotation.z = Math.cos(this.elapsed * (flying ? 14.0 : 3.2)) * (flying ? 0.1 : 0.04);
    }
    if (this.isToastedCrisp && this.crispSmokePuffs.length > 0) {
      for (let i = 0; i < this.crispSmokePuffs.length; i++) {
        const puff = this.crispSmokePuffs[i];
        const phase = (this.elapsed * 0.72 + i * 0.2) % 1;
        puff.position.set(
          Math.sin(this.elapsed * 2.5 + i * 1.4) * 0.075,
          0.14 + phase * 0.48,
          (i % 2 === 0 ? 0.12 : -0.05) + Math.cos(this.elapsed * 2.1 + i) * 0.04
        );
        const s = 0.45 + phase * 1.15;
        puff.scale.setScalar(s);
        (puff.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.56;
      }
    }
    if (this.raniTiaraGroup) {
      this.raniTiaraGroup.rotation.z = this.isToastedCrisp ? 0.36 : 0;
    }

    // 4c. Procedural Set Scene Choreography Poses (bipedal paw-tap, bows, knee slam, paw kiss, salute, speed_run, super_fly, look_up!)
    if (this.scenePose === 'thor_crouch' && this.isHumanoid && this.kandyHips && this.kandyTorso) {
      // Deep coiled superhero anticipation crouch right before rocketing skyward!
      this.kandyHips.position.set(0, 0.6, 0);
      this.kandyTorso.rotation.set(0.38, -0.1, 0);
      if (this.kandyHead) this.kandyHead.rotation.set(-0.36, 0.08, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-0.96, 0, 0.12);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.42, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(-0.88, 0, -0.12);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.36, 0, 0);
      if (this.kandyArmLUpper) this.kandyArmLUpper.rotation.set(0.34, 0, 0.42);
      if (this.kandyArmLFore) this.kandyArmLFore.rotation.set(-0.46, 0, 0);
    } else if (
      (this.scenePose === 'thor_flight' || this.scenePose === 'thor_hover_spin') &&
      this.isHumanoid &&
      this.kandyHips &&
      this.kandyTorso
    ) {
      // Iconic superhero flight pose: left knee bent heroically forward/up, right leg extended trailing back!
      const sway = this.scenePose === 'thor_hover_spin' ? Math.sin(this.elapsed * 4.6) * 0.06 : 0;
      this.kandyHips.position.set(0, 0.9, 0);
      this.kandyTorso.rotation.set(-0.12, 0, 0);
      if (this.kandyHead) this.kandyHead.rotation.set(-0.18, 0, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.05 + sway, 0, 0.12);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.35 + sway * 0.4, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.32 - sway * 0.4, 0, -0.08);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0.28, 0, 0);
      if (this.kandyArmLUpper) this.kandyArmLUpper.rotation.set(0.36, 0, 0.36);
      if (this.kandyArmLFore) this.kandyArmLFore.rotation.set(-0.32, 0, 0);
    } else if (this.scenePose === 'superhero_knee' && this.isHumanoid && this.kandyHips && this.kandyTorso) {
      // Classic iconic Thor / Iron Man Three-Point Superhero One-Knee Slam Landing!
      this.kandyHips.position.set(0, 0.5, 0);
      this.kandyTorso.rotation.set(0.46, -0.22, 0.05);
      if (this.kandyHead) this.kandyHead.rotation.set(-0.42, 0.22, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.38, 0, 0.15);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.42, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.36, 0, -0.14);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.38, 0, 0);
      if (this.kandyArmLUpper) this.kandyArmLUpper.rotation.set(-1.02, 0, 0.16);
      if (this.kandyArmLFore) this.kandyArmLFore.rotation.set(-0.14, 0, 0);
      if (this.kandyArmRUpper) this.kandyArmRUpper.rotation.set(0.62, 0, -0.62);
      if (this.kandyArmRFore) this.kandyArmRFore.rotation.set(-0.34, 0, 0);
    } else if (this.scenePose === 'extend_paw' && this.quadBody && this.quadHead) {
      // Goddess Rani holds her head high and extends her royal creamy front-left paw to be kissed!
      this.quadBody.rotation.set(-0.14, 0, 0);
      this.quadHead.rotation.set(0.08, 0, Math.sin(this.elapsed * 2.2) * 0.04);
      if (this.quadLegFL) {
        this.quadLegFL.rotation.set(-1.12 + Math.sin(this.elapsed * 3.8) * 0.06, 0, 0.06);
      }
    } else if (this.scenePose === 'kiss_paw') {
      const dip = 0.5 + 0.5 * Math.sin(this.elapsed * 5.2);
      if (this.isHumanoid && this.kandyHips && this.kandyTorso) {
        // Kandy drops respectfully to one knee and leans forward to kiss Goddess Rani's royal paw!
        this.kandyHips.position.set(0, 0.62, 0);
        this.kandyTorso.rotation.set(0.58 + dip * 0.12, 0, 0);
        if (this.kandyHead) this.kandyHead.rotation.set(0.28 + dip * 0.1, 0, 0);
        if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.18, 0, 0.1);
        if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.22, 0, 0);
        if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.32, 0, -0.1);
        if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.22, 0, 0);
        if (this.kandyArmRUpper) this.kandyArmRUpper.rotation.set(-0.85, 0.12, -0.16);
        if (this.kandyArmRFore) this.kandyArmRFore.rotation.set(-0.62, 0, 0);
      } else if (this.quadBody && this.quadHead) {
        // Pets bow forward & dip their snout affectionately onto Goddess Rani's extended paw!
        this.quadBody.rotation.set(0.22 + dip * 0.12, 0, 0);
        this.quadHead.rotation.set(0.32 + dip * 0.14, 0, 0);
      }
    } else if (this.scenePose === 'bipedal_touch' && this.quadBody && this.quadHead) {
      // Stands gracefully onto two hind legs and taps Mjölnir with front-left paw!
      this.quadBody.position.y = this.characterId === 'milo' ? 0.35 : 0.43;
      this.quadBody.rotation.set(-1.12, 0, 0);
      this.quadHead.rotation.set(0.92, 0, Math.sin(this.elapsed * 2.8) * 0.06);
      if (this.quadLegBL) this.quadLegBL.rotation.set(1.12, 0, 0);
      if (this.quadLegBR) this.quadLegBR.rotation.set(1.12, 0, 0);
      if (this.quadLegFL) {
        this.quadLegFL.rotation.set(-0.34 + Math.sin(this.elapsed * 7.2) * 0.16, 0, -0.08);
      }
      if (this.quadLegFR) {
        this.quadLegFR.rotation.set(0.55, 0, 0.14);
      }
    } else if (this.scenePose === 'speed_run' && this.quadBody && this.quadHead) {
      // Hyper-speed Flash blur sprint — streamlined forward lean & super-rapid pumping legs!
      const sprint = this.elapsed * 28.0;
      this.quadBody.rotation.set(0.08, 0, Math.sin(sprint * 0.5) * 0.08);
      this.quadHead.rotation.set(-0.14, 0, 0);
      if (this.quadLegFL) this.quadLegFL.rotation.set(Math.sin(sprint) * 1.12, 0, 0);
      if (this.quadLegFR) this.quadLegFR.rotation.set(Math.sin(sprint + 0.5) * 1.12, 0, 0);
      if (this.quadLegBL) this.quadLegBL.rotation.set(Math.sin(sprint + Math.PI) * 1.12, 0, 0);
      if (this.quadLegBR) this.quadLegBR.rotation.set(Math.sin(sprint + Math.PI + 0.5) * 1.12, 0, 0);
    } else if (this.scenePose === 'super_fly' && this.quadBody && this.quadHead) {
      // Classic Superdog flight pose: front paws stretched heroically forward, hind legs trailing straight back!
      const hoverBob = Math.sin(this.elapsed * 6.5) * 0.025;
      this.quadBody.position.y += hoverBob;
      this.quadBody.rotation.set(-0.08, 0, 0);
      this.quadHead.rotation.set(-0.22, 0, Math.sin(this.elapsed * 3.5) * 0.05);
      if (this.quadLegFL) this.quadLegFL.rotation.set(-1.35 + Math.sin(this.elapsed * 8) * 0.08, 0, 0.08);
      if (this.quadLegFR) this.quadLegFR.rotation.set(-1.35 - Math.sin(this.elapsed * 8) * 0.08, 0, -0.08);
      if (this.quadLegBL) this.quadLegBL.rotation.set(1.28, 0, 0.05);
      if (this.quadLegBR) this.quadLegBR.rotation.set(1.28, 0, -0.05);
    } else if (this.scenePose === 'salute') {
      if (
        this.isHumanoid &&
        this.kandyArmRUpper &&
        this.kandyArmRFore &&
        this.kandyTorso
      ) {
        this.kandyTorso.rotation.set(-0.04, 0, 0);
        this.kandyArmRUpper.rotation.set(-1.72, 0.25, -0.58);
        this.kandyArmRFore.rotation.set(-1.35, 0, 0.42);
      } else if (this.quadBody && this.quadHead) {
        // Pets stand briskly at attention with one paw raised in a cute salute!
        this.quadBody.rotation.set(-0.22, 0, 0);
        this.quadHead.rotation.set(0.14, 0, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-1.05, 0, -0.16);
      }
    } else if (this.scenePose === 'look_up') {
      // Everyone cranes their head skyward to watch Super Milo soaring 2m high (or Raja wall-running)!
      if (this.isHumanoid && this.kandyHead) {
        this.kandyHead.rotation.set(-0.56, Math.sin(this.elapsed * 2.5) * 0.1, 0);
      } else if (this.quadHead && this.quadBody) {
        this.quadBody.rotation.set(-0.18, 0, 0);
        this.quadHead.rotation.set(-0.54, Math.sin(this.elapsed * 2.8) * 0.1, 0);
      }
    } else if (this.scenePose === 'bow' || this.scenePose === 'bow_and_toss') {
      const bowWave = (1 - Math.cos(this.elapsed * 3.1)) * 0.5; // Smooth continuous bowing rhythm!
      const tossWave = Math.max(0, Math.sin(this.elapsed * 3.1 + 0.65));
      const isTossing = this.scenePose === 'bow_and_toss';

      if (this.isHumanoid && this.kandyTorso) {
        this.kandyTorso.rotation.x = 0.14 + bowWave * 0.62;
        if (this.kandyHead) {
          this.kandyHead.rotation.x = 0.14 + bowWave * 0.24;
        }
        if (this.kandyArmLUpper && this.kandyArmRUpper && this.kandyArmLFore && this.kandyArmRFore) {
          if (isTossing) {
            this.kandyArmRUpper.rotation.set(-0.55 - tossWave * 1.15, 0, -0.22);
            this.kandyArmLUpper.rotation.set(-0.45 - tossWave * 0.95, 0, 0.22);
            this.kandyArmRFore.rotation.set(-0.45 - tossWave * 0.35, 0, 0);
            this.kandyArmLFore.rotation.set(-0.45 - tossWave * 0.35, 0, 0);
          } else {
            this.kandyArmRUpper.rotation.set(0.15, 0, -0.25);
            this.kandyArmLUpper.rotation.set(0.15, 0, 0.25);
          }
        }
      } else if (this.quadBody && this.quadHead) {
        // Adorable pet royal court bow (front shoulders dip low, head reverently bowed, paw tosses flowers!)
        this.quadBody.rotation.x = 0.08 + bowWave * 0.42;
        this.quadBody.position.y -= bowWave * 0.045;
        this.quadHead.rotation.x = 0.14 + bowWave * 0.26;
        if (this.quadLegFL) {
          this.quadLegFL.rotation.x = isTossing ? -0.42 - tossWave * 0.85 : -0.32 * bowWave;
        }
        if (this.quadLegFR) {
          this.quadLegFR.rotation.x = -0.35 * bowWave;
        }
      }
    }
    // 4d. V2.59 Classic Rig Layered Micro-Idle & Room-Aware Peer Look-At
    const classicLookK = instantSnap ? 1 : 1 - Math.exp(-6.5 * dt);
    this.smoothLookAtYaw += (this.targetLookAtYaw - this.smoothLookAtYaw) * classicLookK;
    if (this.isHumanoid) {
      const hIdle = evaluateHumanLayeredIdle(
        this.elapsed,
        state,
        this.kandyAction,
        this.smoothLookAtYaw,
        this.isSmoking,
        this.scenePose
      );
      if (hIdle.enabled) {
        if (this.kandyTorso) {
          this.kandyTorso.rotation.x += hIdle.breatheSpineX;
          this.kandyTorso.rotation.z += hIdle.swaySpineZ;
          this.lastLayeredHumanTorsoX = hIdle.breatheSpineX;
          this.lastLayeredHumanTorsoZ = hIdle.swaySpineZ;
        }
        if (this.kandyHead) {
          const dHeadY = hIdle.headYaw + hIdle.neckYaw * 0.6;
          this.kandyHead.rotation.y += dHeadY;
          this.kandyHead.rotation.x += hIdle.headPitch;
          this.lastLayeredHumanHeadY = dHeadY;
          this.lastLayeredHumanHeadX = hIdle.headPitch;
        }
      }
    } else if (this.quadBody && this.quadHead) {
      const activePetAction = this.characterId === 'milo' ? this.miloAction : this.catAction;
      // Classic pet post-nap wake-up bow stretch!
      if (state === 'napping' || this.scenePose !== 'none' || activePetAction !== 'none') {
        if (state === 'napping') this.classicPetWasNapping = true;
        this.classicPetWakeStretchElapsed = -1;
      } else {
        if (this.classicPetWasNapping) {
          this.classicPetWasNapping = false;
          if (!isMoving) this.classicPetWakeStretchElapsed = 0;
        }
        if (this.classicPetWakeStretchElapsed >= 0) {
          this.classicPetWakeStretchElapsed += dt;
          if (this.classicPetWakeStretchElapsed >= PET_WAKE_STRETCH_DURATION || isMoving) {
            this.classicPetWakeStretchElapsed = -1;
          } else {
            const st = evaluatePetWakeStretch(this.classicPetWakeStretchElapsed);
            if (st.active) {
              this.quadBody.rotation.x += st.pitch;
              this.quadHead.rotation.x += st.headLiftX;
              if (this.quadLegFL) this.quadLegFL.rotation.x += st.frontLegExtendX;
              if (this.quadLegFR) this.quadLegFR.rotation.x += st.frontLegExtendX;
              this.lastLayeredQuadBodyX += st.pitch;
            }
          }
        }
      }

      const qIdle = evaluateQuadrupedLayeredIdle(
        this.elapsed,
        state,
        activePetAction,
        this.smoothLookAtYaw,
        this.scenePose,
        this.characterId === 'milo' ? 'dog' : 'cat'
      );
      if (qIdle.enabled) {
        this.quadBody.rotation.x += qIdle.breathePitch;
        this.quadHead.rotation.y += qIdle.headYaw;
        this.quadHead.rotation.z += qIdle.headTiltZ;
        this.lastLayeredQuadBodyX += qIdle.breathePitch;
        this.lastLayeredQuadHeadY = qIdle.headYaw;
        this.lastLayeredQuadHeadZ = qIdle.headTiltZ;
      }
      // Subtle intermittent ear-perk head micro-twitch during idle & peaceful naps
      const netEar = qIdle.earTwitchL - qIdle.earTwitchR;
      if (Math.abs(netEar) > 0.002) {
        this.quadHead.rotation.z += netEar * 0.22;
        this.lastLayeredQuadHeadZ += netEar * 0.22;
      }
    }
    // Classic 360° brisk Sims spin-change rotation + animated Sims Privacy Blur shimmer!
    if (this.classicVisualMesh && this.descriptor.species === 'human') {
      let classicSpinY = 0;
      let classicHopY = 0;
      if (this.kandyAction === 'change_clothes_spin') {
        const u = Math.min(1, (this.kandyActionElapsed % 1.6) / 1.6);
        if (u > 0.14 && u < 0.78) {
          const s = (u - 0.14) / 0.64;
          const ease = s * s * (3 - 2 * s);
          classicSpinY = ease * Math.PI * 2;
          classicHopY = Math.sin(s * Math.PI) * 0.085;
        }
      }
      this.classicVisualMesh.rotation.y = classicSpinY;
      this.classicVisualMesh.position.y = classicHopY;
    }
    updateSimsPrivacyBlurGroup(this.kandyClassicPrivacyBlur, this.elapsed);
    } // end if (!glbActive) Classic procedural rig animation block

    // 5. Gently bob carried item while walking & apply expressive emotion offsets (Angry / Startled / Awe / Tucked)!
    if (this.carriedItem !== 'none') {
      const baseCarryY =
        state === 'sitting' ? this.descriptor.carrySittingY : this.descriptor.carrySocketPos.y;
      this.carrySocket.position.y = baseCarryY + (isMoving ? Math.sin(this.elapsed * 11) * 0.018 : 0);
    }

    let rigOffsetX = 0;
    let rigOffsetY = this.tuckedUnderBlanket ? -0.045 : 0;
    let rigRotZ = 0;

    if (this.isStartled) {
      // Smooth, gentle nervous shiver & subtle startled bob (never violent seizure-jitter!)
      rigOffsetX = Math.sin(this.elapsed * 20) * 0.011;
      rigOffsetY += Math.abs(Math.sin(this.elapsed * 11)) * 0.015;
      rigRotZ = Math.sin(this.elapsed * 18) * 0.028;
      // Kandy raises both hands slightly in mild surprise (Classic rig only when GLB is inactive)!
      if (!glbActive && this.kandyArmLUpper && this.kandyArmRUpper && this.kandyArmLFore && this.kandyArmRFore && this.mjolnirMode === 'none') {
        this.kandyArmLUpper.rotation.set(-1.15, 0, 0.36);
        this.kandyArmRUpper.rotation.set(-1.15, 0, -0.36);
        this.kandyArmLFore.rotation.set(-0.82, 0, 0);
        this.kandyArmRFore.rotation.set(-0.82, 0, 0);
      }
    } else if (this.isAngry) {
      // Fierce furious Terrier bounce & head-shake!
      rigOffsetY += Math.abs(Math.sin(this.elapsed * 24)) * 0.07;
      rigRotZ = Math.sin(this.elapsed * 32) * 0.11;
    } else if (this.isInAwe) {
      // Starry-eyed admiring upward gaze & happy bounce while watching Thor!
      rigOffsetY += Math.abs(Math.sin(this.elapsed * 7.5)) * 0.032;
      rigRotZ = Math.sin(this.elapsed * 4.5) * 0.05;
    }

    const attK = instantSnap ? 1 : 1 - Math.exp(-12.0 * dt);
    this.smoothedPitch += (this.scenePitch - this.smoothedPitch) * attK;
    this.smoothedRoll += (this.sceneRoll - this.smoothedRoll) * attK;

    this.rigContainer.position.set(rigOffsetX, rigOffsetY, 0);
    this.rigContainer.rotation.x = this.smoothedPitch;
    this.rigContainer.rotation.z = rigRotZ + this.smoothedRoll;

    // 5b. Sync active skinned 3D GLB adapter (everyday Kandy, sculpted 3D Thor Kandy, or 3D Queen Rani!)
    if (glbActive) {
      const glbLookK = instantSnap ? 1 : 1 - Math.exp(-6.5 * dt);
      this.smoothLookAtYaw += (this.targetLookAtYaw - this.smoothLookAtYaw) * glbLookK;
    }
    const activeHumanoid = this.activeHumanoidAdapter;
    if (activeHumanoid && this.glbPilotEnabled) {
      activeHumanoid.update({
        dt,
        elapsed: this.elapsed,
        state,
        clip: this.currentClip,
        speed,
        playBoost,
        stepOverProgress,
        carriedItem: this.carriedItem,
        kandyAction: this.kandyAction,
        kandyActionElapsed: this.kandyActionElapsed,
        isSmoking: this.isSmoking,
        smokePhase,
        smokeLiftAmt,
        smokeInhaling,
        isThorCostume: this.isThorCostume,
        mjolnirMode: this.mjolnirMode,
        mjolnirRaiseBlend: this.mjolnirRaiseBlend,
        scenePose: this.scenePose,
        isStartled: this.isStartled,
        isInAwe: this.isInAwe,
        trousersDown: this.kandyTrousersDown,
        outfit: this.outfit,
        privacyBlur: this.privacyBlur,
        lookAtYaw: this.smoothLookAtYaw,
        instantSnap,
      });
    } else if (this.activeQuadGlbAdapter && this.glbPilotEnabled) {
      const quadAdapter = this.activeQuadGlbAdapter;
      quadAdapter.update({
        dt,
        elapsed: this.elapsed,
        state,
        clip: this.currentClip,
        speed,
        playBoost,
        leapProgress,
        catAction: this.catAction,
        catActionElapsed: this.catActionElapsed,
        miloAction: this.miloAction,
        miloActionElapsed: this.miloActionElapsed,
        carriedItem: this.carriedItem,
        scenePose: this.scenePose,
        isGreekGoddess: this.isGreekGoddess,
        isToastedCrisp: this.isToastedCrisp,
        isSpeedster: this.isSpeedster,
        isCommander: this.isCommander,
        isSuperdog: this.isSuperdog,
        isSecurityMode: this.isSecurityMode,
        isLaserEyes: this.isLaserEyes,
        lookAtYaw: this.smoothLookAtYaw,
        instantSnap,
      });

      // Keep carried pet toys (Milo's blanket/ball/teddy) locked right in their 3D muzzle!
      if (this.carriedItem !== 'none') {
        this.root.updateWorldMatrix(true, false);
        const muzzleWorld = quadAdapter.getMuzzleWorldPosition(_tmpCarryWorld);
        this.carrySocket.position.copy(this.root.worldToLocal(muzzleWorld));
      }
    }

    // Floating red spiky anger mark (`💢`) above Milo when defending his items!
    if (this.angerGroup) {
      this.angerGroup.visible = this.isAngry;
      if (this.isAngry) {
        const pulse = 0.88 + Math.sin(this.elapsed * 20) * 0.24;
        this.angerGroup.scale.setScalar(pulse);
        this.angerGroup.position.y = this.headSocket.position.y + 0.14 + Math.sin(this.elapsed * 16) * 0.025;
        this.angerGroup.rotation.y = this.elapsed * 3.2;
      }
    }

    // Floating royal-blue & gold Security Shield badge ONLY in Commander Set Scene (during Police Halo chase, let the spinning red/blue Police Halo shine cleanly!)
    if (this.securityShieldGroup) {
      const showShield = this.isSecurityMode && this.isCommander;
      this.securityShieldGroup.visible = showShield;
      if (showShield) {
        this.securityShieldGroup.position.y =
          this.headSocket.position.y + 0.2 + Math.sin(this.elapsed * 7) * 0.028;
        this.securityShieldGroup.rotation.y = this.elapsed * 2.4;
        const s = 0.94 + Math.sin(this.elapsed * 12) * 0.1;
        this.securityShieldGroup.scale.setScalar(s);
      }
    }

    // Floating twinkling golden-blue awe stars above pets watching Thor!
    if (this.aweStars.length > 0) {
      for (let i = 0; i < this.aweStars.length; i++) {
        const sp = this.aweStars[i];
        sp.visible = this.isInAwe;
        if (this.isInAwe) {
          const ang = this.elapsed * 2.4 + (i * Math.PI * 2) / this.aweStars.length;
          sp.position.set(
            Math.cos(ang) * 0.19,
            this.headSocket.position.y + 0.1 + Math.sin(this.elapsed * 5 + i) * 0.04,
            Math.sin(ang) * 0.19
          );
          const s = 0.08 + Math.abs(Math.sin(this.elapsed * 6 + i * 1.4)) * 0.07;
          sp.scale.set(s, s, 1);
          (sp.material as THREE.SpriteMaterial).opacity = 0.88;
        }
      }
    }
  }

  private spawnSmokeRing(delaySec: number): void {
    const slot = this.smokeRings.find((r) => !r.active) ?? this.smokeRings[0];
    if (!slot) return;

    // Position right in front of Kandy's mouth in this.root local coordinates
    const origin = new THREE.Vector3(0, 1.05, 0.2);
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      this.root.updateMatrixWorld(true);
      const mouthWorld = activeHumanoid.getMouthWorldPosition(new THREE.Vector3());
      origin.copy(this.root.worldToLocal(mouthWorld));
      origin.z += 0.07;
    } else if (this.kandyMouthSocket) {
      this.root.updateMatrixWorld(true);
      const mouthWorld = this.kandyMouthSocket.getWorldPosition(new THREE.Vector3());
      origin.copy(this.root.worldToLocal(mouthWorld));
      origin.z += 0.07;
    }

    slot.origin.copy(origin);
    slot.vel.set((Math.random() - 0.5) * 0.03, 0.25 + Math.random() * 0.05, 0.21 + Math.random() * 0.04);
    slot.age = -delaySec;
    slot.maxAge = 1.85;
    slot.active = true;
    slot.mesh.visible = delaySec <= 0;
  }

  private buildSmokingEffect(): void {
    const g = new THREE.Group();
    g.name = 'Kandy_SmokingVFX';
    g.visible = false;

    // White cigarette rod + filter + glowing orange ember tip held cleanly in Kandy's right hand!
    const filter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.024, 6),
      stdMat(0xd99b52, 0.8)
    );
    filter.rotation.x = Math.PI / 2;
    filter.position.set(0, 0, 0.024);
    const paper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0048, 0.0048, 0.055, 6),
      stdMat(0xf8fafc, 0.85)
    );
    paper.rotation.x = Math.PI / 2;
    paper.position.set(0, 0, 0.062);
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff4500,
      emissiveIntensity: 2.0,
      roughness: 0.4,
    });
    this.cigaretteEmberMat = emberMat;
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 8, 8), emberMat);
    ember.position.set(0, 0, 0.092);
    g.add(filter, paper, ember);

    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 8, 8),
        new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        })
      );
      g.add(puff);
      this.smokePuffs.push(puff);
    }

    this.smokingGroup = g;
    if (this.kandyRightHand) {
      g.position.set(-0.042, -0.028, 0.037);
      g.quaternion.copy(this.classicCigRestQuat);
      this.kandyRightHand.add(g);
    } else {
      this.root.add(g);
    }

    // Pre-allocate 4 expanding translucent 3D torus smoke rings emitted from Kandy's mouth!
    const ringGeo = new THREE.TorusGeometry(0.032, 0.0075, 8, 22);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.name = `Kandy_SmokeRing_${i}`;
      mesh.visible = false;
      this.root.add(mesh);
      this.smokeRings.push({
        mesh,
        mat,
        age: 0,
        maxAge: 1.85,
        active: false,
        origin: new THREE.Vector3(),
        vel: new THREE.Vector3(),
      });
    }
  }

  private buildPetEmotionEffects(): void {
    // Cartoon red spiky anger burst (`💢`) above Milo when defending his toys/blanket
    const anger = new THREE.Group();
    anger.name = `${this.characterId}_AngerVFX`;
    anger.visible = false;
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.024), redMat);
      bar.position.set(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04);
      bar.rotation.y = -a;
      anger.add(bar);
    }
    anger.position.set(0, this.headSocket.position.y + 0.14, 0);
    this.root.add(anger);
    this.angerGroup = anger;

    // Glowing Royal-Blue & Gold Security Shield emblem above Billie during Intruder Security Mode!
    if (this.characterId === 'billie') {
      const shield = new THREE.Group();
      shield.name = 'Billie_SecurityShieldVFX';
      shield.visible = false;
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        metalness: 0.6,
        roughness: 0.25,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.65,
        metalness: 0.35,
        roughness: 0.3,
      });
      const outerBody = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.15, 0.026), rimMat);
      const innerFace = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.12, 0.032), coreMat);
      const bottomPoint = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.075, 4), rimMat);
      bottomPoint.rotation.x = Math.PI;
      bottomPoint.rotation.y = Math.PI / 4;
      bottomPoint.position.set(0, -0.108, 0);
      const starCross = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), rimMat);
      starCross.position.set(0, 0.005, 0.02);
      shield.add(outerBody, innerFace, bottomPoint, starCross);
      shield.position.set(0, this.headSocket.position.y + 0.2, 0);
      this.root.add(shield);
      this.securityShieldGroup = shield;
    }

    // Twinkling golden-blue awe star sprites when admiring Thor!
    const tex = getSparkleTexture();
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        ...(tex ? { map: tex } : {}),
        color: i % 2 === 0 ? 0x7dd3fc : 0xfde047,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.root.add(sp);
      this.aweStars.push(sp);
    }
  }

  setCarriedItem(item: CarriedPropKind): void {
    if (this.carriedItem === item) return;
    this.carriedItem = item;
    for (const key in this.carriedMeshes) {
      const mesh = this.carriedMeshes[key as Exclude<CarriedPropKind, 'none'>];
      if (mesh) mesh.visible = key === item;
    }
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanProps(false);
    }
    // Kandy & humanoid visitors hold bespoke props & open books directly on their articulated right forearm!
    if (
      item === 'none' ||
      (this.descriptor.archetype === 'humanoid' &&
        (item === 'comic_book' ||
          item === 'it_manual' ||
          item === 'sport_book' ||
          item === 'milk_jug' ||
          item === 'cereal_box' ||
          item === 'cereal_bowl' ||
          item === 'milk_and_bowl' ||
          item === 'eggs_and_sausages' ||
          item === 'frying_pan' ||
          item === 'breakfast_plate' ||
          item === 'ham_pack' ||
          item === 'cheese_block' ||
          item === 'bread_loaf' ||
          item === 'lunch_plate_ham' ||
          item === 'lunch_plate_cheese' ||
          item === 'lunch_and_coffee_ham' ||
          item === 'lunch_and_coffee_cheese' ||
          item === 'chicken_and_veg' ||
          item === 'roast_tray_cooked' ||
          item === 'clean_roast_tray' ||
          item === 'dinner_plate' ||
          item === 'clean_dish' ||
          item === 'smartphone' ||
          item === 'vr_gear' ||
          item === 'vr_controllers' ||
          item === 'feather_wand' ||
          item === 'gamepad_p1' ||
          item === 'gamepad_p2' ||
          item === 'tv_remote' ||
          item === 'laundry_bundle' ||
          item === 'old_bed_sheets' ||
          item === 'fresh_linens' ||
          item === 'folded_clean_laundry' ||
          item === 'toothbrush' ||
          item === 'dumbbells' ||
          item === 'kettlebell' ||
          item === 'lacy_parcel')) ||
      (this.characterId === 'milo' && item === 'feather_wand') ||
      (this.descriptor.capabilities.hasBespokeKandyRoutines &&
        (item === 'kettle' ||
          item === 'coffee_mug' ||
          item === 'spray_bottle' ||
          item === 'laser_pointer'))
    ) {
      return;
    }

    let mesh = this.carriedMeshes[item];
    if (!mesh) {
      mesh =
        item === 'milo_blanket'
          ? buildMiloBlanketMesh()
          : item === 'milo_ball'
            ? buildMiloBallMesh()
            : item === 'milo_teddy'
              ? buildMiloTeddyMesh()
              : item === 'milo_tug_rope'
                ? buildMiloTugRopeMesh()
                : item === 'kettle'
                  ? buildKettleMesh()
                  : buildCoffeeMugMesh(0xd97706);
      const scale =
        item === 'milo_blanket'
          ? 0.62
          : item === 'milo_teddy'
            ? 0.62
            : item === 'milo_tug_rope'
              ? 0.85
              : item === 'coffee_mug' || item === 'kettle'
                ? 1.0
                : 0.92;
      mesh.scale.setScalar(scale);
      this.carriedMeshes[item] = mesh;
      this.carrySocket.add(mesh);
    }
    mesh.visible = true;
  }

  /** Toggles Kandy's trousers down around ankles showing modest bare legs (zero genitals!) while on the loo */
  setKandyTrousersDown(down: boolean): void {
    if (!this.descriptor.capabilities.hasBespokeKandyRoutines || this.kandyTrousersDown === down) return;
    this.kandyTrousersDown = down;
    this.syncKandyLegVisibility();
  }

  /** Sets the active human wardrobe outfit (`V2.61 CharacterOutfitSystem`) for both 3D GLB & Classic rigs! */
  setOutfit(outfit: HumanOutfitId): void {
    if (this.outfit === outfit) return;
    this.outfit = outfit;
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanOutfit();
    }
  }

  getOutfit(): HumanOutfitId {
    return this.outfit;
  }

  /** Toggles the animated 3D Sims pixel privacy blur (used in Shower & Rig Inspector!). */
  setPrivacyBlur(active: boolean): void {
    if (this.privacyBlur === active) return;
    this.privacyBlur = active;
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanOutfit();
    }
  }

  getPrivacyBlur(): boolean {
    return this.privacyBlur;
  }

  private syncClassicHumanOutfit(): void {
    if (this.descriptor.species !== 'human') return;
    const spec = getHumanOutfitSpec(this.outfit);
    const isThor = this.isThorCostume;
    const isBespokeKandy = Boolean(this.descriptor.capabilities.hasBespokeKandyRoutines);
    const useVisitorPalette = !isBespokeKandy && this.outfit === 'default_hoodie_jeans';
    const pal = this.descriptor.classicPalette;

    // Parametric Classic visitors lack Kandy's toggleable bare-torso sub-meshes, so render a clean athletic gym kit on gym_shorts instead of skin-colored long sleeves!
    const visitorGymKit = !isBespokeKandy && spec.topKind === 'bare_chest' && !spec.requiresPrivacyBlur;
    if (this.kandyTopMat) {
      this.kandyTopMat.color.setHex(
        visitorGymKit ? 0x334155 : useVisitorPalette && pal ? pal.topHex : spec.topHex
      );
      this.kandyTopMat.roughness = spec.topKind === 'man_utd_shirt' ? 0.62 : 0.88;
    }
    if (this.kandyTopAccentMat) {
      this.kandyTopAccentMat.color.setHex(
        visitorGymKit
          ? 0x475569
          : useVisitorPalette && pal
            ? (pal.topAccentHex ?? pal.topHex)
            : spec.topAccentHex
      );
    }
    if (this.kandyBottomMat) {
      this.kandyBottomMat.color.setHex(useVisitorPalette && pal ? pal.bottomHex : spec.bottomHex);
    }
    if (this.kandyShoeMat) {
      this.kandyShoeMat.color.setHex(
        visitorGymKit ? 0x1e293b : useVisitorPalette && pal ? pal.shoeHex : spec.footwearHex
      );
    }

    if (this.kandyClassicPrivacyBlur) {
      this.kandyClassicPrivacyBlur.visible =
        !isThor && (this.privacyBlur || Boolean(spec.requiresPrivacyBlur));
    }
    if (!isBespokeKandy) return;

    const isBareChest = spec.topKind === 'bare_chest';
    const isGymVest = spec.topKind === 'gym_vest';
    const isShortSleeve = spec.topKind === 'tshirt' || spec.topKind === 'man_utd_shirt';
    const isHoodie = spec.topKind === 'hoodie';
    const isBareNude = spec.bottomKind === 'bare_nude';
    const isGymShorts = spec.bottomKind === 'gym_shorts';
    const showTrousersDown = this.kandyTrousersDown && !isThor;

    if (this.kandyClassicChestMesh) this.kandyClassicChestMesh.visible = !isThor && !isBareChest;
    if (this.kandyClassicBareChestMesh) this.kandyClassicBareChestMesh.visible = !isThor && isBareChest;
    for (const part of this.kandyCasualParts) {
      part.visible = !isThor && isHoodie;
    }
    if (this.kandyClassicManUtdCrest) {
      this.kandyClassicManUtdCrest.visible = !isThor && spec.topKind === 'man_utd_shirt';
    }
    if (this.kandyClassicGymVestTrim) {
      this.kandyClassicGymVestTrim.visible = !isThor && isGymVest;
    }
    for (const m of this.kandyClassicUpperSleeveMeshes) {
      m.visible = !isThor && !isBareChest && !isGymVest;
    }
    for (const m of this.kandyClassicBareUpperArmMeshes) {
      m.visible = !isThor && (isBareChest || isGymVest);
    }
    for (const m of this.kandyClassicLowerSleeveMeshes) m.visible = !isThor && isHoodie;
    for (const m of this.kandyClassicBareForearmMeshes) {
      m.visible = !isThor && (isShortSleeve || isGymVest || isBareChest);
    }

    // Bottoms & Toilet Trousers-Down integration (pelvis hidden during Sit-for-Poo; ankle cuffs only for long trousers!)
    const showBareAllLegs = showTrousersDown || (!isThor && isBareNude);
    const hasLongTrousers =
      spec.bottomKind === 'jeans' ||
      spec.bottomKind === 'joggers' ||
      spec.bottomKind === 'chinos';
    if (this.kandyClassicPelvisMesh) {
      this.kandyClassicPelvisMesh.visible = !isThor && !isBareNude && !showTrousersDown;
    }
    for (const m of this.kandyClassicThighClothMeshes) {
      m.visible = !isThor && !showBareAllLegs;
    }
    for (const m of this.kandyClassicLowerLegClothMeshes) {
      m.visible = !isThor && !showBareAllLegs && !isGymShorts;
    }
    for (const part of this.kandyBareLegParts) {
      if (part.name.includes('trousersAtAnkle')) {
        part.visible = showTrousersDown && hasLongTrousers;
      } else if (part.name.includes('BoxerHem')) {
        part.visible = showTrousersDown && !isBareNude;
      } else {
        part.visible = showBareAllLegs;
      }
    }
    for (const m of this.kandyClassicBareGymShinMeshes) {
      m.visible = !isThor && !showTrousersDown && (isGymShorts || isBareNude);
    }

    // Footwear (Trainers/Shoes vs Plush Slippers vs Barefoot)
    const showShoes = !isThor && (spec.footwearKind === 'trainers' || spec.footwearKind === 'shoes');
    for (const m of this.kandyClassicShoeMeshes) m.visible = showShoes;
    for (const m of this.kandyClassicSlipperMeshes) {
      m.visible = !isThor && spec.footwearKind === 'slippers';
    }
    for (const smat of this.kandyClassicSlipperMats) smat.color.setHex(spec.footwearHex);
    for (const m of this.kandyClassicBareFootMeshes) {
      m.visible = !isThor && spec.footwearKind === 'barefoot';
    }
  }

  private syncKandyLegVisibility(): void {
    this.syncClassicHumanOutfit();
  }

  setKandyAction(action: KandyRoutineAction): void {
    if (this.kandyAction === action) return;
    if (this.kandyAction !== 'none') {
      if (this.kandyHead) this.kandyHead.rotation.set(0, 0, 0);
      if (this.kandyHips) {
        this.kandyHips.position.set(0, 0.88, 0);
        this.kandyHips.rotation.set(0, 0, 0);
      }
      if (this.kandyTorso) this.kandyTorso.rotation.set(0, 0, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(0, 0, 0);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0, 0, 0);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0, 0, 0);
    }
    this.kandyAction = action;
    this.kandyActionElapsed = 0;
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanProps(false);
    }
  }

  getKandyActionElapsed(): number {
    return this.kandyActionElapsed;
  }

  setKandyActionElapsed(sec: number): void {
    this.kandyActionElapsed = Math.max(0, sec);
    if (this.descriptor.species === 'human') {
      this.syncClassicHumanProps(false);
    }
  }

  getLaserPointerTipWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      return activeHumanoid.getLaserPointerTipWorldPosition(out);
    }
    if (this.kandyLaserTipSocket) {
      return this.kandyLaserTipSocket.getWorldPosition(out);
    }
    return this.getHeadWorldPosition(out).add(new THREE.Vector3(0, -0.55, 0));
  }

  setMiloAction(action: MiloRoutineAction): void {
    if (this.miloAction === action) return;
    if (this.miloAction !== 'none' && action === 'none' && this.quadBody && this.quadHead) {
      this.quadBody.rotation.set(0, 0, 0);
      this.quadHead.rotation.set(0, 0, 0);
    }
    this.miloAction = action;
    this.miloActionElapsed = 0;
  }

  getMiloActionElapsed(): number {
    return this.miloActionElapsed;
  }

  setMiloActionElapsed(sec: number): void {
    this.miloActionElapsed = Math.max(0, sec);
  }

  setCatAction(action: CatRoutineAction): void {
    if (this.catAction === action) return;
    if (this.catAction !== 'none' && action === 'none' && this.quadBody && this.quadHead) {
      this.quadBody.rotation.set(0, 0, 0);
      this.quadHead.rotation.set(0, 0, 0);
    }
    this.catAction = action;
    this.catActionElapsed = 0;
  }

  getCatActionElapsed(): number {
    return this.catActionElapsed;
  }

  setCatActionElapsed(sec: number): void {
    this.catActionElapsed = Math.max(0, sec);
  }

  setSmoking(active: boolean): void {
    if (!this.descriptor.capabilities.canSmoke) return;
    if (active && !this.isSmoking) {
      this.smokeCycleTimer = 0;
      this.exhaledInCycle = false;
    }
    if (!active && this.isSmoking && this.kandyHead) {
      this.kandyHead.rotation.set(0, 0, 0);
    }
    this.isSmoking = active;
    this.syncSmokingVisibility();
  }

  setThorCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isThorCostume === active) return;
    this.isThorCostume = active;
    for (const part of this.kandyCasualParts) {
      part.visible = !active;
    }
    for (const part of this.thorCostumeParts) {
      part.visible = active;
    }
    this.syncKandyLegVisibility();
    this.syncGlbPilotVisibility();
  }

  setGreekGoddessCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isGreekGoddess === active) return;
    this.isGreekGoddess = active;
    for (const part of this.goddessCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setToastedCrispCostume(active: boolean): void {
    if (this.isToastedCrisp === active) return;
    this.isToastedCrisp = active;
    for (const part of this.toastedCrispParts) {
      part.visible = active;
    }
    if (!active && this.raniTiaraGroup) {
      this.raniTiaraGroup.rotation.z = 0;
    }
  }

  setLaserEyes(active: boolean): void {
    this.isLaserEyes = active;
    if (this.miloLaserEyeGlow) {
      this.miloLaserEyeGlow.visible = active;
    }
  }

  get isLaserEyesActive(): boolean {
    return this.isLaserEyes;
  }

  getLaserEyeWorldPositions(): [THREE.Vector3, THREE.Vector3] {
    const activeQuad = this.activeQuadGlbAdapter;
    if (this.isGlbPilotActive && activeQuad) {
      const glbEyes = activeQuad.getLaserEyeWorldPositions();
      if (glbEyes) return glbEyes;
    }
    if (this.miloEyeSocketL && this.miloEyeSocketR) {
      this.miloEyeSocketL.updateWorldMatrix(true, false);
      this.miloEyeSocketR.updateWorldMatrix(true, false);
      return [
        this.miloEyeSocketL.getWorldPosition(new THREE.Vector3()),
        this.miloEyeSocketR.getWorldPosition(new THREE.Vector3()),
      ];
    }
    const base = this.getHeadWorldPosition();
    return [
      base.clone().add(new THREE.Vector3(-0.04, -0.05, 0)),
      base.clone().add(new THREE.Vector3(0.04, -0.05, 0)),
    ];
  }

  setSpeedsterCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isSpeedster === active) return;
    this.isSpeedster = active;
    for (const part of this.speedsterCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setCommanderCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isCommander === active) return;
    this.isCommander = active;
    for (const part of this.commanderCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setSuperdogCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isSuperdog === active) return;
    this.isSuperdog = active;
    for (const part of this.superdogCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setCostume(costume: CostumeKind): void {
    if (this.characterId === 'kandy') {
      this.setThorCostume(costume === 'thor');
    } else if (this.characterId === 'rani') {
      this.setGreekGoddessCostume(costume === 'greek_goddess');
      this.setToastedCrispCostume(costume === 'toasted_crisp');
    } else if (this.characterId === 'raja') {
      this.setSpeedsterCostume(costume === 'speedster');
    } else if (this.characterId === 'billie') {
      this.setCommanderCostume(costume === 'security_commander');
    } else if (this.characterId === 'milo') {
      this.setSuperdogCostume(costume === 'superdog');
    }
  }

  setSceneAttitude(pitch: number, roll: number): void {
    this.scenePitch = pitch;
    this.sceneRoll = roll;
  }

  setScenePose(pose: ScenePose): void {
    if (this.scenePose !== 'none' && pose === 'none') {
      // Cleanly reset any procedural bone overrides back to neutral!
      if (this.kandyHips) this.kandyHips.position.set(0, 0.88, 0);
      if (this.kandyTorso) this.kandyTorso.rotation.set(0, 0, 0);
      if (this.kandyHead) this.kandyHead.rotation.set(0, 0, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(0, 0, 0);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0, 0, 0);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0, 0, 0);
      if (this.quadBody) this.quadBody.rotation.set(0, 0, 0);
      if (this.quadHead) this.quadHead.rotation.set(0, 0, 0);
      this.lastLayeredHumanTorsoX = 0;
      this.lastLayeredHumanTorsoZ = 0;
      this.lastLayeredHumanHeadX = 0;
      this.lastLayeredHumanHeadY = 0;
      this.lastLayeredQuadBodyX = 0;
      this.lastLayeredQuadHeadY = 0;
      this.lastLayeredQuadHeadZ = 0;
    }
    this.scenePose = pose;
  }

  private clearPreviousClassicLayeredOffsets(): void {
    if (this.kandyTorso) {
      this.kandyTorso.rotation.x -= this.lastLayeredHumanTorsoX;
      this.kandyTorso.rotation.z -= this.lastLayeredHumanTorsoZ;
    }
    if (this.kandyHead) {
      this.kandyHead.rotation.x -= this.lastLayeredHumanHeadX;
      this.kandyHead.rotation.y -= this.lastLayeredHumanHeadY;
    }
    if (this.quadBody) {
      this.quadBody.rotation.x -= this.lastLayeredQuadBodyX;
    }
    if (this.quadHead) {
      this.quadHead.rotation.y -= this.lastLayeredQuadHeadY;
      this.quadHead.rotation.z -= this.lastLayeredQuadHeadZ;
    }
    this.lastLayeredHumanTorsoX = 0;
    this.lastLayeredHumanTorsoZ = 0;
    this.lastLayeredHumanHeadX = 0;
    this.lastLayeredHumanHeadY = 0;
    this.lastLayeredQuadBodyX = 0;
    this.lastLayeredQuadHeadY = 0;
    this.lastLayeredQuadHeadZ = 0;
  }

  /**
   * Marks this rig disposed, stops its Classic AnimationMixer, and frees GPU meshes/materials.
   * Any in-flight async GLB or Classic rig imports resolving later will self-dispose cleanly.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.onGlbPilotReady = undefined;
    this.onSmokeExhale = undefined;
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.actions.clear();
    this.glbAdapter?.disposeExtraResources();
    this.thorGlbAdapter?.disposeExtraResources();
    disposeObject3D(this.root);
    this.glbAdapter = null;
    this.thorGlbAdapter = null;
    this.quadGlbAdapter = null;
    this.costumeQuadGlbAdapter = null;
    this.classicVisualMesh = null;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  setTargetScale(scale: number): void {
    this.targetScale = Math.max(0.4, Math.min(3.0, scale));
  }

  getCurrentScale(): number {
    return this.currentScale;
  }

  setMjolnirMode(mode: MjolnirMode): void {
    this.mjolnirMode = mode;
    if (this.kandyMjolnirGroup) {
      this.kandyMjolnirGroup.visible = mode !== 'none';
    }
    if (mode === 'none') {
      this.mjolnirRaiseBlend = 0;
      if (this.kandyHead) {
        this.kandyHead.rotation.set(0, 0, 0);
      }
    }
  }

  setAngry(active: boolean): void {
    this.isAngry = active;
  }

  setStartled(active: boolean): void {
    this.isStartled = active;
  }

  setInAwe(active: boolean): void {
    this.isInAwe = active;
  }

  setSecurityMode(active: boolean): void {
    this.isSecurityMode = active;
    if (this.characterId === 'billie' && this.policeHaloGroup) {
      this.policeHaloGroup.visible = active;
      if (this.haloNormalRing) this.haloNormalRing.visible = !active;
      if (this.haloAuraMesh) this.haloAuraMesh.visible = !active;
    }
  }

  getHaloSpinRate(): number {
    return this.haloSpinRate;
  }

  setLookAtYaw(yaw: number): void {
    this.targetLookAtYaw = Math.max(-0.45, Math.min(0.45, yaw));
  }

  /** Returns the active skinned GLB root (or null in Classic mode) for `THREE.SkeletonHelper`. */
  getSkeletonHelperTarget(): THREE.Object3D | null {
    if (this.isGlbPilotActive && this.activeHumanoidAdapter) {
      return this.activeHumanoidAdapter.getSkeletonRoot();
    }
    if (this.isGlbPilotActive && this.activeQuadGlbAdapter) {
      return this.activeQuadGlbAdapter.getSkeletonRoot();
    }
    return null;
  }

  /** Live telemetry snapshot for the Admin Rig & Action Inspector. */
  getInspectorDebugInfo(): RigInspectorDebugInfo {
    const actionElapsed =
      this.descriptor.species === 'human'
        ? this.kandyActionElapsed
        : this.characterId === 'milo'
          ? this.miloActionElapsed
          : this.catActionElapsed;
    if (this.isGlbPilotActive && this.activeHumanoidAdapter) {
      const d = this.activeHumanoidAdapter.getDebugInfo();
      return {
        mode: '3d_glb',
        ...d,
        actionElapsed,
      };
    }
    if (this.isGlbPilotActive && this.activeQuadGlbAdapter) {
      const d = this.activeQuadGlbAdapter.getDebugInfo();
      return {
        mode: '3d_glb',
        ...d,
        actionElapsed,
      };
    }
    let meshCount = 0;
    let triangleCount = 0;
    const classicRoot = this.classicVisualMesh ?? this.rigContainer;
    classicRoot.traverse((obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        meshCount++;
        const geom = obj.geometry;
        if (geom) {
          triangleCount += geom.index
            ? Math.round(geom.index.count / 3)
            : geom.attributes.position
              ? Math.round(geom.attributes.position.count / 3)
              : 0;
        }
      }
    });
    const act = this.actions.get(this.currentClip);
    return {
      mode: 'classic',
      activeClip: this.currentClip,
      clipTime: act ? act.time : 0,
      clipDuration: act ? act.getClip().duration : 0,
      actionBlend: 1,
      actionElapsed,
      meshCount,
      triangleCount,
    };
  }

  setTuckedUnderBlanket(active: boolean): void {
    this.tuckedUnderBlanket = active;
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      return activeHumanoid.getHeadWorldPosition(out);
    }
    const activeQuad = this.activeQuadGlbAdapter;
    if (this.isGlbPilotActive && activeQuad) {
      return activeQuad.getHeadWorldPosition(out);
    }
    this.headSocket.updateWorldMatrix(true, false);
    return this.headSocket.getWorldPosition(out);
  }

  /** Returns the exact 3D world position of Mjölnir's raised Uru head (origin for lightning bolts!) */
  getMjolnirHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      return activeHumanoid.getMjolnirHeadWorldPosition(out);
    }
    if (this.mjolnirHeadSocket) {
      this.mjolnirHeadSocket.updateWorldMatrix(true, false);
      return this.mjolnirHeadSocket.getWorldPosition(out);
    }
    this.headSocket.updateWorldMatrix(true, false);
    return this.headSocket.getWorldPosition(out).add(new THREE.Vector3(0.28, 0.42, 0));
  }
}

