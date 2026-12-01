import { describe, expect, it } from 'vitest';
import { STAIRCASE, tileToWorld } from '../src/config/houseLayout';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { NavGrid } from '../src/sim/NavGrid';
import { getSlotOccupant } from '../src/sim/Occupancy';
import { findSmoothPath, findTilePath, isPathStillValid } from '../src/sim/Pathfinder';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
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

    // Path from Kitchen (7, 3) beside the right corner return to Living Room (11, 3) must detour through archway
    const path = findTilePath(grid, { floor: 0, x: 7, z: 3 }, { floor: 0, x: 11, z: 3 });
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

    // Reject moving coffee table onto reserved staircase bottom landing (10, 2)
    const blockedLanding = world.moveObject('coffee_table_1', 0, 10, 2, 0);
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

  it('places U-shaped fitted kitchen cleanly and routes all 5 household cast tiles', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    const blanket = world.get('milo_blanket_1');
    const cookerRun = world.get('kitchen_cooker_1');
    const sinkWasherRun = world.get('kitchen_sink_washer_1');
    const rightReturn = world.get('kitchen_right_return_1');
    expect(blanket).toBeDefined();
    expect(cookerRun).toBeDefined();
    expect(sinkWasherRun).toBeDefined();
    expect(rightReturn).toBeDefined();
    expect(world.resolveSlots(blanket!, 'dog').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(cookerRun!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(sinkWasherRun!, 'human').length).toBeGreaterThanOrEqual(2);
    expect(world.resolveSlots(rightReturn!, 'human').length).toBeGreaterThanOrEqual(1);
    // Archway right beside the corner return stays fully open & passable
    expect(grid.canStep(0, 9, 5, 10, 5)).toBe(true);
    // Cleared open kitchen center is freely walkable for custom furnishing!
    expect(grid.isWalkable(0, 5, 10)).toBe(true);
    expect(grid.isWalkable(0, 3, 6)).toBe(true);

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

  it('prevents wall/table clipping via world clearance while keeping 1-tile upstairs landing passable', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    // Upstairs top landing (16, 1) must be clear at its tile center, and stairs ascend Left -> Right!
    const topLandingWorld = tileToWorld(STAIRCASE.topLanding.x, STAIRCASE.topLanding.z, 1);
    expect(grid.isWorldPointClear(1, topLandingWorld.x, topLandingWorld.z, 0.16)).toBe(true);
    expect(
      STAIRCASE.climbWaypoints[STAIRCASE.climbWaypoints.length - 1].x
    ).toBeGreaterThan(STAIRCASE.climbWaypoints[0].x);

    // Pushing right against outer West wall (x = 0.08m) must be blocked
    expect(grid.isWorldPointClear(0, 0.08, 3.0, 0.14)).toBe(false);

    // Pushing directly into Coffee Table (X: 18..20 => 9.0..10.5m, Z: 5..6 => 2.5..3.5m) must slide/stay clear
    const outsideTable = { x: 9.75, y: 0, z: 3.75 };
    const intoTable = { x: 9.75, y: 0, z: 3.45 };
    const resolved = grid.resolveWorldMovement(0, outsideTable, intoTable, 0.15);
    expect(resolved.z).toBeGreaterThanOrEqual(3.65);
  });

  it('supports catalog spawn & remove and Billie Bowl Guardian intercepting Milo at cat bowls', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // Place a brand-new Cat Tree and Wrought-Iron Baker's Rack from catalog and remove them cleanly
    const placed = world.placeNew('cat_tree_test', 'cat_tree', 0, 11, 7, 0);
    expect(placed.valid).toBe(true);
    expect(grid.isWalkable(0, 11, 7)).toBe(false);
    const removed = world.removeObject('cat_tree_test');
    expect(removed.valid).toBe(true);
    expect(grid.isWalkable(0, 11, 7)).toBe(true);

    const rackPlaced = world.placeNew('bakers_rack_test', 'bakers_rack', 0, 5, 9, 90);
    expect(rackPlaced.valid).toBe(true);
    expect(world.resolveSlots(world.get('bakers_rack_test')!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.removeObject('bakers_rack_test').valid).toBe(true);

    const drawerPlaced = world.placeNew('rainbow_drawer_test', 'rainbow_wicker_drawer', 0, 14, 2, 0);
    expect(drawerPlaced.valid).toBe(true);
    expect(world.resolveSlots(world.get('rainbow_drawer_test')!, 'cat').length).toBeGreaterThanOrEqual(1);
    expect(world.removeObject('rainbow_drawer_test').valid).toBe(true);

    // Place cat bowls & Milo's bowl from catalog into the empty kitchen to test Billie Bowl Guardian!
    expect(world.placeNew('pet_bowls_test', 'pet_bowls', 0, 4, 12, 0).valid).toBe(true);
    expect(world.placeNew('milo_corner_test', 'milo_corner', 0, 6, 10, 0).valid).toBe(true);

    // Simulate Milo sneaking food from cat bowls -> Billie warns him off!
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 0, x: 5, z: 10 },
      maxSpeed: 1.15,
      radius: 0.18,
      energyLevel: 'chill',
    });
    const milo = new CharacterAgent({
      id: 'milo',
      displayName: 'Milo',
      species: 'dog',
      startTile: { floor: 0, x: 4, z: 10 },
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

    // Step simulation cleanly for ~9 seconds with autonomyEnabled=false on play-chase
    // to verify Billie intercepts Milo at the cat bowls even on direct user commands and cleanly tears down!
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

  it('smoothly walks Kandy and cats DOWN the left-to-right stairs without getting stuck at the bottom', () => {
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
    expect(kandy.walkToTile(grid, { floor: 0, x: 15, z: 7 })).toBe(true);
    expect(billie.walkToTile(grid, { floor: 0, x: 6, z: 7 })).toBe(true);

    // Step 22 seconds of live physics ticks (0.05s) so BOTH walk downstairs sequentially and arrive cleanly!
    for (let i = 0; i < 440; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }

    expect(kandy.floor).toBe(0);
    expect(kandy.path.length).toBe(0);
    expect(kandy.getCurrentTile()).toEqual({ floor: 0, x: 15, z: 7 });

    expect(billie.floor).toBe(0);
    expect(billie.path.length).toBe(0);
    expect(billie.getCurrentTile()).toEqual({ floor: 0, x: 6, z: 7 });
  });

  it('prevents cats and Kandy from claiming or sitting on top of the same furniture slot', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    expect(world.placeNew('pet_bowls_overlap', 'pet_bowls', 0, 4, 11, 0).valid).toBe(true);

    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 16, z: 7 },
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
      startTile: { floor: 0, x: 5, z: 9 },
      maxSpeed: 1.2,
      radius: 0.18,
    });
    const peers = [kandy, rani, raja, billie];

    // 1. Rani claims Navy Armchair -> neither Raja (cat) nor Kandy (human) can claim or snap onto it!
    const armchair = world.get('navy_armchair_1')!;
    const chairSlot = world.resolveSlots(armchair, 'cat')[0];
    expect(rani.goToSlot(grid, chairSlot, peers)).toBe(true);
    // While Rani is still walking toward it (pendingSlot), Raja and Kandy are immediately blocked
    expect(getSlotOccupant(chairSlot, peers, raja.id, true)?.id).toBe('rani');
    expect(raja.goToSlot(grid, chairSlot, peers)).toBe(false);
    expect(kandy.goToSlot(grid, chairSlot, peers)).toBe(false);

    // Step until Rani sits down
    for (let i = 0; i < 60; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }
    expect(rani.state).toBe('sitting');
    expect(rani.getActiveSlot()?.objectId).toBe('navy_armchair_1');

    // Even if Raja bypasses pre-check (simulated arrival race condition), arrival guard blocks stacking!
    expect(raja.goToSlot(grid, chairSlot)).toBe(true);
    for (let i = 0; i < 80; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }
    expect(raja.getActiveSlot()).toBeNull();
    expect(raja.state).toBe('idle');
    expect(
      Math.hypot(raja.position.x - rani.position.x, raja.position.z - rani.position.z)
    ).toBeGreaterThan(0.35);

    // 2. Two distinct Navy Sofa cushions CAN be shared by Kandy (Left) + Raja (Right), while Billie is blocked from both
    const sofa = world.get('navy_sofa_1')!;
    const sofaSlots = world.resolveSlots(sofa, 'human');
    expect(sofaSlots.length).toBe(2);
    expect(kandy.goToSlot(grid, sofaSlots[0], peers)).toBe(true);
    expect(raja.goToSlot(grid, sofaSlots[1], peers)).toBe(true);
    expect(billie.goToSlot(grid, sofaSlots[0], peers)).toBe(false);
    expect(billie.goToSlot(grid, sofaSlots[1], peers)).toBe(false);

    // 3. Cross-species anchor conflict: Billie eating at cat bowls blocks Kandy's overlapping refill_bowl slot!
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
      startTile: { floor: 0, x: 5, z: 7 },
      maxSpeed: 1.35,
      radius: 0.17,
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 3, z: 7 },
      maxSpeed: 2.0,
      radius: 0.16,
    });
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 7, z: 7 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const peers = [rani, raja, kandy];

    // Command both Raja and Kandy directly onto Rani's exact occupied floor tile (5, 7)
    expect(raja.walkToTile(grid, { floor: 0, x: 5, z: 7 }, 'Walk', peers)).toBe(true);
    expect(kandy.walkToTile(grid, { floor: 0, x: 5, z: 7 }, 'Walk', peers)).toBe(true);

    for (let i = 0; i < 120; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
    }

    // All three must finish cleanly separated without overlapping each other!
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

    // 1. Open-idle tile validation: rejects perimeter walls, bath-adjacent tiles, and furniture corners
    expect(grid.isOpenIdleTile(0, 0, 10)).toBe(false); // West exterior wall
    expect(grid.isOpenIdleTile(1, 2, 2)).toBe(false); // Directly in front of bathtub (X:0..3, Z:0..1)
    expect(grid.isOpenIdleTile(1, 4, 2)).toBe(false); // Diagonally touching bathtub & sink
    expect(grid.isOpenIdleTile(1, 5, 5)).toBe(true); // Open Bathroom center
    expect(grid.isOpenIdleTile(0, 5, 8)).toBe(true); // Open Kitchen center

    // 2. After finishing a shower at the Bathtub, Kandy steps away to an open Bathroom spot (never idling staring at the bath!)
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

    // Step until Kandy reaches the bathtub, finishes the shower, and steps into his idle spot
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

    // 3. A cat placed near the West wall staring directly into the wall smoothly turns around into open room space!
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 1, z: 10 },
      maxSpeed: 1.35,
      radius: 0.17,
    });
    rani.yaw = -Math.PI / 2; // Staring directly West into outer wall!
    expect(rani.measureSightlineDepth(grid, rani.yaw)).toBeLessThan(0.9);
    for (let i = 0; i < 40; i++) {
      rani.update(0.05, grid, world, [rani], false);
    }
    expect(rani.measureSightlineDepth(grid, rani.yaw)).toBeGreaterThanOrEqual(1.48);
  });

  it('prevents Kandy and Raja from shuddering or pushing heads into the wall when crossing at bottom of stairs', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // Kandy starts right near the bottom of stairs heading UP while Raja starts upstairs heading DOWN,
    // and Billie also queues at the bottom of stairs heading UP!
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
      startTile: { floor: 1, x: 16, z: 1 },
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
    const peers = [raja, kandy, billie];

    expect(raja.walkToTile(grid, { floor: 0, x: 15, z: 7 }, 'Downstairs', peers)).toBe(true);
    expect(kandy.walkToTile(grid, { floor: 1, x: 14, z: 7 }, 'Upstairs', peers)).toBe(true);
    expect(billie.walkToTile(grid, { floor: 1, x: 12, z: 5 }, 'Upstairs', peers)).toBe(true);

    // Also test NavGrid.resolveWorldMovement never lets peer push shove a cat deeper into the dividing wall (x = 5.07m)
    const nearWallFrom = { x: 5.21, y: 0, z: 1.25 };
    const pushedIntoWall = { x: 5.05, y: 0, z: 1.25 };
    const clamped = grid.resolveWorldMovement(0, nearWallFrom, pushedIntoWall, 0.14);
    expect(clamped.x).toBeGreaterThanOrEqual(nearWallFrom.x);

    // Step 26 seconds of live simulation — ALL 3 must cross the bottom of the stairs cleanly with ZERO head-in-wall!
    let minRajaXNearDividingWall = Infinity;
    for (let i = 0; i < 520; i++) {
      for (const p of peers) p.update(0.05, grid, world, peers, false);
      if (raja.floor === 0 && !raja.onStairs && raja.position.z < 2.5 && raja.position.x >= 5.0) {
        minRajaXNearDividingWall = Math.min(minRajaXNearDividingWall, raja.position.x);
      }
    }

    // Raja must arrive downstairs cleanly and never be shoved into the X=10 (x=5.07m) dividing wall!
    expect(raja.floor).toBe(0);
    expect(raja.path.length).toBe(0);
    expect(minRajaXNearDividingWall).toBeGreaterThanOrEqual(5.19);

    // Kandy and Billie must BOTH cleanly finish climbing upstairs without getting stuck or shuddering!
    expect(kandy.floor).toBe(1);
    expect(kandy.path.length).toBe(0);
    expect(billie.floor).toBe(1);
    expect(billie.path.length).toBe(0);
  });
});
