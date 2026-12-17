import {
  getHumanOutfitSpec,
  pickContextualWardrobeOutfit,
  type HumanOutfitId,
} from '../../config/outfits';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import {
  BED_SHEET_PALETTES,
  pickNextBedSheetPalette,
  type BedSheetPaletteId,
} from '../../render/models/bedroomSuite';
import type { WasherVisualState } from '../../render/models/fittedKitchen';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import { findNearestUnoccupiedWalkableTile, getSlotOccupant } from '../Occupancy';
import { simRandom } from '../rng';
import type { WorldRegistry } from '../WorldRegistry';
import type {
  ActivityAgents,
  ActivityCallbacks,
  ActivityState,
  DirtyLaundryItem,
} from './types';

const WARDROBE_CHANGE_LEASE = 'wardrobe_clothes_change';
const BED_SHEET_LEASE = 'bed_sheet_change';
const LAUNDRY_RUN_LEASE = 'washing_machine_run';
const RANI_SHEET_CAMEO_LEASE = 'rani_fresh_sheets_cameo';
const CAT_WASHER_CAMEO_LEASE = 'cat_washer_hypnosis_cameo';

function getSpeakerMeta(agent: CharacterAgent): { label: string; color: string } {
  if (agent.id === 'kandy') return { label: '👓 Kandy', color: '#d97706' };
  return { label: `🧑 ${agent.displayName}`, color: '#38bdf8' };
}

/**
 * Modular V2.61 + V2.62 Director handling:
 * - Bigger Wardrobe Clothes-Changing Behaviour (browse wardrobe -> brisk Sims 360° spin-change
 *   with sparkle puff VFX -> carry worn clothes bundle -> toss neatly into Bedroom 1 Washing Basket!)
 * - Bedroom 1 Change Bed Sheets Behaviour (strip old sheets -> Bedroom 1 Washing Basket ->
 *   fresh linens from Wardrobe -> make bed cycling 5 crisp UK palettes + Queen Rani inspection cameo!)
 * - Full Kitchen Washing Machine Laundry Loop (scoop Bedroom 1 Washing Basket -> load front-loader
 *   Kitchen Washing Machine -> async spinning drum & suds with Raja/Billie hypnosis cameo ->
 *   decant clean folded stack -> put neatly away in Bedroom 1 Oak & White Dresser!)
 * Works for Kandy AND any future `species === 'human'` visitor!
 */
export class WardrobeAndLaundryModule {
  constructor(private readonly state: ActivityState) {}

  private isAgentBusyElsewhere(
    agent: CharacterAgent,
    agents: ActivityAgents,
    ignoreHumanQuirk = false
  ): boolean {
    const s = this.state;
    if (
      agent.isOutdoors ||
      agent.onStairs ||
      (!ignoreHumanQuirk && agent.inScriptOverride) ||
      agent.inFreeformMotion ||
      agent.isJumping ||
      agent.isSmoking ||
      agent.carriedItem !== 'none'
    ) {
      return true;
    }
    if (
      s.leases.hasLease(agent) &&
      !(ignoreHumanQuirk && s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === agent)
    ) {
      return true;
    }
    if (agent === agents.kandy) {
      if (s.toiletPhase !== 'idle') return true;
      if (s.sinkHygienePhase !== 'idle' && s.sinkHygieneAgent === agent) return true;
      if (s.showerPhase !== 'idle' && s.showerAgent === agent) return true;
      if (s.doorPhase !== 'idle' && (s.kandySummonedForOut || s.kandySummonedForReturn)) return true;
      if (s.smokePhase !== 'idle' || s.gardenSmokePhase !== 'idle' || s.coffeePhase !== 'idle') return true;
      if (s.mealPhase !== 'idle' || s.sinkWashPhase !== 'idle') return true;
      if (s.laserPhase !== 'idle') return true;
      if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return true;
      if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === agent || s.arcadePlayer2 === agent)) return true;
      if (s.readingPhase !== 'idle' && s.readingAgent === agent) return true;
      if (s.tvWatchPhase !== 'idle' && s.tvWatchAgent === agent) return true;
      if (
        s.sofaGamingPhase !== 'idle' &&
        (s.sofaGamingPlayer1 === agent || s.sofaGamingPlayer2 === agent)
      ) {
        return true;
      }
      if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return true;
      if (s.isAgentInFeatherWand('kandy') || s.raniSwatKandyActive) return true;
      if (s.guardPhase !== 'idle' && s.guardThief?.id === 'kandy') return true;
    }
    if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === agent) return true;
    if (s.bedSheetPhase !== 'idle' && s.bedSheetAgent === agent) return true;
    if (s.laundryRunPhase !== 'idle' && s.laundryRunAgent === agent) return true;
    return false;
  }

  private yieldActiveHumanQuirkIfNeeded(person: CharacterAgent): void {
    const s = this.state;
    if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person) {
      person.kandyAction = 'none';
      s.leases.release(person, 'human_micro_quirk', { stopWalk: false, resetStateToIdle: false });
      person.inScriptOverride = false;
      s.humanQuirkPhase = 'idle';
      s.humanQuirkKind = null;
      s.humanQuirkAgent = null;
      s.humanQuirkTimer = 0;
    }
  }

  private findByDefId(registry: WorldRegistry, defId: string) {
    return registry.getAll().find((o) => o.def.defId === defId) ?? null;
  }

  private findWardrobe(registry: WorldRegistry) {
    return (
      this.findByDefId(registry, 'white_closed_wardrobe') ??
      this.findByDefId(registry, 'white_open_wardrobe') ??
      this.findByDefId(registry, 'wardrobe')
    );
  }

  private findWashingBasket(registry: WorldRegistry) {
    return this.findByDefId(registry, 'washing_basket');
  }

  private findDoubleBed(registry: WorldRegistry) {
    return this.findByDefId(registry, 'double_bed');
  }

  private findKitchenWasher(registry: WorldRegistry) {
    return this.findByDefId(registry, 'kitchen_sink_washer_run');
  }

  private findBedroomDresser(registry: WorldRegistry) {
    return this.findByDefId(registry, 'oak_white_dresser');
  }

  getWasherVisualState(): WasherVisualState {
    const s = this.state;
    return {
      phase: s.washerCyclePhase,
      doorOpen: s.washerDoorOpen,
      drumAngle: s.washerDrumAngle,
      hasClothes: s.washerHasClothes,
    };
  }

  private emitWasherVisual(callbacks?: ActivityCallbacks): void {
    callbacks?.setWashingMachineVisual?.(this.getWasherVisualState());
  }

  /**
   * Starts the Bigger Wardrobe Clothes-Changing routine:
   * Walk to Bedroom 1 Wardrobe -> Browse -> Brisk Sims 360° Spin-Change + Sparkle Puff ->
   * Carry worn clothes bundle -> Toss neatly into Bedroom 1 Washing Basket!
   */
  triggerClothesChange(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    targetOutfit?: HumanOutfitId,
    actor?: CharacterAgent,
    timeOfDay: TimeOfDay = 'afternoon'
  ): boolean {
    const s = this.state;
    const person = actor ?? agents.kandy;
    if (person.species !== 'human') return false;
    if (s.wardrobeChangePhase !== 'idle') return false;
    const activeQuirkForPerson =
      s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person;
    if (this.isAgentBusyElsewhere(person, agents, activeQuirkForPerson)) return false;

    const wardrobe = this.findWardrobe(registry);
    if (!wardrobe) return false;
    const slots = registry.resolveSlots(wardrobe, 'human');
    const slot = slots[0];
    if (!slot) return false;

    this.yieldActiveHumanQuirkIfNeeded(person);

    const chosenOutfit =
      targetOutfit ?? pickContextualWardrobeOutfit(person.outfit, timeOfDay);
    const chosenSpec = getHumanOutfitSpec(chosenOutfit);

    if (
      !s.leases.tryAcquire(person, {
        ownerId: WARDROBE_CHANGE_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownClothesChange(grid, allAgents),
      })
    ) {
      return false;
    }

    if (person.getActiveSlot()) {
      person.vacateActiveSlot(grid, allAgents);
    }
    const approach =
      findNearestUnoccupiedWalkableTile(grid, slot.approachTile, allAgents, person.id, 2) ??
      slot.approachTile;
    const walkOk = person.walkToTile(
      grid,
      approach,
      `Heading to Wardrobe (${chosenSpec.shortLabel}) ${chosenSpec.emoji}`,
      allAgents
    );
    if (!walkOk) {
      s.leases.release(person, WARDROBE_CHANGE_LEASE);
      return false;
    }

    s.wardrobeChangePhase = 'to_wardrobe';
    s.wardrobeChangeAgent = person;
    s.wardrobeChangePreviousOutfit = person.outfit;
    s.wardrobeChangeTargetOutfit = chosenOutfit;
    s.wardrobeChangeSwapped = false;
    s.wardrobeChangeTimer = 0;
    s.wardrobeChangeHardTimeout = 42;
    person.inScriptOverride = true;

    const meta = getSpeakerMeta(person);
    callbacks.showBubble(
      person.id,
      meta.label,
      meta.color,
      `Fancy changing into my ${chosenSpec.shortLabel}! ${chosenSpec.emoji}`,
      3.4
    );
    recordSimTrace('routine', `👕 ${person.id} started wardrobe clothes change -> ${chosenOutfit}`);
    return true;
  }

  /**
   * Starts the V2.62 Change Bed Sheets routine:
   * Walk to Bedroom 1 Double Bed -> Strip old sheets (revealing bare mattress) ->
   * Toss old sheets in Washing Basket -> Collect crisp fresh linens from Wardrobe ->
   * Billow & make Double Bed in new UK palette + trigger Queen Rani fresh-sheet inspection cameo!
   */
  triggerChangeBedSheets(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    targetPalette?: BedSheetPaletteId,
    actor?: CharacterAgent
  ): boolean {
    const s = this.state;
    const person = actor ?? agents.kandy;
    if (person.species !== 'human') return false;
    if (s.bedSheetPhase !== 'idle') return false;
    const activeQuirkForPerson =
      s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person;
    if (this.isAgentBusyElsewhere(person, agents, activeQuirkForPerson)) return false;

    const bed = this.findDoubleBed(registry);
    if (!bed) return false;
    const bedSlot = registry.resolveSlots(bed, 'human')[0];
    if (!bedSlot) return false;

    // Don't strip the bed underneath ANY cat or human occupying or walking to it!
    const allBedSlots = registry.resolveSlots(bed);
    if (allBedSlots.some((slot) => getSlotOccupant(slot, allAgents, person.id, true))) {
      return false;
    }

    this.yieldActiveHumanQuirkIfNeeded(person);

    const nextPalette = targetPalette ?? pickNextBedSheetPalette(s.bedSheetCurrentPalette);
    const nextSpec = BED_SHEET_PALETTES[nextPalette];

    if (
      !s.leases.tryAcquire(person, {
        ownerId: BED_SHEET_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownBedSheetChange(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    if (person.getActiveSlot()) {
      person.vacateActiveSlot(grid, allAgents);
    }
    const approach =
      findNearestUnoccupiedWalkableTile(grid, bedSlot.approachTile, allAgents, person.id, 2) ??
      bedSlot.approachTile;
    const walkOk = person.walkToTile(
      grid,
      approach,
      `Heading up to change bed sheets (${nextSpec.label}) 🛏️`,
      allAgents
    );
    if (!walkOk) {
      s.leases.release(person, BED_SHEET_LEASE);
      return false;
    }

    s.bedSheetPhase = 'to_bed_strip';
    s.bedSheetAgent = person;
    s.bedSheetTargetPalette = nextPalette;
    s.bedSheetTimer = 0;
    s.bedSheetHardTimeout = 64;
    person.inScriptOverride = true;

    const meta = getSpeakerMeta(person);
    callbacks.showBubble(
      person.id,
      meta.label,
      meta.color,
      `Fresh bedding day! Let’s put the ${nextSpec.label} sheets on! ${nextSpec.emoji}🛏️`,
      3.8
    );
    recordSimTrace('routine', `🛏️ ${person.id} started changing bed sheets -> ${nextPalette}`);
    return true;
  }

  /**
   * Starts the V2.62 Full Washing Machine Laundry Loop:
   * - If washer is `'done'`: dispatches Kandy straight to Kitchen Washing Machine to decant warm
   *   folded clothes & bed linens and put them neatly away in Bedroom 1 Oak & White Dresser!
   * - If washer is `'idle'`: dispatches Kandy to Bedroom 1 Washing Basket to scoop dirty clothes
   *   & bed sheets -> Kitchen Washing Machine (`run_washer` slot) -> load & start async wash/spin cycle!
   */
  triggerWashingMachineRun(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    actor?: CharacterAgent,
    allowEmptyManual = true
  ): boolean {
    const s = this.state;
    const person = actor ?? agents.kandy;
    if (person.species !== 'human') return false;
    if (s.laundryRunPhase !== 'idle') return false;
    // Cannot start a new load while the machine is actively mid-wash or spinning!
    if (s.washerCyclePhase === 'washing' || s.washerCyclePhase === 'spin') return false;

    const washer = this.findKitchenWasher(registry);
    if (!washer) return false;
    const washerSlot = registry
      .resolveSlots(washer, 'human')
      .find((sl) => sl.slotId === 'run_washer');
    if (!washerSlot) return false;

    const activeQuirkForPerson =
      s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === person;
    if (this.isAgentBusyElsewhere(person, agents, activeQuirkForPerson)) return false;

    // Stage B: Washer already finished its cycle -> go decant clean laundry & put in Dresser!
    if (s.washerCyclePhase === 'done') {
      this.yieldActiveHumanQuirkIfNeeded(person);
      if (
        !s.leases.tryAcquire(person, {
          ownerId: LAUNDRY_RUN_LEASE,
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.teardownLaundryRun(callbacks, grid, allAgents),
        })
      ) {
        return false;
      }
      if (person.getActiveSlot()) {
        person.vacateActiveSlot(grid, allAgents);
      }
      const wApproach =
        findNearestUnoccupiedWalkableTile(grid, washerSlot.approachTile, allAgents, person.id, 2) ??
        washerSlot.approachTile;
      if (!person.walkToTile(grid, wApproach, 'Heading to decant clean washing! 🫧🧺', allAgents)) {
        s.leases.release(person, LAUNDRY_RUN_LEASE);
        return false;
      }
      s.laundryRunPhase = 'to_washer_unload';
      s.laundryRunAgent = person;
      s.laundryRunTimer = 0;
      s.laundryRunHardTimeout = 54;
      person.inScriptOverride = true;
      const meta = getSpeakerMeta(person);
      callbacks.showBubble(
        person.id,
        meta.label,
        meta.color,
        'Time to grab the clean washing out and pop it in the bedroom drawers! 🧺✨',
        3.6
      );
      recordSimTrace('routine', `🫧 ${person.id} started decanting finished washing machine`);
      return true;
    }

    // Stage A: Washer is idle -> collect dirty clothes from Bedroom 1 Washing Basket & load washer!
    if (!allowEmptyManual && s.dirtyHamperItems.length === 0) {
      return false;
    }
    const basket = this.findWashingBasket(registry);
    const basketSlot = basket ? registry.resolveSlots(basket, 'human')[0] : null;

    this.yieldActiveHumanQuirkIfNeeded(person);
    if (
      !s.leases.tryAcquire(person, {
        ownerId: LAUNDRY_RUN_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownLaundryRun(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }
    if (person.getActiveSlot()) {
      person.vacateActiveSlot(grid, allAgents);
    }

    if (basket && basketSlot) {
      const bApproach =
        findNearestUnoccupiedWalkableTile(grid, basketSlot.approachTile, allAgents, person.id, 2) ??
        basketSlot.approachTile;
      if (!person.walkToTile(grid, bApproach, 'Collecting laundry from Washing Basket 🧺', allAgents)) {
        s.leases.release(person, LAUNDRY_RUN_LEASE);
        return false;
      }
      s.laundryRunPhase = 'to_hamper_scoop';
      s.laundryRunScoopedItems = [];
    } else {
      // Fallback if user deleted Bedroom 1 Washing Basket in Build Mode: carry a quick load right to the washer!
      const wApproach =
        findNearestUnoccupiedWalkableTile(grid, washerSlot.approachTile, allAgents, person.id, 2) ??
        washerSlot.approachTile;
      if (!person.walkToTile(grid, wApproach, 'Heading to Washing Machine 🫧', allAgents)) {
        s.leases.release(person, LAUNDRY_RUN_LEASE);
        return false;
      }
      s.laundryRunPhase = 'to_washer_load';
      s.laundryRunScoopedItems = s.dirtyHamperItems.length > 0 ? [...s.dirtyHamperItems] : ['worn_outfit'];
      s.dirtyHamperItems = [];
      callbacks.setWashingBasketFill?.(0);
      person.carriedItem = 'laundry_bundle';
    }

    s.laundryRunAgent = person;
    s.laundryRunTimer = 0;
    s.laundryRunHardTimeout = 58;
    person.inScriptOverride = true;

    const meta = getSpeakerMeta(person);
    callbacks.showBubble(
      person.id,
      meta.label,
      meta.color,
      'Laundry basket’s ready — let’s get a wash load spinning! 🧺🫧',
      3.5
    );
    recordSimTrace('routine', `🧺 ${person.id} started washing machine laundry run`);
    return true;
  }

  /** Empties the Bedroom 1 Washing Basket dirty laundry stack (used by Washer & Test Harness Reset All). */
  clearDirtyHamper(callbacks?: ActivityCallbacks): void {
    this.state.dirtyHamperItems = [];
    callbacks?.setWashingBasketFill?.(0);
  }

  /** Resets Kitchen Washing Machine cycle & Bedroom 1 Bed Sheets back to clean defaults (Reset Layout / Harness). */
  resetWasherAndBedVisuals(callbacks?: ActivityCallbacks): void {
    const s = this.state;
    s.washerCyclePhase = 'idle';
    s.washerDoorOpen = false;
    s.washerHasClothes = false;
    s.washerCycleTimer = 0;
    s.washerDrumAngle = 0;
    s.washerCatCameoTriggeredThisCycle = false;
    s.bedSheetCurrentPalette = 'plum';
    s.bedSheetTargetPalette = null;
    s.bedSheetsStripped = false;
    callbacks?.setBedSheetsVisual?.('plum', false);
    this.emitWasherVisual(callbacks);
  }

  /** Adds a dirty laundry item into the Bedroom 1 Washing Basket & updates live hamper mesh fill! */
  addDirtyLaundryItem(item: DirtyLaundryItem, callbacks?: ActivityCallbacks): void {
    if (this.state.dirtyHamperItems.length < 6) {
      this.state.dirtyHamperItems.push(item);
    }
    callbacks?.setWashingBasketFill?.(this.state.dirtyHamperItems.length);
  }

  teardownClothesChange(grid?: NavGrid, allAgents?: readonly CharacterAgent[]): void {
    const s = this.state;
    const person = s.wardrobeChangeAgent;
    if (person) {
      // Never strand an actor bare-chested in gym_shorts if a post-gym wardrobe fallback is preempted!
      if (!s.wardrobeChangeSwapped && person.outfit === 'gym_shorts') {
        person.outfit =
          s.wardrobeChangeTargetOutfit &&
          s.wardrobeChangeTargetOutfit !== 'gym_shorts' &&
          s.wardrobeChangeTargetOutfit !== 'shower_bare'
            ? s.wardrobeChangeTargetOutfit
            : 'default_hoodie_jeans';
      }
      if (
        person.kandyAction === 'browse_wardrobe' ||
        person.kandyAction === 'change_clothes_spin' ||
        person.kandyAction === 'toss_hamper'
      ) {
        person.kandyAction = 'none';
      }
      if (person.carriedItem === 'laundry_bundle') {
        person.carriedItem = 'none';
      }
      if (person.getActiveSlot() && grid) {
        person.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(person, WARDROBE_CHANGE_LEASE, {
        stopWalk: true,
        resetStateToIdle: true,
      });
      if (person.state === 'walking') {
        person.stopWalking(true);
      }
      person.inScriptOverride = false;
      person.statusLabel = 'Chilling';
    }
    s.wardrobeChangePhase = 'idle';
    s.wardrobeChangeAgent = null;
    s.wardrobeChangeTargetOutfit = null;
    s.wardrobeChangeSwapped = false;
    s.wardrobeChangeTimer = 0;
    s.wardrobeChangeHardTimeout = 0;
  }

  teardownBedSheetChange(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const person = s.bedSheetAgent;
    // Never leave Bedroom 1 Double Bed stripped if interrupted mid-change!
    if (s.bedSheetsStripped) {
      s.bedSheetsStripped = false;
      callbacks.setBedSheetsVisual?.(s.bedSheetCurrentPalette, false);
    }
    if (person) {
      if (
        person.kandyAction === 'strip_bed_sheets' ||
        person.kandyAction === 'toss_hamper' ||
        person.kandyAction === 'browse_wardrobe' ||
        person.kandyAction === 'make_bed_sheets'
      ) {
        person.kandyAction = 'none';
      }
      if (person.carriedItem === 'old_bed_sheets' || person.carriedItem === 'fresh_linens') {
        person.carriedItem = 'none';
      }
      if (person.getActiveSlot() && grid) {
        person.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(person, BED_SHEET_LEASE, {
        stopWalk: true,
        resetStateToIdle: true,
      });
      if (person.state === 'walking') {
        person.stopWalking(true);
      }
      person.inScriptOverride = false;
      person.statusLabel = 'Chilling';
    }
    s.bedSheetPhase = 'idle';
    s.bedSheetAgent = null;
    s.bedSheetTargetPalette = null;
    s.bedSheetTimer = 0;
    s.bedSheetHardTimeout = 0;
  }

  teardownLaundryRun(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const person = s.laundryRunAgent;
    // If interrupted before washer cycle actually started (even late in loading_washer!),
    // restore genuine scooped hamper items & clear unwashed clothes inside the idle drum!
    if (
      (s.laundryRunPhase === 'to_washer_load' || s.laundryRunPhase === 'loading_washer') &&
      s.washerCyclePhase === 'idle'
    ) {
      if (s.laundryRunScoopedItems.length > 0) {
        for (const item of s.laundryRunScoopedItems) {
          if (s.dirtyHamperItems.length < 6) {
            s.dirtyHamperItems.push(item);
          }
        }
        callbacks.setWashingBasketFill?.(s.dirtyHamperItems.length);
      }
      if (s.washerHasClothes) {
        s.washerHasClothes = false;
        this.emitWasherVisual(callbacks);
      }
    }
    if (s.washerDoorOpen) {
      s.washerDoorOpen = false;
      this.emitWasherVisual(callbacks);
    }
    if (person) {
      if (
        person.kandyAction === 'load_unload_washer' ||
        person.kandyAction === 'put_away_dresser' ||
        person.kandyAction === 'toss_hamper'
      ) {
        person.kandyAction = 'none';
      }
      if (
        person.carriedItem === 'laundry_bundle' ||
        person.carriedItem === 'folded_clean_laundry'
      ) {
        person.carriedItem = 'none';
      }
      if (person.getActiveSlot() && grid) {
        person.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(person, LAUNDRY_RUN_LEASE, {
        stopWalk: true,
        resetStateToIdle: true,
      });
      if (person.state === 'walking') {
        person.stopWalking(true);
      }
      person.inScriptOverride = false;
      person.statusLabel = 'Chilling';
    }
    s.laundryRunPhase = 'idle';
    s.laundryRunAgent = null;
    s.laundryRunScoopedItems = [];
    s.laundryRunTimer = 0;
    s.laundryRunHardTimeout = 0;
  }

  teardownLaundryCameos(
    agents: ActivityAgents,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    if (s.bedSheetRaniCameoPhase !== 'idle') {
      const rani = agents.rani;
      if (rani.getActiveSlot() && grid) {
        rani.vacateActiveSlot(grid, allAgents);
      }
      s.leases.release(rani, RANI_SHEET_CAMEO_LEASE, {
        stopWalk: true,
        resetStateToIdle: true,
      });
      if (rani.state === 'walking') {
        rani.stopWalking(true);
      }
      rani.inScriptOverride = false;
      rani.statusLabel = 'Chilling';
      s.bedSheetRaniCameoPhase = 'idle';
      s.bedSheetRaniCameoTimer = 0;
      s.bedSheetRaniCameoHardTimeout = 0;
    }
    if (s.washerCatCameoPhase !== 'idle' && s.washerCatCameoId) {
      const cat = agents[s.washerCatCameoId];
      if (cat) {
        if (cat.catAction === 'watch_washer') cat.catAction = 'none';
        if (cat.getActiveSlot() && grid) cat.vacateActiveSlot(grid, allAgents);
        s.leases.release(cat, CAT_WASHER_CAMEO_LEASE, {
          stopWalk: true,
          resetStateToIdle: true,
        });
        if (cat.state === 'walking') cat.stopWalking(true);
        cat.inScriptOverride = false;
        cat.statusLabel = 'Chilling';
      }
      s.washerCatCameoPhase = 'idle';
      s.washerCatCameoId = null;
      s.washerCatCameoTimer = 0;
      s.washerCatCameoHardTimeout = 0;
    }
  }

  private tryLaunchRaniFreshSheetCameo(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const rani = agents.rani;
    if (s.bedSheetRaniCameoPhase !== 'idle') return;
    if (
      rani.isOutdoors ||
      rani.onStairs ||
      rani.inScriptOverride ||
      rani.inFreeformMotion ||
      rani.isJumping ||
      s.leases.hasLease(rani)
    ) {
      return;
    }
    const bed = this.findDoubleBed(registry);
    if (!bed) return;
    const catSlot = registry.resolveSlots(bed, 'cat')[0];
    if (!catSlot || getSlotOccupant(catSlot, allAgents, rani.id, true)) return;

    if (
      !s.leases.tryAcquire(rani, {
        ownerId: RANI_SHEET_CAMEO_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownLaundryCameos(agents, grid, allAgents),
      })
    ) {
      return;
    }
    if (rani.getActiveSlot()) {
      rani.vacateActiveSlot(grid, allAgents);
    }
    const ok = rani.goToSlot(grid, catSlot, allAgents);
    if (!ok) {
      s.leases.release(rani, RANI_SHEET_CAMEO_LEASE);
      return;
    }
    s.bedSheetRaniCameoPhase = 'to_bed';
    s.bedSheetRaniCameoHardTimeout = 28;
    rani.inScriptOverride = true;
    rani.statusLabel = 'Inspecting fresh bed sheets 👑🛏️';
    callbacks.showBubble(
      'rani',
      '👑 Queen Rani',
      '#f472b6',
      'Fresh sheets?! Out of my way — Royal Quality Control must inspect immediately! 👑🛏️',
      3.8
    );
  }

  private tryLaunchCatWasherHypnosisCameo(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    _callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.washerCatCameoPhase !== 'idle' || s.washerCatCameoTriggeredThisCycle) return;
    const washer = this.findKitchenWasher(registry);
    if (!washer) return;
    const washerSlot = registry
      .resolveSlots(washer, 'human')
      .find((sl) => sl.slotId === 'run_washer');
    if (!washerSlot) return;

    // Prefer Raja or Billie when already free indoors (and prioritize whichever is downstairs!)
    const candidates: Array<'raja' | 'billie'> =
      simRandom() < 0.55 ? ['raja', 'billie'] : ['billie', 'raja'];
    candidates.sort((a, b) => agents[a].floor - agents[b].floor);

    for (const cid of candidates) {
      const cat = agents[cid];
      if (
        cat.isOutdoors ||
        cat.onStairs ||
        cat.inScriptOverride ||
        cat.inFreeformMotion ||
        cat.isJumping ||
        s.leases.hasLease(cat) ||
        s.isAgentInFeatherWand(cid)
      ) {
        continue;
      }
      if (
        !s.leases.tryAcquire(cat, {
          ownerId: CAT_WASHER_CAMEO_LEASE,
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.teardownLaundryCameos(agents, grid, allAgents),
        })
      ) {
        continue;
      }
      if (cat.getActiveSlot()) {
        cat.vacateActiveSlot(grid, allAgents);
      }
      const watchTile =
        findNearestUnoccupiedWalkableTile(grid, washerSlot.approachTile, allAgents, cat.id, 2) ??
        washerSlot.approachTile;
      if (!cat.walkToTile(grid, watchTile, 'Hypnotized by the washing machine! 🌀👀', allAgents)) {
        s.leases.release(cat, CAT_WASHER_CAMEO_LEASE);
        continue;
      }
      s.washerCatCameoPhase = 'to_washer';
      s.washerCatCameoId = cid;
      s.washerCatCameoHardTimeout = 24;
      s.washerCatCameoTriggeredThisCycle = true;
      cat.inScriptOverride = true;
      recordSimTrace('routine', `🌀 ${cid} trotted over for Washing Machine Hypnosis cameo!`);
      return;
    }
  }

  private updateBackgroundWasherAndCameos(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;

    // 1. Background Washing Machine Spin / Suds Cycle (Kandy stays 100% free while it runs!)
    if (s.washerCyclePhase === 'washing' || s.washerCyclePhase === 'spin') {
      s.washerCycleTimer -= dt;
      const spinSpeed = s.washerCyclePhase === 'spin' ? 15.5 : 4.8;
      s.washerDrumAngle = (s.washerDrumAngle + dt * spinSpeed) % (Math.PI * 2);

      // Final 35% of wash cycle shifts into brisk high-RPM spin-dry!
      if (s.washerCyclePhase === 'washing' && s.washerCycleTimer <= s.washerCycleTotalSec * 0.35) {
        s.washerCyclePhase = 'spin';
      }

      // Trigger one hilarious Raja / Billie washing-machine hypnosis cameo mid-cycle!
      if (
        !s.washerCatCameoTriggeredThisCycle &&
        s.washerCycleTimer <= s.washerCycleTotalSec * 0.85 &&
        s.washerCycleTimer > 4.0
      ) {
        this.tryLaunchCatWasherHypnosisCameo(grid, registry, agents, allAgents, callbacks);
      }

      if (s.washerCycleTimer <= 0) {
        s.washerCyclePhase = 'done';
        s.washerCycleTimer = 0;
        // Promptly cue Stage B decant once Kandy finishes whatever he's currently doing!
        s.laundryRunCooldown = Math.min(s.laundryRunCooldown, 2.5);
        callbacks.playSound?.('washer_chime');
        callbacks.showBubble(
          'kandy',
          '👓 Kandy',
          '#d97706',
          'Ooh, that’s the washing machine chime! Clean load ready to put away! 🫧🔔',
          3.8
        );
        recordSimTrace('routine', '🔔 Kitchen Washing Machine finished cycle (ready to decant!)');
      }
      this.emitWasherVisual(callbacks);
    }

    // 2. Queen Rani Fresh-Sheet Inspection Cameo
    if (s.bedSheetRaniCameoPhase !== 'idle') {
      const rani = agents.rani;
      s.bedSheetRaniCameoHardTimeout -= dt;
      if (s.bedSheetRaniCameoHardTimeout <= 0 || rani.isOutdoors) {
        this.teardownLaundryCameos(agents, grid, allAgents);
      } else if (s.bedSheetRaniCameoPhase === 'to_bed') {
        if (!rani.onStairs && rani.path.length === 0) {
          s.bedSheetRaniCameoPhase = 'inspecting';
          s.bedSheetRaniCameoTimer = scaledDuration(4.8, 2.0);
          callbacks.playSound?.('purr');
          callbacks.showBubble(
            'rani',
            '👑 Queen Rani',
            '#f472b6',
            'Hmm… acceptable thread count, Kandy. Naturally I claim the exact middle! 👑🛏️',
            4.5
          );
        }
      } else if (s.bedSheetRaniCameoPhase === 'inspecting') {
        s.bedSheetRaniCameoTimer -= dt;
        if (s.bedSheetRaniCameoTimer <= 0) {
          // Release lease gently while letting Queen Rani stay lounging on her newly claimed sheets!
          s.leases.release(rani, RANI_SHEET_CAMEO_LEASE, {
            stopWalk: false,
            resetStateToIdle: false,
          });
          rani.inScriptOverride = false;
          s.bedSheetRaniCameoPhase = 'idle';
          s.bedSheetRaniCameoTimer = 0;
          s.bedSheetRaniCameoHardTimeout = 0;
        }
      }
    }

    // 3. Raja / Billie Washing-Machine Hypnosis Cameo
    if (s.washerCatCameoPhase !== 'idle' && s.washerCatCameoId) {
      const cat = agents[s.washerCatCameoId];
      s.washerCatCameoHardTimeout -= dt;
      const machineStopped = s.washerCyclePhase !== 'washing' && s.washerCyclePhase !== 'spin';
      if (!cat || s.washerCatCameoHardTimeout <= 0 || cat.isOutdoors || machineStopped) {
        this.teardownLaundryCameos(agents, grid, allAgents);
      } else if (s.washerCatCameoPhase === 'to_washer') {
        if (!cat.onStairs && cat.path.length === 0) {
          cat.yaw = -Math.PI / 2;
          cat.state = 'sitting';
          cat.catAction = 'watch_washer';
          cat.statusLabel = 'Hypnotized by spinning washing! 🌀👀';
          s.washerCatCameoPhase = 'hypnotized';
          s.washerCatCameoTimer = scaledDuration(6.2, 2.5);
          if (s.washerCatCameoId === 'raja') {
            callbacks.playSound?.('meow_raja');
            callbacks.showBubble(
              'raja',
              '😇 Raja',
              '#f59e0b',
              'Spinny socks… must… pounce… through… glass!! 🌀👀',
              4.4
            );
          } else {
            callbacks.playSound?.('meow_billie');
            callbacks.showBubble(
              'billie',
              '🛡️ Billie',
              '#60a5fa',
              'Monitoring high-RPM domestic vortex. All socks accounted for. 🛡️🌀',
              4.4
            );
          }
        }
      } else if (s.washerCatCameoPhase === 'hypnotized') {
        s.washerCatCameoTimer -= dt;
        if (s.washerCatCameoTimer <= 0) {
          this.teardownLaundryCameos(agents, grid, allAgents);
        }
      }
    }
  }

  private updateClothesChangeState(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.wardrobeChangePhase === 'idle') return;

    s.wardrobeChangeHardTimeout -= dt;
    const person = s.wardrobeChangeAgent;
    if (!person || s.wardrobeChangeHardTimeout <= 0 || person.isOutdoors) {
      this.teardownClothesChange(grid, allAgents);
      return;
    }

    if (s.wardrobeChangePhase === 'to_wardrobe') {
      if (person.onStairs || person.path.length > 0) return;
      const wardrobe = this.findWardrobe(registry);
      if (!wardrobe) {
        this.teardownClothesChange(grid, allAgents);
        return;
      }
      const slot = registry.resolveSlots(wardrobe, 'human')[0];
      if (slot) person.yaw = slot.facingYaw;
      s.wardrobeChangePhase = 'browsing_wardrobe';
      s.wardrobeChangeTimer = scaledDuration(2.0, 0.8);
      person.state = 'standing_use';
      person.kandyAction = 'browse_wardrobe';
      person.statusLabel = 'Picking fresh outfit from Wardrobe 👕';
      return;
    }

    if (s.wardrobeChangePhase === 'browsing_wardrobe') {
      s.wardrobeChangeTimer -= dt;
      if (s.wardrobeChangeTimer <= 0) {
        person.yaw = person.yaw + Math.PI;
        s.wardrobeChangePhase = 'spin_change';
        s.wardrobeChangeTimer = 1.6;
        s.wardrobeChangeSwapped = false;
        person.kandyAction = 'change_clothes_spin';
        person.statusLabel = 'Changing clothes! ✨👕';
      }
      return;
    }

    if (s.wardrobeChangePhase === 'spin_change') {
      s.wardrobeChangeTimer -= dt;
      const elapsedSpin = 1.6 - s.wardrobeChangeTimer;
      if (!s.wardrobeChangeSwapped && elapsedSpin >= 0.65) {
        s.wardrobeChangeSwapped = true;
        const nextOutfit = s.wardrobeChangeTargetOutfit ?? 'default_hoodie_jeans';
        const prevOutfit = s.wardrobeChangePreviousOutfit;
        person.outfit = nextOutfit;
        const nextSpec = getHumanOutfitSpec(nextOutfit);
        person.privacyBlur = Boolean(nextSpec.requiresPrivacyBlur);
        callbacks.triggerOutfitChangePuff?.({ ...person.position }, person.floor);
        callbacks.playSound?.('clothes_whoosh');
        const meta = getSpeakerMeta(person);
        callbacks.showBubble(person.id, meta.label, meta.color, nextSpec.quip, 3.8);
        const tookOffClothes = prevOutfit !== 'shower_bare';
        if (tookOffClothes && this.findWashingBasket(registry)) {
          person.carriedItem = 'laundry_bundle';
        }
      }
      if (s.wardrobeChangeTimer <= 0) {
        person.kandyAction = 'none';
        const basket = this.findWashingBasket(registry);
        if (person.carriedItem === 'laundry_bundle' && basket) {
          const bSlot = registry.resolveSlots(basket, 'human')[0];
          if (bSlot) {
            const approach =
              findNearestUnoccupiedWalkableTile(grid, bSlot.approachTile, allAgents, person.id, 2) ??
              bSlot.approachTile;
            if (person.walkToTile(grid, approach, 'Dropping worn clothes in Washing Basket 🧺', allAgents)) {
              s.wardrobeChangePhase = 'to_hamper';
              s.wardrobeChangeHardTimeout = 18;
              return;
            }
          }
        }
        s.wardrobeChangeCooldown = sampleRoutineCooldown('clothesChange', 0.85);
        this.teardownClothesChange(grid, allAgents);
      }
      return;
    }

    if (s.wardrobeChangePhase === 'to_hamper') {
      if (person.onStairs || person.path.length > 0) return;
      const basket = this.findWashingBasket(registry);
      if (!basket) {
        s.wardrobeChangeCooldown = sampleRoutineCooldown('clothesChange', 0.85);
        this.teardownClothesChange(grid, allAgents);
        return;
      }
      const bSlot = registry.resolveSlots(basket, 'human')[0];
      if (bSlot) person.yaw = bSlot.facingYaw;
      s.wardrobeChangePhase = 'tossing_hamper';
      s.wardrobeChangeTimer = scaledDuration(1.3, 0.5);
      person.state = 'standing_use';
      person.kandyAction = 'toss_hamper';
      person.statusLabel = 'Tossing worn clothes in Washing Basket 🧺';
      return;
    }

    if (s.wardrobeChangePhase === 'tossing_hamper') {
      s.wardrobeChangeTimer -= dt;
      if (s.wardrobeChangeTimer <= 0.45 && person.carriedItem === 'laundry_bundle') {
        person.carriedItem = 'none';
        const laundryKind: DirtyLaundryItem =
          s.wardrobeChangePreviousOutfit === 'gym_shorts' ? 'gym_shorts' : 'worn_outfit';
        this.addDirtyLaundryItem(laundryKind, callbacks);
        callbacks.playSound?.('item_drop');
      }
      if (s.wardrobeChangeTimer <= 0) {
        s.wardrobeChangeCooldown = sampleRoutineCooldown('clothesChange', 0.85);
        this.teardownClothesChange(grid, allAgents);
      }
    }
  }

  private updateBedSheetChangeState(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.bedSheetPhase === 'idle') return;

    s.bedSheetHardTimeout -= dt;
    const person = s.bedSheetAgent;
    if (!person || s.bedSheetHardTimeout <= 0 || person.isOutdoors) {
      this.teardownBedSheetChange(callbacks, grid, allAgents);
      return;
    }

    if (s.bedSheetPhase === 'to_bed_strip') {
      if (person.onStairs || person.path.length > 0) return;
      const bed = this.findDoubleBed(registry);
      if (!bed) {
        this.teardownBedSheetChange(callbacks, grid, allAgents);
        return;
      }
      // Re-check occupancy on arrival in case a cat or visitor claimed the bed while Kandy walked upstairs!
      const allBedSlots = registry.resolveSlots(bed);
      if (allBedSlots.some((slot) => getSlotOccupant(slot, allAgents, person.id, true))) {
        this.teardownBedSheetChange(callbacks, grid, allAgents);
        return;
      }
      const bedCenter = registry.getWorldCenter(bed);
      person.yaw = Math.atan2(bedCenter.x - person.position.x, bedCenter.z - person.position.z);
      s.bedSheetPhase = 'stripping_bed';
      s.bedSheetTimer = scaledDuration(2.2, 0.8);
      person.state = 'standing_use';
      person.kandyAction = 'strip_bed_sheets';
      person.statusLabel = 'Stripping old bed sheets 🛏️';
      return;
    }

    if (s.bedSheetPhase === 'stripping_bed') {
      s.bedSheetTimer -= dt;
      if (s.bedSheetTimer <= 0.7 && !s.bedSheetsStripped) {
        s.bedSheetsStripped = true;
        person.carriedItem = 'old_bed_sheets';
        callbacks.setBedSheetsVisual?.(s.bedSheetCurrentPalette, true);
        callbacks.playSound?.('bed_sheet_billow');
      }
      if (s.bedSheetTimer <= 0) {
        person.kandyAction = 'none';
        const basket = this.findWashingBasket(registry);
        const bSlot = basket ? registry.resolveSlots(basket, 'human')[0] : null;
        if (basket && bSlot) {
          const approach =
            findNearestUnoccupiedWalkableTile(grid, bSlot.approachTile, allAgents, person.id, 2) ??
            bSlot.approachTile;
          if (person.walkToTile(grid, approach, 'Dropping old sheets in Washing Basket 🧺', allAgents)) {
            s.bedSheetPhase = 'to_hamper';
            s.bedSheetHardTimeout = 28;
            return;
          }
        }
        // Fallback if basket removed: proceed straight to wardrobe for fresh sheets
        person.carriedItem = 'none';
        this.advanceBedSheetToWardrobe(grid, registry, person, allAgents, callbacks);
      }
      return;
    }

    if (s.bedSheetPhase === 'to_hamper') {
      if (person.onStairs || person.path.length > 0) return;
      const basket = this.findWashingBasket(registry);
      const bSlot = basket ? registry.resolveSlots(basket, 'human')[0] : null;
      if (bSlot) person.yaw = bSlot.facingYaw;
      s.bedSheetPhase = 'tossing_hamper';
      s.bedSheetTimer = scaledDuration(1.3, 0.5);
      person.state = 'standing_use';
      person.kandyAction = 'toss_hamper';
      person.statusLabel = 'Dropping old sheets in Washing Basket 🧺';
      return;
    }

    if (s.bedSheetPhase === 'tossing_hamper') {
      s.bedSheetTimer -= dt;
      if (s.bedSheetTimer <= 0.45 && person.carriedItem === 'old_bed_sheets') {
        person.carriedItem = 'none';
        this.addDirtyLaundryItem('bed_sheets', callbacks);
        callbacks.playSound?.('item_drop');
      }
      if (s.bedSheetTimer <= 0) {
        person.kandyAction = 'none';
        this.advanceBedSheetToWardrobe(grid, registry, person, allAgents, callbacks);
      }
      return;
    }

    if (s.bedSheetPhase === 'to_wardrobe') {
      if (person.onStairs || person.path.length > 0) return;
      const wardrobe = this.findWardrobe(registry);
      const wSlot = wardrobe ? registry.resolveSlots(wardrobe, 'human')[0] : null;
      if (wSlot) person.yaw = wSlot.facingYaw;
      s.bedSheetPhase = 'grabbing_linens';
      s.bedSheetTimer = scaledDuration(1.8, 0.7);
      person.state = 'standing_use';
      person.kandyAction = 'browse_wardrobe';
      person.statusLabel = 'Getting crisp fresh sheets from Wardrobe 🧺';
      return;
    }

    if (s.bedSheetPhase === 'grabbing_linens') {
      s.bedSheetTimer -= dt;
      if (s.bedSheetTimer <= 0.45 && person.carriedItem === 'none') {
        person.carriedItem = 'fresh_linens';
        callbacks.playSound?.('item_pickup');
      }
      if (s.bedSheetTimer <= 0) {
        person.kandyAction = 'none';
        const bed = this.findDoubleBed(registry);
        const bedSlot = bed ? registry.resolveSlots(bed, 'human')[0] : null;
        if (bed && bedSlot) {
          const approach =
            findNearestUnoccupiedWalkableTile(grid, bedSlot.approachTile, allAgents, person.id, 2) ??
            bedSlot.approachTile;
          if (person.walkToTile(grid, approach, 'Carrying fresh sheets to Bed 🛏️', allAgents)) {
            s.bedSheetPhase = 'to_bed_make';
            s.bedSheetHardTimeout = 28;
            return;
          }
        }
        this.teardownBedSheetChange(callbacks, grid, allAgents);
      }
      return;
    }

    if (s.bedSheetPhase === 'to_bed_make') {
      if (person.onStairs || person.path.length > 0) return;
      const bed = this.findDoubleBed(registry);
      if (!bed) {
        this.teardownBedSheetChange(callbacks, grid, allAgents);
        return;
      }
      const bedCenter = registry.getWorldCenter(bed);
      person.yaw = Math.atan2(bedCenter.x - person.position.x, bedCenter.z - person.position.z);
      s.bedSheetPhase = 'making_bed';
      s.bedSheetTimer = scaledDuration(2.5, 0.9);
      person.state = 'standing_use';
      person.kandyAction = 'make_bed_sheets';
      person.statusLabel = 'Making bed with fresh sheets ✨🛏️';
      return;
    }

    if (s.bedSheetPhase === 'making_bed') {
      s.bedSheetTimer -= dt;
      if (s.bedSheetTimer <= 1.0 && s.bedSheetsStripped) {
        const nextPalette = s.bedSheetTargetPalette ?? pickNextBedSheetPalette(s.bedSheetCurrentPalette);
        s.bedSheetCurrentPalette = nextPalette;
        s.bedSheetsStripped = false;
        person.carriedItem = 'none';
        callbacks.setBedSheetsVisual?.(nextPalette, false);
        callbacks.playSound?.('bed_sheet_billow');
      }
      if (s.bedSheetTimer <= 0) {
        const madeSpec = BED_SHEET_PALETTES[s.bedSheetCurrentPalette];
        const meta = getSpeakerMeta(person);
        callbacks.showBubble(
          person.id,
          meta.label,
          meta.color,
          `Lovely! Crisp ${madeSpec.label} sheets all tucked in! ${madeSpec.emoji}✨`,
          3.8
        );
        s.bedSheetCooldown = sampleRoutineCooldown('bedSheetChange', 0.85);
        this.teardownBedSheetChange(callbacks, grid, allAgents);
        // Trigger Queen Rani's smug Fresh-Sheet Inspection cameo!
        this.tryLaunchRaniFreshSheetCameo(grid, registry, agents, allAgents, callbacks);
      }
    }
  }

  private advanceBedSheetToWardrobe(
    grid: NavGrid,
    registry: WorldRegistry,
    person: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const wardrobe = this.findWardrobe(registry);
    const wSlot = wardrobe ? registry.resolveSlots(wardrobe, 'human')[0] : null;
    if (wardrobe && wSlot) {
      const approach =
        findNearestUnoccupiedWalkableTile(grid, wSlot.approachTile, allAgents, person.id, 2) ??
        wSlot.approachTile;
      if (person.walkToTile(grid, approach, 'Fetching fresh linens from Wardrobe 🧺', allAgents)) {
        s.bedSheetPhase = 'to_wardrobe';
        s.bedSheetHardTimeout = 28;
        return;
      }
    }
    // Fallback if wardrobe was removed: carry fresh linens right back to bed!
    person.carriedItem = 'fresh_linens';
    const bed = this.findDoubleBed(registry);
    const bedSlot = bed ? registry.resolveSlots(bed, 'human')[0] : null;
    if (bed && bedSlot) {
      const approach =
        findNearestUnoccupiedWalkableTile(grid, bedSlot.approachTile, allAgents, person.id, 2) ??
        bedSlot.approachTile;
      if (person.walkToTile(grid, approach, 'Making bed with fresh sheets 🛏️', allAgents)) {
        s.bedSheetPhase = 'to_bed_make';
        s.bedSheetHardTimeout = 28;
        return;
      }
    }
    this.teardownBedSheetChange(callbacks, grid, allAgents);
  }

  private updateLaundryRunState(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.laundryRunPhase === 'idle') return;

    s.laundryRunHardTimeout -= dt;
    const person = s.laundryRunAgent;
    if (!person || s.laundryRunHardTimeout <= 0 || person.isOutdoors) {
      this.teardownLaundryRun(callbacks, grid, allAgents);
      return;
    }

    if (s.laundryRunPhase === 'to_hamper_scoop') {
      if (person.onStairs || person.path.length > 0) return;
      const basket = this.findWashingBasket(registry);
      const bSlot = basket ? registry.resolveSlots(basket, 'human')[0] : null;
      if (bSlot) person.yaw = bSlot.facingYaw;
      s.laundryRunPhase = 'scooping_hamper';
      s.laundryRunTimer = scaledDuration(1.4, 0.55);
      person.state = 'standing_use';
      person.kandyAction = 'toss_hamper';
      person.statusLabel = 'Scooping laundry from Washing Basket 🧺';
      return;
    }

    if (s.laundryRunPhase === 'scooping_hamper') {
      s.laundryRunTimer -= dt;
      if (s.laundryRunTimer <= 0.5 && person.carriedItem === 'none') {
        s.laundryRunScoopedItems = [...s.dirtyHamperItems];
        s.dirtyHamperItems = [];
        callbacks.setWashingBasketFill?.(0);
        person.carriedItem = 'laundry_bundle';
        callbacks.playSound?.('item_pickup');
      }
      if (s.laundryRunTimer <= 0) {
        person.kandyAction = 'none';
        const washer = this.findKitchenWasher(registry);
        const washerSlot = washer
          ? registry.resolveSlots(washer, 'human').find((sl) => sl.slotId === 'run_washer')
          : null;
        if (washer && washerSlot) {
          const wApproach =
            findNearestUnoccupiedWalkableTile(grid, washerSlot.approachTile, allAgents, person.id, 2) ??
            washerSlot.approachTile;
          if (person.walkToTile(grid, wApproach, 'Carrying laundry downstairs to Washer 🧺', allAgents)) {
            s.laundryRunPhase = 'to_washer_load';
            s.laundryRunHardTimeout = 38;
            return;
          }
        }
        this.teardownLaundryRun(callbacks, grid, allAgents);
      }
      return;
    }

    if (s.laundryRunPhase === 'to_washer_load') {
      if (person.onStairs || person.path.length > 0) return;
      const washer = this.findKitchenWasher(registry);
      const washerSlot = washer
        ? registry.resolveSlots(washer, 'human').find((sl) => sl.slotId === 'run_washer')
        : null;
      if (washerSlot) person.yaw = washerSlot.facingYaw;
      s.washerDoorOpen = true;
      this.emitWasherVisual(callbacks);
      s.laundryRunPhase = 'loading_washer';
      s.laundryRunTimer = scaledDuration(2.2, 0.8);
      person.state = 'standing_use';
      person.kandyAction = 'load_unload_washer';
      person.statusLabel = 'Loading Washing Machine 🫧';
      return;
    }

    if (s.laundryRunPhase === 'loading_washer') {
      s.laundryRunTimer -= dt;
      if (s.laundryRunTimer <= 0.95 && person.carriedItem === 'laundry_bundle') {
        person.carriedItem = 'none';
        s.washerHasClothes = true;
        // Keep `laundryRunScoopedItems` intact until cycle atomically enters `'washing'` below so preemption restores cleanly!
        this.emitWasherVisual(callbacks);
        callbacks.playSound?.('item_drop');
      }
      if (s.laundryRunTimer <= 0.35 && s.washerDoorOpen) {
        s.washerDoorOpen = false;
        this.emitWasherVisual(callbacks);
      }
      if (s.laundryRunTimer <= 0) {
        const cycleDur = scaledDuration(getSimConfig().durations.washerCycleSec, 6.0);
        s.washerCyclePhase = 'washing';
        s.washerCycleTotalSec = cycleDur;
        s.washerCycleTimer = cycleDur;
        s.washerDoorOpen = false;
        s.washerHasClothes = true;
        s.laundryRunScoopedItems = [];
        s.washerCatCameoTriggeredThisCycle = false;
        this.emitWasherVisual(callbacks);
        callbacks.playSound?.('washer_start');
        const meta = getSpeakerMeta(person);
        callbacks.showBubble(
          person.id,
          meta.label,
          meta.color,
          'Washer’s on 40° quick spin! Time for a cuppa while it tumbles! 🫧☕',
          3.8
        );
        // Release Kandy cleanly while the washing machine runs asynchronously!
        s.laundryRunCooldown = sampleRoutineCooldown('washingMachine', 0.85);
        this.teardownLaundryRun(callbacks, grid, allAgents);
      }
      return;
    }

    if (s.laundryRunPhase === 'to_washer_unload') {
      if (person.onStairs || person.path.length > 0) return;
      const washer = this.findKitchenWasher(registry);
      const washerSlot = washer
        ? registry.resolveSlots(washer, 'human').find((sl) => sl.slotId === 'run_washer')
        : null;
      if (washerSlot) person.yaw = washerSlot.facingYaw;
      s.washerDoorOpen = true;
      this.emitWasherVisual(callbacks);
      s.laundryRunPhase = 'unloading_washer';
      s.laundryRunTimer = scaledDuration(2.2, 0.8);
      person.state = 'standing_use';
      person.kandyAction = 'load_unload_washer';
      person.statusLabel = 'Decanting clean laundry from Washer 🫧🧺';
      return;
    }

    if (s.laundryRunPhase === 'unloading_washer') {
      s.laundryRunTimer -= dt;
      if (s.laundryRunTimer <= 0.9 && person.carriedItem === 'none') {
        s.washerHasClothes = false;
        s.washerCyclePhase = 'idle';
        person.carriedItem = 'folded_clean_laundry';
        this.emitWasherVisual(callbacks);
        callbacks.playSound?.('item_pickup');
      }
      if (s.laundryRunTimer <= 0.3 && s.washerDoorOpen) {
        s.washerDoorOpen = false;
        this.emitWasherVisual(callbacks);
      }
      if (s.laundryRunTimer <= 0) {
        person.kandyAction = 'none';
        s.washerDoorOpen = false;
        this.emitWasherVisual(callbacks);
        const dresser = this.findBedroomDresser(registry);
        const dSlot = dresser ? registry.resolveSlots(dresser, 'human')[0] : null;
        if (dresser && dSlot) {
          const dApproach =
            findNearestUnoccupiedWalkableTile(grid, dSlot.approachTile, allAgents, person.id, 2) ??
            dSlot.approachTile;
          if (person.walkToTile(grid, dApproach, 'Taking clean laundry upstairs to Dresser 🗄️', allAgents)) {
            s.laundryRunPhase = 'to_dresser';
            s.laundryRunHardTimeout = 38;
            return;
          }
        }
        // Fallback if Bedroom Dresser was removed in Build Mode: finish neatly!
        s.laundryRunCooldown = sampleRoutineCooldown('washingMachine', 0.85);
        this.teardownLaundryRun(callbacks, grid, allAgents);
      }
      return;
    }

    if (s.laundryRunPhase === 'to_dresser') {
      if (person.onStairs || person.path.length > 0) return;
      const dresser = this.findBedroomDresser(registry);
      const dSlot = dresser ? registry.resolveSlots(dresser, 'human')[0] : null;
      if (dSlot) person.yaw = dSlot.facingYaw;
      s.laundryRunPhase = 'putting_away';
      s.laundryRunTimer = scaledDuration(2.2, 0.8);
      person.state = 'standing_use';
      person.kandyAction = 'put_away_dresser';
      person.statusLabel = 'Putting clean clothes in Bedroom drawers 🗄️✨';
      return;
    }

    if (s.laundryRunPhase === 'putting_away') {
      s.laundryRunTimer -= dt;
      if (s.laundryRunTimer <= 0.65 && person.carriedItem === 'folded_clean_laundry') {
        person.carriedItem = 'none';
        callbacks.playSound?.('item_drop');
      }
      if (s.laundryRunTimer <= 0) {
        const meta = getSpeakerMeta(person);
        callbacks.showBubble(
          person.id,
          meta.label,
          meta.color,
          'Fresh warm socks & crisp linens tucked neatly away in the drawers! Smells lush! 🗄️✨',
          4.0
        );
        s.laundryRunCooldown = sampleRoutineCooldown('washingMachine', 0.85);
        this.teardownLaundryRun(callbacks, grid, allAgents);
      }
    }
  }

  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    timeOfDay: TimeOfDay,
    allowAutonomy: boolean
  ): void {
    const s = this.state;

    // Background washer drum spin & fun cast cameos run continuously regardless of autonomy!
    this.updateBackgroundWasherAndCameos(dt, grid, registry, agents, allAgents, callbacks);

    // Active chore state machines
    this.updateClothesChangeState(dt, grid, registry, allAgents, callbacks);
    this.updateBedSheetChangeState(dt, grid, registry, agents, allAgents, callbacks);
    this.updateLaundryRunState(dt, grid, registry, allAgents, callbacks);

    // Autonomous daytime triggers (Morning/Afternoon/Evening — respectful of nighttime sleep!)
    if (!allowAutonomy || timeOfDay === 'night') return;

    // 1. Auto-decant finished Kitchen Washing Machine promptly whenever Kandy is free!
    if (
      s.washerCyclePhase === 'done' &&
      s.laundryRunPhase === 'idle' &&
      isRoutineAutoEnabled('washingMachine')
    ) {
      s.laundryRunCooldown -= dt * 2.5;
      if (s.laundryRunCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerWashingMachineRun(grid, registry, agents, allAgents, callbacks, agents.kandy, false)
        ) {
          s.laundryRunCooldown = sampleRoutineCooldown('washingMachine', 0.85);
        } else {
          s.laundryRunCooldown = 8 + simRandom() * 6;
        }
      }
    } else if (
      s.washerCyclePhase === 'idle' &&
      s.laundryRunPhase === 'idle' &&
      s.dirtyHamperItems.length >= 2 &&
      isRoutineAutoEnabled('washingMachine')
    ) {
      // 2. Auto-load Washing Machine once Bedroom 1 Washing Basket has >= 2 dirty items!
      s.laundryRunCooldown -= dt;
      if (s.laundryRunCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerWashingMachineRun(grid, registry, agents, allAgents, callbacks, agents.kandy, false)
        ) {
          s.laundryRunCooldown = sampleRoutineCooldown('washingMachine', 0.85);
        } else {
          s.laundryRunCooldown = 14 + simRandom() * 10;
        }
      }
    }

    // 3. Autonomous Wardrobe Outfit Refresh
    if (isRoutineAutoEnabled('clothesChange') && s.wardrobeChangePhase === 'idle') {
      s.wardrobeChangeCooldown -= dt;
      if (s.wardrobeChangeCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerClothesChange(grid, registry, agents, allAgents, callbacks, undefined, agents.kandy, timeOfDay)
        ) {
          s.wardrobeChangeCooldown = sampleRoutineCooldown('clothesChange', 0.85);
        } else {
          s.wardrobeChangeCooldown = 14 + simRandom() * 10;
        }
      }
    }

    // 4. Autonomous Bedroom 1 Change Bed Sheets
    if (isRoutineAutoEnabled('bedSheetChange') && s.bedSheetPhase === 'idle') {
      s.bedSheetCooldown -= dt;
      if (s.bedSheetCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerChangeBedSheets(grid, registry, agents, allAgents, callbacks, undefined, agents.kandy)
        ) {
          s.bedSheetCooldown = sampleRoutineCooldown('bedSheetChange', 0.85);
        } else {
          s.bedSheetCooldown = 18 + simRandom() * 12;
        }
      }
    }
  }
}
