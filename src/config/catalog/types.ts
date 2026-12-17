import type { FloorIndex } from '../houseLayout';

export type RotationDeg = 0 | 90 | 180 | 270;
export type PostureType = 'stand' | 'sit' | 'nap' | 'eat';
export type AgentSpecies = 'human' | 'cat' | 'dog';

export interface InteractionSlotDef {
  id: string;
  label: string;
  /** Local tile offset relative to unrotated object's top-left (0,0) corner */
  approachOffset: { x: number; z: number };
  /** Exact seat/stand point relative to unrotated object's top-left corner (in tile units) */
  anchorOffset: { x: number; z: number; y: number };
  /** Facing yaw in radians (0 = +Z South, PI = -Z North, PI/2 = +X East, -PI/2 = -X West) */
  facingYaw: number;
  posture: PostureType;
  allowedSpecies: AgentSpecies[];
}

export interface NeedEffects {
  hunger?: number;
  bladder?: number;
  hygiene?: number;
  energy?: number;
  fun?: number;
  social?: number;
}

export interface SmartObjectDef {
  defId: string;
  name: string;
  icon: string;
  category: 'seating' | 'table' | 'appliance' | 'pet' | 'bedroom' | 'bathroom' | 'decor';
  /** Width (X) and Depth (Z) in 0.5m tiles when rotation = 0 */
  footprint: { w: number; h: number };
  movable: boolean;
  /** Optional height for future cat-jumping or knockable props */
  topSurfaceHeight?: number;
  /** True if small pets can hide underneath in Phase 2 */
  petUnderClearance?: boolean;
  /** True if multiple instances of this defId can stack vertically on the same tile */
  stackable?: boolean;
  /** Vertical height in meters added per stacked layer (used when stackable = true) */
  stackHeight?: number;
  /** Maximum items permitted in a single vertical stack (defaults to 8) */
  maxStack?: number;
  /** True if an individual top-of-stack item can be picked up by characters/future guests */
  pickupable?: boolean;
  /** True for high wall-mounted shelves/pegboards that hang above floor items without blocking floor walkability */
  wallMounted?: boolean;
  /** True for small flat floor toys (e.g. Cat Feather Stick Toy) that rest on open floor without blocking NavGrid walkability or neighbor approach tiles */
  nonBlockingFloorProp?: boolean;
  interactionSlots: InteractionSlotDef[];
  needEffects: NeedEffects;
}

export interface InitialPlacement {
  instanceId: string;
  defId: string;
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
  /** Optional per-instance colour variant (e.g. individual Bambu filament spool colour) */
  colorHex?: number;
  /** Optional vertical stack order (0 = floor base, 1 = on top of 0, ...) */
  stackLevel?: number;
}
