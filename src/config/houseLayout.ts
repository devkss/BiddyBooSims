export const TILE_SIZE = 0.5; // 0.5m grid tiles (PROJECT_BIBLE.md)
export const GRID_WIDTH = 24; // 12.0m
export const GRID_DEPTH = 14; // 7.0m
export const FLOOR_HEIGHT = 3.0; // 3.0m per storey
export const SLAB_THICKNESS = 0.18;
export const WALL_HEIGHT = 2.75;
export const WALL_CUTAWAY_HEIGHT = 0.28;
export const WALL_THICKNESS = 0.14;

export type FloorIndex = 0 | 1;
export type RoomId = 'kitchen' | 'living_room' | 'bedroom' | 'bathroom' | 'landing';

export interface TileCoord {
  floor: FloorIndex;
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RectTiles {
  floor: FloorIndex;
  x: number;
  z: number;
  w: number;
  h: number;
}

export interface WallSegmentDef {
  id: string;
  floor: FloorIndex;
  /** Grid vertex coordinates (0..GRID_WIDTH, 0..GRID_DEPTH) */
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  /** Outward-facing unit normal in XZ plane for Sims wall-cutaway calculation */
  outwardNormal: { x: number; z: number };
  /** True for outer shell walls; false for interior room partitions */
  exterior: boolean;
  /** Optional doorway/archway openings along the segment (in tile units from start) */
  openings?: Array<{
    start: number;
    end: number;
    kind: 'door' | 'archway' | 'window';
    label?: string;
    hasCatFlap?: boolean;
  }>;
  innerColor: number;
  outerColor: number;
}

export interface RoomZone {
  id: RoomId;
  label: string;
  floor: FloorIndex;
  x: number;
  z: number;
  w: number;
  h: number;
  floorColor: number;
  floorAccentColor: number;
  floorPattern:
    | 'wood'
    | 'check_tile'
    | 'bath_tile'
    | 'carpet'
    | 'slate_herringbone'
    | 'oak_strip';
}

export interface StaircaseDef {
  /** Tiles occupied by the staircase footprint on floor 0 (and cutout on floor 1) */
  footprint: { x: number; z: number; w: number; h: number };
  bottomLanding: TileCoord;
  topLanding: TileCoord;
  /** Reserved tiles that Build/Move mode must never allow furniture to block */
  reservedTiles: TileCoord[];
  /** Step count for visual stairs and climbing interpolation */
  stepCount: number;
  /** Ordered 3D world-space centerline points from bottom landing to top landing */
  climbWaypoints: Vec3[];
}

export function tileToWorld(x: number, z: number, floor: FloorIndex): Vec3 {
  return {
    x: (x + 0.5) * TILE_SIZE,
    y: floor * FLOOR_HEIGHT,
    z: (z + 0.5) * TILE_SIZE,
  };
}

export function worldToTile(wx: number, wz: number, floor: FloorIndex): TileCoord {
  return {
    floor,
    x: Math.floor(wx / TILE_SIZE),
    z: Math.floor(wz / TILE_SIZE),
  };
}

export function isInsideHouse(x: number, z: number): boolean {
  return x >= 0 && x < GRID_WIDTH && z >= 0 && z < GRID_DEPTH;
}

export const ROOM_ZONES: RoomZone[] = [
  {
    id: 'kitchen',
    label: 'Kitchen',
    floor: 0,
    x: 0,
    z: 0,
    w: 10,
    h: 14,
    floorColor: 0x6b7077,
    floorAccentColor: 0x5c6168,
    floorPattern: 'slate_herringbone',
  },
  {
    id: 'living_room',
    label: 'Living Room',
    floor: 0,
    x: 10,
    z: 0,
    w: 14,
    h: 14,
    floorColor: 0xb6905e,
    floorAccentColor: 0x9b7547,
    floorPattern: 'oak_strip',
  },
  {
    id: 'bathroom',
    label: 'Bathroom',
    floor: 1,
    x: 0,
    z: 0,
    w: 10,
    h: 14,
    floorColor: 0xdbeff2,
    floorAccentColor: 0xc2e2e8,
    floorPattern: 'bath_tile',
  },
  {
    id: 'bedroom',
    label: 'Master Bedroom',
    floor: 1,
    x: 10,
    z: 0,
    w: 14,
    h: 14,
    floorColor: 0xd8c7b3,
    floorAccentColor: 0xcab69f,
    floorPattern: 'carpet',
  },
];

export function getRoomAtTile(floor: FloorIndex, x: number, z: number): RoomId {
  for (const r of ROOM_ZONES) {
    if (r.floor === floor && x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.h) {
      return r.id;
    }
  }
  return floor === 0 ? 'living_room' : 'bedroom';
}

/**
 * Staircase occupies X: 10..15, Z: 0..1 (flush against Kitchen dividing wall at X=10).
 * Ascends LEFT -> RIGHT (West -> East) from bottom carpeted winder steps
 * (bottomLanding at (10, 2) on floor 0) up to topLanding at (16, 1) on floor 1,
 * with open space underneath featuring the wall-mounted Living Room TV!
 */
export const STAIRCASE: StaircaseDef = (() => {
  const stepCount = 12;
  const winderX = 10.72 * TILE_SIZE; // Wider bottom carpeted winder entry (newel post shifted right!)
  const startFlightX = 11.72 * TILE_SIZE; // Main flight starts cleanly past the wider winder (x = 5.86m)
  const endFlightX = 16.0 * TILE_SIZE; // Top edge at X = 16 (8.0m)
  const centerZ = 1.0 * TILE_SIZE; // Center of Z: 0..1 (z = 0.5m)

  const climbWaypoints: Vec3[] = [
    // Centered cleanly in front of the widened bottom winder, clear of the X=10 dividing wall!
    { x: 10.8 * TILE_SIZE, y: 0, z: 2.64 * TILE_SIZE },
    { x: winderX, y: 0.24, z: 1.55 * TILE_SIZE },
    { x: winderX + 0.24, y: 0.48, z: centerZ },
  ];

  const mainSteps = stepCount - 2;
  for (let i = 1; i <= mainSteps; i++) {
    const t = i / mainSteps;
    climbWaypoints.push({
      x: startFlightX + (endFlightX - startFlightX) * t,
      y: 0.48 + (FLOOR_HEIGHT - 0.48) * t,
      z: centerZ,
    });
  }

  climbWaypoints.push(tileToWorld(16, 1, 1));

  return {
    footprint: { x: 10, z: 0, w: 6, h: 2 },
    bottomLanding: { floor: 0, x: 10, z: 2 },
    topLanding: { floor: 1, x: 16, z: 1 },
    reservedTiles: [
      { floor: 0, x: 10, z: 2 },
      { floor: 0, x: 11, z: 2 },
      { floor: 0, x: 10, z: 3 },
      { floor: 1, x: 16, z: 0 },
      { floor: 1, x: 16, z: 1 },
      { floor: 1, x: 16, z: 2 },
      { floor: 1, x: 15, z: 2 },
      // Keep doorways clear (including bottom-left Kitchen Back Door at Z: 11..12)
      { floor: 0, x: 0, z: 11 },
      { floor: 0, x: 0, z: 12 },
      { floor: 0, x: 1, z: 11 },
      { floor: 0, x: 1, z: 12 },
      { floor: 0, x: 18, z: 13 },
      { floor: 0, x: 19, z: 13 },
      { floor: 1, x: 9, z: 4 },
      { floor: 1, x: 9, z: 5 },
      { floor: 1, x: 10, z: 4 },
      { floor: 1, x: 10, z: 5 },
    ],
    stepCount,
    climbWaypoints,
  };
})();

export const WALL_SEGMENTS: WallSegmentDef[] = [
  // ---------- FLOOR 0 (DOWNSTAIRS) ----------
  {
    id: 'f0_north_kitchen',
    floor: 0,
    x1: 0,
    z1: 0,
    x2: 10,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    innerColor: 0xb7ccb9, // Soft pastel sage green matching Kandy's real kitchen!
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_north_living',
    floor: 0,
    x1: 10,
    z1: 0,
    x2: 24,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_south_kitchen',
    floor: 0,
    x1: 0,
    z1: 14,
    x2: 10,
    z2: 14,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    openings: [{ start: 3, end: 6, kind: 'window' }],
    innerColor: 0xb7ccb9,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_south_living',
    floor: 0,
    x1: 10,
    z1: 14,
    x2: 24,
    z2: 14,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    openings: [{ start: 8, end: 10, kind: 'door', label: 'KANDY' }],
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_west',
    floor: 0,
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 14,
    outwardNormal: { x: -1, z: 0 },
    exterior: true,
    openings: [
      { start: 3, end: 6, kind: 'window' }, // Kitchen window directly above the sink!
      { start: 11, end: 13, kind: 'door', hasCatFlap: true }, // Back door moved to bottom-left corner!
    ],
    innerColor: 0xb7ccb9, // Pastel green kitchen wall
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_east',
    floor: 0,
    x1: 24,
    z1: 0,
    x2: 24,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: true,
    openings: [{ start: 3, end: 6, kind: 'window' }],
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_kitchen_divider',
    floor: 0,
    x1: 10,
    z1: 0,
    x2: 10,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: false,
    openings: [{ start: 5, end: 10, kind: 'archway' }],
    innerColor: 0xb7ccb9, // Pastel green on Kitchen (-X) side
    outerColor: 0xf2e8d7, // Warm cream on Living Room (+X) side
  },

  // ---------- FLOOR 1 (UPSTAIRS) ----------
  {
    id: 'f1_north',
    floor: 1,
    x1: 0,
    z1: 0,
    x2: 24,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    openings: [
      { start: 2, end: 4, kind: 'window' },
      { start: 19, end: 22, kind: 'window' },
    ],
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_south',
    floor: 1,
    x1: 0,
    z1: 14,
    x2: 24,
    z2: 14,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    openings: [
      { start: 3, end: 6, kind: 'window' },
      { start: 16, end: 20, kind: 'window' },
    ],
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_west',
    floor: 1,
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 14,
    outwardNormal: { x: -1, z: 0 },
    exterior: true,
    openings: [{ start: 7, end: 10, kind: 'window' }],
    innerColor: 0xe8f3f5,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_east',
    floor: 1,
    x1: 24,
    z1: 0,
    x2: 24,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: true,
    openings: [{ start: 5, end: 8, kind: 'window' }],
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_bath_divider',
    floor: 1,
    x1: 10,
    z1: 0,
    x2: 10,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: false,
    openings: [{ start: 4, end: 6, kind: 'door' }],
    innerColor: 0xecf2f4,
    outerColor: 0xf3ece2,
  },
];
