import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SoundEffectId } from '../src/audio/SoundEngine';
import { getSimConfig, resetSimConfig } from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import { MASTER_MATRIX_ROWS } from '../src/data/priorityRulesData';
import {
  buildCharacterPillActions,
  type PillManualActionSubmission,
} from '../src/app/CharacterPillActions';
import { ManualActionQueue } from '../src/app/ManualActionQueue';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { ReplayRecorder } from '../src/sim/ReplayRecorder';
import { DollhouseScene } from '../src/render/DollhouseScene';
import { buildGardenBirdMesh, type GardenBirdSpecies } from '../src/render/models/gardenLife';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import {
  FEEDER_PERCH_SPOTS,
  OUTDOOR_GROUND_OBSTACLES,
  OUTDOOR_PATIO_SEATS,
  clampPointClearOfGroundObstacles,
  findOutdoorWaypointPath,
  hasClearOutdoorLineOfSight,
  pointInsideRect2D,
  segmentCrossesAnyFenceOrWall,
} from '../src/sim/activities/OutdoorWorldGraph';
import { segmentIntersectsRect2D } from '../src/sim/activities/OutdoorNavigationHelper';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createGardenHarness() {
  resetSimConfig();
  setSimRng(createSeededRng(253));

  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  props.update(0, world);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 14, z: 6 },
    maxSpeed: 1.75,
    radius: 0.24,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 7, z: 7 },
    maxSpeed: 1.35,
    radius: 0.16,
    energyLevel: 'chill',
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 6, z: 7 },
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
    startTile: { floor: 0, x: 8, z: 7 },
    maxSpeed: 2.15,
    radius: 0.14,
    energyLevel: 'high',
  });
  const ginger = new CharacterAgent({
    id: 'ginger',
    displayName: 'Ginger Intruder',
    species: 'cat',
    startTile: { floor: 0, x: 7, z: 9 },
    maxSpeed: 1.75,
    radius: 0.16,
    energyLevel: 'high',
  });
  ginger.isOutdoors = true;
  ginger.inScriptOverride = true;

  const leases = new AgentLeaseManager();
  const agents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
  const allAgents = [kandy, rani, raja, billie, milo];
  const director = new HouseholdActivityDirector(leases);
  director.syncHomePositions(world);

  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: SoundEffectId[] = [];
  const doorState: Record<'front' | 'back', boolean> = { front: false, back: false };
  const doorHistory: Array<{ which: 'front' | 'back'; open: boolean }> = [];
  const birdTrail: Array<{ x: number; y: number; z: number }> = [];
  const squirrelTrail: Array<{ x: number; y: number; z: number }> = [];

  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    setDoorOpen: (which, open) => {
      doorState[which] = open;
      doorHistory.push({ which, open });
    },
    setGardenBirdState: (active, pos) => {
      if (active && pos) birdTrail.push({ ...pos });
    },
    setGardenSquirrelState: (active, pos) => {
      if (active && pos) squirrelTrail.push({ ...pos });
    },
    runTransientWorldMutation: (fn) => fn(),
    playSound: (id) => sounds.push(id),
  };

  const step = (
    dt: number,
    opts?: {
      weather?: 'clear' | 'rain' | 'snow';
      timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'night';
      auto?: boolean;
    }
  ): void => {
    const weather = opts?.weather ?? 'clear';
    const timeOfDay = opts?.timeOfDay ?? 'afternoon';
    const auto = opts?.auto ?? false;
    director.update(dt, grid, world, props, agents, allAgents, auto, timeOfDay, weather, callbacks);
    for (const a of allAgents) {
      a.update(dt, grid, world, allAgents, auto, timeOfDay);
    }
  };

  return {
    grid,
    world,
    props,
    leases,
    agents,
    allAgents,
    director,
    bubbles,
    sounds,
    doorState,
    doorHistory,
    birdTrail,
    squirrelTrail,
    callbacks,
    step,
  };
}

describe('Milestone 4 (V2.53) — Living Garden Expansion & Fence-Aware Wildlife', () => {
  afterEach(() => {
    resetSimConfig();
    setSimRng(null);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('Task 1A: OutdoorWorldGraph models all garden fences, walls, patio furniture, fixtures & BMW, computes obstacle-free ground paths, and clamps prey deflections clear of fences', () => {
    const obstacleIds = new Set(OUTDOOR_GROUND_OBSTACLES.map((o) => o.id));
    expect(obstacleIds.has('kitchen_wing')).toBe(true);
    expect(obstacleIds.has('living_wing')).toBe(true);
    expect(obstacleIds.has('west_north_wall_fence')).toBe(true);
    expect(obstacleIds.has('west_south_fence_border')).toBe(true);
    expect(obstacleIds.has('west_summer_house')).toBe(true);
    expect(obstacleIds.has('west_patio_sofa')).toBe(true);
    expect(obstacleIds.has('west_patio_table')).toBe(true);
    expect(obstacleIds.has('west_patio_chair')).toBe(true);
    expect(obstacleIds.has('front_east_wall_south')).toBe(true);
    expect(obstacleIds.has('front_south_wall')).toBe(true);
    expect(obstacleIds.has('front_wheelie_bins')).toBe(true);
    expect(obstacleIds.has('parked_bmw_e93')).toBe(true);

    // 3 distinct West Patio seats with approach points strictly clear of ground obstacles
    expect(OUTDOOR_PATIO_SEATS).toHaveLength(3);
    for (const seat of OUTDOOR_PATIO_SEATS) {
      expect(seat.anchorPos.y).toBeGreaterThanOrEqual(0.34);
      expect(seat.anchorPos.y).toBeLessThanOrEqual(0.42);
      for (const rect of OUTDOOR_GROUND_OBSTACLES) {
        expect(pointInsideRect2D(seat.approachPos.x, seat.approachPos.z, rect)).toBe(false);
      }
    }

    // All 3 garden feeders exposed with elevated perch points above fences
    expect(FEEDER_PERCH_SPOTS.length).toBeGreaterThanOrEqual(6);
    for (const perch of FEEDER_PERCH_SPOTS) {
      expect(perch.perchPos.y).toBeGreaterThanOrEqual(0.95);
      expect(perch.approachSkyPos.y).toBeGreaterThanOrEqual(1.85);
    }

    // Ground waypoint paths from Back Patio -> West Lawn and Back Patio -> Front Yard NEVER cross any ground obstacle!
    const trips: Array<[{ x: number; z: number }, { x: number; z: number }]> = [
      [{ x: 3.5, z: 5.5 }, { x: -6.2, z: 3.1 }],
      [{ x: -6.2, z: 3.1 }, { x: 13.9, z: 3.3 }],
      [{ x: 13.9, z: 3.3 }, { x: 16.0, z: 4.5 }],
      [{ x: -5.5, z: 2.2 }, { x: -5.5, z: 8.2 }], // Across South timber fence -> must route around patio/west gap!
    ];
    for (const [from, to] of trips) {
      const path = findOutdoorWaypointPath(from, to, 'ground');
      expect(path.length).toBeGreaterThanOrEqual(2);
      let prev = from;
      for (const next of path) {
        expect(hasClearOutdoorLineOfSight(prev.x, prev.z, next.x, next.z, 'ground')).toBe(true);
        for (const rect of OUTDOOR_GROUND_OBSTACLES) {
          expect(segmentIntersectsRect2D(prev.x, prev.z, next.x, next.z, rect)).toBe(false);
        }
        prev = next;
      }
    }

    // Prey deflection clamping NEVER pushes a squirrel inside the South timber fence, North brick wall, Summer House, or Front wall!
    const fenceProbes = [
      { pos: { x: -5.5, y: -0.11, z: 5.95 }, fallback: { x: -5.5, z: 4.35 } },
      { pos: { x: -5.5, y: -0.11, z: 0.48 }, fallback: { x: -5.5, z: 2.15 } },
      { pos: { x: -10.1, y: -0.11, z: 3.1 }, fallback: { x: -7.9, z: 3.1 } },
      { pos: { x: 15.1, y: -0.11, z: 4.2 }, fallback: { x: 14.2, z: 4.2 } },
    ];
    for (const probe of fenceProbes) {
      clampPointClearOfGroundObstacles(probe.pos, probe.fallback);
      for (const rect of OUTDOOR_GROUND_OBSTACLES) {
        expect(pointInsideRect2D(probe.pos.x, probe.pos.z, rect)).toBe(false);
      }
    }

    // New SIM_CONFIG routine & duration keys registered cleanly
    const cfg = getSimConfig();
    expect(cfg.routines.gardenSmoke.enabled).toBe(true);
    expect(cfg.routines.gardenChase.enabled).toBe(true);
    expect(cfg.durations.patioSnoozeSec).toBeGreaterThanOrEqual(6);
    expect(cfg.durations.lawnRollSec).toBeGreaterThanOrEqual(4);
  });

  it('Task 1B: Chased garden squirrels NEVER cross fences, brick walls, patio furniture, or Summer House, and chased birds fly over fences', () => {
    const h = createGardenHarness();
    expect(
      h.director.triggerCatFlapTrip(
        h.agents.raja,
        h.grid,
        h.agents,
        h.allAgents,
        h.callbacks,
        'chase_squirrel'
      )
    ).toBe(true);

    for (let tick = 0; tick < 900; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.squirrelTrail.length > 10 && !h.director.isCatUsingCatFlap('raja')) break;
    }

    expect(h.squirrelTrail.length).toBeGreaterThan(20);
    for (let i = 1; i < h.squirrelTrail.length; i++) {
      const a = h.squirrelTrail[i - 1];
      const b = h.squirrelTrail[i];
      for (const rect of OUTDOOR_GROUND_OBSTACLES) {
        expect(segmentIntersectsRect2D(a.x, a.z, b.x, b.z, rect)).toBe(false);
      }
    }

    // Front Door squirrel chase (Queen Rani): squirrel must route through open gate & never cross East brick wall or Wheelie Bins!
    const hFront = createGardenHarness();
    expect(
      hFront.director.triggerRaniDoorService(
        hFront.grid,
        hFront.agents,
        hFront.allAgents,
        hFront.callbacks,
        'front',
        'chase_squirrel'
      )
    ).toBe(true);

    for (let tick = 0; tick < 1100; tick++) {
      hFront.director.update(0.05, hFront.grid, hFront.world, hFront.props, hFront.agents, hFront.allAgents, true, 'afternoon', 'clear', hFront.callbacks);
      for (const a of hFront.allAgents) a.update(0.05, hFront.grid, hFront.world, hFront.allAgents, false, 'afternoon');
      if (hFront.squirrelTrail.length > 10 && !hFront.director.isDoorServiceActive) break;
    }

    expect(hFront.squirrelTrail.length).toBeGreaterThan(20);
    for (let i = 1; i < hFront.squirrelTrail.length; i++) {
      const a = hFront.squirrelTrail[i - 1];
      const b = hFront.squirrelTrail[i];
      for (const rect of OUTDOOR_GROUND_OBSTACLES) {
        expect(segmentIntersectsRect2D(a.x, a.z, b.x, b.z, rect)).toBe(false);
      }
    }

    // Front Door bird chase: if a bird ever crosses a fence/wall line, it MUST be flying well above fence height (y >= 1.25m)!
    const hBird = createGardenHarness();
    expect(
      hBird.director.triggerRaniDoorService(
        hBird.grid,
        hBird.agents,
        hBird.allAgents,
        hBird.callbacks,
        'front',
        'chase_bird'
      )
    ).toBe(true);
    for (let tick = 0; tick < 1100; tick++) {
      hBird.director.update(0.05, hBird.grid, hBird.world, hBird.props, hBird.agents, hBird.allAgents, true, 'afternoon', 'clear', hBird.callbacks);
      for (const a of hBird.allAgents) a.update(0.05, hBird.grid, hBird.world, hBird.allAgents, false, 'afternoon');
      if (hBird.birdTrail.length > 10 && !hBird.director.isDoorServiceActive) break;
    }
    expect(hBird.birdTrail.length).toBeGreaterThan(20);
    for (let i = 1; i < hBird.birdTrail.length; i++) {
      const a = hBird.birdTrail[i - 1];
      const b = hBird.birdTrail[i];
      if (segmentCrossesAnyFenceOrWall(a.x, a.z, b.x, b.z)) {
        expect(Math.min(a.y, b.y)).toBeGreaterThanOrEqual(1.25);
      }
    }
  });

  it('Task 2: builds Robin, Blue Tit & Blackbird feeder birds (0 PointLights), perches them on garden feeders in daytime, flies strictly over fences, and shelters in rain/night', () => {
    const noop = () => {};
    const grad = { addColorStop: noop };
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        measureText: () => ({ width: 40 }),
      } as Record<string, unknown>,
      { get: (t, p: string) => (p in t ? t[p] : noop) }
    );
    vi.stubGlobal('document', {
      createElement: () => ({ width: 256, height: 256, getContext: () => ctx }),
    });
    vi.stubGlobal(
      'Image',
      class MockImage {
        crossOrigin = '';
        onload: (() => void) | null = null;
        set src(_v: string) {}
      }
    );

    const speciesList: GardenBirdSpecies[] = ['robin', 'blue_tit', 'blackbird'];
    for (const sp of speciesList) {
      const mesh = buildGardenBirdMesh(sp);
      expect(mesh.name).toContain('GardenBird_');
      expect(mesh.getObjectByName('BirdWingL')).toBeTruthy();
      expect(mesh.getObjectByName('BirdWingR')).toBeTruthy();
      let lights = 0;
      mesh.traverse((o) => {
        if (o instanceof THREE.PointLight) lights++;
      });
      expect(lights).toBe(0);
    }

    const dollhouse = new DollhouseScene();
    dollhouse.setGardenEnvironment('summer', 'clear', 'afternoon');
    expect(dollhouse.scene.getObjectByName('Ambient_Feeder_Birds_Flock')).toBeTruthy();

    // Strict 4-PointLight GPU budget preserved!
    let pointLightCount = 0;
    dollhouse.scene.traverse((o) => {
      if (o instanceof THREE.PointLight) pointLightCount++;
    });
    expect(pointLightCount).toBe(4);

    const statsStart = dollhouse.garden.getGardenStats();
    expect(statsStart.feederBirdCount).toBeGreaterThanOrEqual(4);
    expect(statsStart.feederBirdSpecies).toContain('robin');
    expect(statsStart.feederBirdSpecies).toContain('blue_tit');
    expect(statsStart.feederBirdSpecies).toContain('blackbird');

    // Step 22 seconds of daytime garden activity -> verify multiple birds land & feed on feeders and fly strictly OVER fences!
    let maxFeedingObserved = 0;
    const feedersVisited = new Set<string>();
    let prevPositions = dollhouse.garden.getFeederBirdSnapshot().map((b) => ({ ...b.pos, phase: b.phase }));

    for (let tick = 0; tick < 440; tick++) {
      dollhouse.garden.update(0.05);
      const snap = dollhouse.garden.getFeederBirdSnapshot();
      let feedingNow = 0;
      for (let i = 0; i < snap.length; i++) {
        const b = snap[i];
        const prev = prevPositions[i];
        if (b.phase === 'feeding') {
          feedingNow++;
          feedersVisited.add(b.feederName);
          expect(b.pos.y).toBeGreaterThanOrEqual(0.95);
        }
        if (
          (b.phase === 'flying_in' || b.phase === 'flying_out') &&
          (prev.phase === 'flying_in' || prev.phase === 'flying_out') &&
          segmentCrossesAnyFenceOrWall(prev.x, prev.z, b.pos.x, b.pos.z)
        ) {
          expect(Math.min(prev.y, b.pos.y)).toBeGreaterThanOrEqual(1.35);
        }
      }
      if (feedingNow > maxFeedingObserved) maxFeedingObserved = feedingNow;
      prevPositions = snap.map((b) => ({ ...b.pos, phase: b.phase }));
    }

    expect(maxFeedingObserved).toBeGreaterThanOrEqual(2);
    expect(feedersVisited.size).toBeGreaterThanOrEqual(2);

    // Rain & Night: ambient birds shelter cleanly away from feeders!
    dollhouse.setGardenEnvironment('summer', 'rain', 'afternoon');
    for (let tick = 0; tick < 80; tick++) dollhouse.garden.update(0.05);
    expect(dollhouse.garden.getGardenStats().feederBirdsFeeding).toBe(0);

    dollhouse.setGardenEnvironment('summer', 'clear', 'night');
    for (let tick = 0; tick < 80; tick++) dollhouse.garden.update(0.05);
    expect(dollhouse.garden.getGardenStats().feederBirdsFeeding).toBe(0);
  });

  it('Task 3A: Raja, Billie, Milo (cat flap) and Queen Rani (Back Door only) all roll belly-up on open West Lawn with zero fence clipping', () => {
    // 1. Cat-flap pets: Billie & Milo perform lawn_roll cleanly
    const h = createGardenHarness();
    expect(h.director.triggerCatFlapTrip(h.agents.rani, h.grid, h.agents, h.allAgents, h.callbacks, 'lawn_roll')).toBe(false); // Rani STILL refuses cat flap!
    expect(h.director.triggerCatFlapTrip(h.agents.billie, h.grid, h.agents, h.allAgents, h.callbacks, 'lawn_roll')).toBe(true);
    expect(h.director.triggerCatFlapTrip(h.agents.milo, h.grid, h.agents, h.allAgents, h.callbacks, 'lawn_roll')).toBe(true);

    let sawBillieRoll = false;
    let sawMiloRoll = false;
    for (let tick = 0; tick < 900; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.billie.isOutdoors && h.agents.billie.catAction === 'belly_roll') {
        sawBillieRoll = true;
        for (const rect of OUTDOOR_GROUND_OBSTACLES) {
          expect(pointInsideRect2D(h.agents.billie.position.x, h.agents.billie.position.z, rect)).toBe(false);
        }
      }
      if (h.agents.milo.isOutdoors && h.agents.milo.miloAction === 'belly_roll') {
        sawMiloRoll = true;
        for (const rect of OUTDOOR_GROUND_OBSTACLES) {
          expect(pointInsideRect2D(h.agents.milo.position.x, h.agents.milo.position.z, rect)).toBe(false);
        }
      }
      if (
        sawBillieRoll &&
        sawMiloRoll &&
        !h.director.isCatUsingCatFlap('billie') &&
        !h.director.isCatUsingCatFlap('milo')
      ) {
        break;
      }
    }

    expect(sawBillieRoll).toBe(true);
    expect(sawMiloRoll).toBe(true);
    expect(h.agents.billie.isOutdoors).toBe(false);
    expect(h.agents.milo.isOutdoors).toBe(false);
    expect(h.agents.billie.catAction).toBe('none');
    expect(h.agents.milo.miloAction).toBe('none');

    // 2. Queen Rani via Back Door Service rolls on the sunlit lawn & returns cleanly via Kandy!
    const hRani = createGardenHarness();
    expect(
      hRani.director.triggerRaniDoorService(hRani.grid, hRani.agents, hRani.allAgents, hRani.callbacks, 'back', 'lawn_roll')
    ).toBe(true);
    let sawRaniRoll = false;
    for (let tick = 0; tick < 1100; tick++) {
      hRani.director.update(0.05, hRani.grid, hRani.world, hRani.props, hRani.agents, hRani.allAgents, true, 'afternoon', 'clear', hRani.callbacks);
      for (const a of hRani.allAgents) a.update(0.05, hRani.grid, hRani.world, hRani.allAgents, false, 'afternoon');
      if (hRani.agents.rani.isOutdoors && hRani.agents.rani.catAction === 'belly_roll') {
        sawRaniRoll = true;
      }
      if (sawRaniRoll && !hRani.director.isDoorServiceActive) break;
    }
    expect(sawRaniRoll).toBe(true);
    expect(hRani.agents.rani.isOutdoors).toBe(false);
    expect(hRani.agents.rani.catAction).toBe('none');
  });

  it('Task 3B: All 4 pets sit & snooze on West Patio furniture without stacking, release seat occupancy cleanly on completion or mid-snooze cancel, and Milo can also chase birds', () => {
    const h = createGardenHarness();
    expect(h.director.triggerCatFlapTrip(h.agents.billie, h.grid, h.agents, h.allAgents, h.callbacks, 'patio_snooze')).toBe(true);
    expect(h.director.triggerCatFlapTrip(h.agents.raja, h.grid, h.agents, h.allAgents, h.callbacks, 'patio_snooze')).toBe(true);

    let sawBillieNapOnPatio = false;
    let sawRajaNapOnPatio = false;
    let sawSimultaneousDistinctSeats = false;

    for (let tick = 0; tick < 1100; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      const billieUp = h.agents.billie.isOutdoors && h.agents.billie.position.y >= 0.34 && h.agents.billie.state === 'napping';
      const rajaUp = h.agents.raja.isOutdoors && h.agents.raja.position.y >= 0.34 && h.agents.raja.state === 'napping';
      if (billieUp) sawBillieNapOnPatio = true;
      if (rajaUp) sawRajaNapOnPatio = true;
      if (billieUp && rajaUp) {
        const sep = Math.hypot(
          h.agents.billie.position.x - h.agents.raja.position.x,
          h.agents.billie.position.z - h.agents.raja.position.z
        );
        expect(sep).toBeGreaterThanOrEqual(0.75);
        expect(h.director.occupiedOutdoorSeatCount).toBe(2);
        sawSimultaneousDistinctSeats = true;
      }
      if (
        sawBillieNapOnPatio &&
        sawRajaNapOnPatio &&
        !h.director.isCatUsingCatFlap('billie') &&
        !h.director.isCatUsingCatFlap('raja')
      ) {
        break;
      }
    }

    expect(sawBillieNapOnPatio).toBe(true);
    expect(sawRajaNapOnPatio).toBe(true);
    expect(sawSimultaneousDistinctSeats).toBe(true);
    expect(h.director.occupiedOutdoorSeatCount).toBe(0);
    expect(h.agents.billie.isOutdoors).toBe(false);
    expect(h.agents.raja.isOutdoors).toBe(false);

    // Mid-snooze cancellation MUST release outdoorSeatOccupancy immediately & bring pet safely indoors!
    const hCancel = createGardenHarness();
    expect(hCancel.director.triggerCatFlapTrip(hCancel.agents.milo, hCancel.grid, hCancel.agents, hCancel.allAgents, hCancel.callbacks, 'patio_snooze')).toBe(true);
    for (let tick = 0; tick < 350; tick++) {
      hCancel.director.update(0.05, hCancel.grid, hCancel.world, hCancel.props, hCancel.agents, hCancel.allAgents, false, 'afternoon', 'clear', hCancel.callbacks);
      for (const a of hCancel.allAgents) a.update(0.05, hCancel.grid, hCancel.world, hCancel.allAgents, false, 'afternoon');
      if (hCancel.agents.milo.isOutdoors && hCancel.agents.milo.state === 'napping') break;
    }
    expect(hCancel.agents.milo.state).toBe('napping');
    expect(hCancel.director.occupiedOutdoorSeatCount).toBe(1);
    hCancel.director.cancelAll(hCancel.agents, hCancel.world, hCancel.callbacks, hCancel.grid);
    expect(hCancel.director.occupiedOutdoorSeatCount).toBe(0);
    expect(hCancel.agents.milo.isOutdoors).toBe(false);
    expect(hCancel.agents.milo.position.y).toBe(0);

    // Milo can also playfully chase a garden bird!
    const hMiloBird = createGardenHarness();
    expect(
      hMiloBird.director.triggerCatFlapTrip(hMiloBird.agents.milo, hMiloBird.grid, hMiloBird.agents, hMiloBird.allAgents, hMiloBird.callbacks, 'chase_bird')
    ).toBe(true);
    for (let tick = 0; tick < 950; tick++) {
      hMiloBird.director.update(0.05, hMiloBird.grid, hMiloBird.world, hMiloBird.props, hMiloBird.agents, hMiloBird.allAgents, false, 'afternoon', 'clear', hMiloBird.callbacks);
      for (const a of hMiloBird.allAgents) a.update(0.05, hMiloBird.grid, hMiloBird.world, hMiloBird.allAgents, false, 'afternoon');
      if (hMiloBird.birdTrail.length > 10 && !hMiloBird.director.isCatUsingCatFlap('milo')) break;
    }
    expect(hMiloBird.birdTrail.length).toBeGreaterThan(20);
    expect(hMiloBird.agents.milo.isOutdoors).toBe(false);
  });

  it('Task 4A: Kandy walks out the Back Door to sit on a West Patio seat, smokes while watching outdoor pets play without sharing cushions, and returns cleanly (plus rain abort)', () => {
    const h = createGardenHarness();
    // Have Billie snoozing on a patio seat simultaneously so Kandy MUST pick a DIFFERENT patio cushion!
    expect(
      h.director.triggerCatFlapTrip(h.agents.billie, h.grid, h.agents, h.allAgents, h.callbacks, 'patio_snooze')
    ).toBe(true);
    expect(
      h.director.triggerKandyGardenSmoke(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks, 'clear', 'afternoon')
    ).toBe(true);

    let sawBackDoorOpenOut = false;
    let sawKandySmokingOnPatio = false;
    let sawWatchingPetBubble = false;
    let sawBothOnDistinctPatioSeats = false;
    const kandyOutdoorTrail: Array<{ x: number; z: number }> = [];

    for (let tick = 0; tick < 1400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (h.doorState.back) sawBackDoorOpenOut = true;
      if (h.agents.kandy.isOutdoors) {
        kandyOutdoorTrail.push({ x: h.agents.kandy.position.x, z: h.agents.kandy.position.z });
      }
      if (
        h.agents.kandy.isOutdoors &&
        h.agents.kandy.isSmoking &&
        h.agents.kandy.state === 'sitting' &&
        h.agents.kandy.position.y >= 0.34
      ) {
        sawKandySmokingOnPatio = true;
        if (h.agents.billie.isOutdoors && h.agents.billie.position.y >= 0.34) {
          const sep = Math.hypot(
            h.agents.kandy.position.x - h.agents.billie.position.x,
            h.agents.kandy.position.z - h.agents.billie.position.z
          );
          expect(sep).toBeGreaterThanOrEqual(0.75);
          sawBothOnDistinctPatioSeats = true;
        }
      }
      if (h.bubbles.some((b) => b.speakerId === 'kandy' && b.text.toLowerCase().includes('garden'))) {
        sawWatchingPetBubble = true;
      }
      if (sawKandySmokingOnPatio && !h.director.isKandyGardenSmoking) break;
    }

    expect(sawBackDoorOpenOut).toBe(true);
    expect(sawKandySmokingOnPatio).toBe(true);
    expect(sawBothOnDistinctPatioSeats).toBe(true);
    expect(sawWatchingPetBubble).toBe(true);
    expect(h.sounds).toContain('door_open');
    expect(h.sounds).toContain('door_close');
    expect(h.sounds).toContain('smoke_lighter');
    expect(h.agents.kandy.isOutdoors).toBe(false);
    expect(h.agents.kandy.isSmoking).toBe(false);
    expect(h.doorState.back).toBe(false);
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    expect(kandyOutdoorTrail.length).toBeGreaterThan(20);

    // Rain starting mid-garden-smoke smoothly sends Kandy back indoors via Back Door & releases seat!
    const hRain = createGardenHarness();
    expect(
      hRain.director.triggerKandyGardenSmoke(hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, hRain.callbacks, 'clear', 'afternoon')
    ).toBe(true);
    for (let tick = 0; tick < 500; tick++) {
      hRain.director.update(0.05, hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, false, 'afternoon', 'clear', hRain.callbacks);
      for (const a of hRain.allAgents) a.update(0.05, hRain.grid, hRain.world, hRain.allAgents, false, 'afternoon');
      if (hRain.director.kandyGardenSmokePhase === 'smoking_watching') break;
    }
    expect(hRain.director.kandyGardenSmokePhase).toBe('smoking_watching');
    for (let tick = 0; tick < 500; tick++) {
      hRain.director.update(0.05, hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, false, 'afternoon', 'rain', hRain.callbacks);
      for (const a of hRain.allAgents) a.update(0.05, hRain.grid, hRain.world, hRain.allAgents, false, 'afternoon');
      if (!hRain.director.isKandyGardenSmoking) break;
    }
    expect(hRain.director.isKandyGardenSmoking).toBe(false);
    expect(hRain.agents.kandy.isOutdoors).toBe(false);
    expect(hRain.agents.kandy.isSmoking).toBe(false);
    expect(hRain.doorState.back).toBe(false);
    expect(hRain.director.occupiedOutdoorSeatCount).toBe(0);
  });

  it('Task 4B: Queen Rani Back Door Service cleanly preempts Kandy Garden Smoke without stranding Kandy or leaving Back Door stuck open', () => {
    const h = createGardenHarness();
    expect(
      h.director.triggerKandyGardenSmoke(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks, 'clear', 'afternoon')
    ).toBe(true);
    for (let tick = 0; tick < 500; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.kandyGardenSmokePhase === 'smoking_watching') break;
    }
    expect(h.director.kandyGardenSmokePhase).toBe('smoking_watching');

    expect(
      h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'back', 'lawn_roll')
    ).toBe(true);
    for (let tick = 0; tick < 1100; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (!h.director.isDoorServiceActive) break;
    }

    expect(h.director.isKandyGardenSmoking).toBe(false);
    expect(h.director.isDoorServiceActive).toBe(false);
    expect(h.agents.kandy.isOutdoors).toBe(false);
    expect(h.agents.kandy.isSmoking).toBe(false);
    expect(h.agents.rani.isOutdoors).toBe(false);
    expect(h.doorState.back).toBe(false);
    expect(h.director.occupiedOutdoorSeatCount).toBe(0);
  });

  it('Task 4C: Raja & Milo play high-energy Best-Pals Chase outside on the West Garden Lawn with zero fence/wall clipping and safe mid-flap rain abort', () => {
    const h = createGardenHarness();
    expect(
      h.director.triggerOutdoorRajaMiloChase(h.grid, h.agents, h.allAgents, h.callbacks, 'clear', 'afternoon', true)
    ).toBe(true);

    let sawBothOnWestLawn = false;
    const rajaTrail: Array<{ x: number; z: number }> = [];
    const miloTrail: Array<{ x: number; z: number }> = [];

    for (let tick = 0; tick < 1200; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (h.agents.raja.isOutdoors && h.director.outdoorGardenChasePhase === 'chasing_lawn') {
        rajaTrail.push({ x: h.agents.raja.position.x, z: h.agents.raja.position.z });
      }
      if (h.agents.milo.isOutdoors && h.director.outdoorGardenChasePhase === 'chasing_lawn') {
        miloTrail.push({ x: h.agents.milo.position.x, z: h.agents.milo.position.z });
      }
      if (
        h.agents.raja.isOutdoors &&
        h.agents.milo.isOutdoors &&
        h.agents.raja.position.x < -2.9 &&
        h.agents.milo.position.x < -2.9
      ) {
        sawBothOnWestLawn = true;
      }
      if (sawBothOnWestLawn && !h.director.isOutdoorGardenChaseActive) break;
    }

    expect(sawBothOnWestLawn).toBe(true);
    expect(rajaTrail.length).toBeGreaterThan(20);
    expect(miloTrail.length).toBeGreaterThan(20);
    for (let i = 1; i < rajaTrail.length; i++) {
      for (const rect of OUTDOOR_GROUND_OBSTACLES) {
        expect(segmentIntersectsRect2D(rajaTrail[i - 1].x, rajaTrail[i - 1].z, rajaTrail[i].x, rajaTrail[i].z, rect)).toBe(false);
      }
    }
    for (let i = 1; i < miloTrail.length; i++) {
      for (const rect of OUTDOOR_GROUND_OBSTACLES) {
        expect(segmentIntersectsRect2D(miloTrail[i - 1].x, miloTrail[i - 1].z, miloTrail[i].x, miloTrail[i].z, rect)).toBe(false);
      }
    }
    expect(h.agents.raja.isOutdoors).toBe(false);
    expect(h.agents.milo.isOutdoors).toBe(false);
    expect(h.agents.raja.speedMultiplier).toBe(1.0);
    expect(h.agents.milo.speedMultiplier).toBe(1.0);
    expect(h.leases.hasLease(h.agents.raja)).toBe(false);
    expect(h.leases.hasLease(h.agents.milo)).toBe(false);

    // Mid-flap rain abort (when Raja is outside and Milo is still heading to flap indoors) returns both safely indoors!
    const hRain = createGardenHarness();
    hRain.agents.milo.position = { x: 10.25, y: 0, z: 3.25 }; // Far in Living Room while Raja is right in Kitchen
    expect(
      hRain.director.triggerOutdoorRajaMiloChase(hRain.grid, hRain.agents, hRain.allAgents, hRain.callbacks, 'clear', 'afternoon', true)
    ).toBe(true);
    for (let tick = 0; tick < 200; tick++) {
      hRain.director.update(0.05, hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, false, 'afternoon', 'clear', hRain.callbacks);
      for (const a of hRain.allAgents) a.update(0.05, hRain.grid, hRain.world, hRain.allAgents, false, 'afternoon');
      if (hRain.agents.raja.isOutdoors && !hRain.agents.milo.isOutdoors) break;
    }
    // Rain starts mid-exit!
    for (let tick = 0; tick < 400; tick++) {
      hRain.director.update(0.05, hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, false, 'afternoon', 'rain', hRain.callbacks);
      for (const a of hRain.allAgents) a.update(0.05, hRain.grid, hRain.world, hRain.allAgents, false, 'afternoon');
      if (!hRain.director.isOutdoorGardenChaseActive) break;
    }
    expect(hRain.director.isOutdoorGardenChaseActive).toBe(false);
    expect(hRain.agents.raja.isOutdoors).toBe(false);
    expect(hRain.agents.milo.isOutdoors).toBe(false);
    expect(hRain.agents.raja.position.y).toBe(0);
    expect(hRain.agents.milo.position.y).toBe(0);
    expect(hRain.leases.hasLease(hRain.agents.raja)).toBe(false);
    expect(hRain.leases.hasLease(hRain.agents.milo)).toBe(false);
  });

  it('Task 5: wires right-click garden pill actions for all 5 cast, 60s DVR Replay outdoor smoke/patio-snooze/lawn-roll parity, Priority Matrix rows & V2.53+ version', () => {
    expect(APP_VERSION).toMatch(/^V2\.(5[3-9]|[6-9]\d)$/);
    expect(MASTER_MATRIX_ROWS.some((r) => r.behavior.toLowerCase().includes('garden smoke'))).toBe(true);
    expect(MASTER_MATRIX_ROWS.some((r) => r.behavior.toLowerCase().includes('garden chase'))).toBe(true);

    const h = createGardenHarness();
    const petDirector = new PetBehaviorDirector(h.leases);
    const submitted: string[] = [];
    const deps = {
      navGrid: h.grid,
      worldRegistry: h.world,
      propManager: h.props,
      agentById: {
        kandy: h.agents.kandy,
        rani: h.agents.rani,
        raja: h.agents.raja,
        billie: h.agents.billie,
        milo: h.agents.milo,
      },
      agents: h.allAgents,
      activityAgents: h.agents,
      activityDirector: h.director,
      activityCallbacks: h.callbacks,
      petDirector,
      getWeather: () => 'clear' as const,
      getTimeOfDay: () => 'afternoon' as const,
      isAgentFree: () => true,
      submitManualAction: (opts: PillManualActionSubmission) => {
        if (opts.dedupeKey) submitted.push(opts.dedupeKey);
        opts.execute();
      },
      commandAgentToFurniture: () => {},
    };

    const kandyIds = buildCharacterPillActions('kandy', deps).actions.map((a) => a.id);
    expect(kandyIds).toContain('kandy:garden_smoke');

    const raniIds = buildCharacterPillActions('rani', deps).actions.map((a) => a.id);
    expect(raniIds).toContain('rani:lawn_roll');
    expect(raniIds).toContain('rani:patio_snooze');

    const rajaIds = buildCharacterPillActions('raja', deps).actions.map((a) => a.id);
    expect(rajaIds).toContain('raja:garden_chase');
    expect(rajaIds).toContain('raja:lawn_roll');
    expect(rajaIds).toContain('raja:patio_snooze');

    const billieIds = buildCharacterPillActions('billie', deps).actions.map((a) => a.id);
    expect(billieIds).toContain('billie:lawn_roll');
    expect(billieIds).toContain('billie:patio_snooze');

    const miloIds = buildCharacterPillActions('milo', deps).actions.map((a) => a.id);
    expect(miloIds).toContain('milo:garden_chase');
    expect(miloIds).toContain('milo:lawn_roll');
    expect(miloIds).toContain('milo:patio_snooze');

    // Trigger Kandy Garden Smoke directly from right-click menu action!
    const smokeItem = buildCharacterPillActions('kandy', deps).actions.find(
      (a) => a.id === 'kandy:garden_smoke'
    )!;
    smokeItem.onClick();
    expect(submitted).toContain('kandy:garden_smoke');
    expect(h.director.isKandyGardenSmoking).toBe(true);

    // 60s DVR ReplayRecorder round-trip for outdoor patio smoking + patio napping + lawn belly roll!
    const rec = new ReplayRecorder();
    h.agents.kandy.position = { x: -0.6, y: 0.35, z: 3.55 };
    h.agents.kandy.state = 'sitting';
    h.agents.kandy.isSmoking = true;
    h.agents.billie.position = { x: -1.84, y: 0.37, z: 1.2 };
    h.agents.billie.state = 'napping';
    h.agents.raja.position = { x: -5.5, y: -0.11, z: 3.1 };
    h.agents.raja.catAction = 'belly_roll';

    rec.record(0.1, (timeSec) => ({
      timeSec,
      agents: {
          kandy: {
            id: 'kandy',
            visible: true,
            floor: 0,
            position: { ...h.agents.kandy.position },
            yaw: -Math.PI / 2,
            state: 'sitting',
            speed: 0,
            isEnergeticZoomies: false,
            leapHeight: 0,
            leapProgress: 0,
            stepOverProgress: 0,
            carriedItem: 'none',
            isSmoking: true,
            kandyTrousersDown: false,
            kandyAction: 'none',
            miloAction: 'none',
            catAction: 'none',
            costume: 'normal',
            scenePose: 'none',
            scenePitch: 0,
            sceneRoll: 0,
            targetScale: 1,
            mjolnirMode: 'none',
            isAngry: false,
            isStartled: false,
            isInAwe: false,
            isSecurityMode: false,
            isTuckedUnderBlanket: false,
            laserEyes: false,
            statusLabel: 'Smoking in the garden 🌿🚬',
          },
          billie: {
            id: 'billie',
            visible: true,
            floor: 0,
            position: { ...h.agents.billie.position },
            yaw: 0,
            state: 'napping',
            speed: 0,
            isEnergeticZoomies: false,
            leapHeight: 0,
            leapProgress: 0,
            stepOverProgress: 0,
            carriedItem: 'none',
            isSmoking: false,
            kandyTrousersDown: false,
            kandyAction: 'none',
            miloAction: 'none',
            catAction: 'none',
            costume: 'normal',
            scenePose: 'none',
            scenePitch: 0,
            sceneRoll: 0,
            targetScale: 1,
            mjolnirMode: 'none',
            isAngry: false,
            isStartled: false,
            isInAwe: false,
            isSecurityMode: false,
            isTuckedUnderBlanket: false,
            laserEyes: false,
            statusLabel: 'Snoozing on West Patio Sofa 💤',
          },
          raja: {
            id: 'raja',
            visible: true,
            floor: 0,
            position: { ...h.agents.raja.position },
            yaw: 0.4,
            state: 'idle',
            speed: 0,
            isEnergeticZoomies: false,
            leapHeight: 0,
            leapProgress: 0,
            stepOverProgress: 0,
            carriedItem: 'none',
            isSmoking: false,
            kandyTrousersDown: false,
            kandyAction: 'none',
            miloAction: 'none',
            catAction: 'belly_roll',
            costume: 'normal',
            scenePose: 'none',
            scenePitch: 0,
            sceneRoll: 0,
            targetScale: 1,
            mjolnirMode: 'none',
            isAngry: false,
            isStartled: false,
            isInAwe: false,
            isSecurityMode: false,
            isTuckedUnderBlanket: false,
            laserEyes: false,
            statusLabel: 'Rolling around happily on the lawn! 🌿☀️',
          },
        },
        bubbles: [],
        sleepBubbles: [{ speakerId: 'billie', kind: 'sleep', text: '💤' }],
        props: [],
        vfx: {
          frontDoorOpen: false,
          backDoorOpen: true,
          catFlapDir: 0,
          cabinetMjolnirVisible: true,
          counterKettleVisible: true,
          miloUnderBlanketMound: false,
          bathTapActive: false,
          kitchenTapActive: false,
          toiletPeeActive: false,
          tpMessAmount: 0,
          tpMessFluttering: false,
          redLaserActive: false,
          magicMirrorGlow: 0,
          magicMirrorLacyOpacity: 0,
          magicMirrorPeeActive: false,
          birdActive: false,
          squirrelActive: false,
          thorLightningActive: false,
          olympusActive: false,
          rajaSpeedActive: false,
          rajaFlamesLevel: 0,
          billieShieldActive: false,
          billieRedAlert: false,
          miloFlightActive: false,
          miloLaserActive: false,
          sceneTranslucent: false,
          tugRopeActive: false,
          policeLightActive: false,
          bmwRoofProgress: 0,
        },
      }));

    const frame = rec.getLatestFrame();
    expect(frame).toBeTruthy();
    expect(frame!.vfx.backDoorOpen).toBe(true);
    expect(frame!.agents.kandy?.isSmoking).toBe(true);
    expect(frame!.agents.kandy?.position.y).toBeCloseTo(0.35, 2);
    expect(frame!.agents.billie?.state).toBe('napping');
    expect(frame!.agents.raja?.catAction).toBe('belly_roll');
  });

  it('Pro Review Regressions (Critical #1–#3 & Important #4–#5): outdoor abort paths reset pose, patio elevation & seat occupancy cleanly', () => {
    // 1. Critical #1: doorHardTimeout expiration during rani_outside (patio_snooze) releases seat, resets height & pose
    const h1 = createGardenHarness();
    h1.agents.kandy.position = { x: 3.1, y: 0, z: 4.1 };
    h1.agents.rani.position = { x: 3.55, y: 0, z: 4.1 };
    expect(
      h1.director.triggerRaniDoorService(
        h1.grid,
        h1.agents,
        h1.allAgents,
        h1.callbacks,
        'back',
        'patio_snooze'
      )
    ).toBe(true);
    let raniSnoozing = false;
    for (let i = 0; i < 400; i++) {
      h1.step(0.05);
      if (h1.agents.rani.isOutdoors && h1.agents.rani.position.y > 0.25) {
        raniSnoozing = true;
        break;
      }
    }
    expect(raniSnoozing).toBe(true);
    expect(h1.director.occupiedOutdoorSeatCount).toBe(1);
    // Force hard timeout expiration while Rani is on the elevated cushion
    (h1.director as unknown as { state: { doorHardTimeout: number } }).state.doorHardTimeout = 0.01;
    h1.step(0.05);
    expect(h1.director.doorServicePhase).toBe('rani_waiting_return');
    expect(h1.director.occupiedOutdoorSeatCount).toBe(0);
    expect(h1.agents.rani.position.y).toBeLessThanOrEqual(0.02);
    expect(h1.agents.rani.catAction).toBe('none');

    // 2. Critical #2: summonKandyToLetRaniIn during rani_outside (lawn_roll) resets belly_roll & patio elevation
    const h2 = createGardenHarness();
    h2.agents.kandy.position = { x: 3.1, y: 0, z: 4.1 };
    h2.agents.rani.position = { x: 3.55, y: 0, z: 4.1 };
    h2.director.triggerRaniDoorService(
      h2.grid,
      h2.agents,
      h2.allAgents,
      h2.callbacks,
      'back',
      'lawn_roll'
    );
    let raniRolling = false;
    for (let i = 0; i < 500; i++) {
      h2.step(0.05);
      if (h2.agents.rani.catAction === 'belly_roll') {
        raniRolling = true;
        break;
      }
    }
    expect(raniRolling).toBe(true);
    h2.director.summonKandyToLetRaniIn(h2.grid, h2.agents, h2.allAgents, h2.callbacks);
    expect(h2.director.doorServicePhase).toBe('rani_waiting_return');
    expect(h2.agents.rani.catAction).toBe('none');

    // 3. Important #4: rain during rani_outside aborts patio_snooze promptly & clears seat occupancy
    const h3 = createGardenHarness();
    h3.agents.kandy.position = { x: 3.1, y: 0, z: 4.1 };
    h3.agents.rani.position = { x: 3.55, y: 0, z: 4.1 };
    h3.director.triggerRaniDoorService(
      h3.grid,
      h3.agents,
      h3.allAgents,
      h3.callbacks,
      'back',
      'patio_snooze'
    );
    for (let i = 0; i < 400; i++) {
      h3.step(0.05);
      if (h3.agents.rani.isOutdoors && h3.agents.rani.position.y > 0.25) break;
    }
    expect(h3.director.occupiedOutdoorSeatCount).toBe(1);
    h3.step(0.05, { weather: 'rain' });
    expect(h3.director.doorServicePhase).toBe('rani_waiting_return');
    expect(h3.director.occupiedOutdoorSeatCount).toBe(0);
    expect(h3.agents.rani.position.y).toBeLessThanOrEqual(0.02);

    // 4. Critical #3 & Important #5: manual Raja laser recall from outdoor lawn_roll / patio_snooze
    //    resets belly_roll & elevated height, and cat-flap trips reject rain/night!
    const h4 = createGardenHarness();
    h4.agents.raja.position = { x: 3.5, y: 0, z: 4.35 };
    expect(
      h4.director.triggerCatFlapTrip(
        h4.agents.raja,
        h4.grid,
        h4.agents,
        h4.allAgents,
        h4.callbacks,
        'patio_snooze',
        'rain',
        'afternoon'
      )
    ).toBe(false);
    expect(
      h4.director.triggerCatFlapTrip(
        h4.agents.raja,
        h4.grid,
        h4.agents,
        h4.allAgents,
        h4.callbacks,
        'patio_snooze',
        'clear',
        'afternoon'
      )
    ).toBe(true);
    let rajaOnCushion = false;
    for (let i = 0; i < 400; i++) {
      h4.step(0.05);
      if (h4.agents.raja.isOutdoors && h4.agents.raja.position.y > 0.25) {
        rajaOnCushion = true;
        break;
      }
    }
    expect(rajaOnCushion).toBe(true);
    h4.director.triggerRajaLaserFrenzy(
      h4.grid,
      h4.world,
      h4.agents,
      h4.allAgents,
      h4.callbacks,
      true
    );
    expect(h4.agents.raja.position.y).toBeLessThanOrEqual(0.02);
    expect(h4.agents.raja.catAction).toBe('none');
    expect(h4.director.occupiedOutdoorSeatCount).toBe(0);
  });

  it('Pro Review Regressions (Important #1–#3, #6–#9): stagger, door isolation, slow tempo, queue TTL & sibling guards', () => {
    // 1. Important #2: Outdoor Raja + Milo chase strictly staggers cat-flap exit (Milo waits until Raja is out!)
    const h1 = createGardenHarness();
    h1.agents.raja.position = { x: 3.5, y: 0, z: 4.35 };
    h1.agents.milo.position = { x: 3.0, y: 0, z: 4.35 };
    expect(
      h1.director.triggerOutdoorRajaMiloChase(
        h1.grid,
        h1.agents,
        h1.allAgents,
        h1.callbacks,
        'clear',
        'afternoon',
        true
      )
    ).toBe(true);
    let sawOverlapPush = false;
    let bothOut = false;
    for (let i = 0; i < 300; i++) {
      h1.step(0.05);
      const st = (
        h1.director as unknown as {
          state: { gardenChaseRajaOut: boolean; gardenChaseMiloOut: boolean };
        }
      ).state;
      if (h1.agents.raja.isOutdoors && !st.gardenChaseRajaOut && h1.agents.milo.isOutdoors) {
        sawOverlapPush = true;
      }
      if (st.gardenChaseRajaOut && st.gardenChaseMiloOut) {
        bothOut = true;
        break;
      }
    }
    expect(bothOut).toBe(true);
    expect(sawOverlapPush).toBe(false);

    // 2. Important #3: Front Door teardown NEVER closes the Back Door while Kandy is opening/stepping out for Garden Smoke!
    const h2 = createGardenHarness();
    expect(
      h2.director.triggerKandyGardenSmoke(
        h2.grid,
        h2.world,
        h2.props,
        h2.agents,
        h2.allAgents,
        h2.callbacks,
        'clear',
        'afternoon'
      )
    ).toBe(true);
    let backOpened = false;
    for (let i = 0; i < 500; i++) {
      h2.step(0.05);
      if (h2.doorState.back && h2.director.kandyGardenSmokePhase === 'opening_out') {
        backOpened = true;
        break;
      }
    }
    expect(backOpened).toBe(true);
    // Simulate Front Door service tearing down concurrently
    const doorState = (
      h2.director as unknown as {
        state: { activeDoor: 'front' | 'back'; doorPhase: string };
        doors: { teardownDoorService: (a: ActivityAgents, c: ActivityCallbacks) => void };
      }
    );
    doorState.state.activeDoor = 'front';
    doorState.state.doorPhase = 'rani_approaching_out';
    doorState.doors.teardownDoorService(h2.agents, h2.callbacks);
    expect(h2.doorState.back).toBe(true);

    // 3. Important #7: Slow actionTempo (0.4) + extended patioSnoozeSec (20s -> 50s effective!) completes without hard-timeout teleport!
    const h3 = createGardenHarness();
    getSimConfig().global.actionTempo = 0.4;
    getSimConfig().durations.patioSnoozeSec = 20;
    h3.agents.billie.position = { x: 3.5, y: 0, z: 4.35 };
    expect(
      h3.director.triggerCatFlapTrip(
        h3.agents.billie,
        h3.grid,
        h3.agents,
        h3.allAgents,
        h3.callbacks,
        'patio_snooze'
      )
    ).toBe(true);
    let reachedSnooze = false;
    let sawHopDown = false;
    for (let i = 0; i < 2000; i++) {
      h3.step(0.05);
      const trip = (
        h3.director as unknown as {
          state: { catFlapTrips: Map<string, { outdoorRun: { subPhase: string } | null }> };
        }
      ).state.catFlapTrips.get('billie');
      if (trip?.outdoorRun?.subPhase === 'patio_snoozing') reachedSnooze = true;
      if (trip?.outdoorRun?.subPhase === 'patio_hopping_down') {
        sawHopDown = true;
        break;
      }
    }
    expect(reachedSnooze).toBe(true);
    expect(sawHopDown).toBe(true);
    resetSimConfig();

    // 4. Important #8: ManualActionQueue invokes onDropped on TTL expiry & pill garden actions evaluate -> 'drop' in rain
    const q = new ManualActionQueue();
    let ttlDropped = 0;
    q.submit({
      channel: 'kandy',
      label: 'Expire me',
      agentIds: ['kandy'],
      ttlSec: 0.5,
      evaluate: () => 'wait',
      execute: () => true,
      onDropped: () => {
        ttlDropped++;
      },
    });
    q.update(0.6);
    expect(ttlDropped).toBe(1);

    const h4 = createGardenHarness();
    const petDirector = new PetBehaviorDirector();
    const capturedRain: PillManualActionSubmission[] = [];
    const rainDeps = {
      agentById: h4.agents,
      agents: h4.allAgents,
      navGrid: h4.grid,
      worldRegistry: h4.world,
      propManager: h4.props,
      activityDirector: h4.director,
      activityAgents: h4.agents,
      activityCallbacks: h4.callbacks,
      petDirector,
      getWeather: () => 'rain' as const,
      getTimeOfDay: () => 'afternoon' as const,
      getUkHour: () => 14,
      isAgentFree: () => true,
      submitManualAction: (opts: PillManualActionSubmission) => {
        capturedRain.push(opts);
      },
      commandAgentToFurniture: () => {},
    };
    buildCharacterPillActions('kandy', rainDeps)
      .actions.find((a) => a.id === 'kandy:garden_smoke')!
      .onClick();
    buildCharacterPillActions('raja', rainDeps)
      .actions.find((a) => a.id === 'raja:garden_chase')!
      .onClick();
    buildCharacterPillActions('billie', rainDeps)
      .actions.find((a) => a.id === 'billie:patio_snooze')!
      .onClick();
    expect(capturedRain[0]?.evaluate?.()).toBe('drop');
    expect(capturedRain[1]?.evaluate?.()).toBe('drop');
    expect(capturedRain[2]?.evaluate?.()).toBe('drop');

    // 5. Important #1 & #9: getUninterruptibleRoutineReason / isAgentInGardenRoutine + smoke rejects outdoors
    expect(h2.director.isAgentInGardenRoutine('kandy')).toBe(true);
    expect(h2.director.getUninterruptibleRoutineReason('kandy')).toBeTruthy();
    h2.agents.kandy.isOutdoors = true;
    expect(
      h2.director.triggerKandySmokeBreak(
        h2.grid,
        h2.world,
        h2.props,
        h2.agents,
        h2.allAgents,
        h2.callbacks
      )
    ).toBe(false);
  });

  it('Pro Review Regressions (Minors #1–#4): suet perch outside cage, east sofa seat tag, air adjacency & snow sheltering', () => {
    // Minor #1: shepherd_suet_cage perchPos clears the 0.068m suet cage radius around (11.783, 9.932)
    const suet = FEEDER_PERCH_SPOTS.find((p) => p.id === 'shepherd_suet_cage')!;
    expect(Math.hypot(suet.perchPos.x - 11.783, suet.perchPos.z - 9.932)).toBeGreaterThanOrEqual(0.072);

    // Minor #2: West Patio Lounge Sofa tags East cushion as patio_sofa_east & preferredSeatId is respected
    const noop = () => {};
    const grad = { addColorStop: noop };
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        measureText: () => ({ width: 40 }),
      } as Record<string, unknown>,
      { get: (t, p: string) => (p in t ? t[p] : noop) }
    );
    vi.stubGlobal('document', {
      createElement: () => ({ width: 256, height: 256, getContext: () => ctx }),
    });
    vi.stubGlobal(
      'Image',
      class MockImage {
        crossOrigin = '';
        onload: (() => void) | null = null;
        set src(_v: string) {}
      }
    );
    const scene = new DollhouseScene();
    const eastTagged: string[] = [];
    for (const target of scene.garden.westPatioSeatTargets) {
      target.traverse((obj) => {
        if (obj.userData.westPatioSeat === 'patio_sofa_east') {
          eastTagged.push(obj.name || 'mesh');
        }
      });
    }
    expect(eastTagged.length).toBeGreaterThan(0);

    const h = createGardenHarness();
    h.agents.billie.position = { x: 3.5, y: 0, z: 4.35 };
    expect(
      h.director.triggerCatFlapTrip(
        h.agents.billie,
        h.grid,
        h.agents,
        h.allAgents,
        h.callbacks,
        'patio_snooze',
        'clear',
        'afternoon',
        'patio_sofa_east'
      )
    ).toBe(true);
    for (let i = 0; i < 200; i++) {
      h.step(0.05);
      if (h.director.occupiedOutdoorSeatCount === 1) break;
    }
    const occupiedSeat = (
      h.director as unknown as { state: { outdoorSeatOccupancy: Map<string, string> } }
    ).state.outdoorSeatOccupancy.get('patio_sofa_east');
    expect(occupiedSeat).toBe('billie');

    // Minor #3: air-mode multi-hop path uses AIR_ADJACENCY and flies straight over fences/front wall
    // instead of detouring out through the open Front Gate like ground paths must!
    const airStart = { x: -8.15, z: 2.15 };
    const airGoal = { x: 14.1, z: 3.35 };
    const airPath = findOutdoorWaypointPath(airStart, airGoal, 'air');
    const groundPath = findOutdoorWaypointPath(airStart, airGoal, 'ground');
    const pathLen = (start: { x: number; z: number }, pts: Array<{ x: number; z: number }>) => {
      let len = 0;
      let prev = start;
      for (const p of pts) {
        len += Math.hypot(p.x - prev.x, p.z - prev.z);
        prev = p;
      }
      return len;
    };
    expect(pathLen(airStart, airPath)).toBeLessThan(pathLen(airStart, groundPath) - 1.5);

    // Minor #4: Ambient feeder birds shelter cleanly during snowstorms too
    scene.setGardenEnvironment('winter', 'clear', 'afternoon');
    for (let i = 0; i < 120; i++) scene.garden.update(0.1);
    expect(scene.garden.getFeederBirdSnapshot().some((b) => b.phase !== 'away')).toBe(true);
    scene.setGardenEnvironment('winter', 'snow', 'afternoon');
    for (let i = 0; i < 80; i++) scene.garden.update(0.1);
    expect(scene.garden.getFeederBirdSnapshot().every((b) => b.phase === 'away')).toBe(true);
  });
});
