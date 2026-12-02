import {
  FLOOR_HEIGHT,
  STAIRCASE,
  TILE_SIZE,
  getRoomAtTile,
  isInsideHouse,
  tileToWorld,
  worldToTile,
  type FloorIndex,
  type RoomId,
  type TileCoord,
  type Vec3,
} from '../config/houseLayout';
import type { AgentSpecies, PostureType } from '../config/objectCatalog';
import { getCharacterEnvelope } from './CharacterBounds';
import type { NavGrid } from './NavGrid';
import {
  findNearestUnoccupiedOpenIdleTile,
  findNearestUnoccupiedWalkableTile,
  getSlotOccupant,
  isTileOccupiedByPeer,
} from './Occupancy';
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
  private stuckTimer = 0;
  private rerouteAttempts = 0;
  private relaxSeparationTimer = 0;
  private lastProgressPos: Vec3;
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
    this.lastProgressPos = { ...this.position };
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

  getGoalTile(): TileCoord | null {
    return this.goalTile;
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

  /** True when the agent's immediate next waypoint steps onto the stairs */
  isEnteringStairsNext(): boolean {
    return (
      !this.onStairs &&
      this.waypointIndex < this.path.length &&
      this.path[this.waypointIndex].isStairStep
    );
  }

  private getStairStepAsideTarget(
    grid: NavGrid,
    peers: readonly CharacterAgent[] = []
  ): Vec3 {
    const candidates: TileCoord[] =
      this.floor === 0
        ? [
            { floor: 0, x: 12, z: 3 },
            { floor: 0, x: 11, z: 4 },
            { floor: 0, x: 13, z: 3 },
            { floor: 0, x: 12, z: 4 },
            { floor: 0, x: 11, z: 3 },
          ]
        : [
            // Generous widened 2.0m upstairs landing (Z: 2..5) — spreads multiple yielding agents apart cleanly!
            { floor: 1, x: 15, z: 3 },
            { floor: 1, x: 14, z: 3 },
            { floor: 1, x: 16, z: 3 },
            { floor: 1, x: 13, z: 3 },
            { floor: 1, x: 15, z: 4 },
            { floor: 1, x: 14, z: 4 },
            { floor: 1, x: 16, z: 2 },
          ];
    // Prefer an unoccupied walkable step-aside tile so two yielding agents never crowd one spot
    for (const c of candidates) {
      if (
        grid.isWalkable(c.floor, c.x, c.z) &&
        !isTileOccupiedByPeer(c, peers, this.id, 0.85)
      ) {
        return tileToWorld(c.x, c.z, c.floor);
      }
    }
    for (const c of candidates) {
      if (grid.isWalkable(c.floor, c.x, c.z)) {
        return tileToWorld(c.x, c.z, c.floor);
      }
    }
    return this.floor === 0 ? tileToWorld(12, 3, 0) : tileToWorld(15, 3, 1);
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
      species: this.species,
      position: this.position,
      floor: this.floor,
      yaw: this.yaw,
      speed: this.speed,
      maxSpeed: this.maxSpeed,
      radius: this.radius,
      onStairs: this.onStairs,
      stationary: this.path.length === 0 && !this.onStairs,
      inSlot: this.activeSlot !== null,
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

  private releaseActiveSlot(grid: NavGrid, peers: readonly CharacterAgent[] = []): void {
    if (!this.activeSlot) return;
    const env = getCharacterEnvelope(this.species);
    const currTile = this.getCurrentTile();
    // If already standing on open walkable floor beside furniture (e.g. sniffing dresser/radiator),
    // stay right at our safe standoff point instead of snapping closer to the furniture!
    if (
      grid.isWalkable(currTile.floor, currTile.x, currTile.z) &&
      grid.isWorldPointClear(this.floor, this.position.x, this.position.z, env.bodyRadius)
    ) {
      this.activeSlot = null;
      this.ensureNaturalIdleFacing(grid);
      this.yaw = grid.resolveSafeYaw(
        this.floor,
        this.position.x,
        this.position.z,
        this.yaw,
        this.desiredIdleYaw ?? this.yaw,
        env
      );
      return;
    }

    const exitTile =
      (peers.length > 0
        ? findNearestUnoccupiedWalkableTile(grid, this.activeSlot.approachTile, peers, this.id, 3)
        : grid.findNearestWalkable(this.activeSlot.approachTile, 3)) ??
      this.getStartTileForPathing(grid);
    this.position = grid.getCenteredWaypointPos(exitTile);
    this.floor = exitTile.floor;
    this.activeSlot = null;
    this.ensureNaturalIdleFacing(grid);
    // Immediately guarantee head/nose/halo never spawns facing into a wall or dresser
    this.yaw = grid.resolveSafeYaw(
      this.floor,
      this.position.x,
      this.position.z,
      this.desiredIdleYaw ?? this.yaw,
      this.yaw,
      env
    );
  }

  walkToTile(
    grid: NavGrid,
    target: TileCoord,
    label = 'Walking',
    peers: readonly CharacterAgent[] = []
  ): boolean {
    if (this.onStairs) return false;
    let validGoal = grid.isWalkable(target.floor, target.x, target.z)
      ? target
      : grid.findNearestWalkable(target, 2);
    if (!validGoal) {
      this.onBlocked?.(this);
      return false;
    }

    if (peers.length > 0 && isTileOccupiedByPeer(validGoal, peers, this.id, 0.95)) {
      const openGoal = findNearestUnoccupiedWalkableTile(grid, validGoal, peers, this.id, 3);
      if (openGoal) validGoal = openGoal;
    }

    const start = this.getStartTileForPathing(grid);
    const route = findSmoothPath(grid, start, validGoal);
    if (!route || route.length === 0) {
      this.onBlocked?.(this);
      return false;
    }

    if (this.activeSlot) {
      this.releaseActiveSlot(grid, peers);
    }

    this.pendingSlot = null;
    this.desiredIdleYaw = null;
    this.goalTile = validGoal;
    this.path = route;
    this.waypointIndex = route.length > 1 ? 1 : 0;
    this.state = 'walking';
    this.statusLabel = label;
    this.activityTimer = 0;
    this.stuckTimer = 0;
    this.rerouteAttempts = 0;
    this.lastProgressPos = { ...this.position };
    return true;
  }

  goToSlot(
    grid: NavGrid,
    slot: ResolvedInteractionSlot,
    peers: readonly CharacterAgent[] = []
  ): boolean {
    if (this.onStairs) return false;
    if (peers.length > 0 && getSlotOccupant(slot, peers, this.id, true)) {
      return false;
    }
    const ok = this.walkToTile(grid, slot.approachTile, `Heading to ${slot.objectName}`, peers);
    if (ok) {
      this.pendingSlot = slot;
      // For standing/sniffing/warming slots BESIDE furniture, walk directly to the validated
      // standoff `anchorPos` so pets never overshoot into the dresser/wardrobe on approach!
      const env = getCharacterEnvelope(this.species);
      const atx = Math.floor(slot.anchorPos.x / TILE_SIZE);
      const atz = Math.floor(slot.anchorPos.z / TILE_SIZE);
      const lastWp = this.path[this.path.length - 1];
      if (
        lastWp &&
        !lastWp.isStairStep &&
        lastWp.floor === slot.approachTile.floor &&
        grid.isWalkable(slot.approachTile.floor, atx, atz) &&
        grid.isWorldPointClear(slot.approachTile.floor, slot.anchorPos.x, slot.anchorPos.z, env.bodyRadius) &&
        !grid.doesSegmentHitWall(
          slot.approachTile.floor,
          lastWp.pos.x,
          lastWp.pos.z,
          slot.anchorPos.x,
          slot.anchorPos.z
        )
      ) {
        lastWp.pos = { ...slot.anchorPos };
      }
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
    if (this.relaxSeparationTimer > 0) {
      this.relaxSeparationTimer = Math.max(0, this.relaxSeparationTimer - dt);
    }

    // Active path locomotion
    if (this.path.length > 0 && this.waypointIndex < this.path.length) {
      const wp = this.path[this.waypointIndex];
      const isFinal = this.waypointIndex === this.path.length - 1;

      // Polite stair-yield check: strictly ONE agent on stairs at a time (including deterministic
      // tie-break if two agents step onto opposite landings on the exact same tick) AND waiting
      // well clear (~1.15m) of the exit so ascending/descending agents never collide or shudder!
      const stairUser = peers.find(
        (p) =>
          p.id !== this.id &&
          (p.onStairs || (p.isEnteringStairsNext() && p.id < this.id))
      );
      if (stairUser && !this.onStairs) {
        const enteringStairs = wp.isStairStep;
        const approachingStairLanding =
          !wp.isStairStep &&
          this.waypointIndex + 1 < this.path.length &&
          this.path[this.waypointIndex + 1].isStairStep;
        const distToLanding = Math.hypot(
          wp.pos.x - this.position.x,
          wp.pos.z - this.position.z
        );

        // If we are standing right ON the stair exit while someone is coming toward our floor,
        // politely step aside into open room space so they exit cleanly!
        const stairComingToOurFloor =
          (stairUser.state === 'climbing_down' && this.floor === 0) ||
          (stairUser.state === 'climbing_up' && this.floor === 1);
        const bottomPt = STAIRCASE.climbWaypoints[0];
        const topPt = STAIRCASE.climbWaypoints[STAIRCASE.climbWaypoints.length - 1];
        const exitPt = this.floor === 0 ? bottomPt : topPt;
        const distToExit = Math.hypot(
          this.position.x - exitPt.x,
          this.position.z - exitPt.z
        );

        const wpDistToExit = Math.hypot(wp.pos.x - exitPt.x, wp.pos.z - exitPt.z);

        if (stairComingToOurFloor && distToExit < 0.78) {
          // Step back onto the approach waypoint before stepping aside so we re-enter cleanly through the winder!
          if (wp.isStairStep && this.waypointIndex > 0) {
            this.waypointIndex--;
          }
          const stepAsideTarget = this.getStairStepAsideTarget(grid, peers);
          const asideStep = computeSteeringStep(
            this.toSteeringBody(),
            stepAsideTarget,
            true,
            false,
            [],
            dt,
            grid,
            true
          );
          this.position = asideStep.nextPos;
          this.yaw = asideStep.nextYaw;
          this.speed = asideStep.speed;
          this.state = 'walking';
          this.statusLabel = 'Making room at stairs';
          this.stuckTimer = 0;
          return;
        }

        // Hysteresis guard: if we just stepped out of the stair exit (0.78..1.18m) while someone
        // is still arriving onto our floor AND our next waypoint heads back through that exit zone,
        // wait calmly in place instead of oscillating back and forth at the 0.78m threshold!
        const crossingActiveExit =
          stairComingToOurFloor && distToExit < 1.18 && wpDistToExit < 0.88;

        if (
          enteringStairs ||
          (approachingStairLanding && distToLanding < 1.15) ||
          crossingActiveExit
        ) {
          this.speed = 0;
          this.state = 'idle';
          this.statusLabel = 'Waiting for stairs';
          this.stuckTimer = 0;
          this.ensureNaturalIdleFacing(grid);
          if (this.desiredIdleYaw !== null) {
            const waitEnv = getCharacterEnvelope(this.species);
            const damped = dampAngle(this.yaw, this.desiredIdleYaw, 7, dt);
            this.yaw = grid.resolveSafeYaw(
              this.floor,
              this.position.x,
              this.position.z,
              damped,
              this.yaw,
              waitEnv
            );
          }
          return;
        }
      }

      const peerBodies = peers.map((p) => p.toSteeringBody());
      const step = computeSteeringStep(
        this.toSteeringBody(),
        wp.pos,
        isFinal,
        wp.isStairStep,
        peerBodies,
        dt,
        grid,
        this.relaxSeparationTimer > 0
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
        this.stuckTimer = 0;
        this.lastProgressPos = { ...this.position };
      } else {
        this.state = 'walking';
        const currTile = this.getCurrentTile();
        if (grid.isWalkable(currTile.floor, currTile.x, currTile.z)) {
          this.lastKnownWalkableTile = currTile;
        }

        // Anti-shudder progress watchdog: if slowed or blocked by a peer/corner for >0.45s,
        // quickly relax peer separation so characters glide past cleanly with zero shuddering!
        const moved = Math.hypot(
          this.position.x - this.lastProgressPos.x,
          this.position.z - this.lastProgressPos.z
        );
        if (moved > 0.08) {
          this.lastProgressPos = { ...this.position };
          this.stuckTimer = 0;
        } else {
          this.stuckTimer += dt;
          if (this.stuckTimer > 0.45 && this.relaxSeparationTimer <= 0) {
            this.relaxSeparationTimer = 1.5;
          }
          if (this.stuckTimer > 2.2) {
            this.stuckTimer = 0;
            this.relaxSeparationTimer = 1.6;
            // First try live re-routing to our goal from our nearest valid tile before giving up!
            if (this.goalTile && this.rerouteAttempts < 2) {
              this.rerouteAttempts++;
              const start = this.getStartTileForPathing(grid);
              const safeGoal = grid.findNearestWalkable(this.goalTile, 2);
              const retry = safeGoal ? findSmoothPath(grid, start, safeGoal) : null;
              if (retry && retry.length > 0) {
                this.path = retry;
                this.waypointIndex = retry.length > 1 ? 1 : 0;
                this.goalTile = safeGoal;
                this.lastProgressPos = { ...this.position };
                return;
              }
            }
            // Genuine blockage: cancel cleanly and pick a fresh autonomous spot shortly
            this.path = [];
            this.goalTile = null;
            this.pendingSlot = null;
            this.rerouteAttempts = 0;
            this.state = 'idle';
            this.speed = 0;
            this.autonomyTimer = 0.4;
            this.ensureNaturalIdleFacing(grid);
            return;
          }
        }
      }

      if (step.arrived) {
        this.stuckTimer = 0;
        this.lastProgressPos = { ...this.position };
        this.waypointIndex++;
        if (this.waypointIndex >= this.path.length) {
          this.onArriveAtGoal(grid, peers);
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
          this.releaseActiveSlot(grid, peers);
          const exitTile = this.getCurrentTile();
          // Don't linger right beside the bath/furniture after finishing — stroll into open floor space!
          if (!grid.isOpenIdleTile(exitTile.floor, exitTile.x, exitTile.z)) {
            const openSpot = findNearestUnoccupiedOpenIdleTile(
              grid,
              exitTile,
              peers,
              this.id,
              6
            );
            if (openSpot && this.walkToTile(grid, openSpot, 'Stretching legs', peers)) {
              return;
            }
          }
          this.state = 'idle';
          this.statusLabel = 'Stretching legs';
          this.autonomyTimer = this.nextIdlePauseDuration();
          this.ensureNaturalIdleFacing(grid);
        }
      }
      return;
    }

    // Idle & Autonomous Roaming (with stair-exit courtesy yield, open-room sightline facing & soft idle separation!)
    const incomingStairPeer = peers.find(
      (p) =>
        p.id !== this.id &&
        ((p.state === 'climbing_down' && this.floor === 0) ||
          (p.state === 'climbing_up' && this.floor === 1))
    );
    if (incomingStairPeer) {
      const exitPt =
        this.floor === 0
          ? STAIRCASE.climbWaypoints[0]
          : STAIRCASE.climbWaypoints[STAIRCASE.climbWaypoints.length - 1];
      if (Math.hypot(this.position.x - exitPt.x, this.position.z - exitPt.z) < 0.8) {
        const asideStep = computeSteeringStep(
          this.toSteeringBody(),
          this.getStairStepAsideTarget(grid, peers),
          true,
          false,
          [],
          dt,
          grid,
          true
        );
        this.position = asideStep.nextPos;
        this.yaw = asideStep.nextYaw;
        this.speed = asideStep.speed;
        this.statusLabel = 'Making room at stairs';
        return;
      }
    }

    this.speed = 0;
    this.resolveIdlePeerOverlap(dt, grid, peers);
    const idleEnv = getCharacterEnvelope(this.species);
    if (this.desiredIdleYaw === null && (this.state === 'idle' || this.state === 'talking')) {
      if (
        this.measureSightlineDepth(grid, this.yaw) < 1.15 ||
        grid.getOrientedPoseClearance(this.floor, this.position.x, this.position.z, this.yaw, idleEnv) < 0
      ) {
        this.ensureNaturalIdleFacing(grid);
      }
    }
    if (this.desiredIdleYaw !== null) {
      const damped = dampAngle(this.yaw, this.desiredIdleYaw, 7, dt);
      this.yaw = grid.resolveSafeYaw(
        this.floor,
        this.position.x,
        this.position.z,
        damped,
        this.yaw,
        idleEnv
      );
    }
    // Final idle envelope guard: if head/nose/halo is ever pinched near a wall/corner, gently nudge clear
    if (
      grid.getOrientedPoseClearance(this.floor, this.position.x, this.position.z, this.yaw, idleEnv) < 0
    ) {
      const safe = grid.resolveOrientedMovement(
        this.floor,
        this.position,
        this.position,
        this.yaw,
        this.yaw,
        idleEnv
      );
      this.position = safe.pos;
      this.yaw = safe.yaw;
    }
    if (autonomyEnabled && !this.inScriptOverride) {
      this.autonomyTimer -= dt;
      if (this.autonomyTimer <= 0) {
        this.pickAutonomousGoal(grid, registry, peers);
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
   * Measures unobstructed forward sightline distance (up to 1.85m) from the agent's
   * current position along `angle`, stopping as soon as a wall or piece of furniture is hit.
   */
  measureSightlineDepth(grid: NavGrid, angle: number): number {
    const probes = [0.32, 0.58, 0.85, 1.15, 1.48, 1.85];
    let clearDepth = 0;
    for (const dist of probes) {
      const hx = this.position.x + Math.sin(angle) * dist;
      const hz = this.position.z + Math.cos(angle) * dist;
      if (!grid.isWorldPointClear(this.floor, hx, hz, 0.13)) {
        break;
      }
      clearDepth = dist;
    }
    return clearDepth;
  }

  /**
   * Prevents characters & pets from ever idling while staring into a wall, bathtub,
   * or nearby furniture: checks unobstructed sightline depth and smoothly rotates
   * them to face outward into the clearest open room direction.
   */
  ensureNaturalIdleFacing(grid: NavGrid): void {
    const env = getCharacterEnvelope(this.species);
    const currentDepth = this.measureSightlineDepth(grid, this.yaw);
    const currentClear = grid.getOrientedPoseClearance(
      this.floor,
      this.position.x,
      this.position.z,
      this.yaw,
      env
    );
    if (currentDepth >= 1.15 && currentClear >= 0) {
      this.desiredIdleYaw = null;
      return;
    }

    // Sample 16 candidate directions around 360° and pick the clearest open-room sightline
    // that ALSO keeps the full oriented head/nose/halo envelope strictly clear of walls & furniture!
    let bestYaw = this.yaw + Math.PI;
    let bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const candidate = (i * Math.PI) / 8;
      const depth = this.measureSightlineDepth(grid, candidate);
      const poseClear = grid.getOrientedPoseClearance(
        this.floor,
        this.position.x,
        this.position.z,
        candidate,
        env
      );
      let delta = Math.abs(candidate - this.yaw);
      if (delta > Math.PI) delta = Math.PI * 2 - delta;
      const clearanceBonus = poseClear >= 0 ? 20 + Math.min(0.4, poseClear) * 10 : poseClear * 40;
      const score = clearanceBonus + depth * 10 - delta * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestYaw = candidate;
      }
    }
    this.desiredIdleYaw = bestYaw;
  }

  /**
   * Gently nudges two overlapping idle/standing agents apart on the same floor
   * while strictly respecting wall & furniture clearance via `grid.resolveWorldMovement`.
   */
  private resolveIdlePeerOverlap(
    dt: number,
    grid: NavGrid,
    peers: readonly CharacterAgent[]
  ): void {
    if (this.onStairs || this.activeSlot) return;

    let pushX = 0;
    let pushZ = 0;
    for (const peer of peers) {
      if (peer.id === this.id || peer.floor !== this.floor || peer.onStairs) continue;
      if (Math.abs(peer.position.y - this.position.y) > 0.3) continue;

      const ox = this.position.x - peer.position.x;
      const oz = this.position.z - peer.position.z;
      const d = Math.hypot(ox, oz);
      const minSep = this.radius + peer.radius + 0.12;
      if (d < minSep) {
        const overlap = minSep - d;
        if (d > 0.002) {
          pushX += (ox / d) * overlap;
          pushZ += (oz / d) * overlap;
        } else {
          // Deterministic tie-breaker if two agents share exact coordinates
          const sign = this.id < peer.id ? 1 : -1;
          pushX += sign * minSep * 0.5;
        }
      }
    }

    const pushLen = Math.hypot(pushX, pushZ);
    if (pushLen > 0.002) {
      const env = getCharacterEnvelope(this.species);
      const step = Math.min(pushLen, 0.9 * dt);
      const targetPos: Vec3 = {
        x: this.position.x + (pushX / pushLen) * step,
        y: this.position.y,
        z: this.position.z + (pushZ / pushLen) * step,
      };
      const safe = grid.resolveOrientedMovement(
        this.floor,
        this.position,
        targetPos,
        this.yaw,
        this.yaw,
        env
      );
      this.position = safe.pos;
      this.yaw = safe.yaw;
    }
  }

  private onArriveAtGoal(grid: NavGrid, peers: readonly CharacterAgent[]): void {
    this.path = [];
    this.goalTile = null;
    this.speed = 0;

    if (this.pendingSlot) {
      const slot = this.pendingSlot;
      this.pendingSlot = null;

      // Arrival safety double-check: never snap outside the house, through a wall, or with head/nose in furniture!
      const env = getCharacterEnvelope(this.species);
      const anchorTx = Math.floor(slot.anchorPos.x / TILE_SIZE);
      const anchorTz = Math.floor(slot.anchorPos.z / TILE_SIZE);
      const onOwnFurniture = !grid.isWalkable(slot.approachTile.floor, anchorTx, anchorTz);
      const anchorSafe =
        isInsideHouse(anchorTx, anchorTz) &&
        grid.getWallClearanceDistance(
          slot.approachTile.floor,
          slot.anchorPos.x,
          slot.anchorPos.z
        ) >= 0.12 &&
        (onOwnFurniture
          ? !grid.doesSegmentHitWall(
              slot.approachTile.floor,
              slot.anchorPos.x,
              slot.anchorPos.z,
              slot.anchorPos.x + Math.sin(slot.facingYaw) * env.forwardReach,
              slot.anchorPos.z + Math.cos(slot.facingYaw) * env.forwardReach
            )
          : grid.getOrientedPoseClearance(
              slot.approachTile.floor,
              slot.anchorPos.x,
              slot.anchorPos.z,
              slot.facingYaw,
              env,
              slot.posture === 'eat' ? slot.objectId : undefined
            ) >= -0.01);
      if (!anchorSafe) {
        this.state = 'idle';
        this.statusLabel = 'Spot blocked by wall';
        this.autonomyTimer = 0.5;
        this.ensureNaturalIdleFacing(grid);
        return;
      }

      // Arrival double-check: never sit/nap/eat directly on top of another character!
      const occupant = getSlotOccupant(slot, peers, this.id, false);
      if (occupant) {
        const curr = this.getCurrentTile();
        const openSpot = !grid.isOpenIdleTile(curr.floor, curr.x, curr.z)
          ? findNearestUnoccupiedOpenIdleTile(grid, curr, peers, this.id, 6)
          : null;
        if (openSpot && this.walkToTile(grid, openSpot, `Spot taken by ${occupant.displayName}!`, peers)) {
          return;
        }
        this.state = 'idle';
        this.statusLabel = `Spot taken by ${occupant.displayName}!`;
        this.autonomyTimer = 0.5;
        this.ensureNaturalIdleFacing(grid);
        return;
      }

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
      this.ensureNaturalIdleFacing(grid);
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

  private pickAutonomousGoal(
    grid: NavGrid,
    registry: WorldRegistry,
    peers: readonly CharacterAgent[]
  ): void {
    // High-energy pets (Milo & Raja) roam & zoomie more often; chill pets lounge more!
    // When the other floor has no furniture yet (e.g., empty upstairs), reserve ~32% for cross-floor roaming!
    const allSlots: ResolvedInteractionSlot[] = [];
    for (const obj of registry.getAll()) {
      for (const slot of registry.resolveSlots(obj, this.species)) {
        if (!getSlotOccupant(slot, peers, this.id, true)) {
          allSlots.push(slot);
        }
      }
    }
    const otherFloorSlots = allSlots.filter(
      (s) => s.approachTile.floor !== this.floor
    );
    const exploreEmptyOtherFloor =
      otherFloorSlots.length === 0 && Math.random() < 0.32;

    const useObjectChance =
      this.energyLevel === 'high' ? 0.45 : this.energyLevel === 'chill' ? 0.65 : 0.56;
    const useObject = !exploreEmptyOtherFloor && Math.random() < useObjectChance;
    if (useObject && allSlots.length > 0) {
      // Canon Milo 50/50 Hungry Bowl Temptation: when picking a food bowl,
      // 50% own turquoise bowl vs 50% sneaking from the cat bowls (where Billie warns him off!)
      if (this.id === 'milo' && Math.random() < 0.34) {
        const ownBowls = allSlots.filter((s) => s.defId === 'milo_corner');
        const catBowls = allSlots.filter((s) => s.defId === 'pet_bowls');
        const sneakCatBowl = Math.random() < 0.5 && catBowls.length > 0;
        const bowlPool = sneakCatBowl ? catBowls : ownBowls;
        if (bowlPool.length > 0) {
          const chosenBowl = bowlPool[Math.floor(Math.random() * bowlPool.length)];
          if (this.goToSlot(grid, chosenBowl, peers)) return;
        }
      }

      // Slightly encourage cross-floor exploration so users see stair climbing naturally
      const pool =
        otherFloorSlots.length > 0 && Math.random() < 0.36
          ? otherFloorSlots
          : allSlots;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      if (this.goToSlot(grid, chosen, peers)) {
        return;
      }
    }

    // Fallback: pick a genuine open-floor idle tile (never hugging walls, bath, or furniture!)
    const targetFloor: FloorIndex =
      exploreEmptyOtherFloor || Math.random() < 0.32
        ? this.floor === 0
          ? 1
          : 0
        : this.floor;
    const walkables = grid.getAllWalkableTiles(targetFloor);
    const freeWalkables = walkables.filter(
      (t) => !isTileOccupiedByPeer(t, peers, this.id, 1.15)
    );
    const strictOpenTiles = freeWalkables.filter((t) =>
      grid.isOpenIdleTile(t.floor, t.x, t.z)
    );
    const fallbackOpenTiles = freeWalkables.filter(
      (t) => grid.getProximityPenalty(t.floor, t.x, t.z) === 0
    );
    const pool =
      strictOpenTiles.length > 0
        ? strictOpenTiles
        : fallbackOpenTiles.length > 0
          ? fallbackOpenTiles
          : freeWalkables.length > 0
            ? freeWalkables
            : walkables;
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
              : 'Strolling around',
        peers
      );
    } else {
      this.autonomyTimer = 2.0;
    }
  }
}
