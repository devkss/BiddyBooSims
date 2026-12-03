import type { SoundEffectId } from '../audio/SoundEngine';
import {
  tileToWorld,
  type FloorIndex,
  type TileCoord,
} from '../config/houseLayout';
import type { RotationDeg } from '../config/objectCatalog';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { CharacterAgent } from './CharacterAgent';
import type { NavGrid } from './NavGrid';
import { findNearestUnoccupiedWalkableTile, getSlotOccupant } from './Occupancy';
import type { PetBubbleCallback } from './PetBehaviorDirector';
import type {
  KnockableSurfaceDefId,
  TabletopPropManager,
} from './TabletopPropManager';
import type { WorldRegistry } from './WorldRegistry';

export interface ActivityAgents {
  kandy: CharacterAgent;
  rani: CharacterAgent;
  raja: CharacterAgent;
  billie: CharacterAgent;
  milo: CharacterAgent;
  /** Optional visiting neighbourhood Ginger Intruder Cat (appears outside Back Door cat flap!) */
  ginger?: CharacterAgent;
}

export type GardenFlowerKind = 'yellow_flower' | 'red_rose';
export type OutdoorCatActivity = 'chase_bird' | 'grass_poo';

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
  /** Runs a temporary registry mutation (pick up / drop carried item) without overwriting saved localStorage */
  runTransientWorldMutation: (fn: () => void) => void;
  /** Optional procedural SFX hook (meows, barks, lighter, kettle, ceramic clatter, thunderclap, etc.) */
  playSound?: (id: SoundEffectId) => void;
  /** Optional callback to hide/show the display Mjölnir on top of the filing cabinet while Kandy wields it */
  setCabinetMjolnirVisible?: (visible: boolean) => void;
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

export type ThorPhase =
  | 'idle'
  | 'to_hammer'
  | 'to_center'
  | 'proclaiming'
  | 'lightning_storm'
  | 'returning_hammer'
  | 'setting_down';

export const THOR_INSCRIPTION_QUOTE =
  'Whosoever holds this hammer, if he be worthy, shall possess the power of Thor.';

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
    thresholdOut: { x: 12.78, y: 0, z: 1.0 },
    outsideSpot: { x: 13.35, y: 0, z: 1.05 },
    waitFaceYaw: -Math.PI / 2, // Facing West back toward Front Door
    label: 'front door',
  },
  back: {
    kandyTile: { floor: 0, x: 6, z: 8 },
    raniInTile: { floor: 0, x: 7, z: 9 },
    insidePos: { x: 3.55, y: 0, z: 4.42 },
    thresholdOut: { x: 3.5, y: 0, z: 5.38 },
    outsideSpot: { x: 3.45, y: 0, z: 6.15 }, // Sunny back patio
    waitFaceYaw: Math.PI, // Facing North back toward Kitchen Back Door
    label: 'back door',
  },
};

const CAT_FLAP_IN_TILE: TileCoord = { floor: 0, x: 7, z: 9 };
const CAT_FLAP_INSIDE_POS = { x: 3.5, y: 0, z: 4.52 };
const CAT_FLAP_OUTSIDE_POS = { x: 3.5, y: 0, z: 5.36 };
const GRASS_Y = -0.11;

// Open green grass lawn coordinates (clear of patio slab, bushes & house walls!)
const LAWN_BIRD_ROUTES: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: 2.75, z: 7.65 },
    { x: 4.55, z: 8.25 },
    { x: 3.15, z: 8.85 },
    { x: 4.65, z: 7.55 },
    { x: 2.45, z: 8.55 },
  ],
  front: [
    { x: 13.75, z: 2.25 },
    { x: 15.25, z: 2.75 },
    { x: 14.35, z: 0.05 },
    { x: 15.35, z: 2.05 },
    { x: 13.65, z: 2.85 },
  ],
};

const LAWN_POO_SPOTS: Record<ExteriorDoorKind, Array<{ x: number; z: number }>> = {
  back: [
    { x: 2.85, z: 7.75 },
    { x: 3.85, z: 8.15 },
    { x: 4.55, z: 7.85 },
    { x: 3.2, z: 8.65 },
    { x: 4.25, z: 8.75 },
  ],
  front: [
    { x: 13.9, z: 2.35 },
    { x: 14.85, z: 2.65 },
    { x: 14.2, z: -0.35 },
    { x: 15.15, z: 2.15 },
    { x: 13.65, z: 2.75 },
  ],
};

const GINGER_SPAWN_POS = { x: -0.85, y: GRASS_Y, z: 6.45 };
const GINGER_FLEE_POS = { x: -1.85, y: GRASS_Y, z: 6.85 };

type OutdoorSubPhase =
  | 'to_grass'
  | 'bird_chasing'
  | 'bird_fly_away'
  | 'poo_squatting'
  | 'poo_admiring';

interface OutdoorActivityRun {
  kind: OutdoorCatActivity;
  door: ExteriorDoorKind;
  subPhase: OutdoorSubPhase;
  targetSpot: { x: number; y: number; z: number };
  stepAsideSpot: { x: number; y: number; z: number };
  timer: number;
  // Bird chase state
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
  catId: 'raja' | 'billie';
  phase: CatFlapPhase;
  preferredActivity?: OutdoorCatActivity;
  outdoorRun: OutdoorActivityRun | null;
  timer: number;
  hardTimeout: number;
}

export type GingerIntruderPhase =
  | 'idle'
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

  // 1b. Independent Cat Flap Trips for Raja & Billie (NEVER Queen Rani!) + shared garden bird lock
  private catFlapTrips = new Map<'raja' | 'billie', CatFlapTrip>();
  private catFlapAutoCooldown = 28;
  private catFlapCloseTimer = 0;
  private birdOwnerCatId: string | null = null;
  private lawnSpotSeq = 0;

  // 1c. Visiting Ginger Intruder Cat & Billie Security Escort!
  private gingerIntruderPhase: GingerIntruderPhase = 'idle';
  private gingerVisible = false;
  private gingerTimer = 0;
  private gingerHardTimeout = 0;
  private gingerAutoCooldown = 32;
  private billieDetectedFromOutsideKitchen = false;

  // 2. Milo Night/Morning Blanket Routine
  private blanketPhase: BlanketRoutinePhase = 'idle';
  private blanketHardTimeout = 0;
  private carriedBlanketMeta: StoredItemHome | null = null;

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

  // 6. Kandy Brew Mug Timer
  private kandyMugCarryTimer = 0;

  // 7. Thor's Hammer (Mjölnir) Worthiness & Room-Wide Lightning Transformation!
  private thorPhase: ThorPhase = 'idle';
  private thorCabinetId: string | null = null;
  private thorTimer = 0;
  private thorHardTimeout = 0;
  private thorLightningActive = false;
  private thorAudience: CharacterAgent[] = [];
  private thorQueuedAwe: Array<{
    delay: number;
    petId: string;
    label: string;
    color: string;
    line: string;
    sfx: SoundEffectId;
  }> = [];

  get isDoorServiceActive(): boolean {
    return this.doorPhase !== 'idle';
  }

  get activeRaniDoor(): ExteriorDoorKind {
    return this.activeDoor;
  }

  get isRaniWaitingOutside(): boolean {
    return this.doorPhase === 'rani_waiting_return' || this.doorPhase === 'rani_outside';
  }

  isCatUsingCatFlap(catId: string): boolean {
    return this.catFlapTrips.has(catId as 'raja' | 'billie');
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

  get isMiloBlanketRoutineActive(): boolean {
    return this.blanketPhase !== 'idle';
  }

  get isMiloGuardActive(): boolean {
    return this.guardPhase !== 'idle';
  }

  get isKandySmoking(): boolean {
    return this.smokePhase === 'smoking';
  }

  get isThorActive(): boolean {
    return this.thorPhase !== 'idle';
  }

  get isThorLightningActive(): boolean {
    return this.thorLightningActive;
  }

  get thorWorthinessPhase(): ThorPhase {
    return this.thorPhase;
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

  cancelAll(agents: ActivityAgents, registry: WorldRegistry, callbacks: ActivityCallbacks): void {
    this.teardownDoorService(agents, callbacks);
    this.teardownCatFlapTrips(agents, callbacks);
    this.teardownGingerIntruder(agents, callbacks);
    this.teardownBlanketRoutine(agents, registry, callbacks);
    this.teardownMiloGuard(agents, registry, callbacks);
    this.teardownSmokeBreak(agents);
    this.teardownThorWorthiness(agents, callbacks);
    this.kandyTidyingPropId = null;
    this.kandyTidyTimeout = 0;
  }

  /**
   * Triggers Kandy's epic Thor's Hammer (Mjölnir) Worthiness & Room-Wide Lightning Sequence!
   * 1. Kandy walks over to Mjölnir on the filing cabinet and picks it up.
   * 2. Walks to the center of the Living Room, raises Mjölnir skyward, and speaks the inscription.
   * 3. Crack of thunder -> transforms into Thor's costume & shoots lightning bolts all over the room!
   * 4. Cats & Milo currently in the Living Room gaze up in awe ("You are my hero!").
   * 5. Walks back, sets Mjölnir down on the cabinet, and reverts to normal clothes & normal actions!
   */
  triggerThorWorthiness(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    targetCabinetId?: string
  ): boolean {
    if (this.thorPhase !== 'idle') return false;
    const { kandy } = agents;
    if (kandy.onStairs) return false;

    const cabinet =
      (targetCabinetId ? registry.get(targetCabinetId) : undefined) ??
      registry.getAll().find((o) => o.def.defId === 'mjolnir_filing_cabinet');
    if (!cabinet) return false;

    // Cleanly preempt non-critical Kandy activities (e.g., smoke break or idle sitting) when player clicks Mjölnir!
    if (this.smokePhase !== 'idle') {
      this.teardownSmokeBreak(agents);
    }
    if (kandy.inScriptOverride) return false;
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const slot = registry.resolveSlots(cabinet, 'human')[0];
    const approach =
      slot?.approachTile ??
      findNearestUnoccupiedWalkableTile(
        grid,
        { floor: cabinet.floor, x: cabinet.x, z: cabinet.z + 1 },
        allAgents,
        kandy.id,
        3
      );
    if (!approach) return false;

    if (!kandy.walkToTile(grid, approach, "Heading for Thor's Hammer ⚡", allAgents)) {
      return false;
    }

    this.thorCabinetId = cabinet.instanceId;
    this.thorPhase = 'to_hammer';
    this.thorTimer = 0;
    this.thorHardTimeout = 30;
    this.thorLightningActive = false;
    this.thorAudience = [];
    this.thorQueuedAwe = [];
    kandy.inScriptOverride = true;
    callbacks.showBubble('kandy', '👓 Kandy', '#d97706', "Let's see if I'm still worthy... ⚡", 2.4);
    return true;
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
    if (rani.onStairs || kandy.onStairs || rani.inScriptOverride || kandy.inScriptOverride) {
      return false;
    }

    const door: ExteriorDoorKind =
      preferredDoor ??
      (rani.currentRoom === 'kitchen' ? 'back' : Math.random() < 0.5 ? 'back' : 'front');
    const spec = DOOR_SPECS[door];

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
      `Answering Queen Rani at the ${spec.label}`,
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
      door === 'back'
        ? 'Too grand for the cat flap, eh? Coming to open the back door!'
        : 'Right away, Your Majesty! Coming!',
      3.2
    );
    return true;
  }

  /**
   * Sends Kandy to open whichever door Queen Rani is currently waiting outside (Front or Back!).
   * Works even when Autonomy is OFF so the user can manually let Rani back inside anytime!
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
    if (kandy.onStairs) return false;

    // If Rani was still wandering outside, bring her immediately to the outside threshold
    if (this.doorPhase === 'rani_outside') {
      if (this.birdOwnerCatId === 'rani') {
        this.birdOwnerCatId = null;
        callbacks.setGardenBirdState?.(false);
      }
      this.raniOutdoorRun = null;
      this.doorPhase = 'rani_waiting_return';
      this.doorReminderTimer = 8.0;
      rani.state = 'walking';
      rani.statusLabel = `Waiting for Kandy at ${DOOR_SPECS[this.activeDoor].label}! 👑`;
    }

    if (this.smokePhase !== 'idle') this.teardownSmokeBreak(agents);
    if (kandy.inScriptOverride && this.thorPhase !== 'idle') return false;
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const spec = DOOR_SPECS[this.activeDoor];
    const ok = kandy.walkToTile(
      grid,
      spec.kandyTile,
      `Opening ${spec.label} for Queen Rani`,
      allAgents
    );
    if (!ok) return false;

    kandy.inScriptOverride = true;
    this.kandySummonedForReturn = true;
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      '#d97706',
      `Coming to open the ${spec.label}, Your Majesty!`,
      2.6
    );
    return true;
  }

  /**
   * Allows Raja or Billie (all cats EXCEPT Queen Rani!) to freely push through the Kitchen
   * Back Door microchip cat flap onto the Back Patio and push back in whenever they like!
   * Strictly refuses Queen Rani (she is too proud for a cat flap and demands Kandy open the Back Door).
   */
  triggerCatFlapTrip(
    cat: CharacterAgent,
    grid: NavGrid,
    _agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredActivity?: OutdoorCatActivity
  ): boolean {
    if (cat.species !== 'cat') return false;
    // Queen Rani is strictly too proud to ever use a cat flap!
    if (cat.id === 'rani') {
      return false;
    }
    const catId = cat.id as 'raja' | 'billie';
    const existing = this.catFlapTrips.get(catId);
    if (existing) {
      // If cat is already outside on the grass and user clicks Back Door, call them back in through flap!
      if (existing.phase === 'outside_activity') {
        if (this.birdOwnerCatId === cat.id) {
          this.birdOwnerCatId = null;
          callbacks.setGardenBirdState?.(false);
        }
        existing.outdoorRun = null;
        existing.phase = 'to_flap_out';
        existing.timer = 0;
        cat.state = 'walking';
        cat.statusLabel = 'Heading back through cat flap! 👼';
        return true;
      }
      return false;
    }

    if (cat.onStairs || cat.inScriptOverride || cat.isOutdoors) return false;
    if (cat.getActiveSlot()) cat.vacateActiveSlot(grid, allAgents);

    const approach =
      findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, cat.id, 2) ??
      CAT_FLAP_IN_TILE;
    if (!cat.walkToTile(grid, approach, 'Heading for the cat flap! 👼', allAgents)) {
      return false;
    }

    cat.inScriptOverride = true;
    this.catFlapTrips.set(catId, {
      catId,
      phase: 'to_flap_in',
      preferredActivity,
      outdoorRun: null,
      timer: 0,
      hardTimeout: 28,
    });
    const color = catId === 'raja' ? '#ca8a04' : '#334155';
    callbacks.showBubble(
      catId,
      `👼 ${cat.displayName}`,
      color,
      catId === 'raja'
        ? 'Zooming out through the cat flap! 👼'
        : 'Popping out through the cat flap for fresh air. 👼',
      2.6
    );
    callbacks.playSound?.(catId === 'raja' ? 'meow_raja' : 'meow_billie');
    return true;
  }

  /**
   * Spawns the cheeky neighbourhood Ginger Intruder Cat outside the Back Door cat flap!
   * It sneaks in through the cat flap and eats from the Kitchen cat bowls (`pet_bowls`),
   * prompting Billie (whether already in the Kitchen OR smelling the intruder from any other room!)
   * to enter Security Mode, tell off the ginger cat, and escort it right back out through the cat flap and away!
   */
  triggerGingerIntruder(
    _grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    _allAgents: readonly CharacterAgent[],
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
    ginger.path = [];
    ginger.speed = 0;
    ginger.state = 'walking';
    ginger.inScriptOverride = true;
    ginger.isStartled = false;
    ginger.statusLabel = 'Sneaking toward the cat flap... 🐱';

    this.gingerVisible = true;
    this.gingerIntruderPhase = 'approaching_flap';
    this.gingerTimer = 0;
    this.gingerHardTimeout = 45;
    this.billieDetectedFromOutsideKitchen = false;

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
   * Triggers Kandy walking to the Kitchen kettle/counter to make a brew!
   */
  triggerKandyBrew(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const { kandy } = agents;
    if (kandy.onStairs || kandy.inScriptOverride) return false;
    const counter = registry.getAll().find((o) => o.def.defId === 'kitchen_right_return');
    if (!counter) return false;
    const brewSlot = registry
      .resolveSlots(counter, 'human')
      .find((s) => s.slotId === 'prep_brew');
    if (!brewSlot) return false;
    if (kandy.goToSlot(grid, brewSlot, allAgents)) {
      kandy.statusLabel = 'Boiling the kettle for a brew ☕';
      this.kandyMugCarryTimer = 10;
      callbacks.showBubble('kandy', '👓 Kandy', '#d97706', 'Popping the kettle on now!', 2.6);
      callbacks.playSound?.('brew_kettle');
      return true;
    }
    return false;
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
   * Triggers Raja leaping up onto the Coffee Table (or Monitor Desk / Kitchen Counter) to BAP a mug!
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
    ];
    for (const defId of targetSurfaces) {
      if (props.getOnSurface(defId).length === 0) continue;
      const obj = registry.getAll().find((o) => o.def.defId === defId);
      if (!obj) continue;
      const jumpSlot = registry
        .resolveSlots(obj, 'cat')
        .find(
          (s) =>
            (s.slotId === 'cat_jump_coffee_table' ||
              s.slotId === 'cat_jump_pc_desk' ||
              s.slotId === 'cat_jump_kitchen_counter') &&
            !getSlotOccupant(s, allAgents, raja.id, true)
        );
      if (jumpSlot && raja.goToSlot(grid, jumpSlot, allAgents)) {
        raja.statusLabel = `Leaping onto ${obj.def.name}! 👼`;
        return true;
      }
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
    if (this.guardPhase !== 'idle' || this.blanketPhase !== 'idle') return false;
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
   * Main per-frame update coordinating all 6 household scripts cleanly.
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
    callbacks: ActivityCallbacks
  ): void {
    if (this.doorCooldown > 0) this.doorCooldown -= dt;
    if (this.catFlapAutoCooldown > 0) this.catFlapAutoCooldown -= dt;
    if (this.gingerAutoCooldown > 0) this.gingerAutoCooldown -= dt;
    if (this.guardAutoCooldown > 0) this.guardAutoCooldown -= dt;
    if (this.smokeCooldown > 0) this.smokeCooldown -= dt;
    if (this.tidyCooldown > 0) this.tidyCooldown -= dt;
    if (this.catFlapCloseTimer > 0) {
      this.catFlapCloseTimer -= dt;
      if (this.catFlapCloseTimer <= 0) {
        callbacks.setCatFlapOpen?.(0);
      }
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
    this.updateDoorService(dt, grid, agents, allAgents, autonomyEnabled, weather, callbacks);

    // 1b. Update independent Back Door Cat Flap trips for Raja & Billie (NEVER Queen Rani!)
    this.updateCatFlapTrips(dt, grid, agents, allAgents, autonomyEnabled, timeOfDay, weather, callbacks);

    // 1c. Update visiting Ginger Intruder Cat & Billie's Full-House Security Escort!
    this.updateGingerIntruder(dt, grid, registry, agents, allAgents, autonomyEnabled, timeOfDay, callbacks);

    // 2. Update Milo's Night & Morning Blanket Routine (carries upstairs to Bedroom 1 at night, downstairs in morning!)
    this.updateMiloBlanketRoutine(dt, grid, registry, agents, allAgents, timeOfDay, callbacks);

    // 3. Update Milo's Protective Item Guard (Pickup -> Bark -> Drop -> Return Home!)
    this.updateMiloItemGuard(dt, grid, registry, agents, allAgents, autonomyEnabled, callbacks);

    // 4. Update Cat Surface-Jump Knock-Offs (`BAP!`) & Kandy Tidy-Up
    this.updateCatKnockOffsAndTidy(dt, grid, registry, props, agents, allAgents, autonomyEnabled, callbacks);

    // 5. Update Kandy's 10-Second Smoke Break
    this.updateKandySmokeBreak(dt, grid, registry, props, agents, allAgents, autonomyEnabled, callbacks);

    // 6. Update Thor's Hammer (Mjölnir) Worthiness & Room-Wide Lightning Sequence
    this.updateThorWorthiness(dt, grid, registry, agents, allAgents, callbacks);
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
      const raniHere =
        rani.floor === 0 &&
        Math.hypot(rani.position.x - spec.insidePos.x, rani.position.z - spec.insidePos.z) < 0.85;
      const kandyHere =
        kandy.floor === 0 &&
        !kandy.onStairs &&
        Math.hypot(kandy.position.x - kandyTargetWorld.x, kandy.position.z - kandyTargetWorld.z) < 1.05;

      // Re-dispatch if either agent stopped short before actually reaching the door!
      if (!raniHere && rani.path.length === 0 && !rani.onStairs) {
        rani.walkToTile(grid, spec.raniInTile, `Waiting at ${spec.label} 👑`, allAgents);
      }
      if (!kandyHere && kandy.path.length === 0 && !kandy.onStairs) {
        kandy.walkToTile(grid, spec.kandyTile, `Heading to ${spec.label} for Rani`, allAgents);
      }

      // STRICT RULE: Door ONLY opens when BOTH Rani AND Kandy are physically AT the door!
      if (raniHere && kandyHere) {
        rani.path = [];
        kandy.path = [];
        rani.speed = 0;
        kandy.speed = 0;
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
        this.doorHardTimeout = 36;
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
        // If Autonomy is ON and Kandy is free, Kandy automatically goes to let Her Majesty back in!
        if (autonomyEnabled && !kandy.onStairs && !kandy.inScriptOverride) {
          if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
          kandy.inScriptOverride = true;
          this.kandySummonedForReturn = true;
          kandy.walkToTile(grid, spec.kandyTile, `Letting Queen Rani in (${spec.label})`, allAgents);
        }
      }
      return;
    }

    if (this.doorPhase === 'rani_waiting_return') {
      const raniAtDoor = this.glideAgentToward(rani, spec.thresholdOut, 1.25, dt);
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

      // If Autonomy is ON and Kandy is free, guide Kandy to the exact door (never interrupting Thor/smoke!).
      const kandyAtDoor =
        kandy.floor === 0 &&
        !kandy.onStairs &&
        Math.hypot(kandy.position.x - kandyTargetWorld.x, kandy.position.z - kandyTargetWorld.z) < 1.15;

      if (!kandyAtDoor && !kandy.onStairs) {
        if (autonomyEnabled && !kandy.inScriptOverride) {
          if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
          kandy.inScriptOverride = true;
          this.kandySummonedForReturn = true;
          kandy.walkToTile(grid, spec.kandyTile, `Opening ${spec.label} for Queen Rani`, allAgents);
        } else if (this.kandySummonedForReturn && kandy.path.length === 0) {
          kandy.walkToTile(grid, spec.kandyTile, `Opening ${spec.label} for Queen Rani`, allAgents);
        }
      }

      // STRICT RULE: Rani NEVER comes inside until Kandy is PHYSICALLY standing at the door and opens it!
      if (raniAtDoor && kandyAtDoor) {
        this.kandySummonedForReturn = false;
        kandy.inScriptOverride = true;
        kandy.path = [];
        kandy.speed = 0;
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

  private teardownDoorService(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    const spec = DOOR_SPECS[this.activeDoor];
    if (this.birdOwnerCatId === 'rani') {
      this.birdOwnerCatId = null;
      callbacks.setGardenBirdState?.(false);
    }
    this.raniOutdoorRun = null;
    this.raniPreferredOutdoorActivity = undefined;
    if (agents.rani.isOutdoors) {
      agents.rani.isOutdoors = false;
      agents.rani.floor = 0;
      agents.rani.position = { ...spec.insidePos };
      agents.rani.state = 'idle';
    }
    callbacks.setDoorOpen('front', false);
    callbacks.setDoorOpen('back', false);
    if (this.doorPhase !== 'idle') {
      agents.rani.clearScriptOverride();
      agents.kandy.clearScriptOverride();
    }
    this.doorPhase = 'idle';
    this.doorTimer = 0;
    this.doorReminderTimer = 0;
    this.doorHardTimeout = 0;
    this.kandySummonedForReturn = false;
  }

  // ==================== 1a. OUTDOOR LAWN ACTIVITIES (BIRD CHASE & GRASS POO -> FLOWER/ROSE!) ====================
  private createOutdoorActivityRun(
    cat: CharacterAgent,
    door: ExteriorDoorKind,
    preferredActivity: OutdoorCatActivity | undefined,
    callbacks: ActivityCallbacks
  ): OutdoorActivityRun {
    // Only one cat chases the garden robin at a time; otherwise choose 50/50 or preferred!
    let kind: OutdoorCatActivity =
      preferredActivity ?? (Math.random() < 0.5 ? 'chase_bird' : 'grass_poo');
    if (kind === 'chase_bird' && this.birdOwnerCatId !== null && this.birdOwnerCatId !== cat.id) {
      kind = 'grass_poo';
    }

    const seq = this.lawnSpotSeq++;
    const jitterX = ((seq * 37) % 5 - 2) * 0.14;
    const jitterZ = ((seq * 53) % 5 - 2) * 0.12;

    if (kind === 'chase_bird') {
      this.birdOwnerCatId = cat.id;
      const route = LAWN_BIRD_ROUTES[door];
      const startPt = route[seq % route.length];
      const nextPt = route[(seq + 1) % route.length];
      const birdPos = { x: startPt.x, y: GRASS_Y, z: startPt.z };
      const birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
      const birdYaw = Math.atan2(birdTarget.x - birdPos.x, birdTarget.z - birdPos.z);

      callbacks.setGardenBirdState?.(true, birdPos, birdYaw, true);
      callbacks.playSound?.('bird_chirp');

      const accent =
        cat.id === 'rani' ? '#9d174d' : cat.id === 'raja' ? '#ca8a04' : '#334155';
      const icon = cat.id === 'rani' ? '👑' : '👼';
      callbacks.showBubble(
        cat.id,
        `${icon} ${cat.displayName}`,
        accent,
        cat.id === 'rani'
          ? 'Ooh, a cheeky garden bird on my lawn! Royal chase! 👑🐦'
          : cat.id === 'raja'
            ? 'BIRD ON THE GRASS!! Chase time!! 🐦👼'
            : 'Mrow — cheeky robin on the grass. Coming for you. 🐦👼',
        3.0
      );

      cat.state = 'walking';
      cat.statusLabel = 'Chasing a bird on the grass! 🐦';
      return {
        kind: 'chase_bird',
        door,
        subPhase: 'bird_chasing',
        targetSpot: { ...birdPos },
        stepAsideSpot: { ...birdPos },
        timer: 0,
        birdPos,
        birdTarget,
        birdYaw,
        birdHopsLeft: 4,
        birdHopProgress: 0,
      };
    }

    // Grass Poo -> Yellow Flower (Raja/Billie) or Small Red Rose (Queen Rani)!
    const spots = LAWN_POO_SPOTS[door];
    const base = spots[seq % spots.length];
    const spot = { x: base.x + jitterX, y: GRASS_Y, z: base.z + jitterZ };
    const stepAsideSpot = { x: spot.x + (door === 'front' ? -0.45 : 0.45), y: GRASS_Y, z: spot.z - 0.28 };

    cat.state = 'walking';
    cat.statusLabel = 'Finding a quiet patch of grass...';
    return {
      kind: 'grass_poo',
      door,
      subPhase: 'to_grass',
      targetSpot: spot,
      stepAsideSpot,
      timer: 0,
      birdPos: { ...spot },
      birdTarget: { ...spot },
      birdYaw: 0,
      birdHopsLeft: 0,
      birdHopProgress: 0,
    };
  }

  /**
   * Advances a cat's outdoor grass activity. Returns `true` when finished and ready to return indoors!
   */
  private stepOutdoorActivityRun(
    dt: number,
    cat: CharacterAgent,
    run: OutdoorActivityRun,
    callbacks: ActivityCallbacks
  ): boolean {
    const accent =
      cat.id === 'rani' ? '#9d174d' : cat.id === 'raja' ? '#ca8a04' : '#334155';
    const icon = cat.id === 'rani' ? '👑' : '👼';

    if (run.kind === 'chase_bird') {
      if (run.subPhase === 'bird_chasing') {
        // Bird hops briskly in playful parabolic flutter arcs across the green grass!
        const hopSpeed = 1.65;
        const dxB = run.birdTarget.x - run.birdPos.x;
        const dzB = run.birdTarget.z - run.birdPos.z;
        const distB = Math.hypot(dxB, dzB);
        run.birdHopProgress = (run.birdHopProgress + dt * 2.8) % 1;

        if (distB <= 0.14) {
          run.birdPos.x = run.birdTarget.x;
          run.birdPos.z = run.birdTarget.z;
          run.birdHopsLeft--;
          if (run.birdHopsLeft <= 0) {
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
          } else {
            const route = LAWN_BIRD_ROUTES[run.door];
            const nextPt = route[(this.lawnSpotSeq++ + run.birdHopsLeft) % route.length];
            run.birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
            callbacks.playSound?.('bird_chirp');
          }
        } else {
          const stepB = Math.min(distB, hopSpeed * dt);
          run.birdPos.x += (dxB / distB) * stepB;
          run.birdPos.z += (dzB / distB) * stepB;
          run.birdYaw = Math.atan2(dxB, dzB);
        }

        const hopArcY = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.24;
        run.birdPos.y = hopArcY;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);

        // Cat enthusiastically chases after the bird across the grass!
        cat.state = 'walking';
        this.glideAgentToward(cat, { x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z }, 1.85, dt);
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
          if (this.birdOwnerCatId === cat.id) {
            this.birdOwnerCatId = null;
          }
          callbacks.setGardenBirdState?.(false);
          return true;
        }
        return false;
      }
    }

    // Grass Poo -> Yellow Flower (Raja/Billie) or Small Red Rose (Queen Rani!)
    if (run.subPhase === 'to_grass') {
      cat.state = 'walking';
      const arrived = this.glideAgentToward(cat, run.targetSpot, 1.35, dt);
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
        // Finished! Pop up a Small Red Rose for Queen Rani, or a Small Yellow Flower for Raja & Billie!
        const flowerKind: GardenFlowerKind = cat.id === 'rani' ? 'red_rose' : 'yellow_flower';
        callbacks.spawnGardenFlower?.(flowerKind, run.targetSpot.x, run.targetSpot.z);
        callbacks.playSound?.('flower_pop');
        callbacks.showBubble(
          cat.id,
          `${icon} ${cat.displayName}`,
          accent,
          cat.id === 'rani'
            ? 'Naturally, Royalty leaves a small red rose behind! 🌹👑'
            : cat.id === 'raja'
              ? 'Ta-da! A little yellow flower popped right up! 🌼👼'
              : 'Mrow. Neat little yellow flower on the grass. 🌼👼',
          3.0
        );
        cat.state = 'walking';
        cat.statusLabel =
          cat.id === 'rani' ? 'Admiring her red rose! 🌹' : 'Admiring yellow flower! 🌼';
        run.subPhase = 'poo_admiring';
        run.timer = 1.4;
      }
      return false;
    }

    if (run.subPhase === 'poo_admiring') {
      const stepped = this.glideAgentToward(cat, run.stepAsideSpot, 1.2, dt);
      if (stepped) {
        cat.state = 'idle';
        cat.faceToward(run.targetSpot);
      }
      run.timer -= dt;
      return run.timer <= 0;
    }

    return true;
  }

  // ==================== 1b. INDEPENDENT BACK DOOR CAT FLAP TRIPS (RAJA & BILLIE ONLY!) ====================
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
    // Autonomous clear-day cat-flap grass trips for Raja & Billie (NEVER Queen Rani!)
    if (
      autonomyEnabled &&
      weather === 'clear' &&
      timeOfDay !== 'night' &&
      this.catFlapAutoCooldown <= 0 &&
      this.catFlapTrips.size === 0 &&
      this.gingerIntruderPhase === 'idle'
    ) {
      const eligible = [agents.raja, agents.billie].filter(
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
          cat.path = [];
          cat.speed = 0;
          cat.isOutdoors = true;
          cat.state = 'walking';
          cat.statusLabel = 'Pushing out through cat flap! 👼';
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
          trip.hardTimeout = 36;
        }
        continue;
      }

      if (trip.phase === 'outside_activity') {
        let done = true;
        if (trip.outdoorRun) {
          done = this.stepOutdoorActivityRun(dt, cat, trip.outdoorRun, callbacks);
        }
        if (done || weather !== 'clear' || timeOfDay === 'night') {
          if (this.birdOwnerCatId === cat.id) {
            this.birdOwnerCatId = null;
            callbacks.setGardenBirdState?.(false);
          }
          trip.outdoorRun = null;
          trip.phase = 'to_flap_out';
          cat.state = 'walking';
          cat.statusLabel = 'Trotting back to the cat flap! 👼';
          trip.hardTimeout = 22;
        }
        continue;
      }

      if (trip.phase === 'to_flap_out') {
        const atOuterFlap = this.glideAgentToward(cat, CAT_FLAP_OUTSIDE_POS, 1.35, dt);
        if (atOuterFlap) {
          callbacks.setCatFlapOpen?.(1);
          callbacks.playSound?.('cat_flap');
          this.catFlapCloseTimer = 0.75;
          trip.phase = 'pushing_in';
          cat.statusLabel = 'Pushing back in through cat flap! 👼';
        }
        continue;
      }

      if (trip.phase === 'pushing_in') {
        const backInside = this.glideAgentToward(cat, CAT_FLAP_INSIDE_POS, 1.45, dt);
        if (backInside) {
          this.finishCatFlapTrip(cat, callbacks);
          cat.statusLabel = 'Back in Kitchen via cat flap 👼';
        }
      }
    }
  }

  private finishCatFlapTrip(cat: CharacterAgent, callbacks: ActivityCallbacks): void {
    if (this.birdOwnerCatId === cat.id) {
      this.birdOwnerCatId = null;
      callbacks.setGardenBirdState?.(false);
    }
    if (cat.isOutdoors) {
      cat.isOutdoors = false;
      cat.floor = 0;
      cat.position = { ...CAT_FLAP_INSIDE_POS };
    }
    cat.state = 'idle';
    cat.speed = 0;
    cat.clearScriptOverride();
    callbacks.setCatFlapOpen?.(0);
    this.catFlapTrips.delete(cat.id as 'raja' | 'billie');
  }

  private teardownCatFlapTrips(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    for (const catId of [...this.catFlapTrips.keys()]) {
      this.finishCatFlapTrip(agents[catId], callbacks);
    }
    this.catFlapCloseTimer = 0;
    callbacks.setCatFlapOpen?.(0);
  }

  // ==================== 1c. GINGER INTRUDER CAT & BILLIE SECURITY MODE ESCORT ====================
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

    if (this.gingerIntruderPhase === 'idle') {
      if (
        autonomyEnabled &&
        timeOfDay !== 'night' &&
        this.gingerAutoCooldown <= 0 &&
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

    if (this.gingerIntruderPhase === 'approaching_flap') {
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
        this.gingerIntruderPhase = 'to_bowls';
        this.gingerHardTimeout = 28;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'to_bowls' && ginger.path.length === 0) {
      ginger.path = [];
      ginger.speed = 0;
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
      this.gingerTimer = 0.85;
      this.gingerHardTimeout = 48;
      return;
    }

    if (this.gingerIntruderPhase === 'eating_bowls') {
      this.gingerTimer -= dt;
      if (this.gingerTimer <= 0 && !billie.onStairs && !billie.isOutdoors) {
        if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);
        billie.inScriptOverride = true;
        billie.isSecurityMode = true;
        callbacks.playSound?.('security_alert');
        callbacks.playSound?.('meow_billie');

        const inKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
        this.billieDetectedFromOutsideKitchen = !inKitchen;

        if (inKitchen) {
          // Billie is ALREADY in the Kitchen -> IMMEDIATE Security Mode interception!
          callbacks.showBubble(
            'billie',
            '👼 Billie [SECURITY]',
            '#1d4ed8',
            'SECURITY MODE!! Hey ginger intruder — step away from our bowls!! 👼🛡️',
            3.2
          );
          const intercept =
            findNearestUnoccupiedWalkableTile(grid, ginger.getCurrentTile(), allAgents, billie.id, 3) ??
            { floor: 0 as const, x: 4, z: 8 };
          billie.walkToTile(grid, intercept, 'Security Mode: Confronting intruder! 🛡️', allAgents);
          this.gingerIntruderPhase = 'billie_intercepting';
          this.gingerHardTimeout = 32;
        } else {
          // Billie is in ANY OTHER ROOM -> smells the intruder & marches straight to the Kitchen!
          billie.path = [];
          billie.speed = 0;
          billie.state = 'talking';
          billie.statusLabel = 'Smelled ginger intruder in Kitchen! 👃🛡️';
          callbacks.showBubble(
            'billie',
            '👼 Billie [SECURITY]',
            '#1d4ed8',
            'Sniff... sniff... INTRUDER SMELL IN THE KITCHEN!! Heading down now!! 👃🛡️',
            3.2
          );
          this.gingerIntruderPhase = 'billie_sniffing';
          this.gingerTimer = 1.15;
          this.gingerHardTimeout = 50;
        }
      }
      return;
    }

    if (this.gingerIntruderPhase === 'billie_sniffing') {
      this.gingerTimer -= dt;
      if (this.gingerTimer <= 0) {
        const intercept =
          findNearestUnoccupiedWalkableTile(grid, ginger.getCurrentTile(), allAgents, billie.id, 3) ??
          { floor: 0 as const, x: 4, z: 8 };
        billie.walkToTile(
          grid,
          intercept,
          'Security Mode: Marching to Kitchen! 🛡️',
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
      if (billie.floor === 0 && (dist <= 1.35 || (billie.path.length === 0 && !billie.onStairs && billie.currentRoom === 'kitchen'))) {
        billie.path = [];
        billie.speed = 0;
        billie.state = 'talking';
        billie.faceToward(ginger.position);
        billie.statusLabel = 'Telling off ginger intruder! 🛡️';

        ginger.path = [];
        ginger.speed = 0;
        ginger.state = 'idle';
        ginger.isStartled = true;
        ginger.faceToward(billie.position);
        ginger.statusLabel = 'Caught red-pawed by Billie! 🙀';

        callbacks.playSound?.('meow_billie');
        callbacks.playSound?.('startle_yelp');
        callbacks.playSound?.('meow_ginger');
        callbacks.showBubble(
          'billie',
          '👼 Billie [SECURITY]',
          '#1d4ed8',
          'HMPH!! Out! Now! These bowls are strictly household VIPs ONLY!! 👼🛡️',
          3.0
        );
        callbacks.showBubble(
          'ginger',
          '🐱 Ginger Intruder',
          '#ea580c',
          'YIKES!! Alright, alright — I’m leaving!! 🙀',
          2.6
        );
        this.gingerIntruderPhase = 'telling_off';
        this.gingerTimer = 1.75;
        this.gingerHardTimeout = 28;
      } else if (billie.path.length === 0 && !billie.onStairs) {
        const retry =
          findNearestUnoccupiedWalkableTile(grid, ginger.getCurrentTile(), allAgents, billie.id, 3) ??
          { floor: 0 as const, x: 4, z: 8 };
        billie.walkToTile(grid, retry, 'Security Mode: Marching to Kitchen! 🛡️', allAgents);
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
        const escortTile: TileCoord = { floor: 0, x: 6, z: 8 };
        billie.walkToTile(grid, escortTile, 'Escorting ginger intruder out! 🛡️', allAgents);
        this.gingerIntruderPhase = 'escorting_to_flap';
        this.gingerHardTimeout = 24;
      }
      return;
    }

    if (this.gingerIntruderPhase === 'escorting_to_flap') {
      const gingerAtFlap =
        ginger.floor === 0 &&
        Math.hypot(ginger.position.x - CAT_FLAP_INSIDE_POS.x, ginger.position.z - CAT_FLAP_INSIDE_POS.z) < 0.85;
      if (gingerAtFlap || ginger.path.length === 0) {
        ginger.path = [];
        ginger.speed = 0;
        ginger.isOutdoors = true;
        ginger.state = 'walking';
        ginger.statusLabel = 'Scrambling out the cat flap! 🙀';
        callbacks.setCatFlapOpen?.(-1);
        callbacks.playSound?.('cat_flap');
        this.catFlapCloseTimer = 0.75;

        billie.faceToward(CAT_FLAP_OUTSIDE_POS);
        billie.statusLabel = 'Guarding cat flap — intruder evicted! 🛡️';
        callbacks.showBubble(
          'billie',
          '👼 Billie [SECURITY]',
          '#1d4ed8',
          'And stay out! Bowls & perimeter secured. 👼🛡️',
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
        ginger.statusLabel = 'Running away from Security Billie! 🙀';
        this.gingerIntruderPhase = 'fleeing_away';
      }
      return;
    }

    if (this.gingerIntruderPhase === 'fleeing_away') {
      billie.faceToward(CAT_FLAP_OUTSIDE_POS);
      const gone = this.glideAgentToward(ginger, GINGER_FLEE_POS, 2.25, dt);
      if (gone) {
        this.teardownGingerIntruder(agents, callbacks);
        billie.statusLabel = 'Intruder escorted out! 👼🛡️';
      }
    }
  }

  private teardownGingerIntruder(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    const { ginger, billie } = agents;
    if (ginger) {
      ginger.path = [];
      ginger.speed = 0;
      ginger.state = 'idle';
      ginger.isOutdoors = true;
      ginger.position = { ...GINGER_SPAWN_POS };
      ginger.clearScriptOverride();
    }
    if (this.gingerIntruderPhase !== 'idle') {
      billie.clearScriptOverride();
    }
    callbacks.setCatFlapOpen?.(0);
    this.gingerVisible = false;
    this.gingerIntruderPhase = 'idle';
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
        const approach = findNearestUnoccupiedWalkableTile(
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
        const approach = findNearestUnoccupiedWalkableTile(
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
            z: 13,
            rotation: 180,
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
      // Carry up to Bedroom 1 beside Kandy's plum double bed (18, 8)
      const bedSpot =
        findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 18, z: 8 }, allAgents, milo.id, 3) ??
        { floor: 1 as const, x: 18, z: 9 };
      if (!milo.walkToTile(grid, bedSpot, 'Carrying blanket up to Bedroom 1 🎀', allAgents)) {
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
        const dropTile =
          findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 18, z: 8 }, allAgents, milo.id, 3) ??
          milo.getCurrentTile();
        milo.carriedItem = 'none';
        callbacks.runTransientWorldMutation(() => {
          registry.placeNew(meta.instanceId, 'milo_blanket', 1, dropTile.x, dropTile.z, 0);
        });
        const placed = registry.get(meta.instanceId);
        this.blanketPhase = 'idle';
        this.carriedBlanketMeta = null;
        milo.clearScriptOverride();
        if (placed) {
          const slot = registry.resolveSlots(placed, 'dog')[0];
          if (slot) {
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
      const homeTile: TileCoord = { floor: 0, x: meta.x, z: meta.z };
      const approachHome =
        findNearestUnoccupiedWalkableTile(grid, homeTile, allAgents, milo.id, 3) ??
        { floor: 0 as const, x: 13, z: 12 };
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
      }
      this.blanketPhase = 'idle';
      this.carriedBlanketMeta = null;
      milo.clearScriptOverride();
      milo.statusLabel = 'Blanket back in Living Room! 🎀';
    }
  }

  private teardownBlanketRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks
  ): void {
    const { milo } = agents;
    if (this.carriedBlanketMeta && !registry.get(this.carriedBlanketMeta.instanceId)) {
      const meta = this.carriedBlanketMeta;
      callbacks.runTransientWorldMutation(() => {
        registry.placeNew(meta.instanceId, 'milo_blanket', meta.floor, meta.x, meta.z, meta.rotation);
      });
    }
    milo.carriedItem = 'none';
    if (this.blanketPhase !== 'idle') milo.clearScriptOverride();
    this.blanketPhase = 'idle';
    this.carriedBlanketMeta = null;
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
    if (this.guardHardTimeout <= 0 || !this.guardThief || !this.guardItem) {
      this.teardownMiloGuard(agents, registry, callbacks);
      return;
    }

    const thief = this.guardThief;
    const item = this.guardItem;
    const shortName =
      item.defId === 'milo_blanket'
        ? 'blanket'
        : item.defId === 'milo_ball'
          ? 'lime ball'
          : 'teddy';

    if (this.guardPhase === 'thief_approaching' && thief.path.length === 0) {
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
        thief.path = [];
        thief.speed = 0;
        milo.path = [];
        milo.speed = 0;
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
        const homeTarget: TileCoord = { floor: item.floor, x: item.x, z: item.z };
        const approachHome =
          findNearestUnoccupiedWalkableTile(grid, homeTarget, allAgents, milo.id, 3) ?? homeTarget;
        milo.walkToTile(grid, approachHome, `Returning ${shortName} to its spot! 🎀`, allAgents);
        this.guardPhase = 'milo_returning';
        this.guardHardTimeout = 24;
      }
      return;
    }

    if (this.guardPhase === 'milo_returning' && milo.path.length === 0) {
      milo.carriedItem = 'none';
      this.placeItemNearHome(grid, registry, item, allAgents, milo.id, callbacks);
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
    callbacks: ActivityCallbacks
  ): void {
    if (this.guardItem && !registry.get(this.guardItem.instanceId)) {
      const item = this.guardItem;
      callbacks.runTransientWorldMutation(() => {
        registry.placeNew(item.instanceId, item.defId, item.floor, item.x, item.z, item.rotation);
      });
    }
    if (this.guardThief) {
      this.guardThief.carriedItem = 'none';
      this.guardThief.clearScriptOverride();
    }
    agents.milo.carriedItem = 'none';
    if (this.guardPhase !== 'idle') {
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
    };

    for (const cat of cats) {
      const slot = cat.getActiveSlot();
      const surfaceDefId = slot ? slotToSurface[slot.slotId] : undefined;
      if (!surfaceDefId) {
        this.catPerchTimers.delete(cat.id);
        continue;
      }

      const intact = props.getOnSurface(surfaceDefId);
      if (intact.length === 0) continue;

      const prev = this.catPerchTimers.get(cat.id) ?? 0;
      const next = prev + dt;
      this.catPerchTimers.set(cat.id, next);

      // Raja loves bapping things quickly (1.5s); Rani & Billie occasionally nudge things (3.2s)
      const threshold = cat.id === 'raja' ? 1.5 : 3.4;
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
                : `BAP! Off goes the packet of cigarettes! ${catIcon}`;
          callbacks.showBubble(cat.id, `${catIcon} ${cat.displayName}`, catAccent, line, 3.0);

          // If Kandy is in the SAME ROOM, he reacts right away!
          if (agents.kandy.currentRoom === cat.currentRoom && !agents.kandy.onStairs) {
            callbacks.showBubble(
              'kandy',
              '👓 Kandy',
              '#d97706',
              chosen.kind === 'cigarettes'
                ? `Oi ${cat.displayName}! Leave my cigarettes alone!`
                : `${cat.displayName}! Leave my ${chosen.label} alone!`,
              3.0
            );
          }
        }
      }
    }

    // Kandy tidies knocked props back onto their table/counter!
    const { kandy } = agents;
    if (this.kandyTidyingPropId) {
      this.kandyTidyTimeout -= dt;
      if (this.kandyTidyTimeout <= 0 || kandy.path.length === 0) {
        props.resetProp(this.kandyTidyingPropId);
        callbacks.showBubble('kandy', '👓 Kandy', '#d97706', 'Back up on the table you go.', 2.4);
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
          const approach =
            slots[0]?.approachTile ??
            findNearestUnoccupiedWalkableTile(
              grid,
              { floor: parent.floor, x: parent.x, z: parent.z },
              allAgents,
              kandy.id,
              3
            );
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

  // ==================== 6. THOR'S HAMMER (MJÖLNIR) WORTHINESS & LIGHTNING STORM ====================
  private updateThorWorthiness(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    if (this.thorPhase === 'idle') return;
    const { kandy } = agents;

    this.thorHardTimeout -= dt;
    if (this.thorHardTimeout <= 0) {
      this.teardownThorWorthiness(agents, callbacks);
      return;
    }

    // Keep awestruck Living Room pets turned squarely toward Thor Kandy & fire staggered hero bubbles!
    for (const pet of this.thorAudience) {
      pet.faceToward(kandy.position);
    }
    if (this.thorQueuedAwe.length > 0) {
      const remaining: typeof this.thorQueuedAwe = [];
      for (const item of this.thorQueuedAwe) {
        item.delay -= dt;
        if (item.delay <= 0) {
          callbacks.showBubble(item.petId, item.label, item.color, item.line, 3.6);
          callbacks.playSound?.(item.sfx);
        } else {
          remaining.push(item);
        }
      }
      this.thorQueuedAwe = remaining;
    }

    if (this.thorPhase === 'to_hammer' && kandy.path.length === 0) {
      // Pick up Mjölnir right off the filing cabinet crater!
      callbacks.setCabinetMjolnirVisible?.(false);
      callbacks.playSound?.('mjolnir_pickup');
      kandy.mjolnirMode = 'carry';

      const centerSpot =
        findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 17, z: 5 }, allAgents, kandy.id, 4) ??
        { floor: 0 as const, x: 16, z: 5 };
      if (!kandy.walkToTile(grid, centerSpot, 'Carrying Mjölnir to room center ⚡', allAgents)) {
        this.teardownThorWorthiness(agents, callbacks);
        return;
      }
      this.thorPhase = 'to_center';
      this.thorHardTimeout = 24;
      return;
    }

    if (this.thorPhase === 'to_center' && kandy.path.length === 0) {
      // Stop in center of Living Room, face forward, raise Mjölnir skyward & speak the inscription!
      kandy.path = [];
      kandy.speed = 0;
      kandy.state = 'talking';
      kandy.yaw = 0;
      kandy.mjolnirMode = 'raise';
      kandy.statusLabel = 'Raising Mjölnir skyward! ⚡';
      callbacks.showBubble('kandy', '👓 Kandy', '#0284c7', THOR_INSCRIPTION_QUOTE, 3.8);
      this.thorPhase = 'proclaiming';
      this.thorTimer = 3.6;
      this.thorHardTimeout = 24;
      return;
    }

    if (this.thorPhase === 'proclaiming') {
      kandy.yaw = 0;
      this.thorTimer -= dt;
      if (this.thorTimer <= 0) {
        // CRACK OF THUNDER! Transform into Thor costume & unleash room-wide lightning bolts!
        callbacks.playSound?.('thor_thunder');
        kandy.isThor = true;
        kandy.mjolnirMode = 'raise';
        kandy.state = 'idle';
        kandy.statusLabel = 'God of Thunder! ⚡🔨';
        this.thorLightningActive = true;

        // Every cat & Milo currently in the Living Room gazes at Thor Kandy in starry-eyed awe!
        const aweSpecs: Record<
          string,
          { label: string; color: string; line: string; sfx: SoundEffectId }
        > = {
          rani: {
            label: '👑 Queen Rani',
            color: '#9d174d',
            line: 'You are my hero! Even a Queen bows to the God of Thunder! ⚡👑',
            sfx: 'meow_rani',
          },
          raja: {
            label: '👼 Raja',
            color: '#ca8a04',
            line: 'WHOA!! You are my hero, Kandy! Best lightning show ever!! ⚡👼',
            sfx: 'meow_raja',
          },
          billie: {
            label: '👼 Billie',
            color: '#334155',
            line: 'Okay... you are my hero. That cape is genuinely impressive. ⚡👼',
            sfx: 'purr',
          },
          milo: {
            label: '🎀 Milo',
            color: '#0d9488',
            line: 'YIP!! You are my hero!! Bark of Thunder!! ⚡🎀',
            sfx: 'bark_milo',
          },
        };

        const pets = [agents.rani, agents.raja, agents.billie, agents.milo];
        let delay = 0.55;
        for (const pet of pets) {
          if (
            pet.floor === 0 &&
            pet.currentRoom === 'living_room' &&
            !pet.onStairs &&
            !pet.isOutdoors &&
            !pet.inScriptOverride
          ) {
            if (pet.getActiveSlot()) pet.vacateActiveSlot(grid, allAgents);
            pet.inScriptOverride = true;
            pet.path = [];
            pet.speed = 0;
            pet.state = 'idle';
            pet.isInAwe = true;
            pet.faceToward(kandy.position);
            pet.statusLabel = 'Gazing at Thor in awe! ⚡';
            this.thorAudience.push(pet);
            const spec = aweSpecs[pet.id];
            if (spec) {
              this.thorQueuedAwe.push({
                delay,
                petId: pet.id,
                label: spec.label,
                color: spec.color,
                line: spec.line,
                sfx: spec.sfx,
              });
              delay += 0.9;
            }
          }
        }

        this.thorPhase = 'lightning_storm';
        this.thorTimer = 5.4;
        this.thorHardTimeout = 28;
      }
      return;
    }

    if (this.thorPhase === 'lightning_storm') {
      kandy.yaw = 0;
      this.thorTimer -= dt;
      if (this.thorTimer <= 0) {
        // Lightning subsides; Kandy lowers hammer to carry pose (still wearing Thor's costume!) & returns it to cabinet!
        this.thorLightningActive = false;
        kandy.mjolnirMode = 'carry';

        const cabinet =
          (this.thorCabinetId ? registry.get(this.thorCabinetId) : undefined) ??
          registry.getAll().find((o) => o.def.defId === 'mjolnir_filing_cabinet');
        const returnSlot = cabinet ? registry.resolveSlots(cabinet, 'human')[0] : undefined;
        const returnTile =
          returnSlot?.approachTile ??
          (cabinet
            ? findNearestUnoccupiedWalkableTile(
                grid,
                { floor: cabinet.floor, x: cabinet.x, z: cabinet.z + 1 },
                allAgents,
                kandy.id,
                3
              )
            : null);

        if (returnTile && kandy.walkToTile(grid, returnTile, 'Returning Mjölnir to cabinet ⚡', allAgents)) {
          this.thorPhase = 'returning_hammer';
          this.thorHardTimeout = 24;
        } else {
          this.thorPhase = 'setting_down';
          this.thorTimer = 0.4;
        }
      }
      return;
    }

    if (this.thorPhase === 'returning_hammer' && kandy.path.length === 0) {
      kandy.path = [];
      kandy.speed = 0;
      kandy.yaw = Math.PI; // Face North toward filing cabinet
      kandy.statusLabel = 'Setting Mjölnir down';
      this.thorPhase = 'setting_down';
      this.thorTimer = 0.5;
      return;
    }

    if (this.thorPhase === 'setting_down') {
      this.thorTimer -= dt;
      if (this.thorTimer <= 0) {
        callbacks.setCabinetMjolnirVisible?.(true);
        callbacks.playSound?.('thor_revert');
        callbacks.showBubble('kandy', '👓 Kandy', '#d97706', 'Phew... still worthy. 🔨', 2.8);
        this.teardownThorWorthiness(agents, callbacks);
      }
    }
  }

  private teardownThorWorthiness(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    const wasActive = this.thorPhase !== 'idle';
    this.thorLightningActive = false;
    agents.kandy.isThor = false;
    agents.kandy.mjolnirMode = 'none';
    if (wasActive) {
      callbacks.setCabinetMjolnirVisible?.(true);
      agents.kandy.clearScriptOverride();
      agents.kandy.statusLabel = 'Relaxing';
    }
    for (const pet of this.thorAudience) {
      pet.isInAwe = false;
      pet.clearScriptOverride();
      pet.statusLabel = 'Still amazed by Thor! ⚡';
    }
    this.thorAudience = [];
    this.thorQueuedAwe = [];
    this.thorCabinetId = null;
    this.thorPhase = 'idle';
    this.thorTimer = 0;
    this.thorHardTimeout = 0;
  }

  // ==================== HELPERS ====================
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
