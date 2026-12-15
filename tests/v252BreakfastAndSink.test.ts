import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SoundEngine, type SoundEffectId } from '../src/audio/SoundEngine';
import { CAST_REGISTRY } from '../src/config/castRegistry';
import { createDefaultSimConfig, resetSimConfig } from '../src/config/simConfig';
import {
  buildBreakfastPlateMesh,
  buildCerealBowlMesh,
  buildCerealBoxMesh,
  buildCleanDishMesh,
  buildEggsAndSausagesMesh,
  buildFryingPanMesh,
  buildMilkJugMesh,
} from '../src/render/models/breakfastAndSinkProps';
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
});
