import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CAST_REGISTRY,
  CORE_RESIDENT_IDS,
  HUMAN_VISITOR_IDS,
  getCastDescriptor,
} from '../src/config/castRegistry';
import { SleepBubbleController } from '../src/app/SleepBubbleController';
import { pickSleepBubbleChoice } from '../src/dialogue/sleepDreams';
import { CharacterRig } from '../src/render/CharacterRig';
import { ActorRegistry } from '../src/sim/ActorRegistry';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { classifyChatActivity, discoverChatCandidates } from '../src/sim/ChatDiscovery';
import { HouseholdActivityDirector, type ActivityAgents, type ActivityCallbacks } from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { ReplayRecorder, type ReplayAgentSnapshot, type ReplayFrame } from '../src/sim/ReplayRecorder';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { createSeededRng, simRandom, withSeededRng } from '../src/sim/rng';

describe('Track 4 (V2.49) — Phase 3 Visitors Foundation', () => {
  it('Task 1: CAST_REGISTRY provides single-source-of-truth descriptors for all 12 cast members including 6 canon visitors', () => {
    expect(CORE_RESIDENT_IDS).toEqual(['kandy', 'rani', 'raja', 'billie', 'milo']);
    expect(HUMAN_VISITOR_IDS).toEqual(['max', 'suky', 'lacy', 'gavin', 'maggie', 'hope']);
    expect(Object.keys(CAST_REGISTRY)).toHaveLength(12);

    // Core household exact live speeds & heights
    expect(getCastDescriptor('kandy')).toMatchObject({
      species: 'human',
      archetype: 'humanoid',
      maxSpeed: 1.75,
      targetHeight: 1.8,
      role: 'resident',
    });
    expect(getCastDescriptor('rani').maxSpeed).toBe(1.32);
    expect(getCastDescriptor('raja').maxSpeed).toBe(2.05);
    expect(getCastDescriptor('billie').maxSpeed).toBe(1.15);
    expect(getCastDescriptor('milo')).toMatchObject({
      species: 'dog',
      archetype: 'dog',
      maxSpeed: 2.15,
      targetHeight: 0.437,
    });

    // Phase 3 canon visitors: Lacey display name, tall Max (1.03x), child Hope (0.78x), Gavin shades, Suky sari
    expect(getCastDescriptor('lacy').displayName).toBe('Lacey');
    expect(getCastDescriptor('max').targetHeight).toBeCloseTo(1.85, 2);
    expect(getCastDescriptor('hope').targetHeight).toBeCloseTo(1.4, 2);
    expect(getCastDescriptor('gavin').classicPalette?.glasses).toBe('sunglasses');
    expect(getCastDescriptor('suky').classicPalette?.hairStyle).toBe('sari_drape');
    expect(getCastDescriptor('hope').classicPalette?.hairStyle).toBe('ponytail');
  });

  it('Task 1: ActorRegistry manages core residents and dynamic Phase 3 visitors cleanly by role and species', () => {
    const registry = new ActorRegistry();
    for (const id of CORE_RESIDENT_IDS) {
      const desc = getCastDescriptor(id);
      registry.register({
        descriptor: desc,
        agent: new CharacterAgent({
          id: desc.id,
          displayName: desc.displayName,
          species: desc.species,
          startTile: desc.startTile,
          maxSpeed: desc.maxSpeed,
          radius: desc.radius,
          energyLevel: desc.energyLevel,
        }),
      });
    }

    expect(registry.getResidents()).toHaveLength(5);
    expect(registry.getVisitors()).toHaveLength(0);
    expect(registry.getBySpecies('human').map((e) => e.id)).toEqual(['kandy']);

    // Dynamically admit 2 Phase 3 human visitors (Max + Hope)
    for (const id of ['max', 'hope'] as const) {
      const desc = getCastDescriptor(id);
      registry.register({
        descriptor: desc,
        agent: new CharacterAgent({
          id: desc.id,
          displayName: desc.displayName,
          species: desc.species,
          startTile: desc.startTile,
          maxSpeed: desc.maxSpeed,
          radius: desc.radius,
          energyLevel: desc.energyLevel,
        }),
      });
    }

    expect(registry.getVisitors().map((e) => e.id)).toEqual(['max', 'hope']);
    expect(registry.getBySpecies('human').map((e) => e.id)).toEqual(['kandy', 'max', 'hope']);
    expect(registry.getActiveAgents()).toHaveLength(7);

    // Depart Max cleanly
    expect(registry.unregister('max')).toBe(true);
    expect(registry.has('max')).toBe(false);
    expect(registry.getVisitors().map((e) => e.id)).toEqual(['hope']);
  });

  it('Task 1: Seeded PRNG produces reproducible sequences and restores Math.random on exit/throw', () => {
    const rngA = createSeededRng(42);
    const rngB = createSeededRng(42);
    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);

    const run1 = withSeededRng(999, () => [simRandom(), Math.random(), simRandom()]);
    const run2 = withSeededRng(999, () => [simRandom(), Math.random(), simRandom()]);
    expect(run1).toEqual(run2);

    // Restores original Math.random even if callback throws
    const origMathRandom = Math.random;
    expect(() =>
      withSeededRng(123, () => {
        expect(Math.random).not.toBe(origMathRandom);
        throw new Error('boom');
      })
    ).toThrow('boom');
    expect(Math.random).toBe(origMathRandom);
  });

  it('Task 2: CharacterRig + parametric humanoid builder render all 6 Phase 3 visitors with canon heights and accessories', async () => {
    const measureVisibleHeight = (root: THREE.Object3D): number => {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const meshBox = new THREE.Box3();
      const visit = (node: THREE.Object3D): void => {
        if (!node.visible) return;
        if (node instanceof THREE.Mesh && node.geometry) {
          node.geometry.computeBoundingBox();
          if (node.geometry.boundingBox) {
            meshBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
            box.union(meshBox);
          }
        }
        for (const child of node.children) visit(child);
      };
      visit(root);
      return box.max.y - box.min.y;
    };

    const heights: Record<string, number> = {};
    const kandyRig = new CharacterRig('kandy', { deferGlbLoad: true });
    await kandyRig.ensureClassicRigLoaded();
    heights.kandy = measureVisibleHeight(kandyRig.root);

    for (const id of HUMAN_VISITOR_IDS) {
      const desc = getCastDescriptor(id);
      const rig = new CharacterRig(id, { deferGlbLoad: true });
      await rig.ensureClassicRigLoaded();
      expect(rig.hasClassicRigLoaded).toBe(true);
      expect(rig.headSocket.position.y).toBeCloseTo(desc.headSocketY, 2);
      expect(rig.carrySocket.position.x).toBeCloseTo(desc.carrySocketPos.x, 2);

      // Measure standing visible mesh height in neutral pose
      heights[id] = measureVisibleHeight(rig.root);

      // Exercise states, generic humanoid poses, and verify Kandy-only toggles are safe no-ops
      rig.setKandyTrousersDown(true);
      rig.setSmoking(true);
      rig.setCarriedItem('coffee_mug');
      for (const state of ['idle', 'walking', 'sitting', 'talking', 'napping'] as const) {
        rig.syncAndUpdate(0.1, { x: 1, y: 0, z: 2 }, 0.5, state, state === 'walking' ? 1.5 : 0);
      }
      for (const pose of ['bow', 'salute', 'look_up', 'none'] as const) {
        rig.setScenePose(pose);
        rig.syncAndUpdate(0.1, { x: 1, y: 0, z: 2 }, 0.5, 'idle', 0);
      }
      expect(Number.isFinite(rig.root.position.y)).toBe(true);

      // Canon signature accessories
      if (id === 'gavin') {
        expect(rig.root.getObjectByName('visitor_sunglasses')).toBeTruthy();
      }
      if (id === 'suky') {
        expect(rig.root.getObjectByName('visitor_sari_drape')).toBeTruthy();
      }
      if (id === 'hope') {
        expect(rig.root.getObjectByName('visitor_ponytail')).toBeTruthy();
      }
    }

    // Canon height ordering: Hope (0.78x) < Maggie/Suky/Lacey < Gavin < Kandy < Max (1.03x)
    expect(heights.hope).toBeLessThan(heights.maggie);
    expect(heights.maggie).toBeLessThan(heights.lacy);
    expect(heights.lacy).toBeLessThan(heights.gavin);
    expect(heights.gavin).toBeLessThan(heights.kandy);
    expect(heights.kandy).toBeLessThan(heights.max);
    expect(heights.hope / heights.kandy).toBeCloseTo(1.4 / 1.8, 1);
    expect(heights.max / heights.kandy).toBeCloseTo(1.85 / 1.8, 1);

    // Kandy's own bespoke parts remain intact
    expect(kandyRig.root.getObjectByName('Kandy_ThorHelmet')).toBeTruthy();
    expect(kandyRig.root.getObjectByName('Kandy_HeldCoffeeMug')).toBeTruthy();
  });

  it('Task 3: ReplayRecorder.sampleAt handles sparse visitor frames cleanly across arrival and departure', () => {
    const makeSnap = (id: ReplayAgentSnapshot['id'], x: number): ReplayAgentSnapshot => ({
      id,
      visible: true,
      floor: 0,
      position: { x, y: 0, z: 4 },
      yaw: 0,
      state: 'walking',
      speed: 1.5,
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
      statusLabel: 'Active',
    });

    const baseVfx = {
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

    const recorder = new ReplayRecorder(60, 10);
    // Frame 0 (t=0.1s): core 6 only (no Max yet)
    recorder.record(0.1, (timeSec): ReplayFrame => ({
      timeSec,
      agents: {
        kandy: makeSnap('kandy', 10),
        rani: makeSnap('rani', 11),
        raja: makeSnap('raja', 12),
        billie: makeSnap('billie', 13),
        milo: makeSnap('milo', 14),
        ginger: makeSnap('ginger', 5),
      },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: baseVfx,
    }));

    // Frame 1 (t=0.2s): Max has arrived at x=16
    recorder.record(0.1, (timeSec): ReplayFrame => ({
      timeSec,
      agents: {
        kandy: makeSnap('kandy', 11),
        rani: makeSnap('rani', 11),
        raja: makeSnap('raja', 12),
        billie: makeSnap('billie', 13),
        milo: makeSnap('milo', 14),
        ginger: makeSnap('ginger', 5),
        max: makeSnap('max', 16),
      },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: baseVfx,
    }));

    // Frame 2 (t=0.3s): Max walked to x=17
    recorder.record(0.1, (timeSec): ReplayFrame => ({
      timeSec,
      agents: {
        kandy: makeSnap('kandy', 12),
        rani: makeSnap('rani', 11),
        raja: makeSnap('raja', 12),
        billie: makeSnap('billie', 13),
        milo: makeSnap('milo', 14),
        ginger: makeSnap('ginger', 5),
        max: makeSnap('max', 17),
      },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: baseVfx,
    }));

    // Before midpoint between Frame 0 and Frame 1 (t=0.125): Max was not present yet
    const beforeArrival = recorder.sampleAt(0.125)!;
    expect(beforeArrival.agents.max).toBeUndefined();
    expect(beforeArrival.agents.kandy.position.x).toBeCloseTo(10.25, 2);

    // After midpoint between Frame 0 and Frame 1 (t=0.175): Max appears cleanly
    const afterArrival = recorder.sampleAt(0.175)!;
    expect(afterArrival.agents.max).toBeDefined();
    expect(afterArrival.agents.max.position.x).toBeCloseTo(16, 2);

    // Between Frame 1 and Frame 2 (t=0.25): Max interpolates smoothly from 16 -> 17
    const midWalk = recorder.sampleAt(0.25)!;
    expect(midWalk.agents.max).toBeDefined();
    expect(midWalk.agents.max.position.x).toBeCloseTo(16.5, 2);
  });

  it('Task 3: SleepBubbleController and pickSleepBubbleChoice handle visitors and unknown IDs safely', () => {
    for (const id of [...HUMAN_VISITOR_IDS, 'guest_unknown']) {
      const sleepChoice = pickSleepBubbleChoice(id, false);
      const dreamChoice = pickSleepBubbleChoice(id, true);
      expect(sleepChoice.kind).toBe('sleep');
      expect(sleepChoice.text.length).toBeGreaterThan(0);
      expect(dreamChoice.kind).toBe('dream');
      expect(dreamChoice.text.length).toBeGreaterThan(0);
    }

    const controller = new SleepBubbleController();
    const maxDesc = getCastDescriptor('max');
    const maxAgent = new CharacterAgent({
      id: maxDesc.id,
      displayName: maxDesc.displayName,
      species: maxDesc.species,
      startTile: { floor: 0, x: 18, z: 5 },
      maxSpeed: maxDesc.maxSpeed,
      radius: maxDesc.radius,
      energyLevel: maxDesc.energyLevel,
    });
    maxAgent.state = 'napping';

    const recorded: Array<{ id: string; kind: string | null; text?: string }> = [];
    const mockOverlay = {
      setSleepBubble: (id: string, kind: 'sleep' | 'dream' | null, text?: string) => {
        recorded.push({ id, kind, text });
      },
    } as unknown as Parameters<SleepBubbleController['update']>[5];

    controller.update(0.1, 'afternoon', false, 'both', [maxAgent], mockOverlay);
    expect(recorded).toHaveLength(1);
    expect(recorded[0].id).toBe('max');
    expect(recorded[0].kind).toBe('sleep');
    expect(recorded[0].text?.length).toBeGreaterThan(0);

    // Pro Review Fix #1: When sleeping visitor departs (unregistered / removed from agents),
    // SleepBubbleController MUST clear their sleep bubble and prune the stale tracker!
    controller.update(0.1, 'afternoon', false, 'both', [], mockOverlay);
    expect(recorded).toHaveLength(2);
    expect(recorded[1]).toEqual({ id: 'max', kind: null, text: undefined });
  });

  it('Pro Review Fix #2: PetBehaviorDirector and all HouseholdActivityDirector autonomous modules respect isAgentReservedForManual', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    const leases = new AgentLeaseManager();
    const petDirector = new PetBehaviorDirector(leases);
    const activityDirector = new HouseholdActivityDirector(leases);

    const mkAgent = (id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo', x: number, z: number) => {
      const d = getCastDescriptor(id);
      return new CharacterAgent({
        id: d.id,
        displayName: d.displayName,
        species: d.species,
        startTile: { floor: 0, x, z },
        maxSpeed: d.maxSpeed,
        radius: d.radius,
        energyLevel: d.energyLevel,
      });
    };

    const agents: ActivityAgents = {
      kandy: mkAgent('kandy', 17, 5),
      rani: mkAgent('rani', 19, 5),
      raja: mkAgent('raja', 16, 5),
      billie: mkAgent('billie', 18, 5),
      milo: mkAgent('milo', 15, 5),
    };
    const allAgents = [agents.kandy, agents.rani, agents.raja, agents.billie, agents.milo];
    const callbacks: ActivityCallbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn) => fn(),
    };

    // 1. PetBehaviorDirector play_chase MUST yield when Raja or Milo is reserved for a queued manual action
    for (let i = 0; i < 40; i++) {
      petDirector.update(
        1.0,
        grid,
        world,
        agents.billie,
        agents.milo,
        agents.raja,
        true,
        () => {},
        allAgents,
        undefined,
        (id) => id === 'raja'
      );
    }
    expect(petDirector.isPlayChaseActive).toBe(false);

    // 2. HouseholdActivityDirector autonomous Cat Flap, Milo Blanket, Milo Guard, and Kandy Tidy
    // MUST yield when those agents are reserved for queued Tier 3 manual commands!
    props.knockProp(props.getAll()[0].id, 'raja');
    activityDirector.zeroAllAutoCooldowns();
    activityDirector.update(
      0.1,
      grid,
      world,
      props,
      agents,
      allAgents,
      true,
      'night',
      'clear',
      callbacks,
      false,
      () => true
    );
    expect(activityDirector.isMiloBlanketRoutineActive).toBe(false);
    expect(activityDirector.isMiloGuardActive).toBe(false);
    expect(agents.kandy.path.length).toBe(0);

    // Also verify daytime Cat Flap autonomous trips yield when reserved
    activityDirector.zeroAllAutoCooldowns();
    activityDirector.update(
      0.1,
      grid,
      world,
      props,
      agents,
      allAgents,
      true,
      'afternoon',
      'clear',
      callbacks,
      false,
      () => true
    );
    expect(activityDirector.isCatUsingCatFlap('raja')).toBe(false);
    expect(activityDirector.isCatUsingCatFlap('billie')).toBe(false);
    expect(activityDirector.isCatUsingCatFlap('milo')).toBe(false);
  });

  it('Task 3: ChatDiscovery classifies human visitors by species (never pet_moment) and discovers 3-way human groups', () => {
    const mk = (id: 'kandy' | 'max' | 'gavin' | 'rani' | 'raja' | 'billie', x: number, z: number) => {
      const d = getCastDescriptor(id);
      return new CharacterAgent({
        id: d.id,
        displayName: d.displayName,
        species: d.species,
        startTile: { floor: 0, x, z },
        maxSpeed: d.maxSpeed,
        radius: d.radius,
        energyLevel: d.energyLevel,
      });
    };

    const kandy = mk('kandy', 17, 5);
    const max = mk('max', 18, 5);
    const gavin = mk('gavin', 19, 5);

    // Two human visitors without Kandy MUST NOT be classified as 'pet_moment'!
    expect(classifyChatActivity([max, gavin], 'living_room')).toBe('hanging_out');
    expect(classifyChatActivity([max, gavin], 'kitchen')).toBe('tea_coffee');

    // Three co-located humans in Living Room produce a 3-way candidate group with Kandy first
    const humanCandidates = discoverChatCandidates([max, gavin, kandy]);
    expect(humanCandidates).toContainEqual(['kandy', 'max', 'gavin']);
    expect(humanCandidates).toContainEqual(['kandy', 'max']);
    expect(humanCandidates).toContainEqual(['max', 'gavin']);

    // Three co-located cats in Kitchen keep the Kitchen Conspiracy & 'pet_moment'
    const rani = mk('rani', 5, 5);
    const raja = mk('raja', 6, 5);
    const billie = mk('billie', 7, 5);
    expect(classifyChatActivity([rani, raja, billie], 'kitchen')).toBe('pet_moment');
    const catCandidates = discoverChatCandidates([rani, raja, billie]);
    expect(catCandidates).toContainEqual(['rani', 'raja', 'billie']);
  });
});
