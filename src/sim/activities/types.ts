import type { SoundEffectId } from '../../audio/SoundEngine';
import {
  FLOOR_HEIGHT,
  type FloorIndex,
  type TileCoord,
} from '../../config/houseLayout';
import type { HumanOutfitId } from '../../config/outfits';
import type { RotationDeg } from '../../config/objectCatalog';
import type {
  AffectionHelperId,
  AffectionPetId,
  TugCatId,
} from '../../dialogue/petAffectionAndTug';
import type {
  CatWitnessId,
  IntruderWitnessId,
  MirrorGiggleWitnessId,
} from '../../dialogue/routineComments';
import type {
  BedSheetPaletteId,
} from '../../render/models/bedroomSuite';
import type { WasherVisualState } from '../../render/models/fittedKitchen';
import type { CarriedPropKind } from '../../render/CharacterRig';
import type {
  SofaGameKind,
  TvChannelKind,
  TvScreenMode,
} from '../../render/screens/AnimatedScreenController';
import { AgentLeaseManager } from '../AgentLeaseManager';
import type { OutdoorSeatId } from './OutdoorWorldGraph';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import type { PetBubbleCallback } from '../PetBehaviorDirector';
import type { ResolvedInteractionSlot, WorldRegistry } from '../WorldRegistry';

export interface ActivityAgents {
  kandy: CharacterAgent;
  rani: CharacterAgent;
  raja: CharacterAgent;
  billie: CharacterAgent;
  milo: CharacterAgent;
  /** Optional visiting neighbourhood Ginger Intruder Cat (appears outside Back Door cat flap!) */
  ginger?: CharacterAgent;
}

export type GardenFlowerKind = 'yellow_flower' | 'red_rose' | 'candy_stick';
export type OutdoorCatActivity =
  | 'chase_bird'
  | 'chase_squirrel'
  | 'grass_poo'
  | 'lawn_roll'
  | 'patio_snooze';
export type CatFlapPetId = 'raja' | 'billie' | 'milo';

export interface ActivityCallbacks {
  showBubble: PetBubbleCallback;
  setDoorOpen: (which: 'front' | 'back', open: boolean) => void;
  /** Optional callback to swing the Kitchen Back Door cat flap outward (-1), shut (0), or inward (+1) */
  setCatFlapOpen?: (dir: -1 | 0 | 1) => void;
  /** Optional callback to pop up a 3D yellow flower (Raja/Billie) or small red rose (Rani!) on the grass */
  spawnGardenFlower?: (kind: GardenFlowerKind, x: number, z: number) => void;
  /** Optional callback to move/flap/hide the 3D outdoor garden robin chased by cats */
  setGardenBirdState?: (
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw?: number,
    flapping?: boolean
  ) => void;
  /** Optional callback to move/bound/hide the 3D cheeky outdoor garden squirrel chased by cats */
  setGardenSquirrelState?: (
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw?: number,
    bounding?: boolean
  ) => void;
  /** Runs a temporary registry mutation (pick up / drop carried item) without overwriting saved localStorage */
  runTransientWorldMutation: (fn: () => void) => void;
  /** Optional procedural SFX hook (meows, barks, lighter, kettle, ceramic clatter, thunderclap, etc.) */
  playSound?: (id: SoundEffectId) => void;
  /** Optional callback to hide/show the display Mjölnir on top of the filing cabinet while Kandy wields it */
  setCabinetMjolnirVisible?: (visible: boolean) => void;
  /** Optional callback to hide/show the static kitchen counter kettle while Kandy carries it to the sink */
  setCounterKettleVisible?: (visible: boolean) => void;
  /** Optional callback to toggle Kandy's 3D bathroom sink running tap water stream & soap bubbles */
  setBathroomTapVFX?: (
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** Optional callback to toggle Kandy's 3D kitchen sink swan-neck tap pouring water into his kettle */
  setKitchenTapVFX?: (
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** Optional callback to toggle Kandy's 3-second standing golden arched pee stream into the toilet bowl */
  setToiletPeeVFX?: (
    active: boolean,
    toiletCenter?: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** Optional callback to trigger the swirling water vortex inside the toilet bowl when Kandy flushes */
  triggerToiletFlushVFX?: (
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** Optional callback to start/stop Billie's continuous Police Siren audio during Ginger Intruder pursuit */
  setPoliceSiren?: (active: boolean) => void;
  /** Optional callback to fire Kandy's 3D water spray bottle mist droplets toward Milo */
  triggerWaterSprayVFX?: (
    origin: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number }
  ) => void;
  /** Optional callback to update Raja's 3D Bathroom toilet-paper unravel ribbon & fluttering scraps (0..1) */
  setBathroomTPMessVFX?: (amount: number, fluttering?: boolean) => void;
  /** Optional callback to move/toggle Kandy's glowing Red Laser Pointer dot & aiming beam */
  setRedLaserDotVFX?: (
    active: boolean,
    origin?: { x: number; y: number; z: number },
    dotPos?: { x: number; y: number; z: number }
  ) => void;
  /** Optional callback to control Queen Rani's Enchanted Magic Bathroom Mirror glow, Lacy portrait & pee VFX */
  setMagicMirrorVFX?: (
    glow: number,
    lacyOpacity: number,
    peeActive: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** Optional callback to show/hide Milo's live taut braided rainbow tug rope between two pets' mouths */
  setTugRopeVFX?: (
    active: boolean,
    posA?: { x: number; y: number; z: number },
    posB?: { x: number; y: number; z: number }
  ) => void;
  /** Optional callback to display/hide Kandy's parked open book on the Coffee Table during a reading interruption */
  setParkedBookVFX?: (
    genre: BookGenre | null,
    tableCenter?: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** Optional callback to render Kandy's Kitchen Counter prep items, Hob sizzling pan + steam, and Coffee Table meal plate/bowl */
  setKitchenMealVFX?: (state: KitchenMealVfxState) => void;
  /** Optional callback to render persistent dirty breakfast dishes & soapy washing suds in the Kitchen Sink */
  setDirtySinkVFX?: (state: DirtySinkVfxState) => void;
  /** V2.61 Optional callback to trigger the 0.95s Sims spin-change sparkle-puff cloud VFX */
  triggerOutfitChangePuff?: (pos: { x: number; y: number; z: number }, floor: FloorIndex) => void;
  /** V2.61 Optional callback to sync the live dirty-laundry fill stack inside Bedroom 1 Washing Basket */
  setWashingBasketFill?: (count: number) => void;
  /** V2.62 Optional callback to update Bedroom 1 Double Bed duvet/pillow palette & stripped bare-mattress state */
  setBedSheetsVisual?: (palette: BedSheetPaletteId, stripped: boolean) => void;
  /** V2.62 Optional callback to animate the Kitchen front-loading Washing Machine door, drum, suds & status LED */
  setWashingMachineVisual?: (state: WasherVisualState) => void;
  /** V2.63 Optional callback to toggle the Over-Bath Shower sparkling spray & rising steam VFX (0 PointLights!) */
  setShowerVFX?: (
    active: boolean,
    tubCenter?: { x: number; y: number; z: number },
    rotationDeg?: number
  ) => void;
  /** V2.64 Optional callback to toggle Bedroom 2 Gym Weights Rack dumbbells & kettlebell props while lifted */
  setGymRackPropsVisible?: (dumbbellsOnRack: boolean, kettlebellOnRack: boolean) => void;
  /** V2.65 Optional callback to update Neighbour Lacy's stacked courier parcels (0..3 boxes) beside Front Door */
  setLacyParcelStackVFX?: (count: number, pos?: { x: number; y: number; z: number }) => void;
}

export type DoorServicePhase =
  | 'idle'
  | 'rani_approaching_out'
  | 'summoning'
  | 'opening_out'
  | 'rani_stepping_out'
  | 'rani_outside'
  | 'closing_after_refusal'
  | 'rani_waiting_return'
  | 'opening_in'
  | 'rani_stepping_in'
  | 'closing_after_in';

export type BlanketRoutinePhase =
  | 'idle'
  | 'to_blanket_down'
  | 'carrying_up'
  | 'to_blanket_up'
  | 'carrying_down';

export type MiloGuardPhase =
  | 'idle'
  | 'thief_approaching'
  | 'milo_chasing'
  | 'milo_barking'
  | 'thief_startled'
  | 'milo_to_dropped'
  | 'milo_returning';

export type SmokeBreakPhase = 'idle' | 'to_cigs' | 'to_seat' | 'smoking';

export type KandyToiletMode = 'poo' | 'pee';
export type KandyToiletPhase =
  | 'idle'
  | 'to_toilet'
  | 'cleaning_tp_first'
  | 'pulling_down'
  | 'sitting_poo'
  | 'wiping'
  | 'pulling_up'
  | 'peeing_stand'
  | 'flushing'
  | 'to_sink'
  | 'washing_hands'
  | 'turning_tap_off';

export type KandyCoffeePhase =
  | 'idle'
  | 'to_kettle'
  | 'to_sink'
  | 'filling_kettle'
  | 'returning_kettle'
  | 'brewing_mug'
  | 'to_seat'
  | 'drinking'
  | 'returning_mug';

export type KandyCoffeeLocation = 'kitchen' | 'living_room';

export type MiloTeddyPhase =
  | 'idle'
  | 'to_teddy'
  | 'carrying_to_center'
  | 'humping'
  | 'caught_spray'
  | 'happy_celebrate'
  | 'returning_teddy';

export type RajaTPPhase =
  | 'idle'
  | 'to_roll'
  | 'unraveling'
  | 'pouncing_pile'
  | 'mess_waiting'
  | 'kandy_to_mess'
  | 'kandy_cleaning';

export type RajaLaserPhase =
  | 'idle'
  | 'gathering'
  | 'crouch_stalk'
  | 'pounce_chase'
  | 'rani_tease'
  | 'finishing';

export type RaniMirrorPhase =
  | 'idle'
  | 'to_sink'
  | 'jumping_up'
  | 'asking_mirror'
  | 'mirror_reply_cat'
  | 'rani_purr'
  | 'rani_what_cat'
  | 'mirror_reveal_lacy'
  | 'rani_scoff'
  | 'rani_peeing_mirror'
  | 'jumping_down';

export type BellyRubPhase =
  | 'idle'
  | 'rolling_waiting'
  | 'helper_approaching'
  | 'receiving_affection'
  | 'finishing';

export type MiloTugPhase =
  | 'idle'
  | 'to_rope'
  | 'approaching_candidate'
  | 'asking_candidate'
  | 'to_center'
  | 'tug_playing_round'
  | 'tug_round_result'
  | 'rani_dragging_milo'
  | 'rani_laugh_off'
  | 'returning_rope'
  | 'sulking';

export type KandyGardenSmokePhase =
  | 'idle'
  | 'to_cigs'
  | 'to_back_door_out'
  | 'opening_out'
  | 'stepping_out'
  | 'closing_out'
  | 'to_patio_seat'
  | 'smoking_watching'
  | 'returning_door'
  | 'opening_in'
  | 'stepping_in'
  | 'closing_in';

export type OutdoorGardenChasePhase =
  | 'idle'
  | 'to_flap_out'
  | 'pushing_out'
  | 'chasing_lawn'
  | 'returning_flap'
  | 'pushing_in';

export type PhoneScrollPhase = 'idle' | 'pull_out' | 'scrolling' | 'put_away';
export type TvWatchPhase = 'idle' | 'to_sofa' | 'watching';
export type SofaGamingPhase = 'idle' | 'to_sofa' | 'playing';
export type HumanQuirkKind =
  | 'groom_beard'
  | 'scratch_head'
  | 'clean_glasses'
  | 'scratch_bum'
  | 'cough';
export type HumanQuirkPhase = 'idle' | 'performing';
export type PhoneScrollMode = 'auto' | 'sit' | 'stroll';
export type PhoneScrollTopic =
  | 'ai_news'
  | 'man_utd'
  | 'england_cricket'
  | 'england_football'
  | 'new_tech';

export type VrGameplayPhase =
  | 'idle'
  | 'to_rack_pickup'
  | 'pickup_gear'
  | 'to_playspace'
  | 'putting_on'
  | 'playing'
  | 'taking_off'
  | 'to_rack_return'
  | 'return_gear';

export type RaniSwatMiloPhase =
  | 'idle'
  | 'rani_approaching'
  | 'rani_swatting'
  | 'milo_bolting'
  | 'cowering_rescue'
  | 'recovering';

export interface RaniSwatMiloOptions {
  /** Bypasses the 8am-10pm daytime window & awake-only auto checks for explicit manual/harness triggers. */
  forceManual?: boolean;
}

export type BillieSecurityWalkPhase =
  | 'idle'
  | 'walking_indoor'
  | 'scanning_room'
  | 'to_flap_out'
  | 'pushing_out'
  | 'patrolling_garden'
  | 'scanning_garden'
  | 'to_flap_in'
  | 'pushing_in';

export type BookGenre = 'comic_book' | 'it_manual' | 'sport_book';

export type ArcadeGamePhase = 'idle' | 'walking' | 'playing' | 'reacting';

export interface ArcadeGameOptions {
  /** Deterministic override for unit tests ('high_score' cheers, 'moan' groans) */
  forcedOutcome?: 'high_score' | 'moan';
}

export type ReadingBookPhase =
  | 'idle'
  | 'to_bookshelf'
  | 'to_seat'
  | 'reading'
  | 'to_parked_book'
  | 'returning_book';

export interface PausedReadingState {
  readerId: string;
  genre: BookGenre;
  remainingSec: number;
  parkedOnTable: boolean;
  resumeDelaySec: number;
}

export type MealKind =
  | 'cereal_breakfast'
  | 'cooked_breakfast'
  | 'ham_sandwich_lunch'
  | 'cheese_sandwich_lunch'
  | 'roast_dinner';

export type KitchenPropItem =
  | 'milk_jug'
  | 'cereal_box'
  | 'cereal_bowl'
  | 'eggs_and_sausages'
  | 'frying_pan_empty'
  | 'frying_pan_sizzling'
  | 'breakfast_plate'
  | 'ham_pack'
  | 'cheese_block'
  | 'bread_loaf'
  | 'lunch_plate_ham'
  | 'lunch_plate_cheese'
  | 'lunch_coffee_mug'
  | 'roast_tray_raw'
  | 'roast_tray_cooked'
  | 'dinner_plate';

export type DirtySinkItem =
  | 'cereal_bowl'
  | 'frying_pan'
  | 'breakfast_plate'
  | 'lunch_plate'
  | 'roast_tray'
  | 'dinner_plate';

export interface KitchenMealVfxState {
  counterItems: KitchenPropItem[];
  hobPan: 'none' | 'empty' | 'cooking' | 'cooked';
  ovenState?: 'none' | 'cooking';
  tableItems: KitchenPropItem[];
  diningItems?: KitchenPropItem[];
  counterPos?: { x: number; y: number; z: number };
  counterRot?: number;
  hobPos?: { x: number; y: number; z: number };
  hobRot?: number;
  tablePos?: { x: number; y: number; z: number };
  tableRot?: number;
  diningPos?: { x: number; y: number; z: number };
  diningRot?: number;
}

export interface DirtySinkVfxState {
  items: DirtySinkItem[];
  washing: boolean;
  sinkPos?: { x: number; y: number; z: number };
  sinkRot?: number;
}

export type MealPhase = 'idle' | 'walking_step' | 'performing_step' | 'to_parked_resume';

export type SinkWashPhase = 'idle' | 'to_sink' | 'washing' | 'putting_away';

export interface PausedMealState {
  mealKind: MealKind;
  stepIndex: number;
  stepRemainingSec: number;
  parkedLocation: 'counter' | 'table' | 'dining';
  parkedCarriedItem: CarriedPropKind;
  parkedPropVisual: KitchenPropItem | null;
  counterItems: KitchenPropItem[];
  hobPan: 'none' | 'empty' | 'cooking' | 'cooked';
  ovenState: 'none' | 'cooking';
  tableItems: KitchenPropItem[];
  diningItems: KitchenPropItem[];
  resumeDelaySec: number;
}

export interface MiloTugOptions {
  /** Optional per-cat accept/refuse overrides (for deterministic tests or directed play) */
  forcedDecisions?: Partial<Record<TugCatId, boolean>>;
  /** Optional per-round winner sequence for 3-round Billie/Raja tug-of-war */
  forcedRoundWinners?: ReadonlyArray<'milo' | 'cat'>;
  /** Manual user commands may wake Milo cleanly from a nap (autonomous stays false). */
  allowNapping?: boolean;
}

export type FeatherWandPhase =
  | 'idle'
  | 'to_wand'
  | 'approaching_cat'
  | 'rani_disdain'
  | 'teasing_pounce'
  | 'returning_wand';

export type FeatherWandHolderId = 'kandy' | 'milo';
export type FeatherWandCatId = 'raja' | 'billie' | 'rani';

export interface FeatherWandHome {
  instanceId: string;
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
}

export interface FeatherWandOptions {
  /** Optional preferred cat to approach first (used by Test Harness / directed checks). */
  preferredCatId?: FeatherWandCatId;
  /** Optional deterministic override for selective Queen Rani when Kandy offers feather play (Milo is ALWAYS refused!). */
  forceRaniAccept?: boolean;
  /** Manual triggers may wake the holder cleanly from a nap (autonomous stays false). */
  allowNapping?: boolean;
}

export const LASER_DOT_SPOTS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: 7.45, y: 0, z: 2.35 },
  { x: 8.85, y: 0, z: 3.15 },
  { x: 8.2, y: 0.46, z: 4.85 }, // Coffee table top!
  { x: 6.95, y: 0, z: 3.65 },
  { x: 9.55, y: 0, z: 2.15 },
];

export const LIVING_ROOM_COFFEE_SEAT_DEFS = new Set(['navy_armchair', 'navy_sofa']);

export const MILO_PROTECTED_DEFS = new Set([
  'milo_blanket',
  'milo_ball',
  'milo_teddy',
  'milo_tug_rope',
]);
export const SEAT_DEF_IDS = new Set([
  'navy_sofa',
  'navy_armchair',
  'sihoo_office_chair',
  'striped_yellow_chair',
]);

export type WardrobeChangePhase =
  | 'idle'
  | 'to_wardrobe'
  | 'browsing_wardrobe'
  | 'spin_change'
  | 'to_hamper'
  | 'tossing_hamper';

export type BedSheetChangePhase =
  | 'idle'
  | 'to_bed_strip'
  | 'stripping_bed'
  | 'to_hamper'
  | 'tossing_hamper'
  | 'to_wardrobe'
  | 'grabbing_linens'
  | 'to_bed_make'
  | 'making_bed';

export type LaundryRunPhase =
  | 'idle'
  | 'to_hamper_scoop'
  | 'scooping_hamper'
  | 'to_washer_load'
  | 'loading_washer'
  | 'to_washer_unload'
  | 'unloading_washer'
  | 'to_dresser'
  | 'putting_away';

export type WasherCyclePhase = 'idle' | 'washing' | 'spin' | 'done';
export type RaniSheetCameoPhase = 'idle' | 'to_bed' | 'inspecting';
export type CatWasherCameoPhase = 'idle' | 'to_washer' | 'hypnotized';

export type DirtyLaundryItem = 'worn_outfit' | 'gym_shorts' | 'bed_sheets';

export type BathroomSinkHygieneMode = 'wash_face' | 'brush_teeth' | 'both';
export type BathroomSinkHygienePhase =
  | 'idle'
  | 'to_sink'
  | 'washing_face'
  | 'brushing_teeth';

export type ShowerRoutinePhase =
  | 'idle'
  | 'to_tub'
  | 'entering_tub'
  | 'showering'
  | 'exiting_tub'
  | 'to_hamper'
  | 'tossing_hamper';

export type GymRoutinePhase =
  | 'idle'
  | 'to_wardrobe'
  | 'changing_to_shorts'
  | 'to_pilates_mat'
  | 'pilates'
  | 'to_weights_rack'
  | 'dumbbell_curls'
  | 'kettlebell_swings';

export type GymPetCameoPhase = 'idle' | 'approaching' | 'helping';

export type LacyParcelPhase =
  | 'idle'
  | 'phone_pull_out'
  | 'phone_reply'
  | 'phone_put_away'
  | 'to_front_door_out'
  | 'stepping_out'
  | 'walk_south_pavement'
  | 'away_at_lacy'
  | 'walk_north_pavement'
  | 'stepping_in'
  | 'to_parcel_stack'
  | 'placing_parcel';

export type LacyBillieCameoPhase = 'idle' | 'approaching' | 'inspecting';

export type ExteriorDoorKind = 'front' | 'back';

export interface DoorGeometrySpec {
  kandyTile: TileCoord;
  raniInTile: TileCoord;
  insidePos: { x: number; y: number; z: number };
  thresholdOut: { x: number; y: number; z: number };
  outsideSpot: { x: number; y: number; z: number };
  waitFaceYaw: number;
  label: string;
}

export const DOOR_SPECS: Record<ExteriorDoorKind, DoorGeometrySpec> = {
  front: {
    kandyTile: { floor: 0, x: 23, z: 1 },
    raniInTile: { floor: 0, x: 23, z: 2 },
    insidePos: { x: 11.75, y: 0, z: 1.25 },
    // Centered on 1st front stepping stone (x=13.08m) so Rani's snout (+0.40m) stays >= 11cm clear of closed Front Door (x=12.57m)!
    thresholdOut: { x: 13.08, y: -0.045, z: 1.0 },
    outsideSpot: { x: 13.55, y: -0.045, z: 1.05 },
    waitFaceYaw: -Math.PI / 2, // Facing West back toward Front Door
    label: 'front door',
  },
  back: {
    kandyTile: { floor: 0, x: 6, z: 8 },
    // Stand safely at z=8 (4.25m) so Rani's snout (+0.40m) stays clear of closed Back Door (z=4.93m) from inside too!
    raniInTile: { floor: 0, x: 7, z: 8 },
    insidePos: { x: 3.55, y: 0, z: 4.3 },
    // Stand cleanly on the back patio (z=5.62m) so Rani's snout stays >= 15cm clear of closed Back Door (z=5.07m)!
    thresholdOut: { x: 3.5, y: -0.04, z: 5.62 },
    outsideSpot: { x: 3.45, y: -0.04, z: 6.18 }, // Sunny back patio
    waitFaceYaw: Math.PI, // Facing North back toward Kitchen Back Door
    label: 'back door',
  },
};

export const CAT_FLAP_IN_TILE: TileCoord = { floor: 0, x: 7, z: 9 };
export const CAT_FLAP_INSIDE_POS = { x: 3.5, y: 0, z: 4.52 };
export const CAT_FLAP_OUTSIDE_POS = { x: 3.5, y: 0, z: 5.36 };
export const GRASS_Y = -0.11;

// Wide open green grass lawn chase routes:
// - `back`: roams across the photo-matched enclosed West Garden Lawn (between West Patio & Summer House!)
//   as well as clear South lawn lanes — strictly clear of patio furniture, fences, Summer House & Plum Tree!
// - `front`: roams cleanly inside the enclosed pea-gravel Front Garden & open front gate/footpath verge
//   — strictly clear of Wheelie Bins, brick wall, gate leaf & East Squirrel Feeder!
export const LAWN_BIRD_ROUTES: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: -3.45, z: 2.25 },
    { x: -5.45, z: 1.85 },
    { x: -7.85, z: 2.35 },
    { x: -8.15, z: 4.15 },
    { x: -5.85, z: 4.35 },
    { x: -3.55, z: 4.15 },
  ],
  front: [
    { x: 13.95, z: 1.75 },
    { x: 14.35, z: 3.15 },
    { x: 13.85, z: 4.45 },
    { x: 14.45, z: 4.85 },
    { x: 15.85, z: 1.55 },
    { x: 15.95, z: 3.65 },
  ],
};

export const LAWN_SQUIRREL_ROUTES: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: -3.55, z: 2.05 },
    { x: -5.85, z: 1.95 },
    { x: -8.05, z: 2.55 },
    { x: -7.95, z: 4.25 },
    { x: -5.45, z: 4.35 },
    { x: -3.45, z: 3.85 },
  ],
  front: [
    { x: 13.95, z: 1.85 },
    { x: 14.35, z: 3.35 },
    { x: 13.85, z: 4.55 },
    { x: 14.4, z: 4.95 },
    { x: 15.85, z: 1.65 },
    { x: 15.9, z: 3.85 },
  ],
};

export const LAWN_SQUIRREL_ESCAPE: Record<ExteriorDoorKind, { x: number; z: number }> = {
  back: { x: -7.65, z: 5.04 }, // Darts safely to the West flowerbed hedge edge (strictly north of South timber fence!)
  front: { x: 13.95, z: 5.75 }, // Darts safely to the sunny Front-garden corner shrub (strictly inside brick walls!)
};

// Wide spread of open green lawn spots (West Garden Lawn + South Lawn for back door; clear Front yard for front door!)
// Strictly clear of L-shaped house, patio furniture, brick walls, wheelie bins, Summer House, Plum Tree & Feeders!
export const LAWN_POO_SPOTS: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    // Enclosed West Garden Lawn (between West Patio & Summer House!)
    { x: -3.55, z: 1.95 },
    { x: -4.85, z: 2.15 },
    { x: -6.25, z: 1.95 },
    { x: -7.75, z: 2.25 },
    { x: -8.15, z: 3.65 },
    { x: -6.85, z: 4.35 },
    { x: -5.25, z: 4.15 },
    { x: -3.75, z: 4.35 },
    { x: -5.85, z: 3.15 },
    { x: -4.25, z: 3.05 },
    // Open South Back Garden Lawn
    { x: 2.65, z: 7.75 },
    { x: 4.45, z: 7.95 },
    { x: 6.25, z: 8.15 },
    { x: 8.15, z: 8.05 },
    { x: 9.65, z: 8.25 },
    { x: 3.85, z: 8.85 },
  ],
  front: [
    { x: 13.95, z: 1.75 },
    { x: 14.35, z: 2.65 },
    { x: 13.85, z: 3.65 },
    { x: 14.35, z: 4.25 },
    { x: 13.75, z: 4.85 },
    { x: 14.45, z: 4.95 },
    { x: 15.85, z: 1.45 },
    { x: 15.95, z: 2.65 },
    { x: 15.85, z: 4.25 },
    { x: 15.95, z: 5.55 },
  ],
};

// Padded L-shaped house & West garden obstacle rectangles so NO outdoor pet ever
// walks through walls, patio coffee table/sofa, or the South timber garden fence!
export const OUTDOOR_KITCHEN_OBSTACLE = { minX: -0.42, maxX: 5.42, minZ: -0.42, maxZ: 5.2 };
export const OUTDOOR_LIVING_OBSTACLE = { minX: 4.62, maxX: 12.7, minZ: -0.42, maxZ: 7.38 };
export const OUTDOOR_WEST_PATIO_FURNITURE_OBSTACLE = {
  minX: -2.42,
  maxX: -0.18,
  minZ: 0.55,
  maxZ: 4.35,
};
export const OUTDOOR_WEST_SOUTH_FENCE_OBSTACLE = {
  minX: -9.65,
  maxX: -2.55,
  minZ: 5.18,
  maxZ: 6.48,
};
export const OUTDOOR_FRONT_EAST_WALL_OBSTACLE = {
  minX: 14.85,
  maxX: 15.32,
  minZ: 2.32,
  maxZ: 7.02,
};
export const SW_LIVING_CORNER_GATE = { x: 4.32, y: GRASS_Y, z: 7.56 };
export const SE_LIVING_CORNER_GATE = { x: 13.08, y: GRASS_Y, z: 7.56 };
export const NE_LIVING_CORNER_GATE = { x: 13.08, y: GRASS_Y, z: -0.58 };
export const SW_KITCHEN_CORNER_GATE = { x: -0.58, y: GRASS_Y, z: 5.45 };
export const WEST_LAWN_ENTRY_GATE = { x: -2.85, y: GRASS_Y, z: 4.75 };
export const FRONT_GATE_OUT = { x: 15.58, y: GRASS_Y, z: 1.55 };
export const FRONT_GATE_IN = { x: 14.55, y: GRASS_Y, z: 1.55 };


export const GINGER_SPAWN_POS = { x: -0.85, y: GRASS_Y, z: 6.45 };
export const GINGER_FLEE_POS = { x: -1.85, y: GRASS_Y, z: 6.85 };
export const MIN_OUTDOOR_CHASE_SEC = 5.5;
export const MIN_OUTDOOR_CHASE_GAP_M = 1.55; // Keeps cats/Milo >= 1.5m behind chased birds/squirrels until finale catch!

export type OutdoorSubPhase =
  | 'to_grass'
  | 'bird_chasing'
  | 'bird_pouncing'
  | 'bird_caught'
  | 'bird_fly_away'
  | 'squirrel_chasing'
  | 'squirrel_pouncing'
  | 'squirrel_caught'
  | 'squirrel_escape'
  | 'poo_squatting'
  | 'poo_admiring'
  | 'to_lawn_roll'
  | 'lawn_rolling'
  | 'to_patio_seat'
  | 'patio_hopping_up'
  | 'patio_sitting'
  | 'patio_snoozing'
  | 'patio_hopping_down';

export interface OutdoorActivityRun {
  kind: OutdoorCatActivity;
  door: ExteriorDoorKind;
  subPhase: OutdoorSubPhase;
  targetSpot: { x: number; y: number; z: number };
  stepAsideSpot: { x: number; y: number; z: number };
  timer: number;
  chaseElapsed: number;
  // Bird / Squirrel chase state
  birdPos: { x: number; y: number; z: number };
  birdTarget: { x: number; y: number; z: number };
  birdYaw: number;
  birdHopsLeft: number;
  birdHopProgress: number;
  // West Patio furniture sitting & snoozing state (V2.53)
  patioSeatId?: OutdoorSeatId;
  hopProgress?: number;
  hopFrom?: { x: number; y: number; z: number };
  hopTo?: { x: number; y: number; z: number };
}

export type CatFlapPhase =
  | 'to_flap_in'
  | 'pushing_out'
  | 'outside_activity'
  | 'to_flap_out'
  | 'pushing_in';

export interface CatFlapTrip {
  catId: CatFlapPetId;
  phase: CatFlapPhase;
  preferredActivity?: OutdoorCatActivity;
  preferredSeatId?: OutdoorSeatId;
  outdoorRun: OutdoorActivityRun | null;
  timer: number;
  hardTimeout: number;
  repathRetries?: number;
}

export type GingerIntruderPhase =
  | 'idle'
  | 'waiting_billie_exit'
  | 'approaching_flap'
  | 'entering_flap'
  | 'to_bowls'
  | 'eating_bowls'
  | 'billie_sniffing'
  | 'billie_intercepting'
  | 'telling_off'
  | 'escorting_to_flap'
  | 'exiting_flap'
  | 'fleeing_away';

export interface KitchenRefugeeState {
  spotKind: 'sofa' | 'front_door';
  hideTile: TileCoord;
  arrived: boolean;
  /** Brief scared stop-in-tracks recoil for anyone walking into the Kitchen mid-alert before bolting back! */
  recoilTimer: number;
  walkedInDuringAlert: boolean;
}

export interface StoredItemHome {
  instanceId: string;
  defId: 'milo_blanket' | 'milo_ball' | 'milo_teddy' | 'milo_tug_rope';
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
}

/**
 * Shared mutable state store for all household autonomous & manual activity modules.
 * Owned by HouseholdActivityDirector so mutual exclusion and preemption remain atomic and exact.
 */
export class ActivityState {
  readonly leases: AgentLeaseManager;
  miloItemHomes = new Map<string, StoredItemHome>();

  constructor(leases: AgentLeaseManager = new AgentLeaseManager()) {
    this.leases = leases;
  }

  // 1. Queen Rani Door Service (Front Door & Kitchen Back Door — NEVER uses cat flap & NEVER enters without Kandy!)
  doorPhase: DoorServicePhase = 'idle';
  activeDoor: ExteriorDoorKind = 'front';
  raniPreferredOutdoorActivity?: OutdoorCatActivity;
  raniPreferredOutdoorSeatId?: OutdoorSeatId;
  raniOutdoorRun: OutdoorActivityRun | null = null;
  doorTimer = 0;
  doorReminderTimer = 0;
  doorHardTimeout = 0;
  doorCooldown = 26;
  kandySummonedForOut = false;
  kandySummonedForReturn = false;
  kandyRequestedForReturn = false;
  raniAnnouncedReturnAtDoor = false;
  /** Queued Royal Door-Out call if Queen Rani demands the door while Kandy is mid-toilet routine */
  pendingRaniDoorOut: {
    door?: ExteriorDoorKind;
    activity?: OutdoorCatActivity;
    seatId?: OutdoorSeatId;
  } | null = null;

  // 1b. Independent Cat Flap Trips for Raja, Billie & Milo (NEVER Queen Rani!) + shared garden critter locks
  catFlapTrips = new Map<CatFlapPetId, CatFlapTrip>();
  catFlapAutoCooldown = 28;
  catFlapCloseTimer = 0;
  birdOwnerCatId: string | null = null;
  squirrelOwnerCatId: string | null = null;
  /** Tracks which character (Kandy or pet) currently occupies each West Patio sofa/chair cushion. */
  outdoorSeatOccupancy = new Map<OutdoorSeatId, string>();
  spawnedFlowerSpots: Array<{ x: number; z: number }> = [];
  lawnSpotSeq = 0;

  // 1c. Visiting Ginger Intruder Cat & Billie Police-Halo Escort + Kitchen Panic Refugees!
  gingerIntruderPhase: GingerIntruderPhase = 'idle';
  gingerVisible = false;
  gingerTimer = 0;
  gingerHardTimeout = 0;
  gingerAutoCooldown = 32;
  billieDetectedFromOutsideKitchen = false;
  billiePoliceDutyFinished = false;
  kitchenRefugees = new Map<IntruderWitnessId, KitchenRefugeeState>();
  refugeeHideSpotSeq = 0;
  pendingBilliePraises: Array<{
    delay: number;
    id: IntruderWitnessId;
    wasFleeingKitchen: boolean;
  }> = [];

  // 2. Milo Night/Morning Blanket Routine
  blanketPhase: BlanketRoutinePhase = 'idle';
  blanketHardTimeout = 0;
  carriedBlanketMeta: StoredItemHome | null = null;
  upstairsBlanketDropTile: TileCoord | null = null;

  // 3. Milo Toy/Blanket Guard (Pickup -> Bark -> Drop -> Return Home)
  guardPhase: MiloGuardPhase = 'idle';
  guardThief: CharacterAgent | null = null;
  guardItem: StoredItemHome | null = null;
  guardTimer = 0;
  guardHardTimeout = 0;
  guardAutoCooldown = 34;

  // 4. Cat Surface-Jump Knock-Off & Kandy Tidy-Up
  catPerchTimers = new Map<string, number>();
  tidyCooldown = 10;
  kandyTidyingPropId: string | null = null;
  kandyTidyTimeout = 0;

  // 5. Kandy 10s Smoke Break
  smokePhase: SmokeBreakPhase = 'idle';
  smokeTimer = 0;
  smokeHardTimeout = 0;
  smokeCooldown = 38;

  // 7. Kandy Toilet Routine (50/50 Sit-for-Poo vs. Stand-and-Pee — NEVER interrupted by Rani!)
  toiletPhase: KandyToiletPhase = 'idle';
  toiletMode: KandyToiletMode = 'poo';
  toiletTimer = 0;
  toiletHardTimeout = 0;
  toiletCooldown = 58;
  toiletCommentDone = false;
  toiletSinkWaitBubbleShown = false;

  // 8. Kandy Full Coffee Routine (Kettle -> Kitchen Sink Fill -> Brew -> 5s Sip -> Return Mug!)
  coffeePhase: KandyCoffeePhase = 'idle';
  coffeeLocation: KandyCoffeeLocation = 'kitchen';
  coffeeTimer = 0;
  coffeeHardTimeout = 0;
  coffeeCooldown = 46;
  coffeeMakeCommentDone = false;
  coffeeDrinkCommentDone = false;

  // 9. Milo Cheeky Teddy-Bear Living Room Routine (5s hump unless caught by Kandy with water spray bottle!)
  teddyPhase: MiloTeddyPhase = 'idle';
  teddyHome: StoredItemHome | null = null;
  teddyCenterTile: TileCoord = { floor: 0, x: 16, z: 6 };
  teddyTimer = 0;
  teddyHardTimeout = 0;
  teddyCooldown = 54;
  teddyCaughtByKandy = false;
  teddyKandySprayed = false;
  teddyDisgustedCatTimers = new Map<CatWitnessId, number>();

  // 10. Raja Great Bathroom Toilet-Paper Unravel Prank & Kandy Tidy-Up!
  rajaTpPhase: RajaTPPhase = 'idle';
  rajaTpTimer = 0;
  rajaTpHardTimeout = 0;
  rajaTpCooldown = 66;
  rajaTpMessAmount = 0;
  rajaTpWitnessDone = false;
  rajaTpSecondRipPlayed = false;
  /** Saved Bathroom goal so when Kandy walks into the Bathroom & cleans Raja's TP mess first, he carries right on! */
  rajaTpResumeSlot: ResolvedInteractionSlot | null = null;
  rajaTpResumeTile: TileCoord | null = null;
  rajaTpResumeLabel = '';

  // 11. Raja Red Laser Pointer Frenzy (Kandy pointer + Raja butt-wiggle crouch/pounce + confused Milo + Rani secret swipe!)
  laserPhase: RajaLaserPhase = 'idle';
  laserTimer = 0;
  laserHardTimeout = 0;
  laserCooldown = 56;
  laserStepIdx = 0;
  laserCurrentDot: { x: number; y: number; z: number } = { ...LASER_DOT_SPOTS[0] };
  laserKandyDispatched = false;
  laserRajaDispatched = false;
  laserRaniScoffDone = false;
  laserMiloCommentDone = false;
  laserRaniSwiped = false;

  // 12. Queen Rani's Magic Bathroom Mirror Routine (Mirror reveals glowing Lacy -> Rani pees on mirror -> Bathroom witnesses giggle!)
  raniMirrorPhase: RaniMirrorPhase = 'idle';
  raniMirrorTimer = 0;
  raniMirrorHardTimeout = 0;
  raniMirrorCooldown = 62;
  raniMirrorJumpFrom: { x: number; y: number; z: number } = { x: 0.75, y: FLOOR_HEIGHT, z: 1.25 };
  raniMirrorJumpTo: { x: number; y: number; z: number } = { x: 0.67, y: FLOOR_HEIGHT + 0.875, z: 0.54 };
  raniMirrorJumpProgress = 0;
  raniMirrorGiggledIds = new Set<MirrorGiggleWitnessId>();

  // 13. All-Pets Belly-Up Floor Roll & Affection/Rubs Routine (Rani mocks/ignores others; pets & Kandy oblige in unique styles!)
  bellyPhase: BellyRubPhase = 'idle';
  bellyPetId: AffectionPetId | null = null;
  bellyHelperId: AffectionHelperId | null = null;
  bellyPreferredHelperId: AffectionHelperId | null = null;
  bellyTimer = 0;
  bellyHardTimeout = 0;
  bellyCooldown = 34;
  bellyRaniMocked = false;
  bellyEnjoySpoken = false;

  // 14. Milo's Rainbow Tug Rope Behavior (nearest cat -> ask -> refuse chain -> sulk OR best-of-3 / Rani upside-down drag!)
  tugPhase: MiloTugPhase = 'idle';
  tugHome: StoredItemHome | null = null;
  tugCandidates: TugCatId[] = [];
  tugCandidateIdx = 0;
  tugPartnerId: TugCatId | null = null;
  tugRound = 0;
  tugMiloWins = 0;
  tugCatWins = 0;
  tugRoundWinner: 'milo' | 'cat' | null = null;
  tugAllRefused = false;
  tugTimer = 0;
  tugHardTimeout = 0;
  tugCooldown = 48;
  tugDragProgress = 0;
  tugMiloCenter = { x: 8.15, y: 0, z: 3.15 };
  tugCatCenter = { x: 9.15, y: 0, z: 3.15 };
  tugForcedDecisions: Partial<Record<TugCatId, boolean>> | null = null;
  tugForcedRoundWinners: ReadonlyArray<'milo' | 'cat'> | null = null;

  // 15. Billie's Regular Room & Garden Security Walk Patrol (V2.50)
  billieSecurityPhase: BillieSecurityWalkPhase = 'idle';
  billieSecurityStopIdx = 0;
  billieSecurityGardenIdx = 0;
  billieSecurityIncludeGarden = false;
  billieSecurityTimer = 0;
  billieSecurityHardTimeout = 0;
  billieSecurityCooldown = 68;
  billieSecurityRepathRetries = 0;

  // 16. Living Room 2-Player Retro Arcade Machine (V2.51 — 1P solo or 2P co-op/vs + high-score cheer/moan!)
  arcadePhase: ArcadeGamePhase = 'idle';
  arcadePlayer1: CharacterAgent | null = null;
  arcadePlayer2: CharacterAgent | null = null;
  arcadeOutcome: 'high_score' | 'moan' = 'high_score';
  arcadeTimer = 0;
  arcadeBeepTimer = 0;
  arcadeHardTimeout = 0;
  arcadeCooldown = 64;
  arcadeRepathRetries = 0;

  // 17. White & Oak Bookshelf Resumable Reading (V2.51 — Comic / IT Manual / Sport Book + Coffee Table park/resume!)
  readingPhase: ReadingBookPhase = 'idle';
  readingAgent: CharacterAgent | null = null;
  readingGenre: BookGenre = 'comic_book';
  readingRemainingSec = 0;
  readingPageFlipTimer = 0;
  readingHardTimeout = 0;
  readingCooldown = 72;
  readingRepathRetries = 0;
  readingTableCenter: { x: number; y: number; z: number } | null = null;
  readingTableRot = 0;
  pausedReading: PausedReadingState | null = null;

  // 18. Reusable Meal & Kitchen Engine + Dirty Kitchen Sink Wash-Up (V2.52 — 50/50 Cereal/Cooked Breakfast + Resumable Parking + Sink Stack!)
  mealPhase: MealPhase = 'idle';
  mealKind: MealKind | null = null;
  mealStepIndex = 0;
  mealStepId: string | null = null;
  mealStepTimer = 0;
  mealSfxTimer = 0;
  mealHardTimeout = 0;
  mealRepathRetries = 0;
  breakfastCooldown = 30;
  lunchCooldown = 36;
  dinnerCooldown = 42;
  mealCounterItems: KitchenPropItem[] = [];
  mealHobPan: 'none' | 'empty' | 'cooking' | 'cooked' = 'none';
  mealOvenState: 'none' | 'cooking' = 'none';
  mealTableItems: KitchenPropItem[] = [];
  mealDiningItems: KitchenPropItem[] = [];
  mealCounterPos: { x: number; y: number; z: number } | null = null;
  mealCounterRot = 0;
  mealHobPos: { x: number; y: number; z: number } | null = null;
  mealHobRot = 0;
  mealTablePos: { x: number; y: number; z: number } | null = null;
  mealTableRot = 0;
  mealDiningPos: { x: number; y: number; z: number } | null = null;
  mealDiningRot = 0;
  mealSinkPos: { x: number; y: number; z: number } | null = null;
  mealSinkRot = 0;
  pausedMeal: PausedMealState | null = null;

  dirtySinkItems: DirtySinkItem[] = [];
  sinkWashPhase: SinkWashPhase = 'idle';
  sinkWashTimer = 0;
  sinkWashSfxTimer = 0;
  sinkWashHardTimeout = 0;
  sinkWashCooldown = 8;
  sinkWashRepathRetries = 0;
  sinkPutAwayQueue: Array<'high_cupboard' | 'low_cupboard'> = [];

  // 19. Living Garden Expansion (V2.53 — Kandy Back-Door Garden Smoke + Raja & Milo Outdoor Garden Chase!)
  gardenSmokePhase: KandyGardenSmokePhase = 'idle';
  gardenSmokeSeatId: OutdoorSeatId | null = null;
  gardenSmokeTimer = 0;
  gardenSmokeHardTimeout = 0;
  gardenSmokeCooldown = 62;
  gardenSmokeRepathRetries = 0;
  gardenSmokeWatchedPetSpoken = false;

  gardenChasePhase: OutdoorGardenChasePhase = 'idle';
  gardenChaseTimer = 0;
  gardenChaseHardTimeout = 0;
  gardenChaseCooldown = 58;
  gardenChaseLeaderId: 'raja' | 'milo' = 'raja';
  gardenChaseWaypointIdx = 0;
  gardenChaseTagCooldown = 1.6;
  gardenChaseLeapTimer = 0.7;
  gardenChaseRajaScore = 0;
  gardenChaseMiloScore = 0;
  gardenChaseRajaOut = false;
  gardenChaseMiloOut = false;
  gardenChaseRajaIn = false;
  gardenChaseMiloIn = false;
  gardenChaseFlapReturnOwner: 'raja' | 'milo' | null = null;

  // 20. Kandy Mobile Phone Doom-Scrolling & Meta Quest VR Headset Gameplay (V2.56)
  phoneScrollPhase: PhoneScrollPhase = 'idle';
  phoneScrollMode: 'sit' | 'stroll' = 'sit';
  phoneScrollTopic: PhoneScrollTopic = 'ai_news';
  phoneScrollTimer = 0;
  phoneScrollHardTimeout = 0;
  phoneScrollCooldown = 58;
  phoneScrollChatterTimer = 0;
  phoneScrollWalkTimer = 0;

  vrPhase: VrGameplayPhase = 'idle';
  vrTimer = 0;
  vrHardTimeout = 0;
  vrCooldown = 92;
  vrRepathRetries = 0;
  vrChatterTimer = 0;
  vrWitnessSpoken = false;
  vrPlayTile: TileCoord = { floor: 0, x: 16, z: 6 };

  // 21. Queen Rani Swats Milo, Under-Blanket Cowering & Nearby Household Rescue (V2.57, 8am-10pm!)
  raniSwatPhase: RaniSwatMiloPhase = 'idle';
  raniSwatTimer = 0;
  raniSwatHardTimeout = 0;
  raniSwatCooldown = 78;
  raniSwatRepathRetries = 0;
  raniSwatMiloUnderBlanket = false;
  raniSwatCowerElapsed = 0;
  raniSwatMiloChatterTimer = 0;
  raniSwatRajaActive = false;
  raniSwatRajaArrived = false;
  raniSwatBillieActive = false;
  raniSwatBillieArrived = false;
  raniSwatKandyActive = false;
  raniSwatKandyArrived = false;
  raniSwatRaniRepliedToBillie = false;
  raniSwatRaniReplyTimer = 0;
  raniSwatBlanketInstanceId: string | null = null;

  // V2.58 Cat Feather Stick Toy play state (ONLY Kandy or Milo may hold/wave it!)
  featherWandPhase: FeatherWandPhase = 'idle';
  featherWandCooldown = 36;
  featherWandHolderId: FeatherWandHolderId | null = null;
  featherWandHome: FeatherWandHome | null = null;
  featherWandRemovedFromWorld = false;
  featherWandCandidates: FeatherWandCatId[] = [];
  featherWandCandidateIdx = 0;
  featherWandCatId: FeatherWandCatId | null = null;
  featherWandTimer = 0;
  featherWandElapsed = 0;
  featherWandLastRoundBanter = -1;
  featherWandHardTimeout = 0;
  featherWandPreferredCatId: FeatherWandCatId | null = null;

  // V2.60 Living Room Wall TV Channels, 2P-Ready Sofa Console Gaming & Human Micro-Idle Quirks!
  tvPowerMode: TvScreenMode = 'sports';
  tvWatchPhase: TvWatchPhase = 'idle';
  tvWatchChannel: TvChannelKind = 'sports';
  tvWatchTimer = 0;
  tvWatchHardTimeout = 0;
  tvWatchCooldown = 46;
  tvWatchChatterTimer = 0;
  tvWatchAgent: CharacterAgent | null = null;
  tvWatchPetReacted = false;

  sofaGamingPhase: SofaGamingPhase = 'idle';
  sofaGamingKind: SofaGameKind = 'game_racing';
  sofaGamingTimer = 0;
  sofaGamingHardTimeout = 0;
  sofaGamingCooldown = 62;
  sofaGamingChatterTimer = 0;
  sofaGamingPlayer1: CharacterAgent | null = null;
  sofaGamingPlayer2: CharacterAgent | null = null;
  sofaGamingPetReacted = false;

  humanQuirkPhase: HumanQuirkPhase = 'idle';
  humanQuirkKind: HumanQuirkKind | null = null;
  humanQuirkAgent: CharacterAgent | null = null;
  humanQuirkTimer = 0;
  humanQuirkCooldown = 22;
  humanQuirkSoundPlayed = false;
  featherWandForceRaniAccept: boolean | undefined = undefined;

  // V2.61 Bigger Wardrobe Clothes-Changing & Bedroom 1 Washing Basket State!
  wardrobeChangePhase: WardrobeChangePhase = 'idle';
  wardrobeChangeAgent: CharacterAgent | null = null;
  wardrobeChangePreviousOutfit: HumanOutfitId = 'default_hoodie_jeans';
  wardrobeChangeTargetOutfit: HumanOutfitId | null = null;
  wardrobeChangeSwapped = false;
  wardrobeChangeTimer = 0;
  wardrobeChangeHardTimeout = 0;
  wardrobeChangeCooldown = 96;
  dirtyHamperItems: DirtyLaundryItem[] = [];

  // 26. Bedroom 1 Change Bed Sheets & Queen Rani Fresh-Sheet Inspection Cameo (V2.62)
  bedSheetPhase: BedSheetChangePhase = 'idle';
  bedSheetAgent: CharacterAgent | null = null;
  bedSheetCurrentPalette: BedSheetPaletteId = 'plum';
  bedSheetTargetPalette: BedSheetPaletteId | null = null;
  bedSheetsStripped = false;
  bedSheetTimer = 0;
  bedSheetHardTimeout = 0;
  bedSheetCooldown = 148;
  bedSheetRaniCameoPhase: RaniSheetCameoPhase = 'idle';
  bedSheetRaniCameoTimer = 0;
  bedSheetRaniCameoHardTimeout = 0;

  // 27. Kitchen Washing Machine Full Laundry Loop & Raja/Billie Hypnosis Cameo (V2.62)
  laundryRunPhase: LaundryRunPhase = 'idle';
  laundryRunAgent: CharacterAgent | null = null;
  laundryRunScoopedItems: DirtyLaundryItem[] = [];
  laundryRunTimer = 0;
  laundryRunHardTimeout = 0;
  laundryRunCooldown = 86;
  washerCyclePhase: WasherCyclePhase = 'idle';
  washerDoorOpen = false;
  washerHasClothes = false;
  washerCycleTimer = 0;
  washerCycleTotalSec = 18;
  washerDrumAngle = 0;
  washerCatCameoPhase: CatWasherCameoPhase = 'idle';
  washerCatCameoId: 'raja' | 'billie' | null = null;
  washerCatCameoTimer = 0;
  washerCatCameoHardTimeout = 0;
  washerCatCameoTriggeredThisCycle = false;

  // V2.63 Upstairs Bathroom Sink Hygiene (Wash Face & Brush Teeth) + Over-Bath Shower!
  sinkHygienePhase: BathroomSinkHygienePhase = 'idle';
  sinkHygieneMode: BathroomSinkHygieneMode = 'both';
  sinkHygieneAgent: CharacterAgent | null = null;
  sinkHygieneTimer = 0;
  sinkHygieneHardTimeout = 0;
  sinkHygieneSfxTimer = 0;
  sinkHygieneCooldown = 112;

  showerPhase: ShowerRoutinePhase = 'idle';
  showerAgent: CharacterAgent | null = null;
  showerTimer = 0;
  showerHardTimeout = 0;
  showerSfxTimer = 0;
  showerSingDone = false;
  showerPostGym = false;
  showerPreviousOutfit: HumanOutfitId = 'default_hoodie_jeans';
  showerReturnPos: { x: number; y: number; z: number } | null = null;
  showerCooldown = 165;

  // V2.64 Bedroom 2 Spare Room Home Gym Routine & Pet Pilates Mat Cameo!
  gymPhase: GymRoutinePhase = 'idle';
  gymAgent: CharacterAgent | null = null;
  gymPreviousOutfit: HumanOutfitId = 'default_hoodie_jeans';
  gymTimer = 0;
  gymHardTimeout = 0;
  gymSfxTimer = 0;
  gymShortsSwapped = false;
  gymMatReturnPos: { x: number; y: number; z: number } | null = null;
  gymRackDumbbellsOn = true;
  gymRackKettlebellOn = true;
  gymCooldown = 195;
  gymPetCameoPhase: GymPetCameoPhase = 'idle';
  gymPetCameoId: 'milo' | 'raja' | null = null;
  gymPetCameoTimer = 0;
  gymPetCameoSpoken = false;

  // V2.65 Collect Lacy's Package (SMS -> South Pavement -> Smooth Off-Street Pickup -> 0..3 Stacked Parcels + Billie Security Inspection!)
  lacyParcelPhase: LacyParcelPhase = 'idle';
  lacyParcelAgent: CharacterAgent | null = null;
  lacyParcelTimer = 0;
  lacyParcelHardTimeout = 0;
  lacyParcelWaypointIdx = 0;
  lacyParcelCount = 0;
  lacyParcelDropPos: { x: number; y: number; z: number } | null = null;
  lacyParcelCooldown = 175;
  lacyBillieCameoPhase: LacyBillieCameoPhase = 'idle';
  lacyBillieCameoTimer = 0;
  lacyBillieCameoSpoken = false;

  /** Returns true if `agentId` is currently holding/waving or playing with the Cat Feather Stick Toy. */
  isAgentInFeatherWand(agentId: string): boolean {
    return (
      this.featherWandPhase !== 'idle' &&
      (this.featherWandHolderId === agentId || this.featherWandCatId === agentId)
    );
  }

  /**
   * Returns true if another cat/dog/intruder is currently pushing through the shared Kitchen Back Door
   * microchip cat flap so callers wait politely one at a time without overlapping through the flap!
   */
  isCatFlapBusy(excludePetId?: string): boolean {
    for (const [id, trip] of this.catFlapTrips.entries()) {
      if (id === excludePetId) continue;
      if (trip.phase === 'pushing_out' || trip.phase === 'pushing_in') return true;
    }
    if (
      this.gingerIntruderPhase === 'entering_flap' ||
      this.gingerIntruderPhase === 'exiting_flap'
    ) {
      return true;
    }
    if (
      excludePetId !== 'billie' &&
      (this.billieSecurityPhase === 'pushing_out' || this.billieSecurityPhase === 'pushing_in')
    ) {
      return true;
    }
    if (
      excludePetId !== 'raja' &&
      excludePetId !== 'milo' &&
      (this.gardenChasePhase === 'pushing_out' || this.gardenChasePhase === 'pushing_in')
    ) {
      return true;
    }
    return false;
  }

  /** Per-tick predicate supplied by main.ts/ManualActionQueue so autonomous Tier 4 routines yield to queued Tier 3 player commands. */
  isAgentReservedForManual: (agentId: string) => boolean = () => false;

  /**
   * Applies staggered minimum cooldown grace periods (`baseSec`..`baseSec+7s`) across all
   * autonomous household routines so routines resume organically one by one after a Set Scene
   * finishes or Build Mode exits instead of firing simultaneously on frame 0!
   */
  applyPostSceneGrace(baseSec = 3.5): void {
    const b = Math.max(1.5, baseSec);
    this.tidyCooldown = Math.max(this.tidyCooldown, b);
    this.doorCooldown = Math.max(this.doorCooldown, b + 0.6);
    this.catFlapAutoCooldown = Math.max(this.catFlapAutoCooldown, b + 1.4);
    this.guardAutoCooldown = Math.max(this.guardAutoCooldown, b + 2.2);
    this.smokeCooldown = Math.max(this.smokeCooldown, b + 2.8);
    this.coffeeCooldown = Math.max(this.coffeeCooldown, b + 3.4);
    this.gingerAutoCooldown = Math.max(this.gingerAutoCooldown, b + 4.0);
    this.toiletCooldown = Math.max(this.toiletCooldown, b + 4.6);
    this.teddyCooldown = Math.max(this.teddyCooldown, b + 5.2);
    this.rajaTpCooldown = Math.max(this.rajaTpCooldown, b + 5.8);
    this.laserCooldown = Math.max(this.laserCooldown, b + 6.4);
    this.raniMirrorCooldown = Math.max(this.raniMirrorCooldown, b + 7.0);
    this.bellyCooldown = Math.max(this.bellyCooldown, b + 7.5);
    this.tugCooldown = Math.max(this.tugCooldown, b + 8.1);
    this.billieSecurityCooldown = Math.max(this.billieSecurityCooldown, b + 8.7);
    this.arcadeCooldown = Math.max(this.arcadeCooldown, b + 9.2);
    this.readingCooldown = Math.max(this.readingCooldown, b + 9.8);
    this.breakfastCooldown = Math.max(this.breakfastCooldown, b + 10.4);
    this.lunchCooldown = Math.max(this.lunchCooldown, b + 10.6);
    this.dinnerCooldown = Math.max(this.dinnerCooldown, b + 10.8);
    this.sinkWashCooldown = Math.max(this.sinkWashCooldown, b + 4.0);
    this.gardenSmokeCooldown = Math.max(this.gardenSmokeCooldown, b + 11.0);
    this.gardenChaseCooldown = Math.max(this.gardenChaseCooldown, b + 11.5);
    this.phoneScrollCooldown = Math.max(this.phoneScrollCooldown, b + 12.0);
    this.vrCooldown = Math.max(this.vrCooldown, b + 12.6);
    this.raniSwatCooldown = Math.max(this.raniSwatCooldown, b + 13.0);
    this.featherWandCooldown = Math.max(this.featherWandCooldown, b + 13.5);
    this.tvWatchCooldown = Math.max(this.tvWatchCooldown, b + 14.0);
    this.sofaGamingCooldown = Math.max(this.sofaGamingCooldown, b + 14.5);
    this.humanQuirkCooldown = Math.max(this.humanQuirkCooldown, b + 4.5);
    this.wardrobeChangeCooldown = Math.max(this.wardrobeChangeCooldown, b + 15.0);
    this.bedSheetCooldown = Math.max(this.bedSheetCooldown, b + 15.5);
    this.laundryRunCooldown = Math.max(this.laundryRunCooldown, b + 16.0);
    this.sinkHygieneCooldown = Math.max(this.sinkHygieneCooldown, b + 16.5);
    this.showerCooldown = Math.max(this.showerCooldown, b + 17.0);
    this.gymCooldown = Math.max(this.gymCooldown, b + 17.5);
    this.lacyParcelCooldown = Math.max(this.lacyParcelCooldown, b + 18.0);
  }

  getAutoCooldownSnapshot(): Record<string, number> {
    return {
      tidy: this.tidyCooldown,
      door: this.doorCooldown,
      catFlap: this.catFlapAutoCooldown,
      guard: this.guardAutoCooldown,
      smoke: this.smokeCooldown,
      coffee: this.coffeeCooldown,
      ginger: this.gingerAutoCooldown,
      toilet: this.toiletCooldown,
      teddy: this.teddyCooldown,
      rajaTp: this.rajaTpCooldown,
      laser: this.laserCooldown,
      raniMirror: this.raniMirrorCooldown,
      belly: this.bellyCooldown,
      tug: this.tugCooldown,
      billieSecurityWalk: this.billieSecurityCooldown,
      arcadeGame: this.arcadeCooldown,
      readingBook: this.readingCooldown,
      breakfast: this.breakfastCooldown,
      lunch: this.lunchCooldown,
      dinner: this.dinnerCooldown,
      sinkWashUp: this.sinkWashCooldown,
      gardenSmoke: this.gardenSmokeCooldown,
      gardenChase: this.gardenChaseCooldown,
      phoneDoomScroll: this.phoneScrollCooldown,
      vrGameplay: this.vrCooldown,
      raniSwatMilo: this.raniSwatCooldown,
      featherWand: this.featherWandCooldown,
      tvWatch: this.tvWatchCooldown,
      sofaGaming: this.sofaGamingCooldown,
      humanQuirks: this.humanQuirkCooldown,
      clothesChange: this.wardrobeChangeCooldown,
      bedSheetChange: this.bedSheetCooldown,
      washingMachine: this.laundryRunCooldown,
      bathroomSinkHygiene: this.sinkHygieneCooldown,
      showerRoutine: this.showerCooldown,
      gymRoutine: this.gymCooldown,
      lacyParcel: this.lacyParcelCooldown,
    };
  }

  /** Immediately zeroes all autonomous activity cooldowns (for Test Harness rapid flow checks). */
  zeroAllAutoCooldowns(): void {
    this.tidyCooldown = 0;
    this.doorCooldown = 0;
    this.catFlapAutoCooldown = 0;
    this.guardAutoCooldown = 0;
    this.smokeCooldown = 0;
    this.coffeeCooldown = 0;
    this.gingerAutoCooldown = 0;
    this.toiletCooldown = 0;
    this.teddyCooldown = 0;
    this.rajaTpCooldown = 0;
    this.laserCooldown = 0;
    this.raniMirrorCooldown = 0;
    this.bellyCooldown = 0;
    this.tugCooldown = 0;
    this.billieSecurityCooldown = 0;
    this.arcadeCooldown = 0;
    this.readingCooldown = 0;
    this.breakfastCooldown = 0;
    this.lunchCooldown = 0;
    this.dinnerCooldown = 0;
    this.sinkWashCooldown = 0;
    this.gardenSmokeCooldown = 0;
    this.gardenChaseCooldown = 0;
    this.phoneScrollCooldown = 0;
    this.vrCooldown = 0;
    this.raniSwatCooldown = 0;
    this.featherWandCooldown = 0;
    this.tvWatchCooldown = 0;
    this.sofaGamingCooldown = 0;
    this.humanQuirkCooldown = 0;
    this.wardrobeChangeCooldown = 0;
    this.bedSheetCooldown = 0;
    this.laundryRunCooldown = 0;
    this.sinkHygieneCooldown = 0;
    this.showerCooldown = 0;
    this.gymCooldown = 0;
    this.lacyParcelCooldown = 0;
  }

  /** Live phase snapshot for every household routine (powers Test Harness live monitor). */
  getActivePhasesSnapshot(): Record<string, string> {
    return {
      door: this.doorPhase,
      catFlap:
        this.catFlapTrips.size > 0
          ? [...this.catFlapTrips.entries()].map(([id, t]) => `${id}:${t.phase}`).join(', ')
          : 'idle',
      ginger: this.gingerIntruderPhase,
      blanket: this.blanketPhase,
      guard: this.guardPhase,
      smoke: this.smokePhase,
      toilet: this.toiletPhase === 'idle' ? 'idle' : `${this.toiletPhase}(${this.toiletMode})`,
      coffee: this.coffeePhase,
      teddy: this.teddyPhase,
      rajaTp: this.rajaTpPhase,
      laser: this.laserPhase,
      raniMirror: this.raniMirrorPhase,
      belly: this.bellyPhase === 'idle' ? 'idle' : `${this.bellyPhase}(${this.bellyPetId ?? '?'})`,
      tug: this.tugPhase === 'idle' ? 'idle' : `${this.tugPhase}(r${this.tugRound})`,
      billieSecurityWalk: this.billieSecurityPhase,
      arcadeGame: this.arcadePhase,
      readingBook:
        this.readingPhase !== 'idle'
          ? `${this.readingPhase}(${this.readingGenre})`
          : this.pausedReading
            ? `paused(${this.pausedReading.genre})`
            : 'idle',
      breakfast:
        this.mealPhase !== 'idle'
          ? `${this.mealKind ?? 'meal'}:${this.mealStepId ?? this.mealPhase}`
          : this.pausedMeal
            ? `paused(${this.pausedMeal.mealKind})`
            : 'idle',
      meal:
        this.mealPhase !== 'idle'
          ? `${this.mealKind ?? 'meal'}:${this.mealStepId ?? this.mealPhase}`
          : this.pausedMeal
            ? `paused(${this.pausedMeal.mealKind})`
            : 'idle',
      sinkWashUp:
        this.sinkWashPhase !== 'idle'
          ? `${this.sinkWashPhase}(${this.dirtySinkItems.length})`
          : this.dirtySinkItems.length > 0
            ? `dirty(${this.dirtySinkItems.length})`
            : 'idle',
      gardenSmoke: this.gardenSmokePhase,
      gardenChase: this.gardenChasePhase,
      phoneDoomScroll:
        this.phoneScrollPhase !== 'idle'
          ? `${this.phoneScrollPhase}(${this.phoneScrollMode}:${this.phoneScrollTopic})`
          : 'idle',
      vrGameplay: this.vrPhase,
      raniSwatMilo:
        this.raniSwatPhase !== 'idle'
          ? `${this.raniSwatPhase}(${
              [
                this.raniSwatRajaActive ? 'raja' : '',
                this.raniSwatBillieActive ? 'billie' : '',
                this.raniSwatKandyActive ? 'kandy' : '',
              ]
                .filter(Boolean)
                .join('+') || 'solo'
            })`
          : 'idle',
      featherWand:
        this.featherWandPhase !== 'idle'
          ? `${this.featherWandPhase}(${this.featherWandHolderId ?? '?'}->${this.featherWandCatId ?? '?'})`
          : 'idle',
      tvWatch:
        this.tvWatchPhase !== 'idle'
          ? `${this.tvWatchPhase}(${this.tvWatchChannel})`
          : 'idle',
      sofaGaming:
        this.sofaGamingPhase !== 'idle'
          ? `${this.sofaGamingPhase}(${this.sofaGamingKind}${this.sofaGamingPlayer2 ? ':2P' : ':1P'})`
          : 'idle',
      humanQuirks:
        this.humanQuirkPhase !== 'idle'
          ? `${this.humanQuirkPhase}(${this.humanQuirkKind ?? '?'})`
          : 'idle',
      clothesChange:
        this.wardrobeChangePhase !== 'idle'
          ? `${this.wardrobeChangePhase}(${this.wardrobeChangeTargetOutfit ?? '?'})`
          : this.dirtyHamperItems.length > 0
            ? `hamper(${this.dirtyHamperItems.length})`
            : 'idle',
      bedSheetChange:
        this.bedSheetPhase !== 'idle'
          ? `${this.bedSheetPhase}(${this.bedSheetTargetPalette ?? this.bedSheetCurrentPalette})`
          : this.bedSheetRaniCameoPhase !== 'idle'
            ? `rani_cameo(${this.bedSheetRaniCameoPhase})`
            : `sheet(${this.bedSheetCurrentPalette})`,
      washingMachine:
        this.laundryRunPhase !== 'idle'
          ? `${this.laundryRunPhase}(${this.washerCyclePhase})`
          : this.washerCyclePhase !== 'idle'
            ? `cycle:${this.washerCyclePhase}${this.washerCatCameoPhase !== 'idle' ? `+${this.washerCatCameoId}` : ''}`
            : 'idle',
      bathroomSinkHygiene:
        this.sinkHygienePhase !== 'idle'
          ? `${this.sinkHygienePhase}(${this.sinkHygieneMode})`
          : 'idle',
      showerRoutine:
        this.showerPhase !== 'idle'
          ? `${this.showerPhase}${this.showerPostGym ? '(post_gym)' : ''}`
          : 'idle',
      gymRoutine:
        this.gymPhase !== 'idle'
          ? `${this.gymPhase}${this.gymPetCameoPhase !== 'idle' ? `+${this.gymPetCameoId}` : ''}`
          : 'idle',
      lacyParcel:
        this.lacyParcelPhase !== 'idle'
          ? `${this.lacyParcelPhase}(${this.lacyParcelCount}/3)`
          : this.lacyParcelCount > 0
            ? `stacked(${this.lacyParcelCount}/3)`
            : 'idle',
    };
  }
}

/**
 * Narrow cross-module coordination contract exposed by HouseholdActivityDirector to each
 * domain module (zero circular imports between sibling modules!).
 */
export interface ActivityHost {
  isKandyOwnedByDoorService(): boolean;
  isKandyBusyWithDoor(): boolean;
  triggerRaniDoorService(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredDoor?: ExteriorDoorKind,
    preferredActivity?: OutdoorCatActivity,
    preferredSeatId?: OutdoorSeatId
  ): boolean;
  summonKandyToLetRaniIn(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean;
  finishCatFlapTrip(cat: CharacterAgent, callbacks: ActivityCallbacks): void;
  teardownBlanketRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownMiloGuard(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownMiloTeddyRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownSmokeBreak(agents: ActivityAgents): void;
  teardownKandyCoffee(agents: ActivityAgents, callbacks: ActivityCallbacks): void;
  teardownRajaLaserFrenzy(agents: ActivityAgents, callbacks: ActivityCallbacks): void;
  pauseTpCleanupKeepMess(agents: ActivityAgents, callbacks: ActivityCallbacks): void;
  teardownBellyRoll(agents: ActivityAgents): void;
  teardownMiloTugRope(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownBillieSecurityWalk(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownArcadeGame(
    grid: NavGrid | undefined,
    allAgents: readonly CharacterAgent[] | undefined
  ): void;
  pauseReadingForInterruption(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownReading(
    callbacks: ActivityCallbacks,
    clearPaused: boolean,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  pauseMealForInterruption(
    preferSurface: 'nearest' | 'counter',
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownMeal(
    callbacks: ActivityCallbacks,
    clearPaused: boolean,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownSinkWashUp(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownKandyGardenSmoke(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownOutdoorRajaMiloChase(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks
  ): void;
  teardownPhoneScroll(agents: ActivityAgents): void;
  teardownVrGameplay(agents: ActivityAgents): void;
  teardownRaniSwatMilo(agents: ActivityAgents, grid?: NavGrid): void;
  releaseRaniSwatRescuer(rescuer: 'raja' | 'billie' | 'kandy', agents: ActivityAgents): void;
  teardownFeatherWand(
    agents: ActivityAgents,
    registry?: WorldRegistry,
    callbacks?: ActivityCallbacks,
    grid?: NavGrid
  ): void;
  teardownTvWatch(grid?: NavGrid, allAgents?: readonly CharacterAgent[], vacateSeat?: boolean): void;
  teardownSofaGaming(
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[],
    vacateSeat?: boolean
  ): void;
  teardownHumanQuirk(): void;
  teardownClothesChange(grid?: NavGrid, allAgents?: readonly CharacterAgent[]): void;
  teardownBedSheetChange(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownLaundryRun(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownLaundryCameos(
    agents: ActivityAgents,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownSinkHygiene(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownShowerRoutine(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownGymRoutine(
    agents: ActivityAgents,
    callbacks?: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  teardownLacyParcel(
    agents: ActivityAgents,
    callbacks?: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void;
  triggerShowerRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    opts?: { actor?: CharacterAgent; postGym?: boolean }
  ): boolean;
  triggerClothesChange(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    targetOutfit?: HumanOutfitId,
    actor?: CharacterAgent,
    timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'night'
  ): boolean;
  addDirtyLaundryItem(item: DirtyLaundryItem, callbacks: ActivityCallbacks): void;
}
