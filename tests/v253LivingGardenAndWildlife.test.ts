import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SoundEffectId } from '../src/audio/SoundEngine';
import { getSimConfig, resetSimConfig } from '../src/config/simConfig';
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
});
