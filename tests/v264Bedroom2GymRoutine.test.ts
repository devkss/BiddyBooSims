import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OBJECT_CATALOG } from '../src/config/objectCatalog';
import {
  createDefaultSimConfig,
  resetSimConfig,
  sanitizeSimConfig,
  updateSimConfig,
} from '../src/config/simConfig';
import {
  ObjectMenuRegistry,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import { CharacterRig } from '../src/render/CharacterRig';
import { createFurnitureMeshGroup } from '../src/render/FurnitureMesh';
import {
  buildDumbbellsPropMesh,
  buildKettlebellPropMesh,
  updateGymWeightsRackMesh,
} from '../src/render/models/spareRoomGym';
import { HUMAN_ACTION_POSES } from '../src/render/poses';
import {
  evaluateGymExertion,
  evaluateKettlebellSwingPhase,
  evaluatePressUpRep,
} from '../src/render/poses/humanGymPoses';
import { evaluateHumanLayeredIdle } from '../src/render/poses/layeredIdle';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { HouseholdActivityDirector } from '../src/sim/HouseholdActivityDirector';
import {
  LAYOUT_STORAGE_KEY,
  getRegisteredMigrationIds,
  loadLayoutPlacements,
} from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayFrame } from '../src/sim/ReplayRecorder';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import type { HudController } from '../src/ui/HudController';

function makeMockStorage(initial?: Record<string, string>): Storage {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    key: (i: number) => [...store.keys()][i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

function makeHousehold(kandyStart = { floor: 1 as const, x: 18, z: 4 }) {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager();
  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: kandyStart,
    maxSpeed: 1.85,
    radius: 0.24,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 18, z: 6 },
    maxSpeed: 1.35,
    radius: 0.17,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 1, x: 15, z: 8 },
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
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 1, x: 12, z: 11 },
    maxSpeed: 2.15,
    radius: 0.14,
  });
  return {
    grid,
    world,
    props,
    agents: { kandy, rani, raja, billie, milo },
    peers: [kandy, rani, raja, billie, milo],
  };
}

function countPointLights(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.PointLight) count++;
  });
  return count;
}

describe('V2.64 (M6): Bedroom 2 Spare Room Furnishings & Full Chained Gym Routine', () => {
  it('1. places Small Single Bed, non-blocking Pilates Mat & Weights Rack cleanly in Bedroom 2 with 0 PointLights and wrapper-safe rack toggle', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    expect(OBJECT_CATALOG.small_single_bed).toBeDefined();
    expect(OBJECT_CATALOG.pilates_mat).toMatchObject({
      nonBlockingFloorProp: true,
      movable: true,
    });
    expect(OBJECT_CATALOG.gym_weights_rack).toMatchObject({
      movable: true,
    });

    const bed = world.get('small_single_bed_1')!;
    const mat = world.get('pilates_mat_1')!;
    const rack = world.get('gym_weights_rack_1')!;
    expect(bed).toMatchObject({ floor: 1, x: 10, z: 6, rotation: 0 });
    expect(mat).toMatchObject({ floor: 1, x: 13, z: 9, rotation: 0 });
    expect(rack).toMatchObject({ floor: 1, x: 16, z: 10, rotation: 90 });

    // Critical navigation invariant: Pilates Mat is non-blocking so Bedroom 2 center stays open-idle!
    expect(grid.isWalkable(1, 13, 9)).toBe(true);
    expect(grid.isOpenIdleTile(1, 13, 9)).toBe(true);

    // Slots resolve cleanly for both humans and pets!
    expect(world.resolveSlots(bed, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(bed, 'cat').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(mat, 'human').length).toBeGreaterThanOrEqual(1);
    expect(world.resolveSlots(rack, 'human').length).toBeGreaterThanOrEqual(1);

    // Zero PointLights across all 3 furniture models + held gym props!
    const bedGroup = createFurnitureMeshGroup(bed);
    const matGroup = createFurnitureMeshGroup(mat);
    const rackGroup = createFurnitureMeshGroup(rack);
    expect(countPointLights(bedGroup)).toBe(0);
    expect(countPointLights(matGroup)).toBe(0);
    expect(countPointLights(rackGroup)).toBe(0);
    expect(countPointLights(buildDumbbellsPropMesh())).toBe(0);
    expect(countPointLights(buildKettlebellPropMesh())).toBe(0);

    // Wrapper-safe rack prop toggle works directly on outer `createFurnitureMeshGroup(placed)`!
    const dumbbellsNode = rackGroup.getObjectByName('RackProp_Dumbbells');
    const kettlebellNode = rackGroup.getObjectByName('RackProp_Kettlebell');
    expect(dumbbellsNode).toBeTruthy();
    expect(kettlebellNode).toBeTruthy();
    expect(dumbbellsNode!.visible).toBe(true);
    expect(kettlebellNode!.visible).toBe(true);

    updateGymWeightsRackMesh(rackGroup, false, true);
    expect(dumbbellsNode!.visible).toBe(false);
    expect(kettlebellNode!.visible).toBe(true);

    updateGymWeightsRackMesh(rackGroup, true, false);
    expect(dumbbellsNode!.visible).toBe(true);
    expect(kettlebellNode!.visible).toBe(false);
  });

  it('2. migrates older saved layouts additively to backfill all 3 Bedroom 2 furnishings once', () => {
    const ids = getRegisteredMigrationIds();
    expect(ids).toContain('v2.64_bedroom2_small_single_bed');
    expect(ids).toContain('v2.64_bedroom2_pilates_mat');
    expect(ids).toContain('v2.64_bedroom2_gym_weights_rack');

    const storage = makeMockStorage({
      [LAYOUT_STORAGE_KEY]: JSON.stringify({
        version: 1,
        savedAt: Date.now() - 10_000,
        placements: [
          { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 7, rotation: 180 },
          { instanceId: 'bathtub_1', defId: 'bathtub', floor: 1, x: 6, z: 0, rotation: 0 },
        ],
        appliedMigrations: ['v2.61_bedroom_washing_basket'],
      }),
    });

    const loaded = loadLayoutPlacements(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.some((p) => p.defId === 'small_single_bed' && p.floor === 1)).toBe(true);
    expect(loaded!.some((p) => p.defId === 'pilates_mat' && p.floor === 1)).toBe(true);
    expect(loaded!.some((p) => p.defId === 'gym_weights_rack' && p.floor === 1)).toBe(true);
  });

  it('3. registers gym poses (press_ups, burpees, pilates_exercise, dumbbell_curls, kettlebell_swings) & whitelists dumbbells/kettlebell with 0 fallback mug', () => {
    for (const act of ['pilates_exercise', 'press_ups', 'burpees', 'dumbbell_curls', 'kettlebell_swings'] as const) {
      expect(typeof HUMAN_ACTION_POSES[act]).toBe('function');
      const idle = evaluateHumanLayeredIdle(1.5, 'idle', act, 0, false, 'none');
      expect(idle.enabled).toBe(false);
    }

    // Verify biomechanical press-up cadence, kettlebell hip-before-arms lag & exertion facial states
    expect(evaluatePressUpRep(0.50).down).toBe(1);
    expect(evaluatePressUpRep(0.71).effort).toBeGreaterThan(0.8);
    // Russian kettlebell swing: hips lock upright (hinge=0) while bell floats near chest apex,
    // and torso stays upright (hinge < 0.15) during early gravity drop ("chicken game")!
    const kbFloat = evaluateKettlebellSwingPhase(0.55);
    expect(kbFloat.hinge).toBe(0);
    expect(kbFloat.armSwing).toBeGreaterThan(0.85);
    const kbDrop = evaluateKettlebellSwingPhase(0.75);
    expect(kbDrop.hinge).toBeLessThan(0.15);

    for (const act of ['press_ups', 'burpees', 'pilates_exercise', 'dumbbell_curls', 'kettlebell_swings'] as const) {
      const f = evaluateGymExertion(act, 0.72);
      expect(f.active).toBe(true);
      expect(f.effort).toBeGreaterThan(0.1);
      expect(f.breathOpen).toBeGreaterThan(0.1);
    }

    const rig = new CharacterRig('kandy');
    rig.setCarriedItem('dumbbells');
    const coffeeMug = rig.root.getObjectByName('Prop_CoffeeMug');
    const classicDbR = rig.root.getObjectByName('ClassicKandy_DumbbellRight');
    const classicDbL = rig.root.getObjectByName('ClassicKandy_DumbbellLeft');
    expect(classicDbR).toBeTruthy();
    expect(classicDbL).toBeTruthy();
    expect(classicDbR!.visible).toBe(true);
    expect(classicDbL!.visible).toBe(true);
    if (coffeeMug) expect(coffeeMug.visible).toBe(false);

    rig.setCarriedItem('kettlebell');
    const classicKb = rig.root.getObjectByName('ClassicKandy_Kettlebell');
    expect(classicKb).toBeTruthy();
    expect(classicDbR!.visible).toBe(false);
    expect(classicDbL!.visible).toBe(false);
    expect(classicKb!.visible).toBe(true);
    if (coffeeMug) expect(coffeeMug.visible).toBe(false);

    rig.setCarriedItem('none');
    expect(classicDbR!.visible).toBe(false);
    expect(classicDbL!.visible).toBe(false);
    expect(classicKb!.visible).toBe(false);
  });

  it('4. executes full chained Gym Routine: gym_shorts -> Pilates (with pet cameo) -> Dumbbells -> Kettlebell -> Over-Bath Shower -> fresh normal outfit + hamper toss', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.global.actionTempo = 1.5;
      d.durations.gymPilatesSec = 2.0;
      d.durations.gymWeightsSec = 2.0;
      d.durations.showerSec = 2.0;
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 1, x: 18, z: 4 });
    const director = new HouseholdActivityDirector();

    const sawPhases = new Set<string>();
    const sawActions = new Set<string>();
    const sawOutfits = new Set<string>();
    const rackEvents: Array<{ db: boolean; kb: boolean }> = [];
    const bubbles: Array<{ id: string; text: string }> = [];
    let sawShowerVfx = false;
    let sawPuff = false;
    let basketFillMax = 0;

    const callbacks = {
      showBubble: (id: string, _l: string, _c: string, text: string) => {
        bubbles.push({ id, text });
      },
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
      triggerOutfitChangePuff: () => {
        sawPuff = true;
      },
      setWashingBasketFill: (count: number) => {
        basketFillMax = Math.max(basketFillMax, count);
      },
      setShowerVFX: (active: boolean) => {
        if (active) sawShowerVfx = true;
      },
      setGymRackPropsVisible: (dbOn: boolean, kbOn: boolean) => {
        rackEvents.push({ db: dbOn, kb: kbOn });
      },
    };

    expect(
      director.triggerGymRoutine(grid, world, agents, peers, callbacks, { force: true })
    ).toBe(true);

    for (let i = 0; i < 1600; i++) {
      const dt = 0.05;
      director.update(dt, grid, world, props, agents, peers, false, 'morning', 'clear', callbacks);
      for (const p of peers) p.update(dt, grid, world, peers, false);
      sawPhases.add(director.gymPhase);
      if (agents.kandy.kandyAction !== 'none') sawActions.add(agents.kandy.kandyAction);
      sawOutfits.add(agents.kandy.outfit);
      if (
        i > 120 &&
        director.gymPhase === 'idle' &&
        director.showerPhase === 'idle' &&
        sawShowerVfx
      ) {
        break;
      }
    }

    // Verified full chained progression!
    expect(sawPhases.has('changing_to_shorts')).toBe(true);
    expect(sawPhases.has('pilates')).toBe(true);
    expect(sawPhases.has('dumbbell_curls')).toBe(true);
    expect(sawPhases.has('kettlebell_swings')).toBe(true);
    expect(sawActions.has('pilates_exercise')).toBe(true);
    expect(sawActions.has('dumbbell_curls')).toBe(true);
    expect(sawActions.has('kettlebell_swings')).toBe(true);
    expect(sawOutfits.has('gym_shorts')).toBe(true);
    expect(sawOutfits.has('shower_bare')).toBe(true);
    expect(sawShowerVfx).toBe(true);
    expect(sawPuff).toBe(true);
    expect(basketFillMax).toBeGreaterThanOrEqual(1);

    // Rack dumbbells hid during curls & kettlebell hid during swings, then BOTH restored!
    expect(rackEvents.some((e) => !e.db && e.kb)).toBe(true);
    expect(rackEvents.some((e) => e.db && !e.kb)).toBe(true);
    expect(rackEvents[rackEvents.length - 1]).toEqual({ db: true, kb: true });

    // Ended cleanly in normal clothes with zero stuck scripts or props!
    expect(director.gymPhase).toBe('idle');
    expect(director.showerPhase).toBe('idle');
    expect(agents.kandy.outfit).not.toBe('gym_shorts');
    expect(agents.kandy.outfit).not.toBe('shower_bare');
    expect(agents.kandy.privacyBlur).toBe(false);
    expect(agents.kandy.carriedItem).toBe('none');
    expect(agents.kandy.inScriptOverride).toBe(false);
    expect(agents.milo.inScriptOverride).toBe(false);
    expect(agents.raja.inScriptOverride).toBe(false);

    // Fun pet mat cameo triggered during Pilates!
    expect(
      bubbles.some(
        (b) =>
          b.id === 'milo' ||
          b.id === 'raja' ||
          b.text.toLowerCase().includes('pilates')
      )
    ).toBe(true);

    resetSimConfig();
  });

  it('5. cleanly restores rack props, held weights & Pilates cameo pet when preempted mid-workout', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.durations.gymPilatesSec = 6.0;
      d.durations.gymWeightsSec = 6.0;
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 1, x: 14, z: 9 });
    const director = new HouseholdActivityDirector();
    let lastRack = { db: true, kb: true };
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
      setGymRackPropsVisible: (db: boolean, kb: boolean) => {
        lastRack = { db, kb };
      },
    };

    expect(
      director.triggerGymRoutine(grid, world, agents, peers, callbacks, { force: true })
    ).toBe(true);
    for (let i = 0; i < 400; i++) {
      director.update(0.05, grid, world, props, agents, peers, false, 'morning', 'clear', callbacks);
      for (const p of peers) p.update(0.05, grid, world, peers, false);
      if (director.gymPhase === 'pilates' || director.gymPhase === 'dumbbell_curls') break;
    }
    expect(director.gymPhase === 'pilates' || director.gymPhase === 'dumbbell_curls').toBe(true);

    // Interrupt via `tidyForSetScene` (same path used by Hammer Set Scenes & Build Mode!)
    director.tidyForSetScene(['kandy', 'milo', 'raja'], agents, world, callbacks, grid, props);

    expect(director.gymPhase).toBe('idle');
    expect(lastRack).toEqual({ db: true, kb: true });
    expect(agents.kandy.outfit).not.toBe('gym_shorts');
    expect(agents.kandy.outfit).not.toBe('shower_bare');
    expect(agents.kandy.carriedItem).toBe('none');
    expect(agents.kandy.kandyAction).toBe('none');
    expect(agents.kandy.inScriptOverride).toBe(false);
    expect(agents.milo.inScriptOverride).toBe(false);
    expect(agents.raja.inScriptOverride).toBe(false);

    resetSimConfig();
  });

  it('6. gracefully spin-changes back into normal clothes at wardrobe if bathtub was removed in Build Mode', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.durations.gymPilatesSec = 1.5;
      d.durations.gymWeightsSec = 1.5;
      d.global.actionTempo = 1.5;
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 1, x: 18, z: 4 });
    expect(world.removeObject('bathtub_1').valid).toBe(true);
    const director = new HouseholdActivityDirector();
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
    };

    expect(
      director.triggerGymRoutine(grid, world, agents, peers, callbacks, { force: true })
    ).toBe(true);

    for (let i = 0; i < 1200; i++) {
      director.update(0.05, grid, world, props, agents, peers, false, 'afternoon', 'clear', callbacks);
      for (const p of peers) p.update(0.05, grid, world, peers, false);
      if (i > 120 && director.gymPhase === 'idle' && director.wardrobeChangePhase === 'idle') break;
    }

    expect(director.gymPhase).toBe('idle');
    expect(director.showerPhase).toBe('idle');
    expect(agents.kandy.outfit).not.toBe('gym_shorts');
    expect(agents.kandy.outfit).not.toBe('shower_bare');
    expect(agents.kandy.inScriptOverride).toBe(false);

    resetSimConfig();
  });

  it('7. exposes ObjectMenuRegistry menus, SimConfig gym knobs & ReplayRecorder gym rack visibility', () => {
    const def = createDefaultSimConfig();
    expect(def.routines.gymRoutine).toEqual({ enabled: true, cooldownSec: 240 });
    expect(def.durations.gymPilatesSec).toBe(6.0);
    expect(def.durations.gymWeightsSec).toBe(5.5);

    const sanitized = sanitizeSimConfig({
      durations: { gymPilatesSec: 9, gymWeightsSec: 8 },
      routines: { gymRoutine: { enabled: false, cooldownSec: 220 } },
    });
    expect(sanitized.durations.gymPilatesSec).toBe(9);
    expect(sanitized.durations.gymWeightsSec).toBe(8);
    expect(sanitized.routines.gymRoutine).toEqual({ enabled: false, cooldownSec: 220 });

    const { world, agents } = makeHousehold();
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);

    let lastTitle = '';
    let lastActions: ObjectMenuAction[] = [];
    const mockHud = {
      showActionMenu: (_x: number, _y: number, title: string, actions: ObjectMenuAction[]) => {
        lastTitle = title;
        lastActions = actions;
      },
      showToast: () => {},
    } as unknown as HudController;
    const fakeEvent = { clientX: 100, clientY: 100 } as MouseEvent;

    let gymTriggered = 0;
    expect(
      menuRegistry.tryOpen({
        event: fakeEvent,
        clickedObj: world.get('pilates_mat_1')!,
        activeAgent: agents.kandy,
        worldRegistry: world,
        hud: mockHud,
        queueDirectSlotAction: () => {},
        triggerGymRoutine: () => {
          gymTriggered++;
        },
      })
    ).toBe(true);
    expect(lastTitle).toContain('Pilates');
    expect(lastActions.some((a) => a.label.toLowerCase().includes('gym'))).toBe(true);
    lastActions[0].onClick();
    expect(gymTriggered).toBe(1);

    expect(
      menuRegistry.tryOpen({
        event: fakeEvent,
        clickedObj: world.get('gym_weights_rack_1')!,
        activeAgent: agents.kandy,
        worldRegistry: world,
        hud: mockHud,
        queueDirectSlotAction: () => {},
        triggerGymRoutine: () => {
          gymTriggered++;
        },
      })
    ).toBe(true);
    expect(lastTitle).toContain('Dumbbells');
    lastActions[0].onClick();
    expect(gymTriggered).toBe(2);

    const rec = new ReplayRecorder();
    rec.record(0.2, (timeSec): ReplayFrame => ({
      timeSec,
      agents: {},
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: {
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
        gymRackDumbbellsOn: false,
        gymRackKettlebellOn: true,
      },
    }));
    const frame = rec.sampleAt(0);
    expect(frame?.vfx.gymRackDumbbellsOn).toBe(false);
    expect(frame?.vfx.gymRackKettlebellOn).toBe(true);
  });

  it('8. never strands gym_shorts on interrupted post-gym shower and resets Classic rig k_hips cleanly across direct action switches', () => {
    resetSimConfig();
    const { grid, world, props, agents, peers } = makeHousehold({ floor: 1, x: 15, z: 11 });
    const director = new HouseholdActivityDirector();
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
    };

    // Simulate post-gym shower walk interrupted before entering the tub
    agents.kandy.outfit = 'gym_shorts';
    expect(
      director.triggerShowerRoutine(grid, world, agents, peers, callbacks, {
        actor: agents.kandy,
        postGym: true,
      })
    ).toBe(true);
    expect(director.showerPhase).toBe('to_tub');
    director.cancelAll(agents, world, callbacks, grid);
    expect(director.showerPhase).toBe('idle');
    expect(agents.kandy.outfit).not.toBe('gym_shorts');
    expect(agents.kandy.outfit).not.toBe('shower_bare');

    // Classic rig direct transitions (`pilates_exercise -> dumbbell_curls -> kettlebell_swings`) must never leak supine hips pitch!
    const rig = new CharacterRig('kandy');
    const origin = { x: 0, y: 0, z: 0 };
    rig.setKandyAction('pilates_exercise');
    rig.syncAndUpdate(0.25, origin, 0, 'standing_use', 0);
    const hips = rig.root.getObjectByName('k_hips');
    expect(hips).toBeTruthy();
    expect(Math.abs(hips!.rotation.x)).toBeGreaterThan(1.0);

    rig.setKandyAction('dumbbell_curls');
    rig.syncAndUpdate(0.25, origin, 0, 'standing_use', 0);
    expect(Math.abs(hips!.rotation.x)).toBeLessThan(0.05);

    rig.setKandyAction('kettlebell_swings');
    rig.syncAndUpdate(0.25, origin, 0, 'standing_use', 0);
    expect(Math.abs(hips!.rotation.x)).toBeLessThan(0.05);

    void props;
    resetSimConfig();
  });

  it('9. reliably auto-chains Kettlebell Swings straight into Post-Workout Shower even with Autonomy ON & eager casual routines', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.global.actionTempo = 1.5;
      d.durations.gymPilatesSec = 1.8;
      d.durations.gymWeightsSec = 1.8;
      d.durations.showerSec = 2.0;
      // Keep eager casual routines (coffee, smoke, phone, TV) firing at aggressive cooldowns while disabling Tier 1/bathroom blockers
      d.routines.coffee = { enabled: true, cooldownSec: 2 };
      d.routines.smoke = { enabled: true, cooldownSec: 2 };
      d.routines.phoneDoomScroll = { enabled: true, cooldownSec: 2 };
      d.routines.tvWatch = { enabled: true, cooldownSec: 2 };
      d.routines.raniDoor = { enabled: false, cooldownSec: 999 };
      d.routines.gingerRaid = { enabled: false, cooldownSec: 999 };
      d.routines.toilet = { enabled: false, cooldownSec: 999 };
      d.routines.raniMirror = { enabled: false, cooldownSec: 999 };
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 1, x: 18, z: 4 });
    const director = new HouseholdActivityDirector();
    let enteredPostGymShower = false;
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
      setShowerVFX: (active: boolean) => {
        if (active) enteredPostGymShower = true;
      },
    };

    expect(
      director.triggerGymRoutine(grid, world, agents, peers, callbacks, { force: true })
    ).toBe(true);

    for (let i = 0; i < 1600; i++) {
      const dt = 0.05;
      director.update(dt, grid, world, props, agents, peers, true, 'morning', 'clear', callbacks);
      for (const p of peers) p.update(dt, grid, world, peers, true);
      if (director.showerPhase === 'showering') {
        enteredPostGymShower = true;
        break;
      }
    }

    expect(enteredPostGymShower).toBe(true);
    resetSimConfig();
  });
});
