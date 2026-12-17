import {
  FLOOR_HEIGHT,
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
  pickRajaTpInnocentLine,
  type RoutineCommentContext,
} from '../../dialogue/routineComments';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import {
  findNearestUnoccupiedWalkableTile,
  getSlotOccupant,
} from '../Occupancy';
import type { TabletopPropManager } from '../TabletopPropManager';
import type { WorldRegistry } from '../WorldRegistry';
import {
  maybeTriggerPetRoutineComment,
  toiletLocalToWorld,
} from './OutdoorNavigationHelper';
import {
  LIVING_ROOM_COFFEE_SEAT_DEFS,
  SEAT_DEF_IDS,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityHost,
  type ActivityState,
  type KandyCoffeeLocation,
  type KandyToiletMode,
} from './types';

/**
 * Manages Kandy's everyday personal routines:
 * - 10-second Smoke Break with lighter & animated rings
 * - 50/50 Toilet Routine (Poo vs Pee -> Wipe/Flush -> Handwash -> Tap Off, uninterrupted by Rani)
 * - Full Coffee Routine (Kettle -> Kitchen Sink Fill -> Brew -> 5s Sip -> Return Mug)
 */
export class KandyRoutinesModule {
  constructor(
    private readonly state: ActivityState,
    private readonly host: ActivityHost
  ) {}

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
    if (this.state.smokePhase !== 'idle' || this.state.gardenSmokePhase !== 'idle') return false;
    const { kandy } = agents;
    if (kandy.isOutdoors || kandy.onStairs || kandy.inScriptOverride) return false;
    if (!props.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes')) return false;

    const coffeeTable = registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table');
    if (!coffeeTable) return false;
    const slots = registry.resolveSlots(coffeeTable, 'human');
    const smokeSlot = slots.find((s) => s.slotId === 'grab_smoke') ?? slots[0];
    if (!smokeSlot) return false;

    if (
      !this.state.leases.tryAcquire(kandy, {
        ownerId: 'kandy_smoke',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownSmokeBreak(agents),
      })
    ) {
      return false;
    }
    if (!kandy.walkToTile(grid, smokeSlot.approachTile, 'Grabbing cigarettes from table', allAgents)) {
      this.state.leases.release(kandy, 'kandy_smoke');
      return false;
    }

    this.state.smokePhase = 'to_cigs';
    this.state.smokeHardTimeout = Math.max(
      28,
      scaledDuration(getSimConfig().durations.smokeSec, 1.5) + 18
    );
    recordSimTrace('routine', '🚬 Kandy Smoke Break started');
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
    if (this.state.toiletPhase !== 'idle') return false;
    const { kandy } = agents;
    if (kandy.onStairs || kandy.isOutdoors) return false;
    const toilet = registry.getAll().find((o) => o.def.defId === 'toilet');
    if (!toilet) return false;
    const looSlot =
      registry.resolveSlots(toilet, 'human').find((s) => s.slotId === 'use_loo') ??
      registry.resolveSlots(toilet, 'human')[0];
    if (!looSlot) return false;

    // If Kandy was already walking upstairs to clean Raja's TP mess, seamlessly upgrade into clean-then-toilet!
    if (this.state.rajaTpPhase === 'kandy_to_mess') {
      this.host.pauseTpCleanupKeepMess(agents, callbacks);
    }
    if (this.state.readingPhase !== 'idle' && this.state.readingAgent === kandy) {
      this.host.pauseReadingForInterruption(callbacks, grid, allAgents);
    }
    if (
      this.state.arcadePhase !== 'idle' &&
      (this.state.arcadePlayer1 === kandy || this.state.arcadePlayer2 === kandy)
    ) {
      this.host.teardownArcadeGame(grid, allAgents);
    }
    if (this.state.mealPhase !== 'idle') {
      this.host.pauseMealForInterruption('nearest', callbacks, grid, allAgents);
    }
    if (this.state.sinkWashPhase !== 'idle') {
      this.host.teardownSinkWashUp(callbacks, grid, allAgents);
    }
    if (this.state.phoneScrollPhase !== 'idle') {
      this.host.teardownPhoneScroll(agents);
    }
    if (this.state.vrPhase !== 'idle') {
      this.host.teardownVrGameplay(agents);
    }
    if (this.state.tvWatchPhase !== 'idle' && this.state.tvWatchAgent === kandy) {
      this.host.teardownTvWatch(grid, allAgents, true);
    }
    if (
      this.state.sofaGamingPhase !== 'idle' &&
      (this.state.sofaGamingPlayer1 === kandy || this.state.sofaGamingPlayer2 === kandy)
    ) {
      this.host.teardownSofaGaming(grid, allAgents, true);
    }
    if (this.state.humanQuirkPhase !== 'idle' && this.state.humanQuirkAgent === kandy) {
      this.host.teardownHumanQuirk();
    }
    if (this.state.wardrobeChangePhase !== 'idle' && this.state.wardrobeChangeAgent === kandy) {
      this.host.teardownClothesChange(grid, allAgents);
    }
    if (this.state.bedSheetPhase !== 'idle' && this.state.bedSheetAgent === kandy) {
      this.host.teardownBedSheetChange(callbacks, grid, allAgents);
    }
    if (this.state.laundryRunPhase !== 'idle' && this.state.laundryRunAgent === kandy) {
      this.host.teardownLaundryRun(callbacks, grid, allAgents);
    }
    if (this.state.showerPhase !== 'idle') {
      // Never barge into the bathroom while someone is showering!
      return false;
    }
    if (this.state.sinkHygienePhase !== 'idle' && this.state.sinkHygieneAgent === kandy) {
      this.host.teardownSinkHygiene(callbacks, grid, allAgents);
    }
    if (this.state.lacyParcelPhase !== 'idle' && this.state.lacyParcelAgent === kandy) {
      this.host.teardownLacyParcel(agents, callbacks, grid, allAgents);
    }
    if (this.state.raniSwatKandyActive) {
      this.host.releaseRaniSwatRescuer('kandy', agents);
    }
    if (this.state.isAgentInFeatherWand('kandy')) {
      this.host.teardownFeatherWand(agents, registry, callbacks, grid);
    }
    if (kandy.inScriptOverride) return false;

    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);
    const approach =
      findNearestUnoccupiedWalkableTile(grid, looSlot.approachTile, allAgents, kandy.id, 2) ??
      looSlot.approachTile;
    if (!kandy.walkToTile(grid, approach, 'Heading upstairs to the bathroom 🚽', allAgents)) {
      return false;
    }
    if (
      !this.state.leases.tryAcquire(kandy, {
        ownerId: 'kandy_toilet',
        priority: LOCK_PRIORITY.toilet,
        onPreempt: () => this.teardownKandyToilet(agents, callbacks, registry, grid),
      })
    ) {
      return false;
    }

    const pooProb = getSimConfig().probabilities.toiletPooChance;
    this.state.toiletMode = mode === 'random' ? (Math.random() < pooProb ? 'poo' : 'pee') : mode;
    this.state.toiletPhase = 'to_toilet';
    this.state.toiletTimer = 0;
    this.state.toiletHardTimeout = 48;
    this.state.toiletCommentDone = false;
    this.state.toiletSinkWaitBubbleShown = false;
    kandy.speedMultiplier = 1.0;
    recordSimTrace('routine', `🚽 Kandy Toilet (${this.state.toiletMode.toUpperCase()}) started`);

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
    if (this.state.coffeePhase !== 'idle') return false;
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
    if (
      !this.state.leases.tryAcquire(kandy, {
        ownerId: 'kandy_coffee',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownKandyCoffee(agents, callbacks),
      })
    ) {
      return false;
    }

    const kitchenProb = getSimConfig().probabilities.coffeeKitchenChance;
    this.state.coffeeLocation =
      preferredLocation ?? (Math.random() < kitchenProb ? 'kitchen' : 'living_room');
    this.state.coffeePhase = 'to_kettle';
    this.state.coffeeTimer = 0;
    const kandySpeedScale = Math.max(0.35, getSimConfig().characterSpeeds.kandy);
    this.state.coffeeHardTimeout = Math.ceil(42 / kandySpeedScale);
    this.state.coffeeMakeCommentDone = false;
    this.state.coffeeDrinkCommentDone = false;
    kandy.speedMultiplier = 1.0;
    recordSimTrace('routine', `☕ Kandy Coffee (${this.state.coffeeLocation}) started`);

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

  updateKandySmokeBreak(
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

    if (this.state.smokePhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('kandy') &&
        isRoutineAutoEnabled('smoke') &&
        this.state.smokeCooldown <= 0 &&
        this.state.mealPhase === 'idle' &&
        this.state.sinkWashPhase === 'idle' &&
        this.state.gardenSmokePhase === 'idle' &&
        !this.state.pausedMeal &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        kandy.floor === 0 &&
        kandy.currentRoom === 'living_room'
      ) {
        if (this.triggerKandySmokeBreak(grid, registry, props, agents, allAgents, callbacks)) {
          this.state.smokeCooldown = sampleRoutineCooldown('smoke', 0.42);
        } else {
          this.state.smokeCooldown = 16;
        }
      }
      return;
    }

    this.state.smokeHardTimeout -= dt;
    if (this.state.smokeHardTimeout <= 0) {
      this.teardownSmokeBreak(agents);
      return;
    }

    if (this.state.smokePhase === 'to_cigs' && kandy.path.length === 0) {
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
      this.state.smokePhase = 'to_seat';
      const kandySpeedScale = Math.max(0.35, getSimConfig().characterSpeeds.kandy);
      this.state.smokeHardTimeout = Math.ceil(20 / kandySpeedScale);
      return;
    }

    if (this.state.smokePhase === 'to_seat') {
      if (kandy.state === 'sitting' && kandy.getActiveSlot()) {
        const smokeDur = scaledDuration(getSimConfig().durations.smokeSec, 1.5);
        kandy.isSmoking = true;
        kandy.statusLabel = `Having a smoke (${Math.ceil(smokeDur)}s)`;
        callbacks.playSound?.('smoke_lighter');
        this.state.smokePhase = 'smoking';
        this.state.smokeTimer = smokeDur;
        this.state.smokeHardTimeout = smokeDur + 10;
      } else if (kandy.path.length === 0 && !kandy.getActiveSlot()) {
        this.teardownSmokeBreak(agents);
      }
      return;
    }

    if (this.state.smokePhase === 'smoking') {
      this.state.smokeTimer -= dt;
      kandy.statusLabel = `Having a smoke (${Math.max(1, Math.ceil(this.state.smokeTimer))}s)`;
      if (this.state.smokeTimer <= 0 || kandy.state !== 'sitting') {
        this.teardownSmokeBreak(agents);
        kandy.statusLabel = 'Relaxing';
      }
    }
  }

  teardownSmokeBreak(agents: ActivityAgents): void {
    agents.kandy.isSmoking = false;
    if (this.state.smokePhase !== 'idle') {
      if (
        !this.state.leases.release(agents.kandy, 'kandy_smoke', {
          stopWalk: false,
          resetStateToIdle: false,
        }) &&
        !this.state.leases.hasLease(agents.kandy)
      ) {
        agents.kandy.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
    }
    this.state.smokePhase = 'idle';
    this.state.smokeTimer = 0;
    this.state.smokeHardTimeout = 0;
  }

  // ==================== 6. KANDY 50/50 TOILET ROUTINE (POO VS PEE -> FLUSH -> WASH HANDS -> TAP OFF!) ====================
  updateKandyToilet(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy } = agents;

    if (this.state.toiletPhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('kandy') &&
        isRoutineAutoEnabled('toilet') &&
        this.state.toiletCooldown <= 0 &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        !kandy.isOutdoors &&
        kandy.state !== 'napping'
      ) {
        if (this.triggerKandyToilet(grid, registry, agents, allAgents, callbacks, 'random')) {
          this.state.toiletCooldown = sampleRoutineCooldown('toilet', 0.4);
        } else {
          this.state.toiletCooldown = 18;
        }
      }
      return;
    }

    this.state.toiletHardTimeout -= dt;
    if (this.state.toiletHardTimeout <= 0) {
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
    const standPos = toiletLocalToWorld(toiletCenter, toilet.rotation, 0.62, 0);
    const faceAwayYaw = Math.PI / 2 + rad;
    const faceBowlYaw = -Math.PI / 2 + rad;

    if (this.state.toiletPhase === 'to_toilet') {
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

      // If Raja left an uncleaned toilet-paper snowstorm in the Bathroom, Kandy cleans it up BEFORE using the loo (when rule enabled)!
      if (
        getSimConfig().interruptions.kandyCleansTpOnBathroomEntry &&
        this.state.rajaTpMessAmount > 0.01 &&
        this.state.rajaTpPhase !== 'idle'
      ) {
        const cleanDur = scaledDuration(getSimConfig().durations.kandyTpCleanSec, 0.6);
        recordSimTrace('rule', '🧻 Kandy auto-cleaning Raja TP mess before using toilet');
        const { raja } = agents;
        if (
          this.state.rajaTpPhase === 'to_roll' ||
          this.state.rajaTpPhase === 'unraveling' ||
          this.state.rajaTpPhase === 'pouncing_pile'
        ) {
          raja.catAction = 'none';
          if (
            !this.state.leases.release(raja, 'raja_tp', { stopWalk: false, resetStateToIdle: false }) &&
            !this.state.leases.hasLease(raja)
          ) {
            raja.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
          }
          raja.statusLabel = 'Caught red-pawed by Kandy! 🧻👼';
        }
        // Hold TP director in mess_waiting while Kandy's toilet routine handles the cleanup seamlessly!
        this.state.rajaTpPhase = 'mess_waiting';
        this.state.rajaTpTimer = 99;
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
        this.state.toiletPhase = 'cleaning_tp_first';
        this.state.toiletTimer = cleanDur;
        this.state.toiletHardTimeout = 42;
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

    if (this.state.toiletPhase === 'cleaning_tp_first') {
      const cleanDenom = Math.max(0.4, scaledDuration(getSimConfig().durations.kandyTpCleanSec, 0.6));
      this.state.toiletTimer -= dt;
      this.state.rajaTpMessAmount = Math.max(0, this.state.toiletTimer / cleanDenom);
      callbacks.setBathroomTPMessVFX?.(this.state.rajaTpMessAmount, false);
      if (this.state.toiletTimer <= 0) {
        callbacks.setBathroomTPMessVFX?.(0, false);
        this.state.rajaTpMessAmount = 0;
        this.state.rajaTpPhase = 'idle';
        this.state.rajaTpTimer = 0;
        this.state.rajaTpHardTimeout = 0;
        this.state.rajaTpCooldown = sampleRoutineCooldown('rajaTp', 0.35);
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

    if (this.state.toiletPhase === 'pulling_down') {
      this.state.toiletTimer -= dt;
      if (this.state.toiletTimer <= 0) {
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
        this.state.toiletPhase = 'sitting_poo';
        this.state.toiletTimer = scaledDuration(getSimConfig().durations.toiletSitSec, 0.4);
      }
      return;
    }

    if (this.state.toiletPhase === 'sitting_poo') {
      this.state.toiletTimer -= dt;
      if (!this.state.toiletCommentDone && this.state.toiletTimer <= 1.55) {
        if (maybeTriggerPetRoutineComment('bathroom', toilet.floor, 'toilet_poo', agents, callbacks)) {
          this.state.toiletCommentDone = true;
        }
      }
      if (this.state.toiletTimer <= 0) {
        kandy.kandyAction = 'toilet_wipe';
        kandy.statusLabel = 'Using toilet paper on the wall 🧻';
        this.state.toiletPhase = 'wiping';
        this.state.toiletTimer = scaledDuration(getSimConfig().durations.toiletWipeSec, 0.4);
      }
      return;
    }

    if (this.state.toiletPhase === 'wiping') {
      this.state.toiletTimer -= dt;
      if (!this.state.toiletCommentDone) {
        if (maybeTriggerPetRoutineComment('bathroom', toilet.floor, 'toilet_poo', agents, callbacks)) {
          this.state.toiletCommentDone = true;
        }
      }
      if (this.state.toiletTimer <= 0) {
        kandy.position = { ...standPos };
        kandy.yaw = faceAwayYaw;
        kandy.state = 'idle';
        kandy.kandyTrousersDown = false;
        kandy.kandyAction = 'pull_trousers_up';
        kandy.statusLabel = 'Pulling trousers back up 👖';
        this.state.toiletPhase = 'pulling_up';
        this.state.toiletTimer = 0.85;
      }
      return;
    }

    if (this.state.toiletPhase === 'pulling_up') {
      this.state.toiletTimer -= dt;
      if (this.state.toiletTimer <= 0) {
        kandy.yaw = faceBowlYaw;
        kandy.kandyAction = 'toilet_flush';
        kandy.statusLabel = 'Flushing the toilet 🌊';
        callbacks.playSound?.('toilet_flush');
        callbacks.triggerToiletFlushVFX?.(toiletCenter, toilet.rotation);
        this.state.toiletPhase = 'flushing';
        this.state.toiletTimer = 1.45;
      }
      return;
    }

    if (this.state.toiletPhase === 'peeing_stand') {
      this.state.toiletTimer -= dt;
      kandy.statusLabel = `Having a pee (${Math.max(1, Math.ceil(this.state.toiletTimer))}s) 🚽`;
      if (!this.state.toiletCommentDone && this.state.toiletTimer <= 2.45) {
        if (maybeTriggerPetRoutineComment('bathroom', toilet.floor, 'toilet_pee', agents, callbacks)) {
          this.state.toiletCommentDone = true;
        }
      }
      if (this.state.toiletTimer <= 0) {
        callbacks.setToiletPeeVFX?.(false);
        kandy.kandyAction = 'toilet_flush';
        kandy.statusLabel = 'Flushing the toilet 🌊';
        callbacks.playSound?.('toilet_flush');
        callbacks.triggerToiletFlushVFX?.(toiletCenter, toilet.rotation);
        this.state.toiletPhase = 'flushing';
        this.state.toiletTimer = 1.45;
      }
      return;
    }

    if (this.state.toiletPhase === 'flushing') {
      this.state.toiletTimer -= dt;
      if (this.state.toiletTimer <= 0) {
        kandy.kandyAction = 'none';

        const sink = registry.getAll().find((o) => o.def.defId === 'bathroom_sink');
        const sinkSlot = sink
          ? registry.resolveSlots(sink, 'human').find((s) => s.slotId === 'wash_hands') ??
            registry.resolveSlots(sink, 'human')[0]
          : undefined;
        if (sink && sinkSlot) {
          const sinkCenter = registry.getWorldCenter(sink);
          const sinkOccupied = this.isBathroomSinkOccupiedByOther(sink.instanceId, sink.floor, sinkCenter, allAgents);
          const targetTile: TileCoord = sinkOccupied
            ? findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 3, z: 4 }, allAgents, kandy.id, 3) ??
              { floor: 1, x: 3, z: 4 }
            : findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, kandy.id, 2) ??
              sinkSlot.approachTile;
          const walkLabel = sinkOccupied
            ? 'Waiting for bathroom sink to clear 🧼'
            : 'Walking to sink to wash hands 🧼';
          if (kandy.walkToTile(grid, targetTile, walkLabel, allAgents)) {
            this.state.toiletPhase = 'to_sink';
            this.state.toiletHardTimeout = 28;
            return;
          }
        }
        this.finishKandyToilet(grid, agents, allAgents, callbacks);
      }
      return;
    }

    if (this.state.toiletPhase === 'to_sink') {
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

      const sinkOccupied =
        getSimConfig().interruptions.kandyWaitsForOccupiedSink &&
        this.isBathroomSinkOccupiedByOther(sink.instanceId, sink.floor, sinkCenter, allAgents);
      if (sinkOccupied) {
        if (!this.state.toiletSinkWaitBubbleShown) {
          recordSimTrace('rule', '🧼 Kandy waiting politely for occupied Bathroom Sink');
        }
        const distToSink = Math.hypot(
          kandy.position.x - sinkSlot.anchorPos.x,
          kandy.position.z - sinkSlot.anchorPos.z
        );
        if (distToSink < 0.72) {
          const waitTile =
            findNearestUnoccupiedWalkableTile(grid, { floor: 1, x: 3, z: 4 }, allAgents, kandy.id, 3) ??
            { floor: 1 as const, x: 3, z: 4 };
          kandy.walkToTile(grid, waitTile, 'Stepping back while sink is occupied 🧼', allAgents);
        } else {
          kandy.state = 'idle';
          kandy.speed = 0;
          kandy.kandyAction = 'none';
          kandy.faceToward(sinkCenter);
          kandy.statusLabel =
            this.state.raniMirrorPhase !== 'idle'
              ? 'Waiting for Queen Rani to get off the sink... 🪞🧼'
              : 'Waiting for bathroom sink to clear... 🧼';
        }
        if (!this.state.toiletSinkWaitBubbleShown) {
          this.state.toiletSinkWaitBubbleShown = true;
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            '#d97706',
            this.state.raniMirrorPhase !== 'idle'
              ? 'Take your time with the mirror, Your Majesty — I’ll wait to wash my hands! 🧼😅'
              : 'Waiting my turn at the bathroom sink! 🧼',
            3.2
          );
        }
        // Keep hard timeout refreshed while politely waiting so Kandy never skips washing hands!
        this.state.toiletHardTimeout = Math.max(this.state.toiletHardTimeout, 24);
        return;
      }

      // Sink is clear! If Kandy stood back waiting, walk up cleanly to the sink first before turning on the tap!
      const distToAnchor = Math.hypot(
        kandy.position.x - sinkSlot.anchorPos.x,
        kandy.position.z - sinkSlot.anchorPos.z
      );
      if (distToAnchor > 0.85) {
        const approach =
          findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, kandy.id, 2) ??
          sinkSlot.approachTile;
        if (kandy.walkToTile(grid, approach, 'Walking to sink to wash hands 🧼', allAgents)) {
          return;
        }
      }

      kandy.position = { ...sinkSlot.anchorPos };
      kandy.yaw = sinkSlot.facingYaw;
      kandy.state = 'idle';
      kandy.kandyAction = 'wash_hands';
      kandy.statusLabel = 'Washing hands at bathroom sink 🫧';
      callbacks.setBathroomTapVFX?.(true, sinkCenter, sink.rotation);
      callbacks.playSound?.('tap_running');
      this.state.toiletPhase = 'washing_hands';
      this.state.toiletTimer = scaledDuration(getSimConfig().durations.toiletWashSec, 0.5);
      return;
    }

    if (this.state.toiletPhase === 'washing_hands') {
      this.state.toiletTimer -= dt;
      if (!this.state.toiletCommentDone) {
        const ctx: RoutineCommentContext = this.state.toiletMode === 'poo' ? 'toilet_poo' : 'toilet_pee';
        if (maybeTriggerPetRoutineComment('bathroom', toilet.floor, ctx, agents, callbacks)) {
          this.state.toiletCommentDone = true;
        }
      }
      if (this.state.toiletTimer <= 0) {
        // Always turn the tap OFF before walking away!
        callbacks.setBathroomTapVFX?.(false);
        kandy.kandyAction = 'none';
        kandy.statusLabel = 'Turning bathroom tap off 🚰';
        this.state.toiletPhase = 'turning_tap_off';
        this.state.toiletTimer = 0.45;
      }
      return;
    }

    if (this.state.toiletPhase === 'turning_tap_off') {
      this.state.toiletTimer -= dt;
      if (this.state.toiletTimer <= 0) {
        this.finishKandyToilet(grid, agents, allAgents, callbacks);
      }
    }
  }

  private isBathroomSinkOccupiedByOther(
    sinkInstanceId: string,
    sinkFloor: number,
    sinkCenter: { x: number; y: number; z: number },
    allAgents: readonly CharacterAgent[]
  ): boolean {
    if (this.state.raniMirrorPhase !== 'idle' || this.state.sinkHygienePhase !== 'idle') return true;
    return allAgents.some((a) => {
      if (a.id === 'kandy') return false;
      if (a.getActiveSlot()?.objectId === sinkInstanceId) return true;
      if (a.getPendingSlot()?.objectId === sinkInstanceId) return true;
      if (a.floor !== sinkFloor || a.isOutdoors || a.onStairs) return false;
      const dist = Math.hypot(a.position.x - sinkCenter.x, a.position.z - sinkCenter.z);
      // Standing literally inside the sink basin footprint OR perched up on top of the vanity deck!
      if (dist < 0.52) return true;
      if (dist < 1.1 && a.position.y > sinkFloor * FLOOR_HEIGHT + 0.35) return true;
      return false;
    });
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
    if (this.state.toiletMode === 'poo') {
      kandy.yaw = faceAwayYaw;
      kandy.state = 'idle';
      kandy.kandyTrousersDown = true;
      kandy.kandyAction = 'pull_trousers_down';
      kandy.statusLabel = 'Pulling trousers down... 🚽';
      this.state.toiletPhase = 'pulling_down';
      this.state.toiletTimer = 0.85;
      this.state.toiletHardTimeout = 34;
    } else {
      kandy.yaw = faceBowlYaw;
      kandy.state = 'idle';
      kandy.kandyTrousersDown = false;
      kandy.kandyAction = 'toilet_pee';
      const peeDur = scaledDuration(getSimConfig().durations.toiletPeeSec, 0.6);
      kandy.statusLabel = `Having a pee (${Math.ceil(peeDur)}s) 🚽`;
      callbacks.setToiletPeeVFX?.(true, toiletCenter, rotationDeg);
      callbacks.playSound?.('pee_stream');
      this.state.toiletPhase = 'peeing_stand';
      this.state.toiletTimer = peeDur;
      this.state.toiletHardTimeout = peeDur + 25;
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
    this.state.toiletCooldown = sampleRoutineCooldown('toilet', 0.4);
    agents.kandy.statusLabel = 'Fresh & squeaky clean';

    // If Queen Rani called while Kandy was on the loo, NOW he sprints downstairs to open her door!
    if (this.state.doorPhase === 'rani_waiting_return' || this.state.doorPhase === 'rani_outside') {
      this.host.summonKandyToLetRaniIn(grid, agents, allAgents, callbacks);
      return;
    }
    if (this.state.pendingRaniDoorOut) {
      const pending = this.state.pendingRaniDoorOut;
      this.state.pendingRaniDoorOut = null;
      this.host.triggerRaniDoorService(
        grid,
        agents,
        allAgents,
        callbacks,
        pending.door,
        pending.activity,
        pending.seatId
      );
    }
  }

  teardownKandyToilet(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    registry?: WorldRegistry,
    grid?: NavGrid
  ): void {
    callbacks.setToiletPeeVFX?.(false);
    if (this.state.toiletPhase !== 'idle') {
      if (this.state.sinkHygienePhase === 'idle') {
        callbacks.setBathroomTapVFX?.(false);
      }
      agents.kandy.kandyTrousersDown = false;
      agents.kandy.kandyAction = 'none';
      // If interrupted while cleaning Raja's TP mess before using the loo, re-arm the cleanup retry timer!
      if (this.state.toiletPhase === 'cleaning_tp_first' && this.state.rajaTpMessAmount > 0.05) {
        this.state.rajaTpPhase = 'mess_waiting';
        this.state.rajaTpTimer = 3.0;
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
      if (!this.state.leases.release(kandy, 'kandy_toilet') && !this.state.leases.hasLease(kandy)) {
        kandy.releaseScriptSafely();
      }
    }
    this.state.toiletPhase = 'idle';
    this.state.toiletTimer = 0;
    this.state.toiletHardTimeout = 0;
    this.state.toiletCommentDone = false;
    this.state.toiletSinkWaitBubbleShown = false;
  }

  // ==================== 7. KANDY FULL COFFEE ROUTINE (KETTLE -> SINK FILL -> BREW -> 5s SIP -> RETURN MUG!) ====================
  updateKandyCoffee(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const { kandy } = agents;

    if (this.state.coffeePhase === 'idle') {
      if (
        autonomyEnabled &&
        !this.state.isAgentReservedForManual('kandy') &&
        isRoutineAutoEnabled('coffee') &&
        this.state.coffeeCooldown <= 0 &&
        this.state.mealPhase === 'idle' &&
        this.state.sinkWashPhase === 'idle' &&
        this.state.gardenSmokePhase === 'idle' &&
        !this.state.pausedMeal &&
        !kandy.onStairs &&
        !kandy.inScriptOverride &&
        !kandy.isOutdoors &&
        kandy.floor === 0 &&
        kandy.state !== 'napping'
      ) {
        if (this.triggerKandyCoffeeRoutine(grid, registry, agents, allAgents, callbacks)) {
          this.state.coffeeCooldown = sampleRoutineCooldown('coffee', 0.42);
        } else {
          this.state.coffeeCooldown = 18;
        }
      }
      return;
    }

    this.state.coffeeHardTimeout -= dt;
    if (this.state.coffeeHardTimeout <= 0) {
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

    if (this.state.coffeePhase === 'to_kettle') {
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
          this.state.coffeePhase = 'to_sink';
          const kandySpeedScale = Math.max(0.35, getSimConfig().characterSpeeds.kandy);
          this.state.coffeeHardTimeout = Math.ceil(24 / kandySpeedScale);
          return;
        }
      }

      // Fallback if sink was removed: boil right at counter
      kandy.carriedItem = 'none';
      callbacks.setCounterKettleVisible?.(true);
      callbacks.playSound?.('brew_kettle');
      this.state.coffeePhase = 'brewing_mug';
      this.state.coffeeTimer = 1.25;
      return;
    }

    if (this.state.coffeePhase === 'to_sink') {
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
      this.state.coffeePhase = 'filling_kettle';
      const fillDur = scaledDuration(getSimConfig().durations.coffeeFillSec, 0.5);
      this.state.coffeeTimer = fillDur;
      this.state.coffeeHardTimeout = Math.max(24, fillDur + 14);
      return;
    }

    if (this.state.coffeePhase === 'filling_kettle') {
      this.state.coffeeTimer -= dt;
      if (!this.state.coffeeMakeCommentDone && this.state.coffeeTimer <= 1.75) {
        if (maybeTriggerPetRoutineComment('kitchen', 0, 'coffee_make', agents, callbacks)) {
          this.state.coffeeMakeCommentDone = true;
        }
      }
      if (this.state.coffeeTimer <= 0) {
        // Turn kitchen tap OFF and carry full kettle back to counter!
        callbacks.setKitchenTapVFX?.(false);
        kandy.kandyAction = 'none';
        const approach =
          findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
          brewSlot.approachTile;
        if (kandy.walkToTile(grid, approach, 'Carrying full kettle back to counter 🫖', allAgents)) {
          this.state.coffeePhase = 'returning_kettle';
          this.state.coffeeHardTimeout = 20;
        } else {
          this.teardownKandyCoffee(agents, callbacks);
        }
      }
      return;
    }

    if (this.state.coffeePhase === 'returning_kettle') {
      if (kandy.onStairs || kandy.path.length > 0) return;

      kandy.position = { ...brewSlot.anchorPos };
      kandy.yaw = brewSlot.facingYaw;
      kandy.state = 'idle';
      kandy.carriedItem = 'none';
      callbacks.setCounterKettleVisible?.(true);
      callbacks.playSound?.('brew_kettle');
      kandy.statusLabel = 'Boiling kettle & making coffee ☕';
      this.state.coffeePhase = 'brewing_mug';
      this.state.coffeeTimer = 1.25;
      return;
    }

    if (this.state.coffeePhase === 'brewing_mug') {
      this.state.coffeeTimer -= dt;
      if (!this.state.coffeeMakeCommentDone) {
        if (maybeTriggerPetRoutineComment('kitchen', 0, 'coffee_make', agents, callbacks)) {
          this.state.coffeeMakeCommentDone = true;
        }
      }
      if (this.state.coffeeTimer <= 0) {
        // Pick up freshly poured steaming coffee mug!
        kandy.carriedItem = 'coffee_mug';
        callbacks.playSound?.('item_pickup');

        if (this.state.coffeeLocation === 'living_room') {
          const seatSlots = registry
            .getAll()
            .filter((o) => LIVING_ROOM_COFFEE_SEAT_DEFS.has(o.def.defId))
            .flatMap((o) => registry.resolveSlots(o, 'human'))
            .filter((s) => s.posture === 'sit' && !getSlotOccupant(s, allAgents, kandy.id, true));

          if (seatSlots.length > 0) {
            const chosen = seatSlots[Math.floor(Math.random() * seatSlots.length)];
            if (kandy.goToSlot(grid, chosen, allAgents)) {
              kandy.statusLabel = `Taking coffee to ${chosen.objectName} ☕`;
              this.state.coffeePhase = 'to_seat';
              this.state.coffeeHardTimeout = 22;
              return;
            }
          }
          // All seats busy -> seamlessly enjoy the 5s coffee break standing in the Kitchen!
          this.state.coffeeLocation = 'kitchen';
        }

        // Standing Kitchen coffee break facing cleanly into the room/camera!
        const sipDur = scaledDuration(getSimConfig().durations.coffeeSipSec, 1.0);
        kandy.yaw = 0.25;
        kandy.state = 'idle';
        kandy.kandyAction = 'drink_coffee';
        kandy.statusLabel = `Having a coffee break in kitchen (${Math.ceil(sipDur)}s) ☕`;
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Ahh, nothing beats a fresh hot coffee! ☕',
          2.8
        );
        this.state.coffeePhase = 'drinking';
        this.state.coffeeTimer = sipDur;
        this.state.coffeeHardTimeout = sipDur + 14;
      }
      return;
    }

    if (this.state.coffeePhase === 'to_seat') {
      const sipDur = scaledDuration(getSimConfig().durations.coffeeSipSec, 1.0);
      if (kandy.state === 'sitting' && kandy.getActiveSlot()) {
        kandy.carriedItem = 'coffee_mug';
        kandy.kandyAction = 'drink_coffee';
        kandy.statusLabel = `Sipping coffee on ${kandy.getActiveSlot()!.objectName} (${Math.ceil(sipDur)}s) ☕`;
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Feet up with a hot coffee — pure bliss! ☕',
          2.8
        );
        this.state.coffeePhase = 'drinking';
        this.state.coffeeTimer = sipDur;
        this.state.coffeeHardTimeout = sipDur + 14;
      } else if (kandy.path.length === 0 && !kandy.getActiveSlot()) {
        // Seat became occupied en route -> take standing coffee break instead!
        kandy.carriedItem = 'coffee_mug';
        kandy.kandyAction = 'drink_coffee';
        kandy.statusLabel = `Enjoying a coffee break (${Math.ceil(sipDur)}s) ☕`;
        this.state.coffeePhase = 'drinking';
        this.state.coffeeTimer = sipDur;
        this.state.coffeeHardTimeout = sipDur + 14;
      }
      return;
    }

    if (this.state.coffeePhase === 'drinking') {
      this.state.coffeeTimer -= dt;
      kandy.carriedItem = 'coffee_mug';
      kandy.kandyAction = 'drink_coffee';
      kandy.statusLabel = `Drinking coffee (${Math.max(1, Math.ceil(this.state.coffeeTimer))}s) ☕`;

      if (!this.state.coffeeDrinkCommentDone && this.state.coffeeTimer <= 4.35) {
        if (maybeTriggerPetRoutineComment(kandy.currentRoom, 0, 'coffee_drink', agents, callbacks)) {
          this.state.coffeeDrinkCommentDone = true;
        }
      }

      if (this.state.coffeeTimer <= 0) {
        kandy.kandyAction = 'none';
        if (kandy.getActiveSlot()) {
          kandy.vacateActiveSlot(grid, allAgents);
        }

        const approach =
          findNearestUnoccupiedWalkableTile(grid, brewSlot.approachTile, allAgents, kandy.id, 2) ??
          brewSlot.approachTile;
        if (kandy.walkToTile(grid, approach, 'Putting coffee mug down on kitchen counter ☕', allAgents)) {
          this.state.coffeePhase = 'returning_mug';
          this.state.coffeeHardTimeout = 22;
        } else {
          this.teardownKandyCoffee(agents, callbacks);
        }
      }
      return;
    }

    if (this.state.coffeePhase === 'returning_mug') {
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
      this.state.coffeeCooldown = sampleRoutineCooldown('coffee', 0.42);
    }
  }

  teardownKandyCoffee(agents: ActivityAgents, callbacks: ActivityCallbacks): void {
    callbacks.setKitchenTapVFX?.(false);
    callbacks.setCounterKettleVisible?.(true);
    agents.kandy.kandyAction = 'none';
    if (agents.kandy.carriedItem === 'kettle' || agents.kandy.carriedItem === 'coffee_mug') {
      agents.kandy.carriedItem = 'none';
    }
    if (this.state.coffeePhase !== 'idle') {
      if (
        !this.state.leases.release(agents.kandy, 'kandy_coffee', {
          stopWalk: false,
          resetStateToIdle: false,
        }) &&
        !this.state.leases.hasLease(agents.kandy)
      ) {
        agents.kandy.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
      }
    }
    this.state.coffeePhase = 'idle';
    this.state.coffeeTimer = 0;
    this.state.coffeeHardTimeout = 0;
    this.state.coffeeMakeCommentDone = false;
    this.state.coffeeDrinkCommentDone = false;
  }
}
