import { afterEach, describe, expect, it } from 'vitest';
import { ManualActionQueue } from '../src/app/ManualActionQueue';
import {
  HARNESS_SCENARIOS,
  TestHarnessRunner,
  type HarnessTimeMode,
} from '../src/app/TestHarnessRunner';
import { INITIAL_PLACEMENTS } from '../src/config/objectCatalog';
import {
  applySimPreset,
  clearSimTraceLog,
  createDefaultSimConfig,
  exportSimConfigJson,
  getSimConfig,
  getSimTraceLog,
  importSimConfigJson,
  resetSimConfig,
  sampleRoutineCooldown,
  sanitizeSimConfig,
  scaledDuration,
  SIM_PRESETS,
  updateSimConfig,
} from '../src/config/simConfig';
import type { WeatherKind } from '../src/dialogue/types';
import type { HouseholdCharacterId } from '../src/render/CharacterRig';
import type { FloorViewMode } from '../src/render/DollhouseScene';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { SetSceneDirector } from '../src/sim/SetSceneDirector';
import { HAMMER_SCENES } from '../src/sim/scenes/hammerScenes';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function buildTestHouse() {
  const navGrid = new NavGrid();
  const worldRegistry = new WorldRegistry(navGrid);
  worldRegistry.loadPlacements(INITIAL_PLACEMENTS, true);
  const propManager = new TabletopPropManager();
  propManager.update(0, worldRegistry);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 16, z: 5 },
    maxSpeed: 1.75,
    radius: 0.25,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 18, z: 5 },
    maxSpeed: 1.35,
    radius: 0.16,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 15, z: 6 },
    maxSpeed: 1.5,
    radius: 0.16,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 19, z: 6 },
    maxSpeed: 1.3,
    radius: 0.17,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 14, z: 4 },
    maxSpeed: 1.48,
    radius: 0.16,
  });
  const ginger = new CharacterAgent({
    id: 'ginger',
    displayName: 'Ginger',
    species: 'cat',
    startTile: { floor: 0, x: 6, z: 12 },
    maxSpeed: 1.45,
    radius: 0.16,
  });

  const agents = [kandy, rani, raja, billie, milo];
  const agentById: Record<HouseholdCharacterId, CharacterAgent> = {
    kandy,
    rani,
    raja,
    billie,
    milo,
  };
  const activityAgents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };

  const activityDirector = new HouseholdActivityDirector();
  activityDirector.syncHomePositions(worldRegistry);
  const petDirector = new PetBehaviorDirector();
  const setSceneDirector = new SetSceneDirector();
  for (const scene of HAMMER_SCENES) setSceneDirector.registerScene(scene);
  const manualActionQueue = new ManualActionQueue();

  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const activityCallbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
  };

  let weather: WeatherKind = 'clear';
  let timeMode: HarnessTimeMode = 'afternoon';
  let floorMode: FloorViewMode = 'both';
  let autonomy = true;
  let ambientChatCooldown = 20;

  const stepTicks = (seconds: number) => {
    const steps = Math.max(1, Math.round(seconds / 0.05));
    const resolvedTime = timeMode === 'night' ? 'night' : timeMode === 'morning' ? 'morning' : 'afternoon';
    for (let i = 0; i < steps; i++) {
      activityDirector.update(
        0.05,
        navGrid,
        worldRegistry,
        propManager,
        activityAgents,
        agents,
        autonomy,
        resolvedTime,
        weather,
        activityCallbacks,
        false
      );
      petDirector.update(
        0.05,
        navGrid,
        worldRegistry,
        billie,
        milo,
        raja,
        autonomy,
        activityCallbacks.showBubble,
        agents
      );
      const peers = activityDirector.isGingerVisible ? [...agents, ginger] : agents;
      for (const a of agents) {
        a.update(0.05, navGrid, worldRegistry, peers, false, resolvedTime);
      }
      if (activityDirector.isGingerVisible) {
        ginger.update(0.05, navGrid, worldRegistry, peers, false, resolvedTime);
      }
    }
  };

  const harness = new TestHarnessRunner({
    navGrid,
    worldRegistry,
    propManager,
    agents,
    agentById,
    activityAgents,
    activityDirector,
    petDirector,
    setSceneDirector,
    manualActionQueue,
    activityCallbacks,
    triggerSetScene: (sceneId) =>
      setSceneDirector.triggerScene(
        sceneId,
        navGrid,
        worldRegistry,
        activityAgents,
        agents,
        { showBubble: activityCallbacks.showBubble }
      ),
    cancelSetScene: () => {
      if (setSceneDirector.isSceneActive) {
        setSceneDirector.cancelActiveScene(activityAgents, {
          showBubble: activityCallbacks.showBubble,
        });
      }
    },
    triggerChat: () => true,
    clearPendingChatAction: () => {},
    getWeather: () => weather,
    setWeather: (w) => {
      weather = w;
    },
    getTimeMode: () => timeMode,
    getResolvedTime: () =>
      timeMode === 'night' ? 'night' : timeMode === 'morning' ? 'morning' : 'afternoon',
    setTimeMode: (m) => {
      timeMode = m;
    },
    getFloorMode: () => floorMode,
    setFloorMode: (m) => {
      floorMode = m;
    },
    getAutonomy: () => autonomy,
    setAutonomy: (en) => {
      autonomy = en;
    },
    getAmbientChatCooldown: () => ambientChatCooldown,
    setAmbientChatCooldown: (s) => {
      ambientChatCooldown = s;
    },
    focusCharacter: () => {},
    stepSimulationSeconds: stepTicks,
    showToast: () => {},
    showBubble: activityCallbacks.showBubble,
  });

  return {
    navGrid,
    worldRegistry,
    propManager,
    agents,
    agentById,
    activityAgents,
    activityDirector,
    petDirector,
    setSceneDirector,
    manualActionQueue,
    activityCallbacks,
    bubbles,
    harness,
    stepTicks,
    getWeather: () => weather,
  };
}

describe('V2.37 SimConfig Store, Presets, Clamping & JSON Serialization', () => {
  afterEach(() => {
    resetSimConfig();
    clearSimTraceLog();
  });

  it('clamps out-of-range imported values and round-trips cleanly via JSON export/import', () => {
    const dirty = sanitizeSimConfig({
      global: { timeScale: 99, actionTempo: 0.01, globalCooldownScale: -5 },
      characterSpeeds: { kandy: 10, milo: 0.02 },
      durations: { smokeSec: 500, toiletSitSec: 0 },
      probabilities: { toiletPooChance: 3.5, tugAcceptRani: -1 },
    });
    expect(dirty.global.timeScale).toBe(4.0);
    expect(dirty.global.actionTempo).toBe(0.4);
    expect(dirty.global.globalCooldownScale).toBe(0.2);
    expect(dirty.characterSpeeds.kandy).toBe(2.5);
    expect(dirty.characterSpeeds.milo).toBe(0.35);
    expect(dirty.durations.smokeSec).toBe(45.0);
    expect(dirty.durations.toiletSitSec).toBe(0.5);
    expect(dirty.probabilities.toiletPooChance).toBe(1);
    expect(dirty.probabilities.tugAcceptRani).toBe(0);

    updateSimConfig((d) => {
      d.durations.smokeSec = 18.5;
      d.interruptions.raniMocksOtherBellyRolls = false;
      d.routines.toilet.cooldownSec = 24;
    });
    const exported = exportSimConfigJson();
    resetSimConfig();
    expect(getSimConfig().durations.smokeSec).toBe(18.0);

    const res = importSimConfigJson(exported);
    expect(res.ok).toBe(true);
    expect(getSimConfig().durations.smokeSec).toBe(18.5);
    expect(getSimConfig().interruptions.raniMocksOtherBellyRolls).toBe(false);
    expect(getSimConfig().routines.toilet.cooldownSec).toBe(24);

    const bad = importSimConfigJson('{not valid json');
    expect(bad.ok).toBe(false);
  });

  it('applies all 5 presets cleanly and scales cooldowns & durations proportionally', () => {
    expect(SIM_PRESETS).toHaveLength(5);
    for (const preset of SIM_PRESETS) {
      const applied = applySimPreset(preset.id);
      expect(applied.activePreset).toBe(preset.id);
    }

    applySimPreset('rapid_qa');
    expect(getSimConfig().global.timeScale).toBe(2.0);
    expect(scaledDuration(10.0)).toBeLessThan(10.0);
    expect(sampleRoutineCooldown('toilet', 0)).toBeLessThan(createDefaultSimConfig().routines.toilet.cooldownSec);
  });
});

describe('V2.37 Live Speed Multipliers & Interruption Rule Overrides', () => {
  afterEach(() => {
    resetSimConfig();
    clearSimTraceLog();
  });

  it('scales CharacterAgent maxSpeed dynamically via characterSpeeds', () => {
    const { agentById } = buildTestHouse();
    const baseMax = agentById.raja.toSteeringBody().maxSpeed;
    updateSimConfig((d) => {
      d.characterSpeeds.raja = 2.0;
    });
    expect(agentById.raja.toSteeringBody().maxSpeed).toBeCloseTo(baseMax * 2.0, 4);
  });

  it('respects raniMocksOtherBellyRolls toggle (ON mocks nearby roller, OFF skips mockery)', () => {
    const { harness, bubbles, stepTicks } = buildTestHouse();
    updateSimConfig((d) => {
      d.interruptions.raniMocksOtherBellyRolls = false;
    });
    harness.runScenario('belly_rani_mocks', 'milo');
    bubbles.length = 0;
    stepTicks(1.0);
    const raniSpoke = bubbles.some((b) => b.speakerId === 'rani');
    expect(raniSpoke).toBe(false);

    updateSimConfig((d) => {
      d.interruptions.raniMocksOtherBellyRolls = true;
    });
    harness.runScenario('belly_rani_mocks', 'milo');
    bubbles.length = 0;
    stepTicks(1.0);
    expect(bubbles.some((b) => b.speakerId === 'rani')).toBe(true);
  });

  it('respects kandyCleansTpOnBathroomEntry toggle when Kandy enters Bathroom with TP mess', () => {
    const { activityDirector, harness, stepTicks } = buildTestHouse();
    updateSimConfig((d) => {
      d.interruptions.kandyCleansTpOnBathroomEntry = false;
    });
    harness.runScenario('bath_contention_triple');
    stepTicks(8.0);
    // Because TP-clean-first is OFF, the Bathroom TP mess remains untouched while Kandy goes straight to the loo!
    expect(activityDirector.bathroomTpMessAmount).toBe(1);
  });
});

describe('V2.37 Test Harness Scenarios, Teleport & Live Diagnostics', () => {
  afterEach(() => {
    resetSimConfig();
    clearSimTraceLog();
  });

  it('exposes all 13 curated scenarios and launches Bathroom Contention Triple-Test cleanly', () => {
    expect(HARNESS_SCENARIOS.length).toBeGreaterThanOrEqual(13);
    const { harness, activityDirector } = buildTestHouse();

    const ok = harness.runScenario('bath_contention_triple');
    expect(ok).toBe(true);
    expect(activityDirector.bathroomTpMessAmount).toBe(1);
    expect(activityDirector.isRaniMagicMirrorActive).toBe(true);
    expect(activityDirector.isKandyOnToilet).toBe(true);
    expect(activityDirector.kandyToiletMode).toBe('poo');
  });

  it('runs deterministic Tug-of-War All-Refuse → Sulk and Queen Rani Drag scenarios', () => {
    const { harness, activityDirector, stepTicks } = buildTestHouse();

    expect(harness.runScenario('tug_all_refuse_sulk')).toBe(true);
    stepTicks(28);
    expect(
      activityDirector.miloTugPhase === 'sulking' ||
        activityDirector.miloTugPhase === 'returning_rope' ||
        activityDirector.miloTugPhase === 'idle'
    ).toBe(true);
    expect(getSimTraceLog().length).toBeGreaterThan(0);

    expect(harness.runScenario('tug_rani_drag')).toBe(true);
    let sawRaniDrag = false;
    for (let i = 0; i < 45; i++) {
      stepTicks(0.5);
      if (activityDirector.miloTugPhase === 'rani_dragging_milo') {
        sawRaniDrag = true;
        break;
      }
    }
    expect(sawRaniDrag).toBe(true);
  });

  it('teleports characters safely, zeroes cooldowns, and exports structured diagnostics JSON', () => {
    const { harness, agentById, navGrid } = buildTestHouse();

    expect(harness.teleportToRoom('milo', 'bedroom_1', false)).toBe(true);
    const miloTile = agentById.milo.getCurrentTile();
    expect(miloTile.floor).toBe(1);
    expect(navGrid.isWalkable(miloTile.floor, miloTile.x, miloTile.z)).toBe(true);

    harness.zeroAllCooldowns();
    const snap = harness.getDiagnosticsSnapshot();
    expect(snap.cast).toHaveLength(5);
    expect(snap.cooldowns.toilet).toBe(0);
    expect(snap.cooldowns.setScenes).toBe(0);
    expect(snap.cooldowns.ambientChat).toBe(0);

    const parsed = JSON.parse(harness.exportDiagnosticsJson());
    expect(parsed.diagnostics.cast).toHaveLength(5);
    expect(parsed.simConfig.version).toBe(2);
    expect(Array.isArray(parsed.traceLog)).toBe(true);

    // Pro Review Critical #2: SIM Studio ▶ button launches billieSecurityWalk cleanly!
    expect(harness.triggerRoutineNow('billieSecurityWalk')).toBe(true);
    harness.resetAllRoutines();
    expect(harness.triggerRoutineNow('arcadeGame')).toBe(true);
    harness.resetAllRoutines();
    expect(harness.triggerRoutineNow('readingBook')).toBe(true);
  });
});
