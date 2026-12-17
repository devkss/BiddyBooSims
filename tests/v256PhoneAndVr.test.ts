import fs from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCharacterPillActions } from '../src/app/CharacterPillActions';
import { HARNESS_SCENARIOS } from '../src/app/TestHarnessRunner';
import { getCastDescriptor } from '../src/config/castRegistry';
import {
  getSimConfig,
  resetSimConfig,
  sanitizeSimConfig,
  updateSimConfig,
} from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import { MASTER_MATRIX_ROWS } from '../src/data/priorityRulesData';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  HumanoidGlbAdapter,
  findStandardHumanoidBones,
  sanitizeHumanoidSkeletonNames,
} from '../src/render/HumanoidGlbAdapter';
import { buildSmartphoneMesh } from '../src/render/models/gamingTechProps';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayVfxSnapshot } from '../src/sim/ReplayRecorder';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

type HumanoidUpdateState = Parameters<HumanoidGlbAdapter['update']>[0];

function countPointLights(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof THREE.PointLight) n++;
  });
  return n;
}

function createTestGlbKandy(): HumanoidGlbAdapter {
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

function baseHumanoidParams(overrides: Partial<HumanoidUpdateState> = {}): HumanoidUpdateState {
  return {
    dt: 0.05,
    elapsed: 1.0,
    state: 'idle',
    clip: 'idle',
    speed: 0,
    playBoost: false,
    stepOverProgress: -1,
    carriedItem: 'none',
    kandyAction: 'none',
    kandyActionElapsed: 0,
    isSmoking: false,
    smokePhase: 0,
    smokeLiftAmt: 0,
    smokeInhaling: false,
    isThorCostume: false,
    mjolnirMode: 'none',
    mjolnirRaiseBlend: 0,
    scenePose: 'none',
    isStartled: false,
    isInAwe: false,
    trousersDown: false,
    instantSnap: true,
    ...overrides,
  };
}

function makeAgent(
  id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo',
  startTile: { floor: 0 | 1; x: number; z: number }
): CharacterAgent {
  const d = getCastDescriptor(id);
  return new CharacterAgent({
    id: d.id,
    displayName: d.displayName,
    species: d.species,
    startTile,
    maxSpeed: d.maxSpeed,
    radius: d.radius,
    energyLevel: d.energyLevel,
  });
}

function createV256Harness() {
  setSimRng(createSeededRng(256001));
  resetSimConfig();
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  props.update(0, world);

  const kandy = makeAgent('kandy', { floor: 0, x: 16, z: 6 });
  const rani = makeAgent('rani', { floor: 0, x: 14, z: 4 });
  const raja = makeAgent('raja', { floor: 0, x: 17, z: 4 });
  const billie = makeAgent('billie', { floor: 0, x: 13, z: 7 });
  const milo = makeAgent('milo', { floor: 0, x: 15, z: 3 });
  const agents: ActivityAgents = { kandy, rani, raja, billie, milo };
  const allAgents = [kandy, rani, raja, billie, milo];

  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: string[] = [];
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    playSound: (id) => {
      sounds.push(id);
    },
  };

  const director = new HouseholdActivityDirector();
  director.syncHomePositions(world);

  return { grid, world, props, agents, allAgents, bubbles, sounds, callbacks, director };
}

describe('V2.56 (Milestone 2) — Kandy Mobile Phone Doom-Scrolling & Meta Quest VR Gameplay', () => {
  afterEach(() => {
    setSimRng(null);
    resetSimConfig();
  });

  it('Task 1: builds smartphone prop (0 PointLights), registers SimConfig keys, and verifies dual-rig Phone & VR poses/visibility', () => {
    const phone = buildSmartphoneMesh();
    expect(phone.getObjectByName('Smartphone_Screen')).toBeTruthy();
    expect(countPointLights(phone)).toBe(0);

    const cfg = getSimConfig();
    expect(cfg.routines.phoneDoomScroll.enabled).toBe(true);
    expect(cfg.routines.vrGameplay.enabled).toBe(true);
    expect(cfg.durations.phoneScrollSec).toBeGreaterThanOrEqual(8);
    expect(cfg.durations.vrPlaySec).toBeGreaterThanOrEqual(10);

    const sanitized = sanitizeSimConfig({
      ...cfg,
      durations: { ...cfg.durations, phoneScrollSec: 999, vrPlaySec: 1 },
    });
    expect(sanitized.durations.phoneScrollSec).toBeLessThanOrEqual(40);
    expect(sanitized.durations.vrPlaySec).toBeGreaterThanOrEqual(6);

    // 1. 3D GLB Kandy: Phone pull-out timing, screen facing eyes during scroll, put-away hiding!
    const glb = createTestGlbKandy();
    glb.update(baseHumanoidParams({ state: 'sitting', clip: 'sit', carriedItem: 'smartphone', kandyAction: 'phone_pull_out', kandyActionElapsed: 0.15 }));
    expect(glb.root.getObjectByName('GlbKandy_HeldSmartphone')?.visible).toBe(false);

    glb.update(baseHumanoidParams({ state: 'sitting', clip: 'sit', carriedItem: 'smartphone', kandyAction: 'phone_doom_scroll', kandyActionElapsed: 1.5 }));
    glb.root.updateMatrixWorld(true);
    const glbPhone = glb.root.getObjectByName('GlbKandy_HeldSmartphone')!;
    const glbScreen = glbPhone.getObjectByName('Smartphone_Screen')!;
    const glbMouth = glb.root.getObjectByName('GlbKandy_MouthSocket')!;
    expect(glbPhone.visible).toBe(true);
    const screenPos = glbScreen.getWorldPosition(new THREE.Vector3());
    const facePos = glbMouth.getWorldPosition(new THREE.Vector3());
    const toFace = facePos.clone().sub(screenPos).normalize();
    const screenNormal = new THREE.Vector3(0, 0, 1).transformDirection(glbScreen.matrixWorld).normalize();
    expect(screenNormal.dot(toFace)).toBeGreaterThan(0.5);

    glb.update(baseHumanoidParams({ state: 'sitting', clip: 'sit', carriedItem: 'smartphone', kandyAction: 'phone_put_away', kandyActionElapsed: 0.72 }));
    expect(glbPhone.visible).toBe(false);

    // 2. 3D GLB Kandy: VR put-on transitions headset onto head & hides glasses; vr_play shows headset + both controllers; take-off removes it!
    glb.update(baseHumanoidParams({ carriedItem: 'vr_gear', kandyAction: 'vr_put_on', kandyActionElapsed: 0.4 }));
    expect(glb.root.getObjectByName('GlbKandy_WornVrHeadset')?.visible).toBe(false);
    expect(glb.root.getObjectByName('GlbKandy_HeldLeftVrHeadset')?.visible).toBe(true);

    glb.update(baseHumanoidParams({ carriedItem: 'vr_controllers', kandyAction: 'vr_play', kandyActionElapsed: 9.5 }));
    glb.root.updateMatrixWorld(true);
    expect(glb.root.getObjectByName('GlbKandy_WornVrHeadset')?.visible).toBe(true);
    expect(glb.root.getObjectByName('GlbKandy_Glasses')?.visible).toBe(false);
    expect(glb.root.getObjectByName('GlbKandy_LeftVrController')?.visible).toBe(true);
    expect(glb.root.getObjectByName('GlbKandy_RightVrController')?.visible).toBe(true);

    glb.update(baseHumanoidParams({ carriedItem: 'vr_gear', kandyAction: 'vr_take_off', kandyActionElapsed: 1.5 }));
    expect(glb.root.getObjectByName('GlbKandy_WornVrHeadset')?.visible).toBe(false);
    expect(glb.root.getObjectByName('GlbKandy_HeldLeftVrHeadset')?.visible).toBe(true);

    // 3. Classic Kandy dual-rig parity & ZERO phantom carrySocket meshes!
    const classic = new CharacterRig('kandy');
    classic.setGlbPilotEnabled(false);
    for (const item of ['smartphone', 'vr_gear', 'vr_controllers'] as const) {
      classic.setCarriedItem(item);
      expect(classic.carrySocket.children.length).toBe(0);
    }
    classic.setCarriedItem('smartphone');
    classic.setKandyAction('phone_doom_scroll');
    classic.syncAndUpdate(0.05, { x: 0, y: 0.45, z: 0 }, 0, 'sitting', 0);
    expect(classic.root.getObjectByName('ClassicKandy_HeldSmartphone')?.visible).toBe(true);

    classic.setCarriedItem('vr_controllers');
    classic.setKandyAction('vr_play');
    classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'idle', 0);
    expect(classic.root.getObjectByName('ClassicKandy_WornVrHeadset')?.visible).toBe(true);
    expect(classic.root.getObjectByName('ClassicKandy_LeftVrController')?.visible).toBe(true);
    expect(classic.root.getObjectByName('ClassicKandy_RightVrController')?.visible).toBe(true);
  });

  it('Task 2: executes Seated & Strolling Mobile Phone Doom-Scrolling (AI news / Man Utd / England cricket / tech) with clean interruption preemption', () => {
    // A. Seated Doom-Scroll on Navy Sofa
    const hSit = createV256Harness();
    const sofa = hSit.world.get('navy_sofa_1')!;
    const sitSlot = hSit.world.resolveSlots(sofa, 'human')[0]!;
    hSit.agents.kandy.position = { ...sitSlot.anchorPos };
    hSit.agents.kandy.state = 'sitting';
    (hSit.agents.kandy as unknown as { activeSlot: typeof sitSlot }).activeSlot = sitSlot;

    expect(
      hSit.director.triggerKandyPhoneScroll(hSit.grid, hSit.world, hSit.agents, hSit.allAgents, hSit.callbacks, 'sit')
    ).toBe(true);
    expect(hSit.director.isKandyPhoneScrolling).toBe(true);

    const actionsSeen = new Set<string>();
    for (let tick = 0; tick < 800; tick++) {
      hSit.director.update(0.05, hSit.grid, hSit.world, hSit.props, hSit.agents, hSit.allAgents, false, 'afternoon', 'clear', hSit.callbacks);
      for (const a of hSit.allAgents) a.update(0.05, hSit.grid, hSit.world, hSit.allAgents, false, 'afternoon');
      actionsSeen.add(hSit.agents.kandy.kandyAction);
      if (!hSit.director.isKandyPhoneScrolling) break;
    }
    expect(actionsSeen.has('phone_pull_out')).toBe(true);
    expect(actionsSeen.has('phone_doom_scroll')).toBe(true);
    expect(actionsSeen.has('phone_put_away')).toBe(true);
    expect(hSit.director.isKandyPhoneScrolling).toBe(false);
    expect(hSit.agents.kandy.carriedItem).toBe('none');
    expect(hSit.agents.kandy.kandyAction).toBe('none');
    expect(
      hSit.bubbles.some(
        (b) =>
          b.speakerId === 'kandy' &&
          /(ai|man utd|united|england|cricket|football|tech|gpu|printer)/i.test(b.text)
      )
    ).toBe(true);

    // B. Strolling Doom-Scroll walks across indoor tiles while scrolling & puts away cleanly!
    const hWalk = createV256Harness();
    const startX = hWalk.agents.kandy.position.x;
    const startZ = hWalk.agents.kandy.position.z;
    expect(
      hWalk.director.triggerKandyPhoneScroll(hWalk.grid, hWalk.world, hWalk.agents, hWalk.allAgents, hWalk.callbacks, 'stroll')
    ).toBe(true);
    let movedWhileScrolling = false;
    for (let tick = 0; tick < 900; tick++) {
      hWalk.director.update(0.05, hWalk.grid, hWalk.world, hWalk.props, hWalk.agents, hWalk.allAgents, false, 'afternoon', 'clear', hWalk.callbacks);
      for (const a of hWalk.allAgents) a.update(0.05, hWalk.grid, hWalk.world, hWalk.allAgents, false, 'afternoon');
      if (
        hWalk.agents.kandy.kandyAction === 'phone_doom_scroll' &&
        Math.hypot(hWalk.agents.kandy.position.x - startX, hWalk.agents.kandy.position.z - startZ) > 0.35
      ) {
        movedWhileScrolling = true;
      }
      if (!hWalk.director.isKandyPhoneScrolling) break;
    }
    expect(movedWhileScrolling).toBe(true);
    expect(hWalk.director.isKandyPhoneScrolling).toBe(false);
    expect(hWalk.agents.kandy.carriedItem).toBe('none');

    // C. Preemption safety (Set Scene / Rani Door cleanly stows phone!)
    const hPre = createV256Harness();
    expect(
      hPre.director.triggerKandyPhoneScroll(hPre.grid, hPre.world, hPre.agents, hPre.allAgents, hPre.callbacks, 'stroll')
    ).toBe(true);
    for (let i = 0; i < 40; i++) {
      hPre.director.update(0.05, hPre.grid, hPre.world, hPre.props, hPre.agents, hPre.allAgents, false, 'afternoon', 'clear', hPre.callbacks);
    }
    hPre.director.tidyForSetScene(['kandy'], hPre.agents, hPre.world, hPre.callbacks, hPre.grid, hPre.props);
    expect(hPre.director.isKandyPhoneScrolling).toBe(false);
    expect(hPre.agents.kandy.carriedItem).toBe('none');
    expect(hPre.agents.kandy.kandyAction).toBe('none');
  });

  it('Task 3: executes full Meta Quest VR Gameplay (Baker’s Rack pickup -> suppress props -> center Living Room play -> return props), handles knocked gear, preemption & DVR Replay', () => {
    const h = createV256Harness();
    // Speed up slightly for crisp test execution while testing full sequence
    updateSimConfig((draft) => {
      draft.durations.vrPlaySec = 8.0;
    });

    expect(
      h.director.triggerKandyVrGameplay(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.director.isKandyPlayingVr).toBe(true);

    const phasesSeen = new Set<string>();
    let sawPropsSuppressed = false;
    let sawReplaySuppressed = false;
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
    };

    for (let tick = 0; tick < 2000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      h.props.update(0.05, h.world);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      phasesSeen.add(h.director.vrGameplayPhase);

      if (h.director.vrGameplayPhase === 'playing') {
        if (
          h.props.isPropSuppressed('bakers_rack_vr_headset') &&
          h.props.isPropSuppressed('bakers_rack_vr_ctrl_left') &&
          h.props.isPropSuppressed('bakers_rack_vr_ctrl_right') &&
          !h.props.getById('bakers_rack_vr_headset')!.mesh.visible
        ) {
          sawPropsSuppressed = true;
          // Cats cannot knock VR gear while Kandy is wearing it!
          expect(h.props.getKnockableOnSurface('marvel_bakers_rack', 'raja').some((p) => p.id === 'bakers_rack_vr_headset')).toBe(false);
          // DVR Replay captures suppressed flag!
          if (!sawReplaySuppressed) {
            recorder.record(0.1, (timeSec) => ({
              timeSec,
              agents: {},
              bubbles: [],
              sleepBubbles: [],
              props: h.props.getReplaySnapshots(),
              vfx: baseVfx,
            }));
            const sample = recorder.sampleAt(0.1);
            sawReplaySuppressed = Boolean(sample?.props.find((p) => p.id === 'bakers_rack_vr_headset')?.suppressed);
          }
        }
      }

      if (!h.director.isKandyPlayingVr) break;
    }

    expect(phasesSeen.has('to_rack_pickup')).toBe(true);
    expect(phasesSeen.has('pickup_gear')).toBe(true);
    expect(phasesSeen.has('to_playspace')).toBe(true);
    expect(phasesSeen.has('putting_on')).toBe(true);
    expect(phasesSeen.has('playing')).toBe(true);
    expect(phasesSeen.has('taking_off')).toBe(true);
    expect(phasesSeen.has('to_rack_return')).toBe(true);
    expect(phasesSeen.has('return_gear')).toBe(true);
    expect(sawPropsSuppressed).toBe(true);
    expect(sawReplaySuppressed).toBe(true);
    expect(h.director.isKandyPlayingVr).toBe(false);
    expect(h.agents.kandy.carriedItem).toBe('none');
    expect(h.agents.kandy.kandyAction).toBe('none');
    // All 3 VR props restored cleanly back onto Baker's Rack Shelf 2!
    expect(h.props.isPropSuppressed('bakers_rack_vr_headset')).toBe(false);
    expect(h.props.isPropSuppressed('bakers_rack_vr_ctrl_left')).toBe(false);
    expect(h.props.isPropSuppressed('bakers_rack_vr_ctrl_right')).toBe(false);
    expect(h.props.getById('bakers_rack_vr_headset')!.mesh.visible).toBe(true);

    // Replay scrubbing a suppressed snapshot hides the VR mesh cleanly without mutating live status!
    const snap = recorder.sampleAt(0.1)!;
    h.props.applyReplaySnapshots(snap.props, h.world);
    expect(h.props.getById('bakers_rack_vr_headset')!.mesh.visible).toBe(false);
    h.props.update(0, h.world);
    expect(h.props.getById('bakers_rack_vr_headset')!.mesh.visible).toBe(true);

    // Knocked-gear guard: cannot start VR if a cat knocked the headset off the Baker's Rack!
    h.props.knockProp('bakers_rack_vr_headset', 'raja');
    h.props.update(1.0, h.world);
    expect(
      h.director.triggerKandyVrGameplay(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks)
    ).toBe(false);

    // Preemption safety mid-VR ALWAYS restores all 3 Baker's Rack VR props!
    h.props.resetProp('bakers_rack_vr_headset');
    h.props.update(0, h.world);
    expect(
      h.director.triggerKandyVrGameplay(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    for (let tick = 0; tick < 800; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.vrGameplayPhase === 'playing') break;
    }
    expect(h.props.isPropSuppressed('bakers_rack_vr_headset')).toBe(true);
    h.director.tidyForSetScene(['kandy'], h.agents, h.world, h.callbacks, h.grid, h.props);
    expect(h.director.isKandyPlayingVr).toBe(false);
    expect(h.props.isPropSuppressed('bakers_rack_vr_headset')).toBe(false);
    expect(h.props.isPropSuppressed('bakers_rack_vr_ctrl_left')).toBe(false);
    expect(h.props.isPropSuppressed('bakers_rack_vr_ctrl_right')).toBe(false);
    expect(h.agents.kandy.carriedItem).toBe('none');
    expect(h.agents.kandy.kandyAction).toBe('none');
  });

  it('Task 4: exposes Phone & VR in Kandy right-click pill menu, syncs Guide/SIM Studio/Test Harness, and keeps version tags in sync', () => {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string };
    const expectedMajorMinor = `V${pkg.version.split('.').slice(0, 2).join('.')}`;
    expect(APP_VERSION).toBe(expectedMajorMinor);
    expect(fs.readFileSync('index.html', 'utf8')).toContain(APP_VERSION);
    expect(fs.readFileSync('lab.html', 'utf8')).toContain(APP_VERSION);
    expect(fs.readFileSync('guide.html', 'utf8')).toContain(APP_VERSION);

    const h = createV256Harness();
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
    expect(ids).toContain('kandy:phone_scroll');
    expect(ids).toContain('kandy:vr_play');
    expect(HARNESS_SCENARIOS.some((s) => s.id === 'phone_scroll_routine')).toBe(true);
    expect(HARNESS_SCENARIOS.some((s) => s.id === 'vr_gameplay_routine')).toBe(true);
    expect(MASTER_MATRIX_ROWS.some((r) => r.behavior.toLowerCase().includes('phone'))).toBe(true);
    expect(MASTER_MATRIX_ROWS.some((r) => r.behavior.toLowerCase().includes('vr headset'))).toBe(true);

    const mdRef = fs.readFileSync('Docs/BEHAVIORS_AND_SCENES.md', 'utf8');
    expect(mdRef).toContain(APP_VERSION);
    expect(mdRef.toLowerCase()).toContain('mobile phone doom-scrolling');
    expect(mdRef.toLowerCase()).toContain('meta quest vr');
  });

  it('Pro Review Regressions (Important #1–#6 & Minors #1–#7): production vite input, Replay kandyActionElapsed, VR controller timing & tempo sync, Phone sit fallback & stroll status, VR failure cooldown, Classic glasses/arm/crouch & resetProp unsuppression', () => {
    // Important #1: vite.config.ts includes anim-preview.html in rollupOptions.input
    expect(fs.readFileSync('vite.config.ts', 'utf8')).toContain('anim-preview.html');

    // Important #2: CharacterRig exposes get/setKandyActionElapsed & ReplayRecorder interpolates kandyActionElapsed
    const classic = new CharacterRig('kandy');
    classic.setGlbPilotEnabled(false);
    classic.setKandyAction('vr_put_on');
    classic.setKandyActionElapsed(1.7);
    expect(classic.getKandyActionElapsed()).toBeCloseTo(1.7, 3);

    const rec = new ReplayRecorder();
    const baseAgent = {
      id: 'kandy' as const,
      visible: true,
      floor: 0 as const,
      position: { x: 8, y: 0, z: 3 },
      yaw: 0,
      state: 'standing_use' as const,
      speed: 0,
      isEnergeticZoomies: false,
      leapHeight: 0,
      leapProgress: -1,
      stepOverProgress: -1,
      carriedItem: 'vr_controllers' as const,
      isSmoking: false,
      kandyTrousersDown: false,
      kandyAction: 'vr_play' as const,
      miloAction: 'none' as const,
      catAction: 'none' as const,
      costume: 'normal' as const,
      scenePose: 'none' as const,
      scenePitch: 0,
      sceneRoll: 0,
      targetScale: 1,
      mjolnirMode: 'none' as const,
      isAngry: false,
      isStartled: false,
      isInAwe: false,
      isSecurityMode: false,
      isTuckedUnderBlanket: false,
      laserEyes: false,
      statusLabel: 'VR',
    };
    const emptyVfx = {
      frontDoorOpen: false,
      backDoorOpen: false,
      catFlapDir: 0 as const,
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
      rajaFlamesLevel: 0 as const,
      billieShieldActive: false,
      billieRedAlert: false,
      miloFlightActive: false,
      miloLaserActive: false,
      sceneTranslucent: false,
      tugRopeActive: false,
      policeLightActive: false,
      bmwRoofProgress: 0,
    };
    rec.record(0.0, (timeSec) => ({
      timeSec,
      agents: { kandy: { ...baseAgent, kandyActionElapsed: 1.0 } },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: emptyVfx,
    }));
    rec.record(0.2, (timeSec) => ({
      timeSec,
      agents: { kandy: { ...baseAgent, kandyActionElapsed: 2.0 } },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: emptyVfx,
    }));
    const mid = rec.sampleAt(0.1);
    expect(mid?.agents.kandy?.kandyActionElapsed).toBeCloseTo(1.5, 2);

    // Important #3: VR right controller is hidden during early vr_put_on (0.4s) & late vr_take_off (1.5s) even with carriedItem='vr_gear'!
    const glb = createTestGlbKandy();
    glb.update(baseHumanoidParams({ carriedItem: 'vr_gear', kandyAction: 'vr_put_on', kandyActionElapsed: 0.4 }));
    expect(glb.root.getObjectByName('GlbKandy_RightVrController')?.visible).toBe(false);
    glb.update(baseHumanoidParams({ carriedItem: 'vr_gear', kandyAction: 'vr_put_on', kandyActionElapsed: 1.7 }));
    expect(glb.root.getObjectByName('GlbKandy_RightVrController')?.visible).toBe(true);
    glb.update(baseHumanoidParams({ carriedItem: 'vr_gear', kandyAction: 'vr_take_off', kandyActionElapsed: 1.5 }));
    expect(glb.root.getObjectByName('GlbKandy_RightVrController')?.visible).toBe(false);

    // Important #3b: actionTempo scales finite transition clip advancement on CharacterRig!
    updateSimConfig((draft) => {
      draft.global.actionTempo = 2.0;
    });
    classic.setKandyAction('none');
    classic.setKandyAction('vr_put_on');
    classic.syncAndUpdate(0.7, { x: 0, y: 0, z: 0 }, 0, 'standing_use', 0);
    expect(classic.getKandyActionElapsed()).toBeCloseTo(1.4, 2);
    resetSimConfig();

    // Important #6 & Minor #5: Classic Kandy hides glasses during VR, lifts anatomical right arm (k_armL) for idle smartphone, & grounds Move 3 crouch!
    classic.setCarriedItem('vr_controllers');
    classic.setKandyAction('vr_play');
    classic.setKandyActionElapsed(9.2);
    classic.syncAndUpdate(0.001, { x: 0, y: 0, z: 0 }, 0, 'standing_use', 0);
    expect(classic.root.getObjectByName('Kandy_ClassicGlasses')?.visible).toBe(false);
    const classicHips = classic.root.getObjectByName('k_hips');
    expect(classicHips?.position.y ?? 0).toBeGreaterThanOrEqual(0.71);

    classic.setCarriedItem('smartphone');
    classic.setKandyAction('none');
    classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'idle', 0);
    expect(classic.root.getObjectByName('Kandy_ClassicGlasses')?.visible).toBe(true);
    const classicRightArm = classic.root.getObjectByName('k_armL_upper');
    const classicLeftArm = classic.root.getObjectByName('k_armR_upper');
    expect(classicRightArm?.rotation.x ?? 0).toBeLessThan(-0.2);
    expect(Math.abs(classicLeftArm?.rotation.x ?? 1)).toBeLessThan(0.15);

    // Important #4: Standing 'sit' request gracefully falls back to 'stroll', and stroll arrival preserves phone statusLabel/state!
    const hPhone = createV256Harness();
    expect(
      hPhone.director.triggerKandyPhoneScroll(hPhone.grid, hPhone.world, hPhone.agents, hPhone.allAgents, hPhone.callbacks, 'sit')
    ).toBe(true);
    let movedAfterStandingSitFallback = false;
    let sawChillingClobber = false;
    const pStartX = hPhone.agents.kandy.position.x;
    const pStartZ = hPhone.agents.kandy.position.z;
    for (let i = 0; i < 650; i++) {
      hPhone.director.update(0.05, hPhone.grid, hPhone.world, hPhone.props, hPhone.agents, hPhone.allAgents, false, 'afternoon', 'clear', hPhone.callbacks);
      for (const a of hPhone.allAgents) a.update(0.05, hPhone.grid, hPhone.world, hPhone.allAgents, false, 'afternoon');
      if (hPhone.director.phoneScrollPhase === 'scrolling') {
        if (Math.hypot(hPhone.agents.kandy.position.x - pStartX, hPhone.agents.kandy.position.z - pStartZ) > 0.35) {
          movedAfterStandingSitFallback = true;
        }
        if (/chilling|exploring/i.test(hPhone.agents.kandy.statusLabel)) {
          sawChillingClobber = true;
        }
      }
      if (!hPhone.director.isKandyPhoneScrolling) break;
    }
    expect(movedAfterStandingSitFallback).toBe(true);
    expect(sawChillingClobber).toBe(false);

    // Important #5 & Minor #2: VR failure mid-walk sets retry backoff cooldown (no tight retry loop!) & resetProp clears suppressedIds!
    const hVrFail = createV256Harness();
    hVrFail.director.zeroAllAutoCooldowns();
    expect(
      hVrFail.director.triggerKandyVrGameplay(hVrFail.grid, hVrFail.world, hVrFail.props, hVrFail.agents, hVrFail.allAgents, hVrFail.callbacks)
    ).toBe(true);
    // Cat bats headset while Kandy is still walking to the Baker's Rack!
    hVrFail.props.knockProp('bakers_rack_vr_headset', 'raja');
    hVrFail.props.update(1.0, hVrFail.world);
    for (let i = 0; i < 400; i++) {
      hVrFail.director.update(0.05, hVrFail.grid, hVrFail.world, hVrFail.props, hVrFail.agents, hVrFail.allAgents, false, 'afternoon', 'clear', hVrFail.callbacks);
      for (const a of hVrFail.allAgents) a.update(0.05, hVrFail.grid, hVrFail.world, hVrFail.allAgents, false, 'afternoon');
      if (!hVrFail.director.isKandyPlayingVr) break;
    }
    expect(hVrFail.director.isKandyPlayingVr).toBe(false);
    expect(hVrFail.director.getAutoCooldownSnapshot().vrGameplay).toBeGreaterThanOrEqual(15);

    hVrFail.props.setPropSuppressed('bakers_rack_vr_headset', true);
    expect(hVrFail.props.isPropSuppressed('bakers_rack_vr_headset')).toBe(true);
    hVrFail.props.resetProp('bakers_rack_vr_headset');
    expect(hVrFail.props.isPropSuppressed('bakers_rack_vr_headset')).toBe(false);
    expect(hVrFail.props.getById('bakers_rack_vr_headset')?.mesh.visible).toBe(true);

    // Minor #1 & #7: triggerKandyToilet returns false without aborting Phone when toilet is absent; index.html & docs counts synced!
    const hNoLoo = createV256Harness();
    const emptyWorld = new WorldRegistry(hNoLoo.grid, false);
    expect(
      hNoLoo.director.triggerKandyPhoneScroll(hNoLoo.grid, hNoLoo.world, hNoLoo.agents, hNoLoo.allAgents, hNoLoo.callbacks, 'stroll')
    ).toBe(true);
    expect(
      hNoLoo.director.triggerKandyToilet(hNoLoo.grid, emptyWorld, hNoLoo.agents, hNoLoo.allAgents, hNoLoo.callbacks, 'pee')
    ).toBe(false);
    expect(hNoLoo.director.isKandyPhoneScrolling).toBe(true);
    const indexHtml = fs.readFileSync('index.html', 'utf8');
    const routinesMatch = indexHtml.match(/(\d+)\s+routines/);
    expect(Number(routinesMatch?.[1] ?? 0)).toBeGreaterThanOrEqual(28);
  });
});
