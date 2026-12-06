import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SleepBubbleController } from '../src/app/SleepBubbleController';
import type { SpeechOverlay } from '../src/dialogue/SpeechOverlay';
import { buildClassicCharacter } from '../src/render/classic/ClassicCharacterBuilders';
import type { CharacterRigId, RigClipName } from '../src/render/CharacterRig';
import { DollhouseScene } from '../src/render/DollhouseScene';
import { DollhouseVfxController } from '../src/render/vfx/DollhouseVfxController';
import {
  glideOutdoorAroundHouse,
  segmentIntersectsRect2D,
  toiletLocalToWorld,
} from '../src/sim/activities/OutdoorNavigationHelper';
import {
  GRASS_Y,
  OUTDOOR_LIVING_OBSTACLE,
} from '../src/sim/activities/types';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  LAYOUT_STORAGE_KEY,
  getRegisteredMigrationIds,
  loadLayoutPlacements,
} from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (idx: number) => [...store.keys()][idx] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
  } as Storage;
}

function stubMockCanvasDocument(): void {
  const makeGrad = () => ({ addColorStop: vi.fn() });
  const makeCtx = () =>
    new Proxy(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        shadowColor: '',
        shadowBlur: 0,
        createLinearGradient: vi.fn(makeGrad),
        createRadialGradient: vi.fn(makeGrad),
        measureText: vi.fn(() => ({ width: 40 })),
      } as Record<string, unknown>,
      {
        get(target, prop: string) {
          if (prop in target) return target[prop];
          return vi.fn();
        },
      }
    );
  vi.stubGlobal('document', {
    createElement: vi.fn(() => ({
      width: 256,
      height: 256,
      getContext: vi.fn(makeCtx),
    })),
  });
  vi.stubGlobal(
    'Image',
    class FakeImage {
      crossOrigin = '';
      src = '';
    }
  );
}

describe('Phase 4 (V2.31) — Modular Architecture & Hardened Migrations', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('wires DollhouseScene cleanly to DollhouseVfxController with fixed 4-PointLight pool', () => {
    stubMockCanvasDocument();
    const dollhouse = new DollhouseScene();
    expect(dollhouse.vfx).toBeInstanceOf(DollhouseVfxController);

    // Trigger multiple VFX subsystems and tick update without spawning extra PointLights
    dollhouse.setFloorMode('downstairs');
    dollhouse.setThorLightning(true, { x: 8.5, y: 2.0, z: 3.0 });
    dollhouse.spawnGardenFlower('red_rose', 3.4, 8.2);
    dollhouse.setBathroomTapVFX(true, { x: 0.7, y: 3.0, z: 0.5 }, 0);
    dollhouse.update(0.05, new THREE.PerspectiveCamera());

    let pointLights = 0;
    dollhouse.scene.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLights++;
    });
    expect(pointLights).toBe(4);
    dollhouse.clearGardenFlowers();
  });

  it('builds all 6 classic procedural characters & costume refs via ClassicCharacterBuilders', () => {
    const ids: CharacterRigId[] = ['kandy', 'rani', 'raja', 'billie', 'milo', 'ginger'];
    const expectedClips: RigClipName[] = ['idle', 'walk', 'climb', 'sit', 'nap', 'eat', 'talk'];

    for (const id of ids) {
      const built = buildClassicCharacter(id);
      expect(built.mesh).toBeInstanceOf(THREE.Group);
      for (const clip of expectedClips) {
        expect(built.clips[clip], `Missing clip ${clip} for ${id}`).toBeInstanceOf(
          THREE.AnimationClip
        );
      }
      if (id === 'kandy') {
        expect(built.refs.kandyMjolnirGroup).not.toBeNull();
        expect(built.refs.thorCostumeParts.length).toBeGreaterThan(0);
      } else if (id === 'rani') {
        expect(built.refs.raniTiaraGroup).not.toBeNull();
        expect(built.refs.goddessCostumeParts.length).toBeGreaterThan(0);
      } else if (id === 'billie') {
        expect(built.refs.policeHaloGroup).not.toBeNull();
        expect(built.refs.commanderCostumeParts.length).toBeGreaterThan(0);
      } else if (id === 'milo') {
        expect(built.refs.superdogCostumeParts.length).toBeGreaterThan(0);
        expect(built.refs.miloLaserEyeGlow).not.toBeNull();
      }
    }
  });

  it('keeps OutdoorNavigationHelper geometry & obstacle steering strictly clear of house walls', () => {
    // Segment cutting straight across Living Room wall intersects OUTDOOR_LIVING_OBSTACLE
    expect(segmentIntersectsRect2D(3.5, 5.6, 13.5, 1.5, OUTDOOR_LIVING_OBSTACLE)).toBe(true);
    // Segment along the South lawn stays cleanly outside
    expect(segmentIntersectsRect2D(2.0, 8.5, 11.0, 8.5, OUTDOOR_LIVING_OBSTACLE)).toBe(false);

    // Local-to-world rotation check (90 deg)
    const rotated = toiletLocalToWorld({ x: 2, y: 3, z: 4 }, 90, 1, 0);
    expect(rotated.x).toBeCloseTo(2, 4);
    expect(rotated.y).toBeCloseTo(3, 4);
    expect(rotated.z).toBeCloseTo(5, 4);

    // Steering around Living Room corner from back patio toward front stepping stones
    const cat = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 7, z: 8 },
      maxSpeed: 2.2,
      radius: 0.2,
    });
    cat.isOutdoors = true;
    cat.position = { x: 3.5, y: GRASS_Y, z: 5.8 };
    const target = { x: 13.2, y: GRASS_Y, z: 1.5 };
    glideOutdoorAroundHouse(cat, target, 2.0, 0.25);
    // Should head South toward SW_LIVING_CORNER_GATE (z > 5.8) instead of North into the wall!
    expect(cat.position.z).toBeGreaterThan(5.8);
  });

  it('hardens LayoutStorage against invalid versions, out-of-house tiles, and custom migration collisions', () => {
    const storage = createMockStorage();

    // 1. Rejects unsupported schema version
    storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({ version: 99, savedAt: Date.now(), placements: [] })
    );
    expect(loadLayoutPlacements(storage)).toBeNull();

    // 2. Rejects garbage out-of-house coordinates (e.g. Back Patio recess x=2, z=12)
    const allMigs = [...getRegisteredMigrationIds()];
    storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        appliedMigrations: allMigs,
        placements: [
          { instanceId: 'garbage_pot', defId: 'terracotta_pot', floor: 0, x: 2, z: 12, rotation: 0 },
          { instanceId: 'valid_pot', defId: 'terracotta_pot', floor: 0, x: 16, z: 2, rotation: 0 },
        ],
      })
    );
    const cleaned = loadLayoutPlacements(storage)!;
    expect(cleaned.some((p) => p.instanceId === 'garbage_pot')).toBe(false);
    expect(cleaned.some((p) => p.instanceId === 'valid_pot')).toBe(true);

    // 3. Relocates newly migrated default item when a custom user object already occupies its tile!
    const migsWithoutDresser = allMigs.filter((id) => id !== 'v1.22_bedroom_dresser');
    storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        appliedMigrations: migsWithoutDresser,
        placements: [
          // User customized Bedroom 1 and put a terracotta pot right on (24, 0) where oak_white_dresser migrates!
          { instanceId: 'user_bedroom_pot', defId: 'terracotta_pot', floor: 1, x: 24, z: 0, rotation: 0 },
        ],
      })
    );
    const migrated = loadLayoutPlacements(storage)!;
    const userPot = migrated.find((p) => p.instanceId === 'user_bedroom_pot');
    const migratedDresser = migrated.find((p) => p.instanceId === 'oak_white_dresser_1');
    expect(userPot).toBeDefined();
    expect(migratedDresser).toBeDefined();
    expect(migratedDresser!.floor).toBe(1);
    // Dresser was cleanly shifted off (24, 0) so BOTH load into WorldRegistry without dropping either!
    expect(migratedDresser!.x !== 24 || migratedDresser!.z !== 0).toBe(true);

    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true, migrated);
    expect(world.get('user_bedroom_pot')).toBeDefined();
    expect(world.get('oak_white_dresser_1')).toBeDefined();
  });

  it('tracks and suppresses SleepBubbleController badges cleanly on nap start, suppression & wake', () => {
    const ctrl = new SleepBubbleController();
    const calls: Array<{ id: string; kind: 'sleep' | 'dream' | null; text: string }> = [];
    const fakeOverlay = {
      setSleepBubble: (id: string, kind: 'sleep' | 'dream' | null, text = '') => {
        calls.push({ id, kind, text });
      },
    } as unknown as SpeechOverlay;

    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 1, x: 20, z: 6 },
      maxSpeed: 1.9,
      radius: 0.2,
    });
    rani.state = 'napping';

    // Sleeping -> shows sleep badge
    ctrl.update(0.1, 'afternoon', false, 'both', [rani], fakeOverlay);
    expect(calls.length).toBe(1);
    expect(calls[0].id).toBe('rani');
    expect(calls[0].kind).toBe('sleep');

    // Suppressed (e.g. during Set Scene) -> clears badge cleanly
    ctrl.update(0.1, 'afternoon', true, 'both', [rani], fakeOverlay);
    expect(calls[calls.length - 1]).toEqual({ id: 'rani', kind: null, text: '' });
  });
});
