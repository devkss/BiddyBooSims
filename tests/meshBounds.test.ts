import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TILE_SIZE, WALL_THICKNESS } from '../src/config/houseLayout';
import { buildStylizedFurnitureMesh } from '../src/render/FurnitureMesh';
import { buildBakersRackMesh } from '../src/render/models/bakersRack';
import {
  buildBambuP2SPrinterMesh,
  buildBambuSpoolMesh,
} from '../src/render/models/bambuPrinter';
import { buildBathroomRadiatorMesh } from '../src/render/models/bathroomSuite';
import {
  buildWhiteClosedWardrobeMesh,
  buildWhiteOpenWardrobeMesh,
} from '../src/render/models/bedroomSuite';
import { buildCatKeyHoldersAssembly } from '../src/render/models/catKeyHolders';
import {
  buildBackDoorAssembly,
  buildFrontDoorAssembly,
} from '../src/render/models/exteriorDoors';
import {
  buildGardenBirdMesh,
  buildRedRoseFlowerMesh,
  buildYellowGardenFlowerMesh,
} from '../src/render/models/gardenLife';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  buildDysonFanMesh,
  buildTerracottaPotMesh,
} from '../src/render/models/livingRoomAccents';
import {
  buildSihooOfficeChairMesh,
  buildStripedYellowChairMesh,
} from '../src/render/models/livingRoomChairs';
import {
  buildAlcoveMakerShelvesMesh,
  buildMakerPegboardMesh,
} from '../src/render/models/makerAlcove';
import { buildMarvelBakersRackMesh } from '../src/render/models/marvelBakersRack';
import {
  buildMarvelHeroDresserMesh,
  buildMjolnirFilingCabinetMesh,
  buildPhotoFridgeFreezerMesh,
} from '../src/render/models/marvelCollectorFurniture';
import {
  buildGameControllerMesh,
  buildGamingPcTowerMesh,
  buildHomePrinterMesh,
  buildMetaQuestControllerMesh,
  buildMetaQuestHeadsetMesh,
} from '../src/render/models/gamingTechProps';
import {
  buildAshtrayMesh,
  buildCatBedMesh,
  buildCatBowlsStationMesh,
  buildCigarettePackMesh,
  buildCoffeeMugMesh,
  buildKettleMesh,
  buildMiloBallMesh,
  buildMiloBlanketMesh,
  buildMiloBowlsStationMesh,
  buildMiloTeddyMesh,
  buildMiloTugRopeMesh,
  buildTeapotMesh,
} from '../src/render/models/householdProps';
import { buildOakWhiteDresserMesh } from '../src/render/models/oakWhiteDresser';
import {
  buildPcPedestalDeskMesh,
  type DeskMonitorScreenHandle,
} from '../src/render/models/pcPedestalDesk';
import {
  buildStairCornerDividerWall,
  buildStairCornerNorthWall,
} from '../src/render/models/stairCornerDisplay';
import { buildWickerRainbowDrawerMesh } from '../src/render/models/wickerRainbowDrawer';
import { buildWroughtIronCoffeeTableMesh } from '../src/render/models/wroughtIronCoffeeTable';
import {
  disableMicroPropShadows,
  disposeObject3D,
  markSharedTexture,
} from '../src/render/resourceManager';
import { NavGrid } from '../src/sim/NavGrid';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

describe('3D Mesh Bounds, Skirting Clearance, GPU Disposal & Low-FPS Monitor', () => {
  it('keeps Bedroom, Bathroom, Baker Rack, Maker Alcove, and Living Room meshes strictly inside skirting & tile bounds', () => {
    const dresserBox = new THREE.Box3().setFromObject(buildOakWhiteDresserMesh(3, 1));
    expect(dresserBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.002);
    const closedWardrobeBox = new THREE.Box3().setFromObject(buildWhiteClosedWardrobeMesh(2, 1));
    expect(closedWardrobeBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    const openWardrobeBox = new THREE.Box3().setFromObject(buildWhiteOpenWardrobeMesh(2, 1));
    expect(openWardrobeBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    const radiatorBox = new THREE.Box3().setFromObject(buildBathroomRadiatorMesh(2, 1));
    expect(radiatorBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.002);

    // Wall inner face is at -TILE_SIZE/2 + WALL_THICKNESS/2 = -0.18m; skirting board is -0.1675m!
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

    // SE corner Bambu Lab P2S + AMS 2 & individual Bambu Spool clear BOTH side & back skirting boards!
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

    // Wall-mounted Alcove Maker Shelves & East-wall SKÅDIS Pegboard clear wall face (-0.18m) & printer (0.67m)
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

    // Navy 3-Seater Leather Recliner Sofa clears BOTH South & side chimney skirting!
    const sofaBox = new THREE.Box3().setFromObject(buildStylizedFurnitureMesh('navy_sofa', 5, 2));
    expect(sofaBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(sofaBox.max.y).toBeGreaterThan(0.9);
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
  });

  it('keeps Stair-Corner Shrine, Collector Furniture, Exterior Doors, NE Key Holders, Chairs, and Pedestal PC Desk within bounds', () => {
    const skirtingInnerZ = -TILE_SIZE / 2 + WALL_THICKNESS / 2 + 0.0125;
    const twoTileSkirtingZ = -TILE_SIZE + WALL_THICKNESS / 2 + 0.0125; // -0.4175m

    // Stair-corner Marvel Shrine: Wall A & Wall B clear wall plaster, 90° corner, & stair steps!
    const stairDividerWall = buildStairCornerDividerWall({ comicsTex: null, cardsTex: null });
    stairDividerWall.updateMatrixWorld(true);
    const stairDivBox = new THREE.Box3().setFromObject(stairDividerWall);
    expect(stairDivBox.min.x).toBeGreaterThanOrEqual(5.07);
    expect(stairDivBox.min.z).toBeGreaterThanOrEqual(0.14);
    expect(stairDivBox.max.z).toBeLessThanOrEqual(2.96);
    expect(stairDivBox.max.y).toBeLessThanOrEqual(2.75);

    const stairNorthWall = buildStairCornerNorthWall({ comicsTex: null, cardsTex: null });
    stairNorthWall.updateMatrixWorld(true);
    const stairNorthBox = new THREE.Box3().setFromObject(stairNorthWall);
    expect(stairNorthBox.min.z).toBeGreaterThanOrEqual(0.07);
    expect(stairNorthBox.max.z).toBeLessThanOrEqual(0.15);
    expect(stairNorthBox.min.x).toBeGreaterThanOrEqual(5.14);
    expect(stairNorthBox.max.x).toBeLessThanOrEqual(5.88);
    expect(stairNorthBox.min.y).toBeGreaterThanOrEqual(0.74);
    expect(stairNorthBox.max.y).toBeLessThanOrEqual(2.75);

    // North-wall Marvel Hero Dresser, Mjölnir Filing Cabinet, SW-corner Fridge, & Navy Armchair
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
    expect(fridgeBox.min.z).toBeGreaterThanOrEqual(twoTileSkirtingZ);
    expect(fridgeBox.max.z).toBeLessThanOrEqual(TILE_SIZE);
    expect(fridgeBox.min.x).toBeGreaterThanOrEqual(twoTileSkirtingZ);
    expect(fridgeBox.max.x).toBeLessThanOrEqual(-twoTileSkirtingZ);

    const armchairBox = new THREE.Box3().setFromObject(buildStylizedFurnitureMesh('navy_armchair', 2, 2));
    expect(armchairBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(armchairBox.max.y).toBeGreaterThan(0.9);
    expect(armchairBox.min.x).toBeGreaterThanOrEqual(twoTileSkirtingZ);
    expect(armchairBox.max.x).toBeLessThanOrEqual(TILE_SIZE);

    // Exterior doors
    const frontDoorBox = new THREE.Box3().setFromObject(buildFrontDoorAssembly(null));
    expect(frontDoorBox.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(frontDoorBox.max.y).toBeLessThanOrEqual(2.75);
    expect(frontDoorBox.max.y).toBeGreaterThan(2.5);
    const backDoorBox = new THREE.Box3().setFromObject(buildBackDoorAssembly(true));
    expect(backDoorBox.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(backDoorBox.max.y).toBeLessThanOrEqual(2.3);

    // NE-corner Sunglasses Cat Key Holders & Hanging Keys
    const catKeys = buildCatKeyHoldersAssembly();
    catKeys.position.set(12.16, 1.11, WALL_THICKNESS / 2);
    catKeys.updateMatrixWorld(true);
    const catKeysBox = new THREE.Box3().setFromObject(catKeys);
    expect(catKeysBox.min.z).toBeGreaterThanOrEqual(WALL_THICKNESS / 2 - 0.001);
    expect(catKeysBox.max.z).toBeLessThanOrEqual(WALL_THICKNESS / 2 + 0.06);
    expect(catKeysBox.max.y).toBeLessThan(1.196);
    expect(catKeysBox.min.x).toBeGreaterThan(11.8);
    expect(catKeysBox.max.x).toBeLessThan(12.4);

    // Living Room Chairs & Pedestal PC Desk
    const sihooChairBox = new THREE.Box3().setFromObject(buildSihooOfficeChairMesh());
    expect(sihooChairBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(sihooChairBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2 - 0.005);
    expect(sihooChairBox.max.x).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(sihooChairBox.min.z).toBeGreaterThanOrEqual(-TILE_SIZE / 2 - 0.005);
    expect(sihooChairBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(sihooChairBox.max.y).toBeGreaterThan(1.0);

    const yellowChairBox = new THREE.Box3().setFromObject(buildStripedYellowChairMesh());
    expect(yellowChairBox.min.y).toBeGreaterThanOrEqual(-0.002);
    expect(yellowChairBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2 - 0.005);
    expect(yellowChairBox.max.x).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(yellowChairBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(yellowChairBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    expect(yellowChairBox.max.y).toBeGreaterThan(0.8);

    const pcDeskGroup = buildPcPedestalDeskMesh();
    const pcDeskBox = new THREE.Box3().setFromObject(pcDeskGroup);
    expect(pcDeskBox.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(pcDeskBox.min.x).toBeGreaterThanOrEqual(-0.655);
    expect(pcDeskBox.max.x).toBeLessThanOrEqual(0.655);
    expect(pcDeskBox.min.z).toBeGreaterThanOrEqual(-0.655);
    expect(pcDeskBox.max.z).toBeLessThanOrEqual(0.655);
    expect(pcDeskBox.max.y).toBeGreaterThan(1.2);
    expect(pcDeskGroup.getObjectByName('MonitorScreen_Canvas')).toBeDefined();
  });

  it('supports individual stacked Bambu filament spool top-pickup lifecycle', () => {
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
  });

  it('disposeObject3D frees per-instance geometries, materials, and unshared textures while preserving sharedResource caches', () => {
    const group = new THREE.Group();
    const sharedTex = markSharedTexture(new THREE.Texture());
    const instanceTex = new THREE.Texture();

    const sharedTexSpy = vi.spyOn(sharedTex, 'dispose');
    const instanceTexSpy = vi.spyOn(instanceTex, 'dispose');

    const geoA = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const geoB = new THREE.SphereGeometry(0.1, 8, 8);
    const geoASpy = vi.spyOn(geoA, 'dispose');
    const geoBSpy = vi.spyOn(geoB, 'dispose');

    const matA = new THREE.MeshStandardMaterial({ map: sharedTex });
    const matB = new THREE.MeshStandardMaterial({ map: instanceTex });
    const matASpy = vi.spyOn(matA, 'dispose');
    const matBSpy = vi.spyOn(matB, 'dispose');

    group.add(new THREE.Mesh(geoA, matA));
    group.add(new THREE.Mesh(geoB, matB));

    const disposedCount = disposeObject3D(group);
    expect(disposedCount).toBe(2);
    expect(geoASpy).toHaveBeenCalledTimes(1);
    expect(geoBSpy).toHaveBeenCalledTimes(1);
    expect(matASpy).toHaveBeenCalledTimes(1);
    expect(matBSpy).toHaveBeenCalledTimes(1);
    expect(instanceTexSpy).toHaveBeenCalledTimes(1);
    expect(sharedTexSpy).not.toHaveBeenCalled(); // Shared cached photo/procedural textures stay alive!
  });

  it('disableMicroPropShadows trims shadow casting on tiny micro-props while keeping major furniture shadows', () => {
    const group = new THREE.Group();
    const majorBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.75, 0.45),
      new THREE.MeshStandardMaterial()
    );
    majorBody.castShadow = true;

    const tinyKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 8, 8),
      new THREE.MeshStandardMaterial()
    );
    tinyKnob.castShadow = true;

    const tinyKey = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.05, 0.005),
      new THREE.MeshStandardMaterial()
    );
    tinyKey.castShadow = true;

    group.add(majorBody, tinyKnob, tinyKey);

    const trimmed = disableMicroPropShadows(group, 0.065);
    expect(trimmed).toBe(2);
    expect(majorBody.castShadow).toBe(true);
    expect(tinyKnob.castShadow).toBe(false);
    expect(tinyKey.castShadow).toBe(false);
  });

  it('DeskMonitorScreenHandle rasterizes at low-res 256x128 and throttles animated redraws to targetFps', () => {
    // Minimal 2D canvas stub so we can verify real monitor screen allocation & FPS throttling in Node Vitest
    const noop = () => {};
    const mockGradient = { addColorStop: noop };
    const createMockCtx = () => ({
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      save: noop,
      restore: noop,
      setTransform: noop,
      fillRect: noop,
      strokeRect: noop,
      rect: noop,
      clip: noop,
      fillText: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      ellipse: noop,
      bezierCurveTo: noop,
      roundRect: noop,
      fill: noop,
      stroke: noop,
      createLinearGradient: () => mockGradient,
      createRadialGradient: () => mockGradient,
    });

    const originalDoc = (globalThis as Record<string, unknown>).document;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: createMockCtx,
      }),
    };

    try {
      const desk = buildPcPedestalDeskMesh();
      const handle = desk.userData.monitorScreen as DeskMonitorScreenHandle | undefined;
      expect(handle).toBeDefined();
      expect(handle!.canvas.width).toBe(256);
      expect(handle!.canvas.height).toBe(128);
      expect(handle!.targetFps).toBe(12);
      expect(handle!.mode).toBe('pong_still');
      // Monitor screen texture is per-instance (NOT sharedResource), so deleting a desk frees its GPU texture!
      expect(handle!.texture.userData?.sharedResource).toBeUndefined();

      // Static mode performs zero GPU uploads on update()
      expect(handle!.update(0.5)).toBe(false);

      // Animated code_scroll mode throttles strictly to 12 FPS (~83.3ms per upload)
      handle!.setMode('code_scroll');
      let redrawsOverOneSecond = 0;
      for (let f = 0; f < 60; f++) {
        if (handle!.update(1 / 60)) redrawsOverOneSecond++;
      }
      expect(redrawsOverOneSecond).toBeGreaterThanOrEqual(11);
      expect(redrawsOverOneSecond).toBeLessThanOrEqual(13);

      // Custom lower FPS (e.g. 6 FPS) is honored & clamped cleanly
      handle!.targetFps = 6;
      let redrawsAt6Fps = 0;
      for (let f = 0; f < 60; f++) {
        if (handle!.update(1 / 60)) redrawsAt6Fps++;
      }
      expect(redrawsAt6Fps).toBeGreaterThanOrEqual(5);
      expect(redrawsAt6Fps).toBeLessThanOrEqual(7);
    } finally {
      if (originalDoc === undefined) {
        delete (globalThis as Record<string, unknown>).document;
      } else {
        (globalThis as Record<string, unknown>).document = originalDoc;
      }
    }
  });

  it('keeps V1.58 kitchen bowls, bedroom cat beds, Milo items, hinged doors, and knockable tabletop props cleanly within bounds', () => {
    const skirtingInnerZ = -TILE_SIZE / 2 + WALL_THICKNESS / 2 + 0.0125;

    for (const [label, group] of [
      ['pet_bowls', buildCatBowlsStationMesh()],
      ['milo_corner', buildMiloBowlsStationMesh()],
    ] as const) {
      const b = new THREE.Box3().setFromObject(group);
      expect(b.min.y, label).toBeGreaterThanOrEqual(-0.001);
      expect(b.min.z, label).toBeGreaterThanOrEqual(skirtingInnerZ);
      expect(b.max.z, label).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    }

    for (const [label, group] of [
      ['raja_cat_bed', buildCatBedMesh('raja')],
      ['billie_cat_bed', buildCatBedMesh('billie')],
      ['milo_blanket', buildMiloBlanketMesh()],
      ['milo_ball', buildMiloBallMesh()],
      ['milo_teddy', buildMiloTeddyMesh()],
      ['milo_tug_rope', buildMiloTugRopeMesh()],
    ] as const) {
      const b = new THREE.Box3().setFromObject(group);
      expect(b.min.y, label).toBeGreaterThanOrEqual(-0.001);
      expect(b.min.x, label).toBeGreaterThanOrEqual(-TILE_SIZE / 2);
      expect(b.max.x, label).toBeLessThanOrEqual(TILE_SIZE / 2);
      expect(b.min.z, label).toBeGreaterThanOrEqual(skirtingInnerZ);
      expect(b.max.z, label).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);
    }

    expect(buildMiloBlanketMesh().getObjectByName('MiloUnderBlanketMound')).toBeDefined();
    expect(buildFrontDoorAssembly(null).userData.doorHingePivot).toBeDefined();
    const backDoor = buildBackDoorAssembly(true);
    expect(backDoor.userData.doorHingePivot).toBeDefined();
    expect(backDoor.userData.catFlapPivot).toBeDefined();

    for (const propMesh of [
      buildKettleMesh(),
      buildTeapotMesh(),
      buildCoffeeMugMesh(),
      buildAshtrayMesh(),
      buildCigarettePackMesh(),
    ]) {
      const b = new THREE.Box3().setFromObject(propMesh);
      expect(b.min.y).toBeGreaterThanOrEqual(-0.001);
      expect(b.max.y).toBeLessThan(0.25);
    }

    // V2.9 Individual Baker's Rack tech & gaming shelf objects fit cleanly inside the 0.328m shelf clearance!
    for (const techMesh of [
      buildMetaQuestHeadsetMesh(),
      buildMetaQuestControllerMesh('left'),
      buildMetaQuestControllerMesh('right'),
      buildGamingPcTowerMesh(),
      buildHomePrinterMesh(),
      buildGameControllerMesh('white'),
      buildGameControllerMesh('midnight'),
    ]) {
      const b = new THREE.Box3().setFromObject(techMesh);
      expect(b.min.y).toBeGreaterThanOrEqual(-0.005);
      expect(b.max.y).toBeLessThan(0.31);
    }

    // TabletopPropManager manages all 13 individual props (6 tabletop + 7 Baker's Rack tech/gaming shelf items)!
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(true);
    props.update(0, world);
    expect(props.getAll().length).toBe(13);
    expect(props.getOnSurface('kitchen_right_return').length).toBe(2);
    expect(props.getOnSurface('rustic_iron_coffee_table').length).toBe(3);
    expect(props.getOnSurface('pc_pedestal_desk').length).toBe(1);
    expect(props.getOnSurface('marvel_bakers_rack').length).toBe(7);

    // Baker's Rack: PC & Printer stay firmly on bottom shelf (not knockable); VR headset + 2 VR controllers + 2 gamepads are knockable ONLY by Raja or Billie!
    expect(props.getKnockableOnSurface('marvel_bakers_rack', 'raja').length).toBe(5);
    expect(props.getKnockableOnSurface('marvel_bakers_rack', 'billie').length).toBe(5);
    expect(props.getKnockableOnSurface('marvel_bakers_rack', 'rani').length).toBe(0);
    expect(props.getGuestUsableProps().length).toBe(5);
    expect(props.knockProp('bakers_rack_pc', 'raja')).toBe(false);
    expect(props.knockProp('bakers_rack_printer', 'billie')).toBe(false);
    expect(props.knockProp('bakers_rack_vr_headset', 'rani')).toBe(false);
    expect(props.knockProp('bakers_rack_vr_headset', 'billie')).toBe(true);
    expect(props.knockProp('bakers_rack_gamepad_1', 'raja')).toBe(true);
    for (let i = 0; i < 20; i++) props.update(0.05, world);
    expect(props.getById('bakers_rack_vr_headset')?.status).toBe('knocked');
    expect(props.getById('bakers_rack_gamepad_1')?.status).toBe('knocked');
    expect(props.resetProp('bakers_rack_vr_headset')).toBe(true);
    expect(props.resetProp('bakers_rack_gamepad_1')).toBe(true);

    expect(props.knockProp('coffee_table_ashtray', 'raja')).toBe(true);
    for (let i = 0; i < 20; i++) props.update(0.05, world);
    expect(props.getById('coffee_table_ashtray')?.status).toBe('knocked');
    expect(props.resetProp('coffee_table_ashtray')).toBe(true);
    expect(props.getById('coffee_table_ashtray')?.status).toBe('on_surface');

    // V1.61 Outdoor garden flowers (yellow flower + Rani's red rose), flapping robin, Ginger Cat rig & Billie Security Shield!
    for (const gardenMesh of [
      buildYellowGardenFlowerMesh(),
      buildRedRoseFlowerMesh(),
      buildGardenBirdMesh(),
    ]) {
      const b = new THREE.Box3().setFromObject(gardenMesh);
      expect(b.min.y).toBeGreaterThanOrEqual(-0.005);
      expect(b.max.y).toBeGreaterThan(0.14);
      expect(b.max.y).toBeLessThan(0.32);
    }
    const bird = buildGardenBirdMesh();
    expect(bird.getObjectByName('BirdWingL')).toBeDefined();
    expect(bird.getObjectByName('BirdWingR')).toBeDefined();

    const gingerRig = new CharacterRig('ginger');
    expect(gingerRig.root.getObjectByName('ginger_root')).toBeDefined();

    const billieRig = new CharacterRig('billie');
    const policeHalo = billieRig.root.getObjectByName('Billie_PoliceHalo')!;
    const normalHalo = billieRig.root.getObjectByName('billie_NormalHaloRing')!;
    const shield = billieRig.root.getObjectByName('Billie_SecurityShieldVFX')!;
    expect(policeHalo).toBeDefined();
    expect(normalHalo).toBeDefined();
    expect(shield).toBeDefined();
    expect(policeHalo.visible).toBe(false);
    expect(normalHalo.visible).toBe(true);
    expect(shield.visible).toBe(false);
    billieRig.setSecurityMode(true);
    billieRig.syncAndUpdate(0.05, { x: 2, y: 0, z: 4 }, 0, 'walking', 1.1, false);
    expect(policeHalo.visible).toBe(true);
    expect(normalHalo.visible).toBe(false);
    expect(shield.visible).toBe(false);
    billieRig.setCommanderCostume(true);
    billieRig.syncAndUpdate(0.05, { x: 2, y: 0, z: 4 }, 0, 'walking', 1.1, false);
    expect(shield.visible).toBe(true);
  });
});
