import { FLOOR_HEIGHT, tileToWorld, type TileCoord } from '../../config/houseLayout';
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
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import { simRandom } from '../rng';
import type { WorldRegistry } from '../WorldRegistry';
import {
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type FeatherWandCatId,
  type FeatherWandHolderId,
  type FeatherWandOptions,
} from './types';

const ALL_CAT_IDS: readonly FeatherWandCatId[] = ['raja', 'billie', 'rani'];

const ACTOR_META: Record<
  FeatherWandHolderId | FeatherWandCatId,
  { label: string; color: string; sfx?: 'bark_milo' | 'meow_raja' | 'meow_billie' | 'meow_rani' }
> = {
  kandy: { label: '👓 Kandy', color: '#d97706' },
  milo: { label: '🎀 Milo', color: '#0d9488', sfx: 'bark_milo' },
  raja: { label: '👼 Raja', color: '#eab308', sfx: 'meow_raja' },
  billie: { label: '👼 Billie', color: '#64748b', sfx: 'meow_billie' },
  rani: { label: '👑 Queen Rani', color: '#ec4899', sfx: 'meow_rani' },
};

const KANDY_TEASE_START_LINES = [
  'Come on {cat} — catch the pretty feathers!! 🪶😄',
  'Ooh {cat}, look what I’ve got — ready to pounce?! 🪶✨',
] as const;

const MILO_TEASE_START_LINES = [
  '*muffled around stick* C’mon {cat}!! Catch the feathers!! 🪶🐶',
  '*waves wand proudly* Hey {cat} — bet you can’t catch this birdie!! 🪶🐾',
] as const;

const KANDY_WHIP_AWAY_LINES = [
  '*WHOOSH!* HAHA — TOO SLOW {cat}!! Missed it by a whisker! 🪶😂',
  'Ooh almost!! *whips wand away!* Gotta be quicker than that! 🪶😜',
] as const;

const MILO_WHIP_AWAY_LINES = [
  '*BOING + YANK!* HEHE TOO SLOW {cat}!! 🪶💨',
  '*hops & whips stick up!* Missed it!! Try again {cat}!! 🪶🐶',
] as const;

const CAT_MISS_LINES: Record<FeatherWandCatId, readonly string[]> = {
  raja: [
    'WAIT — WHERE DID THE BIRDIE GO?! Again!! 🪶😳',
    '*pounces empty air* HEY! That feather teleported!! 🪶⚡',
  ],
  billie: [
    'Oi! Cheeky trick whipping it away at the last second! 🪶😆',
    '*swipes mid-air* Nearly had those feathers — one more go! 🪶🐾',
  ],
  rani: [
    'Hmph! That feather clearly cheated, Kandy! 👑😤',
    'Ahem… I *allowed* it to escape for royal suspense! 🪶👑',
  ],
};

const RANI_DISDAIN_MILO_LINES = [
  'A Queen does NOT chase a slobbery dog-waved stick, Milo. Kindly take it elsewhere. 👑😒',
  'Honestly, Milo… wave that frantic stick at Raja. Royal dignity intact! 👑🙄',
] as const;

const RANI_DISDAIN_KANDY_LINES = [
  'Not right now, Kandy — a Queen only pounces when the mood strikes. 👑😒',
  '*turns nose up* Perhaps later, Kandy… I am far too regal at the moment. 👑✨',
] as const;

const RANI_ACCEPT_KANDY_LINES = [
  'Oh, very well Kandy… ONE dignified royal pounce! 🪶👑',
  'Hmm… those feathers *do* look rather shiny. Proceed, butler! 🪶👑',
] as const;

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(simRandom() * items.length)] ?? items[0];
}

function fmt(template: string, catName: string): string {
  return template.replace('{cat}', catName);
}

/**
 * V2.58 Milestone 4 — Cat Feather Stick Toy (`cat_feather_wand`):
 * - **Strict Holder Exclusivity:** ONLY Kandy (in right hand) or Milo (in mouth) may pick up & wave the wand.
 * - Walks to `cat_feather_wand_1` beside Milo's under-TV toys, transiently removes it from WorldRegistry,
 *   and seeks the nearest awake free indoor cat (`raja`, `billie`, `rani`).
 * - **Queen Rani Selective/Regal Rule:**
 *   - Milo → Rani: ALWAYS refused with icy regal disdain (`feather_disdain`), then Milo tries the next cat!
 *   - Kandy → Rani: selective (`simConfig.probabilities.featherRaniAcceptKandy`, default 45%); either
 *     joins for dignified pounces (`feather_pounce`) or refuses regally (`feather_disdain`)!
 * - **Synchronized Last-Second Whip-Away:** Holder (`feather_tease`) & cat (`feather_pounce`) run in lockstep
 *   with `evaluateFeatherPlayCycle` (3.6s stalk → butt-wiggle → ballistic pounce + last-second whip-away!).
 * - Always returns and restores `cat_feather_wand_1` to WorldRegistry on completion OR preemption!
 */
export class FeatherWandModule {
  private candidateDispatched = false;
  private wandWalkRetries = 0;
  private approachRepathRetries = 0;
  private invitedCatDownId: FeatherWandCatId | null = null;
  private activeRegistry: WorldRegistry | null = null;
  private activeCallbacks: ActivityCallbacks | null = null;

  constructor(private readonly state: ActivityState) {}

  /** Scales walk timeouts cleanly for cross-floor travel & lowered character speed sliders. */
  private calcWalkTimeout(holderId: FeatherWandHolderId, sameFloor: boolean): number {
    const speedScale = Math.max(0.35, getSimConfig().characterSpeeds[holderId] ?? 1.0);
    const baseSec = sameFloor ? 15.0 : 24.0;
    return Math.max(baseSec, baseSec / speedScale);
  }

  private isAgentCoreBusy(agent: CharacterAgent, allowJumping = false): boolean {
    if (
      agent.isOutdoors ||
      agent.onStairs ||
      agent.inScriptOverride ||
      agent.inFreeformMotion ||
      (!allowJumping && agent.isJumping)
    ) {
      return true;
    }
    return this.state.isAgentReservedForManual(agent.id);
  }

  private isHolderFree(
    holderId: FeatherWandHolderId,
    agents: ActivityAgents,
    allowNapping: boolean
  ): boolean {
    const s = this.state;
    const holder = agents[holderId];
    if (this.isAgentCoreBusy(holder)) return false;
    if (!allowNapping && holder.state === 'napping') return false;
    if (s.kitchenRefugees.has(holderId)) return false;
    if (s.featherWandPhase !== 'idle') return false;

    if (holderId === 'kandy') {
      if (s.toiletPhase !== 'idle') return false;
      if (s.doorPhase !== 'idle' && (s.kandySummonedForOut || s.kandySummonedForReturn)) return false;
      if (s.smokePhase !== 'idle' || s.gardenSmokePhase !== 'idle' || s.coffeePhase !== 'idle') return false;
      if (s.mealPhase !== 'idle' || s.sinkWashPhase !== 'idle') return false;
      if (s.laserPhase !== 'idle' || s.teddyPhase === 'caught_spray') return false;
      if (s.arcadePhase !== 'idle' && (s.arcadePlayer1 === holder || s.arcadePlayer2 === holder)) return false;
      if (s.readingPhase !== 'idle' && s.readingAgent === holder) return false;
      if (s.phoneScrollPhase !== 'idle' || s.vrPhase !== 'idle') return false;
      if (s.tvWatchPhase !== 'idle' && s.tvWatchAgent === holder) return false;
      if (s.sofaGamingPhase !== 'idle' && (s.sofaGamingPlayer1 === holder || s.sofaGamingPlayer2 === holder)) return false;
      if (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent === holder) return false;
      if (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent === holder) return false;
      if (s.rajaTpPhase === 'kandy_to_mess' || s.rajaTpPhase === 'kandy_cleaning') return false;
      if (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') return false;
      if (s.guardPhase !== 'idle' && s.guardThief?.id === 'kandy') return false;
      if (s.raniSwatKandyActive) return false;
      if (s.kandyTidyingPropId !== null) return false;
      return true;
    }

    // Milo busy guards
    if (s.catFlapTrips.has('milo') || s.gardenChasePhase !== 'idle') return false;
    if (s.blanketPhase !== 'idle' || s.guardPhase !== 'idle' || s.teddyPhase !== 'idle') return false;
    if (s.tugPhase !== 'idle') return false;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === 'milo' || s.bellyHelperId === 'milo')) return false;
    if (s.raniSwatPhase !== 'idle') return false;
    return true;
  }

  private isCatFreeToPlay(
    catId: FeatherWandCatId,
    agents: ActivityAgents,
    allowInvitedJump = false
  ): boolean {
    const s = this.state;
    const cat = agents[catId];
    const allowJump = allowInvitedJump && this.invitedCatDownId === catId;
    if (this.isAgentCoreBusy(cat, allowJump) || cat.state === 'napping') return false;
    if (catId !== 'billie' && s.kitchenRefugees.has(catId)) return false;
    if (s.guardPhase !== 'idle' && s.guardThief?.id === catId) return false;
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === catId || s.bellyHelperId === catId)) return false;
    if (s.tugPhase !== 'idle' && s.tugPartnerId === catId) return false;

    if (catId === 'rani') {
      if (s.doorPhase !== 'idle' || s.raniMirrorPhase !== 'idle') return false;
      if (s.laserPhase === 'rani_tease') return false;
      if (s.raniSwatPhase !== 'idle') return false;
    } else if (catId === 'raja') {
      if (s.catFlapTrips.has('raja') || s.gardenChasePhase !== 'idle') return false;
      if (s.laserPhase !== 'idle') return false;
      if (s.rajaTpPhase === 'to_roll' || s.rajaTpPhase === 'unraveling' || s.rajaTpPhase === 'pouncing_pile') {
        return false;
      }
      if (s.raniSwatRajaActive) return false;
    } else if (catId === 'billie') {
      if (s.catFlapTrips.has('billie')) return false;
      if (s.gingerIntruderPhase !== 'idle' && !s.billiePoliceDutyFinished) return false;
      if (s.billieSecurityPhase !== 'idle') return false;
      if (s.raniSwatBillieActive) return false;
    }
    return true;
  }

  private groundAgentSafely(agent: CharacterAgent, grid: NavGrid): void {
    if (agent.isOutdoors || agent.onStairs) return;
    const tile = agent.getCurrentTile();
    if (!grid.isWalkable(tile.floor, tile.x, tile.z)) {
      const safe = findNearestUnoccupiedWalkableTile(grid, tile, [], agent.id, 3);
      if (safe) {
        const w = tileToWorld(safe.x, safe.z, safe.floor);
        agent.position = { x: w.x, y: w.y, z: w.z };
      }
    }
    agent.position = {
      x: agent.position.x,
      y: agent.floor * 3.2,
      z: agent.position.z,
    };
  }

  private restoreWandHome(
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const s = this.state;
    const home = s.featherWandHome;
    if (!home || !s.featherWandRemovedFromWorld) return;
    s.featherWandRemovedFromWorld = false;

    if (registry.get(home.instanceId)) return;

    callbacks.runTransientWorldMutation(() => {
      const res = registry.placeNew(
        home.instanceId,
        'cat_feather_wand',
        home.floor,
        home.x,
        home.z,
        home.rotation,
        true
      );
      if (!res.valid && grid) {
        const fallback = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: home.floor, x: home.x, z: home.z },
          [],
          home.instanceId,
          4
        );
        if (fallback) {
          registry.placeNew(
            home.instanceId,
            'cat_feather_wand',
            fallback.floor,
            fallback.x,
            fallback.z,
            home.rotation,
            true
          );
        }
      }
    });
  }

  private clearHolderVisuals(holder: CharacterAgent): void {
    holder.carriedItem = 'none';
    if (holder.id === 'kandy' && holder.kandyAction === 'feather_tease') {
      holder.kandyAction = 'none';
    }
    if (holder.id === 'milo' && holder.miloAction === 'feather_tease') {
      holder.miloAction = 'none';
    }
  }

  private clearCatVisuals(cat: CharacterAgent): void {
    if (cat.catAction === 'feather_pounce' || cat.catAction === 'feather_disdain') {
      cat.catAction = 'none';
    }
  }

  private setHolderTease(holder: CharacterAgent, active: boolean): void {
    if (holder.id === 'kandy') {
      holder.kandyAction = active ? 'feather_tease' : 'none';
    } else if (holder.id === 'milo') {
      holder.miloAction = active ? 'feather_tease' : 'none';
    }
  }

  private findPlayStandTile(
    grid: NavGrid,
    cat: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    holderId: FeatherWandHolderId
  ): TileCoord | null {
    const ct = cat.getCurrentTile();
    const catWorld = tileToWorld(ct.x, ct.z, ct.floor);
    // Prefer a clean tile ~2 tiles (1.0m) away from the cat with wall-free line-of-sight to wave the wand!
    const ringOffsets: ReadonlyArray<[number, number]> = [
      [0, 2],
      [0, -2],
      [2, 0],
      [-2, 0],
      [2, 1],
      [-2, 1],
      [2, -1],
      [-2, -1],
      [1, 2],
      [-1, 2],
      [1, -2],
      [-1, -2],
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ];
    for (const [dx, dz] of ringOffsets) {
      const tx = ct.x + dx;
      const tz = ct.z + dz;
      if (!grid.isWalkable(ct.floor, tx, tz)) continue;
      // Strictly reject any stand tile on the far side of an interior wall!
      const candWorld = tileToWorld(tx, tz, ct.floor);
      if (grid.doesSegmentHitWall(ct.floor, candWorld.x, candWorld.z, catWorld.x, catWorld.z)) {
        continue;
      }
      if (
        Math.abs(dx) <= 1 &&
        Math.abs(dz) <= 1 &&
        grid.isBlockedByWallEdge(ct.floor, ct.x, ct.z, tx, tz)
      ) {
        continue;
      }
      const picked = findNearestUnoccupiedWalkableTile(
        grid,
        { floor: ct.floor, x: tx, z: tz },
        allAgents,
        holderId,
        0
      );
      if (picked && picked.floor === ct.floor) return picked;
    }
    const fallback = findNearestUnoccupiedWalkableTile(grid, ct, allAgents, holderId, 3);
    if (fallback && fallback.floor === ct.floor) {
      const fbWorld = tileToWorld(fallback.x, fallback.z, fallback.floor);
      if (!grid.doesSegmentHitWall(ct.floor, fbWorld.x, fbWorld.z, catWorld.x, catWorld.z)) {
        return fallback;
      }
    }
    return null;
  }

  private dispatchReturnWand(
    grid: NavGrid,
    holder: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    agents: ActivityAgents
  ): void {
    const s = this.state;
    this.setHolderTease(holder, false);
    const home = s.featherWandHome;
    const holderId = s.featherWandHolderId;
    if (!home || !holderId) {
      this.teardownFeatherWand(agents, registry, callbacks, grid);
      return;
    }
    const returnTile = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: home.floor, x: home.x, z: home.z },
      allAgents,
      holder.id,
      3
    );
    if (
      !returnTile ||
      !holder.walkToTile(grid, returnTile, 'Putting the feather stick back beside Milo’s toys 🪶', allAgents)
    ) {
      this.teardownFeatherWand(agents, registry, callbacks, grid);
      return;
    }
    s.featherWandPhase = 'returning_wand';
    const returnTimeout = this.calcWalkTimeout(holderId, holder.floor === home.floor);
    s.featherWandTimer = returnTimeout;
    s.featherWandHardTimeout = Math.max(s.featherWandHardTimeout, returnTimeout + 8.0);
  }

  triggerFeatherWandPlay(
    holderId: FeatherWandHolderId,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: FeatherWandOptions
  ): boolean {
    const s = this.state;
    const allowNapping = Boolean(options?.allowNapping);
    if (!this.isHolderFree(holderId, agents, allowNapping)) return false;

    const wand = registry.getAll().find((o) => o.def.defId === 'cat_feather_wand');
    if (!wand) return false;

    // Require at least one awake free indoor cat (or preferred cat) before picking up the wand!
    const hasCat = ALL_CAT_IDS.some((cId) => this.isCatFreeToPlay(cId, agents));
    if (!hasCat) return false;

    const holder = agents[holderId];
    const wandTile = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: wand.floor, x: wand.x, z: wand.z },
      allAgents,
      holderId,
      2
    );
    if (!wandTile) return false;

    if (
      !s.leases.tryAcquire(holder, {
        ownerId: 'feather_wand',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownFeatherWand(agents, registry, callbacks, grid),
      })
    ) {
      return false;
    }

    if (holder.getActiveSlot()) holder.vacateActiveSlot(grid, allAgents);
    if (holder.state === 'napping') holder.state = 'idle';

    if (
      !holder.walkToTile(
        grid,
        wandTile,
        holderId === 'kandy'
          ? 'Fetching the Cat Feather Stick Toy! 🪶'
          : 'Fetching the Cat Feather Stick Toy in mouth! 🪶',
        allAgents
      )
    ) {
      s.leases.release(holder, 'feather_wand');
      return false;
    }

    const tempo = Math.max(0.4, getSimConfig().global.actionTempo);
    const walkToWandSec = this.calcWalkTimeout(holderId, holder.floor === wand.floor);
    const plannedPlaySec = scaledDuration(getSimConfig().durations.featherPlaySec, 3.6);
    s.featherWandPhase = 'to_wand';
    s.featherWandHolderId = holderId;
    s.featherWandHome = {
      instanceId: wand.instanceId,
      floor: wand.floor,
      x: wand.x,
      z: wand.z,
      rotation: wand.rotation,
    };
    s.featherWandRemovedFromWorld = false;
    s.featherWandCandidates = [];
    s.featherWandCandidateIdx = 0;
    s.featherWandCatId = null;
    s.featherWandTimer = walkToWandSec;
    s.featherWandElapsed = 0;
    s.featherWandLastRoundBanter = -1;
    s.featherWandHardTimeout = Math.max(46, (walkToWandSec + plannedPlaySec + 34) / Math.min(1, tempo));
    s.featherWandPreferredCatId = options?.preferredCatId ?? null;
    s.featherWandForceRaniAccept = options?.forceRaniAccept;
    this.activeRegistry = registry;
    this.activeCallbacks = callbacks;
    this.candidateDispatched = false;
    this.wandWalkRetries = 0;
    this.approachRepathRetries = 0;
    this.invitedCatDownId = null;

    recordSimTrace('routine', `🪶 ${holder.displayName} fetching Cat Feather Stick Toy`);
    return true;
  }

  teardownFeatherWand(
    agents: ActivityAgents,
    registry?: WorldRegistry,
    callbacks?: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const s = this.state;
    const holderId = s.featherWandHolderId;
    const catId = s.featherWandCatId;
    const resolvedRegistry = registry ?? this.activeRegistry;
    const resolvedCallbacks = callbacks ?? this.activeCallbacks;

    if (resolvedRegistry && resolvedCallbacks) {
      this.restoreWandHome(resolvedRegistry, resolvedCallbacks, grid);
    }

    if (holderId) {
      const holder = agents[holderId];
      this.clearHolderVisuals(holder);
      if (!holder.isOutdoors && !(holderId === 'milo' && s.catFlapTrips.has('milo'))) {
        if (!s.leases.release(holder, 'feather_wand') && !s.leases.hasLease(holder)) {
          holder.releaseScriptSafely();
        }
        if (grid && !holder.onStairs) {
          this.groundAgentSafely(holder, grid);
        }
      }
    }

    if (catId) {
      const cat = agents[catId];
      this.clearCatVisuals(cat);
      const catOnFlap =
        (catId === 'raja' || catId === 'billie') && s.catFlapTrips.has(catId);
      if (!cat.isOutdoors && !catOnFlap) {
        if (!s.leases.release(cat, 'feather_wand') && !s.leases.hasLease(cat)) {
          cat.releaseScriptSafely();
        }
        if (grid && !cat.onStairs) {
          this.groundAgentSafely(cat, grid);
        }
      }
    }

    s.featherWandPhase = 'idle';
    s.featherWandHolderId = null;
    s.featherWandHome = null;
    s.featherWandRemovedFromWorld = false;
    s.featherWandCandidates = [];
    s.featherWandCandidateIdx = 0;
    s.featherWandCatId = null;
    s.featherWandTimer = 0;
    s.featherWandElapsed = 0;
    s.featherWandLastRoundBanter = -1;
    s.featherWandHardTimeout = 0;
    s.featherWandPreferredCatId = null;
    s.featherWandForceRaniAccept = undefined;
    this.activeRegistry = null;
    this.activeCallbacks = null;
    this.candidateDispatched = false;
    this.wandWalkRetries = 0;
    this.approachRepathRetries = 0;
    this.invitedCatDownId = null;
  }

  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;

    // Autonomous trigger: Kandy or Milo occasionally picks up the Cat Feather Stick Toy during daytime/evening!
    if (s.featherWandPhase === 'idle') {
      if (
        autonomyEnabled &&
        isRoutineAutoEnabled('featherWand') &&
        timeOfDay !== 'night' &&
        s.featherWandCooldown <= 0 &&
        s.gingerIntruderPhase === 'idle'
      ) {
        // Alternate / pick randomly between Kandy and Milo (ONLY Kandy or Milo can ever hold the wand!)
        const order: FeatherWandHolderId[] =
          simRandom() < 0.5 ? ['kandy', 'milo'] : ['milo', 'kandy'];
        let launched = false;
        for (const holderId of order) {
          if (agents[holderId].floor !== 0) continue;
          if (this.triggerFeatherWandPlay(holderId, grid, registry, agents, allAgents, callbacks)) {
            s.featherWandCooldown = sampleRoutineCooldown('featherWand', 0.35);
            launched = true;
            break;
          }
        }
        if (!launched) {
          s.featherWandCooldown = 16;
        }
      }
      return;
    }

    s.featherWandHardTimeout -= dt;
    const holderId = s.featherWandHolderId;
    if (s.featherWandHardTimeout <= 0 || !holderId || !s.featherWandHome) {
      this.teardownFeatherWand(agents, registry, callbacks, grid);
      s.featherWandCooldown = 36;
      return;
    }

    const holder = agents[holderId];
    if (
      holder.isOutdoors ||
      (holderId === 'milo' && s.catFlapTrips.has('milo')) ||
      s.gingerIntruderPhase !== 'idle'
    ) {
      this.teardownFeatherWand(agents, registry, callbacks, grid);
      s.featherWandCooldown = 28;
      return;
    }

    // 1. Holder walking to pick up Cat Feather Stick Toy
    if (s.featherWandPhase === 'to_wand') {
      s.featherWandTimer -= dt;
      const homeWorld = tileToWorld(s.featherWandHome.x, s.featherWandHome.z, s.featherWandHome.floor);
      const dist = Math.hypot(holder.position.x - homeWorld.x, holder.position.z - homeWorld.z);
      // Never allow remote wand pickup from across the house if stuck watchdog cleared path!
      const arrived =
        holder.floor === s.featherWandHome.floor &&
        !holder.onStairs &&
        dist <= 1.25 &&
        (holder.path.length === 0 || dist <= 0.85);

      if (arrived) {
        holder.stopWalking(true);
        const wandObj = registry.get(s.featherWandHome.instanceId);
        if (!wandObj) {
          this.teardownFeatherWand(agents, registry, callbacks, grid);
          return;
        }
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(wandObj.instanceId);
        });
        s.featherWandRemovedFromWorld = true;
        holder.carriedItem = 'feather_wand';

        // Sort cats nearest-first (honoring preferredCatId first if requested!)
        const sorted = [...ALL_CAT_IDS].sort((a, b) => {
          if (s.featherWandPreferredCatId === a) return -1;
          if (s.featherWandPreferredCatId === b) return 1;
          const ca = agents[a];
          const cb = agents[b];
          const da =
            Math.hypot(ca.position.x - holder.position.x, ca.position.z - holder.position.z) +
            Math.abs(ca.floor - holder.floor) * 6.0;
          const db =
            Math.hypot(cb.position.x - holder.position.x, cb.position.z - holder.position.z) +
            Math.abs(cb.floor - holder.floor) * 6.0;
          return da - db;
        });
        s.featherWandCandidates = sorted;
        s.featherWandCandidateIdx = 0;
        this.candidateDispatched = false;
        this.wandWalkRetries = 0;
        this.approachRepathRetries = 0;
        s.featherWandPhase = 'approaching_cat';
      } else if (holder.path.length === 0 && !holder.onStairs && s.featherWandTimer > 0) {
        if (this.wandWalkRetries < 2) {
          this.wandWalkRetries++;
          const retryTile = findNearestUnoccupiedWalkableTile(
            grid,
            { floor: s.featherWandHome.floor, x: s.featherWandHome.x, z: s.featherWandHome.z },
            allAgents,
            holderId,
            2
          );
          if (
            !retryTile ||
            !holder.walkToTile(
              grid,
              retryTile,
              holderId === 'kandy'
                ? 'Fetching the Cat Feather Stick Toy! 🪶'
                : 'Fetching the Cat Feather Stick Toy in mouth! 🪶',
              allAgents
            )
          ) {
            this.teardownFeatherWand(agents, registry, callbacks, grid);
          }
        } else {
          this.teardownFeatherWand(agents, registry, callbacks, grid);
        }
      } else if (s.featherWandTimer <= 0) {
        this.teardownFeatherWand(agents, registry, callbacks, grid);
      }
      return;
    }

    // 2. Carrying feather wand to nearest free indoor cat
    if (s.featherWandPhase === 'approaching_cat') {
      if (s.featherWandCandidateIdx >= s.featherWandCandidates.length) {
        this.dispatchReturnWand(grid, holder, allAgents, registry, callbacks, agents);
        return;
      }

      const catId = s.featherWandCandidates[s.featherWandCandidateIdx];
      const cat = agents[catId];
      if (!this.isCatFreeToPlay(catId, agents, true)) {
        s.featherWandCandidateIdx++;
        this.candidateDispatched = false;
        this.approachRepathRetries = 0;
        this.invitedCatDownId = null;
        return;
      }

      if (!this.candidateDispatched) {
        const standTile = this.findPlayStandTile(grid, cat, allAgents, holderId);
        if (
          !standTile ||
          !holder.walkToTile(
            grid,
            standTile,
            `Bringing the feather stick to ${cat.displayName}! 🪶`,
            allAgents
          )
        ) {
          s.featherWandCandidateIdx++;
          this.candidateDispatched = false;
          this.approachRepathRetries = 0;
          return;
        }
        this.candidateDispatched = true;
        const approachTimeout = this.calcWalkTimeout(holderId, holder.floor === cat.floor);
        s.featherWandTimer = approachTimeout;
        s.featherWandHardTimeout = Math.max(s.featherWandHardTimeout, approachTimeout + 26.0);
        return;
      }

      s.featherWandTimer -= dt;
      const dist = Math.hypot(cat.position.x - holder.position.x, cat.position.z - holder.position.z);
      const reachDist = holderId === 'kandy' ? 1.38 : 1.18;
      const hasLineOfSight =
        cat.floor === holder.floor &&
        !grid.doesSegmentHitWall(
          cat.floor,
          holder.position.x,
          holder.position.z,
          cat.position.x,
          cat.position.z
        );
      const floorBaseY = cat.floor * FLOOR_HEIGHT;
      const catElevated = cat.position.y > floorBaseY + 0.08;

      // If the target cat is perched on elevated furniture (sofa, counter, desk, cat bed),
      // invite them down BEFORE locking play so they never animate mid-air during a jumpArc!
      if (
        hasLineOfSight &&
        !holder.onStairs &&
        !cat.onStairs &&
        dist <= reachDist + 0.65 &&
        catElevated &&
        !cat.isJumping &&
        cat.getActiveSlot()
      ) {
        this.invitedCatDownId = catId;
        cat.vacateActiveSlot(grid, allAgents);
      }

      const catGrounded = !cat.isJumping && Math.abs(cat.position.y - floorBaseY) <= 0.08;
      if (catGrounded && this.invitedCatDownId === catId) {
        this.invitedCatDownId = null;
      }
      const reached =
        hasLineOfSight &&
        !holder.onStairs &&
        !cat.onStairs &&
        catGrounded &&
        dist <= reachDist;

      if (reached) {
        holder.stopWalking(true);
        if (
          !s.leases.tryAcquire(cat, {
            ownerId: 'feather_wand',
            priority: LOCK_PRIORITY.casual,
            onPreempt: () => this.teardownFeatherWand(agents, registry, callbacks, grid),
          })
        ) {
          s.featherWandCandidateIdx++;
          this.candidateDispatched = false;
          this.approachRepathRetries = 0;
          return;
        }

        if (cat.getActiveSlot()) cat.vacateActiveSlot(grid, allAgents);
        cat.stopWalking(true);
        cat.state = 'standing_use';
        holder.state = 'standing_use';

        // Gently keep spacing crisp (~1.05m Kandy / ~0.88m Milo) if holder stopped super close, checking clearance!
        const minSpacing = holderId === 'kandy' ? 0.92 : 0.78;
        if (dist < minSpacing && dist > 0.05) {
          const ux = (holder.position.x - cat.position.x) / dist;
          const uz = (holder.position.z - cat.position.z) / dist;
          const backX = cat.position.x + ux * (minSpacing + 0.12);
          const backZ = cat.position.z + uz * (minSpacing + 0.12);
          if (grid.isWorldPointClear(holder.floor, backX, backZ, 0.24)) {
            holder.position = { x: backX, y: holder.position.y, z: backZ };
          }
        }

        holder.faceToward(cat.position);
        holder.yaw = Math.atan2(
          cat.position.x - holder.position.x,
          cat.position.z - holder.position.z
        );
        cat.faceToward(holder.position);
        cat.yaw = Math.atan2(
          holder.position.x - cat.position.x,
          holder.position.z - cat.position.z
        );

        s.featherWandCatId = catId;
        const holderMeta = ACTOR_META[holderId];
        const catMeta = ACTOR_META[catId];

        // Queen Rani Selective / Regal Disdain Rule!
        if (catId === 'rani') {
          const raniAccepts =
            holderId === 'kandy'
              ? s.featherWandForceRaniAccept !== undefined
                ? s.featherWandForceRaniAccept
                : simRandom() < getSimConfig().probabilities.featherRaniAcceptKandy
              : false; // Milo is ALWAYS refused by Queen Rani with icy regal disdain!

          if (!raniAccepts) {
            s.featherWandPhase = 'rani_disdain';
            s.featherWandTimer = scaledDuration(3.2, 1.4);
            s.featherWandHardTimeout = Math.max(s.featherWandHardTimeout, s.featherWandTimer + 26.0);
            this.setHolderTease(holder, true);
            cat.catAction = 'feather_disdain';
            holder.statusLabel = `Waving feather stick eagerly at Queen Rani… 🪶`;
            cat.statusLabel = `Refusing ${holder.displayName}’s feather stick with royal disdain 👑😒`;

            callbacks.showBubble(
              'rani',
              catMeta.label,
              catMeta.color,
              pickRandom(holderId === 'milo' ? RANI_DISDAIN_MILO_LINES : RANI_DISDAIN_KANDY_LINES),
              3.4
            );
            callbacks.playSound?.('meow_rani');
            recordSimTrace('rule', `👑 Queen Rani snubbed ${holder.displayName}’s feather stick with disdain`);
            return;
          }

          callbacks.showBubble(
            'rani',
            catMeta.label,
            catMeta.color,
            pickRandom(RANI_ACCEPT_KANDY_LINES),
            3.2
          );
          callbacks.playSound?.('meow_rani');
        } else {
          callbacks.showBubble(
            holderId,
            holderMeta.label,
            holderMeta.color,
            fmt(
              pickRandom(holderId === 'kandy' ? KANDY_TEASE_START_LINES : MILO_TEASE_START_LINES),
              cat.displayName
            ),
            3.2
          );
          if (holderMeta.sfx) callbacks.playSound?.(holderMeta.sfx);
        }

        // Start lockstep feather_tease + feather_pounce on the EXACT same frame!
        s.featherWandPhase = 'teasing_pounce';
        s.featherWandElapsed = 0;
        s.featherWandLastRoundBanter = -1;
        s.featherWandTimer = scaledDuration(getSimConfig().durations.featherPlaySec, 3.6);
        s.featherWandHardTimeout = Math.max(s.featherWandHardTimeout, s.featherWandTimer + 26.0);
        this.setHolderTease(holder, true);
        cat.catAction = 'feather_pounce';
        holder.statusLabel = `Teasing ${cat.displayName} with the Cat Feather Stick! 🪶`;
        cat.statusLabel = `Stalking & pouncing on ${holder.displayName}’s feathers! 🪶🐾`;
        recordSimTrace('routine', `🪶 ${holder.displayName} teasing ${cat.displayName} with Cat Feather Stick`);
        return;
      }

      // If cat is still mid jump-down arc right in front of holder, wait patiently without burning retries!
      if (hasLineOfSight && dist <= reachDist + 0.65 && (cat.isJumping || catElevated)) {
        holder.stopWalking(true);
        holder.faceToward(cat.position);
        return;
      }

      // If cat moved away before holder arrived, re-path up to 2 times before moving on
      if (holder.path.length === 0 && !holder.onStairs) {
        if (this.approachRepathRetries < 2) {
          this.approachRepathRetries++;
          this.candidateDispatched = false;
        } else {
          s.featherWandCandidateIdx++;
          this.candidateDispatched = false;
          this.approachRepathRetries = 0;
        }
      } else if (s.featherWandTimer <= 0) {
        s.featherWandCandidateIdx++;
        this.candidateDispatched = false;
        this.approachRepathRetries = 0;
      }
      return;
    }

    // 3. Queen Rani icy regal disdain phase -> release Rani & try next nearest cat!
    if (s.featherWandPhase === 'rani_disdain') {
      const catId = s.featherWandCatId;
      if (!catId) {
        this.dispatchReturnWand(grid, holder, allAgents, registry, callbacks, agents);
        return;
      }
      const rani = agents[catId];
      holder.faceToward(rani.position);
      rani.faceToward(holder.position);
      s.featherWandTimer -= dt;
      if (s.featherWandTimer <= 0) {
        this.clearCatVisuals(rani);
        s.leases.release(rani, 'feather_wand');
        this.setHolderTease(holder, false);
        s.featherWandCatId = null;
        s.featherWandCandidateIdx++;
        this.candidateDispatched = false;
        this.approachRepathRetries = 0;
        s.featherWandPhase = 'approaching_cat';
      }
      return;
    }

    // 4. Active lockstep tease / stalk / butt-wiggle / ballistic pounce & last-second whip-away!
    if (s.featherWandPhase === 'teasing_pounce') {
      const catId = s.featherWandCatId;
      if (!catId) {
        this.dispatchReturnWand(grid, holder, allAgents, registry, callbacks, agents);
        return;
      }
      const cat = agents[catId];
      holder.faceToward(cat.position);
      cat.faceToward(holder.position);

      s.featherWandElapsed += dt;
      s.featherWandTimer -= dt;

      // Speak cheeky whip-away banter right at the dramatic miss peak (~2.35s into each 3.6s round)!
      const roundIdx = Math.floor(s.featherWandElapsed / 3.6);
      const inRoundT = s.featherWandElapsed - roundIdx * 3.6;
      if (inRoundT >= 2.32 && roundIdx > s.featherWandLastRoundBanter) {
        s.featherWandLastRoundBanter = roundIdx;
        if (roundIdx % 2 === 0) {
          const holderMeta = ACTOR_META[holderId];
          callbacks.showBubble(
            holderId,
            holderMeta.label,
            holderMeta.color,
            fmt(
              pickRandom(holderId === 'kandy' ? KANDY_WHIP_AWAY_LINES : MILO_WHIP_AWAY_LINES),
              cat.displayName
            ),
            2.9
          );
          if (holderMeta.sfx) callbacks.playSound?.(holderMeta.sfx);
        } else {
          const catMeta = ACTOR_META[catId];
          callbacks.showBubble(
            catId,
            catMeta.label,
            catMeta.color,
            pickRandom(CAT_MISS_LINES[catId]),
            2.9
          );
          if (catMeta.sfx) callbacks.playSound?.(catMeta.sfx);
        }
      }

      if (s.featherWandTimer <= 0) {
        this.clearCatVisuals(cat);
        s.leases.release(cat, 'feather_wand');
        s.featherWandCatId = null;
        this.dispatchReturnWand(grid, holder, allAgents, registry, callbacks, agents);
      }
      return;
    }

    // 5. Holder carrying wand cleanly back to its home spot next to Milo's toys!
    if (s.featherWandPhase === 'returning_wand') {
      s.featherWandTimer -= dt;
      const homeWorld = tileToWorld(s.featherWandHome.x, s.featherWandHome.z, s.featherWandHome.floor);
      const dist = Math.hypot(holder.position.x - homeWorld.x, holder.position.z - homeWorld.z);
      const arrived =
        holder.floor === s.featherWandHome.floor &&
        !holder.onStairs &&
        (holder.path.length === 0 || dist <= 0.85);

      if (arrived || s.featherWandTimer <= 0) {
        this.teardownFeatherWand(agents, registry, callbacks, grid);
      }
    }
  }
}
