import {
  FLOOR_HEIGHT,
  TILE_SIZE,
  type FloorIndex,
  type TileCoord,
  type Vec3,
} from '../config/houseLayout';
import {
  INITIAL_PLACEMENTS,
  OBJECT_CATALOG,
  type AgentSpecies,
  type InitialPlacement,
  type InteractionSlotDef,
  type PostureType,
  type RotationDeg,
  type SmartObjectDef,
} from '../config/objectCatalog';
import type { NavGrid, PlacementCheckResult } from './NavGrid';

export interface PlacedObject {
  instanceId: string;
  def: SmartObjectDef;
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
}

export interface ResolvedInteractionSlot {
  slotId: string;
  label: string;
  objectId: string;
  defId: string;
  objectName: string;
  approachTile: TileCoord;
  anchorPos: Vec3;
  facingYaw: number;
  posture: PostureType;
  allowedSpecies: AgentSpecies[];
}

export function getRotatedFootprint(
  def: SmartObjectDef,
  rotation: RotationDeg
): { w: number; h: number } {
  if (rotation === 90 || rotation === 270) {
    return { w: def.footprint.h, h: def.footprint.w };
  }
  return { w: def.footprint.w, h: def.footprint.h };
}

/**
 * Rotates a continuous local coordinate (lx, lz) within a (w x h) tile box
 * clockwise by `rotation` degrees (matching Three.js Y-rotation `-rotation`).
 */
export function rotateLocalPoint(
  lx: number,
  lz: number,
  w: number,
  h: number,
  rotation: RotationDeg
): { x: number; z: number } {
  switch (rotation) {
    case 0:
      return { x: lx, z: lz };
    case 90:
      return { x: h - lz, z: lx };
    case 180:
      return { x: w - lx, z: h - lz };
    case 270:
      return { x: lz, z: w - lx };
  }
}

function rotateTileOffset(
  tx: number,
  tz: number,
  w: number,
  h: number,
  rotation: RotationDeg
): { x: number; z: number } {
  const pt = rotateLocalPoint(tx + 0.5, tz + 0.5, w, h, rotation);
  return { x: Math.floor(pt.x), z: Math.floor(pt.z) };
}

export class WorldRegistry {
  private objects = new Map<string, PlacedObject>();
  private grid: NavGrid;
  private listeners: Array<() => void> = [];

  constructor(
    grid: NavGrid,
    loadDefaults = true,
    initialPlacements?: readonly InitialPlacement[] | null
  ) {
    this.grid = grid;
    if (initialPlacements) {
      this.loadPlacements(initialPlacements, false);
    } else if (loadDefaults) {
      this.loadPlacements(INITIAL_PLACEMENTS, false);
    }
  }

  /**
   * Replaces all placed furniture atomically (used for initial load, restoring
   * saved localStorage layouts, cross-tab sync, and Reset Layout).
   */
  loadPlacements(placements: readonly InitialPlacement[], notify = true): void {
    for (const id of [...this.objects.keys()]) {
      this.grid.clearOccupant(id);
    }
    this.objects.clear();

    for (const p of placements) {
      this.placeNew(p.instanceId, p.defId, p.floor, p.x, p.z, p.rotation, false);
    }
    if (notify) this.emitChange();
  }

  exportPlacements(): InitialPlacement[] {
    return this.getAll().map((obj) => ({
      instanceId: obj.instanceId,
      defId: obj.def.defId,
      floor: obj.floor,
      x: obj.x,
      z: obj.z,
      rotation: obj.rotation,
    }));
  }

  onChange(cb: () => void): () => void {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== cb);
    };
  }

  private emitChange(): void {
    for (const cb of this.listeners) cb();
  }

  getAll(): PlacedObject[] {
    return [...this.objects.values()];
  }

  get(instanceId: string): PlacedObject | undefined {
    return this.objects.get(instanceId);
  }

  validateObjectPlacement(
    def: SmartObjectDef,
    floor: FloorIndex,
    x: number,
    z: number,
    rotation: RotationDeg,
    ignoreInstanceId?: string
  ): PlacementCheckResult {
    const { w, h } = getRotatedFootprint(def, rotation);
    return this.grid.validatePlacement(floor, x, z, w, h, ignoreInstanceId);
  }

  placeNew(
    instanceId: string,
    defId: string,
    floor: FloorIndex,
    x: number,
    z: number,
    rotation: RotationDeg = 0,
    notify = true
  ): PlacementCheckResult {
    const def = OBJECT_CATALOG[defId];
    if (!def) return { valid: false, reason: `Unknown object def: ${defId}` };

    const check = this.validateObjectPlacement(def, floor, x, z, rotation);
    if (!check.valid) return check;

    const placed: PlacedObject = { instanceId, def, floor, x, z, rotation };
    this.objects.set(instanceId, placed);
    const { w, h } = getRotatedFootprint(def, rotation);
    this.grid.setOccupantRect(instanceId, floor, x, z, w, h);

    if (notify) this.emitChange();
    return { valid: true };
  }

  moveObject(
    instanceId: string,
    floor: FloorIndex,
    x: number,
    z: number,
    rotation: RotationDeg
  ): PlacementCheckResult {
    const obj = this.objects.get(instanceId);
    if (!obj) return { valid: false, reason: 'Object not found' };
    if (!obj.def.movable) return { valid: false, reason: 'Object cannot be moved' };

    const check = this.validateObjectPlacement(obj.def, floor, x, z, rotation, instanceId);
    if (!check.valid) return check;

    this.grid.clearOccupant(instanceId);
    obj.floor = floor;
    obj.x = x;
    obj.z = z;
    obj.rotation = rotation;
    const { w, h } = getRotatedFootprint(obj.def, rotation);
    this.grid.setOccupantRect(instanceId, floor, x, z, w, h);

    this.emitChange();
    return { valid: true };
  }

  removeObject(instanceId: string): PlacementCheckResult {
    const obj = this.objects.get(instanceId);
    if (!obj) return { valid: false, reason: 'Object not found' };
    if (!obj.def.movable) return { valid: false, reason: 'Object cannot be removed' };

    this.grid.clearOccupant(instanceId);
    this.objects.delete(instanceId);
    this.emitChange();
    return { valid: true };
  }

  /**
   * Computes world-space center of an object's rotated tile footprint.
   */
  getWorldCenter(obj: PlacedObject): Vec3 {
    const { w, h } = getRotatedFootprint(obj.def, obj.rotation);
    return {
      x: (obj.x + w / 2) * TILE_SIZE,
      y: obj.floor * FLOOR_HEIGHT,
      z: (obj.z + h / 2) * TILE_SIZE,
    };
  }

  /**
   * Resolves all usable interaction slots for an object filtered by species.
   */
  resolveSlots(obj: PlacedObject, species?: AgentSpecies): ResolvedInteractionSlot[] {
    const resolved: ResolvedInteractionSlot[] = [];
    const { w, h } = obj.def.footprint;
    const rotRad = (-obj.rotation * Math.PI) / 180;

    for (const slot of obj.def.interactionSlots) {
      if (species && !slot.allowedSpecies.includes(species)) continue;
      const slotInfo = this.resolveSingleSlot(obj, slot, w, h, rotRad);
      if (slotInfo) resolved.push(slotInfo);
    }

    return resolved;
  }

  private resolveSingleSlot(
    obj: PlacedObject,
    slot: InteractionSlotDef,
    w: number,
    h: number,
    rotRad: number
  ): ResolvedInteractionSlot | null {
    const appOffset = rotateTileOffset(
      slot.approachOffset.x,
      slot.approachOffset.z,
      w,
      h,
      obj.rotation
    );
    const idealTile: TileCoord = {
      floor: obj.floor,
      x: obj.x + appOffset.x,
      z: obj.z + appOffset.z,
    };
    const approachTile = this.grid.findNearestWalkable(idealTile, 3);
    if (!approachTile) return null;

    const anchorLocal = rotateLocalPoint(
      slot.anchorOffset.x,
      slot.anchorOffset.z,
      w,
      h,
      obj.rotation
    );

    return {
      slotId: slot.id,
      label: slot.label,
      objectId: obj.instanceId,
      defId: obj.def.defId,
      objectName: obj.def.name,
      approachTile,
      anchorPos: {
        x: (obj.x + anchorLocal.x) * TILE_SIZE,
        y: obj.floor * FLOOR_HEIGHT + slot.anchorOffset.y,
        z: (obj.z + anchorLocal.z) * TILE_SIZE,
      },
      facingYaw: slot.facingYaw + rotRad,
      posture: slot.posture,
      allowedSpecies: slot.allowedSpecies,
    };
  }
}
