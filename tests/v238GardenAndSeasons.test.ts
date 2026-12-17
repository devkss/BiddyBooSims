import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUkSeasonFromDate, resolveSeason } from '../src/config/season';
import { DollhouseScene } from '../src/render/DollhouseScene';
import { GARDEN_LANDMARKS } from '../src/render/GardenEnvironment';
import {
  LAWN_BIRD_ROUTES,
  LAWN_POO_SPOTS,
  LAWN_SQUIRREL_ROUTES,
} from '../src/sim/activities/types';

function stubMockCanvasDocument() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const base: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    measureText: () => ({ width: 40 }),
  };
  const ctx = new Proxy(base, {
    get(target, prop: string) {
      return prop in target ? target[prop] : noop;
    },
  });
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => ctx,
    }),
  });
  vi.stubGlobal(
    'Image',
    class MockImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      set src(_v: string) {
        // No-op image decode in unit test
      }
    }
  );
}

describe('V2.38 Realistic British Garden, 4-Season Victoria Plum Tree & Wildlife Feeders', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('resolves UK meteorological seasons accurately across all 12 months', () => {
    expect(getUkSeasonFromDate(new Date(2026, 2, 15))).toBe('spring'); // March
    expect(getUkSeasonFromDate(new Date(2026, 4, 20))).toBe('spring'); // May
    expect(getUkSeasonFromDate(new Date(2026, 6, 10))).toBe('summer'); // July
    expect(getUkSeasonFromDate(new Date(2026, 9, 15))).toBe('autumn'); // October
    expect(getUkSeasonFromDate(new Date(2026, 11, 7))).toBe('winter'); // December
    expect(getUkSeasonFromDate(new Date(2026, 0, 12))).toBe('winter'); // January
    expect(resolveSeason('summer', new Date(2026, 11, 7))).toBe('summer');
    expect(resolveSeason('auto', new Date(2026, 11, 7))).toBe('winter');
  });

  it('transforms the Victoria Plum Tree & wildlife feeders cleanly across all 4 seasons and snow weather', () => {
    stubMockCanvasDocument();
    const dollhouse = new DollhouseScene();

    // Spring: leafy canopy + blossoms, no summer fruit or autumn ground leaves
    dollhouse.setGardenEnvironment('spring', 'clear');
    const spring = dollhouse.garden.getGardenStats();
    expect(spring.plumCanopyVisible).toBe(true);
    expect(spring.plumBlossomsVisible).toBe(true);
    expect(spring.plumFruitVisible).toBe(false);
    expect(spring.autumnGroundLeavesVisible).toBe(false);
    expect(spring.snowCapsVisible).toBe(false);

    // Summer: lush canopy + glossy ripe purple Victoria plums
    dollhouse.setGardenEnvironment('summer', 'clear');
    const summer = dollhouse.garden.getGardenStats();
    expect(summer.plumCanopyVisible).toBe(true);
    expect(summer.plumBlossomsVisible).toBe(false);
    expect(summer.plumFruitVisible).toBe(true);
    expect(summer.autumnGroundLeavesVisible).toBe(false);

    // Autumn: warm autumn foliage + fallen ground leaves around roots
    dollhouse.setGardenEnvironment('autumn', 'rain');
    const autumn = dollhouse.garden.getGardenStats();
    expect(autumn.plumCanopyVisible).toBe(true);
    expect(autumn.plumFruitVisible).toBe(false);
    expect(autumn.autumnGroundLeavesVisible).toBe(true);
    expect(autumn.snowCapsVisible).toBe(false);

    // Winter + Snow: bare gnarled Plum Tree branches + snow caps on Bird Table & Squirrel Feeders
    dollhouse.setGardenEnvironment('winter', 'snow');
    const winter = dollhouse.garden.getGardenStats();
    expect(winter.plumCanopyVisible).toBe(false);
    expect(winter.plumBlossomsVisible).toBe(false);
    expect(winter.plumFruitVisible).toBe(false);
    expect(winter.snowCapsVisible).toBe(true);

    // Instanced grass tufts & bushes populated with low draw overhead
    expect(winter.grassTuftCount).toBeGreaterThanOrEqual(250);
    expect(winter.bushCount).toBe(8);
  });

  it('includes Bird Table, Hanging Bird Feeders, Squirrel Feeders, West Summer House, Front Garden & strict 4-PointLight budget', () => {
    stubMockCanvasDocument();
    const dollhouse = new DollhouseScene();

    expect(dollhouse.scene.getObjectByName('Seasonal_Victoria_Plum_Tree')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Plum_Tree_Hanging_Bird_Feeder')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Plum_Tree_Squirrel_Feeder')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Garden_Wooden_Bird_Table')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Garden_Shepherd_Crook_Bird_Feeder')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('East_Garden_Squirrel_Feeder_Post')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Garden_Instanced_Grass_Tufts')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Garden_Bushes_Foliage')).toBeTruthy();

    // V2.39 Photo-matched West Garden + Summer House + Festoon Lights + East Front Garden & Street!
    expect(dollhouse.scene.getObjectByName('West_Garden_Summer_House')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('West_Patio_Coffee_Table')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('West_Patio_Lounge_Sofa')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Festoon_Garden_Lights')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('West_Garden_Cordyline_Palm')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Front_Slate_Stepping_Stones')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Front_Garden_Wheelie_Bins')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Front_Garden_Brick_Wall')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Front_Garden_Wooden_Gate')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('East_British_Street_And_Pavement')).toBeTruthy();
    expect(dollhouse.scene.getObjectByName('Parked_Red_Driveway_Car')).toBeUndefined();

    // Evening & Night trigger warm festoon light & Summer House window glow (0 extra PointLights!)
    dollhouse.setGardenEnvironment('summer', 'clear', 'afternoon');
    expect(dollhouse.garden.getGardenStats().festoonLightsGlowing).toBe(false);
    expect(dollhouse.garden.getGardenStats().summerHouseLit).toBe(false);

    dollhouse.setGardenEnvironment('summer', 'clear', 'night');
    expect(dollhouse.garden.getGardenStats().festoonLightsGlowing).toBe(true);
    expect(dollhouse.garden.getGardenStats().summerHouseLit).toBe(true);

    let pointLightCount = 0;
    dollhouse.scene.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLightCount++;
    });
    expect(pointLightCount).toBe(4);
  });

  it('keeps the Plum Tree, Summer House, Bird Table, and Feeders clear of all outdoor pet chase & West lawn spots', () => {
    const fixtures = [
      GARDEN_LANDMARKS.plumTree,
      GARDEN_LANDMARKS.summerHouse,
      GARDEN_LANDMARKS.birdTable,
      GARDEN_LANDMARKS.shepherdFeeder,
      GARDEN_LANDMARKS.eastSquirrelFeeder,
    ];
    const outdoorPoints = [
      ...LAWN_BIRD_ROUTES.back,
      ...LAWN_BIRD_ROUTES.front,
      ...LAWN_SQUIRREL_ROUTES.back,
      ...LAWN_SQUIRREL_ROUTES.front,
      ...LAWN_POO_SPOTS.back,
      ...LAWN_POO_SPOTS.front,
    ];

    // Verify back outdoor routes actively roam onto the new enclosed West lawn!
    expect(LAWN_BIRD_ROUTES.back.some((pt) => pt.x < -3.0 && pt.z > 1.0 && pt.z < 5.0)).toBe(true);
    expect(LAWN_POO_SPOTS.back.some((pt) => pt.x < -3.0 && pt.z > 1.0 && pt.z < 5.0)).toBe(true);

    for (const f of fixtures) {
      for (const pt of outdoorPoints) {
        const dist = Math.hypot(f.x - pt.x, f.z - pt.z);
        expect(dist).toBeGreaterThanOrEqual(0.85);
      }
    }
  });

  it('parks the clickable Alpine White 2009 BMW 335i E93 outside on the street, animates its 3-piece folding hardtop down & back up, and stays unreachable by pets', () => {
    stubMockCanvasDocument();
    const dollhouse = new DollhouseScene();
    const car = dollhouse.garden.bmwCar;

    expect(dollhouse.scene.getObjectByName('BMW_335i_E93_Convertible')).toBe(car.root);
    expect(car.root.userData.bmwConvertible).toBe(true);
    expect(car.getRoofState().target).toBe('up');
    expect(car.getRoofState().progress).toBe(0);

    // Strictly parked outside on the tarmac road (> 2.0m East of every outdoor pet route!)
    expect(car.root.position.x).toBeGreaterThan(17.5);
    for (const pt of [...LAWN_BIRD_ROUTES.front, ...LAWN_SQUIRREL_ROUTES.front, ...LAWN_POO_SPOTS.front]) {
      expect(Math.hypot(car.root.position.x - pt.x, car.root.position.z - pt.z)).toBeGreaterThanOrEqual(2.0);
    }

    // Snow cap visible when snowing & roof UP, hidden cleanly once roof folds DOWN!
    dollhouse.setGardenEnvironment('winter', 'snow', 'afternoon');
    expect(car.roofSnowCap.visible).toBe(true);

    expect(car.toggleRoof()).toBe('down');
    for (let i = 0; i < 120; i++) {
      dollhouse.garden.update(0.05); // 6.0s > 4.6s cycle
    }
    expect(car.getRoofState().progress).toBe(1);
    expect(car.getRoofState().isMoving).toBe(false);
    expect(car.roofSnowCap.visible).toBe(false);

    // Toggle roof back UP cleanly!
    expect(car.toggleRoof()).toBe('up');
    for (let i = 0; i < 120; i++) {
      dollhouse.garden.update(0.05);
    }
    expect(car.getRoofState().progress).toBe(0);
    expect(car.getRoofState().isMoving).toBe(false);
    expect(car.roofSnowCap.visible).toBe(true);
  });
});
