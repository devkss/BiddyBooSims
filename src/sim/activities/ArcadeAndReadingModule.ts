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
import { simRandom } from '../rng';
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
  'BOOM!! TOP SCORE ON THE LEADERBOARD!! 🕹️🏆',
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
      if (s.smokePhase !== 'idle' || s.gardenSmokePhase !== 'idle' || s.coffeePhase !== 'idle') return true;
      if (s.laserPhase !== 'idle') return true;
      if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return true;
      if (s.kitchenRefugees.has('kandy')) return true;
      if (s.mealPhase !== 'idle' || s.sinkWashPhase !== 'idle') return true;
      if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return true;
      if (s.tvWatchPhase !== 'idle' || s.sofaGamingPhase !== 'idle' || s.humanQuirkPhase !== 'idle') {
        return true;
      }
      if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === agent) return true;
      if (s.raniSwatKandyActive || s.isAgentInFeatherWand('kandy')) return true;
    }
    if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === agent) return true;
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
    s.arcadeOutcome = options?.forcedOutcome ?? (simRandom() < 0.45 ? 'high_score' : 'moan');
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
        agents.kandy.state !== 'napping' &&
        !s.isAgentReservedForManual('kandy') &&
        !s.pausedReading &&
        !s.pausedMeal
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
          const winLine = ARCADE_WIN_LINES[Math.floor(simRandom() * ARCADE_WIN_LINES.length)];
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
          const moanLine = ARCADE_MOAN_LINES[Math.floor(simRandom() * ARCADE_MOAN_LINES.length)];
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
        s.arcadeCooldown = sampleRoutineCooldown('arcadeGame', 0.22);
        this.teardownArcadeGame(grid, allAgents);
      }
    }
  }

  // ==================== WHITE & OAK BOOKSHELF RESUMABLE READING ====================
  private static readonly BOOK_GENRES: readonly BookGenre[] = [
    'comic_book',
    'it_manual',
    'sport_book',
  ];

  private static readonly BOOK_LABELS: Record<BookGenre, { name: string; emoji: string; midLine: string }> = {
    comic_book: {
      name: 'comic book',
      emoji: '💥',
      midLine: 'Haha, classic comic splash page — love this issue! 💥',
    },
    it_manual: {
      name: 'IT manual',
      emoji: '💻',
      midLine: 'Ooh, neat architecture trick in this IT manual! 💻',
    },
    sport_book: {
      name: 'sport book',
      emoji: '⚽',
      midLine: 'What a match that was — proper sporting classic! ⚽',
    },
  };

  private static readonly READING_SEAT_DEFS = new Set([
    'navy_sofa',
    'navy_armchair',
    'striped_yellow_chair',
    'sihoo_office_chair',
  ]);

  private findBookshelfSlot(registry: WorldRegistry, genre: BookGenre) {
    const shelf =
      registry.getAll().find((o) => o.def.defId === 'white_oak_bookshelf') ??
      registry.getAll().find((o) => o.def.defId === 'bookcase');
    if (!shelf) return null;
    const slots = registry.resolveSlots(shelf, 'human');
    const slotKey =
      genre === 'comic_book'
        ? 'read_comic'
        : genre === 'it_manual'
          ? 'read_it_manual'
          : 'read_sport_book';
    return slots.find((sl) => sl.slotId === slotKey) ?? slots[0] ?? null;
  }

  private findReadingSeatSlot(
    registry: WorldRegistry,
    reader: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ) {
    const preferredOrder = ['navy_sofa', 'navy_armchair', 'striped_yellow_chair', 'sihoo_office_chair'];
    for (const defId of preferredOrder) {
      const objs = registry.getAll().filter((o) => o.def.defId === defId && o.floor === 0);
      for (const obj of objs) {
        const slots = registry
          .resolveSlots(obj, 'human')
          .filter((sl) => sl.posture === 'sit' && !getSlotOccupant(sl, allAgents, reader.id, true));
        if (slots.length > 0) {
          return slots[Math.floor(simRandom() * slots.length)];
        }
      }
    }
    return null;
  }

  private cacheCoffeeTablePose(registry: WorldRegistry): void {
    const table =
      registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table') ??
      registry.getAll().find((o) => o.def.defId === 'coffee_table');
    if (table) {
      this.state.readingTableCenter = registry.getWorldCenter(table);
      this.state.readingTableRot = table.rotation;
    } else {
      this.state.readingTableCenter = null;
      this.state.readingTableRot = 0;
    }
  }

  /**
   * Starts a human character taking a Comic Book, IT Manual, or Sport Book from the White & Oak Bookshelf,
   * sitting on a Living Room sofa or chair, reading with periodic page flips, and returning the book when done.
   * If interrupted mid-reading, the book is parked visibly on the Coffee Table and resumed afterward!
   */
  triggerReadingBook(
    reader: CharacterAgent,
    genre: BookGenre | undefined,
    grid: NavGrid,
    registry: WorldRegistry,
    _agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    if (s.readingPhase !== 'idle') return false;
    if (reader.species !== 'human') return false;
    if (
      reader.isOutdoors ||
      reader.onStairs ||
      reader.inScriptOverride ||
      reader.inFreeformMotion ||
      reader.isJumping ||
      this.isHumanBusyInCoreRoutine(reader)
    ) {
      return false;
    }

    const chosenGenre: BookGenre =
      genre ??
      ArcadeAndReadingModule.BOOK_GENRES[
        Math.floor(simRandom() * ArcadeAndReadingModule.BOOK_GENRES.length)
      ];
    const shelfSlot = this.findBookshelfSlot(registry, chosenGenre);
    if (!shelfSlot) return false;
    const seatSlot = this.findReadingSeatSlot(registry, reader, allAgents);
    if (!seatSlot) return false;

    if (
      !s.leases.tryAcquire(reader, {
        ownerId: 'reading_book',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.pauseReadingForInterruption(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    // Clear any stale parked book from an earlier interrupted session if starting fresh
    if (s.pausedReading) {
      s.pausedReading = null;
      callbacks.setParkedBookVFX?.(null);
    }

    if (reader.getActiveSlot()) reader.vacateActiveSlot(grid, allAgents);
    if (!reader.goToSlot(grid, shelfSlot, allAgents)) {
      s.leases.release(reader, 'reading_book');
      return false;
    }

    this.cacheCoffeeTablePose(registry);
    const meta = ArcadeAndReadingModule.BOOK_LABELS[chosenGenre];
    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));
    s.readingAgent = reader;
    s.readingGenre = chosenGenre;
    s.readingRemainingSec = scaledDuration(cfg.durations.readingSec, 6.0);
    s.readingPageFlipTimer = 2.6;
    s.readingRepathRetries = 0;
    s.readingHardTimeout = Math.ceil(36 / speedFactor);
    s.readingPhase = 'to_bookshelf';

    reader.statusLabel = `Grabbing a ${meta.name} from the bookshelf ${meta.emoji}`;
    recordSimTrace('routine', `📚 Reading (${chosenGenre}) started`);
    callbacks.showBubble(
      reader.id,
      speakerLabel(reader),
      speakerColor(reader),
      `Think I'll grab a ${meta.name} and have a quiet read. ${meta.emoji}`,
      2.6
    );
    return true;
  }

  /** Clears a parked paused-reading book for `agentId` when an explicit manual command takes over. */
  clearPausedReadingForAgent(agentId: string, callbacks: ActivityCallbacks): void {
    const s = this.state;
    if (s.pausedReading && s.pausedReading.readerId === agentId) {
      s.pausedReading = null;
      callbacks.setParkedBookVFX?.(null);
    }
  }

  /**
   * Pauses active reading on an organic interruption (Rani Door Service, Ginger Intruder, Toilet, Set Scene):
   * parks the open book visibly on the Coffee Table so the reader picks it back up and resumes once free!
   */
  pauseReadingForInterruption(
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const reader = s.readingAgent;
    if (s.readingPhase === 'idle' || !reader) return;

    const wasReturningToParkedBook =
      s.readingPhase === 'to_parked_book' && s.readingTableCenter !== null;
    const wasHoldingUnfinishedBook =
      (s.readingPhase === 'to_seat' || s.readingPhase === 'reading') &&
      s.readingRemainingSec > 1.0 &&
      s.readingTableCenter !== null;

    if (wasReturningToParkedBook) {
      // Book is already visibly parked on the Coffee Table — preserve pausedReading so it isn't orphaned!
      s.pausedReading = {
        readerId: reader.id,
        genre: s.readingGenre,
        remainingSec: Math.max(3.5, s.readingRemainingSec),
        parkedOnTable: true,
        resumeDelaySec: 1.2,
      };
    } else if (wasHoldingUnfinishedBook && s.readingTableCenter) {
      const meta = ArcadeAndReadingModule.BOOK_LABELS[s.readingGenre];
      s.pausedReading = {
        readerId: reader.id,
        genre: s.readingGenre,
        remainingSec: Math.max(3.5, s.readingRemainingSec),
        parkedOnTable: true,
        resumeDelaySec: 1.2,
      };
      callbacks.setParkedBookVFX?.(s.readingGenre, s.readingTableCenter, s.readingTableRot);
      callbacks.playSound?.('item_drop');
      callbacks.showBubble(
        reader.id,
        speakerLabel(reader),
        speakerColor(reader),
        `Popping my ${meta.name} on the table for a sec — back to it soon! ${meta.emoji}`,
        2.6
      );
    } else if (s.readingPhase === 'to_parked_book') {
      // Coffee Table vanished in Build Mode mid-walk — clear stale parked VFX cleanly.
      callbacks.setParkedBookVFX?.(null);
    }

    s.readingPhase = 'idle';
    s.readingAgent = null;
    s.readingHardTimeout = 0;
    s.readingRepathRetries = 0;

    reader.carriedItem = 'none';
    reader.kandyAction = 'none';
    if (grid && allAgents && reader.getActiveSlot()) {
      reader.vacateActiveSlot(grid, allAgents);
    }
    reader.releaseScriptSafely();
    s.leases.release(reader, 'reading_book');
  }

  /**
   * Tears down reading completely. Pass `clearPaused = true` on explicit manual override or `cancelAll`
   * so any Coffee Table parked book is hidden and the character is not forced back to reading.
   */
  teardownReading(
    callbacks: ActivityCallbacks,
    clearPaused: boolean,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const reader = s.readingAgent;

    s.readingPhase = 'idle';
    s.readingAgent = null;
    s.readingHardTimeout = 0;
    s.readingRepathRetries = 0;

    if (clearPaused) {
      s.pausedReading = null;
      callbacks.setParkedBookVFX?.(null);
    }

    if (reader) {
      reader.carriedItem = 'none';
      reader.kandyAction = 'none';
      if (grid && allAgents && reader.getActiveSlot()) {
        reader.vacateActiveSlot(grid, allAgents);
      }
      reader.releaseScriptSafely();
      s.leases.release(reader, 'reading_book');
    }
  }

  private tryResumePausedReading(
    grid: NavGrid,
    registry: WorldRegistry,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const paused = s.pausedReading;
    if (!paused || s.readingPhase !== 'idle') return false;

    const reader = allAgents.find((a) => a.id === paused.readerId);
    if (!reader) {
      s.pausedReading = null;
      callbacks.setParkedBookVFX?.(null);
      return false;
    }
    if (
      reader.isOutdoors ||
      reader.onStairs ||
      reader.inScriptOverride ||
      reader.inFreeformMotion ||
      reader.isJumping ||
      this.isHumanBusyInCoreRoutine(reader) ||
      s.leases.hasLease(reader) ||
      s.isAgentReservedForManual(reader.id)
    ) {
      return false;
    }

    if (
      !s.leases.tryAcquire(reader, {
        ownerId: 'reading_book',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.pauseReadingForInterruption(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    this.cacheCoffeeTablePose(registry);
    if (reader.getActiveSlot()) reader.vacateActiveSlot(grid, allAgents);

    const table =
      registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table') ??
      registry.getAll().find((o) => o.def.defId === 'coffee_table');
    const tableSlot = table ? registry.resolveSlots(table, 'human')[0] : null;

    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));
    const meta = ArcadeAndReadingModule.BOOK_LABELS[paused.genre];

    s.readingAgent = reader;
    s.readingGenre = paused.genre;
    s.readingRemainingSec = paused.remainingSec;
    s.readingPageFlipTimer = 2.4;
    s.readingRepathRetries = 0;
    s.readingHardTimeout = Math.ceil(36 / speedFactor);
    s.pausedReading = null;

    if (table) {
      if (tableSlot && reader.goToSlot(grid, tableSlot, allAgents)) {
        s.readingPhase = 'to_parked_book';
        reader.statusLabel = `Picking ${meta.name} back up from table ${meta.emoji}`;
        callbacks.showBubble(
          reader.id,
          speakerLabel(reader),
          speakerColor(reader),
          `Right — back to my ${meta.name}! ${meta.emoji}`,
          2.6
        );
        return true;
      }
      // Coffee Table still exists, just temporarily blocked/unreachable — defer retry instead of remote pickup!
      s.readingAgent = null;
      s.readingPhase = 'idle';
      s.readingHardTimeout = 0;
      s.pausedReading = { ...paused, resumeDelaySec: 1.5 };
      s.leases.release(reader, 'reading_book');
      return false;
    }

    // Fallback ONLY when Coffee Table itself was deleted in Build Mode: clear parked VFX and head to seat!
    callbacks.setParkedBookVFX?.(null);
    reader.carriedItem = s.readingGenre;
    callbacks.playSound?.('item_pickup');
    const seatSlot = this.findReadingSeatSlot(registry, reader, allAgents);
    if (seatSlot && reader.goToSlot(grid, seatSlot, allAgents)) {
      s.readingPhase = 'to_seat';
      reader.statusLabel = `Heading back to read ${meta.name} ${meta.emoji}`;
      return true;
    }

    this.teardownReading(callbacks, true, grid, allAgents);
    return false;
  }

  updateReadingBook(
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

    if (s.readingPhase === 'idle') {
      // 1. Always check if an interrupted reading session can resume cleanly (even if autonomy is toggled off!)
      if (s.pausedReading) {
        const reader = allAgents.find((a) => a.id === s.pausedReading!.readerId);
        const canTickDelay =
          reader &&
          !reader.isOutdoors &&
          !reader.onStairs &&
          !reader.inScriptOverride &&
          !this.isHumanBusyInCoreRoutine(reader) &&
          !s.leases.hasLease(reader);
        if (canTickDelay) {
          s.pausedReading.resumeDelaySec -= dt;
          if (s.pausedReading.resumeDelaySec <= 0) {
            this.tryResumePausedReading(grid, registry, allAgents, callbacks);
          }
        }
        return;
      }

      // 2. Autonomous Kandy reading trigger (daytime / evening)
      if (
        allowAuto &&
        isRoutineAutoEnabled('readingBook') &&
        s.readingCooldown <= 0 &&
        timeOfDay !== 'night' &&
        agents.kandy.state !== 'napping' &&
        !s.isAgentReservedForManual('kandy') &&
        !s.pausedMeal
      ) {
        const started = this.triggerReadingBook(
          agents.kandy,
          undefined,
          grid,
          registry,
          agents,
          allAgents,
          callbacks
        );
        if (!started) {
          s.readingCooldown = 22;
        }
      }
      return;
    }

    const reader = s.readingAgent;
    if (!reader) {
      this.teardownReading(callbacks, false, grid, allAgents);
      return;
    }

    s.readingHardTimeout -= dt;
    if (s.readingHardTimeout <= 0) {
      this.teardownReading(callbacks, true, grid, allAgents);
      return;
    }

    const meta = ArcadeAndReadingModule.BOOK_LABELS[s.readingGenre];
    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));

    if (s.readingPhase === 'to_bookshelf') {
      if (!reader.onStairs && reader.path.length === 0) {
        const atShelf =
          reader.getActiveSlot()?.defId === 'white_oak_bookshelf' ||
          reader.getActiveSlot()?.defId === 'bookcase';
        if (!atShelf) {
          if (s.readingRepathRetries < 3) {
            s.readingRepathRetries++;
            const slot = this.findBookshelfSlot(registry, s.readingGenre);
            if (slot && reader.goToSlot(grid, slot, allAgents)) return;
          }
          this.teardownReading(callbacks, true, grid, allAgents);
          return;
        }
        if (reader.getActiveSlot()) reader.vacateActiveSlot(grid, allAgents);

        reader.carriedItem = s.readingGenre;
        callbacks.playSound?.('item_pickup');

        const seatSlot = this.findReadingSeatSlot(registry, reader, allAgents);
        if (!seatSlot || !reader.goToSlot(grid, seatSlot, allAgents)) {
          this.teardownReading(callbacks, true, grid, allAgents);
          return;
        }
        s.readingPhase = 'to_seat';
        s.readingRepathRetries = 0;
        s.readingHardTimeout = Math.ceil(32 / speedFactor);
        reader.statusLabel = `Carrying ${meta.name} to sofa/chair ${meta.emoji}`;
      }
      return;
    }

    if (s.readingPhase === 'to_parked_book') {
      if (!reader.onStairs && reader.path.length === 0) {
        const activeDef = reader.getActiveSlot()?.defId;
        const nearTable =
          activeDef === 'rustic_iron_coffee_table' ||
          activeDef === 'coffee_table' ||
          (s.readingTableCenter !== null &&
            Math.hypot(
              reader.position.x - s.readingTableCenter.x,
              reader.position.z - s.readingTableCenter.z
            ) <= 1.65);
        if (!nearTable) {
          if (s.readingRepathRetries < 3) {
            s.readingRepathRetries++;
            const table =
              registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table') ??
              registry.getAll().find((o) => o.def.defId === 'coffee_table');
            const tableSlot = table ? registry.resolveSlots(table, 'human')[0] : null;
            if (tableSlot && reader.goToSlot(grid, tableSlot, allAgents)) return;
          }
          // Still blocked — keep book parked cleanly on table and retry shortly!
          s.pausedReading = {
            readerId: reader.id,
            genre: s.readingGenre,
            remainingSec: Math.max(3.5, s.readingRemainingSec),
            parkedOnTable: true,
            resumeDelaySec: 2.0,
          };
          this.teardownReading(callbacks, false, grid, allAgents);
          return;
        }
        if (reader.getActiveSlot()) reader.vacateActiveSlot(grid, allAgents);
        callbacks.setParkedBookVFX?.(null);
        reader.carriedItem = s.readingGenre;
        callbacks.playSound?.('item_pickup');

        const seatSlot = this.findReadingSeatSlot(registry, reader, allAgents);
        if (!seatSlot || !reader.goToSlot(grid, seatSlot, allAgents)) {
          this.teardownReading(callbacks, true, grid, allAgents);
          return;
        }
        s.readingPhase = 'to_seat';
        s.readingRepathRetries = 0;
        s.readingHardTimeout = Math.ceil(32 / speedFactor);
        reader.statusLabel = `Heading back to read ${meta.name} ${meta.emoji}`;
      }
      return;
    }

    if (s.readingPhase === 'to_seat') {
      if (
        reader.state === 'sitting' &&
        reader.getActiveSlot() &&
        ArcadeAndReadingModule.READING_SEAT_DEFS.has(reader.getActiveSlot()!.defId)
      ) {
        s.readingPhase = 'reading';
        s.readingHardTimeout = s.readingRemainingSec + 18;
        s.readingPageFlipTimer = Math.min(2.6, Math.max(1.2, scaledDuration(3.6, 1.0)));
        reader.inScriptOverride = true;
        reader.carriedItem = s.readingGenre;
        reader.kandyAction = 'read_book';
        reader.statusLabel = `Reading ${meta.name} ${meta.emoji}`;
        return;
      }
      if (!reader.onStairs && reader.path.length === 0 && !reader.getActiveSlot()) {
        if (s.readingRepathRetries < 3) {
          s.readingRepathRetries++;
          const seatSlot = this.findReadingSeatSlot(registry, reader, allAgents);
          if (seatSlot && reader.goToSlot(grid, seatSlot, allAgents)) return;
        }
        this.teardownReading(callbacks, true, grid, allAgents);
      }
      return;
    }

    if (s.readingPhase === 'reading') {
      s.readingRemainingSec -= dt;
      s.readingPageFlipTimer -= dt;
      if (s.readingPageFlipTimer <= 0) {
        s.readingPageFlipTimer = scaledDuration(3.8, 1.4);
        callbacks.playSound?.('book_page_flip');
        // Occasional warm reading remark halfway through!
        if (s.readingRemainingSec > 4 && s.readingRemainingSec < 12) {
          callbacks.showBubble(reader.id, speakerLabel(reader), speakerColor(reader), meta.midLine, 3.0);
        }
      }

      if (s.readingRemainingSec <= 0) {
        reader.kandyAction = 'none';
        reader.inScriptOverride = false;
        if (reader.getActiveSlot()) reader.vacateActiveSlot(grid, allAgents);

        const shelfSlot = this.findBookshelfSlot(registry, s.readingGenre);
        if (shelfSlot && reader.goToSlot(grid, shelfSlot, allAgents)) {
          s.readingPhase = 'returning_book';
          s.readingRepathRetries = 0;
          s.readingHardTimeout = Math.ceil(34 / speedFactor);
          reader.statusLabel = `Putting ${meta.name} back on bookshelf ${meta.emoji}`;
          return;
        }

        // Bookshelf removed mid-read: finish cleanly!
        s.readingCooldown = sampleRoutineCooldown('readingBook', 0.22);
        this.teardownReading(callbacks, true, grid, allAgents);
      }
      return;
    }

    if (s.readingPhase === 'returning_book') {
      if (!reader.onStairs && reader.path.length === 0) {
        callbacks.playSound?.('item_drop');
        callbacks.showBubble(
          reader.id,
          speakerLabel(reader),
          speakerColor(reader),
          `Good read — popping that ${meta.name} right back on the shelf. ${meta.emoji}`,
          2.6
        );
        s.readingCooldown = sampleRoutineCooldown('readingBook', 0.22);
        this.teardownReading(callbacks, true, grid, allAgents);
      }
    }
  }
}
