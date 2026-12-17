import {
  tileToWorld,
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
  INTRUDER_WITNESS_META,
  pickIntruderPanicLine,
  type IntruderWitnessId,
} from '../../dialogue/routineComments';
import type { TimeOfDay, WeatherKind } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { getRotatedFootprint, type WorldRegistry } from '../WorldRegistry';
import {
  glideAgentToward,
  glideOutdoorAroundHouse,
  type OutdoorActivityHelper,
} from './OutdoorNavigationHelper';
import type { OutdoorSeatId } from './OutdoorWorldGraph';
import {
  CAT_FLAP_IN_TILE,
  CAT_FLAP_INSIDE_POS,
  CAT_FLAP_OUTSIDE_POS,
  DOOR_SPECS,
  GINGER_FLEE_POS,
  GINGER_SPAWN_POS,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityHost,
  type ActivityState,
  type CatFlapPetId,
  type ExteriorDoorKind,
  type OutdoorCatActivity,
} from './types';

/**
 * Manages outdoor door & security routines:
 * - Queen Rani's Royal Door Service (Front & Kitchen Back Door)
 * - Raja, Billie & Milo's independent Back Door Cat Flap trips
 * - Visiting Ginger Intruder Cat raid, Billie's Police Halo escort & Kitchen Panic Refugees
 */
export class DoorAndIntruderModule {
  constructor(
    private readonly state: ActivityState,
    private readonly outdoor: OutdoorActivityHelper,
    private readonly host: ActivityHost
  ) {}

  /** Returns true when Royal Door Service currently owns Kandy's script override. */
  isKandyOwnedByDoorService(): boolean {
    return (
      (this.state.doorPhase === 'summoning' && this.state.kandySummonedForOut) ||
      this.state.doorPhase === 'opening_out' ||
      this.state.doorPhase === 'rani_stepping_out' ||
      this.state.doorPhase === 'closing_after_refusal' ||
      this.state.doorPhase === 'opening_in' ||
      this.state.doorPhase === 'rani_stepping_in' ||
      this.state.doorPhase === 'closing_after_in' ||
      ((this.state.doorPhase === 'rani_outside' || this.state.doorPhase === 'rani_waiting_return') &&
        this.state.kandySummonedForReturn)
    );
  }

  /**
   * True only while Kandy is actively summoned/opening/closing a door for Queen Rani —
   * NOT while Rani is still walking downstairs to the door OR simply playing outdoors on the lawn!
   */
  isKandyBusyWithDoor(): boolean {
    if (
      this.state.doorPhase === 'idle' ||
      this.state.doorPhase === 'rani_approaching_out' ||
      this.state.doorPhase === 'rani_outside'
    ) {
      return false;
    }
    if (this.state.doorPhase === 'summoning') {
      return this.state.kandySummonedForOut;
    }
    if (this.state.doorPhase === 'rani_waiting_return') {
      return this.state.kandySummonedForReturn;
    }
    return true;
  }

  private isRaniWaitingInsideAtDoor(rani: CharacterAgent, door: ExteriorDoorKind): boolean {
    const spec = DOOR_SPECS[door];
    const raniClearOfClosedDoor =
      door === 'front' ? rani.position.x <= 11.95 : rani.position.z <= 4.45;
    return (
      rani.floor === 0 &&
      !rani.onStairs &&
      !rani.isOutdoors &&
      raniClearOfClosedDoor &&
      Math.hypot(rani.position.x - spec.insidePos.x, rani.position.z - spec.insidePos.z) < 0.85
    );
  }

  private preemptKandyCasualForDoor(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    registry?: WorldRegistry
  ): void {
    const { kandy } = agents;
    if (!getSimConfig().interruptions.raniPreemptsKandyCasual) return;
    if (this.state.smokePhase !== 'idle') {
      this.host.teardownSmokeBreak(agents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Smoke Break');
    }
    if (this.state.gardenSmokePhase !== 'idle') {
      this.host.teardownKandyGardenSmoke(agents, callbacks, grid);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Garden Smoke');
    }
    if (this.state.coffeePhase !== 'idle') {
      this.host.teardownKandyCoffee(agents, callbacks);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Coffee');
    }
    if (this.state.readingPhase !== 'idle' && this.state.readingAgent === kandy) {
      this.host.pauseReadingForInterruption(callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door paused Kandy Reading (book parked on table)');
    }
    if (
      this.state.arcadePhase !== 'idle' &&
      (this.state.arcadePlayer1 === kandy || this.state.arcadePlayer2 === kandy)
    ) {
      this.host.teardownArcadeGame(grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Arcade');
    }
    if (this.state.mealPhase !== 'idle') {
      this.host.pauseMealForInterruption('nearest', callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door paused Kandy Breakfast (items parked)');
    }
    if (this.state.sinkWashPhase !== 'idle') {
      this.host.teardownSinkWashUp(callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door paused Kandy Sink Wash-Up');
    }
    if (this.state.phoneScrollPhase !== 'idle') {
      this.host.teardownPhoneScroll(agents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Phone Doom-Scroll');
    }
    if (this.state.vrPhase !== 'idle') {
      this.host.teardownVrGameplay(agents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Meta Quest VR');
    }
    if (this.state.tvWatchPhase !== 'idle' && this.state.tvWatchAgent?.id === 'kandy') {
      this.host.teardownTvWatch(grid, allAgents, true);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Watching TV');
    }
    if (
      this.state.sofaGamingPhase !== 'idle' &&
      (this.state.sofaGamingPlayer1?.id === 'kandy' || this.state.sofaGamingPlayer2?.id === 'kandy')
    ) {
      this.host.teardownSofaGaming(grid, allAgents, true);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Sofa Gaming');
    }
    if (this.state.humanQuirkPhase !== 'idle' && this.state.humanQuirkAgent?.id === 'kandy') {
      this.host.teardownHumanQuirk();
    }
    if (this.state.wardrobeChangePhase !== 'idle' && this.state.wardrobeChangeAgent?.id === 'kandy') {
      this.host.teardownClothesChange(grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Wardrobe Change');
    }
    if (this.state.bedSheetPhase !== 'idle' && this.state.bedSheetAgent?.id === 'kandy') {
      this.host.teardownBedSheetChange(callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Bed Sheet Change');
    }
    if (this.state.laundryRunPhase !== 'idle' && this.state.laundryRunAgent?.id === 'kandy') {
      this.host.teardownLaundryRun(callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Laundry Run');
    }
    if (this.state.sinkHygienePhase !== 'idle' && this.state.sinkHygieneAgent?.id === 'kandy') {
      this.host.teardownSinkHygiene(callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Bathroom Sink Hygiene');
    }
    if (
      this.state.showerPhase !== 'idle' &&
      this.state.showerAgent?.id === 'kandy' &&
      this.state.showerPhase !== 'entering_tub' &&
      this.state.showerPhase !== 'showering' &&
      this.state.showerPhase !== 'exiting_tub'
    ) {
      this.host.teardownShowerRoutine(callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Shower walk');
    }
    if (this.state.gymPhase !== 'idle' && this.state.gymAgent?.id === 'kandy') {
      this.host.teardownGymRoutine(agents, callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Spare Room Gym');
    }
    if (
      this.state.lacyParcelPhase !== 'idle' &&
      this.state.lacyParcelAgent?.id === 'kandy' &&
      !agents.kandy.isOutdoors &&
      this.state.lacyParcelPhase !== 'to_parcel_stack' &&
      this.state.lacyParcelPhase !== 'placing_parcel'
    ) {
      this.host.teardownLacyParcel(agents, callbacks, grid, allAgents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Lacey Parcel routine');
    }
    if (this.state.raniSwatKandyActive) {
      this.host.releaseRaniSwatRescuer('kandy', agents);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy comforting Milo');
    }
    if (this.state.isAgentInFeatherWand('kandy')) {
      this.host.teardownFeatherWand(agents, registry, callbacks, grid);
      recordSimTrace('interrupt', '👑 Rani Door preempted Kandy Cat Feather Stick play');
    }
  }

  private dispatchKandyToOpenDoorOut(
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    registry?: WorldRegistry
  ): boolean {
    const { kandy } = agents;
    if (
      this.state.toiletPhase !== 'idle' ||
      (this.state.showerAgent?.id === 'kandy' &&
        (this.state.showerPhase === 'entering_tub' ||
          this.state.showerPhase === 'showering' ||
          this.state.showerPhase === 'exiting_tub'))
    ) {
      return false;
    }
    if (kandy.onStairs || kandy.isOutdoors) return false;
    this.preemptKandyCasualForDoor(grid, agents, allAgents, callbacks, registry);
    if (kandy.onStairs || kandy.isOutdoors || kandy.inScriptOverride) return false;

    const door = this.state.activeDoor;
    const spec = DOOR_SPECS[door];
    const kandyStartsUpstairs = kandy.floor === 1;
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const kandyOk = kandy.walkToTile(
      grid,
      spec.kandyTile,
      kandyStartsUpstairs
        ? `Running downstairs for Queen Rani! 🏃👑`
        : `Answering Queen Rani at the ${spec.label}`,
      allAgents
    );
    if (!kandyOk) return false;
    if (
      !this.state.leases.tryAcquire(kandy, {
        ownerId: 'door_service',
        priority: LOCK_PRIORITY.door,
        onPreempt: () => this.teardownDoorService(agents, callbacks, grid),
      })
    ) {
      return false;
    }

    kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;
    this.state.kandySummonedForOut = true;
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
   * Safely aborts Queen Rani's active outdoor activity (from hard timeout, early manual recall,
   * or sudden rain/snow/nightfall): steps her cleanly off any elevated patio furniture onto the
   * patio floor, clears `belly_roll` pose, and releases patio seat + wildlife locks.
   */
  private abortRaniOutdoorRun(rani: CharacterAgent, callbacks: ActivityCallbacks): void {
    const run = this.state.raniOutdoorRun;
    if (run?.kind === 'patio_snooze' && run.subPhase !== 'to_patio_seat' && run.stepAsideSpot) {
      rani.position = {
        x: run.stepAsideSpot.x,
        y: Math.min(0, run.stepAsideSpot.y),
        z: run.stepAsideSpot.z,
      };
    }
    rani.catAction = 'none';
    this.outdoor.releaseOutdoorCrittersFor('rani', callbacks);
    this.state.raniOutdoorRun = null;
  }

  private computeOutdoorActivityHardTimeout(petId: 'rani' | 'raja' | 'billie' | 'milo'): number {
    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, cfg.characterSpeeds[petId]);
    const maxActivitySec = Math.max(cfg.durations.patioSnoozeSec, cfg.durations.lawnRollSec, 15);
    return Math.max(54, Math.ceil(scaledDuration(maxActivitySec, 3.0) + 28 / speedFactor));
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
    preferredOutdoorActivity?: OutdoorCatActivity,
    preferredSeatId?: OutdoorSeatId
  ): boolean {
    if (this.state.doorPhase !== 'idle') return false;
    // Never fight over the Front Door or intercept Kandy while a Lacey parcel delivery is underway!
    if (this.state.lacyParcelPhase !== 'idle') return false;
    const { rani } = agents;

    // STRICT RULE: Queen Rani NEVER interrupts Kandy mid-toilet OR mid-shower privacy!
    // Queue her door call so Kandy sprints downstairs to open the door right after finishing!
    const kandyInShowerPrivacy =
      this.state.showerAgent?.id === 'kandy' &&
      (this.state.showerPhase === 'entering_tub' ||
        this.state.showerPhase === 'showering' ||
        this.state.showerPhase === 'exiting_tub');
    if (
      (this.state.toiletPhase !== 'idle' && getSimConfig().interruptions.toiletUninterruptible) ||
      kandyInShowerPrivacy
    ) {
      if (!rani.onStairs && !rani.inScriptOverride && !rani.isOutdoors) {
        this.state.pendingRaniDoorOut = {
          door: preferredDoor,
          activity: preferredOutdoorActivity,
          seatId: preferredSeatId,
        };
        recordSimTrace(
          'interrupt',
          kandyInShowerPrivacy
            ? '👑 Rani Door queued behind Kandy Shower privacy lock'
            : '👑 Rani Door queued behind Kandy Toilet lock'
        );
        callbacks.showBubble(
          'rani',
          '👑 Queen Rani',
          '#9d174d',
          kandyInShowerPrivacy
            ? 'Butler!! Hurry up in the shower — Royalty requires the door! 👑'
            : 'Butler!! Hurry up in the loo — Royalty requires the door! 👑',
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

    if (rani.onStairs || rani.inScriptOverride || rani.isOutdoors) {
      return false;
    }

    const backDoorProb = getSimConfig().probabilities.raniBackDoorChance;
    const door: ExteriorDoorKind =
      preferredDoor ??
      (rani.currentRoom === 'kitchen' ? 'back' : Math.random() < backDoorProb ? 'back' : 'front');
    const spec = DOOR_SPECS[door];

    if (rani.getActiveSlot()) rani.vacateActiveSlot(grid, allAgents);

    const raniAlreadyHere = this.isRaniWaitingInsideAtDoor(rani, door);
    if (!raniAlreadyHere) {
      const raniOk = rani.walkToTile(
        grid,
        spec.raniInTile,
        door === 'back'
          ? 'Heading to back door (refusing cat flap!) 👑'
          : 'Heading to front door! 👑',
        allAgents
      );
      if (!raniOk) return false;
    } else {
      rani.stopWalking(true);
      rani.faceToward(spec.thresholdOut);
      rani.statusLabel =
        door === 'back'
          ? 'Waiting at back door for Kandy! 👑'
          : 'Waiting at front door for Kandy! 👑';
    }

    if (
      !this.state.leases.tryAcquire(rani, {
        ownerId: 'door_service',
        priority: LOCK_PRIORITY.door,
        onPreempt: () => this.teardownDoorService(agents, callbacks, grid),
      })
    ) {
      return false;
    }

    this.state.activeDoor = door;
    this.state.raniPreferredOutdoorActivity = preferredOutdoorActivity;
    this.state.raniPreferredOutdoorSeatId = preferredSeatId;
    this.state.raniOutdoorRun = null;
    this.state.kandySummonedForOut = false;
    this.state.kandySummonedForReturn = false;
    this.state.kandyRequestedForReturn = false;
    this.state.raniAnnouncedReturnAtDoor = false;
    this.state.doorHardTimeout = 44;
    this.state.doorReminderTimer = 7.0;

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

    recordSimTrace('routine', `👑 Queen Rani Door Service (${door}) started`);

    // STRICT RULE: Kandy ONLY runs/walks to the door once Queen Rani is ALREADY waiting at the door
    // (unless `raniDoorWaitBeforeKandyRuns` is toggled OFF in SIM Controls!).
    if (raniAlreadyHere || !getSimConfig().interruptions.raniDoorWaitBeforeKandyRuns) {
      this.state.doorPhase = 'summoning';
      this.dispatchKandyToOpenDoorOut(grid, agents, allAgents, callbacks);
    } else {
      this.state.doorPhase = 'rani_approaching_out';
    }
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
    if (this.state.doorPhase !== 'rani_outside' && this.state.doorPhase !== 'rani_waiting_return') {
      return false;
    }
    const { kandy, rani } = agents;

    // STRICT RULE: Never interrupt Kandy while on the toilet or privately inside the shower!
    const kandyInShowerPrivacy =
      this.state.showerAgent?.id === 'kandy' &&
      (this.state.showerPhase === 'entering_tub' ||
        this.state.showerPhase === 'showering' ||
        this.state.showerPhase === 'exiting_tub');
    if (
      (this.state.toiletPhase !== 'idle' && getSimConfig().interruptions.toiletUninterruptible) ||
      kandyInShowerPrivacy
    ) {
      // Preserve explicit return call so Autonomy OFF NEVER strands Rani outdoors after Kandy exits bathroom!
      this.state.kandyRequestedForReturn = true;
      if (this.state.doorPhase === 'rani_outside') {
        this.abortRaniOutdoorRun(rani, callbacks);
        this.state.doorPhase = 'rani_waiting_return';
        this.state.doorReminderTimer = 8.0;
        rani.state = 'walking';
        rani.statusLabel = `Waiting for Kandy at ${DOOR_SPECS[this.state.activeDoor].label}! 👑`;
      }
      callbacks.showBubble(
        'rani',
        '👑 Queen Rani',
        '#9d174d',
        kandyInShowerPrivacy
          ? 'Hurry up in the shower, Kandy — Royalty is STILL waiting outside! 👑'
          : 'Hurry up in the loo, Kandy — Royalty is STILL waiting outside! 👑',
        3.4
      );
      callbacks.playSound?.('meow_rani');
      return false;
    }

    if (kandy.onStairs) return false;

    // If Rani was still wandering outside, bring her to the outside threshold first!
    const spec = DOOR_SPECS[this.state.activeDoor];
    if (this.state.doorPhase === 'rani_outside') {
      this.abortRaniOutdoorRun(rani, callbacks);
      this.state.doorPhase = 'rani_waiting_return';
      this.state.doorReminderTimer = 8.0;
      this.state.raniAnnouncedReturnAtDoor = false;
      rani.state = 'walking';
      rani.statusLabel = `Heading back to ${spec.label}! 👑`;
    }

    const raniAlreadyAtDoor =
      Math.hypot(rani.position.x - spec.thresholdOut.x, rani.position.z - spec.thresholdOut.z) < 0.85;
    // STRICT RULE: Kandy ONLY heads to the door once Rani is actually AT the outside threshold waiting!
    if (!raniAlreadyAtDoor && getSimConfig().interruptions.raniDoorWaitBeforeKandyRuns) {
      this.state.kandyRequestedForReturn = true;
      return true;
    }

    this.preemptKandyCasualForDoor(grid, agents, allAgents, callbacks);
    if (kandy.inScriptOverride && !this.state.kandySummonedForReturn) return false;
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const kandyStartsUpstairs = kandy.floor === 1;
    const ok = kandy.walkToTile(
      grid,
      spec.kandyTile,
      kandyStartsUpstairs
        ? `Running downstairs for Queen Rani! 🏃👑`
        : `Opening ${spec.label} for Queen Rani`,
      allAgents
    );
    if (!ok) return false;
    if (
      !this.state.leases.tryAcquire(kandy, {
        ownerId: 'door_service',
        priority: LOCK_PRIORITY.door,
        onPreempt: () => this.teardownDoorService(agents, callbacks, grid),
      })
    ) {
      return false;
    }

    kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;
    this.state.kandySummonedForReturn = true;
    this.state.kandyRequestedForReturn = false;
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
   * True when a small pet is currently owned by ANY indoor household routine so Cat Flap trips
   * never hijack a pet mid-Tug-of-War, mid-Belly-Roll, mid-Laser, mid-Teddy, mid-Blanket, or mid-Guard!
   */
  private isPetBusyInHouseholdRoutine(petId: CatFlapPetId): boolean {
    const s = this.state;
    if (s.tugPhase !== 'idle' && (petId === 'milo' || s.tugPartnerId === petId)) return true;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === petId || s.bellyHelperId === petId)) return true;
    if (petId === 'milo' && (s.blanketPhase !== 'idle' || s.guardPhase !== 'idle' || s.teddyPhase !== 'idle')) {
      return true;
    }
    if (s.guardPhase !== 'idle' && s.guardThief?.id === petId) return true;
    if (
      petId === 'raja' &&
      (s.laserPhase !== 'idle' || (s.rajaTpPhase !== 'idle' && s.rajaTpPhase !== 'mess_waiting'))
    ) {
      return true;
    }
    if (petId === 'billie' && s.gingerIntruderPhase !== 'idle' && !s.billiePoliceDutyFinished) {
      return true;
    }
    if (petId === 'billie' && s.billieSecurityPhase !== 'idle') {
      return true;
    }
    if (
      (petId === 'milo' && s.raniSwatPhase !== 'idle') ||
      (petId === 'raja' && s.raniSwatRajaActive) ||
      (petId === 'billie' && s.raniSwatBillieActive) ||
      s.isAgentInFeatherWand(petId)
    ) {
      return true;
    }
    if (s.gardenChasePhase !== 'idle' && (petId === 'raja' || petId === 'milo')) return true;
    if (petId !== 'billie' && s.kitchenRefugees.has(petId)) return true;
    return false;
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
    preferredActivity?: OutdoorCatActivity,
    weather: WeatherKind = 'clear',
    timeOfDay: TimeOfDay = 'afternoon',
    preferredSeatId?: OutdoorSeatId
  ): boolean {
    if (pet.id !== 'raja' && pet.id !== 'billie' && pet.id !== 'milo') {
      return false;
    }
    const petId = pet.id as CatFlapPetId;
    const isMilo = petId === 'milo';
    const existing = this.state.catFlapTrips.get(petId);
    if (existing) {
      // If pet is already outside on the grass and user clicks Back Door, call them back in through flap!
      if (existing.phase === 'outside_activity') {
        if (
          existing.outdoorRun?.kind === 'patio_snooze' &&
          existing.outdoorRun.subPhase !== 'to_patio_seat' &&
          existing.outdoorRun.stepAsideSpot
        ) {
          pet.position = {
            x: existing.outdoorRun.stepAsideSpot.x,
            y: Math.min(0, existing.outdoorRun.stepAsideSpot.y),
            z: existing.outdoorRun.stepAsideSpot.z,
          };
        }
        pet.catAction = 'none';
        pet.miloAction = 'none';
        this.outdoor.releaseOutdoorCrittersFor(pet.id, callbacks);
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

    if (weather !== 'clear' || timeOfDay === 'night') {
      return false;
    }

    if (
      pet.onStairs ||
      pet.inScriptOverride ||
      pet.isOutdoors ||
      pet.inFreeformMotion ||
      pet.isJumping ||
      this.isPetBusyInHouseholdRoutine(petId)
    ) {
      return false;
    }

    if (
      !this.state.leases.tryAcquire(pet, {
        ownerId: 'cat_flap',
        priority: LOCK_PRIORITY.door,
        onPreempt: () => this.finishCatFlapTrip(pet, callbacks),
      })
    ) {
      return false;
    }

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
      this.state.leases.release(pet, 'cat_flap');
      return false;
    }

    const speedFactor = Math.max(0.35, getSimConfig().characterSpeeds[petId]);
    this.state.catFlapTrips.set(petId, {
      catId: petId,
      phase: 'to_flap_in',
      preferredActivity,
      preferredSeatId,
      outdoorRun: null,
      timer: 0,
      hardTimeout: Math.max(32, Math.ceil(32 / speedFactor)),
      repathRetries: 0,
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
    if (this.state.gingerIntruderPhase !== 'idle') return false;
    const { ginger, billie } = agents;
    if (!ginger) return false;
    if (
      billie.isOutdoors ||
      billie.onStairs ||
      !this.state.leases.canAcquire(billie, {
        ownerId: 'ginger_raid',
        priority: LOCK_PRIORITY.emergency,
        allowPreempt: true,
      })
    ) {
      return false;
    }

    const catBowls = registry
      .getAll()
      .find((o) => o.def.defId === 'pet_bowls' && o.floor === 0);
    if (!catBowls) return false;

    // Preempt any routine Billie Security Walk or outdoor Raja+Milo chase cleanly before Ginger raid!
    if (this.state.billieSecurityPhase !== 'idle') {
      this.host.teardownBillieSecurityWalk(agents, callbacks, grid);
    }
    if (this.state.gardenChasePhase !== 'idle') {
      this.host.teardownOutdoorRajaMiloChase(agents, callbacks);
    }

    ginger.floor = 0;
    ginger.isOutdoors = true;
    ginger.position = { ...GINGER_SPAWN_POS };
    ginger.yaw = Math.atan2(
      CAT_FLAP_OUTSIDE_POS.x - GINGER_SPAWN_POS.x,
      CAT_FLAP_OUTSIDE_POS.z - GINGER_SPAWN_POS.z
    );
    ginger.stopWalking(false);
    ginger.state = 'walking';
    this.state.leases.tryAcquire(ginger, {
      ownerId: 'ginger_raid',
      priority: LOCK_PRIORITY.emergency,
      allowPreempt: true,
      onPreempt: () => this.teardownGingerIntruder(agents, callbacks),
    });
    ginger.isStartled = false;

    this.state.gingerVisible = true;
    this.state.gingerTimer = 0;
    this.state.billieDetectedFromOutsideKitchen = false;
    this.state.billiePoliceDutyFinished = false;
    this.state.kitchenRefugees.clear();

    // STRICT GUARANTEE: Billie is NEVER in the Kitchen when Ginger enters!
    // If Billie is currently in the Kitchen (e.g. manual Back Door trigger), let Billie casually stroll
    // out into the Living Room first while Ginger peeks from the garden before sneaking in!
    const billieInKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
    if (billieInKitchen) {
      if (
        !this.state.leases.tryAcquire(billie, {
          ownerId: 'ginger_raid',
          priority: LOCK_PRIORITY.emergency,
          allowPreempt: true,
          onPreempt: () => this.teardownGingerIntruder(agents, callbacks),
        })
      ) {
        this.state.gingerVisible = false;
        this.state.leases.release(ginger, 'ginger_raid');
        return false;
      }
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
        this.state.gingerVisible = false;
        this.state.leases.release(billie, 'ginger_raid');
        this.state.leases.release(ginger, 'ginger_raid');
        return false;
      }
      ginger.state = 'idle';
      ginger.statusLabel = 'Waiting for Billie to leave Kitchen... 🐱';
      this.state.gingerIntruderPhase = 'waiting_billie_exit';
      this.state.gingerHardTimeout = 52;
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
    this.state.gingerIntruderPhase = 'approaching_flap';
    this.state.gingerHardTimeout = 48;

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

  // ==================== 1. QUEEN RANI ROYAL DOOR SERVICE (FRONT & BACK DOOR) ====================
  updateDoorService(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    weather: WeatherKind,
    callbacks: ActivityCallbacks,
    timeOfDay: TimeOfDay = 'afternoon',
    registry?: WorldRegistry
  ): void {
    const { kandy, rani } = agents;

    if (this.state.doorPhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('rani') &&
        !this.state.isAgentReservedForManual('kandy') &&
        isRoutineAutoEnabled('raniDoor') &&
        this.state.doorCooldown <= 0 &&
        this.state.lacyParcelPhase === 'idle' &&
        !rani.inScriptOverride &&
        !kandy.inScriptOverride &&
        !rani.onStairs &&
        !kandy.onStairs
      ) {
        this.triggerRaniDoorService(grid, agents, allAgents, callbacks);
      }
      return;
    }

    const door = this.state.activeDoor;
    const spec = DOOR_SPECS[door];
    const kandyTargetWorld = tileToWorld(spec.kandyTile.x, spec.kandyTile.z, 0);

    // NEVER auto-teleport Rani back through a closed door while she is waiting outside for Kandy!
    if (this.state.doorPhase !== 'rani_waiting_return') {
      this.state.doorHardTimeout -= dt;
      if (this.state.doorHardTimeout <= 0) {
        // Only clean-cancel if Rani is still indoors; if outdoors, abort active outdoor run & transition cleanly into waiting for Kandy!
        if (rani.isOutdoors) {
          this.abortRaniOutdoorRun(rani, callbacks);
          rani.state = 'walking';
          rani.statusLabel = `Heading back to ${spec.label}! 👑`;
          this.state.doorPhase = 'rani_waiting_return';
          this.state.doorReminderTimer = 6.0;
        } else {
          this.teardownDoorService(agents, callbacks);
        }
        return;
      }
    }

    if (this.state.doorPhase === 'rani_approaching_out') {
      // Rani walks downstairs / across the room to the door FIRST — Kandy stays completely free until she arrives!
      const raniHere = this.isRaniWaitingInsideAtDoor(rani, door);
      if (!raniHere && rani.path.length === 0 && !rani.onStairs) {
        if (!rani.walkToTile(grid, spec.raniInTile, `Heading to ${spec.label} 👑`, allAgents)) {
          rani.position = { ...spec.insidePos };
        }
      }
      if (raniHere) {
        rani.stopWalking(true);
        rani.faceToward(spec.thresholdOut);
        rani.statusLabel = `Waiting at ${spec.label} for Kandy! 👑`;
        this.state.doorPhase = 'summoning';
        this.state.doorHardTimeout = 36;
        this.state.doorReminderTimer = 7.5;
        this.dispatchKandyToOpenDoorOut(grid, agents, allAgents, callbacks, registry);
      }
      return;
    }

    if (this.state.doorPhase === 'summoning') {
      const raniHere = this.isRaniWaitingInsideAtDoor(rani, door);
      const kandyHere =
        this.state.kandySummonedForOut &&
        kandy.floor === 0 &&
        !kandy.onStairs &&
        Math.hypot(kandy.position.x - kandyTargetWorld.x, kandy.position.z - kandyTargetWorld.z) < 1.05;

      // Re-dispatch Rani if she nudged away before reaching her standoff spot!
      if (!raniHere && rani.path.length === 0 && !rani.onStairs) {
        if (!rani.walkToTile(grid, spec.raniInTile, `Waiting at ${spec.label} 👑`, allAgents)) {
          rani.position = { ...spec.insidePos };
        }
      }

      // Now that Rani IS waiting at the door, summon Kandy as soon as he is free (never interrupting toilet/stairs!)
      if (raniHere && !this.state.kandySummonedForOut) {
        if (!this.dispatchKandyToOpenDoorOut(grid, agents, allAgents, callbacks, registry)) {
          this.state.doorReminderTimer -= dt;
          if (this.state.doorReminderTimer <= 0) {
            this.state.doorReminderTimer = 8.0;
            callbacks.showBubble(
              'rani',
              '👑 Queen Rani',
              '#9d174d',
              `Kandy!! Still waiting here at the ${spec.label}! 👑`,
              3.0
            );
            callbacks.playSound?.('meow_rani');
          }
          // Refresh hard timeout gently while waiting for Kandy to finish stairs, toilet, or shower!
          const inShowerPrivacy =
            this.state.showerAgent?.id === 'kandy' &&
            (this.state.showerPhase === 'entering_tub' ||
              this.state.showerPhase === 'showering' ||
              this.state.showerPhase === 'exiting_tub');
          if (this.state.toiletPhase !== 'idle' || inShowerPrivacy || kandy.onStairs) {
            this.state.doorHardTimeout = Math.max(this.state.doorHardTimeout, 20);
          }
        }
      } else if (this.state.kandySummonedForOut && !kandyHere && kandy.path.length === 0 && !kandy.onStairs) {
        kandy.walkToTile(grid, spec.kandyTile, `Heading to ${spec.label} for Rani`, allAgents);
      }

      // STRICT RULE: Door ONLY opens when BOTH Rani AND Kandy are physically AT the door!
      if (raniHere && kandyHere) {
        this.state.kandySummonedForOut = false;
        rani.stopWalking(true);
        kandy.stopWalking(true);
        kandy.speedMultiplier = 1.0;
        kandy.faceToward(spec.thresholdOut);
        rani.faceToward(spec.thresholdOut);
        callbacks.setDoorOpen(door, true);
        callbacks.playSound?.('door_open');
        this.state.doorPhase = 'opening_out';
        this.state.doorTimer = 0.85;
        this.state.doorHardTimeout = 20;
        kandy.statusLabel = `Opening ${spec.label} for Rani`;
      }
      return;
    }

    if (this.state.doorPhase === 'opening_out') {
      this.state.doorTimer -= dt;
      if (this.state.doorTimer <= 0) {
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
          this.state.doorPhase = 'closing_after_refusal';
          this.state.doorTimer = scaledDuration(getSimConfig().durations.raniRainRefusalSec, 0.4);
          recordSimTrace('rule', `🌧️ Queen Rani refused ${wLabel} at ${spec.label}`);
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
          this.state.doorPhase = 'rani_stepping_out';
          this.state.doorTimer = 0;
        }
      }
      return;
    }

    if (this.state.doorPhase === 'closing_after_refusal') {
      this.state.doorTimer -= dt;
      if (this.state.doorTimer <= 0) {
        callbacks.setDoorOpen(door, false);
        callbacks.playSound?.('door_close');
        this.teardownDoorService(agents, callbacks);
        this.state.doorCooldown = sampleRoutineCooldown('raniDoor', 0.25);
      }
      return;
    }

    if (this.state.doorPhase === 'rani_stepping_out') {
      const done = glideAgentToward(rani, spec.outsideSpot, 1.35, dt);
      if (done) {
        // Kandy closes the door behind Rani & returns to free autonomy while Rani plays on the grass!
        callbacks.setDoorOpen(door, false);
        callbacks.playSound?.('door_close');
        this.state.leases.release(kandy, 'door_service', { stopWalk: false, resetStateToIdle: false });
        kandy.statusLabel = `Let Queen Rani out (${spec.label})`;
        this.state.raniOutdoorRun = this.outdoor.createOutdoorActivityRun(
          rani,
          door,
          this.state.raniPreferredOutdoorActivity,
          callbacks,
          this.state.raniPreferredOutdoorSeatId
        );
        this.state.doorPhase = 'rani_outside';
        this.state.doorTimer = 0;
        this.state.doorHardTimeout = this.computeOutdoorActivityHardTimeout('rani');
      }
      return;
    }

    if (this.state.doorPhase === 'rani_outside') {
      let activityFinished = true;
      if (this.state.raniOutdoorRun) {
        activityFinished = this.outdoor.stepOutdoorActivityRun(
          dt,
          rani,
          this.state.raniOutdoorRun,
          callbacks
        );
      }
      const badWeather = weather !== 'clear' || timeOfDay === 'night';
      if (activityFinished || badWeather) {
        if (badWeather) {
          this.abortRaniOutdoorRun(rani, callbacks);
        } else {
          this.state.raniOutdoorRun = null;
        }
        this.state.doorPhase = 'rani_waiting_return';
        this.state.doorHardTimeout = 42;
        this.state.doorReminderTimer = 8.5;
        this.state.raniAnnouncedReturnAtDoor = false;
        this.state.kandyRequestedForReturn = false;
        rani.state = 'walking';
        rani.statusLabel = badWeather
          ? `Weather turned — hurrying back to ${spec.label}! 👑`
          : `Heading back to ${spec.label}! 👑`;
        // Do NOT summon Kandy yet while Rani is still walking across the lawn — Kandy heads to the door ONLY once Rani reaches the threshold!
      }
      return;
    }

    if (this.state.doorPhase === 'rani_waiting_return') {
      const raniAtDoor = glideOutdoorAroundHouse(rani, spec.thresholdOut, 1.35, dt);
      if (!raniAtDoor) {
        // Rani is still strolling back across the garden toward the door — keep Kandy completely undisturbed!
        return;
      }

      rani.state = 'idle';
      rani.yaw = spec.waitFaceYaw;
      rani.statusLabel = `Waiting for Kandy at ${spec.label}! 👑`;

      if (!this.state.raniAnnouncedReturnAtDoor) {
        this.state.raniAnnouncedReturnAtDoor = true;
        this.state.doorReminderTimer = 8.5;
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
      }

      // Periodic royal meow reminder while waiting outside for Kandy to open the door!
      this.state.doorReminderTimer -= dt;
      if (this.state.doorReminderTimer <= 0) {
        this.state.doorReminderTimer = 9.0;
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

      // NOW that Rani IS physically waiting at the outside threshold, dispatch Kandy (if Autonomy is ON or manually requested!)
      const kandyAtDoor =
        kandy.floor === 0 &&
        !kandy.onStairs &&
        Math.hypot(kandy.position.x - kandyTargetWorld.x, kandy.position.z - kandyTargetWorld.z) < 1.15;

      if (!kandyAtDoor && !kandy.onStairs && this.state.toiletPhase === 'idle') {
        const shouldDispatch = autonomyEnabled || this.state.kandyRequestedForReturn;
        if (shouldDispatch) {
          this.preemptKandyCasualForDoor(grid, agents, allAgents, callbacks, registry);
        }
        if (shouldDispatch && !kandy.inScriptOverride) {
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
          if (
            walked &&
            this.state.leases.tryAcquire(kandy, {
              ownerId: 'door_service',
              priority: LOCK_PRIORITY.door,
              onPreempt: () => this.teardownDoorService(agents, callbacks, grid),
            })
          ) {
            kandy.speedMultiplier = kandyStartsUpstairs ? 1.68 : 1.0;
            this.state.kandySummonedForReturn = true;
            this.state.kandyRequestedForReturn = false;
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
        } else if (this.state.kandySummonedForReturn && kandy.path.length === 0) {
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
      // NEVER hijack Kandy if he is currently owned by another routine (e.g. Coffee, Smoke, Toilet, Scene)!
      const kandyAvailableForDoor =
        this.state.leases.isOwnedBy(kandy, 'door_service') ||
        (!this.state.leases.hasLease(kandy) && !kandy.inScriptOverride);
      if (
        raniAtDoor &&
        kandyAtDoor &&
        kandyAvailableForDoor &&
        this.state.leases.tryAcquire(kandy, {
          ownerId: 'door_service',
          priority: LOCK_PRIORITY.door,
          onPreempt: () => this.teardownDoorService(agents, callbacks, grid),
        })
      ) {
        this.state.kandySummonedForReturn = false;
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
        this.state.doorPhase = 'opening_in';
        this.state.doorTimer = 0.75;
        this.state.doorHardTimeout = 18;
      }
      return;
    }

    if (this.state.doorPhase === 'opening_in') {
      this.state.doorTimer -= dt;
      if (this.state.doorTimer <= 0) {
        rani.state = 'walking';
        this.state.doorPhase = 'rani_stepping_in';
      }
      return;
    }

    if (this.state.doorPhase === 'rani_stepping_in') {
      const inside = glideAgentToward(rani, spec.insidePos, 1.35, dt);
      if (inside) {
        rani.isOutdoors = false;
        rani.floor = 0;
        rani.state = 'idle';
        rani.statusLabel = 'Back in her kingdom 👑';
        this.state.doorPhase = 'closing_after_in';
        this.state.doorTimer = 0.6;
      }
      return;
    }

    if (this.state.doorPhase === 'closing_after_in') {
      this.state.doorTimer -= dt;
      if (this.state.doorTimer <= 0) {
        callbacks.setDoorOpen(door, false);
        callbacks.playSound?.('door_close');
        this.teardownDoorService(agents, callbacks);
        this.state.doorCooldown = sampleRoutineCooldown('raniDoor', 0.25);
      }
    }
  }

  teardownDoorService(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const spec = DOOR_SPECS[this.state.activeDoor];
    const kandyWasOwned = this.isKandyOwnedByDoorService();
    this.outdoor.releaseOutdoorCrittersFor('rani', callbacks);
    agents.rani.catAction = 'none';
    this.state.raniOutdoorRun = null;
    this.state.raniPreferredOutdoorActivity = undefined;
    this.state.raniPreferredOutdoorSeatId = undefined;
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
    const kandyUsingBackDoor =
      this.state.gardenSmokePhase === 'opening_out' ||
      this.state.gardenSmokePhase === 'stepping_out' ||
      this.state.gardenSmokePhase === 'opening_in' ||
      this.state.gardenSmokePhase === 'stepping_in';
    if (this.state.activeDoor === 'front') {
      callbacks.setDoorOpen('front', false);
    } else if (!kandyUsingBackDoor) {
      callbacks.setDoorOpen('back', false);
    }
    if (this.state.doorPhase !== 'idle') {
      if (!this.state.leases.release(agents.rani, 'door_service') && !this.state.leases.hasLease(agents.rani)) {
        agents.rani.releaseScriptSafely();
      }
      const releasedKandy = this.state.leases.release(agents.kandy, 'door_service');
      if (kandyWasOwned || releasedKandy) {
        if (!releasedKandy && !this.state.leases.hasLease(agents.kandy)) {
          agents.kandy.releaseScriptSafely();
        }
        agents.kandy.speedMultiplier = 1.0;
      }
    }
    this.state.doorPhase = 'idle';
    this.state.doorTimer = 0;
    this.state.doorReminderTimer = 0;
    this.state.doorHardTimeout = 0;
    this.state.kandySummonedForOut = false;
    this.state.kandySummonedForReturn = false;
    this.state.kandyRequestedForReturn = false;
    this.state.raniAnnouncedReturnAtDoor = false;
  }

  updateCatFlapTrips(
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
    // Allows up to 2 pets outdoors concurrently so the garden feels lively!
    if (
      autonomyEnabled &&
      isRoutineAutoEnabled('catFlap') &&
      weather === 'clear' &&
      timeOfDay !== 'night' &&
      this.state.catFlapAutoCooldown <= 0 &&
      this.state.catFlapTrips.size < 2 &&
      this.state.gingerIntruderPhase === 'idle'
    ) {
      const candidates: CharacterAgent[] = [agents.raja, agents.billie, agents.milo];
      const eligible = candidates.filter(
        (c) =>
          !this.state.catFlapTrips.has(c.id as CatFlapPetId) &&
          !this.state.isAgentReservedForManual(c.id) &&
          !c.onStairs &&
          !c.inScriptOverride &&
          !c.isOutdoors &&
          !c.inFreeformMotion &&
          !c.isJumping &&
          c.state !== 'napping' &&
          c.floor === 0 &&
          !this.isPetBusyInHouseholdRoutine(c.id as CatFlapPetId)
      );
      if (eligible.length > 0) {
        const chosen = eligible[Math.floor(Math.random() * eligible.length)];
        if (this.triggerCatFlapTrip(chosen, grid, agents, allAgents, callbacks, undefined, weather, timeOfDay)) {
          this.state.catFlapAutoCooldown = sampleRoutineCooldown('catFlap', 0.42);
          recordSimTrace('routine', `🚪 ${chosen.displayName} Cat Flap garden trip`);
        } else {
          this.state.catFlapAutoCooldown = 14;
        }
      } else {
        this.state.catFlapAutoCooldown = 12;
      }
    }

    for (const [catId, trip] of [...this.state.catFlapTrips.entries()]) {
      const cat = agents[catId];
      const icon = catId === 'milo' ? '🎀' : '👼';

      trip.hardTimeout -= dt;
      if (trip.hardTimeout <= 0) {
        this.finishCatFlapTrip(cat, callbacks);
        continue;
      }

      if (trip.phase === 'to_flap_in') {
        // STRICT SAFETY: Never switch `isOutdoors = true` until the pet is physically in the Kitchen
        // right beside the Back Door cat flap — an empty path in another room must repath or abort,
        // NEVER glide straight through furniture and walls at outdoor grass height!
        const distToFlap = Math.hypot(
          cat.position.x - CAT_FLAP_INSIDE_POS.x,
          cat.position.z - CAT_FLAP_INSIDE_POS.z
        );
        const nearFlap =
          cat.floor === 0 &&
          cat.currentRoom === 'kitchen' &&
          !cat.onStairs &&
          !cat.isJumping &&
          distToFlap < 0.95;
        if (nearFlap) {
          if (this.state.isCatFlapBusy(catId)) {
            cat.stopWalking(false);
            cat.state = 'idle';
            continue;
          }
          cat.stopWalking(false);
          cat.isOutdoors = true;
          cat.state = 'walking';
          cat.statusLabel = `Pushing out through cat flap! ${icon}`;
          callbacks.setCatFlapOpen?.(-1);
          callbacks.playSound?.('cat_flap');
          this.state.catFlapCloseTimer = 0.75;
          trip.phase = 'pushing_out';
          trip.hardTimeout = 26;
        } else if (cat.path.length === 0 && !cat.onStairs && !cat.isJumping) {
          const retries = trip.repathRetries ?? 0;
          const approach =
            findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, cat.id, 2) ??
            CAT_FLAP_IN_TILE;
          if (
            retries < 2 &&
            cat.walkToTile(
              grid,
              approach,
              catId === 'milo' ? 'Scampering for the cat flap! 🎀' : 'Heading for the cat flap! 👼',
              allAgents
            )
          ) {
            trip.repathRetries = retries + 1;
          } else {
            // Path genuinely blocked or preempted while still indoors — cancel cleanly without going outdoors!
            this.finishCatFlapTrip(cat, callbacks);
          }
        }
        continue;
      }

      if (trip.phase === 'pushing_out') {
        const out = glideAgentToward(cat, CAT_FLAP_OUTSIDE_POS, 1.45, dt);
        if (out) {
          trip.outdoorRun = this.outdoor.createOutdoorActivityRun(
            cat,
            'back',
            trip.preferredActivity,
            callbacks,
            trip.preferredSeatId
          );
          trip.phase = 'outside_activity';
          trip.hardTimeout = this.computeOutdoorActivityHardTimeout(catId);
        }
        continue;
      }

      if (trip.phase === 'outside_activity') {
        let done = true;
        if (trip.outdoorRun) {
          done = this.outdoor.stepOutdoorActivityRun(dt, cat, trip.outdoorRun, callbacks);
        }
        if (done || weather !== 'clear' || timeOfDay === 'night') {
          if (
            trip.outdoorRun?.kind === 'patio_snooze' &&
            trip.outdoorRun.subPhase !== 'to_patio_seat' &&
            trip.outdoorRun.stepAsideSpot
          ) {
            cat.position = {
              x: trip.outdoorRun.stepAsideSpot.x,
              y: Math.min(0, trip.outdoorRun.stepAsideSpot.y),
              z: trip.outdoorRun.stepAsideSpot.z,
            };
          }
          cat.catAction = 'none';
          cat.miloAction = 'none';
          this.outdoor.releaseOutdoorCrittersFor(cat.id, callbacks);
          trip.outdoorRun = null;
          trip.phase = 'to_flap_out';
          cat.state = 'walking';
          cat.statusLabel = `Trotting back to the cat flap! ${icon}`;
          const speedFactor = Math.max(0.35, getSimConfig().characterSpeeds[catId]);
          trip.hardTimeout = Math.max(28, Math.ceil(28 / speedFactor));
        }
        continue;
      }

      if (trip.phase === 'to_flap_out') {
        const atOuterFlap = glideOutdoorAroundHouse(cat, CAT_FLAP_OUTSIDE_POS, 1.45, dt);
        if (atOuterFlap) {
          if (this.state.isCatFlapBusy(catId)) {
            cat.state = 'idle';
            continue;
          }
          callbacks.setCatFlapOpen?.(1);
          callbacks.playSound?.('cat_flap');
          this.state.catFlapCloseTimer = 0.75;
          trip.phase = 'pushing_in';
          cat.statusLabel = `Pushing back in through cat flap! ${icon}`;
        }
        continue;
      }

      if (trip.phase === 'pushing_in') {
        const backInside = glideAgentToward(cat, CAT_FLAP_INSIDE_POS, 1.45, dt);
        if (backInside) {
          this.finishCatFlapTrip(cat, callbacks);
          cat.statusLabel = `Back in Kitchen via cat flap ${icon}`;
        }
      }
    }
  }

  finishCatFlapTrip(cat: CharacterAgent, callbacks: ActivityCallbacks): void {
    this.outdoor.releaseOutdoorCrittersFor(cat.id, callbacks);
    cat.catAction = 'none';
    cat.miloAction = 'none';
    if (cat.isOutdoors) {
      cat.isOutdoors = false;
      cat.floor = 0;
      cat.position = { ...CAT_FLAP_INSIDE_POS };
      cat.state = 'idle';
    }
    if (!this.state.leases.release(cat, 'cat_flap') && !this.state.leases.hasLease(cat)) {
      cat.releaseScriptSafely();
    }
    callbacks.setCatFlapOpen?.(0);
    this.state.catFlapTrips.delete(cat.id as CatFlapPetId);
  }

  teardownCatFlapTrips(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    for (const catId of [...this.state.catFlapTrips.keys()]) {
      this.finishCatFlapTrip(agents[catId], callbacks);
    }
    this.state.catFlapCloseTimer = 0;
    callbacks.setCatFlapOpen?.(0);
  }

  // ==================== 1c. GINGER INTRUDER CAT, KITCHEN PANIC ESCAPE & BILLIE POLICE-HALO ESCORT ====================
  updateGingerIntruder(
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
    if (this.state.kitchenRefugees.size > 0) {
      this.updateKitchenRefugees(dt, grid, agents, allAgents);
    }

    // Continuously watch for ANY household resident (Kandy, Rani, Raja, Milo) who walks into the Kitchen
    // at ANY point while Ginger is inside or while Officer Billie's Police Alert is active!
    const gingerInsideKitchen =
      this.state.gingerIntruderPhase === 'to_bowls' ||
      this.state.gingerIntruderPhase === 'eating_bowls' ||
      this.state.gingerIntruderPhase === 'billie_sniffing' ||
      this.state.gingerIntruderPhase === 'billie_intercepting' ||
      this.state.gingerIntruderPhase === 'telling_off' ||
      this.state.gingerIntruderPhase === 'escorting_to_flap' ||
      this.state.gingerIntruderPhase === 'exiting_flap';
    const policeAlertOngoing =
      this.state.gingerIntruderPhase === 'billie_sniffing' ||
      this.state.gingerIntruderPhase === 'billie_intercepting' ||
      this.state.gingerIntruderPhase === 'telling_off' ||
      this.state.gingerIntruderPhase === 'escorting_to_flap' ||
      this.state.gingerIntruderPhase === 'exiting_flap';
    // Guarantee Billie's spinning red-and-blue Police Halo stays locked ON throughout the entire alert until Ginger exits!
    if (policeAlertOngoing && !this.state.billiePoliceDutyFinished) {
      billie.isSecurityMode = true;
      this.state.leases.tryAcquire(billie, {
        ownerId: 'ginger_raid',
        priority: LOCK_PRIORITY.emergency,
        allowPreempt: true,
        onPreempt: () => this.teardownGingerIntruder(agents, callbacks),
      });
    }
    if (gingerInsideKitchen) {
      this.evacuateKitchenResidents(grid, registry, agents, allAgents, callbacks, policeAlertOngoing);
    }

    if (this.state.gingerIntruderPhase === 'idle') {
      // STRICT RULE: Autonomously, Ginger ONLY visits when Billie is NOT in the Kitchen!
      const billieInKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
      if (
        autonomyEnabled &&
        isRoutineAutoEnabled('gingerRaid') &&
        timeOfDay !== 'night' &&
        this.state.gingerAutoCooldown <= 0 &&
        !billieInKitchen &&
        !billie.isOutdoors &&
        !billie.onStairs &&
        !billie.inScriptOverride &&
        this.state.catFlapTrips.size === 0
      ) {
        if (this.triggerGingerIntruder(grid, registry, agents, allAgents, callbacks)) {
          this.state.gingerAutoCooldown = sampleRoutineCooldown('gingerRaid', 0.36);
          recordSimTrace('routine', '🚨 Ginger Intruder Raid started');
        } else {
          this.state.gingerAutoCooldown = 16;
        }
      }
      return;
    }

    this.state.gingerHardTimeout -= dt;
    if (this.state.gingerHardTimeout <= 0) {
      this.teardownGingerIntruder(agents, callbacks);
      return;
    }

    if (this.state.gingerIntruderPhase === 'waiting_billie_exit') {
      const stillInKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
      if (!stillInKitchen && !billie.onStairs) {
        this.state.leases.release(billie, 'ginger_raid', { stopWalk: false, resetStateToIdle: false });
        ginger.state = 'walking';
        ginger.statusLabel = 'Sneaking toward the cat flap... 🐱';
        this.state.gingerIntruderPhase = 'approaching_flap';
        this.state.gingerHardTimeout = 48;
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

    if (this.state.gingerIntruderPhase === 'approaching_flap') {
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
        if (
          this.state.leases.tryAcquire(billie, {
            ownerId: 'ginger_raid',
            priority: LOCK_PRIORITY.emergency,
            allowPreempt: true,
            onPreempt: () => this.teardownGingerIntruder(agents, callbacks),
          })
        ) {
          billie.walkToTile(grid, exitTile, 'Strolling into the Living Room', allAgents);
          this.state.gingerIntruderPhase = 'waiting_billie_exit';
        }
        return;
      }

      const atFlap = glideAgentToward(ginger, CAT_FLAP_OUTSIDE_POS, 1.35, dt);
      if (atFlap) {
        callbacks.setCatFlapOpen?.(1);
        callbacks.playSound?.('cat_flap');
        this.state.catFlapCloseTimer = 0.75;
        ginger.statusLabel = 'Sneaking in through the cat flap! 🐱';
        this.state.gingerIntruderPhase = 'entering_flap';
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'entering_flap') {
      const inside = glideAgentToward(ginger, CAT_FLAP_INSIDE_POS, 1.4, dt);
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

        this.state.gingerIntruderPhase = 'to_bowls';
        this.state.gingerHardTimeout = 30;
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'to_bowls') {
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
        this.state.gingerIntruderPhase = 'eating_bowls';
        this.state.gingerTimer = this.state.kitchenRefugees.size > 0 ? 0.5 : 0.85;
        this.state.gingerHardTimeout = 48;
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'eating_bowls') {
      this.state.gingerTimer -= dt;
      if (this.state.gingerTimer <= 0 && !billie.onStairs && !billie.isOutdoors) {
        if (
          !this.state.leases.tryAcquire(billie, {
            ownerId: 'ginger_raid',
            priority: LOCK_PRIORITY.emergency,
            allowPreempt: true,
            onPreempt: () => this.teardownGingerIntruder(agents, callbacks),
          })
        ) {
          return;
        }
        if (billie.getActiveSlot()) billie.vacateActiveSlot(grid, allAgents);
        billie.isSecurityMode = true; // Transforms Billie's halo into blazing fast-spinning Police Red & Blue Halo!
        billie.speedMultiplier = 1.85; // Sprints fast to confront the Ginger Intruder!
        callbacks.setPoliceSiren?.(true); // Continuous Police Siren ON!
        callbacks.playSound?.('security_alert');
        callbacks.playSound?.('meow_billie');

        const inKitchen = billie.floor === 0 && billie.currentRoom === 'kitchen';
        this.state.billieDetectedFromOutsideKitchen = !inKitchen;

        billie.stopWalking(false);
        billie.state = 'talking';
        billie.statusLabel = 'POLICE MODE: Intruder in Kitchen!! 🚨🚓';
        callbacks.showBubble(
          'billie',
          '🚨 Officer Billie',
          '#1d4ed8',
          this.state.kitchenRefugees.size > 0
            ? '🚨 INTRUDER ALERT!! Stand back — Officer Billie rolling in HOT!! 🚓'
            : '🚨 Sniff... sniff... INTRUDER SMELL IN THE KITCHEN!! Police Mode ENGAGED!! 🚓',
          3.2
        );
        this.state.gingerIntruderPhase = 'billie_sniffing';
        this.state.gingerTimer = 0.65;
        this.state.gingerHardTimeout = 50;
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'billie_sniffing') {
      this.state.gingerTimer -= dt;
      if (this.state.gingerTimer <= 0) {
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
        this.state.gingerIntruderPhase = 'billie_intercepting';
        this.state.gingerHardTimeout = 48;
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'billie_intercepting') {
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
        this.state.gingerIntruderPhase = 'telling_off';
        this.state.gingerTimer = 1.75;
        this.state.gingerHardTimeout = 28;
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

    if (this.state.gingerIntruderPhase === 'telling_off') {
      billie.faceToward(ginger.position);
      ginger.faceToward(billie.position);
      this.state.gingerTimer -= dt;
      if (this.state.gingerTimer <= 0) {
        ginger.isStartled = false;
        const flapApproach =
          findNearestUnoccupiedWalkableTile(grid, CAT_FLAP_IN_TILE, allAgents, ginger.id, 2) ??
          CAT_FLAP_IN_TILE;
        ginger.walkToTile(grid, flapApproach, 'Being escorted out the cat flap! 🙀', allAgents);
        // Billie escorts right behind the intruder to the Back Door!
        billie.speedMultiplier = 1.45;
        const escortTile: TileCoord = { floor: 0, x: 6, z: 8 };
        billie.walkToTile(grid, escortTile, 'Escorting ginger intruder out! 🚨🚓', allAgents);
        this.state.gingerIntruderPhase = 'escorting_to_flap';
        this.state.gingerHardTimeout = 24;
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'escorting_to_flap') {
      const gingerAtFlap =
        ginger.floor === 0 &&
        Math.hypot(ginger.position.x - CAT_FLAP_INSIDE_POS.x, ginger.position.z - CAT_FLAP_INSIDE_POS.z) < 0.85;
      if (!gingerAtFlap && ginger.path.length === 0) {
        glideAgentToward(ginger, CAT_FLAP_INSIDE_POS, 1.55, dt);
        return;
      }
      if (gingerAtFlap) {
        ginger.stopWalking(false);
        ginger.isOutdoors = true;
        ginger.state = 'walking';
        ginger.statusLabel = 'Scrambling out the cat flap! 🙀';
        callbacks.setCatFlapOpen?.(-1);
        callbacks.playSound?.('cat_flap');
        this.state.catFlapCloseTimer = 0.75;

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
        this.state.gingerIntruderPhase = 'exiting_flap';
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'exiting_flap') {
      const outside = glideAgentToward(ginger, CAT_FLAP_OUTSIDE_POS, 1.65, dt);
      if (outside) {
        // Ginger is EJECTED out of the house! Immediately revert Billie's Police Halo & stop Siren,
        // release all quivering Kitchen refugees, and have downstairs household members thank/praise Billie!
        this.completeBilliePoliceDuty(agents, callbacks);
        ginger.statusLabel = 'Running away from Officer Billie! 🙀';
        this.state.gingerIntruderPhase = 'fleeing_away';
      }
      return;
    }

    if (this.state.gingerIntruderPhase === 'fleeing_away') {
      const gone = glideAgentToward(ginger, GINGER_FLEE_POS, 2.25, dt);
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
    if (!getSimConfig().interruptions.kitchenEvacuatesOnGingerRaid) return;
    const candidates: IntruderWitnessId[] = ['kandy', 'rani', 'raja', 'milo'];
    for (const id of candidates) {
      if (this.state.kitchenRefugees.has(id)) continue;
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
      if (id === 'kandy' && this.state.coffeePhase !== 'idle') {
        this.host.teardownKandyCoffee(agents, callbacks);
      }
      if (id === 'kandy' && this.state.smokePhase !== 'idle') {
        this.host.teardownSmokeBreak(agents);
      }
      if (id === 'kandy' && this.state.arcadePhase !== 'idle') {
        this.host.teardownArcadeGame(grid, allAgents);
      }
      if (id === 'kandy' && this.state.readingPhase !== 'idle') {
        this.host.pauseReadingForInterruption(callbacks, grid, allAgents);
      }
      if (id === 'kandy' && this.state.mealPhase !== 'idle') {
        this.host.pauseMealForInterruption('counter', callbacks, grid, allAgents);
      }
      if (id === 'kandy' && this.state.sinkWashPhase !== 'idle') {
        this.host.teardownSinkWashUp(callbacks, grid, allAgents);
      }
      if (id === 'kandy' && this.state.phoneScrollPhase !== 'idle') {
        this.host.teardownPhoneScroll(agents);
      }
      if (id === 'kandy' && this.state.vrPhase !== 'idle') {
        this.host.teardownVrGameplay(agents);
      }
      if (this.state.tvWatchPhase !== 'idle' && this.state.tvWatchAgent?.id === id) {
        this.host.teardownTvWatch(grid, allAgents, true);
      }
      if (
        this.state.sofaGamingPhase !== 'idle' &&
        (this.state.sofaGamingPlayer1?.id === id || this.state.sofaGamingPlayer2?.id === id)
      ) {
        this.host.teardownSofaGaming(grid, allAgents, true);
      }
      if (this.state.humanQuirkPhase !== 'idle' && this.state.humanQuirkAgent?.id === id) {
        this.host.teardownHumanQuirk();
      }
      if (this.state.wardrobeChangePhase !== 'idle' && this.state.wardrobeChangeAgent?.id === id) {
        this.host.teardownClothesChange(grid, allAgents);
      }
      if (this.state.bedSheetPhase !== 'idle' && this.state.bedSheetAgent?.id === id) {
        this.host.teardownBedSheetChange(callbacks, grid, allAgents);
      }
      if (this.state.laundryRunPhase !== 'idle' && this.state.laundryRunAgent?.id === id) {
        this.host.teardownLaundryRun(callbacks, grid, allAgents);
      }
      if (this.state.sinkHygienePhase !== 'idle' && this.state.sinkHygieneAgent?.id === id) {
        this.host.teardownSinkHygiene(callbacks, grid, allAgents);
      }
      if (this.state.showerPhase !== 'idle' && this.state.showerAgent?.id === id) {
        this.host.teardownShowerRoutine(callbacks, grid, allAgents);
      }
      if (
        (id === 'rani' && this.state.bedSheetRaniCameoPhase !== 'idle') ||
        (this.state.washerCatCameoPhase !== 'idle' && this.state.washerCatCameoId === id)
      ) {
        this.host.teardownLaundryCameos(agents, grid, allAgents);
      }
      if (this.state.raniSwatPhase !== 'idle') {
        if (id === 'rani' || id === 'milo') {
          this.host.teardownRaniSwatMilo(agents, grid);
        } else if (id === 'kandy' && this.state.raniSwatKandyActive) {
          this.host.releaseRaniSwatRescuer('kandy', agents);
        } else if (id === 'raja' && this.state.raniSwatRajaActive) {
          this.host.releaseRaniSwatRescuer('raja', agents);
        }
      }
      if (id === 'kandy' && this.state.kandyTidyingPropId) {
        this.state.kandyTidyingPropId = null;
        this.state.kandyTidyTimeout = 0;
      }
      if (id === 'kandy' && (this.state.rajaTpPhase === 'kandy_to_mess' || this.state.rajaTpPhase === 'kandy_cleaning')) {
        this.host.pauseTpCleanupKeepMess(agents, callbacks);
      }
      if (
        (id === 'kandy' || id === 'rani') &&
        this.state.doorPhase === 'summoning' &&
        this.state.activeDoor === 'back'
      ) {
        this.teardownDoorService(agents, callbacks, grid);
      }
      if (
        this.state.laserPhase !== 'idle' &&
        (id === 'kandy' || id === 'raja' || (id === 'rani' && this.state.laserPhase === 'rani_tease'))
      ) {
        this.host.teardownRajaLaserFrenzy(agents, callbacks);
      }
      if (this.state.guardPhase !== 'idle' && (id === 'milo' || this.state.guardThief?.id === id)) {
        this.host.teardownMiloGuard(agents, registry, callbacks, grid);
      }
      if (id === 'milo' && this.state.blanketPhase !== 'idle') {
        this.host.teardownBlanketRoutine(agents, registry, callbacks, grid);
      }
      if (
        this.state.teddyPhase !== 'idle' &&
        (id === 'milo' || (id === 'kandy' && this.state.teddyPhase === 'caught_spray'))
      ) {
        this.host.teardownMiloTeddyRoutine(agents, registry, callbacks, grid);
      }
      if (
        this.state.tugPhase !== 'idle' &&
        (id === 'milo' || this.state.tugPartnerId === id)
      ) {
        this.host.teardownMiloTugRope(agents, registry, callbacks, grid);
      }
      if (this.state.isAgentInFeatherWand(id)) {
        this.host.teardownFeatherWand(agents, registry, callbacks, grid);
      }
      if (
        this.state.bellyPhase !== 'idle' &&
        (this.state.bellyPetId === id || this.state.bellyHelperId === id)
      ) {
        this.host.teardownBellyRoll(agents);
      }
      if (id === 'raja' || id === 'milo') {
        const trip = this.state.catFlapTrips.get(id);
        if (trip && trip.phase === 'to_flap_in') {
          this.finishCatFlapTrip(agent, callbacks);
        }
      }
      if (
        !this.state.leases.canAcquire(agent, {
          ownerId: 'ginger_raid',
          priority: LOCK_PRIORITY.emergency,
          allowPreempt: true,
        })
      ) {
        continue;
      }
      if (agent.getActiveSlot()) {
        agent.vacateActiveSlot(grid, allAgents);
      }

      const hideSpot = this.pickKitchenRefugeeHideSpot(grid, registry, allAgents, agent.id);
      if (!hideSpot) continue;

      if (walkedInDuringAlert) {
        if (
          !this.state.leases.tryAcquire(agent, {
            ownerId: 'ginger_raid',
            priority: LOCK_PRIORITY.emergency,
            allowPreempt: true,
          })
        ) {
          continue;
        }
        // Walked into the Kitchen mid-alert -> STOP DEAD in their tracks, act scared & shake briefly, then bolt back!
        agent.stopWalking(true);
        agent.isStartled = true;
        agent.speedMultiplier = 1.0;
        if (agents.ginger) {
          agent.faceToward(agents.ginger.position);
        }
        agent.statusLabel = 'Startled by intruder & police alert! 😱';
        this.state.kitchenRefugees.set(id, {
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
        // Acquire emergency lease BEFORE walkToTile so any lower-priority onPreempt teardown
        // (e.g. teardownDoorService calling releaseScriptSafely -> stopWalking) finishes FIRST!
        if (
          !this.state.leases.tryAcquire(agent, {
            ownerId: 'ginger_raid',
            priority: LOCK_PRIORITY.emergency,
            allowPreempt: true,
          })
        ) {
          continue;
        }
        if (!agent.walkToTile(grid, hideSpot.hideTile, label, allAgents)) {
          this.state.leases.release(agent, 'ginger_raid');
          continue;
        }

        agent.speedMultiplier = 1.65; // Sprint frantically out of the Kitchen!
        this.state.kitchenRefugees.set(id, {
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
      [...this.state.kitchenRefugees.values()].map((r) => `${r.hideTile.x},${r.hideTile.z}`)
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

    const preferSofa = this.state.refugeeHideSpotSeq++ % 2 === 0;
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
    for (const [id, ref] of this.state.kitchenRefugees) {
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
    if (this.state.billiePoliceDutyFinished) return;
    this.state.billiePoliceDutyFinished = true;

    const { billie } = agents;
    // Revert Billie's Police Halo back to normal gold halo, stop Police Siren & resume normal behavior!
    callbacks.setPoliceSiren?.(false);
    billie.isSecurityMode = false;
    billie.speedMultiplier = 1.0;
    if (!this.state.leases.release(billie, 'ginger_raid', { stopWalk: false, resetStateToIdle: false }) && !this.state.leases.hasLease(billie)) {
      billie.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
    }
    billie.statusLabel = 'Intruder ejected — back to normal! 👼';

    // Release every Kitchen refugee from quivering & queue heartfelt praise for Billie!
    const fleeingIds = new Set<IntruderWitnessId>(this.state.kitchenRefugees.keys());
    let delayStep = 0;
    for (const id of fleeingIds) {
      const agent = agents[id];
      agent.isStartled = false;
      agent.speedMultiplier = 1.0;
      if (!this.state.leases.release(agent, 'ginger_raid', { stopWalk: false, resetStateToIdle: false }) && !this.state.leases.hasLease(agent)) {
        agent.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
      agent.faceToward(billie.position);
      agent.statusLabel = 'Relieved — praising Officer Billie! 💙';
      this.state.pendingBilliePraises.push({
        delay: delayStep,
        id,
        wasFleeingKitchen: true,
      });
      delayStep += 0.22;
    }
    this.state.kitchenRefugees.clear();

    // Any OTHER downstairs household members (cats, Milo, or Kandy on Floor 0) thank Billie for his duties!
    const allWitnesses: IntruderWitnessId[] = ['kandy', 'rani', 'raja', 'milo'];
    for (const id of allWitnesses) {
      if (fleeingIds.has(id)) continue;
      const agent = agents[id];
      if (!agent.isOutdoors && !agent.onStairs && agent.floor === 0) {
        this.state.pendingBilliePraises.push({
          delay: delayStep,
          id,
          wasFleeingKitchen: false,
        });
        delayStep += 0.22;
      }
    }
  }

  teardownGingerIntruder(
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
      if (!this.state.leases.release(ginger, 'ginger_raid') && !this.state.leases.hasLease(ginger)) {
        ginger.releaseScriptSafely();
      }
    }
    if (this.state.gingerIntruderPhase !== 'idle' && !this.state.billiePoliceDutyFinished) {
      billie.isSecurityMode = false;
      billie.speedMultiplier = 1.0;
      if (!this.state.leases.release(billie, 'ginger_raid') && !this.state.leases.hasLease(billie)) {
        billie.releaseScriptSafely();
      }
    }
    for (const id of this.state.kitchenRefugees.keys()) {
      const agent = agents[id];
      agent.isStartled = false;
      agent.speedMultiplier = 1.0;
      if (!this.state.leases.release(agent, 'ginger_raid') && !this.state.leases.hasLease(agent)) {
        agent.releaseScriptSafely();
      }
    }
    this.state.kitchenRefugees.clear();
    if (clearPraises) {
      this.state.pendingBilliePraises = [];
    }
    callbacks.setCatFlapOpen?.(0);
    this.state.gingerVisible = false;
    this.state.gingerIntruderPhase = 'idle';
    this.state.billiePoliceDutyFinished = false;
    this.state.gingerTimer = 0;
    this.state.gingerHardTimeout = 0;
  }
}
