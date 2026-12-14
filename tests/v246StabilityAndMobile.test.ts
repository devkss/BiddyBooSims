import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import indexHtmlRaw from '../index.html?raw';
import manifestRaw from '../public/manifest.json?raw';
import { SoundEngine } from '../src/audio/SoundEngine';
import { GardenEnvironment } from '../src/render/GardenEnvironment';
import { disposeObject3D } from '../src/render/resourceManager';
import { ManualActionQueue } from '../src/app/ManualActionQueue';
import {
  PointerGestureTracker,
  isSubtreeVisible,
  pickNearestRaycastHit,
} from '../src/app/WorldInteractionController';
import {
  classifyViewportLayout,
  computeSafeMenuPads,
} from '../src/ui/MobileViewportController';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createMiniHouse() {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 5, z: 5 }, // Kitchen (so Milo teddy in Living Room is allowed)
    maxSpeed: 1.75,
    radius: 0.24,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 19, z: 6 },
    maxSpeed: 1.32,
    radius: 0.16,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 16, z: 5 },
    maxSpeed: 2.05,
    radius: 0.16,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 6, z: 5 },
    maxSpeed: 1.15,
    radius: 0.18,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 15, z: 4 },
    maxSpeed: 2.15,
    radius: 0.14,
  });
  const agents: ActivityAgents = { kandy, rani, raja, billie, milo };
  const allAgents = [kandy, rani, raja, billie, milo];
  const director = new HouseholdActivityDirector();
  director.syncHomePositions(world);
  const petDirector = new PetBehaviorDirector();
  const callbacks: ActivityCallbacks = {
    showBubble: () => {},
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
  };
  return { grid, world, agents, allAgents, director, petDirector, callbacks };
}

describe('V2.46 Track 1 — Stability & Mobile Quick-Wins', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('Task 1a: ManualActionQueue drops stale/impossible actions immediately and never spins 60Hz on execute() failure', () => {
    const queue = new ManualActionQueue();
    let droppedCount = 0;
    let execCalls = 0;

    // 1. Immediate evaluate() -> 'drop' on submit never queues
    const r1 = queue.submit({
      channel: 'kandy',
      label: 'Stale Let Rani In',
      agentIds: ['kandy'],
      evaluate: () => 'drop',
      execute: () => {
        execCalls++;
        return true;
      },
      onDropped: () => {
        droppedCount++;
      },
    });
    expect(r1.status).toBe('dropped');
    expect(execCalls).toBe(0);
    expect(droppedCount).toBe(1);
    expect(queue.hasPendingFor('kandy')).toBe(false);

    // 2. When evaluate() -> 'ready' but execute() returns false, drops after 1 attempt (never poisons channel!)
    const r2 = queue.submit({
      channel: 'milo',
      label: 'Blocked Walk',
      agentIds: ['milo'],
      evaluate: () => 'ready',
      execute: () => {
        execCalls++;
        return false;
      },
      onDropped: () => {
        droppedCount++;
      },
    });
    expect(r2.status).toBe('dropped');
    expect(execCalls).toBe(1);
    expect(droppedCount).toBe(2);
    expect(queue.hasPendingFor('milo')).toBe(false);

    // 3. Queued item whose evaluate() later flips from 'wait' -> 'drop' evicts cleanly so next item runs!
    let raniStillOutside = false;
    let secondRan = false;
    queue.submit({
      channel: 'kandy',
      label: 'Wait then drop',
      agentIds: ['kandy'],
      evaluate: () => (raniStillOutside ? 'ready' : 'wait'),
      execute: () => true,
      onDropped: () => {
        droppedCount++;
      },
    });
    // Replace condition to stale ('drop') via separate item test
    const q2 = new ManualActionQueue();
    let stage: 'wait' | 'drop' = 'wait';
    q2.submit({
      channel: 'kandy',
      label: 'Stale Waiter',
      agentIds: ['kandy'],
      evaluate: () => stage,
      execute: () => true,
      onDropped: () => {
        droppedCount++;
      },
    });
    q2.submit({
      channel: 'kandy',
      label: 'Follow-up Coffee',
      agentIds: ['kandy'],
      evaluate: () => 'ready',
      execute: () => {
        secondRan = true;
        return true;
      },
    });
    expect(q2.getPendingCount('kandy')).toBe(2);
    stage = 'drop';
    q2.update(0.05);
    expect(secondRan).toBe(true);
    expect(q2.hasPendingFor('kandy')).toBe(false);
  });

  it('Task 1b: Manual Belly Roll, Rainbow Tug-of-War & Mr. Teddy wake a napping pet cleanly (autonomous still skips)', () => {
    const h = createMiniHouse();
    const { milo } = h.agents;

    // Put Milo napping on floor
    milo.state = 'napping';
    // Autonomous (allowNapping = false) still respects nap
    expect(
      h.director.triggerPetBellyRoll('milo', h.grid, h.agents, h.allAgents, h.callbacks)
    ).toBe(false);
    // Manual (allowNapping = true) wakes Milo cleanly!
    expect(
      h.director.triggerPetBellyRoll('milo', h.grid, h.agents, h.allAgents, h.callbacks, undefined, true)
    ).toBe(true);
    expect(h.director.isBellyRollActive).toBe(true);
    h.director.cancelAll(h.agents, h.world, h.callbacks, h.grid);

    // Rainbow Tug-of-War: autonomous refuses napping, manual allowNapping wakes Milo!
    milo.state = 'napping';
    expect(
      h.director.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(false);
    expect(
      h.director.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks, {
        allowNapping: true,
      })
    ).toBe(true);
    expect(h.director.isMiloTugActive).toBe(true);
    h.director.cancelAll(h.agents, h.world, h.callbacks, h.grid);

    // Mr. Teddy: autonomous refuses napping, manual allowNapping wakes Milo!
    milo.state = 'napping';
    expect(
      h.director.triggerMiloTeddyRoutine(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(false);
    expect(
      h.director.triggerMiloTeddyRoutine(h.grid, h.world, h.agents, h.allAgents, h.callbacks, true)
    ).toBe(true);
    expect(h.director.isMiloTeddyRoutineActive).toBe(true);
  });

  it('Task 1c: PetBehaviorDirector tears down active Play Chase cleanly when autonomy is disabled', () => {
    const h = createMiniHouse();
    const { raja, milo, billie } = h.agents;
    h.petDirector.zeroCooldowns();
    expect(
      h.petDirector.triggerPlayChase(h.grid, raja, milo, h.callbacks.showBubble, h.allAgents)
    ).toBe(true);
    expect(h.petDirector.isPlayChaseActive).toBe(true);
    expect(raja.inScriptOverride).toBe(true);
    expect(milo.inScriptOverride).toBe(true);

    // Turning autonomy OFF and ticking update() must release both pets instead of soft-locking them!
    h.petDirector.update(0.05, h.grid, h.world, billie, milo, raja, false, h.callbacks.showBubble, h.allAgents);
    expect(h.petDirector.isPlayChaseActive).toBe(false);
    expect(raja.inScriptOverride).toBe(false);
    expect(milo.inScriptOverride).toBe(false);
    expect(raja.speedMultiplier).toBe(1.0);
    expect(milo.speedMultiplier).toBe(1.0);
  });

  it('Task 2a: pickNearestRaycastHit selects closer interior pet/furniture over farther BMW or exterior door', () => {
    // Looking East from West garden: Living Room sofa/pet sits closer than parked BMW outside!
    const chosen = pickNearestRaycastHit([
      { kind: 'bmw', distance: 16.4, payload: true },
      { kind: 'door', distance: 11.5, payload: 'front' },
      { kind: 'furniture', distance: 9.1, payload: { id: 'navy_sofa' } },
      { kind: 'pet', distance: 8.2, payload: 'milo' },
    ]);
    expect(chosen?.kind).toBe('pet');
    expect(chosen?.payload).toBe('milo');

    // When BMW is genuinely the closest hit, BMW wins!
    const bmwHit = pickNearestRaycastHit([
      { kind: 'bmw', distance: 6.1, payload: true },
      { kind: 'door', distance: 12.8, payload: 'front' },
    ]);
    expect(bmwHit?.kind).toBe('bmw');

    expect(pickNearestRaycastHit([])).toBeNull();
  });

  it('Task 2b: PointerGestureTracker clears off-canvas/blur releases and suppresses only genuine multi-touch pinch taps', () => {
    const tracker = new PointerGestureTracker();

    // 1. Start drag on canvas, release off-canvas via window pointerup -> next tap must NOT be poisoned!
    tracker.onPointerDown(1, 'mouse', 100, 100);
    expect(tracker.onPointerUp(1, 'mouse', 0, 220, 100, false)).toBe(false); // off-canvas + moved > 6px
    // Next clean tap on canvas succeeds!
    tracker.onPointerDown(2, 'mouse', 150, 150);
    expect(tracker.onPointerUp(2, 'mouse', 0, 152, 151, true)).toBe(true);

    // 2. Window blur clears stuck pointer cleanly
    tracker.onPointerDown(3, 'touch', 200, 200);
    tracker.resetAll();
    tracker.onPointerDown(4, 'touch', 200, 200);
    expect(tracker.onPointerUp(4, 'touch', 0, 210, 205, true)).toBe(true); // 11.18px <= 14px touch slop

    // 3. Genuine 2-finger pinch suppresses tap on BOTH finger releases
    tracker.onPointerDown(10, 'touch', 100, 100);
    tracker.onPointerDown(11, 'touch', 200, 100);
    expect(tracker.onPointerUp(11, 'touch', 0, 201, 100, true)).toBe(false);
    expect(tracker.onPointerUp(10, 'touch', 0, 100, 100, true)).toBe(false);

    // Subsequent single tap works again cleanly
    tracker.onPointerDown(12, 'touch', 300, 200);
    expect(tracker.onPointerUp(12, 'touch', 0, 303, 202, true)).toBe(true);
  });

  it('Task 3: SoundEngine resumes Apple iOS Safari "interrupted" AudioContext on unlock() and play()', async () => {
    let resumeCalls = 0;
    let oscCalls = 0;
    const mockGain = {
      gain: {
        value: 1,
        cancelScheduledValues: () => {},
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
      },
      connect: () => {},
      disconnect: () => {},
    };
    const mockComp = {
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect: () => {},
      disconnect: () => {},
    };
    const mockCtx: Record<string, unknown> = {
      state: 'running',
      currentTime: 0,
      sampleRate: 44100,
      destination: {},
      createBuffer: (_ch: number, len: number) => ({
        getChannelData: () => new Float32Array(len),
      }),
      createGain: () => mockGain,
      createDynamicsCompressor: () => mockComp,
      createOscillator: () => {
        oscCalls++;
        return {
          type: 'sine',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          start: () => {},
          stop: () => {},
        };
      },
      resume: () => {
        resumeCalls++;
        mockCtx.state = 'running';
        return Promise.resolve();
      },
      close: () => Promise.resolve(),
    };
    vi.stubGlobal('window', {
      AudioContext: class {
        constructor() {
          return mockCtx;
        }
      },
    });

    const engine = new SoundEngine();
    engine.unlock();
    expect(engine.isUnlocked).toBe(true);

    // Simulate iOS Safari backgrounding / phone call -> state becomes 'interrupted'
    mockCtx.state = 'interrupted';
    expect(engine.isUnlocked).toBe(false);

    // Calling play() while interrupted must request resume() without scheduling oscillators!
    engine.play('meow_rani');
    expect(resumeCalls).toBe(1);
    expect(oscCalls).toBe(0);

    // Flip back to interrupted and verify unlock() also recovers it
    mockCtx.state = 'interrupted';
    engine.unlock();
    expect(resumeCalls).toBe(2);
    expect(engine.isUnlocked).toBe(true);
  });

  it('Task 4: manifest.json ships raster 192/512/maskable PNG icons and index.html uses 180px PNG apple-touch-icon without user-scalable=no', () => {
    const manifest = JSON.parse(manifestRaw) as {
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };
    const has192 = manifest.icons.some(
      (i) => i.src === './icon-192.png' && i.sizes === '192x192' && i.type === 'image/png' && i.purpose === 'any'
    );
    const has512 = manifest.icons.some(
      (i) => i.src === './icon-512.png' && i.sizes === '512x512' && i.type === 'image/png' && i.purpose === 'any'
    );
    const hasMaskable = manifest.icons.some(
      (i) =>
        i.src === './icon-maskable-512.png' &&
        i.sizes === '512x512' &&
        i.type === 'image/png' &&
        i.purpose === 'maskable'
    );
    const hasCombinedPurpose = manifest.icons.some((i) => i.purpose === 'any maskable');

    expect(has192).toBe(true);
    expect(has512).toBe(true);
    expect(hasMaskable).toBe(true);
    expect(hasCombinedPurpose).toBe(false);

    expect(indexHtmlRaw).toContain('href="./icon-180.png"');
    expect(indexHtmlRaw).toContain('viewport-fit=cover');
    expect(indexHtmlRaw).not.toContain('user-scalable=no');
    expect(indexHtmlRaw).not.toContain('maximum-scale=1.0');
  });

  it('Task 5a: iPad soft keyboard shrinking visualViewport.height keeps tablet-landscape instead of morphing into phone-landscape', () => {
    // iPad landscape (1024x768) with soft keyboard open -> visualViewport height drops to 380px!
    expect(
      classifyViewportLayout({
        width: 1024,
        height: 380,
        screenShortSide: 768,
        isCoarseTouchPrimary: true,
      })
    ).toBe('tablet-landscape');

    // Genuine phone landscape (844x390, screenShortSide 390) still selects phone-landscape
    expect(
      classifyViewportLayout({
        width: 844,
        height: 390,
        screenShortSide: 390,
        isCoarseTouchPrimary: true,
      })
    ).toBe('phone-landscape');
  });

  it('Task 5b: computeSafeMenuPads respects notched iPhone side-rails, top bar & open replay bar', () => {
    const pads = computeSafeMenuPads({
      viewportWidth: 844,
      viewportHeight: 390,
      isTouch: true,
      isPhoneRail: true,
      leftRailRight: 96,
      rightRailLeft: 748,
      topBarBottom: 40,
      replayBarTop: 346,
    });
    expect(pads.padLeft).toBeGreaterThanOrEqual(102);
    expect(pads.padRight).toBeGreaterThanOrEqual(102);
    expect(pads.padTop).toBeGreaterThanOrEqual(46);
    expect(pads.padBottom).toBeGreaterThanOrEqual(50);
  });

  it('Task 6a: disposeObject3D disposes Sprite material+map, calls InstancedMesh.dispose(), and disposes extended PBR slots', () => {
    const group = new THREE.Group();

    const spriteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const spriteTexSpy = vi.spyOn(spriteTex, 'dispose');
    const spriteMat = new THREE.SpriteMaterial({ map: spriteTex });
    const spriteMatSpy = vi.spyOn(spriteMat, 'dispose');
    group.add(new THREE.Sprite(spriteMat));

    const instGeo = new THREE.BoxGeometry(1, 1, 1);
    const instMat = new THREE.MeshStandardMaterial();
    const inst = new THREE.InstancedMesh(instGeo, instMat, 4);
    const instDisposeSpy = vi.spyOn(inst, 'dispose');
    group.add(inst);

    const clearcoatTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    const envTex = new THREE.DataTexture(new Uint8Array([64, 64, 64, 255]), 1, 1);
    const ccSpy = vi.spyOn(clearcoatTex, 'dispose');
    const envSpy = vi.spyOn(envTex, 'dispose');
    const physMat = new THREE.MeshPhysicalMaterial({ clearcoatMap: clearcoatTex, envMap: envTex });
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), physMat));

    disposeObject3D(group);

    expect(spriteMatSpy).toHaveBeenCalledTimes(1);
    expect(spriteTexSpy).toHaveBeenCalledTimes(1);
    expect(instDisposeSpy).toHaveBeenCalledTimes(1);
    expect(ccSpy).toHaveBeenCalledTimes(1);
    expect(envSpy).toHaveBeenCalledTimes(1);
  });

  it('Task 6b: GardenEnvironment resets winter translucent branch snow cleanly when transitioning to spring snow', () => {
    const noop = () => {};
    const grad = { addColorStop: noop };
    const ctx = new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
      } as Record<string, unknown>,
      { get: (t, p: string) => (p in t ? t[p] : noop) }
    );
    vi.stubGlobal('document', {
      createElement: () => ({ width: 256, height: 256, getContext: () => ctx }),
    });

    const scene = new THREE.Scene();
    const garden = new GardenEnvironment(scene, 'winter');
    garden.setEnvironment('winter', 'clear', 'afternoon');

    const snowGroup = scene.getObjectByName('PlumBranchSnowGroup');
    expect(snowGroup).toBeDefined();
    const firstSnowMesh = snowGroup!.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    expect(firstSnowMesh).toBeDefined();
    const snowMat = firstSnowMesh!.material as THREE.MeshStandardMaterial;
    expect(snowMat.opacity).toBeCloseTo(0.45, 2);
    expect(snowMat.transparent).toBe(true);

    // Transition to spring + snow -> branch snow MUST become opaque 1.0 (not stay stuck at dry-winter 0.45!)
    garden.setEnvironment('spring', 'snow', 'afternoon');
    expect(snowMat.opacity).toBe(1.0);
    expect(snowMat.transparent).toBe(false);
  });

  it('Final Fix 1: Explicit Kandy belly-rub request wakes a napping Kandy cleanly', () => {
    const h = createMiniHouse();
    const { kandy, milo } = h.agents;
    kandy.state = 'napping';
    kandy.position = { x: 8.0, y: 0, z: 2.5 };
    milo.position = { x: 7.2, y: 0, z: 2.5 };

    expect(
      h.director.triggerPetBellyRoll('milo', h.grid, h.agents, h.allAgents, h.callbacks, 'kandy', true)
    ).toBe(true);

    // Tick past the brief rolling_waiting check -> Kandy MUST wake up and become bellyRollHelperId!
    for (let i = 0; i < 60; i++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        { update: () => {}, getAll: () => [], getKnockedProps: () => [] } as never,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks,
        true
      );
      if (h.director.bellyRollHelperId === 'kandy') break;
    }
    expect(h.director.bellyRollHelperId).toBe('kandy');
    expect(kandy.state).not.toBe('napping');
  });

  it('Final Fix 2: hasToyInWorldOrActiveRoutine keeps queued Tug/Teddy alive while Milo carries the toy transiently', () => {
    const h = createMiniHouse();
    // Initially rope is on floor in worldRegistry
    expect(h.director.hasToyInWorldOrActiveRoutine('milo_tug_rope', h.world)).toBe(true);

    // Start Tug-of-War and step until Milo picks up the rope (removing it transiently from worldRegistry)
    expect(
      h.director.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks, {
        allowNapping: true,
      })
    ).toBe(true);
    for (let i = 0; i < 120; i++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        { update: () => {}, getAll: () => [], getKnockedProps: () => [] } as never,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks,
        true
      );
      h.agents.milo.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (!h.world.getAll().some((o) => o.def.defId === 'milo_tug_rope')) break;
    }
    expect(h.world.getAll().some((o) => o.def.defId === 'milo_tug_rope')).toBe(false);
    // Must STILL report true while Milo transiently carries it!
    expect(h.director.hasToyInWorldOrActiveRoutine('milo_tug_rope', h.world)).toBe(true);

    // Cancel Tug (restores rope) then delete rope in Build Mode -> must now return false!
    h.director.cancelAll(h.agents, h.world, h.callbacks, h.grid);
    const rope = h.world.getAll().find((o) => o.def.defId === 'milo_tug_rope')!;
    h.world.removeObject(rope.instanceId);
    expect(h.director.hasToyInWorldOrActiveRoutine('milo_tug_rope', h.world)).toBe(false);
  });

  it('Final Fix 3: isSubtreeVisible rejects invisible child meshes and pickNearestRaycastHit respects opaque floor/wall occlusion', () => {
    const root = new THREE.Group();
    const hiddenChild = new THREE.Group();
    hiddenChild.visible = false;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    hiddenChild.add(leaf);
    root.add(hiddenChild);
    expect(isSubtreeVisible(leaf)).toBe(false);
    hiddenChild.visible = true;
    expect(isSubtreeVisible(leaf)).toBe(true);

    // BMW at distance 15.0 behind a closer interior floor/wall hit at distance 8.0 MUST be rejected!
    const occluded = pickNearestRaycastHit(
      [
        { kind: 'bmw', distance: 15.0, payload: true },
        { kind: 'rani_outside', distance: 12.0, payload: true },
      ],
      8.0
    );
    expect(occluded).toBeNull();

    // Closer interior door/pet/furniture before the 8.0 occluder still wins!
    const valid = pickNearestRaycastHit(
      [
        { kind: 'bmw', distance: 15.0, payload: true },
        { kind: 'pet', distance: 6.5, payload: 'raja' },
      ],
      8.0
    );
    expect(valid?.kind).toBe('pet');
  });

  it('Final Fix 4: classifyViewportLayout keeps portrait-blocked when soft keyboard shrinks portrait height below width', () => {
    // Upright phone (390x844) with soft keyboard shrinking visualViewport to 390x320 -> MUST stay portrait-blocked!
    expect(
      classifyViewportLayout({
        width: 390,
        height: 320,
        screenShortSide: 390,
        isPortraitOrientation: true,
        isCoarseTouchPrimary: true,
      })
    ).toBe('portrait-blocked');

    // Upright tablet (768x1024) with keyboard shrinking visualViewport to 768x500 -> MUST stay portrait-blocked!
    expect(
      classifyViewportLayout({
        width: 768,
        height: 500,
        screenShortSide: 768,
        isPortraitOrientation: true,
        isCoarseTouchPrimary: true,
      })
    ).toBe('portrait-blocked');
  });
});
