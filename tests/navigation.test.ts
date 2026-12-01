import { describe, expect, it } from 'vitest';
import { STAIRCASE } from '../src/config/houseLayout';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { NavGrid } from '../src/sim/NavGrid';
import { findSmoothPath, findTilePath, isPathStillValid } from '../src/sim/Pathfinder';
import { WorldRegistry } from '../src/sim/WorldRegistry';

describe('2-Floor NavGrid, Multi-Floor A* & Build/Move Mode', () => {
  it('routes smoothly around the Living Room coffee table without cutting corners', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const table = world.get('coffee_table_1')!;
    expect(table).toBeDefined();

    // Walk from West of coffee table (17, 5) to East of coffee table (21, 5)
    const raw = findTilePath(grid, { floor: 0, x: 17, z: 5 }, { floor: 0, x: 21, z: 5 });
    expect(raw).not.toBeNull();
    for (const tile of raw!) {
      expect(grid.isWalkable(tile.floor, tile.x, tile.z)).toBe(true);
      // Never enters coffee table tiles (X: 18..20, Z: 5..6)
      const insideTable =
        tile.x >= table.x &&
        tile.x < table.x + 3 &&
        tile.z >= table.z &&
        tile.z < table.z + 2;
      expect(insideTable).toBe(false);
    }
  });

  it('respects interior wall edges and routes through open doorways/archways', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    // Direct step across solid Kitchen/Living wall at z = 3 must be blocked
    expect(grid.canStep(0, 9, 3, 10, 3)).toBe(false);
    // Open archway at z = 6 must be passable
    expect(grid.canStep(0, 9, 6, 10, 6)).toBe(true);

    // Path from Kitchen (8, 3) to Living Room (11, 3) must detour through archway
    const path = findTilePath(grid, { floor: 0, x: 8, z: 3 }, { floor: 0, x: 11, z: 3 });
    expect(path).not.toBeNull();
    const crossesWallThroughArch = path!.some(
      (t, idx) =>
        idx > 0 &&
        ((path![idx - 1].x === 9 && t.x === 10) || (path![idx - 1].x === 10 && t.x === 9)) &&
        t.z >= 5 &&
        t.z <= 9
    );
    expect(crossesWallThroughArch).toBe(true);
  });

  it('finds a multi-floor path via the working staircase from Kitchen to Upstairs Bathroom', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    const smooth = findSmoothPath(
      grid,
      { floor: 0, x: 5, z: 6 }, // Downstairs Kitchen
      { floor: 1, x: 4, z: 6 } // Upstairs Bathroom
    );
    expect(smooth).not.toBeNull();
    expect(smooth![0].floor).toBe(0);
    expect(smooth![smooth!.length - 1].floor).toBe(1);

    const stairSteps = smooth!.filter((w) => w.isStairStep);
    expect(stairSteps.length).toBeGreaterThanOrEqual(STAIRCASE.stepCount);
    expect(stairSteps.every((s) => s.stairDirection === 'up')).toBe(true);
  });

  it('validates Build/Move placements, rejects stair-landing obstruction, and live re-routes agents', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // Reject moving coffee table onto reserved staircase bottom landing (17, 1)
    const blockedLanding = world.moveObject('coffee_table_1', 0, 16, 0, 0);
    expect(blockedLanding.valid).toBe(false);

    // Reject slicing coffee table through the Kitchen/Living partition wall at x = 9..11
    const wallSlice = world.moveObject('coffee_table_1', 0, 9, 2, 0);
    expect(wallSlice.valid).toBe(false);

    // Start Kandy walking straight across Living Room (15, 7) -> (21, 7)
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 15, z: 7 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    expect(kandy.walkToTile(grid, { floor: 0, x: 21, z: 7 })).toBe(true);
    expect(isPathStillValid(grid, kandy.path, kandy.waypointIndex, kandy.getCurrentTile())).toBe(true);

    // Rotate Coffee Table 90° (footprint becomes 2 x 3) and drop right into his path at (18, 6)!
    const moved = world.moveObject('coffee_table_1', 0, 18, 6, 90);
    expect(moved.valid).toBe(true);
    expect(grid.isWalkable(0, 18, 7)).toBe(false);
    expect(isPathStillValid(grid, kandy.path, kandy.waypointIndex, kandy.getCurrentTile())).toBe(false);

    // Trigger live re-routing — Kandy must compute a fresh valid route avoiding the new table!
    kandy.handleWorldChanged(grid, world);
    expect(kandy.path.length).toBeGreaterThan(0);
    expect(isPathStillValid(grid, kandy.path, kandy.waypointIndex, kandy.getCurrentTile())).toBe(true);
  });

  it('places Milo blanket & kitchen corner cleanly and routes all 5 household cast tiles', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    const blanket = world.get('milo_blanket_1');
    const miloCorner = world.get('milo_corner_1');
    expect(blanket).toBeDefined();
    expect(miloCorner).toBeDefined();
    expect(world.resolveSlots(blanket!, 'dog').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(miloCorner!, 'dog').length).toBeGreaterThanOrEqual(1);

    // Verify all 5 household start tiles are walkable and can route upstairs
    const starts = [
      { floor: 0 as const, x: 16, z: 7 }, // Kandy
      { floor: 0 as const, x: 19, z: 3 }, // Rani
      { floor: 0 as const, x: 12, z: 7 }, // Raja
      { floor: 0 as const, x: 4, z: 8 }, // Billie
      { floor: 0 as const, x: 15, z: 9 }, // Milo
    ];
    for (const start of starts) {
      expect(grid.isWalkable(start.floor, start.x, start.z)).toBe(true);
      const upstairs = findSmoothPath(grid, start, { floor: 1, x: 14, z: 7 });
      expect(upstairs).not.toBeNull();
      expect(upstairs![upstairs!.length - 1].floor).toBe(1);
    }
  });
});
