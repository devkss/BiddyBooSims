import type { SoundEffectId } from '../audio/SoundEngine';
import type { TileCoord } from '../config/houseLayout';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../config/simConfig';
import { AgentLeaseManager, LOCK_PRIORITY } from './AgentLeaseManager';
import type { CharacterAgent } from './CharacterAgent';
import type { NavGrid } from './NavGrid';
import {
  findNearestUnoccupiedOpenIdleTile,
  getSlotOccupant,
  isTileOccupiedByPeer,
} from './Occupancy';
import type { WorldRegistry } from './WorldRegistry';

export interface PetBubbleCallback {
  (speakerId: string, speakerLabel: string, accentColor: string, text: string, durationSec?: number): void;
}

type BowlGuardPhase = 'idle' | 'billie_approaching' | 'staring_down' | 'billie_holding';

/**
 * Coordinates signature household pet AI scripts cleanly with bulletproof teardown:
 * 1. Billie Bowl Guardian: catches Milo sneaking food from the cat bowls (`pet_bowls`),
 *    marches over, glares stoically ("HMPH."), and sends Milo back to his own turquoise bowl!
 * 2. Raja & Milo Best-Pals Play-Chase: energetic indoor tag / zoomies around the furniture!
 */
export class PetBehaviorDirector {
  private readonly leases: AgentLeaseManager;
  private bowlGuardPhase: BowlGuardPhase = 'idle';
  private bowlGuardTimer = 0;
  private bowlGuardCooldown = 0;
  private bowlGuardHardTimeout = 0;

  constructor(leases: AgentLeaseManager = new AgentLeaseManager()) {
    this.leases = leases;
  }

  private playActive = false;
  private playRemaining = 0;
  private playNextDashTimer = 0;
  private playCooldown = 10.0; // Spark their first play burst ~10s after load!
  private playLeaderId: 'raja' | 'milo' = 'milo';
  private playRajaScore = 0;
  private playMiloScore = 0;
  private playTagCooldown = 0;
  private playRajaLeapTimer = 0.6;
  private playMiloLeapTimer = 0.9;
  private playRound = 0;

  get isBowlGuardActive(): boolean {
    return this.bowlGuardPhase !== 'idle';
  }

  get isPlayChaseActive(): boolean {
    return this.playActive;
  }

  /**
   * Adds staggered post-scene / post-Build-Mode grace cooldowns so pet chases and bowl
   * interceptions resume smoothly instead of firing on frame 0.
   */
  applyPostSceneGrace(baseSec = 3.5): void {
    const b = Math.max(1.5, baseSec);
    this.bowlGuardCooldown = Math.max(this.bowlGuardCooldown, b);
    this.playCooldown = Math.max(this.playCooldown, b + 2.0);
  }

  getCooldownSnapshot(): { bowlGuard: number; play: number } {
    return { bowlGuard: this.bowlGuardCooldown, play: this.playCooldown };
  }

  zeroCooldowns(): void {
    this.bowlGuardCooldown = 0;
    this.playCooldown = 0;
  }

  /**
   * Forces an immediate teardown of any active pet scripts (e.g., if furniture is removed
   * or a user clicks to manually command one of the pets).
   */
  cancelAll(billie: CharacterAgent, milo: CharacterAgent, raja: CharacterAgent): void {
    if (this.bowlGuardPhase !== 'idle') {
      this.teardownBowlGuard(billie, milo);
    }
    if (this.playActive) {
      this.teardownPlayChase(raja, milo);
    }
  }

  /** Cancels ONLY an active Raja + Milo zoomies play-chase without ever touching Billie's state! */
  cancelPlayChase(raja: CharacterAgent, milo: CharacterAgent): void {
    if (this.playActive) {
      this.teardownPlayChase(raja, milo);
      this.playCooldown = Math.max(this.playCooldown, 8.0);
    }
  }

  cancelPlayForUserCommand(agentId: string, raja: CharacterAgent, milo: CharacterAgent): void {
    if (this.playActive && (agentId === 'raja' || agentId === 'milo')) {
      this.teardownPlayChase(raja, milo);
    }
  }

  /** Cancels any active pet behavior script involving `agentId` cleanly before a manual player click. */
  cancelForAgent(
    agentId: string,
    billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent
  ): void {
    if (this.playActive && (agentId === 'raja' || agentId === 'milo')) {
      this.teardownPlayChase(raja, milo);
    }
    if (
      this.bowlGuardPhase !== 'idle' &&
      (agentId === 'billie' || (agentId === 'milo' && this.leases.isOwnedBy(milo, 'bowl_guard')))
    ) {
      this.teardownBowlGuard(billie, milo);
    }
  }

  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent,
    autonomyEnabled: boolean,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[] = [billie, milo, raja],
    playSound?: (id: SoundEffectId) => void,
    isAgentReservedForManual?: (agentId: string) => boolean
  ): void {
    if (this.bowlGuardCooldown > 0) this.bowlGuardCooldown -= dt;
    if (this.playCooldown > 0) this.playCooldown -= dt;

    this.updateBowlGuardian(dt, grid, registry, billie, milo, raja, showBubble, allAgents, playSound);
    if (autonomyEnabled) {
      this.updateRajaMiloPlay(
        dt,
        grid,
        billie,
        milo,
        raja,
        showBubble,
        allAgents,
        playSound,
        isAgentReservedForManual
      );
    } else if (this.playActive) {
      // Never leave Raja & Milo soft-locked in scriptOverride / 1.72x speed when Autonomy is toggled OFF!
      this.teardownPlayChase(raja, milo);
    }
  }

  private updateBowlGuardian(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[],
    playSound?: (id: SoundEffectId) => void
  ): void {
    const miloEatingCatBowl =
      milo.state === 'eating' && milo.getActiveSlot()?.defId === 'pet_bowls';

    // 1. Trigger Billie interception when Milo sneaks from cat bowls (only when Billie is on Floor 0!)
    if (this.bowlGuardPhase === 'idle') {
      if (
        isRoutineAutoEnabled('bowlGuard') &&
        miloEatingCatBowl &&
        this.bowlGuardCooldown <= 0 &&
        !billie.onStairs &&
        billie.floor === 0 &&
        !billie.isOutdoors &&
        !milo.isOutdoors &&
        !billie.inFreeformMotion &&
        !milo.inFreeformMotion &&
        !billie.inScriptOverride &&
        !milo.inScriptOverride
      ) {
        // Cancel Raja-Milo play if it somehow overlapped
        if (this.playActive) this.teardownPlayChase(raja, milo);

        const miloTile = milo.getCurrentTile();
        const interceptTile =
          this.findAdjacentOpenTile(grid, miloTile, 2, allAgents, billie.id) ?? miloTile;
        const ok = billie.walkToTile(grid, interceptTile, 'Marching to warn Milo!', allAgents);
        if (ok) {
          const gotBillie = this.leases.tryAcquire(billie, {
            ownerId: 'bowl_guard',
            priority: LOCK_PRIORITY.guard,
            onPreempt: () => this.teardownBowlGuard(billie, milo),
          });
          const gotMilo =
            gotBillie &&
            this.leases.tryAcquire(milo, {
              ownerId: 'bowl_guard',
              priority: LOCK_PRIORITY.guard,
              onPreempt: () => this.teardownBowlGuard(billie, milo),
            });
          if (!gotMilo) {
            this.leases.release(billie, 'bowl_guard');
            return;
          }
          this.bowlGuardPhase = 'billie_approaching';
          this.bowlGuardHardTimeout = 16.0;
          milo.statusLabel = 'Sneaking cat biscuits!';
          showBubble('milo', '🎀 Milo', '#0d9488', 'Ooh, sneaky cat biscuits! 🎀', 2.4);
          showBubble('billie', '👼 Billie', '#334155', 'HMPH. Not on my watch.', 2.6);
          playSound?.('meow_billie');
        }
      }
      return;
    }

    // Hard safety timeout so neither Billie nor Milo can ever get stuck
    this.bowlGuardHardTimeout -= dt;
    if (this.bowlGuardHardTimeout <= 0) {
      this.teardownBowlGuard(billie, milo);
      return;
    }

    // 2. Billie marching over to the cat bowls
    if (this.bowlGuardPhase === 'billie_approaching') {
      if (!miloEatingCatBowl) {
        // Milo already bolted or was redirected by player
        this.teardownBowlGuard(billie, milo);
        return;
      }

      const dist = Math.hypot(
        billie.position.x - milo.position.x,
        billie.position.z - milo.position.z
      );
      const arrived =
        billie.floor === milo.floor && (dist <= 1.25 || billie.path.length === 0);

      if (arrived) {
        billie.stopWalking(false);
        billie.state = 'talking';
        billie.statusLabel = 'Warning Milo off!';
        billie.faceToward(milo.position);
        milo.faceToward(billie.position);
        showBubble(
          'billie',
          '👼 Billie',
          '#334155',
          'HMPH. Back away from the cat bowls. 👼',
          2.8
        );
        this.bowlGuardPhase = 'staring_down';
        this.bowlGuardTimer = 1.45;
      }
      return;
    }

    // 3. Stoic glare standoff -> send Milo scurrying to his own turquoise bowl!
    if (this.bowlGuardPhase === 'staring_down') {
      billie.faceToward(milo.position);
      this.bowlGuardTimer -= dt;
      if (this.bowlGuardTimer <= 0) {
        this.leases.release(milo, 'bowl_guard', { stopWalk: false, resetStateToIdle: false });
        showBubble(
          'milo',
          '🎀 Milo',
          '#0d9488',
          'YIP!! Going to my own turquoise bowl! 🎀',
          2.8
        );
        playSound?.('bark_milo');
        this.sendMiloToOwnSpot(grid, registry, milo, allAgents);
        billie.statusLabel = 'Guarding the cat bowls';
        this.bowlGuardPhase = 'billie_holding';
        this.bowlGuardTimer = 2.0;
      }
      return;
    }

    // 4. Billie holds guard briefly, then strolls cleanly into open floor space & releases back to normal AI
    if (this.bowlGuardPhase === 'billie_holding') {
      this.bowlGuardTimer -= dt;
      if (this.bowlGuardTimer <= 0) {
        showBubble('billie', '👼 Billie', '#334155', 'Mrow. Bowls secured.', 2.2);
        playSound?.('meow_billie');
        this.teardownBowlGuard(billie, milo);
        const billieTile = billie.getCurrentTile();
        if (!grid.isOpenIdleTile(billieTile.floor, billieTile.x, billieTile.z)) {
          const openSpot = findNearestUnoccupiedOpenIdleTile(
            grid,
            billieTile,
            allAgents,
            billie.id,
            6
          );
          if (openSpot) {
            billie.walkToTile(grid, openSpot, 'Strolling away from bowls', allAgents);
          }
        }
        this.bowlGuardCooldown = sampleRoutineCooldown('bowlGuard', 0.2);
      }
    }
  }

  private sendMiloToOwnSpot(
    grid: NavGrid,
    registry: WorldRegistry,
    milo: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): void {
    // Prefer Milo's own turquoise bowl (`milo_corner`), else plaid blanket (`milo_blanket`), else open floor
    const allObjs = registry.getAll();
    const ownBowl = allObjs.find((o) => o.def.defId === 'milo_corner');
    if (ownBowl) {
      const slots = registry
        .resolveSlots(ownBowl, 'dog')
        .filter((s) => !getSlotOccupant(s, allAgents, milo.id, true));
      if (slots.length > 0 && milo.goToSlot(grid, slots[0], allAgents)) {
        milo.statusLabel = 'Retreating to own bowl!';
        return;
      }
    }
    const blanket = allObjs.find((o) => o.def.defId === 'milo_blanket');
    if (blanket) {
      const slots = registry
        .resolveSlots(blanket, 'dog')
        .filter((s) => !getSlotOccupant(s, allAgents, milo.id, true));
      if (slots.length > 0 && milo.goToSlot(grid, slots[0], allAgents)) {
        milo.statusLabel = 'Scurrying to plaid blanket!';
        return;
      }
    }
    const safeTile = this.pickOpenFloorTile(grid, milo.floor, milo.getCurrentTile(), 4, allAgents, milo.id);
    if (safeTile) {
      milo.walkToTile(grid, safeTile, 'Retreating from Billie!', allAgents);
    }
  }

  private teardownBowlGuard(billie: CharacterAgent, milo: CharacterAgent): void {
    const hadBowlGuard = this.bowlGuardPhase !== 'idle';
    const miloCouldBeOwned = hadBowlGuard && this.bowlGuardPhase !== 'billie_holding';
    this.bowlGuardPhase = 'idle';
    this.bowlGuardTimer = 0;
    this.bowlGuardHardTimeout = 0;
    // Owner-scoped release: releasing Milo is a guaranteed no-op if Bowl Guard already
    // released him during `billie_holding` and Milo started Tug-of-War or Cat Flap!
    // Fallback `releaseScriptSafely()` runs when a pet was just preempted (`!hasLease`).
    if (!this.leases.release(billie, 'bowl_guard') && hadBowlGuard && !this.leases.hasLease(billie)) {
      billie.releaseScriptSafely();
    }
    if (!this.leases.release(milo, 'bowl_guard') && miloCouldBeOwned && !this.leases.hasLease(milo)) {
      milo.releaseScriptSafely();
    }
  }

  /**
   * Starts an energetic competitive Raja vs. Milo best-pals zoomies race with role-swapping tags & leaps!
   */
  triggerPlayChase(
    grid: NavGrid,
    raja: CharacterAgent,
    milo: CharacterAgent,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[] = [raja, milo],
    playSound?: (id: SoundEffectId) => void,
    allowNapping = false
  ): boolean {
    if (
      this.playActive ||
      this.bowlGuardPhase !== 'idle' ||
      raja.onStairs ||
      milo.onStairs ||
      raja.isOutdoors ||
      milo.isOutdoors ||
      raja.inFreeformMotion ||
      milo.inFreeformMotion ||
      raja.isJumping ||
      milo.isJumping ||
      (!allowNapping && (raja.state === 'napping' || milo.state === 'napping')) ||
      raja.inScriptOverride ||
      milo.inScriptOverride ||
      raja.floor !== milo.floor
    ) {
      return false;
    }

    const gotRaja = this.leases.tryAcquire(raja, {
      ownerId: 'play_chase',
      priority: LOCK_PRIORITY.social,
      onPreempt: () => this.teardownPlayChase(raja, milo),
    });
    const gotMilo =
      gotRaja &&
      this.leases.tryAcquire(milo, {
        ownerId: 'play_chase',
        priority: LOCK_PRIORITY.social,
        onPreempt: () => this.teardownPlayChase(raja, milo),
      });
    if (!gotMilo) {
      this.leases.release(raja, 'play_chase');
      return false;
    }

    if (raja.getActiveSlot()) raja.vacateActiveSlot(grid, allAgents);
    if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);

    this.playActive = true;
    this.playRemaining = scaledDuration(getSimConfig().durations.playChaseSec, 2.5);
    recordSimTrace('routine', 'Raja + Milo Tag Zoomies started');
    this.playNextDashTimer = 0;
    this.playLeaderId = Math.random() < 0.5 ? 'milo' : 'raja';
    this.playRajaScore = 0;
    this.playMiloScore = 0;
    this.playTagCooldown = 1.4;
    this.playRajaLeapTimer = 0.45;
    this.playMiloLeapTimer = 0.7;
    this.playRound = 0;

    raja.speedMultiplier = 1.72;
    milo.speedMultiplier = 1.72;
    raja.triggerPlayLeap(0.36, 0.4);
    milo.triggerPlayLeap(0.32, 0.38);

    if (this.playLeaderId === 'raja') {
      showBubble('raja', '👼 Raja', '#ca8a04', 'First across the room wins! EAT MY DUST, MILO!! ⚡👼', 2.6);
      showBubble('milo', '🎀 Milo', '#0d9488', 'YIP!! Not a chance — TURBO CHIHUAHUA MODE!! 🎀💨', 2.6);
    } else {
      showBubble('milo', '🎀 Milo', '#0d9488', 'YIP!! Bet you cannot catch me, Raja!! 🎀💨', 2.6);
      showBubble('raja', '👼 Raja', '#ca8a04', 'OH IT IS ON!! Watch these flying paws!! ⚡👼', 2.6);
    }
    playSound?.('meow_raja');
    playSound?.('bark_milo');
    return true;
  }

  private updateRajaMiloPlay(
    dt: number,
    grid: NavGrid,
    _billie: CharacterAgent,
    milo: CharacterAgent,
    raja: CharacterAgent,
    showBubble: PetBubbleCallback,
    allAgents: readonly CharacterAgent[],
    playSound?: (id: SoundEffectId) => void,
    isAgentReservedForManual?: (agentId: string) => boolean
  ): void {
    if (this.bowlGuardPhase !== 'idle') return;

    if (!this.playActive) {
      const sameRoomDist = Math.hypot(
        raja.position.x - milo.position.x,
        raja.position.z - milo.position.z
      );
      const reservedForManual = Boolean(
        isAgentReservedForManual?.('raja') || isAgentReservedForManual?.('milo')
      );
      if (
        !reservedForManual &&
        isRoutineAutoEnabled('playChase') &&
        this.playCooldown <= 0 &&
        raja.floor === milo.floor &&
        raja.currentRoom === milo.currentRoom &&
        sameRoomDist <= 5.2
      ) {
        this.triggerPlayChase(grid, raja, milo, showBubble, allAgents, playSound);
      }
      return;
    }

    this.playRemaining -= dt;
    // Safety invariant: if either pet became outdoors/freeform or lost script ownership, stop cleanly
    // without wiping overrides on whichever pet was taken over by an outdoor/freeform routine.
    if (
      raja.isOutdoors ||
      milo.isOutdoors ||
      raja.inFreeformMotion ||
      milo.inFreeformMotion ||
      !this.leases.isOwnedBy(raja, 'play_chase') ||
      !this.leases.isOwnedBy(milo, 'play_chase')
    ) {
      this.teardownPlayChase(raja, milo);
      this.playCooldown = sampleRoutineCooldown('playChase', 0.45);
      return;
    }
    if (this.playRemaining <= 0 || raja.floor !== milo.floor) {
      // Friendly competitive photo-finish banter + celebratory hop!
      raja.triggerPlayLeap(0.34, 0.4);
      milo.triggerPlayLeap(0.32, 0.38);
      if (this.playRajaScore > this.playMiloScore) {
        showBubble(
          'raja',
          '👼 Raja',
          '#ca8a04',
          `PHOTO FINISH!! Raja wins ${this.playRajaScore}–${this.playMiloScore}! Rematch anytime, pal! 🏆👼`,
          2.9
        );
        showBubble('milo', '🎀 Milo', '#0d9488', 'YIP!! Only by ONE whisker — next race is MINE!! 🎀', 2.7);
      } else if (this.playMiloScore > this.playRajaScore) {
        showBubble(
          'milo',
          '🎀 Milo',
          '#0d9488',
          `TA-DA!! Milo wins ${this.playMiloScore}–${this.playRajaScore}!! Fastest paws in the house!! 🏆🎀`,
          2.9
        );
        showBubble('raja', '👼 Raja', '#ca8a04', 'Whoa — alright, tiny rocket, I demand a rematch!! 👼', 2.7);
      } else {
        showBubble('raja', '👼 Raja', '#ca8a04', 'DEAD HEAT!! Best-pal co-champions!! 🏆👼', 2.6);
        showBubble('milo', '🎀 Milo', '#0d9488', 'TA-DA!! Best pal zoomies race EVER!! 🏆🎀', 2.6);
      }
      playSound?.('meow_raja');
      playSound?.('bark_milo');
      this.teardownPlayChase(raja, milo);
      this.playCooldown = sampleRoutineCooldown('playChase', 0.45);
      return;
    }

    // Keep turbo zoomie speed active throughout the race
    raja.speedMultiplier = 1.72;
    milo.speedMultiplier = 1.72;

    // Periodic energetic mid-sprint leaps so both pets bound excitedly around the furniture!
    this.playRajaLeapTimer -= dt;
    if (this.playRajaLeapTimer <= 0 && raja.speed > 0.9) {
      raja.triggerPlayLeap(0.3 + Math.random() * 0.12, 0.4);
      this.playRajaLeapTimer = 0.95 + Math.random() * 0.7;
    }
    this.playMiloLeapTimer -= dt;
    if (this.playMiloLeapTimer <= 0 && milo.speed > 0.9) {
      milo.triggerPlayLeap(0.26 + Math.random() * 0.11, 0.38);
      this.playMiloLeapTimer = 0.9 + Math.random() * 0.65;
    }

    // Competitive Overtake / Tag detection: when the chaser closes in, leap past & swap roles!
    if (this.playTagCooldown > 0) this.playTagCooldown -= dt;
    const pairDist = Math.hypot(raja.position.x - milo.position.x, raja.position.z - milo.position.z);
    if (this.playTagCooldown <= 0 && pairDist <= 0.95) {
      this.playTagCooldown = 2.0;
      this.playRound++;
      if (this.playLeaderId === 'milo') {
        this.playLeaderId = 'raja';
        this.playRajaScore++;
        raja.triggerPlayLeap(0.42, 0.44);
        milo.triggerPlayLeap(0.3, 0.36);
        showBubble(
          'raja',
          '👼 Raja',
          '#ca8a04',
          this.playRound % 2 === 1
            ? 'BOING!! Overtook you, tiny legs!! My turn to lead!! ⚡👼'
            : 'TAG!! Watch this flying leap — beat THAT, Milo!! 👼💨',
          2.3
        );
        playSound?.('meow_raja');
      } else {
        this.playLeaderId = 'milo';
        this.playMiloScore++;
        milo.triggerPlayLeap(0.38, 0.42);
        raja.triggerPlayLeap(0.32, 0.38);
        showBubble(
          'milo',
          '🎀 Milo',
          '#0d9488',
          this.playRound % 2 === 1
            ? 'HA!! BOUNCE PASS!! Too slow, fluffy tail!! 🎀💨'
            : 'YIP!! TAG — YOU ARE IT!! Catch the turbo Chihuahua!! 🎀⚡',
          2.3
        );
        playSound?.('bark_milo');
      }
      this.playNextDashTimer = 0;
    }

    const leader = this.playLeaderId === 'raja' ? raja : milo;
    const chaser = this.playLeaderId === 'raja' ? milo : raja;

    this.playNextDashTimer -= dt;
    if (this.playNextDashTimer <= 0 || leader.path.length === 0) {
      const target = this.pickOpenFloorTile(grid, leader.floor, leader.getCurrentTile(), 5, allAgents, leader.id);
      if (target) {
        leader.walkToTile(
          grid,
          target,
          leader.id === 'raja' ? 'Leading the zoomies race! ⚡' : 'Leading the zoomies race! 🎀',
          allAgents
        );
        const chaseSpot =
          this.findAdjacentOpenTile(grid, target, 2, allAgents, chaser.id) ?? target;
        chaser.walkToTile(
          grid,
          chaseSpot,
          chaser.id === 'raja' ? 'Sprinting to overtake Milo! ⚡' : 'Sprinting to overtake Raja! 🎀',
          allAgents
        );
        // Preserve turbo zoomie boost right after issuing sprint leg
        raja.speedMultiplier = 1.72;
        milo.speedMultiplier = 1.72;
      }
      this.playNextDashTimer = 1.3;
    }
  }

  private teardownPlayChase(raja: CharacterAgent, milo: CharacterAgent): void {
    const wasActive = this.playActive;
    this.playActive = false;
    this.playRemaining = 0;
    this.playNextDashTimer = 0;
    this.playTagCooldown = 0;
    for (const pet of [raja, milo]) {
      const canResetOverride = !pet.isOutdoors && !pet.inFreeformMotion;
      const released = this.leases.release(pet, 'play_chase', {
        clearOverride: canResetOverride,
        stopWalk: false,
        resetStateToIdle: false,
      });
      const wasPreempted = !released && wasActive && !this.leases.hasLease(pet);
      if (released || wasPreempted) {
        pet.speedMultiplier = 1.0;
        if (wasPreempted && canResetOverride) {
          pet.releaseScriptSafely({ stopWalk: false, resetStateToIdle: false });
        }
      }
    }
  }

  private findAdjacentOpenTile(
    grid: NavGrid,
    center: TileCoord,
    radius: number,
    peers: readonly CharacterAgent[] = [],
    selfId?: string
  ): TileCoord | null {
    const candidates: TileCoord[] = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.hypot(dx, dz);
        if (dist < 1 || dist > radius + 0.2) continue;
        const nx = center.x + dx;
        const nz = center.z + dz;
        if (grid.isWalkable(center.floor, nx, nz)) {
          const tile: TileCoord = { floor: center.floor, x: nx, z: nz };
          if (!isTileOccupiedByPeer(tile, peers, selfId, 0.95)) {
            candidates.push(tile);
          }
        }
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) =>
        grid.getProximityPenalty(a.floor, a.x, a.z) -
        grid.getProximityPenalty(b.floor, b.x, b.z)
    );
    return candidates[0];
  }

  private pickOpenFloorTile(
    grid: NavGrid,
    floor: 0 | 1,
    awayFrom: TileCoord,
    minDistTiles: number,
    peers: readonly CharacterAgent[] = [],
    selfId?: string
  ): TileCoord | null {
    const all = grid.getAllWalkableTiles(floor);
    const free = all.filter((t) => !isTileOccupiedByPeer(t, peers, selfId, 1.15));
    const base = free.length > 0 ? free : all;
    const strictOpenFar = base.filter(
      (t) =>
        grid.isOpenIdleTile(t.floor, t.x, t.z) &&
        Math.hypot(t.x - awayFrom.x, t.z - awayFrom.z) >= minDistTiles
    );
    const strictOpenAny = base.filter((t) => grid.isOpenIdleTile(t.floor, t.x, t.z));
    const pool =
      strictOpenFar.length > 0
        ? strictOpenFar
        : strictOpenAny.length > 0
          ? strictOpenAny
          : base;
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }
}
