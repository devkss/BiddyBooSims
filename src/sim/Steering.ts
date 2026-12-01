import type { Vec3 } from '../config/houseLayout';
import type { NavGrid } from './NavGrid';

export interface SteeringBody {
  id: string;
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
  grid?: NavGrid
): { nextPos: Vec3; nextYaw: number; speed: number; arrived: boolean } {
  const dx = target.x - body.position.x;
  const dy = target.y - body.position.y;
  const dz = target.z - body.position.z;
  const distXZ = Math.hypot(dx, dz);
  const dist3D = Math.hypot(dx, dy, dz);

  const arrivalThreshold = isFinalWaypoint ? 0.06 : isStairStep ? 0.09 : 0.14;
  if (dist3D <= arrivalThreshold) {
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

  let dirX = dx / (dist3D || 1);
  let dirY = dy / (dist3D || 1);
  let dirZ = dz / (dist3D || 1);

  // Agent-to-agent separation on flat floors (disabled on narrow stairs & ignores elevated sofa/bed seats)
  if (!isStairStep && !body.onStairs) {
    let sepX = 0;
    let sepZ = 0;
    for (const peer of peers) {
      if (peer.id === body.id || peer.floor !== body.floor || peer.onStairs) continue;
      if (Math.abs(peer.position.y - body.position.y) > 0.3) continue;
      const ox = body.position.x - peer.position.x;
      const oz = body.position.z - peer.position.z;
      const d = Math.hypot(ox, oz);
      const minSep = body.radius + peer.radius + 0.18;
      if (d > 0.001 && d < minSep) {
        const proximity = (minSep - d) / minSep;
        // Stronger push when bodies are nearly touching so walking characters arc around sitting/idle peers!
        const strength = d < body.radius + peer.radius + 0.06 ? 1.15 : 0.65;
        const push = proximity * strength;
        sepX += (ox / d) * push;
        sepZ += (oz / d) * push;
      }
    }
    const combX = dirX + sepX;
    const combZ = dirZ + sepZ;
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

  // Enforce physical wall & furniture clearance on flat floors so agent separation
  // or corner rounding never shoves a body/head into a wall or solid table,
  // while keeping 1-tile doorways & landings (0.5m wide) smoothly passable!
  const nextPos =
    !isStairStep && !body.onStairs && grid
      ? grid.resolveWorldMovement(
          body.floor,
          body.position,
          rawNextPos,
          Math.min(0.16, Math.max(0.13, body.radius * 0.72))
        )
      : rawNextPos;

  let nextYaw = body.yaw;
  if (distXZ > 0.015) {
    const moveDx = nextPos.x - body.position.x;
    const moveDz = nextPos.z - body.position.z;
    const targetYaw =
      Math.hypot(moveDx, moveDz) > 0.002 ? Math.atan2(moveDx, moveDz) : Math.atan2(dx, dz);
    nextYaw = dampAngle(body.yaw, targetYaw, isStairStep ? 14 : 10, dt);
  }

  return {
    nextPos,
    nextYaw,
    speed: nextSpeed,
    arrived: false,
  };
}
