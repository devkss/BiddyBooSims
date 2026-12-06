import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../src/audio/SoundEngine';
import { FLOOR_HEIGHT, STAIRCASE, tileToWorld } from '../src/config/houseLayout';
import { disposeObject3D, markSharedObject3D } from '../src/render/resourceManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { SetSceneDirector, type SetSceneCallbacks } from '../src/sim/SetSceneDirector';
import { HAMMER_SCENES } from '../src/sim/scenes/hammerScenes';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function makeTestWorld() {
  const navGrid = new NavGrid();
  const registry = new WorldRegistry(navGrid, true);
  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 18, z: 5 },
    maxSpeed: 2.2,
    radius: 0.34,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 16, z: 5 },
    maxSpeed: 1.85,
    radius: 0.24,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 15, z: 6 },
    maxSpeed: 2.1,
    radius: 0.24,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 14, z: 5 },
    maxSpeed: 1.75,
    radius: 0.25,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 19, z: 6 },
    maxSpeed: 2.0,
    radius: 0.25,
  });
  const ginger = new CharacterAgent({
    id: 'ginger',
    displayName: 'Ginger Intruder',
    species: 'cat',
    startTile: { floor: 0, x: 6, z: 9 },
    maxSpeed: 2.0,
    radius: 0.24,
  });
  const agents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
  const allAgents = [kandy, rani, raja, billie, milo];
  const callbacks: ActivityCallbacks = {
    showBubble: vi.fn(),
    setDoorOpen: vi.fn(),
    runTransientWorldMutation: (fn) => fn(),
  };
  return { navGrid, registry, agents, allAgents, callbacks };
}

describe('Phase 1 — GPU Disposal, Grounding, Routine Isolation, SetScene & Audio Safety', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('markSharedObject3D protects shared GLB geometry/material/textures during disposeObject3D and stamps disposed=true', () => {
    const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
    const sharedTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const sharedMat = new THREE.MeshStandardMaterial({ map: sharedTex });
    const sharedRoot = new THREE.Group();
    sharedRoot.add(new THREE.Mesh(sharedGeo, sharedMat));
    markSharedObject3D(sharedRoot);

    const ownGeo = new THREE.SphereGeometry(0.5);
    const ownMat = new THREE.MeshStandardMaterial();
    const wrapper = new THREE.Group();
    wrapper.add(sharedRoot.clone(true));
    wrapper.add(new THREE.Mesh(ownGeo, ownMat));

    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose');
    const sharedMatSpy = vi.spyOn(sharedMat, 'dispose');
    const sharedTexSpy = vi.spyOn(sharedTex, 'dispose');
    const ownGeoSpy = vi.spyOn(ownGeo, 'dispose');
    const ownMatSpy = vi.spyOn(ownMat, 'dispose');

    disposeObject3D(wrapper);

    expect(sharedGeoSpy).not.toHaveBeenCalled();
    expect(sharedMatSpy).not.toHaveBeenCalled();
    expect(sharedTexSpy).not.toHaveBeenCalled();
    expect(ownGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownMatSpy).toHaveBeenCalledTimes(1);
    expect(wrapper.userData.disposed).toBe(true);
  });

  it('reserves Kitchen Back Door approach tiles (6,8) and (7,8) against Build Mode blocking', () => {
    const { registry } = makeTestWorld();
    const has68 = STAIRCASE.reservedTiles.some((t) => t.floor === 0 && t.x === 6 && t.z === 8);
    const has78 = STAIRCASE.reservedTiles.some((t) => t.floor === 0 && t.x === 7 && t.z === 8);
    expect(has68).toBe(true);
    expect(has78).toBe(true);
    expect(registry.placeNew('test_block_door_1', 'terracotta_pot', 0, 6, 8, 0).valid).toBe(false);
    expect(registry.placeNew('test_block_door_2', 'terracotta_pot', 0, 7, 8, 0).valid).toBe(false);
  });

  it('grounds elevated cats when their furniture slot disappears, guards walkToTile, and stops deleted pendingSlots', () => {
    const { navGrid, registry, agents, allAgents } = makeTestWorld();
    const { rani } = agents;

    // 1. Simulate Rani perched on top of the Photo Fridge-Freezer (y = 1.82m) when fridge is deleted
    const fridge = registry.getAll().find((o) => o.def.defId === 'photo_fridge_freezer');
    expect(fridge).toBeTruthy();
    const fridgeSlot = registry.resolveSlots(fridge!, 'cat')[0];
    expect(fridgeSlot).toBeTruthy();
    // Place Rani directly in the elevated slot
    (rani as unknown as { activeSlot: typeof fridgeSlot }).activeSlot = fridgeSlot;
    rani.position = { x: fridgeSlot.anchorPos.x, y: 1.82, z: fridgeSlot.anchorPos.z };
    rani.floor = 0;
    rani.state = 'napping';

    registry.removeObject(fridge!.instanceId);
    rani.handleWorldChanged(navGrid, registry, allAgents);
    expect(rani.getActiveSlot()).toBeNull();
    expect(Math.abs(rani.position.y - 0)).toBeLessThan(0.02);
    expect(rani.state).toBe('idle');

    // 2. stopWalking clears pendingSlot & goalTile cleanly
    const sofa = registry.getAll().find((o) => o.def.defId === 'navy_sofa')!;
    const sofaSlot = registry.resolveSlots(sofa, 'cat')[0];
    expect(rani.goToSlot(navGrid, sofaSlot, allAgents)).toBe(true);
    expect(rani.getPendingSlot()).not.toBeNull();
    expect(rani.getGoalTile()).not.toBeNull();

    // Deleting the target sofa cancels the pendingSlot walk cleanly
    registry.removeObject(sofa.instanceId);
    rani.handleWorldChanged(navGrid, registry, allAgents);
    expect(rani.getPendingSlot()).toBeNull();
    expect(rani.getGoalTile()).toBeNull();
    expect(rani.path.length).toBe(0);

    // 3. walkToTile blocks while outdoors or inFreeformMotion
    rani.isOutdoors = true;
    expect(rani.walkToTile(navGrid, { floor: 0, x: 18, z: 6 }, 'Blocked', allAgents)).toBe(false);
    rani.isOutdoors = false;
    rani.inFreeformMotion = true;
    expect(rani.walkToTile(navGrid, { floor: 0, x: 18, z: 6 }, 'Blocked', allAgents)).toBe(false);
    rani.inFreeformMotion = false;
  });

  it('grounds Kandy on toilet teardown, restores Milo blanket near home even when blocked, and isolates routine teardowns', () => {
    const { navGrid, registry, agents, allAgents, callbacks } = makeTestWorld();
    const director = new HouseholdActivityDirector();
    director.syncHomePositions(registry);

    // 1. Kandy seated on upstairs toilet (y = 3.42) -> cancelAll grounds him to Floor 1 (y = 3.0) & idle
    agents.kandy.floor = 1;
    agents.kandy.position = { x: 2.0, y: FLOOR_HEIGHT + 0.42, z: 2.0 };
    agents.kandy.state = 'sitting';
    agents.kandy.kandyTrousersDown = true;
    agents.kandy.inScriptOverride = true;
    (director as unknown as { toiletPhase: string }).toiletPhase = 'sitting_poo';

    expect(director.getUninterruptibleRoutineReason('kandy')).toContain('bathroom');
    director.cancelAll(agents, registry, callbacks, navGrid);
    expect(Math.abs(agents.kandy.position.y - FLOOR_HEIGHT)).toBeLessThan(0.02);
    expect(agents.kandy.state).toBe('idle');
    expect(agents.kandy.kandyTrousersDown).toBe(false);
    expect(agents.kandy.inScriptOverride).toBe(false);

    // 2. Milo carrying blanket while original tile gets occupied in Build Mode -> cancelAll restores near home!
    const blanket = registry.getAll().find((o) => o.def.defId === 'milo_blanket')!;
    const homeX = blanket.x;
    const homeZ = blanket.z;
    const homeId = blanket.instanceId;
    registry.removeObject(homeId);
    // Occupy the exact home tile with a new Build Mode item
    const blocker = registry.placeNew('blocker_pot', 'terracotta_pot', 0, homeX, homeZ, 0);
    expect(blocker.valid).toBe(true);
    (director as unknown as { blanketPhase: string; carriedBlanketMeta: unknown }).blanketPhase =
      'carrying_up';
    (director as unknown as { carriedBlanketMeta: unknown }).carriedBlanketMeta = {
      instanceId: homeId,
      defId: 'milo_blanket',
      floor: 0,
      x: homeX,
      z: homeZ,
      rotation: 0,
    };

    director.cancelAll(agents, registry, callbacks, navGrid);
    const restored = registry.get(homeId);
    expect(restored).toBeDefined();
    expect(restored!.floor).toBe(0);
    expect(restored!.x !== homeX || restored!.z !== homeZ).toBe(true);

    // 3. teardownDoorService during rani_outside does NOT clear Kandy when Kandy is on another script!
    agents.kandy.inScriptOverride = true;
    agents.rani.isOutdoors = true;
    agents.rani.inScriptOverride = true;
    (director as unknown as { doorPhase: string; kandySummonedForReturn: boolean }).doorPhase =
      'rani_outside';
    (director as unknown as { kandySummonedForReturn: boolean }).kandySummonedForReturn = false;

    director.tidyForSetScene(['rani'], agents, registry, callbacks, navGrid);
    expect(agents.rani.isOutdoors).toBe(false);
    expect(agents.rani.inScriptOverride).toBe(false);
    expect(agents.kandy.inScriptOverride).toBe(true); // Untouched because Kandy was NOT owned by door service!

    // 4. tidyForSetScene clears pendingBilliePraises so stale praises never fire over a Set Scene
    (director as unknown as { pendingBilliePraises: unknown[] }).pendingBilliePraises = [
      { delay: 0.1, id: 'kandy', wasFleeingKitchen: true },
    ];
    director.tidyForSetScene(['kandy', 'rani', 'raja', 'billie', 'milo'], agents, registry, callbacks, navGrid);
    expect((director as unknown as { pendingBilliePraises: unknown[] }).pendingBilliePraises.length).toBe(0);

    // Ensure allAgents referenced so lint stays clean
    expect(allAgents.length).toBe(5);
  });

  it('SetSceneDirector delays performing while an actor is onStairs and grounds Floor 1 stunts on cancel', () => {
    const { navGrid, registry, agents, allAgents } = makeTestWorld();
    const setScene = new SetSceneDirector();
    for (const def of HAMMER_SCENES) setScene.registerScene(def);

    const callbacks: SetSceneCallbacks = {
      showBubble: vi.fn(),
    };

    const started = setScene.triggerScene('kandy_thor', navGrid, registry, agents, allAgents, callbacks);
    expect(started).toBe(true);
    expect(setScene.currentPhase).toBe('gathering');

    // Simulate Raja still mid-staircase past maxGatherSec (25s)
    agents.raja.state = 'climbing_down';
    for (let i = 0; i < 60; i++) {
      setScene.update(0.5, navGrid, registry, agents, allAgents, true, 'afternoon', callbacks);
    }
    expect(setScene.currentPhase).toBe('gathering'); // Must NOT start while Raja is onStairs!

    // Once Raja steps off stairs, gathering transitions cleanly to performing
    agents.raja.state = 'idle';
    agents.raja.floor = 0;
    setScene.update(0.1, navGrid, registry, agents, allAgents, true, 'afternoon', callbacks);
    expect(setScene.currentPhase).toBe('performing');

    // Simulate elevated stunt on Floor 1 (y = 4.2m) & cancel -> must rescue cleanly to ground level!
    agents.milo.floor = 1;
    agents.milo.position = { x: 10, y: FLOOR_HEIGHT + 1.2, z: 5 };
    agents.ginger!.position = tileToWorld(4, 5, 0);
    agents.ginger!.isOutdoors = false;

    setScene.cancelActiveScene(agents, callbacks);
    expect(setScene.isSceneActive).toBe(false);
    expect(Math.abs(agents.milo.position.y - agents.milo.floor * FLOOR_HEIGHT)).toBeLessThan(0.05);
    // kandy_thor did NOT use Ginger, so Ginger's outdoor/indoor flag is NOT clobbered!
    expect(agents.ginger!.isOutdoors).toBe(false);
  });

  it('SoundEngine skips oscillator scheduling when AudioContext is suspended, mutes master gain immediately, and disconnects siren nodes', () => {
    const makeParam = (initial = 1) => ({
      value: initial,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    });
    const makeNode = () => {
      const node: Record<string, unknown> = {
        connect: vi.fn((dest: unknown) => dest),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as null | (() => void),
        type: 'sine',
        frequency: makeParam(440),
        Q: makeParam(1),
        gain: makeParam(1),
        threshold: makeParam(-12),
        knee: makeParam(18),
        ratio: makeParam(6),
        attack: makeParam(0.004),
        release: makeParam(0.15),
      };
      return node;
    };

    const createdOscs: Array<Record<string, unknown>> = [];
    const createdGains: Array<Record<string, unknown>> = [];
    let mockState: AudioContextState = 'suspended';

    class MockAudioContext {
      currentTime = 1.0;
      sampleRate = 44100;
      destination = { name: 'destination' };
      get state() {
        return mockState;
      }
      resume = vi.fn(() => Promise.resolve());
      close = vi.fn(() => Promise.resolve());
      createBuffer = vi.fn(() => ({ getChannelData: () => new Float32Array(1024) }));
      createBufferSource = vi.fn(() => makeNode());
      createOscillator = vi.fn(() => {
        const osc = makeNode();
        createdOscs.push(osc);
        return osc;
      });
      createGain = vi.fn(() => {
        const g = makeNode();
        createdGains.push(g);
        return g;
      });
      createBiquadFilter = vi.fn(() => makeNode());
      createDynamicsCompressor = vi.fn(() => makeNode());
    }

    vi.stubGlobal('window', { AudioContext: MockAudioContext });

    const engine = new SoundEngine();
    const heard: string[] = [];
    engine.onPlay((id) => heard.push(id));

    // 1. Suspended context: records event for listeners, calls resume(), schedules ZERO oscillators!
    engine.play('meow_rani');
    expect(heard).toEqual(['meow_rani']);
    expect(createdOscs.length).toBe(0);
    expect(engine.isUnlocked).toBe(false);

    // 2. Running context: routes through masterGainNode -> compressor -> destination
    mockState = 'running';
    expect(engine.isUnlocked).toBe(true);
    engine.play('meow_raja');
    expect(createdOscs.length).toBeGreaterThan(0);

    // Master gain node (createdGains[0]) ramps immediately to 0.0001 on setMuted(true)
    const masterGain = createdGains[0];
    engine.setMuted(true);
    expect((masterGain.gain as ReturnType<typeof makeParam>).linearRampToValueAtTime).toHaveBeenCalledWith(
      0.0001,
      expect.any(Number)
    );

    // 3. Police siren creates nodes when unmuted + running, and disconnects all 6 nodes when stopped
    engine.setMuted(false);
    const oscBeforeSiren = createdOscs.length;
    engine.setPoliceSirenActive(true);
    expect(createdOscs.length).toBe(oscBeforeSiren + 3); // osc1, osc2, lfo
    const sirenOsc1 = createdOscs[oscBeforeSiren];

    engine.setPoliceSirenActive(false);
    expect(sirenOsc1.stop).toHaveBeenCalled();
    // Simulate WebAudio firing onended after the 75ms fade-out
    (sirenOsc1.onended as () => void)();
    expect(sirenOsc1.disconnect).toHaveBeenCalledTimes(1);

    engine.dispose();
  });
});
