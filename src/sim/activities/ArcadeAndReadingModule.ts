import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { getSlotOccupant } from '../Occupancy';
import type { WorldRegistry } from '../WorldRegistry';
import {
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type ArcadeGameOptions,
  type BookGenre,
} from './types';

const KANDY_COLOR = '#d97706';

function speakerLabel(agent: CharacterAgent): string {
  return agent.id === 'kandy' ? '👓 Kandy' : `🧑 ${agent.displayName}`;
}

function speakerColor(agent: CharacterAgent): string {
  return agent.id === 'kandy' ? KANDY_COLOR : '#0284c7';
}

const ARCADE_WIN_LINES: readonly string[] = [
  'YES!! NEW TOP SCORE!! GET IN!! 🕹️🏆',
  'BOOM!! TOP OF THE LEADERBOARD!! 🕹️🏆',
  'UNBEATABLE!! New arcade high score!! 🕹️🔥',
];

const ARCADE_MOAN_LINES: readonly string[] = [
  'ARGH!! So close to the top score... one more go! 🕹️😩',
  'NOOO!! Lost my last life on the boss! 🕹️😫',
  'Aw man, Game Over right before the high score! 🕹️😩',
];

/**
 * Manages the Living Room East Wall activities (V2.51):
 * 1. **2-Player Retro Arcade Machine**: 1P solo or 2P co-op/vs human play with joystick action & high-score cheers / moans.
 * 2. **White & Oak Bookshelf Resumable Reading**: Comics, IT Manuals, & Sport Books with periodic page flips and
 *    Coffee Table book parking + auto-resume when interrupted!
 */
export class ArcadeAndReadingModule {
  constructor(private readonly state: ActivityState) {}

  private isHumanBusyInCoreRoutine(agent: CharacterAgent): boolean {
    const s = this.state;
    if (agent.id === 'kandy') {
      if (s.toiletPhase !== 'idle') return true;
      if (s.doorPhase !== 'idle' && (s.kandySummonedForOut || s.kandySummonedForReturn)) return true;
      if (s.smokePhase !== 'idle' || s.coffeePhase !== 'idle') return true;
      if (s.laserPhase !== 'idle') return true;
      if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return true;
      if (s.kitchenRefugees.has('kandy')) return true;
    }
    if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === agent || s.arcadePlayer2 === agent)) {
      return true;
    }
    if (s.readingPhase !== 'idle' && s.readingAgent === agent) {
      return true;
    }
    return false;
  }

  /**
   * Starts a 1-Player solo OR 2-Player side-by-side session on the Living Room 2-Player Arcade Machine!
   * Works for Kandy and any other human character (e.g., future visitors like Max, Suky, Gavin, etc.).
   */
  triggerArcadeGame(
    player1: CharacterAgent,
    player2: CharacterAgent | null,
    grid: NavGrid,
    registry: WorldRegistry,
    _agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: ArcadeGameOptions
  ): boolean {
    const s = this.state;
    if (s.arcadePhase !== 'idle') return false;
    if (player1.species !== 'human') return false;
    if (
      player1.isOutdoors ||
      player1.onStairs ||
      player1.inScriptOverride ||
      player1.inFreeformMotion ||
      player1.isJumping ||
      this.isHumanBusyInCoreRoutine(player1)
    ) {
      return false;
    }

    const p2 = player2 && player2 !== player1 && player2.species === 'human' ? player2 : null;
    if (
      p2 &&
      (p2.isOutdoors ||
        p2.onStairs ||
        p2.inScriptOverride ||
        p2.inFreeformMotion ||
        p2.isJumping ||
        this.isHumanBusyInCoreRoutine(p2))
    ) {
      return false;
    }

    const arcadeObj = registry.getAll().find((o) => o.def.defId === 'arcade_machine');
    if (!arcadeObj) return false;
    const slots = registry.resolveSlots(arcadeObj, 'human');
    const slotP1 = slots.find((sl) => sl.slotId === 'play_arcade_p1') ?? slots[0];
    const slotP2 = slots.find((sl) => sl.slotId === 'play_arcade_p2') ?? slots[1];
    if (!slotP1) return false;
    if (p2 && !slotP2) return false;

    if (getSlotOccupant(slotP1, allAgents, player1.id, true)) return false;
    if (p2 && slotP2 && getSlotOccupant(slotP2, allAgents, p2.id, true)) return false;

    // Acquire leases BEFORE mutating movement or state!
    if (
      !s.leases.tryAcquire(player1, {
        ownerId: 'arcade_game',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownArcadeGame(grid, allAgents),
      })
    ) {
      return false;
    }
    if (p2) {
      if (
        !s.leases.tryAcquire(p2, {
          ownerId: 'arcade_game',
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.teardownArcadeGame(grid, allAgents),
        })
      ) {
        s.leases.release(player1, 'arcade_game');
        return false;
      }
    }

    if (player1.getActiveSlot()) player1.vacateActiveSlot(grid, allAgents);
    if (p2?.getActiveSlot()) p2.vacateActiveSlot(grid, allAgents);

    if (!player1.goToSlot(grid, slotP1, allAgents)) {
      s.leases.release(player1, 'arcade_game');
      if (p2) s.leases.release(p2, 'arcade_game');
      return false;
    }
    if (p2 && slotP2 && !p2.goToSlot(grid, slotP2, allAgents)) {
      player1.releaseScriptSafely();
      s.leases.release(player1, 'arcade_game');
      s.leases.release(p2, 'arcade_game');
      return false;
    }

    player1.statusLabel = p2
      ? `Heading to 2P Arcade with ${p2.displayName} 🕹️`
      : 'Heading to the Arcade Machine 🕹️';
    if (p2) {
      p2.statusLabel = `Heading to 2P Arcade with ${player1.displayName} 🕹️`;
    }

    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));
    s.arcadePlayer1 = player1;
    s.arcadePlayer2 = p2;
    s.arcadeOutcome = options?.forcedOutcome ?? (Math.random() < 0.45 ? 'high_score' : 'moan');
    s.arcadeTimer = 0;
    s.arcadeBeepTimer = 0.6;
    s.arcadeRepathRetries = 0;
    s.arcadeHardTimeout = Math.ceil(38 / speedFactor);
    s.arcadePhase = 'walking';

    recordSimTrace('routine', `🕹️ Arcade (${p2 ? '2P' : '1P'}) started`);
    callbacks.showBubble(
      player1.id,
      speakerLabel(player1),
      speakerColor(player1),
      p2
        ? `Come on ${p2.displayName} — 2-player arcade showdown!! 🕹️`
        : 'Fancy a quick go on the arcade machine! 🕹️',
      2.6
    );
    return true;
  }

  teardownArcadeGame(
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    if (s.arcadePhase === 'idle' && !s.arcadePlayer1 && !s.arcadePlayer2) return;

    const p1 = s.arcadePlayer1;
    const p2 = s.arcadePlayer2;
    s.arcadePhase = 'idle';
    s.arcadePlayer1 = null;
    s.arcadePlayer2 = null;
    s.arcadeTimer = 0;
    s.arcadeBeepTimer = 0;
    s.arcadeHardTimeout = 0;
    s.arcadeRepathRetries = 0;

    for (const player of [p1, p2]) {
      if (!player) continue;
      player.kandyAction = 'none';
      if (grid && allAgents && player.getActiveSlot()?.defId === 'arcade_machine') {
        player.vacateActiveSlot(grid, allAgents);
      }
      player.releaseScriptSafely();
      s.leases.release(player, 'arcade_game');
    }
  }

  updateArcadeGame(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAuto: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;

    if (s.arcadePhase === 'idle') {
      if (
        allowAuto &&
        isRoutineAutoEnabled('arcadeGame') &&
        s.arcadeCooldown <= 0 &&
        timeOfDay !== 'night' &&
        !s.isAgentReservedForManual('kandy') &&
        !s.pausedReading
      ) {
        // Optional 2P partner if another human visitor is indoors & free in the Living Room!
        const partner =
          allAgents.find(
            (a) =>
              a !== agents.kandy &&
              a.species === 'human' &&
              !a.isOutdoors &&
              !a.onStairs &&
              !a.inScriptOverride &&
              a.floor === 0 &&
              !s.isAgentReservedForManual(a.id)
          ) ?? null;

        const started = this.triggerArcadeGame(
          agents.kandy,
          partner,
          grid,
          registry,
          agents,
          allAgents,
          callbacks
        );
        if (!started) {
          s.arcadeCooldown = 20;
        }
      }
      return;
    }

    const p1 = s.arcadePlayer1;
    const p2 = s.arcadePlayer2;
    if (!p1) {
      this.teardownArcadeGame(grid, allAgents);
      return;
    }

    s.arcadeHardTimeout -= dt;
    if (s.arcadeHardTimeout <= 0) {
      this.teardownArcadeGame(grid, allAgents);
      return;
    }

    if (s.arcadePhase === 'walking') {
      const p1Arrived = !p1.onStairs && p1.path.length === 0 && p1.getActiveSlot()?.defId === 'arcade_machine';
      const p2Arrived =
        !p2 || (!p2.onStairs && p2.path.length === 0 && p2.getActiveSlot()?.defId === 'arcade_machine');

      const p1StoppedShort = !p1.onStairs && p1.path.length === 0 && !p1Arrived;
      const p2StoppedShort = Boolean(p2 && !p2.onStairs && p2.path.length === 0 && !p2Arrived);

      if (p1StoppedShort || p2StoppedShort) {
        if (s.arcadeRepathRetries < 3) {
          s.arcadeRepathRetries++;
          const arcadeObj = registry.getAll().find((o) => o.def.defId === 'arcade_machine');
          const slots = arcadeObj ? registry.resolveSlots(arcadeObj, 'human') : [];
          const slotP1 = slots.find((sl) => sl.slotId === 'play_arcade_p1') ?? slots[0];
          const slotP2 = slots.find((sl) => sl.slotId === 'play_arcade_p2') ?? slots[1];
          if (p1StoppedShort && slotP1) p1.goToSlot(grid, slotP1, allAgents);
          if (p2 && p2StoppedShort && slotP2) p2.goToSlot(grid, slotP2, allAgents);
          return;
        }
        this.teardownArcadeGame(grid, allAgents);
        return;
      }

      if (p1Arrived && p2Arrived) {
        const playDur = scaledDuration(getSimConfig().durations.arcadePlaySec, 3.0);
        s.arcadePhase = 'playing';
        s.arcadeTimer = playDur;
        s.arcadeBeepTimer = 0.25;
        s.arcadeHardTimeout = playDur + 16;

        p1.inScriptOverride = true;
        p1.state = 'standing_use';
        p1.kandyAction = 'play_arcade';
        p1.statusLabel = p2 ? `2P Arcade vs ${p2.displayName}! 🕹️` : 'Playing Retro Arcade! 🕹️';
        if (p2) {
          p2.inScriptOverride = true;
          p2.state = 'standing_use';
          p2.kandyAction = 'play_arcade';
          p2.statusLabel = `2P Arcade vs ${p1.displayName}! 🕹️`;
        }
        callbacks.playSound?.('arcade_beep');
      }
      return;
    }

    if (s.arcadePhase === 'playing') {
      s.arcadeTimer -= dt;
      s.arcadeBeepTimer -= dt;
      if (s.arcadeBeepTimer <= 0) {
        s.arcadeBeepTimer = 2.4;
        callbacks.playSound?.('arcade_beep');
      }

      if (s.arcadeTimer <= 0) {
        const reactDur = scaledDuration(2.8, 1.2);
        s.arcadePhase = 'reacting';
        s.arcadeTimer = reactDur;
        s.arcadeHardTimeout = reactDur + 8;

        const isWin = s.arcadeOutcome === 'high_score';
        if (isWin) {
          p1.kandyAction = 'arcade_cheer';
          p1.statusLabel = 'NEW HIGH SCORE!! 🕹️🏆';
          const winLine = ARCADE_WIN_LINES[Math.floor(Math.random() * ARCADE_WIN_LINES.length)];
          callbacks.showBubble(p1.id, speakerLabel(p1), speakerColor(p1), winLine, 3.4);
          callbacks.playSound?.('arcade_cheer');
          if (p2) {
            p2.kandyAction = 'arcade_moan';
            p2.statusLabel = 'Demanding a 2P rematch! 🕹️😤';
            callbacks.showBubble(
              p2.id,
              speakerLabel(p2),
              speakerColor(p2),
              `No way ${p1.displayName} — rematch right now!! 🕹️😤`,
              3.2
            );
          }
        } else {
          p1.kandyAction = 'arcade_moan';
          p1.statusLabel = 'Game Over! So close... 🕹️😩';
          const moanLine = ARCADE_MOAN_LINES[Math.floor(Math.random() * ARCADE_MOAN_LINES.length)];
          callbacks.showBubble(p1.id, speakerLabel(p1), speakerColor(p1), moanLine, 3.4);
          callbacks.playSound?.('arcade_moan');
          if (p2) {
            p2.kandyAction = 'arcade_cheer';
            p2.statusLabel = '2P Arcade Winner!! 🕹️🏆';
            callbacks.showBubble(
              p2.id,
              speakerLabel(p2),
              speakerColor(p2),
              'HAHA!! Top score is MINE!! 🕹️🏆',
              3.2
            );
          }
        }
      }
      return;
    }

    if (s.arcadePhase === 'reacting') {
      s.arcadeTimer -= dt;
      if (s.arcadeTimer <= 0) {
        s.arcadeCooldown = sampleRoutineCooldown('arcadeGame', 1.2);
        this.teardownArcadeGame(grid, allAgents);
      }
    }
  }

  // ==================== TASK 3 PLACEHOLDER HOOKS (IMPLEMENTED VIA TDD NEXT) ====================
  triggerReadingBook(
    _reader: CharacterAgent,
    _genre: BookGenre | undefined,
    _grid: NavGrid,
    _registry: WorldRegistry,
    _agents: ActivityAgents,
    _allAgents: readonly CharacterAgent[],
    _callbacks: ActivityCallbacks
  ): boolean {
    return false;
  }

  pauseReadingForInterruption(
    _registry: WorldRegistry,
    _callbacks: ActivityCallbacks,
    _grid?: NavGrid,
    _allAgents?: readonly CharacterAgent[]
  ): void {
    // Implemented in Task 3
  }

  teardownReading(
    callbacks: ActivityCallbacks,
    clearPaused: boolean,
    _grid?: NavGrid,
    _allAgents?: readonly CharacterAgent[]
  ): void {
    if (clearPaused) {
      this.state.pausedReading = null;
      callbacks.setParkedBookVFX?.(null);
    }
  }

  updateReadingBook(
    _dt: number,
    _grid: NavGrid,
    _registry: WorldRegistry,
    _agents: ActivityAgents,
    _allAgents: readonly CharacterAgent[],
    _allowAuto: boolean,
    _timeOfDay: TimeOfDay,
    _callbacks: ActivityCallbacks
  ): void {
    // Implemented in Task 3
  }
}
