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
import type { TimeOfDay } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import {
  findNearestUnoccupiedOpenIdleTile,
  findNearestUnoccupiedWalkableTile,
} from '../Occupancy';
import { simRandom } from '../rng';
import type { TabletopPropManager } from '../TabletopPropManager';
import type { WorldRegistry } from '../WorldRegistry';
import {
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type PhoneScrollMode,
  type PhoneScrollTopic,
} from './types';

const KANDY_LABEL = '👓 Kandy';
const KANDY_COLOR = '#d97706';

export const VR_RACK_PROP_IDS = [
  'bakers_rack_vr_headset',
  'bakers_rack_vr_ctrl_left',
  'bakers_rack_vr_ctrl_right',
] as const;

const PHONE_TOPICS: readonly PhoneScrollTopic[] = [
  'ai_news',
  'man_utd',
  'england_cricket',
  'england_football',
  'new_tech',
];

const PHONE_TOPIC_LINES: Record<PhoneScrollTopic, readonly string[]> = {
  ai_news: [
    'Ooh — another wild AI model drop on my feed! 📱🤖',
    'Hang on, this AI article says robots can fold laundry now?! 📱🤖',
    'Can’t stop reading this latest AI news… just one more scroll! 📱🤖',
  ],
  man_utd: [
    'Checking the Man Utd score… come on United!! 📱⚽',
    'Nooo, Man Utd need a late winner here!! 📱⚽',
    'Ooh, fresh Man Utd transfer news — interesting! 📱⚽',
  ],
  england_cricket: [
    'Let’s check the England cricket score… Bazball in full swing! 📱🏏',
    'What a six from England cricket!! Love checking the live scorecard! 📱🏏',
    'England cricket update: fingers crossed the British rain holds off! 📱🏏',
  ],
  england_football: [
    'Checking the England football score & squad news! 📱⚽',
    'Come on England football — surely it’s coming home this time?! 📱⚽',
    'Just catching up on the England football highlights! 📱⚽',
  ],
  new_tech: [
    'Oooh, check out this brand-new GPU & 3D printer tech!! 📱💻',
    'Latest new tech reviews… my wallet is already nervous! 📱💻',
    'Whoa, this new tech gadget looks proper slick! 📱✨',
  ],
};

const PHONE_TOPIC_STATUS: Record<PhoneScrollTopic, string> = {
  ai_news: 'Doom-scrolling AI news 📱',
  man_utd: 'Checking Man Utd scores 📱',
  england_cricket: 'Checking England cricket 📱',
  england_football: 'Checking England football 📱',
  new_tech: 'Reading new tech reviews 📱',
};

const VR_PLAY_LINES: readonly string[] = [
  'WHOA!! Slash left, slash right — Beat Saber high score incoming!! 🥽⚔️',
  'Whoa, duck!! Nearly clipped that virtual laser barrier!! 🥽✨',
  'Haha! Grabbing virtual gadgets in 3D space feels SO real!! 🥽🎮',
  'GET IN!! Smashed that VR boss wave!! 🥽🏆',
];

const VR_PET_WITNESS_LINES: Record<'rani' | 'raja' | 'billie' | 'milo', { label: string; color: string; line: string }> = {
  rani: {
    label: '👑 Queen Rani',
    color: '#ec4899',
    line: 'Seriously, Kandy? Waving at thin air in a plastic visor… *sigh* 👑🙄',
  },
  raja: {
    label: '👼 Raja',
    color: '#eab308',
    line: 'WAIT A SEC — is Kandy fighting invisible greebles?! LET ME HELP!! 🐱⚡',
  },
  billie: {
    label: '👼 Billie',
    color: '#64748b',
    line: 'Hmph. Human wearing the glowing visor again. Perimeter still secure. 🕶️',
  },
  milo: {
    label: '🎀 Milo',
    color: '#14b8a6',
    line: 'ARF!! KANDY ARE YOU OKAY?! WHY ARE YOU SWINGING AT THE AIR?! 🐾❓',
  },
};

const VR_CENTER_CANDIDATES: readonly TileCoord[] = [
  { floor: 0, x: 16, z: 6 },
  { floor: 0, x: 17, z: 6 },
  { floor: 0, x: 16, z: 5 },
  { floor: 0, x: 17, z: 5 },
  { floor: 0, x: 15, z: 6 },
  { floor: 0, x: 18, z: 6 },
  { floor: 0, x: 16, z: 7 },
  { floor: 0, x: 17, z: 7 },
];

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(simRandom() * items.length)] ?? items[0];
}

/**
 * Manages Kandy's V2.56 tech & leisure routines:
 * 1. **Mobile Phone Doom-Scrolling**: Pulls smartphone from right trouser pocket when sitting or
 *    strolling indoors, reads AI news / Man Utd / England cricket & football / new tech, then stows it.
 * 2. **Meta Quest VR Headset Gameplay**: Picks up headset + both Touch Plus controllers from the
 *    North Baker's Rack (suppressing Shelf 2 props cleanly in world + DVR replay), plays 3-move VR
 *    in center Living Room with pet reactions, takes off headset, and replaces all 3 props on Shelf 2.
 */
export class PhoneAndVrModule {
  /** Retained reference so teardown/preemption ALWAYS unsuppresses Baker's Rack VR props cleanly. */
  private activeVrProps: TabletopPropManager | null = null;

  constructor(private readonly state: ActivityState) {}

  private isKandyBusy(agents: ActivityAgents): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (kandy.isOutdoors || kandy.onStairs || kandy.inScriptOverride || kandy.inFreeformMotion || kandy.isJumping) {
      return true;
    }
    if (s.toiletPhase !== 'idle') return true;
    if (s.doorPhase !== 'idle' && (s.kandySummonedForOut || s.kandySummonedForReturn)) return true;
    if (s.smokePhase !== 'idle' || s.gardenSmokePhase !== 'idle' || s.coffeePhase !== 'idle') return true;
    if (s.mealPhase !== 'idle' || s.sinkWashPhase !== 'idle') return true;
    if (s.laserPhase !== 'idle') return true;
    if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return true;
    if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === kandy || s.arcadePlayer2 === kandy)) return true;
    if (s.readingPhase !== 'idle' && s.readingAgent === kandy) return true;
    if (s.rajaTpPhase === 'kandy_to_mess' || s.rajaTpPhase === 'kandy_cleaning') return true;
    if (s.teddyPhase === 'caught_spray') return true;
    if (s.kandyTidyingPropId !== null) return true;
    if (s.kitchenRefugees.has('kandy')) return true;
    if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return true;
    if (s.tvWatchPhase !== 'idle' || s.sofaGamingPhase !== 'idle' || s.humanQuirkPhase !== 'idle') {
      return true;
    }
    if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === kandy) return true;
    if (s.raniSwatKandyActive || s.isAgentInFeatherWand('kandy')) return true;
    return false;
  }

  private pickIndoorStrollTile(
    grid: NavGrid,
    kandy: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): TileCoord | null {
    const cur = kandy.getCurrentTile();
    const preferred: TileCoord[] =
      cur.floor === 0
        ? [
            { floor: 0, x: 14, z: 5 },
            { floor: 0, x: 19, z: 5 },
            { floor: 0, x: 16, z: 3 },
            { floor: 0, x: 18, z: 7 },
            { floor: 0, x: 13, z: 7 },
            { floor: 0, x: 15, z: 6 },
            { floor: 0, x: 6, z: 5 },
            { floor: 0, x: 8, z: 4 },
          ]
        : [
            { floor: 1, x: 18, z: 5 },
            { floor: 1, x: 14, z: 4 },
            { floor: 1, x: 15, z: 9 },
            { floor: 1, x: 20, z: 6 },
          ];

    // Pick a walkable tile at least ~1.2m away so Kandy genuinely strolls while scrolling!
    const shuffled = [...preferred].sort(() => simRandom() - 0.5);
    for (const candidate of shuffled) {
      const distTiles = Math.hypot(candidate.x - cur.x, candidate.z - cur.z);
      if (distTiles < 2.4) continue;
      const open = findNearestUnoccupiedWalkableTile(grid, candidate, allAgents, kandy.id, 2);
      if (open && open.floor === cur.floor && Math.hypot(open.x - cur.x, open.z - cur.z) >= 2.0) {
        return open;
      }
    }
    // Fallback: any nearby unoccupied open tile on Kandy's floor
    const fallback = findNearestUnoccupiedOpenIdleTile(grid, cur, allAgents, kandy.id, 6);
    if (fallback && (fallback.x !== cur.x || fallback.z !== cur.z)) return fallback;
    return null;
  }

  // ==================== 1. KANDY MOBILE PHONE DOOM-SCROLLING ====================

  triggerKandyPhoneScroll(
    grid: NavGrid,
    _registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    mode: PhoneScrollMode = 'auto'
  ): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (this.isKandyBusy(agents)) return false;

    const isSeatedNow = kandy.state === 'sitting' && Boolean(kandy.getActiveSlot());
    const resolvedMode: 'sit' | 'stroll' =
      mode === 'sit'
        ? isSeatedNow
          ? 'sit'
          : 'stroll'
        : mode === 'stroll'
          ? 'stroll'
          : isSeatedNow
            ? 'sit'
            : 'stroll';

    if (
      !s.leases.tryAcquire(kandy, {
        ownerId: 'kandy_phone',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownPhoneScroll(agents),
      })
    ) {
      return false;
    }

    if (resolvedMode === 'stroll' && kandy.getActiveSlot()) {
      kandy.vacateActiveSlot(grid, allAgents);
    }

    const topic = pickRandom(PHONE_TOPICS);
    const pullDur = scaledDuration(1.1, 0.35);
    const scrollDur = scaledDuration(getSimConfig().durations.phoneScrollSec, 4.0);

    s.phoneScrollMode = resolvedMode;
    s.phoneScrollTopic = topic;
    s.phoneScrollPhase = 'pull_out';
    s.phoneScrollTimer = pullDur;
    s.phoneScrollChatterTimer = Math.max(3.5, scrollDur * 0.48);
    s.phoneScrollWalkTimer = 0;
    s.phoneScrollHardTimeout = pullDur + scrollDur + 14;

    kandy.inScriptOverride = true;
    kandy.stopWalking(false);
    kandy.carriedItem = 'smartphone';
    kandy.kandyAction = 'phone_pull_out';
    kandy.speedMultiplier = 1.0;
    if (resolvedMode === 'sit' && kandy.state === 'sitting') {
      kandy.state = 'sitting';
    } else {
      kandy.state = 'standing_use';
    }
    kandy.statusLabel = 'Pulling out mobile phone 📱';

    callbacks.playSound?.('laser_click');
    recordSimTrace('routine', `📱 Kandy Phone Doom-Scroll started (${resolvedMode}, ${topic})`);
    return true;
  }

  teardownPhoneScroll(agents: ActivityAgents): void {
    const s = this.state;
    const { kandy } = agents;
    const wasActive = s.phoneScrollPhase !== 'idle';

    s.phoneScrollPhase = 'idle';
    s.phoneScrollTimer = 0;
    s.phoneScrollHardTimeout = 0;
    s.phoneScrollChatterTimer = 0;
    s.phoneScrollWalkTimer = 0;

    if (kandy.carriedItem === 'smartphone') {
      kandy.carriedItem = 'none';
    }
    if (
      kandy.kandyAction === 'phone_pull_out' ||
      kandy.kandyAction === 'phone_doom_scroll' ||
      kandy.kandyAction === 'phone_put_away'
    ) {
      kandy.kandyAction = 'none';
    }
    kandy.speedMultiplier = 1.0;

    if (wasActive) {
      const keepSeated = Boolean(kandy.getActiveSlot()) && kandy.state === 'sitting';
      if (
        !s.leases.release(kandy, 'kandy_phone', {
          stopWalk: !keepSeated,
          resetStateToIdle: !keepSeated,
        }) &&
        !s.leases.hasLease(kandy)
      ) {
        kandy.releaseScriptSafely({
          stopWalk: !keepSeated,
          resetStateToIdle: !keepSeated,
        });
      }
      if (keepSeated) {
        kandy.statusLabel = 'Relaxing';
      }
    }
  }

  updatePhoneScroll(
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
    const { kandy } = agents;

    if (s.phoneScrollPhase === 'idle') {
      if (
        allowAuto &&
        isRoutineAutoEnabled('phoneDoomScroll') &&
        s.phoneScrollCooldown <= 0 &&
        timeOfDay !== 'night' &&
        kandy.state !== 'napping' &&
        !s.isAgentReservedForManual('kandy') &&
        !s.pausedReading &&
        !s.pausedMeal &&
        (kandy.state === 'sitting' || kandy.state === 'idle' || kandy.state === 'walking')
      ) {
        const started = this.triggerKandyPhoneScroll(
          grid,
          registry,
          agents,
          allAgents,
          callbacks,
          'auto'
        );
        if (!started) {
          s.phoneScrollCooldown = 22;
        }
      }
      return;
    }

    s.phoneScrollHardTimeout -= dt;
    if (s.phoneScrollHardTimeout <= 0 || kandy.isOutdoors || kandy.onStairs) {
      this.teardownPhoneScroll(agents);
      s.phoneScrollCooldown = sampleRoutineCooldown('phoneDoomScroll', 0.25);
      return;
    }

    if (s.phoneScrollPhase === 'pull_out') {
      s.phoneScrollTimer -= dt;
      if (s.phoneScrollTimer <= 0) {
        const scrollDur = scaledDuration(getSimConfig().durations.phoneScrollSec, 4.0);
        s.phoneScrollPhase = 'scrolling';
        s.phoneScrollTimer = scrollDur;
        s.phoneScrollChatterTimer = Math.max(3.5, scrollDur * 0.5);
        s.phoneScrollWalkTimer = 0.15;

        kandy.carriedItem = 'smartphone';
        kandy.kandyAction = 'phone_doom_scroll';
        kandy.statusLabel = PHONE_TOPIC_STATUS[s.phoneScrollTopic];

        const firstLine = pickRandom(PHONE_TOPIC_LINES[s.phoneScrollTopic]);
        callbacks.showBubble('kandy', KANDY_LABEL, KANDY_COLOR, firstLine, 3.4);

        if (s.phoneScrollMode === 'stroll') {
          kandy.speedMultiplier = 0.58;
          const dest = this.pickIndoorStrollTile(grid, kandy, allAgents);
          if (dest) {
            kandy.walkToTile(grid, dest, PHONE_TOPIC_STATUS[s.phoneScrollTopic], allAgents);
          }
        }
      }
      return;
    }

    if (s.phoneScrollPhase === 'scrolling') {
      s.phoneScrollTimer -= dt;
      s.phoneScrollChatterTimer -= dt;
      if (s.phoneScrollChatterTimer <= 0 && s.phoneScrollTimer > 2.2) {
        s.phoneScrollChatterTimer = 999;
        // Optionally pivot to a second doom-scroll topic mid-session!
        if (simRandom() < 0.45) {
          s.phoneScrollTopic = pickRandom(PHONE_TOPICS);
          kandy.statusLabel = PHONE_TOPIC_STATUS[s.phoneScrollTopic];
        }
        const followLine = pickRandom(PHONE_TOPIC_LINES[s.phoneScrollTopic]);
        callbacks.showBubble('kandy', KANDY_LABEL, KANDY_COLOR, followLine, 3.2);
      }

      if (s.phoneScrollMode === 'stroll') {
        kandy.speedMultiplier = 0.58;
        if (kandy.path.length === 0 && !kandy.onStairs) {
          // Restore phone posture & label right after CharacterAgent.onArriveAtGoal resets them!
          kandy.state = 'standing_use';
          kandy.statusLabel = PHONE_TOPIC_STATUS[s.phoneScrollTopic];
          s.phoneScrollWalkTimer -= dt;
          if (s.phoneScrollWalkTimer <= 0 && s.phoneScrollTimer > 2.0) {
            const dest = this.pickIndoorStrollTile(grid, kandy, allAgents);
            if (dest) {
              kandy.walkToTile(grid, dest, PHONE_TOPIC_STATUS[s.phoneScrollTopic], allAgents);
              s.phoneScrollWalkTimer = 1.6;
            } else {
              s.phoneScrollWalkTimer = 2.0;
            }
          }
        }
      }

      if (s.phoneScrollTimer <= 0) {
        const putDur = scaledDuration(1.0, 0.35);
        s.phoneScrollPhase = 'put_away';
        s.phoneScrollTimer = putDur;
        kandy.stopWalking(false);
        kandy.speedMultiplier = 1.0;
        kandy.kandyAction = 'phone_put_away';
        if (!(s.phoneScrollMode === 'sit' && kandy.state === 'sitting')) {
          kandy.state = 'standing_use';
        }
        kandy.statusLabel = 'Slipping phone back in pocket 📱';
        callbacks.playSound?.('laser_click');
      }
      return;
    }

    if (s.phoneScrollPhase === 'put_away') {
      s.phoneScrollTimer -= dt;
      if (s.phoneScrollTimer <= 0) {
        s.phoneScrollCooldown = sampleRoutineCooldown('phoneDoomScroll', 0.25);
        this.teardownPhoneScroll(agents);
      }
    }
  }

  // ==================== 2. KANDY META QUEST VR HEADSET GAMEPLAY ====================

  private areAllVrPropsIntactOnRack(props: TabletopPropManager): boolean {
    for (const id of VR_RACK_PROP_IDS) {
      const prop = props.getById(id);
      if (!prop || prop.status !== 'on_surface' || props.isPropSuppressed(id)) {
        return false;
      }
    }
    return true;
  }

  private setAllVrPropsSuppressed(props: TabletopPropManager | null, suppressed: boolean): void {
    if (!props) return;
    for (const id of VR_RACK_PROP_IDS) {
      props.setPropSuppressed(id, suppressed);
    }
  }

  private findBakersRackSlot(registry: WorldRegistry) {
    const rack = registry.getAll().find((o) => o.def.defId === 'marvel_bakers_rack');
    if (!rack) return null;
    const slots = registry.resolveSlots(rack, 'human');
    return slots.find((sl) => sl.slotId === 'admire_marvel_rack') ?? slots[0] ?? null;
  }

  private findVrPlayspaceTile(
    grid: NavGrid,
    kandy: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): TileCoord | null {
    for (const c of VR_CENTER_CANDIDATES) {
      if (
        grid.isWalkable(c.floor, c.x, c.z) &&
        !allAgents.some((a) => {
          if (a === kandy || a.floor !== c.floor || a.isOutdoors) return false;
          const t = a.getCurrentTile();
          return Math.hypot(t.x - c.x, t.z - c.z) < 1.25;
        })
      ) {
        return c;
      }
    }
    return (
      findNearestUnoccupiedOpenIdleTile(grid, { floor: 0, x: 16, z: 6 }, allAgents, kandy.id, 6) ??
      findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 16, z: 6 }, allAgents, kandy.id, 6)
    );
  }

  triggerKandyVrGameplay(
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (this.isKandyBusy(agents)) return false;
    if (!this.areAllVrPropsIntactOnRack(props)) return false;

    const rackSlot = this.findBakersRackSlot(registry);
    if (!rackSlot) return false;

    const playTile = this.findVrPlayspaceTile(grid, kandy, allAgents);
    if (!playTile) return false;

    const rackApproach =
      findNearestUnoccupiedWalkableTile(grid, rackSlot.approachTile, allAgents, kandy.id, 2) ??
      rackSlot.approachTile;

    if (
      !s.leases.tryAcquire(kandy, {
        ownerId: 'kandy_vr',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownVrGameplay(agents),
      })
    ) {
      return false;
    }

    if (kandy.getActiveSlot()) {
      kandy.vacateActiveSlot(grid, allAgents);
    }

    if (!kandy.walkToTile(grid, rackApproach, 'Grabbing Meta Quest VR from rack 🥽', allAgents)) {
      s.leases.release(kandy, 'kandy_vr');
      return false;
    }

    this.activeVrProps = props;
    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));
    s.vrPhase = 'to_rack_pickup';
    s.vrTimer = 0;
    s.vrRepathRetries = 0;
    s.vrChatterTimer = 0;
    s.vrWitnessSpoken = false;
    s.vrPlayTile = playTile;
    s.vrHardTimeout = Math.ceil(44 / speedFactor);

    kandy.inScriptOverride = true;
    kandy.speedMultiplier = 1.0;

    recordSimTrace('routine', '🥽 Kandy Meta Quest VR Gameplay started');
    callbacks.showBubble(
      'kandy',
      KANDY_LABEL,
      KANDY_COLOR,
      'Time for a quick Meta Quest VR session!! 🥽✨',
      2.8
    );
    return true;
  }

  teardownVrGameplay(agents: ActivityAgents, propsOverride?: TabletopPropManager): void {
    const s = this.state;
    const { kandy } = agents;
    const wasActive = s.vrPhase !== 'idle';

    // ALWAYS unsuppress all 3 Baker's Rack VR props so Shelf 2 is never left missing its VR kit!
    this.setAllVrPropsSuppressed(propsOverride ?? this.activeVrProps, false);
    this.activeVrProps = null;

    s.vrPhase = 'idle';
    s.vrTimer = 0;
    s.vrHardTimeout = 0;
    s.vrRepathRetries = 0;
    s.vrChatterTimer = 0;
    s.vrWitnessSpoken = false;

    if (kandy.carriedItem === 'vr_gear' || kandy.carriedItem === 'vr_controllers') {
      kandy.carriedItem = 'none';
    }
    if (
      kandy.kandyAction === 'vr_put_on' ||
      kandy.kandyAction === 'vr_play' ||
      kandy.kandyAction === 'vr_take_off'
    ) {
      kandy.kandyAction = 'none';
    }
    kandy.speedMultiplier = 1.0;

    if (wasActive) {
      if (
        !s.leases.release(kandy, 'kandy_vr') &&
        !s.leases.hasLease(kandy)
      ) {
        kandy.releaseScriptSafely();
      }
    }
  }

  private maybeTriggerVrPetSpectator(
    agents: ActivityAgents,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    if (s.vrWitnessSpoken) return;
    const candidates: Array<'raja' | 'milo' | 'billie' | 'rani'> = ['raja', 'milo', 'billie', 'rani'];
    for (const petId of candidates) {
      const pet = agents[petId];
      if (
        pet.floor === 0 &&
        !pet.isOutdoors &&
        !pet.onStairs &&
        !pet.inScriptOverride &&
        pet.miloAction !== 'blanket_cower' &&
        pet.state !== 'napping' &&
        pet.currentRoom === 'living_room'
      ) {
        const meta = VR_PET_WITNESS_LINES[petId];
        s.vrWitnessSpoken = true;
        callbacks.showBubble(petId, meta.label, meta.color, meta.line, 3.4);
        return;
      }
    }
  }

  private failVrAndBackoff(agents: ActivityAgents, props: TabletopPropManager): void {
    this.teardownVrGameplay(agents, props);
    this.state.vrCooldown = Math.max(this.state.vrCooldown, 24);
  }

  updateVrGameplay(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    props: TabletopPropManager,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAuto: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { kandy } = agents;

    if (s.vrPhase === 'idle') {
      if (
        allowAuto &&
        isRoutineAutoEnabled('vrGameplay') &&
        s.vrCooldown <= 0 &&
        timeOfDay !== 'night' &&
        kandy.state !== 'napping' &&
        !s.isAgentReservedForManual('kandy') &&
        !s.pausedReading &&
        !s.pausedMeal
      ) {
        const started = this.triggerKandyVrGameplay(
          grid,
          registry,
          props,
          agents,
          allAgents,
          callbacks
        );
        if (!started) {
          s.vrCooldown = 28;
        }
      }
      return;
    }

    this.activeVrProps = props;
    s.vrHardTimeout -= dt;
    if (s.vrHardTimeout <= 0 || kandy.isOutdoors) {
      this.teardownVrGameplay(agents, props);
      s.vrCooldown = sampleRoutineCooldown('vrGameplay', 0.25);
      return;
    }

    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));

    if (s.vrPhase === 'to_rack_pickup') {
      if (!kandy.onStairs && kandy.path.length === 0) {
        const rackSlot = this.findBakersRackSlot(registry);
        if (!rackSlot) {
          this.failVrAndBackoff(agents, props);
          return;
        }
        const targetWorld = tileToWorld(rackSlot.approachTile.x, rackSlot.approachTile.z, rackSlot.approachTile.floor);
        const dist = Math.hypot(kandy.position.x - targetWorld.x, kandy.position.z - targetWorld.z);
        if (kandy.floor !== rackSlot.approachTile.floor || dist > 1.35) {
          if (s.vrRepathRetries < 3) {
            s.vrRepathRetries++;
            const retryTile =
              findNearestUnoccupiedWalkableTile(grid, rackSlot.approachTile, allAgents, kandy.id, 2) ??
              rackSlot.approachTile;
            kandy.walkToTile(grid, retryTile, 'Grabbing Meta Quest VR from rack 🥽', allAgents);
            return;
          }
          this.failVrAndBackoff(agents, props);
          return;
        }

        // Verify all 3 VR props are still intact on Shelf 2 (a cat may have batted one mid-walk!)
        if (!this.areAllVrPropsIntactOnRack(props)) {
          callbacks.showBubble(
            'kandy',
            KANDY_LABEL,
            KANDY_COLOR,
            'Oi! Someone knocked my VR gear off the Baker’s Rack! 🥽😅',
            3.0
          );
          this.failVrAndBackoff(agents, props);
          return;
        }

        s.vrPhase = 'pickup_gear';
        s.vrTimer = scaledDuration(0.85, 0.35);
        s.vrHardTimeout = Math.ceil(36 / speedFactor);
        s.vrRepathRetries = 0;

        kandy.yaw = rackSlot.facingYaw;
        kandy.state = 'standing_use';
        kandy.carriedItem = 'vr_gear';
        kandy.statusLabel = 'Lifting VR headset & controllers 🥽';
        this.setAllVrPropsSuppressed(props, true);
        callbacks.playSound?.('item_pickup');
      }
      return;
    }

    if (s.vrPhase === 'pickup_gear') {
      s.vrTimer -= dt;
      if (s.vrTimer <= 0) {
        const playTile = this.findVrPlayspaceTile(grid, kandy, allAgents) ?? s.vrPlayTile;
        s.vrPlayTile = playTile;
        if (!kandy.walkToTile(grid, playTile, 'Clearing Living Room VR playspace 🥽', allAgents)) {
          this.failVrAndBackoff(agents, props);
          return;
        }
        s.vrPhase = 'to_playspace';
        s.vrRepathRetries = 0;
        s.vrHardTimeout = Math.ceil(32 / speedFactor);
      }
      return;
    }

    if (s.vrPhase === 'to_playspace') {
      if (!kandy.onStairs && kandy.path.length === 0) {
        const targetWorld = tileToWorld(s.vrPlayTile.x, s.vrPlayTile.z, s.vrPlayTile.floor);
        const dist = Math.hypot(kandy.position.x - targetWorld.x, kandy.position.z - targetWorld.z);
        if (kandy.floor !== 0 || dist > 1.45) {
          if (s.vrRepathRetries < 3) {
            s.vrRepathRetries++;
            const retry = this.findVrPlayspaceTile(grid, kandy, allAgents) ?? s.vrPlayTile;
            s.vrPlayTile = retry;
            kandy.walkToTile(grid, retry, 'Clearing Living Room VR playspace 🥽', allAgents);
            return;
          }
          this.failVrAndBackoff(agents, props);
          return;
        }

        const putOnDur = scaledDuration(2.4, 0.35);
        s.vrPhase = 'putting_on';
        s.vrTimer = putOnDur;
        s.vrHardTimeout = putOnDur + scaledDuration(cfg.durations.vrPlaySec, 5.0) + 28;

        // Face South (+Z, yaw = 0) toward the front dollhouse cutaway camera for the clearest VR view!
        kandy.yaw = 0;
        kandy.state = 'standing_use';
        kandy.carriedItem = 'vr_gear';
        kandy.kandyAction = 'vr_put_on';
        kandy.statusLabel = 'Putting on Meta Quest VR headset 🥽';
        callbacks.playSound?.('shield_activate');
      }
      return;
    }

    if (s.vrPhase === 'putting_on') {
      s.vrTimer -= dt;
      if (s.vrTimer <= 0) {
        const playDur = scaledDuration(cfg.durations.vrPlaySec, 5.0);
        s.vrPhase = 'playing';
        s.vrTimer = playDur;
        s.vrChatterTimer = Math.min(3.2, playDur * 0.35);
        s.vrHardTimeout = playDur + 26;

        kandy.state = 'standing_use';
        kandy.carriedItem = 'vr_controllers';
        kandy.kandyAction = 'vr_play';
        kandy.statusLabel = 'Playing Meta Quest VR!! 🥽⚔️';
        callbacks.playSound?.('arcade_beep');
        callbacks.showBubble('kandy', KANDY_LABEL, KANDY_COLOR, pickRandom(VR_PLAY_LINES), 3.2);
      }
      return;
    }

    if (s.vrPhase === 'playing') {
      s.vrTimer -= dt;
      s.vrChatterTimer -= dt;
      if (s.vrChatterTimer <= 0 && s.vrTimer > 2.2) {
        if (!s.vrWitnessSpoken) {
          this.maybeTriggerVrPetSpectator(agents, callbacks);
          s.vrChatterTimer = Math.max(4.0, s.vrTimer * 0.55);
        } else {
          callbacks.showBubble('kandy', KANDY_LABEL, KANDY_COLOR, pickRandom(VR_PLAY_LINES), 3.0);
          callbacks.playSound?.('speed_whoosh');
          s.vrChatterTimer = 999;
        }
      }

      if (s.vrTimer <= 0) {
        const takeOffDur = scaledDuration(2.1, 0.35);
        s.vrPhase = 'taking_off';
        s.vrTimer = takeOffDur;
        s.vrHardTimeout = takeOffDur + Math.ceil(32 / speedFactor);

        kandy.state = 'standing_use';
        kandy.carriedItem = 'vr_gear';
        kandy.kandyAction = 'vr_take_off';
        kandy.statusLabel = 'Taking off VR headset 🥽';
        callbacks.playSound?.('shield_deactivate');
        callbacks.showBubble(
          'kandy',
          KANDY_LABEL,
          KANDY_COLOR,
          'Phew!! What a workout — back to reality! 🥽😅',
          2.8
        );
      }
      return;
    }

    if (s.vrPhase === 'taking_off') {
      s.vrTimer -= dt;
      if (s.vrTimer <= 0) {
        const rackSlot = this.findBakersRackSlot(registry);
        if (!rackSlot) {
          this.failVrAndBackoff(agents, props);
          return;
        }
        const returnTile =
          findNearestUnoccupiedWalkableTile(grid, rackSlot.approachTile, allAgents, kandy.id, 2) ??
          rackSlot.approachTile;

        kandy.kandyAction = 'none';
        kandy.carriedItem = 'vr_gear';
        if (!kandy.walkToTile(grid, returnTile, 'Putting VR gear back on Baker’s Rack 🥽', allAgents)) {
          this.failVrAndBackoff(agents, props);
          return;
        }
        s.vrPhase = 'to_rack_return';
        s.vrRepathRetries = 0;
        s.vrHardTimeout = Math.ceil(36 / speedFactor);
      }
      return;
    }

    if (s.vrPhase === 'to_rack_return') {
      if (!kandy.onStairs && kandy.path.length === 0) {
        const rackSlot = this.findBakersRackSlot(registry);
        if (!rackSlot) {
          this.failVrAndBackoff(agents, props);
          return;
        }
        const targetWorld = tileToWorld(rackSlot.approachTile.x, rackSlot.approachTile.z, rackSlot.approachTile.floor);
        const dist = Math.hypot(kandy.position.x - targetWorld.x, kandy.position.z - targetWorld.z);
        if (kandy.floor !== rackSlot.approachTile.floor || dist > 1.45) {
          if (s.vrRepathRetries < 3) {
            s.vrRepathRetries++;
            const retry =
              findNearestUnoccupiedWalkableTile(grid, rackSlot.approachTile, allAgents, kandy.id, 2) ??
              rackSlot.approachTile;
            kandy.walkToTile(grid, retry, 'Putting VR gear back on Baker’s Rack 🥽', allAgents);
            return;
          }
          this.failVrAndBackoff(agents, props);
          return;
        }

        s.vrPhase = 'return_gear';
        s.vrTimer = scaledDuration(0.75, 0.3);
        s.vrHardTimeout = 10;

        kandy.yaw = rackSlot.facingYaw;
        kandy.state = 'standing_use';
        kandy.kandyAction = 'none';
        kandy.carriedItem = 'none';
        kandy.statusLabel = 'Setting Meta Quest VR back on Shelf 2 🥽';
        this.setAllVrPropsSuppressed(props, false);
        callbacks.playSound?.('item_drop');
      }
      return;
    }

    if (s.vrPhase === 'return_gear') {
      s.vrTimer -= dt;
      if (s.vrTimer <= 0) {
        s.vrCooldown = sampleRoutineCooldown('vrGameplay', 0.25);
        this.teardownVrGameplay(agents, props);
      }
    }
  }
}
