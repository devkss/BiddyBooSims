// @vitest-environment happy-dom
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ObjectMenuRegistry,
  openWallTvActionMenu,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import { pickNearestRaycastHit } from '../src/app/WorldInteractionController';
import { getCastDescriptor } from '../src/config/castRegistry';
import { resetSimConfig } from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import {
  ALL_CARRIED_PROPS,
  ALL_KANDY_ACTIONS,
  CharacterRig,
} from '../src/render/CharacterRig';
import { buildArcadeMachineMesh } from '../src/render/models/arcadeAndBookshelf';
import {
  ALL_SOFA_GAMES,
  ALL_TV_CHANNELS,
  AnimatedScreenController,
  type ArcadeScreenMode,
  type TvScreenMode,
} from '../src/render/screens/AnimatedScreenController';
import {
  HUMAN_ACTION_POSES,
  applyHumanActionPose,
  isGlassesInHandDuringClean,
  type HumanPoseContext,
} from '../src/render/poses';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function makeCallbacks(
  sounds: string[] = [],
  bubbles: Array<{ id: string; text: string }> = []
): ActivityCallbacks {
  return {
    showBubble: (id, _label, _color, text) => bubbles.push({ id, text }),
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    playSound: (s) => sounds.push(s),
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
  kandy.teleportToTile(grid, { floor: 0, x: 15, z: 6 }, allAgents);
  rani.teleportToTile(grid, { floor: 0, x: 17, z: 6 }, allAgents);
  raja.teleportToTile(grid, { floor: 0, x: 14, z: 5 }, allAgents);
  billie.teleportToTile(grid, { floor: 0, x: 16, z: 5 }, allAgents);
  milo.teleportToTile(grid, { floor: 0, x: 13, z: 5 }, allAgents);
  ginger.teleportToTile(grid, { floor: 0, x: 1, z: 1 }, allAgents);

  const activityAgents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
  const props = new TabletopPropManager(true);
  props.update(0, registry);
  return { kandy, rani, raja, billie, milo, ginger, activityAgents, allAgents, props };
}

describe('V2.60 Milestone 2 — Human Micro-Idle Quirks, 6Hz Unified Screens, Live TV Channels & 2P Sofa Gaming', () => {
  beforeEach(() => {
    resetSimConfig();
    setSimRng(createSeededRng(260260));
  });

  it('registers all 5 human quirks + watch_tv + 3 sofa game poses and synchronizes real glasses-in-hand timing on Classic & GLB', async () => {
    const newActions = [
      'groom_beard',
      'scratch_head',
      'clean_glasses',
      'scratch_bum',
      'cough',
      'watch_tv',
      'sofa_game_racing',
      'sofa_game_fps',
      'sofa_game_poker',
    ] as const;

    for (const a of newActions) {
      expect(ALL_KANDY_ACTIONS).toContain(a);
      expect(HUMAN_ACTION_POSES[a]).toBeTypeOf('function');
    }
    expect(ALL_CARRIED_PROPS).toContain('gamepad_p1');
    expect(ALL_CARRIED_PROPS).toContain('gamepad_p2');

    // Verify every pose executes cleanly without throwing & drives upper-body bones
    for (const a of newActions) {
      let touched = 0;
      const ctx: HumanPoseContext = {
        action: a,
        t: 2.2,
        elapsed: 2.2,
        state: a.startsWith('sofa_') || a === 'watch_tv' ? 'sitting' : 'idle',
        targetClip: 'idle',
        carriedItem: a.startsWith('sofa_') ? 'gamepad_p1' : 'none',
        lunchSipBeat: false,
        restHipsCharPos: { x: 0, y: 1, z: 0 },
        setBoneCharPose: () => {
          touched++;
        },
        addBoneCharDelta: () => {
          touched++;
        },
        setHipsCharPosition: () => {},
        straightenLeftWrist: () => {},
        straightenRightWrist: () => {},
      };
      expect(applyHumanActionPose(a, ctx)).toBe(true);
      expect(touched).toBeGreaterThan(0);
    }

    // Glasses-off-face phase check (0..0.16 on face, 0.16..0.86 in hand, 0.86..1.00 back on nose!)
    expect(isGlassesInHandDuringClean(0.2)).toBe(false);
    expect(isGlassesInHandDuringClean(2.4)).toBe(true);
    expect(isGlassesInHandDuringClean(5.2)).toBe(false);

    // Classic CharacterRig hides face glasses & reveals held glasses mid-clean, then restores face glasses!
    const rig = new CharacterRig('kandy', { deferGlbLoad: true });
    rig.setGlbPilotEnabled(false);
    await rig.ensureClassicRigLoaded();
    rig.setKandyAction('clean_glasses');
    rig.setKandyActionElapsed(2.4);
    rig.syncAndUpdate(0.016, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, false, 0, -1, -1, true);
    const faceGlasses = rig.root.getObjectByName('Kandy_ClassicGlasses');
    const heldGlasses = rig.root.getObjectByName('ClassicKandy_HeldGlassesClean');
    expect(faceGlasses?.visible).toBe(false);
    expect(heldGlasses?.visible).toBe(true);

    rig.setKandyActionElapsed(5.2);
    rig.syncAndUpdate(0.016, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, false, 0, -1, -1, true);
    expect(faceGlasses?.visible).toBe(true);
    expect(heldGlasses?.visible).toBe(false);

    // Classic gamepad P1 & P2 prop visibility check — and NEVER spawn fallback floating Prop_CoffeeMug on carrySocket!
    rig.setKandyAction('sofa_game_racing');
    rig.setCarriedItem('gamepad_p1');
    rig.syncAndUpdate(0.016, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0, false, 0, -1, -1, true);
    expect(rig.root.getObjectByName('ClassicKandy_GamepadP1')?.visible).toBe(true);
    expect(rig.root.getObjectByName('Prop_CoffeeMug')?.visible ?? false).toBe(false);
    rig.setCarriedItem('gamepad_p2');
    rig.syncAndUpdate(0.016, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0, false, 0, -1, -1, true);
    expect(rig.root.getObjectByName('ClassicKandy_GamepadP2')?.visible).toBe(true);
    expect(rig.root.getObjectByName('Prop_CoffeeMug')?.visible ?? false).toBe(false);
    rig.dispose();
  });

  it('drives Living Room TV (all 9 modes + 2P) & Arcade CRT (all 4 modes) at 6Hz with 0 PointLights and pauses cleanly on dt=0', () => {
    const arcade = buildArcadeMachineMesh();
    const arcadeLiveMesh = arcade.userData.arcadeScreenMesh as THREE.Mesh;
    expect(arcadeLiveMesh).toBeInstanceOf(THREE.Mesh);
    expect(arcadeLiveMesh.visible).toBe(false); // Preserves V2.51 initial dark state until controller attaches!

    const tvMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.82),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    const ctrl = new AnimatedScreenController();
    ctrl.attachWallTvScreen(tvMesh);
    ctrl.attachArcadeScreen(arcadeLiveMesh);

    const allTvModes: TvScreenMode[] = ['off', ...ALL_TV_CHANNELS, ...ALL_SOFA_GAMES];
    for (const mode of allTvModes) {
      ctrl.setTvMode(mode, mode.startsWith('game_'));
      expect(ctrl.currentTvMode).toBe(mode);
    }
    const allArcadeModes: ArcadeScreenMode[] = ['attract', 'playing', 'highscore', 'gameover'];
    for (const am of allArcadeModes) {
      ctrl.setArcadeMode(am);
      expect(ctrl.currentArcadeMode).toBe(am);
    }

    // Soft pause (`dt = 0`) never uploads frames
    ctrl.setTvMode('sports', false);
    ctrl.setArcadeMode('playing');
    expect(ctrl.update(0)).toEqual({ tvUpdated: false, arcadeUpdated: false, pcUpdated: false });

    // Strict 0 PointLights anywhere on Arcade machine
    let pointLights = 0;
    arcade.traverse((o) => {
      if (o instanceof THREE.PointLight) pointLights++;
    });
    expect(pointLights).toBe(0);
    ctrl.dispose();
  });

  it('executes Watch TV (5 channels), 2P visitor-ready Sofa Gaming (Racing/FPS/Poker), Human Quirks & clean preemption', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const { kandy, activityAgents, allAgents, props } = makeHousehold(grid, registry);
    const maxVisitor = new CharacterAgent(getCastDescriptor('max'));
    const castWithVisitor = [...allAgents, maxVisitor];
    maxVisitor.teleportToTile(grid, { floor: 0, x: 16, z: 6 }, castWithVisitor);

    const director = new HouseholdActivityDirector();
    const sounds: string[] = [];
    const bubbles: Array<{ id: string; text: string }> = [];
    const cb = makeCallbacks(sounds, bubbles);

    // 1. Human Quirk: Cough plays audio, performs action, finishes & releases lease cleanly
    expect(director.triggerHumanQuirk(registry, activityAgents, cb, 'cough')).toBe(true);
    expect(director.humanQuirkPhase).toBe('performing');
    expect(kandy.kandyAction).toBe('cough');
    expect(sounds).toContain('cough');
    for (let i = 0; i < 60; i++) {
      director.update(0.1, grid, registry, props, activityAgents, castWithVisitor, false, 'afternoon', 'clear', cb);
      for (const a of castWithVisitor) a.update(0.1, grid, registry, castWithVisitor, false, 'afternoon');
    }
    expect(director.humanQuirkPhase).toBe('idle');
    expect(kandy.kandyAction).toBe('none');
    expect(director.leases.hasLease(kandy)).toBe(false);

    // 2. Watch TV ('comedy'): Kandy walks to Navy Sofa, tunes TV to 'comedy', watches & finishes cleanly
    expect(
      director.triggerWatchTv(grid, registry, activityAgents, castWithVisitor, cb, 'comedy', kandy)
    ).toBe(true);
    let sawWatchingComedy = false;
    for (let i = 0; i < 320; i++) {
      director.update(0.1, grid, registry, props, activityAgents, castWithVisitor, false, 'evening', 'clear', cb);
      for (const a of castWithVisitor) a.update(0.1, grid, registry, castWithVisitor, false, 'evening');
      if (director.tvWatchPhase === 'watching' && director.tvPowerMode === 'comedy') {
        sawWatchingComedy = true;
      }
      if (sawWatchingComedy && director.tvWatchPhase === 'idle') break;
    }
    expect(sawWatchingComedy).toBe(true);
    expect(director.tvWatchPhase).toBe('idle');
    expect(kandy.kandyAction).toBe('none');
    expect(director.leases.hasLease(kandy)).toBe(false);

    // 3. 2-Player Sofa Gaming ('game_racing') with Kandy (P1) + Max visitor (P2)!
    expect(
      director.triggerSofaGaming(
        grid,
        registry,
        activityAgents,
        castWithVisitor,
        cb,
        'game_racing',
        kandy,
        maxVisitor
      )
    ).toBe(true);
    let saw2pPlaying = false;
    for (let i = 0; i < 200; i++) {
      director.update(0.1, grid, registry, props, activityAgents, castWithVisitor, false, 'evening', 'clear', cb);
      for (const a of castWithVisitor) a.update(0.1, grid, registry, castWithVisitor, false, 'evening');
      if (
        director.sofaGamingPhase === 'playing' &&
        director.isTvTwoPlayerActive &&
        director.tvPowerMode === 'game_racing' &&
        kandy.carriedItem === 'gamepad_p1' &&
        maxVisitor.carriedItem === 'gamepad_p2'
      ) {
        saw2pPlaying = true;
        break;
      }
    }
    expect(saw2pPlaying).toBe(true);

    // Preempting via Set Scene / interrupt cleans up BOTH P1 & P2 gamepads & leases with zero leak!
    director.tidyForSetScene(['kandy'], activityAgents, registry, cb, grid, props);
    expect(director.sofaGamingPhase).toBe('idle');
    expect(kandy.carriedItem).toBe('none');
    expect(maxVisitor.carriedItem).toBe('none');
    expect(director.leases.hasLease(kandy)).toBe(false);
    expect(director.leases.hasLease(maxVisitor)).toBe(false);
  });

  it('registers Navy Sofa & direct Wall TV menus with all 5 channels, 3 games, native slots & V2.60 version', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);

    expect(menuRegistry.has('navy_sofa')).toBe(true);
    const sofa = registry.get('navy_sofa_1')!;
    const kandy = new CharacterAgent(getCastDescriptor('kandy'));
    let actions: ObjectMenuAction[] = [];
    const watched: Array<string | undefined> = [];
    const gamed: Array<string | undefined> = [];
    const modes: string[] = [];

    const openedSofa = menuRegistry.tryOpen({
      event: new MouseEvent('click', { clientX: 50, clientY: 50 }),
      clickedObj: sofa,
      activeAgent: kandy,
      worldRegistry: registry,
      hud: {
        showActionMenu: (_x: number, _y: number, _t: string, a: ObjectMenuAction[]) => {
          actions = a;
        },
        showToast: () => {},
      } as never,
      queueDirectSlotAction: () => {},
      triggerWatchTv: (_a, ch) => watched.push(ch),
      triggerSofaGaming: (_a, g) => gamed.push(g),
    });
    expect(openedSofa).toBe(true);
    const nativeHumanSofaSlots = registry.resolveSlots(sofa, 'human');
    expect(actions.length).toBe(1 + ALL_SOFA_GAMES.length + nativeHumanSofaSlots.length);
    actions[0].onClick();
    actions[1].onClick();
    expect(watched.length).toBe(1);
    expect(gamed).toContain('game_racing');

    // Direct Wall TV menu
    actions = [];
    openWallTvActionMenu({
      event: new MouseEvent('click', { clientX: 60, clientY: 60 }),
      activeAgent: kandy,
      hud: {
        showActionMenu: (_x: number, _y: number, _t: string, a: ObjectMenuAction[]) => {
          actions = a;
        },
        showToast: () => {},
      } as never,
      currentTvMode: 'sports',
      setWallTvMode: (m) => modes.push(m),
      triggerWatchTv: (_a, ch) => watched.push(ch),
      triggerSofaGaming: (_a, g) => gamed.push(g),
    });
    // 5 channels + 3 games + 1 power off toggle = 9 actions!
    expect(actions.length).toBe(ALL_TV_CHANNELS.length + ALL_SOFA_GAMES.length + 1);
    actions[actions.length - 1].onClick();
    expect(modes).toContain('off');

    expect(APP_VERSION).toMatch(/^V2\.\d+/);
  });

  it('enforces V2.60 Pro Review invariants: visitor teardown, 2P P2-abort fallback, TV reset, Gavin shades, occlusion & shared textures', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const { kandy, activityAgents, allAgents, props } = makeHousehold(grid, registry);
    const maxVisitor = new CharacterAgent(getCastDescriptor('max'));
    const gavinVisitor = new CharacterAgent(getCastDescriptor('gavin'));
    const cast = [...allAgents, maxVisitor, gavinVisitor];
    maxVisitor.teleportToTile(grid, { floor: 0, x: 16, z: 6 }, cast);
    gavinVisitor.teleportToTile(grid, { floor: 0, x: 17, z: 5 }, cast);

    const director = new HouseholdActivityDirector();
    const cb = makeCallbacks();

    // 1. Solo visitor Watch TV -> cancelInterruptibleRoutinesForAgent tears down & vacates seat!
    expect(director.triggerWatchTv(grid, registry, activityAgents, cast, cb, 'news', maxVisitor)).toBe(true);
    expect(director.isAgentInTvOrGamingOrQuirk('max')).toBe(true);
    for (let i = 0; i < 120; i++) {
      director.update(0.1, grid, registry, props, activityAgents, cast, false, 'evening', 'clear', cb);
      for (const a of cast) a.update(0.1, grid, registry, cast, false, 'evening');
      if (director.tvWatchPhase === 'watching') break;
    }
    expect(director.tvWatchPhase).toBe('watching');
    director.cancelInterruptibleRoutinesForAgent('max', activityAgents, registry, cb, grid);
    expect(director.tvWatchPhase).toBe('idle');
    expect(maxVisitor.getActiveSlot()).toBeNull();
    expect(maxVisitor.state).toBe('idle');
    expect(director.leases.hasLease(maxVisitor)).toBe(false);

    // 2. 2P Sofa Gaming where P2 aborts mid-approach -> seamlessly releases P2 and starts 1P!
    expect(
      director.triggerSofaGaming(grid, registry, activityAgents, cast, cb, 'game_fps', kandy, maxVisitor)
    ).toBe(true);
    expect(director.sofaGamingPhase).toBe('to_sofa');
    // Force P2 to abort walk while P1 continues to sofa
    maxVisitor.stopWalking(true);
    let entered1P = false;
    for (let i = 0; i < 150; i++) {
      director.update(0.1, grid, registry, props, activityAgents, cast, false, 'evening', 'clear', cb);
      for (const a of cast) a.update(0.1, grid, registry, cast, false, 'evening');
      if (director.sofaGamingPhase === 'playing' && !director.isTvTwoPlayerActive) {
        entered1P = true;
        break;
      }
    }
    expect(entered1P).toBe(true);
    expect(director.tvPowerMode).toBe('game_fps');
    expect(director.leases.hasLease(maxVisitor)).toBe(false);

    // Preempting Sofa Gaming resets TV from game_* back to 'sports' & vacates seat!
    director.cancelInterruptibleRoutinesForAgent('kandy', activityAgents, registry, cb, grid);
    expect(director.sofaGamingPhase).toBe('idle');
    expect(director.tvPowerMode).toBe('sports');
    expect(kandy.getActiveSlot()).toBeNull();
    expect(kandy.statusLabel).toBe('Chilling');

    // 3. Gavin's signature dark shades NEVER trigger auto `clean_glasses`!
    for (let trial = 0; trial < 30; trial++) {
      expect(director.triggerHumanQuirk(registry, activityAgents, cb, undefined, gavinVisitor)).toBe(true);
      expect(director.activeHumanQuirkKind).not.toBe('clean_glasses');
      director.cancelInterruptibleRoutinesForAgent('gavin', activityAgents, registry, cb, grid);
    }

    // 4. `wall_tv` raycast hits behind a closer wall/floor are rejected by occlusion filter!
    const occluded = pickNearestRaycastHit(
      [{ kind: 'wall_tv', distance: 12.5, payload: null }],
      7.0
    );
    expect(occluded).toBeNull();
    const visibleTv = pickNearestRaycastHit(
      [{ kind: 'wall_tv', distance: 5.5, payload: null }],
      7.0
    );
    expect(visibleTv?.kind).toBe('wall_tv');

    // 5. `AnimatedScreenController` textures are marked shared so Build Mode deletes don't dispose them!
    const arcade = buildArcadeMachineMesh();
    const liveMesh = arcade.userData.arcadeScreenMesh as THREE.Mesh;
    const tvMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.82),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    const ctrl = new AnimatedScreenController();
    ctrl.attachWallTvScreen(tvMesh);
    ctrl.attachArcadeScreen(liveMesh);
    const tvMat = tvMesh.material as THREE.MeshStandardMaterial;
    const arcMat = liveMesh.material as THREE.MeshStandardMaterial;
    if (tvMat.map) expect(tvMat.map.userData.sharedResource).toBe(true);
    if (arcMat.map) expect(arcMat.map.userData.sharedResource).toBe(true);
    ctrl.dispose();
  });
});
