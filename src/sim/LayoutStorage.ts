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
      x: 21,
      z: 13,
      rotation: 180,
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
      const { instanceId, defId, floor, x, z, rotation } = item;
      if (typeof instanceId !== 'string' || instanceId.trim().length === 0) continue;
      if (seenIds.has(instanceId)) continue;
      if (typeof defId !== 'string' || !OBJECT_CATALOG[defId]) continue;
      if (!isValidFloor(floor)) continue;
      if (typeof x !== 'number' || !Number.isInteger(x)) continue;
      if (typeof z !== 'number' || !Number.isInteger(z)) continue;
      if (!isValidRotation(rotation)) continue;

      seenIds.add(instanceId);
      valid.push({ instanceId, defId, floor, x, z, rotation });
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
