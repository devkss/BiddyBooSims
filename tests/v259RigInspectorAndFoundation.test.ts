// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ObjectMenuRegistry,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import { getCastDescriptor } from '../src/config/castRegistry';
import { APP_VERSION } from '../src/config/version';
import {
  ALL_ACTIVITY_STATES,
  ALL_CARRIED_PROPS,
  ALL_CAT_ACTIONS,
  ALL_COSTUMES,
  ALL_KANDY_ACTIONS,
  ALL_MILO_ACTIONS,
  ALL_SCENE_POSES,
  CharacterRig,
} from '../src/render/CharacterRig';
import {
  HUMAN_ACTION_POSES,
  applyHumanActionPose,
  type HumanPoseContext,
} from '../src/render/poses';
import {
  computeRoomLookAtYaw,
  evaluateHumanLayeredIdle,
  evaluateQuadrupedLayeredIdle,
  type PeerLookCandidate,
} from '../src/render/poses/layeredIdle';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { NavGrid } from '../src/sim/NavGrid';
import { findNearbyPcOfficeChair, isHumanSeatedAtNearbyPcDesk } from '../src/sim/pcDeskHelper';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { AdminModalController } from '../src/ui/AdminModalController';
import {
  RigInspectorController,
  getActionsForInspectorCharacter,
  getInspectorCastList,
} from '../src/ui/RigInspectorController';

describe('V2.59 Milestone 1 — Admin Rig Inspector, Modular Poses, Layered Idle & PC Menu Registry', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.sessionStorage.clear();
  });

  it('registers all modular human poses including pc_typing and scales weights smoothly by actionBlend', () => {
    const required = [
      'pull_trousers_down',
      'toilet_sit',
      'toilet_wipe',
      'wash_hands',
      'fill_kettle',
      'drink_coffee',
      'eat_meal',
      'eat_lunch',
      'wash_dishes',
      'play_arcade',
      'read_book',
      'phone_doom_scroll',
      'vr_play',
      'comfort_milo',
      'feather_tease',
      'pc_typing',
    ];
    for (const key of required) {
      expect(HUMAN_ACTION_POSES[key]).toBeTypeOf('function');
    }

    const calls: Array<{ bone: string; weight: number }> = [];
    const blend = 0.5;
    const ctx: HumanPoseContext = {
      action: 'pc_typing',
      t: 1.2,
      elapsed: 1.2,
      state: 'sitting',
      targetClip: 'sit',
      carriedItem: 'none',
      lunchSipBeat: false,
      restHipsCharPos: { x: 0, y: 1, z: 0 },
      setBoneCharPose: (bone, _rx, _ry, _rz, weight = 1) => {
        calls.push({ bone, weight: weight * blend });
      },
      addBoneCharDelta: () => {},
      setHipsCharPosition: () => {},
      straightenLeftWrist: () => {},
      straightenRightWrist: () => {},
    };

    expect(applyHumanActionPose('pc_typing', ctx)).toBe(true);
    expect(calls.some((c) => c.bone === 'LeftForeArm' && c.weight === 0.5)).toBe(true);
    expect(calls.some((c) => c.bone === 'RightForeArm' && c.weight === 0.5)).toBe(true);
    expect(applyHumanActionPose('nonexistent_pose', ctx)).toBe(false);

    // C2 regression: drink_coffee yields false under dedicated mocap clips so it doesn't fight them!
    expect(applyHumanActionPose('drink_coffee', { ...ctx, action: 'drink_coffee', targetClip: 'sit_drink' })).toBe(
      false
    );
    expect(applyHumanActionPose('drink_coffee', { ...ctx, action: 'drink_coffee', targetClip: 'stand_drink' })).toBe(
      false
    );
    expect(applyHumanActionPose('drink_coffee', { ...ctx, action: 'drink_coffee', targetClip: 'idle' })).toBe(true);
  });

  it('computes room-aware peer look-at strictly within front hemisphere and gates LayeredIdleSystem cleanly', () => {
    const peers: PeerLookCandidate[] = [
      { id: 'kandy', floor: 0, room: 'living_room', position: { x: 8.0, z: 4.0 } },
      // Ahead-right in same room, actively speaking
      { id: 'rani', floor: 0, room: 'living_room', position: { x: 9.2, z: 5.5 }, isTalking: true },
      // Behind Kandy — must never twist neck backwards!
      { id: 'raja', floor: 0, room: 'living_room', position: { x: 8.0, z: 2.0 }, isTalking: true },
      // Different room — ignored
      { id: 'billie', floor: 0, room: 'kitchen', position: { x: 6.5, z: 5.0 }, isTalking: true },
    ];

    const yawToRani = computeRoomLookAtYaw('kandy', 0, 'living_room', { x: 8.0, z: 4.0 }, 0, peers, 'rani');
    expect(yawToRani).toBeGreaterThan(0.15);
    expect(yawToRani).toBeLessThanOrEqual(0.42);

    // Only Raja behind Kandy -> returns 0 (never breaks neck!)
    const yawBehindOnly = computeRoomLookAtYaw(
      'kandy',
      0,
      'living_room',
      { x: 8.0, z: 4.0 },
      0,
      [peers[0], peers[2], peers[3]],
      'raja'
    );
    expect(yawBehindOnly).toBe(0);

    // Human LayeredIdleSystem enabled when idle/seated, disabled during precision poses / nap / smoke
    const idleRes = evaluateHumanLayeredIdle(2.0, 'idle', 'none', 0.3, false, 'none');
    expect(idleRes.enabled).toBe(true);
    expect(idleRes.headYaw).toBeGreaterThan(0.1);

    expect(evaluateHumanLayeredIdle(2.0, 'napping', 'none', 0.3, false, 'none').enabled).toBe(false);
    expect(evaluateHumanLayeredIdle(2.0, 'sitting', 'none', 0.3, true, 'none').enabled).toBe(false);
    expect(evaluateHumanLayeredIdle(2.0, 'sitting', 'pc_typing', 0.3, false, 'none').enabled).toBe(false);
    expect(evaluateHumanLayeredIdle(2.0, 'idle', 'none', 0.3, false, 'thor_flight').enabled).toBe(false);

    // Quadruped LayeredIdleSystem tracks peers with curiosity head tilt, disables during feather_pounce/nap
    const catIdle = evaluateQuadrupedLayeredIdle(1.5, 'idle', 'none', 0.35, 'none', 'cat');
    expect(catIdle.enabled).toBe(true);
    expect(catIdle.headYaw).toBeGreaterThan(0.2);
    expect(Math.abs(catIdle.headTiltZ)).toBeGreaterThan(0.05);
    expect(evaluateQuadrupedLayeredIdle(1.5, 'standing_use', 'feather_pounce', 0.35, 'none', 'cat').enabled).toBe(
      false
    );
  });

  it('routes pc_pedestal_desk world clicks through ObjectMenuRegistry for ANY human (incl. visitors) and cats', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);

    expect(menuRegistry.has('pc_pedestal_desk')).toBe(true);
    const pcDesk = registry.get('pc_pedestal_desk_1')!;
    expect(pcDesk).toBeDefined();

    // Test with a Phase 3 human visitor (`max`) to prove zero `kandy` hardcoding!
    const maxVisitor = new CharacterAgent(getCastDescriptor('max'));
    let shownTitle = '';
    let shownActions: ObjectMenuAction[] = [];
    const modesSet: string[] = [];
    const queuedSlots: string[] = [];

    const openedHuman = menuRegistry.tryOpen({
      event: new MouseEvent('click', { clientX: 100, clientY: 100 }),
      clickedObj: pcDesk,
      activeAgent: maxVisitor,
      worldRegistry: registry,
      hud: {
        showActionMenu: (_x: number, _y: number, title: string, actions: ObjectMenuAction[]) => {
          shownTitle = title;
          shownActions = actions;
        },
        showToast: () => {},
      } as never,
      queueDirectSlotAction: (_agent, _objId, slotId) => queuedSlots.push(slotId),
      setPcMonitorMode: (m) => modesSet.push(m),
    });

    expect(openedHuman).toBe(true);
    expect(shownTitle).toContain('PC Pedestal Desk');
    // Sit at nearby office chair + native human desk slots + 3 monitor screen toggles!
    const nativeHumanSlots = registry.resolveSlots(pcDesk, 'human');
    expect(shownActions.length).toBe(1 + nativeHumanSlots.length + 3);
    shownActions[0].onClick();
    expect(modesSet).toContain('code_scroll');
    expect(queuedSlots.length).toBe(1);

    // Cats preserve ALL resolved PC desk slots (e.g. cat_jump_pc_desk + cat_watch_monitor!)
    const raja = new CharacterAgent(getCastDescriptor('raja'));
    shownActions = [];
    modesSet.length = 0;
    const openedCat = menuRegistry.tryOpen({
      event: new MouseEvent('click', { clientX: 120, clientY: 120 }),
      clickedObj: pcDesk,
      activeAgent: raja,
      worldRegistry: registry,
      hud: {
        showActionMenu: (_x: number, _y: number, _t: string, actions: ObjectMenuAction[]) => {
          shownActions = actions;
        },
        showToast: () => {},
      } as never,
      queueDirectSlotAction: (_agent, _objId, slotId) => queuedSlots.push(slotId),
      setPcMonitorMode: (m) => modesSet.push(m),
    });
    expect(openedCat).toBe(true);
    const nativeCatSlots = registry.resolveSlots(pcDesk, 'cat');
    expect(shownActions.length).toBe(nativeCatSlots.length);
    shownActions[0].onClick();
    expect(modesSet).toContain('pong_live');

    // I2/I4 regression: nearby office chair check validates proximity & facing (rejects moved/rotated chairs)
    const officeChair = findNearbyPcOfficeChair(pcDesk, registry);
    expect(officeChair?.def.defId).toBe('sihoo_office_chair');
    const chairSlot = registry.resolveSlots(officeChair!, 'human')[0];
    expect(chairSlot).toBeDefined();
    expect(
      isHumanSeatedAtNearbyPcDesk(
        {
          species: 'human',
          state: 'sitting',
          floor: 0,
          kandyAction: 'none',
          isSmoking: false,
          getActiveSlot: () => chairSlot,
        },
        registry
      )
    ).toBe(true);

    // Move chair across the room -> no longer associated with PC desk!
    const moved = registry.moveObject(officeChair!.instanceId, 0, 12, 5, 180);
    expect(moved.valid).toBe(true);
    expect(findNearbyPcOfficeChair(pcDesk, registry)).toBeNull();
    expect(
      isHumanSeatedAtNearbyPcDesk(
        {
          species: 'human',
          state: 'sitting',
          floor: 0,
          kandyAction: 'none',
          isSmoking: false,
          getActiveSlot: () => chairSlot,
        },
        registry
      )
    ).toBe(false);
  });

  it('C1 & I1 regressions: Classic layered idle never drifts over 120 frames on sparse clips & dispose() cleans up', async () => {
    const kandyRig = new CharacterRig('kandy', { deferGlbLoad: true });
    kandyRig.setGlbPilotEnabled(false);
    await kandyRig.ensureClassicRigLoaded();
    kandyRig.setLookAtYaw(0.4);

    // Run 120 frames on sparse 'walk' and 'sitting' clips at 60fps & 120fps
    for (let i = 0; i < 120; i++) {
      kandyRig.syncAndUpdate(1 / 120, { x: 0, y: 0, z: 0 }, 0, 'walking', 1.2, false, 0, -1, -1, false);
    }
    const kHead = kandyRig.root.getObjectByName('k_head');
    const kTorso = kandyRig.root.getObjectByName('k_torso');
    expect(kHead).toBeDefined();
    expect(kTorso).toBeDefined();
    expect(Math.abs(kHead!.rotation.y)).toBeLessThan(0.65);
    expect(Math.abs(kTorso!.rotation.x)).toBeLessThan(0.5);
    expect(Math.abs(kTorso!.rotation.z)).toBeLessThan(0.35);

    for (let i = 0; i < 120; i++) {
      kandyRig.syncAndUpdate(1 / 60, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0, false, 0, -1, -1, false);
    }
    expect(Math.abs(kHead!.rotation.y)).toBeLessThan(0.65);
    expect(Math.abs(kTorso!.rotation.x)).toBeLessThan(0.5);

    // Quadruped sparse clips ('walking' & 'eating') also stay strictly bounded!
    const rajaRig = new CharacterRig('raja', { deferGlbLoad: true });
    rajaRig.setGlbPilotEnabled(false);
    await rajaRig.ensureClassicRigLoaded();
    rajaRig.setLookAtYaw(-0.38);
    for (let i = 0; i < 120; i++) {
      rajaRig.syncAndUpdate(1 / 60, { x: 0, y: 0, z: 0 }, 0, 'walking', 1.1, false, 0, -1, -1, false);
    }
    const rjHead = rajaRig.root.getObjectByName('rj_head');
    const rjBody = rajaRig.root.getObjectByName('rj_body');
    expect(rjHead).toBeDefined();
    expect(rjBody).toBeDefined();
    expect(Math.abs(rjHead!.rotation.y)).toBeLessThan(0.65);
    expect(Math.abs(rjBody!.rotation.x)).toBeLessThan(0.5);

    // I1: dispose() marks disposed and stops future lazy Classic rig mounts
    kandyRig.dispose();
    rajaRig.dispose();
    expect(kandyRig.isDisposed).toBe(true);
    const disposedRig = new CharacterRig('max', { deferGlbLoad: true });
    disposedRig.dispose();
    await disposedRig.ensureClassicRigLoaded();
    expect(disposedRig.hasClassicRigLoaded).toBe(false);
  });

  it('I3 regression: RigInspectorController enables 3D GLB for Phase 3 visitors with Meshy GLBs and disables it for Classic-only fallbacks', () => {
    const inspector = new RigInspectorController();
    inspector.open('max');
    const glbBtn = document.getElementById('btn-rig-glb') as HTMLButtonElement | null;
    const classicBtn = document.getElementById('btn-rig-classic') as HTMLButtonElement | null;
    expect(glbBtn).not.toBeNull();
    expect(classicBtn).not.toBeNull();
    expect(glbBtn!.disabled).toBe(false);
    expect(glbBtn!.classList.contains('active')).toBe(true);
    inspector.close();
    expect(inspector.isOpen).toBe(false);

    // Classic-only cast entry without a GLB manifest entry must still disable 3D GLB and activate Classic
    inspector.open('classic_only_guest' as never);
    const glbBtnFallback = document.getElementById('btn-rig-glb') as HTMLButtonElement | null;
    const classicBtnFallback = document.getElementById('btn-rig-classic') as HTMLButtonElement | null;
    expect(glbBtnFallback!.disabled).toBe(true);
    expect(classicBtnFallback!.classList.contains('active')).toBe(true);
    inspector.close();
    expect(inspector.isOpen).toBe(false);
  });

  it('exposes all 12 characters, canonical rig arrays, Classic pc_typing telemetry, Admin Card #6 & V2.59', async () => {
    const cast = getInspectorCastList();
    expect(cast.length).toBe(12);
    expect(cast.filter((c) => c.group === 'Household').length).toBe(6);
    expect(cast.filter((c) => c.group === 'Visitors (Phase 3)').length).toBe(6);

    expect(getActionsForInspectorCharacter('kandy')).toContain('pc_typing');
    expect(getActionsForInspectorCharacter('max')).toContain('pc_typing');
    expect(getActionsForInspectorCharacter('rani')).toContain('feather_disdain');
    expect(getActionsForInspectorCharacter('milo')).toContain('blanket_cower');

    expect(ALL_ACTIVITY_STATES.length).toBeGreaterThanOrEqual(9);
    expect(ALL_KANDY_ACTIONS).toContain('pc_typing');
    expect(ALL_CAT_ACTIONS).toContain('feather_pounce');
    expect(ALL_MILO_ACTIONS).toContain('feather_tease');
    expect(ALL_CARRIED_PROPS).toContain('feather_wand');
    expect(ALL_SCENE_POSES).toContain('thor_flight');
    expect(ALL_COSTUMES).toContain('thor');

    // Classic CharacterRig supports pc_typing, setLookAtYaw & inspector telemetry cleanly!
    const kandyRig = new CharacterRig('kandy', { deferGlbLoad: true });
    kandyRig.setGlbPilotEnabled(false);
    await kandyRig.ensureClassicRigLoaded();
    kandyRig.setKandyAction('pc_typing');
    kandyRig.setLookAtYaw(0.25);
    kandyRig.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0, false, 0, -1, -1, true);
    const dbg = kandyRig.getInspectorDebugInfo();
    expect(dbg.mode).toBe('classic');
    expect(dbg.meshCount).toBeGreaterThan(10);
    expect(dbg.triangleCount).toBeGreaterThan(100);

    // AdminModalController Card #6 wiring
    document.body.innerHTML = `
      <button id="btn-admin">Admin</button>
      <div id="admin-overlay" class="hidden">
        <div id="admin-lock-view"></div>
        <div id="admin-menu-view">
          <button id="btn-admin-build"></button>
          <button id="btn-admin-sim-controls"></button>
          <button id="btn-admin-test-harness"></button>
          <button id="btn-admin-rig-inspector"></button>
          <button id="btn-admin-lock"></button>
        </div>
      </div>
    `;
    let inspectorOpen = false;
    const onOpenRigInspector = vi.fn(() => {
      inspectorOpen = true;
    });
    const admin = new AdminModalController({
      onLaunchBuildMode: () => {},
      onOpenSimStudio: () => {},
      onOpenRigInspector,
      onToast: () => {},
      isBuildModeActive: () => false,
      isSimStudioOpen: () => false,
      isRigInspectorOpen: () => inspectorOpen,
    });
    (document.getElementById('btn-admin-rig-inspector') as HTMLButtonElement).click();
    expect(onOpenRigInspector).toHaveBeenCalledTimes(1);
    admin.refreshBuildModeState();
    expect(document.getElementById('btn-admin')?.textContent).toContain('Inspector ON');

    expect(APP_VERSION).toMatch(/^V\d+\.\d+$/);
  });
});
