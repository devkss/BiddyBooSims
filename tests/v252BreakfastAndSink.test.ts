import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SoundEngine, type SoundEffectId } from '../src/audio/SoundEngine';
import { CAST_REGISTRY } from '../src/config/castRegistry';
import { createDefaultSimConfig, resetSimConfig, updateSimConfig } from '../src/config/simConfig';
import { CharacterRig, type CarriedPropKind, type KandyRoutineAction } from '../src/render/CharacterRig';
import {
  buildBreakfastPlateMesh,
  buildCerealBowlMesh,
  buildCerealBoxMesh,
  buildCleanDishMesh,
  buildEggsAndSausagesMesh,
  buildFryingPanMesh,
  buildMilkJugMesh,
} from '../src/render/models/breakfastAndSinkProps';
import { DollhouseVfxController } from '../src/render/vfx/DollhouseVfxController';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { isBreakfastWindow } from '../src/sim/activities/MealAndKitchenModule';
import type { DirtySinkVfxState, KitchenMealVfxState } from '../src/sim/activities/types';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayVfxSnapshot } from '../src/sim/ReplayRecorder';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { createSeededRng, setSimRng } from '../src/sim/rng';

function makeAgent(id: keyof typeof CAST_REGISTRY): CharacterAgent {
  const d = CAST_REGISTRY[id];
  return new CharacterAgent({
    id: d.id,
    displayName: d.displayName,
    species: d.species,
    startTile: d.startTile,
    maxSpeed: d.maxSpeed,
    radius: d.radius,
    energyLevel: d.energyLevel,
  });
}

function createMealHarness() {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  const leases = new AgentLeaseManager();
  const director = new HouseholdActivityDirector(leases);
  const agents: ActivityAgents = {
    kandy: makeAgent('kandy'),
    rani: makeAgent('rani'),
    raja: makeAgent('raja'),
    billie: makeAgent('billie'),
    milo: makeAgent('milo'),
    ginger: makeAgent('ginger'),
  };
  agents.ginger!.isOutdoors = true;
  const allAgents = [agents.kandy, agents.rani, agents.raja, agents.billie, agents.milo];
  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: SoundEffectId[] = [];
  const mealVfxHistory: KitchenMealVfxState[] = [];
  const sinkVfxHistory: DirtySinkVfxState[] = [];
  const kitchenTapHistory: boolean[] = [];
  const doorState = { front: false, back: false };
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => bubbles.push({ speakerId, text }),
    setDoorOpen: (which, open) => {
      doorState[which] = open;
    },
    setCatFlapOpen: () => {},
    setKitchenTapVFX: (active) => kitchenTapHistory.push(active),
    setKitchenMealVFX: (state) => mealVfxHistory.push({
      ...state,
      counterItems: [...state.counterItems],
      tableItems: [...state.tableItems],
    }),
    setDirtySinkVFX: (state) => sinkVfxHistory.push({
      ...state,
      items: [...state.items],
    }),
    playSound: (id) => sounds.push(id),
    runTransientWorldMutation: (fn) => fn(),
  };
  return {
    grid,
    world,
    props,
    leases,
    director,
    agents,
    allAgents,
    bubbles,
    sounds,
    mealVfxHistory,
    sinkVfxHistory,
    kitchenTapHistory,
    doorState,
    callbacks,
  };
}

afterEach(() => {
  resetSimConfig();
  setSimRng(null);
});

function countPointLights(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((c) => {
    if (c instanceof THREE.PointLight) n++;
  });
  return n;
}

function countMeshes(obj: THREE.Object3D): number {
  let n = 0;
  obj.traverse((c) => {
    if (c instanceof THREE.Mesh) n++;
  });
  return n;
}

describe('Milestone 3 (V2.52) — Kandy Breakfast & Kitchen Sink Dirty-Dish Wash-Up', () => {
  it('Task 1: builds all 3D breakfast & sink props with valid geometry and 0 PointLights, registers config keys, and plays new kitchen SFX cleanly', () => {
    const props = [
      buildMilkJugMesh(),
      buildCerealBoxMesh(),
      buildCerealBowlMesh(true),
      buildCerealBowlMesh(false),
      buildEggsAndSausagesMesh(),
      buildFryingPanMesh('empty'),
      buildFryingPanMesh('sizzling'),
      buildBreakfastPlateMesh(true),
      buildBreakfastPlateMesh(false),
      buildCleanDishMesh(),
    ];

    for (const mesh of props) {
      expect(mesh).toBeInstanceOf(THREE.Group);
      expect(countMeshes(mesh)).toBeGreaterThanOrEqual(2);
      expect(countPointLights(mesh)).toBe(0);
    }

    const cfg = createDefaultSimConfig();
    expect(cfg.routines.breakfast).toEqual({ enabled: true, cooldownSec: 210 });
    expect(cfg.routines.sinkWashUp).toEqual({ enabled: true, cooldownSec: 18 });
    expect(cfg.durations.breakfastCookSec).toBe(6.5);
    expect(cfg.durations.breakfastEatSec).toBe(12.0);
    expect(cfg.durations.sinkWashSec).toBe(7.5);

    const engine = new SoundEngine();
    const newSfx: SoundEffectId[] = [
      'cereal_pour',
      'liquid_pour',
      'pan_sizzle',
      'cutlery_clink',
      'dish_wash',
    ];
    for (const id of newSfx) {
      expect(() => engine.play(id)).not.toThrow();
    }
  });

  it('Task 2A: enforces UK 8:00 AM–10:59 AM breakfast window (and manual Morning toggle) with deterministic 50/50 choice via simRandom()', () => {
    expect(isBreakfastWindow('morning', 7)).toBe(false);
    expect(isBreakfastWindow('morning', 8)).toBe(true);
    expect(isBreakfastWindow('morning', 9)).toBe(true);
    expect(isBreakfastWindow('morning', 10)).toBe(true);
    expect(isBreakfastWindow('morning', 11)).toBe(false);
    expect(isBreakfastWindow('afternoon', 9)).toBe(false);
    expect(isBreakfastWindow('evening', 9)).toBe(false);
    expect(isBreakfastWindow('night', 9)).toBe(false);
    // Manual HUD "Morning" override (ukHour undefined) always enables morning breakfast!
    expect(isBreakfastWindow('morning', undefined)).toBe(true);

    // Outside 8..11 AM (ukHour=11), autonomous breakfast does NOT trigger even with zero cooldown
    const hLate = createMealHarness();
    hLate.director.zeroAllAutoCooldowns();
    for (let tick = 0; tick < 40; tick++) {
      hLate.director.update(0.1, hLate.grid, hLate.world, hLate.props, hLate.agents, hLate.allAgents, true, 'morning', 'clear', hLate.callbacks, false, undefined, 11);
    }
    expect(hLate.director.isMealActive).toBe(false);

    // Deterministic 50/50 selection via simRandom() across seeds produces BOTH cereal and cooked breakfast
    const kinds = new Set<string>();
    for (let seed = 100; seed < 112; seed++) {
      setSimRng(createSeededRng(seed));
      const h = createMealHarness();
      expect(
        h.director.triggerKandyBreakfast(undefined, h.grid, h.world, h.agents, h.allAgents, h.callbacks)
      ).toBe(true);
      if (h.director.activeMealKind) kinds.add(h.director.activeMealKind);
    }
    expect(kinds.has('cereal_breakfast')).toBe(true);
    expect(kinds.has('cooked_breakfast')).toBe(true);
  });

  it('Task 2B: Cereal Breakfast executes full Fridge -> Counter -> Cupboard -> Pour -> Return Box -> Dual-Hand Milk+Bowl to Fridge -> Sofa Eat -> Dirty Sink sequence', () => {
    const h = createMealHarness();
    expect(
      h.director.triggerKandyBreakfast('cereal_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.director.isMealActive).toBe(true);
    expect(h.director.activeMealKind).toBe('cereal_breakfast');

    const visitedSteps: string[] = [];
    const seenCarried = new Set<string>();
    const seenActions = new Set<string>();
    let sawCounterMilk = false;

    for (let tick = 0; tick < 2400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      const stepId = h.director.activeMealStepId;
      if (stepId && visitedSteps[visitedSteps.length - 1] !== stepId) {
        visitedSteps.push(stepId);
      }
      if (h.agents.kandy.carriedItem !== 'none') seenCarried.add(h.agents.kandy.carriedItem);
      if (h.agents.kandy.kandyAction !== 'none') seenActions.add(h.agents.kandy.kandyAction);
      const lastMealVfx = h.mealVfxHistory[h.mealVfxHistory.length - 1];
      if (lastMealVfx?.counterItems.includes('milk_jug')) sawCounterMilk = true;
      if (!h.director.isMealActive) break;
    }

    expect(h.director.isMealActive).toBe(false);
    expect(visitedSteps).toEqual([
      'fridge_get_milk',
      'counter_place_milk',
      'cupboard_get_cereal_bowl',
      'counter_pour_cereal',
      'cupboard_return_cereal',
      'counter_pour_milk_spoon',
      'fridge_return_milk',
      'sofa_eat_cereal',
      'sink_drop_cereal_bowl',
    ]);
    expect(sawCounterMilk).toBe(true);
    expect(seenCarried.has('milk_jug')).toBe(true);
    expect(seenCarried.has('cereal_box')).toBe(true);
    expect(seenCarried.has('milk_and_bowl')).toBe(true);
    expect(seenCarried.has('cereal_bowl')).toBe(true);
    expect(seenActions.has('reach_high_cupboard')).toBe(true);
    expect(seenActions.has('eat_meal')).toBe(true);
    expect(h.sounds).toContain('cereal_pour');
    expect(h.sounds).toContain('liquid_pour');
    expect(h.sounds).toContain('cutlery_clink');
    expect(h.director.dirtySinkItems).toContain('cereal_bowl');
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    expect(h.agents.kandy.getActiveSlot()).toBeNull();
    expect(h.agents.kandy.position.y).toBeCloseTo(0, 2);
  });

  it('Task 2C: Cooked Breakfast executes Fridge -> Counter -> Low Cupboard Pan -> Hob Sizzle -> High Cupboard Plate -> Pan to Sink -> Plate to Table -> Sofa Eat -> Plate to Sink', () => {
    const h = createMealHarness();
    expect(
      h.director.triggerKandyBreakfast('cooked_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    const visitedSteps: string[] = [];
    const seenCarried = new Set<string>();
    const seenActions = new Set<string>();
    let sawHobCooking = false;
    let sawTablePlate = false;
    let panInSinkBeforeEating = false;

    for (let tick = 0; tick < 3000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      const stepId = h.director.activeMealStepId;
      if (stepId && visitedSteps[visitedSteps.length - 1] !== stepId) {
        visitedSteps.push(stepId);
      }
      if (h.agents.kandy.carriedItem !== 'none') seenCarried.add(h.agents.kandy.carriedItem);
      if (h.agents.kandy.kandyAction !== 'none') seenActions.add(h.agents.kandy.kandyAction);
      const lastMealVfx = h.mealVfxHistory[h.mealVfxHistory.length - 1];
      if (lastMealVfx?.hobPan === 'cooking') sawHobCooking = true;
      if (lastMealVfx?.tableItems.includes('breakfast_plate')) sawTablePlate = true;
      if (stepId === 'sofa_eat_cooked' && h.director.dirtySinkItems.includes('frying_pan')) {
        panInSinkBeforeEating = true;
      }
      if (!h.director.isMealActive) break;
    }

    expect(h.director.isMealActive).toBe(false);
    expect(visitedSteps).toEqual([
      'fridge_get_eggs_sausages',
      'counter_place_eggs_sausages',
      'low_cupboard_get_pan',
      'hob_cook_breakfast',
      'high_cupboard_get_plate',
      'counter_plate_up',
      'sink_drop_frying_pan',
      'counter_pickup_plate',
      'table_place_plate',
      'sofa_eat_cooked',
      'sink_drop_plate',
    ]);
    expect(sawHobCooking).toBe(true);
    expect(sawTablePlate).toBe(true);
    expect(panInSinkBeforeEating).toBe(true);
    expect(seenCarried.has('eggs_and_sausages')).toBe(true);
    expect(seenCarried.has('frying_pan')).toBe(true);
    expect(seenCarried.has('breakfast_plate')).toBe(true);
    expect(seenActions.has('reach_low_cupboard')).toBe(true);
    expect(seenActions.has('cook_hob')).toBe(true);
    expect(seenActions.has('reach_high_cupboard')).toBe(true);
    expect(seenActions.has('eat_meal')).toBe(true);
    expect(h.sounds).toContain('pan_sizzle');
    expect(h.sounds).toContain('cutlery_clink');
    expect(h.director.dirtySinkItems).toContain('frying_pan');
    expect(h.director.dirtySinkItems).toContain('breakfast_plate');
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    expect(h.agents.kandy.getActiveSlot()).toBeNull();
    expect(h.agents.kandy.position.y).toBeCloseTo(0, 2);
  });

  it('Task 3A: Queen Rani Door Service mid-breakfast parks carried bowl on Coffee Table, lets Rani out/in, then Kandy resumes and finishes to Sink', () => {
    const h = createMealHarness();
    expect(
      h.director.triggerKandyBreakfast('cereal_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    // Advance until Kandy is seated on the sofa eating cereal!
    for (let tick = 0; tick < 1800; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.director.activeMealStepId === 'sofa_eat_cereal' && h.director.mealPhase === 'performing_step') {
        break;
      }
    }
    expect(h.director.activeMealStepId).toBe('sofa_eat_cereal');
    expect(h.agents.kandy.getActiveSlot()).not.toBeNull();

    // Queen Rani demands the Front Door right while Kandy is eating on the sofa!
    expect(h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'front')).toBe(true);

    let sawPausedWithTableBowl = false;
    let sawDoorOpenedForRani = false;
    let sawResumedBreakfast = false;

    for (let tick = 0; tick < 3600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, true, 'morning', 'clear', h.callbacks, true, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.doorState.front) sawDoorOpenedForRani = true;
      const lastVfx = h.mealVfxHistory[h.mealVfxHistory.length - 1];
      if (h.director.hasPausedMeal && lastVfx?.tableItems.includes('cereal_bowl')) {
        sawPausedWithTableBowl = true;
        // Seated reader/eater MUST have vacated sofa cleanly to floor y=0 when paused!
        expect(h.agents.kandy.getActiveSlot()).toBeNull();
        expect(h.agents.kandy.position.y).toBeCloseTo(0, 2);
      }
      if (sawPausedWithTableBowl && h.director.isMealActive) {
        sawResumedBreakfast = true;
      }
      if (sawResumedBreakfast && !h.director.isMealActive && !h.director.hasPausedMeal && !h.director.isDoorServiceActive) {
        break;
      }
    }

    expect(sawDoorOpenedForRani).toBe(true);
    expect(sawPausedWithTableBowl).toBe(true);
    expect(sawResumedBreakfast).toBe(true);
    expect(h.director.isMealActive).toBe(false);
    expect(h.director.hasPausedMeal).toBe(false);
    expect(h.director.dirtySinkItems).toContain('cereal_bowl');
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
  });

  it('Task 3B: Ginger Intruder raid while Kandy is in Kitchen parks breakfast on Counter, Kandy hides behind sofa, then resumes Breakfast after Ginger leaves', () => {
    const h = createMealHarness();
    // Place Billie in Living Room so Ginger enters Kitchen promptly!
    h.agents.billie.position = { x: 8.5, y: 0, z: 3.5 };
    expect(
      h.director.triggerKandyBreakfast('cooked_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    // Advance until Kandy is inside the Kitchen cooking sausages & eggs on the hob!
    for (let tick = 0; tick < 1400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.director.activeMealStepId === 'hob_cook_breakfast' && h.director.mealPhase === 'performing_step') {
        break;
      }
    }
    expect(h.agents.kandy.currentRoom).toBe('kitchen');
    expect(h.director.activeMealStepId).toBe('hob_cook_breakfast');

    // Ginger Intruder sneaks through Back Door cat flap into Kitchen!
    expect(h.director.triggerGingerIntruder(h.grid, h.world, h.agents, h.allAgents, h.callbacks)).toBe(true);

    let sawKandyFleeingWithPausedMeal = false;
    let sawResumedAfterGinger = false;

    for (let tick = 0; tick < 4200; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.director.hasPausedMeal && h.director.fleeingKitchenResidentIds.includes('kandy')) {
        sawKandyFleeingWithPausedMeal = true;
      }
      if (sawKandyFleeingWithPausedMeal && !h.director.isGingerIntruderActive && h.director.isMealActive) {
        sawResumedAfterGinger = true;
      }
      if (sawResumedAfterGinger && !h.director.isMealActive && !h.director.hasPausedMeal) {
        break;
      }
    }

    expect(sawKandyFleeingWithPausedMeal).toBe(true);
    expect(sawResumedAfterGinger).toBe(true);
    expect(h.director.isGingerIntruderActive).toBe(false);
    expect(h.director.isMealActive).toBe(false);
    expect(h.director.hasPausedMeal).toBe(false);
    expect(h.director.dirtySinkItems).toContain('frying_pan');
    expect(h.director.dirtySinkItems).toContain('breakfast_plate');
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
  });

  it('Task 3C: Kandy automatically washes persistent dirty Kitchen Sink dishes on next Kitchen visit, puts them back in cupboards, and preserves unwashed dishes on interruption', () => {
    const h = createMealHarness();
    // Run a Cooked Breakfast so dirtySinkItems has ['frying_pan', 'breakfast_plate']
    expect(
      h.director.triggerKandyBreakfast('cooked_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 3000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (!h.director.isMealActive) break;
    }
    expect(h.director.dirtySinkItems).toEqual(['frying_pan', 'breakfast_plate']);

    // Interrupting mid-wash turns Kitchen Tap OFF and keeps dirtySinkItems intact in sink!
    h.director.zeroAllAutoCooldowns();
    expect(h.director.triggerKandySinkWashUp(h.grid, h.world, h.agents, h.allAgents, h.callbacks)).toBe(true);
    for (let tick = 0; tick < 300; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.sinkWashPhase === 'washing') break;
    }
    expect(h.director.sinkWashPhase).toBe('washing');
    expect(h.kitchenTapHistory[h.kitchenTapHistory.length - 1]).toBe(true);
    h.director.cancelInterruptibleRoutinesForAgent('kandy', h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.isSinkWashActive).toBe(false);
    expect(h.kitchenTapHistory[h.kitchenTapHistory.length - 1]).toBe(false);
    expect(h.director.dirtySinkItems).toEqual(['frying_pan', 'breakfast_plate']); // Still dirty in sink!

    // Now Kandy enters the Kitchen autonomously in the afternoon -> automatically washes up & puts away!
    // Silence unrelated auto triggers so this test deterministically isolates Kitchen-entry Wash-Up & lease release!
    updateSimConfig((d) => {
      d.routines.toilet.enabled = false;
      d.routines.raniDoor.enabled = false;
      d.routines.gingerRaid.enabled = false;
      d.routines.catFlap.enabled = false;
      d.routines.coffee.enabled = false;
      d.routines.smoke.enabled = false;
      d.routines.arcadeGame.enabled = false;
      d.routines.readingBook.enabled = false;
      d.routines.laser.enabled = false;
      d.routines.bellyRoll.enabled = false;
    });
    h.agents.kandy.position = { x: 2.8, y: 0, z: 2.5 };
    h.director.zeroAllAutoCooldowns();
    const seenWashActions = new Set<string>();
    let sawWashingSuds = false;
    let sawTapOn = false;

    for (let tick = 0; tick < 2000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, true, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.kandy.kandyAction !== 'none') seenWashActions.add(h.agents.kandy.kandyAction);
      const lastSink = h.sinkVfxHistory[h.sinkVfxHistory.length - 1];
      if (lastSink?.washing) sawWashingSuds = true;
      if (h.kitchenTapHistory[h.kitchenTapHistory.length - 1]) sawTapOn = true;
      if (sawWashingSuds && !h.director.isSinkWashActive) break;
    }

    expect(sawWashingSuds).toBe(true);
    expect(sawTapOn).toBe(true);
    expect(h.kitchenTapHistory[h.kitchenTapHistory.length - 1]).toBe(false);
    expect(seenWashActions.has('wash_dishes')).toBe(true);
    expect(seenWashActions.has('reach_high_cupboard')).toBe(true);
    expect(seenWashActions.has('reach_low_cupboard')).toBe(true);
    expect(h.sounds).toContain('dish_wash');
    expect(h.director.dirtySinkItems).toHaveLength(0);
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
  });

  it('Task 4A: DollhouseVfxController kitchen meal & dirty sink VFX (0 added PointLights), dual-rig kitchen props/poses (0 phantom mugs), and 60s DVR Replay roundtrip', () => {
    const scene = new THREE.Scene();
    const l1 = new THREE.PointLight(0xffffff, 0, 5);
    const l2 = new THREE.PointLight(0xffffff, 0, 5);
    scene.add(l1, l2);
    const vfx = new DollhouseVfxController(scene, l1, l2);
    expect(countPointLights(scene)).toBe(2);

    // 1. Kitchen Counter prep, Hob sizzling pan + steam, and Coffee Table breakfast plate VFX
    vfx.setKitchenMealVFX({
      counterItems: ['milk_jug', 'cereal_bowl'],
      hobPan: 'cooking',
      tableItems: ['breakfast_plate'],
      counterPos: { x: 4.5, y: 0, z: 1.75 },
      counterRot: 0,
      hobPos: { x: 3.0, y: 0, z: 0.5 },
      hobRot: 0,
      tablePos: { x: 8.25, y: 0, z: 5.0 },
      tableRot: 0,
    });
    vfx.update(0.1);

    const counterGrp = scene.getObjectByName('KitchenMeal_CounterVFX');
    const hobGrp = scene.getObjectByName('KitchenMeal_HobPanVFX');
    const tableGrp = scene.getObjectByName('CoffeeTable_BreakfastVFX');
    expect(counterGrp?.visible).toBe(true);
    expect(hobGrp?.visible).toBe(true);
    expect(tableGrp?.visible).toBe(true);

    // 2. Persistent Dirty Kitchen Sink dish stack + soapy washing suds
    vfx.setDirtySinkVFX({
      items: ['cereal_bowl', 'frying_pan', 'breakfast_plate'],
      washing: true,
      sinkPos: { x: 0.5, y: 0, z: 2.5 },
      sinkRot: 0,
    });
    vfx.update(0.1);
    const sinkGrp = scene.getObjectByName('KitchenSink_DirtyDishesVFX');
    expect(sinkGrp?.visible).toBe(true);
    expect(sinkGrp?.getObjectByName('SinkDirty_cereal_bowl')?.visible).toBe(true);
    expect(sinkGrp?.getObjectByName('SinkDirty_frying_pan')?.visible).toBe(true);
    expect(sinkGrp?.getObjectByName('SinkDirty_breakfast_plate')?.visible).toBe(true);
    expect(sinkGrp?.getObjectByName('SinkWashingSuds')?.visible).toBe(true);
    expect(countPointLights(scene)).toBe(2); // Strictly 0 added PointLights!

    vfx.setDirtySinkVFX({ items: [], washing: false });
    expect(sinkGrp?.visible).toBe(false);

    // 3. Classic CharacterRig carries all 8 kitchen props cleanly with ZERO phantom Coffee Mugs in carrySocket!
    const rig = new CharacterRig('kandy', { deferGlbLoad: true });
    const carrySocket = (rig as unknown as { carrySocket: THREE.Group }).carrySocket;
    const kitchenProps: CarriedPropKind[] = [
      'milk_jug',
      'cereal_box',
      'cereal_bowl',
      'milk_and_bowl',
      'eggs_and_sausages',
      'frying_pan',
      'breakfast_plate',
      'clean_dish',
    ];
    const kitchenActions: KandyRoutineAction[] = [
      'reach_high_cupboard',
      'reach_low_cupboard',
      'cook_hob',
      'eat_meal',
      'wash_dishes',
    ];
    for (const prop of kitchenProps) {
      rig.setCarriedItem(prop);
      expect(carrySocket.children.length).toBe(0);
      for (const act of kitchenActions) {
        rig.setKandyAction(act);
        rig.syncAndUpdate(0.08, { x: 3.5, y: 0, z: 2.0 }, 0, act === 'eat_meal' ? 'sitting' : 'idle', 0);
      }
      // Verify at least one kitchen prop group is visibly mounted on Kandy's Classic arms!
      const visibleKitchenProp =
        prop === 'milk_and_bowl'
          ? Boolean(rig.root.getObjectByName('ClassicKitchenProp_cereal_bowl')?.visible) &&
            Boolean(rig.root.getObjectByName('ClassicKitchenPropLeft_milk_jug')?.visible)
          : Boolean(rig.root.getObjectByName(`ClassicKitchenProp_${prop}`)?.visible);
      expect(visibleKitchenProp).toBe(true);

      rig.setCarriedItem('none');
      if (prop === 'milk_and_bowl') {
        expect(rig.root.getObjectByName('ClassicKitchenProp_cereal_bowl')?.visible).toBe(false);
        expect(rig.root.getObjectByName('ClassicKitchenPropLeft_milk_jug')?.visible).toBe(false);
      } else {
        expect(rig.root.getObjectByName(`ClassicKitchenProp_${prop}`)?.visible).toBe(false);
      }
    }

    // 4. 60s DVR Replay snapshots kitchenMealVfx & dirtySinkVfx cleanly
    const rec = new ReplayRecorder();
    const baseVfx: ReplayVfxSnapshot = {
      frontDoorOpen: false,
      backDoorOpen: false,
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
      kitchenMealVfx: {
        counterItems: ['milk_jug'],
        hobPan: 'cooking',
        tableItems: [],
      },
      dirtySinkVfx: {
        items: ['frying_pan'],
        washing: true,
      },
    };
    rec.record(0.1, (timeSec) => ({ timeSec, agents: {}, bubbles: [], sleepBubbles: [], props: [], vfx: { ...baseVfx } }));
    expect(rec.sampleAt(0.1)?.vfx.kitchenMealVfx?.hobPan).toBe('cooking');
    expect(rec.sampleAt(0.1)?.vfx.dirtySinkVfx?.items).toEqual(['frying_pan']);
  });

  it('Pro Review Critical #1 & Important #1: pausing mid-performing at counter_plate_up or counter_pour_milk_spoon NEVER leaks resumeStepRemainingSec to skip later onArrive steps, and canceling resumed meal never breaks Step 0 of next breakfast', () => {
    // 1. Interrupt Cooked Breakfast mid-counter_plate_up -> resume MUST still drop frying_pan in sink AND place plate on Coffee Table!
    const h = createMealHarness();
    expect(
      h.director.triggerKandyBreakfast('cooked_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    for (let tick = 0; tick < 1800; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.director.activeMealStepId === 'counter_plate_up' && h.director.mealPhase === 'performing_step') {
        break;
      }
    }
    expect(h.director.activeMealStepId).toBe('counter_plate_up');

    // Pause via Set Scene mid-counter_plate_up
    h.director.tidyForSetScene(['kandy'], h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.hasPausedMeal).toBe(true);

    let sawTablePlate = false;
    for (let tick = 0; tick < 3000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      const lastVfx = h.mealVfxHistory[h.mealVfxHistory.length - 1];
      if (lastVfx?.tableItems.includes('breakfast_plate')) sawTablePlate = true;
      if (!h.director.isMealActive && !h.director.hasPausedMeal) break;
    }

    expect(h.director.isMealActive).toBe(false);
    expect(h.director.hasPausedMeal).toBe(false);
    expect(h.director.dirtySinkItems).toContain('frying_pan');
    expect(h.director.dirtySinkItems).toContain('breakfast_plate');
    expect(sawTablePlate).toBe(true);

    // 2. Cancel a resumed breakfast mid-walk, then trigger a brand-new Cereal Breakfast -> Step 0 fridge_get_milk MUST pick up milk_jug!
    const h2 = createMealHarness();
    expect(
      h2.director.triggerKandyBreakfast('cereal_breakfast', h2.grid, h2.world, h2.agents, h2.allAgents, h2.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 1800; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'morning', 'clear', h2.callbacks, false, undefined, 9);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'morning');
      if (h2.director.activeMealStepId === 'sofa_eat_cereal' && h2.director.mealPhase === 'performing_step') break;
    }
    h2.director.tidyForSetScene(['kandy'], h2.agents, h2.world, h2.callbacks, h2.grid);
    expect(h2.director.hasPausedMeal).toBe(true);
    // Let resume begin walking in to_parked_resume / walking_step, then hard-cancel!
    for (let tick = 0; tick < 60; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'morning', 'clear', h2.callbacks, false, undefined, 9);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'morning');
      if (h2.director.isMealActive) break;
    }
    h2.director.cancelAll(h2.agents, h2.world, h2.callbacks, h2.grid);

    // Move Kandy to Living Room center (>1.25m from Fridge) and start brand-new Cereal Breakfast
    h2.agents.kandy.position = { x: 8.5, y: 0, z: 3.0 };
    expect(
      h2.director.triggerKandyBreakfast('cereal_breakfast', h2.grid, h2.world, h2.agents, h2.allAgents, h2.callbacks)
    ).toBe(true);
    let sawFreshMilkPickup = false;
    for (let tick = 0; tick < 600; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'morning', 'clear', h2.callbacks, false, undefined, 9);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'morning');
      if (h2.agents.kandy.carriedItem === 'milk_jug') {
        sawFreshMilkPickup = true;
        break;
      }
    }
    expect(sawFreshMilkPickup).toBe(true);
  });

  it('Pro Review Important #4, #5 & #6: clearDirtySink resets sink VFX, pausedMeal blocks autonomous Arcade/Coffee/Smoke, and slow tempo finishes Breakfast cleanly', () => {
    // 1. clearDirtySink clears persistent dirty dishes & emits empty sink VFX
    const h = createMealHarness();
    expect(
      h.director.triggerKandyBreakfast('cereal_breakfast', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 2400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks, false, undefined, 9);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (!h.director.isMealActive) break;
    }
    expect(h.director.dirtySinkItems).toContain('cereal_bowl');
    h.director.clearDirtySink(h.callbacks);
    expect(h.director.dirtySinkItems).toHaveLength(0);
    expect(h.sinkVfxHistory[h.sinkVfxHistory.length - 1]?.items).toEqual([]);

    // 2. While pausedMeal is waiting to resume, autonomous Arcade / Coffee / Smoke MUST NOT hijack Kandy!
    const h2 = createMealHarness();
    expect(
      h2.director.triggerKandyBreakfast('cereal_breakfast', h2.grid, h2.world, h2.agents, h2.allAgents, h2.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 1800; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'morning', 'clear', h2.callbacks, false, undefined, 9);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'morning');
      if (h2.director.activeMealStepId === 'sofa_eat_cereal' && h2.director.mealPhase === 'performing_step') break;
    }
    h2.director.tidyForSetScene(['kandy'], h2.agents, h2.world, h2.callbacks, h2.grid);
    expect(h2.director.hasPausedMeal).toBe(true);
    h2.director.zeroAllAutoCooldowns();
    updateSimConfig((d) => {
      d.routines.toilet.enabled = false;
      d.routines.raniDoor.enabled = false;
      d.routines.gingerRaid.enabled = false;
    });
    // Tick 0.5s (while pausedMeal resumeDelaySec ~1.4s is still counting down): Arcade/Coffee/Smoke MUST stay idle!
    for (let tick = 0; tick < 10; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, true, 'afternoon', 'clear', h2.callbacks);
    }
    expect(h2.director.isArcadeGameActive).toBe(false);
    expect(h2.director.isKandyMakingCoffee).toBe(false);
    expect(h2.director.isKandySmoking).toBe(false);

    // 3. Slow tempo (actionTempo 0.5, kandy speed 0.5) finishes Cereal Breakfast without premature timeout
    updateSimConfig((d) => {
      d.global.actionTempo = 0.5;
      d.characterSpeeds.kandy = 0.5;
    });
    const hSlow = createMealHarness();
    expect(
      hSlow.director.triggerKandyBreakfast('cereal_breakfast', hSlow.grid, hSlow.world, hSlow.agents, hSlow.allAgents, hSlow.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 4500; tick++) {
      hSlow.director.update(0.05, hSlow.grid, hSlow.world, hSlow.props, hSlow.agents, hSlow.allAgents, false, 'morning', 'clear', hSlow.callbacks, false, undefined, 9);
      for (const a of hSlow.allAgents) a.update(0.05, hSlow.grid, hSlow.world, hSlow.allAgents, false, 'morning');
      if (!hSlow.director.isMealActive) break;
    }
    expect(hSlow.director.isMealActive).toBe(false);
    expect(hSlow.director.dirtySinkItems).toContain('cereal_bowl');
  });
});
