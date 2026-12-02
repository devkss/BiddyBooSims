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
      appliedMigrations: DEFAULT_MIGRATIONS.map((m) => m.id),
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
