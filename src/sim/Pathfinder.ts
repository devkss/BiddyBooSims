import {
  STAIRCASE,
  TILE_SIZE,
  tileToWorld,
  type FloorIndex,
  type TileCoord,
  type Vec3,
} from '../config/houseLayout';
import type { NavGrid } from './NavGrid';

export interface PathWaypoint {
  pos: Vec3;
  floor: FloorIndex;
  tile: TileCoord;
  isStairStep: boolean;
  stairDirection?: 'up' | 'down';
}

interface AStarNode {
  floor: FloorIndex;
  x: number;
  z: number;
  g: number;
  f: number;
  key: string;
  parent?: AStarNode;
}

const SQRT2 = Math.SQRT2;
const STAIR_TRAVEL_COST = 9.5;

const DIRS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [-1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, -1, SQRT2],
];

function nodeKey(floor: FloorIndex, x: number, z: number): string {
  return `${floor}:${x}:${z}`;
}

function sameTile(a: TileCoord, b: TileCoord): boolean {
  return a.floor === b.floor && a.x === b.x && a.z === b.z;
}

function heuristic(a: TileCoord, b: TileCoord): number {
  if (a.floor === b.floor) {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
  const entry = a.floor === 0 ? STAIRCASE.bottomLanding : STAIRCASE.topLanding;
  const exit = a.floor === 0 ? STAIRCASE.topLanding : STAIRCASE.bottomLanding;
  return (
    Math.hypot(a.x - entry.x, a.z - entry.z) +
    STAIR_TRAVEL_COST +
    Math.hypot(exit.x - b.x, exit.z - b.z)
  );
}

/**
 * Finds a raw multi-floor tile path via A* across floor 0, floor 1, and the
 * working staircase portal. Returns `null` if no route exists.
 */
export function findTilePath(
  grid: NavGrid,
  start: TileCoord,
  goal: TileCoord
): TileCoord[] | null {
  if (!grid.isWalkable(goal.floor, goal.x, goal.z)) {
    return null;
  }
  if (sameTile(start, goal)) {
    return [start];
  }

  const open: AStarNode[] = [];
  const bestG = new Map<string, number>();
  const closed = new Set<string>();

  const startKey = nodeKey(start.floor, start.x, start.z);
  const startNode: AStarNode = {
    floor: start.floor,
    x: start.x,
    z: start.z,
    g: 0,
    f: heuristic(start, goal),
    key: startKey,
  };
  open.push(startNode);
  bestG.set(startKey, 0);

  while (open.length > 0) {
    // Pop lowest-f node (grid is 24x14x2 = 672 nodes max -> linear pop is <0.2ms)
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const current = open[bestIdx];
    open[bestIdx] = open[open.length - 1];
    open.pop();

    if (closed.has(current.key)) continue;
    closed.add(current.key);

    if (current.floor === goal.floor && current.x === goal.x && current.z === goal.z) {
      const path: TileCoord[] = [];
      let cursor: AStarNode | undefined = current;
      while (cursor) {
        path.push({ floor: cursor.floor, x: cursor.x, z: cursor.z });
        cursor = cursor.parent;
      }
      path.reverse();
      return path;
    }

    // 1. Same-floor 8-directional neighbors
    for (const [dx, dz, stepCost] of DIRS) {
      const nx = current.x + dx;
      const nz = current.z + dz;
      if (!grid.canStep(current.floor, current.x, current.z, nx, nz)) continue;

      const nKey = nodeKey(current.floor, nx, nz);
      if (closed.has(nKey)) continue;

      const penalty = grid.getProximityPenalty(current.floor, nx, nz);
      const tentativeG = current.g + stepCost + penalty;
      const prevG = bestG.get(nKey);
      if (prevG === undefined || tentativeG < prevG) {
        bestG.set(nKey, tentativeG);
        open.push({
          floor: current.floor,
          x: nx,
          z: nz,
          g: tentativeG,
          f: tentativeG + heuristic({ floor: current.floor, x: nx, z: nz }, goal),
          key: nKey,
          parent: current,
        });
      }
    }

    // 2. Staircase portal transition (bottomLanding <-> topLanding)
    let portalTarget: TileCoord | null = null;
    if (sameTile(current, STAIRCASE.bottomLanding)) {
      portalTarget = STAIRCASE.topLanding;
    } else if (sameTile(current, STAIRCASE.topLanding)) {
      portalTarget = STAIRCASE.bottomLanding;
    }

    if (
      portalTarget &&
      grid.isWalkable(portalTarget.floor, portalTarget.x, portalTarget.z)
    ) {
      const pKey = nodeKey(portalTarget.floor, portalTarget.x, portalTarget.z);
      if (!closed.has(pKey)) {
        const tentativeG = current.g + STAIR_TRAVEL_COST;
        const prevG = bestG.get(pKey);
        if (prevG === undefined || tentativeG < prevG) {
          bestG.set(pKey, tentativeG);
          open.push({
            floor: portalTarget.floor,
            x: portalTarget.x,
            z: portalTarget.z,
            g: tentativeG,
            f: tentativeG + heuristic(portalTarget, goal),
            key: pKey,
            parent: current,
          });
        }
      }
    }
  }

  return null;
}

/**
 * Conservative tile line-of-sight check between two same-floor tiles.
 * Samples points along the straight segment and checks a safety margin
 * so characters never clip furniture corners when string-pulling.
 */
function hasClearLineOfSight(grid: NavGrid, a: TileCoord, b: TileCoord): boolean {
  if (a.floor !== b.floor) return false;
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(6, Math.ceil(dist * 8));
  const margin = 0.4; // generous safety envelope (~20cm) so long pet heads never clip corners

  let prevX = a.x;
  let prevZ = a.z;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const fx = a.x + 0.5 + (b.x - a.x) * t;
    const fz = a.z + 0.5 + (b.z - a.z) * t;
    const cx = Math.floor(fx);
    const cz = Math.floor(fz);

    if (!grid.isWalkable(a.floor, cx, cz)) return false;

    // Continuous 2D wall-segment & exposed-corner check (> max 0.16m agent clearance,
    // < 0.18m doorway-tile centerline clearance so 1.0m doorways remain smoothly passable!)
    if (!grid.isWorldPointClear(a.floor, fx * TILE_SIZE, fz * TILE_SIZE, 0.165)) {
      return false;
    }

    // Check transitions across tile boundaries for wall edges & corner cuts
    if (cx !== prevX || cz !== prevZ) {
      if (Math.abs(cx - prevX) <= 1 && Math.abs(cz - prevZ) <= 1) {
        if (!grid.canStep(a.floor, prevX, prevZ, cx, cz)) return false;
      }
      prevX = cx;
      prevZ = cz;
    }

    // Check 8-point envelope around segment center (cardinals + diagonals)
    const diag = margin * 0.72;
    const offsets = [
      [margin, 0],
      [-margin, 0],
      [0, margin],
      [0, -margin],
      [diag, diag],
      [-diag, diag],
      [diag, -diag],
      [-diag, -diag],
    ];
    for (const [ox, oz] of offsets) {
      const ex = Math.floor(fx + ox);
      const ez = Math.floor(fz + oz);
      if (!grid.isWalkable(a.floor, ex, ez)) return false;
      if (ex !== cx && grid.isBlockedByWallEdge(a.floor, cx, cz, ex, cz)) return false;
      if (ez !== cz && grid.isBlockedByWallEdge(a.floor, cx, cz, cx, ez)) return false;
    }
  }
  return true;
}

/**
 * Smooths a same-floor tile run via greedy line-of-sight string-pulling.
 */
function smoothSameFloorRun(grid: NavGrid, run: TileCoord[]): TileCoord[] {
  if (run.length <= 2) return run;
  const smoothed: TileCoord[] = [run[0]];
  let anchor = 0;

  while (anchor < run.length - 1) {
    let farthest = anchor + 1;
    for (let test = run.length - 1; test > anchor + 1; test--) {
      if (hasClearLineOfSight(grid, run[anchor], run[test])) {
        farthest = test;
        break;
      }
    }
    smoothed.push(run[farthest]);
    anchor = farthest;
  }

  return smoothed;
}

/**
 * Computes a complete smooth 3D waypoint path across floors, injecting exact
 * staircase riser waypoints whenever the route changes floors.
 */
export function findSmoothPath(
  grid: NavGrid,
  start: TileCoord,
  goal: TileCoord
): PathWaypoint[] | null {
  const raw = findTilePath(grid, start, goal);
  if (!raw) return null;

  const result: PathWaypoint[] = [];

  // Split raw tiles into contiguous same-floor runs separated by stair jumps
  let runStart = 0;
  while (runStart < raw.length) {
    let runEnd = runStart;
    while (runEnd + 1 < raw.length && raw[runEnd + 1].floor === raw[runStart].floor) {
      runEnd++;
    }

    const segment = raw.slice(runStart, runEnd + 1);
    const smoothed = smoothSameFloorRun(grid, segment);
    const startIdx = runStart > 0 && smoothed.length > 1 ? 1 : 0;
    for (let s = startIdx; s < smoothed.length; s++) {
      const tile = smoothed[s];
      // Align both bottom-stair and top-stair approaches directly onto the exact wall-clear stair entry points!
      const isStairPortalApproach =
        runEnd + 1 < raw.length && s === smoothed.length - 1;
      const isBottomStairApproach =
        isStairPortalApproach && sameTile(tile, STAIRCASE.bottomLanding);
      const isTopStairApproach =
        isStairPortalApproach && sameTile(tile, STAIRCASE.topLanding);
      const stairPos = isBottomStairApproach
        ? { ...STAIRCASE.climbWaypoints[0] }
        : isTopStairApproach
          ? { ...STAIRCASE.climbWaypoints[STAIRCASE.climbWaypoints.length - 1] }
          : tileToWorld(tile.x, tile.z, tile.floor);
      result.push({
        pos: stairPos,
        floor: tile.floor,
        tile,
        isStairStep: false,
      });
    }

    // Check if the next tile crosses floors via the staircase portal
    if (runEnd + 1 < raw.length) {
      const fromTile = raw[runEnd];
      const toTile = raw[runEnd + 1];
      const goingUp = fromTile.floor === 0 && toTile.floor === 1;
      const climbPts = goingUp
        ? STAIRCASE.climbWaypoints
        : [...STAIRCASE.climbWaypoints].reverse();

      // Include the arrival landing point as the final `isStairStep: true` waypoint
      // so the agent steps completely off the stair footprint onto clear flat floor
      // BEFORE flat-floor collision clamping engages (prevents bottom-of-stair freeze!).
      for (let i = 1; i < climbPts.length; i++) {
        const pt = climbPts[i];
        const isArrivalLanding = i === climbPts.length - 1;
        const midFloor: FloorIndex = isArrivalLanding
          ? toTile.floor
          : pt.y >= 1.5
            ? 1
            : 0;
        result.push({
          pos: { ...pt },
          floor: midFloor,
          tile: goingUp ? STAIRCASE.topLanding : STAIRCASE.bottomLanding,
          isStairStep: true,
          stairDirection: goingUp ? 'up' : 'down',
        });
      }
    }

    runStart = runEnd + 1;
  }

  return result;
}

/**
 * Verifies whether the current active leg and all remaining non-stair tiles in
 * an active path are still walkable & obstacle-free (used after furniture moves
 * in Build/Move Mode to trigger instant live re-routing).
 */
export function isPathStillValid(
  grid: NavGrid,
  waypoints: readonly PathWaypoint[],
  currentIndex: number,
  currentTile?: TileCoord
): boolean {
  if (currentIndex >= waypoints.length) return true;

  // Check active leg from agent's current tile to next waypoint!
  const firstWp = waypoints[currentIndex];
  if (
    currentTile &&
    !firstWp.isStairStep &&
    currentTile.floor === firstWp.floor &&
    !hasClearLineOfSight(grid, currentTile, firstWp.tile)
  ) {
    return false;
  }

  for (let i = currentIndex; i < waypoints.length; i++) {
    const wp = waypoints[i];
    if (wp.isStairStep) continue;
    if (!grid.isWalkable(wp.tile.floor, wp.tile.x, wp.tile.z)) {
      return false;
    }
    if (i > currentIndex && !waypoints[i - 1].isStairStep) {
      const prev = waypoints[i - 1];
      if (prev.floor === wp.floor && !hasClearLineOfSight(grid, prev.tile, wp.tile)) {
        return false;
      }
    }
  }
  return true;
}
