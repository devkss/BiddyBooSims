import type { FloorIndex } from '../config/houseLayout';
import {
  INITIAL_PLACEMENTS,
  OBJECT_CATALOG,
  type InitialPlacement,
  type RotationDeg,
} from '../config/objectCatalog';
import type { PlacedObject } from './WorldRegistry';

export const LAYOUT_STORAGE_KEY = 'biddyboosims:furniture_layout:v1.20';

/**
 * One-time additive layout migrations: when a newly requested default item is added in
 * a new build, existing localStorage users automatically receive it ONCE (without losing
 * their saved furniture), while still respecting future user moves or deletions!
 */
const DEFAULT_MIGRATIONS: ReadonlyArray<{
  id: string;
  placement: InitialPlacement;
  skipIfDefExistsOnFloor?: boolean;
}> = [
  {
    id: 'v1.22_bedroom_dresser',
    placement: {
      instanceId: 'oak_white_dresser_1',
      defId: 'oak_white_dresser',
      floor: 1,
      x: 24,
      z: 0,
      rotation: 90,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_sink',
    placement: {
      instanceId: 'bathroom_sink_1',
      defId: 'bathroom_sink',
      floor: 1,
      x: 0,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_bathtub',
    placement: {
      instanceId: 'bathtub_1',
      defId: 'bathtub',
      floor: 1,
      x: 6,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_toilet',
    placement: {
      instanceId: 'toilet_1',
      defId: 'toilet',
      floor: 1,
      x: 0,
      z: 8,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.23_bathroom_radiator',
    placement: {
      instanceId: 'bathroom_radiator_1',
      defId: 'bathroom_radiator',
      floor: 1,
      x: 3,
      z: 9,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.25_bedroom_open_wardrobe',
    placement: {
      instanceId: 'white_open_wardrobe_1',
      defId: 'white_open_wardrobe',
      floor: 1,
      x: 17,
      z: 13,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.25_bedroom_bed',
    placement: {
      instanceId: 'double_bed_1',
      defId: 'double_bed',
      floor: 1,
      x: 19,
      z: 7,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.25_bedroom_closed_wardrobe',
    placement: {
      instanceId: 'white_closed_wardrobe_1',
      defId: 'white_closed_wardrobe',
      floor: 1,
      x: 23,
      z: 13,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.36_marvel_bakers_rack',
    placement: {
      instanceId: 'marvel_bakers_rack_1',
      defId: 'marvel_bakers_rack',
      floor: 0,
      x: 18,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.37_living_rainbow_drawer',
    placement: {
      instanceId: 'rainbow_wicker_drawer_1',
      defId: 'rainbow_wicker_drawer',
      floor: 0,
      x: 19,
      z: 12,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.39_bambu_p2s_printer',
    placement: {
      instanceId: 'bambu_p2s_printer_1',
      defId: 'bambu_p2s_printer',
      floor: 0,
      x: 24,
      z: 13,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.40_alcove_maker_shelves',
    placement: {
      instanceId: 'alcove_maker_shelves_1',
      defId: 'alcove_maker_shelves',
      floor: 0,
      x: 22,
      z: 13,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.40_maker_pegboard',
    placement: {
      instanceId: 'maker_pegboard_1',
      defId: 'maker_pegboard',
      floor: 0,
      x: 24,
      z: 11,
      rotation: 90,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.44_rustic_iron_coffee_table',
    placement: {
      instanceId: 'rustic_iron_coffee_table_1',
      defId: 'rustic_iron_coffee_table',
      floor: 0,
      x: 15,
      z: 9,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.45_terracotta_pot',
    placement: {
      instanceId: 'terracotta_pot_1',
      defId: 'terracotta_pot',
      floor: 0,
      x: 16,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.45_dyson_fan',
    placement: {
      instanceId: 'dyson_fan_1',
      defId: 'dyson_fan',
      floor: 0,
      x: 17,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.47_marvel_hero_dresser',
    placement: {
      instanceId: 'marvel_hero_dresser_1',
      defId: 'marvel_hero_dresser',
      floor: 0,
      x: 20,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.47_mjolnir_filing_cabinet',
    placement: {
      instanceId: 'mjolnir_filing_cabinet_1',
      defId: 'mjolnir_filing_cabinet',
      floor: 0,
      x: 22,
      z: 0,
      rotation: 0,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.47_photo_fridge_freezer',
    placement: {
      instanceId: 'photo_fridge_freezer_1',
      defId: 'photo_fridge_freezer',
      floor: 0,
      x: 10,
      z: 12,
      rotation: 180,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.51_striped_yellow_chair_1',
    placement: {
      instanceId: 'striped_yellow_chair_1',
      defId: 'striped_yellow_chair',
      floor: 0,
      x: 24,
      z: 6,
      rotation: 90,
    },
    skipIfDefExistsOnFloor: false,
  },
  {
    id: 'v1.51_striped_yellow_chair_2',
    placement: {
      instanceId: 'striped_yellow_chair_2',
      defId: 'striped_yellow_chair',
      floor: 0,
      x: 24,
      z: 10,
      rotation: 90,
    },
    skipIfDefExistsOnFloor: false,
  },
  {
    id: 'v1.51_sihoo_office_chair_1',
    placement: {
      instanceId: 'sihoo_office_chair_1',
      defId: 'sihoo_office_chair',
      floor: 0,
      x: 21,
      z: 8,
      rotation: 270,
    },
    skipIfDefExistsOnFloor: true,
  },
  {
    id: 'v1.52_pc_pedestal_desk',
    placement: {
      instanceId: 'pc_pedestal_desk_1',
      defId: 'pc_pedestal_desk',
      floor: 0,
      x: 22,
      z: 7,
      rotation: 90,
    },
    skipIfDefExistsOnFloor: true,
  },
];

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
      appliedMigrations: [
        ...DEFAULT_MIGRATIONS.map((m) => m.id),
        'v1.26_fix_south_radiator_rot',
        'v1.27_elongated_double_bed',
        'v1.38_chimney_breast_drawer_shift',
        'v1.39_bambu_spool_stack',
        'v1.42_sofa_armchair_south_wall',
        'v1.43_armchair_cozy_corner',
        'v1.46_swap_dyson_pot',
        'v1.48_fridge_north_armchair_west',
        'v1.49_armchair_open_aisle',
        'v1.52_desk_chair_east_window',
        'v1.53_yellow_chairs_flank_desk',
      ],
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
    if (!parsed || !Array.isArray(parsed.placements)) return null;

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
        }
        applied.add(mig.id);
        migrated = true;
      }
    }

    // One-time orientation fix: if an earlier saved layout placed a Bathroom radiator
    // on the South Bathroom wall (z=9) at rotation=0 (facing into the wall), flip it 180° inward!
    if (!applied.has('v1.26_fix_south_radiator_rot')) {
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
      applied.add('v1.26_fix_south_radiator_rot');
      migrated = true;
    }

    // One-time footprint shift: V1.27 elongated `double_bed` from 4x4 to 4x7 tiles so Kandy
    // fits cleanly with his head on the pillow. Shift any previously saved bed (e.g. z=10
    // against Bedroom 1's South wall) inward to z=7 so it remains flush without going out-of-bounds!
    if (!applied.has('v1.27_elongated_double_bed')) {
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
      applied.add('v1.27_elongated_double_bed');
      migrated = true;
    }

    // One-time V1.38 migration: white chimney breast added at Living Room South wall (X: 19..21, Z: 13).
    // Shift any previously placed V1.37 rainbow_wicker_drawer at (21, 13) forward & 1m West to (19, 12, rot=180)
    // directly against the chimney breast underneath the 31-photo Family Mosaic!
    if (!applied.has('v1.38_chimney_breast_drawer_shift')) {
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
      applied.add('v1.38_chimney_breast_drawer_shift');
      migrated = true;
    }

    // One-time V1.39 migration: add the stack of 6 individual Bambu Lab filament spools
    // in the SE alcove right next to the Bambu Lab P2S printer (`x: 23, z: 13`) if none exist yet!
    if (!applied.has('v1.39_bambu_spool_stack')) {
      const hasSpoolsOnF0 = valid.some((p) => p.floor === 0 && p.defId === 'bambu_spool');
      if (!hasSpoolsOnF0) {
        const defaultSpools = INITIAL_PLACEMENTS.filter((p) => p.defId === 'bambu_spool');
        for (const sp of defaultSpools) {
          if (!seenIds.has(sp.instanceId)) {
            seenIds.add(sp.instanceId);
            valid.push({ ...sp });
          }
        }
      }
      applied.add('v1.39_bambu_spool_stack');
      migrated = true;
    }

    // One-time V1.42 migration: tuck default Living Room Navy Sofa flush against the South wall
    // under the Marvel Comic Wall beside the white chimney breast (14, 12) and shift the Navy
    // Armchair by the exact same relative offset to (11, 8)!
    if (!applied.has('v1.42_sofa_armchair_south_wall')) {
      for (const p of valid) {
        if (
          p.defId === 'navy_sofa' &&
          p.floor === 0 &&
          p.x === 15 &&
          p.z === 9 &&
          p.rotation === 0
        ) {
          p.x = 14;
          p.z = 12;
        }
        if (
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
      applied.add('v1.42_sofa_armchair_south_wall');
      migrated = true;
    }

    // One-time V1.43 migration: tuck default V1.42 navy_armchair from (11, 8) to (11, 10)
    // forming the exact cozy L-corner layout right beside the Navy Sofa!
    if (!applied.has('v1.43_armchair_cozy_corner')) {
      for (const p of valid) {
        if (
          p.defId === 'navy_armchair' &&
          p.floor === 0 &&
          p.x === 11 &&
          p.z === 8 &&
          p.rotation === 0
        ) {
          p.z = 10;
        }
      }
      applied.add('v1.43_armchair_cozy_corner');
      migrated = true;
    }

    // One-time V1.46 migration: swap default V1.45 positions of Dyson Fan (16, 0) & Terracotta Pot (17, 0)
    // so Terracotta Pot sits at (16, 0) and Dyson Fan sits at (17, 0) beside the Baker's Rack!
    if (!applied.has('v1.46_swap_dyson_pot')) {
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
      applied.add('v1.46_swap_dyson_pot');
      migrated = true;
    }

    // One-time V1.48 migration: rotate SW-corner fridge (10, 12) to face North (rot 180°)
    // and tuck the Navy Armchair flush against the West wall under the window at (10, 10, rot 0°)!
    if (!applied.has('v1.48_fridge_north_armchair_west')) {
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
      applied.add('v1.48_fridge_north_armchair_west');
      migrated = true;
    }

    // One-time V1.49 migration: shift Navy Armchair from (10, 10) to (11, 9) so BOTH the West window aisle
    // and the front of the North-facing Memory Fridge-Freezer (10, 12) remain generously walkable!
    if (!applied.has('v1.49_armchair_open_aisle')) {
      for (const p of valid) {
        if (
          p.defId === 'navy_armchair' &&
          p.floor === 0 &&
          p.x === 10 &&
          p.z === 10 &&
          p.rotation === 0
        ) {
          p.x = 11;
          p.z = 9;
        }
      }
      applied.add('v1.49_armchair_open_aisle');
      migrated = true;
    }

    // One-time V1.52 migration: pull the SIHOO Office Chair centered in front of the new East-window
    // Pedestal PC Desk (22, 7, rot 90°) at (21, 8, rot 270° facing East) & nudge yellow chair #2 to (23, 5)!
    if (!applied.has('v1.52_desk_chair_east_window')) {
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
      applied.add('v1.52_desk_chair_east_window');
      migrated = true;
    }

    // One-time V1.53 migration: tuck both Mustard Striped Velvet Chairs symmetrically on either side
    // of the East-window monitor table (22..24, 7..9) with backs flush against the East wall (x=24, rot=90°)!
    if (!applied.has('v1.53_yellow_chairs_flank_desk')) {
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
      applied.add('v1.53_yellow_chairs_flank_desk');
      migrated = true;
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
