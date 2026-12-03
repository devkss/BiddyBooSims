import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
  LIVING_CHIMNEY_BREAST,
  STAIRCASE,
  TILE_SIZE,
  WALL_SEGMENTS,
  WALL_THICKNESS,
  isInsideHouse,
  type FloorIndex,
  type TileCoord,
  type Vec3,
} from '../config/houseLayout';
import { getEnvelopeProbes, type CharacterEnvelope } from './CharacterBounds';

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

export interface SolidWallSegment2D {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/** Exact Euclidean distance from point (px, pz) to 2D line segment (x1,z1)-(x2,z2). */
function distPointToSegment2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-8) {
    return Math.hypot(px - x1, pz - z1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq));
  const projX = x1 + t * vx;
  const projZ = z1 + t * vz;
  return Math.hypot(px - projX, pz - projZ);
}

function cross2D(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}

function segmentsIntersect2D(
  ax1: number,
  az1: number,
  ax2: number,
  az2: number,
  bx1: number,
  bz1: number,
  bx2: number,
  bz2: number
): boolean {
  const d1 = cross2D(bx1, bz1, bx2, bz2, ax1, az1);
  const d2 = cross2D(bx1, bz1, bx2, bz2, ax2, az2);
  const d3 = cross2D(ax1, az1, ax2, az2, bx1, bz1);
  const d4 = cross2D(ax1, az1, ax2, az2, bx2, bz2);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  const eps = 1e-7;
  const onSeg = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) =>
    qx >= Math.min(px, rx) - eps &&
    qx <= Math.max(px, rx) + eps &&
    qz >= Math.min(pz, rz) - eps &&
    qz <= Math.max(pz, rz) + eps;
  if (Math.abs(d1) <= eps && onSeg(bx1, bz1, ax1, az1, bx2, bz2)) return true;
  if (Math.abs(d2) <= eps && onSeg(bx1, bz1, ax2, az2, bx2, bz2)) return true;
  if (Math.abs(d3) <= eps && onSeg(ax1, az1, bx1, bz1, ax2, az2)) return true;
  if (Math.abs(d4) <= eps && onSeg(ax1, az1, bx2, bz2, ax2, az2)) return true;
  return false;
}

/** Exact Euclidean distance between two 2D segments A and B. */
function distSegmentToSegment2D(
  ax1: number,
  az1: number,
  ax2: number,
  az2: number,
  bx1: number,
  bz1: number,
  bx2: number,
  bz2: number
): number {
  if (segmentsIntersect2D(ax1, az1, ax2, az2, bx1, bz1, bx2, bz2)) {
    return 0;
  }
  return Math.min(
    distPointToSegment2D(ax1, az1, bx1, bz1, bx2, bz2),
    distPointToSegment2D(ax2, az2, bx1, bz1, bx2, bz2),
    distPointToSegment2D(bx1, bz1, ax1, az1, ax2, az2),
    distPointToSegment2D(bx2, bz2, ax1, az1, ax2, az2)
  );
}

export class NavGrid {
  readonly width = GRID_WIDTH;
  readonly depth = GRID_DEPTH;
  private floors: [NavCell[][], NavCell[][]];
  private solidWalls: [SolidWallSegment2D[], SolidWallSegment2D[]] = [[], []];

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
          // Strictly enforce the L-shaped indoor house boundary on BOTH floors!
          baseWalkable: isInsideHouse(x, z),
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
    // 1. Mark staircase footprint as non-walkable flat floor:
    //    - Floor 1: entire 5x2 stairwell opening cutout (X: 10..14, Z: 0..1) is non-walkable.
    //    - Floor 0: only the solid carpeted bottom winder steps & newel base (X: 10..11, Z: 0..1)
    //      are non-walkable; the open-underneath rising stair alcove (X: 12..14, Z: 0..1) stays
    //      walkable floor space for Milo's cozy nook left of the TV on the North wall!
    const st = STAIRCASE.footprint;
    for (let z = st.z; z < st.z + st.h; z++) {
      for (let x = st.x; x < st.x + st.w; x++) {
        const c0 = this.getRawCell(0, x, z);
        const c1 = this.getRawCell(1, x, z);
        if (c0 && x < st.x + 2) c0.baseWalkable = false;
        if (c1) c1.baseWalkable = false;
      }
    }

    // 1b. Built-in Downstairs Living Room South-wall white chimney breast (X: 19..21, Z: 13):
    //     Non-walkable solid architectural mass + continuous 2D wall edges around all 3 exposed faces
    //     so characters never clip its corners/plaster and Build Mode never places items inside it!
    const cb = LIVING_CHIMNEY_BREAST;
    for (let z = cb.z; z < cb.z + cb.h; z++) {
      for (let x = cb.x; x < cb.x + cb.w; x++) {
        const cell = this.getRawCell(cb.floor, x, z);
        if (cell) cell.baseWalkable = false;
      }
    }
    const cbX1 = cb.x * TILE_SIZE;
    const cbX2 = (cb.x + cb.w) * TILE_SIZE;
    const cbZ1 = cb.z * TILE_SIZE;
    const cbZ2 = (cb.z + cb.h) * TILE_SIZE;
    this.solidWalls[cb.floor].push(
      { x1: cbX1, z1: cbZ1, x2: cbX2, z2: cbZ1 }, // Front (-Z) chimney breast face
      { x1: cbX1, z1: cbZ1, x2: cbX1, z2: cbZ2 }, // West (-X) chimney return wall
      { x1: cbX2, z1: cbZ1, x2: cbX2, z2: cbZ2 } // East (+X) chimney return wall
    );
    for (let x = cb.x; x < cb.x + cb.w; x++) {
      const northAdj = this.getCell(cb.floor, x, cb.z - 1);
      const inside = this.getCell(cb.floor, x, cb.z);
      if (northAdj) northAdj.wallEdges |= EDGE_S;
      if (inside) inside.wallEdges |= EDGE_N;
    }
    for (let z = cb.z; z < cb.z + cb.h; z++) {
      const westAdj = this.getCell(cb.floor, cb.x - 1, z);
      const westIn = this.getCell(cb.floor, cb.x, z);
      if (westAdj) westAdj.wallEdges |= EDGE_E;
      if (westIn) westIn.wallEdges |= EDGE_W;

      const eastIn = this.getCell(cb.floor, cb.x + cb.w - 1, z);
      const eastAdj = this.getCell(cb.floor, cb.x + cb.w, z);
      if (eastIn) eastIn.wallEdges |= EDGE_E;
      if (eastAdj) eastAdj.wallEdges |= EDGE_W;
    }

    // 2. Mark reserved stair landings, kitchen walk-through, and doorways
    for (const tile of STAIRCASE.reservedTiles) {
      const cell = this.getCell(tile.floor, tile.x, tile.z);
      if (cell) cell.reserved = true;
    }

    // 3. Apply ALL solid wall segments (both continuous 2D wall geometry for zero-phasing
    //    capsule/corner collision AND discrete grid wall edges for A* stepping!)
    for (const seg of WALL_SEGMENTS) {
      const isHoriz = seg.z1 === seg.z2;
      const totalTiles = isHoriz
        ? Math.abs(seg.x2 - seg.x1)
        : Math.abs(seg.z2 - seg.z1);

      // Exterior walls have NO passable openings for indoor navigation (doors/windows are closed outer shell);
      // interior partitions allow walking through `door` and `archway` openings!
      const passableOpenings = seg.exterior
        ? []
        : [...(seg.openings ?? [])]
            .filter((op) => op.kind === 'door' || op.kind === 'archway')
            .sort((a, b) => a.start - b.start);

      // Record exact continuous 2D solid wall sub-segments in world meters!
      const addSolidWorldSeg = (startTile: number, endTile: number) => {
        if (endTile <= startTile) return;
        if (isHoriz) {
          const baseX = Math.min(seg.x1, seg.x2);
          this.solidWalls[seg.floor].push({
            x1: (baseX + startTile) * TILE_SIZE,
            z1: seg.z1 * TILE_SIZE,
            x2: (baseX + endTile) * TILE_SIZE,
            z2: seg.z1 * TILE_SIZE,
          });
        } else {
          const baseZ = Math.min(seg.z1, seg.z2);
          this.solidWalls[seg.floor].push({
            x1: seg.x1 * TILE_SIZE,
            z1: (baseZ + startTile) * TILE_SIZE,
            x2: seg.x1 * TILE_SIZE,
            z2: (baseZ + endTile) * TILE_SIZE,
          });
        }
      };

      let cursor = 0;
      for (const op of passableOpenings) {
        if (op.start > cursor) addSolidWorldSeg(cursor, op.start);
        cursor = Math.max(cursor, op.end);
      }
      if (cursor < totalTiles) addSolidWorldSeg(cursor, totalTiles);

      // Apply discrete grid cell wallEdges for both interior walls and L-shaped exterior edges
      if (!isHoriz) {
        const xRight = seg.x1;
        const xLeft = seg.x1 - 1;
        const zStart = Math.min(seg.z1, seg.z2);
        const zEnd = Math.max(seg.z1, seg.z2);
        for (let z = zStart; z < zEnd; z++) {
          const offset = z - zStart;
          const isOpen = passableOpenings.some(
            (op) => offset >= op.start && offset < op.end
          );
          if (isOpen) continue;
          const leftCell = this.getCell(seg.floor, xLeft, z);
          const rightCell = this.getCell(seg.floor, xRight, z);
          if (leftCell) leftCell.wallEdges |= EDGE_E;
          if (rightCell) rightCell.wallEdges |= EDGE_W;
        }
      } else {
        const zBottom = seg.z1;
        const zTop = seg.z1 - 1;
        const xStart = Math.min(seg.x1, seg.x2);
        const xEnd = Math.max(seg.x1, seg.x2);
        for (let x = xStart; x < xEnd; x++) {
          const offset = x - xStart;
          const isOpen = passableOpenings.some(
            (op) => offset >= op.start && offset < op.end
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

  private getRawCell(floor: FloorIndex, x: number, z: number): NavCell | null {
    if (x < 0 || x >= this.width || z < 0 || z >= this.depth) return null;
    return this.floors[floor][z][x];
  }

  getCell(floor: FloorIndex, x: number, z: number): NavCell | null {
    if (!isInsideHouse(x, z)) return null;
    return this.floors[floor][z][x];
  }

  getSolidWallSegments(floor: FloorIndex): readonly SolidWallSegment2D[] {
    return this.solidWalls[floor];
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
   * corner-cutting prevention across furniture, interior walls, and L-shaped exterior corners.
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

    // Diagonal step: BOTH orthogonal intermediate tiles and ALL 4 wall edges around the corner must be clear!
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
   * Soft penalty for hugging furniture/walls so characters glide naturally
   * down corridors and give walls, doorway jambs & tables generous head clearance.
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
        penalty += 0.26;
      }
    }
    return penalty;
  }

  /**
   * Returns true only when (floor, x, z) is a genuine open-floor idling spot:
   * - Inside the L-shaped house, walkable, and NOT a reserved doorway / stair landing
   * - Not touching any exterior wall, interior wall edge, exposed wall tip, or furniture!
   * - Surrounded on all 8 cardinal + diagonal neighbor tiles by walkable floor
   */
  isOpenIdleTile(floor: FloorIndex, x: number, z: number): boolean {
    const cell = this.getCell(floor, x, z);
    if (!cell || !cell.baseWalkable || cell.occupantId !== null || cell.reserved) {
      return false;
    }
    if (cell.wallEdges !== 0) return false;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = x + dx;
        const nz = z + dz;
        if (!this.isWalkable(floor, nx, nz)) return false;
        if (dx === 0 || dz === 0) {
          if (this.isBlockedByWallEdge(floor, x, z, nx, nz)) return false;
        } else {
          if (
            this.isBlockedByWallEdge(floor, x + dx, z, nx, nz) ||
            this.isBlockedByWallEdge(floor, x, z + dz, nx, nz)
          ) {
            return false;
          }
        }
      }
    }

    // Also verify continuous 360° clearance from exposed wall tips & L-corners
    const wx = (x + 0.5) * TILE_SIZE;
    const wz = (z + 0.5) * TILE_SIZE;
    return this.getObstacleClearanceDistance(floor, wx, wz) >= 0.42;
  }

  /**
   * Finds the closest genuine open-floor idle tile (away from walls & furniture) to `origin`.
   */
  findNearestOpenIdleTile(origin: TileCoord, maxRadius = 6): TileCoord | null {
    let best: TileCoord | null = null;
    let bestDist = Infinity;

    for (let r = 0; r <= maxRadius; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = origin.x + dx;
          const nz = origin.z + dz;
          if (!this.isOpenIdleTile(origin.floor, nx, nz)) continue;
          const d = Math.hypot(dx, dz);
          if (d < bestDist) {
            bestDist = d;
            best = { floor: origin.floor, x: nx, z: nz };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /**
   * Computes exact continuous distance from (wx, wz) to EVERY solid 2D wall segment
   * (exterior L-shell, interior walls, doorway jambs & exposed wall tips) minus wallHalf.
   * Returns negative if outside the L-shaped house or penetrating a wall!
   */
  getWallClearanceDistance(floor: FloorIndex, wx: number, wz: number): number {
    const cx = Math.floor(wx / TILE_SIZE);
    const cz = Math.floor(wz / TILE_SIZE);
    if (!isInsideHouse(cx, cz)) {
      return -1;
    }
    const wallHalf = WALL_THICKNESS / 2;
    let minClear = Infinity;
    for (const seg of this.solidWalls[floor]) {
      const d = distPointToSegment2D(wx, wz, seg.x1, seg.z1, seg.x2, seg.z2) - wallHalf;
      if (d < minClear) minClear = d;
    }
    return minClear;
  }

  /**
   * Computes the exact minimum continuous distance from (wx, wz) to EVERY solid wall
   * segment (exterior L-shell, interior partitions, exposed wall ends & doorway jambs)
   * AND every adjacent non-walkable furniture/stair/outdoor tile.
   * Returns negative when inside a wall or non-walkable tile!
   */
  getObstacleClearanceDistance(
    floor: FloorIndex,
    wx: number,
    wz: number,
    ignoreOccupantId?: string
  ): number {
    const cx = Math.floor(wx / TILE_SIZE);
    const cz = Math.floor(wz / TILE_SIZE);
    if (!this.isWalkable(floor, cx, cz, ignoreOccupantId)) {
      return -1;
    }

    let minClear = this.getWallClearanceDistance(floor, wx, wz);

    // 2. Circle-vs-AABB distance against nearby non-walkable furniture, stairwell, or outdoor tiles
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (this.isWalkable(floor, nx, nz, ignoreOccupantId)) continue;

        const rx0 = nx * TILE_SIZE;
        const rx1 = rx0 + TILE_SIZE;
        const rz0 = nz * TILE_SIZE;
        const rz1 = rz0 + TILE_SIZE;
        const nearestX = Math.max(rx0, Math.min(wx, rx1));
        const nearestZ = Math.max(rz0, Math.min(wz, rz1));
        const dist = Math.hypot(wx - nearestX, wz - nearestZ);
        if (dist < minClear) minClear = dist;
      }
    }

    return minClear;
  }

  /**
   * Returns true if the 2D segment (x1,z1)-(x2,z2) crosses or penetrates any solid
   * wall segment (including thin 0.14m interior partition walls & doorway jambs).
   */
  doesSegmentHitWall(
    floor: FloorIndex,
    x1: number,
    z1: number,
    x2: number,
    z2: number
  ): boolean {
    const wallHalf = WALL_THICKNESS / 2;
    for (const seg of this.solidWalls[floor]) {
      const d = distSegmentToSegment2D(x1, z1, x2, z2, seg.x1, seg.z1, seg.x2, seg.z2);
      if (d < wallHalf) return true;
    }
    return false;
  }

  /**
   * Evaluates wall-only clearance across a character's full oriented body/neck/head/rear
   * envelope (used for sitting/napping ON furniture and general wall-phasing checks).
   * Returns >= 0 iff EVERY probe (including nose/halo) is strictly inside walls!
   */
  getOrientedWallClearance(
    floor: FloorIndex,
    wx: number,
    wz: number,
    yaw: number,
    env: CharacterEnvelope
  ): number {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const noseX = wx + fx * env.forwardReach;
    const noseZ = wz + fz * env.forwardReach;
    const rearTipX = wx - fx * (env.rearOffset + env.rearRadius * 0.5);
    const rearTipZ = wz - fz * (env.rearOffset + env.rearRadius * 0.5);
    if (this.doesSegmentHitWall(floor, rearTipX, rearTipZ, noseX, noseZ)) {
      return -1;
    }
    let minMargin = Infinity;
    for (const p of getEnvelopeProbes(wx, wz, yaw, env)) {
      const m = this.getWallClearanceDistance(floor, p.x, p.z) - p.radius;
      if (m < minMargin) minMargin = m;
    }
    return minMargin;
  }

  /**
   * Evaluates FULL wall + furniture + stairwell + L-house clearance across a character's
   * complete oriented 3D envelope (torso, neck bridge, head/nose/halo, and rear/tail).
   * Returns >= 0 iff NO part of the character penetrates any wall or solid furniture!
   */
  getOrientedPoseClearance(
    floor: FloorIndex,
    wx: number,
    wz: number,
    yaw: number,
    env: CharacterEnvelope,
    ignoreOccupantId?: string
  ): number {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const noseX = wx + fx * env.forwardReach;
    const noseZ = wz + fz * env.forwardReach;
    const rearTipX = wx - fx * (env.rearOffset + env.rearRadius * 0.5);
    const rearTipZ = wz - fz * (env.rearOffset + env.rearRadius * 0.5);
    if (this.doesSegmentHitWall(floor, rearTipX, rearTipZ, noseX, noseZ)) {
      return -1;
    }
    let minMargin = Infinity;
    for (const p of getEnvelopeProbes(wx, wz, yaw, env)) {
      const m = this.getObstacleClearanceDistance(floor, p.x, p.z, ignoreOccupantId) - p.radius;
      if (m < minMargin) minMargin = m;
    }
    return minMargin;
  }

  /**
   * Returns a wall/obstacle-centered world waypoint inside or gently shifted off `tile`
   * so characters walk squarely down the midline of 1.0m doorways (Bedroom 1, Bedroom 2,
   * Bathroom) and maintain generous head clearance beside interior/exterior walls!
   */
  getCenteredWaypointPos(tile: TileCoord): Vec3 {
    const baseX = (tile.x + 0.5) * TILE_SIZE;
    const baseZ = (tile.z + 0.5) * TILE_SIZE;
    const y = tile.floor * FLOOR_HEIGHT;
    const baseClear = this.getObstacleClearanceDistance(tile.floor, baseX, baseZ);
    // Already generously clear of all walls, doorway jambs, and furniture -> exact center
    if (baseClear >= 0.34) {
      return { x: baseX, y, z: baseZ };
    }

    // Search small local offsets (up to 0.24m) to maximize clearance away from nearby walls/jambs
    let bestX = baseX;
    let bestZ = baseZ;
    let bestClear = baseClear;
    const offsets = [-0.22, -0.15, -0.08, 0, 0.08, 0.15, 0.22];
    for (const ox of offsets) {
      for (const oz of offsets) {
        if (ox === 0 && oz === 0) continue;
        const cx = baseX + ox;
        const cz = baseZ + oz;
        if (this.doesSegmentHitWall(tile.floor, baseX, baseZ, cx, cz)) continue;
        const clear = this.getObstacleClearanceDistance(tile.floor, cx, cz);
        // Prefer larger clearance with mild bias toward staying near tile center
        const score = clear - Math.hypot(ox, oz) * 0.12;
        const bestScore = bestClear - Math.hypot(bestX - baseX, bestZ - baseZ) * 0.12;
        if (clear > baseClear + 0.03 && score > bestScore) {
          bestClear = clear;
          bestX = cx;
          bestZ = cz;
        }
      }
    }
    return { x: bestX, y, z: bestZ };
  }

  /**
   * Resolves a yaw angle at (wx, wz) so the character's head/nose/halo NEVER turns into
   * a wall or piece of furniture: keeps `desiredYaw` if clear, otherwise selects the
   * closest angle with full envelope clearance (or best available clearance).
   */
  resolveSafeYaw(
    floor: FloorIndex,
    wx: number,
    wz: number,
    desiredYaw: number,
    fallbackYaw: number,
    env: CharacterEnvelope,
    ignoreOccupantId?: string
  ): number {
    if (this.getOrientedPoseClearance(floor, wx, wz, desiredYaw, env, ignoreOccupantId) >= 0) {
      return desiredYaw;
    }

    // Search symmetrically outward from desiredYaw in 10° steps for the closest clear facing
    const stepRad = Math.PI / 18; // 10 degrees
    for (let k = 1; k <= 18; k++) {
      for (const sign of [1, -1]) {
        const cand = desiredYaw + sign * k * stepRad;
        if (this.getOrientedPoseClearance(floor, wx, wz, cand, env, ignoreOccupantId) >= 0) {
          return cand;
        }
      }
    }

    // Tight spot fallback: pick whichever angle maximizes oriented clearance
    let bestYaw = fallbackYaw;
    let bestClear = this.getOrientedPoseClearance(
      floor,
      wx,
      wz,
      fallbackYaw,
      env,
      ignoreOccupantId
    );
    for (let i = 0; i < 36; i++) {
      const cand = (i * Math.PI) / 18;
      const c = this.getOrientedPoseClearance(floor, wx, wz, cand, env, ignoreOccupantId);
      if (c > bestClear) {
        bestClear = c;
        bestYaw = cand;
      }
    }
    return bestYaw;
  }

  /**
   * Full oriented capsule movement resolver:
   * 1. Enforces torso body clearance via `resolveWorldMovement` (slides cleanly along walls).
   * 2. Checks the character's forward head/nose/halo & rear probes against ALL walls & furniture:
   *    if the nose/halo would touch a wall or dresser, nudges the body gently away from the
   *    obstacle along the clearance gradient and/or aligns yaw along the safe wall tangent so
   *    characters NEVER poke their heads into walls or drawers and NEVER stall!
   */
  resolveOrientedMovement(
    floor: FloorIndex,
    from: Vec3,
    desired: Vec3,
    desiredYaw: number,
    currentYaw: number,
    env: CharacterEnvelope
  ): { pos: Vec3; yaw: number } {
    const bodyPos = this.resolveWorldMovement(floor, from, desired, env.bodyRadius);

    // 1. Fast path: full oriented head + neck + body + rear envelope is already clear!
    if (this.getOrientedPoseClearance(floor, bodyPos.x, bodyPos.z, desiredYaw, env) >= 0) {
      return { pos: bodyPos, yaw: desiredYaw };
    }

    // 2. Zero-jump yaw slide: rotate yaw smoothly along the safe wall/furniture tangent first
    //    so forward motion NEVER reverses or shudders while keeping head/nose/halo 100% clear!
    const safeYaw = this.resolveSafeYaw(floor, bodyPos.x, bodyPos.z, desiredYaw, currentYaw, env);
    if (this.getOrientedPoseClearance(floor, bodyPos.x, bodyPos.z, safeYaw, env) >= 0) {
      return { pos: bodyPos, yaw: safeYaw };
    }

    // 3. Only if NO yaw angle is clear at `bodyPos` (e.g., squeezed into a tight corner),
    //    apply a small, smooth outward nudge (<= 0.03m per tick) along the clearance gradient!
    const eps = 0.05;
    const bgx =
      this.getObstacleClearanceDistance(floor, bodyPos.x + eps, bodyPos.z) -
      this.getObstacleClearanceDistance(floor, bodyPos.x - eps, bodyPos.z);
    const bgz =
      this.getObstacleClearanceDistance(floor, bodyPos.x, bodyPos.z + eps) -
      this.getObstacleClearanceDistance(floor, bodyPos.x, bodyPos.z - eps);
    const bgLen = Math.hypot(bgx, bgz);
    if (bgLen > 1e-4) {
      const cand: Vec3 = {
        x: bodyPos.x + (bgx / bgLen) * 0.025,
        y: bodyPos.y,
        z: bodyPos.z + (bgz / bgLen) * 0.025,
      };
      if (
        !this.doesSegmentHitWall(floor, bodyPos.x, bodyPos.z, cand.x, cand.z) &&
        this.isWorldPointClear(floor, cand.x, cand.z, env.bodyRadius)
      ) {
        const candYaw = this.resolveSafeYaw(floor, cand.x, cand.z, desiredYaw, safeYaw, env);
        if (
          this.getOrientedPoseClearance(floor, cand.x, cand.z, candYaw, env) >
          this.getOrientedPoseClearance(floor, bodyPos.x, bodyPos.z, safeYaw, env)
        ) {
          return { pos: cand, yaw: candYaw };
        }
      }
    }

    return { pos: bodyPos, yaw: safeYaw };
  }

  /**
   * Checks whether a continuous world-space circle (wx, wz, clearance) stays
   * strictly outside ALL L-shaped exterior walls, interior wall segments/tips,
   * stairwell edges, and solid furniture.
   */
  isWorldPointClear(
    floor: FloorIndex,
    wx: number,
    wz: number,
    clearance: number
  ): boolean {
    return this.getObstacleClearanceDistance(floor, wx, wz) >= clearance;
  }

  /**
   * Resolves a continuous movement step against walls & furniture so steering
   * or agent-to-agent separation can never shove a character into a wall or table.
   * Slides cleanly along unobstructed axes when brushing near an obstacle.
   */
  resolveWorldMovement(
    floor: FloorIndex,
    from: Vec3,
    desired: Vec3,
    clearance: number
  ): Vec3 {
    if (this.isWorldPointClear(floor, desired.x, desired.z, clearance)) {
      return desired;
    }
    // Try sliding along X only or Z only
    const slideX = this.isWorldPointClear(floor, desired.x, from.z, clearance);
    if (slideX) {
      return { x: desired.x, y: desired.y, z: from.z };
    }
    const slideZ = this.isWorldPointClear(floor, from.x, desired.z, clearance);
    if (slideZ) {
      return { x: from.x, y: desired.y, z: desired.z };
    }
    // Strict directional escape hatch: if `from` itself is inside a tight margin (e.g., stepping
    // off stairs), ONLY allow movement that strictly INCREASES clearance away from walls/obstacles
    // (never allows peer separation to push a cat's head deeper into a wall!).
    if (!this.isWorldPointClear(floor, from.x, from.z, clearance)) {
      const fromClear = this.getObstacleClearanceDistance(floor, from.x, from.z);
      const destClear = this.getObstacleClearanceDistance(floor, desired.x, desired.z);
      if (destClear > fromClear + 0.001) {
        return desired;
      }
      const slideXClear = this.getObstacleClearanceDistance(floor, desired.x, from.z);
      const slideZClear = this.getObstacleClearanceDistance(floor, from.x, desired.z);
      if (slideXClear > fromClear + 0.001 && slideXClear >= slideZClear) {
        return { x: desired.x, y: desired.y, z: from.z };
      }
      if (slideZClear > fromClear + 0.001) {
        return { x: from.x, y: desired.y, z: desired.z };
      }
      const fromTileX = Math.floor(from.x / TILE_SIZE);
      const fromTileZ = Math.floor(from.z / TILE_SIZE);
      if (!this.isWalkable(floor, fromTileX, fromTileZ)) {
        return desired;
      }
    }
    return { x: from.x, y: desired.y, z: from.z };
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
   * Rejects out-of-bounds (including the outdoor L-patio recess), stairwell overlap,
   * reserved landings/doorways, interior wall slicing, and furniture overlaps.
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
          return { valid: false, reason: 'Blocks staircase or chimney breast' };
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
