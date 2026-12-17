import fs from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { SoundEffectId } from '../src/audio/SoundEngine';
import { APP_VERSION } from '../src/config/version';
import { MASTER_MATRIX_ROWS } from '../src/data/priorityRulesData';
import {
  createDefaultSimConfig,
  resetSimConfig,
  sanitizeSimConfig,
  updateSimConfig,
} from '../src/config/simConfig';
import { buildCharacterPillActions } from '../src/app/CharacterPillActions';
import { HARNESS_SCENARIOS } from '../src/app/TestHarnessRunner';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  HumanoidGlbAdapter,
  findStandardHumanoidBones,
  sanitizeHumanoidSkeletonNames,
} from '../src/render/HumanoidGlbAdapter';
import {
  buildBreadLoafMesh,
  buildCheeseBlockMesh,
  buildChickenVegTrayMesh,
  buildDinnerPlateMesh,
  buildHamPackMesh,
  buildLunchSandwichPlateMesh,
  buildSandwichHalfMesh,
} from '../src/render/models/breakfastAndSinkProps';
import { DollhouseVfxController } from '../src/render/vfx/DollhouseVfxController';
import { getCastDescriptor } from '../src/config/castRegistry';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
  type DirtySinkVfxState,
  type KitchenMealVfxState,
} from '../src/sim/HouseholdActivityDirector';
import { isDinnerWindow, isLunchWindow } from '../src/sim/activities/MealAndKitchenModule';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayVfxSnapshot } from '../src/sim/ReplayRecorder';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

type HumanoidUpdateParams = Parameters<HumanoidGlbAdapter['update']>[0];

function createTestGlbKandy() {
  const buf = fs.readFileSync('public/assets/models/kandy_avaturn.glb');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen)) as {
    scene?: number;
    scenes: Array<{ nodes: number[] }>;
    nodes: Array<{
      name?: string;
      children?: number[];
      translation?: [number, number, number];
      rotation?: [number, number, number, number];
      scale?: [number, number, number];
    }>;
  };
  const nodes: THREE.Object3D[] = gltf.nodes.map((n, idx) => {
    const isBone =
      Boolean(n.name) &&
      /hips|spine|neck|head|shoulder|arm|hand|leg|foot|toe/i.test(n.name!);
    const obj = isBone ? new THREE.Bone() : new THREE.Object3D();
    obj.name = n.name || `node_${idx}`;
    if (n.translation) obj.position.fromArray(n.translation);
    if (n.rotation) obj.quaternion.fromArray(n.rotation);
    if (n.scale) obj.scale.fromArray(n.scale);
    return obj;
  });
  gltf.nodes.forEach((n, idx) => {
    if (n.children) {
      for (const c of n.children) nodes[idx].add(nodes[c]);
    }
  });
  const modelRoot = new THREE.Group();
  for (const r of gltf.scenes[gltf.scene ?? 0].nodes) modelRoot.add(nodes[r]);
  const boundsProxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.3));
  boundsProxy.position.set(0, 0.9, 0);
  modelRoot.add(boundsProxy);
  modelRoot.updateMatrixWorld(true);
  sanitizeHumanoidSkeletonNames(modelRoot);
  const bones = findStandardHumanoidBones(modelRoot);
  const Ctor = HumanoidGlbAdapter as unknown as new (
    modelRoot: THREE.Object3D,
    bones: ReturnType<typeof findStandardHumanoidBones>,
    clips: Record<string, THREE.AnimationClip>,
    targetHeight: number,
    extraScale: number,
    yOffset: number,
    isFullCostume: boolean
  ) => HumanoidGlbAdapter;
  return new Ctor(
    modelRoot,
    bones,
    { idle: new THREE.AnimationClip('idle', 1, []), sit: new THREE.AnimationClip('sit', 1, []) },
    1.8,
    1,
    0,
    false
  );
}

function baseHumanoidParams(overrides: Partial<HumanoidUpdateParams> = {}): HumanoidUpdateParams {
  return {
    dt: 0.05,
    elapsed: 1.0,
    clip: 'sit',
    state: 'sitting',
    speed: 0,
    playBoost: false,
    stepOverProgress: -1,
    isSmoking: false,
    smokePhase: 0,
    smokeLiftAmt: 0,
    smokeInhaling: false,
    carriedItem: 'none',
    kandyAction: 'none',
    kandyActionElapsed: 0,
    trousersDown: false,
    isThorCostume: false,
    scenePose: 'none',
    mjolnirMode: 'none',
    mjolnirRaiseBlend: 0,
    isStartled: false,
    isInAwe: false,
    instantSnap: true,
    ...overrides,
  };
}

function worldPos(obj: THREE.Object3D, localPt = new THREE.Vector3()): THREE.Vector3 {
  obj.updateWorldMatrix(true, false);
  return localPt.clone().applyMatrix4(obj.matrixWorld);
}

function makeAgent(id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo' | 'ginger'): CharacterAgent {
  const d = getCastDescriptor(id);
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

function createV254MealHarness() {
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
  const doorState = { front: false, back: false };
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => bubbles.push({ speakerId, text }),
    setDoorOpen: (which, open) => {
      doorState[which] = open;
    },
    setCatFlapOpen: () => {},
    setKitchenTapVFX: () => {},
    setKitchenMealVFX: (state) =>
      mealVfxHistory.push({
        ...state,
        counterItems: [...state.counterItems],
        tableItems: [...state.tableItems],
        diningItems: state.diningItems ? [...state.diningItems] : [],
      }),
    setDirtySinkVFX: (state) =>
      sinkVfxHistory.push({
        ...state,
        items: [...state.items],
      }),
    playSound: (id) => sounds.push(id),
    runTransientWorldMutation: (fn) => fn(),
  };
  director.syncHomePositions(world);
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
    doorState,
    callbacks,
  };
}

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

afterEach(() => {
  resetSimConfig();
  setSimRng(null);
});

describe('V2.54 — Kandy Lunch (1–3 PM Oak Table) & Dinner (6–9 PM Oven Roast)', () => {
  it('Task 1: builds all 3D lunch & dinner food props with valid geometry & 0 PointLights, and registers lunch/dinner SimConfig keys cleanly', () => {
    const props = [
      buildHamPackMesh(),
      buildCheeseBlockMesh(),
      buildBreadLoafMesh(),
      buildLunchSandwichPlateMesh('ham', true),
      buildLunchSandwichPlateMesh('cheese', true),
      buildLunchSandwichPlateMesh('ham', false),
      buildSandwichHalfMesh('ham'),
      buildSandwichHalfMesh('cheese'),
      buildChickenVegTrayMesh('raw'),
      buildChickenVegTrayMesh('cooked'),
      buildChickenVegTrayMesh('dirty'),
      buildDinnerPlateMesh(true, true),
      buildDinnerPlateMesh(true, false),
      buildDinnerPlateMesh(false, false),
    ];

    for (const mesh of props) {
      expect(mesh).toBeInstanceOf(THREE.Group);
      expect(countMeshes(mesh)).toBeGreaterThanOrEqual(2);
      expect(countPointLights(mesh)).toBe(0);
    }

    const cfg = createDefaultSimConfig();
    expect(cfg.routines.lunch).toEqual({ enabled: true, cooldownSec: 210 });
    expect(cfg.routines.dinner).toEqual({ enabled: true, cooldownSec: 210 });
    expect(cfg.durations.lunchEatSec).toBe(13.0);
    expect(cfg.durations.dinnerCookSec).toBe(9.0);
    expect(cfg.durations.dinnerEatSec).toBe(14.0);

    // Partial legacy v2 config missing lunch/dinner keys sanitizes cleanly with defaults
    const migrated = sanitizeSimConfig({
      version: 2,
      activePreset: 'custom',
      routines: { breakfast: { enabled: false, cooldownSec: 180 } },
      durations: { breakfastEatSec: 15 },
    });
    expect(migrated.routines.breakfast).toEqual({ enabled: false, cooldownSec: 180 });
    expect(migrated.routines.lunch).toEqual({ enabled: true, cooldownSec: 210 });
    expect(migrated.routines.dinner).toEqual({ enabled: true, cooldownSec: 210 });
    expect(migrated.durations.lunchEatSec).toBe(13.0);
    expect(migrated.durations.dinnerCookSec).toBe(9.0);
    expect(migrated.durations.dinnerEatSec).toBe(14.0);
  });

  it('Task 2A: enforces UK 1:00–2:59 PM Lunch & 6:00–8:59 PM Dinner windows (plus manual Afternoon/Evening) and deterministic 50/50 ham vs cheese lunch', () => {
    // Lunch window: 13..14 in afternoon (and manual afternoon when ukHour is undefined)
    expect(isLunchWindow('afternoon', 12)).toBe(false);
    expect(isLunchWindow('afternoon', 13)).toBe(true);
    expect(isLunchWindow('afternoon', 14)).toBe(true);
    expect(isLunchWindow('afternoon', 15)).toBe(false);
    expect(isLunchWindow('morning', 13)).toBe(false);
    expect(isLunchWindow('evening', 13)).toBe(false);
    expect(isLunchWindow('afternoon', undefined)).toBe(true);

    // Dinner window: 18..20 in evening (and manual evening when ukHour is undefined)
    expect(isDinnerWindow('evening', 17)).toBe(false);
    expect(isDinnerWindow('evening', 18)).toBe(true);
    expect(isDinnerWindow('evening', 19)).toBe(true);
    expect(isDinnerWindow('evening', 20)).toBe(true);
    expect(isDinnerWindow('evening', 21)).toBe(false);
    expect(isDinnerWindow('afternoon', 18)).toBe(false);
    expect(isDinnerWindow('night', 21)).toBe(false);
    expect(isDinnerWindow('evening', undefined)).toBe(true);

    // Deterministic 50/50 ham vs cheese across seeds
    const lunchKinds = new Set<string>();
    for (let seed = 200; seed < 214; seed++) {
      setSimRng(createSeededRng(seed));
      const h = createV254MealHarness();
      expect(
        h.director.triggerKandyLunch(undefined, h.grid, h.world, h.agents, h.allAgents, h.callbacks)
      ).toBe(true);
      lunchKinds.add(h.director.activeMealKind ?? 'none');
    }
    expect(lunchKinds.has('ham_sandwich_lunch')).toBe(true);
    expect(lunchKinds.has('cheese_sandwich_lunch')).toBe(true);
  });

  it('Task 2B: executes full Lunch (Fridge ham/cheese -> Counter -> Cupboard bread -> Sandwich & Coffee -> Oak Pedestal Table -> Sink) + chair fallback when occupied', () => {
    const h = createV254MealHarness();
    expect(
      h.director.triggerKandyLunch('ham_sandwich_lunch', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    const seenSteps: string[] = [];
    let lunchSeatDefId: string | null = null;
    let sawDiningSandwichAndCoffee = false;
    let sawEatLunchAction = false;

    for (let tick = 0; tick < 3600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks, false, undefined, 13);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      const stepId = h.director.activeMealStepId;
      if (stepId && seenSteps[seenSteps.length - 1] !== stepId) seenSteps.push(stepId);
      if (stepId === 'dining_eat_lunch' && h.director.mealPhase === 'performing_step') {
        lunchSeatDefId = h.agents.kandy.getActiveSlot()?.defId ?? null;
        if (h.agents.kandy.kandyAction === 'eat_lunch') sawEatLunchAction = true;
        const lastVfx = h.mealVfxHistory[h.mealVfxHistory.length - 1];
        if (
          lastVfx?.diningItems?.includes('lunch_plate_ham') &&
          lastVfx?.diningItems?.includes('lunch_coffee_mug')
        ) {
          sawDiningSandwichAndCoffee = true;
        }
      }
      if (!h.director.isMealActive) break;
    }

    expect(seenSteps).toEqual([
      'fridge_get_filling',
      'counter_place_filling',
      'cupboard_get_bread',
      'counter_make_sandwich',
      'cupboard_return_bread',
      'fridge_return_filling',
      'counter_make_lunch_coffee',
      'dining_eat_lunch',
      'sink_drop_lunch_plate',
    ]);
    expect(lunchSeatDefId).toBe('sihoo_office_chair');
    expect(sawDiningSandwichAndCoffee).toBe(true);
    expect(sawEatLunchAction).toBe(true);
    expect(h.director.dirtySinkItems).toContain('lunch_plate');
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    expect(h.agents.kandy.getActiveSlot()).toBeNull();

    // Occupied-chair fallback: if Raja sits in sihoo_office_chair_1, Kandy falls back cleanly to striped_yellow_chair!
    const hBusy = createV254MealHarness();
    const sihooObj = hBusy.world.get('sihoo_office_chair_1')!;
    const sihooSlot = hBusy.world.resolveSlots(sihooObj, 'cat')[0]!;
    hBusy.agents.raja.position = { ...sihooSlot.anchorPos };
    hBusy.agents.raja.state = 'sitting';
    (hBusy.agents.raja as unknown as { activeSlot: typeof sihooSlot }).activeSlot = sihooSlot;

    expect(
      hBusy.director.triggerKandyLunch('cheese_sandwich_lunch', hBusy.grid, hBusy.world, hBusy.agents, hBusy.allAgents, hBusy.callbacks)
    ).toBe(true);
    let fallbackSeatDefId: string | null = null;
    for (let tick = 0; tick < 3600; tick++) {
      hBusy.director.update(0.05, hBusy.grid, hBusy.world, hBusy.props, hBusy.agents, hBusy.allAgents, false, 'afternoon', 'clear', hBusy.callbacks, false, undefined, 14);
      for (const a of hBusy.allAgents) {
        if (a.id !== 'raja') a.update(0.05, hBusy.grid, hBusy.world, hBusy.allAgents, false, 'afternoon');
      }
      if (hBusy.director.activeMealStepId === 'dining_eat_lunch' && hBusy.director.mealPhase === 'performing_step') {
        fallbackSeatDefId = hBusy.agents.kandy.getActiveSlot()?.defId ?? null;
      }
      if (!hBusy.director.isMealActive) break;
    }
    expect(fallbackSeatDefId).toBe('striped_yellow_chair');
    expect(hBusy.director.dirtySinkItems).toContain('lunch_plate');
  });

  it('Task 2C: executes full Dinner (Fridge chicken & veg -> Oven roast with glow -> Counter plate -> Sink tray -> Sofa sit_center eat -> Sink plate) + wash-up cupboard routing', () => {
    const h = createV254MealHarness();
    expect(
      h.director.triggerKandyDinner(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    const seenSteps: string[] = [];
    let sawOvenGlow = false;
    let ovenOffAtEnd = false;
    let dinnerSofaSlot: string | null = null;
    let dinnerCarriedWhileEating = 'none';

    for (let tick = 0; tick < 4200; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'evening', 'clear', h.callbacks, false, undefined, 19);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'evening');
      const stepId = h.director.activeMealStepId;
      if (stepId && seenSteps[seenSteps.length - 1] !== stepId) seenSteps.push(stepId);
      const lastVfx = h.mealVfxHistory[h.mealVfxHistory.length - 1];
      if (lastVfx?.ovenState === 'cooking') sawOvenGlow = true;
      if (stepId === 'sofa_eat_dinner' && h.director.mealPhase === 'performing_step') {
        dinnerSofaSlot = h.agents.kandy.getActiveSlot()?.slotId ?? null;
        dinnerCarriedWhileEating = h.agents.kandy.carriedItem;
      }
      if (!h.director.isMealActive) {
        ovenOffAtEnd = (lastVfx?.ovenState ?? 'none') === 'none';
        break;
      }
    }

    expect(seenSteps).toEqual([
      'fridge_get_chicken_veg',
      'counter_prep_roast',
      'oven_put_in',
      'oven_roast_wait',
      'oven_take_out',
      'high_cupboard_get_dinner_plate',
      'counter_plate_dinner',
      'sink_drop_roast_tray',
      'counter_pickup_dinner_plate',
      'sofa_eat_dinner',
      'sink_drop_dinner_plate',
    ]);
    expect(sawOvenGlow).toBe(true);
    expect(ovenOffAtEnd).toBe(true);
    expect(dinnerSofaSlot).toBe('sit_center');
    expect(dinnerCarriedWhileEating).toBe('dinner_plate');
    expect(h.director.dirtySinkItems).toEqual(['roast_tray', 'dinner_plate']);
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);

    // Wash-up cleans roast_tray (low_cupboard) & dinner_plate (high_cupboard) completely!
    h.director.zeroAllAutoCooldowns();
    expect(h.director.triggerKandySinkWashUp(h.grid, h.world, h.agents, h.allAgents, h.callbacks)).toBe(true);
    const washActions = new Set<string>();
    for (let tick = 0; tick < 2000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'evening', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'evening');
      if (h.agents.kandy.kandyAction !== 'none') washActions.add(h.agents.kandy.kandyAction);
      if (!h.director.isSinkWashActive) break;
    }
    expect(washActions.has('wash_dishes')).toBe(true);
    expect(washActions.has('reach_high_cupboard')).toBe(true);
    expect(washActions.has('reach_low_cupboard')).toBe(true);
    expect(h.director.dirtySinkItems).toHaveLength(0);
  });

  it('Task 2D: Mid-Dinner Ginger raid during oven roast preserves oven glow & resumes cleanly; Mid-Lunch Rani Door Service parks on Oak Table & resumes cleanly; slow tempo completes without timeout', () => {
    // 1. Mid-Dinner Ginger raid while Chicken & Veg roasts in the oven!
    const hDinner = createV254MealHarness();
    hDinner.agents.billie.position = { x: 8.5, y: 0, z: 3.5 };
    expect(
      hDinner.director.triggerKandyDinner(hDinner.grid, hDinner.world, hDinner.agents, hDinner.allAgents, hDinner.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 1800; tick++) {
      hDinner.director.update(0.05, hDinner.grid, hDinner.world, hDinner.props, hDinner.agents, hDinner.allAgents, false, 'evening', 'clear', hDinner.callbacks, false, undefined, 19);
      for (const a of hDinner.allAgents) a.update(0.05, hDinner.grid, hDinner.world, hDinner.allAgents, false, 'evening');
      if (hDinner.director.activeMealStepId === 'oven_roast_wait' && hDinner.director.mealPhase === 'performing_step') break;
    }
    expect(hDinner.director.activeMealStepId).toBe('oven_roast_wait');
    expect(
      hDinner.director.triggerGingerIntruder(hDinner.grid, hDinner.world, hDinner.agents, hDinner.allAgents, hDinner.callbacks)
    ).toBe(true);

    let sawPausedOvenStillCooking = false;
    let sawResumedDinner = false;
    for (let tick = 0; tick < 5500; tick++) {
      hDinner.director.update(0.05, hDinner.grid, hDinner.world, hDinner.props, hDinner.agents, hDinner.allAgents, true, 'evening', 'clear', hDinner.callbacks, true, undefined, 19);
      for (const a of hDinner.allAgents) a.update(0.05, hDinner.grid, hDinner.world, hDinner.allAgents, false, 'evening');
      if (hDinner.agents.ginger && hDinner.director.isGingerVisible) {
        hDinner.agents.ginger.update(0.05, hDinner.grid, hDinner.world, [...hDinner.allAgents, hDinner.agents.ginger], false, 'evening');
      }
      const lastVfx = hDinner.mealVfxHistory[hDinner.mealVfxHistory.length - 1];
      if (hDinner.director.hasPausedMeal && lastVfx?.ovenState === 'cooking') {
        sawPausedOvenStillCooking = true;
      }
      if (sawPausedOvenStillCooking && hDinner.director.isMealActive) sawResumedDinner = true;
      if (sawResumedDinner && !hDinner.director.isMealActive && !hDinner.director.hasPausedMeal) break;
    }
    expect(sawPausedOvenStillCooking).toBe(true);
    expect(sawResumedDinner).toBe(true);
    expect(hDinner.director.dirtySinkItems).toContain('dinner_plate');

    // 2. Mid-Lunch Rani Door Service at Oak Pedestal Table parks lunch on Oak Table -> resumes cleanly at slow tempo (0.5x)!
    updateSimConfig((d) => {
      d.global.actionTempo = 0.5;
    });
    const hLunch = createV254MealHarness();
    expect(
      hLunch.director.triggerKandyLunch('cheese_sandwich_lunch', hLunch.grid, hLunch.world, hLunch.agents, hLunch.allAgents, hLunch.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 4200; tick++) {
      hLunch.director.update(0.05, hLunch.grid, hLunch.world, hLunch.props, hLunch.agents, hLunch.allAgents, false, 'afternoon', 'clear', hLunch.callbacks, false, undefined, 13);
      for (const a of hLunch.allAgents) a.update(0.05, hLunch.grid, hLunch.world, hLunch.allAgents, false, 'afternoon');
      if (hLunch.director.activeMealStepId === 'dining_eat_lunch' && hLunch.director.mealPhase === 'performing_step') break;
    }
    expect(hLunch.director.activeMealStepId).toBe('dining_eat_lunch');
    expect(
      hLunch.director.triggerRaniDoorService(hLunch.grid, hLunch.agents, hLunch.allAgents, hLunch.callbacks, 'front')
    ).toBe(true);

    let sawPausedOnOakTable = false;
    let sawResumedLunch = false;
    for (let tick = 0; tick < 6500; tick++) {
      hLunch.director.update(0.05, hLunch.grid, hLunch.world, hLunch.props, hLunch.agents, hLunch.allAgents, true, 'afternoon', 'clear', hLunch.callbacks, true, undefined, 13);
      for (const a of hLunch.allAgents) a.update(0.05, hLunch.grid, hLunch.world, hLunch.allAgents, false, 'afternoon');
      const lastVfx = hLunch.mealVfxHistory[hLunch.mealVfxHistory.length - 1];
      if (hLunch.director.hasPausedMeal && lastVfx?.diningItems?.includes('lunch_plate_cheese')) {
        sawPausedOnOakTable = true;
      }
      if (sawPausedOnOakTable && hLunch.director.isMealActive) sawResumedLunch = true;
      if (sawResumedLunch && !hLunch.director.isMealActive && !hLunch.director.hasPausedMeal && !hLunch.director.isDoorServiceActive) {
        break;
      }
    }
    expect(sawPausedOnOakTable).toBe(true);
    expect(sawResumedLunch).toBe(true);
    expect(hLunch.director.dirtySinkItems).toContain('lunch_plate');
  });

  it('Task 3A: DollhouseVfxController renders Oven Glow + Oak Pedestal Table Lunch (clear of desk_mug & mat) + Dirty Sink dishes with 0 added PointLights & DVR Replay roundtrip', () => {
    const scene = new THREE.Scene();
    const l1 = new THREE.PointLight(0xffffff, 0, 5);
    const l2 = new THREE.PointLight(0xffffff, 0, 5);
    scene.add(l1, l2);
    const vfx = new DollhouseVfxController(scene, l1, l2);
    expect(countPointLights(scene)).toBe(2);

    vfx.setKitchenMealVFX({
      counterItems: ['ham_pack', 'bread_loaf', 'roast_tray_raw'],
      hobPan: 'none',
      ovenState: 'cooking',
      tableItems: [],
      diningItems: ['lunch_plate_ham', 'lunch_coffee_mug'],
      counterPos: { x: 4.5, y: 0, z: 1.75 },
      counterRot: 0,
      hobPos: { x: 3.0, y: 0, z: 0.5 },
      hobRot: 0,
      diningPos: { x: 11.75, y: 0, z: 4.25 },
      diningRot: 90,
    });
    vfx.update(0.15);

    const ovenGlow = scene.getObjectByName('KitchenMeal_OvenGlowVFX')!;
    const diningGrp = scene.getObjectByName('DiningTable_LunchVFX')!;
    const diningPlate = diningGrp?.getObjectByName('DiningLunch_lunch_plate_ham')!;
    const diningMug = diningGrp?.getObjectByName('DiningLunch_lunch_coffee_mug')!;
    expect(ovenGlow?.visible).toBe(true);
    expect(diningGrp?.visible).toBe(true);
    expect(diningPlate?.visible).toBe(true);
    expect(diningMug?.visible).toBe(true);
    // Strict Oak Pedestal Table clearance: inside radius 0.62m, ahead of desk mat (z > 0.30), & clear of desk_mug (0.45, 0.74, 0.12)
    expect(Math.hypot(diningPlate.position.x, diningPlate.position.z)).toBeLessThan(0.50);
    expect(diningPlate.position.z).toBeGreaterThan(0.32);
    expect(Math.hypot(diningMug.position.x, diningMug.position.z)).toBeLessThan(0.50);
    expect(Math.hypot(diningMug.position.x - 0.45, diningMug.position.z - 0.12)).toBeGreaterThan(0.25);

    // Dirty sink renders lunch_plate, roast_tray & dinner_plate cleanly
    vfx.setDirtySinkVFX({
      items: ['lunch_plate', 'roast_tray', 'dinner_plate'],
      washing: true,
      sinkPos: { x: 0.5, y: 0, z: 2.5 },
      sinkRot: 0,
    });
    vfx.update(0.15);
    expect(scene.getObjectByName('SinkDirty_lunch_plate')?.visible).toBe(true);
    expect(scene.getObjectByName('SinkDirty_roast_tray')?.visible).toBe(true);
    expect(scene.getObjectByName('SinkDirty_dinner_plate')?.visible).toBe(true);
    expect(countPointLights(scene)).toBe(2);

    // Turning oven & dining off hides them cleanly
    vfx.setKitchenMealVFX({ counterItems: [], hobPan: 'none', ovenState: 'none', tableItems: [], diningItems: [] });
    expect(ovenGlow.visible).toBe(false);
    expect(diningGrp.visible).toBe(false);

    // 60s DVR Replay roundtrip preserves ovenState & diningItems cleanly
    const recorder = new ReplayRecorder();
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
        counterItems: [],
        hobPan: 'none',
        ovenState: 'cooking',
        tableItems: [],
        diningItems: ['lunch_plate_cheese', 'lunch_coffee_mug'],
      },
      dirtySinkVfx: { items: ['roast_tray', 'dinner_plate'], washing: false },
    };
    recorder.record(0.1, (timeSec) => ({
      timeSec,
      agents: {},
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: baseVfx,
    }));
    const sample = recorder.sampleAt(0.1);
    expect(sample?.vfx.kitchenMealVfx?.ovenState).toBe('cooking');
    expect(sample?.vfx.kitchenMealVfx?.diningItems).toEqual(['lunch_plate_cheese', 'lunch_coffee_mug']);
    expect(sample?.vfx.dirtySinkVfx?.items).toEqual(['roast_tray', 'dinner_plate']);
  });

  it('Task 3B: Dual-rig GLB & Classic support Dinner eat_meal (centered left dinner_plate + fork bite), Lunch eat_lunch (alternating sandwich bite & coffee sip), and zero phantom carrySocket meshes', () => {
    // 1. 3D GLB Kandy: Dinner plate centered + fork bite, AND Lunch sandwich bite + coffee sip
    const glb = createTestGlbKandy();
    glb.update(baseHumanoidParams({ carriedItem: 'dinner_plate', kandyAction: 'eat_meal', kandyActionElapsed: 1.48 }));
    glb.root.updateMatrixWorld(true);
    const glbDinnerPlate = glb.root.getObjectByName('GlbLeftEat_dinner_plate')!;
    const glbFork = glb.root.getObjectByName('GlbKandy_EatingFork')!;
    const glbMouth = glb.root.getObjectByName('GlbKandy_MouthSocket')!;
    expect(glbDinnerPlate?.visible).toBe(true);
    expect(glbFork?.visible).toBe(true);
    expect(Math.abs(worldPos(glbDinnerPlate).x)).toBeLessThanOrEqual(0.045);
    expect(worldPos(glbFork, new THREE.Vector3(0, 0, 0.088)).distanceTo(worldPos(glbMouth))).toBeLessThanOrEqual(0.055);

    // GLB Lunch Beat 1 (t=1.48s -> sandwich half raised to lips!) & Beat 2 (t=4.68s -> steaming coffee mug sip!)
    glb.update(baseHumanoidParams({ carriedItem: 'lunch_plate_ham', kandyAction: 'eat_lunch', kandyActionElapsed: 1.48 }));
    glb.root.updateMatrixWorld(true);
    const glbHamHalf = glb.root.getObjectByName('GlbKandy_SandwichHalf_ham')!;
    const glbMug = glb.root.getObjectByName('GlbKandy_HeldCoffeeMug')!;
    expect(glbHamHalf?.visible).toBe(true);
    expect(glbMug?.visible).toBe(false);
    expect(worldPos(glbHamHalf).distanceTo(worldPos(glbMouth))).toBeLessThanOrEqual(0.11);

    glb.update(baseHumanoidParams({ carriedItem: 'lunch_plate_ham', kandyAction: 'eat_lunch', kandyActionElapsed: 4.68 }));
    glb.root.updateMatrixWorld(true);
    expect(glbHamHalf.visible).toBe(false);
    expect(glbMug.visible).toBe(true);

    // Dual-hand lunch_and_coffee_ham carry shows mug + left-hand ham lunch plate
    glb.update(baseHumanoidParams({ clip: 'walk', state: 'walking', carriedItem: 'lunch_and_coffee_ham', kandyAction: 'none' }));
    expect(glbMug.visible).toBe(true);
    expect(glb.root.getObjectByName('GlbKitchenPropLeft_lunch_plate_ham')?.visible).toBe(true);

    // 2. Classic Kandy dual-rig parity & ZERO phantom carrySocket meshes for all new lunch/dinner carried items!
    const classic = new CharacterRig('kandy');
    classic.setGlbPilotEnabled(false);
    for (const item of [
      'ham_pack',
      'cheese_block',
      'bread_loaf',
      'lunch_plate_ham',
      'lunch_plate_cheese',
      'lunch_and_coffee_ham',
      'lunch_and_coffee_cheese',
      'chicken_and_veg',
      'roast_tray_cooked',
      'clean_roast_tray',
      'dinner_plate',
    ] as const) {
      classic.setCarriedItem(item);
      expect(classic.carrySocket.children.length).toBe(0);
    }

    // Classic Dinner eat_meal
    classic.setCarriedItem('dinner_plate');
    classic.setKandyAction('eat_meal');
    for (let i = 0; i < 30; i++) classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
    classic.root.updateMatrixWorld(true);
    expect(classic.root.getObjectByName('ClassicLeftEat_dinner_plate')?.visible).toBe(true);
    expect(classic.root.getObjectByName('ClassicKandy_EatingFork')?.visible).toBe(true);

    // Classic Lunch eat_lunch Beat 1 (sandwich half) -> Beat 2 (coffee mug) -> none (all hidden)
    classic.setCarriedItem('lunch_plate_cheese');
    classic.setKandyAction('eat_lunch');
    for (let i = 0; i < 30; i++) classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
    expect(classic.root.getObjectByName('ClassicKandy_SandwichHalf_cheese')?.visible).toBe(true);
    for (let i = 0; i < 64; i++) classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
    expect(classic.root.getObjectByName('ClassicKandy_SandwichHalf_cheese')?.visible).toBe(false);
    expect(classic.root.getObjectByName('Kandy_HeldCoffeeMug')?.visible).toBe(true);
    classic.setKandyAction('none');
    expect(classic.root.getObjectByName('Kandy_HeldCoffeeMug')?.visible).toBe(false);
  });

  it('Task 4: exposes Lunch & Dinner in Kandy right-click pill menu, syncs Guide/SIM Studio/Test Harness, and bumps version cleanly to V2.54', () => {
    expect(APP_VERSION).toMatch(/^V2\.(5[4-9]|[6-9]\d)$/);

    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string };
    expect(pkg.version).toMatch(/^2\.(5[4-9]|[6-9]\d)\.0$/);
    expect(fs.readFileSync('index.html', 'utf8')).toContain(APP_VERSION);
    expect(fs.readFileSync('lab.html', 'utf8')).toContain(APP_VERSION);
    expect(fs.readFileSync('guide.html', 'utf8')).toContain(APP_VERSION);

    const h = createV254MealHarness();
    const menu = buildCharacterPillActions('kandy', {
      navGrid: h.grid,
      worldRegistry: h.world,
      propManager: h.props,
      agents: h.allAgents,
      agentById: {
        kandy: h.agents.kandy,
        rani: h.agents.rani,
        raja: h.agents.raja,
        billie: h.agents.billie,
        milo: h.agents.milo,
      },
      activityAgents: h.agents,
      activityDirector: h.director,
      petDirector: {} as never,
      activityCallbacks: h.callbacks,
      isAgentFree: () => true,
      submitManualAction: () => {},
      commandAgentToFurniture: () => {},
      getWeather: () => 'clear',
      getTimeOfDay: () => 'afternoon',
    });
    const ids = menu.actions.map((a) => a.id);
    expect(ids).toContain('kandy:lunch:random');
    expect(ids).toContain('kandy:lunch:ham');
    expect(ids).toContain('kandy:lunch:cheese');
    expect(ids).toContain('kandy:dinner:roast');
    expect(MASTER_MATRIX_ROWS.some((r) => r.behavior.toLowerCase().includes('lunch'))).toBe(true);
    expect(MASTER_MATRIX_ROWS.some((r) => r.behavior.toLowerCase().includes('dinner'))).toBe(true);
    expect(HARNESS_SCENARIOS.some((s) => s.id === 'lunch_routine')).toBe(true);
    expect(HARNESS_SCENARIOS.some((s) => s.id === 'dinner_routine')).toBe(true);
    const mdRef = fs.readFileSync('Docs/BEHAVIORS_AND_SCENES.md', 'utf8');
    expect(mdRef).toContain(APP_VERSION);
    expect(mdRef.toLowerCase()).toContain('sandwich & coffee lunch');
    expect(mdRef.toLowerCase()).toContain('roast chicken & veg dinner');
  });

  it('Pro Review Regressions (Important #1–#4 & Minors #1–#4): sofa fallback lunch visibility/parking/reconcile, upright GLB+Classic eat_lunch mug & sandwich, roast_tray wash-up prop, and cheese lunch_and_coffee parity', () => {
    // Important #1: All 3 dining chairs occupied -> Lunch falls back to navy_sofa, places plate + mug on Coffee Table,
    // and Rani Door interruption does NOT cross-park to Oak Pedestal Table!
    const hSofa = createV254MealHarness();
    const occupyChair = (agent: CharacterAgent, objId: string) => {
      const obj = hSofa.world.get(objId)!;
      const slot = hSofa.world.resolveSlots(obj, agent.species)[0]!;
      agent.position = { ...slot.anchorPos };
      agent.state = 'sitting';
      (agent as unknown as { activeSlot: typeof slot }).activeSlot = slot;
    };
    occupyChair(hSofa.agents.raja, 'sihoo_office_chair_1');
    occupyChair(hSofa.agents.billie, 'striped_yellow_chair_1');
    occupyChair(hSofa.agents.milo, 'striped_yellow_chair_2');

    expect(
      hSofa.director.triggerKandyLunch('cheese_sandwich_lunch', hSofa.grid, hSofa.world, hSofa.agents, hSofa.allAgents, hSofa.callbacks)
    ).toBe(true);

    let sawCheeseDualCarry = false;
    let sawSofaFallbackPlateOnCoffeeTable = false;
    let pausedFallbackCleanly = false;
    for (let tick = 0; tick < 4200; tick++) {
      hSofa.director.update(0.05, hSofa.grid, hSofa.world, hSofa.props, hSofa.agents, hSofa.allAgents, false, 'afternoon', 'clear', hSofa.callbacks, false, undefined, 13);
      for (const a of hSofa.allAgents) {
        if (a.id === 'kandy' || a.id === 'rani') a.update(0.05, hSofa.grid, hSofa.world, hSofa.allAgents, false, 'afternoon');
      }
      if (hSofa.agents.kandy.carriedItem === 'lunch_and_coffee_cheese') sawCheeseDualCarry = true;
      if (!pausedFallbackCleanly && hSofa.director.activeMealStepId === 'dining_eat_lunch' && hSofa.director.mealPhase === 'performing_step') {
        const lastVfx = hSofa.mealVfxHistory[hSofa.mealVfxHistory.length - 1];
        if (
          hSofa.agents.kandy.getActiveSlot()?.defId === 'navy_sofa' &&
          lastVfx?.tableItems.includes('lunch_plate_cheese') &&
          lastVfx?.tableItems.includes('lunch_coffee_mug') &&
          (lastVfx?.diningItems?.length ?? 0) === 0
        ) {
          sawSofaFallbackPlateOnCoffeeTable = true;
          hSofa.director.tidyForSetScene(['kandy'], hSofa.agents, hSofa.world, hSofa.callbacks, hSofa.grid);
          const afterPause = hSofa.mealVfxHistory[hSofa.mealVfxHistory.length - 1];
          pausedFallbackCleanly =
            hSofa.director.hasPausedMeal &&
            afterPause.tableItems.includes('lunch_plate_cheese') &&
            (afterPause.diningItems?.length ?? 0) === 0;
          break;
        }
      }
    }
    expect(sawCheeseDualCarry).toBe(true);
    expect(sawSofaFallbackPlateOnCoffeeTable).toBe(true);
    expect(pausedFallbackCleanly).toBe(true);

    // Important #1b: Oak Pedestal Table lunch paused, then all 3 dining chairs become occupied ->
    // resuming onto navy_sofa MUST reconcile & move lunch plate/mug off diningItems onto tableItems!
    const hReconcile = createV254MealHarness();
    expect(
      hReconcile.director.triggerKandyLunch('ham_sandwich_lunch', hReconcile.grid, hReconcile.world, hReconcile.agents, hReconcile.allAgents, hReconcile.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 3000; tick++) {
      hReconcile.director.update(0.05, hReconcile.grid, hReconcile.world, hReconcile.props, hReconcile.agents, hReconcile.allAgents, false, 'afternoon', 'clear', hReconcile.callbacks, false, undefined, 13);
      for (const a of hReconcile.allAgents) a.update(0.05, hReconcile.grid, hReconcile.world, hReconcile.allAgents, false, 'afternoon');
      if (hReconcile.director.activeMealStepId === 'dining_eat_lunch' && hReconcile.director.mealPhase === 'performing_step') break;
    }
    hReconcile.director.tidyForSetScene(['kandy'], hReconcile.agents, hReconcile.world, hReconcile.callbacks, hReconcile.grid);
    // Occupy all 3 dining chairs while paused!
    for (const [pet, objId] of [
      [hReconcile.agents.raja, 'sihoo_office_chair_1'],
      [hReconcile.agents.billie, 'striped_yellow_chair_1'],
      [hReconcile.agents.milo, 'striped_yellow_chair_2'],
    ] as const) {
      const obj = hReconcile.world.get(objId)!;
      const slot = hReconcile.world.resolveSlots(obj, pet.species)[0]!;
      pet.position = { ...slot.anchorPos };
      pet.state = 'sitting';
      (pet as unknown as { activeSlot: typeof slot }).activeSlot = slot;
    }
    let reconciledToCoffeeTable = false;
    for (let tick = 0; tick < 3000; tick++) {
      hReconcile.director.update(0.05, hReconcile.grid, hReconcile.world, hReconcile.props, hReconcile.agents, hReconcile.allAgents, false, 'afternoon', 'clear', hReconcile.callbacks, false, undefined, 13);
      hReconcile.agents.kandy.update(0.05, hReconcile.grid, hReconcile.world, hReconcile.allAgents, false, 'afternoon');
      if (hReconcile.director.activeMealStepId === 'dining_eat_lunch' && hReconcile.director.mealPhase === 'performing_step') {
        const lastVfx = hReconcile.mealVfxHistory[hReconcile.mealVfxHistory.length - 1];
        if (
          lastVfx?.tableItems.includes('lunch_plate_ham') &&
          (lastVfx?.diningItems?.length ?? 0) === 0
        ) {
          reconciledToCoffeeTable = true;
          break;
        }
      }
    }
    expect(reconciledToCoffeeTable).toBe(true);

    // Important #2: Upright GLB Beat 2 coffee mug (mugUp.y >= 0.65) AND upright Classic Beat 1 sandwich + Beat 2 coffee mug!
    const worldUpOf = (obj: THREE.Object3D) => {
      obj.updateWorldMatrix(true, false);
      return new THREE.Vector3(0, 1, 0).transformDirection(obj.matrixWorld).normalize();
    };
    const glb = createTestGlbKandy();
    glb.update(baseHumanoidParams({ carriedItem: 'lunch_plate_ham', kandyAction: 'eat_lunch', kandyActionElapsed: 4.68 }));
    glb.root.updateMatrixWorld(true);
    const glbMug = glb.root.getObjectByName('GlbKandy_HeldCoffeeMug')!;
    expect(worldUpOf(glbMug).y).toBeGreaterThanOrEqual(0.65);

    // Important #4: GLB cheese lunch dual-hand carry shows cheese left-hand plate (not ham!)
    glb.update(baseHumanoidParams({ clip: 'walk', state: 'walking', carriedItem: 'lunch_and_coffee_cheese', kandyAction: 'none' }));
    expect(glb.root.getObjectByName('GlbKitchenPropLeft_lunch_plate_cheese')?.visible).toBe(true);
    expect(glb.root.getObjectByName('GlbKitchenPropLeft_lunch_plate_ham')?.visible).toBe(false);

    const classic = new CharacterRig('kandy');
    classic.setGlbPilotEnabled(false);
    classic.setCarriedItem('lunch_and_coffee_cheese');
    expect(classic.root.getObjectByName('ClassicKitchenPropLeft_lunch_plate_cheese')?.visible).toBe(true);

    classic.setCarriedItem('lunch_plate_ham');
    classic.setKandyAction('eat_lunch');
    for (let i = 0; i < 30; i++) classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
    classic.root.updateMatrixWorld(true);
    const cSand = classic.root.getObjectByName('ClassicKandy_SandwichHalf_ham')!;
    expect(worldUpOf(cSand).y).toBeGreaterThanOrEqual(0.65);

    for (let i = 0; i < 64; i++) classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
    classic.root.updateMatrixWorld(true);
    const cMug = classic.root.getObjectByName('Kandy_HeldCoffeeMug')!;
    expect(cMug.visible).toBe(true);
    expect(worldUpOf(cMug).y).toBeGreaterThanOrEqual(0.65);

    // Important #3: Washing Dinner's roast_tray carries clean_roast_tray (NOT frying_pan!) and uses roasting-tray wording!
    const hWash = createV254MealHarness();
    expect(hWash.director.triggerKandyDinner(hWash.grid, hWash.world, hWash.agents, hWash.allAgents, hWash.callbacks)).toBe(true);
    for (let tick = 0; tick < 4200; tick++) {
      hWash.director.update(0.05, hWash.grid, hWash.world, hWash.props, hWash.agents, hWash.allAgents, false, 'evening', 'clear', hWash.callbacks, false, undefined, 19);
      for (const a of hWash.allAgents) a.update(0.05, hWash.grid, hWash.world, hWash.allAgents, false, 'evening');
      if (!hWash.director.isMealActive) break;
    }
    hWash.director.zeroAllAutoCooldowns();
    expect(hWash.director.triggerKandySinkWashUp(hWash.grid, hWash.world, hWash.agents, hWash.allAgents, hWash.callbacks)).toBe(true);
    let sawCleanRoastTray = false;
    let sawWrongFryingPan = false;
    for (let tick = 0; tick < 2000; tick++) {
      hWash.director.update(0.05, hWash.grid, hWash.world, hWash.props, hWash.agents, hWash.allAgents, false, 'evening', 'clear', hWash.callbacks);
      for (const a of hWash.allAgents) a.update(0.05, hWash.grid, hWash.world, hWash.allAgents, false, 'evening');
      if (hWash.agents.kandy.carriedItem === 'clean_roast_tray') sawCleanRoastTray = true;
      if (hWash.agents.kandy.carriedItem === 'frying_pan') sawWrongFryingPan = true;
      if (!hWash.director.isSinkWashActive) break;
    }
    expect(sawCleanRoastTray).toBe(true);
    expect(sawWrongFryingPan).toBe(false);
  });
});
