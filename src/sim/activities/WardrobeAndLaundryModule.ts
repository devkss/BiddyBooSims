import {
  getHumanOutfitSpec,
  pickContextualWardrobeOutfit,
  type HumanOutfitId,
} from '../../config/outfits';
import {
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { simRandom } from '../rng';
import type { WorldRegistry } from '../WorldRegistry';
import type {
  ActivityAgents,
  ActivityCallbacks,
  ActivityState,
  DirtyLaundryItem,
} from './types';

const WARDROBE_CHANGE_LEASE = 'wardrobe_clothes_change';

function getSpeakerMeta(agent: CharacterAgent): { label: string; color: string } {
  if (agent.id === 'kandy') return { label: '👓 Kandy', color: '#d97706' };
  return { label: `🧑 ${agent.displayName}`, color: '#38bdf8' };
}

/**
 * Modular V2.61 Director handling:
 * - Bigger Wardrobe Clothes-Changing Behaviour (browse wardrobe -> brisk Sims 360° spin-change
 *   with sparkle puff VFX -> carry worn clothes bundle -> toss neatly into Bedroom 1 Washing Basket!)
 * - Persistent Bedroom 1 Washing Basket dirty-laundry state (`dirtyHamperItems`) ready for M4 Washing Machine!
 * Works for Kandy AND any future `species === 'human'` visitor!
 */
export class WardrobeAndLaundryModule {
  constructor(private readonly state: ActivityState) {}

  private isAgentBusyElsewhere(agent: CharacterAgent, agents: ActivityAgents): boolean {
    const s = this.state;
    if (
      agent.isOutdoors ||
      agent.onStairs ||
      agent.inScriptOverride ||
      agent.inFreeformMotion ||
      agent.isJumping ||
      agent.isSmoking ||
      agent.carriedItem !== 'none'
    ) {
      return true;
    }
    if (s.leases.hasLease(agent)) return true;
    if (agent === agents.kandy) {
      if (s.toiletPhase !== 'idle') return true;
      if (s.doorPhase !== 'idle' && (s.kandySummonedForOut || s.kandySummonedForReturn)) return true;
      if (s.smokePhase !== 'idle' || s.gardenSmokePhase !== 'idle' || s.coffeePhase !== 'idle') return true;
      if (s.mealPhase !== 'idle' || s.sinkWashPhase !== 'idle') return true;
      if (s.laserPhase !== 'idle') return true;
      if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return true;
      if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === agent || s.arcadePlayer2 === agent)) return true;
      if (s.readingPhase !== 'idle' && s.readingAgent === agent) return true;
      if (s.rajaTpPhase === 'kandy_to_mess' || s.rajaTpPhase === 'kandy_cleaning') return true;
      if (s.teddyPhase === 'caught_spray' || s.kandyTidyingPropId !== null) return true;
      if (s.kitchenRefugees.has('kandy')) return true;
      if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return true;
      if (s.raniSwatKandyActive || s.isAgentInFeatherWand('kandy')) return true;
      if (s.tvWatchPhase !== 'idle' && s.tvWatchAgent === agent) return true;
      if (s.sofaGamingPhase !== 'idle' && (s.sofaGamingPlayer1 === agent || s.sofaGamingPlayer2 === agent)) return true;
    }
    return false;
  }

  private findWardrobe(registry: WorldRegistry) {
    return (
      registry.getAll().find((o) => o.def.defId === 'white_closed_wardrobe' && o.floor === 1) ??
      registry.getAll().find((o) => o.def.defId === 'white_open_wardrobe' && o.floor === 1) ??
      registry.getAll().find((o) => o.def.defId === 'white_closed_wardrobe' || o.def.defId === 'white_open_wardrobe') ??
      null
    );
  }

  private findWashingBasket(registry: WorldRegistry) {
    return (
      registry.getAll().find((o) => o.def.defId === 'washing_basket' && o.floor === 1) ??
      registry.getAll().find((o) => o.def.defId === 'washing_basket') ??
      null
    );
  }

  /**
   * Starts a full Wardrobe Clothes-Change routine:
   * Walk upstairs to Bedroom 1 Wardrobe -> browse hangers -> brisk Sims 360° spin-change with
   * sparkle puff VFX -> carry worn clothes bundle -> toss into Bedroom 1 Washing Basket!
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
    // Check eligibility & furniture availability BEFORE yielding any active micro-idle quirk!
    if (
      person.isOutdoors ||
      person.onStairs ||
      (!activeQuirkForPerson && person.inScriptOverride) ||
      person.inFreeformMotion ||
      person.isJumping ||
      person.isSmoking ||
      person.carriedItem !== 'none'
    ) {
      return false;
    }
    if (!activeQuirkForPerson && this.isAgentBusyElsewhere(person, agents)) return false;

    const wardrobe = this.findWardrobe(registry);
    if (!wardrobe) return false;
    const slots = registry.resolveSlots(wardrobe, 'human');
    const slot = slots[0];
    if (!slot) return false;

    if (activeQuirkForPerson) {
      // Yield any micro-idle quirk cleanly now that wardrobe change is confirmed ready to launch!
      person.kandyAction = 'none';
      s.leases.release(person, 'human_micro_quirk', { stopWalk: false, resetStateToIdle: false });
      person.inScriptOverride = false;
      s.humanQuirkPhase = 'idle';
      s.humanQuirkKind = null;
      s.humanQuirkAgent = null;
      s.humanQuirkTimer = 0;
    }
    if (this.isAgentBusyElsewhere(person, agents)) return false;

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

  /** Empties the Bedroom 1 Washing Basket dirty laundry stack (used by M4 Washer & Test Harness Reset All). */
  clearDirtyHamper(callbacks?: ActivityCallbacks): void {
    this.state.dirtyHamperItems = [];
    callbacks?.setWashingBasketFill?.(0);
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

    if (s.wardrobeChangePhase !== 'idle') {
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
        if (slot) {
          person.yaw = slot.facingYaw;
        }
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
          // Turn cleanly toward the room for the joyful brisk Sims 360° spin-change!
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
          // Carry old clothes bundle to Bedroom 1 Washing Basket if we took off clothes!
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
          // No basket or walk blocked: finish cleanly right here!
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
        if (bSlot) {
          person.yaw = bSlot.facingYaw;
        }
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
        return;
      }
    }

    // Autonomous wardrobe outfit refresh (Morning/Afternoon/Evening — respectful of nighttime sleep!)
    if (!allowAutonomy || timeOfDay === 'night') return;
    if (isRoutineAutoEnabled('clothesChange')) {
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
  }
}
