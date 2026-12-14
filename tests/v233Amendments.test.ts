import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TILE_SIZE, WALL_THICKNESS } from '../src/config/houseLayout';
import {
  pickBellyRollRequest,
  pickKandyBellyRubLine,
  type AffectionPetId,
} from '../src/dialogue/petAffectionAndTug';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  buildMiloTeddyMesh,
  buildMiloTugRopeMesh,
} from '../src/render/models/householdProps';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { LAYOUT_STORAGE_KEY, loadLayoutPlacements } from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

interface SimHarness {
  grid: NavGrid;
  world: WorldRegistry;
  props: TabletopPropManager;
  agents: ActivityAgents;
  allAgents: CharacterAgent[];
  director: HouseholdActivityDirector;
  callbacks: ActivityCallbacks;
  bubbles: Array<{ id: string; text: string }>;
  tugVfxCalls: Array<{ active: boolean; posA?: { x: number; y: number; z: number }; posB?: { x: number; y: number; z: number } }>;
  step: (seconds: number) => void;
}

function createHarness(): SimHarness {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(true);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 14, z: 6 },
    maxSpeed: 1.75,
    radius: 0.28,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 18, z: 6 },
    maxSpeed: 1.35,
    radius: 0.22,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 16, z: 4 },
    maxSpeed: 1.65,
    radius: 0.21,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 19, z: 4 },
    maxSpeed: 1.4,
    radius: 0.22,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 15, z: 2 },
    maxSpeed: 1.55,
    radius: 0.22,
  });

  const agents: ActivityAgents = { kandy, rani, raja, billie, milo };
  const allAgents = [kandy, rani, raja, billie, milo];
  const director = new HouseholdActivityDirector();
  director.syncHomePositions(world);

  const bubbles: Array<{ id: string; text: string }> = [];
  const tugVfxCalls: SimHarness['tugVfxCalls'] = [];
  const callbacks: ActivityCallbacks = {
    showBubble: (id, _label, _color, text) => {
      bubbles.push({ id, text });
    },
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    setTugRopeVFX: (active, posA, posB) => {
      tugVfxCalls.push({ active, posA, posB });
    },
  };

  const step = (seconds: number) => {
    const dt = 0.05;
    const ticks = Math.ceil(seconds / dt);
    for (let i = 0; i < ticks; i++) {
      director.update(
        dt,
        grid,
        world,
        props,
        agents,
        allAgents,
        false,
        'afternoon',
        'clear',
        callbacks,
        true
      );
      for (const a of allAgents) {
        a.update(dt, grid, world, allAgents, false, 'afternoon');
      }
    }
  };

  return { grid, world, props, agents, allAgents, director, callbacks, bubbles, tugVfxCalls, step };
}

describe('V2.33 Amendments — Milo Size, Toilet 2s Sit & Knee Wipe, Subtle Halos, 2x Teddy, Belly Rubs & Rainbow Tug Rope', () => {
  it('1. scales Milo cleanly to ~95% of cats height in Classic rig', () => {
    const miloRig = new CharacterRig('milo');
    const rajaRig = new CharacterRig('raja');
    miloRig.setGlbPilotEnabled(false);
    rajaRig.setGlbPilotEnabled(false);
    miloRig.root.updateMatrixWorld(true);
    rajaRig.root.updateMatrixWorld(true);

    const miloBox = new THREE.Box3().setFromObject(miloRig.root.getObjectByName('milo_root')!);
    const rajaBox = new THREE.Box3().setFromObject(rajaRig.root.getObjectByName('raja_root')!);
    const miloH = miloBox.max.y - miloBox.min.y;
    const rajaH = rajaBox.max.y - rajaBox.min.y;
    // Milo stands tall & proud (~85-105% of classic cat body+ears; exact 0.437/0.46 = 95% in 3D GLB!)
    expect(miloH / rajaH).toBeGreaterThan(0.8);
    expect(miloH / rajaH).toBeLessThan(1.1);
  });

  it('2. holds Kandy seated on the toilet for ~2.0s before wiping, and keeps wiping pose at gentle knee-level lean', () => {
    const h = createHarness();
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 1.75, y: 2.9, z: 3.75 };
    expect(
      h.director.triggerKandyToilet(h.grid, h.world, h.agents, h.allAgents, h.callbacks, 'poo')
    ).toBe(true);

    let sittingTime = 0;
    let sawWiping = false;
    const dt = 0.05;
    for (let i = 0; i < 600; i++) {
      h.director.update(
        dt,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks,
        true
      );
      for (const a of h.allAgents) a.update(dt, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.kandyToiletPhase === 'sitting_poo') {
        sittingTime += dt;
      }
      if (h.director.kandyToiletPhase === 'wiping') {
        sawWiping = true;
        break;
      }
    }
    expect(sawWiping).toBe(true);
    expect(sittingTime).toBeGreaterThanOrEqual(1.85);
    expect(sittingTime).toBeLessThanOrEqual(2.25);

    // Classic Kandy toilet_wipe posture stays gently upright (knee-level, NOT hunched down to feet!)
    const kandyRig = new CharacterRig('kandy');
    kandyRig.setGlbPilotEnabled(false);
    kandyRig.setKandyAction('toilet_wipe');
    kandyRig.syncAndUpdate(0.9, { x: 1, y: 2.9, z: 4 }, 0, 'sitting', 0, false);
    const torso = kandyRig.root.getObjectByName('k_torso');
    expect(torso).toBeDefined();
    expect(torso!.rotation.x).toBeLessThanOrEqual(0.24);
  });

  it('3. keeps Raja & Billie angel halos subtle when standing and strictly same slim size (no thickening) while running/spinning', () => {
    for (const id of ['raja', 'billie'] as const) {
      const rig = new CharacterRig(id);
      rig.setGlbPilotEnabled(false);
      // Standing idle
      rig.syncAndUpdate(0.5, { x: 5, y: 0, z: 3 }, 0, 'idle', 0, false);
      const normalRing = rig.root.getObjectByName(`${id}_NormalHaloRing`) as THREE.Mesh | undefined;
      expect(normalRing).toBeDefined();
      const mat = normalRing!.material as THREE.MeshStandardMaterial;
      expect(mat.emissiveIntensity).toBeLessThanOrEqual(0.45);

      const haloGroup = normalRing!.parent!;
      const auraMesh = haloGroup.children.find(
        (c) => c instanceof THREE.Mesh && c !== normalRing
      ) as THREE.Mesh | undefined;
      expect(auraMesh).toBeDefined();
      const idleScale = auraMesh!.scale.clone();

      // Running fast / playBoost
      for (let i = 0; i < 25; i++) {
        rig.syncAndUpdate(0.05, { x: 5 + i * 0.1, y: 0, z: 3 }, 0, 'walking', 2.4, true);
      }
      // Halo must stay the EXACT same slim scale (1, 1, 1) — never thickened up while running!
      expect(auraMesh!.scale.x).toBeCloseTo(idleScale.x, 3);
      expect(auraMesh!.scale.y).toBeCloseTo(idleScale.y, 3);
      expect(auraMesh!.scale.z).toBeCloseTo(idleScale.z, 3);
      expect(auraMesh!.scale.x).toBeCloseTo(1, 3);
    }
  });

  it('4a. lets all 4 pets roll belly-up on the floor; Queen Rani mocks/ignores others and NEVER obliges', () => {
    const allPets: AffectionPetId[] = ['rani', 'raja', 'billie', 'milo'];
    for (const petId of allPets) {
      expect(pickBellyRollRequest(petId).length).toBeGreaterThan(10);
    }

    // Place ONLY Queen Rani near Raja (move Kandy, Billie, Milo upstairs so Rani is the only nearby character!)
    const h = createHarness();
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 8, y: 2.9, z: 3 };
    h.agents.billie.floor = 1;
    h.agents.billie.position = { x: 9, y: 2.9, z: 3 };
    h.agents.milo.floor = 1;
    h.agents.milo.position = { x: 10, y: 2.9, z: 3 };
    h.agents.raja.floor = 0;
    h.agents.raja.position = { x: 8.25, y: 0, z: 2.75 };
    h.agents.rani.floor = 0;
    h.agents.rani.position = { x: 9.25, y: 0, z: 2.75 };

    expect(
      h.director.triggerPetBellyRoll('raja', h.grid, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.agents.raja.catAction).toBe('belly_roll');

    h.step(2.0);
    expect(h.director.didRaniMockBelly).toBe(true);
    expect(h.director.bellyRollHelperId).toBeNull(); // Queen Rani NEVER obliges!
    expect(h.bubbles.some((b) => b.id === 'rani')).toBe(true);

    // Let Raja time out cleanly without takers & stand back up
    h.step(6.0);
    expect(h.director.isBellyRollActive).toBe(false);
    expect(h.agents.raja.catAction).toBe('none');
  });

  it('4b. lets nearby pets oblige in their own manner and gives Kandy extra-affectionate per-pet tailored rubs', () => {
    // Part 1: Nearby pet (Billie) obliges Milo's belly roll!
    const h1 = createHarness();
    h1.agents.kandy.floor = 1;
    h1.agents.kandy.position = { x: 8, y: 2.9, z: 3 };
    h1.agents.raja.floor = 1;
    h1.agents.raja.position = { x: 9, y: 2.9, z: 3 };
    h1.agents.rani.floor = 1;
    h1.agents.rani.position = { x: 10, y: 2.9, z: 3 };
    h1.agents.milo.floor = 0;
    h1.agents.milo.position = { x: 8.25, y: 0, z: 2.75 };
    h1.agents.billie.floor = 0;
    h1.agents.billie.position = { x: 9.25, y: 0, z: 2.75 };

    expect(
      h1.director.triggerPetBellyRoll('milo', h1.grid, h1.agents, h1.allAgents, h1.callbacks)
    ).toBe(true);
    let sawPetOblige = false;
    let sawBliss = false;
    for (let i = 0; i < 200; i++) {
      h1.step(0.05);
      if (h1.director.bellyRollHelperId === 'billie' && h1.agents.billie.catAction === 'affection_nuzzle') {
        sawPetOblige = true;
      }
      if (h1.agents.milo.miloAction === 'belly_roll_bliss') {
        sawBliss = true;
      }
    }
    expect(sawPetOblige).toBe(true);
    expect(sawBliss).toBe(true);
    expect(h1.director.isBellyRollActive).toBe(false);
    expect(h1.agents.milo.miloAction).toBe('none');
    expect(h1.agents.billie.catAction).toBe('none');

    // Part 2: Kandy's extra-affectionate rubs are unique per pet & use kandyAction === 'belly_rub'
    const kandyLines = new Set([
      pickKandyBellyRubLine('rani'),
      pickKandyBellyRubLine('raja'),
      pickKandyBellyRubLine('billie'),
      pickKandyBellyRubLine('milo'),
    ]);
    expect(kandyLines.size).toBe(4);

    const h2 = createHarness();
    h2.agents.kandy.floor = 0;
    h2.agents.kandy.position = { x: 8.75, y: 0, z: 2.75 };
    h2.agents.rani.floor = 0;
    h2.agents.rani.position = { x: 7.75, y: 0, z: 2.75 };
    expect(
      h2.director.triggerPetBellyRoll('rani', h2.grid, h2.agents, h2.allAgents, h2.callbacks, 'kandy')
    ).toBe(true);

    let sawKandyRub = false;
    for (let i = 0; i < 220; i++) {
      h2.step(0.05);
      if (h2.agents.kandy.kandyAction === 'belly_rub' && h2.agents.rani.catAction === 'belly_roll_bliss') {
        sawKandyRub = true;
      }
    }
    expect(sawKandyRub).toBe(true);
    expect(h2.director.isBellyRollActive).toBe(false);
    expect(h2.agents.kandy.kandyAction).toBe('none');
  });

  it('5. doubles Milo teddy bear size cleanly within tile/skirting/TV bounds while preserving teddy routine', () => {
    const skirtingInnerZ = -TILE_SIZE / 2 + WALL_THICKNESS / 2 + 0.0125;
    const teddyBox = new THREE.Box3().setFromObject(buildMiloTeddyMesh());
    const teddyH = teddyBox.max.y - teddyBox.min.y;
    expect(teddyH).toBeGreaterThan(0.42); // 2x original ~0.236m -> ~0.472m!
    expect(teddyBox.max.y).toBeLessThan(0.54); // Clears 0.54m TV bezel!
    expect(teddyBox.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2);
    expect(teddyBox.max.x).toBeLessThanOrEqual(TILE_SIZE / 2);
    expect(teddyBox.min.z).toBeGreaterThanOrEqual(skirtingInnerZ);
    expect(teddyBox.max.z).toBeLessThanOrEqual(TILE_SIZE / 2 + 0.005);

    const h = createHarness();
    h.agents.kandy.floor = 1; // Keep Kandy upstairs so Milo's Teddy routine can trigger
    h.agents.kandy.position = { x: 8, y: 2.9, z: 3 };
    expect(
      h.director.triggerMiloTeddyRoutine(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.director.isMiloTeddyRoutineActive).toBe(true);
  });

  it('6a. places Rainbow Tug Rope next to Milo lime ball under TV, migrates old saves, asks nearest-first & sulks if all 3 refuse', () => {
    const ropeBox = new THREE.Box3().setFromObject(buildMiloTugRopeMesh());
    expect(ropeBox.max.x - ropeBox.min.x).toBeGreaterThan(0.25);

    const h = createHarness();
    const ball = h.world.get('milo_ball_1');
    const rope = h.world.get('milo_tug_rope_1');
    expect(ball).toMatchObject({ floor: 0, x: 14, z: 0 });
    expect(rope).toMatchObject({ floor: 0, x: 15, z: 0 });

    // Migration adds milo_tug_rope_1 to older saved layouts automatically!
    const store = new Map<string, string>();
    const mockStorage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => [...store.keys()][i] ?? null,
      removeItem: (k: string) => store.delete(k),
      setItem: (k: string, v: string) => store.set(k, v),
    } as Storage;
    mockStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [{ instanceId: 'milo_ball_1', defId: 'milo_ball', floor: 0, x: 14, z: 0, rotation: 0 }],
        appliedMigrations: ['v2.7_living_milo_teddy'],
      })
    );
    const migrated = loadLayoutPlacements(mockStorage)!;
    expect(migrated.some((p) => p.defId === 'milo_tug_rope' && p.x === 15 && p.z === 0)).toBe(true);

    // Position Billie closest, then Raja, then Rani farthest from the rope (x: 7.75, z: 0.25)
    h.agents.billie.position = { x: 7.75, y: 0, z: 1.75 };
    h.agents.raja.position = { x: 8.75, y: 0, z: 3.25 };
    h.agents.rani.position = { x: 10.75, y: 0, z: 5.25 };

    expect(
      h.director.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks, {
        forcedDecisions: { billie: false, raja: false, rani: false },
      })
    ).toBe(true);

    let sawSulking = false;
    let recordedOrder: readonly string[] = [];
    for (let i = 0; i < 650; i++) {
      h.step(0.05);
      if (recordedOrder.length === 0 && h.director.miloTugCandidates.length === 3) {
        recordedOrder = [...h.director.miloTugCandidates];
      }
      if (h.director.miloTugPhase === 'sulking' && h.agents.milo.miloAction === 'sulk') {
        sawSulking = true;
      }
    }
    expect(recordedOrder).toEqual(['billie', 'raja', 'rani']); // Strictly nearest -> farthest!
    expect(sawSulking).toBe(true);
    expect(h.director.isMiloTugActive).toBe(false);
    expect(h.world.get('milo_tug_rope_1')).toMatchObject({ floor: 0, x: 15, z: 0 });
  });

  it('6b. plays 3 quick Best-of-3 tug games in Living Room center with Raja/Billie with live rope VFX & returns rope home', () => {
    const h = createHarness();
    h.agents.raja.position = { x: 7.75, y: 0, z: 1.75 };
    h.agents.billie.position = { x: 9.75, y: 0, z: 4.25 };
    h.agents.rani.position = { x: 10.75, y: 0, z: 5.25 };

    expect(
      h.director.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks, {
        forcedDecisions: { raja: true },
        forcedRoundWinners: ['milo', 'cat', 'milo'],
      })
    ).toBe(true);

    let maxRoundSeen = 0;
    let sawLiveRopeVfx = false;
    let sawPullPose = false;
    let finalScore = { milo: 0, cat: 0, round: 0 };

    for (let i = 0; i < 600; i++) {
      h.step(0.05);
      if (h.director.miloTugScore.round > maxRoundSeen) {
        maxRoundSeen = h.director.miloTugScore.round;
      }
      if (h.director.miloTugPhase === 'tug_playing_round' || h.director.miloTugPhase === 'tug_round_result') {
        finalScore = { ...h.director.miloTugScore };
        if (h.agents.milo.miloAction === 'tug_pull' && h.agents.raja.catAction === 'tug_pull') {
          sawPullPose = true;
        }
      }
      if (h.tugVfxCalls.some((c) => c.active && c.posA && c.posB)) {
        sawLiveRopeVfx = true;
      }
    }

    expect(maxRoundSeen).toBe(3);
    expect(finalScore.milo).toBe(2);
    expect(finalScore.cat).toBe(1);
    expect(sawPullPose).toBe(true);
    expect(sawLiveRopeVfx).toBe(true);
    expect(h.tugVfxCalls[h.tugVfxCalls.length - 1]?.active).toBe(false);
    expect(h.director.isMiloTugActive).toBe(false);
    expect(h.world.get('milo_tug_rope_1')).toMatchObject({ floor: 0, x: 15, z: 0 });
  });

  it('6c. has Queen Rani drag upside-down Milo across the Living Room floor, walk off laughing, and Milo returns rope home', () => {
    const h = createHarness();
    h.agents.rani.position = { x: 7.75, y: 0, z: 1.75 };
    h.agents.raja.position = { x: 10.25, y: 0, z: 5.25 };
    h.agents.billie.position = { x: 10.75, y: 0, z: 5.25 };

    expect(
      h.director.triggerMiloTugRope(h.grid, h.world, h.agents, h.allAgents, h.callbacks, {
        forcedDecisions: { rani: true },
      })
    ).toBe(true);

    let sawUpsideDownDrag = false;
    let dragStartX = 0;
    let dragMinX = Infinity;
    let sawRaniLaughOff = false;

    for (let i = 0; i < 600; i++) {
      h.step(0.05);
      if (h.director.miloTugPhase === 'rani_dragging_milo') {
        if (!sawUpsideDownDrag) dragStartX = h.agents.milo.position.x;
        sawUpsideDownDrag = h.agents.milo.miloAction === 'tug_dragged_upside_down';
        dragMinX = Math.min(dragMinX, h.agents.milo.position.x);
      }
      if (h.director.miloTugPhase === 'rani_laugh_off') {
        sawRaniLaughOff = true;
      }
    }

    expect(sawUpsideDownDrag).toBe(true);
    expect(dragStartX - dragMinX).toBeGreaterThan(0.8); // Actually dragged visibly across the Living Room floor!
    expect(sawRaniLaughOff).toBe(true);
    expect(h.director.isMiloTugActive).toBe(false);
    expect(h.agents.milo.miloAction).toBe('none');
    expect(h.world.get('milo_tug_rope_1')).toMatchObject({ floor: 0, x: 15, z: 0 });
  });
});
