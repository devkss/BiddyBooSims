import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ObjectMenuRegistry,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import { getCastDescriptor } from '../src/config/castRegistry';
import { FLOOR_HEIGHT } from '../src/config/houseLayout';
import { resetSimConfig, updateSimConfig } from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import {
  ALL_CARRIED_PROPS,
  ALL_KANDY_ACTIONS,
  CharacterRig,
} from '../src/render/CharacterRig';
import { buildToothbrushMesh } from '../src/render/models/bathroomSuite';
import {
  HUMAN_ACTION_POSES,
  applyHumanActionPose,
  type HumanPoseContext,
} from '../src/render/poses';
import { evaluateHumanLayeredIdle } from '../src/render/poses/layeredIdle';
import { DollhouseVfxController } from '../src/render/vfx/DollhouseVfxController';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { computeBathtubShowerPose } from '../src/sim/activities/BathroomHygieneModule';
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
  tapHistory?: boolean[];
  showerHistory?: boolean[];
  puffs?: number[];
  basketFills?: number[];
}): ActivityCallbacks {
  return {
    showBubble: (id, _label, _color, text) => opts?.bubbles?.push({ id, text }),
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    playSound: (s) => opts?.sounds?.push(s),
    setBathroomTapVFX: (active) => opts?.tapHistory?.push(active),
    setShowerVFX: (active) => opts?.showerHistory?.push(active),
    triggerOutfitChangePuff: (_pos, floor) => opts?.puffs?.push(floor),
    setWashingBasketFill: (count) => opts?.basketFills?.push(count),
  };
}

function makeHousehold(grid: NavGrid) {
  const kandy = new CharacterAgent(getCastDescriptor('kandy'));
  const rani = new CharacterAgent(getCastDescriptor('rani'));
  const raja = new CharacterAgent(getCastDescriptor('raja'));
  const billie = new CharacterAgent(getCastDescriptor('billie'));
  const milo = new CharacterAgent(getCastDescriptor('milo'));
  const ginger = new CharacterAgent(getCastDescriptor('ginger'));
  const allAgents = [kandy, rani, raja, billie, milo];
  kandy.teleportToTile(grid, { floor: 1, x: 3, z: 5 }, allAgents);
  rani.teleportToTile(grid, { floor: 1, x: 18, z: 5 }, allAgents);
  raja.teleportToTile(grid, { floor: 1, x: 11, z: 4 }, allAgents);
  billie.teleportToTile(grid, { floor: 0, x: 14, z: 5 }, allAgents);
  milo.teleportToTile(grid, { floor: 0, x: 16, z: 6 }, allAgents);
  ginger.isOutdoors = true;
  ginger.inScriptOverride = true;
  return {
    kandy,
    rani,
    raja,
    billie,
    milo,
    ginger,
    allAgents,
    activityAgents: { kandy, rani, raja, billie, milo, ginger },
  };
}

function countPointLights(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((o) => {
    if (o instanceof THREE.PointLight) count++;
  });
  return count;
}

describe('V2.63 Milestone 5 — Upstairs Bathroom Hygiene (Wash Face, Brush Teeth & Over-Bath Shower)', () => {
  beforeEach(() => {
    resetSimConfig();
    setSimRng(createSeededRng(20260263));
  });

  it('1. builds sculpted Toothbrush & Over-Bath Shower VFX cleanly with strict 4-PointLight budget (0 added)', () => {
    const brush = buildToothbrushMesh();
    expect(brush.name).toBe('Prop_Toothbrush');
    expect(brush.children.length).toBeGreaterThanOrEqual(4);
    expect(countPointLights(brush)).toBe(0);

    const scene = new THREE.Scene();
    const lightA = new THREE.PointLight(0xffffff, 0);
    const lightB = new THREE.PointLight(0xffffff, 0);
    scene.add(lightA, lightB);
    const vfx = new DollhouseVfxController(scene, lightA, lightB);
    expect(countPointLights(scene)).toBe(2);
    const showerGroup = scene.getObjectByName('Bathroom_OverBathShowerVFX')!;
    expect(showerGroup).toBeDefined();
    expect(showerGroup.visible).toBe(false);

    vfx.setFloorMode('upstairs');
    vfx.setShowerVFX(true, { x: 4.0, y: FLOOR_HEIGHT, z: 0.5 }, 0);
    expect(showerGroup.visible).toBe(true);
    vfx.update(0.15);
    expect(countPointLights(scene)).toBe(2);

    // Switching to Downstairs hides upstairs shower VFX automatically
    vfx.setFloorMode('downstairs');
    expect(showerGroup.visible).toBe(false);
    vfx.setFloorMode('both');
    expect(showerGroup.visible).toBe(true);
    vfx.setShowerVFX(false);
    expect(showerGroup.visible).toBe(false);
  });

  it('2. registers wash_face, brush_teeth, take_shower & toothbrush across poses, layeredIdle & Classic rig (0 fallback mug)', async () => {
    for (const act of ['wash_face', 'brush_teeth', 'take_shower'] as const) {
      expect(ALL_KANDY_ACTIONS).toContain(act);
      expect(typeof HUMAN_ACTION_POSES[act]).toBe('function');
      const idle = evaluateHumanLayeredIdle(2.0, 'standing_use', act, 0.35, false, 'none');
      expect(idle.enabled).toBe(false);
      expect(idle.headYaw).toBe(0);

      let posed = 0;
      const stubCtx: HumanPoseContext = {
        action: act,
        t: 1.4,
        elapsed: 5.0,
        state: 'standing_use',
        targetClip: 'idle',
        carriedItem: act === 'brush_teeth' ? 'toothbrush' : 'none',
        lunchSipBeat: false,
        restHipsCharPos: new THREE.Vector3(0, 1.0, 0),
        setBoneCharPose: () => {
          posed++;
        },
        addBoneCharDelta: () => {
          posed++;
        },
        setHipsCharPosition: () => {},
        straightenLeftWrist: () => {},
        straightenRightWrist: () => {},
      };
      expect(applyHumanActionPose(act, stubCtx)).toBe(true);
      expect(posed).toBeGreaterThanOrEqual(4);
    }

    expect(ALL_CARRIED_PROPS).toContain('toothbrush');
    const rig = new CharacterRig('kandy');
    rig.setGlbPilotEnabled(false);
    await rig.ensureClassicRigLoaded();
    rig.setCarriedItem('toothbrush');
    rig.setKandyAction('brush_teeth');
    rig.syncAndUpdate(0.1, { x: 0, y: 0, z: 0 }, 0, 'standing_use', 0, false, 0, -1, -1, true);
    expect(rig.root.getObjectByName('ClassicKandy_Toothbrush')?.visible).toBe(true);
    expect(rig.root.getObjectByName('Prop_CoffeeMug')?.visible ?? false).toBe(false);
    rig.dispose();
  });

  it('3. executes full Wash Face & Brush Teeth routine, cleans up tap/toothbrush on preemption, and yields to Rani Magic Mirror', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    const director = new HouseholdActivityDirector();
    const { kandy, rani, allAgents, activityAgents } = makeHousehold(grid);
    const sounds: string[] = [];
    const tapHistory: boolean[] = [];
    const cb = makeCallbacks({ sounds, tapHistory });

    // Full 'both' sequence: wash_face -> brush_teeth -> clean exit
    expect(
      director.triggerBathroomSinkHygiene('both', grid, registry, activityAgents, allAgents, cb, kandy)
    ).toBe(true);
    let sawWashFace = false;
    let sawBrushTeeth = false;
    let sawToothbrush = false;
    for (let i = 0; i < 300; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
      if (director.sinkHygienePhase === 'washing_face' && kandy.kandyAction === 'wash_face') {
        sawWashFace = true;
      }
      if (director.sinkHygienePhase === 'brushing_teeth' && kandy.kandyAction === 'brush_teeth') {
        sawBrushTeeth = true;
        if (kandy.carriedItem === 'toothbrush') sawToothbrush = true;
      }
      if (sawBrushTeeth && director.sinkHygienePhase === 'idle') break;
    }
    expect(sawWashFace).toBe(true);
    expect(sawBrushTeeth).toBe(true);
    expect(sawToothbrush).toBe(true);
    expect(director.sinkHygienePhase).toBe('idle');
    expect(kandy.carriedItem).toBe('none');
    expect(tapHistory[tapHistory.length - 1]).toBe(false);
    expect(sounds).toContain('face_splash');
    expect(sounds).toContain('brush_teeth');

    // Mid-brush preemption clears toothbrush and turns tap OFF cleanly
    expect(
      director.triggerBathroomSinkHygiene('brush_teeth', grid, registry, activityAgents, allAgents, cb, kandy)
    ).toBe(true);
    for (let i = 0; i < 120 && director.sinkHygienePhase !== 'brushing_teeth'; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
    }
    expect(director.sinkHygienePhase).toBe('brushing_teeth');
    expect(kandy.carriedItem).toBe('toothbrush');
    director.cancelInterruptibleRoutinesForAgent('kandy', activityAgents, registry, cb, grid);
    expect(director.sinkHygienePhase).toBe('idle');
    expect(kandy.carriedItem).toBe('none');
    expect(tapHistory[tapHistory.length - 1]).toBe(false);

    // Rani Magic Mirror contention blocks simultaneous Sink Hygiene!
    rani.teleportToTile(grid, { floor: 1, x: 3, z: 5 }, allAgents);
    expect(
      director.triggerRaniMagicMirror(grid, registry, activityAgents, allAgents, cb, true)
    ).toBe(true);
    expect(
      director.triggerBathroomSinkHygiene('wash_face', grid, registry, activityAgents, allAgents, cb, kandy)
    ).toBe(false);
  });

  it('4. executes full Over-Bath Hot Shower (tub stand y+0.22m, 36-tile pixel blur, spray VFX, shower singing, fresh outfit & hamper toss) + Build Mode rotations', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    const director = new HouseholdActivityDirector();
    const { kandy, allAgents, activityAgents } = makeHousehold(grid);
    const sounds: string[] = [];
    const bubbles: Array<{ id: string; text: string }> = [];
    const showerHistory: boolean[] = [];
    const puffs: number[] = [];
    const cb = makeCallbacks({ sounds, bubbles, showerHistory, puffs });

    // Verify dynamic bathtub rotation math (`0°` vs `90°`)
    const tub = registry.getAll().find((o) => o.def.defId === 'bathtub')!;
    const pose0 = computeBathtubShowerPose(tub, registry);
    expect(pose0.y).toBeCloseTo(FLOOR_HEIGHT + 0.22, 3);
    expect(pose0.yaw).toBeCloseTo(Math.PI / 2, 3);
    const pose90 = computeBathtubShowerPose({ ...tub, rotation: 90 }, registry);
    expect(pose90.yaw).toBeCloseTo(0, 3);
    expect(pose90.z).toBeGreaterThan(pose0.z);

    kandy.outfit = 'gym_shorts';
    expect(
      director.triggerShowerRoutine(grid, registry, activityAgents, allAgents, cb, {
        actor: kandy,
        postGym: true,
      })
    ).toBe(true);

    let sawShowerBareBlur = false;
    let sawElevatedInTub = false;
    let sawShowerAction = false;
    let sawPrivacyLock = false;
    let sawHamperToss = false;
    for (let i = 0; i < 650; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
      if (director.showerPhase === 'showering') {
        if ((kandy.outfit as string) === 'shower_bare' && kandy.privacyBlur) sawShowerBareBlur = true;
        if (kandy.position.y >= FLOOR_HEIGHT + 0.2) sawElevatedInTub = true;
        if (kandy.kandyAction === 'take_shower') sawShowerAction = true;
        if (director.isAgentInShowerPrivacy('kandy')) sawPrivacyLock = true;
      }
      if (director.showerPhase === 'tossing_hamper') sawHamperToss = true;
      if (sawHamperToss && director.showerPhase === 'idle') break;
    }

    expect(sawShowerBareBlur).toBe(true);
    expect(sawElevatedInTub).toBe(true);
    expect(sawShowerAction).toBe(true);
    expect(sawPrivacyLock).toBe(true);
    expect(sawHamperToss).toBe(true);
    expect(director.showerPhase).toBe('idle');
    expect(kandy.privacyBlur).toBe(false);
    expect(String(kandy.outfit)).not.toBe('shower_bare');
    expect(kandy.position.y).toBeCloseTo(FLOOR_HEIGHT, 2);
    expect(showerHistory).toContain(true);
    expect(showerHistory[showerHistory.length - 1]).toBe(false);
    expect(puffs.length).toBeGreaterThanOrEqual(2);
    expect(sounds).toContain('shower_spray');
    expect(director.dirtyHamperItems).toContain('gym_shorts');
  });

  it('5. enforces Shower Privacy against Rani Door & Toilet AND restores normal clothes, blur=false & floor Y on Build Mode cancelAll()', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    const director = new HouseholdActivityDirector();
    const { kandy, allAgents, activityAgents } = makeHousehold(grid);
    const showerHistory: boolean[] = [];
    const cb = makeCallbacks({ showerHistory });

    kandy.outfit = 'man_utd_matchday';
    expect(
      director.triggerShowerRoutine(grid, registry, activityAgents, allAgents, cb, { actor: kandy })
    ).toBe(true);
    for (let i = 0; i < 160 && director.showerPhase !== 'showering'; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
    }
    expect(director.showerPhase).toBe('showering');
    expect(kandy.outfit).toBe('shower_bare');
    expect(kandy.privacyBlur).toBe(true);
    expect(director.isAgentInShowerPrivacy('kandy')).toBe(true);
    expect(director.getUninterruptibleRoutineReason('kandy')).toContain('shower');

    // Toilet & cancelInterruptibleRoutinesForAgent NEVER barge in mid-shower!
    expect(
      director.triggerKandyToilet(grid, registry, activityAgents, allAgents, cb, 'pee')
    ).toBe(false);
    director.cancelInterruptibleRoutinesForAgent('kandy', activityAgents, registry, cb, grid);
    expect(director.showerPhase).toBe('showering');

    // Hard cancelAll() (Build Mode / Reset Layout) MUST safely restore outfit, clear blur, turn off VFX & step onto bathmat!
    director.cancelAll(activityAgents, registry, cb, grid);
    expect(director.showerPhase).toBe('idle');
    expect(kandy.privacyBlur).toBe(false);
    expect(kandy.outfit).toBe('man_utd_matchday');
    expect(kandy.position.y).toBeCloseTo(FLOOR_HEIGHT, 2);
    expect(showerHistory[showerHistory.length - 1]).toBe(false);
    expect(director.leases.hasLease(kandy)).toBe(false);
  });

  it('6. registers bathroom_sink (preserving Rani Magic Mirror!) & bathtub menus, DVR Replay shower fields & V2.63 version', () => {
    const grid = new NavGrid();
    const worldRegistry = new WorldRegistry(grid, true);
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);

    const kandy = new CharacterAgent(getCastDescriptor('kandy'));
    const rani = new CharacterAgent(getCastDescriptor('rani'));
    const sink = worldRegistry.getAll().find((o) => o.def.defId === 'bathroom_sink')!;
    const tub = worldRegistry.getAll().find((o) => o.def.defId === 'bathtub')!;

    let shownActions: ObjectMenuAction[] = [];
    const fakeHud = {
      showActionMenu: (_x: number, _y: number, _t: string, actions: ObjectMenuAction[]) => {
        shownActions = actions;
      },
      showToast: () => {},
    } as unknown as Parameters<ObjectMenuRegistry['tryOpen']>[0]['hud'];

    const sinkModes: string[] = [];
    let showerClicks = 0;

    // Queen Rani clicking bathroom_sink returns FALSE so her Magic Mirror handler takes over!
    expect(
      menuRegistry.tryOpen({
        event: { clientX: 100, clientY: 100 } as MouseEvent,
        clickedObj: sink,
        activeAgent: rani,
        worldRegistry,
        hud: fakeHud,
        queueDirectSlotAction: () => {},
        triggerBathroomSinkHygiene: (_a, m) => sinkModes.push(m),
      })
    ).toBe(false);

    // Kandy (human) clicking bathroom_sink sees Wash Face & Brush Teeth options!
    expect(
      menuRegistry.tryOpen({
        event: { clientX: 100, clientY: 100 } as MouseEvent,
        clickedObj: sink,
        activeAgent: kandy,
        worldRegistry,
        hud: fakeHud,
        queueDirectSlotAction: () => {},
        triggerBathroomSinkHygiene: (_a, m) => sinkModes.push(m),
      })
    ).toBe(true);
    expect(shownActions.length).toBeGreaterThanOrEqual(3);
    shownActions[0].onClick();
    expect(sinkModes).toEqual(['both']);

    // Kandy (human) clicking bathtub sees Take a Hot Shower!
    expect(
      menuRegistry.tryOpen({
        event: { clientX: 100, clientY: 100 } as MouseEvent,
        clickedObj: tub,
        activeAgent: kandy,
        worldRegistry,
        hud: fakeHud,
        queueDirectSlotAction: () => {},
        triggerShowerRoutine: () => {
          showerClicks++;
        },
      })
    ).toBe(true);
    shownActions[0].onClick();
    expect(showerClicks).toBe(1);

    // 60s DVR Replay preserves showerVfxActive / showerVfxPos / showerVfxRot
    const recorder = new ReplayRecorder();
    const makeVfx = (active: boolean): ReplayVfxSnapshot => ({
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
      showerVfxActive: active,
      showerVfxPos: active ? { x: 4.0, y: FLOOR_HEIGHT, z: 0.5 } : undefined,
      showerVfxRot: active ? 0 : undefined,
    });
    const makeFrame = (t: number, vfx: ReplayVfxSnapshot): ReplayFrame => ({
      timeSec: t,
      agents: {},
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx,
    });
    recorder.record(0, (t) => makeFrame(t, makeVfx(false)));
    recorder.record(0.25, (t) => makeFrame(t, makeVfx(true)));
    expect(recorder.sampleAt(0.02)!.vfx.showerVfxActive).toBe(false);
    expect(recorder.sampleAt(0.24)!.vfx.showerVfxActive).toBe(true);
    expect(recorder.sampleAt(0.24)!.vfx.showerVfxPos?.y).toBeCloseTo(FLOOR_HEIGHT, 2);
    expect(APP_VERSION).toMatch(/^V2\.\d+/);
  });

  it('7. Regressions (C1, C2, I2, I4, I5): Rani Door flush w/ Autonomy OFF, zero cross-floor teleport, slow-tempo shower timeout, Raja TP guard & idle toilet teardown tap safety', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    const director = new HouseholdActivityDirector();
    const { kandy, rani, raja, allAgents, activityAgents } = makeHousehold(grid);
    const tapHistory: boolean[] = [];
    const showerHistory: boolean[] = [];
    const cb = makeCallbacks({ tapHistory, showerHistory });

    // 7a. C2: Blocked walk downstairs NEVER teleports Kandy into the upstairs bathtub!
    kandy.teleportToTile(grid, { floor: 0, x: 16, z: 5 }, allAgents);
    expect(
      director.triggerShowerRoutine(grid, registry, activityAgents, allAgents, cb, { actor: kandy })
    ).toBe(true);
    expect(director.showerPhase).toBe('to_tub');
    // Simulate path failure downstairs (`path = []`) 3 times -> retries then cleanly aborts WITHOUT teleporting!
    for (let attempt = 0; attempt < 3; attempt++) {
      kandy.stopWalking(true);
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
    }
    expect(director.showerPhase).toBe('idle');
    expect(kandy.floor).toBe(0);
    expect(kandy.position.y).toBeCloseTo(0, 2);
    expect(kandy.privacyBlur).toBe(false);

    // 7b. C1 + I4: While Kandy is privately showering, outgoing Rani Door queues in `pendingRaniDoorOut`,
    // Raja TP prank is blocked, and once Kandy exits the tub with Autonomy OFF, Kandy immediately answers Rani's door!
    kandy.teleportToTile(grid, { floor: 1, x: 4, z: 5 }, allAgents);
    rani.teleportToTile(grid, { floor: 0, x: 20, z: 4 }, allAgents);
    raja.teleportToTile(grid, { floor: 1, x: 12, z: 4 }, allAgents);
    expect(
      director.triggerShowerRoutine(grid, registry, activityAgents, allAgents, cb, { actor: kandy })
    ).toBe(true);
    for (let i = 0; i < 160 && director.showerPhase !== 'showering'; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
    }
    expect(director.showerPhase).toBe('showering');
    expect(director.triggerRajaToiletPaper(grid, registry, activityAgents, allAgents, cb, true)).toBe(false);
    expect(director.triggerRaniDoorService(grid, activityAgents, allAgents, cb, 'front')).toBe(false);

    // Step with Autonomy OFF until shower exits -> queued Rani Door Service auto-fires!
    let raniDoorStartedAfterShower = false;
    for (let i = 0; i < 300; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
      if (director.isDoorServiceActive) {
        raniDoorStartedAfterShower = true;
        break;
      }
    }
    expect(raniDoorStartedAfterShower).toBe(true);
    director.cancelAll(activityAgents, registry, cb, grid);

    // 7c. I2: Slow actionTempo (0.5x) + long showerSec (20s -> 40s real) completes without premature 36s hard timeout!
    updateSimConfig((d) => {
      d.global.actionTempo = 0.5;
      d.durations.showerSec = 20.0;
    });
    kandy.teleportToTile(grid, { floor: 1, x: 4, z: 5 }, allAgents);
    expect(
      director.triggerShowerRoutine(grid, registry, activityAgents, allAgents, cb, { actor: kandy })
    ).toBe(true);
    let reachedExitingTubAfterLongShower = false;
    for (let i = 0; i < 700; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'morning', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'morning');
      if (director.showerPhase === 'exiting_tub') {
        reachedExitingTubAfterLongShower = true;
        break;
      }
    }
    expect(reachedExitingTubAfterLongShower).toBe(true);
    resetSimConfig();
    director.cancelAll(activityAgents, registry, cb, grid);

    // 7d. I5: Idle Kandy toilet teardown during tidyForSetScene NEVER shuts off active bathroom tap owned by another human!
    const visitor = new CharacterAgent(getCastDescriptor('max'));
    visitor.teleportToTile(grid, { floor: 1, x: 2, z: 4 }, [...allAgents, visitor]);
    const extendedAgents = [...allAgents, visitor];
    expect(
      director.triggerBathroomSinkHygiene('wash_face', grid, registry, activityAgents, extendedAgents, cb, visitor)
    ).toBe(true);
    for (let i = 0; i < 120 && director.sinkHygienePhase !== 'washing_face'; i++) {
      director.update(0.1, grid, registry, props, activityAgents, extendedAgents, false, 'morning', 'clear', cb);
      for (const a of extendedAgents) a.update(0.1, grid, registry, extendedAgents, false, 'morning');
    }
    expect(director.sinkHygienePhase).toBe('washing_face');
    expect(tapHistory[tapHistory.length - 1]).toBe(true);
    const tapCallsBefore = tapHistory.length;
    director.tidyForSetScene(['kandy'], activityAgents, registry, cb, grid, props);
    expect(tapHistory.length).toBe(tapCallsBefore); // Tap stayed ON for visitor!
  });
});
