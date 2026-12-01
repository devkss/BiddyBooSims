import { FLOOR_HEIGHT, tileToWorld, type TileCoord } from '../config/houseLayout';
import type { NavGrid } from './NavGrid';
import type { ResolvedInteractionSlot } from './WorldRegistry';

/** Minimal read-only view of an agent needed for spatial & slot occupancy checks. */
export interface OccupancyAgentView {
  readonly id: string;
  readonly displayName: string;
  readonly floor: 0 | 1;
  readonly radius: number;
  readonly position: { x: number; y: number; z: number };
  readonly onStairs: boolean;
  readonly path: readonly unknown[];
  getCurrentTile(): TileCoord;
  getGoalTile(): TileCoord | null;
  getActiveSlot(): ResolvedInteractionSlot | null;
  getPendingSlot(): ResolvedInteractionSlot | null;
}

const SLOT_CONFLICT_XZ = 0.56;
const SLOT_CONFLICT_Y = 0.6;
const FLOOR_ANCHOR_CONFLICT_XZ = 0.48;
const FLOOR_ANCHOR_CONFLICT_Y = 0.45;

function slotsConflict(a: ResolvedInteractionSlot, b: ResolvedInteractionSlot): boolean {
  if (a.objectId === b.objectId && a.slotId === b.slotId) {
    return true;
  }
  if (a.approachTile.floor !== b.approachTile.floor) {
    return false;
  }
  const dx = a.anchorPos.x - b.anchorPos.x;
  const dz = a.anchorPos.z - b.anchorPos.z;
  const dy = Math.abs(a.anchorPos.y - b.anchorPos.y);
  return Math.hypot(dx, dz) < SLOT_CONFLICT_XZ && dy < SLOT_CONFLICT_Y;
}

/**
 * Returns the peer currently occupying or claiming `slot` (either by exact slot ID,
 * overlapping 3D anchor space on the same object/floor, or idling right on a floor-level anchor).
 * Returns `null` when the spot is completely free!
 */
export function getSlotOccupant<T extends OccupancyAgentView>(
  slot: ResolvedInteractionSlot,
  peers: readonly T[],
  selfId?: string,
  includePending = true
): T | null {
  for (const peer of peers) {
    if (peer.id === selfId) continue;

    const active = peer.getActiveSlot();
    if (active && slotsConflict(slot, active)) {
      return peer;
    }

    if (includePending) {
      const pending = peer.getPendingSlot();
      if (pending && slotsConflict(slot, pending)) {
        return peer;
      }
    }

    // Prevent snapping into a floor-level slot (bowls, blanket, coffee table stand) on top of an idling peer
    if (!active && !peer.onStairs && peer.path.length === 0 && peer.floor === slot.approachTile.floor) {
      const distXZ = Math.hypot(
        peer.position.x - slot.anchorPos.x,
        peer.position.z - slot.anchorPos.z
      );
      const distY = Math.abs(peer.position.y - slot.anchorPos.y);
      if (distXZ < FLOOR_ANCHOR_CONFLICT_XZ && distY < FLOOR_ANCHOR_CONFLICT_Y) {
        return peer;
      }
    }
  }
  return null;
}

/**
 * Returns true if `tile` is already occupied by a stationary peer on the floor,
 * targeted as another walking peer's final goal tile, or right on top of a floor-level active slot.
 */
export function isTileOccupiedByPeer(
  tile: TileCoord,
  peers: readonly OccupancyAgentView[],
  selfId?: string,
  minTileDist = 1.05
): boolean {
  const tileCenter = tileToWorld(tile.x, tile.z, tile.floor);
  for (const peer of peers) {
    if (peer.id === selfId || peer.onStairs) continue;

    // 1. Another walking agent already claimed this exact floor tile as their stop destination
    const goal = peer.getGoalTile();
    if (goal && goal.floor === tile.floor && goal.x === tile.x && goal.z === tile.z) {
      return true;
    }

    if (peer.floor !== tile.floor) continue;

    const active = peer.getActiveSlot();
    if (active) {
      // Only block floor tiles if the seated/eating/napping peer is actually near floor height
      const heightAboveFloor = active.anchorPos.y - tile.floor * FLOOR_HEIGHT;
      if (heightAboveFloor < 0.25) {
        const distXZ = Math.hypot(
          peer.position.x - tileCenter.x,
          peer.position.z - tileCenter.z
        );
        if (distXZ < FLOOR_ANCHOR_CONFLICT_XZ) {
          return true;
        }
      }
      continue;
    }

    // 2. Stationary idle/talking peer on the floor
    if (peer.path.length === 0) {
      const pt = peer.getCurrentTile();
      if (Math.hypot(pt.x - tile.x, pt.z - tile.z) < minTileDist) {
        return true;
      }
      const distXZ = Math.hypot(
        peer.position.x - tileCenter.x,
        peer.position.z - tileCenter.z
      );
      if (distXZ < peer.radius + 0.28) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Finds the nearest walkable tile to `origin` that isn't occupied by another character.
 * Falls back to `grid.findNearestWalkable` only if every surrounding tile is taken.
 */
export function findNearestUnoccupiedWalkableTile(
  grid: NavGrid,
  origin: TileCoord,
  peers: readonly OccupancyAgentView[],
  selfId?: string,
  maxRadius = 4
): TileCoord | null {
  let best: TileCoord | null = null;
  let bestScore = Infinity;

  for (let r = 0; r <= maxRadius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = origin.x + dx;
        const nz = origin.z + dz;
        if (!grid.isWalkable(origin.floor, nx, nz)) continue;
        const candidate: TileCoord = { floor: origin.floor, x: nx, z: nz };
        if (isTileOccupiedByPeer(candidate, peers, selfId, 0.95)) continue;

        const score = Math.hypot(dx, dz) + grid.getProximityPenalty(origin.floor, nx, nz) * 0.15;
        if (score < bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
    }
    if (best) return best;
  }

  return grid.findNearestWalkable(origin, maxRadius);
}

/**
 * Finds the nearest genuine open-floor idle tile (not hugging any wall or furniture)
 * that is also unoccupied by peers.
 */
export function findNearestUnoccupiedOpenIdleTile(
  grid: NavGrid,
  origin: TileCoord,
  peers: readonly OccupancyAgentView[],
  selfId?: string,
  maxRadius = 6
): TileCoord | null {
  let best: TileCoord | null = null;
  let bestDist = Infinity;

  for (let r = 0; r <= maxRadius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = origin.x + dx;
        const nz = origin.z + dz;
        if (!grid.isOpenIdleTile(origin.floor, nx, nz)) continue;
        const candidate: TileCoord = { floor: origin.floor, x: nx, z: nz };
        if (isTileOccupiedByPeer(candidate, peers, selfId, 1.05)) continue;

        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          best = candidate;
        }
      }
    }
    if (best) return best;
  }

  return null;
}
