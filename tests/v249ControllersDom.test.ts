// @vitest-environment happy-dom
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReplaySessionController } from '../src/app/ReplaySessionController';
import { WorldInteractionController } from '../src/app/WorldInteractionController';
import { CORE_RESIDENT_IDS, getCastDescriptor } from '../src/config/castRegistry';
import { CharacterRig, type HouseholdCharacterId } from '../src/render/CharacterRig';
import { ActorRegistry } from '../src/sim/ActorRegistry';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { ReplayRecorder, type ReplayVfxSnapshot } from '../src/sim/ReplayRecorder';
import { MobileViewportController } from '../src/ui/MobileViewportController';

function setViewportMetrics(opts: {
  innerWidth: number;
  innerHeight: number;
  screenWidth?: number;
  screenHeight?: number;
  vvWidth?: number;
  vvHeight?: number;
  coarse?: boolean;
  portrait?: boolean;
}): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: opts.innerWidth });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: opts.innerHeight });
  Object.defineProperty(window, 'screen', {
    configurable: true,
    value: {
      width: opts.screenWidth ?? opts.innerWidth,
      height: opts.screenHeight ?? opts.innerHeight,
      orientation: {},
    },
  });
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: {
      width: opts.vvWidth ?? opts.innerWidth,
      height: opts.vvHeight ?? opts.innerHeight,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches:
        query.includes('pointer: coarse')
          ? Boolean(opts.coarse)
          : query.includes('orientation: portrait')
            ? Boolean(opts.portrait)
            : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
}

function mountMobileDom(): void {
  document.documentElement.className = '';
  document.body.innerHTML = `
    <button id="btn-mobile-chat"></button>
    <button id="btn-mobile-replay"><span id="mobile-replay-dot" class="hidden"></span></button>
    <button id="btn-mobile-controls"></button>
    <button id="btn-mobile-controls-close"></button>
    <button id="btn-mobile-cinema"></button>
    <button id="btn-mobile-cinema-restore"></button>
    <button id="btn-mobile-wall-cycle"></button>
    <button id="btn-mobile-fullscreen"></button>
    <button id="btn-mobile-admin"></button>
  `;
}

function mountReplayDom(): void {
  document.body.innerHTML = `
    <div id="replay-bar">
      <button id="btn-replay-back5"></button>
      <button id="btn-replay-play"></button>
      <button id="btn-replay-speed"></button>
      <input id="replay-slider" type="range" min="0" max="1000" value="1000" />
      <div id="replay-ticks"></div>
      <span id="replay-timecode"></span>
      <button id="btn-replay-live"></button>
      <button id="btn-replay-log"></button>
    </div>
    <div id="replay-log-panel" class="hidden">
      <div id="replay-log-filters"></div>
      <div id="replay-log-list"></div>
      <button id="btn-replay-log-close"></button>
    </div>
  `;
}

function makeBaseVfx(): ReplayVfxSnapshot {
  return {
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
}

afterEach(() => {
  document.documentElement.className = '';
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Track 4 (V2.49) — happy-dom Controller Tests', () => {
  it('MobileViewportController toggles DOM layout classes, protects iPad soft-keyboard layout, handles drawers, and cleans up on dispose()', () => {
    mountMobileDom();
    setViewportMetrics({
      innerWidth: 1440,
      innerHeight: 900,
      coarse: false,
      portrait: false,
    });

    const onSparkChat = vi.fn();
    const onViewportChanged = vi.fn();
    const onCycleWallMode = vi.fn(() => 'down' as const);
    const onOpenAdmin = vi.fn();

    const ctrl = new MobileViewportController({
      onSparkChat,
      onCycleWallMode,
      onOpenAdmin,
      onViewportChanged,
    });

    // Desktop leaves root completely untouched
    expect(ctrl.layout).toBe('desktop');
    expect(document.documentElement.classList.contains('mobile-touch')).toBe(false);

    // Portrait phone activates portrait gate
    setViewportMetrics({
      innerWidth: 390,
      innerHeight: 844,
      screenWidth: 390,
      screenHeight: 844,
      coarse: true,
      portrait: true,
    });
    // Recreate so matchMedia queries reflect the new touch device
    ctrl.dispose();

    const phoneCtrl = new MobileViewportController({
      onSparkChat,
      onCycleWallMode,
      onOpenAdmin,
      onViewportChanged,
    });
    expect(phoneCtrl.layout).toBe('portrait-blocked');
    expect(document.documentElement.classList.contains('mobile-portrait-gate')).toBe(true);

    // Rotate to Phone Landscape (844x390)
    setViewportMetrics({
      innerWidth: 844,
      innerHeight: 390,
      screenWidth: 844,
      screenHeight: 390,
      coarse: true,
      portrait: false,
    });
    phoneCtrl.dispose();

    const landCtrl = new MobileViewportController({
      onSparkChat,
      onCycleWallMode,
      onOpenAdmin,
      onViewportChanged,
    });
    expect(landCtrl.layout).toBe('phone-landscape');
    expect(document.documentElement.classList.contains('mobile-phone-landscape')).toBe(true);

    // Controls drawer, Cinema mode, Wall cycle, and Chat dismissal all work via real DOM clicks
    document.getElementById('btn-mobile-controls')!.click();
    expect(document.documentElement.classList.contains('mobile-controls-open')).toBe(true);

    document.getElementById('btn-mobile-chat')!.click();
    expect(onSparkChat).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains('mobile-controls-open')).toBe(false);

    document.getElementById('btn-mobile-cinema')!.click();
    expect(document.documentElement.classList.contains('mobile-cinema-mode')).toBe(true);

    document.getElementById('btn-mobile-wall-cycle')!.click();
    expect(onCycleWallMode).toHaveBeenCalledTimes(1);
    expect(document.getElementById('btn-mobile-wall-cycle')!.textContent).toContain('Down');

    landCtrl.dispose();

    // iPad soft-keyboard protection: screen is 1024x768, visualViewport shrinks to 1024x420
    setViewportMetrics({
      innerWidth: 1024,
      innerHeight: 768,
      screenWidth: 1024,
      screenHeight: 768,
      vvWidth: 1024,
      vvHeight: 420,
      coarse: true,
      portrait: false,
    });
    const ipadCtrl = new MobileViewportController({
      onSparkChat,
      onCycleWallMode,
      onOpenAdmin,
      onViewportChanged,
    });
    expect(ipadCtrl.layout).toBe('tablet-landscape');
    expect(document.documentElement.classList.contains('mobile-tablet-landscape')).toBe(true);

    // Verify dispose() detaches window resize listener cleanly
    onViewportChanged.mockClear();
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb) => {
        cb(0);
        return 1;
      });
    ipadCtrl.dispose();
    window.dispatchEvent(new Event('resize'));
    expect(onViewportChanged).not.toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('WorldInteractionController handles real DOM pointer releases, multi-touch pinch, window blur recovery, and keyboard shortcuts', () => {
    const canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 }) as DOMRect;
    document.body.appendChild(canvas);
    const host = document.createElement('div');
    document.body.appendChild(host);

    const hideObjectMenu = vi.fn();
    const showToast = vi.fn();
    const setFloorModeActive = vi.fn();
    const setFloorMode = vi.fn();
    const setFloorFocus = vi.fn();
    const togglePlayPause = vi.fn();
    const stepBack5s = vi.fn();
    const stepForward5s = vi.fn();
    const exitReplayMode = vi.fn();
    const onCanvasPointerDown = vi.fn();

    const replaySessionMock = {
      isReplayMode: false,
      togglePlayPause,
      stepBack5s,
      stepForward5s,
      exitReplayMode,
    };

    const controller = new WorldInteractionController({
      host,
      renderer: { domElement: canvas, setSize: vi.fn() } as unknown as THREE.WebGLRenderer,
      dollhouse: {
        getFloorMode: () => 'both',
        setFloorMode,
        floorPickPlanes: [new THREE.Object3D(), new THREE.Object3D()],
        walls: {
          floorGroups: [new THREE.Group(), new THREE.Group()],
          exteriorDoorPickTargets: [],
        },
        garden: { bmwCar: { root: new THREE.Group() } },
      } as never,
      cameraRig: {
        camera: new THREE.PerspectiveCamera(),
        resize: vi.fn(),
        setFloorFocus,
      } as never,
      furnitureCutaway: { isFaded: () => false } as never,
      navGrid: { getCell: () => null } as never,
      worldRegistry: { getAll: () => [] } as never,
      furnitureMeshes: new Map(),
      propManager: {} as never,
      buildTool: { active: false, isHoldingAnything: false } as never,
      hud: { hideObjectMenu, showToast, setFloorModeActive } as never,
      rigs: new Map(),
      agents: [],
      agentById: {} as never,
      activityAgents: {} as never,
      petDirector: {} as never,
      activityDirector: {} as never,
      activityCallbacks: {} as never,
      setSceneDirector: { isCameraLocked: false, isSceneActive: false } as never,
      setSceneCallbacks: {} as never,
      replaySession: replaySessionMock as never,
      manualActionQueue: {} as never,
      getSelectedAgentId: () => 'kandy',
      toggleBuildMode: vi.fn(),
      onCanvasPointerDown,
    });

    // 1. Two-finger pinch where 2nd finger releases off-canvas (on window): MUST NOT trigger tap AND MUST NOT lock out next tap!
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 })
    );
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 100 })
    );
    expect(onCanvasPointerDown).toHaveBeenCalledTimes(2);
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 2, pointerType: 'touch', clientX: 240, clientY: 100 })
    );
    canvas.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 100,
        clientY: 100,
        bubbles: true,
      })
    );
    expect(hideObjectMenu).not.toHaveBeenCalled();

    // 2. Subsequent clean single-finger tap works immediately (proving no stuck pointer lockout!)
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 3, pointerType: 'touch', clientX: 150, clientY: 150 })
    );
    canvas.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 3,
        pointerType: 'touch',
        clientX: 154,
        clientY: 152,
        bubbles: true,
      })
    );
    expect(hideObjectMenu).toHaveBeenCalledTimes(1);

    // 3. Pointer down followed by window blur clears active pointers cleanly
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 4, pointerType: 'touch', clientX: 100, clientY: 100 })
    );
    window.dispatchEvent(new Event('blur'));
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { pointerId: 5, pointerType: 'mouse', clientX: 200, clientY: 200 })
    );
    canvas.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 5,
        pointerType: 'mouse',
        button: 0,
        clientX: 201,
        clientY: 201,
        bubbles: true,
      })
    );
    expect(hideObjectMenu).toHaveBeenCalledTimes(2);

    // 4. Keyboard shortcuts: Space, [, ], 1/2/3, Escape out of Replay, and ignore inside <input>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(togglePlayPause).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '[' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ']' }));
    expect(stepBack5s).toHaveBeenCalledTimes(1);
    expect(stepForward5s).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect(setFloorMode).toHaveBeenCalledWith('downstairs');
    expect(setFloorFocus).toHaveBeenCalledWith('downstairs');

    replaySessionMock.isReplayMode = true;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(exitReplayMode).toHaveBeenCalledTimes(1);

    // Input typing MUST NOT trigger shortcuts
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(togglePlayPause).toHaveBeenCalledTimes(1);

    // dispose() cleans up window listeners
    controller.dispose();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(togglePlayPause).toHaveBeenCalledTimes(1);
  });

  it('ReplaySessionController + ReplayBarController DOM handle sparse visitor arrival, soft-pause guard, scrubbing, and Live exit', () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline test'));
    mountReplayDom();

    const actorRegistry = new ActorRegistry();
    const rigs = new Map<HouseholdCharacterId, CharacterRig>();
    const agentsById = {} as Record<HouseholdCharacterId, CharacterAgent>;

    for (const id of CORE_RESIDENT_IDS) {
      const desc = getCastDescriptor(id);
      const agent = new CharacterAgent({
        id: desc.id,
        displayName: desc.displayName,
        species: desc.species,
        startTile: desc.startTile,
        maxSpeed: desc.maxSpeed,
        radius: desc.radius,
        energyLevel: desc.energyLevel,
      });
      const rig = new CharacterRig(id, { deferGlbLoad: true });
      agentsById[id] = agent;
      rigs.set(id, rig);
      actorRegistry.register({ descriptor: desc, agent, rig });
    }
    const gingerDesc = getCastDescriptor('ginger');
    const gingerAgent = new CharacterAgent({
      id: 'ginger',
      displayName: gingerDesc.displayName,
      species: gingerDesc.species,
      startTile: gingerDesc.startTile,
      maxSpeed: gingerDesc.maxSpeed,
      radius: gingerDesc.radius,
      energyLevel: gingerDesc.energyLevel,
    });
    const gingerRig = new CharacterRig('ginger', { deferGlbLoad: true });
    actorRegistry.register({ descriptor: gingerDesc, agent: gingerAgent, rig: gingerRig });

    const replayRecorder = new ReplayRecorder(60, 10);
    const liveVfxState = makeBaseVfx();
    const host = document.createElement('div');
    const setBmwRoofReplayPose = vi.fn();

    const session = new ReplaySessionController({
      host,
      renderer: { render: vi.fn() } as unknown as THREE.WebGLRenderer,
      dollhouse: {
        scene: new THREE.Scene(),
        getFloorMode: () => 'both',
        getWallMode: () => 'auto',
        getBmwRoofProgress: () => 0.4,
        setBmwRoofReplayPose,
        update: vi.fn(),
        setDoorOpen: vi.fn(),
        setCatFlapOpen: vi.fn(),
        setBathroomTapVFX: vi.fn(),
        setKitchenTapVFX: vi.fn(),
        setToiletPeeVFX: vi.fn(),
        setBathroomTPMessVFX: vi.fn(),
        setRedLaserDotVFX: vi.fn(),
        setMagicMirrorVFX: vi.fn(),
        setGardenBirdState: vi.fn(),
        setGardenSquirrelState: vi.fn(),
        setThorLightning: vi.fn(),
        setOlympusVFX: vi.fn(),
        setRajaSpeedVFX: vi.fn(),
        setRajaFlamesLevel: vi.fn(),
        setParkedBookVFX: vi.fn(),
        setKitchenMealVFX: vi.fn(),
        setDirtySinkVFX: vi.fn(),
        setBillieShieldVFX: vi.fn(),
        setMiloFlightVFX: vi.fn(),
        setMiloLaserVFX: vi.fn(),
        setTugRopeVFX: vi.fn(),
        setPoliceLightState: vi.fn(),
      } as never,
      cameraRig: { camera: new THREE.PerspectiveCamera(), update: vi.fn() } as never,
      furnitureCutaway: { update: vi.fn() } as never,
      worldRegistry: { getAll: () => [] } as never,
      furnitureMeshes: new Map(),
      buildTool: { holdingId: null } as never,
      propManager: {
        getReplaySnapshots: () => [],
        applyReplaySnapshots: vi.fn(),
        update: vi.fn(),
      } as never,
      speechOverlay: {
        enterReplayMode: vi.fn(),
        exitReplayMode: vi.fn(),
        applyReplaySnapshot: vi.fn(),
        setCutsceneTranslucent: vi.fn(),
        getActiveBubbleSnapshots: () => [],
        getSleepBubbleSnapshots: () => [],
        update: vi.fn(),
      } as never,
      soundEngine: { isPoliceSirenActive: false, setPoliceSirenActive: vi.fn() } as never,
      hud: { hideObjectMenu: vi.fn(), showToast: vi.fn(), updateAgentStatuses: vi.fn() } as never,
      replayRecorder,
      petDirector: { isEnergeticZoomies: () => false } as never,
      activityDirector: { isGingerVisible: false } as never,
      setSceneDirector: {
        isCameraLocked: false,
        isGingerSceneVisible: false,
        isMiloLaserVFXActive: false,
        releaseCamera: vi.fn(),
      } as never,
      setSceneCallbacks: {
        setCabinetMjolnirVisible: vi.fn(),
        setCounterKettleVisible: vi.fn(),
      } as never,
      rigs,
      gingerRig,
      agentsById,
      gingerAgent,
      actorRegistry,
      liveVfxState,
    });

    // Record 2 frames BEFORE Max arrives
    session.recordLiveFrame(0.1, false);
    session.recordLiveFrame(0.1, false);
    expect(replayRecorder.frameCount).toBe(2);

    // Soft-paused frame MUST NOT push a duplicate frame into the DVR ring buffer
    session.recordLiveFrame(0.1, true);
    expect(replayRecorder.frameCount).toBe(2);

    // Now Max arrives dynamically in ActorRegistry and we record 2 more frames
    const maxDesc = getCastDescriptor('max');
    const maxAgent = new CharacterAgent({
      id: 'max',
      displayName: maxDesc.displayName,
      species: maxDesc.species,
      startTile: { floor: 0, x: 20, z: 5 },
      maxSpeed: maxDesc.maxSpeed,
      radius: maxDesc.radius,
      energyLevel: maxDesc.energyLevel,
    });
    const maxRig = new CharacterRig('max', { deferGlbLoad: true });
    actorRegistry.register({ descriptor: maxDesc, agent: maxAgent, rig: maxRig });

    session.recordLiveFrame(0.1, false);
    session.recordLiveFrame(0.1, false);
    expect(replayRecorder.frameCount).toBe(4);

    // Scrub slider to the earliest recorded frame (before Max arrived!) via real DOM input event
    const slider = document.getElementById('replay-slider') as HTMLInputElement;
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(session.isReplayMode).toBe(true);

    session.renderReplayTick(0.016);
    expect(maxRig.root.visible).toBe(false);
    expect(rigs.get('kandy')!.root.visible).toBe(true);
    expect(setBmwRoofReplayPose).toHaveBeenCalledWith(0.4);

    // Scrub slider near the end (after Max arrived!) -> Max becomes visible again!
    slider.value = '900';
    slider.dispatchEvent(new Event('input'));
    session.renderReplayTick(0.016);
    expect(maxRig.root.visible).toBe(true);

    // Click Live button in DOM -> exits Replay Mode, releases visual roof override, sets live snap flag
    document.getElementById('btn-replay-live')!.click();
    expect(session.isReplayMode).toBe(false);
    expect(session.consumePendingLiveSnap()).toBe(true);
    expect(setBmwRoofReplayPose).toHaveBeenLastCalledWith(null);
  });
});
