import { describe, expect, it } from 'vitest';
import {
  LAYOUT_STORAGE_KEY,
  clearSavedLayout,
  getRegisteredMigrationIds,
  loadLayoutPlacements,
  saveLayoutPlacements,
} from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createMockStorage(): { storage: Storage; store: Map<string, string> } {
  const store = new Map<string, string>();
  const storage = {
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
  return { storage, store };
}

describe('LayoutStorage persistence and declarative migrations', () => {
  it('persists added, moved, and deleted furniture across new sessions/tabs via LayoutStorage', () => {
    const { storage: mockStorage, store } = createMockStorage();

    // Session 1: user adds a Cat Tree & Bedside Table (in Bedroom 2 open corner), moves Sofa & Radiator, AND deletes the Living Room armchair!
    const grid1 = new NavGrid();
    const world1 = new WorldRegistry(grid1, true);
    expect(world1.placeNew('cat_tree_custom_1', 'cat_tree', 0, 22, 11, 0).valid).toBe(true);
    expect(world1.placeNew('bedside_custom_2', 'bedside_table', 1, 10, 11, 0).valid).toBe(true);
    expect(world1.moveObject('bathroom_radiator_1', 1, 5, 9, 180).valid).toBe(true);
    expect(world1.moveObject('navy_sofa_1', 0, 14, 5, 0).valid).toBe(true);
    expect(world1.removeObject('navy_armchair_1').valid).toBe(true);

    expect(saveLayoutPlacements(world1.getAll(), mockStorage)).toBe(true);
    expect(store.has(LAYOUT_STORAGE_KEY)).toBe(true);

    // Session 2 (brand-new browser tab): reload from storage into a clean NavGrid + WorldRegistry!
    const restored = loadLayoutPlacements(mockStorage);
    expect(restored).not.toBeNull();

    const grid2 = new NavGrid();
    const world2 = new WorldRegistry(grid2, true, restored);

    expect(world2.get('cat_tree_custom_1')).toBeDefined();
    expect(world2.get('bedside_custom_2')).toBeDefined();
    expect(world2.get('bathroom_radiator_1')?.x).toBe(5);
    expect(world2.get('navy_sofa_1')?.x).toBe(14);
    expect(world2.get('navy_sofa_1')?.z).toBe(5);
    expect(world2.get('navy_armchair_1')).toBeUndefined(); // Deletion persisted!
    expect(grid2.isWalkable(0, 11, 10)).toBe(true); // Old armchair footprint is now walkable!
    expect(grid2.isWalkable(1, 10, 11)).toBe(false); // Newly added Bedside Table blocks its tiles!

    // Corrupted JSON falls back cleanly to null (defaults), and clearSavedLayout resets cleanly
    mockStorage.setItem(LAYOUT_STORAGE_KEY, '{corrupt json');
    expect(loadLayoutPlacements(mockStorage)).toBeNull();
    clearSavedLayout(mockStorage);
    expect(loadLayoutPlacements(mockStorage)).toBeNull();

    // Pre-V1.23 saved layout with user's custom bathroom_sink_custom_1 keeps it without duplicating bathroom_sink_1,
    // adds any missing defaults (bathtub, toilet, radiator, dresser) ONCE, and respects subsequent deletions!
    mockStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'bathroom_sink_custom_1', defId: 'bathroom_sink', floor: 1, x: 1, z: 0, rotation: 0 },
        ],
      })
    );
    const migrated = loadLayoutPlacements(mockStorage)!;
    expect(migrated.filter((p) => p.defId === 'bathroom_sink').length).toBe(1); // No duplicate sink!
    expect(migrated.some((p) => p.instanceId === 'bathroom_sink_custom_1')).toBe(true);
    expect(migrated.some((p) => p.instanceId === 'bathtub_1')).toBe(true);
    expect(migrated.some((p) => p.instanceId === 'oak_white_dresser_1')).toBe(true);

    // Now delete oak_white_dresser_1 and save -> must STAY deleted on reload!
    const grid3 = new NavGrid();
    const world3 = new WorldRegistry(grid3, true, migrated);
    expect(world3.removeObject('oak_white_dresser_1').valid).toBe(true);
    expect(saveLayoutPlacements(world3.getAll(), mockStorage)).toBe(true);
    const afterDelete = loadLayoutPlacements(mockStorage)!;
    expect(afterDelete.some((p) => p.instanceId === 'oak_white_dresser_1')).toBe(false);
    expect(afterDelete.some((p) => p.instanceId === 'bathroom_sink_custom_1')).toBe(true);
  });

  it('migrates elongated V1.25/V1.26 double_bed from z=10 to z=7 on Bedroom 1 South wall', () => {
    const { storage: mockMigStorage } = createMockStorage();
    mockMigStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 10, rotation: 180 },
        ],
        appliedMigrations: ['v1.25_bedroom_bed', 'v1.26_fix_south_radiator_rot'],
      })
    );

    const migratedBed = loadLayoutPlacements(mockMigStorage)!;
    expect(migratedBed.find((p) => p.instanceId === 'double_bed_1')).toMatchObject({
      floor: 1,
      x: 19,
      z: 7,
      rotation: 180,
    });
  });

  it('applies all declarative position/orientation migrations in order and auto-stamps every registered ID on save', () => {
    const registeredIds = getRegisteredMigrationIds();
    expect(registeredIds.length).toBeGreaterThanOrEqual(30);
    expect(new Set(registeredIds).size).toBe(registeredIds.length); // Zero duplicate migration IDs!

    const { storage: mockStorage } = createMockStorage();
    mockStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'bathroom_radiator_custom_1', defId: 'bathroom_radiator', floor: 1, x: 3, z: 9, rotation: 0 },
          { instanceId: 'rainbow_wicker_drawer_1', defId: 'rainbow_wicker_drawer', floor: 0, x: 21, z: 13, rotation: 180 },
          { instanceId: 'navy_sofa_1', defId: 'navy_sofa', floor: 0, x: 15, z: 9, rotation: 0 },
          { instanceId: 'navy_armchair_1', defId: 'navy_armchair', floor: 0, x: 12, z: 5, rotation: 0 },
          { instanceId: 'dyson_fan_1', defId: 'dyson_fan', floor: 0, x: 16, z: 0, rotation: 0 },
          { instanceId: 'terracotta_pot_1', defId: 'terracotta_pot', floor: 0, x: 17, z: 0, rotation: 0 },
          { instanceId: 'photo_fridge_freezer_1', defId: 'photo_fridge_freezer', floor: 0, x: 10, z: 12, rotation: 270 },
          { instanceId: 'milo_blanket_1', defId: 'milo_blanket', floor: 0, x: 13, z: 13, rotation: 180 },
          { instanceId: 'milo_teddy_1', defId: 'milo_teddy', floor: 0, x: 12, z: 13, rotation: 180 },
          { instanceId: 'milo_ball_1', defId: 'milo_ball', floor: 0, x: 14, z: 11, rotation: 180 },
        ],
      })
    );

    const healed = loadLayoutPlacements(mockStorage)!;
    expect(healed.find((p) => p.instanceId === 'bathroom_radiator_custom_1')?.rotation).toBe(180);
    expect(healed.find((p) => p.instanceId === 'rainbow_wicker_drawer_1')).toMatchObject({
      floor: 0,
      x: 19,
      z: 12,
      rotation: 180,
    });
    expect(healed.find((p) => p.instanceId === 'navy_sofa_1')).toMatchObject({
      floor: 0,
      x: 14,
      z: 12,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'navy_armchair_1')).toMatchObject({
      floor: 0,
      x: 11,
      z: 9,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'photo_fridge_freezer_1')).toMatchObject({
      floor: 0,
      x: 10,
      z: 12,
      rotation: 180,
    });
    expect(healed.find((p) => p.instanceId === 'terracotta_pot_1')).toMatchObject({
      floor: 0,
      x: 16,
      z: 0,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'dyson_fan_1')).toMatchObject({
      floor: 0,
      x: 17,
      z: 0,
      rotation: 0,
    });
    expect(healed.filter((p) => p.defId === 'striped_yellow_chair').length).toBe(2);
    expect(healed.find((p) => p.instanceId === 'striped_yellow_chair_1')).toMatchObject({
      floor: 0,
      x: 24,
      z: 6,
      rotation: 90,
    });
    expect(healed.find((p) => p.instanceId === 'striped_yellow_chair_2')).toMatchObject({
      floor: 0,
      x: 24,
      z: 10,
      rotation: 90,
    });
    expect(healed.find((p) => p.instanceId === 'pc_pedestal_desk_1')).toMatchObject({
      floor: 0,
      x: 22,
      z: 7,
      rotation: 90,
    });
    expect(healed.find((p) => p.instanceId === 'sihoo_office_chair_1')).toMatchObject({
      floor: 0,
      x: 21,
      z: 8,
      rotation: 270,
    });
    expect(healed.find((p) => p.instanceId === 'milo_teddy_1')).toMatchObject({
      floor: 0,
      x: 12,
      z: 0,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'milo_blanket_1')).toMatchObject({
      floor: 0,
      x: 13,
      z: 0,
      rotation: 0,
    });
    expect(healed.find((p) => p.instanceId === 'milo_ball_1')).toMatchObject({
      floor: 0,
      x: 14,
      z: 0,
      rotation: 0,
    });

    // Verify saveLayoutPlacements writes every single registered migration ID automatically
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    expect(saveLayoutPlacements(world.getAll(), mockStorage)).toBe(true);
    const saved = JSON.parse(mockStorage.getItem(LAYOUT_STORAGE_KEY)!) as {
      appliedMigrations: string[];
    };
    expect(saved.appliedMigrations).toEqual([...registeredIds]);
  });

  it('removes legacy royal_pet_bed from Living Room (floor 0) on migration', () => {
    const { storage } = createMockStorage();
    storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'royal_pet_bed_1', defId: 'royal_pet_bed', floor: 0, x: 13, z: 3, rotation: 0 },
          { instanceId: 'navy_sofa_1', defId: 'navy_sofa', floor: 0, x: 14, z: 12, rotation: 0 },
        ],
      })
    );
    const cleaned = loadLayoutPlacements(storage)!;
    expect(cleaned.some((p) => p.defId === 'royal_pet_bed' && p.floor === 0)).toBe(false);
    expect(cleaned.some((p) => p.defId === 'navy_sofa')).toBe(true);
  });
});
