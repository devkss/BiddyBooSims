import { describe, expect, it } from 'vitest';
import {
  GRID_DEPTH,
  GRID_WIDTH,
  STAIRCASE,
  TILE_SIZE,
  WALL_SEGMENTS,
  getRoomAtTile,
  isInsideHouse,
  tileToWorld,
  type RoomId,
  type TileCoord,
} from '../src/config/houseLayout';
import { OBJECT_CATALOG } from '../src/config/objectCatalog';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  LAYOUT_STORAGE_KEY,
  clearSavedLayout,
  loadLayoutPlacements,
  saveLayoutPlacements,
} from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { getSlotOccupant } from '../src/sim/Occupancy';
import { findSmoothPath, findTilePath, isPathStillValid } from '../src/sim/Pathfinder';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { WorldRegistry } from '../src/sim/WorldRegistry';

describe('2-Floor L-Shaped NavGrid, Multi-Floor A*, Continuous Wall Collision & Build/Move Mode', () => {
  it('routes smoothly around placed Living Room furniture without cutting corners', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    expect(world.placeNew('coffee_table_test', 'coffee_table', 0, 18, 5, 0).valid).toBe(true);
    const table = world.get('coffee_table_test')!;
    expect(table).toBeDefined();

    // Walk from West of coffee table (17, 5) to East of coffee table (21, 5)
    const raw = findTilePath(grid, { floor: 0, x: 17, z: 5 }, { floor: 0, x: 21, z: 5 });
    expect(raw).not.toBeNull();
    for (const tile of raw!) {
      expect(grid.isWalkable(tile.floor, tile.x, tile.z)).toBe(true);
      const insideTable =
        tile.x >= table.x &&
        tile.x < table.x + 3 &&
        tile.z >= table.z &&
        tile.z < table.z + 2;
      expect(insideTable).toBe(false);
    }
  });

  it('respects interior wall edges and routes cleanly through the Kitchen walk-through', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    // Direct step across solid Kitchen/Living wall at z = 3 must be blocked
    expect(grid.canStep(0, 9, 3, 10, 3)).toBe(false);
    // Wide open Kitchen walk-through Z: 6..9 must be passable
    expect(grid.canStep(0, 9, 6, 10, 6)).toBe(true);
    expect(grid.canStep(0, 9, 8, 10, 8)).toBe(true);

    // Path from Kitchen (7, 3) beside the right corner return to Living Room (11, 3) must detour cleanly via Z >= 6
    const path = findTilePath(grid, { floor: 0, x: 7, z: 3 }, { floor: 0, x: 11, z: 3 });
    expect(path).not.toBeNull();
    const crossesThroughOpening = path!.some(
      (t, idx) =>
        idx > 0 &&
        ((path![idx - 1].x === 9 && t.x === 10) || (path![idx - 1].x === 10 && t.x === 9)) &&
        t.z >= 6 &&
        t.z <= 9
    );
    expect(crossesThroughOpening).toBe(true);
  });

  it('finds a multi-floor path via the working 5-tile staircase from Kitchen to Upstairs Bathroom', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    const smooth = findSmoothPath(
      grid,
      { floor: 0, x: 5, z: 6 }, // Downstairs Kitchen
      { floor: 1, x: 5, z: 5 } // Upstairs Bathroom
    );
    expect(smooth).not.toBeNull();
    expect(smooth![0].floor).toBe(0);
    expect(smooth![smooth!.length - 1].floor).toBe(1);

    const stairSteps = smooth!.filter((w) => w.isStairStep);
    expect(stairSteps.length).toBeGreaterThanOrEqual(STAIRCASE.stepCount);
    expect(stairSteps.every((s) => s.stairDirection === 'up')).toBe(true);
  });

  it('validates Build/Move placements, rejects stair-landing/patio obstruction, and live re-routes agents', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    expect(world.placeNew('coffee_table_test', 'coffee_table', 0, 19, 3, 0).valid).toBe(true);

    // Reject moving coffee table onto reserved staircase bottom landing (10, 2)
    expect(world.moveObject('coffee_table_test', 0, 10, 2, 0).valid).toBe(false);

    // Reject slicing coffee table through the Kitchen/Living partition wall at x = 9..11, z = 2
    expect(world.moveObject('coffee_table_test', 0, 9, 2, 0).valid).toBe(false);

    // Reject placing furniture in the outdoor L-shaped Back Patio recess (X: 0..9, Z: 10..13) on BOTH floors!
    expect(world.placeNew('patio_f0', 'houseplant', 0, 4, 11, 0).valid).toBe(false);
    expect(world.placeNew('patio_f1', 'houseplant', 1, 4, 11, 0).valid).toBe(false);

    // Start Kandy walking straight across Living Room (15, 7) -> (22, 7)
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 15, z: 7 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    expect(kandy.walkToTile(grid, { floor: 0, x: 22, z: 7 })).toBe(true);
    expect(isPathStillValid(grid, kandy.path, kandy.waypointIndex, kandy.getCurrentTile())).toBe(true);

    // Rotate Coffee Table 90° (footprint becomes 2 x 3) and drop right into his path at (18, 6)!
    const moved = world.moveObject('coffee_table_test', 0, 18, 6, 90);
    expect(moved.valid).toBe(true);
    expect(grid.isWalkable(0, 18, 7)).toBe(false);
    expect(isPathStillValid(grid, kandy.path, kandy.waypointIndex, kandy.getCurrentTile())).toBe(false);

    // Trigger live re-routing — Kandy must compute a fresh valid route avoiding the moved table!
    kandy.handleWorldChanged(grid, world);
    expect(kandy.path.length).toBeGreaterThan(0);
    expect(isPathStillValid(grid, kandy.path, kandy.waypointIndex, kandy.getCurrentTile())).toBe(true);
  });

  it('places U-shaped fitted kitchen + minimal Living Room + empty Upstairs cleanly and routes all 5 spawn tiles', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // Kitchen fixtures + Living Room Sofa & Armchair + 4 Bathroom defaults + Bedroom 1 NE Chest of Drawers
    expect(world.get('kitchen_cooker_1')).toBeDefined();
    expect(world.get('kitchen_sink_washer_1')).toBeDefined();
    expect(world.get('kitchen_right_return_1')).toBeDefined();
    expect(world.get('navy_sofa_1')).toBeDefined();
    expect(world.get('navy_armchair_1')).toBeDefined();
    expect(world.get('bathroom_sink_1')).toBeDefined();
    expect(world.get('bathtub_1')).toBeDefined();
    expect(world.get('toilet_1')).toBeDefined();
    expect(world.get('bathroom_radiator_1')).toBeDefined();
    expect(world.get('oak_white_dresser_1')).toBeDefined();
    expect(world.getAll().filter((o) => o.floor === 1).length).toBe(5);
    expect(world.getAll().length).toBe(10);

    expect(world.resolveSlots(world.get('kitchen_cooker_1')!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(world.get('kitchen_sink_washer_1')!, 'human').length).toBeGreaterThanOrEqual(2);
    expect(world.resolveSlots(world.get('kitchen_right_return_1')!, 'human').length).toBeGreaterThanOrEqual(1);

    // Wide Kitchen walk-through Z: 6..9 stays open & passable; outdoor patio recess Z >= 10 is unwalkable
    expect(grid.canStep(0, 9, 6, 10, 6)).toBe(true);
    expect(grid.isWalkable(0, 5, 6)).toBe(true);
    expect(grid.isWalkable(0, 5, 10)).toBe(false);
    expect(grid.isWalkable(1, 5, 10)).toBe(false);

    // Verify all 5 actual main.ts household spawn tiles are strictly open-idle & can route to EVERY upstairs room!
    const starts: TileCoord[] = [
      { floor: 0, x: 17, z: 6 }, // Kandy
      { floor: 0, x: 20, z: 4 }, // Rani
      { floor: 0, x: 14, z: 12 }, // Raja
      { floor: 0, x: 5, z: 6 }, // Billie
      { floor: 0, x: 21, z: 8 }, // Milo
    ];
    for (const start of starts) {
      expect(grid.isOpenIdleTile(start.floor, start.x, start.z)).toBe(true);
      for (const upGoal of [
        { floor: 1 as const, x: 5, z: 5 }, // Bathroom
        { floor: 1 as const, x: 20, z: 6 }, // Bedroom 1
        { floor: 1 as const, x: 13, z: 9 }, // Bedroom 2
      ]) {
        const route = findSmoothPath(grid, start, upGoal);
        expect(route).not.toBeNull();
        expect(route![route!.length - 1].floor).toBe(1);
      }
    }
  });

  it('enforces continuous 2D wall/corner clearance on L-corners, wall tips & doorways without blocking passage', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // Top landing (15, 1) and arrival waypoint must both have >= 0.16m continuous clearance
    const topLandingWorld = tileToWorld(STAIRCASE.topLanding.x, STAIRCASE.topLanding.z, 1);
    expect(grid.isWorldPointClear(1, topLandingWorld.x, topLandingWorld.z, 0.16)).toBe(true);
    const topArrival = STAIRCASE.climbWaypoints[STAIRCASE.climbWaypoints.length - 1];
    expect(grid.isWorldPointClear(1, topArrival.x, topArrival.z, 0.16)).toBe(true);
    const bottomArrival = STAIRCASE.climbWaypoints[0];
    expect(grid.isWorldPointClear(0, bottomArrival.x, bottomArrival.z, 0.16)).toBe(true);
    expect(topArrival.x).toBeGreaterThan(bottomArrival.x);

    // Exterior walls, exposed dividing wall tip (5.0, 3.0), & re-entrant L-corner (5.0, 5.0) must be blocked!
    expect(grid.isWorldPointClear(0, 0.08, 3.0, 0.14)).toBe(false); // West Kitchen wall
    expect(grid.isWorldPointClear(0, 12.42, 3.0, 0.14)).toBe(false); // East Living Room wall
    expect(grid.isWorldPointClear(0, 3.0, 4.92, 0.14)).toBe(false); // South Kitchen wall overlooking patio
    expect(grid.isWorldPointClear(0, 5.0, 3.02, 0.14)).toBe(false); // Exposed tip of Kitchen dividing wall!
    expect(grid.isWorldPointClear(0, 5.06, 5.06, 0.14)).toBe(false); // Re-entrant L-corner into patio!

    // Upstairs open doorway centerlines must all remain >= 0.16m clear while wall jambs are solid!
    expect(grid.isWorldPointClear(1, 5.0, 1.25, 0.16)).toBe(true); // Bathroom doorway (X=10, Z=2)
    expect(grid.isWorldPointClear(1, 5.0, 1.75, 0.16)).toBe(true); // Bathroom doorway (X=10, Z=3)
    expect(grid.isWorldPointClear(1, 5.0, 2.05, 0.16)).toBe(false); // Bathroom doorway south jamb
    expect(grid.isWorldPointClear(1, 8.5, 0.25, 0.16)).toBe(true); // Bedroom 1 doorway (X=17, Z=0)
    expect(grid.isWorldPointClear(1, 8.5, 0.75, 0.16)).toBe(true); // Bedroom 1 doorway (X=17, Z=1)
    expect(grid.isWorldPointClear(1, 8.5, 1.05, 0.16)).toBe(false); // Bedroom 1 doorway south jamb
    expect(grid.isWorldPointClear(1, 7.75, 3.0, 0.16)).toBe(true); // Bedroom 2 doorway moved 1m south (Z=6, X=15)
    expect(grid.isWorldPointClear(1, 8.25, 3.0, 0.16)).toBe(true); // Bedroom 2 doorway moved 1m south (Z=6, X=16)
    expect(grid.isWorldPointClear(1, 7.45, 3.0, 0.16)).toBe(false); // Bedroom 2 doorway west jamb at Z=6

    // Pushing into Navy Sofa (X: 15..19 => 7.5..10.0m, Z: 9..10 => 4.5..5.5m) must slide/stay clear
    expect(world.get('navy_sofa_1')).toBeDefined();
    const outsideSofa = { x: 8.75, y: 0, z: 4.25 };
    const intoSofa = { x: 8.75, y: 0, z: 4.46 };
    const resolved = grid.resolveWorldMovement(0, outsideSofa, intoSofa, 0.15);
    expect(resolved.z).toBeLessThanOrEqual(4.35);
  });

  it('connects ALL 6 rooms (30 directed pairs) with zero wall-cutting along every sampled smooth segment', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    const roomCenters: Array<{ room: RoomId; tile: TileCoord }> = [
      { room: 'kitchen', tile: { floor: 0, x: 5, z: 6 } },
      { room: 'living_room', tile: { floor: 0, x: 17, z: 6 } },
      { room: 'bathroom', tile: { floor: 1, x: 5, z: 5 } },
      { room: 'landing', tile: { floor: 1, x: 16, z: 2 } },
      { room: 'bedroom_1', tile: { floor: 1, x: 21, z: 7 } },
      { room: 'bedroom_2', tile: { floor: 1, x: 13, z: 9 } },
    ];

    for (const rc of roomCenters) {
      expect(getRoomAtTile(rc.tile.floor, rc.tile.x, rc.tile.z)).toBe(rc.room);
      expect(grid.isWalkable(rc.tile.floor, rc.tile.x, rc.tile.z)).toBe(true);
    }

    let checkedPairs = 0;
    for (const from of roomCenters) {
      for (const to of roomCenters) {
        if (from.room === to.room) continue;
        checkedPairs++;

        const path = findSmoothPath(grid, from.tile, to.tile);
        expect(path, `Route ${from.room} -> ${to.room}`).not.toBeNull();
        expect(path!.length).toBeGreaterThan(1);
        expect(path![0].floor).toBe(from.tile.floor);
        expect(path![path!.length - 1].tile).toEqual(to.tile);

        // Verify EVERY non-stair leg stays strictly inside the L-shaped house & clear of EVERY wall segment!
        for (let i = 1; i < path!.length; i++) {
          const prev = path![i - 1];
          const curr = path![i];
          if (prev.isStairStep || curr.isStairStep) continue;
          expect(prev.floor).toBe(curr.floor);

          const segDist = Math.hypot(curr.pos.x - prev.pos.x, curr.pos.z - prev.pos.z);
          const samples = Math.max(4, Math.ceil(segDist / 0.05));
          for (let s = 0; s <= samples; s++) {
            const t = s / samples;
            const wx = prev.pos.x + (curr.pos.x - prev.pos.x) * t;
            const wz = prev.pos.z + (curr.pos.z - prev.pos.z) * t;
            const tx = Math.floor(wx / TILE_SIZE);
            const tz = Math.floor(wz / TILE_SIZE);
            expect(isInsideHouse(tx, tz), `${from.room}->${to.room} inside house`).toBe(true);
            const clearance = grid.getObstacleClearanceDistance(curr.floor, wx, wz);
            expect(
              clearance,
              `${from.room}->${to.room} clearance at (${wx.toFixed(2)}, ${wz.toFixed(2)})`
            ).toBeGreaterThanOrEqual(0.16);
          }
        }
      }
    }
    expect(checkedPairs).toBe(30);
  });

  it('supports catalog spawn & remove and Billie Bowl Guardian intercepting Milo at cat bowls', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // Place a brand-new Cat Tree, Baker's Rack, and Rainbow Wicker Drawer from catalog and remove them cleanly
    expect(world.placeNew('cat_tree_test', 'cat_tree', 0, 22, 11, 0).valid).toBe(true);
    expect(grid.isWalkable(0, 22, 11)).toBe(false);
    expect(world.removeObject('cat_tree_test').valid).toBe(true);
    expect(grid.isWalkable(0, 22, 11)).toBe(true);

    expect(world.placeNew('bakers_rack_test', 'bakers_rack', 0, 3, 8, 90).valid).toBe(true);
    expect(world.resolveSlots(world.get('bakers_rack_test')!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.removeObject('bakers_rack_test').valid).toBe(true);

    expect(world.placeNew('rainbow_drawer_test', 'rainbow_wicker_drawer', 0, 17, 2, 0).valid).toBe(true);
    expect(world.resolveSlots(world.get('rainbow_drawer_test')!, 'cat').length).toBeGreaterThanOrEqual(1);
    expect(world.removeObject('rainbow_drawer_test').valid).toBe(true);

    // Place cat bowls & Milo's bowl inside the new 5.0m x 5.0m Kitchen (X: 0..9, Z: 0..9)
    expect(world.placeNew('pet_bowls_test', 'pet_bowls', 0, 3, 8, 0).valid).toBe(true);
    expect(world.placeNew('milo_corner_test', 'milo_corner', 0, 5, 4, 0).valid).toBe(true);

    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 0, x: 5, z: 6 },
      maxSpeed: 1.15,
      radius: 0.18,
      energyLevel: 'chill',
    });
    const milo = new CharacterAgent({
      id: 'milo',
      displayName: 'Milo',
      species: 'dog',
      startTile: { floor: 0, x: 4, z: 6 },
      maxSpeed: 2.15,
      radius: 0.14,
      energyLevel: 'high',
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 14, z: 7 },
      maxSpeed: 2.05,
      radius: 0.16,
      energyLevel: 'high',
    });

    const catBowl = world.get('pet_bowls_test')!;
    const dogSlot = world.resolveSlots(catBowl, 'dog')[0];
    expect(milo.goToSlot(grid, dogSlot)).toBe(true);

    const director = new PetBehaviorDirector();
    const bubbles: Array<{ id: string; text: string }> = [];
    const peers = [billie, milo, raja];

    for (let i = 0; i < 180; i++) {
      const dt = 0.05;
      director.update(dt, grid, world, billie, milo, raja, false, (id, _l, _c, text) => {
        bubbles.push({ id, text });
      });
      for (const p of peers) p.update(dt, grid, world, peers, false);
    }

    expect(bubbles.some((b) => b.id === 'billie' && b.text.includes('cat bowls'))).toBe(true);
    expect(bubbles.some((b) => b.id === 'milo' && b.text.includes('own turquoise bowl'))).toBe(true);
    expect(director.isBowlGuardActive).toBe(false);
    expect(billie.inScriptOverride).toBe(false);
    expect(milo.inScriptOverride).toBe(false);
  });

  it('smoothly walks Kandy and cats DOWN the 5-tile stairs without getting stuck at the bottom', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 1, x: 16, z: 3 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 1, x: 15, z: 3 },
      maxSpeed: 1.2,
      radius: 0.18,
    });

    const peers = [kandy, billie];
    expect(kandy.walkToTile(grid, { floor: 0, x: 17, z: 7 })).toBe(true);
    expect(billie.walkToTile(grid, { floor: 0, x: 5, z: 6 })).toBe(true);

    for (let i = 0; i < 480; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }

    expect(kandy.floor).toBe(0);
    expect(kandy.path.length).toBe(0);
    expect(kandy.getCurrentTile()).toEqual({ floor: 0, x: 17, z: 7 });

    expect(billie.floor).toBe(0);
    expect(billie.path.length).toBe(0);
    expect(billie.getCurrentTile()).toEqual({ floor: 0, x: 5, z: 6 });
  });

  it('prevents cats and Kandy from claiming or sitting on top of the same furniture slot', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    expect(world.placeNew('pet_bowls_overlap', 'pet_bowls', 0, 3, 8, 0).valid).toBe(true);

    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 17, z: 6 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 15, z: 6 },
      maxSpeed: 1.35,
      radius: 0.17,
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 16, z: 6 },
      maxSpeed: 2.05,
      radius: 0.16,
    });
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 0, x: 5, z: 6 },
      maxSpeed: 1.2,
      radius: 0.18,
    });
    const peers = [kandy, rani, raja, billie];

    // 1. Rani claims Navy Armchair -> neither Raja nor Kandy can claim or snap onto it
    const armchair = world.get('navy_armchair_1')!;
    const chairSlot = world.resolveSlots(armchair, 'cat')[0];
    expect(rani.goToSlot(grid, chairSlot, peers)).toBe(true);
    expect(getSlotOccupant(chairSlot, peers, raja.id, true)?.id).toBe('rani');
    expect(raja.goToSlot(grid, chairSlot, peers)).toBe(false);
    expect(kandy.goToSlot(grid, chairSlot, peers)).toBe(false);

    for (let i = 0; i < 60; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }
    expect(rani.state).toBe('sitting');
    expect(rani.getActiveSlot()?.objectId).toBe('navy_armchair_1');

    // Arrival race guard blocks stacking even if pre-check is bypassed
    expect(raja.goToSlot(grid, chairSlot)).toBe(true);
    for (let i = 0; i < 80; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }
    expect(raja.getActiveSlot()).toBeNull();
    expect(raja.state).toBe('idle');
    expect(
      Math.hypot(raja.position.x - rani.position.x, raja.position.z - rani.position.z)
    ).toBeGreaterThan(0.35);

    // 2. Two distinct Navy Sofa cushions can be shared by Kandy (Left) + Raja (Right), while Billie is blocked
    const sofa = world.get('navy_sofa_1')!;
    const sofaSlots = world.resolveSlots(sofa, 'human');
    expect(sofaSlots.length).toBe(2);
    expect(kandy.goToSlot(grid, sofaSlots[0], peers)).toBe(true);
    expect(raja.goToSlot(grid, sofaSlots[1], peers)).toBe(true);
    expect(billie.goToSlot(grid, sofaSlots[0], peers)).toBe(false);
    expect(billie.goToSlot(grid, sofaSlots[1], peers)).toBe(false);

    // 3. Cross-species anchor conflict at cat bowls
    const bowls = world.get('pet_bowls_overlap')!;
    const catEatSlot = world.resolveSlots(bowls, 'cat')[0];
    const humanRefillSlot = world.resolveSlots(bowls, 'human')[0];
    expect(billie.goToSlot(grid, catEatSlot, peers)).toBe(true);
    expect(getSlotOccupant(humanRefillSlot, peers, kandy.id, true)?.id).toBe('billie');
  });

  it('prevents idling and walking characters from stopping on top of each other on open floor', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 5, z: 6 },
      maxSpeed: 1.35,
      radius: 0.17,
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 3, z: 6 },
      maxSpeed: 2.0,
      radius: 0.16,
    });
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 7, z: 6 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const peers = [rani, raja, kandy];

    expect(raja.walkToTile(grid, { floor: 0, x: 5, z: 6 }, 'Walk', peers)).toBe(true);
    expect(kandy.walkToTile(grid, { floor: 0, x: 5, z: 6 }, 'Walk', peers)).toBe(true);

    for (let i = 0; i < 120; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }

    for (let i = 0; i < peers.length; i++) {
      for (let j = i + 1; j < peers.length; j++) {
        const a = peers[i];
        const b = peers[j];
        const dist = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        expect(dist).toBeGreaterThanOrEqual(a.radius + b.radius + 0.05);
      }
    }
  });

  it('prevents Kandy and cats from idling against walls/bathtub or staring into obstacles', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    expect(grid.isOpenIdleTile(0, 0, 5)).toBe(false); // West exterior wall / cabinets
    expect(grid.isOpenIdleTile(1, 7, 2)).toBe(false); // Directly in front of default bathtub (X:6..9, Z:0..1)
    expect(grid.isOpenIdleTile(1, 5, 5)).toBe(true); // Open Bathroom center
    expect(grid.isOpenIdleTile(0, 5, 6)).toBe(true); // Open Kitchen center
    expect(grid.isOpenIdleTile(1, 21, 7)).toBe(true); // Open Bedroom 1 center
    expect(grid.isOpenIdleTile(1, 13, 9)).toBe(true); // Open Bedroom 2 center

    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 1, x: 5, z: 5 },
      maxSpeed: 1.75,
      radius: 0.24,
      energyLevel: 'high',
    });
    const bathtub = world.get('bathtub_1')!;
    const showerSlot = world.resolveSlots(bathtub, 'human')[0];
    expect(kandy.goToSlot(grid, showerSlot, [kandy])).toBe(true);

    let sawActiveShower = false;
    let steppedOutToOpenIdle = false;
    for (let i = 0; i < 320; i++) {
      kandy.update(0.05, grid, world, [kandy], true);
      if (kandy.getActiveSlot()?.objectId === 'bathtub_1') {
        sawActiveShower = true;
      } else if (sawActiveShower && kandy.state === 'idle' && kandy.path.length === 0) {
        const t = kandy.getCurrentTile();
        expect(grid.isOpenIdleTile(t.floor, t.x, t.z)).toBe(true);
        expect(kandy.measureSightlineDepth(grid, kandy.yaw)).toBeGreaterThanOrEqual(1.15);
        steppedOutToOpenIdle = true;
        break;
      }
    }
    expect(sawActiveShower).toBe(true);
    expect(steppedOutToOpenIdle).toBe(true);

    // Cat placed near East wall staring directly into wall smoothly turns around into open room space
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 24, z: 6 },
      maxSpeed: 1.35,
      radius: 0.17,
    });
    rani.yaw = Math.PI / 2; // Staring directly East into outer wall!
    expect(rani.measureSightlineDepth(grid, rani.yaw)).toBeLessThan(0.9);
    for (let i = 0; i < 40; i++) {
      rani.update(0.05, grid, world, [rani], false);
    }
    expect(rani.measureSightlineDepth(grid, rani.yaw)).toBeGreaterThanOrEqual(1.48);
  });

  it('prevents head-in-wall, shuddering, or deadlocks during ALL stair crossing combinations (5-agent simultaneous UP + DOWN + idle exit blockers)', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // NavGrid directional escape check near X=10 dividing wall
    const nearWallFrom = { x: 5.21, y: 0, z: 1.25 };
    const pushedIntoWall = { x: 5.05, y: 0, z: 1.25 };
    const clamped = grid.resolveWorldMovement(0, nearWallFrom, pushedIntoWall, 0.14);
    expect(clamped.x).toBeGreaterThanOrEqual(nearWallFrom.x);

    // Scenario 1: All 5 household members simultaneously cross the staircase from opposite floors!
    //   - Kandy (bottom landing) -> Bedroom 1 (UP)
    //   - Raja (top landing) -> Living Room (DOWN)
    //   - Billie (bottom queue) -> Bathroom (UP)
    //   - Milo (upstairs landing) -> Kitchen (DOWN)
    //   - Rani (bottom living room) -> Bedroom 2 (UP)
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 10, z: 2 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 1, x: 15, z: 1 },
      maxSpeed: 2.05,
      radius: 0.16,
    });
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 0, x: 11, z: 3 },
      maxSpeed: 1.15,
      radius: 0.18,
    });
    const milo = new CharacterAgent({
      id: 'milo',
      displayName: 'Milo',
      species: 'dog',
      startTile: { floor: 1, x: 16, z: 2 },
      maxSpeed: 2.15,
      radius: 0.14,
    });
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 12, z: 3 },
      maxSpeed: 1.32,
      radius: 0.16,
    });
    const peers = [raja, kandy, billie, milo, rani];

    expect(raja.walkToTile(grid, { floor: 0, x: 19, z: 6 }, 'Down to Living Room', peers)).toBe(true);
    expect(kandy.walkToTile(grid, { floor: 1, x: 21, z: 7 }, 'Up to Bedroom 1', peers)).toBe(true);
    expect(billie.walkToTile(grid, { floor: 1, x: 5, z: 5 }, 'Up to Bathroom', peers)).toBe(true);
    expect(milo.walkToTile(grid, { floor: 0, x: 5, z: 6 }, 'Down to Kitchen', peers)).toBe(true);
    expect(rani.walkToTile(grid, { floor: 1, x: 13, z: 9 }, 'Up to Bedroom 2', peers)).toBe(true);

    let maxSimultaneousOnStairs = 0;
    let minClearanceAllTicks = Infinity;

    // 45 simulated seconds (900 ticks) — plenty for all 5 sequential crossings!
    for (let i = 0; i < 900; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);

      const stairCount = peers.filter((p) => p.onStairs).length;
      if (stairCount > maxSimultaneousOnStairs) maxSimultaneousOnStairs = stairCount;

      for (const p of peers) {
        if (p.onStairs) continue;
        const t = p.getCurrentTile();
        expect(isInsideHouse(t.x, t.z)).toBe(true);
        const clear = grid.getObstacleClearanceDistance(p.floor, p.position.x, p.position.z);
        if (clear < minClearanceAllTicks) minClearanceAllTicks = clear;
        expect(
          clear,
          `${p.id} phased into wall on tick ${i} at floor ${p.floor} (${p.position.x.toFixed(2)}, ${p.position.z.toFixed(2)})`
        ).toBeGreaterThanOrEqual(0.08);
      }
    }

    // Strictly ONE character on the stairs at any instant!
    expect(maxSimultaneousOnStairs).toBe(1);
    expect(minClearanceAllTicks).toBeGreaterThanOrEqual(0.08);

    // Every single one of the 5 characters reached their target floor & room cleanly!
    expect(raja.floor).toBe(0);
    expect(raja.path.length).toBe(0);
    expect(kandy.floor).toBe(1);
    expect(kandy.currentRoom).toBe('bedroom_1');
    expect(kandy.path.length).toBe(0);
    expect(billie.floor).toBe(1);
    expect(billie.currentRoom).toBe('bathroom');
    expect(billie.path.length).toBe(0);
    expect(milo.floor).toBe(0);
    expect(milo.currentRoom).toBe('kitchen');
    expect(milo.path.length).toBe(0);
    expect(rani.floor).toBe(1);
    expect(rani.currentRoom).toBe('bedroom_2');
    expect(rani.path.length).toBe(0);

    // Scenario 2: Idle blockers parked directly on BOTH stair exits while an agent descends & ascends!
    const idleBottom = new CharacterAgent({
      id: 'idle_bottom',
      displayName: 'Idle Bottom',
      species: 'cat',
      startTile: { floor: 0, x: 10, z: 2 },
      maxSpeed: 1.4,
      radius: 0.16,
    });
    const idleTop = new CharacterAgent({
      id: 'idle_top',
      displayName: 'Idle Top',
      species: 'cat',
      startTile: { floor: 1, x: 15, z: 1 },
      maxSpeed: 1.4,
      radius: 0.16,
    });
    const climber = new CharacterAgent({
      id: 'climber',
      displayName: 'Climber',
      species: 'human',
      startTile: { floor: 0, x: 14, z: 4 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const trio = [idleBottom, idleTop, climber];
    expect(climber.walkToTile(grid, { floor: 1, x: 20, z: 5 }, 'Up past idle blockers', trio)).toBe(true);
    for (let i = 0; i < 360; i++) {
      for (const p of trio) p.update(0.05, grid, world, trio, false);
    }
    expect(climber.floor).toBe(1);
    expect(climber.currentRoom).toBe('bedroom_1');
    expect(climber.path.length).toBe(0);
  });

  it('passes a 90-second full 5-agent autonomous roaming stress test across both floors with ZERO wall phasing or slot stacking', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const director = new PetBehaviorDirector();

    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 17, z: 6 },
      maxSpeed: 1.75,
      radius: 0.24,
      energyLevel: 'normal',
    });
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 20, z: 4 },
      maxSpeed: 1.32,
      radius: 0.16,
      energyLevel: 'chill',
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 14, z: 12 },
      maxSpeed: 2.05,
      radius: 0.16,
      energyLevel: 'high',
    });
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 0, x: 5, z: 6 },
      maxSpeed: 1.15,
      radius: 0.18,
      energyLevel: 'chill',
    });
    const milo = new CharacterAgent({
      id: 'milo',
      displayName: 'Milo',
      species: 'dog',
      startTile: { floor: 0, x: 21, z: 8 },
      maxSpeed: 2.15,
      radius: 0.14,
      energyLevel: 'high',
    });
    const cast = [kandy, rani, raja, billie, milo];

    let sawUpstairsVisit = false;
    let totalDistanceMoved = 0;

    // 1800 ticks * 0.05s = 90 seconds of full autonomous 5-agent chaos (9,000 agent-ticks)!
    for (let tick = 0; tick < 1800; tick++) {
      director.update(0.05, grid, world, billie, milo, raja, true, () => {}, cast);

      for (const a of cast) {
        const prevX = a.position.x;
        const prevZ = a.position.z;
        a.update(0.05, grid, world, cast, true);
        totalDistanceMoved += Math.hypot(a.position.x - prevX, a.position.z - prevZ);

        if (a.floor === 1 && !a.onStairs) sawUpstairsVisit = true;

        // Bound check (never NaN, never outside grid)
        expect(Number.isFinite(a.position.x)).toBe(true);
        expect(Number.isFinite(a.position.z)).toBe(true);
        expect(a.position.x).toBeGreaterThanOrEqual(0);
        expect(a.position.x).toBeLessThanOrEqual(GRID_WIDTH * TILE_SIZE);
        expect(a.position.z).toBeGreaterThanOrEqual(0);
        expect(a.position.z).toBeLessThanOrEqual(GRID_DEPTH * TILE_SIZE);

        if (!a.onStairs && !a.getActiveSlot()) {
          const tile = a.getCurrentTile();
          expect(
            isInsideHouse(tile.x, tile.z),
            `${a.id} escaped L-house at tick ${tick}: (${tile.x},${tile.z})`
          ).toBe(true);
          const clear = grid.getObstacleClearanceDistance(a.floor, a.position.x, a.position.z);
          expect(
            clear,
            `${a.id} phased into wall/obstacle at tick ${tick} floor ${a.floor} (${a.position.x.toFixed(2)},${a.position.z.toFixed(2)})`
          ).toBeGreaterThanOrEqual(0.08);
        }
      }

      // Strictly at most 1 agent on stairs at any instant
      expect(cast.filter((a) => a.onStairs).length).toBeLessThanOrEqual(1);

      // Zero stacked furniture seats/slots
      const occupiedKeys = new Set<string>();
      for (const a of cast) {
        const slot = a.getActiveSlot();
        if (!slot) continue;
        const key = `${slot.objectId}:${slot.slotId}`;
        expect(occupiedKeys.has(key), `Duplicate active slot ${key} at tick ${tick}`).toBe(false);
        occupiedKeys.add(key);
      }
    }

    // Verify lively movement and natural Floor 1 exploration even with empty upstairs rooms!
    expect(totalDistanceMoved).toBeGreaterThan(80);
    expect(sawUpstairsVisit).toBe(true);
  });

  it('provides all 4 photo-matched Bathroom items in store, tiles N/E/W Bathroom walls, and routes cleanly when furnished', () => {
    // 1. Verify all 4 bathroom items are separate movable entries in the Furniture Store
    for (const defId of ['bathroom_sink', 'bathtub', 'toilet', 'bathroom_radiator']) {
      const def = OBJECT_CATALOG[defId];
      expect(def, `Catalog should include ${defId}`).toBeDefined();
      expect(def.category).toBe('bathroom');
      expect(def.movable).toBe(true);
      expect(def.interactionSlots.length).toBeGreaterThanOrEqual(1);
    }

    // 2. Verify Bathroom tiles are applied strictly to North, West, and East walls (and NOT South radiator wall or Bedrooms!)
    const wallById = new Map(WALL_SEGMENTS.map((w) => [w.id, w]));
    expect(wallById.get('f1_north_bath')?.innerPattern).toBe('bath_wall_tiles');
    expect(wallById.get('f1_west_bath')?.innerPattern).toBe('bath_wall_tiles');
    expect(wallById.get('f1_bath_divider')?.innerPattern).toBe('bath_wall_tiles');
    expect(wallById.get('f1_south_bath')?.innerPattern).toBeUndefined();
    expect(wallById.get('f1_north_right')?.innerPattern).toBeUndefined();

    // 3. Verify all 4 Bathroom defaults are pre-placed matching the user's screenshot & cleanly routable!
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    expect(world.get('bathroom_sink_1')).toMatchObject({ floor: 1, x: 0, z: 0, rotation: 0 });
    expect(world.get('bathtub_1')).toMatchObject({ floor: 1, x: 6, z: 0, rotation: 0 });
    expect(world.get('toilet_1')).toMatchObject({ floor: 1, x: 0, z: 8, rotation: 0 });
    expect(world.get('bathroom_radiator_1')).toMatchObject({ floor: 1, x: 3, z: 9, rotation: 180 });

    // Kandy can route from Downstairs Living Room to every single Bathroom fixture cleanly
    for (const id of ['bathroom_sink_1', 'bathtub_1', 'toilet_1', 'bathroom_radiator_1']) {
      const slots = world.resolveSlots(world.get(id)!, 'human');
      expect(slots.length).toBeGreaterThanOrEqual(1);
      const route = findSmoothPath(grid, { floor: 0, x: 17, z: 6 }, slots[0].approachTile);
      expect(route, `Kandy route to ${id}`).not.toBeNull();
    }
    // Cats can also route to nap by the warm chrome column radiator!
    const catRadSlots = world.resolveSlots(world.get('bathroom_radiator_1')!, 'cat');
    expect(catRadSlots.length).toBe(1);
    expect(findSmoothPath(grid, { floor: 0, x: 5, z: 6 }, catRadSlots[0].approachTile)).not.toBeNull();
  });

  it('persists added, moved, and deleted furniture across new sessions/tabs via LayoutStorage', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key: string) => store.get(key) ?? null,
      key: (idx: number) => [...store.keys()][idx] ?? null,
      removeItem: (key: string) => {
        store.delete(key);
      },
      setItem: (key: string, val: string) => {
        store.set(key, val);
      },
    } as Storage;

    // Session 1: user adds a Cat Tree & Double Bed, moves Sofa & Radiator, AND deletes the Living Room armchair!
    const grid1 = new NavGrid();
    const world1 = new WorldRegistry(grid1, true);
    expect(world1.placeNew('cat_tree_custom_1', 'cat_tree', 0, 22, 11, 0).valid).toBe(true);
    expect(world1.placeNew('double_bed_custom_2', 'double_bed', 1, 18, 5, 0).valid).toBe(true);
    expect(world1.moveObject('bathroom_radiator_1', 1, 5, 9, 180).valid).toBe(true);
    expect(world1.moveObject('navy_sofa_1', 0, 16, 10, 0).valid).toBe(true);
    expect(world1.removeObject('navy_armchair_1').valid).toBe(true);

    expect(saveLayoutPlacements(world1.getAll(), mockStorage)).toBe(true);
    expect(store.has(LAYOUT_STORAGE_KEY)).toBe(true);

    // Session 2 (brand-new browser tab): reload from storage into a clean NavGrid + WorldRegistry!
    const restored = loadLayoutPlacements(mockStorage);
    expect(restored).not.toBeNull();

    const grid2 = new NavGrid();
    const world2 = new WorldRegistry(grid2, true, restored);

    expect(world2.get('cat_tree_custom_1')).toBeDefined();
    expect(world2.get('double_bed_custom_2')).toBeDefined();
    expect(world2.get('bathroom_radiator_1')?.x).toBe(5);
    expect(world2.get('navy_sofa_1')?.x).toBe(16);
    expect(world2.get('navy_sofa_1')?.z).toBe(10);
    expect(world2.get('navy_armchair_1')).toBeUndefined(); // Deletion persisted!
    expect(grid2.isWalkable(0, 12, 5)).toBe(true); // Old armchair footprint is now walkable!
    expect(grid2.isWalkable(1, 18, 5)).toBe(false); // Newly added Double Bed blocks its tiles!

    // Corrupted JSON falls back cleanly to null (defaults), and clearSavedLayout resets cleanly
    mockStorage.setItem(LAYOUT_STORAGE_KEY, '{corrupt json');
    expect(loadLayoutPlacements(mockStorage)).toBeNull();
    clearSavedLayout(mockStorage);
    expect(loadLayoutPlacements(mockStorage)).toBeNull();

    // Pre-V1.23 saved layout with user's custom bathroom_sink_custom_1 keeps it without duplicating bathroom_sink_1,
    // adds any missing defaults (bathtub, toilet, radiator, dresser) ONCE, and respects subsequent deletions!
    mockStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'bathroom_sink_custom_1', defId: 'bathroom_sink', floor: 1, x: 1, z: 0, rotation: 0 },
        ],
      })
    );
    const migrated = loadLayoutPlacements(mockStorage)!;
    expect(migrated.filter((p) => p.defId === 'bathroom_sink').length).toBe(1); // No duplicate sink!
    expect(migrated.some((p) => p.instanceId === 'bathroom_sink_custom_1')).toBe(true);
    expect(migrated.some((p) => p.instanceId === 'bathtub_1')).toBe(true);
    expect(migrated.some((p) => p.instanceId === 'oak_white_dresser_1')).toBe(true);

    // Now delete oak_white_dresser_1 and save -> must STAY deleted on reload!
    const grid3 = new NavGrid();
    const world3 = new WorldRegistry(grid3, true, migrated);
    expect(world3.removeObject('oak_white_dresser_1').valid).toBe(true);
    expect(saveLayoutPlacements(world3.getAll(), mockStorage)).toBe(true);
    const afterDelete = loadLayoutPlacements(mockStorage)!;
    expect(afterDelete.some((p) => p.instanceId === 'oak_white_dresser_1')).toBe(false);
    expect(afterDelete.some((p) => p.instanceId === 'bathroom_sink_custom_1')).toBe(true);
  });

  it('places the White & Oak 7-Drawer Chest in Bedroom 1 NE corner and validates Bedroom & Bathroom window specs', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    const def = OBJECT_CATALOG.oak_white_dresser;
    expect(def).toBeDefined();
    expect(def.category).toBe('bedroom');
    expect(def.movable).toBe(true);

    const dresser = world.get('oak_white_dresser_1')!;
    expect(dresser).toBeDefined();
    expect(dresser.floor).toBe(1);
    expect(dresser.x).toBe(24);
    expect(dresser.z).toBe(0);
    expect(dresser.rotation).toBe(90);

    // Footprint spans X=24, Z=0..2 flush against East wall; approach is West side (23, 1) facing East (+PI/2)
    expect(grid.isWalkable(1, 24, 0)).toBe(false);
    expect(grid.isWalkable(1, 24, 2)).toBe(false);
    expect(grid.isWalkable(1, 23, 1)).toBe(true);

    const humanSlots = world.resolveSlots(dresser, 'human');
    expect(humanSlots.length).toBe(1);
    expect(humanSlots[0].approachTile).toEqual({ floor: 1, x: 23, z: 1 });
    expect(humanSlots[0].facingYaw).toBeCloseTo(Math.PI / 2, 2);
    expect(findSmoothPath(grid, { floor: 0, x: 17, z: 6 }, humanSlots[0].approachTile)).not.toBeNull();

    // Bedroom 1 East window: 1/5th thinner (3.2 tiles = 1.6m) & shifted +1.0m right (8.4..11.6, center 10.0), top-1/3 + bottom-2/3 + blinds!
    const wallById = new Map(WALL_SEGMENTS.map((w) => [w.id, w]));
    const bedWin = wallById.get('f1_east_bed1')?.openings?.[0];
    expect(bedWin?.start).toBeCloseTo(8.4, 5);
    expect(bedWin?.end).toBeCloseTo(11.6, 5);
    expect((bedWin!.end - bedWin!.start) * TILE_SIZE).toBeCloseTo(1.6, 5);
    expect(((bedWin!.start + bedWin!.end) / 2) * TILE_SIZE).toBeCloseTo(5.0, 5);
    expect(bedWin?.paneLayout).toBe('top_third');
    expect(bedWin?.blindsTopQuarter).toBe(true);

    // Bathroom West window: single pane with frosted privacy glass
    const bathWin = wallById.get('f1_west_bath')?.openings?.[0];
    expect(bathWin?.paneLayout).toBe('single');
    expect(bathWin?.frosted).toBe(true);
  });

  it('widens the upstairs landing by 1.0m (Bedroom 2 north wall at Z=6) and handles 5-character top-of-landing traffic with ZERO shuddering or wall phasing', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // 1. Verify Bedroom 2 north wall moved 1.0m south (Z=6) & Landing doubled to 2.0m hallway width (Z:2..5)!
    const wallById = new Map(WALL_SEGMENTS.map((w) => [w.id, w]));
    const bed2Wall = wallById.get('f1_bed2_north')!;
    expect(bed2Wall.z1).toBe(6);
    expect(bed2Wall.z2).toBe(6);
    expect(getRoomAtTile(1, 13, 4)).toBe('landing');
    expect(getRoomAtTile(1, 13, 5)).toBe('landing');
    expect(getRoomAtTile(1, 13, 6)).toBe('bedroom_2');
    expect(grid.canStep(1, 13, 4, 13, 5)).toBe(true);
    expect(grid.canStep(1, 13, 5, 13, 6)).toBe(false); // Solid wall at Z=6
    expect(grid.canStep(1, 15, 5, 15, 6)).toBe(true); // Open Bedroom 2 doorway at X=15..16, Z=6
    expect(grid.canStep(1, 16, 5, 16, 6)).toBe(true);

    // 2. Spawn ALL 5 characters right around the top of the upstairs landing moving on intersecting
    //    head-on trajectories (plus Milo climbing UP onto the busy landing and Billie going DOWN)!
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 1, x: 15, z: 1 }, // Right at top of stairs!
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 1, x: 11, z: 3 }, // West landing outside Bathroom!
      maxSpeed: 1.32,
      radius: 0.16,
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 1, x: 16, z: 2 }, // East landing!
      maxSpeed: 2.05,
      radius: 0.16,
    });
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 1, x: 15, z: 7 }, // Inside Bedroom 2 heading out onto landing & downstairs!
      maxSpeed: 1.15,
      radius: 0.18,
    });
    const milo = new CharacterAgent({
      id: 'milo',
      displayName: 'Milo',
      species: 'dog',
      startTile: { floor: 0, x: 10, z: 2 }, // Bottom of stairs climbing UP right into the landing crowd!
      maxSpeed: 2.15,
      radius: 0.14,
    });
    const cast = [kandy, rani, raja, billie, milo];

    const runWave = (
      goals: Array<{ agent: CharacterAgent; target: TileCoord; expectedRoom: RoomId }>,
      maxTicks: number
    ) => {
      for (const g of goals) {
        expect(g.agent.walkToTile(grid, g.target, 'Landing stress', cast)).toBe(true);
      }

      const prevVec = new Map<string, { dx: number; dz: number }>();
      const reversalCounts = new Map<string, number>();
      let maxOnStairs = 0;

      for (let tick = 0; tick < maxTicks; tick++) {
        const before = cast.map((a) => ({ id: a.id, x: a.position.x, z: a.position.z }));
        for (const a of cast) a.update(0.05, grid, world, cast, false);

        const stairUsers = cast.filter((a) => a.onStairs).length;
        if (stairUsers > maxOnStairs) maxOnStairs = stairUsers;

        for (let i = 0; i < cast.length; i++) {
          const a = cast[i];
          if (a.onStairs) continue;

          // Zero wall phasing & strictly inside house
          const tile = a.getCurrentTile();
          expect(isInsideHouse(tile.x, tile.z)).toBe(true);
          const clear = grid.getObstacleClearanceDistance(a.floor, a.position.x, a.position.z);
          expect(
            clear,
            `${a.id} wall clearance violation on tick ${tick} at floor ${a.floor} (${a.position.x.toFixed(2)},${a.position.z.toFixed(2)})`
          ).toBeGreaterThanOrEqual(0.08);

          // Shudder/oscillation detector: count sharp 180° velocity reversals while actively walking
          const dx = a.position.x - before[i].x;
          const dz = a.position.z - before[i].z;
          const len = Math.hypot(dx, dz);
          if (a.state === 'walking' && len > 0.015) {
            const nx = dx / len;
            const nz = dz / len;
            const prev = prevVec.get(a.id);
            if (prev && prev.dx * nx + prev.dz * nz < -0.5) {
              reversalCounts.set(a.id, (reversalCounts.get(a.id) ?? 0) + 1);
            }
            prevVec.set(a.id, { dx: nx, dz: nz });
          }
        }
      }

      expect(maxOnStairs).toBeLessThanOrEqual(1);
      for (const g of goals) {
        expect(g.agent.path.length, `${g.agent.id} should finish route cleanly`).toBe(0);
        expect(g.agent.floor, `${g.agent.id} target floor`).toBe(g.target.floor);
        expect(g.agent.currentRoom, `${g.agent.id} target room`).toBe(g.expectedRoom);
        // Zero shuddering: at most 2 sharp reversals across the entire busy landing crossing
        // (e.g., 1 normal step-aside when a peer climbs up!)
        expect(
          reversalCounts.get(g.agent.id) ?? 0,
          `${g.agent.id} shudder reversal count`
        ).toBeLessThanOrEqual(2);
      }
    };

    // Wave 1: 5-way head-on crossing across the widened upstairs landing + stairs!
    runWave(
      [
        { agent: kandy, target: { floor: 1, x: 5, z: 5 }, expectedRoom: 'bathroom' },
        { agent: rani, target: { floor: 1, x: 20, z: 4 }, expectedRoom: 'bedroom_1' },
        { agent: raja, target: { floor: 1, x: 13, z: 9 }, expectedRoom: 'bedroom_2' },
        { agent: billie, target: { floor: 0, x: 5, z: 6 }, expectedRoom: 'kitchen' },
        { agent: milo, target: { floor: 1, x: 21, z: 7 }, expectedRoom: 'bedroom_1' },
      ],
      560
    );

    // Wave 2: All 5 swap rooms back across the widened upstairs landing simultaneously!
    runWave(
      [
        { agent: kandy, target: { floor: 1, x: 13, z: 9 }, expectedRoom: 'bedroom_2' },
        { agent: rani, target: { floor: 1, x: 5, z: 5 }, expectedRoom: 'bathroom' },
        { agent: raja, target: { floor: 1, x: 20, z: 5 }, expectedRoom: 'bedroom_1' },
        { agent: billie, target: { floor: 1, x: 13, z: 4 }, expectedRoom: 'landing' },
        { agent: milo, target: { floor: 1, x: 11, z: 3 }, expectedRoom: 'landing' },
      ],
      560
    );
  });
});
