import {
  FLOOR_HEIGHT,
  STAIRCASE,
  getRoomAtTile,
  tileToWorld,
  worldToTile,
  type FloorIndex,
  type RoomId,
  type TileCoord,
  type Vec3,
} from '../config/houseLayout';
import type { AgentSpecies, PostureType } from '../config/objectCatalog';
import type { NavGrid } from './NavGrid';
import {
  findSmoothPath,
  isPathStillValid,
  type PathWaypoint,
} from './Pathfinder';
import { computeSteeringStep, dampAngle, type SteeringBody } from './Steering';
import type { ResolvedInteractionSlot, WorldRegistry } from './WorldRegistry';

export type AgentActivityState =
  | 'idle'
  | 'walking'
  | 'climbing_up'
  | 'climbing_down'
  | 'sitting'
  | 'napping'
  | 'eating'
  | 'standing_use'
  | 'talking';

export type EnergyLevel = 'high' | 'normal' | 'chill';

export interface CharacterAgentConfig {
  id: string;
  displayName: string;
  species: AgentSpecies;
  startTile: TileCoord;
  maxSpeed: number;
  radius: number;
  energyLevel?: EnergyLevel;
}

export class CharacterAgent {
  readonly id: string;
  readonly displayName: string;
  readonly species: AgentSpecies;
  readonly maxSpeed: number;
  readonly radius: number;
  readonly energyLevel: EnergyLevel;

  position: Vec3;
  floor: FloorIndex;
  yaw = 0;
  speed = 0;
  state: AgentActivityState = 'idle';
  statusLabel = 'Relaxing';

  /** True when a short scripted interaction (Billie Bowl Guardian / Raja-Milo play) owns movement */
  inScriptOverride = false;

  path: PathWaypoint[] = [];
  waypointIndex = 0;
  private goalTile: TileCoord | null = null;
  private pendingSlot: ResolvedInteractionSlot | null = null;
  private activeSlot: ResolvedInteractionSlot | null = null;
  private desiredIdleYaw: number | null = null;
  private activityTimer = 0;
  private autonomyTimer = 2.5;
  private talkTimer = 0;
  private lastKnownWalkableTile: TileCoord;

  onBlocked?: (agent: CharacterAgent) => void;

  constructor(cfg: CharacterAgentConfig) {
    this.id = cfg.id;
    this.displayName = cfg.displayName;
    this.species = cfg.species;
    this.maxSpeed = cfg.maxSpeed;
    this.radius = cfg.radius;
    this.energyLevel = cfg.energyLevel ?? 'normal';
    this.floor = cfg.startTile.floor;
    this.position = tileToWorld(cfg.startTile.x, cfg.startTile.z, cfg.startTile.floor);
    this.lastKnownWalkableTile = { ...cfg.startTile };
    this.autonomyTimer =
      this.energyLevel === 'high' ? 1.2 : this.energyLevel === 'chill' ? 4.2 : 2.5;
  }

  getActiveSlot(): ResolvedInteractionSlot | null {
    return this.activeSlot;
  }

  getPendingSlot(): ResolvedInteractionSlot | null {
    return this.pendingSlot;
  }

  faceToward(targetPos: Vec3): void {
    const dx = targetPos.x - this.position.x;
    const dz = targetPos.z - this.position.z;
    if (Math.hypot(dx, dz) > 0.01) {
      this.desiredIdleYaw = Math.atan2(dx, dz);
    }
  }

  clearScriptOverride(): void {
    this.inScriptOverride = false;
  }

  get onStairs(): boolean {
    return this.state === 'climbing_up' || this.state === 'climbing_down';
  }

  get currentRoom(): RoomId {
    const t = this.getCurrentTile();
    return getRoomAtTile(t.floor, t.x, t.z);
  }

  getCurrentTile(): TileCoord {
    return worldToTile(this.position.x, this.position.z, this.floor);
  }

  toSteeringBody(): SteeringBody {
    return {
      id: this.id,
      position: this.position,
      floor: this.floor,
      yaw: this.yaw,
      speed: this.speed,
      maxSpeed: this.maxSpeed,
      radius: this.radius,
      onStairs: this.onStairs,
    };
  }

  private getStartTileForPathing(grid: NavGrid): TileCoord {
    if (this.activeSlot) {
      const app = this.activeSlot.approachTile;
      if (grid.isWalkable(app.floor, app.x, app.z)) {
        return app;
      }
    }
    const current = this.getCurrentTile();
    if (grid.isWalkable(current.floor, current.x, current.z)) {
      return current;
    }
    return (
      grid.findNearestWalkable(current, 4) ??
      grid.findNearestWalkable(this.lastKnownWalkableTile, 4) ??
      STAIRCASE.bottomLanding
    );
  }

  private releaseActiveSlot(grid: NavGrid): void {
    if (!this.activeSlot) return;
    const exitTile =
      grid.findNearestWalkable(this.activeSlot.approachTile, 3) ??
      this.getStartTileForPathing(grid);
    this.position = tileToWorld(exitTile.x, exitTile.z, exitTile.floor);
    this.floor = exitTile.floor;
    this.activeSlot = null;
  }

  walkToTile(grid: NavGrid, target: TileCoord, label = 'Walking'): boolean {
    if (this.onStairs) return false;
    const validGoal = grid.isWalkable(target.floor, target.x, target.z)
      ? target
      : grid.findNearestWalkable(target, 2);
    if (!validGoal) {
      this.onBlocked?.(this);
      return false;
    }

    const start = this.getStartTileForPathing(grid);
    const route = findSmoothPath(grid, start, validGoal);
    if (!route || route.length === 0) {
      this.onBlocked?.(this);
      return false;
    }

    if (this.activeSlot) {
      this.releaseActiveSlot(grid);
    }

    this.pendingSlot = null;
    this.desiredIdleYaw = null;
    this.goalTile = validGoal;
    this.path = route;
    this.waypointIndex = route.length > 1 ? 1 : 0;
    this.state = 'walking';
    this.statusLabel = label;
    this.activityTimer = 0;
    return true;
  }

  goToSlot(grid: NavGrid, slot: ResolvedInteractionSlot): boolean {
    if (this.onStairs) return false;
    const ok = this.walkToTile(grid, slot.approachTile, `Heading to ${slot.objectName}`);
    if (ok) {
      this.pendingSlot = slot;
    }
    return ok;
  }

  setTalking(durationSeconds: number): void {
    this.talkTimer = Math.max(this.talkTimer, durationSeconds);
    if (this.state === 'idle') {
      this.state = 'talking';
    }
  }

  /**
   * Called immediately when furniture is moved or rotated in Build/Move Mode.
   * Ensures seated agents stand up safely if their object moved and walking
   * agents re-route dynamically around the new layout.
   */
  handleWorldChanged(grid: NavGrid, registry: WorldRegistry): void {
    // 1. If occupying an object that moved or rotated, safely vacate it
    if (this.activeSlot) {
      const obj = registry.get(this.activeSlot.objectId);
      const stillMatches =
        obj &&
        registry
          .resolveSlots(obj, this.species)
          .some(
            (s) =>
              s.slotId === this.activeSlot!.slotId &&
              Math.hypot(
                s.anchorPos.x - this.activeSlot!.anchorPos.x,
                s.anchorPos.z - this.activeSlot!.anchorPos.z
              ) < 0.05
          );
      if (!stillMatches) {
        this.releaseActiveSlot(grid);
        this.state = 'idle';
        this.statusLabel = 'Checking out the new layout';
        this.autonomyTimer = 1.6;
      }
    }

    // 2. If currently standing on a newly occupied tile while idle, step aside cleanly
    if (!this.onStairs && !this.activeSlot) {
      const curr = this.getCurrentTile();
      if (!grid.isWalkable(curr.floor, curr.x, curr.z)) {
        const safe = grid.findNearestWalkable(curr, 5);
        if (safe) {
          this.position = tileToWorld(safe.x, safe.z, safe.floor);
          this.floor = safe.floor;
          this.lastKnownWalkableTile = safe;
        }
      }
    }

    // 3. If walking, validate remaining path and re-route live around moved furniture
    if (this.path.length > 0 && this.goalTile && !this.onStairs) {
      if (this.pendingSlot) {
        const obj = registry.get(this.pendingSlot.objectId);
        const refreshed = obj
          ? registry
              .resolveSlots(obj, this.species)
              .find((s) => s.slotId === this.pendingSlot!.slotId)
          : undefined;
        if (refreshed) {
          this.pendingSlot = refreshed;
          this.goalTile = refreshed.approachTile;
        } else {
          this.pendingSlot = null;
        }
      }

      if (!isPathStillValid(grid, this.path, this.waypointIndex, this.getCurrentTile())) {
        const start = this.getStartTileForPathing(grid);
        const safeGoal = grid.findNearestWalkable(this.goalTile, 3);
        const newRoute = safeGoal ? findSmoothPath(grid, start, safeGoal) : null;
        if (newRoute && newRoute.length > 0) {
          this.path = newRoute;
          this.waypointIndex = newRoute.length > 1 ? 1 : 0;
          this.goalTile = safeGoal;
          this.statusLabel = 'Re-routing around furniture';
        } else {
          this.path = [];
          this.goalTile = null;
          this.pendingSlot = null;
          this.state = 'idle';
          this.speed = 0;
          this.statusLabel = 'Path blocked!';
          this.onBlocked?.(this);
        }
      }
    }
  }

  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    peers: readonly CharacterAgent[],
    autonomyEnabled: boolean
  ): void {
    if (this.talkTimer > 0) {
      this.talkTimer = Math.max(0, this.talkTimer - dt);
      if (this.talkTimer === 0 && this.state === 'talking') {
        this.state = 'idle';
      }
    }

    // Active path locomotion
    if (this.path.length > 0 && this.waypointIndex < this.path.length) {
      const wp = this.path[this.waypointIndex];
      const isFinal = this.waypointIndex === this.path.length - 1;

      // Polite stair-yield check: avoid two agents crossing on the narrow stairs simultaneously
      const enteringStairs = wp.isStairStep && !this.onStairs;
      if (enteringStairs && peers.some((p) => p.id !== this.id && p.onStairs)) {
        this.speed = 0;
        this.state = 'idle';
        this.statusLabel = 'Waiting for stairs';
        return;
      }

      const peerBodies = peers.map((p) => p.toSteeringBody());
      const step = computeSteeringStep(
        this.toSteeringBody(),
        wp.pos,
        isFinal,
        wp.isStairStep,
        peerBodies,
        dt,
        grid
      );

      this.position = step.nextPos;
      this.yaw = step.nextYaw;
      this.speed = step.speed;
      this.floor = wp.isStairStep
        ? this.position.y >= FLOOR_HEIGHT * 0.5
          ? 1
          : 0
        : wp.floor;

      if (wp.isStairStep) {
        this.state = wp.stairDirection === 'up' ? 'climbing_up' : 'climbing_down';
        this.statusLabel =
          wp.stairDirection === 'up' ? 'Heading upstairs' : 'Heading downstairs';
      } else {
        this.state = 'walking';
        const currTile = this.getCurrentTile();
        if (grid.isWalkable(currTile.floor, currTile.x, currTile.z)) {
          this.lastKnownWalkableTile = currTile;
        }
      }

      if (step.arrived) {
        this.waypointIndex++;
        if (this.waypointIndex >= this.path.length) {
          this.onArriveAtGoal(grid);
        }
      }
      return;
    }

    // Active interaction pose (sitting / napping / eating / standing use)
    if (this.activeSlot) {
      this.yaw = dampAngle(this.yaw, this.activeSlot.facingYaw, 8, dt);
      this.speed = 0;
      if (autonomyEnabled && !this.inScriptOverride) {
        this.activityTimer -= dt;
        if (this.activityTimer <= 0) {
          this.releaseActiveSlot(grid);
          this.state = 'idle';
          this.statusLabel = 'Stretching legs';
          this.autonomyTimer = this.nextIdlePauseDuration();
        }
      }
      return;
    }

    // Idle & Autonomous Roaming (with smooth head-clearance yaw adjustment!)
    this.speed = 0;
    if (this.desiredIdleYaw !== null) {
      this.yaw = dampAngle(this.yaw, this.desiredIdleYaw, 7, dt);
    }
    if (autonomyEnabled && !this.inScriptOverride) {
      this.autonomyTimer -= dt;
      if (this.autonomyTimer <= 0) {
        this.pickAutonomousGoal(grid, registry);
      }
    }
  }

  private nextIdlePauseDuration(): number {
    if (this.energyLevel === 'high') {
      return 0.9 + Math.random() * 1.4; // Milo & Raja stay zippy and lively!
    }
    if (this.energyLevel === 'chill') {
      return 4.8 + Math.random() * 4.0; // Queen Rani & Billie take calm regal pauses
    }
    return 2.6 + Math.random() * 3.0;
  }

  private nextActivityDuration(): number {
    if (this.energyLevel === 'high') {
      return 3.8 + Math.random() * 3.2;
    }
    if (this.energyLevel === 'chill') {
      return 8.5 + Math.random() * 6.5;
    }
    return 6.5 + Math.random() * 5.5;
  }

  /**
   * Prevents long-bodied pets (cats/dogs) from stopping nose-first into a wall or table:
   * checks a point 0.40m ahead along current yaw, and if blocked, rotates smoothly
   * toward the clearest open angle into the room.
   */
  private ensureHeadClearOfObstacles(grid: NavGrid): void {
    const snoutDist = this.species === 'human' ? 0.28 : 0.42;
    const isAngleClear = (angle: number): boolean => {
      const hx = this.position.x + Math.sin(angle) * snoutDist;
      const hz = this.position.z + Math.cos(angle) * snoutDist;
      return grid.isWorldPointClear(this.floor, hx, hz, 0.08);
    };

    if (isAngleClear(this.yaw)) {
      this.desiredIdleYaw = null;
      return;
    }

    // Sample 8 candidate directions and pick the one closest to current yaw that keeps nose clear
    let bestYaw = this.yaw + Math.PI;
    let bestDelta = Infinity;
    for (let i = 0; i < 8; i++) {
      const candidate = (i * Math.PI) / 4;
      if (!isAngleClear(candidate)) continue;
      let delta = Math.abs(candidate - this.yaw);
      if (delta > Math.PI) delta = Math.PI * 2 - delta;
      if (delta < bestDelta) {
        bestDelta = delta;
        bestYaw = candidate;
      }
    }
    this.desiredIdleYaw = bestYaw;
  }

  private onArriveAtGoal(grid: NavGrid): void {
    this.path = [];
    this.goalTile = null;
    this.speed = 0;

    if (this.pendingSlot) {
      const slot = this.pendingSlot;
      this.pendingSlot = null;
      this.activeSlot = slot;
      this.desiredIdleYaw = null;
      this.position = { ...slot.anchorPos };
      this.floor = slot.approachTile.floor;
      this.state = this.postureToState(slot.posture);
      this.statusLabel = slot.label;
      this.activityTimer = this.nextActivityDuration();
    } else {
      this.state = this.talkTimer > 0 ? 'talking' : 'idle';
      this.statusLabel =
        this.floor === 1 ? 'Exploring upstairs' : 'Chilling downstairs';
      this.autonomyTimer = this.nextIdlePauseDuration();
      this.ensureHeadClearOfObstacles(grid);
    }
  }

  private postureToState(posture: PostureType): AgentActivityState {
    switch (posture) {
      case 'sit':
        return 'sitting';
      case 'nap':
        return 'napping';
      case 'eat':
        return 'eating';
      default:
        return 'standing_use';
    }
  }

  private pickAutonomousGoal(grid: NavGrid, registry: WorldRegistry): void {
    // High-energy pets (Milo & Raja) roam & zoomie more often; chill pets lounge more!
    const useObjectChance =
      this.energyLevel === 'high' ? 0.48 : this.energyLevel === 'chill' ? 0.72 : 0.62;
    const useObject = Math.random() < useObjectChance;
    if (useObject) {
      const allSlots: ResolvedInteractionSlot[] = [];
      for (const obj of registry.getAll()) {
        allSlots.push(...registry.resolveSlots(obj, this.species));
      }
      if (allSlots.length > 0) {
        // Canon Milo 50/50 Hungry Bowl Temptation: when picking a food bowl,
        // 50% own turquoise bowl vs 50% sneaking from the cat bowls (where Billie warns him off!)
        if (this.id === 'milo' && Math.random() < 0.34) {
          const ownBowls = allSlots.filter((s) => s.defId === 'milo_corner');
          const catBowls = allSlots.filter((s) => s.defId === 'pet_bowls');
          const sneakCatBowl = Math.random() < 0.5 && catBowls.length > 0;
          const bowlPool = sneakCatBowl ? catBowls : ownBowls;
          if (bowlPool.length > 0) {
            const chosenBowl = bowlPool[Math.floor(Math.random() * bowlPool.length)];
            if (this.goToSlot(grid, chosenBowl)) return;
          }
        }

        // Slightly encourage cross-floor exploration so users see stair climbing naturally
        const otherFloorSlots = allSlots.filter(
          (s) => s.approachTile.floor !== this.floor
        );
        const pool =
          otherFloorSlots.length > 0 && Math.random() < 0.36
            ? otherFloorSlots
            : allSlots;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        if (this.goToSlot(grid, chosen)) {
          return;
        }
      }
    }

    // Fallback: pick an open interior walkable tile (avoid stopping dead-against walls!)
    const targetFloor: FloorIndex =
      Math.random() < 0.25 ? (this.floor === 0 ? 1 : 0) : this.floor;
    const walkables = grid.getAllWalkableTiles(targetFloor);
    const openTiles = walkables.filter(
      (t) => grid.getProximityPenalty(t.floor, t.x, t.z) === 0
    );
    const pool = openTiles.length > 0 ? openTiles : walkables;
    if (pool.length > 0) {
      const tile = pool[Math.floor(Math.random() * pool.length)];
      this.walkToTile(
        grid,
        tile,
        this.id === 'milo'
          ? 'Zooming around happily!'
          : this.id === 'raja'
            ? 'Zoomies patrol!'
            : this.species === 'cat'
              ? 'Prowling regally'
              : 'Strolling around'
      );
    } else {
      this.autonomyTimer = 2.0;
    }
  }
}
