import type { SoundEffectId } from '../audio/SoundEngine';
import {
  FLOOR_HEIGHT,
  tileToWorld,
  worldToTile,
  type FloorIndex,
  type TileCoord,
} from '../config/houseLayout';
import type { RotationDeg } from '../config/objectCatalog';
import {
  getMirrorGiggleWitnessMeta,
  INTRUDER_WITNESS_META,
  PET_ROUTINE_META,
  pickBathroomTpWitnessLine,
  pickBilliePraiseLine,
  pickCatDisgustTeddyLine,
  pickIntruderPanicLine,
  pickKandyGentleSprayLine,
  pickKandyTpCleanLine,
  pickMiloApologyLine,
  pickMiloHappyFinishLine,
  pickMirrorGiggleLine,
  pickPetRoutineComment,
  pickRajaLaserChaseLine,
  pickRajaTpInnocentLine,
  pickRajaTpUnravelLine,
  type CatWitnessId,
  type IntruderWitnessId,
  type MirrorGiggleWitnessId,
  type RoutineCommentContext,
  type RoutinePetId,
} from '../dialogue/routineComments';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { CharacterAgent } from './CharacterAgent';
import type { NavGrid } from './NavGrid';
import {
  findNearestUnoccupiedOpenIdleTile,
  findNearestUnoccupiedWalkableTile,
  getSlotOccupant,
} from './Occupancy';
import type { PetBubbleCallback } from './PetBehaviorDirector';
import type { SceneParticipantId } from './SetSceneDirector';
import { THOR_INSCRIPTION_QUOTE } from './scenes/hammerScenes';
import type {
  KnockableSurfaceDefId,
  TabletopPropManager,
} from './TabletopPropManager';
import { getRotatedFootprint, type WorldRegistry } from './WorldRegistry';

export { THOR_INSCRIPTION_QUOTE };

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
export type OutdoorCatActivity = 'chase_bird' | 'chase_squirrel' | 'grass_poo';
type CatFlapPetId = 'raja' | 'billie' | 'milo';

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
}

type DoorServicePhase =
  | 'idle'
  | 'summoning'
  | 'opening_out'
  | 'rani_stepping_out'
  | 'rani_outside'
  | 'closing_after_refusal'
  | 'rani_waiting_return'
  | 'opening_in'
  | 'rani_stepping_in'
  | 'closing_after_in';

type BlanketRoutinePhase =
  | 'idle'
  | 'to_blanket_down'
  | 'carrying_up'
  | 'to_blanket_up'
  | 'carrying_down';

type MiloGuardPhase =
  | 'idle'
  | 'thief_approaching'
  | 'thief_carrying'
  | 'milo_chasing'
  | 'milo_barking'
  | 'thief_startled'
  | 'milo_to_dropped'
  | 'milo_returning';

type SmokeBreakPhase = 'idle' | 'to_cigs' | 'to_seat' | 'smoking';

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

const LASER_DOT_SPOTS: ReadonlyArray<{ x: number; y: number; z: number }> = [
  { x: 7.45, y: 0, z: 2.35 },
  { x: 8.85, y: 0, z: 3.15 },
  { x: 8.2, y: 0.46, z: 4.85 }, // Coffee table top!
  { x: 6.95, y: 0, z: 3.65 },
  { x: 9.55, y: 0, z: 2.15 },
];

const LIVING_ROOM_COFFEE_SEAT_DEFS = new Set(['navy_armchair', 'navy_sofa']);

const MILO_PROTECTED_DEFS = new Set(['milo_blanket', 'milo_ball', 'milo_teddy']);
const SEAT_DEF_IDS = new Set([
  'navy_sofa',
  'navy_armchair',
  'sihoo_office_chair',
  'striped_yellow_chair',
]);

export type ExteriorDoorKind = 'front' | 'back';

interface DoorGeometrySpec {
  kandyTile: TileCoord;
  raniInTile: TileCoord;
  insidePos: { x: number; y: number; z: number };
  thresholdOut: { x: number; y: number; z: number };
  outsideSpot: { x: number; y: number; z: number };
  waitFaceYaw: number;
  label: string;
}

const DOOR_SPECS: Record<ExteriorDoorKind, DoorGeometrySpec> = {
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

const CAT_FLAP_IN_TILE: TileCoord = { floor: 0, x: 7, z: 9 };
const CAT_FLAP_INSIDE_POS = { x: 3.5, y: 0, z: 4.52 };
const CAT_FLAP_OUTSIDE_POS = { x: 3.5, y: 0, z: 5.36 };
const GRASS_Y = -0.11;

// Wide open green grass lawn chase routes (strictly clear of patio slab, bushes & house/fridge walls!)
const LAWN_BIRD_ROUTES: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: 2.45, z: 7.85 },
    { x: 5.15, z: 8.15 },
    { x: 7.85, z: 8.35 },
    { x: 9.85, z: 8.1 },
    { x: 6.45, z: 9.05 },
    { x: 3.15, z: 8.95 },
  ],
  front: [
    { x: 13.75, z: 2.35 },
    { x: 15.65, z: 3.15 },
    { x: 14.95, z: 6.25 },
    { x: 14.35, z: -0.55 },
    { x: 15.75, z: 1.45 },
    { x: 13.85, z: -1.15 },
  ],
};

const LAWN_SQUIRREL_ROUTES: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: 2.55, z: 7.85 },
    { x: 5.55, z: 8.15 },
    { x: 8.35, z: 8.25 },
    { x: 10.1, z: 8.85 },
    { x: 6.75, z: 9.05 },
    { x: 3.25, z: 8.9 },
  ],
  front: [
    { x: 13.85, z: 2.25 },
    { x: 15.65, z: 2.95 },
    { x: 15.1, z: 5.85 },
    { x: 14.35, z: -0.65 },
    { x: 15.75, z: 1.55 },
    { x: 13.9, z: -1.1 },
  ],
};

const LAWN_SQUIRREL_ESCAPE: Record<ExteriorDoorKind, { x: number; z: number }> = {
  back: { x: 1.15, z: 8.05 }, // Darts straight into the SW garden hedge bush!
  front: { x: 13.7, z: 3.85 }, // Darts straight into the East garden hedge bush!
};

// Wide spread of open green lawn spots (strictly clear of L-shaped house, fridge, patio,
// stepping stones & remaining bushes) so yellow blooms, Queen Rani's red roses & Milo's
// striped candy sticks visibly build up into a cheerful meadow across the garden!
const LAWN_POO_SPOTS: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: 2.65, z: 7.65 },
    { x: 3.75, z: 7.75 },
    { x: 4.95, z: 7.95 },
    { x: 6.05, z: 8.05 },
    { x: 7.15, z: 8.2 },
    { x: 8.25, z: 7.95 },
    { x: 9.35, z: 8.25 },
    { x: 10.45, z: 8.0 },
    { x: 2.45, z: 8.75 },
    { x: 3.65, z: 8.85 },
    { x: 4.95, z: 8.85 },
    { x: 6.55, z: 9.0 },
    { x: 8.65, z: 8.95 },
    { x: 0.25, z: 7.55 },
    { x: -0.65, z: 8.0 },
    { x: -0.85, z: 6.45 },
  ],
  front: [
    { x: 13.85, z: 2.25 },
    { x: 14.95, z: 2.45 },
    { x: 15.8, z: 3.1 },
    { x: 15.1, z: 4.45 },
    { x: 14.8, z: 5.55 },
    { x: 15.75, z: 5.2 },
    { x: 14.9, z: 6.85 },
    { x: 13.45, z: 7.85 },
    { x: 13.6, z: -0.35 },
    { x: 14.6, z: -0.65 },
    { x: 15.5, z: -0.15 },
    { x: 13.35, z: -1.25 },
    { x: 14.9, z: -1.4 },
    { x: 15.8, z: 1.55 },
  ],
};

// Padded L-shaped house obstacle rectangles for outdoor lawn navigation so NO pet ever
// walks through the transparent Living Room wall, Photo Fridge-Freezer, or Kitchen walls!
const OUTDOOR_KITCHEN_OBSTACLE = { minX: -0.42, maxX: 5.42, minZ: -0.42, maxZ: 5.2 };
const OUTDOOR_LIVING_OBSTACLE = { minX: 4.62, maxX: 12.7, minZ: -0.42, maxZ: 7.38 };
const SW_LIVING_CORNER_GATE = { x: 4.32, y: GRASS_Y, z: 7.56 };
const SE_LIVING_CORNER_GATE = { x: 13.08, y: GRASS_Y, z: 7.56 };
const NE_LIVING_CORNER_GATE = { x: 13.08, y: GRASS_Y, z: -0.58 };
const SW_KITCHEN_CORNER_GATE = { x: -0.58, y: GRASS_Y, z: 5.45 };

/** Exact Liang-Barsky 2D line-segment vs AABB intersection test. */
function segmentIntersectsRect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rect: { minX: number; maxX: number; minZ: number; maxZ: number }
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-8) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, ax - rect.minX) &&
    clip(dx, rect.maxX - ax) &&
    clip(-dz, az - rect.minZ) &&
    clip(dz, rect.maxZ - az)
  );
}

const GINGER_SPAWN_POS = { x: -0.85, y: GRASS_Y, z: 6.45 };
const GINGER_FLEE_POS = { x: -1.85, y: GRASS_Y, z: 6.85 };
const MIN_OUTDOOR_CHASE_SEC = 5.5;
const MIN_OUTDOOR_CHASE_GAP_M = 1.55; // Keeps cats/Milo >= 1.5m behind chased birds/squirrels until finale catch!

type OutdoorSubPhase =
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
  | 'poo_admiring';

interface OutdoorActivityRun {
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
}

type CatFlapPhase =
  | 'to_flap_in'
  | 'pushing_out'
  | 'outside_activity'
  | 'to_flap_out'
  | 'pushing_in';

interface CatFlapTrip {
  catId: CatFlapPetId;
  phase: CatFlapPhase;
  preferredActivity?: OutdoorCatActivity;
  outdoorRun: OutdoorActivityRun | null;
  timer: number;
  hardTimeout: number;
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

interface StoredItemHome {
  instanceId: string;
  defId: 'milo_blanket' | 'milo_ball' | 'milo_teddy';
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
}

/**
 * Coordinates all rich household routines & object-linked actions cleanly with hard safety timeouts:
 * 1. Queen Rani's "Royal Door Service" (ONLY cross-room shout! Kandy opens Front Door -> clear walk-out or rain/snow paw turn-back!)
 * 2. Milo's Night & Morning Blanket Routine (carries plaid blanket upstairs to Bedroom 1 at night & sleeps under it; returns downstairs in morning!)
 * 3. Milo's Protective Toy/Blanket Guard (Kandy/cats pick up blanket/ball/teddy -> Milo gets upset & barks -> thief drops -> Milo carries back home!)
 * 4. Cat Surface-Jump Knock-Offs (`BAP!` mugs, ashtray & cigarette pack off Kitchen Counter, Coffee Table & Monitor Desk + Kandy tidy-up!)
 * 5. Kandy's 10-second Smoke Break (walks to coffee table cigarettes -> sits on any sofa or chair -> smokes for 10s!)
 * 6. Kandy's Make-a-Brew action & conversation-triggered routines (Rani to plum double bed, Milo sofa retreat!)
 */
export class HouseholdActivityDirector {
  // Home positions for Milo's movable items (restored when Milo retrieves them or brings blanket downstairs)
  private miloItemHomes = new Map<string, StoredItemHome>();

  // 1. Queen Rani Door Service (Front Door & Kitchen Back Door — NEVER uses cat flap & NEVER enters without Kandy!)
  private doorPhase: DoorServicePhase = 'idle';
  private activeDoor: ExteriorDoorKind = 'front';
  private raniPreferredOutdoorActivity?: OutdoorCatActivity;
  private raniOutdoorRun: OutdoorActivityRun | null = null;
  private doorTimer = 0;
  private doorReminderTimer = 0;
  private doorHardTimeout = 0;
  private doorCooldown = 26;
  private kandySummonedForReturn = false;
  /** Queued Royal Door-Out call if Queen Rani demands the door while Kandy is mid-toilet routine */
  private pendingRaniDoorOut: {
    door?: ExteriorDoorKind;
    activity?: OutdoorCatActivity;
  } | null = null;

  // 1b. Independent Cat Flap Trips for Raja, Billie & Milo (NEVER Queen Rani!) + shared garden critter locks
  private catFlapTrips = new Map<CatFlapPetId, CatFlapTrip>();
  private catFlapAutoCooldown = 28;
  private catFlapCloseTimer = 0;
  private birdOwnerCatId: string | null = null;
  private squirrelOwnerCatId: string | null = null;
  private spawnedFlowerSpots: Array<{ x: number; z: number }> = [];
  private lawnSpotSeq = 0;

  // 1c. Visiting Ginger Intruder Cat & Billie Police-Halo Escort + Kitchen Panic Refugees!
  private gingerIntruderPhase: GingerIntruderPhase = 'idle';
  private gingerVisible = false;
  private gingerTimer = 0;
  private gingerHardTimeout = 0;
  private gingerAutoCooldown = 32;
  private billieDetectedFromOutsideKitchen = false;
  private billiePoliceDutyFinished = false;
  private kitchenRefugees = new Map<IntruderWitnessId, KitchenRefugeeState>();
  private refugeeHideSpotSeq = 0;
  private pendingBilliePraises: Array<{
    delay: number;
    id: IntruderWitnessId;
    wasFleeingKitchen: boolean;
  }> = [];

  // 2. Milo Night/Morning Blanket Routine
  private blanketPhase: BlanketRoutinePhase = 'idle';
  private blanketHardTimeout = 0;
  private carriedBlanketMeta: StoredItemHome | null = null;
  private upstairsBlanketDropTile: TileCoord | null = null;

  // 3. Milo Toy/Blanket Guard (Pickup -> Bark -> Drop -> Return Home)
  private guardPhase: MiloGuardPhase = 'idle';
  private guardThief: CharacterAgent | null = null;
  private guardItem: StoredItemHome | null = null;
  private guardTimer = 0;
  private guardHardTimeout = 0;
  private guardAutoCooldown = 34;

  // 4. Cat Surface-Jump Knock-Off & Kandy Tidy-Up
  private catPerchTimers = new Map<string, number>();
  private tidyCooldown = 10;
  private kandyTidyingPropId: string | null = null;
  private kandyTidyTimeout = 0;

  // 5. Kandy 10s Smoke Break
  private smokePhase: SmokeBreakPhase = 'idle';
  private smokeTimer = 0;
  private smokeHardTimeout = 0;
  private smokeCooldown = 38;

  // 6. Kandy Brew Mug Timer (legacy fallback)
  private kandyMugCarryTimer = 0;

  // 7. Kandy Toilet Routine (50/50 Sit-for-Poo vs. Stand-and-Pee — NEVER interrupted by Rani!)
  private toiletPhase: KandyToiletPhase = 'idle';
  private toiletMode: KandyToiletMode = 'poo';
  private toiletTimer = 0;
  private toiletHardTimeout = 0;
  private toiletCooldown = 58;
  private toiletCommentDone = false;

  // 8. Kandy Full Coffee Routine (Kettle -> Kitchen Sink Fill -> Brew -> 5s Sip -> Return Mug!)
  private coffeePhase: KandyCoffeePhase = 'idle';
  private coffeeLocation: KandyCoffeeLocation = 'kitchen';
  private coffeeTimer = 0;
  private coffeeHardTimeout = 0;
  private coffeeCooldown = 46;
  private coffeeMakeCommentDone = false;
  private coffeeDrinkCommentDone = false;

  // 9. Milo Cheeky Teddy-Bear Living Room Routine (5s hump unless caught by Kandy with water spray bottle!)
  private teddyPhase: MiloTeddyPhase = 'idle';
  private teddyHome: StoredItemHome | null = null;
  private teddyCenterTile: TileCoord = { floor: 0, x: 16, z: 6 };
  private teddyTimer = 0;
  private teddyHardTimeout = 0;
  private teddyCooldown = 54;
  private teddyCaughtByKandy = false;
  private teddyKandySprayed = false;
  private teddyDisgustedCatTimers = new Map<CatWitnessId, number>();

  // 10. Raja Great Bathroom Toilet-Paper Unravel Prank & Kandy Tidy-Up!
  private rajaTpPhase: RajaTPPhase = 'idle';
  private rajaTpTimer = 0;
  private rajaTpHardTimeout = 0;
  private rajaTpCooldown = 66;
  private rajaTpMessAmount = 0;
  private rajaTpWitnessDone = false;
  private rajaTpSecondRipPlayed = false;

  // 11. Raja Red Laser Pointer Frenzy (Kandy pointer + Raja butt-wiggle crouch/pounce + confused Milo + Rani secret swipe!)
  private laserPhase: RajaLaserPhase = 'idle';
  private laserTimer = 0;
  private laserHardTimeout = 0;
  private laserCooldown = 56;
  private laserStepIdx = 0;
  private laserCurrentDot: { x: number; y: number; z: number } = { ...LASER_DOT_SPOTS[0] };
  private laserKandyDispatched = false;
  private laserRajaDispatched = false;
  private laserRaniScoffDone = false;
  private laserMiloCommentDone = false;
  private laserRaniSwiped = false;

  // 12. Queen Rani's Magic Bathroom Mirror Routine (Mirror reveals glowing Lacy -> Rani pees on mirror -> Bathroom witnesses giggle!)
  private raniMirrorPhase: RaniMirrorPhase = 'idle';
  private raniMirrorTimer = 0;
  private raniMirrorHardTimeout = 0;
  private raniMirrorCooldown = 62;
  private raniMirrorJumpFrom: { x: number; y: number; z: number } = { x: 0.75, y: FLOOR_HEIGHT, z: 1.25 };
  private raniMirrorJumpTo: { x: number; y: number; z: number } = { x: 0.67, y: FLOOR_HEIGHT + 0.875, z: 0.54 };
  private raniMirrorJumpProgress = 0;
  private raniMirrorGiggledIds = new Set<MirrorGiggleWitnessId>();

  get isDoorServiceActive(): boolean {
    return this.doorPhase !== 'idle';
  }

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
  }

  /** Returns a read-only snapshot of autonomous routine cooldowns (used by tests & diagnostics). */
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
    };
  }

  get isRajaTpPrankActive(): boolean {
    return this.rajaTpPhase !== 'idle';
  }

  get rajaToiletPaperPhase(): RajaTPPhase {
    return this.rajaTpPhase;
  }

  get bathroomTpMessAmount(): number {
    return this.rajaTpMessAmount;
  }

  get isRajaLaserFrenzyActive(): boolean {
    return this.laserPhase !== 'idle';
  }

  get rajaLaserPhase(): RajaLaserPhase {
    return this.laserPhase;
  }

  get didRaniSecretlySwipeLaser(): boolean {
    return this.laserRaniSwiped;
  }

  get isRaniMagicMirrorActive(): boolean {
    return this.raniMirrorPhase !== 'idle';
  }

  get raniMagicMirrorPhase(): RaniMirrorPhase {
    return this.raniMirrorPhase;
  }

  get raniMirrorWitnessGiggleIds(): MirrorGiggleWitnessId[] {
    return [...this.raniMirrorGiggledIds];
  }

  get isMiloTeddyRoutineActive(): boolean {
    return this.teddyPhase !== 'idle';
  }

  get miloTeddyPhase(): MiloTeddyPhase {
    return this.teddyPhase;
  }

  get wasMiloTeddyCaughtByKandy(): boolean {
    return this.teddyCaughtByKandy;
  }

  get isKandyOnToilet(): boolean {
    return this.toiletPhase !== 'idle';
  }

  get kandyToiletPhase(): KandyToiletPhase {
    return this.toiletPhase;
  }

  get kandyToiletMode(): KandyToiletMode {
    return this.toiletMode;
  }

  get isKandyMakingCoffee(): boolean {
    return this.coffeePhase !== 'idle';
  }

  get kandyCoffeePhase(): KandyCoffeePhase {
    return this.coffeePhase;
  }

  get kandyCoffeeLocation(): KandyCoffeeLocation {
    return this.coffeeLocation;
  }

  get activeRaniDoor(): ExteriorDoorKind {
    return this.activeDoor;
  }

  get isRaniWaitingOutside(): boolean {
    return this.doorPhase === 'rani_waiting_return' || this.doorPhase === 'rani_outside';
  }

  isCatUsingCatFlap(petId: string): boolean {
    return this.catFlapTrips.has(petId as CatFlapPetId);
  }

  get isGingerIntruderActive(): boolean {
    return this.gingerIntruderPhase !== 'idle';
  }

  get isGingerVisible(): boolean {
    return this.gingerVisible;
  }

  get gingerPhase(): GingerIntruderPhase {
    return this.gingerIntruderPhase;
  }

  get didBillieSmellIntruderFromOtherRoom(): boolean {
    return this.billieDetectedFromOutsideKitchen;
  }

  get fleeingKitchenResidentIds(): IntruderWitnessId[] {
    return [...this.kitchenRefugees.keys()];
  }

  getKitchenRefugeeState(id: IntruderWitnessId): KitchenRefugeeState | undefined {
    return this.kitchenRefugees.get(id);
  }

  get isMiloBlanketRoutineActive(): boolean {
    return this.blanketPhase !== 'idle';
  }

  get isMiloGuardActive(): boolean {
    return this.guardPhase !== 'idle';
  }

  get isKandySmoking(): boolean {
    return this.smokePhase === 'smoking';
  }

  get smokeBreakPhase(): SmokeBreakPhase {
    return this.smokePhase;
  }

  get doorServicePhase(): DoorServicePhase {
    return this.doorPhase;
  }

  get miloGuardPhase(): MiloGuardPhase {
    return this.guardPhase;
  }

  /**
   * Captures the starting/home positions for Milo's movable items from WorldRegistry.
   * Call once on startup and after Reset Layout / manual Build Mode edits.
   */
  syncHomePositions(registry: WorldRegistry): void {
    for (const obj of registry.getAll()) {
      if (MILO_PROTECTED_DEFS.has(obj.def.defId)) {
        // Only record Living Room / Floor 0 starting spot for the blanket if not already upstairs at night
        const existing = this.miloItemHomes.get(obj.instanceId);
        if (obj.def.defId === 'milo_blanket' && obj.floor === 1 && existing) {
          continue;
        }
        this.miloItemHomes.set(obj.instanceId, {
          instanceId: obj.instanceId,
          defId: obj.def.defId as StoredItemHome['defId'],
          floor: obj.floor,
          x: obj.x,
          z: obj.z,
          rotation: obj.rotation,
        });
      }
    }
  }

  getHomePosition(instanceId: string): StoredItemHome | undefined {
    return this.miloItemHomes.get(instanceId);
  }

  cancelAll(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    this.teardownDoorService(agents, callbacks, grid);
    this.teardownCatFlapTrips(agents, callbacks);
    this.teardownGingerIntruder(agents, callbacks, true);
    this.teardownBlanketRoutine(agents, registry, callbacks, grid);
    this.teardownMiloGuard(agents, registry, callbacks, grid);
    this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
    this.teardownRajaToiletPaper(agents, callbacks);
    this.teardownRajaLaserFrenzy(agents, callbacks);
    this.teardownRaniMagicMirror(agents, registry, callbacks, grid);
    this.teardownSmokeBreak(agents);
    this.teardownKandyToilet(agents, callbacks, registry, grid);
    this.teardownKandyCoffee(agents, callbacks);
    this.pendingRaniDoorOut = null;
    this.pendingBilliePraises = [];
    this.kandyTidyingPropId = null;
    this.kandyTidyTimeout = 0;
  }

  /** Returns true when Royal Door Service currently owns Kandy's script override. */
  private isKandyOwnedByDoorService(): boolean {
    return (
      this.doorPhase === 'summoning' ||
      this.doorPhase === 'opening_out' ||
      this.doorPhase === 'rani_stepping_out' ||
      this.doorPhase === 'closing_after_refusal' ||
      this.doorPhase === 'opening_in' ||
      this.doorPhase === 'rani_stepping_in' ||
      this.doorPhase === 'closing_after_in' ||
      ((this.doorPhase === 'rani_outside' || this.doorPhase === 'rani_waiting_return') &&
        this.kandySummonedForReturn)
    );
  }

  /**
   * Returns a human-friendly reason string when a character is in an uninterruptible routine
   * (toilet, active intruder alert / hiding, outdoor door or cat-flap trip) so manual clicks
   * cannot corrupt their position or lock them mid-routine.
   */
  getUninterruptibleRoutineReason(agentId: SceneParticipantId): string | null {
    if (agentId === 'kandy' && this.toiletPhase !== 'idle') {
      return '🚽 Kandy is in the middle of his bathroom routine!';
    }
    if (agentId !== 'billie' && this.kitchenRefugees.has(agentId)) {
      return '🙀 Too spooked by the Ginger Intruder right now!';
    }
    if (agentId === 'billie' && this.gingerIntruderPhase !== 'idle' && !this.billiePoliceDutyFinished) {
      return '🚨 Officer Billie is on active Intruder Patrol!';
    }
    if (agentId === 'rani' && this.doorPhase !== 'idle') {
      return '👑 Queen Rani is busy with Royal Door Service!';
    }
    if (agentId === 'kandy' && this.isKandyOwnedByDoorService()) {
      return '👑 Kandy is opening the door for Queen Rani!';
    }
    if (
      (agentId === 'raja' || agentId === 'billie' || agentId === 'milo') &&
      this.catFlapTrips.has(agentId)
    ) {
      return '🚪 Currently outside through the Back Door cat flap!';
    }
    return null;
  }

  /**
   * Cleanly tears down only the interruptible routines currently involving `agentId`
   * before dispatching a manual player click command.
   */
  cancelInterruptibleRoutinesForAgent(
    agentId: SceneParticipantId,
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    if (agentId === 'kandy') {
      if (this.smokePhase !== 'idle') this.teardownSmokeBreak(agents);
      if (this.coffeePhase !== 'idle') this.teardownKandyCoffee(agents, callbacks);
      if (this.kandyTidyingPropId) {
        this.kandyTidyingPropId = null;
        this.kandyTidyTimeout = 0;
      }
      if (this.rajaTpPhase === 'kandy_to_mess' || this.rajaTpPhase === 'kandy_cleaning') {
        this.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (this.laserPhase !== 'idle') this.teardownRajaLaserFrenzy(agents, callbacks);
      if (this.teddyPhase === 'caught_spray') {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
      if (this.guardPhase !== 'idle' && this.guardThief?.id === 'kandy') {
        this.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'rani') {
      if (this.raniMirrorPhase !== 'idle') {
        this.teardownRaniMagicMirror(agents, registry, callbacks, grid);
      }
      if (this.laserPhase === 'rani_tease') {
        agents.rani.catAction = 'none';
      }
      if (this.guardPhase !== 'idle' && this.guardThief?.id === 'rani') {
        this.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'raja') {
      if (
        this.rajaTpPhase === 'to_roll' ||
        this.rajaTpPhase === 'unraveling' ||
        this.rajaTpPhase === 'pouncing_pile'
      ) {
        this.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (this.laserPhase !== 'idle') this.teardownRajaLaserFrenzy(agents, callbacks);
      if (this.guardPhase !== 'idle' && this.guardThief?.id === 'raja') {
        this.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'billie') {
      if (this.guardPhase !== 'idle' && this.guardThief?.id === 'billie') {
        this.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    } else if (agentId === 'milo') {
      if (this.blanketPhase !== 'idle') {
        this.teardownBlanketRoutine(agents, registry, callbacks, grid);
      }
      if (this.teddyPhase !== 'idle') {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
      if (this.guardPhase !== 'idle') {
        this.teardownMiloGuard(agents, registry, callbacks, grid);
      }
    }
  }

  /**
   * Cleanly finishes/cancels only the household routines that conflict with a Set Scene's participants!
   * - Full-cast Hammer scenes tidy up everyone cleanly (smoke break, carried toys/blanket, outdoor trips, intruder).
   * - Future subset-cast Guest Vignettes (e.g. Kandy + guest) only tidy Kandy's conflicting actions so
   *   non-participating pets can keep living their own lives undisturbed!
   */
  tidyForSetScene(
    participants: readonly SceneParticipantId[],
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const involved = new Set<SceneParticipantId>(participants);

    if (involved.has('kandy')) {
      this.teardownSmokeBreak(agents);
      this.teardownKandyToilet(agents, callbacks, registry, grid);
      this.teardownKandyCoffee(agents, callbacks);
      this.pendingRaniDoorOut = null;
      this.kandyTidyingPropId = null;
      this.kandyTidyTimeout = 0;
      this.kandyMugCarryTimer = 0;
      if (agents.kandy.carriedItem === 'coffee_mug' || agents.kandy.carriedItem === 'kettle') {
        agents.kandy.carriedItem = 'none';
      }
      agents.kandy.speedMultiplier = 1.0;
    }

    if (involved.has('rani') || involved.has('kandy')) {
      if (this.doorPhase !== 'idle') {
        this.teardownDoorService(agents, callbacks, grid);
      }
    }

    if (involved.has('raja') && this.catFlapTrips.has('raja')) {
      this.finishCatFlapTrip(agents.raja, callbacks);
    }
    if ((involved.has('raja') || involved.has('kandy')) && this.rajaTpPhase !== 'idle') {
      this.teardownRajaToiletPaper(agents, callbacks);
    }
    if ((involved.has('raja') || involved.has('kandy') || involved.has('rani')) && this.laserPhase !== 'idle') {
      this.teardownRajaLaserFrenzy(agents, callbacks);
    }
    if (involved.has('rani') && this.raniMirrorPhase !== 'idle') {
      this.teardownRaniMagicMirror(agents, registry, callbacks, grid);
    }
    if (involved.has('billie') && this.catFlapTrips.has('billie')) {
      this.finishCatFlapTrip(agents.billie, callbacks);
    }
    if (involved.has('milo') && this.catFlapTrips.has('milo')) {
      this.finishCatFlapTrip(agents.milo, callbacks);
    }

    // Never leave the Ginger Intruder, fleeing Kitchen refugees, or delayed praise bubbles active during a Set Scene!
    const involvesRefugee = [...this.kitchenRefugees.keys()].some((id) => involved.has(id));
    if (involved.has('billie') || involvesRefugee || participants.length >= 4) {
      if (this.gingerIntruderPhase !== 'idle' || this.kitchenRefugees.size > 0) {
        this.teardownGingerIntruder(agents, callbacks, true);
      }
      this.pendingBilliePraises = [];
    } else if (this.pendingBilliePraises.length > 0) {
      this.pendingBilliePraises = this.pendingBilliePraises.filter((p) => !involved.has(p.id));
    }

    if (involved.has('milo')) {
      if (this.blanketPhase !== 'idle') {
        this.teardownBlanketRoutine(agents, registry, callbacks, grid);
      }
      if (this.teddyPhase !== 'idle') {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
    } else if (involved.has('kandy') && this.teddyPhase === 'caught_spray') {
      this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
    }

    if (
      this.guardPhase !== 'idle' &&
      (involved.has('milo') ||
        (this.guardThief && involved.has(this.guardThief.id as SceneParticipantId)))
    ) {
      this.teardownMiloGuard(agents, registry, callbacks, grid);
    }
  }

  /**
   * Triggers Queen Rani's cross-room "Let Me Out!" Royal Door Service at EITHER the Front Door
   * or Kitchen Back Door (Rani is FAR too proud to ever use the cat flap — she demands Kandy open
   * the door to go out AND waits outside until Kandy physically opens it to let her back in!).
   */
  triggerRaniDoorService(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredDoor?: ExteriorDoorKind,
    preferredOutdoorActivity?: OutdoorCatActivity
  ): boolean {
    if (this.doorPhase !== 'idle') return false;
    const { kandy, rani } = agents;

    // STRICT RULE: Queen Rani NEVER interrupts Kandy mid-toilet routine!
    // Queue her door call so Kandy sprints downstairs to open the door right after washing his hands!
    if (this.toiletPhase !== 'idle') {
      if (!rani.onStairs && !rani.inScriptOverride && !rani.isOutdoors) {
        this.pendingRaniDoorOut = {
          door: preferredDoor,
          activity: preferredOutdoorActivity,
        };
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Butler!! Hurry up in the loo — Royalty requires the door! 👑',
          3.4
        );
        callbacks.playSound?.('meow_rani');
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Give me a minute, Your Majesty — finishing up in the bathroom!',
          3.0
        );
      }
      return false;
    }

    if (rani.onStairs || kandy.onStairs || rani.inScriptOverride || kandy.inScriptOverride) {
      return false;
    }

    const door: ExteriorDoorKind =
      preferredDoor ??
      (rani.currentRoom === 'kitchen' ? 'back' : Math.random() < 0.5 ? 'back' : 'front');
    const spec = DOOR_SPECS[door];
    const kandyStartsUpstairs = kandy.floor === 1;

    if (rani.getActiveSlot()) rani.vacateActiveSlot(grid, allAgents);
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const raniOk = rani.walkToTile(
      grid,
      spec.raniInTile,
      door === 'back' ? 'Refusing cat flap — demanding back door! 👑' : 'Demanding front door service! 👑',
      allAgents
    );
    const kandyOk = kandy.walkToTile(
      grid,
      spec.kandyTile,
      kandyStartsUpstairs
        ? `Running downstairs for Queen Rani! 🏃👑`
        : `Answering Queen Rani at the ${spec.label}`,
      allAgents
    );
    if (!raniOk || !kandyOk) return false;

    this.activeDoor = door;
    this.raniPreferredOutdoorActivity = preferredOutdoorActivity;
    this.raniOutdoorRun = null;
    this.doorPhase = 'summoning';
    this.doorHardTimeout = 36;
    this.doorReminderTimer = 7.0;
    rani.inScriptOverride = true;
    kandy.inScriptOverride = true;
    kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;

    callbacks.showBubble(
      'rani',
      '👑 Queen Rani',
      '#9d174d',
      door === 'back'
        ? 'A cat flap?! I am Royalty! Kandy, open the back door! 👑'
        : 'Butler! Front door, if you please! 👑',
      3.4
    );
    callbacks.playSound?.('meow_rani');
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      kandyStartsUpstairs
        ? `Coming, Your Majesty — running downstairs to the ${spec.label}! 🏃`
        : door === 'back'
          ? 'Too grand for the cat flap, eh? Coming to open the back door!'
          : 'Right away, Your Majesty! Coming!',
      3.2
    );
    return true;
  }

  /**
   * Sends Kandy to open whichever door Queen Rani is currently waiting outside (Front or Back!).
   * Works even when Autonomy is OFF so the user can manually let Rani back inside anytime!
   * Strictly NEVER interrupts Kandy mid-toilet routine — he finishes & washes hands first, then runs down!
   */
  summonKandyToLetRaniIn(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (this.doorPhase !== 'rani_outside' && this.doorPhase !== 'rani_waiting_return') {
      return false;
    }
    const { kandy, rani } = agents;

    // STRICT RULE: Never interrupt Kandy while on the toilet — he will run downstairs as soon as he finishes!
    if (this.toiletPhase !== 'idle') {
      if (this.doorPhase === 'rani_outside') {
        this.releaseOutdoorCrittersFor('rani', callbacks);
        this.raniOutdoorRun = null;
        this.doorPhase = 'rani_waiting_return';
        this.doorReminderTimer = 8.0;
        rani.state = 'walking';
        rani.statusLabel = `Waiting for Kandy at ${DOOR_SPECS[this.activeDoor].label}! 👑`;
      }
      callbacks.showBubble(
        'rani',
        '👑 Queen Rani',
        '#9d174d',
        'Hurry up in the loo, Kandy — Royalty is STILL waiting outside! 👑',
        3.4
      );
      callbacks.playSound?.('meow_rani');
      return false;
    }

    if (kandy.onStairs) return false;

    // If Rani was still wandering outside, bring her immediately to the outside threshold
    if (this.doorPhase === 'rani_outside') {
      this.releaseOutdoorCrittersFor('rani', callbacks);
      this.raniOutdoorRun = null;
      this.doorPhase = 'rani_waiting_return';
      this.doorReminderTimer = 8.0;
      rani.state = 'walking';
      rani.statusLabel = `Waiting for Kandy at ${DOOR_SPECS[this.activeDoor].label}! 👑`;
    }

    if (this.smokePhase !== 'idle') this.teardownSmokeBreak(agents);
    if (this.coffeePhase !== 'idle') this.teardownKandyCoffee(agents, callbacks);
    if (kandy.inScriptOverride && !this.kandySummonedForReturn) return false;
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const kandyStartsUpstairs = kandy.floor === 1;
    const spec = DOOR_SPECS[this.activeDoor];
    const ok = kandy.walkToTile(
      grid,
      spec.kandyTile,
      kandyStartsUpstairs
        ? `Running downstairs for Queen Rani! 🏃👑`
        : `Opening ${spec.label} for Queen Rani`,
      allAgents
    );
    if (!ok) return false;

    kandy.inScriptOverride = true;
    kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;
    this.kandySummonedForReturn = true;
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      kandyStartsUpstairs
        ? `Running downstairs to open the ${spec.label}, Your Majesty! 🏃`
        : `Coming to open the ${spec.label}, Your Majesty!`,
      2.6
    );
    return true;
  }

  /**
   * Allows Raja, Billie, OR Milo (all small pets EXCEPT Queen Rani!) to freely push through
   * the Kitchen Back Door microchip cat flap onto the Back Patio and push back in whenever they like!
   * Strictly refuses Queen Rani (she is too proud for a cat flap and demands Kandy open the Back Door).
   */
  triggerCatFlapTrip(
    pet: CharacterAgent,
    grid: NavGrid,
    _agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredActivity?: OutdoorCatActivity
  ): boolean {
    if (pet.id !== 'raja' && pet.id !== 'billie' && pet.id !== 'milo') {
      return false;
    }
    const petId = pet.id as CatFlapPetId;
    const isMilo = petId === 'milo';
    const existing = this.catFlapTrips.get(petId);
    if (existing) {
      // If pet is already outside on the grass and user clicks Back Door, call them back in through flap!
      if (existing.phase === 'outside_activity') {
        this.releaseOutdoorCrittersFor(pet.id, callbacks);
        existing.outdoorRun = null;
        existing.phase = 'to_flap_out';
        existing.timer = 0;
        pet.state = 'walking';
        pet.statusLabel = isMilo
          ? 'Scampering back through cat flap! 🎀'
          : 'Heading back through cat flap! 👼';
        return true;
      }
      return false;
    }

    if (pet.onStairs || pet.inScriptOverride || pet.isOutdoors) return false;
    if (pet.getActiveSlot()) pet.vacateActiveSlot(grid, allAgents);

    const approach =
      findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, pet.id, 2) ??
      CAT_FLAP_IN_TILE;
    if (
      !pet.walkToTile(
        grid,
        approach,
        isMilo ? 'Scampering for the cat flap! 🎀' : 'Heading for the cat flap! 👼',
        allAgents
      )
    ) {
      return false;
    }

    pet.inScriptOverride = true;
    this.catFlapTrips.set(petId, {
      catId: petId,
      phase: 'to_flap_in',
      preferredActivity,
      outdoorRun: null,
      timer: 0,
      hardTimeout: 32,
    });
    const color = petId === 'raja' ? '#ca8a04' : petId === 'milo' ? '#0d9488' : '#334155';
    const icon = isMilo ? '🎀' : '👼';
    callbacks.showBubble(
      petId,
      `${icon} ${pet.displayName}`,
      color,
      petId === 'raja'
        ? 'Zooming out through the cat flap! 👼'
        : isMilo
          ? 'YIP!! Squeezing out through the cat flap to the grass!! 🎀'
          : 'Popping out through the cat flap for fresh air. 👼',
      2.6
    );
    callbacks.playSound?.(
      petId === 'raja' ? 'meow_raja' : isMilo ? 'bark_milo' : 'meow_billie'
    );
    return true;
  }

  /**
   * Spawns the cheeky neighbourhood Ginger Intruder Cat outside the Back Door cat flap!
   * STRICT RULE: Billie is NEVER in the Kitchen when Ginger enters — if Billie happens to be in the Kitchen
   * on a manual trigger, Billie casually steps into the Living Room first while Ginger waits outside!
   * Once Ginger sneaks in, any other resident in the Kitchen (Kandy, Rani, Raja, Milo) flees shouting
   * into the Living Room to hide & quiver behind the sofa or by the Front Door while Billie engages
   * fast-spinning glowing Red & Blue Police Halo + Police Siren, sprints to confront & eject Ginger,
   * then reverts to normal while everyone downstairs thanks & praises him!
   */
  triggerGingerIntruder(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (this.gingerIntruderPhase !== 'idle') return false;
    const { ginger, billie } = agents;
    if (!ginger) return false;
    if (billie.isOutdoors || billie.onStairs || billie.inScriptOverride) return false;

    const catBowls = registry
      .getAll()
      .find((o) => o.def.defId === 'pet_bowls' && o.floor === 0);
    if (!catBowls) return false;

    ginger.floor = 0;
    ginger.isOutdoors = true;
    ginger.position = { ...GINGER_SPAWN_POS };
    ginger.yaw = Math.atan2(
      CAT_FLAP_OUTSIDE_POS.x - GINGER_SPAWN_POS.x,
      CAT_FLAP_OUTSIDE_POS.z - GINGER_SPAWN_POS.z
    );
    ginger.stopWalking(false);
    ginger.state = 'walking';
    ginger.inScriptOverride = true;
    ginger.isStartled = false;

    this.gingerVisible = true;
    this.gingerTimer = 0;
    this.billieDetectedFromOutsideKitchen = false;
    this.billiePoliceDutyFinished = false;
    this.kitchenRefugees.clear();

    // STRICT GUARANTEE: Billie is NEVER in the Kitchen when Ginger enters!
    // If Billie is currently in the Kitchen (e.g. manual Back Door trigger), let Billie casually stroll
    // out into the Living Room first while Ginger peeks from the garden before sneaking in!
    const billieInKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
    if (billieInKitchen) {
      if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);
      const exitTile =
        findNearestUnoccupiedWalkableTile(
          grid,
          { floor: 0, x: 13, z: 5 },
          allAgents,
          billie.id,
          3
        ) ?? { floor: 0 as const, x: 13, z: 5 };
      if (!billie.walkToTile(grid, exitTile, 'Strolling into the Living Room', allAgents)) {
        this.gingerVisible = false;
        ginger.clearScriptOverride();
        return false;
      }
      billie.inScriptOverride = true;
      ginger.state = 'idle';
      ginger.statusLabel = 'Waiting for Billie to leave Kitchen... 🐱';
      this.gingerIntruderPhase = 'waiting_billie_exit';
      this.gingerHardTimeout = 52;
      callbacks.showBubble(
        'ginger',
        '🐱 Ginger Intruder',
        '#ea580c',
        'Psst... waiting till that grey guard cat leaves the kitchen... 🐱',
        2.8
      );
      callbacks.playSound?.('meow_ginger');
      return true;
    }

    ginger.statusLabel = 'Sneaking toward the cat flap... 🐱';
    this.gingerIntruderPhase = 'approaching_flap';
    this.gingerHardTimeout = 48;

    callbacks.showBubble(
      'ginger',
      '🐱 Ginger Intruder',
      '#ea580c',
      'Ooh, smell those fancy cat biscuits through the cat flap... 🐱',
      3.0
    );
    callbacks.playSound?.('meow_ginger');
    return true;
  }

  /**
   * Triggers Kandy walking to the coffee table cigarette packet, then sitting down on
   * any available sofa or chair to smoke for 10 seconds!
   */
  triggerKandySmokeBreak(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (this.smokePhase !== 'idle') return false;
    const { kandy } = agents;
    if (kandy.onStairs || kandy.inScriptOverride) return false;
    if (!props.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes')) return false;

    const coffeeTable = registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table');
    if (!coffeeTable) return false;
    const slots = registry.resolveSlots(coffeeTable, 'human');
    const smokeSlot = slots.find((s) => s.slotId === 'grab_smoke') ?? slots[0];
    if (!smokeSlot) return false;

    if (!kandy.walkToTile(grid, smokeSlot.approachTile, 'Grabbing cigarettes from table', allAgents)) {
      return false;
    }

    this.smokePhase = 'to_cigs';
    this.smokeHardTimeout = 24;
    kandy.inScriptOverride = true;
    callbacks.showBubble('kandy', '👓 Kandy', '#d97706', 'Fancy a quick smoke break.', 2.6);
    return true;
  }

  /**
   * Triggers Kandy's full Bathroom Toilet Routine (50/50 Sit-for-Poo vs. Stand-and-Pee):
   * - Poo: trousers down (modest bare legs) -> sit -> wipe with right-hand toilet paper -> stand & trousers up -> flush -> wash hands at sink -> tap off!
   * - Pee: stand facing bowl -> 3s golden pee stream -> flush -> wash hands at sink -> tap off!
   * NEVER interrupted by Queen Rani — Kandy finishes the entire loo + hand-wash routine first!
   */
  triggerKandyToilet(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    mode: 'random' | KandyToiletMode = 'random'
  ): boolean {
    if (this.toiletPhase !== 'idle') return false;
    const { kandy } = agents;
    // If Kandy was already walking upstairs to clean Raja's TP mess, seamlessly upgrade into clean-then-toilet!
    if (this.rajaTpPhase === 'kandy_to_mess' && !kandy.onStairs) {
      this.pauseTpCleanupKeepMess(agents, callbacks);
    }
    if (kandy.onStairs || kandy.inScriptOverride || kandy.isOutdoors) return false;

    const toilet = registry.getAll().find((o) => o.def.defId === 'toilet');
    if (!toilet) return false;
    const looSlot =
      registry.resolveSlots(toilet, 'human').find((s) => s.slotId === 'use_loo') ??
      registry.resolveSlots(toilet, 'human')[0];
    if (!looSlot) return false;

    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
    const approach =
      findNearestUnoccupiedWalkableTile(grid, looSlot.approachTile, allAgents, kandy.id, 2) ??
      looSlot.approachTile;
    if (!kandy.walkToTile(grid, approach, 'Heading upstairs to the bathroom 🚽', allAgents)) {
      return false;
    }

    this.toiletMode = mode === 'random' ? (Math.random() < 0.5 ? 'poo' : 'pee') : mode;
    this.toiletPhase = 'to_toilet';
    this.toiletTimer = 0;
    this.toiletHardTimeout = 48;
    this.toiletCommentDone = false;
    kandy.inScriptOverride = true;
    kandy.speedMultiplier = 1.0;

    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      'Right, quick trip to the bathroom.',
      2.4
    );
    return true;
  }

  /**
   * Triggers Kandy's full Kitchen Coffee Routine:
   * 1. Walk to kettle on kitchen counter & pick it up
   * 2. Carry kettle to kitchen sink & fill from running tap (visible water stream + SFX)
   * 3. Carry kettle back to counter, boil/brew & pick up steaming coffee mug
   * 4. Either stand in Kitchen OR sit in Armchair/Sofa for a 5-second slow-sip coffee break
   * 5. Return mug to kitchen counter to finish!
   */
  triggerKandyCoffeeRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredLocation?: KandyCoffeeLocation
  ): boolean {
    if (this.coffeePhase !== 'idle') return false;
    const { kandy } = agents;
    if (kandy.onStairs || kandy.inScriptOverride || kandy.isOutdoors) return false;

    const counter = registry.getAll().find((o) => o.def.defId === 'kitchen_right_return');
    if (!counter) return false;
    const brewSlot = registry
      .resolveSlots(counter, 'human')
      .find((s) => s.slotId === 'prep_brew');
    if (!brewSlot) return false;

    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
    const approach =
      findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
      brewSlot.approachTile;
    if (!kandy.walkToTile(grid, approach, 'Heading to the kettle for a coffee ☕', allAgents)) {
      return false;
    }

    this.coffeeLocation = preferredLocation ?? (Math.random() < 0.5 ? 'kitchen' : 'living_room');
    this.coffeePhase = 'to_kettle';
    this.coffeeTimer = 0;
    this.coffeeHardTimeout = 42;
    this.coffeeMakeCommentDone = false;
    this.coffeeDrinkCommentDone = false;
    kandy.inScriptOverride = true;
    kandy.speedMultiplier = 1.0;

    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      'Popping the kettle on for a fresh coffee! ☕',
      2.6
    );
    return true;
  }

  /**
   * Triggers Kandy walking to the Kitchen kettle/counter to make a fresh brew (delegates to full Coffee Routine)!
   */
  triggerKandyBrew(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredLocation?: KandyCoffeeLocation
  ): boolean {
    return this.triggerKandyCoffeeRoutine(
      grid,
      registry,
      agents,
      allAgents,
      callbacks,
      preferredLocation
    );
  }

  /**
   * Triggers Queen Rani walking upstairs to nap on Kandy's plum double bed!
   */
  triggerRaniUpstairsBed(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const { rani } = agents;
    if (rani.onStairs || rani.inScriptOverride || rani.isOutdoors) return false;
    const bed = registry.getAll().find((o) => o.def.defId === 'double_bed');
    if (!bed) return false;
    const catSlot = registry
      .resolveSlots(bed, 'cat')
      .find((s) => !getSlotOccupant(s, allAgents, rani.id, true));
    if (!catSlot) return false;
    const ok = rani.goToSlot(grid, catSlot, allAgents);
    if (ok) {
      rani.statusLabel = 'Heading upstairs to plum double bed 👑';
    }
    return ok;
  }

  /**
   * Triggers Milo scampering back to the Navy Sofa when Queen Rani glares at him!
   */
  triggerRaniGlareMiloSofa(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const { rani, milo } = agents;
    if (milo.onStairs || milo.inScriptOverride) return false;
    if (rani.currentRoom !== 'living_room' || milo.currentRoom !== 'living_room') return false;
    const sofa = registry.getAll().find((o) => o.def.defId === 'navy_sofa');
    if (!sofa) return false;
    const retreatTile = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: sofa.floor, x: sofa.x + 2, z: Math.max(0, sofa.z - 1) },
      allAgents,
      milo.id,
      3
    );
    if (!retreatTile) return false;
    return milo.walkToTile(grid, retreatTile, 'Retreating to the navy sofa! 🎀', allAgents);
  }

  /**
   * Triggers Raja leaping up onto the Coffee Table, Monitor Desk, Kitchen Counter,
   * or batting VR/gaming gear off the Baker's Rack!
   */
  triggerRajaJumpAndBap(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const { raja } = agents;
    if (raja.onStairs || raja.inScriptOverride) return false;
    const targetSurfaces: KnockableSurfaceDefId[] = [
      'rustic_iron_coffee_table',
      'pc_pedestal_desk',
      'kitchen_right_return',
      'marvel_bakers_rack',
    ];
    for (const defId of targetSurfaces) {
      if (props.getKnockableOnSurface(defId, 'raja').length === 0) continue;
      const obj = registry.getAll().find((o) => o.def.defId === defId);
      if (!obj) continue;
      const jumpSlot = registry
        .resolveSlots(obj, 'cat')
        .find(
          (s) =>
            (s.slotId === 'cat_jump_coffee_table' ||
              s.slotId === 'cat_jump_pc_desk' ||
              s.slotId === 'cat_jump_kitchen_counter' ||
              s.slotId === 'cat_bat_bakers_rack') &&
            !getSlotOccupant(s, allAgents, raja.id, true)
        );
      if (jumpSlot && raja.goToSlot(grid, jumpSlot, allAgents)) {
        raja.statusLabel =
          defId === 'marvel_bakers_rack'
            ? "Eyeing the VR gear on the Baker's Rack! 👼"
            : `Leaping onto ${obj.def.name}! 👼`;
        return true;
      }
    }
    return false;
  }

  /**
   * Sends Raja or Billie over to the Baker's Rack to bat the Meta Quest VR headset,
   * VR controllers, or console game controllers off the shelves!
   */
  triggerCatBatBakersRack(
    catId: 'raja' | 'billie',
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): boolean {
    const cat = agents[catId];
    if (cat.onStairs || cat.inScriptOverride || cat.isOutdoors) return false;
    if (props.getKnockableOnSurface('marvel_bakers_rack', catId).length === 0) return false;
    const rack = registry.getAll().find((o) => o.def.defId === 'marvel_bakers_rack');
    if (!rack) return false;
    const batSlot = registry
      .resolveSlots(rack, 'cat')
      .find(
        (s) =>
          (s.slotId === 'cat_bat_bakers_rack' || s.slotId === 'cat_inspect_marvel_rack') &&
          !getSlotOccupant(s, allAgents, cat.id, true)
      );
    if (!batSlot) return false;
    if (cat.goToSlot(grid, batSlot, allAgents)) {
      cat.statusLabel =
        catId === 'raja'
          ? "Sneaking over to bat Kandy's VR & controllers! 👼"
          : "Inspecting the Baker's Rack controllers... 👼";
      return true;
    }
    return false;
  }

  /**
   * Starts the "Someone Picks Up Milo's Blanket / Ball / Teddy -> Milo Barks -> Drop -> Return Home" loop!
   * Can be triggered manually by clicking one of Milo's items as Kandy or a cat, OR autonomously!
   */
  triggerItemPickup(
    thief: CharacterAgent,
    instanceId: string,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (this.guardPhase !== 'idle' || this.blanketPhase !== 'idle' || this.teddyPhase !== 'idle') {
      return false;
    }
    if (thief.id === 'milo' || thief.onStairs || thief.inScriptOverride || thief.isOutdoors) {
      return false;
    }
    const { milo } = agents;
    if (milo.onStairs || milo.inScriptOverride) return false;

    const itemObj = registry.get(instanceId);
    if (!itemObj || !MILO_PROTECTED_DEFS.has(itemObj.def.defId)) return false;

    const home: StoredItemHome = this.miloItemHomes.get(instanceId) ?? {
      instanceId: itemObj.instanceId,
      defId: itemObj.def.defId as StoredItemHome['defId'],
      floor: itemObj.floor,
      x: itemObj.x,
      z: itemObj.z,
      rotation: itemObj.rotation,
    };
    this.miloItemHomes.set(instanceId, home);

    const approach = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: itemObj.floor, x: itemObj.x, z: itemObj.z },
      allAgents,
      thief.id,
      2
    );
    if (!approach) return false;
    if (thief.getActiveSlot()) thief.vacateActiveSlot(grid, allAgents);
    if (!thief.walkToTile(grid, approach, `Picking up ${itemObj.def.name}`, allAgents)) {
      return false;
    }

    this.guardPhase = 'thief_approaching';
    this.guardThief = thief;
    this.guardItem = home;
    this.guardHardTimeout = 28;
    thief.inScriptOverride = true;

    const accent =
      thief.id === 'kandy'
        ? '#d97706'
        : thief.id === 'rani'
          ? '#9d174d'
          : thief.id === 'raja'
            ? '#ca8a04'
            : '#334155';
    const shortName =
      home.defId === 'milo_blanket'
        ? 'blanket'
        : home.defId === 'milo_ball'
          ? 'lime ball'
          : 'teddy';
    callbacks.showBubble(
      thief.id,
      thief.displayName,
      accent,
      thief.id === 'kandy'
        ? `Let me tidy Milo's ${shortName} over here...`
        : `Ooh, pinching Milo's ${shortName}!`,
      2.6
    );
    return true;
  }

  /**
   * Triggers Milo's cheeky Brown Teddy Bear Living Room routine!
   * STRICT RULE: NEVER triggers if Kandy is currently in the Living Room!
   * - Fetches `milo_teddy`, carries it to the center of the Living Room, and humps it for 5.0 seconds.
   * - Any cat (Rani, Raja, Billie) in or entering the Living Room acts disgusted and makes remarks until he finishes.
   * - If Kandy enters the Living Room mid-hump, Kandy squirts Milo gently with a water spray bottle & tells him off;
   *   Milo apologises and takes Teddy straight back home.
   * - If Kandy does NOT enter, Milo finishes the full 5s, prances very happily with himself, and returns Teddy home!
   */
  triggerMiloTeddyRoutine(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (this.teddyPhase !== 'idle' || this.blanketPhase !== 'idle' || this.guardPhase !== 'idle') {
      return false;
    }
    const { milo, kandy } = agents;

    // STRICT RULE: Milo will NOT be triggered to teddy bear if Kandy is in the Living Room!
    const kandyInLivingRoom =
      kandy.floor === 0 && kandy.currentRoom === 'living_room' && !kandy.isOutdoors;
    if (kandyInLivingRoom) return false;

    if (
      milo.isOutdoors ||
      milo.onStairs ||
      milo.inScriptOverride ||
      milo.state === 'napping' ||
      this.catFlapTrips.has('milo') ||
      this.kitchenRefugees.has('milo')
    ) {
      return false;
    }

    const teddyObj = registry.getAll().find((o) => o.def.defId === 'milo_teddy');
    if (!teddyObj) return false;

    const home: StoredItemHome = this.miloItemHomes.get(teddyObj.instanceId) ?? {
      instanceId: teddyObj.instanceId,
      defId: 'milo_teddy',
      floor: teddyObj.floor,
      x: teddyObj.x,
      z: teddyObj.z,
      rotation: teddyObj.rotation,
    };
    this.miloItemHomes.set(teddyObj.instanceId, home);

    const approach = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: teddyObj.floor, x: teddyObj.x, z: teddyObj.z },
      allAgents,
      milo.id,
      2
    );
    if (!approach) return false;
    if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);
    if (!milo.walkToTile(grid, approach, 'Sneaking over to grab Mr. Teddy! 🧸🎀', allAgents)) {
      return false;
    }

    this.teddyHome = home;
    this.teddyPhase = 'to_teddy';
    this.teddyTimer = 0;
    this.teddyHardTimeout = 30;
    this.teddyCaughtByKandy = false;
    this.teddyKandySprayed = false;
    this.teddyDisgustedCatTimers.clear();
    milo.inScriptOverride = true;

    callbacks.showBubble(
      'milo',
      '🎀 Milo',
      '#0d9488',
      'Hehe, Kandy isn’t in the Living Room... time for Mr. Teddy!! 🧸🎀',
      2.8
    );
    callbacks.playSound?.('bark_milo');
    return true;
  }

  /**
   * Triggers Raja's Great Bathroom Toilet-Paper Unravel Prank!
   * Raja sneaks upstairs when Kandy isn't in the Bathroom, stands up to bat the South-wall loo roll,
   * unspools a 3D white ribbon & tissue snowstorm across the tiles, pounces in the pile, and later
   * Kandy walks upstairs shaking his head to sweep it back up while Raja plays innocent!
   */
  triggerRajaToiletPaper(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (this.rajaTpPhase !== 'idle' || this.toiletPhase !== 'idle') return false;
    const { raja, kandy } = agents;
    if (kandy.floor === 1 && kandy.currentRoom === 'bathroom') return false;
    if (
      raja.isOutdoors ||
      raja.onStairs ||
      raja.inScriptOverride ||
      raja.state === 'napping' ||
      this.catFlapTrips.has('raja') ||
      this.kitchenRefugees.has('raja')
    ) {
      return false;
    }

    const toilet = registry.getAll().find((o) => o.def.defId === 'toilet' && o.floor === 1);
    if (!toilet) return false;
    const approach =
      findNearestUnoccupiedWalkableTile(
        grid,
        { floor: 1, x: 2, z: 9 },
        allAgents,
        raja.id,
        2
      ) ?? { floor: 1 as const, x: 2, z: 9 };
    if (raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
    if (!raja.walkToTile(grid, approach, 'Sneaking upstairs to unravel the loo roll! 🧻👼', allAgents)) {
      return false;
    }

    this.rajaTpPhase = 'to_roll';
    this.rajaTpTimer = 0;
    this.rajaTpHardTimeout = 44;
    this.rajaTpMessAmount = 0;
    this.rajaTpWitnessDone = false;
    this.rajaTpSecondRipPlayed = false;
    raja.inScriptOverride = true;
    callbacks.showBubble(
      'raja',
      '👼 Raja',
      '#ca8a04',
      'Hehe, nobody’s in the Bathroom... time to spin that white ribbon!! 🧻👼',
      2.8
    );
    callbacks.playSound?.('meow_raja');
    return true;
  }

  /**
   * True only while Kandy is actively summoned/opening/closing a door for Queen Rani —
   * NOT while Rani is simply playing outdoors on the lawn and Kandy is completely free!
   */
  private isKandyBusyWithDoor(): boolean {
    if (this.doorPhase === 'idle' || this.doorPhase === 'rani_outside') {
      return false;
    }
    if (this.doorPhase === 'rani_waiting_return') {
      return this.kandySummonedForReturn;
    }
    return true;
  }

  /**
   * Explains clearly why a manual Red Laser Pointer Frenzy trigger could not start right now
   * (used by UI toast feedback instead of a vague "busy" message).
   */
  getRajaLaserBlockReason(agents: ActivityAgents): string | null {
    if (this.laserPhase !== 'idle') {
      return '🔴 Red Laser Pointer Frenzy is already running!';
    }
    if (this.toiletPhase !== 'idle') {
      return '🚽 Kandy is using the bathroom right now — try once he washes his hands!';
    }
    if (this.isKandyBusyWithDoor()) {
      return '🚪 Kandy is opening the door for Queen Rani — try again in a second!';
    }
    if (this.kitchenRefugees.has('kandy') || this.kitchenRefugees.has('raja')) {
      return '🚨 Officer Billie is dealing with the Ginger Intruder — wait for the all-clear!';
    }
    if (agents.raja.isOutdoors || this.catFlapTrips.has('raja')) {
      return '🌿 Raja is outside in the garden — calling him back inside for the laser!';
    }
    if (agents.kandy.isOutdoors) {
      return 'Kandy is outside right now — try again in a moment!';
    }
    if (agents.kandy.inScriptOverride || agents.raja.inScriptOverride) {
      return 'Kandy or Raja is mid-scene right now — try again in a moment!';
    }
    return null;
  }

  /**
   * Triggers Kandy & Raja's Red Laser Pointer Frenzy in the Living Room!
   * Kandy flicks on a glowing 3D red laser dot darting across the Living Room floor & Coffee Table;
   * Raja drops into butt-wiggle crouch-stalks and turbo pounces, Milo gets hilariously confused,
   * and Queen Rani scoffs — until the dot crosses right in front of her paw for one sneaky dainty swipe!
   *
   * When `forceManual` is true (user clicked the menu option), casual activities (naps, coffee/smoke
   * breaks, tabletop tidy, Raja's TP prank, Milo's toy guard) are cleanly interrupted and mid-staircase
   * transitions are smoothly queued in `'gathering'` instead of rejecting!
   */
  triggerRajaLaserFrenzy(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    forceManual = false
  ): boolean {
    const { kandy, raja } = agents;

    if (
      this.laserPhase !== 'idle' ||
      this.toiletPhase !== 'idle' ||
      this.isKandyBusyWithDoor() ||
      this.kitchenRefugees.has('raja') ||
      this.kitchenRefugees.has('kandy')
    ) {
      return false;
    }

    // For manual player clicks, cleanly interrupt casual/non-emergency scripts on Kandy & Raja!
    if (forceManual) {
      if (this.coffeePhase !== 'idle') {
        this.teardownKandyCoffee(agents, callbacks);
      }
      if (this.smokePhase !== 'idle') {
        this.teardownSmokeBreak(agents);
      }
      if (this.kandyTidyingPropId) {
        this.kandyTidyingPropId = null;
        this.kandyTidyTimeout = 0;
        kandy.clearScriptOverride();
      }
      if (this.rajaTpPhase !== 'idle' && this.rajaTpPhase !== 'mess_waiting') {
        // Release Raja/Kandy for the laser pointer, but KEEP any shredded TP mess on the Bathroom floor for Kandy to clean up later!
        this.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (
        this.guardPhase !== 'idle' &&
        (this.guardThief?.id === 'kandy' || this.guardThief?.id === 'raja')
      ) {
        this.teardownMiloGuard(agents, registry, callbacks);
      }
      const rajaFlap = this.catFlapTrips.get('raja');
      if (rajaFlap) {
        if (rajaFlap.phase === 'to_flap_in' && !raja.isOutdoors) {
          this.finishCatFlapTrip(raja, callbacks);
        } else if (rajaFlap.phase === 'outside_activity') {
          // Recall Raja straight back through the cat flap!
          this.releaseOutdoorCrittersFor('raja', callbacks);
          rajaFlap.outdoorRun = null;
          rajaFlap.phase = 'to_flap_out';
          raja.state = 'walking';
          raja.statusLabel = 'Racing back inside for the red laser!! 🔴👼';
          return false;
        }
      }
    } else if (this.coffeePhase !== 'idle') {
      return false;
    }

    if (
      kandy.isOutdoors ||
      kandy.inScriptOverride ||
      raja.isOutdoors ||
      raja.inScriptOverride ||
      this.catFlapTrips.has('raja') ||
      (!forceManual && (kandy.onStairs || raja.onStairs || kandy.state === 'napping' || raja.state === 'napping'))
    ) {
      return false;
    }

    if (!kandy.onStairs && kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
    if (!raja.onStairs && raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
    if (kandy.state === 'napping') kandy.state = 'idle';
    if (raja.state === 'napping') raja.state = 'idle';

    // Guide Kandy & Raja into the Living Room; if either is currently mid-staircase, `gathering`
    // immediately dispatches them the instant they step off the stairs!
    let kandyDispatched = false;
    if (!kandy.onStairs) {
      if (kandy.floor !== 0 || kandy.currentRoom !== 'living_room') {
        const kTile =
          findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 18, z: 5 }, allAgents, kandy.id, 3) ??
          { floor: 0 as const, x: 18, z: 5 };
        if (!kandy.walkToTile(grid, kTile, 'Grabbing red laser pointer for Raja 🔴', allAgents)) {
          return false;
        }
      } else {
        kandy.stopWalking(true);
      }
      kandyDispatched = true;
    }

    let rajaDispatched = false;
    if (!raja.onStairs) {
      if (raja.floor !== 0 || raja.currentRoom !== 'living_room') {
        const rTile =
          findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 15, z: 5 }, allAgents, raja.id, 3) ??
          { floor: 0 as const, x: 15, z: 5 };
        if (!raja.walkToTile(grid, rTile, 'Zipping in for the red laser dot! 🔴👼', allAgents)) {
          return false;
        }
      } else {
        raja.stopWalking(true);
      }
      rajaDispatched = true;
    }

    kandy.inScriptOverride = true;
    raja.inScriptOverride = true;
    kandy.carriedItem = 'laser_pointer';
    this.laserPhase = 'gathering';
    this.laserTimer = 0;
    this.laserHardTimeout = 48;
    this.laserStepIdx = 0;
    this.laserCurrentDot = { ...LASER_DOT_SPOTS[0] };
    this.laserKandyDispatched = kandyDispatched;
    this.laserRajaDispatched = rajaDispatched;
    this.laserRaniScoffDone = false;
    this.laserMiloCommentDone = false;
    this.laserRaniSwiped = false;
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      'Hey Raja! Look what I found — red laser pointer time! 🔴',
      2.6
    );
    return true;
  }

  /**
   * Triggers Queen Rani's Magic Bathroom Mirror Routine!
   * Rani walks upstairs, leaps onto the Bathroom vanity sink, admires herself, and asks who is the
   * prettiest in the street — only for the enchanted mirror to say "prettiest CAT", reveal a glowing
   * high-detail portrait of Lacy, and face royal wrath as Rani pees on the mirror while Lacy fades!
   * Any character in or walking into the Bathroom giggles & sniggers at Rani!
   */
  triggerRaniMagicMirror(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    if (
      this.raniMirrorPhase !== 'idle' ||
      this.doorPhase !== 'idle' ||
      this.toiletPhase === 'to_sink' ||
      this.toiletPhase === 'washing_hands' ||
      this.toiletPhase === 'turning_tap_off'
    ) {
      return false;
    }
    const { rani } = agents;
    if (
      rani.isOutdoors ||
      rani.onStairs ||
      rani.inScriptOverride ||
      rani.state === 'napping' ||
      this.kitchenRefugees.has('rani')
    ) {
      return false;
    }

    const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink' && o.floor === 1);
    if (!sink) return false;
    const sinkSlots = registry.resolveSlots(sink, 'human');
    const washSlot = sinkSlots.find((s) => s.slotId === 'wash_hands') ?? sinkSlots[0];
    const targetTile: TileCoord = washSlot?.approachTile ?? { floor: 1, x: 1, z: 2 };
    const approach =
      findNearestUnoccupiedWalkableTile(grid, targetTile, allAgents, rani.id, 2) ?? targetTile;

    if (rani.getActiveSlot()) rani.vacateActiveSlot(grid, allAgents);
    if (!rani.walkToTile(grid, approach, 'Strutting upstairs to the Magic Mirror 👑🪞', allAgents)) {
      return false;
    }

    this.raniMirrorPhase = 'to_sink';
    this.raniMirrorTimer = 0;
    this.raniMirrorHardTimeout = 48;
    this.raniMirrorJumpProgress = 0;
    this.raniMirrorGiggledIds.clear();
    rani.inScriptOverride = true;
    callbacks.showBubble(
      'rani',
      '👑 Queen Rani',
      '#9d174d',
      'Time to consult the bathroom mirror on my dazzling beauty! 👑🪞',
      2.8
    );
    callbacks.playSound?.('meow_rani');
    return true;
  }

  /**
   * Main per-frame update coordinating all household scripts cleanly.
   * When `suppressAutoTriggers` is true (e.g. during a full-cast Set Scene), no new
   * autonomous background scripts will start until the scene finishes.
   */
  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    weather: WeatherKind,
    callbacks: ActivityCallbacks,
    suppressAutoTriggers = false
  ): void {
    const allowAuto = autonomyEnabled && !suppressAutoTriggers;

    if (this.doorCooldown > 0) this.doorCooldown -= dt;
    if (this.catFlapAutoCooldown > 0) this.catFlapAutoCooldown -= dt;
    if (this.gingerAutoCooldown > 0) this.gingerAutoCooldown -= dt;
    if (this.guardAutoCooldown > 0) this.guardAutoCooldown -= dt;
    if (this.smokeCooldown > 0) this.smokeCooldown -= dt;
    if (this.tidyCooldown > 0) this.tidyCooldown -= dt;
    if (this.toiletCooldown > 0) this.toiletCooldown -= dt;
    if (this.coffeeCooldown > 0) this.coffeeCooldown -= dt;
    if (this.teddyCooldown > 0) this.teddyCooldown -= dt;
    if (this.rajaTpCooldown > 0) this.rajaTpCooldown -= dt;
    if (this.laserCooldown > 0) this.laserCooldown -= dt;
    if (this.raniMirrorCooldown > 0) this.raniMirrorCooldown -= dt;
    if (this.catFlapCloseTimer > 0) {
      this.catFlapCloseTimer -= dt;
      if (this.catFlapCloseTimer <= 0) {
        callbacks.setCatFlapOpen?.(0);
      }
    }

    // Flush staggered downstairs thank-you / praise bubbles after Billie ejects the Ginger Intruder!
    // Never leak praise bubbles over an active Set Scene!
    if (!suppressAutoTriggers && this.pendingBilliePraises.length > 0) {
      const remaining: typeof this.pendingBilliePraises = [];
      for (const item of this.pendingBilliePraises) {
        item.delay -= dt;
        if (item.delay <= 0) {
          const meta = INTRUDER_WITNESS_META[item.id];
          const line = pickBilliePraiseLine(item.id, item.wasFleeingKitchen);
          callbacks.showBubble(item.id, meta.label, meta.color, line, 3.6);
          if (meta.sfx) callbacks.playSound?.(meta.sfx);
        } else {
          remaining.push(item);
        }
      }
      this.pendingBilliePraises = remaining;
    }

    // 0. Sync Kandy's temporary brew mug display
    if (this.kandyMugCarryTimer > 0) {
      if (agents.kandy.getActiveSlot()?.slotId === 'prep_brew') {
        agents.kandy.carriedItem = 'coffee_mug';
      } else {
        this.kandyMugCarryTimer -= dt;
        if (this.kandyMugCarryTimer <= 0 && agents.kandy.carriedItem === 'coffee_mug') {
          agents.kandy.carriedItem = 'none';
        }
      }
    }

    // 1. Update active / autonomous Queen Rani Royal Door Service (Front & Back Door — STRICTLY waits for Kandy!)
    this.updateDoorService(dt, grid, agents, allAgents, allowAuto, weather, callbacks);

    // 1b. Update independent Back Door Cat Flap trips for Raja & Billie (NEVER Queen Rani!)
    this.updateCatFlapTrips(dt, grid, agents, allAgents, allowAuto, timeOfDay, weather, callbacks);

    // 1c. Update visiting Ginger Intruder Cat & Billie's Full-House Security Escort!
    this.updateGingerIntruder(dt, grid, registry, agents, allAgents, allowAuto, timeOfDay, callbacks);

    // 2. Update Milo's Night & Morning Blanket Routine (carries upstairs to Bedroom 1 at night, downstairs in morning!)
    if (!suppressAutoTriggers || this.blanketPhase !== 'idle') {
      this.updateMiloBlanketRoutine(dt, grid, registry, agents, allAgents, timeOfDay, callbacks);
    }

    // 3. Update Milo's Protective Item Guard (Pickup -> Bark -> Drop -> Return Home!)
    this.updateMiloItemGuard(dt, grid, registry, agents, allAgents, allowAuto, callbacks);

    // 4. Update Cat Surface-Jump Knock-Offs (`BAP!`) & Kandy Tidy-Up
    this.updateCatKnockOffsAndTidy(dt, grid, registry, props, agents, allAgents, allowAuto, callbacks);

    // 5. Update Kandy's 10-Second Smoke Break
    this.updateKandySmokeBreak(dt, grid, registry, props, agents, allAgents, allowAuto, callbacks);

    // 6. Update Kandy's 50/50 Toilet Routine (Poo vs Pee -> Flush -> Wash Hands -> Tap Off; uninterrupted by Rani!)
    this.updateKandyToilet(dt, grid, registry, agents, allAgents, allowAuto, callbacks);

    // 7. Update Kandy's Full Coffee Routine (Kettle -> Sink Fill -> Brew -> 5s Sip -> Return Mug!)
    this.updateKandyCoffee(dt, grid, registry, agents, allAgents, allowAuto, callbacks);

    // 8. Update Milo's Cheeky Teddy-Bear Living Room Routine (5s hump unless caught by Kandy with water spray bottle!)
    this.updateMiloTeddyRoutine(dt, grid, registry, agents, allAgents, allowAuto, timeOfDay, callbacks);

    // 9. Update Raja's Great Bathroom Toilet-Paper Unravel Prank & Kandy Tidy-Up!
    this.updateRajaToiletPaper(dt, grid, registry, agents, allAgents, allowAuto, timeOfDay, callbacks);

    // 10. Update Raja & Kandy's Red Laser Pointer Frenzy (butt-wiggle crouch, pounce, confused Milo & Rani secret swipe!)
    this.updateRajaLaserFrenzy(dt, grid, registry, agents, allAgents, allowAuto, timeOfDay, callbacks);

    // 11. Update Queen Rani's Magic Bathroom Mirror Routine (glowing Lacy reveal -> pee on mirror -> witness giggles!)
    this.updateRaniMagicMirror(dt, grid, registry, agents, allAgents, allowAuto, timeOfDay, callbacks);
  }

  // ==================== 1. QUEEN RANI ROYAL DOOR SERVICE (FRONT & BACK DOOR) ====================
  private updateDoorService(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    weather: WeatherKind,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy, rani } = agents;

    if (this.doorPhase === 'idle') {
      if (
        autonomyEnabled &&
        this.doorCooldown <= 0 &&
        !rani.inScriptOverride &&
        !kandy.inScriptOverride &&
        !rani.onStairs &&
        !kandy.onStairs
      ) {
        this.triggerRaniDoorService(grid, agents, allAgents, callbacks);
      }
      return;
    }

    const door = this.activeDoor;
    const spec = DOOR_SPECS[door];
    const kandyTargetWorld = tileToWorld(spec.kandyTile.x, spec.kandyTile.z, 0);

    // NEVER auto-teleport Rani back through a closed door while she is waiting outside for Kandy!
    if (this.doorPhase !== 'rani_waiting_return') {
      this.doorHardTimeout -= dt;
      if (this.doorHardTimeout <= 0) {
        // Only clean-cancel if Rani is still indoors; if outdoors, transition cleanly into waiting for Kandy!
        if (rani.isOutdoors) {
          this.doorPhase = 'rani_waiting_return';
          this.doorReminderTimer = 6.0;
        } else {
          this.teardownDoorService(agents, callbacks);
        }
        return;
      }
    }

    if (this.doorPhase === 'summoning') {
      const raniClearOfClosedDoor =
        door === 'front' ? rani.position.x <= 11.95 : rani.position.z <= 4.45;
      const raniHere =
        rani.floor === 0 &&
        raniClearOfClosedDoor &&
        Math.hypot(rani.position.x - spec.insidePos.x, rani.position.z - spec.insidePos.z) < 0.85;
      const kandyHere =
        kandy.floor === 0 &&
        !kandy.onStairs &&
        Math.hypot(kandy.position.x - kandyTargetWorld.x, kandy.position.z - kandyTargetWorld.z) < 1.05;

      // Re-dispatch if either agent stopped short (or too close to the closed door!) before reaching their standoff spot!
      if (!raniHere && rani.path.length === 0 && !rani.onStairs) {
        if (!rani.walkToTile(grid, spec.raniInTile, `Waiting at ${spec.label} 👑`, allAgents)) {
          rani.position = { ...spec.insidePos };
        }
      }
      if (!kandyHere && kandy.path.length === 0 && !kandy.onStairs) {
        kandy.walkToTile(grid, spec.kandyTile, `Heading to ${spec.label} for Rani`, allAgents);
      }

      // STRICT RULE: Door ONLY opens when BOTH Rani AND Kandy are physically AT the door!
      if (raniHere && kandyHere) {
        rani.stopWalking(true);
        kandy.stopWalking(true);
        kandy.speedMultiplier = 1.0;
        kandy.faceToward(spec.thresholdOut);
        rani.faceToward(spec.thresholdOut);
        callbacks.setDoorOpen(door, true);
        callbacks.playSound?.('door_open');
        this.doorPhase = 'opening_out';
        this.doorTimer = 0.85;
        this.doorHardTimeout = 20;
        kandy.statusLabel = `Opening ${spec.label} for Rani`;
      }
      return;
    }

    if (this.doorPhase === 'opening_out') {
      this.doorTimer -= dt;
      if (this.doorTimer <= 0) {
        if (weather !== 'clear') {
          const wLabel = weather === 'rain' ? 'Rain' : 'Snow';
          callbacks.showBubble(
            'rani',
            '👑 Queen Rani',
            '#9d174d',
            `${wLabel}?! Not wetting my creamy paw. Close it! 👑`,
            3.2
          );
          callbacks.playSound?.('meow_rani');
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            '#d97706',
            'You literally just meowed to go out!',
            3.0
          );
          rani.statusLabel = `Refusing ${wLabel.toLowerCase()}! 👑`;
          this.doorPhase = 'closing_after_refusal';
          this.doorTimer = 2.0;
        } else {
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            '#d97706',
            door === 'back'
              ? 'Back door is open, Your Majesty — enjoy the patio!'
              : 'Door is open, Your Majesty — enjoy the garden!',
            2.8
          );
          rani.isOutdoors = true;
          rani.state = 'walking';
          rani.statusLabel = door === 'back' ? 'Strutting onto back patio! 👑' : 'Stepping outside! 👑';
          this.doorPhase = 'rani_stepping_out';
          this.doorTimer = 0;
        }
      }
      return;
    }

    if (this.doorPhase === 'closing_after_refusal') {
      this.doorTimer -= dt;
      if (this.doorTimer <= 0) {
        callbacks.setDoorOpen(door, false);
        callbacks.playSound?.('door_close');
        this.teardownDoorService(agents, callbacks);
        this.doorCooldown = 42;
      }
      return;
    }

    if (this.doorPhase === 'rani_stepping_out') {
      const done = this.glideAgentToward(rani, spec.outsideSpot, 1.35, dt);
      if (done) {
        // Kandy closes the door behind Rani & returns to free autonomy while Rani plays on the grass!
        callbacks.setDoorOpen(door, false);
        callbacks.playSound?.('door_close');
        kandy.clearScriptOverride();
        kandy.statusLabel = `Let Queen Rani out (${spec.label})`;
        this.raniOutdoorRun = this.createOutdoorActivityRun(
          rani,
          door,
          this.raniPreferredOutdoorActivity,
          callbacks
        );
        this.doorPhase = 'rani_outside';
        this.doorTimer = 0;
        this.doorHardTimeout = 54;
      }
      return;
    }

    if (this.doorPhase === 'rani_outside') {
      let activityFinished = true;
      if (this.raniOutdoorRun) {
        activityFinished = this.stepOutdoorActivityRun(
          dt,
          rani,
          this.raniOutdoorRun,
          callbacks
        );
      }
      if (activityFinished) {
        this.raniOutdoorRun = null;
        this.doorPhase = 'rani_waiting_return';
        this.doorHardTimeout = 42;
        this.doorReminderTimer = 8.5;
        rani.state = 'walking';
        rani.statusLabel = `Waiting for Kandy to open ${spec.label}! 👑`;
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          door === 'back'
            ? 'Butler! Open the back door — I refuse the cat flap! 👑'
            : 'Butler! Open the front door and let Royalty back inside! 👑',
          3.4
        );
        callbacks.playSound?.('meow_rani');
        // If Autonomy is ON and Kandy is free (NEVER interrupting toilet!), Kandy automatically goes to let Her Majesty back in!
        if (autonomyEnabled && this.toiletPhase === 'idle' && !kandy.onStairs && !kandy.inScriptOverride) {
          if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
          const kandyStartsUpstairs = kandy.floor === 1;
          const walked = kandy.walkToTile(
            grid,
            spec.kandyTile,
            kandyStartsUpstairs
              ? 'Running downstairs for Queen Rani! 🏃👑'
              : `Letting Queen Rani in (${spec.label})`,
            allAgents
          );
          if (walked) {
            kandy.inScriptOverride = true;
            kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;
            this.kandySummonedForReturn = true;
            if (kandyStartsUpstairs) {
              callbacks.showBubble(
                'kandy',
                '👓 Kandy',
                '#d97706',
                `Running downstairs to open the ${spec.label}, Your Majesty! 🏃`,
                2.6
              );
            }
          }
        }
      }
      return;
    }

    if (this.doorPhase === 'rani_waiting_return') {
      const raniAtDoor = this.glideOutdoorAroundHouse(rani, spec.thresholdOut, 1.35, dt);
      if (raniAtDoor) {
        rani.state = 'idle';
        rani.yaw = spec.waitFaceYaw;
        rani.statusLabel = `Waiting for Kandy at ${spec.label}! 👑`;
      }

      // Periodic royal meow reminder while waiting outside for Kandy to open the door!
      this.doorReminderTimer -= dt;
      if (this.doorReminderTimer <= 0) {
        this.doorReminderTimer = 9.0;
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          door === 'back'
            ? 'Kandy! Open the back door — Royalty does NOT crawl through cat flaps! 👑'
            : 'Kandy! Still waiting at the front door! 👑',
          3.2
        );
        callbacks.playSound?.('meow_rani');
      }

      // If Autonomy is ON and Kandy is free, guide Kandy to the exact door (NEVER interrupting toilet/Thor/smoke!).
      const kandyAtDoor =
        kandy.floor === 0 &&
        !kandy.onStairs &&
        Math.hypot(kandy.position.x - kandyTargetWorld.x, kandy.position.z - kandyTargetWorld.z) < 1.15;

      if (!kandyAtDoor && !kandy.onStairs && this.toiletPhase === 'idle') {
        if (autonomyEnabled && !kandy.inScriptOverride) {
          if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
          const kandyStartsUpstairs = kandy.floor === 1;
          const walked = kandy.walkToTile(
            grid,
            spec.kandyTile,
            kandyStartsUpstairs
              ? 'Running downstairs for Queen Rani! 🏃👑'
              : `Opening ${spec.label} for Queen Rani`,
            allAgents
          );
          if (walked) {
            kandy.inScriptOverride = true;
            kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;
            this.kandySummonedForReturn = true;
            if (kandyStartsUpstairs) {
              callbacks.showBubble(
                'kandy',
                '👓 Kandy',
                '#d97706',
                `Running downstairs to open the ${spec.label}, Your Majesty! 🏃`,
                2.6
              );
            }
          }
        } else if (this.kandySummonedForReturn && kandy.path.length === 0) {
          kandy.walkToTile(
            grid,
            spec.kandyTile,
            kandy.speedMultiplier > 1.2
              ? 'Running downstairs for Queen Rani! 🏃👑'
              : `Opening ${spec.label} for Queen Rani`,
            allAgents
          );
        }
      }

      // STRICT RULE: Rani NEVER comes inside until Kandy is PHYSICALLY standing at the door and opens it!
      if (raniAtDoor && kandyAtDoor) {
        this.kandySummonedForReturn = false;
        kandy.inScriptOverride = true;
        kandy.stopWalking(true);
        kandy.speedMultiplier = 1.0;
        kandy.faceToward(spec.thresholdOut);
        kandy.statusLabel = `Opening ${spec.label} for Rani`;
        callbacks.setDoorOpen(door, true);
        callbacks.playSound?.('door_open');
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Welcome back inside, Queen Rani!',
          2.6
        );
        this.doorPhase = 'opening_in';
        this.doorTimer = 0.75;
        this.doorHardTimeout = 18;
      }
      return;
    }

    if (this.doorPhase === 'opening_in') {
      this.doorTimer -= dt;
      if (this.doorTimer <= 0) {
        rani.state = 'walking';
        this.doorPhase = 'rani_stepping_in';
      }
      return;
    }

    if (this.doorPhase === 'rani_stepping_in') {
      const inside = this.glideAgentToward(rani, spec.insidePos, 1.35, dt);
      if (inside) {
        rani.isOutdoors = false;
        rani.floor = 0;
        rani.state = 'idle';
        rani.statusLabel = 'Back in her kingdom 👑';
        this.doorPhase = 'closing_after_in';
        this.doorTimer = 0.6;
      }
      return;
    }

    if (this.doorPhase === 'closing_after_in') {
      this.doorTimer -= dt;
      if (this.doorTimer <= 0) {
        callbacks.setDoorOpen(door, false);
        callbacks.playSound?.('door_close');
        this.teardownDoorService(agents, callbacks);
        this.doorCooldown = 48;
      }
    }
  }

  private teardownDoorService(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const spec = DOOR_SPECS[this.activeDoor];
    const kandyWasOwned = this.isKandyOwnedByDoorService();
    this.releaseOutdoorCrittersFor('rani', callbacks);
    this.raniOutdoorRun = null;
    this.raniPreferredOutdoorActivity = undefined;
    if (agents.rani.isOutdoors) {
      agents.rani.isOutdoors = false;
      agents.rani.floor = 0;
      const safeInsideTile =
        grid && !grid.isWalkable(0, spec.raniInTile.x, spec.raniInTile.z)
          ? findNearestUnoccupiedWalkableTile(grid, spec.raniInTile, [], agents.rani.id, 4)
          : null;
      agents.rani.position = safeInsideTile
        ? tileToWorld(safeInsideTile.x, safeInsideTile.z, safeInsideTile.floor)
        : { ...spec.insidePos };
      agents.rani.stopWalking(true);
      agents.rani.state = 'idle';
    }
    callbacks.setDoorOpen('front', false);
    callbacks.setDoorOpen('back', false);
    if (this.doorPhase !== 'idle') {
      if (!agents.rani.onStairs) agents.rani.stopWalking(true);
      agents.rani.clearScriptOverride();
      if (kandyWasOwned) {
        if (!agents.kandy.onStairs) agents.kandy.stopWalking(true);
        agents.kandy.clearScriptOverride();
        agents.kandy.speedMultiplier = 1.0;
      }
    }
    this.doorPhase = 'idle';
    this.doorTimer = 0;
    this.doorReminderTimer = 0;
    this.doorHardTimeout = 0;
    this.kandySummonedForReturn = false;
  }

  private releaseOutdoorCrittersFor(catId: string, callbacks: ActivityCallbacks): void {
    if (this.birdOwnerCatId === catId) {
      this.birdOwnerCatId = null;
      callbacks.setGardenBirdState?.(false);
    }
    if (this.squirrelOwnerCatId === catId) {
      this.squirrelOwnerCatId = null;
      callbacks.setGardenSquirrelState?.(false);
    }
  }

  /**
   * Picks a fresh lawn spot well separated from previous flowers so yellow blooms &
   * Queen Rani's red roses visibly build up across the grass instead of piling on one spot!
   */
  private pickFreshFlowerSpot(door: ExteriorDoorKind): { x: number; y: number; z: number } {
    const spots = LAWN_POO_SPOTS[door];
    const startIdx = this.lawnSpotSeq++;
    const minDistSteps = [0.62, 0.44, 0.28, 0];

    for (const minDist of minDistSteps) {
      for (let attempt = 0; attempt < spots.length; attempt++) {
        const idx = (startIdx + attempt * 5 + Math.floor(Math.random() * spots.length)) % spots.length;
        const base = spots[idx];
        const jx = (Math.random() - 0.5) * 0.4;
        const jz = (Math.random() - 0.5) * 0.34;
        const candX = base.x + jx;
        let candZ = base.z + jz;
        // Keep every spot strictly outside the padded house walls & fridge perimeter!
        if (candX >= 4.55 && candX <= 12.85 && candZ < 7.72) {
          candZ = 7.72;
        }
        if (candX >= -0.45 && candX <= 5.45 && candZ < 5.55) {
          candZ = 5.55;
        }
        const tooClose =
          minDist > 0 &&
          this.spawnedFlowerSpots.some((f) => Math.hypot(f.x - candX, f.z - candZ) < minDist);
        if (!tooClose) {
          return { x: candX, y: GRASS_Y, z: candZ };
        }
      }
    }

    const fallback = spots[startIdx % spots.length];
    return { x: fallback.x, y: GRASS_Y, z: fallback.z };
  }

  // ==================== 1a. OUTDOOR LAWN ACTIVITIES (BIRD CHASE, SQUIRREL CHASE & GRASS POO -> FLOWER/ROSE/CANDY STICK!) ====================
  private createOutdoorActivityRun(
    pet: CharacterAgent,
    door: ExteriorDoorKind,
    preferredActivity: OutdoorCatActivity | undefined,
    callbacks: ActivityCallbacks
  ): OutdoorActivityRun {
    const isMilo = pet.id === 'milo';
    // Milo chooses 50/50 Squirrel Chase vs Grass Poo (Candy Stick!); cats split 1/3 Bird, 1/3 Squirrel, 1/3 Poo!
    let kind: OutdoorCatActivity;
    if (preferredActivity) {
      kind = isMilo && preferredActivity === 'chase_bird' ? 'chase_squirrel' : preferredActivity;
    } else if (isMilo) {
      kind = Math.random() < 0.5 ? 'chase_squirrel' : 'grass_poo';
    } else {
      const r = Math.random();
      kind = r < 0.33 ? 'chase_bird' : r < 0.66 ? 'chase_squirrel' : 'grass_poo';
    }
    if (kind === 'chase_bird' && this.birdOwnerCatId !== null && this.birdOwnerCatId !== pet.id) {
      kind = this.squirrelOwnerCatId === null ? 'chase_squirrel' : 'grass_poo';
    }
    if (
      kind === 'chase_squirrel' &&
      this.squirrelOwnerCatId !== null &&
      this.squirrelOwnerCatId !== pet.id
    ) {
      kind = !isMilo && this.birdOwnerCatId === null ? 'chase_bird' : 'grass_poo';
    }

    const seq = this.lawnSpotSeq++;
    const accent =
      pet.id === 'rani'
        ? '#9d174d'
        : pet.id === 'raja'
          ? '#ca8a04'
          : isMilo
            ? '#0d9488'
            : '#334155';
    const icon = pet.id === 'rani' ? '👑' : isMilo ? '🎀' : '👼';

    if (kind === 'chase_bird') {
      this.birdOwnerCatId = pet.id;
      const route = LAWN_BIRD_ROUTES[door];
      const startPt = this.pickEvadingRoutePoint(route, pet.position, pet.position, seq);
      const nextPt = this.pickEvadingRoutePoint(route, pet.position, startPt, seq + 1);
      const birdPos = { x: startPt.x, y: GRASS_Y, z: startPt.z };
      const birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
      const birdYaw = Math.atan2(birdTarget.x - birdPos.x, birdTarget.z - birdPos.z);

      callbacks.setGardenBirdState?.(true, birdPos, birdYaw, true);
      callbacks.playSound?.('bird_chirp');

      callbacks.showBubble(
        pet.id,
        `${icon} ${pet.displayName}`,
        accent,
        pet.id === 'rani'
          ? 'Ooh, a cheeky garden bird on my lawn! Royal chase! 👑🐦'
          : pet.id === 'raja'
            ? 'BIRD ON THE GRASS!! Watch me catch it gently!! 🐦👼'
            : 'Mrow — cheeky robin on the grass. Coming for you. 🐦👼',
        3.0
      );

      pet.state = 'walking';
      pet.statusLabel = 'Chasing a bird on the grass! 🐦';
      return {
        kind: 'chase_bird',
        door,
        subPhase: 'bird_chasing',
        targetSpot: { ...birdPos },
        stepAsideSpot: { ...birdPos },
        timer: 0,
        chaseElapsed: 0,
        birdPos,
        birdTarget,
        birdYaw,
        birdHopsLeft: 2,
        birdHopProgress: 0,
      };
    }

    if (kind === 'chase_squirrel') {
      this.squirrelOwnerCatId = pet.id;
      const route = LAWN_SQUIRREL_ROUTES[door];
      const startPt = this.pickEvadingRoutePoint(route, pet.position, pet.position, seq);
      const nextPt = this.pickEvadingRoutePoint(route, pet.position, startPt, seq + 1);
      const sqPos = { x: startPt.x, y: GRASS_Y, z: startPt.z };
      const sqTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
      const sqYaw = Math.atan2(sqTarget.x - sqPos.x, sqTarget.z - sqPos.z);

      callbacks.setGardenSquirrelState?.(true, sqPos, sqYaw, true);
      callbacks.playSound?.('squirrel_chatter');

      callbacks.showBubble(
        pet.id,
        `${icon} ${pet.displayName}`,
        accent,
        pet.id === 'rani'
          ? 'A cheeky squirrel on MY royal lawn?! Royal pursuit! 👑🐿️'
          : pet.id === 'raja'
            ? 'SQUIRREL!! FLUFFY TAIL ALERT!! FULL ZOOMIES!! 🐿️👼'
            : isMilo
              ? 'YIP!! SQUIRREL!! TURBO PUPPY PURSUIT!! 🐿️🎀'
              : 'HMPH. Unauthorised squirrel on perimeter grass. Pursuing. 🐿️👼',
        3.0
      );

      pet.state = 'walking';
      pet.statusLabel = 'Chasing a squirrel across the grass! 🐿️';
      return {
        kind: 'chase_squirrel',
        door,
        subPhase: 'squirrel_chasing',
        targetSpot: { ...sqPos },
        stepAsideSpot: { ...sqPos },
        timer: 0,
        chaseElapsed: 0,
        birdPos: sqPos,
        birdTarget: sqTarget,
        birdYaw: sqYaw,
        birdHopsLeft: 2,
        birdHopProgress: 0,
      };
    }

    // Grass Poo -> Yellow Flower (Raja/Billie), Red Rose (Rani), or Candy Stick (Milo!) in a fresh meadow spot!
    const spot = this.pickFreshFlowerSpot(door);
    // Always step safely outward onto open grass (NEVER north toward the house wall!)
    const stepAsideSpot = {
      x: spot.x + (door === 'front' ? 0.45 : -0.45),
      y: GRASS_Y,
      z: spot.z + 0.35,
    };

    pet.state = 'walking';
    pet.statusLabel = 'Finding a fresh patch of grass...';
    return {
      kind: 'grass_poo',
      door,
      subPhase: 'to_grass',
      targetSpot: spot,
      stepAsideSpot,
      timer: 0,
      chaseElapsed: 0,
      birdPos: { ...spot },
      birdTarget: { ...spot },
      birdYaw: 0,
      birdHopsLeft: 0,
      birdHopProgress: 0,
    };
  }

  /**
   * Advances a pet's outdoor grass activity. Returns `true` when finished and ready to return indoors!
   */
  private stepOutdoorActivityRun(
    dt: number,
    cat: CharacterAgent,
    run: OutdoorActivityRun,
    callbacks: ActivityCallbacks
  ): boolean {
    const isMilo = cat.id === 'milo';
    const accent =
      cat.id === 'rani'
        ? '#9d174d'
        : cat.id === 'raja'
          ? '#ca8a04'
          : isMilo
            ? '#0d9488'
            : '#334155';
    const icon = cat.id === 'rani' ? '👑' : isMilo ? '🎀' : '👼';

    if (run.kind === 'chase_bird') {
      if (run.subPhase === 'bird_chasing') {
        run.chaseElapsed += dt;
        const route = LAWN_BIRD_ROUTES[run.door];
        // If cat approaches within 2.0m while the bird's target is close to the cat, evade immediately!
        const curGap = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        const targetGap = Math.hypot(run.birdTarget.x - cat.position.x, run.birdTarget.z - cat.position.z);
        if (curGap < 2.1 && targetGap < 2.2) {
          const evade = this.pickEvadingRoutePoint(route, cat.position, run.birdPos, this.lawnSpotSeq++);
          run.birdTarget = { x: evade.x, y: GRASS_Y, z: evade.z };
        }

        // Bird hops briskly in playful parabolic flutter arcs across the green grass (>= 5.5s chase!)
        const hopSpeed = curGap < 2.2 ? 2.25 : 1.75;
        const dxB = run.birdTarget.x - run.birdPos.x;
        const dzB = run.birdTarget.z - run.birdPos.z;
        const distB = Math.hypot(dxB, dzB);
        run.birdHopProgress = (run.birdHopProgress + dt * 2.8) % 1;

        const birdChaseReady =
          (distB <= 0.14 && run.chaseElapsed >= MIN_OUTDOOR_CHASE_SEC && run.birdHopsLeft <= 1) ||
          run.chaseElapsed >= 7.2;

        if (birdChaseReady) {
          if (cat.id === 'raja') {
            // Now Raja is allowed to sprint in close from >= 1.5m away to gently catch the robin!
            run.subPhase = 'bird_pouncing';
            run.timer = 2.0;
            cat.state = 'walking';
            cat.statusLabel = 'Pouncing in to catch the robin! 🐦👼';
          } else {
            run.subPhase = 'bird_fly_away';
            run.timer = 1.5;
            callbacks.playSound?.('bird_chirp');
            cat.state = 'idle';
            cat.speed = 0;
            cat.statusLabel = 'Watching bird fly away! 🐦';
            callbacks.showBubble(
              cat.id,
              `${icon} ${cat.displayName}`,
              accent,
              cat.id === 'rani'
                ? 'Hmph — scared that bird clean into the clouds! 👑🐦'
                : 'Whoa — it flew right off! Great chase! 🐦👼',
              2.6
            );
          }
          return false;
        }

        if (distB <= 0.14) {
          run.birdPos.x = run.birdTarget.x;
          run.birdPos.z = run.birdTarget.z;
          run.birdHopsLeft = Math.max(0, run.birdHopsLeft - 1);
          const nextPt = this.pickEvadingRoutePoint(route, cat.position, run.birdPos, this.lawnSpotSeq++);
          run.birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
          callbacks.playSound?.('bird_chirp');
        } else {
          const stepB = Math.min(distB, hopSpeed * dt);
          run.birdPos.x += (dxB / distB) * stepB;
          run.birdPos.z += (dzB / distB) * stepB;
          run.birdYaw = Math.atan2(dxB, dzB);
        }

        // Cat chases briskly while keeping >= 1.55m trailing distance & routing cleanly around house!
        this.pursueOutdoorAtSafeGap(cat, run.birdPos, 1.9, MIN_OUTDOOR_CHASE_GAP_M, dt);
        // Enforce strict >= 1.55m separation AFTER both move so reported positions never drop under 1.5m!
        this.enforcePreySafeGap(run.birdPos, cat.position, MIN_OUTDOOR_CHASE_GAP_M);
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.24;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);
        return false;
      }

      if (run.subPhase === 'bird_pouncing') {
        run.timer -= dt;
        run.birdHopProgress = (run.birdHopProgress + dt * 3.5) % 1;
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.08;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);

        // Raja zooms cleanly right up to the robin to catch it!
        cat.state = 'walking';
        this.glideOutdoorAroundHouse(cat, { x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z }, 2.95, dt);
        const catchDist = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        if (catchDist <= 0.45 || run.timer <= 0) {
          run.subPhase = 'bird_caught';
          run.timer = 2.1;
          callbacks.playSound?.('bird_chirp');
          callbacks.playSound?.('meow_raja');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Caught the robin — letting it go gently! 🐦💛';
          callbacks.showBubble(
            'raja',
            '👼 Raja',
            '#ca8a04',
            'GOTCHA!! Caught the robin!! Do not worry, little birdie — just playing! Go on, fly free! 🐦💛👼',
            3.0
          );
        }
        return false;
      }

      if (run.subPhase === 'bird_caught') {
        run.timer -= dt;
        // Robin flutters harmlessly right in front of Raja's paws until he lets it go!
        run.birdPos.x = cat.position.x + Math.sin(cat.yaw) * 0.34;
        run.birdPos.z = cat.position.z + Math.cos(cat.yaw) * 0.34;
        run.birdPos.y = GRASS_Y + 0.04 + Math.abs(Math.sin(run.timer * 10)) * 0.05;
        run.birdYaw = cat.yaw + Math.PI;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);

        if (run.timer <= 0) {
          run.subPhase = 'bird_fly_away';
          run.timer = 1.6;
          run.birdYaw = cat.yaw;
          callbacks.playSound?.('bird_chirp');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Watching birdie fly free! 🐦👼';
          callbacks.showBubble(
            'raja',
            '👼 Raja',
            '#ca8a04',
            'Bye-bye, birdie!! Best game of tag ever!! 🐦👼',
            2.6
          );
        }
        return false;
      }

      if (run.subPhase === 'bird_fly_away') {
        run.timer -= dt;
        // Bird flaps straight up and away into the sky!
        run.birdPos.y += dt * 3.1;
        run.birdPos.x += Math.sin(run.birdYaw) * dt * 2.0;
        run.birdPos.z += Math.cos(run.birdYaw) * dt * 2.0;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);
        cat.faceToward({ x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z });

        if (run.timer <= 0) {
          this.releaseOutdoorCrittersFor(cat.id, callbacks);
          return true;
        }
        return false;
      }
    }

    // Cheeky British Garden Squirrel zig-zag chase (>= 5.5s, >= 1.5m gap!) -> Milo pounces in to catch & release!
    if (run.kind === 'chase_squirrel') {
      if (run.subPhase === 'squirrel_chasing') {
        run.chaseElapsed += dt;
        const route = LAWN_SQUIRREL_ROUTES[run.door];
        const curGap = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        const targetGap = Math.hypot(run.birdTarget.x - cat.position.x, run.birdTarget.z - cat.position.z);
        if (curGap < 2.15 && targetGap < 2.3) {
          const evade = this.pickEvadingRoutePoint(route, cat.position, run.birdPos, this.lawnSpotSeq++);
          run.birdTarget = { x: evade.x, y: GRASS_Y, z: evade.z };
        }

        const boundSpeed = curGap < 2.2 ? 2.55 : 2.15;
        const dxS = run.birdTarget.x - run.birdPos.x;
        const dzS = run.birdTarget.z - run.birdPos.z;
        const distS = Math.hypot(dxS, dzS);
        run.birdHopProgress = (run.birdHopProgress + dt * 4.4) % 1;

        const sqChaseReady =
          (distS <= 0.16 && run.chaseElapsed >= MIN_OUTDOOR_CHASE_SEC && run.birdHopsLeft <= 1) ||
          run.chaseElapsed >= 7.2;

        if (sqChaseReady) {
          if (isMilo) {
            // Now Milo is allowed to burst in close from >= 1.5m away to gently catch the squirrel!
            run.subPhase = 'squirrel_pouncing';
            run.timer = 2.0;
            cat.state = 'walking';
            cat.statusLabel = 'Pouncing in to catch the squirrel! 🐿️🎀';
          } else {
            const esc = LAWN_SQUIRREL_ESCAPE[run.door];
            run.birdTarget = { x: esc.x, y: GRASS_Y, z: esc.z };
            run.subPhase = 'squirrel_escape';
            run.timer = 1.65;
            callbacks.playSound?.('squirrel_chatter');
            cat.state = 'idle';
            cat.speed = 0;
            cat.statusLabel = 'Watching squirrel dart into the bushes! 🐿️';
            callbacks.showBubble(
              cat.id,
              `${icon} ${cat.displayName}`,
              accent,
              cat.id === 'rani'
                ? 'Hmph! Into the hedge it bolted — my lawn remains sovereign! 👑🐿️'
                : cat.id === 'raja'
                  ? 'Whoa — that squirrel is FAST! Straight into the bushes! 🐿️👼'
                  : 'Mrow. Intruder squirrel retreated into the hedge. Lawn secured. 🐿️👼',
              2.8
            );
          }
          return false;
        }

        if (distS <= 0.16) {
          run.birdPos.x = run.birdTarget.x;
          run.birdPos.z = run.birdTarget.z;
          run.birdHopsLeft = Math.max(0, run.birdHopsLeft - 1);
          const nextPt = this.pickEvadingRoutePoint(route, cat.position, run.birdPos, this.lawnSpotSeq++);
          run.birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
          callbacks.playSound?.('squirrel_chatter');
        } else {
          const stepS = Math.min(distS, boundSpeed * dt);
          run.birdPos.x += (dxS / distS) * stepS;
          run.birdPos.z += (dzS / distS) * stepS;
          run.birdYaw = Math.atan2(dxS, dzS);
        }

        // Pet sprints after the squirrel while keeping >= 1.55m trailing gap & staying clear of house/fridge!
        this.pursueOutdoorAtSafeGap(cat, run.birdPos, 2.2, MIN_OUTDOOR_CHASE_GAP_M, dt);
        // Enforce strict >= 1.55m separation AFTER both move so reported positions never drop under 1.5m!
        this.enforcePreySafeGap(run.birdPos, cat.position, MIN_OUTDOOR_CHASE_GAP_M);
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.18;
        callbacks.setGardenSquirrelState?.(true, run.birdPos, run.birdYaw, true);
        return false;
      }

      if (run.subPhase === 'squirrel_pouncing') {
        run.timer -= dt;
        run.birdHopProgress = (run.birdHopProgress + dt * 4.0) % 1;
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.06;
        callbacks.setGardenSquirrelState?.(true, run.birdPos, run.birdYaw, false);

        // Milo bursts cleanly right up to catch the squirrel!
        cat.state = 'walking';
        this.glideOutdoorAroundHouse(cat, { x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z }, 3.15, dt);
        const catchDist = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        if (catchDist <= 0.45 || run.timer <= 0) {
          run.subPhase = 'squirrel_caught';
          run.timer = 2.1;
          callbacks.playSound?.('squirrel_chatter');
          callbacks.playSound?.('bark_milo');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Caught the squirrel — letting it go! 🐿️🎀';
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            'YIP!! CAUGHT THE SQUIRREL!! Haha, got your fluffy tail — okay, you can go now, little buddy! 🐿️🎀',
            3.0
          );
        }
        return false;
      }

      if (run.subPhase === 'squirrel_caught') {
        run.timer -= dt;
        run.birdPos.x = cat.position.x + Math.sin(cat.yaw) * 0.34;
        run.birdPos.z = cat.position.z + Math.cos(cat.yaw) * 0.34;
        run.birdPos.y = GRASS_Y + Math.abs(Math.sin(run.timer * 12)) * 0.06;
        run.birdYaw = cat.yaw + Math.PI;
        callbacks.setGardenSquirrelState?.(true, run.birdPos, run.birdYaw, false);

        if (run.timer <= 0) {
          const esc = LAWN_SQUIRREL_ESCAPE[run.door];
          run.birdTarget = { x: esc.x, y: GRASS_Y, z: esc.z };
          run.subPhase = 'squirrel_escape';
          run.timer = 1.8;
          callbacks.playSound?.('squirrel_chatter');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Watching squirrel pal scamper free! 🐿️🎀';
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            'Run free, squirrel pal!! Same time tomorrow!! 🐿️🎀',
            2.6
          );
        }
        return false;
      }

      if (run.subPhase === 'squirrel_escape') {
        run.timer -= dt;
        const dxE = run.birdTarget.x - run.birdPos.x;
        const dzE = run.birdTarget.z - run.birdPos.z;
        const distE = Math.hypot(dxE, dzE);
        run.birdHopProgress = (run.birdHopProgress + dt * 5.2) % 1;
        if (distE > 0.08) {
          const stepE = Math.min(distE, 3.1 * dt);
          run.birdPos.x += (dxE / distE) * stepE;
          run.birdPos.z += (dzE / distE) * stepE;
          run.birdYaw = Math.atan2(dxE, dzE);
        }
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.22;
        callbacks.setGardenSquirrelState?.(distE > 0.14, run.birdPos, run.birdYaw, true);
        cat.faceToward({ x: run.birdTarget.x, y: GRASS_Y, z: run.birdTarget.z });

        if (run.timer <= 0 || distE <= 0.14) {
          this.releaseOutdoorCrittersFor(cat.id, callbacks);
          return true;
        }
        return false;
      }
    }

    // Grass Poo -> Yellow Flower (Raja/Billie), Red Rose (Rani), or Candy Stick (Milo!)
    if (run.subPhase === 'to_grass') {
      cat.state = 'walking';
      const arrived = this.glideOutdoorAroundHouse(cat, run.targetSpot, 1.45, dt);
      if (arrived) {
        cat.state = 'sitting';
        cat.speed = 0;
        cat.statusLabel = 'Having a poo on the grass...';
        callbacks.playSound?.('grass_rustle');
        callbacks.showBubble(
          cat.id,
          `${icon} ${cat.displayName}`,
          accent,
          cat.id === 'rani'
            ? 'Ahem — royal privacy on the lawn, please! 👑'
            : isMilo
              ? 'Quick puppy visit on the grass! 🎀'
              : 'Quick private visit on the grass...',
          2.6
        );
        run.subPhase = 'poo_squatting';
        run.timer = 2.8;
      }
      return false;
    }

    if (run.subPhase === 'poo_squatting') {
      run.timer -= dt;
      if (run.timer <= 0) {
        // Pop up Red Rose (Rani), Striped Candy Stick (Milo!), or Yellow Flower (Raja & Billie)!
        const flowerKind: GardenFlowerKind =
          cat.id === 'rani' ? 'red_rose' : isMilo ? 'candy_stick' : 'yellow_flower';
        this.spawnedFlowerSpots.push({ x: run.targetSpot.x, z: run.targetSpot.z });
        if (this.spawnedFlowerSpots.length > 64) {
          this.spawnedFlowerSpots.shift();
        }
        callbacks.spawnGardenFlower?.(flowerKind, run.targetSpot.x, run.targetSpot.z);
        callbacks.playSound?.('flower_pop');
        callbacks.showBubble(
          cat.id,
          `${icon} ${cat.displayName}`,
          accent,
          cat.id === 'rani'
            ? 'Naturally, Royalty leaves a small red rose behind! 🌹👑'
            : isMilo
              ? 'TA-DA!! My special striped candy stick popped right up!! 🍬🎀'
              : cat.id === 'raja'
                ? 'Ta-da! A little yellow flower popped right up! 🌼👼'
                : 'Mrow. Neat little yellow flower on the grass. 🌼👼',
          3.0
        );
        cat.state = 'walking';
        cat.statusLabel =
          cat.id === 'rani'
            ? 'Admiring her red rose! 🌹'
            : isMilo
              ? 'Admiring his striped candy stick! 🍬'
              : 'Admiring yellow flower! 🌼';
        run.subPhase = 'poo_admiring';
        run.timer = 1.4;
      }
      return false;
    }

    if (run.subPhase === 'poo_admiring') {
      const stepped = this.glideOutdoorAroundHouse(cat, run.stepAsideSpot, 1.25, dt);
      if (stepped) {
        cat.state = 'idle';
        cat.faceToward(run.targetSpot);
      }
      run.timer -= dt;
      return run.timer <= 0;
    }

    return true;
  }

  // ==================== 1b. INDEPENDENT BACK DOOR CAT FLAP TRIPS (RAJA, BILLIE & MILO!) ====================
  private updateCatFlapTrips(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    weather: WeatherKind,
    callbacks: ActivityCallbacks
  ): void {
    // Autonomous clear-day cat-flap grass trips for Raja, Billie & Milo (NEVER Queen Rani!)
    if (
      autonomyEnabled &&
      weather === 'clear' &&
      timeOfDay !== 'night' &&
      this.catFlapAutoCooldown <= 0 &&
      this.catFlapTrips.size === 0 &&
      this.gingerIntruderPhase === 'idle'
    ) {
      const candidates: CharacterAgent[] = [agents.raja, agents.billie];
      if (this.blanketPhase === 'idle' && this.guardPhase === 'idle') {
        candidates.push(agents.milo);
      }
      const eligible = candidates.filter(
        (c) => !c.onStairs && !c.inScriptOverride && !c.isOutdoors && c.floor === 0
      );
      if (eligible.length > 0) {
        const chosen = eligible[Math.floor(Math.random() * eligible.length)];
        if (this.triggerCatFlapTrip(chosen, grid, agents, allAgents, callbacks)) {
          this.catFlapAutoCooldown = 44 + Math.random() * 20;
        } else {
          this.catFlapAutoCooldown = 14;
        }
      } else {
        this.catFlapAutoCooldown = 12;
      }
    }

    for (const [catId, trip] of [...this.catFlapTrips.entries()]) {
      const cat = agents[catId];
      const icon = catId === 'milo' ? '🎀' : '👼';

      trip.hardTimeout -= dt;
      if (trip.hardTimeout <= 0) {
        this.finishCatFlapTrip(cat, callbacks);
        continue;
      }

      if (trip.phase === 'to_flap_in') {
        const nearFlap =
          cat.floor === 0 &&
          Math.hypot(cat.position.x - CAT_FLAP_INSIDE_POS.x, cat.position.z - CAT_FLAP_INSIDE_POS.z) < 0.75;
        if (nearFlap || cat.path.length === 0) {
          cat.stopWalking(false);
          cat.isOutdoors = true;
          cat.state = 'walking';
          cat.statusLabel = `Pushing out through cat flap! ${icon}`;
          callbacks.setCatFlapOpen?.(-1);
          callbacks.playSound?.('cat_flap');
          this.catFlapCloseTimer = 0.75;
          trip.phase = 'pushing_out';
          trip.hardTimeout = 26;
        }
        continue;
      }

      if (trip.phase === 'pushing_out') {
        const out = this.glideAgentToward(cat, CAT_FLAP_OUTSIDE_POS, 1.45, dt);
        if (out) {
          trip.outdoorRun = this.createOutdoorActivityRun(
            cat,
            'back',
            trip.preferredActivity,
            callbacks
          );
          trip.phase = 'outside_activity';
          trip.hardTimeout = 48;
        }
        continue;
      }

      if (trip.phase === 'outside_activity') {
        let done = true;
        if (trip.outdoorRun) {
          done = this.stepOutdoorActivityRun(dt, cat, trip.outdoorRun, callbacks);
        }
        if (done || weather !== 'clear' || timeOfDay === 'night') {
          this.releaseOutdoorCrittersFor(cat.id, callbacks);
          trip.outdoorRun = null;
          trip.phase = 'to_flap_out';
          cat.state = 'walking';
          cat.statusLabel = `Trotting back to the cat flap! ${icon}`;
          trip.hardTimeout = 28;
        }
        continue;
      }

      if (trip.phase === 'to_flap_out') {
        const atOuterFlap = this.glideOutdoorAroundHouse(cat, CAT_FLAP_OUTSIDE_POS, 1.45, dt);
        if (atOuterFlap) {
          callbacks.setCatFlapOpen?.(1);
          callbacks.playSound?.('cat_flap');
          this.catFlapCloseTimer = 0.75;
          trip.phase = 'pushing_in';
          cat.statusLabel = `Pushing back in through cat flap! ${icon}`;
        }
        continue;
      }

      if (trip.phase === 'pushing_in') {
        const backInside = this.glideAgentToward(cat, CAT_FLAP_INSIDE_POS, 1.45, dt);
        if (backInside) {
          this.finishCatFlapTrip(cat, callbacks);
          cat.statusLabel = `Back in Kitchen via cat flap ${icon}`;
        }
      }
    }
  }

  private finishCatFlapTrip(cat: CharacterAgent, callbacks: ActivityCallbacks): void {
    this.releaseOutdoorCrittersFor(cat.id, callbacks);
    if (cat.isOutdoors) {
      cat.isOutdoors = false;
      cat.floor = 0;
      cat.position = { ...CAT_FLAP_INSIDE_POS };
    }
    cat.state = 'idle';
    cat.speed = 0;
    cat.clearScriptOverride();
    callbacks.setCatFlapOpen?.(0);
    this.catFlapTrips.delete(cat.id as CatFlapPetId);
  }

  private teardownCatFlapTrips(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    for (const catId of [...this.catFlapTrips.keys()]) {
      this.finishCatFlapTrip(agents[catId], callbacks);
    }
    this.catFlapCloseTimer = 0;
    callbacks.setCatFlapOpen?.(0);
  }

  // ==================== 1c. GINGER INTRUDER CAT, KITCHEN PANIC ESCAPE & BILLIE POLICE-HALO ESCORT ====================
  private updateGingerIntruder(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { ginger, billie } = agents;
    if (!ginger) return;

    // Keep any Kitchen refugees recoiling/sprinting to Living Room cover & quivering until Billie finishes ejecting Ginger!
    if (this.kitchenRefugees.size > 0) {
      this.updateKitchenRefugees(dt, grid, agents, allAgents);
    }

    // Continuously watch for ANY household resident (Kandy, Rani, Raja, Milo) who walks into the Kitchen
    // at ANY point while Ginger is inside or while Officer Billie's Police Alert is active!
    const gingerInsideKitchen =
      this.gingerIntruderPhase === 'to_bowls' ||
      this.gingerIntruderPhase === 'eating_bowls' ||
      this.gingerIntruderPhase === 'billie_sniffing' ||
      this.gingerIntruderPhase === 'billie_intercepting' ||
      this.gingerIntruderPhase === 'telling_off' ||
      this.gingerIntruderPhase === 'escorting_to_flap' ||
      this.gingerIntruderPhase === 'exiting_flap';
    const policeAlertOngoing =
      this.gingerIntruderPhase === 'billie_sniffing' ||
      this.gingerIntruderPhase === 'billie_intercepting' ||
      this.gingerIntruderPhase === 'telling_off' ||
      this.gingerIntruderPhase === 'escorting_to_flap' ||
      this.gingerIntruderPhase === 'exiting_flap';
    // Guarantee Billie's spinning red-and-blue Police Halo stays locked ON throughout the entire alert until Ginger exits!
    if (policeAlertOngoing && !this.billiePoliceDutyFinished) {
      billie.isSecurityMode = true;
      billie.inScriptOverride = true;
    }
    if (gingerInsideKitchen) {
      this.evacuateKitchenResidents(grid, registry, agents, allAgents, callbacks, policeAlertOngoing);
    }

    if (this.gingerIntruderPhase === 'idle') {
      // STRICT RULE: Autonomously, Ginger ONLY visits when Billie is NOT in the Kitchen!
      const billieInKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
      if (
        autonomyEnabled &&
        timeOfDay !== 'night' &&
        this.gingerAutoCooldown <= 0 &&
        !billieInKitchen &&
        !billie.isOutdoors &&
        !billie.onStairs &&
        !billie.inScriptOverride &&
        this.catFlapTrips.size === 0
      ) {
        if (this.triggerGingerIntruder(grid, registry, agents, allAgents, callbacks)) {
          this.gingerAutoCooldown = 58 + Math.random() * 22;
        } else {
          this.gingerAutoCooldown = 16;
        }
      }
      return;
    }

    this.gingerHardTimeout -= dt;
    if (this.gingerHardTimeout <= 0) {
      this.teardownGingerIntruder(agents, callbacks);
      return;
    }

    if (this.gingerIntruderPhase === 'waiting_billie_exit') {
      const stillInKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
      if (!stillInKitchen && !billie.onStairs) {
        billie.clearScriptOverride();
        ginger.state = 'walking';
        ginger.statusLabel = 'Sneaking toward the cat flap... 🐱';
        this.gingerIntruderPhase = 'approaching_flap';
        this.gingerHardTimeout = 48;
      } else if (billie.path.length === 0 && !billie.onStairs) {
        const exitTile =
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 0, x: 13, z: 5 },
            allAgents,
            billie.id,
            3
          ) ?? { floor: 0 as const, x: 13, z: 5 };
        billie.walkToTile(grid, exitTile, 'Strolling into the Living Room', allAgents);
      }
      return;
    }

    if (this.gingerIntruderPhase === 'approaching_flap') {
      // Double-check Billie hasn't wandered back into the Kitchen right before Ginger pushes through!
      if (billie.floor === 0 && billie.currentRoom === 'kitchen' && !billie.onStairs) {
        if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);
        const exitTile =
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 0, x: 13, z: 5 },
            allAgents,
            billie.id,
            3
          ) ?? { floor: 0 as const, x: 13, z: 5 };
        billie.inScriptOverride = true;
        billie.walkToTile(grid, exitTile, 'Strolling into the Living Room', allAgents);
        this.gingerIntruderPhase = 'waiting_billie_exit';
        return;
      }

      const atFlap = this.glideAgentToward(ginger, CAT_FLAP_OUTSIDE_POS, 1.35, dt);
      if (atFlap) {
        callbacks.setCatFlapOpen?.(1);
        callbacks.playSound?.('cat_flap');
        this.catFlapCloseTimer = 0.75;
        ginger.statusLabel = 'Sneaking in through the cat flap! 🐱';
        this.gingerIntruderPhase = 'entering_flap';
      }
      return;
    }

    if (this.gingerIntruderPhase === 'entering_flap') {
      const inside = this.glideAgentToward(ginger, CAT_FLAP_INSIDE_POS, 1.4, dt);
      if (inside) {
        ginger.isOutdoors = false;
        ginger.floor = 0;
        const catBowls = registry
          .getAll()
          .find((o) => o.def.defId === 'pet_bowls' && o.floor === 0);
        if (!catBowls) {
          this.teardownGingerIntruder(agents, callbacks);
          return;
        }
        const bowlSlot = registry.resolveSlots(catBowls, 'cat')[0];
        const targetTile =
          bowlSlot?.approachTile ??
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 0, x: catBowls.x, z: Math.max(0, catBowls.z - 1) },
            allAgents,
            ginger.id,
            2
          );
        if (!targetTile || !ginger.walkToTile(grid, targetTile, 'Sneaking to the cat bowls! 🐱', allAgents)) {
          this.teardownGingerIntruder(agents, callbacks);
          return;
        }

        // The moment Ginger enters the Kitchen, any Kandy/Rani/Raja/Milo in the Kitchen PANICS & RUNS
        // shouting into the Living Room to hide behind the sofa or next to the Front Door and quiver!
        this.evacuateKitchenResidents(grid, registry, agents, allAgents, callbacks);

        this.gingerIntruderPhase = 'to_bowls';
        this.gingerHardTimeout = 30;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'to_bowls') {
      if (ginger.path.length === 0) {
        ginger.stopWalking(false);
        ginger.state = 'eating';
        ginger.statusLabel = 'Sneakily eating the cat bowls! 🐱';
        const catBowls = registry.getAll().find((o) => o.def.defId === 'pet_bowls');
        if (catBowls) {
          ginger.faceToward(tileToWorld(catBowls.x, catBowls.z, 0));
        }
        callbacks.showBubble(
          'ginger',
          '🐱 Ginger Intruder',
          '#ea580c',
          'Mmmm!! Free deluxe cat biscuits!! 😸',
          3.0
        );
        callbacks.playSound?.('meow_ginger');
        this.gingerIntruderPhase = 'eating_bowls';
        this.gingerTimer = this.kitchenRefugees.size > 0 ? 0.5 : 0.85;
        this.gingerHardTimeout = 48;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'eating_bowls') {
      this.gingerTimer -= dt;
      if (this.gingerTimer <= 0 && !billie.onStairs && !billie.isOutdoors) {
        if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);
        billie.inScriptOverride = true;
        billie.isSecurityMode = true; // Transforms Billie's halo into blazing fast-spinning Police Red & Blue Halo!
        billie.speedMultiplier = 1.85; // Sprints fast to confront the Ginger Intruder!
        callbacks.setPoliceSiren?.(true); // Continuous Police Siren ON!
        callbacks.playSound?.('security_alert');
        callbacks.playSound?.('meow_billie');

        const inKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
        this.billieDetectedFromOutsideKitchen = !inKitchen;

        billie.stopWalking(false);
        billie.state = 'talking';
        billie.statusLabel = 'POLICE MODE: Intruder in Kitchen!! 🚨🚓';
        callbacks.showBubble(
          'billie',
          '🚨 Officer Billie',
          '#1d4ed8',
          this.kitchenRefugees.size > 0
            ? '🚨 INTRUDER ALERT!! Stand back — Officer Billie rolling in HOT!! 🚓'
            : '🚨 Sniff... sniff... INTRUDER SMELL IN THE KITCHEN!! Police Mode ENGAGED!! 🚓',
          3.2
        );
        this.gingerIntruderPhase = 'billie_sniffing';
        this.gingerTimer = 0.65;
        this.gingerHardTimeout = 50;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'billie_sniffing') {
      this.gingerTimer -= dt;
      if (this.gingerTimer <= 0) {
        billie.speedMultiplier = 1.85;
        const intercept =
          findNearestUnoccupiedWalkableTile(grid, ginger.getCurrentTile(), allAgents, billie.id, 3) ??
          { floor: 0 as const, x: 4, z: 8 };
        billie.walkToTile(
          grid,
          intercept,
          'POLICE MODE: Sprinting to Ginger Intruder!! 🚨🚓',
          allAgents
        );
        this.gingerIntruderPhase = 'billie_intercepting';
        this.gingerHardTimeout = 48;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'billie_intercepting') {
      const dist = Math.hypot(
        billie.position.x - ginger.position.x,
        billie.position.z - ginger.position.z
      );
      if (
        billie.floor === 0 &&
        (dist <= 1.35 || (billie.path.length === 0 && !billie.onStairs && billie.currentRoom === 'kitchen'))
      ) {
        billie.stopWalking(false);
        billie.state = 'talking';
        billie.faceToward(ginger.position);
        billie.statusLabel = 'Giving Ginger Intruder a stern warning! 🚨';

        ginger.stopWalking(true);
        ginger.isStartled = true;
        ginger.faceToward(billie.position);
        ginger.statusLabel = 'Caught red-pawed by Officer Billie! 🙀';

        callbacks.playSound?.('meow_billie');
        callbacks.playSound?.('startle_yelp');
        callbacks.playSound?.('meow_ginger');
        callbacks.showBubble(
          'billie',
          '🚨 Officer Billie',
          '#1d4ed8',
          '🚨 HMPH!! Out! Now! These bowls are strictly household VIPs ONLY!! 🚓',
          3.0
        );
        callbacks.showBubble(
          'ginger',
          '🐱 Ginger Intruder',
          '#ea580c',
          'YIKES!! That flashing police halo!! Alright, alright — I’m leaving!! 🙀',
          2.6
        );
        this.gingerIntruderPhase = 'telling_off';
        this.gingerTimer = 1.75;
        this.gingerHardTimeout = 28;
      } else if (billie.path.length === 0 && !billie.onStairs) {
        billie.speedMultiplier = 1.85;
        const retry =
          findNearestUnoccupiedWalkableTile(grid, ginger.getCurrentTile(), allAgents, billie.id, 3) ??
          { floor: 0 as const, x: 4, z: 8 };
        billie.walkToTile(
          grid,
          retry,
          'POLICE MODE: Sprinting to Ginger Intruder!! 🚨🚓',
          allAgents
        );
      }
      return;
    }

    if (this.gingerIntruderPhase === 'telling_off') {
      billie.faceToward(ginger.position);
      ginger.faceToward(billie.position);
      this.gingerTimer -= dt;
      if (this.gingerTimer <= 0) {
        ginger.isStartled = false;
        const flapApproach =
          findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, ginger.id, 2) ??
          CAT_FLAP_IN_TILE;
        ginger.walkToTile(grid, flapApproach, 'Being escorted out the cat flap! 🙀', allAgents);
        // Billie escorts right behind the intruder to the Back Door!
        billie.speedMultiplier = 1.45;
        const escortTile: TileCoord = { floor: 0, x: 6, z: 8 };
        billie.walkToTile(grid, escortTile, 'Escorting ginger intruder out! 🚨🚓', allAgents);
        this.gingerIntruderPhase = 'escorting_to_flap';
        this.gingerHardTimeout = 24;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'escorting_to_flap') {
      const gingerAtFlap =
        ginger.floor === 0 &&
        Math.hypot(ginger.position.x - CAT_FLAP_INSIDE_POS.x, ginger.position.z - CAT_FLAP_INSIDE_POS.z) < 0.85;
      if (!gingerAtFlap && ginger.path.length === 0) {
        this.glideAgentToward(ginger, CAT_FLAP_INSIDE_POS, 1.55, dt);
        return;
      }
      if (gingerAtFlap) {
        ginger.stopWalking(false);
        ginger.isOutdoors = true;
        ginger.state = 'walking';
        ginger.statusLabel = 'Scrambling out the cat flap! 🙀';
        callbacks.setCatFlapOpen?.(-1);
        callbacks.playSound?.('cat_flap');
        this.catFlapCloseTimer = 0.75;

        billie.faceToward(CAT_FLAP_OUTSIDE_POS);
        billie.statusLabel = 'Guarding cat flap — intruder evicted! 🚨';
        callbacks.showBubble(
          'billie',
          '🚨 Officer Billie',
          '#1d4ed8',
          'And stay out! Bowls & perimeter secured. 👼🚓',
          3.0
        );
        callbacks.playSound?.('meow_billie');
        this.gingerIntruderPhase = 'exiting_flap';
      }
      return;
    }

    if (this.gingerIntruderPhase === 'exiting_flap') {
      const outside = this.glideAgentToward(ginger, CAT_FLAP_OUTSIDE_POS, 1.65, dt);
      if (outside) {
        // Ginger is EJECTED out of the house! Immediately revert Billie's Police Halo & stop Siren,
        // release all quivering Kitchen refugees, and have downstairs household members thank/praise Billie!
        this.completeBilliePoliceDuty(agents, callbacks);
        ginger.statusLabel = 'Running away from Officer Billie! 🙀';
        this.gingerIntruderPhase = 'fleeing_away';
      }
      return;
    }

    if (this.gingerIntruderPhase === 'fleeing_away') {
      const gone = this.glideAgentToward(ginger, GINGER_FLEE_POS, 2.25, dt);
      if (gone) {
        this.teardownGingerIntruder(agents, callbacks, false);
      }
    }
  }

  private evacuateKitchenResidents(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    walkedInDuringAlert = false
  ): void {
    const candidates: IntruderWitnessId[] = ['kandy', 'rani', 'raja', 'milo'];
    for (const id of candidates) {
      if (this.kitchenRefugees.has(id)) continue;
      const agent = agents[id];
      if (
        agent.isOutdoors ||
        agent.onStairs ||
        agent.inFreeformMotion ||
        agent.floor !== 0 ||
        agent.currentRoom !== 'kitchen'
      ) {
        continue;
      }

      // Cleanly stop whatever they were doing in/heading into the Kitchen before bolting back to safety!
      if (id === 'kandy' && this.coffeePhase !== 'idle') {
        this.teardownKandyCoffee(agents, callbacks);
      }
      if (id === 'kandy' && this.smokePhase !== 'idle') {
        this.teardownSmokeBreak(agents);
      }
      if (id === 'kandy' && this.kandyTidyingPropId) {
        this.kandyTidyingPropId = null;
        this.kandyTidyTimeout = 0;
      }
      if (id === 'kandy' && (this.rajaTpPhase === 'kandy_to_mess' || this.rajaTpPhase === 'kandy_cleaning')) {
        this.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (
        (id === 'kandy' || id === 'rani') &&
        this.doorPhase === 'summoning' &&
        this.activeDoor === 'back'
      ) {
        this.teardownDoorService(agents, callbacks, grid);
      }
      if (
        this.laserPhase !== 'idle' &&
        (id === 'kandy' || id === 'raja' || (id === 'rani' && this.laserPhase === 'rani_tease'))
      ) {
        this.teardownRajaLaserFrenzy(agents, callbacks);
      }
      if (this.guardPhase !== 'idle' && (id === 'milo' || this.guardThief?.id === id)) {
        this.teardownMiloGuard(agents, registry, callbacks, grid);
      }
      if (id === 'milo' && this.blanketPhase !== 'idle') {
        this.teardownBlanketRoutine(agents, registry, callbacks, grid);
      }
      if (
        this.teddyPhase !== 'idle' &&
        (id === 'milo' || (id === 'kandy' && this.teddyPhase === 'caught_spray'))
      ) {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
      if (id === 'raja' || id === 'milo') {
        const trip = this.catFlapTrips.get(id);
        if (trip && trip.phase === 'to_flap_in') {
          this.catFlapTrips.delete(id);
          agent.clearScriptOverride();
        }
      }
      if (agent.getActiveSlot()) {
        agent.vacateActiveSlot(grid, allAgents);
      }

      const hideSpot = this.pickKitchenRefugeeHideSpot(grid, registry, allAgents, agent.id);
      if (!hideSpot) continue;

      if (walkedInDuringAlert) {
        // Walked into the Kitchen mid-alert -> STOP DEAD in their tracks, act scared & shake briefly, then bolt back!
        agent.stopWalking(true);
        agent.inScriptOverride = true;
        agent.isStartled = true;
        agent.speedMultiplier = 1.0;
        if (agents.ginger) {
          agent.faceToward(agents.ginger.position);
        }
        agent.statusLabel = 'Startled by intruder & police alert! 😱';
        this.kitchenRefugees.set(id, {
          spotKind: hideSpot.spotKind,
          hideTile: hideSpot.hideTile,
          arrived: false,
          recoilTimer: 0.3,
          walkedInDuringAlert: true,
        });
      } else {
        const label =
          hideSpot.spotKind === 'sofa'
            ? 'Running behind the sofa! 🙀'
            : 'Running to the front door! 🙀';
        if (!agent.walkToTile(grid, hideSpot.hideTile, label, allAgents)) continue;

        agent.inScriptOverride = true;
        agent.speedMultiplier = 1.65; // Sprint frantically out of the Kitchen!
        this.kitchenRefugees.set(id, {
          spotKind: hideSpot.spotKind,
          hideTile: hideSpot.hideTile,
          arrived: false,
          recoilTimer: 0,
          walkedInDuringAlert: false,
        });
      }

      const meta = INTRUDER_WITNESS_META[id];
      callbacks.showBubble(
        id,
        meta.label,
        meta.color,
        pickIntruderPanicLine(id, walkedInDuringAlert),
        3.4
      );
      callbacks.playSound?.('startle_yelp');
      if (meta.sfx) callbacks.playSound?.(meta.sfx);
    }
  }

  private pickKitchenRefugeeHideSpot(
    grid: NavGrid,
    registry: WorldRegistry,
    allAgents: readonly CharacterAgent[],
    selfId: string
  ): { spotKind: 'sofa' | 'front_door'; hideTile: TileCoord } | null {
    const claimed = new Set(
      [...this.kitchenRefugees.values()].map((r) => `${r.hideTile.x},${r.hideTile.z}`)
    );

    // Build sofa-hide candidates: dynamically check directly behind navy_sofa backrest first (if moved away from wall),
    // then the cozy shielded corner nook right beside the sofa & behind the armchair!
    const sofaCandidates: TileCoord[] = [];
    const sofa = registry.getAll().find((o) => o.def.defId === 'navy_sofa' && o.floor === 0);
    if (sofa) {
      const { w, h } = getRotatedFootprint(sofa.def, sofa.rotation);
      // Tiles immediately behind the backrest depending on rotation
      if (sofa.rotation === 0) {
        for (let dx = 0; dx < w; dx++) {
          sofaCandidates.push({ floor: 0, x: sofa.x + dx, z: sofa.z + h });
        }
      } else if (sofa.rotation === 180) {
        for (let dx = 0; dx < w; dx++) {
          sofaCandidates.push({ floor: 0, x: sofa.x + dx, z: sofa.z - 1 });
        }
      } else if (sofa.rotation === 90) {
        for (let dz = 0; dz < h; dz++) {
          sofaCandidates.push({ floor: 0, x: sofa.x - 1, z: sofa.z + dz });
        }
      } else {
        for (let dz = 0; dz < h; dz++) {
          sofaCandidates.push({ floor: 0, x: sofa.x + w, z: sofa.z + dz });
        }
      }
      // Shielded corner nook immediately beside the sofa backrest (default layout where sofa sits flush on South wall!)
      sofaCandidates.push(
        { floor: 0, x: Math.max(10, sofa.x - 1), z: Math.min(13, sofa.z + 1) },
        { floor: 0, x: Math.max(10, sofa.x - 1), z: sofa.z },
        { floor: 0, x: Math.max(10, sofa.x - 2), z: Math.min(13, sofa.z + 1) },
        { floor: 0, x: Math.max(10, sofa.x - 2), z: sofa.z }
      );
    }
    sofaCandidates.push(
      { floor: 0, x: 13, z: 13 },
      { floor: 0, x: 13, z: 12 },
      { floor: 0, x: 12, z: 13 },
      { floor: 0, x: 12, z: 12 },
      { floor: 0, x: 13, z: 11 },
      { floor: 0, x: 14, z: 11 },
      { floor: 0, x: 15, z: 11 }
    );

    const frontDoorCandidates: TileCoord[] = [
      { floor: 0, x: 23, z: 1 },
      { floor: 0, x: 24, z: 1 },
      { floor: 0, x: 23, z: 2 },
      { floor: 0, x: 24, z: 2 },
      { floor: 0, x: 22, z: 2 },
      { floor: 0, x: 24, z: 3 },
    ];

    const preferSofa = this.refugeeHideSpotSeq++ % 2 === 0;
    const groups: Array<{ spotKind: 'sofa' | 'front_door'; list: TileCoord[] }> = preferSofa
      ? [
          { spotKind: 'sofa', list: sofaCandidates },
          { spotKind: 'front_door', list: frontDoorCandidates },
        ]
      : [
          { spotKind: 'front_door', list: frontDoorCandidates },
          { spotKind: 'sofa', list: sofaCandidates },
        ];

    for (const grp of groups) {
      for (const tile of grp.list) {
        const key = `${tile.x},${tile.z}`;
        if (claimed.has(key)) continue;
        if (!grid.isWalkable(tile.floor, tile.x, tile.z)) continue;
        // Double-check tile is inside Living Room (x >= 10) and not occupied by another refugee
        if (tile.x < 10) continue;
        const nearFree = findNearestUnoccupiedWalkableTile(grid, tile, allAgents, selfId, 0);
        if (nearFree) {
          return { spotKind: grp.spotKind, hideTile: nearFree };
        }
      }
    }

    // Fallback to any walkable tile near sofa or front door
    for (const grp of groups) {
      for (const tile of grp.list) {
        if (tile.x >= 10 && grid.isWalkable(tile.floor, tile.x, tile.z)) {
          return { spotKind: grp.spotKind, hideTile: tile };
        }
      }
    }
    return null;
  }

  private updateKitchenRefugees(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[]
  ): void {
    const kitchenDoorPos = { x: 5.0, y: 0, z: 3.5 };
    for (const [id, ref] of this.kitchenRefugees) {
      const agent = agents[id];

      // Brief startled freeze/recoil when someone strolled into the Kitchen mid-alert before bolting back!
      if (ref.recoilTimer > 0) {
        ref.recoilTimer -= dt;
        agent.speed = 0;
        agent.state = 'idle';
        agent.isStartled = true;
        if (agents.ginger) agent.faceToward(agents.ginger.position);
        if (ref.recoilTimer <= 0) {
          agent.isStartled = false;
          agent.speedMultiplier = 1.65;
          const retry =
            findNearestUnoccupiedWalkableTile(grid, ref.hideTile, allAgents, agent.id, 3) ??
            ref.hideTile;
          ref.hideTile = retry.x >= 10 ? retry : ref.hideTile;
          agent.walkToTile(
            grid,
            ref.hideTile,
            ref.spotKind === 'sofa'
              ? 'Running behind the sofa! 🙀'
              : 'Running to the front door! 🙀',
            allAgents
          );
        }
        continue;
      }

      if (!ref.arrived) {
        if (agent.path.length === 0 && !agent.onStairs) {
          const targetWorld = tileToWorld(ref.hideTile.x, ref.hideTile.z, 0);
          const dist = Math.hypot(
            agent.position.x - targetWorld.x,
            agent.position.z - targetWorld.z
          );
          if (agent.currentRoom !== 'living_room' || dist > 1.35) {
            const retry =
              findNearestUnoccupiedWalkableTile(grid, ref.hideTile, allAgents, agent.id, 3) ??
              ref.hideTile;
            if (retry.x >= 10) {
              ref.hideTile = retry;
              agent.speedMultiplier = 1.65;
              agent.walkToTile(
                grid,
                retry,
                ref.spotKind === 'sofa'
                  ? 'Running behind the sofa! 🙀'
                  : 'Running to the front door! 🙀',
                allAgents
              );
              continue;
            }
          }

          // Reached hiding spot behind sofa or next to Front Door -> QUIVER & wait for Billie!
          ref.arrived = true;
          agent.speedMultiplier = 1.0;
          agent.speed = 0;
          agent.state = 'idle';
          agent.isStartled = true;
          agent.faceToward(kitchenDoorPos);
          agent.statusLabel =
            ref.spotKind === 'sofa'
              ? 'Quivering behind sofa — waiting for Billie! 😰'
              : 'Quivering by front door — waiting for Billie! 😰';
        }
      } else {
        agent.speed = 0;
        agent.state = 'idle';
        agent.isStartled = true;
        agent.faceToward(kitchenDoorPos);
      }
    }
  }

  private completeBilliePoliceDuty(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    if (this.billiePoliceDutyFinished) return;
    this.billiePoliceDutyFinished = true;

    const { billie } = agents;
    // Revert Billie's Police Halo back to normal gold halo, stop Police Siren & resume normal behavior!
    callbacks.setPoliceSiren?.(false);
    billie.isSecurityMode = false;
    billie.speedMultiplier = 1.0;
    billie.clearScriptOverride();
    billie.statusLabel = 'Intruder ejected — back to normal! 👼';

    // Release every Kitchen refugee from quivering & queue heartfelt praise for Billie!
    const fleeingIds = new Set<IntruderWitnessId>(this.kitchenRefugees.keys());
    let delayStep = 0;
    for (const id of fleeingIds) {
      const agent = agents[id];
      agent.isStartled = false;
      agent.speedMultiplier = 1.0;
      agent.clearScriptOverride();
      agent.faceToward(billie.position);
      agent.statusLabel = 'Relieved — praising Officer Billie! 💙';
      this.pendingBilliePraises.push({
        delay: delayStep,
        id,
        wasFleeingKitchen: true,
      });
      delayStep += 0.22;
    }
    this.kitchenRefugees.clear();

    // Any OTHER downstairs household members (cats, Milo, or Kandy on Floor 0) thank Billie for his duties!
    const allWitnesses: IntruderWitnessId[] = ['kandy', 'rani', 'raja', 'milo'];
    for (const id of allWitnesses) {
      if (fleeingIds.has(id)) continue;
      const agent = agents[id];
      if (!agent.isOutdoors && !agent.onStairs && agent.floor === 0) {
        this.pendingBilliePraises.push({
          delay: delayStep,
          id,
          wasFleeingKitchen: false,
        });
        delayStep += 0.22;
      }
    }
  }

  private teardownGingerIntruder(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    clearPraises = true
  ): void {
    const { ginger, billie } = agents;
    callbacks.setPoliceSiren?.(false);
    if (ginger) {
      ginger.stopWalking(true);
      ginger.state = 'idle';
      ginger.isOutdoors = true;
      ginger.position = { ...GINGER_SPAWN_POS };
      ginger.clearScriptOverride();
    }
    if (this.gingerIntruderPhase !== 'idle' && !this.billiePoliceDutyFinished) {
      if (!billie.onStairs) billie.stopWalking(true);
      if (billie.state === 'talking') billie.state = 'idle';
      billie.isSecurityMode = false;
      billie.speedMultiplier = 1.0;
      billie.clearScriptOverride();
    }
    for (const id of this.kitchenRefugees.keys()) {
      const agent = agents[id];
      if (!agent.onStairs) agent.stopWalking(true);
      agent.isStartled = false;
      agent.speedMultiplier = 1.0;
      agent.clearScriptOverride();
    }
    this.kitchenRefugees.clear();
    if (clearPraises) {
      this.pendingBilliePraises = [];
    }
    callbacks.setCatFlapOpen?.(0);
    this.gingerVisible = false;
    this.gingerIntruderPhase = 'idle';
    this.billiePoliceDutyFinished = false;
    this.gingerTimer = 0;
    this.gingerHardTimeout = 0;
  }

  // ==================== 2. MILO NIGHT / MORNING BLANKET ROUTINE ====================
  private updateMiloBlanketRoutine(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { milo } = agents;

    if (this.blanketPhase === 'idle') {
      if (this.guardPhase !== 'idle' || milo.onStairs || milo.inScriptOverride) return;
      const blanket = registry.getAll().find((o) => o.def.defId === 'milo_blanket');
      if (!blanket) return;

      // Ensure home position is recorded for Floor 0
      if (blanket.floor === 0 && !this.miloItemHomes.has(blanket.instanceId)) {
        this.miloItemHomes.set(blanket.instanceId, {
          instanceId: blanket.instanceId,
          defId: 'milo_blanket',
          floor: 0,
          x: blanket.x,
          z: blanket.z,
          rotation: blanket.rotation,
        });
      }

      if (timeOfDay === 'night' && blanket.floor === 0) {
        const approach =
          registry.resolveSlots(blanket, 'dog')[0]?.approachTile ??
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: blanket.floor, x: blanket.x, z: blanket.z },
            allAgents,
            milo.id,
            2
          );
        if (approach && milo.walkToTile(grid, approach, 'Fetching blanket for bedtime! 🎀', allAgents)) {
          this.blanketPhase = 'to_blanket_down';
          this.blanketHardTimeout = 35;
          this.carriedBlanketMeta = {
            instanceId: blanket.instanceId,
            defId: 'milo_blanket',
            floor: blanket.floor,
            x: blanket.x,
            z: blanket.z,
            rotation: blanket.rotation,
          };
          milo.inScriptOverride = true;
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            'Bedtime! Taking my blanket up to Bedroom 1! 🎀',
            3.0
          );
          callbacks.playSound?.('bark_milo');
        }
      } else if (timeOfDay !== 'night' && blanket.floor === 1) {
        // Morning / daytime: bring blanket back downstairs to original Living Room starting spot!
        if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);
        const approach =
          registry.resolveSlots(blanket, 'dog')[0]?.approachTile ??
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: blanket.floor, x: blanket.x, z: blanket.z },
            allAgents,
            milo.id,
            2
          );
        if (approach && milo.walkToTile(grid, approach, 'Bringing blanket back downstairs! 🎀', allAgents)) {
          this.blanketPhase = 'to_blanket_up';
          this.blanketHardTimeout = 35;
          this.carriedBlanketMeta = this.miloItemHomes.get(blanket.instanceId) ?? {
            instanceId: blanket.instanceId,
            defId: 'milo_blanket',
            floor: 0,
            x: 13,
            z: 0,
            rotation: 0,
          };
          milo.inScriptOverride = true;
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            'Morning!! Bringing my blanket back downstairs! 🎀',
            3.0
          );
          callbacks.playSound?.('bark_milo');
        }
      }
      return;
    }

    this.blanketHardTimeout -= dt;
    if (this.blanketHardTimeout <= 0) {
      this.teardownBlanketRoutine(agents, registry, callbacks);
      return;
    }

    if (this.blanketPhase === 'to_blanket_down' && milo.path.length === 0) {
      const meta = this.carriedBlanketMeta;
      if (!meta) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(meta.instanceId);
      });
      callbacks.playSound?.('item_pickup');
      milo.carriedItem = 'milo_blanket';
      // Carry up to the wide-open center floor of Bedroom 1 (20, 4) — well clear of the bed & walls!
      // Walk Milo to the adjacent approach tile (dropTile.x, dropTile.z + 1) so he NEVER drops it under his own paws!
      const { dropTile, approachTile } = this.pickUpstairsBlanketSpots(grid, allAgents, milo.id);
      this.upstairsBlanketDropTile = dropTile;
      if (!milo.walkToTile(grid, approachTile, 'Carrying blanket up to Bedroom 1 🎀', allAgents)) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      this.blanketPhase = 'carrying_up';
      this.blanketHardTimeout = 35;
      return;
    }

    if (this.blanketPhase === 'carrying_up' && milo.path.length === 0 && milo.floor === 1) {
      const meta = this.carriedBlanketMeta;
      if (meta) {
        const preferredDrop = this.upstairsBlanketDropTile ?? { floor: 1 as const, x: 20, z: 4 };
        const miloTile = milo.getCurrentTile();
        let dropTile: TileCoord = preferredDrop;
        // Never drop the blanket onto the exact tile Milo is standing on if an open spot is available!
        if (
          !grid.isWalkable(dropTile.floor, dropTile.x, dropTile.z) ||
          (dropTile.x === miloTile.x && dropTile.z === miloTile.z)
        ) {
          dropTile =
            this.pickUpstairsBlanketSpots(grid, allAgents, milo.id, miloTile).dropTile;
        }
        milo.carriedItem = 'none';
        callbacks.runTransientWorldMutation(() => {
          registry.placeNew(meta.instanceId, 'milo_blanket', 1, dropTile.x, dropTile.z, 0);
        });
        const placed = registry.get(meta.instanceId);
        this.blanketPhase = 'idle';
        this.carriedBlanketMeta = null;
        this.upstairsBlanketDropTile = null;
        milo.clearScriptOverride();
        if (placed) {
          // If Milo somehow landed on the placed tile, step him cleanly onto its open approach tile first
          const slot = registry.resolveSlots(placed, 'dog')[0];
          if (slot) {
            const cur = milo.getCurrentTile();
            if (cur.floor === placed.floor && cur.x === placed.x && cur.z === placed.z) {
              milo.position = tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor);
            }
            milo.goToSlot(grid, slot, allAgents);
            milo.statusLabel = 'Sleeping under plaid blanket 🎀';
          }
        }
      } else {
        this.teardownBlanketRoutine(agents, registry, callbacks);
      }
      return;
    }

    if (this.blanketPhase === 'to_blanket_up' && milo.path.length === 0) {
      const meta = this.carriedBlanketMeta;
      if (!meta) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(meta.instanceId);
      });
      callbacks.playSound?.('item_pickup');
      milo.carriedItem = 'milo_blanket';
      // Walk to the open approach tile IN FRONT of Milo's downstairs home spot so he never drops it under his paws!
      const frontOffset =
        meta.rotation === 0
          ? { dx: 0, dz: 1 }
          : meta.rotation === 180
            ? { dx: 0, dz: -1 }
            : meta.rotation === 90
              ? { dx: -1, dz: 0 }
              : { dx: 1, dz: 0 };
      const idealApproach: TileCoord = {
        floor: 0,
        x: meta.x + frontOffset.dx,
        z: meta.z + frontOffset.dz,
      };
      const approachHome =
        (grid.isWalkable(idealApproach.floor, idealApproach.x, idealApproach.z)
          ? idealApproach
          : findNearestUnoccupiedWalkableTile(grid, idealApproach, allAgents, milo.id, 3)) ??
        { floor: 0 as const, x: 13, z: 1 };
      if (!milo.walkToTile(grid, approachHome, 'Carrying blanket back to Living Room 🎀', allAgents)) {
        this.teardownBlanketRoutine(agents, registry, callbacks);
        return;
      }
      this.blanketPhase = 'carrying_down';
      this.blanketHardTimeout = 35;
      return;
    }

    if (this.blanketPhase === 'carrying_down' && milo.path.length === 0 && milo.floor === 0) {
      const meta = this.carriedBlanketMeta;
      if (meta) {
        milo.carriedItem = 'none';
        this.placeItemNearHome(grid, registry, meta, allAgents, milo.id, callbacks);
        const placed = registry.get(meta.instanceId);
        if (placed) {
          const cur = milo.getCurrentTile();
          if (cur.floor === placed.floor && cur.x === placed.x && cur.z === placed.z) {
            const safeOut =
              registry.resolveSlots(placed, 'dog')[0]?.approachTile ??
              findNearestUnoccupiedWalkableTile(grid, cur, allAgents, milo.id, 2);
            if (safeOut) {
              milo.position = tileToWorld(safeOut.x, safeOut.z, safeOut.floor);
            }
          }
        }
      }
      this.blanketPhase = 'idle';
      this.carriedBlanketMeta = null;
      this.upstairsBlanketDropTile = null;
      milo.clearScriptOverride();
      milo.statusLabel = 'Blanket back in Living Room! 🎀';
    }
  }

  /**
   * Selects a wide-open Bedroom 1 carpet tile (with clear floor on all sides & a clear South
   * approach tile) so Milo's nighttime blanket never traps him between the bed and wall!
   */
  private pickUpstairsBlanketSpots(
    grid: NavGrid,
    allAgents: readonly CharacterAgent[],
    miloId: string,
    avoidTile?: TileCoord
  ): { dropTile: TileCoord; approachTile: TileCoord } {
    const preferredCandidates: TileCoord[] = [
      { floor: 1, x: 20, z: 4 }, // Wide-open center of Bedroom 1 in front of bed!
      { floor: 1, x: 21, z: 4 },
      { floor: 1, x: 19, z: 4 },
      { floor: 1, x: 20, z: 3 },
      { floor: 1, x: 21, z: 3 },
      { floor: 1, x: 20, z: 5 },
      { floor: 1, x: 22, z: 4 },
    ];
    for (const c of preferredCandidates) {
      if (avoidTile && c.x === avoidTile.x && c.z === avoidTile.z) continue;
      const app: TileCoord = { floor: 1, x: c.x, z: c.z + 1 };
      if (
        grid.isOpenIdleTile(c.floor, c.x, c.z) &&
        grid.isWalkable(app.floor, app.x, app.z)
      ) {
        return { dropTile: c, approachTile: app };
      }
    }
    const openFallback =
      findNearestUnoccupiedOpenIdleTile(grid, { floor: 1, x: 20, z: 4 }, allAgents, miloId, 5) ??
      findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 20, z: 4 }, allAgents, miloId, 5) ??
      { floor: 1 as const, x: 20, z: 4 };
    const appFallback =
      (grid.isWalkable(1, openFallback.x, openFallback.z + 1)
        ? { floor: 1 as const, x: openFallback.x, z: openFallback.z + 1 }
        : findNearestUnoccupiedWalkableTile(grid, openFallback, allAgents, miloId, 2)) ??
      openFallback;
    return { dropTile: openFallback, approachTile: appFallback };
  }

  private teardownBlanketRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const { milo } = agents;
    if (this.carriedBlanketMeta && !registry.get(this.carriedBlanketMeta.instanceId)) {
      this.restoreObjectNearHome(registry, this.carriedBlanketMeta, callbacks, grid, milo.id);
    }
    milo.carriedItem = 'none';
    if (this.blanketPhase !== 'idle') {
      if (!milo.onStairs) milo.stopWalking(true);
      milo.clearScriptOverride();
    }
    this.blanketPhase = 'idle';
    this.carriedBlanketMeta = null;
    this.upstairsBlanketDropTile = null;
    this.blanketHardTimeout = 0;
  }

  // ==================== 3. MILO PROTECTIVE TOY / BLANKET GUARD ====================
  private updateMiloItemGuard(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { milo } = agents;

    if (this.guardPhase === 'idle') {
      if (
        autonomyEnabled &&
        this.guardAutoCooldown <= 0 &&
        this.blanketPhase === 'idle' &&
        !milo.onStairs &&
        !milo.inScriptOverride &&
        milo.floor === 0
      ) {
        // Occasionally have Kandy or a cat in the Living Room pick up Milo's ball, teddy, or blanket!
        const miloItems = registry
          .getAll()
          .filter((o) => MILO_PROTECTED_DEFS.has(o.def.defId) && o.floor === 0);
        const candidates = [agents.raja, agents.kandy, agents.rani, agents.billie].filter(
          (a) =>
            !a.onStairs &&
            !a.inScriptOverride &&
            !a.isOutdoors &&
            a.floor === 0 &&
            a.currentRoom === 'living_room'
        );
        if (miloItems.length > 0 && candidates.length > 0) {
          const thief = candidates[Math.floor(Math.random() * candidates.length)];
          const target = miloItems[Math.floor(Math.random() * miloItems.length)];
          if (this.triggerItemPickup(thief, target.instanceId, grid, registry, agents, allAgents, callbacks)) {
            this.guardAutoCooldown = 48 + Math.random() * 20;
          } else {
            this.guardAutoCooldown = 14;
          }
        } else {
          this.guardAutoCooldown = 10;
        }
      }
      return;
    }

    this.guardHardTimeout -= dt;
    const needsThief =
      this.guardPhase === 'thief_approaching' ||
      this.guardPhase === 'milo_chasing' ||
      this.guardPhase === 'milo_barking' ||
      this.guardPhase === 'thief_startled';
    if (this.guardHardTimeout <= 0 || !this.guardItem || (needsThief && !this.guardThief)) {
      this.teardownMiloGuard(agents, registry, callbacks, grid);
      return;
    }

    const thief = this.guardThief!;
    const item = this.guardItem;
    const shortName =
      item.defId === 'milo_blanket'
        ? 'blanket'
        : item.defId === 'milo_ball'
          ? 'lime ball'
          : 'teddy';

    if (this.guardPhase === 'thief_approaching' && thief.path.length === 0) {
      // Never hijack Milo if he went outdoors, stepped onto stairs, or entered another script while thief walked over!
      const miloUnavailable =
        milo.isOutdoors ||
        milo.onStairs ||
        milo.inScriptOverride ||
        milo.inFreeformMotion ||
        milo.isJumping ||
        this.blanketPhase !== 'idle' ||
        this.teddyPhase !== 'idle' ||
        this.catFlapTrips.has('milo') ||
        this.kitchenRefugees.has('milo');
      if (miloUnavailable) {
        thief.carriedItem = 'none';
        thief.clearScriptOverride();
        this.guardPhase = 'idle';
        this.guardThief = null;
        this.guardItem = null;
        this.guardHardTimeout = 0;
        return;
      }

      // Thief picks up the item and walks 3 tiles away!
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(item.instanceId);
      });
      callbacks.playSound?.('item_pickup');
      thief.carriedItem = item.defId;
      const moveAway =
        findNearestUnoccupiedWalkableTile(
          grid,
          { floor: thief.floor, x: Math.min(22, thief.getCurrentTile().x + 3), z: Math.max(3, thief.getCurrentTile().z - 3) },
          allAgents,
          thief.id,
          3
        ) ?? { floor: 0 as const, x: 17, z: 7 };
      thief.walkToTile(grid, moveAway, `Carrying Milo's ${shortName}`, allAgents);

      // Milo IMMEDIATELY gets furious and charges over barking extra loudly!
      if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);
      milo.inScriptOverride = true;
      milo.isAngry = true;
      milo.walkToTile(grid, moveAway, `Furiously chasing ${thief.displayName}! 💢`, allAgents);
      callbacks.playSound?.('bark_milo_angry');
      callbacks.showBubble(
        'milo',
        '🎀 Milo',
        '#dc2626',
        `GRRR!! WOOF!! PUT MY ${shortName.toUpperCase()} DOWN!! 💢`,
        3.0
      );
      this.guardPhase = 'milo_chasing';
      this.guardHardTimeout = 24;
      return;
    }

    if (this.guardPhase === 'milo_chasing') {
      const dist = Math.hypot(
        milo.position.x - thief.position.x,
        milo.position.z - thief.position.z
      );
      if (milo.floor === thief.floor && (dist <= 1.35 || (milo.path.length === 0 && thief.path.length === 0))) {
        thief.stopWalking(true);
        milo.stopWalking(false);
        milo.faceToward(thief.position);
        thief.faceToward(milo.position);
        milo.state = 'talking';
        milo.isAngry = true;
        milo.statusLabel = `Furiously barking at ${thief.displayName}! 💢`;
        callbacks.playSound?.('bark_milo_angry');
        callbacks.showBubble(
          'milo',
          '🎀 Milo',
          '#dc2626',
          `WOOF!! BARK!! BARK!! DROP MY ${shortName.toUpperCase()} RIGHT NOW!! 💢🎀`,
          2.8
        );
        this.guardPhase = 'milo_barking';
        this.guardTimer = 0.52;
      } else if (milo.path.length === 0 && !milo.onStairs) {
        const chaseTile = findNearestUnoccupiedWalkableTile(
          grid,
          thief.getCurrentTile(),
          allAgents,
          milo.id,
          2
        );
        if (chaseTile) milo.walkToTile(grid, chaseTile, `Furiously chasing ${thief.displayName}! 💢`, allAgents);
      }
      return;
    }

    if (this.guardPhase === 'milo_barking') {
      milo.faceToward(thief.position);
      thief.faceToward(milo.position);
      this.guardTimer -= dt;
      if (this.guardTimer <= 0) {
        // Extra-loud angry bark STARTLES the thief — they visibly shake in fright before dropping it!
        thief.isStartled = true;
        thief.state = 'idle';
        thief.statusLabel = `Startled by Milo's loud bark! ❗`;
        callbacks.playSound?.('startle_yelp');
        if (thief.species === 'cat') {
          callbacks.playSound?.(
            thief.id === 'rani' ? 'meow_rani' : thief.id === 'raja' ? 'meow_raja' : 'meow_billie'
          );
        }
        const accent =
          thief.id === 'kandy'
            ? '#d97706'
            : thief.id === 'rani'
              ? '#9d174d'
              : thief.id === 'raja'
                ? '#ca8a04'
                : '#334155';
        callbacks.showBubble(
          thief.id,
          thief.displayName,
          accent,
          thief.id === 'kandy'
            ? 'WHOA!! Alright Milo, chill — I’m putting it down!!'
            : thief.id === 'rani'
              ? 'EEP!! Such volume!! Take it, loud little beast!!'
              : 'YIKES!! Okay okay — don’t bite my tail!!',
          2.6
        );
        this.guardPhase = 'thief_startled';
        this.guardTimer = 1.25;
      }
      return;
    }

    if (this.guardPhase === 'thief_startled') {
      milo.faceToward(thief.position);
      thief.faceToward(milo.position);
      this.guardTimer -= dt;
      if (this.guardTimer <= 0) {
        // Shake finishes -> thief drops the object onto a nearby walkable tile & Milo calms down to retrieve it!
        thief.isStartled = false;
        milo.isAngry = false;
        const dropTile =
          findNearestUnoccupiedWalkableTile(grid, thief.getCurrentTile(), allAgents, thief.id, 3) ??
          thief.getCurrentTile();
        thief.carriedItem = 'none';
        callbacks.runTransientWorldMutation(() => {
          registry.placeNew(item.instanceId, item.defId, dropTile.floor, dropTile.x, dropTile.z, item.rotation);
        });
        callbacks.playSound?.('item_drop');
        thief.clearScriptOverride();
        // Release guardThief immediately so a subsequent teardown never wipes their next script!
        this.guardThief = null;
        this.guardPhase = 'milo_to_dropped';
        this.guardTimer = 0.45;
      }
      return;
    }

    if (this.guardPhase === 'milo_to_dropped') {
      this.guardTimer -= dt;
      if (this.guardTimer <= 0) {
        // Milo picks up his dropped item and carries it straight back to its original starting position!
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(item.instanceId);
        });
        callbacks.playSound?.('item_pickup');
        milo.carriedItem = item.defId;
        // Walk to the open approach tile IN FRONT of the item's home spot so Milo never drops it under his own paws!
        const frontOffset =
          item.rotation === 0
            ? { dx: 0, dz: 1 }
            : item.rotation === 180
              ? { dx: 0, dz: -1 }
              : item.rotation === 90
                ? { dx: -1, dz: 0 }
                : { dx: 1, dz: 0 };
        const idealApproach: TileCoord = {
          floor: item.floor,
          x: item.x + frontOffset.dx,
          z: item.z + frontOffset.dz,
        };
        const approachHome =
          (grid.isWalkable(idealApproach.floor, idealApproach.x, idealApproach.z)
            ? idealApproach
            : findNearestUnoccupiedWalkableTile(grid, idealApproach, allAgents, milo.id, 3)) ??
          { floor: item.floor, x: item.x, z: item.z };
        milo.walkToTile(grid, approachHome, `Returning ${shortName} to its spot! 🎀`, allAgents);
        this.guardPhase = 'milo_returning';
        this.guardHardTimeout = 24;
      }
      return;
    }

    if (this.guardPhase === 'milo_returning' && milo.path.length === 0) {
      milo.carriedItem = 'none';
      this.placeItemNearHome(grid, registry, item, allAgents, milo.id, callbacks);
      const placed = registry.get(item.instanceId);
      if (placed) {
        const cur = milo.getCurrentTile();
        if (cur.floor === placed.floor && cur.x === placed.x && cur.z === placed.z) {
          const safeOut =
            registry.resolveSlots(placed, 'dog')[0]?.approachTile ??
            findNearestUnoccupiedWalkableTile(grid, cur, allAgents, milo.id, 2);
          if (safeOut) {
            milo.position = tileToWorld(safeOut.x, safeOut.z, safeOut.floor);
          }
        }
      }
      callbacks.playSound?.('item_drop');
      callbacks.playSound?.('bark_milo');
      callbacks.showBubble(
        'milo',
        '🎀 Milo',
        '#0d9488',
        `Safe back in its spot! TA-DA!! 🎀`,
        2.6
      );
      milo.clearScriptOverride();
      milo.statusLabel = `Returned ${shortName} safely! 🎀`;
      this.guardPhase = 'idle';
      this.guardThief = null;
      this.guardItem = null;
    }
  }

  private teardownMiloGuard(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    if (this.guardItem && !registry.get(this.guardItem.instanceId)) {
      this.restoreObjectNearHome(registry, this.guardItem, callbacks, grid, agents.milo.id);
    }
    if (this.guardThief) {
      this.guardThief.carriedItem = 'none';
      if (!this.guardThief.onStairs) this.guardThief.stopWalking(true);
      if (this.guardThief.state === 'talking') this.guardThief.state = 'idle';
      this.guardThief.clearScriptOverride();
    }
    agents.milo.carriedItem = 'none';
    if (this.guardPhase !== 'idle') {
      if (!agents.milo.onStairs) agents.milo.stopWalking(true);
      if (agents.milo.state === 'talking') agents.milo.state = 'idle';
      agents.milo.clearScriptOverride();
    }
    this.guardPhase = 'idle';
    this.guardThief = null;
    this.guardItem = null;
    this.guardHardTimeout = 0;
  }

  // ==================== 4. CAT SURFACE-JUMP KNOCK-OFF (`BAP!`) & KANDY TIDY-UP ====================
  private updateCatKnockOffsAndTidy(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const cats = [agents.raja, agents.rani, agents.billie];
    const slotToSurface: Record<string, KnockableSurfaceDefId> = {
      cat_jump_coffee_table: 'rustic_iron_coffee_table',
      cat_jump_kitchen_counter: 'kitchen_right_return',
      cat_jump_pc_desk: 'pc_pedestal_desk',
      cat_bat_bakers_rack: 'marvel_bakers_rack',
      cat_inspect_marvel_rack: 'marvel_bakers_rack',
    };

    for (const cat of cats) {
      const slot = cat.getActiveSlot();
      const surfaceDefId = slot ? slotToSurface[slot.slotId] : undefined;
      if (!surfaceDefId) {
        this.catPerchTimers.delete(cat.id);
        continue;
      }

      const intact = props.getKnockableOnSurface(surfaceDefId, cat.id);
      if (intact.length === 0) continue;

      const prev = this.catPerchTimers.get(cat.id) ?? 0;
      const next = prev + dt;
      this.catPerchTimers.set(cat.id, next);

      // Raja loves bapping things quickly (1.5s); Billie bats rack gear eagerly (2.2s) & tables at 3.4s; Rani at 3.4s
      const threshold =
        cat.id === 'raja'
          ? 1.5
          : cat.id === 'billie' && surfaceDefId === 'marvel_bakers_rack'
            ? 2.2
            : 3.4;
      if (next >= threshold) {
        this.catPerchTimers.set(cat.id, -8.0); // Don't spam multiple knocks in one perch
        const chosen = intact[Math.floor(Math.random() * intact.length)];
        if (props.knockProp(chosen.id, cat.id)) {
          callbacks.playSound?.('prop_knock');
          callbacks.playSound?.(
            cat.id === 'rani' ? 'meow_rani' : cat.id === 'raja' ? 'meow_raja' : 'meow_billie'
          );
          const catAccent =
            cat.id === 'raja' ? '#ca8a04' : cat.id === 'rani' ? '#9d174d' : '#334155';
          const catIcon = cat.id === 'rani' ? '👑' : '👼';
          const line =
            chosen.kind === 'coffee_mug'
              ? `Watch this ${chosen.label} slide off... BAP! ${catIcon}`
              : chosen.kind === 'ashtray'
                ? `Oops — gravity got the ashtray! BAP! ${catIcon}`
                : chosen.kind === 'vr_headset'
                  ? cat.id === 'billie'
                    ? `HMPH. Testing gravity on the Meta Quest VR headset... BAP! ${catIcon}`
                    : `Ooh, shiny VR headset — watch it tumble! BAP! ${catIcon}`
                  : chosen.kind === 'vr_controller'
                    ? cat.id === 'billie'
                      ? `Security drop-test on the ${chosen.label}. BAP! ${catIcon}`
                      : `BAP! Off goes the ${chosen.label}!! ${catIcon}`
                    : chosen.kind === 'game_controller'
                      ? cat.id === 'billie'
                        ? `HMPH. Player 2 controller knocked off the shelf. BAP! ${catIcon}`
                        : `My turn on the ${chosen.label} — BAP!! ${catIcon}`
                      : `BAP! Off goes the packet of cigarettes! ${catIcon}`;
          callbacks.showBubble(cat.id, `${catIcon} ${cat.displayName}`, catAccent, line, 3.0);

          // If Kandy is in the SAME ROOM, he reacts right away!
          if (agents.kandy.currentRoom === cat.currentRoom && !agents.kandy.onStairs) {
            const kandyLine =
              chosen.kind === 'cigarettes'
                ? `Oi ${cat.displayName}! Leave my cigarettes alone!`
                : chosen.kind === 'vr_headset'
                  ? `OI ${cat.displayName.toUpperCase()}!! Watch the VR headset — that wasn't cheap!!`
                  : chosen.kind === 'vr_controller' || chosen.kind === 'game_controller'
                    ? `Oi ${cat.displayName}! Stop swatting the ${chosen.label} off the Baker's Rack!`
                    : `${cat.displayName}! Leave my ${chosen.label} alone!`;
            callbacks.showBubble('kandy', '👓 Kandy', '#d97706', kandyLine, 3.0);
          }
        }
      }
    }

    // Kandy tidies knocked props back onto their table/counter/shelf!
    const { kandy } = agents;
    if (this.kandyTidyingPropId) {
      this.kandyTidyTimeout -= dt;
      if (this.kandyTidyTimeout <= 0 || kandy.path.length === 0) {
        const tidied = props.getById(this.kandyTidyingPropId);
        if (tidied) {
          // Pick up all knocked props from this same shelf/table in one neat tidy-up!
          for (const knocked of props.getKnocked()) {
            if (knocked.surfaceDefId === tidied.surfaceDefId) {
              props.resetProp(knocked.id);
            }
          }
        } else {
          props.resetProp(this.kandyTidyingPropId);
        }
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          tidied?.surfaceDefId === 'marvel_bakers_rack'
            ? "Back neatly on the Baker's Rack shelf you go."
            : 'Back up on the table you go.',
          2.4
        );
        this.kandyTidyingPropId = null;
        this.tidyCooldown = 12;
      }
      return;
    }

    if (
      autonomyEnabled &&
      this.tidyCooldown <= 0 &&
      !kandy.onStairs &&
      !kandy.inScriptOverride &&
      kandy.floor === 0 &&
      kandy.path.length === 0
    ) {
      const knocked = props.getKnocked();
      if (knocked.length > 0) {
        const target = knocked[0];
        const parent = props.getParentObject(registry, target.surfaceDefId);
        if (parent) {
          const slots = registry.resolveSlots(parent, 'human');
          const ideal = slots[0]?.approachTile ?? {
            floor: parent.floor,
            x: parent.x,
            z: parent.z,
          };
          const approach =
            findNearestUnoccupiedWalkableTile(grid, ideal, allAgents, kandy.id, 3) ?? ideal;
          if (approach && kandy.walkToTile(grid, approach, `Tidying ${target.label}`, allAgents)) {
            this.kandyTidyingPropId = target.id;
            this.kandyTidyTimeout = 14;
          }
        }
      }
    }
  }

  // ==================== 5. KANDY 10-SECOND SMOKE BREAK ====================
  private updateKandySmokeBreak(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy } = agents;

    if (this.smokePhase === 'idle') {
      if (
        autonomyEnabled &&
        this.smokeCooldown <= 0 &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        kandy.floor === 0 &&
        kandy.currentRoom === 'living_room'
      ) {
        if (this.triggerKandySmokeBreak(grid, registry, props, agents, allAgents, callbacks)) {
          this.smokeCooldown = 55 + Math.random() * 25;
        } else {
          this.smokeCooldown = 16;
        }
      }
      return;
    }

    this.smokeHardTimeout -= dt;
    if (this.smokeHardTimeout <= 0) {
      this.teardownSmokeBreak(agents);
      return;
    }

    if (this.smokePhase === 'to_cigs' && kandy.path.length === 0) {
      // Pick any unoccupied sofa or chair anywhere in the house (preferring Living Room seats!)
      const seatSlots = registry
        .getAll()
        .filter((o) => SEAT_DEF_IDS.has(o.def.defId))
        .flatMap((o) => registry.resolveSlots(o, 'human'))
        .filter((s) => s.posture === 'sit' && !getSlotOccupant(s, allAgents, kandy.id, true));

      if (seatSlots.length === 0) {
        this.teardownSmokeBreak(agents);
        return;
      }
      const chosen = seatSlots[Math.floor(Math.random() * seatSlots.length)];
      if (!kandy.goToSlot(grid, chosen, allAgents)) {
        this.teardownSmokeBreak(agents);
        return;
      }
      kandy.statusLabel = `Heading to ${chosen.objectName} for a smoke`;
      this.smokePhase = 'to_seat';
      this.smokeHardTimeout = 18;
      return;
    }

    if (this.smokePhase === 'to_seat') {
      if (kandy.state === 'sitting' && kandy.getActiveSlot()) {
        kandy.isSmoking = true;
        kandy.statusLabel = 'Having a smoke (10s)';
        callbacks.playSound?.('smoke_lighter');
        this.smokePhase = 'smoking';
        this.smokeTimer = 10.0; // Exact 10-second smoke duration!
        this.smokeHardTimeout = 14;
      } else if (kandy.path.length === 0 && !kandy.getActiveSlot()) {
        this.teardownSmokeBreak(agents);
      }
      return;
    }

    if (this.smokePhase === 'smoking') {
      this.smokeTimer -= dt;
      kandy.statusLabel = `Having a smoke (${Math.max(1, Math.ceil(this.smokeTimer))}s)`;
      if (this.smokeTimer <= 0 || kandy.state !== 'sitting') {
        this.teardownSmokeBreak(agents);
        kandy.statusLabel = 'Relaxing';
      }
    }
  }

  private teardownSmokeBreak(agents: ActivityAgents): void {
    agents.kandy.isSmoking = false;
    if (this.smokePhase !== 'idle') {
      agents.kandy.clearScriptOverride();
    }
    this.smokePhase = 'idle';
    this.smokeTimer = 0;
    this.smokeHardTimeout = 0;
  }

  // ==================== 6. KANDY 50/50 TOILET ROUTINE (POO VS PEE -> FLUSH -> WASH HANDS -> TAP OFF!) ====================
  private updateKandyToilet(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy } = agents;

    if (this.toiletPhase === 'idle') {
      if (
        autonomyEnabled &&
        this.toiletCooldown <= 0 &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        !kandy.isOutdoors &&
        kandy.state !== 'napping'
      ) {
        if (this.triggerKandyToilet(grid, registry, agents, allAgents, callbacks, 'random')) {
          this.toiletCooldown = 68 + Math.random() * 28;
        } else {
          this.toiletCooldown = 18;
        }
      }
      return;
    }

    this.toiletHardTimeout -= dt;
    if (this.toiletHardTimeout <= 0) {
      this.finishKandyToilet(grid, agents, allAgents, callbacks, registry);
      return;
    }

    const toilet = registry.getAll().find((o) => o.def.defId === 'toilet');
    if (!toilet) {
      this.finishKandyToilet(grid, agents, allAgents, callbacks, registry);
      return;
    }
    const toiletCenter = registry.getWorldCenter(toilet);
    const looSlot =
      registry.resolveSlots(toilet, 'human').find((s) => s.slotId === 'use_loo') ??
      registry.resolveSlots(toilet, 'human')[0];
    const rad = (-toilet.rotation * Math.PI) / 180;
    const standPos = this.toiletLocalToWorld(toiletCenter, toilet.rotation, 0.62, 0);
    const faceAwayYaw = Math.PI / 2 + rad;
    const faceBowlYaw = -Math.PI / 2 + rad;

    if (this.toiletPhase === 'to_toilet') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      const distToLoo = Math.hypot(
        kandy.position.x - standPos.x,
        kandy.position.z - standPos.z
      );
      if (kandy.floor !== toilet.floor || distToLoo > 1.5) {
        const approach = looSlot
          ? findNearestUnoccupiedWalkableTile(grid, looSlot.approachTile, allAgents, kandy.id, 2) ??
            looSlot.approachTile
          : { floor: toilet.floor, x: toilet.x + 2, z: toilet.z + 1 };
        if (!kandy.walkToTile(grid, approach, 'Heading to the toilet 🚽', allAgents)) {
          this.finishKandyToilet(grid, agents, allAgents, callbacks);
        }
        return;
      }

      kandy.position = { ...standPos };
      kandy.floor = toilet.floor;
      kandy.speed = 0;

      // If Raja left an uncleaned toilet-paper snowstorm in the Bathroom, Kandy ALWAYS cleans it up BEFORE using the loo!
      if (this.rajaTpMessAmount > 0.01 && this.rajaTpPhase !== 'idle') {
        const { raja } = agents;
        if (
          this.rajaTpPhase === 'to_roll' ||
          this.rajaTpPhase === 'unraveling' ||
          this.rajaTpPhase === 'pouncing_pile'
        ) {
          raja.catAction = 'none';
          raja.clearScriptOverride();
          raja.statusLabel = 'Caught red-pawed by Kandy! 🧻👼';
        }
        // Hold TP director in mess_waiting while Kandy's toilet routine handles the cleanup seamlessly!
        this.rajaTpPhase = 'mess_waiting';
        this.rajaTpTimer = 99;
        kandy.faceToward({ x: 1.4, y: FLOOR_HEIGHT, z: 4.35 });
        kandy.state = 'idle';
        kandy.kandyTrousersDown = false;
        kandy.kandyAction = 'clean_tp';
        kandy.statusLabel = 'Cleaning Raja’s toilet paper mess before loo 🧻';
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Honestly, Raja!! Have to clean up this toilet paper mess before I can even use the loo! 🧻😅',
          3.4
        );
        callbacks.playSound?.('grass_rustle');
        if (raja.floor === 1 && !raja.isOutdoors && !raja.onStairs) {
          callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaTpInnocentLine(), 3.2);
          callbacks.playSound?.('meow_raja');
        }
        this.toiletPhase = 'cleaning_tp_first';
        this.toiletTimer = 2.2;
        this.toiletHardTimeout = 42;
        return;
      }

      this.startKandyToiletAction(
        kandy,
        toiletCenter,
        toilet.rotation,
        standPos,
        faceAwayYaw,
        faceBowlYaw,
        callbacks
      );
      return;
    }

    if (this.toiletPhase === 'cleaning_tp_first') {
      this.toiletTimer -= dt;
      this.rajaTpMessAmount = Math.max(0, this.toiletTimer / 2.2);
      callbacks.setBathroomTPMessVFX?.(this.rajaTpMessAmount, false);
      if (this.toiletTimer <= 0) {
        callbacks.setBathroomTPMessVFX?.(0, false);
        this.rajaTpMessAmount = 0;
        this.rajaTpPhase = 'idle';
        this.rajaTpTimer = 0;
        this.rajaTpHardTimeout = 0;
        this.rajaTpCooldown = 70 + Math.random() * 26;
        kandy.kandyAction = 'none';
        this.startKandyToiletAction(
          kandy,
          toiletCenter,
          toilet.rotation,
          standPos,
          faceAwayYaw,
          faceBowlYaw,
          callbacks
        );
      }
      return;
    }

    if (this.toiletPhase === 'pulling_down') {
      this.toiletTimer -= dt;
      if (this.toiletTimer <= 0) {
        const seatPos = looSlot
          ? { ...looSlot.anchorPos }
          : {
              x: toiletCenter.x + 0.1 * Math.cos(rad),
              y: toilet.floor * FLOOR_HEIGHT + 0.42,
              z: toiletCenter.z - 0.1 * Math.sin(rad),
            };
        kandy.position = seatPos;
        kandy.yaw = looSlot ? looSlot.facingYaw : faceAwayYaw;
        kandy.state = 'sitting';
        kandy.kandyTrousersDown = true;
        kandy.kandyAction = 'toilet_sit';
        kandy.statusLabel = 'Sitting on the loo 🚽';
        this.toiletPhase = 'sitting_poo';
        this.toiletTimer = 3.2;
      }
      return;
    }

    if (this.toiletPhase === 'sitting_poo') {
      this.toiletTimer -= dt;
      if (!this.toiletCommentDone && this.toiletTimer <= 2.65) {
        if (this.maybeTriggerPetRoutineComment('bathroom', toilet.floor, 'toilet_poo', agents, callbacks)) {
          this.toiletCommentDone = true;
        }
      }
      if (this.toiletTimer <= 0) {
        kandy.kandyAction = 'toilet_wipe';
        kandy.statusLabel = 'Using toilet paper on the wall 🧻';
        this.toiletPhase = 'wiping';
        this.toiletTimer = 1.65;
      }
      return;
    }

    if (this.toiletPhase === 'wiping') {
      this.toiletTimer -= dt;
      if (!this.toiletCommentDone) {
        if (this.maybeTriggerPetRoutineComment('bathroom', toilet.floor, 'toilet_poo', agents, callbacks)) {
          this.toiletCommentDone = true;
        }
      }
      if (this.toiletTimer <= 0) {
        kandy.position = { ...standPos };
        kandy.yaw = faceAwayYaw;
        kandy.state = 'idle';
        kandy.kandyTrousersDown = false;
        kandy.kandyAction = 'pull_trousers_up';
        kandy.statusLabel = 'Pulling trousers back up 👖';
        this.toiletPhase = 'pulling_up';
        this.toiletTimer = 0.85;
      }
      return;
    }

    if (this.toiletPhase === 'pulling_up') {
      this.toiletTimer -= dt;
      if (this.toiletTimer <= 0) {
        kandy.yaw = faceBowlYaw;
        kandy.kandyAction = 'toilet_flush';
        kandy.statusLabel = 'Flushing the toilet 🌊';
        callbacks.playSound?.('toilet_flush');
        callbacks.triggerToiletFlushVFX?.(toiletCenter, toilet.rotation);
        this.toiletPhase = 'flushing';
        this.toiletTimer = 1.45;
      }
      return;
    }

    if (this.toiletPhase === 'peeing_stand') {
      this.toiletTimer -= dt;
      kandy.statusLabel = `Having a pee (${Math.max(1, Math.ceil(this.toiletTimer))}s) 🚽`;
      if (!this.toiletCommentDone && this.toiletTimer <= 2.45) {
        if (this.maybeTriggerPetRoutineComment('bathroom', toilet.floor, 'toilet_pee', agents, callbacks)) {
          this.toiletCommentDone = true;
        }
      }
      if (this.toiletTimer <= 0) {
        callbacks.setToiletPeeVFX?.(false);
        kandy.kandyAction = 'toilet_flush';
        kandy.statusLabel = 'Flushing the toilet 🌊';
        callbacks.playSound?.('toilet_flush');
        callbacks.triggerToiletFlushVFX?.(toiletCenter, toilet.rotation);
        this.toiletPhase = 'flushing';
        this.toiletTimer = 1.45;
      }
      return;
    }

    if (this.toiletPhase === 'flushing') {
      this.toiletTimer -= dt;
      if (this.toiletTimer <= 0) {
        kandy.kandyAction = 'none';

        const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink');
        const sinkSlot = sink
          ? registry.resolveSlots(sink, 'human').find((s) => s.slotId === 'wash_hands') ??
            registry.resolveSlots(sink, 'human')[0]
          : undefined;
        if (sink && sinkSlot) {
          const approach =
            findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, kandy.id, 2) ??
            sinkSlot.approachTile;
          if (kandy.walkToTile(grid, approach, 'Walking to sink to wash hands 🧼', allAgents)) {
            this.toiletPhase = 'to_sink';
            this.toiletHardTimeout = 20;
            return;
          }
        }
        this.finishKandyToilet(grid, agents, allAgents, callbacks);
      }
      return;
    }

    if (this.toiletPhase === 'to_sink') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink');
      const sinkSlot = sink
        ? registry.resolveSlots(sink, 'human').find((s) => s.slotId === 'wash_hands') ??
          registry.resolveSlots(sink, 'human')[0]
        : undefined;
      if (!sink || !sinkSlot) {
        this.finishKandyToilet(grid, agents, allAgents, callbacks);
        return;
      }

      const sinkCenter = registry.getWorldCenter(sink);
      kandy.position = { ...sinkSlot.anchorPos };
      kandy.yaw = sinkSlot.facingYaw;
      kandy.state = 'idle';
      kandy.kandyAction = 'wash_hands';
      kandy.statusLabel = 'Washing hands at bathroom sink 🫧';
      callbacks.setBathroomTapVFX?.(true, sinkCenter, sink.rotation);
      callbacks.playSound?.('tap_running');
      this.toiletPhase = 'washing_hands';
      this.toiletTimer = 2.6;
      return;
    }

    if (this.toiletPhase === 'washing_hands') {
      this.toiletTimer -= dt;
      if (!this.toiletCommentDone) {
        const ctx: RoutineCommentContext = this.toiletMode === 'poo' ? 'toilet_poo' : 'toilet_pee';
        if (this.maybeTriggerPetRoutineComment('bathroom', toilet.floor, ctx, agents, callbacks)) {
          this.toiletCommentDone = true;
        }
      }
      if (this.toiletTimer <= 0) {
        // Always turn the tap OFF before walking away!
        callbacks.setBathroomTapVFX?.(false);
        kandy.kandyAction = 'none';
        kandy.statusLabel = 'Turning bathroom tap off 🚰';
        this.toiletPhase = 'turning_tap_off';
        this.toiletTimer = 0.45;
      }
      return;
    }

    if (this.toiletPhase === 'turning_tap_off') {
      this.toiletTimer -= dt;
      if (this.toiletTimer <= 0) {
        this.finishKandyToilet(grid, agents, allAgents, callbacks);
      }
    }
  }

  private startKandyToiletAction(
    kandy: CharacterAgent,
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg: number,
    standPos: { x: number; y: number; z: number },
    faceAwayYaw: number,
    faceBowlYaw: number,
    callbacks: ActivityCallbacks
  ): void {
    kandy.position = { ...standPos };
    kandy.speed = 0;
    if (this.toiletMode === 'poo') {
      kandy.yaw = faceAwayYaw;
      kandy.state = 'idle';
      kandy.kandyTrousersDown = true;
      kandy.kandyAction = 'pull_trousers_down';
      kandy.statusLabel = 'Pulling trousers down... 🚽';
      this.toiletPhase = 'pulling_down';
      this.toiletTimer = 0.85;
      this.toiletHardTimeout = 34;
    } else {
      kandy.yaw = faceBowlYaw;
      kandy.state = 'idle';
      kandy.kandyTrousersDown = false;
      kandy.kandyAction = 'toilet_pee';
      kandy.statusLabel = 'Having a pee (3s) 🚽';
      callbacks.setToiletPeeVFX?.(true, toiletCenter, rotationDeg);
      callbacks.playSound?.('pee_stream');
      this.toiletPhase = 'peeing_stand';
      this.toiletTimer = 3.0; // Exact 3-second stream of pee into bowl!
      this.toiletHardTimeout = 28;
    }
  }

  private finishKandyToilet(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    registry?: WorldRegistry
  ): void {
    this.teardownKandyToilet(agents, callbacks, registry, grid);
    this.toiletCooldown = 62 + Math.random() * 28;
    agents.kandy.statusLabel = 'Fresh & squeaky clean';

    // If Queen Rani called while Kandy was on the loo, NOW he sprints downstairs to open her door!
    if (this.doorPhase === 'rani_waiting_return' || this.doorPhase === 'rani_outside') {
      this.summonKandyToLetRaniIn(grid, agents, allAgents, callbacks);
      return;
    }
    if (this.pendingRaniDoorOut) {
      const pending = this.pendingRaniDoorOut;
      this.pendingRaniDoorOut = null;
      this.triggerRaniDoorService(grid, agents, allAgents, callbacks, pending.door, pending.activity);
    }
  }

  private teardownKandyToilet(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    registry?: WorldRegistry,
    grid?: NavGrid
  ): void {
    callbacks.setToiletPeeVFX?.(false);
    callbacks.setBathroomTapVFX?.(false);
    agents.kandy.kandyTrousersDown = false;
    agents.kandy.kandyAction = 'none';
    if (this.toiletPhase !== 'idle') {
      // If interrupted while cleaning Raja's TP mess before using the loo, re-arm the cleanup retry timer!
      if (this.toiletPhase === 'cleaning_tp_first' && this.rajaTpMessAmount > 0.05) {
        this.rajaTpPhase = 'mess_waiting';
        this.rajaTpTimer = 3.0;
      }
      const kandy = agents.kandy;
      const floorY = kandy.floor * FLOOR_HEIGHT;
      // Ground Kandy if cancelled while seated on the toilet (y = floorY + 0.42) so he never floats!
      if (!kandy.onStairs && (kandy.state === 'sitting' || Math.abs(kandy.position.y - floorY) > 0.08)) {
        const toilet = registry?.getAll().find((o) => o.def.defId === 'toilet');
        const looSlot = toilet ? registry?.resolveSlots(toilet, 'human')[0] : undefined;
        let standTile: TileCoord | null = looSlot?.approachTile ?? null;
        if (standTile && grid && !grid.isWalkable(standTile.floor, standTile.x, standTile.z)) {
          standTile = findNearestUnoccupiedWalkableTile(grid, standTile, [], kandy.id, 3);
        }
        if (!standTile && grid) {
          standTile = findNearestUnoccupiedWalkableTile(grid, kandy.getCurrentTile(), [], kandy.id, 3);
        }
        if (standTile) {
          kandy.floor = standTile.floor;
          kandy.position = tileToWorld(standTile.x, standTile.z, standTile.floor);
        } else {
          kandy.position = { x: kandy.position.x, y: floorY, z: kandy.position.z };
        }
      }
      if (!kandy.onStairs) kandy.stopWalking(true);
      kandy.state = 'idle';
      kandy.speed = 0;
      kandy.clearScriptOverride();
    }
    this.toiletPhase = 'idle';
    this.toiletTimer = 0;
    this.toiletHardTimeout = 0;
    this.toiletCommentDone = false;
  }

  // ==================== 7. KANDY FULL COFFEE ROUTINE (KETTLE -> SINK FILL -> BREW -> 5s SIP -> RETURN MUG!) ====================
  private updateKandyCoffee(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy } = agents;

    if (this.coffeePhase === 'idle') {
      if (
        autonomyEnabled &&
        this.coffeeCooldown <= 0 &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        !kandy.isOutdoors &&
        kandy.floor === 0 &&
        kandy.state !== 'napping'
      ) {
        if (this.triggerKandyCoffeeRoutine(grid, registry, agents, allAgents, callbacks)) {
          this.coffeeCooldown = 56 + Math.random() * 26;
        } else {
          this.coffeeCooldown = 18;
        }
      }
      return;
    }

    this.coffeeHardTimeout -= dt;
    if (this.coffeeHardTimeout <= 0) {
      this.teardownKandyCoffee(agents, callbacks);
      return;
    }

    const counter = registry.getAll().find((o) => o.def.defId === 'kitchen_right_return');
    const brewSlot = counter
      ? registry.resolveSlots(counter, 'human').find((s) => s.slotId === 'prep_brew')
      : undefined;
    if (!counter || !brewSlot) {
      this.teardownKandyCoffee(agents, callbacks);
      return;
    }

    if (this.coffeePhase === 'to_kettle') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      const dist = Math.hypot(
        kandy.position.x - brewSlot.anchorPos.x,
        kandy.position.z - brewSlot.anchorPos.z
      );
      if (kandy.floor !== 0 || dist > 1.55) {
        const approach =
          findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
          brewSlot.approachTile;
        if (!kandy.walkToTile(grid, approach, 'Heading to kitchen kettle ☕', allAgents)) {
          this.teardownKandyCoffee(agents, callbacks);
        }
        return;
      }

      // Pick up the kettle off the kitchen counter!
      callbacks.setCounterKettleVisible?.(false);
      kandy.carriedItem = 'kettle';
      callbacks.playSound?.('item_pickup');

      const sink = registry.getAll().find((o) => o.def.defId === 'kitchen_sink_washer_run');
      const sinkSlot = sink
        ? registry.resolveSlots(sink, 'human').find((s) => s.slotId === 'wash_up_sink')
        : undefined;
      if (sink && sinkSlot) {
        const sinkApproach =
          findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, kandy.id, 2) ??
          sinkSlot.approachTile;
        if (kandy.walkToTile(grid, sinkApproach, 'Carrying kettle to kitchen sink 🫖', allAgents)) {
          this.coffeePhase = 'to_sink';
          this.coffeeHardTimeout = 22;
          return;
        }
      }

      // Fallback if sink was removed: boil right at counter
      kandy.carriedItem = 'none';
      callbacks.setCounterKettleVisible?.(true);
      callbacks.playSound?.('brew_kettle');
      this.coffeePhase = 'brewing_mug';
      this.coffeeTimer = 1.25;
      return;
    }

    if (this.coffeePhase === 'to_sink') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      const sink = registry.getAll().find((o) => o.def.defId === 'kitchen_sink_washer_run');
      const sinkSlot = sink
        ? registry.resolveSlots(sink, 'human').find((s) => s.slotId === 'wash_up_sink')
        : undefined;
      if (!sink || !sinkSlot) {
        this.teardownKandyCoffee(agents, callbacks);
        return;
      }

      const sinkCenter = registry.getWorldCenter(sink);
      // Offset 0.24m North along the sink edge so Kandy's right hand holds the kettle dead-center under the swan-neck water stream!
      kandy.position = {
        x: sinkSlot.anchorPos.x - 0.1,
        y: sinkSlot.anchorPos.y,
        z: sinkSlot.anchorPos.z - 0.24,
      };
      kandy.yaw = sinkSlot.facingYaw;
      kandy.state = 'idle';
      kandy.carriedItem = 'kettle';
      kandy.kandyAction = 'fill_kettle';
      kandy.statusLabel = 'Filling kettle from kitchen tap 💧';
      callbacks.setKitchenTapVFX?.(true, sinkCenter, sink.rotation);
      callbacks.playSound?.('tap_running');
      this.coffeePhase = 'filling_kettle';
      this.coffeeTimer = 2.2;
      return;
    }

    if (this.coffeePhase === 'filling_kettle') {
      this.coffeeTimer -= dt;
      if (!this.coffeeMakeCommentDone && this.coffeeTimer <= 1.75) {
        if (this.maybeTriggerPetRoutineComment('kitchen', 0, 'coffee_make', agents, callbacks)) {
          this.coffeeMakeCommentDone = true;
        }
      }
      if (this.coffeeTimer <= 0) {
        // Turn kitchen tap OFF and carry full kettle back to counter!
        callbacks.setKitchenTapVFX?.(false);
        kandy.kandyAction = 'none';
        const approach =
          findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
          brewSlot.approachTile;
        if (kandy.walkToTile(grid, approach, 'Carrying full kettle back to counter 🫖', allAgents)) {
          this.coffeePhase = 'returning_kettle';
          this.coffeeHardTimeout = 20;
        } else {
          this.teardownKandyCoffee(agents, callbacks);
        }
      }
      return;
    }

    if (this.coffeePhase === 'returning_kettle') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      kandy.position = { ...brewSlot.anchorPos };
      kandy.yaw = brewSlot.facingYaw;
      kandy.state = 'idle';
      kandy.carriedItem = 'none';
      callbacks.setCounterKettleVisible?.(true);
      callbacks.playSound?.('brew_kettle');
      kandy.statusLabel = 'Boiling kettle & making coffee ☕';
      this.coffeePhase = 'brewing_mug';
      this.coffeeTimer = 1.25;
      return;
    }

    if (this.coffeePhase === 'brewing_mug') {
      this.coffeeTimer -= dt;
      if (!this.coffeeMakeCommentDone) {
        if (this.maybeTriggerPetRoutineComment('kitchen', 0, 'coffee_make', agents, callbacks)) {
          this.coffeeMakeCommentDone = true;
        }
      }
      if (this.coffeeTimer <= 0) {
        // Pick up freshly poured steaming coffee mug!
        kandy.carriedItem = 'coffee_mug';
        callbacks.playSound?.('item_pickup');

        if (this.coffeeLocation === 'living_room') {
          const seatSlots = registry
            .getAll()
            .filter((o) => LIVING_ROOM_COFFEE_SEAT_DEFS.has(o.def.defId))
            .flatMap((o) => registry.resolveSlots(o, 'human'))
            .filter((s) => s.posture === 'sit' && !getSlotOccupant(s, allAgents, kandy.id, true));

          if (seatSlots.length > 0) {
            const chosen = seatSlots[Math.floor(Math.random() * seatSlots.length)];
            if (kandy.goToSlot(grid, chosen, allAgents)) {
              kandy.statusLabel = `Taking coffee to ${chosen.objectName} ☕`;
              this.coffeePhase = 'to_seat';
              this.coffeeHardTimeout = 22;
              return;
            }
          }
          // All seats busy -> seamlessly enjoy the 5s coffee break standing in the Kitchen!
          this.coffeeLocation = 'kitchen';
        }

        // Standing 5-second Kitchen coffee break facing cleanly into the room/camera!
        kandy.yaw = 0.25;
        kandy.state = 'idle';
        kandy.kandyAction = 'drink_coffee';
        kandy.statusLabel = 'Having a coffee break in kitchen (5s) ☕';
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Ahh, nothing beats a fresh hot coffee! ☕',
          2.8
        );
        this.coffeePhase = 'drinking';
        this.coffeeTimer = 5.0; // Exact 5-second slow-sip coffee break!
        this.coffeeHardTimeout = 14;
      }
      return;
    }

    if (this.coffeePhase === 'to_seat') {
      if (kandy.state === 'sitting' && kandy.getActiveSlot()) {
        kandy.carriedItem = 'coffee_mug';
        kandy.kandyAction = 'drink_coffee';
        kandy.statusLabel = `Sipping coffee on ${kandy.getActiveSlot()!.objectName} (5s) ☕`;
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Feet up with a hot coffee — pure bliss! ☕',
          2.8
        );
        this.coffeePhase = 'drinking';
        this.coffeeTimer = 5.0; // Exact 5-second slow-sip coffee break!
        this.coffeeHardTimeout = 14;
      } else if (kandy.path.length === 0 && !kandy.getActiveSlot()) {
        // Seat became occupied en route -> take 5s standing coffee break instead!
        kandy.carriedItem = 'coffee_mug';
        kandy.kandyAction = 'drink_coffee';
        kandy.statusLabel = 'Enjoying a coffee break (5s) ☕';
        this.coffeePhase = 'drinking';
        this.coffeeTimer = 5.0;
        this.coffeeHardTimeout = 14;
      }
      return;
    }

    if (this.coffeePhase === 'drinking') {
      this.coffeeTimer -= dt;
      kandy.carriedItem = 'coffee_mug';
      kandy.kandyAction = 'drink_coffee';
      kandy.statusLabel = `Drinking coffee (${Math.max(1, Math.ceil(this.coffeeTimer))}s) ☕`;

      if (!this.coffeeDrinkCommentDone && this.coffeeTimer <= 4.35) {
        if (this.maybeTriggerPetRoutineComment(kandy.currentRoom, 0, 'coffee_drink', agents, callbacks)) {
          this.coffeeDrinkCommentDone = true;
        }
      }

      if (this.coffeeTimer <= 0) {
        kandy.kandyAction = 'none';
        if (kandy.getActiveSlot()) {
          kandy.vacateActiveSlot(grid, allAgents);
        }

        const approach =
          findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
          brewSlot.approachTile;
        if (kandy.walkToTile(grid, approach, 'Putting coffee mug down on kitchen counter ☕', allAgents)) {
          this.coffeePhase = 'returning_mug';
          this.coffeeHardTimeout = 22;
        } else {
          this.teardownKandyCoffee(agents, callbacks);
        }
      }
      return;
    }

    if (this.coffeePhase === 'returning_mug') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      const dist = Math.hypot(
        kandy.position.x - brewSlot.anchorPos.x,
        kandy.position.z - brewSlot.anchorPos.z
      );
      if (kandy.floor !== 0 || dist > 1.55) {
        const approach =
          findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
          brewSlot.approachTile;
        if (!kandy.walkToTile(grid, approach, 'Putting coffee mug down on kitchen counter ☕', allAgents)) {
          this.teardownKandyCoffee(agents, callbacks);
        }
        return;
      }

      // Put the coffee mug down on the kitchen counter and end routine cleanly!
      kandy.yaw = brewSlot.facingYaw;
      kandy.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
      this.teardownKandyCoffee(agents, callbacks);
      kandy.statusLabel = 'Finished coffee break ☕';
      this.coffeeCooldown = 50 + Math.random() * 25;
    }
  }

  private teardownKandyCoffee(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    callbacks.setKitchenTapVFX?.(false);
    callbacks.setCounterKettleVisible?.(true);
    agents.kandy.kandyAction = 'none';
    if (agents.kandy.carriedItem === 'kettle' || agents.kandy.carriedItem === 'coffee_mug') {
      agents.kandy.carriedItem = 'none';
    }
    if (this.coffeePhase !== 'idle') {
      agents.kandy.clearScriptOverride();
    }
    this.coffeePhase = 'idle';
    this.coffeeTimer = 0;
    this.coffeeHardTimeout = 0;
    this.coffeeMakeCommentDone = false;
    this.coffeeDrinkCommentDone = false;
  }

  // ==================== 8. MILO CHEEKY TEDDY-BEAR ROUTINE (5s HUMP, CAT DISGUST & KANDY WATER SPRAY!) ====================
  private updateMiloTeddyRoutine(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { milo, kandy } = agents;

    if (this.teddyPhase === 'idle') {
      const kandyInLivingRoom =
        kandy.floor === 0 && kandy.currentRoom === 'living_room' && !kandy.isOutdoors;
      if (
        autonomyEnabled &&
        timeOfDay !== 'night' &&
        this.teddyCooldown <= 0 &&
        !kandyInLivingRoom &&
        this.blanketPhase === 'idle' &&
        this.guardPhase === 'idle' &&
        !this.catFlapTrips.has('milo') &&
        !this.kitchenRefugees.has('milo') &&
        !milo.onStairs &&
        !milo.inScriptOverride &&
        !milo.isOutdoors &&
        milo.floor === 0 &&
        milo.state !== 'napping'
      ) {
        if (this.triggerMiloTeddyRoutine(grid, registry, agents, allAgents, callbacks)) {
          this.teddyCooldown = 62 + Math.random() * 28;
        } else {
          this.teddyCooldown = 18;
        }
      }
      return;
    }

    this.teddyHardTimeout -= dt;
    if (this.teddyHardTimeout <= 0) {
      this.teardownMiloTeddyRoutine(agents, registry, callbacks);
      return;
    }

    if (this.teddyPhase === 'to_teddy') {
      if (milo.onStairs || milo.path.length > 0) return;

      const home = this.teddyHome;
      if (!home) {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks);
        return;
      }

      const existing = registry.get(home.instanceId);
      if (existing) {
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(existing.instanceId);
        });
      }
      milo.carriedItem = 'milo_teddy';
      callbacks.playSound?.('item_pickup');

      // Pick open center of Living Room right in front of the TV & Coffee Table!
      const idealCenter: TileCoord = { floor: 0, x: 16, z: 6 };
      const chosenCenter =
        findNearestUnoccupiedWalkableTile(grid, idealCenter, allAgents, milo.id, 3) ?? idealCenter;
      this.teddyCenterTile = chosenCenter;

      if (
        !milo.walkToTile(
          grid,
          chosenCenter,
          'Carrying Mr. Teddy to Living Room center! 🧸🎀',
          allAgents
        )
      ) {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks);
        return;
      }
      this.teddyPhase = 'carrying_to_center';
      this.teddyHardTimeout = 24;
      return;
    }

    if (this.teddyPhase === 'carrying_to_center') {
      if (milo.onStairs || milo.path.length > 0) return;

      const home = this.teddyHome;
      if (!home) {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks);
        return;
      }

      // Place Mr. Teddy down cleanly at Living Room center and position Milo side-profile hugging him!
      const placedTile = this.teddyCenterTile;
      callbacks.runTransientWorldMutation(() => {
        const res = registry.placeNew(
          home.instanceId,
          'milo_teddy',
          placedTile.floor,
          placedTile.x,
          placedTile.z,
          0
        );
        if (!res.valid) {
          const fallback = findNearestUnoccupiedWalkableTile(
            grid,
            placedTile,
            allAgents,
            milo.id,
            2
          );
          if (fallback) {
            this.teddyCenterTile = fallback;
            registry.placeNew(
              home.instanceId,
              'milo_teddy',
              fallback.floor,
              fallback.x,
              fallback.z,
              0
            );
          }
        }
      });

      const teddyWorld = tileToWorld(this.teddyCenterTile.x, this.teddyCenterTile.z, 0);
      milo.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
      milo.floor = 0;
      milo.position = { x: teddyWorld.x - 0.24, y: 0, z: teddyWorld.z };
      milo.yaw = Math.PI / 2; // Side-profile facing East directly onto Mr. Teddy!
      milo.state = 'idle';
      milo.speed = 0;
      milo.miloAction = 'teddy_hump';
      milo.statusLabel = 'Humping Mr. Teddy (5s) 🧸🎀';
      this.teddyPhase = 'humping';
      this.teddyTimer = 5.0; // Exact 5 seconds unless caught by Kandy!
      this.teddyHardTimeout = 24;
      this.teddyDisgustedCatTimers.clear();
      return;
    }

    if (this.teddyPhase === 'humping') {
      // 1. Any cat (Rani, Raja, Billie) in or entering the Living Room acts disgusted & makes remarks until Milo finishes!
      const catIds: CatWitnessId[] = ['rani', 'raja', 'billie'];
      for (const catId of catIds) {
        const cat = agents[catId];
        const inLivingRoom =
          cat.floor === 0 &&
          cat.currentRoom === 'living_room' &&
          !cat.isOutdoors &&
          !cat.onStairs;
        if (!inLivingRoom) continue;

        const nextRemark = (this.teddyDisgustedCatTimers.get(catId) ?? 0) - dt;
        if (nextRemark <= 0) {
          const meta = PET_ROUTINE_META[catId];
          callbacks.showBubble(catId, meta.label, meta.color, pickCatDisgustTeddyLine(catId), 3.0);
          callbacks.playSound?.(meta.sfx);
          if (!cat.inScriptOverride && !cat.getActiveSlot() && cat.path.length === 0) {
            cat.faceToward(milo.position);
            cat.statusLabel = 'Disgusted by Milo & Teddy! 🤢';
          }
          this.teddyDisgustedCatTimers.set(catId, 2.5 + Math.random() * 1.1);
        } else {
          this.teddyDisgustedCatTimers.set(catId, nextRemark);
        }
      }

      // 2. If Kandy enters the Living Room mid-hump -> Kandy grabs his water spray bottle, squirts Milo & tells him off gently!
      // Never hijack Kandy if he is in a Set Scene, Red Laser Frenzy, Milo Guard, Door Service, or Bathroom routine!
      const kandyInOtherLockedScript =
        kandy.inScriptOverride && this.smokePhase === 'idle' && this.coffeePhase === 'idle';
      const kandyEnteredLivingRoom =
        kandy.floor === 0 &&
        kandy.currentRoom === 'living_room' &&
        !kandy.isOutdoors &&
        !kandy.onStairs &&
        !kandy.inFreeformMotion &&
        !kandyInOtherLockedScript &&
        this.laserPhase === 'idle' &&
        this.guardPhase === 'idle' &&
        this.toiletPhase === 'idle' &&
        !this.isKandyOwnedByDoorService() &&
        !this.kitchenRefugees.has('kandy');

      if (kandyEnteredLivingRoom) {
        if (this.smokePhase !== 'idle') this.teardownSmokeBreak(agents);
        if (this.coffeePhase !== 'idle') this.teardownKandyCoffee(agents, callbacks);
        if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

        this.teddyCaughtByKandy = true;
        this.teddyKandySprayed = false;
        kandy.inScriptOverride = true;
        kandy.carriedItem = 'spray_bottle';
        kandy.statusLabel = 'Spotted Milo — grabbing water spray bottle! 💦';

        const sprayApproach =
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 0, x: this.teddyCenterTile.x + 2, z: this.teddyCenterTile.z },
            allAgents,
            kandy.id,
            3
          ) ??
          findNearestUnoccupiedWalkableTile(grid, this.teddyCenterTile, allAgents, kandy.id, 3);
        if (sprayApproach) {
          kandy.walkToTile(
            grid,
            sprayApproach,
            'Walking over with water spray bottle 💦',
            allAgents
          );
        }
        this.teddyPhase = 'caught_spray';
        this.teddyTimer = 0;
        this.teddyHardTimeout = 20;
        return;
      }

      // 3. Countdown the full 5.0 seconds if Kandy stays out of the Living Room!
      this.teddyTimer -= dt;
      milo.statusLabel = `Humping Mr. Teddy (${Math.max(1, Math.ceil(this.teddyTimer))}s) 🧸🎀`;
      if (this.teddyTimer <= 0) {
        milo.miloAction = 'happy_prance';
        milo.statusLabel = 'Very happy with himself!! 🎀✨';
        callbacks.showBubble('milo', '🎀 Milo', '#0d9488', pickMiloHappyFinishLine(), 3.2);
        callbacks.playSound?.('bark_milo');
        this.teddyPhase = 'happy_celebrate';
        this.teddyTimer = 1.9;
        this.teddyHardTimeout = 18;
      }
      return;
    }

    if (this.teddyPhase === 'caught_spray') {
      if (!this.teddyKandySprayed) {
        const dist = Math.hypot(
          kandy.position.x - milo.position.x,
          kandy.position.z - milo.position.z
        );
        if (dist <= 1.7 || (kandy.path.length === 0 && !kandy.onStairs)) {
          this.teddyKandySprayed = true;
          kandy.stopWalking(true);
          kandy.faceToward(milo.position);
          kandy.carriedItem = 'spray_bottle';
          kandy.kandyAction = 'spray_bottle';
          kandy.statusLabel = 'Gently squirting Milo with water bottle 💦';

          const aimYaw = Math.atan2(
            milo.position.x - kandy.position.x,
            milo.position.z - kandy.position.z
          );
          kandy.yaw = aimYaw;
          callbacks.triggerWaterSprayVFX?.(
            {
              x: kandy.position.x + Math.sin(aimYaw) * 0.36,
              y: 1.05,
              z: kandy.position.z + Math.cos(aimYaw) * 0.36,
            },
            { x: milo.position.x, y: 0.34, z: milo.position.z }
          );
          callbacks.playSound?.('water_spray');
          callbacks.showBubble('kandy', '👓 Kandy', '#d97706', pickKandyGentleSprayLine(), 3.4);

          // Milo stops immediately, shakes sheepishly & apologises!
          milo.miloAction = 'none';
          milo.isStartled = true;
          milo.faceToward(kandy.position);
          milo.statusLabel = 'Squirted! Apologising to Kandy 🥺🎀';
          callbacks.playSound?.('startle_yelp');
          callbacks.showBubble('milo', '🎀 Milo', '#0d9488', pickMiloApologyLine(), 3.4);
          this.teddyTimer = 1.55;
        }
        return;
      }

      this.teddyTimer -= dt;
      if (this.teddyTimer <= 0) {
        kandy.carriedItem = 'none';
        kandy.kandyAction = 'none';
        kandy.clearScriptOverride();
        kandy.statusLabel = 'Put spray bottle away';

        milo.isStartled = false;
        this.startReturnTeddyHome(grid, registry, agents, allAgents, callbacks);
      }
      return;
    }

    if (this.teddyPhase === 'happy_celebrate') {
      this.teddyTimer -= dt;
      if (this.teddyTimer <= 0) {
        milo.miloAction = 'none';
        this.startReturnTeddyHome(grid, registry, agents, allAgents, callbacks);
      }
      return;
    }

    if (this.teddyPhase === 'returning_teddy') {
      if (milo.onStairs || milo.path.length > 0) return;

      const home = this.teddyHome;
      if (home) {
        this.placeItemNearHome(grid, registry, home, allAgents, milo.id, callbacks);
      }
      milo.carriedItem = 'none';
      milo.miloAction = 'none';
      milo.isStartled = false;
      callbacks.playSound?.('item_drop');
      milo.clearScriptOverride();
      milo.statusLabel = this.teddyCaughtByKandy
        ? 'Sorry — Mr. Teddy put back neatly 🥺🎀'
        : 'Very happy & Mr. Teddy back home! 🎀✨';
      this.teddyPhase = 'idle';
      this.teddyHome = null;
      this.teddyTimer = 0;
      this.teddyHardTimeout = 0;
      this.teddyDisgustedCatTimers.clear();
      this.teddyCooldown = 58 + Math.random() * 24;
    }
  }

  private startReturnTeddyHome(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const { milo } = agents;
    const home = this.teddyHome;
    if (!home) {
      this.teardownMiloTeddyRoutine(agents, registry, callbacks);
      return;
    }

    const existing = registry.get(home.instanceId);
    if (existing) {
      callbacks.runTransientWorldMutation(() => {
        registry.removeObject(existing.instanceId);
      });
    }
    milo.carriedItem = 'milo_teddy';
    callbacks.playSound?.('item_pickup');

    // Approach the open tile right in front of Teddy's home spot so dropping Teddy never traps Milo!
    const standBesideHome: TileCoord = {
      floor: home.floor,
      x: home.x,
      z: Math.min(13, home.z + 1),
    };
    const returnTile =
      findNearestUnoccupiedWalkableTile(grid, standBesideHome, allAgents, milo.id, 3) ??
      findNearestUnoccupiedWalkableTile(
        grid,
        { floor: home.floor, x: home.x, z: home.z },
        allAgents,
        milo.id,
        3
      );

    if (
      returnTile &&
      milo.walkToTile(
        grid,
        returnTile,
        this.teddyCaughtByKandy
          ? 'Taking Mr. Teddy straight back home 🥺🧸'
          : 'Happily returning Mr. Teddy home 🧸✨',
        allAgents
      )
    ) {
      this.teddyPhase = 'returning_teddy';
      this.teddyHardTimeout = 22;
    } else {
      this.placeItemNearHome(grid, registry, home, allAgents, milo.id, callbacks);
      milo.carriedItem = 'none';
      milo.miloAction = 'none';
      milo.clearScriptOverride();
      this.teddyPhase = 'idle';
      this.teddyHome = null;
    }
  }

  private teardownMiloTeddyRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const { milo, kandy } = agents;
    if (this.teddyHome) {
      const home = this.teddyHome;
      const existing = registry.get(home.instanceId);
      if (existing && (existing.x !== home.x || existing.z !== home.z || existing.floor !== home.floor)) {
        const prevFloor = existing.floor;
        const prevX = existing.x;
        const prevZ = existing.z;
        const prevRot = existing.rotation;
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(existing.instanceId);
        });
        const placed = this.restoreObjectNearHome(registry, home, callbacks, grid, milo.id);
        if (!placed && !registry.get(home.instanceId)) {
          callbacks.runTransientWorldMutation(() => {
            registry.placeNew(home.instanceId, 'milo_teddy', prevFloor, prevX, prevZ, prevRot);
          });
        }
      } else if (!existing) {
        this.restoreObjectNearHome(registry, home, callbacks, grid, milo.id);
      }
    }
    if (milo.carriedItem === 'milo_teddy') {
      milo.carriedItem = 'none';
    }
    milo.miloAction = 'none';
    milo.isStartled = false;
    if (this.teddyPhase !== 'idle') {
      if (!milo.onStairs) milo.stopWalking(true);
      milo.clearScriptOverride();
    }
    if (this.teddyPhase === 'caught_spray') {
      if (kandy.carriedItem === 'spray_bottle') kandy.carriedItem = 'none';
      if (kandy.kandyAction === 'spray_bottle') kandy.kandyAction = 'none';
      if (!kandy.onStairs) kandy.stopWalking(true);
      kandy.clearScriptOverride();
    }
    this.teddyPhase = 'idle';
    this.teddyHome = null;
    this.teddyTimer = 0;
    this.teddyHardTimeout = 0;
    this.teddyKandySprayed = false;
    this.teddyDisgustedCatTimers.clear();
  }

  // ==================== 9. RAJA GREAT BATHROOM TOILET-PAPER UNRAVEL & KANDY TIDY-UP ====================
  private updateRajaToiletPaper(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { raja, kandy } = agents;

    if (this.rajaTpPhase === 'idle') {
      if (
        autonomyEnabled &&
        timeOfDay !== 'night' &&
        this.rajaTpCooldown <= 0 &&
        this.toiletPhase === 'idle' &&
        !(kandy.floor === 1 && kandy.currentRoom === 'bathroom') &&
        !raja.onStairs &&
        !raja.inScriptOverride &&
        !raja.isOutdoors &&
        raja.state !== 'napping'
      ) {
        if (this.triggerRajaToiletPaper(grid, registry, agents, allAgents, callbacks)) {
          this.rajaTpCooldown = 72 + Math.random() * 28;
        } else {
          this.rajaTpCooldown = 18;
        }
      }
      return;
    }

    if (this.rajaTpPhase !== 'mess_waiting') {
      this.rajaTpHardTimeout -= dt;
      if (this.rajaTpHardTimeout <= 0) {
        this.teardownRajaToiletPaper(agents, callbacks);
        return;
      }
    }

    if (this.rajaTpPhase === 'to_roll') {
      if (raja.onStairs || raja.path.length > 0) return;

      const dist = Math.hypot(raja.position.x - 1.12, raja.position.z - 4.68);
      if (raja.floor !== 1 || dist > 1.55) {
        const retry =
          findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 2, z: 9 }, allAgents, raja.id, 2) ??
          { floor: 1 as const, x: 2, z: 9 };
        if (!raja.walkToTile(grid, retry, 'Sneaking up to the toilet roll! 🧻👼', allAgents)) {
          this.teardownRajaToiletPaper(agents, callbacks);
        }
        return;
      }

      // Stand right by the South-wall chrome toilet roll holder & start batting it furiously!
      raja.floor = 1;
      raja.position = { x: 1.06, y: FLOOR_HEIGHT, z: 4.66 };
      raja.yaw = -0.68; // Facing South-West toward the South-wall holder at (0.72, 4.93)
      raja.state = 'idle';
      raja.speed = 0;
      raja.catAction = 'tp_bat';
      raja.statusLabel = 'Batting & unraveling the toilet roll!! 🧻👼';
      callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaTpUnravelLine(), 3.2);
      callbacks.playSound?.('tp_unravel');
      callbacks.playSound?.('meow_raja');
      this.rajaTpPhase = 'unraveling';
      this.rajaTpTimer = 3.4;
      this.rajaTpHardTimeout = 24;
      return;
    }

    if (this.rajaTpPhase === 'unraveling') {
      this.rajaTpTimer -= dt;
      this.rajaTpMessAmount = Math.min(1, 1 - Math.max(0, this.rajaTpTimer) / 3.4);
      callbacks.setBathroomTPMessVFX?.(this.rajaTpMessAmount, true);

      if (!this.rajaTpSecondRipPlayed && this.rajaTpTimer <= 1.75) {
        this.rajaTpSecondRipPlayed = true;
        callbacks.playSound?.('tp_unravel');
      }

      // Any pet witness already in the Bathroom reacts!
      if (!this.rajaTpWitnessDone && this.rajaTpTimer <= 2.3) {
        const witnesses: Array<'rani' | 'billie' | 'milo'> = ['rani', 'billie', 'milo'];
        for (const wid of witnesses) {
          const w = agents[wid];
          if (w.floor === 1 && w.currentRoom === 'bathroom' && !w.onStairs && !w.isOutdoors) {
            const meta = PET_ROUTINE_META[wid];
            callbacks.showBubble(wid, meta.label, meta.color, pickBathroomTpWitnessLine(wid), 3.4);
            callbacks.playSound?.(meta.sfx);
            this.rajaTpWitnessDone = true;
            break;
          }
        }
      }

      if (this.rajaTpTimer <= 0) {
        this.rajaTpMessAmount = 1;
        callbacks.setBathroomTPMessVFX?.(1, true);
        raja.position = { x: 1.56, y: FLOOR_HEIGHT, z: 4.06 };
        raja.yaw = Math.PI * 0.25;
        raja.catAction = 'tp_pounce';
        raja.statusLabel = 'Pouncing in the toilet-paper snowstorm!! 🧻✨';
        callbacks.showBubble(
          'raja',
          '👼 Raja',
          '#ca8a04',
          'HAHA!! PAPER SNOWSTORM!! Best bathroom ever!! 🧻✨',
          2.8
        );
        callbacks.playSound?.('tp_unravel');
        this.rajaTpPhase = 'pouncing_pile';
        this.rajaTpTimer = 2.1;
      }
      return;
    }

    if (this.rajaTpPhase === 'pouncing_pile') {
      this.rajaTpTimer -= dt;
      if (this.rajaTpTimer <= 0) {
        // Prank finished — leave the 3D ribbon & shredded tissue mess on the Bathroom floor for Kandy to discover!
        raja.catAction = 'none';
        raja.clearScriptOverride();
        raja.statusLabel = 'Left a toilet-paper snowstorm! 🧻👼';
        callbacks.setBathroomTPMessVFX?.(1, false);
        this.rajaTpPhase = 'mess_waiting';
        this.rajaTpTimer = 4.5;
      }
      return;
    }

    if (this.rajaTpPhase === 'mess_waiting') {
      if (this.rajaTpMessAmount <= 0.01) {
        this.rajaTpPhase = 'idle';
        this.rajaTpMessAmount = 0;
        callbacks.setBathroomTPMessVFX?.(0, false);
        return;
      }
      this.rajaTpTimer -= dt;
      const kandyInBath = kandy.floor === 1 && kandy.currentRoom === 'bathroom';
      const kandyReadyToTidy =
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        !kandy.isOutdoors &&
        kandy.state !== 'napping' &&
        this.toiletPhase === 'idle' &&
        this.coffeePhase === 'idle' &&
        this.laserPhase === 'idle' &&
        !this.isKandyBusyWithDoor();

      if (kandyReadyToTidy && (kandyInBath || this.rajaTpTimer <= 0)) {
        if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
        const tidyTile =
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 1, x: 3, z: 8 },
            allAgents,
            kandy.id,
            2
          ) ?? { floor: 1 as const, x: 3, z: 8 };
        if (kandy.walkToTile(grid, tidyTile, 'Going upstairs to clean up Raja’s loo roll! 🧻', allAgents)) {
          kandy.inScriptOverride = true;
          this.rajaTpPhase = 'kandy_to_mess';
          this.rajaTpHardTimeout = 44;
        }
      }
      return;
    }

    if (this.rajaTpPhase === 'kandy_to_mess') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      const dist = Math.hypot(kandy.position.x - 1.65, kandy.position.z - 4.1);
      if (kandy.floor !== 1 || dist > 1.75) {
        const retry =
          findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 3, z: 8 }, allAgents, kandy.id, 2) ??
          { floor: 1 as const, x: 3, z: 8 };
        if (!kandy.walkToTile(grid, retry, 'Cleaning up Raja’s toilet paper mess 🧻', allAgents)) {
          this.teardownRajaToiletPaper(agents, callbacks);
        }
        return;
      }

      kandy.faceToward({ x: 1.4, y: FLOOR_HEIGHT, z: 4.35 });
      kandy.state = 'idle';
      kandy.speed = 0;
      kandy.kandyAction = 'clean_tp';
      kandy.statusLabel = 'Rolling up Raja’s toilet paper mess 🧻';
      callbacks.showBubble('kandy', '👓 Kandy', '#d97706', pickKandyTpCleanLine(), 3.4);
      callbacks.playSound?.('grass_rustle');

      // If Raja is still upstairs (especially in the Bathroom!), he plays completely innocent!
      if (raja.floor === 1 && !raja.isOutdoors && !raja.onStairs) {
        callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaTpInnocentLine(), 3.2);
        callbacks.playSound?.('meow_raja');
      }

      this.rajaTpPhase = 'kandy_cleaning';
      this.rajaTpTimer = 2.2;
      this.rajaTpHardTimeout = 12;
      return;
    }

    if (this.rajaTpPhase === 'kandy_cleaning') {
      this.rajaTpTimer -= dt;
      this.rajaTpMessAmount = Math.max(0, this.rajaTpTimer / 2.2);
      callbacks.setBathroomTPMessVFX?.(this.rajaTpMessAmount, false);
      if (this.rajaTpTimer <= 0) {
        callbacks.setBathroomTPMessVFX?.(0, false);
        kandy.kandyAction = 'none';
        kandy.clearScriptOverride();
        kandy.statusLabel = 'Bathroom spotless again 🧻';
        this.rajaTpMessAmount = 0;
        this.rajaTpPhase = 'idle';
        this.rajaTpCooldown = 70 + Math.random() * 26;
      }
    }
  }

  /**
   * Interrupts Raja or Kandy cleanly while PRESERVING any existing Bathroom toilet-paper mess
   * on the floor (`mess_waiting`) so Kandy will still clean it up when free or right before his next toilet trip!
   */
  private pauseTpCleanupKeepMess(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    agents.raja.catAction = 'none';
    if (
      this.rajaTpPhase === 'to_roll' ||
      this.rajaTpPhase === 'unraveling' ||
      this.rajaTpPhase === 'pouncing_pile'
    ) {
      agents.raja.clearScriptOverride();
    }
    if (this.rajaTpPhase === 'kandy_to_mess' || this.rajaTpPhase === 'kandy_cleaning') {
      agents.kandy.kandyAction = 'none';
      agents.kandy.clearScriptOverride();
    }
    if (this.rajaTpMessAmount > 0.05) {
      callbacks.setBathroomTPMessVFX?.(this.rajaTpMessAmount, false);
      this.rajaTpPhase = 'mess_waiting';
      this.rajaTpTimer = 3.0;
      this.rajaTpHardTimeout = 0;
    } else {
      callbacks.setBathroomTPMessVFX?.(0, false);
      this.rajaTpMessAmount = 0;
      this.rajaTpPhase = 'idle';
      this.rajaTpTimer = 0;
      this.rajaTpHardTimeout = 0;
      this.rajaTpWitnessDone = false;
      this.rajaTpSecondRipPlayed = false;
    }
  }

  private teardownRajaToiletPaper(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    callbacks.setBathroomTPMessVFX?.(0, false);
    this.rajaTpMessAmount = 0;
    agents.raja.catAction = 'none';
    if (
      this.rajaTpPhase === 'to_roll' ||
      this.rajaTpPhase === 'unraveling' ||
      this.rajaTpPhase === 'pouncing_pile'
    ) {
      agents.raja.clearScriptOverride();
    }
    if (this.rajaTpPhase === 'kandy_to_mess' || this.rajaTpPhase === 'kandy_cleaning') {
      agents.kandy.kandyAction = 'none';
      agents.kandy.clearScriptOverride();
    }
    this.rajaTpPhase = 'idle';
    this.rajaTpTimer = 0;
    this.rajaTpHardTimeout = 0;
    this.rajaTpWitnessDone = false;
    this.rajaTpSecondRipPlayed = false;
  }

  // ==================== 10. RAJA & KANDY RED LASER POINTER FRENZY (+ CONFUSED MILO & RANI SECRET SWIPE!) ====================
  private updateRajaLaserFrenzy(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy, raja, rani, milo } = agents;

    if (this.laserPhase === 'idle') {
      if (
        autonomyEnabled &&
        timeOfDay !== 'night' &&
        this.laserCooldown <= 0 &&
        this.toiletPhase === 'idle' &&
        this.coffeePhase === 'idle' &&
        !this.isKandyBusyWithDoor() &&
        kandy.floor === 0 &&
        kandy.currentRoom === 'living_room' &&
        raja.floor === 0 &&
        raja.currentRoom === 'living_room' &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        !raja.onStairs &&
        !raja.inScriptOverride &&
        kandy.state !== 'napping' &&
        raja.state !== 'napping'
      ) {
        if (this.triggerRajaLaserFrenzy(grid, registry, agents, allAgents, callbacks)) {
          this.laserCooldown = 66 + Math.random() * 26;
        } else {
          this.laserCooldown = 18;
        }
      }
      return;
    }

    this.laserHardTimeout -= dt;
    if (this.laserHardTimeout <= 0) {
      this.teardownRajaLaserFrenzy(agents, callbacks);
      return;
    }

    const getKandyPointerOrigin = () => {
      const aimYaw = Math.atan2(
        this.laserCurrentDot.x - kandy.position.x,
        this.laserCurrentDot.z - kandy.position.z
      );
      kandy.yaw = aimYaw;
      return {
        x: kandy.position.x + Math.sin(aimYaw) * 0.36,
        y: 1.08,
        z: kandy.position.z + Math.cos(aimYaw) * 0.36,
      };
    };

    if (this.laserPhase === 'gathering') {
      // If either Kandy or Raja was mid-staircase when triggered (or stopped short en route),
      // immediately dispatch them into the Living Room the moment they step off the stairs!
      const kInLR = kandy.floor === 0 && kandy.currentRoom === 'living_room';
      if (!kandy.onStairs) {
        if (kInLR && !this.laserKandyDispatched) {
          kandy.stopWalking(true);
          this.laserKandyDispatched = true;
        } else if (!kInLR && (!this.laserKandyDispatched || kandy.path.length === 0)) {
          if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
          const kTile =
            findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 18, z: 5 }, allAgents, kandy.id, 3) ??
            { floor: 0 as const, x: 18, z: 5 };
          kandy.walkToTile(grid, kTile, 'Grabbing red laser pointer for Raja 🔴', allAgents);
          this.laserKandyDispatched = true;
        }
      }

      const rInLR = raja.floor === 0 && raja.currentRoom === 'living_room';
      if (!raja.onStairs) {
        if (rInLR && !this.laserRajaDispatched) {
          raja.stopWalking(true);
          this.laserRajaDispatched = true;
        } else if (!rInLR && (!this.laserRajaDispatched || raja.path.length === 0)) {
          if (raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
          const rTile =
            findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 15, z: 5 }, allAgents, raja.id, 3) ??
            { floor: 0 as const, x: 15, z: 5 };
          raja.walkToTile(grid, rTile, 'Zipping in for the red laser dot! 🔴👼', allAgents);
          this.laserRajaDispatched = true;
        }
      }

      const kReady = kInLR && !kandy.onStairs && kandy.path.length === 0;
      const rReady = rInLR && !raja.onStairs && raja.path.length === 0;
      if (!kReady || !rReady) return;

      this.laserStepIdx = 0;
      this.laserCurrentDot = { ...LASER_DOT_SPOTS[0] };
      kandy.state = 'idle';
      kandy.speed = 0;
      kandy.carriedItem = 'laser_pointer';
      kandy.kandyAction = 'laser_pointer';
      kandy.statusLabel = 'Aiming red laser pointer for Raja 🔴';
      callbacks.playSound?.('laser_click');
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.laserCurrentDot);

      // Raja locks on with classic butt-wiggle stalking crouch!
      raja.state = 'idle';
      raja.speed = 0;
      raja.faceToward(this.laserCurrentDot);
      raja.catAction = 'laser_crouch';
      raja.statusLabel = 'Butt-wiggle stalking the red dot!! 🔴👼';
      callbacks.playSound?.('cat_chatter');
      callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaLaserChaseLine(), 3.0);

      this.laserPhase = 'crouch_stalk';
      this.laserTimer = 0.72;
      this.laserHardTimeout = 28;
      return;
    }

    if (this.laserPhase === 'crouch_stalk') {
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.laserCurrentDot);
      raja.faceToward(this.laserCurrentDot);
      this.laserTimer -= dt;

      // Living Room peanut gallery: Queen Rani scoffs regally & Milo gets hilariously confused!
      if (
        !this.laserRaniScoffDone &&
        this.laserStepIdx === 1 &&
        rani.floor === 0 &&
        rani.currentRoom === 'living_room' &&
        !rani.isOutdoors &&
        !rani.onStairs
      ) {
        this.laserRaniScoffDone = true;
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Honestly, chasing a dot of light? How utterly beneath Royalty... 👑🙄',
          3.2
        );
        callbacks.playSound?.('meow_rani');
      }

      if (
        !this.laserMiloCommentDone &&
        this.laserStepIdx === 2 &&
        milo.floor === 0 &&
        milo.currentRoom === 'living_room' &&
        !milo.isOutdoors &&
        !milo.onStairs
      ) {
        this.laserMiloCommentDone = true;
        callbacks.showBubble(
          'milo',
          '🎀 Milo',
          '#0d9488',
          'YIP?! WHERE DID THE TINY RED BUG GO?! I CAN’T CATCH IT!! 🎀❓',
          3.2
        );
        callbacks.playSound?.('bark_milo');
      }

      if (this.laserTimer <= 0) {
        // EXPLODE out of butt-wiggle crouch into turbo pounce sprint toward the dot!
        raja.catAction = 'none';
        raja.speedMultiplier = 1.95;
        raja.triggerPlayLeap(0.4, 0.42);
        const dotTile = worldToTile(this.laserCurrentDot.x, this.laserCurrentDot.z, 0);
        const targetTile =
          findNearestUnoccupiedWalkableTile(grid, dotTile, allAgents, raja.id, 2) ??
          { floor: 0 as const, x: 16, z: 6 };
        raja.walkToTile(grid, targetTile, 'Pouncing on the red laser dot!! 🔴👼', allAgents);
        this.laserPhase = 'pounce_chase';
        this.laserTimer = 1.55;
      }
      return;
    }

    if (this.laserPhase === 'pounce_chase') {
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.laserCurrentDot);
      this.laserTimer -= dt;

      const distToDot = Math.hypot(
        raja.position.x - this.laserCurrentDot.x,
        raja.position.z - this.laserCurrentDot.z
      );
      if (distToDot <= 0.9 || raja.path.length === 0 || this.laserTimer <= 0) {
        // Just as Raja's paws land, he leaps — and the red dot ZIPS away to the next spot!
        raja.triggerPlayLeap(0.36, 0.38);
        raja.stopWalking(false);
        this.laserStepIdx += 1;

        if (this.laserStepIdx >= 4) {
          // Bonus climax: if Queen Rani is downstairs in the Living Room & free, sweep the dot right past her paw!
          const raniCanSwipe =
            rani.floor === 0 &&
            rani.currentRoom === 'living_room' &&
            !rani.isOutdoors &&
            !rani.onStairs &&
            !rani.inScriptOverride;
          if (raniCanSwipe) {
            const frontX = rani.position.x + Math.sin(rani.yaw) * 0.42;
            const frontZ = rani.position.z + Math.cos(rani.yaw) * 0.42;
            this.laserCurrentDot = { x: frontX, y: rani.position.y, z: frontZ };
            callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.laserCurrentDot);
            raja.speedMultiplier = 1.0;
            raja.faceToward(this.laserCurrentDot);
            this.laserPhase = 'rani_tease';
            this.laserTimer = 1.45;
            return;
          }

          this.finishLaserFrenzy(agents, callbacks);
          return;
        }

        // Dart the glowing red dot across the Living Room!
        this.laserCurrentDot = { ...LASER_DOT_SPOTS[this.laserStepIdx % LASER_DOT_SPOTS.length] };
        callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.laserCurrentDot);
        raja.speedMultiplier = 1.0;
        raja.state = 'idle';
        raja.faceToward(this.laserCurrentDot);
        raja.catAction = 'laser_crouch';
        raja.statusLabel = 'Butt-wiggle stalking the red dot!! 🔴👼';
        callbacks.playSound?.('cat_chatter');
        if (this.laserStepIdx === 2) {
          callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaLaserChaseLine(), 2.8);
        }
        this.laserPhase = 'crouch_stalk';
        this.laserTimer = 0.68;
      }
      return;
    }

    if (this.laserPhase === 'rani_tease') {
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.laserCurrentDot);
      this.laserTimer -= dt;
      if (!this.laserRaniSwiped && this.laserTimer <= 1.0) {
        this.laserRaniSwiped = true;
        rani.catAction = 'paw_swipe';
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'BAP!! ...Ahem. Nobody saw that. Straightening my tiara. 👑😳',
          3.2
        );
        callbacks.playSound?.('meow_rani');
      }
      if (this.laserTimer <= 0) {
        rani.catAction = 'none';
        this.finishLaserFrenzy(agents, callbacks);
      }
      return;
    }

    if (this.laserPhase === 'finishing') {
      this.laserTimer -= dt;
      if (this.laserTimer <= 0) {
        this.teardownRajaLaserFrenzy(agents, callbacks);
        raja.statusLabel = 'Puzzled where the red dot went! 👅👼';
        kandy.statusLabel = 'Had a laugh with the laser pointer';
        this.laserCooldown = 64 + Math.random() * 26;
      }
    }
  }

  private finishLaserFrenzy(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    const { kandy, raja } = agents;
    callbacks.setRedLaserDotVFX?.(false);
    callbacks.playSound?.('laser_click');
    kandy.carriedItem = 'none';
    kandy.kandyAction = 'none';
    kandy.statusLabel = 'Clicked laser pointer off';
    raja.catAction = 'none';
    raja.speedMultiplier = 1.0;
    raja.stopWalking(true);
    raja.statusLabel = 'Checking under paws for the red dot! 🔴❓';
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      'Haha, great workout, Raja! All gone now!',
      2.6
    );
    callbacks.showBubble(
      'raja',
      '👼 Raja',
      '#ca8a04',
      'Hey!! Where’d the red dot go?! Under my paw? Nope! Blep! 👅👼',
      3.0
    );
    this.laserPhase = 'finishing';
    this.laserTimer = 1.5;
  }

  private teardownRajaLaserFrenzy(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    callbacks.setRedLaserDotVFX?.(false);
    if (this.laserPhase !== 'idle') {
      if (agents.kandy.carriedItem === 'laser_pointer') agents.kandy.carriedItem = 'none';
      if (agents.kandy.kandyAction === 'laser_pointer') agents.kandy.kandyAction = 'none';
      agents.kandy.clearScriptOverride();
      agents.raja.catAction = 'none';
      agents.raja.speedMultiplier = 1.0;
      agents.raja.clearScriptOverride();
      agents.rani.catAction = 'none';
    }
    this.laserPhase = 'idle';
    this.laserTimer = 0;
    this.laserHardTimeout = 0;
    this.laserStepIdx = 0;
    this.laserKandyDispatched = false;
    this.laserRajaDispatched = false;
    this.laserRaniScoffDone = false;
    this.laserMiloCommentDone = false;
  }

  // ==================== 11. QUEEN RANI'S MAGIC BATHROOM MIRROR ROUTINE (+ BATHROOM WITNESS GIGGLES!) ====================
  private updateRaniMagicMirror(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const { rani } = agents;

    if (this.raniMirrorPhase === 'idle') {
      if (
        autonomyEnabled &&
        timeOfDay !== 'night' &&
        this.raniMirrorCooldown <= 0 &&
        this.doorPhase === 'idle' &&
        this.toiletPhase !== 'to_sink' &&
        this.toiletPhase !== 'washing_hands' &&
        this.toiletPhase !== 'turning_tap_off' &&
        !rani.isOutdoors &&
        !rani.onStairs &&
        !rani.inScriptOverride &&
        rani.state !== 'napping' &&
        !this.kitchenRefugees.has('rani')
      ) {
        if (this.triggerRaniMagicMirror(grid, registry, agents, allAgents, callbacks)) {
          this.raniMirrorCooldown = 78 + Math.random() * 28;
        } else {
          this.raniMirrorCooldown = 18;
        }
      }
      return;
    }

    this.raniMirrorHardTimeout -= dt;
    if (this.raniMirrorHardTimeout <= 0) {
      this.teardownRaniMagicMirror(agents, registry, callbacks);
      return;
    }

    const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink' && o.floor === 1);
    if (!sink) {
      this.teardownRaniMagicMirror(agents, registry, callbacks);
      return;
    }
    const sinkCenter = registry.getWorldCenter(sink);
    const sinkRad = (-sink.rotation * Math.PI) / 180;
    const faceMirrorYaw = Math.PI + sinkRad;
    const faceAwayYaw = sinkRad;
    const perchBase = this.toiletLocalToWorld(sinkCenter, sink.rotation, -0.08, 0.04);
    const perchPos = { x: perchBase.x, y: sinkCenter.y + 0.875, z: perchBase.z };
    const sinkSlots = registry.resolveSlots(sink, 'human');
    const washSlot = sinkSlots.find((s) => s.slotId === 'wash_hands') ?? sinkSlots[0];
    const floorTile: TileCoord = washSlot?.approachTile ?? { floor: 1, x: 1, z: 2 };
    const floorPos = tileToWorld(floorTile.x, floorTile.z, floorTile.floor);

    // Anyone (Kandy, Raja, Billie, Milo) who is in OR walks into the Bathroom during the Lacy drama giggles & sniggers at Rani!
    const witnessComedyActive =
      this.raniMirrorPhase === 'rani_what_cat' ||
      this.raniMirrorPhase === 'mirror_reveal_lacy' ||
      this.raniMirrorPhase === 'rani_scoff' ||
      this.raniMirrorPhase === 'rani_peeing_mirror' ||
      this.raniMirrorPhase === 'jumping_down';
    if (witnessComedyActive) {
      const witnessIds: MirrorGiggleWitnessId[] = ['kandy', 'raja', 'billie', 'milo'];
      for (const wid of witnessIds) {
        if (this.raniMirrorGiggledIds.has(wid)) continue;
        const witness = agents[wid];
        if (
          witness.floor === sink.floor &&
          witness.currentRoom === 'bathroom' &&
          !witness.isOutdoors &&
          !witness.onStairs
        ) {
          this.raniMirrorGiggledIds.add(wid);
          const meta = getMirrorGiggleWitnessMeta(wid);
          callbacks.showBubble(wid, meta.label, meta.color, pickMirrorGiggleLine(wid), 3.6);
          if (meta.sfx) callbacks.playSound?.(meta.sfx);
        }
      }
    }

    if (this.raniMirrorPhase === 'to_sink') {
      if (rani.onStairs || rani.path.length > 0) return;

      const dist = Math.hypot(rani.position.x - floorPos.x, rani.position.z - floorPos.z);
      if (rani.floor !== sink.floor || dist > 1.35) {
        const retry =
          findNearestUnoccupiedWalkableTile(grid, floorTile, allAgents, rani.id, 2) ?? floorTile;
        if (!rani.walkToTile(grid, retry, 'Strutting upstairs to the Magic Mirror 👑🪞', allAgents)) {
          this.teardownRaniMagicMirror(agents, registry, callbacks);
        }
        return;
      }

      // Leap gracefully up onto the ceramic vanity deck!
      this.raniMirrorJumpFrom = { ...rani.position };
      this.raniMirrorJumpTo = { ...perchPos };
      this.raniMirrorJumpProgress = 0;
      rani.stopWalking(false);
      rani.inFreeformMotion = true;
      rani.state = 'walking';
      rani.yaw = faceMirrorYaw;
      rani.statusLabel = 'Leaping onto the Bathroom sink! 👑🪞';
      this.raniMirrorPhase = 'jumping_up';
      this.raniMirrorHardTimeout = 32;
      return;
    }

    if (this.raniMirrorPhase === 'jumping_up') {
      this.raniMirrorJumpProgress = Math.min(1, this.raniMirrorJumpProgress + dt / 0.42);
      const t = this.raniMirrorJumpProgress;
      rani.position = {
        x: this.raniMirrorJumpFrom.x + (this.raniMirrorJumpTo.x - this.raniMirrorJumpFrom.x) * t,
        y:
          this.raniMirrorJumpFrom.y +
          (this.raniMirrorJumpTo.y - this.raniMirrorJumpFrom.y) * t +
          Math.sin(t * Math.PI) * 0.44,
        z: this.raniMirrorJumpFrom.z + (this.raniMirrorJumpTo.z - this.raniMirrorJumpFrom.z) * t,
      };
      rani.yaw = faceMirrorYaw;
      if (t >= 1) {
        rani.position = { ...perchPos };
        rani.state = 'idle';
        rani.speed = 0;
        rani.catAction = 'mirror_admire';
        rani.statusLabel = 'Admiring herself in the Magic Mirror 👑🪞';
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Mirror, mirror on my bathroom wall — who is the prettiest in the street? 👑✨',
          3.0
        );
        callbacks.playSound?.('meow_rani');
        this.raniMirrorPhase = 'asking_mirror';
        this.raniMirrorTimer = 2.2;
      }
      return;
    }

    if (this.raniMirrorPhase === 'asking_mirror') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      this.raniMirrorTimer -= dt;
      if (this.raniMirrorTimer <= 0) {
        // Mirror comes to life with fairy-tale glow & replies!
        callbacks.setMagicMirrorVFX?.(1.0, 0, false, sinkCenter, sink.rotation);
        callbacks.playSound?.('mirror_magic');
        callbacks.showBubble(
          'magic_mirror',
          '🪞 Magic Mirror',
          '#7e22ce',
          '✨ You are by far the prettiest CAT in the street! 🪞✨',
          3.2
        );
        this.raniMirrorPhase = 'mirror_reply_cat';
        this.raniMirrorTimer = 2.3;
      }
      return;
    }

    if (this.raniMirrorPhase === 'mirror_reply_cat') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(1.0, 0, false, sinkCenter, sink.rotation);
      this.raniMirrorTimer -= dt;
      if (this.raniMirrorTimer <= 0) {
        // Rani purrs smugly at first before the word "CAT" sinks in!
        callbacks.playSound?.('purr');
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Purrrrr... naturally, of course I am— 👑♥',
          2.0
        );
        rani.statusLabel = 'Purring smugly at the mirror... 👑♥';
        this.raniMirrorPhase = 'rani_purr';
        this.raniMirrorTimer = 1.45;
      }
      return;
    }

    if (this.raniMirrorPhase === 'rani_purr') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(0.85, 0, false, sinkCenter, sink.rotation);
      this.raniMirrorTimer -= dt;
      if (this.raniMirrorTimer <= 0) {
        // Double-take outrage!!
        rani.isAngry = true;
        rani.statusLabel = 'WAIT A SECOND — "CAT"?! 👑💢';
        callbacks.playSound?.('meow_rani');
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'WAIT A SECOND!! What do you mean... "CAT"?! 👑💢',
          2.8
        );
        this.raniMirrorPhase = 'rani_what_cat';
        this.raniMirrorTimer = 1.95;
      }
      return;
    }

    if (this.raniMirrorPhase === 'rani_what_cat') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(0.85, 0, false, sinkCenter, sink.rotation);
      this.raniMirrorTimer -= dt;
      if (this.raniMirrorTimer <= 0) {
        // Mirror glows magically AGAIN and reveals a radiant glowing portrait of Lacy!
        callbacks.playSound?.('mirror_magic');
        callbacks.setMagicMirrorVFX?.(1.0, 0.08, false, sinkCenter, sink.rotation);
        callbacks.showBubble(
          'magic_mirror',
          '🪞 Magic Mirror',
          '#7e22ce',
          '✨ Lacey is the prettiest of ALL in the street! 🪞✨',
          3.4
        );
        this.raniMirrorPhase = 'mirror_reveal_lacy';
        this.raniMirrorTimer = 2.9;
      }
      return;
    }

    if (this.raniMirrorPhase === 'mirror_reveal_lacy') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      this.raniMirrorTimer -= dt;
      const elapsed = 2.9 - this.raniMirrorTimer;
      const lacyFadeIn = Math.min(1, elapsed / 0.65);
      callbacks.setMagicMirrorVFX?.(1.0, lacyFadeIn, false, sinkCenter, sink.rotation);
      if (this.raniMirrorTimer <= 0) {
        // Peak canon Lacey jealousy meltdown!
        rani.isAngry = true;
        rani.statusLabel = 'Fuming with Lacey jealousy!! 👑💢';
        callbacks.playSound?.('meow_rani');
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'HA!! LACEY?! HER AGAIN?! Oh, I’ll show this traitorous mirror what Royalty thinks of LACEY!! 👑💢',
          3.2
        );
        this.raniMirrorPhase = 'rani_scoff';
        this.raniMirrorTimer = 2.1;
      }
      return;
    }

    if (this.raniMirrorPhase === 'rani_scoff') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(1.0, 1.0, false, sinkCenter, sink.rotation);
      this.raniMirrorTimer -= dt;
      if (this.raniMirrorTimer <= 0) {
        // Spin 180° away from mirror and pee straight onto the glass as Lacy's face fades!
        rani.yaw = faceAwayYaw;
        rani.catAction = 'mirror_pee';
        rani.statusLabel = 'Peeing on the mirror in royal outrage!! 👑💢';
        callbacks.playSound?.('pee_stream');
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Take THAT, you traitorous mirror!! Let’s see Lacey sparkle through royal disapproval!! 👑😤',
          3.0
        );
        callbacks.setMagicMirrorVFX?.(0.95, 1.0, true, sinkCenter, sink.rotation);
        this.raniMirrorPhase = 'rani_peeing_mirror';
        this.raniMirrorTimer = 2.5;
      }
      return;
    }

    if (this.raniMirrorPhase === 'rani_peeing_mirror') {
      rani.position = { ...perchPos };
      rani.yaw = faceAwayYaw;
      this.raniMirrorTimer -= dt;
      const fadeOut = Math.max(0, this.raniMirrorTimer / 2.5);
      callbacks.setMagicMirrorVFX?.(fadeOut * 0.9, fadeOut, true, sinkCenter, sink.rotation);
      if (this.raniMirrorTimer <= 0) {
        // Done peeing — Lacy's face is completely gone, sliding droplets remain briefly as Rani leaps down disgusted!
        callbacks.setMagicMirrorVFX?.(0, 0, false, sinkCenter, sink.rotation);
        rani.catAction = 'none';
        rani.isAngry = false;
        rani.state = 'walking';
        rani.statusLabel = 'Jumping down disgusted! 👑😤';
        this.raniMirrorJumpFrom = { ...perchPos };
        this.raniMirrorJumpTo = { ...floorPos };
        this.raniMirrorJumpProgress = 0;
        this.raniMirrorPhase = 'jumping_down';
      }
      return;
    }

    if (this.raniMirrorPhase === 'jumping_down') {
      this.raniMirrorJumpProgress = Math.min(1, this.raniMirrorJumpProgress + dt / 0.42);
      const t = this.raniMirrorJumpProgress;
      rani.position = {
        x: this.raniMirrorJumpFrom.x + (this.raniMirrorJumpTo.x - this.raniMirrorJumpFrom.x) * t,
        y:
          this.raniMirrorJumpFrom.y +
          (this.raniMirrorJumpTo.y - this.raniMirrorJumpFrom.y) * t +
          Math.sin(t * Math.PI) * 0.36,
        z: this.raniMirrorJumpFrom.z + (this.raniMirrorJumpTo.z - this.raniMirrorJumpFrom.z) * t,
      };
      rani.yaw = faceAwayYaw;
      if (t >= 1) {
        rani.position = { ...floorPos };
        rani.floor = sink.floor;
        rani.inFreeformMotion = false;
        rani.state = 'idle';
        rani.speed = 0;
        rani.catAction = 'none';
        rani.isAngry = false;
        rani.clearScriptOverride();
        rani.statusLabel = 'Storming off disgusted! 👑😤';
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Hmph! Utterly disgusting, traitorous glass. I shall NEVER look in it again! 👑😤',
          3.4
        );
        callbacks.playSound?.('meow_rani');
        this.raniMirrorPhase = 'idle';
        this.raniMirrorTimer = 0;
        this.raniMirrorHardTimeout = 0;
        this.raniMirrorCooldown = 78 + Math.random() * 26;
      }
    }
  }

  private teardownRaniMagicMirror(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    callbacks.setMagicMirrorVFX?.(0, 0, false);
    if (this.raniMirrorPhase !== 'idle') {
      const rani = agents.rani;
      const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink' && o.floor === 1);
      if (rani.inFreeformMotion || Math.abs(rani.position.y - rani.floor * FLOOR_HEIGHT) > 0.12) {
        const sinkSlots = sink ? registry.resolveSlots(sink, 'human') : [];
        const washSlot = sinkSlots.find((s) => s.slotId === 'wash_hands') ?? sinkSlots[0];
        let floorTile: TileCoord = washSlot?.approachTile ?? { floor: 1, x: 1, z: 2 };
        if (grid && !grid.isWalkable(floorTile.floor, floorTile.x, floorTile.z)) {
          floorTile =
            findNearestUnoccupiedWalkableTile(grid, floorTile, [], rani.id, 4) ?? floorTile;
        }
        rani.position = tileToWorld(floorTile.x, floorTile.z, floorTile.floor);
        rani.floor = floorTile.floor;
      }
      if (!rani.onStairs) rani.stopWalking(true);
      rani.state = 'idle';
      rani.inFreeformMotion = false;
      rani.catAction = 'none';
      rani.isAngry = false;
      rani.clearScriptOverride();
    }
    this.raniMirrorPhase = 'idle';
    this.raniMirrorTimer = 0;
    this.raniMirrorHardTimeout = 0;
    this.raniMirrorJumpProgress = 0;
    this.raniMirrorGiggledIds.clear();
  }

  private maybeTriggerPetRoutineComment(
    room: string,
    floor: FloorIndex,
    context: RoutineCommentContext,
    agents: ActivityAgents,
    callbacks: ActivityCallbacks
  ): boolean {
    const petIds: RoutinePetId[] = ['rani', 'raja', 'billie', 'milo'];
    const witnesses = petIds.filter((id) => {
      const pet = agents[id];
      return !pet.isOutdoors && !pet.onStairs && pet.floor === floor && pet.currentRoom === room;
    });
    if (witnesses.length === 0) return false;
    const chosenId = witnesses[Math.floor(Math.random() * witnesses.length)];
    const meta = PET_ROUTINE_META[chosenId];
    const line = pickPetRoutineComment(chosenId, context);
    callbacks.showBubble(chosenId, meta.label, meta.color, line, 3.6);
    callbacks.playSound?.(meta.sfx);
    return true;
  }

  private toiletLocalToWorld(
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg: number,
    lx: number,
    lz: number
  ): { x: number; y: number; z: number } {
    const rad = (-rotationDeg * Math.PI) / 180;
    return {
      x: toiletCenter.x + lx * Math.cos(rad) + lz * Math.sin(rad),
      y: toiletCenter.y,
      z: toiletCenter.z - lx * Math.sin(rad) + lz * Math.cos(rad),
    };
  }

  // ==================== HELPERS ====================
  /** Picks a lawn waypoint well away from the chasing pet (and current prey position) for natural zig-zag evasion. */
  private pickEvadingRoutePoint(
    route: ReadonlyArray<{ x: number; z: number }>,
    petPos: { x: number; z: number },
    preyPos: { x: number; z: number },
    seq: number
  ): { x: number; z: number } {
    const candidates = route.filter(
      (pt) =>
        Math.hypot(pt.x - petPos.x, pt.z - petPos.z) >= 2.5 &&
        Math.hypot(pt.x - preyPos.x, pt.z - preyPos.z) >= 1.5
    );
    if (candidates.length > 0) {
      return candidates[seq % candidates.length];
    }
    // Fallback: pick whichever lawn point is farthest from the chasing pet!
    let best = route[0];
    let bestD = -1;
    for (const pt of route) {
      const d = Math.hypot(pt.x - petPos.x, pt.z - petPos.z);
      if (d > bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best;
  }

  /** Keeps chased bird/squirrel strictly at least `minGap` meters ahead of the pursuing pet on open lawn. */
  private enforcePreySafeGap(
    preyPos: { x: number; y: number; z: number },
    petPos: { x: number; z: number },
    minGap: number
  ): void {
    const dx = preyPos.x - petPos.x;
    const dz = preyPos.z - petPos.z;
    const d = Math.hypot(dx, dz);
    if (d < minGap) {
      let nx = d > 0.001 ? dx / d : 1;
      let nz = d > 0.001 ? dz / d : 0;
      let candX = petPos.x + nx * minGap;
      let candZ = petPos.z + nz * minGap;
      // If pushing North would hit the house wall, deflect South/outward while preserving full `minGap`!
      if (
        candX >= OUTDOOR_LIVING_OBSTACLE.minX &&
        candX <= OUTDOOR_LIVING_OBSTACLE.maxX &&
        candZ < OUTDOOR_LIVING_OBSTACLE.maxZ + 0.3
      ) {
        nz = Math.max(0.25, Math.abs(nz));
        const len = Math.hypot(nx, nz) || 1;
        nx /= len;
        nz /= len;
        candX = petPos.x + nx * minGap;
        candZ = petPos.z + nz * minGap;
      }
      preyPos.x = candX;
      preyPos.z = candZ;
    }
  }

  /**
   * Pursues a fleeing bird/squirrel around the house corners while strictly preserving at least
   * `minGap` meters of distance during the active chase (Raja & Milo close in during pounce/catch!).
   */
  private pursueOutdoorAtSafeGap(
    pet: CharacterAgent,
    preyPos: { x: number; y: number; z: number },
    speed: number,
    minGap: number,
    dt: number
  ): void {
    const dist = Math.hypot(preyPos.x - pet.position.x, preyPos.z - pet.position.z);
    if (dist <= minGap + 0.03) {
      pet.state = 'walking';
      pet.speed = speed * 0.45;
      pet.faceToward({ x: preyPos.x, y: GRASS_Y, z: preyPos.z });
      return;
    }
    const maxStepSpeed = Math.min(speed, (dist - minGap) / Math.max(0.001, dt));
    pet.state = 'walking';
    this.glideOutdoorAroundHouse(pet, { x: preyPos.x, y: GRASS_Y, z: preyPos.z }, maxStepSpeed, dt);
  }

  /**
   * Moves an outdoor pet smoothly toward `target` while automatically steering around the
   * L-shaped house corners (Living Room wall + Photo Fridge-Freezer & Kitchen walls) so NO
   * outdoor cat or dog ever cuts through a wall or furniture on the way out or back!
   */
  private glideOutdoorAroundHouse(
    agent: CharacterAgent,
    target: { x: number; y: number; z: number },
    speed: number,
    dt: number
  ): boolean {
    const ax = agent.position.x;
    const az = agent.position.z;
    const bx = target.x;
    const bz = target.z;

    let steerTarget = target;
    if (segmentIntersectsRect2D(ax, az, bx, bz, OUTDOOR_LIVING_OBSTACLE)) {
      if (ax < OUTDOOR_LIVING_OBSTACLE.minX || bx < OUTDOOR_LIVING_OBSTACLE.minX) {
        steerTarget = SW_LIVING_CORNER_GATE;
      } else if (az > 3.5 || bz > 3.5) {
        steerTarget = SE_LIVING_CORNER_GATE;
      } else {
        steerTarget = NE_LIVING_CORNER_GATE;
      }
    } else if (segmentIntersectsRect2D(ax, az, bx, bz, OUTDOOR_KITCHEN_OBSTACLE)) {
      steerTarget = SW_KITCHEN_CORNER_GATE;
    }

    const reachedSteer = this.glideAgentToward(agent, steerTarget, speed, dt);
    return steerTarget === target && reachedSteer;
  }

  private glideAgentToward(
    agent: CharacterAgent,
    target: { x: number; y: number; z: number },
    speed: number,
    dt: number
  ): boolean {
    const dx = target.x - agent.position.x;
    const dz = target.z - agent.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.04) {
      agent.position = { ...target };
      agent.speed = 0;
      return true;
    }
    const step = Math.min(dist, speed * dt);
    agent.position = {
      x: agent.position.x + (dx / dist) * step,
      y: target.y,
      z: agent.position.z + (dz / dist) * step,
    };
    agent.yaw = Math.atan2(dx, dz);
    agent.speed = speed;
    return false;
  }

  /**
   * Restores a temporarily removed household item (Milo's blanket, teddy, or lime ball) at its
   * saved home tile, or falls back to the nearest valid tile on the same floor if Build Mode
   * occupied the original tile — guaranteeing Milo's items are NEVER silently lost on cancel!
   */
  private restoreObjectNearHome(
    registry: WorldRegistry,
    item: StoredItemHome,
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    selfId = ''
  ): boolean {
    if (registry.get(item.instanceId)) return true;
    let placed = false;
    callbacks.runTransientWorldMutation(() => {
      const exact = registry.placeNew(
        item.instanceId,
        item.defId,
        item.floor,
        item.x,
        item.z,
        item.rotation
      );
      if (exact.valid) {
        placed = true;
        return;
      }
      if (grid) {
        const fallback = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: item.floor, x: item.x, z: item.z },
          [],
          selfId,
          6
        );
        if (fallback) {
          const res = registry.placeNew(
            item.instanceId,
            item.defId,
            fallback.floor,
            fallback.x,
            fallback.z,
            item.rotation
          );
          if (res.valid) {
            placed = true;
            return;
          }
        }
      }
      // Expanding ring fallback (works even without NavGrid reference)
      for (let r = 1; r <= 6 && !placed; r++) {
        for (let dz = -r; dz <= r && !placed; dz++) {
          for (let dx = -r; dx <= r && !placed; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const res = registry.placeNew(
              item.instanceId,
              item.defId,
              item.floor,
              item.x + dx,
              item.z + dz,
              item.rotation
            );
            if (res.valid) {
              placed = true;
            }
          }
        }
      }
    });
    return placed;
  }

  private placeItemNearHome(
    grid: NavGrid,
    registry: WorldRegistry,
    item: StoredItemHome,
    allAgents: readonly CharacterAgent[],
    selfId: string,
    callbacks: ActivityCallbacks
  ): void {
    callbacks.runTransientWorldMutation(() => {
      const exact = registry.placeNew(item.instanceId, item.defId, item.floor, item.x, item.z, item.rotation);
      if (!exact.valid) {
        const fallback = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: item.floor, x: item.x, z: item.z },
          allAgents,
          selfId,
          4
        );
        if (fallback) {
          registry.placeNew(
            item.instanceId,
            item.defId,
            fallback.floor,
            fallback.x,
            fallback.z,
            item.rotation
          );
        }
      }
    });
  }
}
