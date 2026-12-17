import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ObjectMenuRegistry,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import {
  createDefaultSimConfig,
  resetSimConfig,
  sanitizeSimConfig,
  updateSimConfig,
} from '../src/config/simConfig';
import {
  ALL_CARRIED_PROPS,
  ALL_KANDY_ACTIONS,
  CharacterRig,
} from '../src/render/CharacterRig';
import { buildFrontGardenStructure } from '../src/render/models/frontGardenStructure';
import {
  LACY_PARCEL_STACK_DEFAULT_POS,
  buildLacyParcelBox,
  buildLacyParcelPropMesh,
  buildLacyParcelStackMesh,
  updateLacyParcelStackMesh,
} from '../src/render/models/lacyParcel';
import { HUMAN_ACTION_POSES } from '../src/render/poses';
import { evaluateHumanLayeredIdle } from '../src/render/poses/layeredIdle';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { HouseholdActivityDirector } from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayFrame } from '../src/sim/ReplayRecorder';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import {
  LACY_PARCEL_NORTH_ROUTE,
  LACY_PARCEL_SOUTH_ROUTE,
  MAX_LACY_PARCELS,
} from '../src/sim/activities/LacyParcelModule';
import type { HudController } from '../src/ui/HudController';
import type { FloorIndex } from '../src/config/houseLayout';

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
}

function countPointLights(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.PointLight) count++;
  });
  return count;
}

function makeHousehold(kandyStart: { floor: FloorIndex; x: number; z: number } = { floor: 0, x: 20, z: 3 }) {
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
    startTile: { floor: 0, x: 15, z: 7 },
    maxSpeed: 1.35,
    radius: 0.17,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 14, z: 5 },
    maxSpeed: 2.05,
    radius: 0.16,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 20, z: 4 },
    maxSpeed: 1.2,
    radius: 0.18,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 16, z: 3 },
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

describe('V2.65 (M7): Collect Lacey’s Package & Final Pre-Visitors Human Audit', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('1. builds sculpted Lacey parcel prop, wrapper-safe 0..3 stack, and extended South pavement with 0 PointLights', () => {
    stubMockCanvasDocument();
    const singleBox = buildLacyParcelBox();
    const heldProp = buildLacyParcelPropMesh();
    const stackRoot = buildLacyParcelStackMesh();
    const frontGarden = buildFrontGardenStructure();

    expect(countPointLights(singleBox)).toBe(0);
    expect(countPointLights(heldProp)).toBe(0);
    expect(countPointLights(stackRoot)).toBe(0);
    expect(countPointLights(frontGarden.group)).toBe(0);

    // Wrap stackRoot inside an outer container to verify wrapper-safe updates
    const outerWrapper = new THREE.Group();
    outerWrapper.add(stackRoot);

    const box1 = outerWrapper.getObjectByName('LacyParcel_Box1')!;
    const box2 = outerWrapper.getObjectByName('LacyParcel_Box2')!;
    const box3 = outerWrapper.getObjectByName('LacyParcel_Box3')!;
    expect(box1).toBeTruthy();
    expect(box2).toBeTruthy();
    expect(box3).toBeTruthy();
    expect(box1.visible).toBe(false);

    updateLacyParcelStackMesh(outerWrapper, 1);
    expect(box1.visible).toBe(true);
    expect(box2.visible).toBe(false);
    expect(box3.visible).toBe(false);

    updateLacyParcelStackMesh(outerWrapper, 3);
    expect(box1.visible).toBe(true);
    expect(box2.visible).toBe(true);
    expect(box3.visible).toBe(true);

    // Overflow (> 3) clamps safely to 3 and 0 hides all boxes cleanly
    updateLacyParcelStackMesh(outerWrapper, 5);
    expect(box1.visible && box2.visible && box3.visible).toBe(true);
    updateLacyParcelStackMesh(outerWrapper, 0);
    expect(box1.visible || box2.visible || box3.visible).toBe(false);

    // Extended South British pavement waypoints stay strictly West of the parked BMW (x = 17.45..19.65)
    // and safely inside the open front gate (z = 1.55..1.62)
    for (const wp of [...LACY_PARCEL_SOUTH_ROUTE, ...LACY_PARCEL_NORTH_ROUTE]) {
      expect(wp.x).toBeLessThan(16.6);
      expect(wp.z).toBeGreaterThanOrEqual(0.8);
      expect(wp.z).toBeLessThanOrEqual(14.5);
    }
    expect(LACY_PARCEL_SOUTH_ROUTE[LACY_PARCEL_SOUTH_ROUTE.length - 1].z).toBeGreaterThanOrEqual(14.0);
  });

  it('2. registers carry_parcel & place_parcel poses, whitelists lacy_parcel with 0 fallback mug, and resets Classic rig cleanly', () => {
    expect(ALL_KANDY_ACTIONS).toContain('carry_parcel');
    expect(ALL_KANDY_ACTIONS).toContain('place_parcel');
    expect(ALL_CARRIED_PROPS).toContain('lacy_parcel');

    for (const act of ['carry_parcel', 'place_parcel'] as const) {
      expect(typeof HUMAN_ACTION_POSES[act]).toBe('function');
      const idle = evaluateHumanLayeredIdle(1.5, 'idle', act, 0, false, 'none');
      expect(idle.enabled).toBe(false);
    }

    const rig = new CharacterRig('kandy');
    rig.setCarriedItem('lacy_parcel');
    const parcelProp = rig.root.getObjectByName('ClassicKandy_LacyParcel');
    const coffeeMug = rig.root.getObjectByName('Prop_CoffeeMug');
    expect(parcelProp).toBeTruthy();
    expect(parcelProp!.visible).toBe(true);
    if (coffeeMug) expect(coffeeMug.visible).toBe(false);

    rig.setKandyAction('carry_parcel');
    rig.syncAndUpdate(0.1, { x: 16.05, y: -0.05, z: 6.0 }, Math.PI, 'walking', 1.6);
    rig.setKandyAction('place_parcel');
    rig.syncAndUpdate(0.1, { x: 12.1, y: 0, z: 0.7 }, 0, 'standing_use', 0);
    rig.setKandyAction('none');
    rig.setCarriedItem('none');
    expect(parcelProp!.visible).toBe(false);
  });

  it('3. executes full Lacey Parcel flow: SMS chime -> phone reply -> Front Door -> South pavement -> offStreetHidden -> return carrying parcel -> stacks 1..3 capped at 3 + Billie inspection & Clear Stack', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.global.actionTempo = 1.6;
      d.durations.lacyParcelAwaySec = 1.0;
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 0, x: 22, z: 2 });
    const director = new HouseholdActivityDirector();

    const sounds: string[] = [];
    const bubbles: Array<{ id: string; text: string }> = [];
    const stackUpdates: number[] = [];
    const doorEvents: Array<{ door: 'front' | 'back'; open: boolean }> = [];
    let sawOffStreetHidden = false;
    let sawCarryParcel = false;
    let sawPlaceParcel = false;
    let sawSouthEnd = false;

    const callbacks = {
      showBubble: (id: string, _l: string, _c: string, text: string) => {
        bubbles.push({ id, text });
      },
      setDoorOpen: (door: 'front' | 'back', open: boolean) => {
        doorEvents.push({ door, open });
      },
      runTransientWorldMutation: (fn: () => void) => fn(),
      setLacyParcelStackVFX: (count: number) => {
        stackUpdates.push(count);
      },
      playSound: (kind: string) => {
        sounds.push(kind);
      },
    };

    const runOneParcelErrand = () => {
      const started = director.triggerLacyParcelCollection(grid, world, agents, peers, callbacks);
      expect(started).toBe(true);
      for (let i = 0; i < 650; i++) {
        director.update(0.1, grid, world, props, agents, peers, false, 'morning', 'clear', callbacks);
        for (const a of peers) {
          a.update(0.1, grid, world, peers, false);
        }
        if (agents.kandy.offStreetHidden) sawOffStreetHidden = true;
        if (agents.kandy.kandyAction === 'carry_parcel' && agents.kandy.carriedItem === 'lacy_parcel') {
          sawCarryParcel = true;
        }
        if (agents.kandy.kandyAction === 'place_parcel') sawPlaceParcel = true;
        if (agents.kandy.position.z >= 13.8) sawSouthEnd = true;
        if (!director.isAgentInLacyParcel('kandy') && director.lacyParcelCount > 0 && i > 40) {
          if (director.lacyParcelCount > 1 || !director.isAgentInLacyParcel('billie')) break;
        }
      }
    };

    // Run 1 -> 1/3 + Billie inspection cameo
    runOneParcelErrand();
    expect(director.lacyParcelCount).toBe(1);
    expect(sawOffStreetHidden).toBe(true);
    expect(sawSouthEnd).toBe(true);
    expect(sawCarryParcel).toBe(true);
    expect(sawPlaceParcel).toBe(true);
    expect(sounds).toContain('phone_text_chime');
    expect(sounds).toContain('parcel_set_down');
    expect(doorEvents.some((e) => e.door === 'front' && e.open)).toBe(true);
    expect(agents.kandy.offStreetHidden).toBe(false);
    expect(agents.kandy.isOutdoors).toBe(false);
    expect(agents.kandy.carriedItem).toBe('none');
    expect(bubbles.some((b) => b.id === 'billie')).toBe(true);

    // Run 2 -> 2/3, Run 3 -> 3/3
    runOneParcelErrand();
    expect(director.lacyParcelCount).toBe(2);
    runOneParcelErrand();
    expect(director.lacyParcelCount).toBe(MAX_LACY_PARCELS);
    expect(stackUpdates).toEqual(expect.arrayContaining([1, 2, 3]));

    // 4th attempt is cleanly blocked when stack is full (3/3)!
    const fourth = director.triggerLacyParcelCollection(grid, world, agents, peers, callbacks);
    expect(fourth).toBe(false);

    // Clear Stack resets to 0 cleanly!
    const cleared = director.clearLacyParcelStack(callbacks);
    expect(cleared).toBe(3);
    expect(director.lacyParcelCount).toBe(0);
    expect(stackUpdates[stackUpdates.length - 1]).toBe(0);
    resetSimConfig();
  });

  it('4. restores visibility, indoor floor position, carried item & Front Door safely when interrupted while off-street', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.durations.lacyParcelAwaySec = 4.0;
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 0, x: 23, z: 1 });
    const director = new HouseholdActivityDirector();
    let frontDoorOpen = false;
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: (door: 'front' | 'back', open: boolean) => {
        if (door === 'front') frontDoorOpen = open;
      },
      runTransientWorldMutation: (fn: () => void) => fn(),
      setLacyParcelStackVFX: () => {},
      playSound: () => {},
    };

    expect(director.triggerLacyParcelCollection(grid, world, agents, peers, callbacks)).toBe(true);

    // Advance until Kandy is strictly vanished off-street (`offStreetHidden === true`)
    for (let i = 0; i < 350; i++) {
      director.update(0.1, grid, world, props, agents, peers, false, 'morning', 'clear', callbacks);
      for (const a of peers) a.update(0.1, grid, world, peers, false);
      if (agents.kandy.offStreetHidden) break;
    }
    expect(agents.kandy.offStreetHidden).toBe(true);
    expect(agents.kandy.isOutdoors).toBe(true);

    // Hard preemption (Build Mode / Reset)
    director.cancelAll(agents, world, callbacks, grid);

    expect(agents.kandy.offStreetHidden).toBe(false);
    expect(agents.kandy.isOutdoors).toBe(false);
    expect(agents.kandy.floor).toBe(0);
    expect(agents.kandy.carriedItem).toBe('none');
    expect(agents.kandy.kandyAction).toBe('none');
    expect(agents.kandy.inScriptOverride).toBe(false);
    expect(frontDoorOpen).toBe(false);
    expect(director.lacyParcelCount).toBe(0);
    resetSimConfig();
  });

  it('5. gracefully falls back to an alternate hallway drop spot if Build Mode blocks tile (24, 0)', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.global.actionTempo = 1.8;
      d.durations.lacyParcelAwaySec = 0.6;
    });

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 0, x: 23, z: 1 });
    // Simulate Build Mode blocking NE hallway corner tile (24, 0)
    const origIsWalkable = grid.isWalkable.bind(grid);
    grid.isWalkable = (floor, x, z) => {
      if (floor === 0 && x === 24 && z === 0) return false;
      return origIsWalkable(floor, x, z);
    };

    const director = new HouseholdActivityDirector();
    let placedPos: { x: number; y: number; z: number } | undefined;
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
      setLacyParcelStackVFX: (count: number, pos?: { x: number; y: number; z: number }) => {
        if (count > 0 && pos) placedPos = { ...pos };
      },
      playSound: () => {},
    };

    expect(director.triggerLacyParcelCollection(grid, world, agents, peers, callbacks)).toBe(true);
    for (let i = 0; i < 450; i++) {
      director.update(0.1, grid, world, props, agents, peers, false, 'morning', 'clear', callbacks);
      for (const a of peers) a.update(0.1, grid, world, peers, false);
      if (director.lacyParcelCount === 1) break;
    }

    expect(director.lacyParcelCount).toBe(1);
    expect(placedPos).toBeDefined();
    expect(
      Math.hypot(
        placedPos!.x - LACY_PARCEL_STACK_DEFAULT_POS.x,
        placedPos!.z - LACY_PARCEL_STACK_DEFAULT_POS.z
      )
    ).toBeGreaterThan(0.1);
    resetSimConfig();
  });

  it('6. sanitizes SimConfig lacyParcel knobs and records lacyParcelCount + offStreetHidden into 60s DVR Replay frames', () => {
    const def = createDefaultSimConfig();
    expect(def.routines.lacyParcel).toEqual({ enabled: true, cooldownSec: 210 });
    expect(def.durations.lacyParcelAwaySec).toBe(2.4);

    const sanitized = sanitizeSimConfig({
      routines: { lacyParcel: { enabled: false, cooldownSec: 999 } },
      durations: { lacyParcelAwaySec: 50 },
    });
    expect(sanitized.routines.lacyParcel.enabled).toBe(false);
    expect(sanitized.routines.lacyParcel.cooldownSec).toBe(240);
    expect(sanitized.durations.lacyParcelAwaySec).toBe(12);

    const rec = new ReplayRecorder();
    rec.record(0.2, (timeSec): ReplayFrame => ({
      timeSec,
      agents: {
        kandy: {
          id: 'kandy',
          visible: true,
          offStreetHidden: true,
          floor: 0,
          position: { x: 16.05, y: -0.05, z: 14.2 },
          yaw: 0,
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
          statusLabel: 'Grabbing parcel',
        },
      },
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
        lacyParcelCount: 2,
        lacyParcelDropPos: { x: 12.24, y: 0, z: 0.26 },
      },
    }));

    const frame = rec.sampleAt(0);
    expect(frame).not.toBeNull();
    expect(frame!.vfx.lacyParcelCount).toBe(2);
    expect(frame!.vfx.lacyParcelDropPos).toEqual({ x: 12.24, y: 0, z: 0.26 });
    expect(frame!.agents.kandy?.offStreetHidden).toBe(true);
  });

  it('7. Phase 3 Visitor Readiness Audit: non-Kandy species === "human" actor (Max) resolves all shared modular menus & runs Wardrobe, Sink Hygiene, Shower, Gym & Lacey Parcel cleanly', () => {
    resetSimConfig();
    const { grid, world, agents, peers } = makeHousehold({ floor: 1, x: 18, z: 4 });
    const visitorMax = new CharacterAgent({
      id: 'max',
      displayName: 'Max',
      species: 'human',
      startTile: { floor: 1, x: 18, z: 5 },
      maxSpeed: 1.8,
      radius: 0.24,
    });
    const extendedPeers = [...peers, visitorMax];

    // 1. Modular ObjectMenuRegistry serves all shared human menus for visitor Max
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);
    let lastActions: ObjectMenuAction[] = [];
    const mockHud = {
      showActionMenu: (_x: number, _y: number, _title: string, actions: ObjectMenuAction[]) => {
        lastActions = actions;
      },
      showToast: () => {},
    } as unknown as HudController;
    const fakeEvent = { clientX: 120, clientY: 120 } as MouseEvent;

    const sharedDefIds = [
      'pc_pedestal_desk',
      'navy_sofa',
      'white_open_wardrobe',
      'white_closed_wardrobe',
      'washing_basket',
      'double_bed',
      'oak_white_dresser',
      'bathroom_sink',
      'bathtub',
      'small_single_bed',
      'pilates_mat',
      'gym_weights_rack',
    ] as const;

    for (const defId of sharedDefIds) {
      const placed = world.getAll().find((o) => o.def.defId === defId);
      expect(placed, `Missing default placed object for ${defId}`).toBeDefined();
      lastActions = [];
      const opened = menuRegistry.tryOpen({
        event: fakeEvent,
        clickedObj: placed!,
        activeAgent: visitorMax,
        worldRegistry: world,
        hud: mockHud,
        queueDirectSlotAction: () => {},
        triggerWatchTv: () => {},
        triggerSofaGaming: () => {},
        triggerClothesChange: () => {},
        triggerChangeBedSheets: () => {},
        triggerWashingMachineRun: () => {},
        triggerBathroomSinkHygiene: () => {},
        triggerShowerRoutine: () => {},
        triggerGymRoutine: () => {},
        dirtyHamperCount: 2,
      });
      expect(opened, `Visitor Max could not open menu for ${defId}`).toBe(true);
      expect(lastActions.length, `Visitor Max got 0 actions for ${defId}`).toBeGreaterThanOrEqual(1);
    }

    // 2. Every shared human routine module accepts `actor: visitorMax` directly!
    const director = new HouseholdActivityDirector();
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
      setLacyParcelStackVFX: () => {},
      playSound: () => {},
    };

    expect(
      director.triggerClothesChange(
        grid,
        world,
        agents,
        extendedPeers,
        callbacks,
        'man_utd_matchday',
        visitorMax
      )
    ).toBe(true);
    director.cancelAll(agents, world, callbacks, grid);

    expect(
      director.triggerBathroomSinkHygiene(
        'brush_teeth',
        grid,
        world,
        agents,
        extendedPeers,
        callbacks,
        visitorMax
      )
    ).toBe(true);
    director.cancelAll(agents, world, callbacks, grid);

    expect(
      director.triggerShowerRoutine(grid, world, agents, extendedPeers, callbacks, {
        actor: visitorMax,
      })
    ).toBe(true);
    director.cancelAll(agents, world, callbacks, grid);

    expect(
      director.triggerGymRoutine(grid, world, agents, extendedPeers, callbacks, {
        actor: visitorMax,
      })
    ).toBe(true);
    director.cancelAll(agents, world, callbacks, grid);

    visitorMax.teleportToTile(grid, { floor: 0, x: 22, z: 2 }, extendedPeers);
    expect(
      director.triggerLacyParcelCollection(grid, world, agents, extendedPeers, callbacks, {
        actor: visitorMax,
      })
    ).toBe(true);
    expect(director.isAgentInLacyParcel('max')).toBe(true);
    director.cancelAll(agents, world, callbacks, grid);
    expect(visitorMax.offStreetHidden).toBe(false);
    resetSimConfig();
  });

  it('8. Pro Review Regression (Important #1 + Visual QA): Queen Rani Door Service never causes mid-delivery parcel loss and NE stack stays clear of interior walls', () => {
    resetSimConfig();
    updateSimConfig((d) => {
      d.global.actionTempo = 1.6;
      d.durations.lacyParcelAwaySec = 0.8;
    });

    // Stack center + rotated largest bottom box (0.38 x 0.32 -> half-extent <= 0.21m) clears East (12.425) & North (0.075) interior wall faces!
    expect(LACY_PARCEL_STACK_DEFAULT_POS.x + 0.21).toBeLessThan(12.42);
    expect(LACY_PARCEL_STACK_DEFAULT_POS.z - 0.18).toBeGreaterThan(0.08);

    const { grid, world, props, agents, peers } = makeHousehold({ floor: 0, x: 22, z: 2 });
    const director = new HouseholdActivityDirector();
    const callbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn: () => void) => fn(),
      setLacyParcelStackVFX: () => {},
      playSound: () => {},
    };

    expect(director.triggerLacyParcelCollection(grid, world, agents, peers, callbacks)).toBe(true);

    // Advance until Kandy is returning indoors carrying the parcel (`walk_north_pavement` / `stepping_in`)
    let raniBlocked = false;
    for (let i = 0; i < 650; i++) {
      director.update(0.1, grid, world, props, agents, peers, true, 'morning', 'clear', callbacks);
      for (const a of peers) a.update(0.1, grid, world, peers, false);

      if (director.lacyParcelPhase === 'walk_north_pavement' || director.lacyParcelPhase === 'stepping_in') {
        // Attempt to trigger Queen Rani Front Door Service mid-return — must defer cleanly!
        const startedRani = director.triggerRaniDoorService(grid, agents, peers, callbacks, 'front');
        expect(startedRani).toBe(false);
        raniBlocked = true;
      }
      if (director.lacyParcelCount === 1 && !director.isAgentInLacyParcel('kandy')) break;
    }

    expect(raniBlocked).toBe(true);
    expect(director.lacyParcelCount).toBe(1);
    expect(agents.kandy.carriedItem).toBe('none');
    expect(agents.kandy.offStreetHidden).toBe(false);
    resetSimConfig();
  });
});
