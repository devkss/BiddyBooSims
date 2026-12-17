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
  animateMiloCowerBlanket,
  buildMiloBlanketMesh,
  setMiloBlanketMode,
} from '../src/render/models/householdProps';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { isRaniSwatWindow } from '../src/sim/activities/RaniSwatMiloModule';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayVfxSnapshot } from '../src/sim/ReplayRecorder';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function countPointLights(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof THREE.PointLight) n++;
  });
  return n;
}

function createHarness() {
  const navGrid = new NavGrid();
  const world = new WorldRegistry(navGrid, true);
  const props = new TabletopPropManager(true);
  props.update(0, world);

  const kandy = new CharacterAgent(getCastDescriptor('kandy'));
  const rani = new CharacterAgent(getCastDescriptor('rani'));
  const raja = new CharacterAgent(getCastDescriptor('raja'));
  const billie = new CharacterAgent(getCastDescriptor('billie'));
  const milo = new CharacterAgent(getCastDescriptor('milo'));
  const ginger = new CharacterAgent(getCastDescriptor('ginger'));
  const allAgents = [kandy, rani, raja, billie, milo];
  kandy.teleportToTile(navGrid, { floor: 0, x: 18, z: 7 }, allAgents);
  rani.teleportToTile(navGrid, { floor: 0, x: 14, z: 5 }, allAgents);
  raja.teleportToTile(navGrid, { floor: 0, x: 17, z: 5 }, allAgents);
  billie.teleportToTile(navGrid, { floor: 0, x: 13, z: 6 }, allAgents);
  milo.teleportToTile(navGrid, { floor: 0, x: 16, z: 5 }, allAgents);
  ginger.teleportToTile(navGrid, { floor: 0, x: 1, z: 5 }, [ginger]);
  const activityAgents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };

  const director = new HouseholdActivityDirector();
  director.syncHomePositions(world);

  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: string[] = [];
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    playSound: (id) => sounds.push(id),
  };

  const step = (
    totalSec: number,
    opts?: {
      dt?: number;
      autonomy?: boolean;
      timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'night';
      ukHour?: number;
      onTick?: () => void;
    }
  ) => {
    const dt = opts?.dt ?? 0.1;
    const steps = Math.round(totalSec / dt);
    const timeOfDay = opts?.timeOfDay ?? 'afternoon';
    const autonomy = opts?.autonomy ?? false;
    for (let i = 0; i < steps; i++) {
      director.update(
        dt,
        navGrid,
        world,
        props,
        activityAgents,
        allAgents,
        autonomy,
        timeOfDay,
        'clear',
        callbacks,
        false,
        undefined,
        opts?.ukHour
      );
      for (const a of allAgents) {
        a.update(dt, navGrid, world, allAgents, false, timeOfDay);
      }
      opts?.onTick?.();
    }
  };

  return {
    navGrid,
    world,
    props,
    kandy,
    rani,
    raja,
    billie,
    milo,
    allAgents,
    activityAgents,
    director,
    callbacks,
    bubbles,
    sounds,
    step,
  };
}

describe('V2.57 Milestone 3 — Queen Rani Swats Milo, Under-Blanket Cowering & Household Rescue', () => {
  afterEach(() => {
    setSimRng(Math.random);
    resetSimConfig();
  });

  it('builds an organic creased cower blanket with zero PointLights, clean mode switching & Chihuahua animation', () => {
    const blanket = buildMiloBlanketMesh();
    expect(countPointLights(blanket)).toBe(0);
    expect(blanket.getObjectByName('MiloBlanketFlatBase')).toBeDefined();
    expect(blanket.getObjectByName('MiloUnderBlanketMound')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerBlanketGroup')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerCreasedShell')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerFloorFold')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerEarL')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerEarR')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerPawL')).toBeDefined();
    expect(blanket.getObjectByName('MiloCowerPawR')).toBeDefined();

    setMiloBlanketMode(blanket, 'cower');
    expect(blanket.getObjectByName('MiloBlanketFlatBase')!.visible).toBe(false);
    expect(blanket.getObjectByName('MiloUnderBlanketMound')!.visible).toBe(false);
    expect(blanket.getObjectByName('MiloCowerBlanketGroup')!.visible).toBe(true);

    // Scared vs comforted changes ear perk & eye pop scale cleanly
    animateMiloCowerBlanket(blanket, 1.25, false);
    const scaredEarZ = blanket.getObjectByName('MiloCowerEarL')!.rotation.z;
    animateMiloCowerBlanket(blanket, 1.25, true);
    const comfortedEarZ = blanket.getObjectByName('MiloCowerEarL')!.rotation.z;
    expect(comfortedEarZ).toBeLessThan(scaredEarZ);

    setMiloBlanketMode(blanket, 'flat');
    expect(blanket.getObjectByName('MiloBlanketFlatBase')!.visible).toBe(true);
    expect(blanket.getObjectByName('MiloCowerBlanketGroup')!.visible).toBe(false);
  });

  it('strictly enforces the 8:00 AM – 10:00 PM daytime window for autonomous Rani swat triggers', () => {
    expect(isRaniSwatWindow('morning', 8)).toBe(true);
    expect(isRaniSwatWindow('afternoon', 14)).toBe(true);
    expect(isRaniSwatWindow('evening', 21)).toBe(true);
    expect(isRaniSwatWindow('afternoon', undefined)).toBe(true);
    expect(isRaniSwatWindow('morning', 7)).toBe(false);
    expect(isRaniSwatWindow('evening', 22)).toBe(false);
    expect(isRaniSwatWindow('night', 23)).toBe(false);
    expect(isRaniSwatWindow('night', 14)).toBe(false);
    expect(isRaniSwatWindow('night', undefined)).toBe(false);

    // Night or 10pm+ must NEVER auto-fire even when cooldown is 0!
    setSimRng(createSeededRng(25701));
    const hNight = createHarness();
    hNight.director.zeroAllAutoCooldowns();
    // Disable unrelated routines so only raniSwatMilo competes
    updateSimConfig((cfg) => {
      for (const key of Object.keys(cfg.routines) as Array<keyof typeof cfg.routines>) {
        cfg.routines[key].enabled = key === 'raniSwatMilo';
      }
      cfg.routines.raniSwatMilo.cooldownSec = 1;
    });
    hNight.step(6, { autonomy: true, timeOfDay: 'night', ukHour: 22 });
    expect(hNight.director.isRaniSwatMiloActive).toBe(false);

    // Daytime 2pm DOES auto-fire when Rani & active Milo are free indoors!
    hNight.director.zeroAllAutoCooldowns();
    hNight.step(4, { autonomy: true, timeOfDay: 'afternoon', ukHour: 14 });
    expect(hNight.director.isRaniSwatMiloActive).toBe(true);
  });

  it('choreographs Rani swat -> Milo recoil & bolt -> blanket cower -> Raja protects & Billie warns (while Kandy stays free)', () => {
    setSimRng(createSeededRng(25702));
    const h = createHarness();
    updateSimConfig((cfg) => {
      cfg.durations.miloCowerSec = 6.5;
    });

    const ok = h.director.triggerRaniSwatMilo(
      h.navGrid,
      h.world,
      h.activityAgents,
      h.allAgents,
      h.callbacks,
      { forceManual: true }
    );
    expect(ok).toBe(true);
    expect(h.director.isRaniSwatMiloActive).toBe(true);

    let sawRaniSwat = false;
    let sawMiloRecoil = false;
    let sawMiloBolt = false;
    let sawBlanketCower = false;
    let sawRajaProtect = false;
    let sawBillieWarn = false;
    let sawKandyComfort = false;
    let sawComfortedFlag = false;

    h.step(30, {
      timeOfDay: 'afternoon',
      ukHour: 15,
      onTick: () => {
        if (h.rani.catAction === 'scold_swat') sawRaniSwat = true;
        if (h.milo.miloAction === 'swat_recoil') sawMiloRecoil = true;
        if (h.director.raniSwatMiloPhase === 'milo_bolting' && h.milo.speedMultiplier > 1.3) {
          sawMiloBolt = true;
        }
        if (h.director.isMiloCoweringUnderBlanket && h.milo.miloAction === 'blanket_cower') {
          sawBlanketCower = true;
        }
        if (h.raja.catAction === 'protect_milo') sawRajaProtect = true;
        if (h.billie.catAction === 'warn_rani') sawBillieWarn = true;
        if (h.kandy.kandyAction === 'comfort_milo') sawKandyComfort = true;
        if (h.director.isMiloCowerComforted) sawComfortedFlag = true;
      },
    });

    expect(sawRaniSwat).toBe(true);
    expect(sawMiloRecoil).toBe(true);
    expect(sawMiloBolt).toBe(true);
    expect(sawBlanketCower).toBe(true);
    expect(sawRajaProtect).toBe(true);
    expect(sawBillieWarn).toBe(true);
    // Strict user rule: Kandy comforts Milo ONLY if Raja is NOT there!
    expect(sawKandyComfort).toBe(false);
    expect(sawComfortedFlag).toBe(true);

    // Dialogue checks for Milo cowering, Raja protecting, Billie warning
    expect(h.bubbles.some((b) => b.speakerId === 'milo' && /play|gone/i.test(b.text))).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'raja')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'billie' && /milo|play|alone/i.test(b.text))).toBe(true);

    // Clean full recovery & zero dangling leases
    expect(h.director.isRaniSwatMiloActive).toBe(false);
    expect(h.director.isMiloCoweringUnderBlanket).toBe(false);
    expect(h.milo.miloAction).toBe('none');
    expect(h.rani.catAction).toBe('none');
    expect(h.raja.catAction).toBe('none');
    expect(h.billie.catAction).toBe('none');
    expect(h.kandy.kandyAction).toBe('none');
    for (const a of h.allAgents) {
      expect(h.director.leases.hasLease(a), `${a.id} lease released`).toBe(false);
    }
  });

  it('dispatches nearby Kandy with gentle kneeling pats (comfort_milo) whenever Raja is NOT nearby', () => {
    setSimRng(createSeededRng(25703));
    const h = createHarness();
    updateSimConfig((cfg) => {
      cfg.durations.miloCowerSec = 7.0;
    });

    // Move Raja upstairs so he is NOT nearby Milo's Living Room blanket!
    h.raja.teleportToTile(h.navGrid, { floor: 1, x: 18, z: 5 }, h.allAgents);
    // Keep Kandy right nearby Milo's blanket in Living Room!
    h.kandy.teleportToTile(h.navGrid, { floor: 0, x: 16, z: 4 }, h.allAgents);

    const ok = h.director.triggerRaniSwatMilo(
      h.navGrid,
      h.world,
      h.activityAgents,
      h.allAgents,
      h.callbacks,
      { forceManual: true }
    );
    expect(ok).toBe(true);

    let sawKandyComfort = false;
    let sawRajaProtect = false;
    let sawComfortedFlag = false;

    h.step(30, {
      timeOfDay: 'afternoon',
      ukHour: 16,
      onTick: () => {
        if (h.kandy.kandyAction === 'comfort_milo') sawKandyComfort = true;
        if (h.raja.catAction === 'protect_milo') sawRajaProtect = true;
        if (h.director.isMiloCowerComforted) sawComfortedFlag = true;
      },
    });

    expect(sawRajaProtect).toBe(false);
    expect(sawKandyComfort).toBe(true);
    expect(sawComfortedFlag).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'kandy' && /milo|pat|okay|play/i.test(b.text))).toBe(true);

    expect(h.director.isRaniSwatMiloActive).toBe(false);
    expect(h.director.isMiloCoweringUnderBlanket).toBe(false);
    expect(h.kandy.kandyAction).toBe('none');
    expect(h.director.leases.hasLease(h.kandy)).toBe(false);
    expect(h.director.leases.hasLease(h.milo)).toBe(false);
  });

  it('cleanly handles single-rescuer preemption (Kandy toilet) and full routine teardown without stranding Milo', () => {
    setSimRng(createSeededRng(25704));
    const h = createHarness();
    updateSimConfig((cfg) => {
      cfg.durations.miloCowerSec = 10.0;
    });
    h.raja.teleportToTile(h.navGrid, { floor: 1, x: 18, z: 5 }, h.allAgents);
    h.kandy.teleportToTile(h.navGrid, { floor: 0, x: 16, z: 3 }, h.allAgents);

    expect(
      h.director.triggerRaniSwatMilo(
        h.navGrid,
        h.world,
        h.activityAgents,
        h.allAgents,
        h.callbacks,
        { forceManual: true }
      )
    ).toBe(true);

    // Step until Milo is cowering and Kandy has engaged
    h.step(9, { timeOfDay: 'afternoon', ukHour: 13 });
    expect(h.director.isMiloCoweringUnderBlanket).toBe(true);

    // Preempt ONLY Kandy with Tier-1 Toilet — Milo must remain safely cowering while Kandy switches cleanly!
    expect(
      h.director.triggerKandyToilet(
        h.navGrid,
        h.world,
        h.activityAgents,
        h.allAgents,
        h.callbacks
      )
    ).toBe(true);
    expect(h.director.isKandyOnToilet).toBe(true);
    expect(h.kandy.kandyAction).not.toBe('comfort_milo');
    expect(h.director.isRaniSwatMiloActive).toBe(true);

    // Now preempt Milo directly via cancelInterruptibleRoutinesForAgent -> full clean teardown!
    h.director.cancelInterruptibleRoutinesForAgent(
      'milo',
      h.activityAgents,
      h.world,
      h.callbacks,
      h.navGrid
    );
    expect(h.director.isRaniSwatMiloActive).toBe(false);
    expect(h.director.isMiloCoweringUnderBlanket).toBe(false);
    expect(h.milo.miloAction).toBe('none');
    expect(h.rani.catAction).toBe('none');
    expect(h.director.leases.hasLease(h.milo)).toBe(false);
    expect(h.director.leases.hasLease(h.rani)).toBe(false);
  });

  it('interpolates miloActionElapsed, catActionElapsed & miloCowerElapsed in DVR ReplayRecorder', () => {
    const recorder = new ReplayRecorder();
    const baseVfx: ReplayVfxSnapshot = {
      frontDoorOpen: false,
      backDoorOpen: false,
      catFlapDir: 0,
      cabinetMjolnirVisible: true,
      counterKettleVisible: true,
      miloUnderBlanketMound: false,
      miloCoweringUnderBlanket: true,
      miloCowerComforted: true,
      miloCowerElapsed: 1.0,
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

    const makeAgentSnap = (id: 'milo' | 'rani', elapsed: number) => ({
      id,
      visible: true,
      floor: 0 as const,
      position: { x: 7, y: 0, z: 2 },
      yaw: 0,
      state: 'standing_use' as const,
      speed: 0,
      isEnergeticZoomies: false,
      leapHeight: 0,
      leapProgress: -1,
      stepOverProgress: -1,
      carriedItem: 'none' as const,
      isSmoking: false,
      kandyTrousersDown: false,
      kandyAction: 'none' as const,
      miloAction: id === 'milo' ? ('blanket_cower' as const) : ('none' as const),
      miloActionElapsed: id === 'milo' ? elapsed : undefined,
      catAction: id === 'rani' ? ('scold_swat' as const) : ('none' as const),
      catActionElapsed: id === 'rani' ? elapsed : undefined,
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
      isTuckedUnderBlanket: id === 'milo',
      laserEyes: false,
      statusLabel: 'Cowering',
    });

    recorder.record(0.1, () => ({
      timeSec: 1.0,
      agents: { milo: makeAgentSnap('milo', 1.0), rani: makeAgentSnap('rani', 0.4) },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: { ...baseVfx, miloCowerElapsed: 1.0 },
    }));
    recorder.record(0.1, () => ({
      timeSec: 1.2,
      agents: { milo: makeAgentSnap('milo', 1.2), rani: makeAgentSnap('rani', 0.6) },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: { ...baseVfx, miloCowerElapsed: 1.2 },
    }));

    const mid = recorder.sampleAt(1.1);
    expect(mid).not.toBeNull();
    expect(mid!.agents.milo.miloActionElapsed).toBeCloseTo(1.1, 3);
    expect(mid!.agents.rani.catActionElapsed).toBeCloseTo(0.5, 3);
    expect(mid!.vfx.miloCoweringUnderBlanket).toBe(true);
    expect(mid!.vfx.miloCowerComforted).toBe(true);
    expect(mid!.vfx.miloCowerElapsed).toBeCloseTo(1.1, 3);
  });

  it('wires simConfig, Rani/Milo pill triggers, Test Harness scenario, Priority Matrix & V2.57 version parity', () => {
    const cfg = getSimConfig();
    expect(cfg.routines.raniSwatMilo.enabled).toBe(true);
    expect(cfg.durations.miloCowerSec).toBeGreaterThanOrEqual(8);
    expect(sanitizeSimConfig({ durations: { miloCowerSec: 999 } }).durations.miloCowerSec).toBeLessThanOrEqual(30);

    const h = createHarness();
    const sharedDeps = {
      agentById: {
        kandy: h.kandy,
        rani: h.rani,
        raja: h.raja,
        billie: h.billie,
        milo: h.milo,
      },
      agents: h.allAgents,
      activityAgents: h.activityAgents,
      navGrid: h.navGrid,
      worldRegistry: h.world,
      propManager: h.props,
      activityDirector: h.director,
      petDirector: { isPlayChaseActive: false, triggerPlayChase: () => false } as never,
      activityCallbacks: h.callbacks,
      getWeather: () => 'clear' as const,
      getTimeOfDay: () => 'afternoon' as const,
      submitManualAction: () => {},
      commandAgentToFurniture: () => {},
      isAgentFree: () => true,
      hasBlockingActionFor: () => false,
    };

    const raniMenu = buildCharacterPillActions('rani', sharedDeps);
    const miloMenu = buildCharacterPillActions('milo', sharedDeps);
    expect(raniMenu.actions.some((a) => a.id === 'rani:swat_milo')).toBe(true);
    expect(miloMenu.actions.some((a) => a.id === 'milo:rani_swat_cower')).toBe(true);

    expect(HARNESS_SCENARIOS.some((s) => s.id === 'rani_swat_milo_rescue')).toBe(true);
    expect(MASTER_MATRIX_ROWS.length).toBeGreaterThanOrEqual(30);
    expect(MASTER_MATRIX_ROWS.some((r) => /swat|cower/i.test(r.behavior))).toBe(true);
    expect(APP_VERSION).toMatch(/^V2\.\d+$/);
    expect(Number(APP_VERSION.slice(3))).toBeGreaterThanOrEqual(57);
  });

  it('Pro Review Regressions (Critical #1-#3, Important #4-#6, Minors #1-#5): hides Milo rig under blanket, enforces rescuer proximity & Raja-over-Kandy exclusivity, scales hardTimeout, manual Laser preemption & actionTempo sync', () => {
    // Critical #1 & Important #6: main.ts & ReplaySessionController hide Milo rig during blanket_cower & snap on paused Back-to-Live
    const mainSrc = fs.readFileSync('src/main.ts', 'utf8');
    const replaySrc = fs.readFileSync('src/app/ReplaySessionController.ts', 'utf8');
    expect(mainSrc).toContain("agent.id === 'milo' && agent.miloAction === 'blanket_cower'");
    expect(mainSrc).toContain('else if (snapLive)');
    expect(replaySrc).toContain("snap.id === 'milo' && snap.miloAction === 'blanket_cower'");

    // Critical #2: Kandy stopped 5m away must NOT drop to comfort_milo across the room (repaths instead!)
    setSimRng(createSeededRng(25711));
    const hProx = createHarness();
    hProx.raja.teleportToTile(hProx.navGrid, { floor: 1, x: 18, z: 5 }, hProx.allAgents);
    hProx.kandy.teleportToTile(hProx.navGrid, { floor: 0, x: 5, z: 5 }, hProx.allAgents);
    expect(
      hProx.director.triggerRaniSwatMilo(
        hProx.navGrid,
        hProx.world,
        hProx.activityAgents,
        hProx.allAgents,
        hProx.callbacks,
        { forceManual: true }
      )
    ).toBe(true);
    hProx.step(5, { timeOfDay: 'afternoon', ukHour: 14 });
    // Force Kandy to halt far away in Kitchen (x=5)
    hProx.kandy.stopWalking(true);
    hProx.step(0.2, { timeOfDay: 'afternoon', ukHour: 14 });
    expect(hProx.kandy.kandyAction).not.toBe('comfort_milo');

    // Critical #3: Late-arriving Raja releases Kandy so Raja + Kandy NEVER comfort Milo simultaneously
    setSimRng(createSeededRng(25712));
    const hExcl = createHarness();
    hExcl.raja.teleportToTile(hExcl.navGrid, { floor: 1, x: 18, z: 5 }, hExcl.allAgents);
    hExcl.kandy.teleportToTile(hExcl.navGrid, { floor: 0, x: 16, z: 4 }, hExcl.allAgents);
    expect(
      hExcl.director.triggerRaniSwatMilo(
        hExcl.navGrid,
        hExcl.world,
        hExcl.activityAgents,
        hExcl.allAgents,
        hExcl.callbacks,
        { forceManual: true }
      )
    ).toBe(true);
    // Step into milo_bolting (Kandy dispatched while Raja is still upstairs)
    hExcl.step(3.2, { timeOfDay: 'afternoon', ukHour: 14 });
    // Now bring Raja downstairs right next to the blanket before/during cowering!
    hExcl.raja.teleportToTile(hExcl.navGrid, { floor: 0, x: 16, z: 2 }, hExcl.allAgents);
    let sawBothSimultaneous = false;
    hExcl.step(14, {
      timeOfDay: 'afternoon',
      ukHour: 14,
      onTick: () => {
        if (hExcl.raja.catAction === 'protect_milo' && hExcl.kandy.kandyAction === 'comfort_milo') {
          sawBothSimultaneous = true;
        }
      },
    });
    expect(sawBothSimultaneous).toBe(false);

    // Important #4: High miloCowerSec (28s) + slow actionTempo (0.5) must NOT prematurely hard-timeout at 48s!
    setSimRng(createSeededRng(25713));
    const hSlow = createHarness();
    updateSimConfig((cfg) => {
      cfg.durations.miloCowerSec = 28;
      cfg.global.actionTempo = 0.5;
    });
    expect(
      hSlow.director.triggerRaniSwatMilo(
        hSlow.navGrid,
        hSlow.world,
        hSlow.activityAgents,
        hSlow.allAgents,
        hSlow.callbacks,
        { forceManual: true }
      )
    ).toBe(true);
    hSlow.step(52, { timeOfDay: 'afternoon', ukHour: 14 });
    expect(hSlow.director.isRaniSwatMiloActive).toBe(true);
    expect(hSlow.director.isMiloCoweringUnderBlanket).toBe(true);
    resetSimConfig();

    // Important #5: Manual Red Laser Pointer Frenzy preempts Kandy/Raja rescuing Milo cleanly!
    setSimRng(createSeededRng(25714));
    const hLaser = createHarness();
    expect(
      hLaser.director.triggerRaniSwatMilo(
        hLaser.navGrid,
        hLaser.world,
        hLaser.activityAgents,
        hLaser.allAgents,
        hLaser.callbacks,
        { forceManual: true }
      )
    ).toBe(true);
    hLaser.step(8, { timeOfDay: 'afternoon', ukHour: 14 });
    expect(hLaser.director.isMiloCoweringUnderBlanket).toBe(true);
    expect(
      hLaser.director.triggerRajaLaserFrenzy(
        hLaser.navGrid,
        hLaser.world,
        hLaser.activityAgents,
        hLaser.allAgents,
        hLaser.callbacks,
        true
      )
    ).toBe(true);
    expect(hLaser.director.isRajaLaserFrenzyActive).toBe(true);
    expect(hLaser.director.isRaniSwatMiloActive).toBe(true);

    // Minor #4: CharacterRig scales finite scold_swat & swat_recoil elapsed by actionTempo
    updateSimConfig((cfg) => {
      cfg.global.actionTempo = 2.0;
    });
    const raniRig = new CharacterRig('rani');
    raniRig.setGlbPilotEnabled(false);
    raniRig.setCatAction('scold_swat');
    raniRig.syncAndUpdate(0.5, { x: 0, y: 0, z: 0 }, 0, 'standing_use', 0);
    expect(raniRig.getCatActionElapsed()).toBeCloseTo(1.0, 2);
    const miloRig = new CharacterRig('milo');
    miloRig.setGlbPilotEnabled(false);
    miloRig.setMiloAction('swat_recoil');
    miloRig.syncAndUpdate(0.5, { x: 0, y: 0, z: 0 }, 0, 'standing_use', 0);
    expect(miloRig.getMiloActionElapsed()).toBeCloseTo(1.0, 2);
    resetSimConfig();
  });
});
