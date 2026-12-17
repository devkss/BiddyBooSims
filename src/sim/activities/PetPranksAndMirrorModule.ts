import {
  FLOOR_HEIGHT,
  tileToWorld,
  worldToTile,
  type TileCoord,
} from '../../config/houseLayout';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import {
  getMirrorGiggleWitnessMeta,
  PET_ROUTINE_META,
  pickBathroomTpWitnessLine,
  pickCatDisgustTeddyLine,
  pickKandyGentleSprayLine,
  pickKandyTpCleanLine,
  pickMiloApologyLine,
  pickMiloHappyFinishLine,
  pickMirrorGiggleLine,
  pickRajaLaserChaseLine,
  pickRajaTpInnocentLine,
  pickRajaTpUnravelLine,
  type CatWitnessId,
  type MirrorGiggleWitnessId,
} from '../../dialogue/routineComments';
import type { TimeOfDay } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import type { WorldRegistry } from '../WorldRegistry';
import {
  placeItemNearHome,
  restoreObjectNearHome,
  toiletLocalToWorld,
  type OutdoorActivityHelper,
} from './OutdoorNavigationHelper';
import {
  LASER_DOT_SPOTS,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityHost,
  type ActivityState,
  type StoredItemHome,
} from './types';

/**
 * Manages signature pet comedy & prank routines:
 * - Milo's Cheeky Teddy-Bear Living Room Routine (with Kandy gentle water spray interruption)
 * - Raja's Great Bathroom Toilet-Paper Unravel Prank & Kandy Tidy-Up
 * - Kandy & Raja's Red Laser Pointer Frenzy (plus confused Milo & Rani's secret swipe)
 * - Queen Rani's Enchanted Magic Bathroom Mirror Routine (Lacey reveal -> royal outrage -> giggles)
 */
export class PetPranksAndMirrorModule {
  constructor(
    private readonly state: ActivityState,
    private readonly outdoor: OutdoorActivityHelper,
    private readonly host: ActivityHost
  ) {}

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
    callbacks: ActivityCallbacks,
    allowNapping = false
  ): boolean {
    if (
      this.state.teddyPhase !== 'idle' ||
      this.state.blanketPhase !== 'idle' ||
      this.state.guardPhase !== 'idle' ||
      this.state.raniSwatPhase !== 'idle' ||
      this.state.isAgentInFeatherWand('milo')
    ) {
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
      (!allowNapping && milo.state === 'napping') ||
      this.state.catFlapTrips.has('milo') ||
      this.state.kitchenRefugees.has('milo')
    ) {
      return false;
    }

    const teddyObj = registry.getAll().find((o) => o.def.defId === 'milo_teddy');
    if (!teddyObj) return false;

    const home: StoredItemHome = this.state.miloItemHomes.get(teddyObj.instanceId) ?? {
      instanceId: teddyObj.instanceId,
      defId: 'milo_teddy',
      floor: teddyObj.floor,
      x: teddyObj.x,
      z: teddyObj.z,
      rotation: teddyObj.rotation,
    };
    this.state.miloItemHomes.set(teddyObj.instanceId, home);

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
    if (
      !this.state.leases.tryAcquire(milo, {
        ownerId: 'milo_teddy',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid),
      })
    ) {
      return false;
    }

    this.state.teddyHome = home;
    this.state.teddyPhase = 'to_teddy';
    this.state.teddyTimer = 0;
    this.state.teddyHardTimeout = 30;
    this.state.teddyCaughtByKandy = false;
    this.state.teddyKandySprayed = false;
    this.state.teddyDisgustedCatTimers.clear();
    recordSimTrace('routine', '🧸 Milo 2× Teddy Bear routine started');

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
    callbacks: ActivityCallbacks,
    allowNapping = false
  ): boolean {
    if (
      this.state.rajaTpPhase !== 'idle' ||
      this.state.toiletPhase !== 'idle' ||
      this.state.showerPhase !== 'idle' ||
      this.state.sinkHygienePhase !== 'idle' ||
      this.state.raniSwatRajaActive ||
      this.state.isAgentInFeatherWand('raja')
    ) {
      return false;
    }
    const { raja, kandy } = agents;
    if (kandy.floor === 1 && kandy.currentRoom === 'bathroom') return false;
    if (
      raja.isOutdoors ||
      raja.onStairs ||
      raja.inScriptOverride ||
      (!allowNapping && raja.state === 'napping') ||
      this.state.catFlapTrips.has('raja') ||
      this.state.kitchenRefugees.has('raja')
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
    if (
      !this.state.leases.tryAcquire(raja, {
        ownerId: 'raja_tp',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.pauseTpCleanupKeepMess(agents, callbacks),
      })
    ) {
      return false;
    }

    this.state.rajaTpPhase = 'to_roll';
    this.state.rajaTpTimer = 0;
    this.state.rajaTpHardTimeout = 44;
    this.state.rajaTpMessAmount = 0;
    this.state.rajaTpWitnessDone = false;
    this.state.rajaTpSecondRipPlayed = false;
    recordSimTrace('routine', '🧻 Raja Bathroom TP Unravel prank started');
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
   * Explains clearly why a manual Red Laser Pointer Frenzy trigger could not start right now
   * (used by UI toast feedback instead of a vague "busy" message).
   */
  getRajaLaserBlockReason(agents: ActivityAgents): string | null {
    if (this.state.laserPhase !== 'idle') {
      return '🔴 Red Laser Pointer Frenzy is already running!';
    }
    if (this.state.toiletPhase !== 'idle') {
      return '🚽 Kandy is using the bathroom right now — try once he washes his hands!';
    }
    if (this.host.isKandyBusyWithDoor()) {
      return '🚪 Kandy is opening the door for Queen Rani — try again in a second!';
    }
    if (this.state.kitchenRefugees.has('kandy') || this.state.kitchenRefugees.has('raja')) {
      return '🚨 Officer Billie is dealing with the Ginger Intruder — wait for the all-clear!';
    }
    if (agents.raja.isOutdoors || this.state.catFlapTrips.has('raja')) {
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
      this.state.laserPhase !== 'idle' ||
      this.state.toiletPhase !== 'idle' ||
      this.host.isKandyBusyWithDoor() ||
      this.state.kitchenRefugees.has('raja') ||
      this.state.kitchenRefugees.has('kandy')
    ) {
      return false;
    }

    // For manual player clicks, cleanly interrupt casual/non-emergency scripts on Kandy & Raja!
    if (forceManual) {
      if (this.state.coffeePhase !== 'idle') {
        this.host.teardownKandyCoffee(agents, callbacks);
      }
      if (this.state.smokePhase !== 'idle') {
        this.host.teardownSmokeBreak(agents);
      }
      if (this.state.phoneScrollPhase !== 'idle') {
        this.host.teardownPhoneScroll(agents);
      }
      if (this.state.vrPhase !== 'idle') {
        this.host.teardownVrGameplay(agents);
      }
      if (this.state.tvWatchPhase !== 'idle' && this.state.tvWatchAgent?.id === 'kandy') {
        this.host.teardownTvWatch(grid, allAgents, true);
      }
      if (
        this.state.sofaGamingPhase !== 'idle' &&
        (this.state.sofaGamingPlayer1?.id === 'kandy' || this.state.sofaGamingPlayer2?.id === 'kandy')
      ) {
        this.host.teardownSofaGaming(grid, allAgents, true);
      }
      if (this.state.humanQuirkPhase !== 'idle' && this.state.humanQuirkAgent?.id === 'kandy') {
        this.host.teardownHumanQuirk();
      }
      if (this.state.wardrobeChangePhase !== 'idle' && this.state.wardrobeChangeAgent?.id === 'kandy') {
        this.host.teardownClothesChange(grid, allAgents);
      }
      if (this.state.raniSwatKandyActive) {
        this.host.releaseRaniSwatRescuer('kandy', agents);
      }
      if (this.state.raniSwatRajaActive) {
        this.host.releaseRaniSwatRescuer('raja', agents);
      }
      if (
        this.state.gardenSmokePhase === 'to_cigs' ||
        this.state.gardenSmokePhase === 'to_back_door_out'
      ) {
        this.host.teardownKandyGardenSmoke(agents, callbacks, grid);
      }
      if (
        this.state.gardenChasePhase === 'to_flap_out' &&
        !raja.isOutdoors &&
        !agents.milo.isOutdoors
      ) {
        this.host.teardownOutdoorRajaMiloChase(agents, callbacks);
      }
      if (this.state.kandyTidyingPropId) {
        this.state.kandyTidyingPropId = null;
        this.state.kandyTidyTimeout = 0;
      }
      if (this.state.rajaTpPhase !== 'idle' && this.state.rajaTpPhase !== 'mess_waiting') {
        // Release Raja/Kandy for the laser pointer, but KEEP any shredded TP mess on the Bathroom floor for Kandy to clean up later!
        this.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (
        this.state.guardPhase !== 'idle' &&
        (this.state.guardThief?.id === 'kandy' || this.state.guardThief?.id === 'raja')
      ) {
        this.host.teardownMiloGuard(agents, registry, callbacks);
      }
      if (this.state.tugPhase !== 'idle' && this.state.tugPartnerId === 'raja') {
        this.host.teardownMiloTugRope(agents, registry, callbacks, grid);
      }
      if (this.state.isAgentInFeatherWand('kandy') || this.state.isAgentInFeatherWand('raja')) {
        this.host.teardownFeatherWand(agents, registry, callbacks, grid);
      }
      if (
        this.state.bellyPhase !== 'idle' &&
        (this.state.bellyPetId === 'raja' ||
          this.state.bellyHelperId === 'raja' ||
          this.state.bellyHelperId === 'kandy')
      ) {
        this.host.teardownBellyRoll(agents);
      }
      const rajaFlap = this.state.catFlapTrips.get('raja');
      if (rajaFlap) {
        if (rajaFlap.phase === 'to_flap_in' && !raja.isOutdoors) {
          this.host.finishCatFlapTrip(raja, callbacks);
        } else if (rajaFlap.phase === 'outside_activity') {
          // Recall Raja straight back through the cat flap (stepping off any patio cushion & resetting belly_roll!)
          if (
            rajaFlap.outdoorRun?.kind === 'patio_snooze' &&
            rajaFlap.outdoorRun.subPhase !== 'to_patio_seat' &&
            rajaFlap.outdoorRun.stepAsideSpot
          ) {
            raja.position = {
              x: rajaFlap.outdoorRun.stepAsideSpot.x,
              y: Math.min(0, rajaFlap.outdoorRun.stepAsideSpot.y),
              z: rajaFlap.outdoorRun.stepAsideSpot.z,
            };
          }
          raja.catAction = 'none';
          this.outdoor.releaseOutdoorCrittersFor('raja', callbacks);
          rajaFlap.outdoorRun = null;
          rajaFlap.phase = 'to_flap_out';
          raja.state = 'walking';
          raja.statusLabel = 'Racing back inside for the red laser!! 🔴👼';
          return false;
        }
      }
    } else if (this.state.coffeePhase !== 'idle') {
      return false;
    }

    if (
      kandy.isOutdoors ||
      kandy.inScriptOverride ||
      raja.isOutdoors ||
      raja.inScriptOverride ||
      this.state.catFlapTrips.has('raja') ||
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

    if (
      !this.state.leases.tryAcquire(kandy, {
        ownerId: 'red_laser',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownRajaLaserFrenzy(agents, callbacks),
      })
    ) {
      return false;
    }
    if (
      !this.state.leases.tryAcquire(raja, {
        ownerId: 'red_laser',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownRajaLaserFrenzy(agents, callbacks),
      })
    ) {
      this.state.leases.release(kandy, 'red_laser', { stopWalk: false, resetStateToIdle: false });
      return false;
    }
    kandy.carriedItem = 'laser_pointer';
    this.state.laserPhase = 'gathering';
    this.state.laserTimer = 0;
    this.state.laserHardTimeout = 48;
    this.state.laserStepIdx = 0;
    this.state.laserCurrentDot = { ...LASER_DOT_SPOTS[0] };
    this.state.laserKandyDispatched = kandyDispatched;
    this.state.laserRajaDispatched = rajaDispatched;
    this.state.laserRaniScoffDone = false;
    this.state.laserMiloCommentDone = false;
    this.state.laserRaniSwiped = false;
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
    callbacks: ActivityCallbacks,
    allowNapping = false
  ): boolean {
    if (
      this.state.raniMirrorPhase !== 'idle' ||
      this.state.doorPhase !== 'idle' ||
      this.state.sinkHygienePhase !== 'idle' ||
      this.state.showerPhase !== 'idle' ||
      this.state.toiletPhase === 'to_sink' ||
      this.state.toiletPhase === 'washing_hands' ||
      this.state.toiletPhase === 'turning_tap_off'
    ) {
      return false;
    }
    const { rani } = agents;
    if (
      rani.isOutdoors ||
      rani.onStairs ||
      rani.inScriptOverride ||
      (!allowNapping && rani.state === 'napping') ||
      this.state.kitchenRefugees.has('rani')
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
    if (
      !this.state.leases.tryAcquire(rani, {
        ownerId: 'rani_mirror',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownRaniMagicMirror(agents, registry, callbacks, grid),
      })
    ) {
      return false;
    }

    this.state.raniMirrorPhase = 'to_sink';
    this.state.raniMirrorTimer = 0;
    this.state.raniMirrorHardTimeout = 48;
    this.state.raniMirrorJumpProgress = 0;
    this.state.raniMirrorGiggledIds.clear();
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

  updateMiloTeddyRoutine(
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

    if (this.state.teddyPhase === 'idle') {
      const kandyInLivingRoom =
        kandy.floor === 0 && kandy.currentRoom === 'living_room' && !kandy.isOutdoors;
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('milo') &&
        isRoutineAutoEnabled('miloTeddy') &&
        timeOfDay !== 'night' &&
        this.state.teddyCooldown <= 0 &&
        !kandyInLivingRoom &&
        this.state.blanketPhase === 'idle' &&
        this.state.guardPhase === 'idle' &&
        !this.state.catFlapTrips.has('milo') &&
        !this.state.kitchenRefugees.has('milo') &&
        !milo.onStairs &&
        !milo.inScriptOverride &&
        !milo.isOutdoors &&
        milo.floor === 0 &&
        milo.state !== 'napping'
      ) {
        if (this.triggerMiloTeddyRoutine(grid, registry, agents, allAgents, callbacks)) {
          this.state.teddyCooldown = sampleRoutineCooldown('miloTeddy', 0.42);
        } else {
          this.state.teddyCooldown = 18;
        }
      }
      return;
    }

    this.state.teddyHardTimeout -= dt;
    if (this.state.teddyHardTimeout <= 0) {
      this.teardownMiloTeddyRoutine(agents, registry, callbacks);
      return;
    }

    if (this.state.teddyPhase === 'to_teddy') {
      if (milo.onStairs || milo.path.length > 0) return;

      const home = this.state.teddyHome;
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
      this.state.teddyCenterTile = chosenCenter;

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
      this.state.teddyPhase = 'carrying_to_center';
      this.state.teddyHardTimeout = 24;
      return;
    }

    if (this.state.teddyPhase === 'carrying_to_center') {
      if (milo.onStairs || milo.path.length > 0) return;

      const home = this.state.teddyHome;
      if (!home) {
        this.teardownMiloTeddyRoutine(agents, registry, callbacks);
        return;
      }

      // Place Mr. Teddy down cleanly at Living Room center and position Milo side-profile hugging him!
      const placedTile = this.state.teddyCenterTile;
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
            this.state.teddyCenterTile = fallback;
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

      const teddyWorld = tileToWorld(this.state.teddyCenterTile.x, this.state.teddyCenterTile.z, 0);
      milo.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
      milo.floor = 0;
      milo.position = { x: teddyWorld.x - 0.3, y: 0, z: teddyWorld.z };
      milo.yaw = Math.PI / 2; // Side-profile facing East directly onto Mr. Teddy!
      milo.state = 'idle';
      milo.speed = 0;
      const humpDur = scaledDuration(getSimConfig().durations.teddyHumpSec, 1.0);
      milo.miloAction = 'teddy_hump';
      milo.statusLabel = `Humping Mr. Teddy (${Math.ceil(humpDur)}s) 🧸🎀`;
      this.state.teddyPhase = 'humping';
      this.state.teddyTimer = humpDur;
      this.state.teddyHardTimeout = humpDur + 19;
      this.state.teddyDisgustedCatTimers.clear();
      return;
    }

    if (this.state.teddyPhase === 'humping') {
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

        const nextRemark = (this.state.teddyDisgustedCatTimers.get(catId) ?? 0) - dt;
        if (nextRemark <= 0) {
          const meta = PET_ROUTINE_META[catId];
          callbacks.showBubble(catId, meta.label, meta.color, pickCatDisgustTeddyLine(catId), 3.0);
          callbacks.playSound?.(meta.sfx);
          if (!cat.inScriptOverride && !cat.getActiveSlot() && cat.path.length === 0) {
            cat.faceToward(milo.position);
            cat.statusLabel = 'Disgusted by Milo & Teddy! 🤢';
          }
          this.state.teddyDisgustedCatTimers.set(catId, 2.5 + Math.random() * 1.1);
        } else {
          this.state.teddyDisgustedCatTimers.set(catId, nextRemark);
        }
      }

      // 2. If Kandy enters the Living Room mid-hump -> Kandy grabs his water spray bottle, squirts Milo & tells him off gently!
      // Never hijack Kandy if he is in a Set Scene, Red Laser Frenzy, Milo Guard, Door Service, or Bathroom routine!
      const kandyInOtherLockedScript =
        kandy.inScriptOverride && this.state.smokePhase === 'idle' && this.state.coffeePhase === 'idle';
      const kandyEnteredLivingRoom =
        kandy.floor === 0 &&
        kandy.currentRoom === 'living_room' &&
        !kandy.isOutdoors &&
        !kandy.onStairs &&
        !kandy.inFreeformMotion &&
        !kandyInOtherLockedScript &&
        this.state.laserPhase === 'idle' &&
        this.state.guardPhase === 'idle' &&
        this.state.toiletPhase === 'idle' &&
        !this.host.isKandyOwnedByDoorService() &&
        !this.state.kitchenRefugees.has('kandy');

      if (getSimConfig().interruptions.kandyCatchesMiloTeddy && kandyEnteredLivingRoom) {
        recordSimTrace('interrupt', '💦 Kandy caught Milo with Mr. Teddy — grabbing spray bottle!');
        if (this.state.smokePhase !== 'idle') this.host.teardownSmokeBreak(agents);
        if (this.state.coffeePhase !== 'idle') this.host.teardownKandyCoffee(agents, callbacks);
        if (this.state.phoneScrollPhase !== 'idle') this.host.teardownPhoneScroll(agents);
        if (this.state.vrPhase !== 'idle') this.host.teardownVrGameplay(agents);
        if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

        if (
          !this.state.leases.tryAcquire(kandy, {
            ownerId: 'milo_teddy',
            priority: LOCK_PRIORITY.casual,
            onPreempt: () => this.teardownMiloTeddyRoutine(agents, registry, callbacks, grid),
          })
        ) {
          return;
        }
        this.state.teddyCaughtByKandy = true;
        this.state.teddyKandySprayed = false;
        kandy.carriedItem = 'spray_bottle';
        kandy.statusLabel = 'Spotted Milo — grabbing water spray bottle! 💦';

        const sprayApproach =
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 0, x: this.state.teddyCenterTile.x + 2, z: this.state.teddyCenterTile.z },
            allAgents,
            kandy.id,
            3
          ) ??
          findNearestUnoccupiedWalkableTile(grid, this.state.teddyCenterTile, allAgents, kandy.id, 3);
        if (sprayApproach) {
          kandy.walkToTile(
            grid,
            sprayApproach,
            'Walking over with water spray bottle 💦',
            allAgents
          );
        }
        this.state.teddyPhase = 'caught_spray';
        this.state.teddyTimer = 0;
        this.state.teddyHardTimeout = 20;
        return;
      }

      // 3. Countdown the full 5.0 seconds if Kandy stays out of the Living Room!
      this.state.teddyTimer -= dt;
      milo.statusLabel = `Humping Mr. Teddy (${Math.max(1, Math.ceil(this.state.teddyTimer))}s) 🧸🎀`;
      if (this.state.teddyTimer <= 0) {
        milo.miloAction = 'happy_prance';
        milo.statusLabel = 'Very happy with himself!! 🎀✨';
        callbacks.showBubble('milo', '🎀 Milo', '#0d9488', pickMiloHappyFinishLine(), 3.2);
        callbacks.playSound?.('bark_milo');
        this.state.teddyPhase = 'happy_celebrate';
        this.state.teddyTimer = 1.9;
        this.state.teddyHardTimeout = 18;
      }
      return;
    }

    if (this.state.teddyPhase === 'caught_spray') {
      if (!this.state.teddyKandySprayed) {
        const dist = Math.hypot(
          kandy.position.x - milo.position.x,
          kandy.position.z - milo.position.z
        );
        if (dist <= 1.7 || (kandy.path.length === 0 && !kandy.onStairs)) {
          this.state.teddyKandySprayed = true;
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
          this.state.teddyTimer = scaledDuration(getSimConfig().durations.teddySpraySec, 0.5);
        }
        return;
      }

      this.state.teddyTimer -= dt;
      if (this.state.teddyTimer <= 0) {
        kandy.carriedItem = 'none';
        kandy.kandyAction = 'none';
        this.state.leases.release(kandy, 'milo_teddy', { stopWalk: false, resetStateToIdle: false });
        kandy.statusLabel = 'Put spray bottle away';

        milo.isStartled = false;
        this.startReturnTeddyHome(grid, registry, agents, allAgents, callbacks);
      }
      return;
    }

    if (this.state.teddyPhase === 'happy_celebrate') {
      this.state.teddyTimer -= dt;
      if (this.state.teddyTimer <= 0) {
        milo.miloAction = 'none';
        this.startReturnTeddyHome(grid, registry, agents, allAgents, callbacks);
      }
      return;
    }

    if (this.state.teddyPhase === 'returning_teddy') {
      if (milo.onStairs || milo.path.length > 0) return;

      const home = this.state.teddyHome;
      if (home) {
        placeItemNearHome(grid, registry, home, allAgents, milo.id, callbacks);
      }
      milo.carriedItem = 'none';
      milo.miloAction = 'none';
      milo.isStartled = false;
      callbacks.playSound?.('item_drop');
      this.state.leases.release(milo, 'milo_teddy', { stopWalk: false, resetStateToIdle: false });
      milo.statusLabel = this.state.teddyCaughtByKandy
        ? 'Sorry — Mr. Teddy put back neatly 🥺🎀'
        : 'Very happy & Mr. Teddy back home! 🎀✨';
      this.state.teddyPhase = 'idle';
      this.state.teddyHome = null;
      this.state.teddyTimer = 0;
      this.state.teddyHardTimeout = 0;
      this.state.teddyDisgustedCatTimers.clear();
      this.state.teddyCooldown = 58 + Math.random() * 24;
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
    const home = this.state.teddyHome;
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
        this.state.teddyCaughtByKandy
          ? 'Taking Mr. Teddy straight back home 🥺🧸'
          : 'Happily returning Mr. Teddy home 🧸✨',
        allAgents
      )
    ) {
      this.state.teddyPhase = 'returning_teddy';
      this.state.teddyHardTimeout = 22;
    } else {
      placeItemNearHome(grid, registry, home, allAgents, milo.id, callbacks);
      milo.carriedItem = 'none';
      milo.miloAction = 'none';
      this.state.leases.release(milo, 'milo_teddy', { stopWalk: false, resetStateToIdle: false });
      this.state.teddyPhase = 'idle';
      this.state.teddyHome = null;
    }
  }

  teardownMiloTeddyRoutine(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const { milo, kandy } = agents;
    if (this.state.teddyHome) {
      const home = this.state.teddyHome;
      const existing = registry.get(home.instanceId);
      if (existing && (existing.x !== home.x || existing.z !== home.z || existing.floor !== home.floor)) {
        const prevFloor = existing.floor;
        const prevX = existing.x;
        const prevZ = existing.z;
        const prevRot = existing.rotation;
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(existing.instanceId);
        });
        const placed = restoreObjectNearHome(registry, home, callbacks, grid, milo.id);
        if (!placed && !registry.get(home.instanceId)) {
          callbacks.runTransientWorldMutation(() => {
            registry.placeNew(home.instanceId, 'milo_teddy', prevFloor, prevX, prevZ, prevRot);
          });
        }
      } else if (!existing) {
        restoreObjectNearHome(registry, home, callbacks, grid, milo.id);
      }
    }
    if (milo.carriedItem === 'milo_teddy') {
      milo.carriedItem = 'none';
    }
    milo.miloAction = 'none';
    milo.isStartled = false;
    if (this.state.teddyPhase !== 'idle') {
      if (!this.state.leases.release(milo, 'milo_teddy') && !this.state.leases.hasLease(milo)) {
        milo.releaseScriptSafely();
      }
    }
    if (this.state.teddyPhase === 'caught_spray') {
      if (kandy.carriedItem === 'spray_bottle') kandy.carriedItem = 'none';
      if (kandy.kandyAction === 'spray_bottle') kandy.kandyAction = 'none';
      if (!this.state.leases.release(kandy, 'milo_teddy') && !this.state.leases.hasLease(kandy)) {
        kandy.releaseScriptSafely();
      }
    }
    this.state.teddyPhase = 'idle';
    this.state.teddyHome = null;
    this.state.teddyTimer = 0;
    this.state.teddyHardTimeout = 0;
    this.state.teddyKandySprayed = false;
    this.state.teddyDisgustedCatTimers.clear();
  }

  // ==================== 9. RAJA GREAT BATHROOM TOILET-PAPER UNRAVEL & KANDY TIDY-UP ====================
  updateRajaToiletPaper(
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

    if (this.state.rajaTpPhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('raja') &&
        isRoutineAutoEnabled('rajaTp') &&
        timeOfDay !== 'night' &&
        this.state.rajaTpCooldown <= 0 &&
        this.state.toiletPhase === 'idle' &&
        this.state.showerPhase === 'idle' &&
        this.state.sinkHygienePhase === 'idle' &&
        !(kandy.floor === 1 && kandy.currentRoom === 'bathroom') &&
        !raja.onStairs &&
        !raja.inScriptOverride &&
        !raja.isOutdoors &&
        raja.state !== 'napping'
      ) {
        if (this.triggerRajaToiletPaper(grid, registry, agents, allAgents, callbacks)) {
          this.state.rajaTpCooldown = sampleRoutineCooldown('rajaTp', 0.38);
        } else {
          this.state.rajaTpCooldown = 18;
        }
      }
      return;
    }

    if (this.state.rajaTpPhase !== 'mess_waiting') {
      this.state.rajaTpHardTimeout -= dt;
      if (this.state.rajaTpHardTimeout <= 0) {
        this.teardownRajaToiletPaper(agents, callbacks);
        return;
      }
    }

    if (this.state.rajaTpPhase === 'to_roll') {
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
      const ripDur = scaledDuration(getSimConfig().durations.rajaTpRipSec, 0.7);
      this.state.rajaTpPhase = 'unraveling';
      this.state.rajaTpTimer = ripDur;
      this.state.rajaTpHardTimeout = ripDur + 20;
      return;
    }

    if (this.state.rajaTpPhase === 'unraveling') {
      const ripDenom = Math.max(0.5, scaledDuration(getSimConfig().durations.rajaTpRipSec, 0.7));
      this.state.rajaTpTimer -= dt;
      this.state.rajaTpMessAmount = Math.min(1, 1 - Math.max(0, this.state.rajaTpTimer) / ripDenom);
      callbacks.setBathroomTPMessVFX?.(this.state.rajaTpMessAmount, true);

      if (!this.state.rajaTpSecondRipPlayed && this.state.rajaTpTimer <= 1.75) {
        this.state.rajaTpSecondRipPlayed = true;
        callbacks.playSound?.('tp_unravel');
      }

      // Any pet witness already in the Bathroom reacts!
      if (!this.state.rajaTpWitnessDone && this.state.rajaTpTimer <= 2.3) {
        const witnesses: Array<'rani' | 'billie' | 'milo'> = ['rani', 'billie', 'milo'];
        for (const wid of witnesses) {
          const w = agents[wid];
          if (w.floor === 1 && w.currentRoom === 'bathroom' && !w.onStairs && !w.isOutdoors) {
            const meta = PET_ROUTINE_META[wid];
            callbacks.showBubble(wid, meta.label, meta.color, pickBathroomTpWitnessLine(wid), 3.4);
            callbacks.playSound?.(meta.sfx);
            this.state.rajaTpWitnessDone = true;
            break;
          }
        }
      }

      if (this.state.rajaTpTimer <= 0) {
        this.state.rajaTpMessAmount = 1;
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
        this.state.rajaTpPhase = 'pouncing_pile';
        this.state.rajaTpTimer = scaledDuration(getSimConfig().durations.rajaTpPounceSec, 0.5);
      }
      return;
    }

    if (this.state.rajaTpPhase === 'pouncing_pile') {
      this.state.rajaTpTimer -= dt;
      if (this.state.rajaTpTimer <= 0) {
        // Prank finished — leave the 3D ribbon & shredded tissue mess on the Bathroom floor!
        // Kandy is NOT summoned as part of Raja's prank; he cleans it up FIRST whenever he next enters the Bathroom!
        raja.catAction = 'none';
        this.state.leases.release(raja, 'raja_tp', { stopWalk: false, resetStateToIdle: false });
        raja.statusLabel = 'Left a toilet-paper snowstorm! 🧻👼';
        callbacks.setBathroomTPMessVFX?.(1, false);
        this.state.rajaTpPhase = 'mess_waiting';
        this.state.rajaTpTimer = 0;
      }
      return;
    }

    if (this.state.rajaTpPhase === 'mess_waiting') {
      if (this.state.rajaTpMessAmount <= 0.01) {
        this.state.rajaTpPhase = 'idle';
        this.state.rajaTpMessAmount = 0;
        callbacks.setBathroomTPMessVFX?.(0, false);
        return;
      }
      // STRICT RULE: Kandy ONLY cleans Raja's toilet paper mess when Kandy actually walks into the Bathroom
      // (either for his Toilet routine — handled directly by KandyRoutinesModule — or randomly/manually!)
      // Save whatever Bathroom slot/destination Kandy came in for so he carries right on after cleaning up!
      const kandyInBath =
        kandy.floor === 1 &&
        kandy.currentRoom === 'bathroom' &&
        !kandy.onStairs &&
        !kandy.isOutdoors;
      const kandyReadyToTidy =
        getSimConfig().interruptions.kandyCleansTpOnBathroomEntry &&
        kandyInBath &&
        !kandy.inScriptOverride &&
        kandy.state !== 'napping' &&
        this.state.toiletPhase === 'idle' &&
        this.state.showerPhase === 'idle' &&
        this.state.sinkHygienePhase === 'idle' &&
        this.state.coffeePhase === 'idle' &&
        this.state.laserPhase === 'idle' &&
        this.state.mealPhase === 'idle' &&
        this.state.sinkWashPhase === 'idle' &&
        !this.host.isKandyBusyWithDoor();

      if (kandyReadyToTidy) {
        const pendingSlot = kandy.getPendingSlot();
        const activeSlot = kandy.getActiveSlot();
        const goalTile = kandy.getGoalTile();
        this.state.rajaTpResumeSlot = pendingSlot ?? activeSlot ?? null;
        this.state.rajaTpResumeTile =
          !this.state.rajaTpResumeSlot && goalTile && goalTile.floor === 1
            ? { ...goalTile }
            : null;
        this.state.rajaTpResumeLabel = kandy.statusLabel;

        if (activeSlot) kandy.vacateActiveSlot(grid, allAgents);
        const tidyTile =
          findNearestUnoccupiedWalkableTile(
            grid,
            { floor: 1, x: 3, z: 8 },
            allAgents,
            kandy.id,
            2
          ) ?? { floor: 1 as const, x: 3, z: 8 };
        if (
          kandy.walkToTile(grid, tidyTile, 'Spotted Raja’s loo roll mess — cleaning first! 🧻', allAgents) &&
          this.state.leases.tryAcquire(kandy, {
            ownerId: 'raja_tp',
            priority: LOCK_PRIORITY.casual,
            onPreempt: () => this.pauseTpCleanupKeepMess(agents, callbacks),
          })
        ) {
          this.state.rajaTpPhase = 'kandy_to_mess';
          this.state.rajaTpHardTimeout = 28;
        }
      }
      return;
    }

    if (this.state.rajaTpPhase === 'kandy_to_mess') {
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

      const cleanDur = scaledDuration(getSimConfig().durations.kandyTpCleanSec, 0.6);
      this.state.rajaTpPhase = 'kandy_cleaning';
      this.state.rajaTpTimer = cleanDur;
      this.state.rajaTpHardTimeout = cleanDur + 10;
      return;
    }

    if (this.state.rajaTpPhase === 'kandy_cleaning') {
      const cleanDenom = Math.max(0.4, scaledDuration(getSimConfig().durations.kandyTpCleanSec, 0.6));
      this.state.rajaTpTimer -= dt;
      this.state.rajaTpMessAmount = Math.max(0, this.state.rajaTpTimer / cleanDenom);
      callbacks.setBathroomTPMessVFX?.(this.state.rajaTpMessAmount, false);
      if (this.state.rajaTpTimer <= 0) {
        callbacks.setBathroomTPMessVFX?.(0, false);
        kandy.kandyAction = 'none';
        this.state.leases.release(kandy, 'raja_tp', { stopWalk: false, resetStateToIdle: false });
        this.state.rajaTpMessAmount = 0;
        this.state.rajaTpPhase = 'idle';
        this.state.rajaTpCooldown = sampleRoutineCooldown('rajaTp', 0.35);

        // Carry right on with whatever Bathroom behavior Kandy originally walked in for!
        const resumeSlot = this.state.rajaTpResumeSlot;
        const resumeTile = this.state.rajaTpResumeTile;
        const resumeLabel = this.state.rajaTpResumeLabel;
        this.state.rajaTpResumeSlot = null;
        this.state.rajaTpResumeTile = null;
        this.state.rajaTpResumeLabel = '';

        let resumed = false;
        if (resumeSlot) {
          const freshObj = registry.get(resumeSlot.objectId);
          const freshSlot = freshObj
            ? registry
                .resolveSlots(freshObj, kandy.species)
                .find((s) => s.slotId === resumeSlot.slotId)
            : undefined;
          if (freshSlot) {
            resumed = kandy.goToSlot(grid, freshSlot, allAgents);
          }
        } else if (resumeTile) {
          resumed = kandy.walkToTile(
            grid,
            resumeTile,
            resumeLabel || 'Carrying on in the Bathroom',
            allAgents
          );
        }
        if (!resumed) {
          kandy.statusLabel = 'Bathroom spotless again 🧻';
        }
      }
    }
  }

  /**
   * Interrupts Raja or Kandy cleanly while PRESERVING any existing Bathroom toilet-paper mess
   * on the floor (`mess_waiting`) so Kandy will still clean it up when he next enters the Bathroom!
   */
  pauseTpCleanupKeepMess(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    agents.raja.catAction = 'none';
    if (
      this.state.rajaTpPhase === 'to_roll' ||
      this.state.rajaTpPhase === 'unraveling' ||
      this.state.rajaTpPhase === 'pouncing_pile'
    ) {
      if (
        !this.state.leases.release(agents.raja, 'raja_tp', { stopWalk: false, resetStateToIdle: false }) &&
        !this.state.leases.hasLease(agents.raja)
      ) {
        agents.raja.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
    }
    if (this.state.rajaTpPhase === 'kandy_to_mess' || this.state.rajaTpPhase === 'kandy_cleaning') {
      agents.kandy.kandyAction = 'none';
      if (
        !this.state.leases.release(agents.kandy, 'raja_tp', { stopWalk: false, resetStateToIdle: false }) &&
        !this.state.leases.hasLease(agents.kandy)
      ) {
        agents.kandy.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
    }
    this.state.rajaTpResumeSlot = null;
    this.state.rajaTpResumeTile = null;
    this.state.rajaTpResumeLabel = '';
    if (this.state.rajaTpMessAmount > 0.05) {
      callbacks.setBathroomTPMessVFX?.(this.state.rajaTpMessAmount, false);
      this.state.rajaTpPhase = 'mess_waiting';
      this.state.rajaTpTimer = 0;
      this.state.rajaTpHardTimeout = 0;
    } else {
      callbacks.setBathroomTPMessVFX?.(0, false);
      this.state.rajaTpMessAmount = 0;
      this.state.rajaTpPhase = 'idle';
      this.state.rajaTpTimer = 0;
      this.state.rajaTpHardTimeout = 0;
      this.state.rajaTpWitnessDone = false;
      this.state.rajaTpSecondRipPlayed = false;
    }
  }

  /**
   * Immediately spawns a full Bathroom TP snowstorm in `mess_waiting` state (used by Test Harness
   * Bathroom Contention scenarios without waiting for Raja to run upstairs!).
   */
  spawnBathroomTpMessNow(callbacks: ActivityCallbacks): void {
    this.state.rajaTpMessAmount = 1;
    this.state.rajaTpPhase = 'mess_waiting';
    this.state.rajaTpTimer = 0;
    this.state.rajaTpHardTimeout = 0;
    callbacks.setBathroomTPMessVFX?.(1, false);
    recordSimTrace('harness', '🧻 Spawned Bathroom TP mess on floor');
  }

  teardownRajaToiletPaper(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    callbacks.setBathroomTPMessVFX?.(0, false);
    this.state.rajaTpMessAmount = 0;
    agents.raja.catAction = 'none';
    if (
      this.state.rajaTpPhase === 'to_roll' ||
      this.state.rajaTpPhase === 'unraveling' ||
      this.state.rajaTpPhase === 'pouncing_pile'
    ) {
      if (
        !this.state.leases.release(agents.raja, 'raja_tp', { stopWalk: false, resetStateToIdle: false }) &&
        !this.state.leases.hasLease(agents.raja)
      ) {
        agents.raja.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
    }
    if (this.state.rajaTpPhase === 'kandy_to_mess' || this.state.rajaTpPhase === 'kandy_cleaning') {
      agents.kandy.kandyAction = 'none';
      if (
        !this.state.leases.release(agents.kandy, 'raja_tp', { stopWalk: false, resetStateToIdle: false }) &&
        !this.state.leases.hasLease(agents.kandy)
      ) {
        agents.kandy.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
    }
    this.state.rajaTpPhase = 'idle';
    this.state.rajaTpTimer = 0;
    this.state.rajaTpHardTimeout = 0;
    this.state.rajaTpWitnessDone = false;
    this.state.rajaTpSecondRipPlayed = false;
    this.state.rajaTpResumeSlot = null;
    this.state.rajaTpResumeTile = null;
    this.state.rajaTpResumeLabel = '';
  }

  // ==================== 10. RAJA & KANDY RED LASER POINTER FRENZY (+ CONFUSED MILO & RANI SECRET SWIPE!) ====================
  updateRajaLaserFrenzy(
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

    if (this.state.laserPhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('kandy') &&
        !this.state.isAgentReservedForManual('raja') &&
        isRoutineAutoEnabled('laser') &&
        timeOfDay !== 'night' &&
        this.state.laserCooldown <= 0 &&
        this.state.toiletPhase === 'idle' &&
        this.state.showerPhase === 'idle' &&
        this.state.sinkHygienePhase === 'idle' &&
        this.state.coffeePhase === 'idle' &&
        this.state.mealPhase === 'idle' &&
        this.state.sinkWashPhase === 'idle' &&
        !this.state.pausedMeal &&
        !this.host.isKandyBusyWithDoor() &&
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
          this.state.laserCooldown = sampleRoutineCooldown('laser', 0.4);
          recordSimTrace('routine', '🔴 Red Laser Pointer Frenzy started');
        } else {
          this.state.laserCooldown = 18;
        }
      }
      return;
    }

    this.state.laserHardTimeout -= dt;
    if (this.state.laserHardTimeout <= 0) {
      this.teardownRajaLaserFrenzy(agents, callbacks);
      return;
    }

    const getKandyPointerOrigin = () => {
      const aimYaw = Math.atan2(
        this.state.laserCurrentDot.x - kandy.position.x,
        this.state.laserCurrentDot.z - kandy.position.z
      );
      kandy.yaw = aimYaw;
      return {
        x: kandy.position.x + Math.sin(aimYaw) * 0.36,
        y: 1.08,
        z: kandy.position.z + Math.cos(aimYaw) * 0.36,
      };
    };

    if (this.state.laserPhase === 'gathering') {
      // If either Kandy or Raja was mid-staircase when triggered (or stopped short en route),
      // immediately dispatch them into the Living Room the moment they step off the stairs!
      const kInLR = kandy.floor === 0 && kandy.currentRoom === 'living_room';
      if (!kandy.onStairs) {
        if (kInLR && !this.state.laserKandyDispatched) {
          kandy.stopWalking(true);
          this.state.laserKandyDispatched = true;
        } else if (!kInLR && (!this.state.laserKandyDispatched || kandy.path.length === 0)) {
          if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
          const kTile =
            findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 18, z: 5 }, allAgents, kandy.id, 3) ??
            { floor: 0 as const, x: 18, z: 5 };
          kandy.walkToTile(grid, kTile, 'Grabbing red laser pointer for Raja 🔴', allAgents);
          this.state.laserKandyDispatched = true;
        }
      }

      const rInLR = raja.floor === 0 && raja.currentRoom === 'living_room';
      if (!raja.onStairs) {
        if (rInLR && !this.state.laserRajaDispatched) {
          raja.stopWalking(true);
          this.state.laserRajaDispatched = true;
        } else if (!rInLR && (!this.state.laserRajaDispatched || raja.path.length === 0)) {
          if (raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
          const rTile =
            findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 15, z: 5 }, allAgents, raja.id, 3) ??
            { floor: 0 as const, x: 15, z: 5 };
          raja.walkToTile(grid, rTile, 'Zipping in for the red laser dot! 🔴👼', allAgents);
          this.state.laserRajaDispatched = true;
        }
      }

      const kReady = kInLR && !kandy.onStairs && kandy.path.length === 0;
      const rReady = rInLR && !raja.onStairs && raja.path.length === 0;
      if (!kReady || !rReady) return;

      this.state.laserStepIdx = 0;
      this.state.laserCurrentDot = { ...LASER_DOT_SPOTS[0] };
      kandy.state = 'idle';
      kandy.speed = 0;
      kandy.carriedItem = 'laser_pointer';
      kandy.kandyAction = 'laser_pointer';
      kandy.statusLabel = 'Aiming red laser pointer for Raja 🔴';
      callbacks.playSound?.('laser_click');
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.state.laserCurrentDot);

      // Raja locks on with classic butt-wiggle stalking crouch!
      raja.state = 'idle';
      raja.speed = 0;
      raja.faceToward(this.state.laserCurrentDot);
      raja.catAction = 'laser_crouch';
      raja.statusLabel = 'Butt-wiggle stalking the red dot!! 🔴👼';
      callbacks.playSound?.('cat_chatter');
      callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaLaserChaseLine(), 3.0);

      this.state.laserPhase = 'crouch_stalk';
      this.state.laserTimer = 0.72;
      this.state.laserHardTimeout = 28;
      return;
    }

    if (this.state.laserPhase === 'crouch_stalk') {
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.state.laserCurrentDot);
      raja.faceToward(this.state.laserCurrentDot);
      this.state.laserTimer -= dt;

      // Living Room peanut gallery: Queen Rani scoffs regally & Milo gets hilariously confused!
      if (
        !this.state.laserRaniScoffDone &&
        this.state.laserStepIdx === 1 &&
        rani.floor === 0 &&
        rani.currentRoom === 'living_room' &&
        !rani.isOutdoors &&
        !rani.onStairs &&
        !rani.inScriptOverride
      ) {
        this.state.laserRaniScoffDone = true;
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
        !this.state.laserMiloCommentDone &&
        this.state.laserStepIdx === 2 &&
        milo.floor === 0 &&
        milo.currentRoom === 'living_room' &&
        !milo.isOutdoors &&
        !milo.onStairs &&
        !milo.inScriptOverride &&
        this.state.tugPhase === 'idle' &&
        this.state.teddyPhase === 'idle' &&
        this.state.blanketPhase === 'idle'
      ) {
        this.state.laserMiloCommentDone = true;
        callbacks.showBubble(
          'milo',
          '🎀 Milo',
          '#0d9488',
          'YIP?! WHERE DID THE TINY RED BUG GO?! I CAN’T CATCH IT!! 🎀❓',
          3.2
        );
        callbacks.playSound?.('bark_milo');
      }

      if (this.state.laserTimer <= 0) {
        // EXPLODE out of butt-wiggle crouch into turbo pounce sprint toward the dot!
        raja.catAction = 'none';
        raja.speedMultiplier = 1.95;
        raja.triggerPlayLeap(0.4, 0.42);
        const dotTile = worldToTile(this.state.laserCurrentDot.x, this.state.laserCurrentDot.z, 0);
        const targetTile =
          findNearestUnoccupiedWalkableTile(grid, dotTile, allAgents, raja.id, 2) ??
          { floor: 0 as const, x: 16, z: 6 };
        raja.walkToTile(grid, targetTile, 'Pouncing on the red laser dot!! 🔴👼', allAgents);
        this.state.laserPhase = 'pounce_chase';
        this.state.laserTimer = 1.55;
      }
      return;
    }

    if (this.state.laserPhase === 'pounce_chase') {
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.state.laserCurrentDot);
      this.state.laserTimer -= dt;

      const distToDot = Math.hypot(
        raja.position.x - this.state.laserCurrentDot.x,
        raja.position.z - this.state.laserCurrentDot.z
      );
      if (distToDot <= 0.9 || raja.path.length === 0 || this.state.laserTimer <= 0) {
        // Just as Raja's paws land, he leaps — and the red dot ZIPS away to the next spot!
        raja.triggerPlayLeap(0.36, 0.38);
        raja.stopWalking(false);
        this.state.laserStepIdx += 1;

        if (this.state.laserStepIdx >= 4) {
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
            this.state.laserCurrentDot = { x: frontX, y: rani.position.y, z: frontZ };
            callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.state.laserCurrentDot);
            raja.speedMultiplier = 1.0;
            raja.faceToward(this.state.laserCurrentDot);
            this.state.laserPhase = 'rani_tease';
            this.state.laserTimer = 1.45;
            return;
          }

          this.finishLaserFrenzy(agents, callbacks);
          return;
        }

        // Dart the glowing red dot across the Living Room!
        this.state.laserCurrentDot = { ...LASER_DOT_SPOTS[this.state.laserStepIdx % LASER_DOT_SPOTS.length] };
        callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.state.laserCurrentDot);
        raja.speedMultiplier = 1.0;
        raja.state = 'idle';
        raja.faceToward(this.state.laserCurrentDot);
        raja.catAction = 'laser_crouch';
        raja.statusLabel = 'Butt-wiggle stalking the red dot!! 🔴👼';
        callbacks.playSound?.('cat_chatter');
        if (this.state.laserStepIdx === 2) {
          callbacks.showBubble('raja', '👼 Raja', '#ca8a04', pickRajaLaserChaseLine(), 2.8);
        }
        this.state.laserPhase = 'crouch_stalk';
        this.state.laserTimer = 0.68;
      }
      return;
    }

    if (this.state.laserPhase === 'rani_tease') {
      callbacks.setRedLaserDotVFX?.(true, getKandyPointerOrigin(), this.state.laserCurrentDot);
      this.state.laserTimer -= dt;
      if (!this.state.laserRaniSwiped && this.state.laserTimer <= 1.0) {
        this.state.laserRaniSwiped = true;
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
      if (this.state.laserTimer <= 0) {
        rani.catAction = 'none';
        this.finishLaserFrenzy(agents, callbacks);
      }
      return;
    }

    if (this.state.laserPhase === 'finishing') {
      this.state.laserTimer -= dt;
      if (this.state.laserTimer <= 0) {
        this.teardownRajaLaserFrenzy(agents, callbacks);
        raja.statusLabel = 'Puzzled where the red dot went! 👅👼';
        kandy.statusLabel = 'Had a laugh with the laser pointer';
        this.state.laserCooldown = sampleRoutineCooldown('laser', 0.4);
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
    this.state.laserPhase = 'finishing';
    this.state.laserTimer = 1.5;
  }

  teardownRajaLaserFrenzy(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    callbacks.setRedLaserDotVFX?.(false);
    if (this.state.laserPhase !== 'idle') {
      if (agents.kandy.carriedItem === 'laser_pointer') agents.kandy.carriedItem = 'none';
      if (agents.kandy.kandyAction === 'laser_pointer') agents.kandy.kandyAction = 'none';
      if (
        !this.state.leases.release(agents.kandy, 'red_laser', { stopWalk: false, resetStateToIdle: false }) &&
        !this.state.leases.hasLease(agents.kandy)
      ) {
        agents.kandy.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
      agents.raja.catAction = 'none';
      agents.raja.speedMultiplier = 1.0;
      if (
        !this.state.leases.release(agents.raja, 'red_laser', { stopWalk: false, resetStateToIdle: false }) &&
        !this.state.leases.hasLease(agents.raja)
      ) {
        agents.raja.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
      // Only clear Rani's paw_swipe — never wipe an active belly_roll, tug_pull, or mirror_admire!
      if (agents.rani.catAction === 'paw_swipe') {
        agents.rani.catAction = 'none';
      }
    }
    this.state.laserPhase = 'idle';
    this.state.laserTimer = 0;
    this.state.laserHardTimeout = 0;
    this.state.laserStepIdx = 0;
    this.state.laserKandyDispatched = false;
    this.state.laserRajaDispatched = false;
    this.state.laserRaniScoffDone = false;
    this.state.laserMiloCommentDone = false;
  }

  // ==================== 11. QUEEN RANI'S MAGIC BATHROOM MIRROR ROUTINE (+ BATHROOM WITNESS GIGGLES!) ====================
  updateRaniMagicMirror(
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

    if (this.state.raniMirrorPhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('rani') &&
        isRoutineAutoEnabled('raniMirror') &&
        timeOfDay !== 'night' &&
        this.state.raniMirrorCooldown <= 0 &&
        this.state.doorPhase === 'idle' &&
        this.state.toiletPhase !== 'to_sink' &&
        this.state.toiletPhase !== 'washing_hands' &&
        this.state.toiletPhase !== 'turning_tap_off' &&
        !rani.isOutdoors &&
        !rani.onStairs &&
        !rani.inScriptOverride &&
        rani.state !== 'napping' &&
        !this.state.kitchenRefugees.has('rani')
      ) {
        if (this.triggerRaniMagicMirror(grid, registry, agents, allAgents, callbacks)) {
          this.state.raniMirrorCooldown = sampleRoutineCooldown('raniMirror', 0.35);
          recordSimTrace('routine', '🪞 Queen Rani Magic Mirror routine started');
        } else {
          this.state.raniMirrorCooldown = 18;
        }
      }
      return;
    }

    this.state.raniMirrorHardTimeout -= dt;
    if (this.state.raniMirrorHardTimeout <= 0) {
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
    const perchBase = toiletLocalToWorld(sinkCenter, sink.rotation, -0.08, 0.04);
    const perchPos = { x: perchBase.x, y: sinkCenter.y + 0.875, z: perchBase.z };
    const sinkSlots = registry.resolveSlots(sink, 'human');
    const washSlot = sinkSlots.find((s) => s.slotId === 'wash_hands') ?? sinkSlots[0];
    const floorTile: TileCoord = washSlot?.approachTile ?? { floor: 1, x: 1, z: 2 };
    const floorPos = tileToWorld(floorTile.x, floorTile.z, floorTile.floor);

    // Anyone (Kandy, Raja, Billie, Milo) who is in OR walks into the Bathroom during the Lacy drama giggles & sniggers at Rani!
    const witnessComedyActive =
      this.state.raniMirrorPhase === 'rani_what_cat' ||
      this.state.raniMirrorPhase === 'mirror_reveal_lacy' ||
      this.state.raniMirrorPhase === 'rani_scoff' ||
      this.state.raniMirrorPhase === 'rani_peeing_mirror' ||
      this.state.raniMirrorPhase === 'jumping_down';
    if (witnessComedyActive) {
      const witnessIds: MirrorGiggleWitnessId[] = ['kandy', 'raja', 'billie', 'milo'];
      for (const wid of witnessIds) {
        if (this.state.raniMirrorGiggledIds.has(wid)) continue;
        const witness = agents[wid];
        if (
          witness.floor === sink.floor &&
          witness.currentRoom === 'bathroom' &&
          !witness.isOutdoors &&
          !witness.onStairs
        ) {
          this.state.raniMirrorGiggledIds.add(wid);
          const meta = getMirrorGiggleWitnessMeta(wid);
          callbacks.showBubble(wid, meta.label, meta.color, pickMirrorGiggleLine(wid), 3.6);
          if (meta.sfx) callbacks.playSound?.(meta.sfx);
        }
      }
    }

    if (this.state.raniMirrorPhase === 'to_sink') {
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

      // Never leap onto the Bathroom sink while Kandy (or anyone else) is actively washing hands there!
      const sinkBusyByOther =
        this.state.toiletPhase === 'washing_hands' ||
        this.state.toiletPhase === 'turning_tap_off' ||
        this.state.sinkHygienePhase !== 'idle' ||
        allAgents.some(
          (a) =>
            a.id !== rani.id &&
            (a.getActiveSlot()?.objectId === sink.instanceId ||
              (a.floor === sink.floor &&
                Math.hypot(a.position.x - sinkCenter.x, a.position.z - sinkCenter.z) < 0.72))
        );
      if (sinkBusyByOther) {
        rani.state = 'idle';
        rani.speed = 0;
        rani.faceToward(sinkCenter);
        rani.statusLabel = 'Waiting for Kandy to finish at the sink... 👑🪞';
        this.state.raniMirrorHardTimeout = Math.max(this.state.raniMirrorHardTimeout, 26);
        return;
      }

      // Leap gracefully up onto the ceramic vanity deck!
      this.state.raniMirrorJumpFrom = { ...rani.position };
      this.state.raniMirrorJumpTo = { ...perchPos };
      this.state.raniMirrorJumpProgress = 0;
      rani.stopWalking(false);
      rani.inFreeformMotion = true;
      rani.state = 'walking';
      rani.yaw = faceMirrorYaw;
      rani.statusLabel = 'Leaping onto the Bathroom sink! 👑🪞';
      this.state.raniMirrorPhase = 'jumping_up';
      this.state.raniMirrorHardTimeout = 32;
      return;
    }

    if (this.state.raniMirrorPhase === 'jumping_up') {
      this.state.raniMirrorJumpProgress = Math.min(1, this.state.raniMirrorJumpProgress + dt / 0.42);
      const t = this.state.raniMirrorJumpProgress;
      rani.position = {
        x: this.state.raniMirrorJumpFrom.x + (this.state.raniMirrorJumpTo.x - this.state.raniMirrorJumpFrom.x) * t,
        y:
          this.state.raniMirrorJumpFrom.y +
          (this.state.raniMirrorJumpTo.y - this.state.raniMirrorJumpFrom.y) * t +
          Math.sin(t * Math.PI) * 0.44,
        z: this.state.raniMirrorJumpFrom.z + (this.state.raniMirrorJumpTo.z - this.state.raniMirrorJumpFrom.z) * t,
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
        this.state.raniMirrorPhase = 'asking_mirror';
        this.state.raniMirrorTimer = 2.2;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'asking_mirror') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      this.state.raniMirrorTimer -= dt;
      if (this.state.raniMirrorTimer <= 0) {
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
        this.state.raniMirrorPhase = 'mirror_reply_cat';
        this.state.raniMirrorTimer = 2.3;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'mirror_reply_cat') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(1.0, 0, false, sinkCenter, sink.rotation);
      this.state.raniMirrorTimer -= dt;
      if (this.state.raniMirrorTimer <= 0) {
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
        this.state.raniMirrorPhase = 'rani_purr';
        this.state.raniMirrorTimer = 1.45;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'rani_purr') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(0.85, 0, false, sinkCenter, sink.rotation);
      this.state.raniMirrorTimer -= dt;
      if (this.state.raniMirrorTimer <= 0) {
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
        this.state.raniMirrorPhase = 'rani_what_cat';
        this.state.raniMirrorTimer = 1.95;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'rani_what_cat') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(0.85, 0, false, sinkCenter, sink.rotation);
      this.state.raniMirrorTimer -= dt;
      if (this.state.raniMirrorTimer <= 0) {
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
        this.state.raniMirrorPhase = 'mirror_reveal_lacy';
        this.state.raniMirrorTimer = 2.9;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'mirror_reveal_lacy') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      this.state.raniMirrorTimer -= dt;
      const elapsed = 2.9 - this.state.raniMirrorTimer;
      const lacyFadeIn = Math.min(1, elapsed / 0.65);
      callbacks.setMagicMirrorVFX?.(1.0, lacyFadeIn, false, sinkCenter, sink.rotation);
      if (this.state.raniMirrorTimer <= 0) {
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
        this.state.raniMirrorPhase = 'rani_scoff';
        this.state.raniMirrorTimer = 2.1;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'rani_scoff') {
      rani.position = { ...perchPos };
      rani.yaw = faceMirrorYaw;
      callbacks.setMagicMirrorVFX?.(1.0, 1.0, false, sinkCenter, sink.rotation);
      this.state.raniMirrorTimer -= dt;
      if (this.state.raniMirrorTimer <= 0) {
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
        this.state.raniMirrorPhase = 'rani_peeing_mirror';
        this.state.raniMirrorTimer = 2.5;
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'rani_peeing_mirror') {
      rani.position = { ...perchPos };
      rani.yaw = faceAwayYaw;
      this.state.raniMirrorTimer -= dt;
      const fadeOut = Math.max(0, this.state.raniMirrorTimer / 2.5);
      callbacks.setMagicMirrorVFX?.(fadeOut * 0.9, fadeOut, true, sinkCenter, sink.rotation);
      if (this.state.raniMirrorTimer <= 0) {
        // Done peeing — Lacy's face is completely gone, sliding droplets remain briefly as Rani leaps down disgusted!
        callbacks.setMagicMirrorVFX?.(0, 0, false, sinkCenter, sink.rotation);
        rani.catAction = 'none';
        rani.isAngry = false;
        rani.state = 'walking';
        rani.statusLabel = 'Jumping down disgusted! 👑😤';
        this.state.raniMirrorJumpFrom = { ...perchPos };
        this.state.raniMirrorJumpTo = { ...floorPos };
        this.state.raniMirrorJumpProgress = 0;
        this.state.raniMirrorPhase = 'jumping_down';
      }
      return;
    }

    if (this.state.raniMirrorPhase === 'jumping_down') {
      this.state.raniMirrorJumpProgress = Math.min(1, this.state.raniMirrorJumpProgress + dt / 0.42);
      const t = this.state.raniMirrorJumpProgress;
      rani.position = {
        x: this.state.raniMirrorJumpFrom.x + (this.state.raniMirrorJumpTo.x - this.state.raniMirrorJumpFrom.x) * t,
        y:
          this.state.raniMirrorJumpFrom.y +
          (this.state.raniMirrorJumpTo.y - this.state.raniMirrorJumpFrom.y) * t +
          Math.sin(t * Math.PI) * 0.36,
        z: this.state.raniMirrorJumpFrom.z + (this.state.raniMirrorJumpTo.z - this.state.raniMirrorJumpFrom.z) * t,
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
        this.state.leases.release(rani, 'rani_mirror', { stopWalk: false, resetStateToIdle: false });
        rani.statusLabel = 'Storming off disgusted! 👑😤';
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          'Hmph! Utterly disgusting, traitorous glass. I shall NEVER look in it again! 👑😤',
          3.4
        );
        callbacks.playSound?.('meow_rani');
        this.state.raniMirrorPhase = 'idle';
        this.state.raniMirrorTimer = 0;
        this.state.raniMirrorHardTimeout = 0;
        this.state.raniMirrorCooldown = 78 + Math.random() * 26;
        // Strut a couple tiles clear of the vanity sink so anyone waiting to wash hands has clean access!
        const clearTile =
          findNearestUnoccupiedWalkableTile(grid, { floor: sink.floor, x: 4, z: 3 }, allAgents, rani.id, 3) ??
          null;
        if (clearTile) {
          rani.walkToTile(grid, clearTile, 'Storming off disgusted! 👑😤', allAgents);
        }
      }
    }
  }

  teardownRaniMagicMirror(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    callbacks.setMagicMirrorVFX?.(0, 0, false);
    if (this.state.raniMirrorPhase !== 'idle') {
      const rani = agents.rani;
      const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink' && o.floor === 1);
      if (!rani.onStairs && (rani.inFreeformMotion || Math.abs(rani.position.y - rani.floor * FLOOR_HEIGHT) > 0.12)) {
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
      if (!rani.onStairs) {
        rani.inFreeformMotion = false;
      }
      rani.catAction = 'none';
      rani.isAngry = false;
      if (!this.state.leases.release(rani, 'rani_mirror') && !this.state.leases.hasLease(rani)) {
        rani.releaseScriptSafely();
      }
    }
    this.state.raniMirrorPhase = 'idle';
    this.state.raniMirrorTimer = 0;
    this.state.raniMirrorHardTimeout = 0;
    this.state.raniMirrorJumpProgress = 0;
    this.state.raniMirrorGiggledIds.clear();
  }
}
