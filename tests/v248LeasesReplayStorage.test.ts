import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { STAIRCASE } from '../src/config/houseLayout';
import { ReplaySessionController, type ReplaySessionDeps } from '../src/app/ReplaySessionController';
import { BmwE93Convertible } from '../src/render/models/bmwE93Convertible';
import { AgentLeaseManager, LOCK_PRIORITY } from '../src/sim/AgentLeaseManager';
import { DOOR_SPECS } from '../src/sim/activities/types';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import {
  CHARACTER_RULES_DATA,
  MASTER_MATRIX_ROWS,
} from '../src/data/priorityRulesData';
import { STARTER_BIOS } from '../src/data/bios/starterBios';
import { BioRegistry } from '../src/dialogue/BioRegistry';
import { ConversationGenerator } from '../src/dialogue/ConversationGen';
import {
  LAYOUT_STORAGE_KEY,
  getRegisteredMigrationIds,
  loadLayoutPlacements,
} from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import {
  ReplayRecorder,
  type ReplayAgentSnapshot,
  type ReplayFrame,
  type ReplayVfxSnapshot,
} from '../src/sim/ReplayRecorder';
import { SetSceneDirector } from '../src/sim/SetSceneDirector';
import { HAMMER_SCENES } from '../src/sim/scenes/hammerScenes';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createAgent(id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo' | 'ginger'): CharacterAgent {
  return new CharacterAgent({
    id,
    displayName: id,
    species: id === 'kandy' ? 'human' : id === 'milo' ? 'dog' : 'cat',
    startTile: { floor: 0, x: 16, z: 6 },
    maxSpeed: 1.75,
    radius: id === 'kandy' ? 0.24 : 0.16,
    energyLevel: 'normal',
  });
}

function createSimHarness() {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  const leases = new AgentLeaseManager();
  const activity = new HouseholdActivityDirector(leases);
  const pet = new PetBehaviorDirector(leases);
  const setScene = new SetSceneDirector(leases);
  for (const def of HAMMER_SCENES) setScene.registerScene(def);

  const agents: ActivityAgents = {
    kandy: createAgent('kandy'),
    rani: createAgent('rani'),
    raja: createAgent('raja'),
    billie: createAgent('billie'),
    milo: createAgent('milo'),
    ginger: createAgent('ginger'),
  };
  agents.kandy.position = { x: 8.25, y: 0, z: 3.25 };
  agents.rani.position = { x: 10.25, y: 0, z: 2.25 };
  agents.raja.position = { x: 7.75, y: 0, z: 3.25 };
  agents.billie.position = { x: 7.25, y: 0, z: 3.75 };
  agents.milo.position = { x: 9.25, y: 0, z: 3.75 };
  agents.ginger!.position = { x: 3.75, y: 0, z: 6.2 };
  agents.ginger!.isOutdoors = true;
  const allAgents = [agents.kandy, agents.rani, agents.raja, agents.billie, agents.milo];

  const tugVfxCalls: boolean[] = [];
  const doorCalls: Array<{ door: 'front' | 'back'; open: boolean }> = [];
  const callbacks: ActivityCallbacks = {
    showBubble: vi.fn(),
    setDoorOpen: vi.fn((door, open) => doorCalls.push({ door, open })),
    setCatFlapOpen: vi.fn(),
    spawnGardenFlower: vi.fn(),
    setGardenBirdState: vi.fn(),
    setGardenSquirrelState: vi.fn(),
    runTransientWorldMutation: (fn) => fn(),
    playSound: vi.fn(),
    setCabinetMjolnirVisible: vi.fn(),
    setCounterKettleVisible: vi.fn(),
    setBathroomTapVFX: vi.fn(),
    setKitchenTapVFX: vi.fn(),
    setToiletPeeVFX: vi.fn(),
    triggerToiletFlushVFX: vi.fn(),
    setPoliceSiren: vi.fn(),
    triggerWaterSprayVFX: vi.fn(),
    setBathroomTPMessVFX: vi.fn(),
    setRedLaserDotVFX: vi.fn(),
    setMagicMirrorVFX: vi.fn(),
    setTugRopeVFX: vi.fn((active) => tugVfxCalls.push(active)),
  };

  return { grid, world, props, leases, activity, pet, setScene, agents, allAgents, callbacks, tugVfxCalls, doorCalls };
}

function putAgentMidStairs(agent: CharacterAgent): number {
  const wp = STAIRCASE.climbWaypoints[2];
  agent.floor = 0;
  agent.state = 'climbing_up';
  agent.position = { ...wp };
  agent.path = STAIRCASE.climbWaypoints.slice(2).map((pos) => ({
    tile: { floor: 0 as const, x: 14, z: 3 },
    pos: { ...pos },
    floor: 0 as const,
    isStairStep: true,
    stairDirection: 'up' as const,
  }));
  agent.waypointIndex = 0;
  agent.speed = 1.2;
  return wp.y;
}

function withMockDocument<T>(fn: () => T): T {
  const noop = () => {};
  const mockGrad = { addColorStop: noop };
  const createCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    fillRect: noop,
    clearRect: noop,
    strokeRect: noop,
    fillText: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    createLinearGradient: () => mockGrad,
    createRadialGradient: () => mockGrad,
  });
  const origDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = {
    createElement: () => ({ width: 0, height: 0, getContext: createCtx }),
    getElementById: () => null,
  };
  try {
    return fn();
  } finally {
    if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
    else (globalThis as Record<string, unknown>).document = origDoc;
  }
}

describe('Track 3 (V2.48) — AgentLeaseManager, Stair-Safe Teardowns, Replay, Storage & Guide', () => {
  it('AgentLeaseManager enforces owner-scoped no-op release, priority-gated preemption, and re-entrant onPreempt safety', () => {
    const leases = new AgentLeaseManager();
    const milo = createAgent('milo');

    const tugPreempt = vi.fn(() => {
      // Simulate a routine teardown calling release() inside onPreempt — must NOT release the incoming owner!
      leases.release(milo, 'tug_of_war');
      milo.carriedItem = 'none';
    });

    // 1. Grant initial lease & idempotent re-acquire by same owner
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
        onPreempt: tugPreempt,
      })
    ).toBe(true);
    expect(milo.inScriptOverride).toBe(true);
    expect(leases.isOwnedBy(milo, 'tug_of_war')).toBe(true);
    expect(leases.getOwner(milo)).toBe('tug_of_war');

    expect(
      leases.tryAcquire(milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
        onPreempt: tugPreempt,
      })
    ).toBe(true);
    expect(tugPreempt).not.toHaveBeenCalled();

    // 2. Foreign owner release is a strict no-op (never steals or clears carriedItem / inScriptOverride!)
    milo.carriedItem = 'milo_tug_rope';
    expect(leases.release(milo, 'milo_guard')).toBe(false);
    expect(milo.inScriptOverride).toBe(true);
    expect(milo.carriedItem).toBe('milo_tug_rope');
    expect(leases.getOwner(milo)).toBe('tug_of_war');

    // 3. Competing owner with allowPreempt=false (default) is rejected even at higher priority
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'bowl_guard',
        priority: LOCK_PRIORITY.guard,
      })
    ).toBe(false);
    expect(tugPreempt).not.toHaveBeenCalled();

    // 4. Equal/lower priority with allowPreempt=true is rejected
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'belly_roll',
        priority: LOCK_PRIORITY.casual,
        allowPreempt: true,
      })
    ).toBe(false);

    // 5. Higher priority with allowPreempt=true fires onPreempt once and cleanly transfers ownership
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'ginger_raid',
        priority: LOCK_PRIORITY.emergency,
        allowPreempt: true,
      })
    ).toBe(true);
    expect(tugPreempt).toHaveBeenCalledTimes(1);
    expect(leases.getOwner(milo)).toBe('ginger_raid');
    expect(milo.inScriptOverride).toBe(true);

    // 6. Matching owner releases cleanly
    expect(leases.release(milo, 'ginger_raid')).toBe(true);
    expect(leases.hasLease(milo)).toBe(false);
    expect(milo.inScriptOverride).toBe(false);
  });

  it('CharacterAgent.releaseScriptSafely() preserves mid-staircase climbing while cleanly stopping grounded walkers', () => {
    const kandy = createAgent('kandy');
    const stairWp = STAIRCASE.climbWaypoints[2];
    kandy.inScriptOverride = true;
    kandy.state = 'climbing_up';
    kandy.position = { ...stairWp };
    kandy.path = STAIRCASE.climbWaypoints.slice(2).map((pos) => ({
      tile: { floor: 0 as const, x: 14, z: 3 },
      pos: { ...pos },
      floor: 0 as const,
      isStairStep: true,
      stairDirection: 'up' as const,
    }));
    kandy.waypointIndex = 0;
    kandy.speed = 1.1;

    expect(kandy.onStairs).toBe(true);
    kandy.releaseScriptSafely();
    expect(kandy.inScriptOverride).toBe(false);
    expect(kandy.onStairs).toBe(true);
    expect(kandy.state).toBe('climbing_up');
    expect(kandy.path.length).toBeGreaterThan(0);
    expect(kandy.position.y).toBeCloseTo(stairWp.y, 4);

    // Grounded walking agent IS cleanly stopped and idled
    const raja = createAgent('raja');
    raja.inScriptOverride = true;
    raja.state = 'walking';
    raja.speed = 1.6;
    raja.path = [{ tile: { floor: 0, x: 16, z: 8 }, pos: { x: 8, y: 0, z: 4 }, floor: 0, isStairStep: false }];
    raja.waypointIndex = 0;
    raja.releaseScriptSafely();
    expect(raja.inScriptOverride).toBe(false);
    expect(raja.state).toBe('idle');
    expect(raja.speed).toBe(0);
    expect(raja.path.length).toBe(0);
  });

  it('S2: teardownMiloGuard during thief_approaching NEVER clears Milo carriedItem or Tug-of-War lease', () => {
    const h = createSimHarness();
    // 1. Raja starts approaching Milo's ball (guardPhase = 'thief_approaching' — Milo is NOT owned by milo_guard yet!)
    const ball = h.world.getAll().find((o) => o.def.defId === 'milo_ball')!;
    expect(ball).toBeDefined();
    expect(
      h.activity.triggerItemPickup(
        h.agents.raja,
        ball.instanceId,
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks
      )
    ).toBe(true);

    // 2. Before Raja even touches the ball, Milo starts Tug-of-War carrying his rainbow tug rope
    expect(
      h.leases.tryAcquire(h.agents.milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
      })
    ).toBe(true);
    h.agents.milo.carriedItem = 'milo_tug_rope';

    // 3. Cancel Raja's pinch (teardownMiloGuard runs while guardPhase === 'thief_approaching')
    h.activity.cancelInterruptibleRoutinesForAgent('raja', h.agents, h.world, h.callbacks, h.grid);

    // Milo's Tug-of-War lease & carried rope MUST remain completely untouched!
    expect(h.leases.isOwnedBy(h.agents.milo, 'tug_of_war')).toBe(true);
    expect(h.agents.milo.inScriptOverride).toBe(true);
    expect(h.agents.milo.carriedItem).toBe('milo_tug_rope');
  });

  it('S2: Door Service rani_waiting_return NEVER hijacks Kandy while Kandy is leased by Coffee/Smoke/Toilet', () => {
    const h = createSimHarness();
    // Kandy is owned by kandy_coffee and standing right next to Front Door threshold (x=12.0, z=0.65)
    expect(
      h.leases.tryAcquire(h.agents.kandy, {
        ownerId: 'kandy_coffee',
        priority: LOCK_PRIORITY.casual,
      })
    ).toBe(true);
    h.agents.kandy.position = { x: 11.75, y: 0, z: 0.75 };

    // Put Rani waiting right outside the Front Door threshold in rani_waiting_return
    const state = (h.activity as unknown as { state: Record<string, unknown> }).state;
    state.doorPhase = 'rani_waiting_return';
    state.activeDoor = 'front';
    state.doorHardTimeout = 30;
    state.kandySummonedForReturn = false;
    h.agents.rani.isOutdoors = true;
    h.agents.rani.position = { ...DOOR_SPECS.front.thresholdOut };
    h.leases.tryAcquire(h.agents.rani, { ownerId: 'door_service', priority: LOCK_PRIORITY.door });

    h.activity.update(
      0.05,
      h.grid,
      h.world,
      h.props,
      h.agents,
      h.allAgents,
      true,
      'afternoon',
      'clear',
      h.callbacks
    );

    // Kandy must NOT be hijacked into door_service while owned by kandy_coffee!
    expect(h.leases.isOwnedBy(h.agents.kandy, 'kandy_coffee')).toBe(true);
    expect(state.doorPhase).toBe('rani_waiting_return');
    expect(h.doorCalls.some((c) => c.open)).toBe(false);
  });

  it('S2 + Review Focus #1: Ginger Raid cleanly preempts Billie mid-Tug-of-War via AgentLeaseManager, restoring rope & releasing Milo', () => {
    const h = createSimHarness();
    // Place Billie nearest to Milo and start Tug-of-War so rope is lifted from WorldRegistry
    h.agents.billie.position = { x: 9.0, y: 0, z: 3.5 };
    h.agents.milo.position = { x: 9.25, y: 0, z: 3.25 };
    h.agents.raja.position = { x: 2.0, y: 0, z: 2.0 };
    h.agents.rani.position = { x: 2.5, y: 0, z: 2.0 };

    expect(
      h.activity.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks, {
        forcedDecisions: { billie: true, raja: false, rani: false },
      })
    ).toBe(true);

    // Advance until Milo has picked up the rope and Billie is actively playing Tug-of-War
    for (let i = 0; i < 200; i++) {
      h.activity.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.leases.isOwnedBy(h.agents.billie, 'tug_of_war')) break;
    }
    expect(h.leases.isOwnedBy(h.agents.billie, 'tug_of_war')).toBe(true);
    // Rope is currently lifted out of WorldRegistry for the live tug game
    expect(h.world.getAll().some((o) => o.def.defId === 'milo_tug_rope')).toBe(false);

    // Trigger Ginger Intruder Raid and step until Officer Billie engages Police Mode!
    expect(h.activity.triggerGingerIntruder(h.grid, h.world, h.agents, h.allAgents, h.callbacks)).toBe(true);
    for (let i = 0; i < 260; i++) {
      h.activity.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of [...h.allAgents, h.agents.ginger!]) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }
      if (h.leases.isOwnedBy(h.agents.billie, 'ginger_raid')) break;
    }

    // Billie is now owned by ginger_raid, Tug-of-War tore down cleanly via onPreempt,
    // Rainbow Tug Rope was restored to WorldRegistry, Tug VFX turned off, and Milo released!
    expect(h.leases.isOwnedBy(h.agents.billie, 'ginger_raid')).toBe(true);
    expect(h.world.getAll().some((o) => o.def.defId === 'milo_tug_rope')).toBe(true);
    expect(h.tugVfxCalls[h.tugVfxCalls.length - 1]).toBe(false);
    expect(h.leases.isOwnedBy(h.agents.milo, 'tug_of_war')).toBe(false);
  });

  it('S4 + Review Focus #2: All 5 mid-staircase teardowns preserve onStairs & elevation while still grounding non-stair freeform motion', () => {
    // 1. SetSceneDirector mid-staircase cancel vs non-stair freeform flight cancel
    {
      const h = createSimHarness();
      expect(
        h.setScene.triggerScene(
          'kandy_thor',
          h.grid,
          h.world,
          h.agents,
          h.allAgents,
          { showBubble: vi.fn() },
          'mjolnir_filing_cabinet_1'
        )
      ).toBe(true);
      const stairY = putAgentMidStairs(h.agents.kandy);
      // Put Milo mid-air in freeform Super Milo flight (NOT on stairs!)
      h.agents.milo.inFreeformMotion = true;
      h.agents.milo.position = { x: 8.5, y: 2.0, z: 3.0 };

      h.setScene.cancelActiveScene(h.agents, { showBubble: vi.fn() });
      expect(h.agents.kandy.onStairs).toBe(true);
      expect(h.agents.kandy.position.y).toBeCloseTo(stairY, 3);
      expect(h.agents.kandy.path.length).toBeGreaterThan(0);
      // Freeform mid-air Milo MUST still be safely grounded!
      expect(h.agents.milo.inFreeformMotion).toBe(false);
      expect(h.agents.milo.position.y).toBeCloseTo(0, 3);
    }

    // 2. KandyToilet teardown mid-staircase
    {
      const h = createSimHarness();
      const state = (h.activity as unknown as { state: Record<string, unknown> }).state;
      state.toiletPhase = 'walking_to_toilet';
      h.leases.tryAcquire(h.agents.kandy, { ownerId: 'kandy_toilet', priority: LOCK_PRIORITY.toilet });
      const stairY = putAgentMidStairs(h.agents.kandy);
      h.activity.cancelAll(h.agents, h.world, h.callbacks, h.grid);
      expect(h.agents.kandy.onStairs).toBe(true);
      expect(h.agents.kandy.position.y).toBeCloseTo(stairY, 3);
      expect(h.agents.kandy.path.length).toBeGreaterThan(0);
    }

    // 3. RaniMagicMirror teardown mid-staircase vs freeform sink perch
    {
      const h = createSimHarness();
      const state = (h.activity as unknown as { state: Record<string, unknown> }).state;
      state.raniMirrorPhase = 'walking_to_sink';
      h.leases.tryAcquire(h.agents.rani, { ownerId: 'rani_mirror', priority: LOCK_PRIORITY.casual });
      const stairY = putAgentMidStairs(h.agents.rani);
      h.activity.cancelInterruptibleRoutinesForAgent('rani', h.agents, h.world, h.callbacks, h.grid);
      expect(h.agents.rani.onStairs).toBe(true);
      expect(h.agents.rani.position.y).toBeCloseTo(stairY, 3);
      expect(h.agents.rani.path.length).toBeGreaterThan(0);

      // Non-stair freeform perch on bathroom sink IS still grounded onto floor 1!
      state.raniMirrorPhase = 'admiring_mirror';
      h.leases.tryAcquire(h.agents.rani, { ownerId: 'rani_mirror', priority: LOCK_PRIORITY.casual });
      h.agents.rani.state = 'idle';
      h.agents.rani.path = [];
      h.agents.rani.floor = 1;
      h.agents.rani.inFreeformMotion = true;
      h.agents.rani.position = { x: 0.75, y: 3.9, z: 0.75 };
      h.activity.cancelInterruptibleRoutinesForAgent('rani', h.agents, h.world, h.callbacks, h.grid);
      expect(h.agents.rani.inFreeformMotion).toBe(false);
      expect(h.agents.rani.position.y).toBeCloseTo(3.0, 2);
    }

    // 4. BellyRoll teardown mid-staircase (helper climbing stairs)
    {
      const h = createSimHarness();
      const state = (h.activity as unknown as { state: Record<string, unknown> }).state;
      state.bellyPhase = 'helper_approaching';
      state.bellyPetId = 'milo';
      state.bellyHelperId = 'kandy';
      h.leases.tryAcquire(h.agents.milo, { ownerId: 'belly_roll', priority: LOCK_PRIORITY.casual });
      h.leases.tryAcquire(h.agents.kandy, { ownerId: 'belly_roll', priority: LOCK_PRIORITY.casual });
      const stairY = putAgentMidStairs(h.agents.kandy);
      h.activity.cancelInterruptibleRoutinesForAgent('kandy', h.agents, h.world, h.callbacks, h.grid);
      expect(h.agents.kandy.onStairs).toBe(true);
      expect(h.agents.kandy.position.y).toBeCloseTo(stairY, 3);
      expect(h.agents.kandy.path.length).toBeGreaterThan(0);
    }

    // 5. CatFlap teardown mid-staircase
    {
      const h = createSimHarness();
      const state = (h.activity as unknown as { state: { catFlapTrips: Map<string, unknown> } }).state;
      state.catFlapTrips.set('raja', { phase: 'to_flap_in', timer: 0, hardTimeout: 20, activity: 'flowers' });
      h.leases.tryAcquire(h.agents.raja, { ownerId: 'cat_flap', priority: LOCK_PRIORITY.door });
      const stairY = putAgentMidStairs(h.agents.raja);
      h.activity.cancelAll(h.agents, h.world, h.callbacks, h.grid);
      expect(h.agents.raja.onStairs).toBe(true);
      expect(h.agents.raja.position.y).toBeCloseTo(stairY, 3);
      expect(h.agents.raja.path.length).toBeGreaterThan(0);
    }
  });

  it('Task 3: ReplayRecorder interpolates tugRope, policeLight, and bmwRoofProgress across scrubbed frames', () => {
    const makeAgentSnap = (id: ReplayAgentSnapshot['id']): ReplayAgentSnapshot => ({
      id,
      visible: id !== 'ginger',
      floor: 0,
      position: { x: 8, y: 0, z: 3 },
      yaw: 0,
      state: 'idle',
      speed: 0,
      isEnergeticZoomies: false,
      leapHeight: 0,
      leapProgress: -1,
      stepOverProgress: -1,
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
      statusLabel: 'Idle',
    });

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
      tugRopeActive: true,
      tugRopePosA: { x: 8.0, y: 0.24, z: 3.0 },
      tugRopePosB: { x: 9.0, y: 0.27, z: 3.0 },
      policeLightActive: true,
      policeLightPos: { x: 3.0, y: 0.0, z: 3.0 },
      bmwRoofProgress: 0.0,
    };

    const makeFrame = (timeSec: number, overrides: Partial<ReplayVfxSnapshot>): ReplayFrame => ({
      timeSec,
      agents: {
        kandy: makeAgentSnap('kandy'),
        rani: makeAgentSnap('rani'),
        raja: makeAgentSnap('raja'),
        billie: makeAgentSnap('billie'),
        milo: makeAgentSnap('milo'),
        ginger: makeAgentSnap('ginger'),
      },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: { ...baseVfx, ...overrides },
    });

    const rec = new ReplayRecorder(60, 10);
    rec.record(0, (t) => makeFrame(t, {}));
    rec.record(0.1, (t) =>
      makeFrame(t, {
        tugRopePosA: { x: 8.4, y: 0.24, z: 3.0 },
        tugRopePosB: { x: 9.4, y: 0.27, z: 3.0 },
        policeLightPos: { x: 5.0, y: 0.0, z: 3.0 },
        bmwRoofProgress: 1.0,
      })
    );

    const mid = rec.sampleAt(0.05)!;
    expect(mid.vfx.tugRopeActive).toBe(true);
    expect(mid.vfx.tugRopePosA?.x).toBeCloseTo(8.2, 2);
    expect(mid.vfx.tugRopePosB?.x).toBeCloseTo(9.2, 2);
    expect(mid.vfx.policeLightActive).toBe(true);
    expect(mid.vfx.policeLightPos?.x).toBeCloseTo(4.0, 2);
    expect(mid.vfx.bmwRoofProgress).toBeCloseTo(0.5, 2);
  });

  it('Task 3: BmwE93Convertible replay roof pose stays visual-only and restores live roof state cleanly', () => {
    withMockDocument(() => {
      const car = new BmwE93Convertible();
      expect(car.getRoofState().progress).toBe(0);
      expect(car.getRoofState().target).toBe('up');

      // Apply mid-fold replay pose (p = 0.55) without mutating live roofProgress/roofTarget
      car.setReplayRoofProgress(0.55);
      car.update(0.2);
      expect(car.getRoofState().progress).toBe(0);
      expect(car.getRoofState().target).toBe('up');

      // Clearing replay pose restores live closed roof seamlessly
      car.setReplayRoofProgress(null);
      expect(car.getRoofState().progress).toBe(0);
    });
  });

  it('Task 3: ReplaySessionController freezes dollhouse dt=0 when paused, replays tug/police/BMW VFX, and skips recording while soft-paused', () => {
    withMockDocument(() => {
    const h = createSimHarness();
    const rec = new ReplayRecorder(60, 10);

    const dollhouseSpy = {
      scene: new THREE.Scene(),
      getFloorMode: vi.fn(() => 'both' as const),
      getWallMode: vi.fn(() => 'auto' as const),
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
      setBillieShieldVFX: vi.fn(),
      setMiloFlightVFX: vi.fn(),
      setMiloLaserVFX: vi.fn(),
      setTugRopeVFX: vi.fn(),
      setParkedBookVFX: vi.fn(),
      setKitchenMealVFX: vi.fn(),
      setDirtySinkVFX: vi.fn(),
      setPoliceLightState: vi.fn(),
      setBmwRoofReplayPose: vi.fn(),
      getBmwRoofProgress: vi.fn(() => 0.72),
      update: vi.fn(),
    };

    const makeMockRig = () => ({
      root: new THREE.Group(),
      setCarriedItem: vi.fn(),
      setSmoking: vi.fn(),
      setKandyTrousersDown: vi.fn(),
      setKandyAction: vi.fn(),
      setMiloAction: vi.fn(),
      setCatAction: vi.fn(),
      setCostume: vi.fn(),
      setScenePose: vi.fn(),
      setSceneAttitude: vi.fn(),
      setTargetScale: vi.fn(),
      setMjolnirMode: vi.fn(),
      setAngry: vi.fn(),
      setStartled: vi.fn(),
      setInAwe: vi.fn(),
      setSecurityMode: vi.fn(),
      setTuckedUnderBlanket: vi.fn(),
      setLaserEyes: vi.fn(),
      syncAndUpdate: vi.fn(),
      getHeadWorldPosition: vi.fn(() => new THREE.Vector3()),
      getMjolnirHeadWorldPosition: vi.fn(() => new THREE.Vector3()),
      getLaserEyeWorldPositions: vi.fn(() => [new THREE.Vector3(), new THREE.Vector3()] as const),
    });

    const rigs = new Map([
      ['kandy', makeMockRig()],
      ['rani', makeMockRig()],
      ['raja', makeMockRig()],
      ['billie', makeMockRig()],
      ['milo', makeMockRig()],
    ]);
    const liveVfxState: ReplayVfxSnapshot = {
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
      tugRopeActive: true,
      tugRopePosA: { x: 8.1, y: 0.24, z: 3.1 },
      tugRopePosB: { x: 9.1, y: 0.27, z: 3.1 },
      policeLightActive: true,
      policeLightPos: { x: 4.2, y: 0, z: 3.2 },
      bmwRoofProgress: 0.72,
    };

    const controller = new ReplaySessionController({
      host: { clientWidth: 1280, clientHeight: 720 } as HTMLElement,
      renderer: { render: vi.fn() } as unknown as THREE.WebGLRenderer,
      dollhouse: dollhouseSpy as unknown as ReplaySessionDeps['dollhouse'],
      cameraRig: {
        camera: new THREE.PerspectiveCamera(),
        update: vi.fn(),
      } as unknown as ReplaySessionDeps['cameraRig'],
      furnitureCutaway: { update: vi.fn() } as unknown as ReplaySessionDeps['furnitureCutaway'],
      worldRegistry: h.world,
      furnitureMeshes: new Map(),
      buildTool: { holdingId: null } as unknown as ReplaySessionDeps['buildTool'],
      propManager: h.props,
      speechOverlay: {
        enterReplayMode: vi.fn(),
        exitReplayMode: vi.fn(),
        applyReplaySnapshot: vi.fn(),
        setCutsceneTranslucent: vi.fn(),
        getActiveBubbleSnapshots: vi.fn(() => []),
        getSleepBubbleSnapshots: vi.fn(() => []),
        update: vi.fn(),
      } as unknown as ReplaySessionDeps['speechOverlay'],
      soundEngine: {
        isPoliceSirenActive: false,
        setPoliceSirenActive: vi.fn(),
      } as unknown as ReplaySessionDeps['soundEngine'],
      hud: {
        hideObjectMenu: vi.fn(),
        showToast: vi.fn(),
        updateAgentStatuses: vi.fn(),
      } as unknown as ReplaySessionDeps['hud'],
      replayRecorder: rec,
      petDirector: h.pet,
      activityDirector: h.activity,
      setSceneDirector: h.setScene,
      setSceneCallbacks: { showBubble: vi.fn() },
      rigs: rigs as unknown as ReplaySessionDeps['rigs'],
      gingerRig: makeMockRig() as unknown as ReplaySessionDeps['gingerRig'],
      agentsById: {
        kandy: h.agents.kandy,
        rani: h.agents.rani,
        raja: h.agents.raja,
        billie: h.agents.billie,
        milo: h.agents.milo,
      },
      gingerAgent: h.agents.ginger!,
      liveVfxState,
    });

    // 1. Recording while live adds frames; recording while soft-paused adds ZERO frames!
    controller.recordLiveFrame(0.0);
    controller.recordLiveFrame(0.15);
    const countBeforePause = rec.frameCount;
    expect(countBeforePause).toBeGreaterThanOrEqual(2);

    controller.recordLiveFrame(0.2, true);
    controller.recordLiveFrame(0.2, true);
    expect(rec.frameCount).toBe(countBeforePause);

    // 2. Entering paused Replay and rendering MUST call dollhouse.update(0, ...) and apply tug/police/BMW VFX
    controller.enterReplayAt(0.05, false);
    controller.renderReplayTick(0.016);
    expect(dollhouseSpy.update).toHaveBeenCalledWith(0, expect.anything());
    expect(dollhouseSpy.setTugRopeVFX).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ x: expect.any(Number) }),
      expect.objectContaining({ x: expect.any(Number) })
    );
    expect(dollhouseSpy.setPoliceLightState).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ x: expect.any(Number) })
    );
    expect(dollhouseSpy.setBmwRoofReplayPose).toHaveBeenCalledWith(expect.closeTo(0.72, 2));

    // 3. Exiting Replay Mode MUST clear the BMW replay override (`null`) to restore live roof state
    controller.exitReplayMode();
    expect(dollhouseSpy.setBmwRoofReplayPose).toHaveBeenLastCalledWith(null);
    });
  });

  it('Task 4: LayoutStorage migration respects wallMounted separation and never nudges migrated items onto stairs, chimney, or interior walls', () => {
    const makeMockStorage = () => {
      const store = new Map<string, string>();
      return {
        get length() {
          return store.size;
        },
        clear: () => store.clear(),
        getItem: (k: string) => store.get(k) ?? null,
        key: (i: number) => [...store.keys()][i] ?? null,
        removeItem: (k: string) => {
          store.delete(k);
        },
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      } as Storage;
    };

    const allMigIds = getRegisteredMigrationIds();

    // 1. Wall-mounted item (maker_pegboard_1 at floor 0, x=24, z=11, rot=90) migrating above custom floor furniture at (24,11)
    // MUST stay at its exact valid wall spot (24,11) instead of being falsely treated as a floor collision!
    {
      const storage = makeMockStorage();
      storage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          savedAt: Date.now(),
          placements: [
            { instanceId: 'custom_pot_under_peg', defId: 'terracotta_pot', floor: 0, x: 24, z: 11, rotation: 0 },
          ],
          appliedMigrations: allMigIds.filter((id) => id !== 'v1.40_maker_pegboard'),
        })
      );

      const loaded = loadLayoutPlacements(storage)!;
      const peg = loaded.find((p) => p.instanceId === 'maker_pegboard_1');
      expect(peg).toBeDefined();
      expect(peg).toMatchObject({ floor: 0, x: 24, z: 11, rotation: 90 });

      const g = new NavGrid();
      const w = new WorldRegistry(g, true, loaded);
      expect(w.get('maker_pegboard_1')).toBeDefined();
      expect(w.get('custom_pot_under_peg')).toBeDefined();
    }

    // 2. Floor item (milo_blanket_1 at floor 0, x=13, z=0) colliding with a custom user item at (13,0)
    // right beside the staircase/reserved tiles MUST NOT be nudged onto an invalid staircase/wall tile
    // (every migrated item MUST survive WorldRegistry construction without silently vanishing!).
    {
      const storage = makeMockStorage();
      // Occupy (13,0) so milo_blanket_1 must search outward; spiral checks dz=-1 (out), then dz=0, dx=-1 -> (12,0) which is STAIRS!
      storage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          savedAt: Date.now(),
          placements: [
            { instanceId: 'custom_blocker_13_0', defId: 'terracotta_pot', floor: 0, x: 13, z: 0, rotation: 0 },
          ],
          appliedMigrations: allMigIds.filter((id) => id !== 'v1.58_living_milo_blanket'),
        })
      );

      const loaded = loadLayoutPlacements(storage)!;
      const blanket = loaded.find((p) => p.instanceId === 'milo_blanket_1');
      expect(blanket).toBeDefined();

      const g = new NavGrid();
      const w = new WorldRegistry(g, true, loaded);
      expect(w.get('milo_blanket_1')).toBeDefined();
      expect(w.get('custom_blocker_13_0')).toBeDefined();
    }
  });

  it('Task 5: ConversationGen binds A/B/C speaker and bio slots strictly to thread.participants order even when speakerIds are passed reversed', () => {
    const registry = new BioRegistry(STARTER_BIOS);
    const gen = new ConversationGenerator(registry, [
      {
        id: 'test_slot_order_thread',
        title: 'Slot Order Integrity Check',
        participants: ['kandy', 'rani'],
        tags: ['living_room'],
        beats: [
          { speaker: 'A', text: 'Living the dream — {{A.fact:job_life}}!' },
          { speaker: 'B', text: 'Hmph, {{B.catchphrase}}' },
        ],
      },
    ]);

    // Pass reversed participant order ['rani', 'kandy'] with strictContext: true so the topic pack is selected deterministically!
    const conv = gen.generate(['rani', 'kandy'], {
      room: 'living_room',
      weather: 'clear',
      timeOfDay: 'afternoon',
      activity: 'hanging_out',
      strictContext: true,
    });

    expect(conv.source).toBe('topic_pack');
    expect(conv.threadId).toBe('test_slot_order_thread');
    expect(conv.beats[0].speakerId).toBe('kandy');
    expect(conv.traceTags.some((t) => t.startsWith('fact:kandy.'))).toBe(true);
    expect(conv.beats[0].text).not.toContain('{{A.');
    expect(conv.beats[1].speakerId).toBe('rani');
    expect(conv.beats[1].text).not.toContain('{{B.');
  });

  it('Task 5: priorityRulesData matches live main.ts base speeds and canon Lacey spelling', () => {
    const byId = new Map(CHARACTER_RULES_DATA.map((g) => [g.id, g]));
    expect(byId.get('kandy')?.subtitle).toContain('1.75 m/s');
    expect(byId.get('rani')?.subtitle).toContain('1.32 m/s');
    expect(byId.get('raja')?.subtitle).toContain('2.05 m/s');
    expect(byId.get('billie')?.subtitle).toContain('1.15 m/s');
    expect(byId.get('milo')?.subtitle).toContain('2.15 m/s');

    const serialized = JSON.stringify({ CHARACTER_RULES_DATA, MASTER_MATRIX_ROWS });
    expect(serialized).not.toMatch(/\bLacy\b/);
    expect(serialized).toMatch(/\bLacey\b/);
  });

  it('Pro Review #1: Door Service Kandy lease fires onPreempt teardown AND Kitchen evacuation acquires lease BEFORE walkToTile', () => {
    // Part A: Preempting Kandy while Kandy holds door_service tears down doorPhase & releases Rani
    {
      const h = createSimHarness();
      h.agents.rani.position = { x: 11.6, y: 0, z: 0.75 }; // At front door inside
      h.agents.kandy.position = { x: 9.0, y: 0, z: 3.0 };
      expect(
        h.activity.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'front')
      ).toBe(true);
      expect(h.leases.isOwnedBy(h.agents.kandy, 'door_service')).toBe(true);
      expect(h.activity.doorServicePhase).toBe('summoning');

      // Emergency preemption on Kandy MUST tear down Door Service cleanly!
      expect(
        h.leases.tryAcquire(h.agents.kandy, {
          ownerId: 'ginger_raid',
          priority: LOCK_PRIORITY.emergency,
          allowPreempt: true,
        })
      ).toBe(true);
      expect(h.activity.doorServicePhase).toBe('idle');
      expect(h.leases.isOwnedBy(h.agents.rani, 'door_service')).toBe(false);
    }

    // Part B: Rani in Kitchen during rani_approaching_out evacuated by Ginger keeps her flee path on the SAME tick!
    {
      const h = createSimHarness();
      h.agents.rani.position = { x: 3.75, y: 0, z: 2.25 }; // Kitchen, away from back door
      h.agents.billie.position = { x: 8.5, y: 0, z: 3.5 }; // Living Room (not in Kitchen)
      expect(
        h.activity.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'back')
      ).toBe(true);
      expect(h.activity.doorServicePhase).toBe('rani_approaching_out');

      // Put Ginger inside Kitchen (`to_bowls`) so evacuateKitchenResidents runs for Rani
      const state = (h.activity as unknown as { state: Record<string, unknown> }).state;
      state.gingerIntruderPhase = 'to_bowls';
      state.gingerHardTimeout = 30;
      h.agents.ginger!.isOutdoors = false;
      h.agents.ginger!.position = { x: 2.75, y: 0, z: 3.75 };
      h.activity.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);

      expect(h.leases.isOwnedBy(h.agents.rani, 'ginger_raid')).toBe(true);
      expect(h.activity.doorServicePhase).toBe('idle');
      // Flee path MUST NOT have been wiped by a late teardownDoorService onPreempt!
      expect(h.agents.rani.path.length).toBeGreaterThan(0);
    }
  });

  it('Pro Review #2: Preempting a pet out of Play-Chase resets speedMultiplier on BOTH pets cleanly', () => {
    const h = createSimHarness();
    h.agents.raja.position = { x: 7.75, y: 0, z: 3.25 };
    h.agents.milo.position = { x: 8.25, y: 0, z: 3.25 };
    expect(
      h.pet.triggerPlayChase(h.grid, h.agents.raja, h.agents.milo, h.callbacks.showBubble, h.allAgents)
    ).toBe(true);
    expect(h.agents.raja.speedMultiplier).toBeGreaterThan(1.5);
    expect(h.agents.milo.speedMultiplier).toBeGreaterThan(1.5);

    // Preempt Raja via higher-priority emergency lease
    expect(
      h.leases.tryAcquire(h.agents.raja, {
        ownerId: 'ginger_raid',
        priority: LOCK_PRIORITY.emergency,
        allowPreempt: true,
      })
    ).toBe(true);

    expect(h.pet.isPlayChaseActive).toBe(false);
    expect(h.agents.raja.speedMultiplier).toBe(1.0);
    expect(h.agents.milo.speedMultiplier).toBe(1.0);
    expect(h.leases.hasLease(h.agents.milo)).toBe(false);
  });

  it('Pro Review #3: SetSceneDirector start_motion acquires Ginger lease BEFORE mutating position/isOutdoors/inFreeformMotion', () => {
    const h = createSimHarness();
    const ginger = h.agents.ginger!;
    // Register an active ginger_raid lease whose onPreempt calls teardownGingerIntruder (which sets isOutdoors=true & moves ginger to spawn!)
    expect(
      h.activity.triggerGingerIntruder(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.leases.isOwnedBy(ginger, 'ginger_raid')).toBe(true);

    // Register a minimal 1-beat scene that immediately runs start_motion(ginger_intrude)
    h.setScene.registerScene({
      id: 'test_ginger_preempt_scene',
      title: 'Test Ginger Motion Preempt',
      icon: '🛡️',
      leadId: 'billie',
      participants: ['billie'],
      stageSpots: {
        billie: { tile: { floor: 0, x: 15, z: 5 }, facingYaw: 0 },
      },
      beats: [
        {
          kind: 'start_motion',
          actor: 'ginger',
          motionKind: 'ginger_intrude',
        } as never,
      ],
    } as never);

    // Directly drive executeBeat with a valid 'start_motion' beat on ginger
    const execBeat = (
      h.setScene as unknown as {
        executeBeat: (
          beat: { type: 'start_motion'; actor: 'ginger'; kind: 'ginger_intrude' },
          def: { leadId: 'billie' },
          grid: NavGrid,
          agents: ActivityAgents,
          allAgents: readonly CharacterAgent[],
          callbacks: { showBubble: ReturnType<typeof vi.fn> }
        ) => boolean;
      }
    ).executeBeat.bind(h.setScene);

    execBeat(
      { type: 'start_motion', actor: 'ginger', kind: 'ginger_intrude' },
      { leadId: 'billie' },
      h.grid,
      h.agents,
      h.allAgents,
      { showBubble: vi.fn() }
    );

    expect(h.leases.isOwnedBy(ginger, 'set_scene')).toBe(true);
    expect(ginger.isOutdoors).toBe(false);
    expect(ginger.inFreeformMotion).toBe(true);
    expect(ginger.position.x).toBeCloseTo(4.85, 2);
  });

  it('Pro Review #4: v1.39_bambu_spool_stack resolves custom furniture collisions and keeps all 6 spools stacked on a valid tile', () => {
    const store = new Map<string, string>();
    const storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => [...store.keys()][i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    } as Storage;

    const allMigIds = getRegisteredMigrationIds();
    storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          // User already placed a custom pot on (23, 13) before v1.39 spools existed!
          { instanceId: 'custom_pot_23_13', defId: 'terracotta_pot', floor: 0, x: 23, z: 13, rotation: 0 },
        ],
        appliedMigrations: allMigIds.filter((id) => id !== 'v1.39_bambu_spool_stack'),
      })
    );

    const loaded = loadLayoutPlacements(storage)!;
    const g = new NavGrid();
    const w = new WorldRegistry(g, true, loaded);
    const spools = w.getAll().filter((o) => o.def.defId === 'bambu_spool');
    expect(spools.length).toBe(6);
    expect(w.get('custom_pot_23_13')).toBeDefined();
    // All 6 migrated spools should stay neatly stacked together on the same valid tile!
    const uniqueTiles = new Set(spools.map((s) => `${s.floor}:${s.x},${s.z}`));
    expect(uniqueTiles.size).toBe(1);
    expect(spools.map((s) => s.stackLevel).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
