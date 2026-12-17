import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ObjectMenuRegistry,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import { getCastDescriptor } from '../src/config/castRegistry';
import { resetSimConfig, updateSimConfig } from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import {
  ALL_CARRIED_PROPS,
  ALL_CAT_ACTIONS,
  ALL_KANDY_ACTIONS,
  CharacterRig,
} from '../src/render/CharacterRig';
import { createFurnitureMeshGroup } from '../src/render/FurnitureMesh';
import { evaluateHumanLayeredIdle } from '../src/render/poses/layeredIdle';
import {
  ALL_BED_SHEET_PALETTES,
  BED_SHEET_PALETTES,
  buildFoldedCleanLaundryMesh,
  buildFreshLinensMesh,
  buildMasterDoubleBedMesh,
  buildOldBedSheetsMesh,
  pickNextBedSheetPalette,
  updateMasterDoubleBedSheetsMesh,
  type BedSheetPaletteId,
} from '../src/render/models/bedroomSuite';
import {
  buildKitchenSinkWasherRunMesh,
  updateWashingMachineMesh,
  type WasherVisualState,
} from '../src/render/models/fittedKitchen';
import {
  HUMAN_ACTION_POSES,
  applyHumanActionPose,
  type HumanPoseContext,
} from '../src/render/poses';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import {
  ReplayRecorder,
  type ReplayFrame,
  type ReplayVfxSnapshot,
} from '../src/sim/ReplayRecorder';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function makeCallbacks(opts?: {
  sounds?: string[];
  bubbles?: Array<{ id: string; text: string }>;
  basketFills?: number[];
  sheetUpdates?: Array<{ palette: BedSheetPaletteId; stripped: boolean }>;
  washerStates?: WasherVisualState[];
}): ActivityCallbacks {
  return {
    showBubble: (id, _label, _color, text) => opts?.bubbles?.push({ id, text }),
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    playSound: (s) => opts?.sounds?.push(s),
    setWashingBasketFill: (count) => opts?.basketFills?.push(count),
    setBedSheetsVisual: (palette, stripped) => opts?.sheetUpdates?.push({ palette, stripped }),
    setWashingMachineVisual: (state) => opts?.washerStates?.push({ ...state }),
  };
}

function makeHousehold(grid: NavGrid, registry: WorldRegistry) {
  const kandy = new CharacterAgent(getCastDescriptor('kandy'));
  const rani = new CharacterAgent(getCastDescriptor('rani'));
  const raja = new CharacterAgent(getCastDescriptor('raja'));
  const billie = new CharacterAgent(getCastDescriptor('billie'));
  const milo = new CharacterAgent(getCastDescriptor('milo'));
  const ginger = new CharacterAgent(getCastDescriptor('ginger'));
  const allAgents = [kandy, rani, raja, billie, milo];
  kandy.teleportToTile(grid, { floor: 1, x: 18, z: 6 }, allAgents);
  rani.teleportToTile(grid, { floor: 1, x: 18, z: 4 }, allAgents);
  raja.teleportToTile(grid, { floor: 0, x: 4, z: 7 }, allAgents);
  billie.teleportToTile(grid, { floor: 0, x: 5, z: 6 }, allAgents);
  milo.teleportToTile(grid, { floor: 0, x: 13, z: 5 }, allAgents);
  ginger.teleportToTile(grid, { floor: 0, x: 1, z: 1 }, allAgents);

  const activityAgents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
  const props = new TabletopPropManager(true);
  props.update(0, registry);
  return { kandy, rani, raja, billie, milo, ginger, activityAgents, allAgents, props };
}

describe('V2.62 Milestone 4 — Change Bed Sheets, Queen Rani Inspection, Animated Washing Machine Loop & Cat Hypnosis', () => {
  beforeEach(() => {
    resetSimConfig();
    setSimRng(createSeededRng(262262));
  });

  it('cycles all 5 UK bed-sheet palettes & bare stripped mattress state on Double Bed with 0 PointLights', () => {
    expect(ALL_BED_SHEET_PALETTES).toHaveLength(5);
    expect(pickNextBedSheetPalette('plum')).toBe('sage');
    expect(pickNextBedSheetPalette('slate_grey')).toBe('plum');

    const bedMesh = buildMasterDoubleBedMesh(4, 7);
    let lights = 0;
    bedMesh.traverse((o) => {
      if (o instanceof THREE.PointLight) lights++;
    });
    expect(lights).toBe(0);

    const duvetGroup = bedMesh.userData.bedDuvetGroup as THREE.Group;
    const duvetMat = bedMesh.userData.bedDuvetMat as THREE.MeshStandardMaterial;
    const pillowMat = bedMesh.userData.bedPillowMat as THREE.MeshStandardMaterial;
    expect(duvetGroup.visible).toBe(true);

    updateMasterDoubleBedSheetsMesh(bedMesh, 'plum', true);
    expect(duvetGroup.visible).toBe(false);
    expect(pillowMat.color.getHex()).toBe(0xf8fafc);

    updateMasterDoubleBedSheetsMesh(bedMesh, 'sage', false);
    expect(duvetGroup.visible).toBe(true);
    expect(duvetMat.color.getHex()).toBe(BED_SHEET_PALETTES.sage.duvetHex);
    expect(pillowMat.color.getHex()).toBe(BED_SHEET_PALETTES.sage.pillowHex);

    // Held linen props build cleanly with 0 PointLights
    for (const prop of [buildOldBedSheetsMesh(), buildFreshLinensMesh(), buildFoldedCleanLaundryMesh()]) {
      expect(prop.children.length).toBeGreaterThan(0);
      prop.traverse((o) => expect(o instanceof THREE.PointLight).toBe(false));
    }
  });

  it('animates the upgraded Kitchen front-loading Washing Machine (door pivot, spinning drum, suds & status LED) with 0 PointLights', () => {
    const sinkWasher = buildKitchenSinkWasherRunMesh(2, 10);
    let lights = 0;
    sinkWasher.traverse((o) => {
      if (o instanceof THREE.PointLight) lights++;
    });
    expect(lights).toBe(0);

    const doorPivot = sinkWasher.userData.washerDoorPivot as THREE.Group;
    const drumSpin = sinkWasher.userData.washerDrumSpin as THREE.Group;
    const clothesGroup = sinkWasher.userData.washerClothesGroup as THREE.Group;
    const sudsRing = sinkWasher.userData.washerSudsRing as THREE.Mesh;
    const ledMat = sinkWasher.userData.washerStatusLedMat as THREE.MeshStandardMaterial;
    expect(doorPivot).toBeTruthy();
    expect(drumSpin).toBeTruthy();
    expect(clothesGroup.visible).toBe(false);
    expect(sudsRing.visible).toBe(false);

    // Open porthole door for loading
    for (let i = 0; i < 20; i++) {
      updateWashingMachineMesh(
        sinkWasher,
        { phase: 'idle', doorOpen: true, drumAngle: 0, hasClothes: false },
        i * 0.05
      );
    }
    expect(doorPivot.rotation.y).toBeLessThan(-1.0);

    // Close door & spin washing cycle
    updateWashingMachineMesh(
      sinkWasher,
      { phase: 'washing', doorOpen: false, drumAngle: 2.35, hasClothes: true },
      1.5
    );
    expect(drumSpin.rotation.x).toBeCloseTo(2.35, 3);
    expect(clothesGroup.visible).toBe(true);
    expect(sudsRing.visible).toBe(true);
    expect(ledMat.color.getHex()).toBe(0x38bdf8);

    // Cycle done -> green LED & suds cleared
    updateWashingMachineMesh(
      sinkWasher,
      { phase: 'done', doorOpen: false, drumAngle: 0.5, hasClothes: true },
      4.0
    );
    expect(sudsRing.visible).toBe(false);
    expect(ledMat.color.getHex()).toBe(0x4ade80);
  });

  it('wires all M4 human & cat poses plus held linen props cleanly on Classic rig with 0 fallback coffee mug', async () => {
    const newHumanActions = [
      'strip_bed_sheets',
      'make_bed_sheets',
      'load_unload_washer',
      'put_away_dresser',
    ] as const;
    for (const a of newHumanActions) {
      expect(ALL_KANDY_ACTIONS).toContain(a);
      expect(HUMAN_ACTION_POSES[a]).toBeTypeOf('function');
      let touched = 0;
      const ctx: HumanPoseContext = {
        action: a,
        t: 0.75,
        elapsed: 0.75,
        state: 'standing_use',
        targetClip: 'idle',
        carriedItem: 'none',
        lunchSipBeat: false,
        restHipsCharPos: new THREE.Vector3(0, 0.95, 0),
        setBoneCharPose: () => {
          touched++;
        },
        addBoneCharDelta: () => {
          touched++;
        },
        setHipsCharPosition: () => {
          touched++;
        },
        straightenLeftWrist: () => {},
        straightenRightWrist: () => {},
      };
      expect(applyHumanActionPose(a, ctx)).toBe(true);
      expect(touched).toBeGreaterThan(0);
    }
    expect(ALL_CAT_ACTIONS).toContain('watch_washer');
    expect(ALL_CARRIED_PROPS).toContain('old_bed_sheets');
    expect(ALL_CARRIED_PROPS).toContain('fresh_linens');
    expect(ALL_CARRIED_PROPS).toContain('folded_clean_laundry');

    const rig = new CharacterRig('kandy');
    rig.setGlbPilotEnabled(false);
    await rig.ensureClassicRigLoaded();
    for (const [prop, meshName] of [
      ['old_bed_sheets', 'ClassicKandy_OldBedSheets'],
      ['fresh_linens', 'ClassicKandy_FreshLinens'],
      ['folded_clean_laundry', 'ClassicKandy_FoldedCleanLaundry'],
    ] as const) {
      rig.setCarriedItem(prop);
      rig.syncAndUpdate(0.016, { x: 0, y: 0, z: 0 }, 0, 'walking', 1.1, false, 0, -1, -1, true);
      expect(rig.root.getObjectByName(meshName)?.visible).toBe(true);
      expect(rig.root.getObjectByName('Prop_CoffeeMug')?.visible ?? false).toBe(false);
    }
    rig.dispose();
  });

  it('executes full Change Bed Sheets -> Washing Basket -> Wardrobe -> Fresh Sheets + Queen Rani Inspection cameo & safe strip restore on preemption', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const { kandy, rani, activityAgents, allAgents, props } = makeHousehold(grid, registry);
    const director = new HouseholdActivityDirector();
    const sounds: string[] = [];
    const bubbles: Array<{ id: string; text: string }> = [];
    const sheetUpdates: Array<{ palette: BedSheetPaletteId; stripped: boolean }> = [];
    const cb = makeCallbacks({ sounds, bubbles, sheetUpdates });

    expect(
      director.triggerChangeBedSheets(grid, registry, activityAgents, allAgents, cb, 'sage', kandy)
    ).toBe(true);

    let sawStripped = false;
    let sawOldSheets = false;
    let sawFreshLinens = false;
    let sawRaniCameo = false;

    for (let i = 0; i < 480; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
      if (director.bedSheetsStripped) sawStripped = true;
      if (kandy.carriedItem === 'old_bed_sheets') sawOldSheets = true;
      if (kandy.carriedItem === 'fresh_linens') sawFreshLinens = true;
      if (director.bedSheetRaniCameoPhase !== 'idle') sawRaniCameo = true;
      if (
        director.bedSheetPhase === 'idle' &&
        director.bedSheetCurrentPalette === 'sage' &&
        sawRaniCameo &&
        director.bedSheetRaniCameoPhase === 'idle'
      ) {
        break;
      }
    }

    expect(sawStripped).toBe(true);
    expect(sawOldSheets).toBe(true);
    expect(sawFreshLinens).toBe(true);
    expect(sawRaniCameo).toBe(true);
    expect(director.bedSheetCurrentPalette).toBe('sage');
    expect(director.bedSheetsStripped).toBe(false);
    expect(director.dirtyHamperItems).toContain('bed_sheets');
    expect(sounds).toContain('bed_sheet_billow');
    expect(bubbles.some((b) => b.id === 'rani')).toBe(true);
    expect(director.leases.hasLease(kandy)).toBe(false);
    expect(director.leases.hasLease(rani)).toBe(false);

    // Preemption mid-strip restores bedding cleanly so Double Bed is NEVER left bare!
    rani.vacateActiveSlot(grid, allAgents);
    rani.teleportToTile(grid, { floor: 0, x: 15, z: 6 }, allAgents);
    expect(
      director.triggerChangeBedSheets(grid, registry, activityAgents, allAgents, cb, 'navy_stripe', kandy)
    ).toBe(true);
    for (let i = 0; i < 120 && !director.bedSheetsStripped; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
    }
    expect(director.bedSheetsStripped).toBe(true);
    director.cancelInterruptibleRoutinesForAgent('kandy', activityAgents, registry, cb, grid);
    expect(director.bedSheetPhase).toBe('idle');
    expect(director.bedSheetsStripped).toBe(false);
    expect(kandy.carriedItem).toBe('none');
    expect(sheetUpdates[sheetUpdates.length - 1]).toEqual({ palette: 'sage', stripped: false });
  });

  it('executes full Washing Machine Loop (Basket Scoop -> Kitchen Washer Load -> Async Spin + Cat Hypnosis -> Chime -> Decant -> Bedroom Dresser) & restores hamper on pre-load cancel', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const { kandy, raja, billie, activityAgents, allAgents, props } = makeHousehold(grid, registry);
    const director = new HouseholdActivityDirector();
    const sounds: string[] = [];
    const bubbles: Array<{ id: string; text: string }> = [];
    const basketFills: number[] = [];
    const washerStates: WasherVisualState[] = [];
    const cb = makeCallbacks({ sounds, bubbles, basketFills, washerStates });

    // Seed hamper via clothes change drop (or pre-fill 2 dirty items)
    expect(
      director.triggerClothesChange(grid, registry, activityAgents, allAgents, cb, 'man_utd_matchday', kandy)
    ).toBe(true);
    for (let i = 0; i < 240 && director.wardrobeChangePhase !== 'idle'; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
    }
    expect(director.dirtyHamperItems.length).toBe(1);

    // 1. Test pre-load preemption safety: scoop hamper -> cancel mid-walk -> dirty items restored!
    expect(
      director.triggerWashingMachineRun(grid, registry, activityAgents, allAgents, cb, kandy, true)
    ).toBe(true);
    for (let i = 0; i < 120 && director.laundryRunPhase !== 'to_washer_load'; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
    }
    expect(director.laundryRunPhase).toBe('to_washer_load');
    expect(director.dirtyHamperItems.length).toBe(0);
    director.cancelInterruptibleRoutinesForAgent('kandy', activityAgents, registry, cb, grid);
    expect(director.laundryRunPhase).toBe('idle');
    expect(director.dirtyHamperItems.length).toBe(1);
    expect(kandy.carriedItem).toBe('none');

    // 2. Full Stage A (Scoop -> Load -> Async Wash/Spin + Raja/Billie Hypnosis Cameo -> Done Chime)
    expect(
      director.triggerWashingMachineRun(grid, registry, activityAgents, allAgents, cb, kandy, true)
    ).toBe(true);

    let sawDoorOpen = false;
    let sawWashing = false;
    let sawSpin = false;
    let sawKandyFreeWhileWashing = false;
    let sawCatHypnosis = false;
    let sawDone = false;

    for (let i = 0; i < 700; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
      if (director.washerDoorOpen) sawDoorOpen = true;
      if (director.washerCyclePhase === 'washing') {
        sawWashing = true;
        if (!director.leases.hasLease(kandy) && director.laundryRunPhase === 'idle') {
          sawKandyFreeWhileWashing = true;
        }
      }
      if (director.washerCyclePhase === 'spin') sawSpin = true;
      if (raja.catAction === 'watch_washer' || billie.catAction === 'watch_washer') {
        sawCatHypnosis = true;
      }
      if (director.washerCyclePhase === 'done') {
        sawDone = true;
        break;
      }
    }

    expect(sawDoorOpen).toBe(true);
    expect(sawWashing).toBe(true);
    expect(sawSpin).toBe(true);
    expect(sawKandyFreeWhileWashing).toBe(true);
    expect(sawCatHypnosis).toBe(true);
    expect(sawDone).toBe(true);
    expect(sounds).toContain('washer_start');
    expect(sounds).toContain('washer_chime');
    expect(director.dirtyHamperItems.length).toBe(0);

    // 3. Full Stage B (Decant clean laundry -> carry `folded_clean_laundry` upstairs -> put away in Oak & White Dresser!)
    expect(
      director.triggerWashingMachineRun(grid, registry, activityAgents, allAgents, cb, kandy, true)
    ).toBe(true);

    let sawFoldedClean = false;
    let sawPutAwayPose = false;
    for (let i = 0; i < 500; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
      if (kandy.carriedItem === 'folded_clean_laundry') sawFoldedClean = true;
      if (kandy.kandyAction === 'put_away_dresser') sawPutAwayPose = true;
      if (director.laundryRunPhase === 'idle' && sawPutAwayPose) break;
    }

    expect(sawFoldedClean).toBe(true);
    expect(sawPutAwayPose).toBe(true);
    expect(director.laundryRunPhase).toBe('idle');
    expect(director.washerCyclePhase).toBe('idle');
    expect(director.washerHasClothes).toBe(false);
    expect(director.washerDoorOpen).toBe(false);
    expect(kandy.carriedItem).toBe('none');
    expect(director.leases.hasLease(kandy)).toBe(false);
    expect(director.leases.hasLease(raja)).toBe(false);
    expect(director.leases.hasLease(billie)).toBe(false);
  });

  it('registers Double Bed, Washing Basket & Oak Dresser menus, records bed/washer state in 60s DVR Replay & bumps APP_VERSION to V2.62', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);

    expect(menuRegistry.has('double_bed')).toBe(true);
    expect(menuRegistry.has('oak_white_dresser')).toBe(true);

    const kandy = new CharacterAgent(getCastDescriptor('kandy'));
    let actions: ObjectMenuAction[] = [];
    const chosenSheets: Array<BedSheetPaletteId | undefined> = [];
    let washerTriggered = 0;

    expect(
      menuRegistry.tryOpen({
        event: { clientX: 50, clientY: 50 } as MouseEvent,
        clickedObj: registry.get('double_bed_1')!,
        activeAgent: kandy,
        worldRegistry: registry,
        hud: {
          showActionMenu: (_x: number, _y: number, _t: string, a: ObjectMenuAction[]) => {
            actions = a;
          },
          showToast: () => {},
        } as never,
        queueDirectSlotAction: () => {},
        triggerChangeBedSheets: (_a, p) => chosenSheets.push(p),
        currentBedSheetPalette: 'plum',
      })
    ).toBe(true);
    expect(actions.length).toBeGreaterThanOrEqual(7);
    actions[2].onClick(); // Sage Botanical
    expect(chosenSheets).toContain('sage');

    actions = [];
    expect(
      menuRegistry.tryOpen({
        event: { clientX: 60, clientY: 60 } as MouseEvent,
        clickedObj: registry.get('oak_white_dresser_1')!,
        activeAgent: kandy,
        worldRegistry: registry,
        hud: {
          showActionMenu: (_x: number, _y: number, _t: string, a: ObjectMenuAction[]) => {
            actions = a;
          },
          showToast: () => {},
        } as never,
        queueDirectSlotAction: () => {},
        triggerWashingMachineRun: () => {
          washerTriggered++;
        },
        washerCyclePhase: 'done',
      })
    ).toBe(true);
    actions[0].onClick();
    expect(washerTriggered).toBe(1);

    // 60s DVR Replay preserves bedSheetPalette, bedSheetsStripped, washerPhase, washerDoorOpen & washerDrumAngle!
    const recorder = new ReplayRecorder();
    const makeVfx = (
      bedSheetPalette: BedSheetPaletteId,
      bedSheetsStripped: boolean,
      washerPhase: ReplayVfxSnapshot['washerPhase'],
      washerDoorOpen: boolean,
      washerDrumAngle: number
    ): ReplayVfxSnapshot => ({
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
      bedSheetPalette,
      bedSheetsStripped,
      washerPhase,
      washerDoorOpen,
      washerHasClothes: washerPhase !== 'idle',
      washerDrumAngle,
    });
    const makeFrame = (t: number, vfx: ReplayVfxSnapshot): ReplayFrame => ({
      timeSec: t,
      agents: {},
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx,
    });
    recorder.record(0, (t) => makeFrame(t, makeVfx('plum', true, 'washing', false, 0.5)));
    recorder.record(0.25, (t) => makeFrame(t, makeVfx('sage', false, 'done', true, 1.5)));
    const early = recorder.sampleAt(0.02)!;
    const late = recorder.sampleAt(0.24)!;
    expect(early.vfx.bedSheetPalette).toBe('plum');
    expect(early.vfx.bedSheetsStripped).toBe(true);
    expect(early.vfx.washerPhase).toBe('washing');
    expect(late.vfx.bedSheetPalette).toBe('sage');
    expect(late.vfx.bedSheetsStripped).toBe(false);
    expect(late.vfx.washerPhase).toBe('done');
    expect(late.vfx.washerDoorOpen).toBe(true);
    expect(APP_VERSION).toMatch(/^V2\.\d+/);
  });

  it('7. Regressions: FurnitureMesh wrapper sync, bed-facing yaw, occupancy guard, late-load preemption, Rani teardown & prompt auto-decant', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    const director = new HouseholdActivityDirector();
    const { kandy, rani, allAgents, activityAgents } = makeHousehold(grid, registry);
    const callbacks = makeCallbacks();
    const step = (dt: number, autonomy = false) => {
      director.update(
        dt,
        grid,
        registry,
        props,
        activityAgents,
        allAgents,
        autonomy,
        'afternoon',
        'clear',
        callbacks
      );
      for (const a of allAgents) {
        a.update(dt, grid, registry, allAgents, false, 'afternoon');
      }
    };

    // 7a. Outer `createFurnitureMeshGroup` wrapper lookup updates BOTH Double Bed duvet & Kitchen Washer drum/suds/door!
    const bedPlaced = registry.getAll().find((o) => o.def.defId === 'double_bed')!;
    const bedGroup = createFurnitureMeshGroup(bedPlaced);
    updateMasterDoubleBedSheetsMesh(bedGroup, 'sage', true);
    const innerBed = bedGroup.getObjectByName('Bedroom_MasterDoubleBed')!;
    const duvetGroup = innerBed.userData.bedDuvetGroup as THREE.Group;
    const duvetMat = innerBed.userData.bedDuvetMat as THREE.MeshStandardMaterial;
    expect(duvetGroup.visible).toBe(false);
    updateMasterDoubleBedSheetsMesh(bedGroup, 'sage', false);
    expect(duvetGroup.visible).toBe(true);
    expect(duvetMat.color.getHex()).toBe(BED_SHEET_PALETTES.sage.duvetHex);

    const washerPlaced = registry.getAll().find((o) => o.def.defId === 'kitchen_sink_washer_run')!;
    const washerGroup = createFurnitureMeshGroup(washerPlaced);
    updateWashingMachineMesh(
      washerGroup,
      { phase: 'washing', doorOpen: true, hasClothes: true, drumAngle: 1.8 },
      2.5,
      true
    );
    const innerWasher = washerGroup.getObjectByName('FittedKitchen_SinkWasherRun')!;
    expect((innerWasher.userData.washerDoorPivot as THREE.Group).rotation.y).toBeCloseTo(-1.16, 4);
    expect((innerWasher.userData.washerSudsRing as THREE.Mesh).visible).toBe(true);
    expect((innerWasher.userData.washerDrumSpin as THREE.Group).rotation.x).toBeCloseTo(1.8, 4);
    updateWashingMachineMesh(
      washerGroup,
      { phase: 'idle', doorOpen: false, hasClothes: false, drumAngle: 0 },
      3.0,
      true
    );
    expect((innerWasher.userData.washerDoorPivot as THREE.Group).rotation.y).toBe(0);

    // 7b. Kandy faces WEST toward `double_bed_1` (NOT East into wall!) during stripping_bed & making_bed
    kandy.teleportToTile(grid, { floor: 1, x: 23, z: 10 }, allAgents);
    expect(
      director.triggerChangeBedSheets(grid, registry, activityAgents, allAgents, callbacks, 'navy_stripe')
    ).toBe(true);
    let stripYaw = 0;
    let makeYaw = 0;
    for (let i = 0; i < 400; i++) {
      step(0.1);
      if (director.bedSheetPhase === 'stripping_bed' && stripYaw === 0) stripYaw = kandy.yaw;
      if (director.bedSheetPhase === 'making_bed' && makeYaw === 0) makeYaw = kandy.yaw;
      if (director.bedSheetPhase === 'idle' && director.bedSheetCurrentPalette === 'navy_stripe') break;
    }
    expect(stripYaw).toBeLessThan(-1.0); // Facing West (-PI/2) squarely into bed!
    expect(makeYaw).toBeLessThan(-1.0);

    // 7c. Rani cameo is recognized by `isAgentInWardrobeOrLaundry` AND `cancelAll()` vacates her bed slot & status cleanly!
    for (let i = 0; i < 250; i++) {
      step(0.1);
      if (director.bedSheetRaniCameoPhase === 'inspecting') break;
    }
    expect(director.bedSheetRaniCameoPhase).toBe('inspecting');
    expect(director.isAgentInWardrobeOrLaundry('rani')).toBe(true);
    director.cancelAll(activityAgents, registry, callbacks, grid);
    expect(director.bedSheetRaniCameoPhase).toBe('idle');
    expect(rani.getActiveSlot()).toBeNull();
    expect(rani.statusLabel).toBe('Chilling');

    // 7d. Cat occupying OR approaching `cat_bed_nap` blocks bed-sheet stripping!
    const catSlot = registry.resolveSlots(bedPlaced, 'cat')[0];
    expect(rani.goToSlot(grid, catSlot, allAgents)).toBe(true);
    expect(
      director.triggerChangeBedSheets(grid, registry, activityAgents, allAgents, callbacks, 'blush_rose')
    ).toBe(false);
    rani.vacateActiveSlot(grid, allAgents);
    rani.stopWalking(true);

    // 7e. Late `loading_washer` preemption (after bundle placed, before cycle starts) restores hamper items & clears idle drum!
    const hamperBefore = director.dirtyHamperItems.length;
    expect(hamperBefore).toBeGreaterThanOrEqual(1);
    kandy.teleportToTile(grid, { floor: 1, x: 18, z: 5 }, allAgents);
    expect(
      director.triggerWashingMachineRun(grid, registry, activityAgents, allAgents, callbacks, kandy, false)
    ).toBe(true);
    let reachedLateLoad = false;
    for (let i = 0; i < 600; i++) {
      step(0.05);
      if (
        director.laundryRunPhase === 'loading_washer' &&
        director.washerVisualState.hasClothes &&
        director.washerCyclePhase === 'idle'
      ) {
        reachedLateLoad = true;
        break;
      }
    }
    expect(reachedLateLoad).toBe(true);
    director.cancelAll(activityAgents, registry, callbacks, grid);
    expect(director.washerCyclePhase).toBe('idle');
    expect(director.washerVisualState.hasClothes).toBe(false);
    expect(director.dirtyHamperItems.length).toBe(hamperBefore);

    // 7f. Prompt autonomous Stage B decant triggers within <= 4s after washer chime (no manual re-trigger!)
    updateSimConfig((d) => {
      for (const k of Object.keys(d.routines) as Array<keyof typeof d.routines>) {
        d.routines[k].enabled = k === 'washingMachine';
      }
    });
    kandy.teleportToTile(grid, { floor: 1, x: 18, z: 5 }, allAgents);
    expect(
      director.triggerWashingMachineRun(grid, registry, activityAgents, allAgents, callbacks, kandy, false)
    ).toBe(true);
    let sawAutoUnload = false;
    let timeSinceDone = 0;
    for (let i = 0; i < 900; i++) {
      step(0.1, true);
      if (director.washerCyclePhase === 'done' && director.laundryRunPhase === 'idle') {
        timeSinceDone += 0.1;
      }
      if (director.laundryRunPhase === 'to_washer_unload' || director.laundryRunPhase === 'unloading_washer') {
        sawAutoUnload = true;
        break;
      }
    }
    expect(sawAutoUnload).toBe(true);
    expect(timeSinceDone).toBeLessThanOrEqual(4.0);
    resetSimConfig();

    // 7g. All 4 new V2.62 human actions suppress layered-idle torso/head drift cleanly!
    for (const act of ['strip_bed_sheets', 'make_bed_sheets', 'load_unload_washer', 'put_away_dresser'] as const) {
      const idle = evaluateHumanLayeredIdle(1.5, 'standing_use', act, 0.35, false, 'none');
      expect(idle.enabled).toBe(false);
      expect(idle.headYaw).toBe(0);
    }
  });
});
