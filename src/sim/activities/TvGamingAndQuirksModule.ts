import { getCastDescriptor, type CastMemberId } from '../../config/castRegistry';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import {
  ALL_SOFA_GAMES,
  ALL_TV_CHANNELS,
  type SofaGameKind,
  type TvChannelKind,
  type TvScreenMode,
} from '../../render/screens/AnimatedScreenController';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { getSlotOccupant } from '../Occupancy';
import { isHumanSeatedAtNearbyPcDesk } from '../pcDeskHelper';
import { simRandom } from '../rng';
import type { ResolvedInteractionSlot, WorldRegistry } from '../WorldRegistry';
import type {
  ActivityAgents,
  ActivityCallbacks,
  ActivityState,
  HumanQuirkKind,
} from './types';

const TV_WATCH_LEASE = 'tv_watch';
const SOFA_GAMING_LEASE = 'sofa_gaming';
const HUMAN_QUIRK_LEASE = 'human_quirk';

const TV_CHANNEL_STATUS: Record<TvChannelKind, string> = {
  sports: 'Watching Sports on TV ⚽📺',
  news: 'Watching the News 🗞️📺',
  films: 'Watching a Film 🎬📺',
  tv_series: 'Binging a TV Series 📺✨',
  comedy: 'Watching Comedy 😂📺',
};

const TV_CHANNEL_LINES: Record<TvChannelKind, readonly string[]> = {
  sports: [
    'GET IN!! What a strike on Sports HD!! Come on United!! ⚽📺',
    'Ref!! Surely that’s a penalty?! Classic live football drama! ⚽📺',
    'Love a proper afternoon of live sport on the big screen! ⚽🏆',
  ],
  news: [
    'Breaking news: more British rain on the way… shock horror! 🗞️☔',
    'Catching up on the 24-hour news headlines… interesting times! 🗞️📺',
    'Huh, another tech story on the evening news! 🗞️🤖',
  ],
  films: [
    'Ooh, proper action film on Cinema HD — turn up the surround sound! 🎬🍿',
    'Classic movie scene right here — never gets old! 🎬✨',
    'Wait for the helicopter chase… best bit of the film! 🎬🚁',
  ],
  tv_series: [
    'Just ONE more episode of this boxset… alright, maybe two! 📺😅',
    'NO WAY!! What a cliffhanger on Episode 4!! 📺😲',
    'Proper gripping TV series this — don’t spoil it! 📺✨',
  ],
  comedy: [
    'HAHAHA!! Brilliant stand-up routine — nearly spat my brew out!! 😂📺',
    'Oh that punchline got me good!! 😂🎤',
    'Nothing beats a bit of telly comedy on the navy sofa! 😂🛋️',
  ],
};

const SOFA_GAME_STATUS: Record<SofaGameKind, string> = {
  game_racing: 'Racing on Console 🏎️🎮',
  game_fps: 'Playing Call of Duty 🎮🎯',
  game_poker: 'Playing Poker Night 🃏🎮',
};

const SOFA_GAME_LINES: Record<SofaGameKind, readonly string[]> = {
  game_racing: [
    'DRIFT!! Hit the apex, boost down the straight!! 🏎️💨',
    'Haha! Overtaking on the outside lap 3 — pure Turbo GT! 🏎️🏆',
    'WHOA — nearly clipped that kerb at 180 MPH!! 🏎️🎮',
  ],
  game_fps: [
    'Tango down! Covering B site — reload, reload!! 🎯🎮',
    'UAV inbound!! Locked in on Call of Duty Ops!! 🎯🔥',
    'NOOO — camped in the corner! Respawning now!! 🎯😤',
  ],
  game_poker: [
    'Hmm… Royal Hold’em flop looks tasty. I’m going ALL IN!! 🃏💰',
    'Keep the poker face steady… nobody suspects pocket aces! 🃏😎',
    'BOOM!! Flush on the river — scoop the whole pot!! 🃏🏆',
  ],
};

const SOFA_GAME_2P_LINES: Record<SofaGameKind, readonly string[]> = {
  game_racing: ['Wait till I pass you on the final hairpin!! 🏎️😂', 'NO FAIR — you bumped my bumper!! 🏎️🎮'],
  game_fps: ['Watch my flank in co-op — enemy right!! 🎯🎮', 'Got your back — double takedown!! 🎯🔥'],
  game_poker: ['You’re bluffing — I call your raise!! 🃏😎', 'No way you hit that river card!! 🃏😂'],
};

const QUIRK_DURATIONS: Record<HumanQuirkKind, number> = {
  groom_beard: 4.2,
  scratch_head: 3.4,
  clean_glasses: 5.6,
  scratch_bum: 3.2,
  cough: 2.6,
};

const QUIRK_STATUS: Record<HumanQuirkKind, string> = {
  groom_beard: 'Stroking beard thoughtfully 🧔',
  scratch_head: 'Scratching head 🤔',
  clean_glasses: 'Cleaning glasses 👓✨',
  scratch_bum: 'Quick cheeky scratch 👀',
  cough: '*Ahem* Clearing throat 🤧',
};

const QUIRK_LINES: Record<HumanQuirkKind, readonly string[]> = {
  groom_beard: [
    'Hmm… *strokes beard thoughtfully* 🧔💭',
    'Let me think about that one… 🧔✨',
  ],
  scratch_head: [
    'Now where did I put that hex key again…? 🤔',
    'Hmm, let me figure this out… 🤔',
  ],
  clean_glasses: [
    'Bit smudged — quick polish on the lenses! 👓✨',
    'Ah, much clearer now! 👓✨',
  ],
  scratch_bum: [
    'Nobody looking… good. 👀😅',
    'Ahem. Totally didn’t do anything. 👀',
  ],
  cough: [
    '*cough cough* Excuse me — tickle in my throat! 🤧',
    '*ahem* Need another cuppa in a bit! ☕',
  ],
};

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(simRandom() * items.length)] ?? items[0];
}

function getSpeakerMeta(agent: CharacterAgent): { label: string; color: string } {
  if (agent.id === 'kandy') return { label: '👓 Kandy', color: '#d97706' };
  return { label: `🧑 ${agent.displayName}`, color: '#38bdf8' };
}

function humanHasGlasses(agent: CharacterAgent): boolean {
  if (agent.id === 'kandy') return true;
  const desc = getCastDescriptor(agent.id as CastMemberId);
  return desc.classicPalette?.glasses === 'rect';
}

function humanHasBeard(agent: CharacterAgent): boolean {
  if (agent.id === 'kandy') return true;
  const desc = getCastDescriptor(agent.id as CastMemberId);
  return Boolean(desc.classicPalette?.beard);
}

/**
 * Modular V2.60 Director handling:
 * 1. **Watching TV** across all 5 channels (`sports`, `news`, `films`, `tv_series`, `comedy`)
 * 2. **Sofa Video Gaming** (`game_racing`, `game_fps`, `game_poker`) — 1P solo or **2P visitor-ready**!
 * 3. **Human Micro-Idle Quirks** (`groom_beard`, `scratch_head`, `clean_glasses`, `scratch_bum`, `cough`)
 * 4. **Fun Pet TV Reactions** (Raja/Billie/Milo watching moving Sports/Racing screens, Rani royal critiques!)
 */
export class TvGamingAndQuirksModule {
  constructor(private readonly state: ActivityState) {}

  private isAgentBusyElsewhere(
    agent: CharacterAgent,
    agents: ActivityAgents,
    allowSeatedAtPcForQuirk = false
  ): boolean {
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
    }
    if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === agent) return true;
    if (!allowSeatedAtPcForQuirk && (s.tvWatchPhase !== 'idle' || s.sofaGamingPhase !== 'idle')) {
      return true;
    }
    return false;
  }

  private pickSofaSeats(
    registry: WorldRegistry,
    allAgents: readonly CharacterAgent[],
    player1: CharacterAgent,
    allowArmchairFallback: boolean
  ): { seat1: ResolvedInteractionSlot; seat2: ResolvedInteractionSlot | null } | null {
    const sofa = registry.getAll().find((o) => o.def.defId === 'navy_sofa' && o.floor === 0);
    if (sofa) {
      const slots = registry.resolveSlots(sofa, 'human');
      const freeSlots = slots.filter((sl) => !getSlotOccupant(sl, allAgents, player1.id));
      // Prefer center seat for solo, or center/left + adjacent right seat for 2P!
      const ordered = [...freeSlots].sort((a, b) => {
        const score = (id: string) => (id === 'sit_center' ? 0 : id === 'sit_left' ? 1 : 2);
        return score(a.slotId) - score(b.slotId);
      });
      if (ordered.length > 0) {
        return { seat1: ordered[0], seat2: ordered[1] ?? null };
      }
    }
    if (allowArmchairFallback) {
      const chair = registry.getAll().find((o) => o.def.defId === 'navy_armchair' && o.floor === 0);
      if (chair) {
        const sl = registry
          .resolveSlots(chair, 'human')
          .find((cand) => !getSlotOccupant(cand, allAgents, player1.id));
        if (sl) return { seat1: sl, seat2: null };
      }
    }
    return null;
  }

  /** Direct user TV channel/power toggle (from clicking the Wall TV or Sofa menu). */
  setWallTvMode(mode: TvScreenMode, callbacks?: ActivityCallbacks): void {
    this.state.tvPowerMode = mode;
    callbacks?.playSound?.('tv_click');
  }

  /**
   * Starts Watching TV on the Navy Sofa (or Armchair fallback) tuned to one of the 5 channels
   * (`sports`, `news`, `films`, `tv_series`, `comedy`). Works for Kandy AND any Phase 3 human visitor!
   */
  triggerWatchTv(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    channel?: TvChannelKind,
    watcher?: CharacterAgent
  ): boolean {
    const s = this.state;
    const actor = watcher ?? agents.kandy;
    if (actor.species !== 'human') return false;
    if (s.tvWatchPhase !== 'idle' || s.sofaGamingPhase !== 'idle') return false;
    if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === actor) {
      this.teardownHumanQuirk();
    }
    if (this.isAgentBusyElsewhere(actor, agents)) return false;

    const seats = this.pickSofaSeats(registry, allAgents, actor, true);
    if (!seats) return false;
    if (
      !s.leases.tryAcquire(actor, {
        ownerId: TV_WATCH_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownTvWatch(grid, allAgents),
      })
    ) {
      return false;
    }

    const chosenChannel = channel ?? pickRandom(ALL_TV_CHANNELS);
    const alreadySeatedThere =
      actor.state === 'sitting' &&
      actor.getActiveSlot()?.objectId === seats.seat1.objectId &&
      actor.getActiveSlot()?.slotId === seats.seat1.slotId;

    s.tvWatchAgent = actor;
    s.tvWatchChannel = chosenChannel;
    s.tvWatchPetReacted = false;
    const watchDur = scaledDuration(getSimConfig().durations.tvWatchSec, 6);
    s.tvWatchHardTimeout = Math.max(42, watchDur + 24);
    actor.inScriptOverride = true;

    if (alreadySeatedThere) {
      s.tvWatchPhase = 'watching';
      s.tvPowerMode = chosenChannel;
      s.tvWatchTimer = watchDur;
      s.tvWatchChatterTimer = 2.0;
      actor.kandyAction = 'watch_tv';
      actor.statusLabel = TV_CHANNEL_STATUS[chosenChannel];
      callbacks.playSound?.('tv_click');
      const meta = getSpeakerMeta(actor);
      callbacks.showBubble(actor.id, meta.label, meta.color, pickRandom(TV_CHANNEL_LINES[chosenChannel]), 4.4);
    } else {
      const ok = actor.goToSlot(grid, seats.seat1, allAgents);
      if (!ok) {
        s.leases.release(actor, TV_WATCH_LEASE);
        s.tvWatchAgent = null;
        return false;
      }
      actor.statusLabel = `Heading to watch ${chosenChannel} 📺`;
      s.tvWatchPhase = 'to_sofa';
      s.tvWatchTimer = 0;
    }

    recordSimTrace('routine', `📺 ${actor.id} started watching TV (${chosenChannel})`);
    return true;
  }

  /**
   * Starts Sofa Video Gaming on the Navy Sofa (`game_racing`, `game_fps`, or `game_poker`).
   * Supports optional `secondPlayer` (`species === 'human'`) for instant 2P multiplayer when visitors arrive!
   */
  triggerSofaGaming(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    gameKind?: SofaGameKind,
    player1?: CharacterAgent,
    secondPlayer?: CharacterAgent
  ): boolean {
    const s = this.state;
    const p1 = player1 ?? agents.kandy;
    if (p1.species !== 'human') return false;
    if (s.sofaGamingPhase !== 'idle' || s.tvWatchPhase !== 'idle') return false;
    if (
      s.humanQuirkPhase !== 'idle' &&
      (s.humanQuirkAgent === p1 || (secondPlayer && s.humanQuirkAgent === secondPlayer))
    ) {
      this.teardownHumanQuirk();
    }
    if (this.isAgentBusyElsewhere(p1, agents)) return false;

    const seats = this.pickSofaSeats(registry, allAgents, p1, false);
    if (!seats) return false;
    if (
      !s.leases.tryAcquire(p1, {
        ownerId: SOFA_GAMING_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownSofaGaming(grid, allAgents),
      })
    ) {
      return false;
    }

    let p2: CharacterAgent | null = null;
    if (
      secondPlayer &&
      secondPlayer !== p1 &&
      secondPlayer.species === 'human' &&
      seats.seat2 &&
      !this.isAgentBusyElsewhere(secondPlayer, agents) &&
      s.leases.tryAcquire(secondPlayer, {
        ownerId: SOFA_GAMING_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownSofaGaming(grid, allAgents),
      })
    ) {
      p2 = secondPlayer;
    }

    const chosenGame = gameKind ?? pickRandom(ALL_SOFA_GAMES);
    const p1AlreadyThere =
      p1.state === 'sitting' &&
      p1.getActiveSlot()?.objectId === seats.seat1.objectId &&
      p1.getActiveSlot()?.slotId === seats.seat1.slotId;

    if (!p1AlreadyThere) {
      const ok1 = p1.goToSlot(grid, seats.seat1, allAgents);
      if (!ok1) {
        s.leases.release(p1, SOFA_GAMING_LEASE);
        if (p2) s.leases.release(p2, SOFA_GAMING_LEASE);
        return false;
      }
      p1.statusLabel = `Heading to Sofa for ${SOFA_GAME_STATUS[chosenGame]}`;
    }
    if (p2 && seats.seat2) {
      const p2AlreadyThere =
        p2.state === 'sitting' &&
        p2.getActiveSlot()?.objectId === seats.seat2.objectId &&
        p2.getActiveSlot()?.slotId === seats.seat2.slotId;
      if (!p2AlreadyThere) {
        const ok2 = p2.goToSlot(grid, seats.seat2, allAgents);
        if (!ok2) {
          s.leases.release(p2, SOFA_GAMING_LEASE);
          p2 = null;
        } else {
          p2.statusLabel = `Joining 2P ${SOFA_GAME_STATUS[chosenGame]}`;
        }
      }
    }

    s.sofaGamingPlayer1 = p1;
    s.sofaGamingPlayer2 = p2;
    s.sofaGamingKind = chosenGame;
    s.sofaGamingPetReacted = false;
    const playDur = scaledDuration(getSimConfig().durations.sofaGamingSec, 6);
    s.sofaGamingHardTimeout = Math.max(44, playDur + 24);
    p1.inScriptOverride = true;
    if (p2) p2.inScriptOverride = true;

    const p2Ready = !p2 || p2.state === 'sitting';
    if (p1AlreadyThere && p2Ready) {
      this.enterSofaGamingPlay(callbacks);
    } else {
      s.sofaGamingPhase = 'to_sofa';
      s.sofaGamingTimer = 0;
    }

    recordSimTrace('routine', `🎮 ${p1.id}${p2 ? `+${p2.id}` : ''} started sofa gaming (${chosenGame})`);
    return true;
  }

  private enterSofaGamingPlay(callbacks: ActivityCallbacks): void {
    const s = this.state;
    const p1 = s.sofaGamingPlayer1;
    const p2 = s.sofaGamingPlayer2;
    if (!p1) return;

    const gameAction =
      s.sofaGamingKind === 'game_racing'
        ? 'sofa_game_racing'
        : s.sofaGamingKind === 'game_fps'
          ? 'sofa_game_fps'
          : 'sofa_game_poker';

    s.sofaGamingPhase = 'playing';
    s.tvPowerMode = s.sofaGamingKind;
    s.sofaGamingTimer = scaledDuration(getSimConfig().durations.sofaGamingSec, 6);
    s.sofaGamingChatterTimer = 3.2;

    p1.carriedItem = 'gamepad_p1';
    p1.kandyAction = gameAction;
    p1.statusLabel = p2 ? `2P ${SOFA_GAME_STATUS[s.sofaGamingKind]}` : SOFA_GAME_STATUS[s.sofaGamingKind];
    if (p2) {
      p2.carriedItem = 'gamepad_p2';
      p2.kandyAction = gameAction;
      p2.statusLabel = `2P ${SOFA_GAME_STATUS[s.sofaGamingKind]}`;
    }

    callbacks.playSound?.('tv_click');
    callbacks.playSound?.('arcade_beep');
    const meta1 = getSpeakerMeta(p1);
    callbacks.showBubble(p1.id, meta1.label, meta1.color, pickRandom(SOFA_GAME_LINES[s.sofaGamingKind]), 4.4);
  }

  /**
   * Triggers one of the 5 authentic human micro-idle quirks (`groom_beard`, `scratch_head`,
   * `clean_glasses`, `scratch_bum`, `cough`). Works both standing and seated (including at PC desk!).
   */
  triggerHumanQuirk(
    registry: WorldRegistry,
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    preferredKind?: HumanQuirkKind,
    actor?: CharacterAgent
  ): boolean {
    const s = this.state;
    const target = actor ?? agents.kandy;
    if (target.species !== 'human') return false;
    if (s.humanQuirkPhase !== 'idle') return false;
    if (this.isAgentBusyElsewhere(target, agents, true)) return false;

    const isStandingIdle = target.state === 'idle' || target.state === 'standing_use';
    const isSeated = target.state === 'sitting';
    if (!isStandingIdle && !isSeated) return false;

    let kind = preferredKind;
    if (!kind) {
      const atPc = isHumanSeatedAtNearbyPcDesk(target, registry);
      const pool: HumanQuirkKind[] = ['scratch_head', 'cough'];
      if (humanHasBeard(target)) {
        pool.push('groom_beard');
        if (atPc) {
          pool.push('groom_beard', 'groom_beard');
        }
      }
      if (humanHasGlasses(target)) {
        pool.push('clean_glasses');
      }
      if (isStandingIdle) {
        pool.push('scratch_bum');
      }
      kind = pickRandom(pool);
    }

    if (kind === 'clean_glasses' && !humanHasGlasses(target) && !preferredKind) {
      kind = 'scratch_head';
    }

    if (
      !s.leases.tryAcquire(target, {
        ownerId: HUMAN_QUIRK_LEASE,
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownHumanQuirk(),
      })
    ) {
      return false;
    }

    s.humanQuirkPhase = 'performing';
    s.humanQuirkKind = kind;
    s.humanQuirkAgent = target;
    s.humanQuirkTimer = QUIRK_DURATIONS[kind];
    s.humanQuirkSoundPlayed = false;

    target.inScriptOverride = true;
    target.kandyAction = kind;
    target.statusLabel = QUIRK_STATUS[kind];

    if (kind === 'cough') {
      callbacks.playSound?.('cough');
      s.humanQuirkSoundPlayed = true;
    }

    if (preferredKind || simRandom() < 0.52) {
      const meta = getSpeakerMeta(target);
      callbacks.showBubble(target.id, meta.label, meta.color, pickRandom(QUIRK_LINES[kind]), 3.4);
    }

    recordSimTrace('routine', `🎭 ${target.id} micro-idle quirk: ${kind}`);
    return true;
  }

  private maybeTriggerPetTvReaction(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks,
    mode: TvScreenMode
  ): void {
    const candidates: Array<{
      agent: CharacterAgent;
      label: string;
      color: string;
      lines: readonly string[];
    }> = [
      {
        agent: agents.raja,
        label: '👼 Raja',
        color: '#eab308',
        lines:
          mode === 'sports'
            ? ['WHOA!! Look at the little white ball zooming across the green box!! 🐱⚽', 'Wait — I could totally catch that football!! 🐱⚡']
            : mode === 'game_racing'
              ? ['NYOOOOM!! Those shiny red cars on the TV are almost as fast as ME!! 🐱🏎️']
              : ['Ooh! Bright flashing colors on the glowy wall box!! 🐱📺'],
      },
      {
        agent: agents.rani,
        label: '👑 Queen Rani',
        color: '#ec4899',
        lines:
          mode === 'game_fps'
            ? ['Must you make such dreadful explosions on that television, Kandy?! 👑🙄']
            : mode === 'sports'
              ? ['Twenty-two humans chasing ONE tiny ball… honestly, embarrassing. 👑😒']
              : ['Kindly lower the volume — royalty is trying to lounge. 👑📺'],
      },
      {
        agent: agents.billie,
        label: '👼 Billie',
        color: '#64748b',
        lines:
          mode === 'news'
            ? ['Security briefing on the news? Already patrolled the garden, boss. 🕶️📺']
            : ['Keeping an eye on the screen… no ginger intruders spotted on TV. 🕶️'],
      },
      {
        agent: agents.milo,
        label: '🎀 Milo',
        color: '#14b8a6',
        lines:
          mode === 'game_racing'
            ? ['ARF!! VROOM VROOM!! I WANNA CHASE THE CAR ON THE SCREEN!! 🐾🏎️']
            : ['ARF!! KANDY ARE YOU WINNING?! GOOD BOY KANDY!! 🐾🎮'],
      },
    ];

    const nearby = candidates.filter(
      (c) =>
        !c.agent.isOutdoors &&
        c.agent.floor === 0 &&
        c.agent.currentRoom === 'living_room' &&
        c.agent.state !== 'napping'
    );
    if (nearby.length === 0) return;
    const chosen = pickRandom(nearby);
    callbacks.showBubble(chosen.agent.id, chosen.label, chosen.color, pickRandom(chosen.lines), 4.2);
  }

  teardownTvWatch(
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[],
    vacateSeat = false
  ): void {
    const s = this.state;
    const actor = s.tvWatchAgent;
    if (actor) {
      if (actor.kandyAction === 'watch_tv') {
        actor.kandyAction = 'none';
      }
      if (vacateSeat && actor.getActiveSlot() && grid) {
        actor.vacateActiveSlot(grid, allAgents);
      }
      const keepSeated = !vacateSeat && actor.state === 'sitting';
      s.leases.release(actor, TV_WATCH_LEASE, {
        stopWalk: !keepSeated,
        resetStateToIdle: !keepSeated,
      });
      if (!keepSeated && actor.state === 'walking') {
        actor.stopWalking(true);
      }
      actor.inScriptOverride = false;
      actor.statusLabel = keepSeated ? 'Relaxing' : 'Chilling';
    }
    s.tvWatchPhase = 'idle';
    s.tvWatchAgent = null;
    s.tvWatchTimer = 0;
    s.tvWatchHardTimeout = 0;
    s.tvWatchPetReacted = false;
  }

  teardownSofaGaming(
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[],
    vacateSeat = false
  ): void {
    const s = this.state;
    for (const p of [s.sofaGamingPlayer1, s.sofaGamingPlayer2]) {
      if (!p) continue;
      if (
        p.kandyAction === 'sofa_game_racing' ||
        p.kandyAction === 'sofa_game_fps' ||
        p.kandyAction === 'sofa_game_poker'
      ) {
        p.kandyAction = 'none';
      }
      if (p.carriedItem === 'gamepad_p1' || p.carriedItem === 'gamepad_p2') {
        p.carriedItem = 'none';
      }
      if (vacateSeat && p.getActiveSlot() && grid) {
        p.vacateActiveSlot(grid, allAgents);
      }
      const keepSeated = !vacateSeat && p.state === 'sitting';
      s.leases.release(p, SOFA_GAMING_LEASE, {
        stopWalk: !keepSeated,
        resetStateToIdle: !keepSeated,
      });
      if (!keepSeated && p.state === 'walking') {
        p.stopWalking(true);
      }
      p.inScriptOverride = false;
      p.statusLabel = keepSeated ? 'Relaxing' : 'Chilling';
    }
    if (s.tvPowerMode.startsWith('game_')) {
      s.tvPowerMode = 'sports';
    }
    s.sofaGamingPhase = 'idle';
    s.sofaGamingPlayer1 = null;
    s.sofaGamingPlayer2 = null;
    s.sofaGamingTimer = 0;
    s.sofaGamingHardTimeout = 0;
    s.sofaGamingPetReacted = false;
  }

  teardownHumanQuirk(): void {
    const s = this.state;
    const actor = s.humanQuirkAgent;
    if (actor) {
      if (
        actor.kandyAction === 'groom_beard' ||
        actor.kandyAction === 'scratch_head' ||
        actor.kandyAction === 'clean_glasses' ||
        actor.kandyAction === 'scratch_bum' ||
        actor.kandyAction === 'cough'
      ) {
        actor.kandyAction = 'none';
      }
      const keepSeated = actor.state === 'sitting';
      s.leases.release(actor, HUMAN_QUIRK_LEASE, {
        stopWalk: false,
        resetStateToIdle: !keepSeated,
      });
      actor.inScriptOverride = false;
      actor.statusLabel = keepSeated ? 'Relaxing' : 'Chilling';
    }
    s.humanQuirkPhase = 'idle';
    s.humanQuirkKind = null;
    s.humanQuirkAgent = null;
    s.humanQuirkTimer = 0;
    s.humanQuirkSoundPlayed = false;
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

    // 1. Update Active Watching TV Routine
    if (s.tvWatchPhase !== 'idle') {
      s.tvWatchHardTimeout -= dt;
      const actor = s.tvWatchAgent;
      if (!actor || s.tvWatchHardTimeout <= 0 || actor.isOutdoors) {
        this.teardownTvWatch(grid, allAgents);
      } else if (s.tvWatchPhase === 'to_sofa') {
        if (actor.state === 'sitting') {
          const watchDur = scaledDuration(getSimConfig().durations.tvWatchSec, 6);
          s.tvWatchPhase = 'watching';
          s.tvPowerMode = s.tvWatchChannel;
          s.tvWatchTimer = watchDur;
          s.tvWatchChatterTimer = 3.2;
          actor.kandyAction = 'watch_tv';
          actor.statusLabel = TV_CHANNEL_STATUS[s.tvWatchChannel];
          callbacks.playSound?.('tv_click');
          const meta = getSpeakerMeta(actor);
          callbacks.showBubble(
            actor.id,
            meta.label,
            meta.color,
            pickRandom(TV_CHANNEL_LINES[s.tvWatchChannel]),
            4.4
          );
        } else if (actor.state === 'idle' && actor.path.length === 0) {
          this.teardownTvWatch(grid, allAgents);
        }
      } else if (s.tvWatchPhase === 'watching') {
        s.tvWatchTimer -= dt;
        s.tvWatchChatterTimer -= dt;
        const watchDur = scaledDuration(getSimConfig().durations.tvWatchSec, 6);
        if (!s.tvWatchPetReacted && s.tvWatchTimer < watchDur * 0.65) {
          s.tvWatchPetReacted = true;
          this.maybeTriggerPetTvReaction(agents, callbacks, s.tvWatchChannel);
        }
        if (s.tvWatchChatterTimer <= 0 && s.tvWatchTimer > 3.5) {
          s.tvWatchChatterTimer = 7.0 + simRandom() * 4.0;
          const meta = getSpeakerMeta(actor);
          callbacks.showBubble(
            actor.id,
            meta.label,
            meta.color,
            pickRandom(TV_CHANNEL_LINES[s.tvWatchChannel]),
            4.0
          );
        }
        if (s.tvWatchTimer <= 0) {
          s.tvWatchCooldown = sampleRoutineCooldown('tvWatch', 0.85);
          this.teardownTvWatch(grid, allAgents);
        }
      }
    }

    // 2. Update Active Sofa Video Gaming Routine (1P or 2P!)
    if (s.sofaGamingPhase !== 'idle') {
      s.sofaGamingHardTimeout -= dt;
      const p1 = s.sofaGamingPlayer1;
      const p2 = s.sofaGamingPlayer2;
      if (!p1 || s.sofaGamingHardTimeout <= 0 || p1.isOutdoors) {
        this.teardownSofaGaming(grid, allAgents);
      } else if (s.sofaGamingPhase === 'to_sofa') {
        if (p2 && ((p2.state === 'idle' && p2.path.length === 0) || p2.isOutdoors)) {
          // Player 2 aborted or couldn't reach sofa — release P2 cleanly & continue seamlessly as 1P!
          if (p2.getActiveSlot()) {
            p2.vacateActiveSlot(grid, allAgents);
          }
          s.leases.release(p2, SOFA_GAMING_LEASE, { stopWalk: true, resetStateToIdle: true });
          p2.inScriptOverride = false;
          p2.statusLabel = 'Chilling';
          s.sofaGamingPlayer2 = null;
        }
        const liveP2 = s.sofaGamingPlayer2;
        const p1Seated = p1.state === 'sitting';
        const p2Seated = !liveP2 || liveP2.state === 'sitting';
        if (p1Seated && p2Seated) {
          this.enterSofaGamingPlay(callbacks);
        } else if (p1.state === 'idle' && p1.path.length === 0) {
          this.teardownSofaGaming(grid, allAgents);
        }
      } else if (s.sofaGamingPhase === 'playing') {
        s.sofaGamingTimer -= dt;
        s.sofaGamingChatterTimer -= dt;
        const playDur = scaledDuration(getSimConfig().durations.sofaGamingSec, 6);
        if (!s.sofaGamingPetReacted && s.sofaGamingTimer < playDur * 0.6) {
          s.sofaGamingPetReacted = true;
          this.maybeTriggerPetTvReaction(agents, callbacks, s.sofaGamingKind);
        }
        if (s.sofaGamingChatterTimer <= 0 && s.sofaGamingTimer > 3.5) {
          s.sofaGamingChatterTimer = 6.2 + simRandom() * 3.5;
          const speaker = p2 && simRandom() < 0.5 ? p2 : p1;
          const meta = getSpeakerMeta(speaker);
          const line =
            p2 && speaker === p2
              ? pickRandom(SOFA_GAME_2P_LINES[s.sofaGamingKind])
              : pickRandom(SOFA_GAME_LINES[s.sofaGamingKind]);
          callbacks.showBubble(speaker.id, meta.label, meta.color, line, 4.0);
        }
        if (s.sofaGamingTimer <= 0) {
          s.sofaGamingCooldown = sampleRoutineCooldown('sofaGaming', 0.85);
          s.tvPowerMode = 'sports';
          this.teardownSofaGaming(grid, allAgents);
        }
      }
    }

    // 3. Update Active Human Micro-Idle Quirk
    if (s.humanQuirkPhase !== 'idle') {
      s.humanQuirkTimer -= dt;
      const actor = s.humanQuirkAgent;
      if (
        !actor ||
        actor.isOutdoors ||
        actor.onStairs ||
        actor.state === 'walking' ||
        s.humanQuirkTimer <= 0
      ) {
        s.humanQuirkCooldown = sampleRoutineCooldown('humanQuirks', 0.8);
        this.teardownHumanQuirk();
      }
    }

    // 4. Autonomous Cooldown Triggers (Day/Evening/Morning — respectful of nighttime sleep!)
    if (!allowAutonomy || timeOfDay === 'night') return;

    if (s.humanQuirkPhase === 'idle' && isRoutineAutoEnabled('humanQuirks')) {
      s.humanQuirkCooldown -= dt;
      if (s.humanQuirkCooldown <= 0) {
        if (!s.isAgentReservedForManual('kandy') && this.triggerHumanQuirk(registry, agents, callbacks)) {
          s.humanQuirkCooldown = sampleRoutineCooldown('humanQuirks', 0.85);
        } else {
          s.humanQuirkCooldown = 8 + simRandom() * 6;
        }
      }
    }

    if (s.tvWatchPhase === 'idle' && s.sofaGamingPhase === 'idle' && isRoutineAutoEnabled('tvWatch')) {
      s.tvWatchCooldown -= dt;
      if (s.tvWatchCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerWatchTv(grid, registry, agents, allAgents, callbacks)
        ) {
          s.tvWatchCooldown = sampleRoutineCooldown('tvWatch', 0.85);
        } else {
          s.tvWatchCooldown = 14 + simRandom() * 8;
        }
      }
    }

    if (s.sofaGamingPhase === 'idle' && s.tvWatchPhase === 'idle' && isRoutineAutoEnabled('sofaGaming')) {
      s.sofaGamingCooldown -= dt;
      if (s.sofaGamingCooldown <= 0) {
        if (
          !s.isAgentReservedForManual('kandy') &&
          this.triggerSofaGaming(grid, registry, agents, allAgents, callbacks)
        ) {
          s.sofaGamingCooldown = sampleRoutineCooldown('sofaGaming', 0.85);
        } else {
          s.sofaGamingCooldown = 18 + simRandom() * 10;
        }
      }
    }
  }
}
