import type { FloorIndex } from '../../config/houseLayout';
import { getSimConfig, scaledDuration } from '../../config/simConfig';
import {
  PET_ROUTINE_META,
  pickPetRoutineComment,
  type RoutineCommentContext,
  type RoutinePetId,
} from '../../dialogue/routineComments';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile } from '../Occupancy';
import type { WorldRegistry } from '../WorldRegistry';
import {
  OUTDOOR_PATIO_SEATS,
  clampPointClearOfGroundObstacles,
  computeNextOutdoorSteerPoint,
  hasClearOutdoorLineOfSight,
  segmentCrossesAnyFenceOrWall,
  segmentIntersectsRect2D,
  type OutdoorNavMode,
  type OutdoorPatioSeatSpec,
  type OutdoorSeatId,
} from './OutdoorWorldGraph';
import {
  GRASS_Y,
  LAWN_BIRD_ROUTES,
  LAWN_POO_SPOTS,
  LAWN_SQUIRREL_ESCAPE,
  LAWN_SQUIRREL_ROUTES,
  MIN_OUTDOOR_CHASE_GAP_M,
  OUTDOOR_LIVING_OBSTACLE,
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type ExteriorDoorKind,
  type GardenFlowerKind,
  type OutdoorActivityRun,
  type OutdoorCatActivity,
  type StoredItemHome,
} from './types';

export { segmentIntersectsRect2D };

export function maybeTriggerPetRoutineComment(
    room: string,
    floor: FloorIndex,
    context: RoutineCommentContext,
    agents: ActivityAgents,
    callbacks: ActivityCallbacks
  ): boolean {
    const petIds: RoutinePetId[] = ['rani', 'raja', 'billie', 'milo'];
    const witnesses = petIds.filter((id) => {
      const pet = agents[id];
      return !pet.isOutdoors && !pet.onStairs && pet.floor === floor && pet.currentRoom === room;
    });
    if (witnesses.length === 0) return false;
    const chosenId = witnesses[Math.floor(Math.random() * witnesses.length)];
    const meta = PET_ROUTINE_META[chosenId];
    const line = pickPetRoutineComment(chosenId, context);
    callbacks.showBubble(chosenId, meta.label, meta.color, line, 3.6);
    callbacks.playSound?.(meta.sfx);
    return true;
  }

export function toiletLocalToWorld(
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg: number,
    lx: number,
    lz: number
  ): { x: number; y: number; z: number } {
    const rad = (-rotationDeg * Math.PI) / 180;
    return {
      x: toiletCenter.x + lx * Math.cos(rad) + lz * Math.sin(rad),
      y: toiletCenter.y,
      z: toiletCenter.z - lx * Math.sin(rad) + lz * Math.cos(rad),
    };
  }

export function pickEvadingRoutePoint(
    route: ReadonlyArray<{ x: number; z: number }>,
    petPos: { x: number; z: number },
    preyPos: { x: number; z: number },
    seq: number
  ): { x: number; z: number } {
    const candidates = route.filter(
      (pt) =>
        Math.hypot(pt.x - petPos.x, pt.z - petPos.z) >= 2.5 &&
        Math.hypot(pt.x - preyPos.x, pt.z - preyPos.z) >= 1.5
    );
    if (candidates.length > 0) {
      return candidates[seq % candidates.length];
    }
    // Fallback: pick whichever lawn point is farthest from the chasing pet!
    let best = route[0];
    let bestD = -1;
    for (const pt of route) {
      const d = Math.hypot(pt.x - petPos.x, pt.z - petPos.z);
      if (d > bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best;
  }

  /** Keeps chased bird/squirrel strictly at least `minGap` meters ahead of the pursuing pet on open lawn. */
export function enforcePreySafeGap(
    preyPos: { x: number; y: number; z: number },
    petPos: { x: number; z: number },
    minGap: number,
    allowOverFences = false
  ): void {
    const prevX = preyPos.x;
    const prevZ = preyPos.z;
    const dx = preyPos.x - petPos.x;
    const dz = preyPos.z - petPos.z;
    const d = Math.hypot(dx, dz);
    if (d < minGap) {
      let nx = d > 0.001 ? dx / d : 1;
      let nz = d > 0.001 ? dz / d : 0;
      let candX = petPos.x + nx * minGap;
      let candZ = petPos.z + nz * minGap;
      // If pushing North would hit the house wall, deflect South/outward while preserving full `minGap`!
      if (
        candX >= OUTDOOR_LIVING_OBSTACLE.minX &&
        candX <= OUTDOOR_LIVING_OBSTACLE.maxX &&
        candZ < OUTDOOR_LIVING_OBSTACLE.maxZ + 0.3
      ) {
        nz = Math.max(0.25, Math.abs(nz));
        const len = Math.hypot(nx, nz) || 1;
        nx /= len;
        nz /= len;
        candX = petPos.x + nx * minGap;
        candZ = petPos.z + nz * minGap;
      }
      preyPos.x = candX;
      preyPos.z = candZ;
      if (!allowOverFences) {
        clampPointClearOfGroundObstacles(preyPos, { x: prevX, z: prevZ });
        if (!hasClearOutdoorLineOfSight(prevX, prevZ, preyPos.x, preyPos.z, 'ground')) {
          // Try rotating the push vector to preserve minGap without crossing a fence or wall!
          let rescued = false;
          for (const ang of [Math.PI / 3, -Math.PI / 3, (Math.PI * 2) / 3, -(Math.PI * 2) / 3, Math.PI / 2, -Math.PI / 2]) {
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const rx = nx * c - nz * s;
            const rz = nx * s + nz * c;
            const tx = petPos.x + rx * minGap;
            const tz = petPos.z + rz * minGap;
            if (hasClearOutdoorLineOfSight(prevX, prevZ, tx, tz, 'ground')) {
              preyPos.x = tx;
              preyPos.z = tz;
              rescued = true;
              break;
            }
          }
          if (!rescued) {
            preyPos.x = prevX;
            preyPos.z = prevZ;
          }
        }
      }
    }
  }

  /**
   * Pursues a fleeing bird/squirrel around the house corners while strictly preserving at least
   * `minGap` meters of distance during the active chase (Raja & Milo close in during pounce/catch!).
   */
export function pursueOutdoorAtSafeGap(
    pet: CharacterAgent,
    preyPos: { x: number; y: number; z: number },
    speed: number,
    minGap: number,
    dt: number
  ): void {
    const dist = Math.hypot(preyPos.x - pet.position.x, preyPos.z - pet.position.z);
    if (dist <= minGap + 0.03) {
      pet.state = 'walking';
      pet.speed = speed * 0.45;
      pet.faceToward({ x: preyPos.x, y: GRASS_Y, z: preyPos.z });
      return;
    }
    const maxStepSpeed = Math.min(speed, (dist - minGap) / Math.max(0.001, dt));
    pet.state = 'walking';
    glideOutdoorAroundHouse(pet, { x: preyPos.x, y: GRASS_Y, z: preyPos.z }, maxStepSpeed, dt);
  }

  /**
   * Moves an outdoor pet or human smoothly toward `target` using the unified `OutdoorWorldGraph`
   * visibility router so NO character ever clips brick walls, timber fences, patio furniture,
   * Summer House, wheelie bins, feeders, or the parked BMW!
   */
export function glideOutdoorAroundHouse(
    agent: CharacterAgent,
    target: { x: number; y: number; z: number },
    speed: number,
    dt: number,
    mode: OutdoorNavMode = 'ground',
    ignoreObstacleId?: string
  ): boolean {
    const steerTarget = computeNextOutdoorSteerPoint(
      agent.position.x,
      agent.position.z,
      target.x,
      target.z,
      target.y,
      mode,
      ignoreObstacleId
    );
    const isFinalTarget = Math.hypot(steerTarget.x - target.x, steerTarget.z - target.z) <= 0.02;
    const reachedSteer = glideAgentToward(agent, isFinalTarget ? target : steerTarget, speed, dt);
    return isFinalTarget && reachedSteer;
  }

export function glideAgentToward(
    agent: CharacterAgent,
    target: { x: number; y: number; z: number },
    speed: number,
    dt: number
  ): boolean {
    const dx = target.x - agent.position.x;
    const dz = target.z - agent.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.04) {
      agent.position = { ...target };
      agent.speed = 0;
      return true;
    }
    const step = Math.min(dist, speed * dt);
    agent.position = {
      x: agent.position.x + (dx / dist) * step,
      y: target.y,
      z: agent.position.z + (dz / dist) * step,
    };
    agent.yaw = Math.atan2(dx, dz);
    agent.speed = speed;
    return false;
  }

  /**
   * Restores a temporarily removed household item (Milo's blanket, teddy, or lime ball) at its
   * saved home tile, or falls back to the nearest valid tile on the same floor if Build Mode
   * occupied the original tile — guaranteeing Milo's items are NEVER silently lost on cancel!
   */
export function restoreObjectNearHome(
    registry: WorldRegistry,
    item: StoredItemHome,
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    selfId = ''
  ): boolean {
    if (registry.get(item.instanceId)) return true;
    let placed = false;
    callbacks.runTransientWorldMutation(() => {
      const exact = registry.placeNew(
        item.instanceId,
        item.defId,
        item.floor,
        item.x,
        item.z,
        item.rotation
      );
      if (exact.valid) {
        placed = true;
        return;
      }
      if (grid) {
        const fallback = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: item.floor, x: item.x, z: item.z },
          [],
          selfId,
          6
        );
        if (fallback) {
          const res = registry.placeNew(
            item.instanceId,
            item.defId,
            fallback.floor,
            fallback.x,
            fallback.z,
            item.rotation
          );
          if (res.valid) {
            placed = true;
            return;
          }
        }
      }
      // Expanding ring fallback (works even without NavGrid reference)
      for (let r = 1; r <= 6 && !placed; r++) {
        for (let dz = -r; dz <= r && !placed; dz++) {
          for (let dx = -r; dx <= r && !placed; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const res = registry.placeNew(
              item.instanceId,
              item.defId,
              item.floor,
              item.x + dx,
              item.z + dz,
              item.rotation
            );
            if (res.valid) {
              placed = true;
            }
          }
        }
      }
    });
    return placed;
  }

export function placeItemNearHome(
    grid: NavGrid,
    registry: WorldRegistry,
    item: StoredItemHome,
    allAgents: readonly CharacterAgent[],
    selfId: string,
    callbacks: ActivityCallbacks
  ): void {
    callbacks.runTransientWorldMutation(() => {
      const exact = registry.placeNew(item.instanceId, item.defId, item.floor, item.x, item.z, item.rotation);
      if (!exact.valid) {
        const fallback = findNearestUnoccupiedWalkableTile(
          grid,
          { floor: item.floor, x: item.x, z: item.z },
          allAgents,
          selfId,
          4
        );
        if (fallback) {
          registry.placeNew(
            item.instanceId,
            item.defId,
            fallback.floor,
            fallback.x,
            fallback.z,
            item.rotation
          );
        }
      }
    });
  }

/**
 * Shared outdoor garden activity engine (bird chase, squirrel chase & grass poo -> flowers/roses/candy sticks)
 * used by both Queen Rani's Royal Door Service and Raja/Billie/Milo's Back Door Cat Flap trips.
 */
export class OutdoorActivityHelper {
  constructor(private readonly state: ActivityState) {}

  releaseOutdoorCrittersFor(catId: string, callbacks: ActivityCallbacks): void {
    if (this.state.birdOwnerCatId === catId) {
      this.state.birdOwnerCatId = null;
      callbacks.setGardenBirdState?.(false);
    }
    if (this.state.squirrelOwnerCatId === catId) {
      this.state.squirrelOwnerCatId = null;
      callbacks.setGardenSquirrelState?.(false);
    }
    this.releaseOutdoorSeatFor(catId);
  }

  /** Reserves an unoccupied West Patio sofa/chair cushion for a pet or Kandy (zero stacking!). */
  reserveOutdoorSeat(
    agentId: string,
    preferredSeatId?: OutdoorSeatId
  ): OutdoorPatioSeatSpec | null {
    this.releaseOutdoorSeatFor(agentId);
    const ordered: OutdoorPatioSeatSpec[] = preferredSeatId
      ? [
          ...OUTDOOR_PATIO_SEATS.filter((s) => s.id === preferredSeatId),
          ...OUTDOOR_PATIO_SEATS.filter((s) => s.id !== preferredSeatId),
        ]
      : [...OUTDOOR_PATIO_SEATS];
    for (const seat of ordered) {
      const occupant = this.state.outdoorSeatOccupancy.get(seat.id);
      if (!occupant || occupant === agentId) {
        this.state.outdoorSeatOccupancy.set(seat.id, agentId);
        return seat;
      }
    }
    return null;
  }

  /** Releases any West Patio sofa/chair cushion currently reserved by `agentId`. */
  releaseOutdoorSeatFor(agentId: string): void {
    for (const [seatId, owner] of [...this.state.outdoorSeatOccupancy.entries()]) {
      if (owner === agentId) {
        this.state.outdoorSeatOccupancy.delete(seatId);
      }
    }
  }

  /**
   * Picks a fresh lawn spot well separated from previous flowers so yellow blooms &
   * Queen Rani's red roses visibly build up across the grass instead of piling on one spot!
   */
  pickFreshFlowerSpot(door: ExteriorDoorKind): { x: number; y: number; z: number } {
    const spots = LAWN_POO_SPOTS[door];
    const startIdx = this.state.lawnSpotSeq++;
    const minDistSteps = [0.62, 0.44, 0.28, 0];

    for (const minDist of minDistSteps) {
      for (let attempt = 0; attempt < spots.length; attempt++) {
        const idx = (startIdx + attempt * 5 + Math.floor(Math.random() * spots.length)) % spots.length;
        const base = spots[idx];
        const jx = (Math.random() - 0.5) * 0.4;
        const jz = (Math.random() - 0.5) * 0.34;
        const candX = base.x + jx;
        let candZ = base.z + jz;
        // Keep every spot strictly outside the padded house walls & fridge perimeter!
        if (candX >= 4.55 && candX <= 12.85 && candZ < 7.72) {
          candZ = 7.72;
        }
        if (candX >= -0.45 && candX <= 5.45 && candZ < 5.55) {
          candZ = 5.55;
        }
        const tooClose =
          minDist > 0 &&
          this.state.spawnedFlowerSpots.some((f) => Math.hypot(f.x - candX, f.z - candZ) < minDist);
        if (!tooClose) {
          return { x: candX, y: GRASS_Y, z: candZ };
        }
      }
    }

    const fallback = spots[startIdx % spots.length];
    return { x: fallback.x, y: GRASS_Y, z: fallback.z };
  }

  // ==================== 1a. OUTDOOR LAWN ACTIVITIES (BIRD/SQUIRREL CHASE, LAWN ROLL, PATIO SNOOZE & GRASS POO!) ====================
  createOutdoorActivityRun(
    pet: CharacterAgent,
    door: ExteriorDoorKind,
    preferredActivity: OutdoorCatActivity | undefined,
    callbacks: ActivityCallbacks,
    preferredSeatId?: OutdoorSeatId
  ): OutdoorActivityRun {
    const isMilo = pet.id === 'milo';
    const canPatioSnooze = door === 'back';
    let kind: OutdoorCatActivity;
    if (preferredActivity) {
      kind = preferredActivity === 'patio_snooze' && !canPatioSnooze ? 'lawn_roll' : preferredActivity;
    } else if (isMilo) {
      const r = Math.random();
      kind =
        r < 0.22
          ? 'chase_squirrel'
          : r < 0.42
            ? 'chase_bird'
            : r < 0.64
              ? 'lawn_roll'
              : r < 0.84 && canPatioSnooze
                ? 'patio_snooze'
                : 'grass_poo';
    } else {
      const r = Math.random();
      kind =
        r < 0.22
          ? 'chase_bird'
          : r < 0.44
            ? 'chase_squirrel'
            : r < 0.66
              ? 'lawn_roll'
              : r < 0.84 && canPatioSnooze
                ? 'patio_snooze'
                : 'grass_poo';
    }
    if (kind === 'chase_bird' && this.state.birdOwnerCatId !== null && this.state.birdOwnerCatId !== pet.id) {
      kind = this.state.squirrelOwnerCatId === null ? 'chase_squirrel' : 'lawn_roll';
    }
    if (
      kind === 'chase_squirrel' &&
      this.state.squirrelOwnerCatId !== null &&
      this.state.squirrelOwnerCatId !== pet.id
    ) {
      kind = this.state.birdOwnerCatId === null ? 'chase_bird' : 'lawn_roll';
    }

    let reservedSeat: OutdoorPatioSeatSpec | null = null;
    if (kind === 'patio_snooze') {
      reservedSeat = this.reserveOutdoorSeat(pet.id, preferredSeatId);
      if (!reservedSeat) {
        kind = 'lawn_roll';
      }
    }

    const seq = this.state.lawnSpotSeq++;
    const accent =
      pet.id === 'rani'
        ? '#9d174d'
        : pet.id === 'raja'
          ? '#ca8a04'
          : isMilo
            ? '#0d9488'
            : '#334155';
    const icon = pet.id === 'rani' ? '👑' : isMilo ? '🎀' : '👼';

    if (kind === 'chase_bird') {
      this.state.birdOwnerCatId = pet.id;
      const route = LAWN_BIRD_ROUTES[door];
      const startPt = pickEvadingRoutePoint(route, pet.position, pet.position, seq);
      const nextPt = pickEvadingRoutePoint(route, pet.position, startPt, seq + 1);
      const birdPos = { x: startPt.x, y: GRASS_Y, z: startPt.z };
      const birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
      const birdYaw = Math.atan2(birdTarget.x - birdPos.x, birdTarget.z - birdPos.z);

      callbacks.setGardenBirdState?.(true, birdPos, birdYaw, true);
      callbacks.playSound?.('bird_chirp');

      callbacks.showBubble(
        pet.id,
        `${icon} ${pet.displayName}`,
        accent,
        pet.id === 'rani'
          ? 'Ooh, a cheeky garden bird on my lawn! Royal chase! 👑🐦'
          : pet.id === 'raja'
            ? 'BIRD ON THE GRASS!! Watch me catch it gently!! 🐦👼'
            : isMilo
              ? 'YIP!! FLUTTERING BIRDIE ON THE GRASS!! 🐦🎀'
              : 'Mrow — cheeky robin on the grass. Coming for you. 🐦👼',
        3.0
      );

      pet.state = 'walking';
      pet.statusLabel = 'Chasing a bird on the grass! 🐦';
      return {
        kind: 'chase_bird',
        door,
        subPhase: 'bird_chasing',
        targetSpot: { ...birdPos },
        stepAsideSpot: { ...birdPos },
        timer: 0,
        chaseElapsed: 0,
        birdPos,
        birdTarget,
        birdYaw,
        birdHopsLeft: 2,
        birdHopProgress: 0,
      };
    }

    if (kind === 'chase_squirrel') {
      this.state.squirrelOwnerCatId = pet.id;
      const route = LAWN_SQUIRREL_ROUTES[door];
      const startPt = pickEvadingRoutePoint(route, pet.position, pet.position, seq);
      const nextPt = pickEvadingRoutePoint(route, pet.position, startPt, seq + 1);
      const sqPos = { x: startPt.x, y: GRASS_Y, z: startPt.z };
      const sqTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
      const sqYaw = Math.atan2(sqTarget.x - sqPos.x, sqTarget.z - sqPos.z);

      callbacks.setGardenSquirrelState?.(true, sqPos, sqYaw, true);
      callbacks.playSound?.('squirrel_chatter');

      callbacks.showBubble(
        pet.id,
        `${icon} ${pet.displayName}`,
        accent,
        pet.id === 'rani'
          ? 'A cheeky squirrel on MY royal lawn?! Royal pursuit! 👑🐿️'
          : pet.id === 'raja'
            ? 'SQUIRREL!! FLUFFY TAIL ALERT!! FULL ZOOMIES!! 🐿️👼'
            : isMilo
              ? 'YIP!! SQUIRREL!! TURBO PUPPY PURSUIT!! 🐿️🎀'
              : 'HMPH. Unauthorised squirrel on perimeter grass. Pursuing. 🐿️👼',
        3.0
      );

      pet.state = 'walking';
      pet.statusLabel = 'Chasing a squirrel across the grass! 🐿️';
      return {
        kind: 'chase_squirrel',
        door,
        subPhase: 'squirrel_chasing',
        targetSpot: { ...sqPos },
        stepAsideSpot: { ...sqPos },
        timer: 0,
        chaseElapsed: 0,
        birdPos: sqPos,
        birdTarget: sqTarget,
        birdYaw: sqYaw,
        birdHopsLeft: 2,
        birdHopProgress: 0,
      };
    }

    if (kind === 'patio_snooze' && reservedSeat) {
      pet.state = 'walking';
      pet.statusLabel = `Heading to ${reservedSeat.label} for a snooze 🛋️`;
      return {
        kind: 'patio_snooze',
        door,
        subPhase: 'to_patio_seat',
        targetSpot: { ...reservedSeat.approachPos },
        stepAsideSpot: { ...reservedSeat.approachPos },
        timer: 0,
        chaseElapsed: 0,
        birdPos: { ...reservedSeat.anchorPos },
        birdTarget: { ...reservedSeat.anchorPos },
        birdYaw: reservedSeat.facingYaw,
        birdHopsLeft: 0,
        birdHopProgress: 0,
        patioSeatId: reservedSeat.id,
      };
    }

    if (kind === 'lawn_roll') {
      const spot = this.pickFreshFlowerSpot(door);
      clampPointClearOfGroundObstacles(spot, door === 'front' ? { x: 14.1, z: 3.35 } : { x: -5.5, z: 3.15 });
      pet.state = 'walking';
      pet.statusLabel = 'Trotting onto the sunny lawn for a roll 🌿';
      return {
        kind: 'lawn_roll',
        door,
        subPhase: 'to_lawn_roll',
        targetSpot: spot,
        stepAsideSpot: { ...spot },
        timer: 0,
        chaseElapsed: 0,
        birdPos: { ...spot },
        birdTarget: { ...spot },
        birdYaw: 0,
        birdHopsLeft: 0,
        birdHopProgress: 0,
      };
    }

    // Grass Poo -> Yellow Flower (Raja/Billie), Red Rose (Rani), or Candy Stick (Milo!) in a fresh meadow spot!
    const spot = this.pickFreshFlowerSpot(door);
    // Always step safely outward onto open grass (NEVER north toward the house wall!)
    const stepAsideSpot = {
      x: spot.x + (door === 'front' ? 0.45 : -0.45),
      y: GRASS_Y,
      z: spot.z + 0.35,
    };

    pet.state = 'walking';
    pet.statusLabel = 'Finding a fresh patch of grass...';
    return {
      kind: 'grass_poo',
      door,
      subPhase: 'to_grass',
      targetSpot: spot,
      stepAsideSpot,
      timer: 0,
      chaseElapsed: 0,
      birdPos: { ...spot },
      birdTarget: { ...spot },
      birdYaw: 0,
      birdHopsLeft: 0,
      birdHopProgress: 0,
    };
  }

  /**
   * Advances a pet's outdoor grass activity. Returns `true` when finished and ready to return indoors!
   */
  stepOutdoorActivityRun(
    dt: number,
    cat: CharacterAgent,
    run: OutdoorActivityRun,
    callbacks: ActivityCallbacks
  ): boolean {
    const isMilo = cat.id === 'milo';
    const accent =
      cat.id === 'rani'
        ? '#9d174d'
        : cat.id === 'raja'
          ? '#ca8a04'
          : isMilo
            ? '#0d9488'
            : '#334155';
    const icon = cat.id === 'rani' ? '👑' : isMilo ? '🎀' : '👼';

    if (run.kind === 'chase_bird') {
      if (run.subPhase === 'bird_chasing') {
        run.chaseElapsed += dt;
        const route = LAWN_BIRD_ROUTES[run.door];
        // If cat approaches within 2.0m while the bird's target is close to the cat, evade immediately!
        const curGap = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        const targetGap = Math.hypot(run.birdTarget.x - cat.position.x, run.birdTarget.z - cat.position.z);
        if (curGap < 2.1 && targetGap < 2.2) {
          const evade = pickEvadingRoutePoint(route, cat.position, run.birdPos, this.state.lawnSpotSeq++);
          run.birdTarget = { x: evade.x, y: GRASS_Y, z: evade.z };
        }

        // Bird hops briskly on clear lawn OR rises cleanly OVER fences/walls when crossing!
        const hopSpeed = curGap < 2.2 ? 2.25 : 1.75;
        const steerB = computeNextOutdoorSteerPoint(
          run.birdPos.x,
          run.birdPos.z,
          run.birdTarget.x,
          run.birdTarget.z,
          GRASS_Y,
          'air'
        );
        const crossingFence = segmentCrossesAnyFenceOrWall(
          run.birdPos.x,
          run.birdPos.z,
          steerB.x,
          steerB.z
        );
        const dxGoal = run.birdTarget.x - run.birdPos.x;
        const dzGoal = run.birdTarget.z - run.birdPos.z;
        const distB = Math.hypot(dxGoal, dzGoal);
        const dxB = steerB.x - run.birdPos.x;
        const dzB = steerB.z - run.birdPos.z;
        const distSteer = Math.hypot(dxB, dzB);
        run.birdHopProgress = (run.birdHopProgress + dt * 2.8) % 1;

        const minChaseSec = scaledDuration(getSimConfig().durations.outdoorChaseMinSec, 1.5);
        const birdChaseReady =
          (distB <= 0.14 && run.chaseElapsed >= minChaseSec && run.birdHopsLeft <= 1) ||
          run.chaseElapsed >= Math.max(minChaseSec + 1.7, 3.0);

        if (birdChaseReady) {
          if (cat.id === 'raja') {
            // Now Raja is allowed to sprint in close from >= 1.5m away to gently catch the robin!
            run.subPhase = 'bird_pouncing';
            run.timer = 2.0;
            cat.state = 'walking';
            cat.statusLabel = 'Pouncing in to catch the robin! 🐦👼';
          } else {
            run.subPhase = 'bird_fly_away';
            run.timer = 1.5;
            callbacks.playSound?.('bird_chirp');
            cat.state = 'idle';
            cat.speed = 0;
            cat.statusLabel = 'Watching bird fly away! 🐦';
            callbacks.showBubble(
              cat.id,
              `${icon} ${cat.displayName}`,
              accent,
              cat.id === 'rani'
                ? 'Hmph — scared that bird clean into the clouds! 👑🐦'
                : isMilo
                  ? 'YIP!! It flew straight over the fence — brilliant chase!! 🐦🎀'
                  : 'Whoa — it flew right off! Great chase! 🐦👼',
              2.6
            );
          }
          return false;
        }

        if (distB <= 0.14) {
          run.birdPos.x = run.birdTarget.x;
          run.birdPos.z = run.birdTarget.z;
          run.birdHopsLeft = Math.max(0, run.birdHopsLeft - 1);
          const nextPt = pickEvadingRoutePoint(route, cat.position, run.birdPos, this.state.lawnSpotSeq++);
          run.birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
          callbacks.playSound?.('bird_chirp');
        } else if (crossingFence && run.birdPos.y < 1.38) {
          // Lift cleanly into the air BEFORE flying across a garden wall or fence!
          run.birdPos.y = Math.min(1.52, run.birdPos.y + dt * 5.2);
          if (distSteer > 0.01) run.birdYaw = Math.atan2(dxB, dzB);
        } else if (distSteer > 0.01) {
          const stepB = Math.min(distSteer, hopSpeed * dt);
          run.birdPos.x += (dxB / distSteer) * stepB;
          run.birdPos.z += (dzB / distSteer) * stepB;
          run.birdYaw = Math.atan2(dxB, dzB);
        }

        // Cat chases briskly while keeping >= 1.55m trailing distance & routing cleanly around house!
        pursueOutdoorAtSafeGap(cat, run.birdPos, 1.9, MIN_OUTDOOR_CHASE_GAP_M, dt);
        // Enforce strict >= 1.55m separation AFTER both move so reported positions never drop under 1.5m!
        enforcePreySafeGap(run.birdPos, cat.position, MIN_OUTDOOR_CHASE_GAP_M, crossingFence && run.birdPos.y >= 1.35);
        if (crossingFence) {
          run.birdPos.y = Math.max(run.birdPos.y, 1.46 + Math.sin(run.birdHopProgress * Math.PI) * 0.22);
        } else {
          run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.24;
        }
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);
        return false;
      }

      if (run.subPhase === 'bird_pouncing') {
        run.timer -= dt;
        run.birdHopProgress = (run.birdHopProgress + dt * 3.5) % 1;
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.08;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);

        // Raja zooms cleanly right up to the robin to catch it!
        cat.state = 'walking';
        glideOutdoorAroundHouse(cat, { x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z }, 2.95, dt);
        const catchDist = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        if (catchDist <= 0.45 || run.timer <= 0) {
          run.subPhase = 'bird_caught';
          run.timer = 2.1;
          callbacks.playSound?.('bird_chirp');
          callbacks.playSound?.('meow_raja');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Caught the robin — letting it go gently! 🐦💛';
          callbacks.showBubble(
            'raja',
            '👼 Raja',
            '#ca8a04',
            'GOTCHA!! Caught the robin!! Do not worry, little birdie — just playing! Go on, fly free! 🐦💛👼',
            3.0
          );
        }
        return false;
      }

      if (run.subPhase === 'bird_caught') {
        run.timer -= dt;
        // Robin flutters harmlessly right in front of Raja's paws until he lets it go!
        run.birdPos.x = cat.position.x + Math.sin(cat.yaw) * 0.34;
        run.birdPos.z = cat.position.z + Math.cos(cat.yaw) * 0.34;
        run.birdPos.y = GRASS_Y + 0.04 + Math.abs(Math.sin(run.timer * 10)) * 0.05;
        run.birdYaw = cat.yaw + Math.PI;
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);

        if (run.timer <= 0) {
          run.subPhase = 'bird_fly_away';
          run.timer = 1.6;
          run.birdYaw = cat.yaw;
          callbacks.playSound?.('bird_chirp');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Watching birdie fly free! 🐦👼';
          callbacks.showBubble(
            'raja',
            '👼 Raja',
            '#ca8a04',
            'Bye-bye, birdie!! Best game of tag ever!! 🐦👼',
            2.6
          );
        }
        return false;
      }

      if (run.subPhase === 'bird_fly_away') {
        run.timer -= dt;
        // Bird climbs sharply over fences/walls first, then sails away into the sky!
        run.birdPos.y += dt * 3.8;
        if (run.birdPos.y >= 1.32) {
          run.birdPos.x += Math.sin(run.birdYaw) * dt * 2.0;
          run.birdPos.z += Math.cos(run.birdYaw) * dt * 2.0;
        }
        callbacks.setGardenBirdState?.(true, run.birdPos, run.birdYaw, true);
        cat.faceToward({ x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z });

        if (run.timer <= 0) {
          this.releaseOutdoorCrittersFor(cat.id, callbacks);
          return true;
        }
        return false;
      }
    }

    // Cheeky British Garden Squirrel zig-zag chase (>= 5.5s, >= 1.5m gap!) -> Milo pounces in to catch & release!
    if (run.kind === 'chase_squirrel') {
      if (run.subPhase === 'squirrel_chasing') {
        run.chaseElapsed += dt;
        const route = LAWN_SQUIRREL_ROUTES[run.door];
        const curGap = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        const targetGap = Math.hypot(run.birdTarget.x - cat.position.x, run.birdTarget.z - cat.position.z);
        if (curGap < 2.15 && targetGap < 2.3) {
          const evade = pickEvadingRoutePoint(route, cat.position, run.birdPos, this.state.lawnSpotSeq++);
          run.birdTarget = { x: evade.x, y: GRASS_Y, z: evade.z };
        }

        const boundSpeed = curGap < 2.2 ? 2.55 : 2.15;
        const steerS = computeNextOutdoorSteerPoint(
          run.birdPos.x,
          run.birdPos.z,
          run.birdTarget.x,
          run.birdTarget.z,
          GRASS_Y,
          'ground'
        );
        const distS = Math.hypot(run.birdTarget.x - run.birdPos.x, run.birdTarget.z - run.birdPos.z);
        const dxS = steerS.x - run.birdPos.x;
        const dzS = steerS.z - run.birdPos.z;
        const distSteerS = Math.hypot(dxS, dzS);
        run.birdHopProgress = (run.birdHopProgress + dt * 4.4) % 1;

        const minSqChaseSec = scaledDuration(getSimConfig().durations.outdoorChaseMinSec, 1.5);
        const sqChaseReady =
          (distS <= 0.16 && run.chaseElapsed >= minSqChaseSec && run.birdHopsLeft <= 1) ||
          run.chaseElapsed >= Math.max(minSqChaseSec + 1.7, 3.0);

        if (sqChaseReady) {
          if (isMilo) {
            // Now Milo is allowed to burst in close from >= 1.5m away to gently catch the squirrel!
            run.subPhase = 'squirrel_pouncing';
            run.timer = 2.0;
            cat.state = 'walking';
            cat.statusLabel = 'Pouncing in to catch the squirrel! 🐿️🎀';
          } else {
            const esc = LAWN_SQUIRREL_ESCAPE[run.door];
            run.birdTarget = { x: esc.x, y: GRASS_Y, z: esc.z };
            run.subPhase = 'squirrel_escape';
            run.timer = 2.2;
            callbacks.playSound?.('squirrel_chatter');
            cat.state = 'idle';
            cat.speed = 0;
            cat.statusLabel = 'Watching squirrel dart into the bushes! 🐿️';
            callbacks.showBubble(
              cat.id,
              `${icon} ${cat.displayName}`,
              accent,
              cat.id === 'rani'
                ? 'Hmph! Into the hedge it bolted — my lawn remains sovereign! 👑🐿️'
                : cat.id === 'raja'
                  ? 'Whoa — that squirrel is FAST! Straight into the bushes! 🐿️👼'
                  : 'Mrow. Intruder squirrel retreated into the hedge. Lawn secured. 🐿️👼',
              2.8
            );
          }
          return false;
        }

        if (distS <= 0.16) {
          run.birdPos.x = run.birdTarget.x;
          run.birdPos.z = run.birdTarget.z;
          run.birdHopsLeft = Math.max(0, run.birdHopsLeft - 1);
          const nextPt = pickEvadingRoutePoint(route, cat.position, run.birdPos, this.state.lawnSpotSeq++);
          run.birdTarget = { x: nextPt.x, y: GRASS_Y, z: nextPt.z };
          callbacks.playSound?.('squirrel_chatter');
        } else if (distSteerS > 0.01) {
          const stepS = Math.min(distSteerS, boundSpeed * dt);
          run.birdPos.x += (dxS / distSteerS) * stepS;
          run.birdPos.z += (dzS / distSteerS) * stepS;
          run.birdYaw = Math.atan2(dxS, dzS);
        }

        // Pet sprints after the squirrel while keeping >= 1.55m trailing gap & staying clear of house/fences!
        pursueOutdoorAtSafeGap(cat, run.birdPos, 2.2, MIN_OUTDOOR_CHASE_GAP_M, dt);
        // Enforce strict >= 1.55m separation AFTER both move without EVER pushing into fences or walls!
        enforcePreySafeGap(run.birdPos, cat.position, MIN_OUTDOOR_CHASE_GAP_M, false);
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.18;
        callbacks.setGardenSquirrelState?.(true, run.birdPos, run.birdYaw, true);
        return false;
      }

      if (run.subPhase === 'squirrel_pouncing') {
        run.timer -= dt;
        run.birdHopProgress = (run.birdHopProgress + dt * 4.0) % 1;
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.06;
        callbacks.setGardenSquirrelState?.(true, run.birdPos, run.birdYaw, false);

        // Milo bursts cleanly right up to catch the squirrel!
        cat.state = 'walking';
        glideOutdoorAroundHouse(cat, { x: run.birdPos.x, y: GRASS_Y, z: run.birdPos.z }, 3.15, dt);
        const catchDist = Math.hypot(run.birdPos.x - cat.position.x, run.birdPos.z - cat.position.z);
        if (catchDist <= 0.45 || run.timer <= 0) {
          run.subPhase = 'squirrel_caught';
          run.timer = 2.1;
          callbacks.playSound?.('squirrel_chatter');
          callbacks.playSound?.('bark_milo');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Caught the squirrel — letting it go! 🐿️🎀';
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            'YIP!! CAUGHT THE SQUIRREL!! Haha, got your fluffy tail — okay, you can go now, little buddy! 🐿️🎀',
            3.0
          );
        }
        return false;
      }

      if (run.subPhase === 'squirrel_caught') {
        run.timer -= dt;
        run.birdPos.x = cat.position.x + Math.sin(cat.yaw) * 0.34;
        run.birdPos.z = cat.position.z + Math.cos(cat.yaw) * 0.34;
        run.birdPos.y = GRASS_Y + Math.abs(Math.sin(run.timer * 12)) * 0.06;
        run.birdYaw = cat.yaw + Math.PI;
        callbacks.setGardenSquirrelState?.(true, run.birdPos, run.birdYaw, false);

        if (run.timer <= 0) {
          const esc = LAWN_SQUIRREL_ESCAPE[run.door];
          run.birdTarget = { x: esc.x, y: GRASS_Y, z: esc.z };
          run.subPhase = 'squirrel_escape';
          run.timer = 1.8;
          callbacks.playSound?.('squirrel_chatter');
          cat.state = 'idle';
          cat.speed = 0;
          cat.statusLabel = 'Watching squirrel pal scamper free! 🐿️🎀';
          callbacks.showBubble(
            'milo',
            '🎀 Milo',
            '#0d9488',
            'Run free, squirrel pal!! Same time tomorrow!! 🐿️🎀',
            2.6
          );
        }
        return false;
      }

      if (run.subPhase === 'squirrel_escape') {
        run.timer -= dt;
        const steerE = computeNextOutdoorSteerPoint(
          run.birdPos.x,
          run.birdPos.z,
          run.birdTarget.x,
          run.birdTarget.z,
          GRASS_Y,
          'ground'
        );
        const distE = Math.hypot(run.birdTarget.x - run.birdPos.x, run.birdTarget.z - run.birdPos.z);
        const dxE = steerE.x - run.birdPos.x;
        const dzE = steerE.z - run.birdPos.z;
        const distSteerE = Math.hypot(dxE, dzE);
        run.birdHopProgress = (run.birdHopProgress + dt * 5.2) % 1;
        if (distSteerE > 0.04) {
          const stepE = Math.min(distSteerE, 3.1 * dt);
          run.birdPos.x += (dxE / distSteerE) * stepE;
          run.birdPos.z += (dzE / distSteerE) * stepE;
          run.birdYaw = Math.atan2(dxE, dzE);
        }
        run.birdPos.y = GRASS_Y + Math.sin(run.birdHopProgress * Math.PI) * 0.22;
        callbacks.setGardenSquirrelState?.(distE > 0.14, run.birdPos, run.birdYaw, true);
        cat.faceToward({ x: run.birdTarget.x, y: GRASS_Y, z: run.birdTarget.z });

        if (run.timer <= 0 || distE <= 0.14) {
          this.releaseOutdoorCrittersFor(cat.id, callbacks);
          return true;
        }
        return false;
      }
    }

    // Sunlit Lawn Belly-Roll (all 4 pets — Raja, Milo, Billie & Queen Rani!)
    if (run.kind === 'lawn_roll') {
      if (run.subPhase === 'to_lawn_roll') {
        cat.state = 'walking';
        const arrived = glideOutdoorAroundHouse(cat, run.targetSpot, 1.45, dt, 'ground');
        if (arrived) {
          cat.state = 'idle';
          cat.speed = 0;
          if (isMilo) {
            cat.miloAction = 'belly_roll';
          } else {
            cat.catAction = 'belly_roll';
          }
          cat.statusLabel = 'Rolling around happily on the lawn! 🌿☀️';
          callbacks.playSound?.('grass_rustle');
          callbacks.showBubble(
            cat.id,
            `${icon} ${cat.displayName}`,
            accent,
            cat.id === 'rani'
              ? 'Mmm — warm sun-baked lawn. A most acceptable royal roll! 👑🌿'
              : cat.id === 'raja'
                ? 'Ooh, warm sunny grass — maximum lawn rollies!! 🌿☀️👼'
                : isMilo
                  ? 'YIP!! Rolling in the fresh British grass!! Best smell ever!! 🌿🎀'
                  : 'HMPH. Acceptable patch of sunshine. Tactical lawn roll. 🌿☀️👼',
            3.0
          );
          run.subPhase = 'lawn_rolling';
          run.timer = scaledDuration(getSimConfig().durations.lawnRollSec, 2.0);
        }
        return false;
      }

      if (run.subPhase === 'lawn_rolling') {
        run.timer -= dt;
        if (run.timer <= 0) {
          if (isMilo) {
            cat.miloAction = 'none';
          } else {
            cat.catAction = 'none';
          }
          cat.state = 'walking';
          cat.statusLabel = 'Finished rolling on the lawn! 🌿';
          return true;
        }
        return false;
      }
    }

    // West Patio Furniture Sitting & Snoozing (all 4 pets — zero stacking via outdoorSeatOccupancy!)
    if (run.kind === 'patio_snooze') {
      const seat = OUTDOOR_PATIO_SEATS.find((s) => s.id === run.patioSeatId) ?? OUTDOOR_PATIO_SEATS[0];

      if (run.subPhase === 'to_patio_seat') {
        cat.state = 'walking';
        const arrived = glideOutdoorAroundHouse(cat, seat.approachPos, 1.4, dt, 'patio_seat', seat.obstacleId);
        if (arrived) {
          run.hopFrom = { ...cat.position };
          run.hopTo = { ...seat.anchorPos };
          run.hopProgress = 0;
          run.subPhase = 'patio_hopping_up';
          cat.statusLabel = `Hopping onto ${seat.label} 🛋️`;
        }
        return false;
      }

      if (run.subPhase === 'patio_hopping_up') {
        const from = run.hopFrom ?? seat.approachPos;
        const to = run.hopTo ?? seat.anchorPos;
        run.hopProgress = Math.min(1, (run.hopProgress ?? 0) + dt / 0.35);
        const t = run.hopProgress;
        cat.position = {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * 0.24,
          z: from.z + (to.z - from.z) * t,
        };
        cat.yaw = seat.facingYaw;
        if (t >= 1) {
          cat.position = { ...seat.anchorPos };
          cat.yaw = seat.facingYaw;
          cat.state = 'sitting';
          cat.speed = 0;
          cat.statusLabel = `Sitting on ${seat.label} ☀️`;
          callbacks.showBubble(
            cat.id,
            `${icon} ${cat.displayName}`,
            accent,
            cat.id === 'rani'
              ? 'This patio cushion makes an adequate outdoor throne. 👑🛋️'
              : cat.id === 'raja'
                ? 'Ooh, comfy garden cushion — perfect birdwatching spot! 🛋️👼'
                : isMilo
                  ? 'YIP!! Up on the sunny patio cushion!! So cosy!! 🛋️🎀'
                  : 'Mrow. Good vantage point over the garden from this cushion. 🛋️👼',
            2.8
          );
          run.subPhase = 'patio_sitting';
          run.timer = 1.6;
        }
        return false;
      }

      if (run.subPhase === 'patio_sitting') {
        run.timer -= dt;
        cat.position = { ...seat.anchorPos };
        cat.yaw = seat.facingYaw;
        cat.state = 'sitting';
        if (run.timer <= 0) {
          cat.state = 'napping';
          cat.statusLabel = `Snoozing on ${seat.label} 💤`;
          run.subPhase = 'patio_snoozing';
          run.timer = scaledDuration(getSimConfig().durations.patioSnoozeSec, 3.0);
        }
        return false;
      }

      if (run.subPhase === 'patio_snoozing') {
        run.timer -= dt;
        cat.position = { ...seat.anchorPos };
        cat.yaw = seat.facingYaw;
        cat.state = 'napping';
        if (run.timer <= 0) {
          run.hopFrom = { ...seat.anchorPos };
          run.hopTo = { ...seat.approachPos };
          run.hopProgress = 0;
          cat.state = 'walking';
          cat.statusLabel = `Hopping down from ${seat.label}`;
          run.subPhase = 'patio_hopping_down';
        }
        return false;
      }

      if (run.subPhase === 'patio_hopping_down') {
        const from = run.hopFrom ?? seat.anchorPos;
        const to = run.hopTo ?? seat.approachPos;
        run.hopProgress = Math.min(1, (run.hopProgress ?? 0) + dt / 0.35);
        const t = run.hopProgress;
        cat.position = {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * 0.2,
          z: from.z + (to.z - from.z) * t,
        };
        if (t >= 1) {
          cat.position = { ...seat.approachPos };
          this.releaseOutdoorSeatFor(cat.id);
          return true;
        }
        return false;
      }
    }

    // Grass Poo -> Yellow Flower (Raja/Billie), Red Rose (Rani), or Candy Stick (Milo!)
    if (run.subPhase === 'to_grass') {
      cat.state = 'walking';
      const arrived = glideOutdoorAroundHouse(cat, run.targetSpot, 1.45, dt);
      if (arrived) {
        cat.state = 'sitting';
        cat.speed = 0;
        cat.statusLabel = 'Having a poo on the grass...';
        callbacks.playSound?.('grass_rustle');
        callbacks.showBubble(
          cat.id,
          `${icon} ${cat.displayName}`,
          accent,
          cat.id === 'rani'
            ? 'Ahem — royal privacy on the lawn, please! 👑'
            : isMilo
              ? 'Quick puppy visit on the grass! 🎀'
              : 'Quick private visit on the grass...',
          2.6
        );
        run.subPhase = 'poo_squatting';
        run.timer = 2.8;
      }
      return false;
    }

    if (run.subPhase === 'poo_squatting') {
      run.timer -= dt;
      if (run.timer <= 0) {
        // Pop up Red Rose (Rani), Striped Candy Stick (Milo!), or Yellow Flower (Raja & Billie)!
        const flowerKind: GardenFlowerKind =
          cat.id === 'rani' ? 'red_rose' : isMilo ? 'candy_stick' : 'yellow_flower';
        this.state.spawnedFlowerSpots.push({ x: run.targetSpot.x, z: run.targetSpot.z });
        if (this.state.spawnedFlowerSpots.length > 64) {
          this.state.spawnedFlowerSpots.shift();
        }
        callbacks.spawnGardenFlower?.(flowerKind, run.targetSpot.x, run.targetSpot.z);
        callbacks.playSound?.('flower_pop');
        callbacks.showBubble(
          cat.id,
          `${icon} ${cat.displayName}`,
          accent,
          cat.id === 'rani'
            ? 'Naturally, Royalty leaves a small red rose behind! 🌹👑'
            : isMilo
              ? 'TA-DA!! My special striped candy stick popped right up!! 🍬🎀'
              : cat.id === 'raja'
                ? 'Ta-da! A little yellow flower popped right up! 🌼👼'
                : 'Mrow. Neat little yellow flower on the grass. 🌼👼',
          3.0
        );
        cat.state = 'walking';
        cat.statusLabel =
          cat.id === 'rani'
            ? 'Admiring her red rose! 🌹'
            : isMilo
              ? 'Admiring his striped candy stick! 🍬'
              : 'Admiring yellow flower! 🌼';
        run.subPhase = 'poo_admiring';
        run.timer = 1.4;
      }
      return false;
    }

    if (run.subPhase === 'poo_admiring') {
      const stepped = glideOutdoorAroundHouse(cat, run.stepAsideSpot, 1.25, dt);
      if (stepped) {
        cat.state = 'idle';
        cat.faceToward(run.targetSpot);
      }
      run.timer -= dt;
      return run.timer <= 0;
    }

    return true;
  }
}
