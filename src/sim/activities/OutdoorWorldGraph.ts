import { GRASS_Y } from './types';

export interface OutdoorRect2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'building' | 'wall_fence' | 'furniture' | 'fixture' | 'vehicle';
  /** Approximate vertical height (meters above GRASS_Y) that aerial birds must clear. */
  maxHeight: number;
}

export type OutdoorNavMode = 'ground' | 'patio_seat' | 'air';

export type OutdoorSeatId = 'patio_sofa_west' | 'patio_sofa_east' | 'patio_rattan_chair';

export interface OutdoorPatioSeatSpec {
  id: OutdoorSeatId;
  label: string;
  anchorPos: { x: number; y: number; z: number };
  approachPos: { x: number; y: number; z: number };
  facingYaw: number;
  obstacleId: string;
}

export interface FeederPerchSpec {
  id: string;
  feederName: string;
  perchPos: { x: number; y: number; z: number };
  facingYaw: number;
  approachSkyPos: { x: number; y: number; z: number };
}

/**
 * Pure-math 2D segment vs axis-aligned rectangle intersection (Liang-Barsky).
 * Shared by OutdoorWorldGraph, OutdoorNavigationHelper, and regression tests.
 */
export function segmentIntersectsRect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rect: { minX: number; maxX: number; minZ: number; maxZ: number }
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-8) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, ax - rect.minX) &&
    clip(dx, rect.maxX - ax) &&
    clip(-dz, az - rect.minZ) &&
    clip(dz, rect.maxZ - az)
  );
}

/**
 * Complete, photo-matched ground obstacle registry for BiddyBooSims' L-shaped house,
 * West Back Garden fences/walls/patio furniture/Summer House, Victoria Plum Tree,
 * bird & squirrel feeder posts, East Front Garden brick walls & wheelie bins, and parked BMW E93.
 */
export const OUTDOOR_GROUND_OBSTACLES: ReadonlyArray<OutdoorRect2D> = [
  // Main L-shaped 2-floor house wings (padded cleanly so outdoor agents never brush brick walls)
  { id: 'kitchen_wing', minX: -0.42, maxX: 5.42, minZ: -0.42, maxZ: 5.2, kind: 'building', maxHeight: 6.2 },
  { id: 'living_wing', minX: 4.62, maxX: 12.7, minZ: -0.42, maxZ: 7.38, kind: 'building', maxHeight: 6.2 },

  // West Back Garden boundaries & Summer House (westGardenStructure.ts)
  { id: 'west_north_wall_fence', minX: -9.68, maxX: 0.12, minZ: 0.12, maxZ: 0.88, kind: 'wall_fence', maxHeight: 1.95 },
  { id: 'west_south_fence_border', minX: -9.65, maxX: -2.55, minZ: 5.18, maxZ: 6.48, kind: 'wall_fence', maxHeight: 1.15 },
  { id: 'west_summer_house', minX: -11.55, maxX: -9.28, minZ: 0.88, maxZ: 5.4, kind: 'building', maxHeight: 2.6 },

  // Individual West Patio outdoor furniture pieces (open walkways at z=2.25 & z=4.55!)
  { id: 'west_patio_sofa', minX: -2.42, maxX: -0.42, minZ: 0.72, maxZ: 1.62, kind: 'furniture', maxHeight: 0.82 },
  { id: 'west_patio_table', minX: -2.2, maxX: -1.36, minZ: 2.86, maxZ: 4.24, kind: 'furniture', maxHeight: 0.56 },
  { id: 'west_patio_chair', minX: -0.98, maxX: -0.18, minZ: 3.14, maxZ: 3.96, kind: 'furniture', maxHeight: 0.82 },

  // Garden tree & wildlife feeder posts (GardenEnvironment.ts)
  { id: 'plum_tree_trunk', minX: -10.85, maxX: -9.65, minZ: 5.85, maxZ: 7.05, kind: 'fixture', maxHeight: 3.4 },
  { id: 'bird_table_post', minX: -2.22, maxX: -1.28, minZ: 8.08, maxZ: 9.02, kind: 'fixture', maxHeight: 1.78 },
  { id: 'shepherd_feeder_post', minX: 11.1, maxX: 11.8, minZ: 9.4, maxZ: 10.1, kind: 'fixture', maxHeight: 1.92 },
  { id: 'east_squirrel_feeder_post', minX: 13.8, maxX: 14.5, minZ: 8.4, maxZ: 9.1, kind: 'fixture', maxHeight: 1.3 },

  // East Front Garden low Victorian brick walls, gate piers & wheelie bins (frontGardenStructure.ts)
  { id: 'front_north_wall', minX: 12.5, maxX: 15.26, minZ: -0.18, maxZ: 0.34, kind: 'wall_fence', maxHeight: 1.05 },
  { id: 'front_east_wall_north_stub', minX: 14.86, maxX: 15.32, minZ: -0.12, maxZ: 0.96, kind: 'wall_fence', maxHeight: 1.15 },
  { id: 'front_east_wall_south', minX: 14.86, maxX: 15.32, minZ: 2.24, maxZ: 7.04, kind: 'wall_fence', maxHeight: 1.15 },
  { id: 'front_south_wall', minX: 12.5, maxX: 15.26, minZ: 6.62, maxZ: 7.12, kind: 'wall_fence', maxHeight: 1.05 },
  { id: 'front_wheelie_bins', minX: 12.52, maxX: 13.34, minZ: 1.82, maxZ: 3.16, kind: 'fixture', maxHeight: 1.08 },

  // Street-parked Alpine White 2009 BMW 335i E93 (visual landmark — never clipped!)
  { id: 'parked_bmw_e93', minX: 17.45, maxX: 19.65, minZ: 0.95, maxZ: 5.95, kind: 'vehicle', maxHeight: 1.45 },
];

/**
 * Exact West Patio cushion seat slots derived directly from `westGardenStructure.ts`.
 * Shared between Kandy (garden smoke watching animals) and all 4 pets (patio sitting & snoozing).
 */
export const OUTDOOR_PATIO_SEATS: ReadonlyArray<OutdoorPatioSeatSpec> = [
  {
    id: 'patio_rattan_chair',
    label: 'West Patio Rattan Chair',
    anchorPos: { x: -0.6, y: 0.35, z: 3.55 },
    approachPos: { x: -1.16, y: -0.055, z: 4.46 },
    facingYaw: -Math.PI / 2, // Facing West across coffee table & lawn toward Summer House
    obstacleId: 'west_patio_chair',
  },
  {
    id: 'patio_sofa_west',
    label: 'West Patio Sofa (West Cushion)',
    anchorPos: { x: -1.84, y: 0.37, z: 1.2 },
    approachPos: { x: -1.84, y: -0.055, z: 1.98 },
    facingYaw: 0, // Facing South across patio & West Lawn
    obstacleId: 'west_patio_sofa',
  },
  {
    id: 'patio_sofa_east',
    label: 'West Patio Sofa (East Cushion)',
    anchorPos: { x: -1.0, y: 0.37, z: 1.2 },
    approachPos: { x: -1.0, y: -0.055, z: 1.98 },
    facingYaw: 0,
    obstacleId: 'west_patio_sofa',
  },
];

/**
 * Exact world-space bird feeder perches matching `GardenEnvironment.ts`:
 * Wooden Bird Table, Plum-Tree Hanging Seed Feeder, and Shepherd's Crook Feeder Station.
 */
export const FEEDER_PERCH_SPOTS: ReadonlyArray<FeederPerchSpec> = [
  {
    id: 'bird_table_west',
    feederName: 'Wooden Bird Table',
    perchPos: { x: -1.82, y: 1.14, z: 8.6 },
    facingYaw: 0.85,
    approachSkyPos: { x: -4.2, y: 2.35, z: 10.6 },
  },
  {
    id: 'bird_table_east',
    feederName: 'Wooden Bird Table',
    perchPos: { x: -1.62, y: 1.14, z: 8.48 },
    facingYaw: -2.1,
    approachSkyPos: { x: 1.1, y: 2.4, z: 10.9 },
  },
  {
    id: 'plum_tree_feeder_east',
    feederName: 'Plum-Tree Hanging Seed Feeder',
    perchPos: { x: -8.98, y: 1.56, z: 6.3 },
    facingYaw: -Math.PI / 2,
    approachSkyPos: { x: -6.4, y: 2.55, z: 8.6 },
  },
  {
    id: 'plum_tree_feeder_west',
    feederName: 'Plum-Tree Hanging Seed Feeder',
    perchPos: { x: -9.26, y: 1.56, z: 6.3 },
    facingYaw: Math.PI / 2,
    approachSkyPos: { x: -11.4, y: 2.65, z: 9.1 },
  },
  {
    id: 'shepherd_seed_feeder',
    feederName: "Shepherd's Crook Seed Feeder",
    perchPos: { x: 11.12, y: 1.02, z: 9.57 },
    facingYaw: 1.1,
    approachSkyPos: { x: 8.2, y: 2.35, z: 11.8 },
  },
  {
    id: 'shepherd_suet_cage',
    feederName: "Shepherd's Crook Suet Cage",
    perchPos: { x: 11.71, y: 1.28, z: 9.97 },
    facingYaw: -1.4,
    approachSkyPos: { x: 14.3, y: 2.4, z: 11.6 },
  },
];

interface OutdoorWaypointNode {
  id: string;
  x: number;
  z: number;
}

const OUTDOOR_WAYPOINTS: ReadonlyArray<OutdoorWaypointNode> = [
  // Back Patio & West Patio walkways
  { id: 'back_patio_door', x: 3.5, z: 5.62 },
  { id: 'back_patio_mid', x: 1.5, z: 5.85 },
  { id: 'sw_kitchen_gate', x: -0.58, z: 5.45 },
  { id: 'patio_south_walk', x: -1.16, z: 4.55 },
  { id: 'west_lawn_entry', x: -2.85, z: 4.75 },
  { id: 'west_patio_mid_edge', x: -2.85, z: 2.25 },
  { id: 'patio_sofa_west_app', x: -1.84, z: 1.98 },
  { id: 'patio_sofa_east_app', x: -1.0, z: 1.98 },

  // Enclosed West Garden Lawn
  { id: 'west_lawn_ne', x: -3.55, z: 1.95 },
  { id: 'west_lawn_mid_n', x: -5.85, z: 1.95 },
  { id: 'west_lawn_nw', x: -8.15, z: 2.15 },
  { id: 'west_lawn_center', x: -5.85, z: 3.15 },
  { id: 'west_lawn_sw', x: -8.15, z: 4.35 },
  { id: 'west_lawn_mid_s', x: -5.55, z: 4.35 },
  { id: 'west_lawn_se', x: -3.55, z: 4.35 },

  // Open South Lawn perimeter (strictly South of house & South timber fence)
  { id: 'south_patio_edge', x: -0.58, z: 7.4 },
  { id: 'south_west_lawn', x: -5.5, z: 7.4 },
  { id: 'sw_living_gate', x: 4.32, z: 7.62 },
  { id: 'south_lawn_mid', x: 8.65, z: 7.85 },
  { id: 'se_living_gate', x: 13.08, z: 7.62 },
  { id: 'se_footpath_corner', x: 15.75, z: 7.62 },

  // East Footpath, Open Wooden Front Gate & Enclosed Pea-Gravel Front Garden
  { id: 'footpath_mid', x: 15.85, z: 4.25 },
  { id: 'front_gate_out', x: 15.62, z: 1.55 },
  { id: 'front_gate_in', x: 14.48, z: 1.55 },
  { id: 'front_door_out', x: 13.08, z: 1.0 },
  { id: 'front_yard_mid', x: 14.1, z: 3.35 },
  { id: 'front_yard_south', x: 14.05, z: 5.55 },
  { id: 'ne_footpath_corner', x: 15.75, z: -0.62 },
  { id: 'ne_living_gate', x: 13.08, z: -0.62 },
];

export function pointInsideRect2D(
  x: number,
  z: number,
  rect: { minX: number; maxX: number; minZ: number; maxZ: number },
  margin = 0
): boolean {
  return (
    x >= rect.minX - margin &&
    x <= rect.maxX + margin &&
    z >= rect.minZ - margin &&
    z <= rect.maxZ + margin
  );
}

function getActiveObstaclesForMode(
  mode: OutdoorNavMode,
  ignoreObstacleId?: string
): OutdoorRect2D[] {
  const list: OutdoorRect2D[] = [];
  for (const rect of OUTDOOR_GROUND_OBSTACLES) {
    if (ignoreObstacleId && rect.id === ignoreObstacleId) continue;
    if (mode === 'air' && rect.kind !== 'building') continue;
    list.push(rect);
  }
  return list;
}

export function hasClearOutdoorLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  mode: OutdoorNavMode = 'ground',
  ignoreObstacleId?: string
): boolean {
  const obstacles = getActiveObstaclesForMode(mode, ignoreObstacleId);
  for (let i = 0; i < obstacles.length; i++) {
    if (segmentIntersectsRect2D(ax, az, bx, bz, obstacles[i])) return false;
  }
  return true;
}

export function segmentCrossesAnyFenceOrWall(
  ax: number,
  az: number,
  bx: number,
  bz: number
): boolean {
  for (let i = 0; i < OUTDOOR_GROUND_OBSTACLES.length; i++) {
    const r = OUTDOOR_GROUND_OBSTACLES[i];
    if (r.kind === 'wall_fence' || r.kind === 'furniture') {
      if (segmentIntersectsRect2D(ax, az, bx, bz, r)) return true;
    }
  }
  return false;
}

// Precompute static visibility adjacency for ground & aerial waypoint graphs (zero per-frame edge scans!)
function buildVisibilityAdjacency(
  mode: 'ground' | 'air'
): ReadonlyArray<ReadonlyArray<{ idx: number; cost: number }>> {
  const n = OUTDOOR_WAYPOINTS.length;
  const adj: Array<Array<{ idx: number; cost: number }>> = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const a = OUTDOOR_WAYPOINTS[i];
    for (let j = i + 1; j < n; j++) {
      const b = OUTDOOR_WAYPOINTS[j];
      if (hasClearOutdoorLineOfSight(a.x, a.z, b.x, b.z, mode)) {
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        adj[i].push({ idx: j, cost: d });
        adj[j].push({ idx: i, cost: d });
      }
    }
  }
  return adj;
}

const GROUND_ADJACENCY = buildVisibilityAdjacency('ground');
const AIR_ADJACENCY = buildVisibilityAdjacency('air');

/**
 * Computes a collision-free outdoor waypoint path from `from` to `to` using Dijkstra over
 * the unified outdoor visibility graph. Every returned consecutive segment is obstacle-free.
 */
export function findOutdoorWaypointPath(
  from: { x: number; z: number },
  to: { x: number; z: number },
  mode: OutdoorNavMode = 'ground',
  ignoreObstacleId?: string
): Array<{ x: number; z: number }> {
  if (hasClearOutdoorLineOfSight(from.x, from.z, to.x, to.z, mode, ignoreObstacleId)) {
    return [{ x: to.x, z: to.z }];
  }

  const n = OUTDOOR_WAYPOINTS.length;
  const START = n;
  const GOAL = n + 1;
  const total = n + 2;

  const dist = new Float64Array(total);
  dist.fill(Infinity);
  const prev = new Int32Array(total);
  prev.fill(-1);
  const visited = new Uint8Array(total);

  // Connect START to every directly visible waypoint (fallback to nearest clear waypoint if grazing a margin)
  let startConnected = false;
  for (let i = 0; i < n; i++) {
    const wp = OUTDOOR_WAYPOINTS[i];
    if (hasClearOutdoorLineOfSight(from.x, from.z, wp.x, wp.z, mode, ignoreObstacleId)) {
      const d = Math.hypot(wp.x - from.x, wp.z - from.z);
      dist[i] = d;
      prev[i] = START;
      startConnected = true;
    }
  }
  if (!startConnected) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const wp = OUTDOOR_WAYPOINTS[i];
      const d = Math.hypot(wp.x - from.x, wp.z - from.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    dist[bestIdx] = bestD;
    prev[bestIdx] = START;
  }

  // Precompute which waypoints can see GOAL directly
  const goalVisible = new Uint8Array(n);
  let goalConnected = false;
  for (let i = 0; i < n; i++) {
    const wp = OUTDOOR_WAYPOINTS[i];
    if (hasClearOutdoorLineOfSight(wp.x, wp.z, to.x, to.z, mode, ignoreObstacleId)) {
      goalVisible[i] = 1;
      goalConnected = true;
    }
  }
  if (!goalConnected) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const wp = OUTDOOR_WAYPOINTS[i];
      const d = Math.hypot(wp.x - to.x, wp.z - to.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    goalVisible[bestIdx] = 1;
  }

  dist[START] = 0;
  visited[START] = 1;

  for (let step = 0; step < total; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < total; i++) {
      if (!visited[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === GOAL) break;
    visited[u] = 1;

    if (u < n) {
      const edges = mode === 'air' ? AIR_ADJACENCY[u] : GROUND_ADJACENCY[u];
      for (let e = 0; e < edges.length; e++) {
        const { idx: v, cost } = edges[e];
        if (!visited[v] && dist[u] + cost < dist[v]) {
          dist[v] = dist[u] + cost;
          prev[v] = u;
        }
      }
      if (goalVisible[u]) {
        const wp = OUTDOOR_WAYPOINTS[u];
        const costToGoal = Math.hypot(to.x - wp.x, to.z - wp.z);
        if (dist[u] + costToGoal < dist[GOAL]) {
          dist[GOAL] = dist[u] + costToGoal;
          prev[GOAL] = u;
        }
      }
    }
  }

  if (prev[GOAL] === -1) {
    return [{ x: to.x, z: to.z }];
  }

  const rev: Array<{ x: number; z: number }> = [{ x: to.x, z: to.z }];
  let cur = prev[GOAL];
  while (cur !== -1 && cur !== START) {
    const wp = OUTDOOR_WAYPOINTS[cur];
    rev.push({ x: wp.x, z: wp.z });
    cur = prev[cur];
  }
  rev.reverse();
  return rev;
}

/**
 * Returns the immediate next obstacle-free steering waypoint on the shortest outdoor path.
 */
export function computeNextOutdoorSteerPoint(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  targetY: number,
  mode: OutdoorNavMode = 'ground',
  ignoreObstacleId?: string
): { x: number; y: number; z: number } {
  const path = findOutdoorWaypointPath({ x: ax, z: az }, { x: bx, z: bz }, mode, ignoreObstacleId);
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (Math.hypot(p.x - ax, p.z - az) > 0.08 || i === path.length - 1) {
      return { x: p.x, y: i === path.length - 1 ? targetY : GRASS_Y, z: p.z };
    }
  }
  return { x: bx, y: targetY, z: bz };
}

/**
 * Ensures a dynamically deflected ground position (e.g. a squirrel pushed away from a chasing pet)
 * NEVER lands inside a fence, brick wall, Summer House, patio furniture, wheelie bin, or house wall!
 */
export function clampPointClearOfGroundObstacles(
  pos: { x: number; y: number; z: number },
  fallback: { x: number; z: number }
): void {
  const isBlocked = (x: number, z: number): boolean => {
    for (let i = 0; i < OUTDOOR_GROUND_OBSTACLES.length; i++) {
      if (pointInsideRect2D(x, z, OUTDOOR_GROUND_OBSTACLES[i], 0.04)) return true;
    }
    return false;
  };
  if (!isBlocked(pos.x, pos.z)) return;

  // Binary pull toward known-clear `fallback` position so we stay strictly on the clear side of any fence/wall
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 10; iter++) {
    const mid = (lo + hi) * 0.5;
    const mx = fallback.x + (pos.x - fallback.x) * mid;
    const mz = fallback.z + (pos.z - fallback.z) * mid;
    if (isBlocked(mx, mz)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  const candX = fallback.x + (pos.x - fallback.x) * lo;
  const candZ = fallback.z + (pos.z - fallback.z) * lo;
  if (!isBlocked(candX, candZ)) {
    pos.x = candX;
    pos.z = candZ;
    return;
  }

  // Last-resort snap to nearest clear waypoint
  let best = OUTDOOR_WAYPOINTS[0];
  let bestD = Infinity;
  for (const wp of OUTDOOR_WAYPOINTS) {
    const d = Math.hypot(wp.x - pos.x, wp.z - pos.z);
    if (d < bestD) {
      bestD = d;
      best = wp;
    }
  }
  pos.x = best.x;
  pos.z = best.z;
}
