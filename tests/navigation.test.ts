import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  GRID_DEPTH,
  GRID_WIDTH,
  LIVING_CHIMNEY_BREAST,
  STAIRCASE,
  TILE_SIZE,
  WALL_SEGMENTS,
  WALL_THICKNESS,
  getRoomAtTile,
  isInsideHouse,
  tileToWorld,
  type RoomId,
  type TileCoord,
} from '../src/config/houseLayout';
import { OBJECT_CATALOG, type RotationDeg } from '../src/config/objectCatalog';
import { buildStylizedFurnitureMesh } from '../src/render/FurnitureMesh';
import { buildBakersRackMesh } from '../src/render/models/bakersRack';
import {
  BAMBU_SPOOL_HEIGHT,
  buildBambuP2SPrinterMesh,
  buildBambuSpoolMesh,
} from '../src/render/models/bambuPrinter';
import {
  buildAlcoveMakerShelvesMesh,
  buildMakerPegboardMesh,
} from '../src/render/models/makerAlcove';
import {
  buildDysonFanMesh,
  buildTerracottaPotMesh,
} from '../src/render/models/livingRoomAccents';
import {
  buildSihooOfficeChairMesh,
  buildStripedYellowChairMesh,
} from '../src/render/models/livingRoomChairs';
import { buildPcPedestalDeskMesh } from '../src/render/models/pcPedestalDesk';
import {
  buildMarvelHeroDresserMesh,
  buildMjolnirFilingCabinetMesh,
  buildPhotoFridgeFreezerMesh,
} from '../src/render/models/marvelCollectorFurniture';
import {
  buildStairCornerDividerWall,
  buildStairCornerNorthWall,
} from '../src/render/models/stairCornerDisplay';
import {
  buildBackDoorAssembly,
  buildFrontDoorAssembly,
} from '../src/render/models/exteriorDoors';
import { buildCatKeyHoldersAssembly } from '../src/render/models/catKeyHolders';
import { buildBathroomRadiatorMesh } from '../src/render/models/bathroomSuite';
import {
  buildWhiteClosedWardrobeMesh,
  buildWhiteOpenWardrobeMesh,
} from '../src/render/models/bedroomSuite';
import { buildOakWhiteDresserMesh } from '../src/render/models/oakWhiteDresser';
import { buildMarvelBakersRackMesh } from '../src/render/models/marvelBakersRack';
import { buildWickerRainbowDrawerMesh } from '../src/render/models/wickerRainbowDrawer';
import { buildWroughtIronCoffeeTableMesh } from '../src/render/models/wroughtIronCoffeeTable';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { getCharacterEnvelope } from '../src/sim/CharacterBounds';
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

    // Kitchen fixtures + Living Room Sofa & Armchair + 4 Bathroom defaults + Bedroom 1 Chest, Bed & 2 Alcove Wardrobes
    expect(world.get('kitchen_cooker_1')).toBeDefined();
    expect(world.get('kitchen_sink_washer_1')).toBeDefined();
    expect(world.get('kitchen_right_return_1')).toBeDefined();
    expect(world.get('navy_sofa_1')).toMatchObject({ floor: 0, x: 14, z: 12, rotation: 0 });
    expect(world.get('navy_armchair_1')).toMatchObject({ floor: 0, x: 11, z: 9, rotation: 0 });
    expect(world.get('rustic_iron_coffee_table_1')).toMatchObject({ floor: 0, x: 15, z: 9, rotation: 0 });
    expect(OBJECT_CATALOG.rustic_iron_coffee_table).toBeDefined();
    expect(OBJECT_CATALOG.rustic_iron_coffee_table.movable).toBe(true);
    // Clear walk-around space on ALL 4 sides of the centered coffee table (between sofa, armchair, & open floor!)
    expect(grid.isWalkable(0, 16, 11)).toBe(true); // South aisle between sofa & coffee table!
    expect(grid.isWalkable(0, 14, 10)).toBe(true); // West aisle between armchair & coffee table!
    expect(grid.isWalkable(0, 18, 10)).toBe(true); // East open floor!
    expect(grid.isWalkable(0, 16, 8)).toBe(true); // North open floor!
    expect(world.resolveSlots(world.get('navy_sofa_1')!, 'human').length).toBe(3);
    expect(world.resolveSlots(world.get('navy_armchair_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('rustic_iron_coffee_table_1')!, 'human').length).toBe(1);
    expect(world.get('bathroom_sink_1')).toBeDefined();
    expect(world.get('bathtub_1')).toBeDefined();
    expect(world.get('toilet_1')).toBeDefined();
    expect(world.get('bathroom_radiator_1')).toBeDefined();
    expect(world.get('oak_white_dresser_1')).toBeDefined();
    expect(world.get('double_bed_1')).toBeDefined();
    expect(world.get('white_open_wardrobe_1')).toBeDefined();
    expect(world.get('white_closed_wardrobe_1')).toBeDefined();
    expect(world.get('terracotta_pot_1')).toMatchObject({ floor: 0, x: 16, z: 0, rotation: 0 });
    expect(world.get('dyson_fan_1')).toMatchObject({ floor: 0, x: 17, z: 0, rotation: 0 });
    expect(world.get('marvel_bakers_rack_1')).toMatchObject({ floor: 0, x: 18, z: 0, rotation: 0 });
    expect(world.get('marvel_hero_dresser_1')).toMatchObject({ floor: 0, x: 20, z: 0, rotation: 0 });
    expect(world.get('mjolnir_filing_cabinet_1')).toMatchObject({ floor: 0, x: 22, z: 0, rotation: 0 });
    expect(world.get('photo_fridge_freezer_1')).toMatchObject({ floor: 0, x: 10, z: 12, rotation: 180 });
    expect(world.get('striped_yellow_chair_1')).toMatchObject({ floor: 0, x: 24, z: 6, rotation: 90 });
    expect(world.get('striped_yellow_chair_2')).toMatchObject({ floor: 0, x: 24, z: 10, rotation: 90 });
    expect(world.get('pc_pedestal_desk_1')).toMatchObject({ floor: 0, x: 22, z: 7, rotation: 90 });
    expect(world.get('sihoo_office_chair_1')).toMatchObject({ floor: 0, x: 21, z: 8, rotation: 270 });
    expect(OBJECT_CATALOG.terracotta_pot).toBeDefined();
    expect(OBJECT_CATALOG.dyson_fan).toBeDefined();
    expect(OBJECT_CATALOG.marvel_hero_dresser).toBeDefined();
    expect(OBJECT_CATALOG.mjolnir_filing_cabinet).toBeDefined();
    expect(OBJECT_CATALOG.photo_fridge_freezer).toBeDefined();
    expect(OBJECT_CATALOG.pc_pedestal_desk).toMatchObject({ category: 'table', movable: true });
    expect(OBJECT_CATALOG.sihoo_office_chair).toMatchObject({ category: 'seating', movable: true });
    expect(OBJECT_CATALOG.striped_yellow_chair).toMatchObject({ category: 'seating', movable: true });
    expect(world.resolveSlots(world.get('terracotta_pot_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('dyson_fan_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('marvel_hero_dresser_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('mjolnir_filing_cabinet_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('photo_fridge_freezer_1')!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(world.get('striped_yellow_chair_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('striped_yellow_chair_2')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('pc_pedestal_desk_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('pc_pedestal_desk_1')!, 'cat').length).toBe(1);
    expect(world.resolveSlots(world.get('sihoo_office_chair_1')!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.get('rainbow_wicker_drawer_1')).toMatchObject({ floor: 0, x: 19, z: 12, rotation: 180 });
    expect(OBJECT_CATALOG.bakers_rack).toBeDefined();
    expect(OBJECT_CATALOG.marvel_bakers_rack).toBeDefined();
    expect(OBJECT_CATALOG.marvel_bakers_rack.movable).toBe(true);
    expect(OBJECT_CATALOG.rainbow_wicker_drawer).toBeDefined();
    // Living Room white chimney breast (X: 19..21, Z: 13) is solid non-walkable architecture & rejects placement!
    expect(LIVING_CHIMNEY_BREAST).toEqual({ floor: 0, x: 19, z: 13, w: 3, h: 1 });
    expect(grid.isWalkable(0, 19, 13)).toBe(false);
    expect(grid.isWalkable(0, 20, 13)).toBe(false);
    expect(grid.isWalkable(0, 21, 13)).toBe(false);
    expect(world.placeNew('chimney_overlap_test', 'houseplant', 0, 20, 13, 0).valid).toBe(false);
    expect(world.resolveSlots(world.get('rainbow_wicker_drawer_1')!, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(world.get('rainbow_wicker_drawer_1')!, 'cat').length).toBeGreaterThanOrEqual(1);

    // South-East corner Bambu Lab P2S + AMS 2 printer & stack of 6 individual pick-up-able Bambu spools!
    expect(OBJECT_CATALOG.bambu_p2s_printer).toBeDefined();
    expect(OBJECT_CATALOG.bambu_p2s_printer.movable).toBe(true);
    expect(OBJECT_CATALOG.bambu_spool).toBeDefined();
    expect(OBJECT_CATALOG.bambu_spool.movable).toBe(true);
    expect(OBJECT_CATALOG.bambu_spool.stackable).toBe(true);
    expect(OBJECT_CATALOG.bambu_spool.pickupable).toBe(true);
    expect(world.get('bambu_p2s_printer_1')).toMatchObject({ floor: 0, x: 24, z: 13, rotation: 180 });
    expect(world.resolveSlots(world.get('bambu_p2s_printer_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('bambu_p2s_printer_1')!, 'cat').length).toBe(1);

    const spoolStack = world.getStackAt(0, 23, 13);
    expect(spoolStack.length).toBe(6);
    expect(spoolStack.map((s) => s.colorHex)).toEqual([
      0xf4f5f7, // White (bottom)
      0xf97316, // Orange
      0x22a847, // Green
      0xf2cb1d, // Yellow
      0x1d63c6, // Blue
      0xdc2626, // Red (top!)
    ]);
    for (let i = 0; i < 6; i++) {
      expect(spoolStack[i].stackLevel).toBe(i);
      expect(world.getWorldCenter(spoolStack[i]).y).toBeCloseTo(i * BAMBU_SPOOL_HEIGHT, 5);
      // Only the top spool exposes interaction slots!
      const slots = world.resolveSlots(spoolStack[i], 'human');
      expect(slots.length).toBe(i === 5 ? 1 : 0);
    }

    // Wall-mounted 3-Tier Maker Alcove Shelves (above SE printer/spools) & East-wall SKÅDIS Pegboard!
    expect(OBJECT_CATALOG.alcove_maker_shelves).toBeDefined();
    expect(OBJECT_CATALOG.alcove_maker_shelves.wallMounted).toBe(true);
    expect(OBJECT_CATALOG.maker_pegboard).toBeDefined();
    expect(OBJECT_CATALOG.maker_pegboard.wallMounted).toBe(true);
    expect(world.get('alcove_maker_shelves_1')).toMatchObject({ floor: 0, x: 22, z: 13, rotation: 180 });
    expect(world.get('maker_pegboard_1')).toMatchObject({ floor: 0, x: 24, z: 11, rotation: 90 });
    // Pegboard hangs high on East wall so floor tiles (24, 11..12) remain walkable to reach the 3D printer!
    expect(grid.isWalkable(0, 24, 11)).toBe(true);
    expect(grid.isWalkable(0, 24, 12)).toBe(true);
    expect(world.resolveSlots(world.get('alcove_maker_shelves_1')!, 'human').length).toBe(1);
    expect(world.resolveSlots(world.get('maker_pegboard_1')!, 'human').length).toBe(1);
    // Reject placing a second wall-mounted item directly overlapping an existing wall-mounted item!
    expect(world.placeNew('pegboard_overlap', 'maker_pegboard', 0, 24, 11, 90).valid).toBe(false);

    expect(world.getAll().filter((o) => o.floor === 1).length).toBe(8);
    expect(world.getAll().length).toBe(34);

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
      { floor: 0, x: 15, z: 6 }, // Raja
      { floor: 0, x: 5, z: 6 }, // Billie
      { floor: 0, x: 19, z: 7 }, // Milo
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

    // Pushing into Navy Sofa (X: 14..18 => 7.0..9.5m, Z: 12..13 => 6.0..7.0m) must slide/stay clear
    expect(world.get('navy_sofa_1')).toBeDefined();
    const outsideSofa = { x: 8.25, y: 0, z: 5.75 };
    const intoSofa = { x: 8.25, y: 0, z: 5.96 };
    const resolved = grid.resolveWorldMovement(0, outsideSofa, intoSofa, 0.15);
    expect(resolved.z).toBeLessThanOrEqual(5.85);
  });

  it('connects ALL 6 rooms (30 directed pairs) with zero wall-cutting along every sampled smooth segment', () => {
    const grid = new NavGrid();
    new WorldRegistry(grid, true);

    const roomCenters: Array<{ room: RoomId; tile: TileCoord }> = [
      { room: 'kitchen', tile: { floor: 0, x: 5, z: 6 } },
      { room: 'living_room', tile: { floor: 0, x: 17, z: 6 } },
      { room: 'bathroom', tile: { floor: 1, x: 5, z: 5 } },
      { room: 'landing', tile: { floor: 1, x: 16, z: 2 } },
      { room: 'bedroom_1', tile: { floor: 1, x: 20, z: 4 } },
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

    // 2. All THREE distinct Navy Leather Recliner Sofa bays (Left, Center, Right) can be shared simultaneously,
    //    while Billie is blocked from stealing any of the 3 occupied cushions!
    const sofa = world.get('navy_sofa_1')!;
    const sofaSlots = world.resolveSlots(sofa, 'human');
    expect(sofaSlots.length).toBe(3);
    expect(kandy.goToSlot(grid, sofaSlots[0], peers)).toBe(true);
    expect(raja.goToSlot(grid, sofaSlots[1], peers)).toBe(true);
    expect(billie.goToSlot(grid, sofaSlots[2], peers)).toBe(true);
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
    expect(grid.isOpenIdleTile(1, 20, 4)).toBe(true); // Open Bedroom 1 north walking area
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
      startTile: { floor: 0, x: 24, z: 3 },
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
      startTile: { floor: 0, x: 15, z: 6 },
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
      startTile: { floor: 0, x: 19, z: 7 },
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

          // Oriented head/nose/halo boundary check: NO character's head may cross any solid wall!
          const env = getCharacterEnvelope(a.species);
          const noseX = a.position.x + Math.sin(a.yaw) * env.forwardReach;
          const noseZ = a.position.z + Math.cos(a.yaw) * env.forwardReach;
          expect(
            grid.doesSegmentHitWall(a.floor, a.position.x, a.position.z, noseX, noseZ),
            `${a.id} head/nose clipped wall at tick ${tick} floor ${a.floor} pos=(${a.position.x.toFixed(2)},${a.position.z.toFixed(2)}) yaw=${a.yaw.toFixed(2)}`
          ).toBe(false);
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

    // Session 1: user adds a Cat Tree & Double Bed (in Bedroom 2), moves Sofa & Radiator, AND deletes the Living Room armchair!
    const grid1 = new NavGrid();
    const world1 = new WorldRegistry(grid1, true);
    expect(world1.placeNew('cat_tree_custom_1', 'cat_tree', 0, 22, 11, 0).valid).toBe(true);
    expect(world1.placeNew('double_bed_custom_2', 'double_bed', 1, 11, 7, 0).valid).toBe(true);
    expect(world1.moveObject('bathroom_radiator_1', 1, 5, 9, 180).valid).toBe(true);
    expect(world1.moveObject('navy_sofa_1', 0, 13, 12, 0).valid).toBe(true);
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
    expect(world2.get('navy_sofa_1')?.x).toBe(13);
    expect(world2.get('navy_sofa_1')?.z).toBe(12);
    expect(world2.get('navy_armchair_1')).toBeUndefined(); // Deletion persisted!
    expect(grid2.isWalkable(0, 11, 10)).toBe(true); // Old armchair footprint is now walkable!
    expect(grid2.isWalkable(1, 11, 7)).toBe(false); // Newly added Double Bed blocks its tiles!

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

    // Bedroom 1 East window: 1/5th thinner (3.2 tiles = 1.6m) & shifted +1.0m right (8.4..11.6, center 10.0), Georgian 6-over-6 panes + blinds!
    const wallById = new Map(WALL_SEGMENTS.map((w) => [w.id, w]));
    const bedWin = wallById.get('f1_east_bed1')?.openings?.[0];
    expect(bedWin?.start).toBeCloseTo(8.4, 5);
    expect(bedWin?.end).toBeCloseTo(11.6, 5);
    expect((bedWin!.end - bedWin!.start) * TILE_SIZE).toBeCloseTo(1.6, 5);
    expect(((bedWin!.start + bedWin!.end) / 2) * TILE_SIZE).toBeCloseTo(5.0, 5);
    expect(bedWin?.paneLayout).toBe('georgian_grid');
    expect(bedWin?.blindsTopQuarter).toBe(true);

    // Living Room East front window: positioned right beside the SKÅDIS pegboard, Georgian 6-over-6 panes + white blinds 1/5 down!
    const livingEastWin = wallById.get('f0_east_living')?.openings?.find((op) => op.kind === 'window');
    expect(livingEastWin?.start).toBeCloseTo(6.8, 5);
    expect(livingEastWin?.end).toBeCloseTo(10.8, 5);
    expect(livingEastWin?.paneLayout).toBe('georgian_grid');
    expect(livingEastWin?.blindsTopQuarter).toBe(true);
    expect(livingEastWin?.blindsDropFraction).toBeCloseTo(0.2, 5);
    expect(livingEastWin?.blindsColor).toBe(0xfafaf8);

    // Bathroom West window: single pane with frosted privacy glass
    const bathWin = wallById.get('f1_west_bath')?.openings?.[0];
    expect(bathWin?.paneLayout).toBe('single');
    expect(bathWin?.frosted).toBe(true);

    // Living Room West window near Kitchen: matches Bedroom 1 top-third style with white blinds & white frame
    const livingNearKitchenWin = wallById.get('f0_stepout_west')?.openings?.[0];
    expect(livingNearKitchenWin?.paneLayout).toBe('top_third');
    expect(livingNearKitchenWin?.blindsTopQuarter).toBe(true);
    expect(livingNearKitchenWin?.blindsColor).toBe(0xfafaf8);

    // Bedroom 2 West window: matches Bedroom 1 top-third style with warm brown blinds & white frame
    const bed2Win = wallById.get('f1_stepout_west')?.openings?.[0];
    expect(bed2Win?.paneLayout).toBe('top_third');
    expect(bed2Win?.blindsTopQuarter).toBe(true);
    expect(bed2Win?.blindsColor).toBe(0x6e472b);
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
        { agent: milo, target: { floor: 1, x: 21, z: 5 }, expectedRoom: 'bedroom_1' },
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

  it('places the Bedroom 1 South-wall bed & flanking alcove wardrobes cleanly, provides store shelves, and keeps both bed aisles walkable', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // 1. All 4 Bedroom South-wall store items exist under 'bedroom' and are movable
    for (const defId of [
      'double_bed',
      'white_closed_wardrobe',
      'white_open_wardrobe',
      'bedroom_twin_shelves',
    ]) {
      const def = OBJECT_CATALOG[defId];
      expect(def, `Catalog should include ${defId}`).toBeDefined();
      expect(def.category).toBe('bedroom');
      expect(def.movable).toBe(true);
    }

    // 2. Verify South-wall Bedroom 1 placements (West open wardrobe, elongated 4x7 center double bed, East closed wardrobe)
    expect(OBJECT_CATALOG.double_bed.footprint).toEqual({ w: 4, h: 7 });
    expect(world.get('white_open_wardrobe_1')).toMatchObject({ floor: 1, x: 17, z: 13, rotation: 180 });
    expect(world.get('double_bed_1')).toMatchObject({ floor: 1, x: 19, z: 7, rotation: 180 });
    expect(world.get('white_closed_wardrobe_1')).toMatchObject({ floor: 1, x: 23, z: 13, rotation: 180 });

    // Both 1.0m walking aisles flanking the elongated bed remain walkable all the way to the alcove wardrobes!
    expect(grid.isWalkable(1, 17, 9)).toBe(true);
    expect(grid.isWalkable(1, 18, 12)).toBe(true);
    expect(grid.isWalkable(1, 23, 9)).toBe(true);
    expect(grid.isWalkable(1, 24, 12)).toBe(true);

    // Kandy's rest_bed anchor aligns his head dead-center on the left slate-blue pillow (never clipping headboard/wall!)
    // For double_bed_1 (x=19..22, z=7..13, rot=180°): South wall is Z=7.00m, leather headboard front is Z=6.816m,
    // left pillow center is (X=10.90m, Z=6.54m), and bed duvet foot is Z=3.73m.
    // During Kandy's nap clip (facingYaw=-PI), skull center is at anchorZ + 1.054m, hair top at +1.235m, soles at -0.653m.
    const kandyBedSlot = world.resolveSlots(world.get('double_bed_1')!, 'human')[0];
    expect(kandyBedSlot).toBeDefined();
    const headCenterX = kandyBedSlot.anchorPos.x;
    const headCenterZ = kandyBedSlot.anchorPos.z + 1.054;
    const hairTopZ = kandyBedSlot.anchorPos.z + 1.235;
    const feetZ = kandyBedSlot.anchorPos.z - 0.653;
    expect(Math.abs(headCenterX - 10.9)).toBeLessThan(0.05);
    expect(Math.abs(headCenterZ - 6.54)).toBeLessThan(0.05);
    expect(hairTopZ).toBeLessThan(6.8); // Clean clearance in front of leather headboard (6.816m) & South wall (7.00m)!
    expect(feetZ).toBeGreaterThan(4.0); // Feet comfortably on plum duvet well inside foot of bed (3.73m)!

    // Kandy can route from Downstairs to Bed & BOTH Alcove Wardrobes; cats can route to nap on duvet!
    for (const id of ['double_bed_1', 'white_open_wardrobe_1', 'white_closed_wardrobe_1']) {
      const slots = world.resolveSlots(world.get(id)!, 'human');
      expect(slots.length).toBeGreaterThanOrEqual(1);
      expect(findSmoothPath(grid, { floor: 0, x: 17, z: 6 }, slots[0].approachTile)).not.toBeNull();
    }
    const catBedSlots = world.resolveSlots(world.get('double_bed_1')!, 'cat');
    expect(catBedSlots.length).toBe(1);
    expect(findSmoothPath(grid, { floor: 0, x: 5, z: 6 }, catBedSlots[0].approachTile)).not.toBeNull();

    // Standalone Twin Floating Wall Shelves from the store can be placed cleanly on another bedroom wall!
    expect(world.placeNew('shelves_bed2', 'bedroom_twin_shelves', 1, 11, 13, 180).valid).toBe(true);
    expect(world.removeObject('shelves_bed2').valid).toBe(true);

    // Existing saved V1.25/V1.26 double_bed_1 at z=10 cleanly migrates to z=7 on load so it stays flush on South wall!
    const migStore = new Map<string, string>();
    const mockMigStorage = {
      get length() {
        return migStore.size;
      },
      clear: () => migStore.clear(),
      getItem: (k: string) => migStore.get(k) ?? null,
      key: (i: number) => [...migStore.keys()][i] ?? null,
      removeItem: (k: string) => {
        migStore.delete(k);
      },
      setItem: (k: string, v: string) => {
        migStore.set(k, v);
      },
    } as Storage;
    mockMigStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 10, rotation: 180 },
        ],
        appliedMigrations: ['v1.25_bedroom_bed', 'v1.26_fix_south_radiator_rot'],
      })
    );
    const migratedBed = loadLayoutPlacements(mockMigStorage)!;
    expect(migratedBed.find((p) => p.instanceId === 'double_bed_1')).toMatchObject({
      floor: 1,
      x: 19,
      z: 7,
      rotation: 180,
    });
  });

  it('globally blocks interaction slots behind wall-facing furniture so characters NEVER float outside walls or clip through furniture', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    // 1. Every single resolved slot on EVERY default object must lie strictly inside the L-shaped house
    //    with safe wall clearance (never floating outside walls or behind furniture!)
    for (const obj of world.getAll()) {
      for (const slot of world.resolveSlots(obj)) {
        expect(
          isInsideHouse(slot.approachTile.x, slot.approachTile.z),
          `${obj.instanceId}:${slot.slotId} approach inside house`
        ).toBe(true);
        const atx = Math.floor(slot.anchorPos.x / TILE_SIZE);
        const atz = Math.floor(slot.anchorPos.z / TILE_SIZE);
        expect(
          isInsideHouse(atx, atz),
          `${obj.instanceId}:${slot.slotId} anchor inside house`
        ).toBe(true);
        expect(
          grid.getWallClearanceDistance(slot.approachTile.floor, slot.anchorPos.x, slot.anchorPos.z),
          `${obj.instanceId}:${slot.slotId} wall clearance`
        ).toBeGreaterThanOrEqual(0.12);
      }
    }

    // 2. Backwards Bathroom Radiator on South wall (z=9, rotation=0° -> front faces OUT over back patio!)
    //    MUST resolve ZERO slots so neither Kandy nor cats can ever float behind it!
    expect(world.placeNew('rad_backwards', 'bathroom_radiator', 1, 6, 9, 0).valid).toBe(true);
    expect(world.resolveSlots(world.get('rad_backwards')!).length).toBe(0);
    // Rotating it 180° to face North into the Bathroom immediately makes BOTH human & cat slots valid inside floor 1!
    expect(world.moveObject('rad_backwards', 1, 6, 9, 180).valid).toBe(true);
    const fixedRadSlots = world.resolveSlots(world.get('rad_backwards')!);
    expect(fixedRadSlots.length).toBe(2);
    for (const s of fixedRadSlots) {
      expect(s.approachTile.z).toBe(8);
      expect(s.anchorPos.z).toBeLessThan(4.5); // Strictly inside Bathroom floor, never >= 5.0m!
    }

    // 3. Backwards Wardrobe facing East into Bedroom 1 exterior wall -> ZERO slots!
    expect(world.placeNew('wardrobe_backwards', 'white_closed_wardrobe', 1, 24, 5, 270).valid).toBe(true);
    expect(world.resolveSlots(world.get('wardrobe_backwards')!).length).toBe(0);

    // 4. Backwards Dresser facing West INTO an interior dividing wall (Bedroom 2 West wall X=10, Z=7..9) -> ZERO slots!
    expect(world.placeNew('dresser_into_wall', 'oak_white_dresser', 1, 10, 7, 90).valid).toBe(true);
    expect(world.resolveSlots(world.get('dresser_into_wall')!).length).toBe(0);

    // 5. Backwards Sofa placed along South Living Room wall (West of chimney breast) facing South (180°) -> ZERO slots!
    expect(world.moveObject('navy_sofa_1', 0, 14, 12, 180).valid).toBe(true);
    expect(world.resolveSlots(world.get('navy_sofa_1')!).length).toBe(0);

    // 6. LayoutStorage one-time migrations auto-fix a backwards South-wall Bathroom radiator (rot 0° -> 180°),
    //    shift an existing V1.37 rainbow_wicker_drawer at (21, 13) forward against the white chimney breast (19, 12),
    //    AND shift default V1.41 navy_sofa (15,9) & navy_armchair (12,5) against the South wall (14,12) & (11,8)!
    const store = new Map<string, string>();
    const mockStorage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => [...store.keys()][i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    } as Storage;
    mockStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'bathroom_radiator_custom_1', defId: 'bathroom_radiator', floor: 1, x: 3, z: 9, rotation: 0 },
          { instanceId: 'rainbow_wicker_drawer_1', defId: 'rainbow_wicker_drawer', floor: 0, x: 21, z: 13, rotation: 180 },
          { instanceId: 'navy_sofa_1', defId: 'navy_sofa', floor: 0, x: 15, z: 9, rotation: 0 },
          { instanceId: 'navy_armchair_1', defId: 'navy_armchair', floor: 0, x: 12, z: 5, rotation: 0 },
          { instanceId: 'dyson_fan_1', defId: 'dyson_fan', floor: 0, x: 16, z: 0, rotation: 0 },
          { instanceId: 'terracotta_pot_1', defId: 'terracotta_pot', floor: 0, x: 17, z: 0, rotation: 0 },
          { instanceId: 'photo_fridge_freezer_1', defId: 'photo_fridge_freezer', floor: 0, x: 10, z: 12, rotation: 270 },
        ],
      })
    );
    const healed = loadLayoutPlacements(mockStorage)!;
    expect(healed.find((p) => p.instanceId === 'bathroom_radiator_custom_1')?.rotation).toBe(180);
    expect(healed.find((p) => p.instanceId === 'rainbow_wicker_drawer_1')).toMatchObject({
      floor: 0,
      x: 19,
      z: 12,
      rotation: 180,
    });
    expect(healed.find((p) => p.instanceId === 'navy_sofa_1')).toMatchObject({
      floor: 0,
      x: 14,
      z: 12,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'navy_armchair_1')).toMatchObject({
      floor: 0,
      x: 11,
      z: 9,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'photo_fridge_freezer_1')).toMatchObject({
      floor: 0,
      x: 10,
      z: 12,
      rotation: 180,
    });
    expect(healed.find((p) => p.instanceId === 'terracotta_pot_1')).toMatchObject({
      floor: 0,
      x: 16,
      z: 0,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'dyson_fan_1')).toMatchObject({
      floor: 0,
      x: 17,
      z: 0,
      rotation: 0,
    });
    expect(healed.filter((p) => p.defId === 'striped_yellow_chair').length).toBe(2);
    expect(healed.find((p) => p.instanceId === 'striped_yellow_chair_1')).toMatchObject({
      floor: 0,
      x: 24,
      z: 6,
      rotation: 90,
    });
    expect(healed.find((p) => p.instanceId === 'striped_yellow_chair_2')).toMatchObject({
      floor: 0,
      x: 24,
      z: 10,
      rotation: 90,
    });
    expect(healed.find((p) => p.instanceId === 'pc_pedestal_desk_1')).toMatchObject({
      floor: 0,
      x: 22,
      z: 7,
      rotation: 90,
    });
    expect(healed.find((p) => p.instanceId === 'sihoo_office_chair_1')).toMatchObject({
      floor: 0,
      x: 21,
      z: 8,
      rotation: 270,
    });
  });

  it('prevents Billie and all characters from clipping heads/noses/halos into Bedroom door walls, Bedroom drawers, or ANY furniture/wall boundary', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const catEnv = getCharacterEnvelope('cat');

    // 1. Verify custom 3D furniture meshes stay strictly inside their tile depth bounds (zero protruding knobs/cornice!)
    const dresserBox = new THREE.Box3().setFromObject(buildOakWhiteDresserMesh(3, 1));
    expect(dresserBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.002);
    const closedWardrobeBox = new THREE.Box3().setFromObject(buildWhiteClosedWardrobeMesh(2, 1));
    expect(closedWardrobeBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    const openWardrobeBox = new THREE.Box3().setFromObject(buildWhiteOpenWardrobeMesh(2, 1));
    expect(openWardrobeBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    const radiatorBox = new THREE.Box3().setFromObject(buildBathroomRadiatorMesh(2, 1));
    expect(radiatorBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.002);
    // Wall inner face is at -TILE_SIZE/2 + WALL_THICKNESS/2 = -0.18m; skirting board is -0.1675m!
    // Baker's racks & Wicker Rainbow Drawer must sit cleanly in front of BOTH wall & skirting board AND inside +0.25m!
    const skirtingInnerZ = -TILE_SIZE / 2 + WALL_THICKNESS / 2 + 0.0125;
    const bakersRackBox = new THREE.Box3().setFromObject(buildBakersRackMesh());
    expect(bakersRackBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(bakersRackBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    const marvelRackBox = new THREE.Box3().setFromObject(buildMarvelBakersRackMesh());
    expect(marvelRackBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(marvelRackBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    const rainbowDrawerBox = new THREE.Box3().setFromObject(buildWickerRainbowDrawerMesh());
    expect(rainbowDrawerBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(rainbowDrawerBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    // SE corner Bambu Lab P2S + AMS 2 & individual Bambu Spool must clear BOTH side & back skirting boards!
    const printerBox = new THREE.Box3().setFromObject(buildBambuP2SPrinterMesh());
    expect(printerBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(printerBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(printerBox.min.x).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(printerBox.max.x).toBeLessThanOrEqual(-skirtingInnerZ);
    const spoolBox = new THREE.Box3().setFromObject(buildBambuSpoolMesh(0xdc2626));
    expect(spoolBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(spoolBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(spoolBox.min.x).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(spoolBox.max.x).toBeLessThanOrEqual(-skirtingInnerZ);
    // Wall-mounted Alcove Maker Shelves & East-wall SKÅDIS Pegboard clear the wall face (-0.18m),
    // stay strictly above the 0.67m Bambu Lab P2S + AMS 2 printer, and stay inside +0.25m & alcove bounds!
    const wallPlasterZ = -TILE_SIZE / 2 + WALL_THICKNESS / 2;
    const shelvesBox = new THREE.Box3().setFromObject(buildAlcoveMakerShelvesMesh());
    expect(shelvesBox.min.z).toBeGreaterThanOrEqual(wallPlasterZ);
    expect(shelvesBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(shelvesBox.min.y).toBeGreaterThanOrEqual(0.68);
    expect(shelvesBox.max.x - shelvesBox.min.x).toBeLessThanOrEqual(1.36);
    const pegboardBox = new THREE.Box3().setFromObject(buildMakerPegboardMesh());
    expect(pegboardBox.min.z).toBeGreaterThanOrEqual(wallPlasterZ);
    expect(pegboardBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(pegboardBox.min.y).toBeGreaterThanOrEqual(0.75);
    // Navy 3-Seater Leather Recliner Sofa flush against South wall & beside white chimney breast must clear BOTH South & side skirting!
    const sofaBox = new THREE.Box3().setFromObject(buildStylizedFurnitureMesh('navy_sofa', 5, 2));
    expect(sofaBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(sofaBox.max.y).toBeGreaterThan(0.9); // Tall 3-channel tufted leather headrests!
    expect(sofaBox.max.z).toBeLessThanOrEqual(TILE_SIZE - WALL_THICKNESS / 2 - 0.0125);
    expect(sofaBox.max.x).toBeLessThanOrEqual((5 * TILE_SIZE) / 2 - WALL_THICKNESS / 2 - 0.0125);
    // Wrought-Iron & Pine Coffee Table stays cleanly inside its 3 x 2 tile footprint (1.5m x 1.0m)!
    const ironTableBox = new THREE.Box3().setFromObject(buildWroughtIronCoffeeTableMesh());
    expect(ironTableBox.min.x).toBeGreaterThanOrEqual(-(3 * TILE_SIZE) / 2);
    expect(ironTableBox.max.x).toBeLessThanOrEqual((3 * TILE_SIZE) / 2);
    expect(ironTableBox.min.z).toBeGreaterThanOrEqual(-TILE_SIZE);
    expect(ironTableBox.max.z).toBeLessThanOrEqual(TILE_SIZE);
    // North-wall Carved Terracotta Pot & Dyson Purifier Fan clear skirting & stay cleanly below 0.54m TV bezel!
    const potBox = new THREE.Box3().setFromObject(buildTerracottaPotMesh());
    expect(potBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(potBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(potBox.min.x).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(potBox.max.x).toBeLessThanOrEqual(-skirtingInnerZ);
    expect(potBox.max.y).toBeLessThan(0.54);
    const dysonBox = new THREE.Box3().setFromObject(buildDysonFanMesh());
    expect(dysonBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(dysonBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(dysonBox.min.x).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(dysonBox.max.x).toBeLessThanOrEqual(-skirtingInnerZ);
    expect(dysonBox.max.y).toBeLessThan(0.54);

    // Stair-corner Marvel Shrine: Wall A (f0_kitchen_divider) & Wall B (f0_north_living above stairs)
    // must stay strictly in front of wall plaster, clear of each other at the 90° corner, & clear of every stair step!
    const stairDividerWall = buildStairCornerDividerWall({ comicsTex: null, cardsTex: null });
    stairDividerWall.updateMatrixWorld(true);
    const stairDivBox = new THREE.Box3().setFromObject(stairDividerWall);
    expect(stairDivBox.min.x).toBeGreaterThanOrEqual(5.07);
    expect(stairDivBox.min.z).toBeGreaterThanOrEqual(0.14); // Clear of Wall B cabinet front face (0.14m)!
    expect(stairDivBox.max.z).toBeLessThanOrEqual(2.96); // Clear of Kitchen doorway edge (3.00m)!
    expect(stairDivBox.max.y).toBeLessThanOrEqual(2.75);

    const stairNorthWall = buildStairCornerNorthWall({ comicsTex: null, cardsTex: null });
    stairNorthWall.updateMatrixWorld(true);
    const stairNorthBox = new THREE.Box3().setFromObject(stairNorthWall);
    expect(stairNorthBox.min.z).toBeGreaterThanOrEqual(0.07);
    expect(stairNorthBox.max.z).toBeLessThanOrEqual(0.15);
    expect(stairNorthBox.min.x).toBeGreaterThanOrEqual(5.14); // Clear of Wall A cabinets!
    expect(stairNorthBox.max.x).toBeLessThanOrEqual(5.88); // Clear left of stair Step 1 riser (5.883m)!
    expect(stairNorthBox.min.y).toBeGreaterThanOrEqual(0.74); // Clear above stair Step 0 tread (0.732m)!
    expect(stairNorthBox.max.y).toBeLessThanOrEqual(2.75);

    // V1.47 North-wall Marvel Hero Chest of Drawers (2x1), Mjölnir Filing Cabinet (1x1), & SW-corner Fridge (2x2)
    // must strictly clear wall skirting boards and stay cleanly inside their footprints!
    const marvelDresserBox = new THREE.Box3().setFromObject(buildMarvelHeroDresserMesh());
    expect(marvelDresserBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(marvelDresserBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(marvelDresserBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE);
    expect(marvelDresserBox.max.x).toBeLessThanOrEqual(TILE_SIZE);

    const mjolnirCabBox = new THREE.Box3().setFromObject(buildMjolnirFilingCabinetMesh());
    expect(mjolnirCabBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(mjolnirCabBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(mjolnirCabBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2);
    expect(mjolnirCabBox.max.x).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);

    const fridgeBox = new THREE.Box3().setFromObject(buildPhotoFridgeFreezerMesh());
    const twoTileSkirtingZ = -TILE_SIZE + WALL_THICKNESS / 2 + 0.0125; // -0.4175m
    expect(fridgeBox.min.z).toBeGreaterThanOrEqual(twoTileSkirtingZ);
    expect(fridgeBox.max.z).toBeLessThanOrEqual(TILE_SIZE);
    expect(fridgeBox.min.x).toBeGreaterThanOrEqual(twoTileSkirtingZ);
    expect(fridgeBox.max.x).toBeLessThanOrEqual(-twoTileSkirtingZ);

    // Navy Leather Recliner Armchair flush against West stepout wall (`X=10`) must strictly clear West wall skirting!
    const armchairBox = new THREE.Box3().setFromObject(buildStylizedFurnitureMesh('navy_armchair', 2, 2));
    expect(armchairBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(armchairBox.max.y).toBeGreaterThan(0.9); // Tall 3-channel tufted headrest!
    expect(armchairBox.min.x).toBeGreaterThanOrEqual(twoTileSkirtingZ);
    expect(armchairBox.max.x).toBeLessThanOrEqual(TILE_SIZE);

    // V1.49 Frosted Front Door (+ centered KANDY cross-stitch sign above) & Frosted Back Door (+ cat flap)
    const frontDoorBox = new THREE.Box3().setFromObject(buildFrontDoorAssembly(null));
    expect(frontDoorBox.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(frontDoorBox.max.y).toBeLessThanOrEqual(2.75);
    expect(frontDoorBox.max.y).toBeGreaterThan(2.5); // Includes centered KANDY sign above door!
    const backDoorBox = new THREE.Box3().setFromObject(buildBackDoorAssembly(true));
    expect(backDoorBox.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(backDoorBox.max.y).toBeLessThanOrEqual(2.3);

    // V1.55 NE-corner Sunglasses Cat Key Holders & Hanging Keys sit flush on wall plaster (z >= 0)
    // directly beneath the light switch (1.24m - 0.044m = 1.196m) and strictly clear of NE corner!
    const catKeys = buildCatKeyHoldersAssembly();
    catKeys.position.set(12.16, 1.11, WALL_THICKNESS / 2);
    catKeys.updateMatrixWorld(true);
    const catKeysBox = new THREE.Box3().setFromObject(catKeys);
    expect(catKeysBox.min.z).toBeGreaterThanOrEqual(WALL_THICKNESS / 2 - 0.001);
    expect(catKeysBox.max.z).toBeLessThanOrEqual(WALL_THICKNESS / 2 + 0.06);
    expect(catKeysBox.max.y).toBeLessThan(1.196); // Cleanly below light switch bottom edge!
    expect(catKeysBox.min.x).toBeGreaterThan(11.8); // Clear right of pet gallery photos!
    expect(catKeysBox.max.x).toBeLessThan(12.4); // Clear left of East wall corner!

    // V1.51 SIHOO Ergonomic Office Chair & Mustard Striped Velvet Chair stay grounded and inside 1x1 tile bounds!
    const sihooChairBox = new THREE.Box3().setFromObject(buildSihooOfficeChairMesh());
    expect(sihooChairBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(sihooChairBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2 - 0.005);
    expect(sihooChairBox.max.x).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(sihooChairBox.min.z).toBeGreaterThanOrEqual(-TILE_SIZE / 2 - 0.005);
    expect(sihooChairBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(sihooChairBox.max.y).toBeGreaterThan(1.0); // Tall ergonomic headrest!

    const yellowChairBox = new THREE.Box3().setFromObject(buildStripedYellowChairMesh());
    expect(yellowChairBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(yellowChairBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2 - 0.005);
    expect(yellowChairBox.max.x).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    // Clears East exterior wall skirting (-0.1675m) cleanly when placed flush against East wall!
    expect(yellowChairBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(yellowChairBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(yellowChairBox.max.y).toBeGreaterThan(0.8);

    // V1.52 Round Pedestal PC Desk & Monitor (3x3 = 1.5m x 1.5m) rests flush at y=0, clears East window sill
    // & skirting (-0.655m), rises cleanly to ~1.29m, and exposes named swappable MonitorScreen_Canvas mesh!
    const pcDeskGroup = buildPcPedestalDeskMesh();
    const pcDeskBox = new THREE.Box3().setFromObject(pcDeskGroup);
    expect(pcDeskBox.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(pcDeskBox.min.x).toBeGreaterThanOrEqual(-0.655);
    expect(pcDeskBox.max.x).toBeLessThanOrEqual(0.655);
    expect(pcDeskBox.min.z).toBeGreaterThanOrEqual(-0.655);
    expect(pcDeskBox.max.z).toBeLessThanOrEqual(0.655);
    expect(pcDeskBox.max.y).toBeGreaterThan(1.2);
    expect(pcDeskGroup.getObjectByName('MonitorScreen_Canvas')).toBeDefined();

    // Individual stacked spool top-pickup lifecycle (ready for future guests to grab the top spool!)
    const stackGrid = new NavGrid();
    const stackWorld = new WorldRegistry(stackGrid, true);
    expect(stackGrid.isWalkable(0, 23, 13)).toBe(false);
    const poppedColors: Array<number | undefined> = [];
    for (let k = 0; k < 6; k++) {
      const top = stackWorld.pickUpTopFromStack(0, 23, 13);
      expect(top).not.toBeNull();
      poppedColors.push(top!.colorHex);
      expect(stackGrid.isWalkable(0, 23, 13)).toBe(k === 5); // Stays occupied until the last spool is lifted!
    }
    expect(poppedColors).toEqual([0xdc2626, 0x1d63c6, 0xf2cb1d, 0x22a847, 0xf97316, 0xf4f5f7]);
    expect(stackWorld.pickUpTopFromStack(0, 23, 13)).toBeNull();

    // 2. Regression: Walk Billie from Upstairs Landing -> through Bedroom 1 door -> inspect Bedroom drawers ->
    //    back out through Bedroom 1 door -> into Bedroom 2 & Bathroom!
    //    Assert on EVERY SINGLE TICK that Billie's nose (+0.44m) & halo (+0.41m) NEVER clip ANY wall or dresser!
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 1, x: 15, z: 2 },
      maxSpeed: 1.15,
      radius: 0.18,
      energyLevel: 'chill',
    });

    const dresser = world.get('oak_white_dresser_1')!;
    const dresserCatSlots = world.resolveSlots(dresser, 'cat');
    expect(dresserCatSlots.length).toBe(1);
    expect(billie.goToSlot(grid, dresserCatSlots[0], [billie])).toBe(true);

    const assertBillieStrictlyClear = (context: string) => {
      const noseX = billie.position.x + Math.sin(billie.yaw) * catEnv.forwardReach;
      const noseZ = billie.position.z + Math.cos(billie.yaw) * catEnv.forwardReach;
      expect(
        grid.doesSegmentHitWall(billie.floor, billie.position.x, billie.position.z, noseX, noseZ),
        `Billie nose/head hit wall during ${context} pos=(${billie.position.x.toFixed(2)},${billie.position.z.toFixed(2)}) yaw=${billie.yaw.toFixed(2)}`
      ).toBe(false);
      expect(
        grid.getOrientedPoseClearance(billie.floor, billie.position.x, billie.position.z, billie.yaw, catEnv),
        `Billie oriented envelope clipped wall/furniture during ${context} pos=(${billie.position.x.toFixed(2)},${billie.position.z.toFixed(2)}) yaw=${billie.yaw.toFixed(2)}`
      ).toBeGreaterThanOrEqual(-0.01);
      // Specifically confirm Billie's nose NEVER enters Bedroom 1 dresser tiles (X >= 12.0m when Z < 1.5m)!
      if (billie.floor === 1 && noseZ < 1.5) {
        expect(noseX, `Billie nose clipped oak_white_dresser during ${context}`).toBeLessThan(12.0);
      }
    };

    let inspectedDresser = false;
    for (let tick = 0; tick < 360; tick++) {
      billie.update(0.05, grid, world, [billie], false);
      assertBillieStrictlyClear(`dresser approach/inspect tick ${tick}`);
      if (billie.getActiveSlot()?.objectId === 'oak_white_dresser_1') {
        inspectedDresser = true;
      }
    }
    expect(inspectedDresser).toBe(true);

    // Now walk Billie back OUT of Bedroom 1 through the Bedroom 1 doorway, into Bedroom 2,
    // back out through Bedroom 2 doorway, into Bathroom, and back into Bedroom 1 beside the wall!
    const doorwayTrips: Array<{ label: string; target: TileCoord }> = [
      { label: 'Bed1 -> Landing', target: { floor: 1, x: 15, z: 3 } },
      { label: 'Landing -> Bed2', target: { floor: 1, x: 13, z: 9 } },
      { label: 'Bed2 -> Bathroom', target: { floor: 1, x: 5, z: 5 } },
      { label: 'Bathroom -> Bed1 near door wall', target: { floor: 1, x: 18, z: 3 } },
      { label: 'Bed1 wall side -> Landing', target: { floor: 1, x: 14, z: 2 } },
    ];
    for (const trip of doorwayTrips) {
      expect(billie.walkToTile(grid, trip.target, trip.label, [billie])).toBe(true);
      for (let tick = 0; tick < 240 && billie.path.length > 0; tick++) {
        billie.update(0.05, grid, world, [billie], false);
        assertBillieStrictlyClear(`${trip.label} tick ${tick}`);
      }
      expect(billie.path.length, `${trip.label} should finish cleanly`).toBe(0);
      // Let Billie idle for 15 ticks too — verify idle turning NEVER pokes head into wall!
      for (let tick = 0; tick < 15; tick++) {
        billie.update(0.05, grid, world, [billie], false);
        assertBillieStrictlyClear(`${trip.label} idle ${tick}`);
      }
    }

    // 3. Exhaustive Catalog Slot Boundary Audit:
    //    Place EVERY movable catalog item in open space at all 4 rotations (0, 90, 180, 270)
    //    and verify EVERY resolved slot keeps EVERY allowed species' full oriented nose/halo/body
    //    envelope strictly clear of walls AND furniture!
    const testGrid = new NavGrid();
    const testWorld = new WorldRegistry(testGrid, false);
    const rotations: RotationDeg[] = [0, 90, 180, 270];
    for (const def of Object.values(OBJECT_CATALOG)) {
      if (!def.movable || def.interactionSlots.length === 0) continue;
      for (const rot of rotations) {
        const res = testWorld.placeNew('audit_item', def.defId, 0, 14, 4, rot);
        if (!res.valid) continue;
        const obj = testWorld.get('audit_item')!;
        for (const sp of ['human', 'cat', 'dog'] as const) {
          const env = getCharacterEnvelope(sp);
          for (const slot of testWorld.resolveSlots(obj, sp)) {
            const atx = Math.floor(slot.anchorPos.x / TILE_SIZE);
            const atz = Math.floor(slot.anchorPos.z / TILE_SIZE);
            const onFurniture = !testGrid.isWalkable(obj.floor, atx, atz);
            const noseX = slot.anchorPos.x + Math.sin(slot.facingYaw) * env.forwardReach;
            const noseZ = slot.anchorPos.z + Math.cos(slot.facingYaw) * env.forwardReach;
            expect(
              testGrid.doesSegmentHitWall(obj.floor, slot.anchorPos.x, slot.anchorPos.z, noseX, noseZ),
              `${def.defId}@rot${rot}:${slot.slotId} (${sp}) nose hit wall`
            ).toBe(false);
            if (!onFurniture) {
              const ignoreId = slot.posture === 'eat' ? obj.instanceId : undefined;
              expect(
                testGrid.getOrientedPoseClearance(
                  obj.floor,
                  slot.anchorPos.x,
                  slot.anchorPos.z,
                  slot.facingYaw,
                  env,
                  ignoreId
                ),
                `${def.defId}@rot${rot}:${slot.slotId} (${sp}) nose/halo clipped furniture`
              ).toBeGreaterThanOrEqual(-0.005);
            }
          }
        }
        testWorld.removeObject('audit_item');
      }
    }
  });
});
