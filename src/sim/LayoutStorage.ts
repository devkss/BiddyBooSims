import { isInsideHouse, type FloorIndex } from '../config/houseLayout';
import {
  INITIAL_PLACEMENTS,
  OBJECT_CATALOG,
  type InitialPlacement,
  type RotationDeg,
} from '../config/objectCatalog';
import { NavGrid } from './NavGrid';
import { WorldRegistry, type PlacedObject } from './WorldRegistry';

export const LAYOUT_STORAGE_KEY = 'biddyboosims:furniture_layout:v1.20';

interface DefaultPlacementMigration {
  id: string;
  placement: InitialPlacement;
  skipIfDefExistsOnFloor?: boolean;
}

interface LayoutTransformMigration {
  id: string;
  apply: (
    valid: InitialPlacement[],
    seenIds: Set<string>,
    newlyInjectedIds: Set<string>
  ) => void;
}

/**
 * One-time additive layout migrations: when a newly requested default item is added in
 * a new build, existing localStorage users automatically receive it ONCE (without losing
 * their saved furniture), while still respecting future user moves or deletions!
 */
const DEFAULT_MIGRATIONS: ReadonlyArray<DefaultPlacementMigration> = [
  {
    id: 'v1.22_bedroom_dresser',
    placement: { instanceId: 'oak_white_dresser_1', defId: 'oak_white_dresser', floor: 1, x: 24, z: 0, rotation: 90 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_sink',
    placement: { instanceId: 'bathroom_sink_1', defId: 'bathroom_sink', floor: 1, x: 0, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_bathtub',
    placement: { instanceId: 'bathtub_1', defId: 'bathtub', floor: 1, x: 6, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_toilet',
    placement: { instanceId: 'toilet_1', defId: 'toilet', floor: 1, x: 0, z: 8, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_radiator',
    placement: { instanceId: 'bathroom_radiator_1', defId: 'bathroom_radiator', floor: 1, x: 3, z: 9, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.25_bedroom_open_wardrobe',
    placement: { instanceId: 'white_open_wardrobe_1', defId: 'white_open_wardrobe', floor: 1, x: 17, z: 13, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.25_bedroom_bed',
    placement: { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 7, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.25_bedroom_closed_wardrobe',
    placement: { instanceId: 'white_closed_wardrobe_1', defId: 'white_closed_wardrobe', floor: 1, x: 23, z: 13, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.36_marvel_bakers_rack',
    placement: { instanceId: 'marvel_bakers_rack_1', defId: 'marvel_bakers_rack', floor: 0, x: 18, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.37_living_rainbow_drawer',
    placement: { instanceId: 'rainbow_wicker_drawer_1', defId: 'rainbow_wicker_drawer', floor: 0, x: 19, z: 12, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.39_bambu_p2s_printer',
    placement: { instanceId: 'bambu_p2s_printer_1', defId: 'bambu_p2s_printer', floor: 0, x: 24, z: 13, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.40_alcove_maker_shelves',
    placement: { instanceId: 'alcove_maker_shelves_1', defId: 'alcove_maker_shelves', floor: 0, x: 22, z: 13, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.40_maker_pegboard',
    placement: { instanceId: 'maker_pegboard_1', defId: 'maker_pegboard', floor: 0, x: 24, z: 11, rotation: 90 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.44_rustic_iron_coffee_table',
    placement: { instanceId: 'rustic_iron_coffee_table_1', defId: 'rustic_iron_coffee_table', floor: 0, x: 15, z: 9, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.45_terracotta_pot',
    placement: { instanceId: 'terracotta_pot_1', defId: 'terracotta_pot', floor: 0, x: 16, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.45_dyson_fan',
    placement: { instanceId: 'dyson_fan_1', defId: 'dyson_fan', floor: 0, x: 17, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.47_marvel_hero_dresser',
    placement: { instanceId: 'marvel_hero_dresser_1', defId: 'marvel_hero_dresser', floor: 0, x: 20, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.47_mjolnir_filing_cabinet',
    placement: { instanceId: 'mjolnir_filing_cabinet_1', defId: 'mjolnir_filing_cabinet', floor: 0, x: 22, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.47_photo_fridge_freezer',
    placement: { instanceId: 'photo_fridge_freezer_1', defId: 'photo_fridge_freezer', floor: 0, x: 10, z: 12, rotation: 180 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.51_striped_yellow_chair_1',
    placement: { instanceId: 'striped_yellow_chair_1', defId: 'striped_yellow_chair', floor: 0, x: 24, z: 6, rotation: 90 },
    skipIfDefExistsOnFloor: false,
  },
  {
    id: 'v1.51_striped_yellow_chair_2',
    placement: { instanceId: 'striped_yellow_chair_2', defId: 'striped_yellow_chair', floor: 0, x: 24, z: 10, rotation: 90 },
    skipIfDefExistsOnFloor: false,
  },
  {
    id: 'v1.51_sihoo_office_chair_1',
    placement: { instanceId: 'sihoo_office_chair_1', defId: 'sihoo_office_chair', floor: 0, x: 21, z: 8, rotation: 270 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.52_pc_pedestal_desk',
    placement: { instanceId: 'pc_pedestal_desk_1', defId: 'pc_pedestal_desk', floor: 0, x: 22, z: 7, rotation: 90 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_kitchen_cat_bowls',
    placement: { instanceId: 'pet_bowls_1', defId: 'pet_bowls', floor: 0, x: 3, z: 9, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_kitchen_milo_bowls',
    placement: { instanceId: 'milo_corner_1', defId: 'milo_corner', floor: 0, x: 8, z: 5, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_living_milo_blanket',
    placement: { instanceId: 'milo_blanket_1', defId: 'milo_blanket', floor: 0, x: 13, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_living_milo_teddy',
    placement: { instanceId: 'milo_teddy_1', defId: 'milo_teddy', floor: 0, x: 12, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_living_milo_ball',
    placement: { instanceId: 'milo_ball_1', defId: 'milo_ball', floor: 0, x: 14, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.33_living_milo_tug_rope',
    placement: { instanceId: 'milo_tug_rope_1', defId: 'milo_tug_rope', floor: 0, x: 15, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_bedroom_raja_bed',
    placement: { instanceId: 'raja_cat_bed_1', defId: 'raja_cat_bed', floor: 1, x: 19, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.58_bedroom_billie_bed',
    placement: { instanceId: 'billie_cat_bed_1', defId: 'billie_cat_bed', floor: 1, x: 21, z: 0, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.51_living_arcade_machine',
    placement: { instanceId: 'arcade_machine_1', defId: 'arcade_machine', floor: 0, x: 24, z: 3, rotation: 90 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.51_living_white_oak_bookshelf',
    placement: { instanceId: 'white_oak_bookshelf_1', defId: 'white_oak_bookshelf', floor: 0, x: 24, z: 5, rotation: 90 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.58_living_cat_feather_wand',
    placement: { instanceId: 'cat_feather_wand_1', defId: 'cat_feather_wand', floor: 0, x: 15, z: 1, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.61_bedroom_washing_basket',
    placement: { instanceId: 'washing_basket_1', defId: 'washing_basket', floor: 1, x: 17, z: 3, rotation: 270 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.64_bedroom2_small_single_bed',
    placement: { instanceId: 'small_single_bed_1', defId: 'small_single_bed', floor: 1, x: 10, z: 6, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.64_bedroom2_pilates_mat',
    placement: { instanceId: 'pilates_mat_1', defId: 'pilates_mat', floor: 1, x: 13, z: 9, rotation: 0 },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v2.64_bedroom2_gym_weights_rack',
    placement: { instanceId: 'gym_weights_rack_1', defId: 'gym_weights_rack', floor: 1, x: 16, z: 10, rotation: 90 },
    skipIfDefExistsOnFloor: true,
  },
];

/**
 * Declarative registry of one-time coordinate, orientation, and multi-item upgrades.
 * Keeping every migration in one ordered table ensures `saveLayoutPlacements` automatically
 * stamps the exact same set of IDs with zero risk of drift.
 */
const POSITION_MIGRATIONS: ReadonlyArray<LayoutTransformMigration> = [
  {
    // Flip any earlier Bathroom South-wall radiator (z=9, rot=0) inward to rot=180
    id: 'v1.26_fix_south_radiator_rot',
    apply: (valid) => {
      for (const p of valid) {
        if (
          p.defId === 'bathroom_radiator' &&
          p.floor === 1 &&
          p.z === 9 &&
          p.x < 10 &&
          p.rotation === 0
        ) {
          p.rotation = 180;
        }
      }
    },
  },
  {
    // V1.27 elongated double_bed from 4x4 to 4x7: clamp saved beds so they stay in-bounds
    id: 'v1.27_elongated_double_bed',
    apply: (valid) => {
      for (const p of valid) {
        if (p.defId !== 'double_bed') continue;
        if (p.rotation === 0 || p.rotation === 180) {
          const maxZ = (p.x < 10 ? 10 : 14) - 7;
          if (p.z > maxZ) p.z = maxZ;
        } else {
          const maxX = 25 - 7;
          if (p.x > maxX) p.x = maxX;
        }
      }
    },
  },
  {
    // V1.38 added white chimney breast at Living Room South wall (X: 19..21, Z: 13)
    id: 'v1.38_chimney_breast_drawer_shift',
    apply: (valid) => {
      for (const p of valid) {
        if (
          p.defId === 'rainbow_wicker_drawer' &&
          p.floor === 0 &&
          p.z === 13 &&
          p.x >= 17 &&
          p.x <= 21
        ) {
          p.x = 19;
          p.z = 12;
          p.rotation = 180;
        }
      }
    },
  },
  {
    // V1.39 added 6 individual stackable Bambu filament spools in SE alcove (23, 13)
    id: 'v1.39_bambu_spool_stack',
    apply: (valid, seenIds, newlyInjectedIds) => {
      const hasSpoolsOnF0 = valid.some((p) => p.floor === 0 && p.defId === 'bambu_spool');
      if (hasSpoolsOnF0) return;
      for (const sp of INITIAL_PLACEMENTS) {
        if (sp.defId === 'bambu_spool' && !seenIds.has(sp.instanceId)) {
          seenIds.add(sp.instanceId);
          valid.push({ ...sp });
          newlyInjectedIds.add(sp.instanceId);
        }
      }
    },
  },
  {
    // V1.42 tucked Navy Sofa flush against South wall (14, 12) and shifted Armchair
    id: 'v1.42_sofa_armchair_south_wall',
    apply: (valid) => {
      for (const p of valid) {
        if (p.defId === 'navy_sofa' && p.floor === 0 && p.x === 15 && p.z === 9 && p.rotation === 0) {
          p.x = 14;
          p.z = 12;
        } else if (
          p.defId === 'navy_armchair' &&
          p.floor === 0 &&
          p.x === 12 &&
          p.z === 5 &&
          p.rotation === 0
        ) {
          p.x = 11;
          p.z = 10;
        }
      }
    },
  },
  {
    // V1.43 tucked V1.42 navy_armchair from (11, 8) to (11, 10)
    id: 'v1.43_armchair_cozy_corner',
    apply: (valid) => {
      for (const p of valid) {
        if (p.defId === 'navy_armchair' && p.floor === 0 && p.x === 11 && p.z === 8 && p.rotation === 0) {
          p.z = 10;
        }
      }
    },
  },
  {
    // V1.46 swapped Dyson Fan (16, 0) & Terracotta Pot (17, 0) along North wall
    id: 'v1.46_swap_dyson_pot',
    apply: (valid) => {
      for (const p of valid) {
        if (p.defId === 'dyson_fan' && p.floor === 0 && p.x === 16 && p.z === 0 && p.rotation === 0) {
          p.x = 17;
        } else if (
          p.defId === 'terracotta_pot' &&
          p.floor === 0 &&
          p.x === 17 &&
          p.z === 0 &&
          p.rotation === 0
        ) {
          p.x = 16;
        }
      }
    },
  },
  {
    // V1.48 rotated SW-corner fridge (10, 12) North (180°) & tucked armchair to West wall
    id: 'v1.48_fridge_north_armchair_west',
    apply: (valid) => {
      for (const p of valid) {
        if (
          p.defId === 'photo_fridge_freezer' &&
          p.floor === 0 &&
          p.x === 10 &&
          p.z === 12 &&
          p.rotation === 270
        ) {
          p.rotation = 180;
        } else if (
          p.defId === 'navy_armchair' &&
          p.floor === 0 &&
          p.x === 11 &&
          p.z === 10 &&
          p.rotation === 0
        ) {
          p.x = 10;
        }
      }
    },
  },
  {
    // V1.49 shifted Navy Armchair from (10, 10) to (11, 9) for open fridge/window aisles
    id: 'v1.49_armchair_open_aisle',
    apply: (valid) => {
      for (const p of valid) {
        if (p.defId === 'navy_armchair' && p.floor === 0 && p.x === 10 && p.z === 10 && p.rotation === 0) {
          p.x = 11;
          p.z = 9;
        }
      }
    },
  },
  {
    // V1.52 centered SIHOO Office Chair at (21, 8, rot 270°) in front of East-window PC Desk
    id: 'v1.52_desk_chair_east_window',
    apply: (valid) => {
      for (const p of valid) {
        if (
          p.defId === 'sihoo_office_chair' &&
          p.floor === 0 &&
          p.x === 23 &&
          p.z === 9 &&
          p.rotation === 90
        ) {
          p.x = 21;
          p.z = 8;
          p.rotation = 270;
        } else if (
          p.defId === 'striped_yellow_chair' &&
          p.floor === 0 &&
          p.x === 23 &&
          p.z === 6 &&
          p.rotation === 90
        ) {
          p.z = 5;
        }
      }
    },
  },
  {
    // V1.53 tucked both Mustard Striped Velvet Chairs flanking East-window PC Desk against East wall
    id: 'v1.53_yellow_chairs_flank_desk',
    apply: (valid) => {
      for (const p of valid) {
        if (
          p.defId === 'striped_yellow_chair' &&
          p.floor === 0 &&
          p.x === 22 &&
          p.z === 4 &&
          p.rotation === 0
        ) {
          p.x = 24;
          p.z = 6;
          p.rotation = 90;
        } else if (
          p.defId === 'striped_yellow_chair' &&
          p.floor === 0 &&
          p.x === 23 &&
          (p.z === 5 || p.z === 6) &&
          p.rotation === 90
        ) {
          p.x = 24;
          p.z = 10;
          p.rotation = 90;
        }
      }
    },
  },
  {
    // V2.4 moved Milo's blanket, teddy & ball from near the sofa into his cozy under-stair North alcove left of the TV
    id: 'v2.4_milo_items_under_stairs',
    apply: (valid) => {
      for (const p of valid) {
        if (
          p.defId === 'milo_blanket' &&
          p.floor === 0 &&
          p.x === 13 &&
          p.z === 13 &&
          p.rotation === 180
        ) {
          p.x = 13;
          p.z = 0;
          p.rotation = 0;
        } else if (
          p.defId === 'milo_teddy' &&
          p.floor === 0 &&
          p.x === 12 &&
          p.z === 13 &&
          p.rotation === 180
        ) {
          p.x = 12;
          p.z = 0;
          p.rotation = 0;
        } else if (
          p.defId === 'milo_ball' &&
          p.floor === 0 &&
          p.x === 14 &&
          p.z === 11 &&
          p.rotation === 180
        ) {
          p.x = 14;
          p.z = 0;
          p.rotation = 0;
        }
      }
    },
  },
  {
    // V2.27 removed Queen Rani's royal_pet_bed from the Living Room (she sleeps upstairs on Kandy's double bed!)
    id: 'v2.27_remove_living_royal_pet_bed',
    apply: (valid, seenIds) => {
      for (let i = valid.length - 1; i >= 0; i--) {
        if (valid[i].defId === 'royal_pet_bed' && valid[i].floor === 0) {
          seenIds.delete(valid[i].instanceId);
          valid.splice(i, 1);
        }
      }
    },
  },
];

const ALL_MIGRATION_IDS: readonly string[] = [
  ...DEFAULT_MIGRATIONS.map((m) => m.id),
  ...POSITION_MIGRATIONS.map((m) => m.id),
];

export function getRegisteredMigrationIds(): readonly string[] {
  return ALL_MIGRATION_IDS;
}

interface StoredLayoutPayload {
  version: 1;
  savedAt: number;
  placements: InitialPlacement[];
  appliedMigrations?: string[];
}

function getDefaultStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted/private-mode storage errors
  }
  return null;
}

function isValidRotation(value: unknown): value is RotationDeg {
  return value === 0 || value === 90 || value === 180 || value === 270;
}

function isValidFloor(value: unknown): value is FloorIndex {
  return value === 0 || value === 1;
}

/**
 * Validates newly migrated items against the real `WorldRegistry` + `NavGrid` rules
 * (house bounds, staircase/chimney exclusions, interior wall edges, reserved clearances,
 * `wallMounted` separation, and `stackable` limits). If a newly migrated item collides with
 * a custom user placement or invalid cell, searches outward for the nearest valid tile so
 * the migrated item never silently vanishes during `WorldRegistry.loadPlacements()`.
 */
function resolveMigrationCollisions(
  allPlacements: InitialPlacement[],
  newlyInjectedIds: ReadonlySet<string>
): void {
  const existingBeforeNew = allPlacements.filter((p) => !newlyInjectedIds.has(p.instanceId));
  const scratchGrid = new NavGrid();
  const scratchWorld = new WorldRegistry(scratchGrid, false, existingBeforeNew);

  // Order newly injected items with lower stackLevel first so stackable groups (e.g. Bambu spools)
  // resolve cleanly from bottom-to-top and keep their shared target tile if nudged!
  const candidates = allPlacements
    .filter((p) => newlyInjectedIds.has(p.instanceId))
    .sort((a, b) => (a.stackLevel ?? 0) - (b.stackLevel ?? 0));

  const stackGroupResolvedTile = new Map<string, { x: number; z: number }>();

  for (const candidate of candidates) {
    const def = OBJECT_CATALOG[candidate.defId];
    if (!def) continue;

    const stackGroupKey = def.stackable
      ? `${candidate.defId}@${candidate.floor}:${candidate.x},${candidate.z}`
      : null;
    if (stackGroupKey && stackGroupResolvedTile.has(stackGroupKey)) {
      const resolved = stackGroupResolvedTile.get(stackGroupKey)!;
      if (
        scratchWorld.validateObjectPlacement(
          def,
          candidate.floor,
          resolved.x,
          resolved.z,
          candidate.rotation
        ).valid
      ) {
        candidate.x = resolved.x;
        candidate.z = resolved.z;
      }
    }

    if (
      !scratchWorld.validateObjectPlacement(
        def,
        candidate.floor,
        candidate.x,
        candidate.z,
        candidate.rotation
      ).valid
    ) {
      let resolved = false;
      for (let radius = 1; radius <= 8 && !resolved; radius++) {
        for (let dz = -radius; dz <= radius && !resolved; dz++) {
          for (let dx = -radius; dx <= radius && !resolved; dx++) {
            if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
            const nx = candidate.x + dx;
            const nz = candidate.z + dz;
            if (
              scratchWorld.validateObjectPlacement(
                def,
                candidate.floor,
                nx,
                nz,
                candidate.rotation
              ).valid
            ) {
              candidate.x = nx;
              candidate.z = nz;
              resolved = true;
            }
          }
        }
      }
    }

    const res = scratchWorld.placeNew(
      candidate.instanceId,
      candidate.defId,
      candidate.floor,
      candidate.x,
      candidate.z,
      candidate.rotation,
      false,
      candidate.colorHex
    );
    if (res.valid) {
      const placed = scratchWorld.get(candidate.instanceId);
      if (placed && def.stackable) {
        candidate.stackLevel = placed.stackLevel;
        if (stackGroupKey && !stackGroupResolvedTile.has(stackGroupKey)) {
          stackGroupResolvedTile.set(stackGroupKey, { x: candidate.x, z: candidate.z });
        }
      }
    }
  }
}

export function serializePlacements(objects: readonly PlacedObject[]): InitialPlacement[] {
  return objects.map((obj) => ({
    instanceId: obj.instanceId,
    defId: obj.def.defId,
    floor: obj.floor,
    x: obj.x,
    z: obj.z,
    rotation: obj.rotation,
    ...(obj.colorHex !== undefined ? { colorHex: obj.colorHex } : {}),
    ...(obj.def.stackable ? { stackLevel: obj.stackLevel } : {}),
  }));
}

/**
 * Persists the current house furniture layout into localStorage so adding,
 * moving, rotating, or deleting furniture survives reloads & new browser tabs.
 */
export function saveLayoutPlacements(
  objects: readonly PlacedObject[],
  storage: Storage | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    const payload: StoredLayoutPayload = {
      version: 1,
      savedAt: Date.now(),
      placements: serializePlacements(objects),
      appliedMigrations: [...ALL_MIGRATION_IDS],
    };
    storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads a previously saved furniture layout from localStorage.
 * Returns `null` if no valid layout has been saved yet (so defaults load cleanly).
 * Always guarantees built-in non-movable kitchen fixtures remain present.
 */
export function loadLayoutPlacements(
  storage: Storage | null = getDefaultStorage()
): InitialPlacement[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredLayoutPayload>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.placements)) return null;

    const seenIds = new Set<string>();
    const valid: InitialPlacement[] = [];

    for (const item of parsed.placements) {
      if (!item || typeof item !== 'object') continue;
      const { instanceId, defId, floor, x, z, rotation, colorHex, stackLevel } = item;
      if (typeof instanceId !== 'string' || instanceId.trim().length === 0) continue;
      if (seenIds.has(instanceId)) continue;
      if (typeof defId !== 'string' || !OBJECT_CATALOG[defId]) continue;
      if (!isValidFloor(floor)) continue;
      if (typeof x !== 'number' || !Number.isInteger(x)) continue;
      if (typeof z !== 'number' || !Number.isInteger(z)) continue;
      if (!isValidRotation(rotation)) continue;
      if (!isInsideHouse(x, z)) continue;

      seenIds.add(instanceId);
      valid.push({
        instanceId,
        defId,
        floor,
        x,
        z,
        rotation,
        ...(typeof colorHex === 'number' && Number.isFinite(colorHex) ? { colorHex } : {}),
        ...(typeof stackLevel === 'number' && Number.isInteger(stackLevel) && stackLevel >= 0
          ? { stackLevel }
          : {}),
      });
    }

    // Ensure built-in non-movable fixtures from INITIAL_PLACEMENTS are always restored
    for (const defPlacement of INITIAL_PLACEMENTS) {
      const def = OBJECT_CATALOG[defPlacement.defId];
      if (def && !def.movable && !seenIds.has(defPlacement.instanceId)) {
        seenIds.add(defPlacement.instanceId);
        valid.unshift({ ...defPlacement });
      }
    }

    // Apply any one-time default item migrations that haven't been applied to this saved layout yet
    const applied = new Set(
      Array.isArray(parsed.appliedMigrations) ? parsed.appliedMigrations : []
    );
    let migrated = false;
    const newlyInjectedIds = new Set<string>();
    for (const mig of DEFAULT_MIGRATIONS) {
      if (!applied.has(mig.id)) {
        const alreadyHasDefOnFloor =
          mig.skipIfDefExistsOnFloor &&
          valid.some(
            (p) => p.floor === mig.placement.floor && p.defId === mig.placement.defId
          );
        if (!seenIds.has(mig.placement.instanceId) && !alreadyHasDefOnFloor) {
          seenIds.add(mig.placement.instanceId);
          valid.push({ ...mig.placement });
          newlyInjectedIds.add(mig.placement.instanceId);
        }
        applied.add(mig.id);
        migrated = true;
      }
    }

    // Apply any one-time declarative position/orientation migrations in strict chronological order
    for (const mig of POSITION_MIGRATIONS) {
      if (!applied.has(mig.id)) {
        mig.apply(valid, seenIds, newlyInjectedIds);
        applied.add(mig.id);
        migrated = true;
      }
    }

    // Guard newly migrated items against colliding with custom user placements, stairs, chimney, or walls!
    if (newlyInjectedIds.size > 0) {
      resolveMigrationCollisions(valid, newlyInjectedIds);
    }

    // Persist migration marker immediately so deleting the migrated item later stays deleted!
    if (migrated) {
      try {
        const updated: StoredLayoutPayload = {
          version: 1,
          savedAt: Date.now(),
          placements: valid,
          appliedMigrations: [...applied],
        };
        storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Non-fatal if storage write fails
      }
    }

    return valid;
  } catch {
    return null;
  }
}

export function clearSavedLayout(
  storage: Storage | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(LAYOUT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
