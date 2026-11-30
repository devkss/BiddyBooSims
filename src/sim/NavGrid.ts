import {
  GRID_DEPTH,
  GRID_WIDTH,
  STAIRCASE,
  WALL_SEGMENTS,
  isInsideHouse,
  type FloorIndex,
  type TileCoord,
} from '../config/houseLayout';

export const EDGE_N = 1; // -Z
export const EDGE_E = 2; // +X
export const EDGE_S = 4; // +Z
export const EDGE_W = 8; // -X

export interface NavCell {
  floor: FloorIndex;
  x: number;
  z: number;
  baseWalkable: boolean;
  wallEdges: number;
  occupantId: string | null;
  reserved: boolean;
  /** Extensible traversal tags (e.g., future pet_under_sofa / cat_flap) */
  tags: Set<string>;
}

export interface PlacementCheckResult {
  valid: boolean;
  reason?: string;
}

export class NavGrid {
  readonly width = GRID_WIDTH;
  readonly depth = GRID_DEPTH;
  private floors: [NavCell[][], NavCell[][]];

  constructor() {
    this.floors = [this.createFloor(0), this.createFloor(1)];
    this.applyArchitecture();
  }

  private createFloor(floor: FloorIndex): NavCell[][] {
    const grid: NavCell[][] = [];
    for (let z = 0; z < this.depth; z++) {
      const row: NavCell[] = [];
      for (let x = 0; x < this.width; x++) {
        row.push({
          floor,
          x,
          z,
          baseWalkable: true,
          wallEdges: 0,
          occupantId: null,
          reserved: false,
          tags: new Set(),
        });
      }
      grid.push(row);
    }
    return grid;
  }

  private applyArchitecture(): void {
    // 1. Mark staircase footprint as non-walkable flat floor on BOTH floors
    // (floor 0 = stair structure; floor 1 = stairwell opening cutout).
    const st = STAIRCASE.footprint;
    for (let z = st.z; z < st.z + st.h; z++) {
      for (let x = st.x; x < st.x + st.w; x++) {
        this.getCell(0, x, z)!.baseWalkable = false;
        this.getCell(1, x, z)!.baseWalkable = false;
      }
    }

    // 2. Mark reserved stair landings and doorway tiles
    for (const tile of STAIRCASE.reservedTiles) {
      const cell = this.getCell(tile.floor, tile.x, tile.z);
      if (cell) cell.reserved = true;
    }

    // 3. Apply interior wall edges (thin blockers between adjacent tiles)
    for (const seg of WALL_SEGMENTS) {
      if (seg.exterior) continue;
      if (seg.x1 === seg.x2) {
        // Vertical wall along grid line X = seg.x1, spanning z1..z2
        const xRight = seg.x1;
        const xLeft = seg.x1 - 1;
        const zStart = Math.min(seg.z1, seg.z2);
        const zEnd = Math.max(seg.z1, seg.z2);
        for (let z = zStart; z < zEnd; z++) {
          const offset = z - zStart;
          const isOpen = seg.openings?.some(
            (op) =>
              (op.kind === 'door' || op.kind === 'archway') &&
              offset >= op.start &&
              offset < op.end
          );
          if (isOpen) continue;
          const leftCell = this.getCell(seg.floor, xLeft, z);
          const rightCell = this.getCell(seg.floor, xRight, z);
          if (leftCell) leftCell.wallEdges |= EDGE_E;
          if (rightCell) rightCell.wallEdges |= EDGE_W;
        }
      } else if (seg.z1 === seg.z2) {
        // Horizontal wall along grid line Z = seg.z1, spanning x1..x2
        const zBottom = seg.z1;
        const zTop = seg.z1 - 1;
        const xStart = Math.min(seg.x1, seg.x2);
        const xEnd = Math.max(seg.x1, seg.x2);
        for (let x = xStart; x < xEnd; x++) {
          const offset = x - xStart;
          const isOpen = seg.openings?.some(
            (op) =>
              (op.kind === 'door' || op.kind === 'archway') &&
              offset >= op.start &&
              offset < op.end
          );
          if (isOpen) continue;
          const topCell = this.getCell(seg.floor, x, zTop);
          const bottomCell = this.getCell(seg.floor, x, zBottom);
          if (topCell) topCell.wallEdges |= EDGE_S;
          if (bottomCell) bottomCell.wallEdges |= EDGE_N;
        }
      }
    }
  }

  getCell(floor: FloorIndex, x: number, z: number): NavCell | null {
    if (!isInsideHouse(x, z)) return null;
    return this.floors[floor][z][x];
  }

  isWalkable(floor: FloorIndex, x: number, z: number, ignoreOccupantId?: string): boolean {
    const cell = this.getCell(floor, x, z);
    if (!cell || !cell.baseWalkable) return false;
    if (cell.occupantId !== null && cell.occupantId !== ignoreOccupantId) return false;
    return true;
  }

  /**
   * Checks whether moving between two orthogonally adjacent tiles is blocked by a thin wall edge.
   */
  isBlockedByWallEdge(
    floor: FloorIndex,
    x1: number,
    z1: number,
    x2: number,
    z2: number
  ): boolean {
    const cell = this.getCell(floor, x1, z1);
    if (!cell) return true;
    const dx = x2 - x1;
    const dz = z2 - z1;
    if (dx === 1 && dz === 0) return (cell.wallEdges & EDGE_E) !== 0;
    if (dx === -1 && dz === 0) return (cell.wallEdges & EDGE_W) !== 0;
    if (dx === 0 && dz === 1) return (cell.wallEdges & EDGE_S) !== 0;
    if (dx === 0 && dz === -1) return (cell.wallEdges & EDGE_N) !== 0;
    return false;
  }

  /**
   * Checks whether a 1-step cardinal or diagonal transition is valid with strict
   * corner-cutting prevention across both furniture and interior walls.
   */
  canStep(
    floor: FloorIndex,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    ignoreOccupantId?: string
  ): boolean {
    if (!this.isWalkable(floor, x2, z2, ignoreOccupantId)) return false;
    const dx = x2 - x1;
    const dz = z2 - z1;
    if (Math.abs(dx) > 1 || Math.abs(dz) > 1 || (dx === 0 && dz === 0)) return false;

    if (dx === 0 || dz === 0) {
      return !this.isBlockedByWallEdge(floor, x1, z1, x2, z2);
    }

    // Diagonal step: BOTH orthogonal intermediate tiles and edges must be clear!
    const sideA = this.isWalkable(floor, x1 + dx, z1, ignoreOccupantId);
    const sideB = this.isWalkable(floor, x1, z1 + dz, ignoreOccupantId);
    if (!sideA || !sideB) return false;

    if (this.isBlockedByWallEdge(floor, x1, z1, x1 + dx, z1)) return false;
    if (this.isBlockedByWallEdge(floor, x1, z1, x1, z1 + dz)) return false;
    if (this.isBlockedByWallEdge(floor, x1 + dx, z1, x2, z2)) return false;
    if (this.isBlockedByWallEdge(floor, x1, z1 + dz, x2, z2)) return false;

    return true;
  }

  /**
   * Small soft penalty for hugging furniture/walls so characters glide naturally
   * down corridors and give coffee tables comfortable elbow room.
   */
  getProximityPenalty(floor: FloorIndex, x: number, z: number): number {
    let penalty = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = x + dx;
      const nz = z + dz;
      if (
        !this.isWalkable(floor, nx, nz) ||
        this.isBlockedByWallEdge(floor, x, z, nx, nz)
      ) {
        penalty += 0.14;
      }
    }
    return penalty;
  }

  clearOccupant(instanceId: string): void {
    for (let f = 0; f < 2; f++) {
      for (let z = 0; z < this.depth; z++) {
        for (let x = 0; x < this.width; x++) {
          const cell = this.floors[f][z][x];
          if (cell.occupantId === instanceId) {
            cell.occupantId = null;
          }
        }
      }
    }
  }

  setOccupantRect(
    instanceId: string,
    floor: FloorIndex,
    x: number,
    z: number,
    w: number,
    h: number
  ): void {
    for (let dz = 0; dz < h; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const cell = this.getCell(floor, x + dx, z + dz);
        if (cell) {
          cell.occupantId = instanceId;
        }
      }
    }
  }

  /**
   * Validates whether an object footprint can be placed at (floor, x, z, w, h).
   * Rejects out-of-bounds, stairwell overlap, reserved landings/doorways,
   * interior wall slicing, and furniture overlaps.
   */
  validatePlacement(
    floor: FloorIndex,
    x: number,
    z: number,
    w: number,
    h: number,
    ignoreInstanceId?: string
  ): PlacementCheckResult {
    for (let dz = 0; dz < h; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const cx = x + dx;
        const cz = z + dz;
        const cell = this.getCell(floor, cx, cz);
        if (!cell) {
          return { valid: false, reason: 'Outside house bounds' };
        }
        if (!cell.baseWalkable) {
          return { valid: false, reason: 'Blocks staircase' };
        }
        if (cell.reserved) {
          return { valid: false, reason: 'Blocks doorway or stair landing' };
        }
        if (cell.occupantId !== null && cell.occupantId !== ignoreInstanceId) {
          return { valid: false, reason: 'Overlaps another object' };
        }
        // Prevent furniture from slicing across an interior wall
        if (dx + 1 < w && this.isBlockedByWallEdge(floor, cx, cz, cx + 1, cz)) {
          return { valid: false, reason: 'Intersects interior wall' };
        }
        if (dz + 1 < h && this.isBlockedByWallEdge(floor, cx, cz, cx, cz + 1)) {
          return { valid: false, reason: 'Intersects interior wall' };
        }
      }
    }
    return { valid: true };
  }

  /**
   * Finds the nearest walkable tile to a target tile (useful when an object's
   * default approach tile is temporarily nudged near a wall after rotation).
   */
  findNearestWalkable(target: TileCoord, maxRadius = 4): TileCoord | null {
    if (this.isWalkable(target.floor, target.x, target.z)) return target;
    for (let r = 1; r <= maxRadius; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const nx = target.x + dx;
          const nz = target.z + dz;
          if (this.isWalkable(target.floor, nx, nz)) {
            return { floor: target.floor, x: nx, z: nz };
          }
        }
      }
    }
    return null;
  }

  getAllWalkableTiles(floor: FloorIndex): TileCoord[] {
    const out: TileCoord[] = [];
    for (let z = 0; z < this.depth; z++) {
      for (let x = 0; x < this.width; x++) {
        if (this.isWalkable(floor, x, z)) {
          out.push({ floor, x, z });
        }
      }
    }
    return out;
  }
}
