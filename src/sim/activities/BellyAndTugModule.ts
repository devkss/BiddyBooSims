import {
  FLOOR_HEIGHT,
  tileToWorld,
  worldToTile,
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
  AFFECTION_ACTOR_META,
  pickBellyNoTakersLine,
  pickBellyRollRequest,
  pickCatTugAccept,
  pickCatTugRefuse,
  pickKandyBellyRubLine,
  pickMiloDraggedLine,
  pickMiloTugInvite,
  pickMiloTugSulk,
  pickPetEnjoyKandyLine,
  pickPetEnjoyPetLine,
  pickPetObligeLine,
  pickRaniBellyMock,
  pickRaniDragLine,
  pickRaniLaughOffLine,
  type AffectionHelperId,
  type AffectionPetId,
  type TugCatId,
} from '../../dialogue/petAffectionAndTug';
import type { TimeOfDay } from '../../dialogue/types';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import type { WorldRegistry } from '../WorldRegistry';
import { placeItemNearHome, restoreObjectNearHome } from './OutdoorNavigationHelper';
import type {
  ActivityAgents,
  ActivityCallbacks,
  ActivityState,
  MiloTugOptions,
  StoredItemHome,
} from './types';

const ALL_AFFECTION_PETS: readonly AffectionPetId[] = ['rani', 'raja', 'billie', 'milo'];
const ALL_TUG_CATS: readonly TugCatId[] = ['raja', 'billie', 'rani'];

function getCatTugAcceptProb(catId: TugCatId): number {
  const probs = getSimConfig().probabilities;
  if (catId === 'raja') return probs.tugAcceptRaja;
  if (catId === 'billie') return probs.tugAcceptBillie;
  return probs.tugAcceptRani;
}

function getPetAgent(agents: ActivityAgents, id: AffectionPetId): CharacterAgent {
  return agents[id];
}

function getHelperAgent(agents: ActivityAgents, id: AffectionHelperId): CharacterAgent {
  return agents[id];
}

function setPetRoutineAction(
  agent: CharacterAgent,
  action: 'none' | 'belly_roll' | 'belly_roll_bliss' | 'affection_nuzzle' | 'tug_pull'
): void {
  if (agent.id === 'milo') {
    agent.miloAction = action;
  } else if (agent.species === 'cat') {
    agent.catAction = action;
  }
}

function isAgentFreeForBelly(
  state: ActivityState,
  agent: CharacterAgent,
  allowNapping = false
): boolean {
  if (
    agent.isOutdoors ||
    agent.onStairs ||
    agent.inScriptOverride ||
    agent.inFreeformMotion ||
    agent.isJumping
  ) {
    return false;
  }
  if (!allowNapping && agent.state === 'napping') return false;
  if (agent.id === 'raja' || agent.id === 'billie' || agent.id === 'milo') {
    if (state.catFlapTrips.has(agent.id)) return false;
  }
  if (
    agent.id === 'kandy' ||
    agent.id === 'rani' ||
    agent.id === 'raja' ||
    agent.id === 'milo'
  ) {
    if (state.kitchenRefugees.has(agent.id)) return false;
  }
  if (state.tugPhase !== 'idle' && (agent.id === 'milo' || state.tugPartnerId === agent.id)) {
    return false;
  }
  if (state.bellyPhase !== 'idle' && (state.bellyPetId === agent.id || state.bellyHelperId === agent.id)) {
    return false;
  }
  if (
    state.laserPhase !== 'idle' &&
    (agent.id === 'kandy' ||
      agent.id === 'raja' ||
      (agent.id === 'rani' && state.laserPhase === 'rani_tease'))
  ) {
    return false;
  }
  if (state.doorPhase !== 'idle' && agent.id === 'rani') {
    return false;
  }
  if (state.guardPhase !== 'idle' && (agent.id === 'milo' || state.guardThief?.id === agent.id)) {
    return false;
  }
  if (
    agent.id === 'milo' &&
    (state.blanketPhase !== 'idle' ||
      state.teddyPhase !== 'idle' ||
      state.raniSwatPhase !== 'idle')
  ) {
    return false;
  }
  if (
    (agent.id === 'rani' && state.raniSwatPhase !== 'idle') ||
    (agent.id === 'raja' && state.raniSwatRajaActive) ||
    (agent.id === 'billie' && state.raniSwatBillieActive) ||
    (agent.id === 'kandy' && state.raniSwatKandyActive) ||
    state.isAgentInFeatherWand(agent.id)
  ) {
    return false;
  }
  return true;
}

/**
 * Manages two V2.33 signature household pet routines:
 * 1. **All-Pets Belly-Up Floor Roll & Affection/Rubs** — Rani, Raja, Billie & Milo roll onto
 *    their back on the floor asking/demanding rubs; Queen Rani ignores/mocks other pets;
 *    nearby pets oblige in their own unique style; Kandy gives extra-affectionate rubs
 *    uniquely tailored to whichever pet is receiving them!
 * 2. **Milo's Rainbow Tug Rope** — Milo fetches his rainbow braided rope from under the TV
 *    beside his lime ball, invites Raja / Billie / Rani in order of nearest, sulks back by
 *    the ball if all 3 refuse, plays 3 quick 50/50 Best-of-3 rounds in center Living Room
 *    with Billie or Raja, or gets dragged upside-down along the floor by laughing Queen Rani!
 */
export class BellyAndTugModule {
  private miloDraggedLineSpoken = false;
  private tugCenterMiloTile: TileCoord = { floor: 0, x: 15, z: 5 };
  private tugCenterCatTile: TileCoord = { floor: 0, x: 18, z: 5 };
  private tugCandidateDispatched = false;

  constructor(private readonly state: ActivityState) {}

  // ==================== 1. BELLY-UP FLOOR ROLL & AFFECTION ====================

  triggerPetBellyRoll(
    petId: AffectionPetId,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    preferredHelperId?: AffectionHelperId,
    allowNapping = false
  ): boolean {
    const s = this.state;
    if (s.bellyPhase !== 'idle') return false;

    const pet = getPetAgent(agents, petId);
    if (!isAgentFreeForBelly(s, pet, allowNapping)) return false;
    if (petId === 'milo' && (s.tugPhase !== 'idle' || s.teddyPhase !== 'idle' || s.blanketPhase !== 'idle' || s.guardPhase !== 'idle')) {
      return false;
    }

    // Ensure pet is on open walkable floor (vacating furniture if seated/perched)
    if (pet.getActiveSlot()) {
      pet.vacateActiveSlot(grid, allAgents);
    }
    pet.stopWalking(true);

    // Ensure pet sits on a clear walkable floor spot (avoiding walls/furniture overlap when rolled)
    const currTile = pet.getCurrentTile();
    if (!grid.isWalkable(currTile.floor, currTile.x, currTile.z) && !pet.isJumping) {
      const openTile = findNearestUnoccupiedWalkableTile(grid, currTile, allAgents, pet.id, 3);
      if (openTile) {
        pet.position = tileToWorld(openTile.x, openTile.z, openTile.floor);
        pet.floor = openTile.floor;
      }
    }

    if (
      !s.leases.tryAcquire(pet, {
        ownerId: 'belly_roll',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownBellyRoll(agents),
      })
    ) {
      return false;
    }

    const waitDur = scaledDuration(getSimConfig().durations.bellyWaitSec, 1.0);
    s.bellyPhase = 'rolling_waiting';
    s.bellyPetId = petId;
    s.bellyHelperId = null;
    s.bellyPreferredHelperId =
      preferredHelperId && preferredHelperId !== petId ? preferredHelperId : null;
    s.bellyTimer = waitDur;
    s.bellyHardTimeout = waitDur + 22;
    s.bellyRaniMocked = false;
    s.bellyEnjoySpoken = false;
    recordSimTrace(
      'routine',
      `🐾 ${pet.displayName} rolled belly-up${preferredHelperId ? ` (preferred: ${preferredHelperId})` : ''}`
    );

    pet.state = 'idle';
    pet.statusLabel = 'Belly-up begging for rubs! 🐾';
    if (!pet.isJumping) {
      setPetRoutineAction(pet, 'belly_roll');
    }

    const meta = AFFECTION_ACTOR_META[petId];
    callbacks.showBubble(petId, meta.label, meta.color, pickBellyRollRequest(petId), 3.6);
    if (meta.sfx) callbacks.playSound?.(meta.sfx);
    return true;
  }

  teardownBellyRoll(agents: ActivityAgents): void {
    const s = this.state;
    if (s.bellyPetId) {
      const pet = getPetAgent(agents, s.bellyPetId);
      if (s.leases.isOwnedBy(pet, 'belly_roll') || !s.leases.hasLease(pet)) {
        setPetRoutineAction(pet, 'none');
        if (!s.leases.release(pet, 'belly_roll') && !s.leases.hasLease(pet)) {
          pet.releaseScriptSafely();
        }
      }
    }
    if (s.bellyHelperId) {
      const helper = getHelperAgent(agents, s.bellyHelperId);
      if (s.leases.isOwnedBy(helper, 'belly_roll') || !s.leases.hasLease(helper)) {
        if (helper.id === 'kandy') {
          helper.kandyAction = 'none';
        } else {
          setPetRoutineAction(helper, 'none');
        }
        if (!s.leases.release(helper, 'belly_roll') && !s.leases.hasLease(helper)) {
          helper.releaseScriptSafely();
        }
      }
    }
    s.bellyPhase = 'idle';
    s.bellyPetId = null;
    s.bellyHelperId = null;
    s.bellyPreferredHelperId = null;
    s.bellyTimer = 0;
    s.bellyHardTimeout = 0;
    s.bellyRaniMocked = false;
    s.bellyEnjoySpoken = false;
  }

  updateBellyRoll(
    dt: number,
    grid: NavGrid,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;

    // Autonomous belly-roll trigger when cooldown is ready
    if (s.bellyPhase === 'idle') {
      if (
        autonomyEnabled &&
        isRoutineAutoEnabled('bellyRoll') &&
        timeOfDay !== 'night' &&
        s.bellyCooldown <= 0 &&
        s.gingerIntruderPhase === 'idle'
      ) {
        const candidates = ALL_AFFECTION_PETS.filter((id) => {
          if (s.isAgentReservedForManual(id)) return false;
          const p = getPetAgent(agents, id);
          if (!isAgentFreeForBelly(s, p, false)) return false;
          if (id === 'milo' && (s.tugPhase !== 'idle' || s.teddyPhase !== 'idle' || s.blanketPhase !== 'idle')) {
            return false;
          }
          // Prefer triggering when at least one other household member is on the same floor
          return allAgents.some(
            (other) => other.id !== id && !other.isOutdoors && other.floor === p.floor
          );
        });
        if (candidates.length > 0) {
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          if (this.triggerPetBellyRoll(picked, grid, agents, allAgents, callbacks)) {
            s.bellyCooldown = sampleRoutineCooldown('bellyRoll', 0.45);
          } else {
            s.bellyCooldown = 12;
          }
        } else {
          s.bellyCooldown = 14;
        }
      }
      return;
    }

    // Hard safety timeout
    s.bellyHardTimeout -= dt;
    if (s.bellyHardTimeout <= 0 || !s.bellyPetId) {
      this.teardownBellyRoll(agents);
      s.bellyCooldown = 36;
      return;
    }

    const petId = s.bellyPetId;
    const pet = getPetAgent(agents, petId);

    // If pet just finished jumping down from elevated furniture, flip onto back now
    if (
      (s.bellyPhase === 'rolling_waiting' || s.bellyPhase === 'helper_approaching') &&
      !pet.isJumping
    ) {
      const currentAct = pet.id === 'milo' ? pet.miloAction : pet.catAction;
      if (currentAct !== 'belly_roll') {
        setPetRoutineAction(pet, 'belly_roll');
      }
    }

    if (s.bellyPhase === 'rolling_waiting') {
      s.bellyTimer -= dt;

      // 1. Nearby Queen Rani ignores or mocks other pets (when `raniMocksOtherBellyRolls` rule is ON!)
      if (
        getSimConfig().interruptions.raniMocksOtherBellyRolls &&
        petId !== 'rani' &&
        !s.bellyRaniMocked
      ) {
        const rani = agents.rani;
        if (
          isAgentFreeForBelly(s, rani, false) &&
          rani.floor === pet.floor &&
          Math.hypot(rani.position.x - pet.position.x, rani.position.z - pet.position.z) <= 4.8
        ) {
          s.bellyRaniMocked = true;
          recordSimTrace('rule', `👑 Queen Rani mocked ${pet.displayName}'s belly roll`);
          rani.pauseForConversation(2.6, pet.position);
          const raniMeta = AFFECTION_ACTOR_META.rani;
          callbacks.showBubble(
            'rani',
            raniMeta.label,
            raniMeta.color,
            pickRaniBellyMock(petId),
            3.6
          );
          callbacks.playSound?.('meow_rani');
        }
      }

      // 2. Search for an obliging helper (Kandy, Raja, Billie, or Milo — NEVER Queen Rani!)
      const helperCandidates: AffectionHelperId[] = s.bellyPreferredHelperId
        ? [s.bellyPreferredHelperId]
        : (['kandy', 'raja', 'billie', 'milo'] as AffectionHelperId[]);

      let bestHelperId: AffectionHelperId | null = null;
      let bestScore = Infinity;

      for (const hId of helperCandidates) {
        if (hId === petId) continue;
        const helper = getHelperAgent(agents, hId);
        const isPreferred = s.bellyPreferredHelperId === hId;
        if (!isPreferred && s.isAgentReservedForManual(hId)) continue;
        if (!isAgentFreeForBelly(s, helper, isPreferred)) continue;
        if (
          hId === 'milo' &&
          (s.tugPhase !== 'idle' ||
            s.teddyPhase !== 'idle' ||
            s.blanketPhase !== 'idle' ||
            s.raniSwatPhase !== 'idle' ||
            s.isAgentInFeatherWand('milo'))
        ) {
          continue;
        }
        if (
          hId === 'kandy' &&
          (s.toiletPhase !== 'idle' ||
            s.smokePhase !== 'idle' ||
            s.coffeePhase !== 'idle' ||
            s.phoneScrollPhase !== 'idle' ||
            s.vrPhase !== 'idle' ||
            (s.tvWatchPhase !== 'idle' && s.tvWatchAgent?.id === 'kandy') ||
            (s.sofaGamingPhase !== 'idle' &&
              (s.sofaGamingPlayer1?.id === 'kandy' || s.sofaGamingPlayer2?.id === 'kandy')) ||
            (s.humanQuirkPhase !== 'idle' && s.humanQuirkAgent?.id === 'kandy') ||
            (s.wardrobeChangePhase !== 'idle' && s.wardrobeChangeAgent?.id === 'kandy') ||
            s.raniSwatKandyActive ||
            s.isAgentInFeatherWand('kandy'))
        ) {
          continue;
        }
        if (
          (hId === 'raja' && s.raniSwatRajaActive) ||
          (hId === 'billie' && s.raniSwatBillieActive) ||
          s.isAgentInFeatherWand(hId)
        ) {
          continue;
        }

        if (!isPreferred && helper.floor !== pet.floor) continue;

        const dist =
          Math.hypot(helper.position.x - pet.position.x, helper.position.z - pet.position.z) +
          Math.abs(helper.floor - pet.floor) * 6.0;
        if (!isPreferred && dist > 4.6) continue;

        // Slight affectionate bonus for Kandy when nearby so he frequently swoops in!
        const score = hId === 'kandy' ? dist - 0.55 : dist;
        if (score < bestScore) {
          bestScore = score;
          bestHelperId = hId;
        }
      }

      if (bestHelperId) {
        const helper = getHelperAgent(agents, bestHelperId);
        const petTile = pet.getCurrentTile();
        const approach = this.findRubStandTile(grid, petTile, allAgents, helper.id);
        if (approach) {
          if (helper.getActiveSlot()) helper.vacateActiveSlot(grid, allAgents);
          const walkLabel =
            bestHelperId === 'kandy'
              ? `Going to rub ${pet.displayName}'s tummy! ♥`
              : `Going to give ${pet.displayName} affectionate nuzzles! ♥`;
          if (
            s.leases.tryAcquire(helper, {
              ownerId: 'belly_roll',
              priority: LOCK_PRIORITY.casual,
              onPreempt: () => this.teardownBellyRoll(agents),
            })
          ) {
            if (helper.walkToTile(grid, approach, walkLabel, allAgents)) {
              s.bellyHelperId = bestHelperId;
              s.bellyPhase = 'helper_approaching';
              s.bellyTimer = 14.0;
              return;
            }
            s.leases.release(helper, 'belly_roll', { stopWalk: false, resetStateToIdle: false });
          }
        }
      }

      if (s.bellyTimer <= 0) {
        const meta = AFFECTION_ACTOR_META[petId];
        callbacks.showBubble(petId, meta.label, meta.color, pickBellyNoTakersLine(petId), 3.0);
        setPetRoutineAction(pet, 'none');
        s.bellyPhase = 'finishing';
        s.bellyTimer = 0.55;
      }
      return;
    }

    if (s.bellyPhase === 'helper_approaching') {
      const helperId = s.bellyHelperId;
      if (!helperId) {
        this.teardownBellyRoll(agents);
        return;
      }
      const helper = getHelperAgent(agents, helperId);
      s.bellyTimer -= dt;

      const dist = Math.hypot(
        helper.position.x - pet.position.x,
        helper.position.z - pet.position.z
      );
      const arrived =
        helper.floor === pet.floor &&
        !helper.onStairs &&
        !helper.isJumping &&
        (helper.path.length === 0 || dist <= 0.68);

      if (arrived) {
        helper.stopWalking(true);
        // Step right up within arm's reach (~0.56m) when clear so Kandy's hands rest right over the pet's belly!
        if (helperId === 'kandy' && dist > 0.62) {
          const dx = helper.position.x - pet.position.x;
          const dz = helper.position.z - pet.position.z;
          const d = Math.hypot(dx, dz) || 1;
          const closeX = pet.position.x + (dx / d) * 0.56;
          const closeZ = pet.position.z + (dz / d) * 0.56;
          if (grid.isWorldPointClear(helper.floor, closeX, closeZ, 0.24)) {
            helper.position = { x: closeX, y: helper.position.y, z: closeZ };
          }
        }
        helper.faceToward(pet.position);
        helper.yaw = Math.atan2(
          pet.position.x - helper.position.x,
          pet.position.z - helper.position.z
        );
        pet.faceToward(helper.position);

        s.bellyPhase = 'receiving_affection';
        s.bellyTimer = scaledDuration(getSimConfig().durations.bellyRubSec, 1.0);
        s.bellyEnjoySpoken = false;
        setPetRoutineAction(pet, 'belly_roll_bliss');
        pet.statusLabel =
          helperId === 'kandy'
            ? 'Getting extra-affectionate belly rubs from Kandy! ♥'
            : `Enjoying cuddles from ${helper.displayName}! ♥`;

        const helperMeta = AFFECTION_ACTOR_META[helperId];
        if (helperId === 'kandy') {
          helper.kandyAction = 'belly_rub';
          helper.statusLabel = `Giving ${pet.displayName} mega belly rubs! ♥`;
          callbacks.showBubble(
            'kandy',
            helperMeta.label,
            helperMeta.color,
            pickKandyBellyRubLine(petId),
            3.8
          );
        } else {
          setPetRoutineAction(helper, 'affection_nuzzle');
          helper.statusLabel = `Nuzzling ${pet.displayName}'s tummy! ♥`;
          callbacks.showBubble(
            helperId,
            helperMeta.label,
            helperMeta.color,
            pickPetObligeLine(helperId),
            3.6
          );
          if (helperMeta.sfx) callbacks.playSound?.(helperMeta.sfx);
        }
      } else if (s.bellyTimer <= 0) {
        // Fallback if helper got blocked along the way
        this.teardownBellyRoll(agents);
        s.bellyCooldown = 28;
      }
      return;
    }

    if (s.bellyPhase === 'receiving_affection') {
      const helperId = s.bellyHelperId;
      if (!helperId) {
        this.teardownBellyRoll(agents);
        return;
      }
      const helper = getHelperAgent(agents, helperId);
      helper.faceToward(pet.position);
      s.bellyTimer -= dt;

      if (!s.bellyEnjoySpoken && s.bellyTimer <= 2.4) {
        s.bellyEnjoySpoken = true;
        const petMeta = AFFECTION_ACTOR_META[petId];
        const reply =
          helperId === 'kandy'
            ? pickPetEnjoyKandyLine(petId)
            : pickPetEnjoyPetLine(petId);
        callbacks.showBubble(petId, petMeta.label, petMeta.color, reply, 3.6);
        if (petMeta.sfx) callbacks.playSound?.(petMeta.sfx);
      }

      if (s.bellyTimer <= 0) {
        setPetRoutineAction(pet, 'none');
        if (helperId === 'kandy') {
          helper.kandyAction = 'none';
        } else {
          setPetRoutineAction(helper, 'none');
        }
        s.bellyPhase = 'finishing';
        s.bellyTimer = 0.55;
      }
      return;
    }

    if (s.bellyPhase === 'finishing') {
      s.bellyTimer -= dt;
      if (s.bellyTimer <= 0) {
        this.teardownBellyRoll(agents);
        s.bellyCooldown = sampleRoutineCooldown('bellyRoll', 0.45);
      }
    }
  }

  private findRubStandTile(
    grid: NavGrid,
    petTile: TileCoord,
    allAgents: readonly CharacterAgent[],
    helperId: string
  ): TileCoord | null {
    const offsets = [
      { dx: 1, dz: 0 },
      { dx: -1, dz: 0 },
      { dx: 0, dz: 1 },
      { dx: 0, dz: -1 },
      { dx: 1, dz: 1 },
      { dx: -1, dz: 1 },
      { dx: 1, dz: -1 },
      { dx: -1, dz: -1 },
    ];
    for (const { dx, dz } of offsets) {
      const t: TileCoord = { floor: petTile.floor, x: petTile.x + dx, z: petTile.z + dz };
      if (!grid.isWalkable(t.floor, t.x, t.z)) continue;
      const busy = allAgents.some(
        (a) =>
          a.id !== helperId &&
          !a.isOutdoors &&
          a.floor === t.floor &&
          Math.hypot(a.position.x - (t.x * 0.5 + 0.25), a.position.z - (t.z * 0.5 + 0.25)) < 0.42
      );
      if (!busy) return t;
    }
    return findNearestUnoccupiedWalkableTile(grid, petTile, allAgents, helperId, 2);
  }

  // ==================== 2. MILO'S RAINBOW TUG ROPE ====================

  triggerMiloTugRope(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks,
    options?: MiloTugOptions
  ): boolean {
    const s = this.state;
    if (
      s.tugPhase !== 'idle' ||
      s.blanketPhase !== 'idle' ||
      s.guardPhase !== 'idle' ||
      s.teddyPhase !== 'idle' ||
      s.raniSwatPhase !== 'idle' ||
      s.isAgentInFeatherWand('milo')
    ) {
      return false;
    }
    if (s.bellyPhase !== 'idle' && (s.bellyPetId === 'milo' || s.bellyHelperId === 'milo')) {
      return false;
    }

    const { milo } = agents;
    if (!isAgentFreeForBelly(s, milo, Boolean(options?.allowNapping))) return false;

    const ropeObj = registry.getAll().find((o) => o.def.defId === 'milo_tug_rope');
    if (!ropeObj) return false;

    const home: StoredItemHome = s.miloItemHomes.get(ropeObj.instanceId) ?? {
      instanceId: ropeObj.instanceId,
      defId: 'milo_tug_rope',
      floor: ropeObj.floor,
      x: ropeObj.x,
      z: ropeObj.z,
      rotation: ropeObj.rotation,
    };
    s.miloItemHomes.set(ropeObj.instanceId, home);

    const approach = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: ropeObj.floor, x: ropeObj.x, z: ropeObj.z },
      allAgents,
      milo.id,
      2
    );
    if (!approach) return false;
    if (milo.getActiveSlot()) milo.vacateActiveSlot(grid, allAgents);
    if (!milo.walkToTile(grid, approach, 'Fetching rainbow tug rope! 🌈🎀', allAgents)) {
      return false;
    }

    if (
      !s.leases.tryAcquire(milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownMiloTugRope(agents, registry, callbacks, grid),
      })
    ) {
      return false;
    }

    s.tugPhase = 'to_rope';
    s.tugHome = home;
    s.tugCandidates = [];
    s.tugCandidateIdx = 0;
    s.tugPartnerId = null;
    s.tugRound = 0;
    s.tugMiloWins = 0;
    s.tugCatWins = 0;
    s.tugRoundWinner = null;
    s.tugAllRefused = false;
    s.tugTimer = 0;
    s.tugHardTimeout = 75;
    s.tugDragProgress = 0;
    s.tugForcedDecisions = options?.forcedDecisions ?? null;
    s.tugForcedRoundWinners = options?.forcedRoundWinners ?? null;
    this.miloDraggedLineSpoken = false;
    this.tugCandidateDispatched = false;

    recordSimTrace('routine', '🌈 Milo Rainbow Tug-of-War started');
    callbacks.showBubble(
      'milo',
      '🎀 Milo',
      '#0d9488',
      'YIP!! Time to grab my rainbow tug rope and challenge someone!! 🌈🎀',
      2.8
    );
    callbacks.playSound?.('bark_milo');
    return true;
  }

  teardownMiloTugRope(
    agents: ActivityAgents,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    grid?: NavGrid
  ): void {
    const s = this.state;
    callbacks.setTugRopeVFX?.(false);

    if (s.tugHome) {
      restoreObjectNearHome(registry, s.tugHome, callbacks, grid, agents.milo.id);
    }

    const { milo } = agents;
    const miloOwnedOrPreempted = s.leases.isOwnedBy(milo, 'tug_of_war') || !s.leases.hasLease(milo);
    if (
      miloOwnedOrPreempted &&
      (s.tugPhase !== 'idle' ||
        milo.carriedItem === 'milo_tug_rope' ||
        milo.miloAction === 'tug_pull' ||
        milo.miloAction === 'tug_dragged_upside_down' ||
        milo.miloAction === 'sulk')
    ) {
      if (milo.carriedItem === 'milo_tug_rope') milo.carriedItem = 'none';
      milo.miloAction = 'none';
      milo.inFreeformMotion = false;
      if (!milo.isOutdoors && !s.catFlapTrips.has('milo')) {
        if (!s.leases.release(milo, 'tug_of_war') && !s.leases.hasLease(milo)) {
          milo.releaseScriptSafely();
        }
        if (grid && !milo.onStairs) {
          this.groundAgentSafely(milo, grid);
        }
      }
    }

    if (s.tugPartnerId) {
      const partner = agents[s.tugPartnerId];
      const partnerOwnedOrPreempted =
        s.leases.isOwnedBy(partner, 'tug_of_war') || !s.leases.hasLease(partner);
      if (partnerOwnedOrPreempted) {
        partner.catAction = 'none';
        partner.inFreeformMotion = false;
        const partnerOnCatFlap =
          (s.tugPartnerId === 'raja' || s.tugPartnerId === 'billie') &&
          s.catFlapTrips.has(s.tugPartnerId);
        if (!partner.isOutdoors && !partnerOnCatFlap) {
          if (!s.leases.release(partner, 'tug_of_war') && !s.leases.hasLease(partner)) {
            partner.releaseScriptSafely();
          }
          if (grid && !partner.onStairs) {
            this.groundAgentSafely(partner, grid);
          }
        }
      }
    }

    s.tugPhase = 'idle';
    s.tugHome = null;
    s.tugCandidates = [];
    s.tugCandidateIdx = 0;
    s.tugPartnerId = null;
    s.tugRound = 0;
    s.tugMiloWins = 0;
    s.tugCatWins = 0;
    s.tugRoundWinner = null;
    s.tugAllRefused = false;
    s.tugTimer = 0;
    s.tugHardTimeout = 0;
    s.tugDragProgress = 0;
    s.tugForcedDecisions = null;
    s.tugForcedRoundWinners = null;
    this.miloDraggedLineSpoken = false;
    this.tugCandidateDispatched = false;
  }

  updateMiloTugRope(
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

    // Autonomous Rainbow Tug Rope trigger
    if (s.tugPhase === 'idle') {
      if (
        autonomyEnabled &&
        !s.isAgentReservedForManual('milo') &&
        isRoutineAutoEnabled('tugRope') &&
        timeOfDay !== 'night' &&
        s.tugCooldown <= 0 &&
        s.gingerIntruderPhase === 'idle' &&
        agents.milo.floor === 0
      ) {
        if (this.triggerMiloTugRope(grid, registry, agents, allAgents, callbacks)) {
          s.tugCooldown = sampleRoutineCooldown('tugRope', 0.42);
        } else {
          s.tugCooldown = 16;
        }
      }
      return;
    }

    s.tugHardTimeout -= dt;
    if (s.tugHardTimeout <= 0 || !s.tugHome) {
      this.teardownMiloTugRope(agents, registry, callbacks, grid);
      s.tugCooldown = 42;
      return;
    }

    const { milo } = agents;

    // Safety invariant: never run indoor Tug-of-War if Milo went outdoors or entered a cat-flap trip
    if (milo.isOutdoors || s.catFlapTrips.has('milo')) {
      this.teardownMiloTugRope(agents, registry, callbacks, grid);
      s.tugCooldown = 28;
      return;
    }

    // 1. Milo walking to fetch rainbow tug rope from home under TV
    if (s.tugPhase === 'to_rope') {
      if (milo.path.length === 0 && !milo.onStairs) {
        const ropeId = s.tugHome.instanceId;
        callbacks.runTransientWorldMutation(() => {
          registry.removeObject(ropeId);
        });
        milo.carriedItem = 'milo_tug_rope';

        // Order Raja, Billie & Rani strictly from nearest to farthest from Milo!
        s.tugCandidates = [...ALL_TUG_CATS].sort((a, b) => {
          const ca = agents[a];
          const cb = agents[b];
          const da =
            Math.hypot(ca.position.x - milo.position.x, ca.position.z - milo.position.z) +
            Math.abs(ca.floor - milo.floor) * 6.0;
          const db =
            Math.hypot(cb.position.x - milo.position.x, cb.position.z - milo.position.z) +
            Math.abs(cb.floor - milo.floor) * 6.0;
          return da - db;
        });
        s.tugCandidateIdx = 0;
        this.tugCandidateDispatched = false;
        s.tugPhase = 'approaching_candidate';
      }
      return;
    }

    // 2. Milo carries rainbow rope to the next nearest cat
    if (s.tugPhase === 'approaching_candidate') {
      if (s.tugCandidateIdx >= s.tugCandidates.length) {
        // All 3 cats refused (or were unavailable)! Return rope under TV & sulk!
        s.tugAllRefused = true;
        this.dispatchMiloReturnRope(grid, milo, allAgents);
        return;
      }

      const catId = s.tugCandidates[s.tugCandidateIdx];
      const cat = agents[catId];

      // If this cat is outdoors, on stairs, or locked in another script, treat as unavailable & move to next!
      if (!isAgentFreeForBelly(s, cat, true)) {
        s.tugCandidateIdx++;
        this.tugCandidateDispatched = false;
        return;
      }

      if (!this.tugCandidateDispatched) {
        const catTile = cat.getCurrentTile();
        const approach = findNearestUnoccupiedWalkableTile(grid, catTile, allAgents, milo.id, 2);
        if (
          !approach ||
          !milo.walkToTile(
            grid,
            approach,
            `Taking rainbow tug rope to ${cat.displayName}! 🌈🎀`,
            allAgents
          )
        ) {
          s.tugCandidateIdx++;
          this.tugCandidateDispatched = false;
          return;
        }
        this.tugCandidateDispatched = true;
        s.tugTimer = 14.0;
        return;
      }

      s.tugTimer -= dt;
      const dist = Math.hypot(
        cat.position.x - milo.position.x,
        cat.position.z - milo.position.z
      );
      const reached =
        cat.floor === milo.floor &&
        !milo.onStairs &&
        (milo.path.length === 0 || dist <= 1.25);

      if (reached) {
        milo.stopWalking(true);
        milo.faceToward(cat.position);
        cat.pauseForConversation(2.0, milo.position);
        callbacks.showBubble('milo', '🎀 Milo', '#0d9488', pickMiloTugInvite(catId), 3.0);
        callbacks.playSound?.('bark_milo');
        s.tugPhase = 'asking_candidate';
        s.tugTimer = 1.45;
      } else if (s.tugTimer <= 0) {
        s.tugCandidateIdx++;
        this.tugCandidateDispatched = false;
      }
      return;
    }

    // 3. Waiting for candidate's answer (accept or refuse -> try next -> sulk if all 3 refuse)
    if (s.tugPhase === 'asking_candidate') {
      const catId = s.tugCandidates[s.tugCandidateIdx];
      const cat = agents[catId];
      milo.faceToward(cat.position);
      s.tugTimer -= dt;
      if (s.tugTimer > 0) return;

      const forced = s.tugForcedDecisions?.[catId];
      const canPlay = isAgentFreeForBelly(s, cat, true);
      const accepted =
        forced !== undefined
          ? forced && canPlay
          : canPlay && Math.random() < getCatTugAcceptProb(catId);

      const catMeta = AFFECTION_ACTOR_META[catId];
      if (!accepted) {
        if (canPlay) {
          callbacks.showBubble(catId, catMeta.label, catMeta.color, pickCatTugRefuse(catId), 3.0);
          if (catMeta.sfx) callbacks.playSound?.(catMeta.sfx);
        }
        s.tugCandidateIdx++;
        this.tugCandidateDispatched = false;
        if (s.tugCandidateIdx >= s.tugCandidates.length) {
          s.tugAllRefused = true;
          this.dispatchMiloReturnRope(grid, milo, allAgents);
        } else {
          s.tugPhase = 'approaching_candidate';
        }
        return;
      }

      // Accepted! Head together to the center of the Living Room!
      if (
        !s.leases.tryAcquire(cat, {
          ownerId: 'tug_of_war',
          priority: LOCK_PRIORITY.casual,
          onPreempt: () => this.teardownMiloTugRope(agents, registry, callbacks, grid),
        })
      ) {
        s.tugCandidateIdx++;
        this.tugCandidateDispatched = false;
        if (s.tugCandidateIdx >= s.tugCandidates.length) {
          s.tugAllRefused = true;
          this.dispatchMiloReturnRope(grid, milo, allAgents);
        } else {
          s.tugPhase = 'approaching_candidate';
        }
        return;
      }
      s.leases.tryAcquire(milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownMiloTugRope(agents, registry, callbacks, grid),
      });
      s.tugPartnerId = catId;
      if (cat.getActiveSlot()) cat.vacateActiveSlot(grid, allAgents);
      callbacks.showBubble(catId, catMeta.label, catMeta.color, pickCatTugAccept(catId), 3.2);
      if (catMeta.sfx) callbacks.playSound?.(catMeta.sfx);

      const center = this.pickLivingRoomCenterPair(grid, allAgents, milo.id, cat.id);
      this.tugCenterMiloTile = center.miloTile;
      this.tugCenterCatTile = center.catTile;
      const mPos = tileToWorld(center.miloTile.x, center.miloTile.z, 0);
      const cPos = tileToWorld(center.catTile.x, center.catTile.z, 0);
      const midX = (mPos.x + cPos.x) * 0.5;
      const midZ = (mPos.z + cPos.z) * 0.5;
      s.tugMiloCenter = { x: midX - 0.48, y: 0, z: midZ };
      s.tugCatCenter = { x: midX + 0.48, y: 0, z: midZ };

      milo.walkToTile(grid, this.tugCenterMiloTile, 'Heading to Living Room for tug-of-war! 🌈', allAgents);
      cat.walkToTile(grid, this.tugCenterCatTile, 'Heading to Living Room for tug-of-war! 🌈', allAgents);
      s.tugPhase = 'to_center';
      s.tugTimer = 18.0;
      return;
    }

    // 4. Both Milo & partner walking to center of Living Room
    if (s.tugPhase === 'to_center') {
      const partnerId = s.tugPartnerId;
      if (!partnerId) {
        this.teardownMiloTugRope(agents, registry, callbacks, grid);
        return;
      }
      const partner = agents[partnerId];
      const partnerOnCatFlap =
        (partnerId === 'raja' || partnerId === 'billie') && s.catFlapTrips.has(partnerId);
      if (partner.isOutdoors || partnerOnCatFlap || milo.isOutdoors || s.catFlapTrips.has('milo')) {
        this.teardownMiloTugRope(agents, registry, callbacks, grid);
        s.tugCooldown = 28;
        return;
      }
      s.tugTimer -= dt;

      const miloDistCenter = Math.hypot(
        milo.position.x - s.tugMiloCenter.x,
        milo.position.z - s.tugMiloCenter.z
      );
      const catDistCenter = Math.hypot(
        partner.position.x - s.tugCatCenter.x,
        partner.position.z - s.tugCatCenter.z
      );

      // If either pet stopped short before reaching center Living Room, re-dispatch cleanly instead of teleporting!
      if (milo.path.length === 0 && !milo.onStairs && !milo.isJumping && miloDistCenter > 1.35) {
        milo.walkToTile(grid, this.tugCenterMiloTile, 'Heading to Living Room for tug-of-war! 🌈', allAgents);
      }
      if (partner.path.length === 0 && !partner.onStairs && !partner.isJumping && catDistCenter > 1.35) {
        partner.walkToTile(grid, this.tugCenterCatTile, 'Heading to Living Room for tug-of-war! 🌈', allAgents);
      }

      const miloReady =
        milo.floor === 0 &&
        !milo.onStairs &&
        !milo.isJumping &&
        milo.path.length === 0 &&
        miloDistCenter <= 1.35;
      const catReady =
        partner.floor === 0 &&
        !partner.onStairs &&
        !partner.isJumping &&
        partner.path.length === 0 &&
        catDistCenter <= 1.35;

      if (s.tugTimer <= 0 && (!miloReady || !catReady)) {
        // One of the pets couldn't reach Living Room center in time — abort cleanly instead of teleporting across rooms!
        this.teardownMiloTugRope(agents, registry, callbacks, grid);
        s.tugCooldown = 28;
        return;
      }

      if (miloReady && catReady) {
        milo.stopWalking(true);
        partner.stopWalking(true);
        milo.floor = 0;
        partner.floor = 0;
        milo.carriedItem = 'none';
        milo.inFreeformMotion = true;
        partner.inFreeformMotion = true;

        if (partnerId === 'rani') {
          // Queen Rani special: drags upside-down Milo along the Living Room floor & walks off laughing!
          const startRaniX = Math.max(8.4, s.tugCatCenter.x);
          const dragZ = s.tugCatCenter.z;
          partner.position = { x: startRaniX, y: 0, z: dragZ };
          partner.yaw = Math.PI / 2; // Facing Milo while backing West pulling him across the floor (taut rope between mouths!)
          partner.speed = 0.72;
          partner.state = 'walking';
          partner.catAction = 'tug_pull';
          partner.statusLabel = 'Dragging upside-down Milo across the floor! 👑😂';

          milo.position = { x: startRaniX + 0.88, y: 0, z: dragZ };
          milo.yaw = -Math.PI / 2;
          milo.speed = 0;
          milo.state = 'idle';
          milo.miloAction = 'tug_dragged_upside_down';
          milo.statusLabel = 'Being dragged upside-down by Queen Rani!! 🎀😵';

          s.tugPhase = 'rani_dragging_milo';
          s.tugTimer = scaledDuration(getSimConfig().durations.tugRaniDragSec, 0.8);
          s.tugDragProgress = 0;
          recordSimTrace('routine', '👑 Queen Rani dragging upside-down Milo across Living Room!');
          this.miloDraggedLineSpoken = false;
          this.syncLiveTugRopeVFX(milo, partner, true, callbacks);
          callbacks.showBubble('rani', '👑 Queen Rani', '#9d174d', pickRaniDragLine(), 3.4);
          callbacks.playSound?.('meow_rani');
        } else {
          // Billie or Raja: 3 quick 50/50 Best-of-3 tug-of-war games!
          milo.position = { ...s.tugMiloCenter };
          partner.position = { ...s.tugCatCenter };
          milo.yaw = Math.PI / 2;
          partner.yaw = -Math.PI / 2;
          milo.speed = 0;
          partner.speed = 0;
          milo.state = 'idle';
          partner.state = 'idle';
          milo.miloAction = 'tug_pull';
          partner.catAction = 'tug_pull';

          s.tugRound = 1;
          s.tugMiloWins = 0;
          s.tugCatWins = 0;
          s.tugRoundWinner = null;
          s.tugPhase = 'tug_playing_round';
          s.tugTimer = scaledDuration(getSimConfig().durations.tugRoundSec, 0.5);
          milo.statusLabel = `Rainbow Tug-of-War Round 1/3 vs ${partner.displayName}! 🌈`;
          partner.statusLabel = 'Rainbow Tug-of-War Round 1/3 vs Milo! 🌈';
          this.syncLiveTugRopeVFX(milo, partner, false, callbacks);
        }
      }
      return;
    }

    // 5a. Billie / Raja — 3 quick 50/50 games (Best of 3)
    if (s.tugPhase === 'tug_playing_round') {
      const partnerId = s.tugPartnerId;
      if (!partnerId) {
        this.teardownMiloTugRope(agents, registry, callbacks, grid);
        return;
      }
      const partner = agents[partnerId];
      s.tugTimer -= dt;

      const roundDur = scaledDuration(getSimConfig().durations.tugRoundSec, 0.5);
      const phaseT = Math.max(0, roundDur - s.tugTimer);
      const tugShift = Math.sin(phaseT * 9.5) * 0.14;
      milo.position = {
        x: s.tugMiloCenter.x + tugShift,
        y: 0,
        z: s.tugMiloCenter.z,
      };
      partner.position = {
        x: s.tugCatCenter.x + tugShift,
        y: 0,
        z: s.tugCatCenter.z,
      };
      milo.yaw = Math.PI / 2;
      partner.yaw = -Math.PI / 2;
      this.syncLiveTugRopeVFX(milo, partner, false, callbacks);

      if (s.tugTimer <= 0) {
        const forcedWinner = s.tugForcedRoundWinners?.[s.tugRound - 1];
        const miloWinProb = getSimConfig().probabilities.tugMiloWinChance;
        const winner: 'milo' | 'cat' =
          forcedWinner ?? (Math.random() < miloWinProb ? 'milo' : 'cat');
        s.tugRoundWinner = winner;
        if (winner === 'milo') {
          s.tugMiloWins++;
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            `YIP!! Round ${s.tugRound}/3 to Milo!! (${s.tugMiloWins}–${s.tugCatWins}) 🌈🎀`,
            2.4
          );
          callbacks.playSound?.('bark_milo');
        } else {
          s.tugCatWins++;
          const catMeta = AFFECTION_ACTOR_META[partnerId];
          callbacks.showBubble(
            partnerId,
            catMeta.label,
            catMeta.color,
            `YOINK!! Round ${s.tugRound}/3 to ${partner.displayName}!! (${s.tugCatWins}–${s.tugMiloWins}) 🌈👼`,
            2.4
          );
          if (catMeta.sfx) callbacks.playSound?.(catMeta.sfx);
        }
        s.tugPhase = 'tug_round_result';
        s.tugTimer = 1.15;
      }
      return;
    }

    if (s.tugPhase === 'tug_round_result') {
      const partnerId = s.tugPartnerId;
      if (!partnerId) {
        this.teardownMiloTugRope(agents, registry, callbacks, grid);
        return;
      }
      const partner = agents[partnerId];
      s.tugTimer -= dt;

      // Winner pulls the rope decisively toward their side!
      const pullDir = s.tugRoundWinner === 'milo' ? -0.24 : 0.24;
      milo.position = {
        x: s.tugMiloCenter.x + pullDir,
        y: 0,
        z: s.tugMiloCenter.z,
      };
      partner.position = {
        x: s.tugCatCenter.x + pullDir,
        y: 0,
        z: s.tugCatCenter.z,
      };
      this.syncLiveTugRopeVFX(milo, partner, false, callbacks);

      if (s.tugTimer <= 0) {
        if (s.tugRound < 3) {
          s.tugRound++;
          s.tugRoundWinner = null;
          s.tugPhase = 'tug_playing_round';
          s.tugTimer = scaledDuration(getSimConfig().durations.tugRoundSec, 0.5);
          milo.statusLabel = `Rainbow Tug-of-War Round ${s.tugRound}/3 vs ${partner.displayName}! 🌈`;
          partner.statusLabel = `Rainbow Tug-of-War Round ${s.tugRound}/3 vs Milo! 🌈`;
        } else {
          // Best-of-3 match complete!
          if (s.tugMiloWins > s.tugCatWins) {
            callbacks.showBubble(
              'milo',
              '🎀 Milo',
              '#0d9488',
              `WOOF!! Milo wins best of 3 (${s.tugMiloWins}–${s.tugCatWins})!! Good game, ${partner.displayName}!! 🏆🌈`,
              3.4
            );
            callbacks.playSound?.('bark_milo');
          } else {
            const catMeta = AFFECTION_ACTOR_META[partnerId];
            callbacks.showBubble(
              partnerId,
              catMeta.label,
              catMeta.color,
              `HAHA!! ${partner.displayName} takes best of 3 (${s.tugCatWins}–${s.tugMiloWins})!! GG Milo!! 🏆🌈`,
              3.4
            );
            if (catMeta.sfx) callbacks.playSound?.(catMeta.sfx);
          }

          callbacks.setTugRopeVFX?.(false);
          partner.catAction = 'none';
          partner.inFreeformMotion = false;
          if (!s.leases.release(partner, 'tug_of_war') && !s.leases.hasLease(partner)) {
            partner.releaseScriptSafely();
          }
          if (!partner.onStairs) this.groundAgentSafely(partner, grid);
          s.tugPartnerId = null;

          milo.miloAction = 'none';
          milo.inFreeformMotion = false;
          milo.carriedItem = 'milo_tug_rope';
          this.groundAgentSafely(milo, grid);
          this.dispatchMiloReturnRope(grid, milo, allAgents);
        }
      }
      return;
    }

    // 5b. Queen Rani drags upside-down Milo across the Living Room floor!
    if (s.tugPhase === 'rani_dragging_milo') {
      const rani = agents.rani;
      const dragDur = scaledDuration(getSimConfig().durations.tugRaniDragSec, 0.8);
      s.tugTimer -= dt;
      s.tugDragProgress = Math.min(1, 1 - Math.max(0, s.tugTimer) / Math.max(0.4, dragDur));

      const stepX = -0.62 * dt;
      const nextRaniX = rani.position.x + stepX;
      if (
        nextRaniX >= 6.55 &&
        grid.isWorldPointClear(0, nextRaniX - 0.25, rani.position.z, 0.22)
      ) {
        rani.position = { x: nextRaniX, y: 0, z: rani.position.z };
        milo.position = {
          x: nextRaniX + 0.88,
          y: 0,
          z: rani.position.z + Math.sin(s.tugDragProgress * Math.PI * 6) * 0.05,
        };
      }
      rani.yaw = Math.PI / 2;
      rani.speed = 0.72;
      rani.catAction = 'tug_pull';
      milo.yaw = -Math.PI / 2;
      milo.miloAction = 'tug_dragged_upside_down';
      this.syncLiveTugRopeVFX(milo, rani, true, callbacks);

      if (!this.miloDraggedLineSpoken && s.tugDragProgress >= 0.35) {
        this.miloDraggedLineSpoken = true;
        callbacks.showBubble('milo', '🎀 Milo', '#0d9488', pickMiloDraggedLine(), 3.2);
        callbacks.playSound?.('bark_milo');
      }

      if (s.tugTimer <= 0) {
        callbacks.setTugRopeVFX?.(false);
        rani.catAction = 'none';
        rani.speed = 0;
        rani.inFreeformMotion = false;
        if (!s.leases.release(rani, 'tug_of_war') && !s.leases.hasLease(rani)) {
          rani.releaseScriptSafely();
        }
        if (!rani.onStairs) this.groundAgentSafely(rani, grid);
        callbacks.showBubble('rani', '👑 Queen Rani', '#9d174d', pickRaniLaughOffLine(), 3.4);
        callbacks.playSound?.('meow_rani');

        // Rani struts smugly away laughing!
        const strutTile = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: 0, x: 14, z: 3 },
          allAgents,
          rani.id,
          3
        );
        if (strutTile) {
          rani.walkToTile(grid, strutTile, 'Strutting off laughing! 👑😂', allAgents);
        }
        s.tugPartnerId = null;

        milo.miloAction = 'none';
        milo.inFreeformMotion = false;
        milo.carriedItem = 'milo_tug_rope';
        this.groundAgentSafely(milo, grid);
        milo.statusLabel = 'Dusting myself off after Queen Rani... 🎀';
        s.tugPhase = 'rani_laugh_off';
        s.tugTimer = 1.4;
      }
      return;
    }

    if (s.tugPhase === 'rani_laugh_off') {
      s.tugTimer -= dt;
      if (s.tugTimer <= 0) {
        this.dispatchMiloReturnRope(grid, milo, allAgents);
      }
      return;
    }

    // 6. Returning rainbow tug rope to home position next to ball under TV
    if (s.tugPhase === 'returning_rope') {
      if (milo.path.length === 0 && !milo.onStairs) {
        placeItemNearHome(grid, registry, s.tugHome, allAgents, milo.id, callbacks);
        milo.carriedItem = 'none';
        if (s.tugAllRefused) {
          s.tugPhase = 'sulking';
          s.tugTimer = scaledDuration(getSimConfig().durations.tugSulkSec, 0.8);
          milo.miloAction = 'sulk';
          recordSimTrace('routine', '🥺 All 3 cats refused Milo Tug-of-War — Milo sulking under TV');
          milo.state = 'idle';
          milo.statusLabel = 'Sulking beside rainbow tug rope... 🥺';
          callbacks.showBubble('milo', '🎀 Milo', '#0d9488', pickMiloTugSulk(), 3.8);
        } else {
          if (!s.leases.release(milo, 'tug_of_war') && !s.leases.hasLease(milo)) {
            milo.releaseScriptSafely();
          }
          milo.statusLabel = 'Put rainbow tug rope back home! 🌈';
          s.tugPhase = 'idle';
          s.tugHome = null;
          s.tugForcedDecisions = null;
          s.tugForcedRoundWinners = null;
          s.tugCooldown = sampleRoutineCooldown('tugRope', 0.42);
        }
      }
      return;
    }

    // 7. Milo sulking beside his rainbow rope & lime ball under the TV when all 3 refused
    if (s.tugPhase === 'sulking') {
      s.tugTimer -= dt;
      if (s.tugTimer <= 0) {
        milo.miloAction = 'none';
        if (!s.leases.release(milo, 'tug_of_war') && !s.leases.hasLease(milo)) {
          milo.releaseScriptSafely();
        }
        milo.statusLabel = 'Cheering up again 🎀';
        s.tugPhase = 'idle';
        s.tugHome = null;
        s.tugAllRefused = false;
        s.tugForcedDecisions = null;
        s.tugForcedRoundWinners = null;
        s.tugCooldown = sampleRoutineCooldown('tugRope', 0.38);
      }
    }
  }

  private dispatchMiloReturnRope(
    grid: NavGrid,
    milo: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const home = s.tugHome;
    if (!home) {
      s.tugPhase = 'idle';
      return;
    }
    const homeApproach = findNearestUnoccupiedWalkableTile(
      grid,
      { floor: home.floor, x: home.x, z: home.z },
      allAgents,
      milo.id,
      2
    );
    if (homeApproach) {
      milo.walkToTile(
        grid,
        homeApproach,
        s.tugAllRefused
          ? 'Taking rainbow rope back under the TV... 🥺'
          : 'Putting rainbow tug rope back home! 🌈',
        allAgents
      );
    } else {
      milo.stopWalking(true);
    }
    s.tugPhase = 'returning_rope';
  }

  private pickLivingRoomCenterPair(
    grid: NavGrid,
    allAgents: readonly CharacterAgent[],
    miloId: string,
    catId: string
  ): { miloTile: TileCoord; catTile: TileCoord } {
    // Open center Living Room carpet rows (well clear of TV bench at z=0..1 and Coffee Table at z=8..10)
    const pairs: Array<[TileCoord, TileCoord]> = [
      [{ floor: 0, x: 15, z: 5 }, { floor: 0, x: 18, z: 5 }],
      [{ floor: 0, x: 15, z: 6 }, { floor: 0, x: 18, z: 6 }],
      [{ floor: 0, x: 16, z: 4 }, { floor: 0, x: 19, z: 4 }],
      [{ floor: 0, x: 14, z: 5 }, { floor: 0, x: 17, z: 5 }],
    ];
    for (const [mTile, cTile] of pairs) {
      if (grid.isWalkable(0, mTile.x, mTile.z) && grid.isWalkable(0, cTile.x, cTile.z)) {
        return { miloTile: mTile, catTile: cTile };
      }
    }
    const fallbackM =
      findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 16, z: 5 }, allAgents, miloId, 4) ??
      { floor: 0 as const, x: 16, z: 5 };
    const fallbackC =
      findNearestUnoccupiedWalkableTile(grid, { floor: 0, x: 18, z: 5 }, allAgents, catId, 4) ??
      { floor: 0 as const, x: 18, z: 5 };
    return { miloTile: fallbackM, catTile: fallbackC };
  }

  private syncLiveTugRopeVFX(
    milo: CharacterAgent,
    partner: CharacterAgent,
    miloUpsideDown: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const miloMouth = {
      x: milo.position.x + Math.sin(milo.yaw) * 0.24,
      y: milo.position.y + (miloUpsideDown ? 0.14 : 0.24),
      z: milo.position.z + Math.cos(milo.yaw) * 0.24,
    };
    const catMouth = {
      x: partner.position.x + Math.sin(partner.yaw) * 0.28,
      y: partner.position.y + 0.27,
      z: partner.position.z + Math.cos(partner.yaw) * 0.28,
    };
    callbacks.setTugRopeVFX?.(true, miloMouth, catMouth);
  }

  private groundAgentSafely(agent: CharacterAgent, grid: NavGrid): void {
    const t = worldToTile(agent.position.x, agent.position.z, agent.floor);
    if (!grid.isWalkable(t.floor, t.x, t.z)) {
      const safe = grid.findNearestWalkable(t, 4);
      if (safe) {
        agent.position = tileToWorld(safe.x, safe.z, safe.floor);
        agent.floor = safe.floor;
      }
    } else {
      agent.position = { x: agent.position.x, y: agent.floor * FLOOR_HEIGHT, z: agent.position.z };
    }
  }
}
