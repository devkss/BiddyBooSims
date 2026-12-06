export const TILE_SIZE = 0.5; // 0.5m grid tiles (PROJECT_BIBLE.md)
export const GRID_WIDTH = 25; // 12.5m (5.0m left wing + 7.5m right wing w/ 1.0m wide top landing!)
export const GRID_DEPTH = 14; // 7.0m (5.0m left wing + 2.0m back patio recess + 7.0m right wing)
export const FLOOR_HEIGHT = 3.0; // 3.0m per storey
export const SLAB_THICKNESS = 0.18;
export const WALL_HEIGHT = 2.75;
export const WALL_CUTAWAY_HEIGHT = 0.03;
export const WALL_THICKNESS = 0.14;

export type FloorIndex = 0 | 1;
export type RoomId =
  | 'kitchen'
  | 'living_room'
  | 'bathroom'
  | 'landing'
  | 'bedroom_1'
  | 'bedroom_2';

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
  /** Optional doorway/archway/window openings along the segment (in tile units from start) */
  openings?: Array<{
    start: number;
    end: number;
    kind: 'door' | 'archway' | 'window';
    label?: string;
    hasCatFlap?: boolean;
    frosted?: boolean;
    paneLayout?: 'double_vertical' | 'single' | 'top_third' | 'georgian_grid';
    blindsTopQuarter?: boolean;
    /** Optional fraction of window glass height covered by blinds (defaults to 0.25 = 1/4; e.g. 0.2 = 1/5) */
    blindsDropFraction?: number;
    /** Optional hex color for top-quarter Venetian blinds (defaults to crisp white 0xfafaf8) */
    blindsColor?: number;
  }>;
  innerColor: number;
  outerColor: number;
  /** Optional tiled/textured interior wall pattern (e.g., Bathroom ceramic wall tiles) */
  innerPattern?: 'bath_wall_tiles';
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
    | 'bath_stripe'
    | 'carpet'
    | 'brown_carpet'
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

/**
 * True L-shaped indoor house footprint (both Downstairs & Upstairs):
 * - Left wing (Kitchen / Bathroom): X: 0..9, Z: 0..9 (5.0m x 5.0m)
 * - Right wing (Living Room / Landing + Bedrooms): X: 10..24, Z: 0..13 (7.5m x 7.0m)
 * - Back-left recess (X: 0..9, Z: 10..13) is the outdoor Back Patio!
 */
export function isInsideHouse(x: number, z: number): boolean {
  if (x < 0 || x >= GRID_WIDTH || z < 0 || z >= GRID_DEPTH) return false;
  if (x < 10 && z >= 10) return false;
  return true;
}

export const ROOM_ZONES: RoomZone[] = [
  // ---------- FLOOR 0 (DOWNSTAIRS) ----------
  {
    id: 'kitchen',
    label: 'Kitchen',
    floor: 0,
    x: 0,
    z: 0,
    w: 10,
    h: 10,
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
    w: 15,
    h: 14,
    floorColor: 0xb6905e,
    floorAccentColor: 0x9b7547,
    floorPattern: 'oak_strip',
  },
  // ---------- FLOOR 1 (UPSTAIRS) ----------
  {
    id: 'bathroom',
    label: 'Bathroom',
    floor: 1,
    x: 0,
    z: 0,
    w: 10,
    h: 10,
    floorColor: 0xd9d5cc,
    floorAccentColor: 0x9fa6ad,
    floorPattern: 'bath_stripe',
  },
  {
    id: 'landing',
    label: 'Landing',
    floor: 1,
    x: 10,
    z: 0,
    w: 7,
    h: 6, // Widened by +1.0m south (Z: 0..6) for generous 2.0m upstairs landing hallway!
    floorColor: 0x8b7768,
    floorAccentColor: 0x746052,
    floorPattern: 'brown_carpet',
  },
  {
    id: 'bedroom_2',
    label: 'Bedroom 2',
    floor: 1,
    x: 10,
    z: 6,
    w: 7,
    h: 8, // North wall moved 1.0m south (Z: 6..14 = 3.5m x 4.0m)
    floorColor: 0x8b7768,
    floorAccentColor: 0x746052,
    floorPattern: 'brown_carpet',
  },
  {
    id: 'bedroom_1',
    label: 'Bedroom 1',
    floor: 1,
    x: 17,
    z: 0,
    w: 8,
    h: 14,
    floorColor: 0x8b7768,
    floorAccentColor: 0x746052,
    floorPattern: 'brown_carpet',
  },
];

export function getRoomAtTile(floor: FloorIndex, x: number, z: number): RoomId {
  for (const r of ROOM_ZONES) {
    if (r.floor === floor && x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.h) {
      return r.id;
    }
  }
  return floor === 0 ? 'living_room' : 'landing';
}

/**
 * Open-underneath staircase occupying X: 10..14 (5 tiles = 2.5m), Z: 0..1 (1.0m).
 * Ascends LEFT -> RIGHT (West -> East) from the bottom carpeted winder at (10, 2)
 * up onto the generous 1.0m-wide top landing at (15, 1) feeding Bathroom, Bedroom 1, & Bedroom 2!
 */
export const STAIRCASE: StaircaseDef = (() => {
  const stepCount = 12;
  const winderX = 10.72 * TILE_SIZE; // 5.36m — clear of X=10 dividing wall
  const startFlightX = 11.44 * TILE_SIZE; // 5.72m — start of main flight past winder
  const endFlightX = 15.0 * TILE_SIZE; // 7.50m — meets 1.0m wide top landing (X: 15..16)
  const centerZ = 1.0 * TILE_SIZE; // 0.50m — centerline of Z: 0..1

  const climbWaypoints: Vec3[] = [
    // Bottom entry/exit point centered cleanly clear of X=10 dividing wall (x = 5.40m, z = 1.32m)
    { x: 10.8 * TILE_SIZE, y: 0, z: 2.64 * TILE_SIZE },
    { x: winderX, y: 0.24, z: 1.55 * TILE_SIZE },
    { x: winderX + 0.22, y: 0.48, z: centerZ },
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

  // Top arrival point squarely inside the wide 1.0m landing (X: 15..16, Z: 0..1)
  climbWaypoints.push({ x: 15.65 * TILE_SIZE, y: FLOOR_HEIGHT, z: 1.05 * TILE_SIZE });

  return {
    footprint: { x: 10, z: 0, w: 5, h: 2 },
    bottomLanding: { floor: 0, x: 10, z: 2 },
    topLanding: { floor: 1, x: 15, z: 1 },
    reservedTiles: [
      // Bottom stair landing & step-aside clear zone
      { floor: 0, x: 10, z: 2 },
      { floor: 0, x: 11, z: 2 },
      { floor: 0, x: 10, z: 3 },
      { floor: 0, x: 11, z: 3 },
      // Wide 1.0m upstairs top landing & hallway doors
      { floor: 1, x: 15, z: 0 },
      { floor: 1, x: 16, z: 0 },
      { floor: 1, x: 15, z: 1 },
      { floor: 1, x: 16, z: 1 },
      { floor: 1, x: 15, z: 2 },
      { floor: 1, x: 16, z: 2 },
      { floor: 1, x: 15, z: 3 },
      { floor: 1, x: 16, z: 3 },
      // Downstairs Kitchen South Back Door & inside approach (X: 6..7, Z: 8..9)
      { floor: 0, x: 6, z: 8 },
      { floor: 0, x: 7, z: 8 },
      { floor: 0, x: 6, z: 9 },
      { floor: 0, x: 7, z: 9 },
      // Downstairs East Front Door ("KANDY", X = 24, Z: 1..2)
      { floor: 0, x: 24, z: 1 },
      { floor: 0, x: 24, z: 2 },
      { floor: 0, x: 23, z: 1 },
      { floor: 0, x: 23, z: 2 },
      // Downstairs Kitchen <-> Living Room walk-through (X: 9..10, Z: 6..9)
      { floor: 0, x: 9, z: 6 },
      { floor: 0, x: 9, z: 7 },
      { floor: 0, x: 9, z: 8 },
      { floor: 0, x: 10, z: 6 },
      { floor: 0, x: 10, z: 7 },
      { floor: 0, x: 10, z: 8 },
      // Upstairs Bathroom Door (X: 9..10, Z: 2..3)
      { floor: 1, x: 9, z: 2 },
      { floor: 1, x: 9, z: 3 },
      { floor: 1, x: 10, z: 2 },
      { floor: 1, x: 10, z: 3 },
      // Upstairs Bedroom 1 Door (X: 16..17, Z: 0..1)
      { floor: 1, x: 17, z: 0 },
      { floor: 1, x: 17, z: 1 },
      // Upstairs Bedroom 2 Door (X: 15..16, Z: 5..6 — moved 1.0m south!)
      { floor: 1, x: 15, z: 5 },
      { floor: 1, x: 16, z: 5 },
      { floor: 1, x: 15, z: 6 },
      { floor: 1, x: 16, z: 6 },
    ],
    stepCount,
    climbWaypoints,
  };
})();

/**
 * Built-in projecting white chimney breast on the Downstairs Living Room South wall
 * (`X: 19..21`, `Z: 13`, visual front face at `z = 6.43m` matching wall half-thickness!).
 * Hosts the 31-photo Family Mosaic on its front face, with the Wicker & Rainbow Drawer Unit
 * positioned directly against it at `(x: 19, z: 12, rotation: 180)`.
 */
export const LIVING_CHIMNEY_BREAST: RectTiles = {
  floor: 0,
  x: 19,
  z: 13,
  w: 3,
  h: 1,
};

export const WALL_SEGMENTS: WallSegmentDef[] = [
  // ---------- FLOOR 0 (DOWNSTAIRS — L-SHAPED) ----------
  {
    id: 'f0_north_kitchen',
    floor: 0,
    x1: 0,
    z1: 0,
    x2: 10,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    innerColor: 0xb7ccb9, // Pastel sage green kitchen wall
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_north_living',
    floor: 0,
    x1: 10,
    z1: 0,
    x2: 25,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_west_kitchen',
    floor: 0,
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 10,
    outwardNormal: { x: -1, z: 0 },
    exterior: true,
    openings: [{ start: 4, end: 8, kind: 'window' }], // Wide kitchen window directly above the sink!
    innerColor: 0xb7ccb9,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_south_kitchen',
    floor: 0,
    x1: 0,
    z1: 10,
    x2: 10,
    z2: 10,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    openings: [{ start: 6, end: 8, kind: 'door', hasCatFlap: true }], // Back door opening onto recessed patio!
    innerColor: 0xb7ccb9,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_kitchen_divider',
    floor: 0,
    x1: 10,
    z1: 0,
    x2: 10,
    z2: 6, // Solid spine wall Z: 0..6, leaving wide 2.0m open walk-through Z: 6..10!
    outwardNormal: { x: 1, z: 0 },
    exterior: false,
    innerColor: 0xb7ccb9, // Pastel green on Kitchen (-X) side
    outerColor: 0xf2e8d7, // Warm cream on Living Room (+X) side
  },
  {
    id: 'f0_stepout_west',
    floor: 0,
    x1: 10,
    z1: 10,
    x2: 10,
    z2: 14,
    outwardNormal: { x: -1, z: 0 },
    exterior: true,
    openings: [
      {
        start: 1,
        end: 3,
        kind: 'window',
        paneLayout: 'top_third',
        blindsTopQuarter: true,
        blindsColor: 0xfafaf8,
      },
    ], // Recessed Living Room window near Kitchen: Bedroom 1 top-third pane style + crisp white blinds & white frame!
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_south_living',
    floor: 0,
    x1: 10,
    z1: 14,
    x2: 25,
    z2: 14,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f0_east_living',
    floor: 0,
    x1: 25,
    z1: 0,
    x2: 25,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: true,
    openings: [
      { start: 1, end: 3, kind: 'door', label: 'KANDY' }, // Front door on East wall!
      {
        start: 6.8,
        end: 10.8,
        kind: 'window',
        paneLayout: 'georgian_grid',
        blindsTopQuarter: true,
        blindsDropFraction: 0.2, // Crisp white Venetian blinds dropped 1/5 of the way down!
        blindsColor: 0xfafaf8,
      }, // Living Room East Georgian 6-over-6 window positioned right beside the SKÅDIS pegboard!
    ],
    innerColor: 0xf7efe1,
    outerColor: 0xe6d4bc,
  },

  // ---------- FLOOR 1 (UPSTAIRS — L-SHAPED: BATHROOM, LANDING, BEDROOM 1 & BEDROOM 2) ----------
  {
    id: 'f1_north_bath',
    floor: 1,
    x1: 0,
    z1: 0,
    x2: 10,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    innerColor: 0xf1ede3,
    outerColor: 0xe6d4bc,
    innerPattern: 'bath_wall_tiles', // Bathroom North wall: cream tiles + scattered blue-grey accents + mosaic band!
  },
  {
    id: 'f1_north_right',
    floor: 1,
    x1: 10,
    z1: 0,
    x2: 25,
    z2: 0,
    outwardNormal: { x: 0, z: -1 },
    exterior: true,
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_west_bath',
    floor: 1,
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 10,
    outwardNormal: { x: -1, z: 0 },
    exterior: true,
    openings: [{ start: 1, end: 3, kind: 'window', frosted: true, paneLayout: 'single' }], // Single-pane frosted Bathroom window!
    innerColor: 0xf1ede3,
    outerColor: 0xe6d4bc,
    innerPattern: 'bath_wall_tiles', // Bathroom West wall matching tiles + mosaic band!
  },
  {
    id: 'f1_south_bath',
    floor: 1,
    x1: 0,
    z1: 10,
    x2: 10,
    z2: 10,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    innerColor: 0x7b8792, // Smooth slate blue-grey painted radiator wall matching Photo 2!
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_stepout_west',
    floor: 1,
    x1: 10,
    z1: 10,
    x2: 10,
    z2: 14,
    outwardNormal: { x: -1, z: 0 },
    exterior: true,
    openings: [
      {
        start: 1,
        end: 3,
        kind: 'window',
        paneLayout: 'top_third',
        blindsTopQuarter: true,
        blindsColor: 0x6e472b,
      },
    ], // Bedroom 2 West window: Bedroom 1 top-third pane style + warm brown Venetian blinds with crisp white frame!
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_south_beds',
    floor: 1,
    x1: 10,
    z1: 14,
    x2: 25,
    z2: 14,
    outwardNormal: { x: 0, z: 1 },
    exterior: true,
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_east_bed1',
    floor: 1,
    x1: 25,
    z1: 0,
    x2: 25,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: true,
    openings: [
      {
        start: 8.4,
        end: 11.6,
        kind: 'window',
        paneLayout: 'georgian_grid',
        blindsTopQuarter: true,
      },
    ], // Bedroom 1 East window: 1/5th thinner (3.2 tiles = 1.6m), shifted +1.0m right (center Z=10), Georgian 6-over-6 panes + top-quarter white blinds!
    innerColor: 0xf6f2ea,
    outerColor: 0xe6d4bc,
  },
  {
    id: 'f1_bath_divider',
    floor: 1,
    x1: 10,
    z1: 0,
    x2: 10,
    z2: 10,
    outwardNormal: { x: 1, z: 0 },
    exterior: false,
    openings: [{ start: 2, end: 4, kind: 'door' }], // Open white Bathroom doorframe
    innerColor: 0xf1ede3, // Bathroom (-X) tiled side
    outerColor: 0xf3ece2, // Landing / Bedroom 2 (+X) warm cream plaster side
    innerPattern: 'bath_wall_tiles', // Bathroom East wall matching tiles + mosaic band!
  },
  {
    id: 'f1_bed1_divider',
    floor: 1,
    x1: 17,
    z1: 0,
    x2: 17,
    z2: 14,
    outwardNormal: { x: 1, z: 0 },
    exterior: false,
    openings: [{ start: 0, end: 2, kind: 'door' }], // Open white Bedroom 1 doorframe off 1.0m top landing
    innerColor: 0xf3ece2,
    outerColor: 0xf6f2ea,
  },
  {
    id: 'f1_bed2_north',
    floor: 1,
    x1: 10,
    z1: 6,
    x2: 17,
    z2: 6,
    outwardNormal: { x: 0, z: 1 },
    exterior: false,
    openings: [{ start: 5, end: 7, kind: 'door' }], // Open white Bedroom 2 doorframe moved 1.0m south!
    innerColor: 0xf3ece2,
    outerColor: 0xf6f2ea,
  },
];
