import type { Vec3 } from '../config/houseLayout';
import type { AgentSpecies } from '../config/objectCatalog';
import { getCharacterEnvelope } from './CharacterBounds';
import type { NavGrid } from './NavGrid';

export interface SteeringBody {
  id: string;
  species: AgentSpecies;
  position: Vec3;
  floor: 0 | 1;
  yaw: number;
  speed: number;
  maxSpeed: number;
  radius: number;
  onStairs: boolean;
  stationary?: boolean;
  inSlot?: boolean;
}

/**
 * True when an agent is inside a narrow upstairs doorway pinch (Bedroom 1, Bathroom, or Bedroom 2)
 * where strong lateral separation could otherwise shove a character into doorframe jambs.
 */
function isInNarrowDoorway(floor: 0 | 1, x: number, z: number): boolean {
  if (floor !== 1) return false;
  // Bedroom 1 doorway (X: 16..17, Z: 0..1)
  if (x >= 7.8 && x <= 9.15 && z >= 0.0 && z <= 1.2) return true;
  // Bathroom doorway (X: 9..10, Z: 2..3)
  if (x >= 4.5 && x <= 5.6 && z >= 0.9 && z <= 2.15) return true;
  // Bedroom 2 doorway (X: 15..16, Z: 5..6)
  if (x >= 7.35 && x <= 8.65 && z >= 2.4 && z <= 3.6) return true;
  return false;
}

export function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = normalizeAngle(target - current);
  const factor = 1 - Math.exp(-lambda * dt);
  return normalizeAngle(current + diff * factor);
}

/**
 * Computes smooth local steering step toward `target` with arrival deceleration,
 * turn-rate blending, and gentle separation from nearby agents on the same floor.
 */
export function computeSteeringStep(
  body: SteeringBody,
  target: Vec3,
  isFinalWaypoint: boolean,
  isStairStep: boolean,
  peers: readonly SteeringBody[],
  dt: number,
  grid?: NavGrid,
  relaxPeerSeparation = false
): { nextPos: Vec3; nextYaw: number; speed: number; arrived: boolean } {
  const dx = target.x - body.position.x;
  const dy = target.y - body.position.y;
  const dz = target.z - body.position.z;
  const distXZ = Math.hypot(dx, dz);
  const dist3D = Math.hypot(dx, dy, dz);

  const env = getCharacterEnvelope(body.species);
  const arrivalThreshold = isFinalWaypoint ? 0.06 : isStairStep ? 0.09 : 0.14;
  if (dist3D <= arrivalThreshold) {
    if (!isStairStep && !body.onStairs && grid) {
      const safe = grid.resolveOrientedMovement(
        body.floor,
        body.position,
        { ...target },
        body.yaw,
        body.yaw,
        env
      );
      return {
        nextPos: safe.pos,
        nextYaw: safe.yaw,
        speed: isFinalWaypoint ? 0 : body.speed,
        arrived: true,
      };
    }
    return {
      nextPos: { ...target },
      nextYaw: body.yaw,
      speed: isFinalWaypoint ? 0 : body.speed,
      arrived: true,
    };
  }

  // Polite final-stop guard: if another stationary character is already occupying the exact
  // final floor destination and we're right beside them, arrive cleanly here instead of pushing inside them!
  if (isFinalWaypoint && !isStairStep && !body.onStairs) {
    for (const peer of peers) {
      if (peer.id === body.id || peer.floor !== body.floor || peer.onStairs) continue;
      if (!peer.stationary || Math.abs(peer.position.y - target.y) > 0.3) continue;
      const peerToTarget = Math.hypot(peer.position.x - target.x, peer.position.z - target.z);
      const minClear = body.radius + peer.radius + 0.08;
      if (peerToTarget < minClear && distXZ <= minClear + 0.18) {
        return {
          nextPos: { ...body.position },
          nextYaw: body.yaw,
          speed: 0,
          arrived: true,
        };
      }
    }
  }

  const goalDirX = dx / (dist3D || 1);
  const goalDirY = dy / (dist3D || 1);
  const goalDirZ = dz / (dist3D || 1);
  let dirX = goalDirX;
  let dirY = goalDirY;
  let dirZ = goalDirZ;

  // Smooth tangential pass-around separation on flat floors (never overpowers goal direction -> zero shuddering!)
  if (!isStairStep && !body.onStairs && !relaxPeerSeparation) {
    const inDoorway = isInNarrowDoorway(body.floor, body.position.x, body.position.z);
    let sepX = 0;
    let sepZ = 0;
    for (const peer of peers) {
      if (peer.id === body.id || peer.floor !== body.floor || peer.onStairs) continue;
      if (Math.abs(peer.position.y - body.position.y) > 0.3) continue;
      const ox = body.position.x - peer.position.x;
      const oz = body.position.z - peer.position.z;
      const d = Math.hypot(ox, oz);
      const minSep = body.radius + peer.radius + (inDoorway ? 0.06 : 0.16);
      if (d < minSep) {
        const proximity = (minSep - d) / minSep;
        const nx = d > 0.002 ? ox / d : body.id < peer.id ? 1 : -1;
        const nz = d > 0.002 ? oz / d : 0;

        // Gentle radial cushion (scaled way down inside narrow doorways so peers never shove into wall jambs!)
        const radialBase = inDoorway ? 0.14 : isFinalWaypoint ? 0.45 : 0.32;
        const radialWeight = radialBase * proximity;
        sepX += nx * radialWeight;
        sepZ += nz * radialWeight;

        // Deterministic right-hand tangential sidestep so approaching agents glide smoothly around each other!
        const approaching = -(goalDirX * nx + goalDirZ * nz);
        if (approaching > 0.15) {
          const tangentWeight = (inDoorway ? 0.16 : 0.48) * proximity;
          sepX += -nz * tangentWeight;
          sepZ += nx * tangentWeight;
        }
      }
    }

    // Clamp total separation magnitude so forward progress toward waypoint is ALWAYS preserved
    const sepMag = Math.hypot(sepX, sepZ);
    const maxSep = isFinalWaypoint ? 0.65 : 0.55;
    if (sepMag > maxSep) {
      sepX = (sepX / sepMag) * maxSep;
      sepZ = (sepZ / sepMag) * maxSep;
    }

    let combX = goalDirX + sepX;
    let combZ = goalDirZ + sepZ;
    // Guarantee we never reverse backward against our own path leg (eliminates choke-point shudder!)
    const forwardDot = combX * goalDirX + combZ * goalDirZ;
    if (forwardDot < 0.3) {
      const boost = 0.3 - forwardDot;
      combX += goalDirX * boost;
      combZ += goalDirZ * boost;
    }

    const combLen = Math.hypot(combX, combZ);
    if (combLen > 0.001) {
      dirX = combX / combLen;
      dirZ = combZ / combLen;
    }
  }

  // Smooth acceleration & final arrival ramp
  const slowRadius = isFinalWaypoint ? 0.45 : 0.0;
  const speedScale = isStairStep ? 0.72 : 1.0;
  let desiredSpeed = body.maxSpeed * speedScale;
  if (slowRadius > 0 && dist3D < slowRadius) {
    desiredSpeed *= Math.max(0.28, dist3D / slowRadius);
  }

  const nextSpeed = body.speed + (desiredSpeed - body.speed) * (1 - Math.exp(-9 * dt));
  const stepDist = Math.min(nextSpeed * dt, dist3D);

  const rawNextPos: Vec3 = {
    x: body.position.x + dirX * stepDist,
    y: isStairStep ? body.position.y + dirY * stepDist : target.y,
    z: body.position.z + dirZ * stepDist,
  };

  // Enforce full oriented multi-circle wall & furniture clearance on flat floors so neither
  // torso nor elongated pet head/nose/halo can ever clip into walls, doorway jambs, or drawers!
  let nextPos = rawNextPos;
  let nextYaw = body.yaw;

  if (!isStairStep && !body.onStairs && grid) {
    const bodyStepPos = grid.resolveWorldMovement(
      body.floor,
      body.position,
      rawNextPos,
      env.bodyRadius
    );
    let candidateYaw = body.yaw;
    if (distXZ > 0.015) {
      const moveDx = bodyStepPos.x - body.position.x;
      const moveDz = bodyStepPos.z - body.position.z;
      const movedDist = Math.hypot(moveDx, moveDz);
      const targetYaw =
        movedDist > Math.max(0.006, stepDist * 0.45)
          ? Math.atan2(moveDx, moveDz)
          : Math.atan2(dx, dz);
      candidateYaw = dampAngle(body.yaw, targetYaw, 9, dt);
    }
    const oriented = grid.resolveOrientedMovement(
      body.floor,
      body.position,
      bodyStepPos,
      candidateYaw,
      body.yaw,
      env
    );
    nextPos = oriented.pos;
    nextYaw = oriented.yaw;
  } else if (distXZ > 0.015) {
    const targetYaw = Math.atan2(dx, dz);
    nextYaw = dampAngle(body.yaw, targetYaw, isStairStep ? 14 : 9, dt);
  }

  return {
    nextPos,
    nextYaw,
    speed: nextSpeed,
    arrived: false,
  };
}
