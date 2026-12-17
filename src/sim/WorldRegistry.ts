import {
  FLOOR_HEIGHT,
  TILE_SIZE,
  isInsideHouse,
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
import { getCharacterEnvelope } from './CharacterBounds';
import type { NavGrid, PlacementCheckResult } from './NavGrid';

export interface PlacedObject {
  instanceId: string;
  def: SmartObjectDef;
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
  /** Optional per-instance filament/material colour variant (e.g. Bambu Lab spools) */
  colorHex?: number;
  /** Vertical stack order on tile (0 = floor base, 1 = stacked on 0, ...) */
  stackLevel: number;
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

    // Sort stackable items by persisted stackLevel so bottom-to-top order is preserved identically!
    const ordered = [...placements].sort((a, b) => (a.stackLevel ?? 0) - (b.stackLevel ?? 0));
    for (const p of ordered) {
      this.placeNew(p.instanceId, p.defId, p.floor, p.x, p.z, p.rotation, false, p.colorHex);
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
      ...(obj.colorHex !== undefined ? { colorHex: obj.colorHex } : {}),
      ...(obj.def.stackable ? { stackLevel: obj.stackLevel } : {}),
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

  /**
   * Returns all stackable objects currently stacked on tile `(floor, x, z)` sorted bottom-to-top!
   */
  getStackAt(
    floor: FloorIndex,
    x: number,
    z: number,
    ignoreInstanceId?: string
  ): PlacedObject[] {
    const out: PlacedObject[] = [];
    for (const obj of this.objects.values()) {
      if (obj.instanceId === ignoreInstanceId) continue;
      if (obj.def.stackable && obj.floor === floor && obj.x === x && obj.z === z) {
        out.push(obj);
      }
    }
    return out.sort((a, b) => a.stackLevel - b.stackLevel);
  }

  /**
   * Returns the top-most stackable object on `(floor, x, z)` (e.g., top spool ready for pickup!).
   */
  getTopOfStack(floor: FloorIndex, x: number, z: number): PlacedObject | null {
    const stack = this.getStackAt(floor, x, z);
    return stack.length > 0 ? stack[stack.length - 1] : null;
  }

  /**
   * True when no other stacked object rests above `instanceId` on the same tile.
   */
  isTopOfStack(instanceId: string): boolean {
    const obj = this.objects.get(instanceId);
    if (!obj || !obj.def.stackable) return true;
    const stack = this.getStackAt(obj.floor, obj.x, obj.z);
    return stack.length > 0 && stack[stack.length - 1].instanceId === instanceId;
  }

  /**
   * Pops & returns the top-most pick-up-able object from a stack (ready for future guests
   * to grab a filament spool straight off the top of the stack while leaving lower spools intact!).
   */
  pickUpTopFromStack(floor: FloorIndex, x: number, z: number): PlacedObject | null {
    const top = this.getTopOfStack(floor, x, z);
    if (!top || !top.def.pickupable) return null;
    const removed = this.removeObject(top.instanceId);
    return removed.valid ? top : null;
  }

  private syncTileStackOccupant(floor: FloorIndex, x: number, z: number): void {
    const stack = this.getStackAt(floor, x, z);
    for (let i = 0; i < stack.length; i++) {
      stack[i].stackLevel = i;
    }
    if (stack.length > 0) {
      this.grid.setOccupantRect(stack[0].instanceId, floor, x, z, 1, 1);
    }
  }

  private hasWallMountedOverlap(
    floor: FloorIndex,
    x: number,
    z: number,
    w: number,
    h: number,
    ignoreInstanceId?: string
  ): boolean {
    for (const obj of this.objects.values()) {
      if (!obj.def.wallMounted || obj.floor !== floor || obj.instanceId === ignoreInstanceId) {
        continue;
      }
      const fp = getRotatedFootprint(obj.def, obj.rotation);
      const overlapX = x < obj.x + fp.w && x + w > obj.x;
      const overlapZ = z < obj.z + fp.h && z + h > obj.z;
      if (overlapX && overlapZ) return true;
    }
    return false;
  }

  private hasNonBlockingFloorPropOverlap(
    floor: FloorIndex,
    x: number,
    z: number,
    w: number,
    h: number,
    ignoreInstanceId?: string
  ): boolean {
    for (const obj of this.objects.values()) {
      if (
        !obj.def.nonBlockingFloorProp ||
        obj.floor !== floor ||
        obj.instanceId === ignoreInstanceId
      ) {
        continue;
      }
      const fp = getRotatedFootprint(obj.def, obj.rotation);
      const overlapX = x < obj.x + fp.w && x + w > obj.x;
      const overlapZ = z < obj.z + fp.h && z + h > obj.z;
      if (overlapX && overlapZ) return true;
    }
    return false;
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
    if (def.wallMounted) {
      // High wall-mounted shelves & pegboards hang freely above floor furniture/walkways,
      // while still staying strictly inside house bounds, clear of chimney/stairwell mass,
      // never slicing across interior walls, and never overlapping another wall-mounted item!
      for (let dz = 0; dz < h; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const cx = x + dx;
          const cz = z + dz;
          const cell = this.grid.getCell(floor, cx, cz);
          if (!cell) return { valid: false, reason: 'Outside house bounds' };
          if (!cell.baseWalkable) {
            return { valid: false, reason: 'Blocks staircase or chimney breast' };
          }
          if (dx + 1 < w && this.grid.isBlockedByWallEdge(floor, cx, cz, cx + 1, cz)) {
            return { valid: false, reason: 'Intersects interior wall' };
          }
          if (dz + 1 < h && this.grid.isBlockedByWallEdge(floor, cx, cz, cx, cz + 1)) {
            return { valid: false, reason: 'Intersects interior wall' };
          }
        }
      }
      if (this.hasWallMountedOverlap(floor, x, z, w, h, ignoreInstanceId)) {
        return { valid: false, reason: 'Overlaps another wall item' };
      }
      return { valid: true };
    }
    if (def.nonBlockingFloorProp) {
      // Flat floor toys rest cleanly on open indoor floor without stamping NavGrid occupancy,
      // while still staying clear of blocking floor furniture, reserved doorway/stair cells, walls & other floor props!
      const baseCheck = this.grid.validatePlacement(floor, x, z, w, h, ignoreInstanceId);
      if (!baseCheck.valid) return baseCheck;
      if (this.hasNonBlockingFloorPropOverlap(floor, x, z, w, h, ignoreInstanceId)) {
        return { valid: false, reason: 'Overlaps another floor toy' };
      }
      return { valid: true };
    }
    if (def.stackable && w === 1 && h === 1) {
      const existingStack = this.getStackAt(floor, x, z, ignoreInstanceId);
      if (existingStack.length > 0) {
        if (existingStack.some((o) => o.def.defId !== def.defId)) {
          return { valid: false, reason: 'Overlaps another object' };
        }
        const maxStack = def.maxStack ?? 8;
        if (existingStack.length >= maxStack) {
          return { valid: false, reason: `Stack full (max ${maxStack})` };
        }
        // Validate cell bounds/walkability/reserved while ignoring the existing same-def stack occupant
        const cellOccupant = this.grid.getCell(floor, x, z)?.occupantId ?? undefined;
        return this.grid.validatePlacement(floor, x, z, 1, 1, cellOccupant);
      }
    }
    if (this.hasNonBlockingFloorPropOverlap(floor, x, z, w, h, ignoreInstanceId)) {
      return { valid: false, reason: 'Overlaps a floor toy' };
    }
    return this.grid.validatePlacement(floor, x, z, w, h, ignoreInstanceId);
  }

  placeNew(
    instanceId: string,
    defId: string,
    floor: FloorIndex,
    x: number,
    z: number,
    rotation: RotationDeg = 0,
    notify = true,
    colorHex?: number
  ): PlacementCheckResult {
    const def = OBJECT_CATALOG[defId];
    if (!def) return { valid: false, reason: `Unknown object def: ${defId}` };

    const check = this.validateObjectPlacement(def, floor, x, z, rotation);
    if (!check.valid) return check;

    const stackLevel = def.stackable ? this.getStackAt(floor, x, z).length : 0;
    const placed: PlacedObject = {
      instanceId,
      def,
      floor,
      x,
      z,
      rotation,
      ...(colorHex !== undefined ? { colorHex } : {}),
      stackLevel,
    };
    this.objects.set(instanceId, placed);
    if (!def.wallMounted && !def.nonBlockingFloorProp) {
      if (def.stackable) {
        this.syncTileStackOccupant(floor, x, z);
      } else {
        const { w, h } = getRotatedFootprint(def, rotation);
        this.grid.setOccupantRect(instanceId, floor, x, z, w, h);
      }
    }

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

    const oldFloor = obj.floor;
    const oldX = obj.x;
    const oldZ = obj.z;
    const wasStackable = Boolean(obj.def.stackable);
    const isNonBlocking = Boolean(obj.def.wallMounted || obj.def.nonBlockingFloorProp);

    if (!isNonBlocking) {
      this.grid.clearOccupant(instanceId);
    }
    obj.floor = floor;
    obj.x = x;
    obj.z = z;
    obj.rotation = rotation;

    if (!isNonBlocking) {
      if (wasStackable) {
        // Re-pack & restore NavGrid occupancy on the origin tile if lower spools remain!
        this.syncTileStackOccupant(oldFloor, oldX, oldZ);
        const destOthers = this.getStackAt(floor, x, z, instanceId);
        obj.stackLevel = destOthers.length;
        this.syncTileStackOccupant(floor, x, z);
      } else {
        const { w, h } = getRotatedFootprint(obj.def, rotation);
        this.grid.setOccupantRect(instanceId, floor, x, z, w, h);
      }
    }

    this.emitChange();
    return { valid: true };
  }

  removeObject(instanceId: string): PlacementCheckResult {
    const obj = this.objects.get(instanceId);
    if (!obj) return { valid: false, reason: 'Object not found' };
    if (!obj.def.movable) return { valid: false, reason: 'Object cannot be removed' };

    const oldFloor = obj.floor;
    const oldX = obj.x;
    const oldZ = obj.z;
    const wasStackable = Boolean(obj.def.stackable);
    const isNonBlocking = Boolean(obj.def.wallMounted || obj.def.nonBlockingFloorProp);

    if (!isNonBlocking) {
      this.grid.clearOccupant(instanceId);
    }
    this.objects.delete(instanceId);
    if (!isNonBlocking && wasStackable) {
      // Keep lower spools blocking NavGrid & re-index remaining levels cleanly!
      this.syncTileStackOccupant(oldFloor, oldX, oldZ);
    }
    this.emitChange();
    return { valid: true };
  }

  /**
   * Computes world-space center of an object's rotated tile footprint (including vertical stack elevation!).
   */
  getWorldCenter(obj: PlacedObject): Vec3 {
    const { w, h } = getRotatedFootprint(obj.def, obj.rotation);
    const stackLift = obj.def.stackable ? obj.stackLevel * (obj.def.stackHeight ?? 0) : 0;
    return {
      x: (obj.x + w / 2) * TILE_SIZE,
      y: obj.floor * FLOOR_HEIGHT + stackLift,
      z: (obj.z + h / 2) * TILE_SIZE,
    };
  }

  /**
   * Resolves all usable interaction slots for an object filtered by species.
   * For stacked items (e.g. Bambu filament spools), ONLY the top-most spool exposes slots!
   */
  resolveSlots(obj: PlacedObject, species?: AgentSpecies): ResolvedInteractionSlot[] {
    if (obj.def.stackable && !this.isTopOfStack(obj.instanceId)) {
      return [];
    }
    const resolved: ResolvedInteractionSlot[] = [];
    const { w, h } = obj.def.footprint;
    const rotRad = (-obj.rotation * Math.PI) / 180;

    for (const slot of obj.def.interactionSlots) {
      if (species && !slot.allowedSpecies.includes(species)) continue;
      const slotInfo = this.resolveSingleSlot(obj, slot, w, h, rotRad, species);
      if (slotInfo) resolved.push(slotInfo);
    }

    return resolved;
  }

  private resolveSingleSlot(
    obj: PlacedObject,
    slot: InteractionSlotDef,
    w: number,
    h: number,
    rotRad: number,
    species?: AgentSpecies
  ): ResolvedInteractionSlot | null {
    const { w: rotW, h: rotH } = getRotatedFootprint(obj.def, obj.rotation);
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

    // 1. Strict Approach Tile Validation:
    //    The furniture's front approach tile MUST lie inside the L-shaped house, be walkable,
    //    and NOT be separated from the object by a solid interior wall!
    //    (Prevents backwards-placed radiators/wardrobes/sofas from ever resolving slots on the wrong side or outside walls!)
    if (
      !isInsideHouse(idealTile.x, idealTile.z) ||
      !this.grid.isWalkable(idealTile.floor, idealTile.x, idealTile.z)
    ) {
      return null;
    }
    const edgeFootX = Math.max(obj.x, Math.min(obj.x + rotW - 1, idealTile.x));
    const edgeFootZ = Math.max(obj.z, Math.min(obj.z + rotH - 1, idealTile.z));
    if (
      Math.abs(idealTile.x - edgeFootX) + Math.abs(idealTile.z - edgeFootZ) === 1 &&
      this.grid.isBlockedByWallEdge(obj.floor, edgeFootX, edgeFootZ, idealTile.x, idealTile.z)
    ) {
      return null;
    }

    // 2. Strict World Anchor Validation:
    //    NEVER allow an interaction anchor to float outside the house, penetrate a wall,
    //    or overlap another solid piece of furniture!
    const anchorLocal = rotateLocalPoint(
      slot.anchorOffset.x,
      slot.anchorOffset.z,
      w,
      h,
      obj.rotation
    );
    const anchorX = (obj.x + anchorLocal.x) * TILE_SIZE;
    const anchorZ = (obj.z + anchorLocal.z) * TILE_SIZE;
    const anchorTileX = Math.floor(anchorX / TILE_SIZE);
    const anchorTileZ = Math.floor(anchorZ / TILE_SIZE);

    if (!isInsideHouse(anchorTileX, anchorTileZ)) {
      return null;
    }

    const inOwnFootprint =
      anchorTileX >= obj.x &&
      anchorTileX < obj.x + rotW &&
      anchorTileZ >= obj.z &&
      anchorTileZ < obj.z + rotH;

    const resolvedYaw = slot.facingYaw + rotRad;
    const checkSpecies = species ? [species] : slot.allowedSpecies;

    if (!inOwnFootprint) {
      // Standing/eating/napping BESIDE furniture: anchor tile must be open walkable indoor floor
      // strictly clear of every wall segment & other solid furniture, AND every allowed species'
      // full oriented head/nose/halo envelope must remain strictly outside walls & furniture!
      if (!this.grid.isWalkable(obj.floor, anchorTileX, anchorTileZ)) {
        return null;
      }
      if (this.grid.getWallClearanceDistance(obj.floor, anchorX, anchorZ) < 0.14) {
        return null;
      }
      const minObstacleClear = slot.posture === 'eat' ? 0.05 : 0.12;
      if (this.grid.getObstacleClearanceDistance(obj.floor, anchorX, anchorZ) < minObstacleClear) {
        return null;
      }
      if (
        (anchorTileX !== idealTile.x || anchorTileZ !== idealTile.z) &&
        !this.grid.canStep(obj.floor, idealTile.x, idealTile.z, anchorTileX, anchorTileZ)
      ) {
        return null;
      }
      const ignoreId = slot.posture === 'eat' ? obj.instanceId : undefined;
      for (const sp of checkSpecies) {
        const env = getCharacterEnvelope(sp);
        if (
          this.grid.getOrientedPoseClearance(
            obj.floor,
            anchorX,
            anchorZ,
            resolvedYaw,
            env,
            ignoreId
          ) < -0.005
        ) {
          return null;
        }
      }
    } else {
      // Sitting/napping ON furniture (sofa, armchair, bed, toilet, etc.): neither torso nor
      // forward head/nose may ever clip into a wall!
      if (this.grid.getWallClearanceDistance(obj.floor, anchorX, anchorZ) < 0.12) {
        return null;
      }
      for (const sp of checkSpecies) {
        const env = getCharacterEnvelope(sp);
        const noseX = anchorX + Math.sin(resolvedYaw) * env.forwardReach;
        const noseZ = anchorZ + Math.cos(resolvedYaw) * env.forwardReach;
        if (this.grid.doesSegmentHitWall(obj.floor, anchorX, anchorZ, noseX, noseZ)) {
          return null;
        }
        const headX = anchorX + Math.sin(resolvedYaw) * env.headOffset;
        const headZ = anchorZ + Math.cos(resolvedYaw) * env.headOffset;
        if (this.grid.getWallClearanceDistance(obj.floor, headX, headZ) < env.headRadius - 0.02) {
          return null;
        }
      }
    }

    return {
      slotId: slot.id,
      label: slot.label,
      objectId: obj.instanceId,
      defId: obj.def.defId,
      objectName: obj.def.name,
      approachTile: idealTile,
      anchorPos: {
        x: anchorX,
        y: obj.floor * FLOOR_HEIGHT + slot.anchorOffset.y,
        z: anchorZ,
      },
      facingYaw: resolvedYaw,
      posture: slot.posture,
      allowedSpecies: slot.allowedSpecies,
    };
  }
}
