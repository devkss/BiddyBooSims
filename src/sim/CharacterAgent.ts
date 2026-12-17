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
import type { TimeOfDay } from '../dialogue/types';
import type {
  CarriedPropKind,
  CatRoutineAction,
  CostumeKind,
  KandyRoutineAction,
  MiloRoutineAction,
  MjolnirMode,
  ScenePose,
} from '../render/CharacterRig';
import { getSimConfig, type CharacterSpeedId } from '../config/simConfig';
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
import type { HumanOutfitId } from '../config/outfits';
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

  /** True when a short scripted interaction (Billie Bowl Guardian / Raja-Milo play / Door service) owns movement */
  inScriptOverride = false;
  /** True when Queen Rani (or Kandy on Lacy's parcel walk) has stepped outside past an exterior door */
  isOutdoors = false;
  /** True while temporarily off-street out of sight (e.g., picking up Lacy's parcel from No. 33 doorstep!) */
  offStreetHidden = false;
  /** True when a Set Scene directly drives 3D stunt motion (Raja wall/furniture run, Super Milo 2m flight!) */
  inFreeformMotion = false;
  /** Visible carried prop synced to CharacterRig (blanket, ball, teddy, coffee mug) */
  carriedItem: CarriedPropKind = 'none';
  /** True during Kandy's 10-second cigarette break while seated */
  isSmoking = false;
  /** True while Kandy's trousers are pulled down around his ankles during seated toilet routine */
  kandyTrousersDown = false;
  /** Active human wardrobe outfit (V2.61 Bigger Wardrobe) */
  outfit: HumanOutfitId = 'default_hoodie_jeans';
  /** True while animated Sims pixel privacy blur is active (M5 Shower / Wardrobe transitions) */
  privacyBlur = false;
  /** Active Kandy bathroom/coffee/spray routine animation pose synced directly to CharacterRig */
  kandyAction: KandyRoutineAction = 'none';
  /** Active Milo routine animation pose (teddy hump / happy prance) synced directly to CharacterRig */
  miloAction: MiloRoutineAction = 'none';
  /** Active Cat routine animation pose (Raja TP bat/pounce, laser butt-wiggle crouch, Rani secret swipe) */
  catAction: CatRoutineAction = 'none';
  /** Kandy's Thor transformation & handheld Mjölnir state + Set Scene costume/pose/scale */
  mjolnirMode: MjolnirMode = 'none';
  isThor = false;
  costume: CostumeKind = 'normal';
  scenePose: ScenePose = 'none';
  targetScale = 1.0;
  /** Optional 3D attitude tilt during acrobatic Set Scene stunts (Raja wall-run roll, Super Milo flight bank!) */
  scenePitch = 0;
  sceneRoll = 0;
  /** Temporary locomotion speed boost (e.g., high-energy Raja & Milo zoomies & competitive tag races!) */
  speedMultiplier = 1.0;
  /** Expressive script flags synced to CharacterRig (Angry Milo, Startled Thief Shake, Starry-Eyed Awe, Billie Security Mode!) */
  isAngry = false;
  isStartled = false;
  isInAwe = false;
  isSecurityMode = false;

  path: PathWaypoint[] = [];
  waypointIndex = 0;
  private goalTile: TileCoord | null = null;
  private pendingSlot: ResolvedInteractionSlot | null = null;
  private activeSlot: ResolvedInteractionSlot | null = null;
  private jumpArc: {
    from: Vec3;
    to: Vec3;
    progress: number;
    duration: number;
    peakAdd: number;
    targetYaw: number;
  } | null = null;
  private playLeap: {
    elapsed: number;
    duration: number;
    peak: number;
  } | null = null;
  private stepOver: {
    elapsed: number;
    duration: number;
  } | null = null;
  private passOverCooldown = 0;
  private soloZoomieHopTimer = 0.8;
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

  stopWalking(resetToIdle = true): void {
    this.path = [];
    this.waypointIndex = 0;
    this.goalTile = null;
    this.pendingSlot = null;
    this.speed = 0;
    if (
      resetToIdle &&
      (this.state === 'walking' ||
        this.state === 'climbing_up' ||
        this.state === 'climbing_down')
    ) {
      this.state = 'idle';
    }
  }

  clearScriptOverride(): void {
    this.inScriptOverride = false;
    this.isSmoking = false;
    this.carriedItem = 'none';
    this.isAngry = false;
    this.isStartled = false;
    this.isInAwe = false;
    this.isSecurityMode = false;
    this.kandyTrousersDown = false;
    this.kandyAction = 'none';
    this.miloAction = 'none';
    this.catAction = 'none';
    this.scenePose = 'none';
    this.costume = 'normal';
    this.isThor = false;
    this.mjolnirMode = 'none';
    this.targetScale = 1.0;
    this.scenePitch = 0;
    this.sceneRoll = 0;
    this.speedMultiplier = 1.0;
    this.playLeap = null;
    this.stepOver = null;
    this.jumpArc = null;
    this.inFreeformMotion = false;
  }

  /**
   * Releases script ownership without corrupting an active mid-staircase climb.
   * When `this.onStairs === true`, `state` (`climbing_up`/`climbing_down`), stair waypoints,
   * and elevation stay intact so the agent finishes climbing onto the landing cleanly!
   */
  releaseScriptSafely(opts: { stopWalk?: boolean; resetStateToIdle?: boolean } = {}): void {
    const wasOnStairs = this.onStairs;
    this.clearScriptOverride();
    if (!wasOnStairs) {
      const stopWalk = opts.stopWalk !== false;
      const resetState = opts.resetStateToIdle !== false;
      if (stopWalk) {
        this.stopWalking(resetState);
      }
      if (resetState) {
        this.state = 'idle';
        this.speed = 0;
      }
    }
  }

  /** Current parabolic vertical offset (meters) during an energetic zoomie/tag or pass-over leap */
  get leapHeight(): number {
    if (!this.playLeap) return 0;
    const t = Math.min(1, Math.max(0, this.playLeap.elapsed / this.playLeap.duration));
    return Math.sin(t * Math.PI) * this.playLeap.peak;
  }

  /** Normalized progress `0..1` of an active play/pass-over leap, or `-1` when grounded */
  get leapProgress(): number {
    if (!this.playLeap) return -1;
    return Math.min(1, Math.max(0, this.playLeap.elapsed / this.playLeap.duration));
  }

  /** Normalized progress `0..1` when Kandy is taking a high stride to step cleanly over a pet, or `-1` */
  get stepOverProgress(): number {
    if (!this.stepOver) return -1;
    return Math.min(1, Math.max(0, this.stepOver.elapsed / this.stepOver.duration));
  }

  /**
   * Safety zone guard for flat-floor cat hop-overs & Kandy step-overs:
   * strictly excludes the open staircase drop at the top of the stairs (`floor 1, x < 7.85, z < 1.35`)
   * and the bottom stair winder (`floor 0, x < 5.75, z < 1.55`) so nobody ever leaps near stairs!
   */
  private isSafeFlatFloorForPassOver(floor: FloorIndex, pos: Vec3): boolean {
    if (floor === 1 && pos.x < 7.85 && pos.z < 1.35) return false;
    if (floor === 0 && pos.x < 5.75 && pos.z < 1.55) return false;
    return true;
  }

  /** Triggers an energetic springy mid-sprint play leap without disturbing floor navigation or collision! */
  triggerPlayLeap(peak = 0.34, duration = 0.42): boolean {
    if (this.onStairs || this.isOutdoors || this.inFreeformMotion || this.jumpArc || this.playLeap) {
      return false;
    }
    this.playLeap = { elapsed: 0, duration: Math.max(0.2, duration), peak };
    return true;
  }

  /**
   * Gently pauses an idle/strolling agent and turns them toward their conversation partner
   * so speakers actually face each other instead of wandering off mid-chat!
   */
  pauseForConversation(durationSec: number, lookAtPos: Vec3): void {
    if (this.onStairs || this.inScriptOverride || this.isOutdoors) return;
    if (!this.activeSlot && !this.pendingSlot) {
      this.path = [];
      this.goalTile = null;
      this.speed = 0;
      this.autonomyTimer = Math.max(this.autonomyTimer, durationSec + 0.8);
      this.faceToward(lookAtPos);
    }
    this.setTalking(durationSec);
  }

  /**
   * Forces the character to vacate their current active slot cleanly (e.g. when a script takes over).
   */
  vacateActiveSlot(grid: NavGrid, peers: readonly CharacterAgent[] = []): void {
    this.releaseActiveSlot(grid, peers);
  }

  get onStairs(): boolean {
    return this.state === 'climbing_up' || this.state === 'climbing_down';
  }

  get isJumping(): boolean {
    return this.jumpArc !== null;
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
    const userSpeed =
      getSimConfig().characterSpeeds[this.id as CharacterSpeedId] ?? 1.0;
    return {
      id: this.id,
      species: this.species,
      position: this.position,
      floor: this.floor,
      yaw: this.yaw,
      speed: this.speed,
      maxSpeed: this.maxSpeed * this.speedMultiplier * userSpeed,
      radius: this.radius,
      onStairs: this.onStairs,
      stationary: this.path.length === 0 && !this.onStairs,
      inSlot: this.activeSlot !== null,
    };
  }

  /**
   * Cleanly teleports this character to a verified walkable tile (used by Test Harness staging presets).
   * Releases slots, clears scripts/paths, and grounds them safely on the target floor.
   */
  teleportToTile(
    grid: NavGrid,
    target: TileCoord,
    peers: readonly CharacterAgent[] = [],
    facingYaw?: number
  ): boolean {
    if (this.activeSlot) {
      this.releaseActiveSlot(grid, peers);
    }
    this.clearScriptOverride();
    this.stopWalking(true);
    this.isOutdoors = false;
    this.offStreetHidden = false;
    this.state = 'idle';
    const safe =
      (grid.isWalkable(target.floor, target.x, target.z) &&
      !isTileOccupiedByPeer(target, peers, this.id, 0.55)
        ? target
        : findNearestUnoccupiedWalkableTile(grid, target, peers, this.id, 4)) ??
      grid.findNearestWalkable(target, 4);
    if (!safe) return false;
    this.floor = safe.floor;
    this.position = tileToWorld(safe.x, safe.z, safe.floor);
    if (facingYaw !== undefined) {
      this.yaw = facingYaw;
      this.desiredIdleYaw = facingYaw;
    } else {
      this.ensureNaturalIdleFacing(grid);
    }
    this.lastKnownWalkableTile = { ...safe };
    this.lastProgressPos = { ...this.position };
    this.autonomyTimer = 2.0;
    this.statusLabel = 'Staged for test';
    return true;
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
    const floorBaseY = this.floor * FLOOR_HEIGHT;
    const isAlreadyGrounded = Math.abs(this.position.y - floorBaseY) < 0.08;
    // If already standing on open walkable floor at ground height beside furniture (e.g. sniffing dresser/radiator),
    // stay right at our safe standoff point instead of snapping closer to the furniture!
    if (
      isAlreadyGrounded &&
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
    const wasElevatedCat =
      this.species === 'cat' &&
      this.position.y - this.floor * FLOOR_HEIGHT >= 0.35;
    const prevPos = { ...this.position };
    const landPos = grid.getCenteredWaypointPos(exitTile);
    this.position = landPos;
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
    if (wasElevatedCat) {
      const dropH = Math.abs(prevPos.y - landPos.y);
      this.jumpArc = {
        from: prevPos,
        to: { ...landPos },
        progress: 0,
        duration: dropH > 1.05 ? 0.48 : 0.34,
        peakAdd: dropH > 1.05 ? 0.32 : 0.2,
        targetYaw: this.yaw,
      };
    }
  }

  walkToTile(
    grid: NavGrid,
    target: TileCoord,
    label = 'Walking',
    peers: readonly CharacterAgent[] = []
  ): boolean {
    if (this.onStairs || this.isOutdoors || this.inFreeformMotion || this.isJumping) {
      return false;
    }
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
    if (!this.inScriptOverride) {
      this.speedMultiplier = 1.0;
    }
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
    if (this.onStairs || this.isOutdoors || this.inFreeformMotion || this.isJumping) {
      return false;
    }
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
  handleWorldChanged(
    grid: NavGrid,
    registry: WorldRegistry,
    peers: readonly CharacterAgent[] = []
  ): void {
    // 1. If occupying an object that moved or rotated, safely vacate it (and cancel any stale jumpArc)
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
              ) < 0.05 &&
              Math.abs(s.anchorPos.y - this.activeSlot!.anchorPos.y) < 0.05
          );
      if (!stillMatches) {
        this.jumpArc = null;
        this.releaseActiveSlot(grid, peers);
        this.state = 'idle';
        this.statusLabel = 'Checking out the new layout';
        this.autonomyTimer = 1.6;
      }
    }

    // 2. If currently standing on a newly occupied tile (or stuck elevated without a slot), ground/step aside cleanly
    if (!this.onStairs && !this.isOutdoors && !this.inFreeformMotion && !this.activeSlot) {
      const floorBaseY = this.floor * FLOOR_HEIGHT;
      if (this.jumpArc) {
        this.jumpArc = null;
      }
      const curr = this.getCurrentTile();
      if (!grid.isWalkable(curr.floor, curr.x, curr.z)) {
        const safe =
          (peers.length > 0
            ? findNearestUnoccupiedWalkableTile(grid, curr, peers, this.id, 5)
            : grid.findNearestWalkable(curr, 5)) ?? grid.findNearestWalkable(curr, 5);
        if (safe) {
          this.position = tileToWorld(safe.x, safe.z, safe.floor);
          this.floor = safe.floor;
          this.lastKnownWalkableTile = safe;
        }
      } else if (Math.abs(this.position.y - floorBaseY) > 0.08) {
        this.position = { x: this.position.x, y: floorBaseY, z: this.position.z };
      }
    }

    // 3. If walking, validate remaining path AND force re-route whenever a pendingSlot object moved or disappeared!
    if (this.path.length > 0 && this.goalTile && !this.onStairs) {
      let pendingSlotChanged = false;
      if (this.pendingSlot) {
        const prevSlot = this.pendingSlot;
        const obj = registry.get(prevSlot.objectId);
        const refreshed = obj
          ? registry
              .resolveSlots(obj, this.species)
              .find((s) => s.slotId === prevSlot.slotId)
          : undefined;
        if (refreshed) {
          const moved =
            refreshed.approachTile.floor !== prevSlot.approachTile.floor ||
            refreshed.approachTile.x !== prevSlot.approachTile.x ||
            refreshed.approachTile.z !== prevSlot.approachTile.z ||
            Math.hypot(
              refreshed.anchorPos.x - prevSlot.anchorPos.x,
              refreshed.anchorPos.z - prevSlot.anchorPos.z
            ) > 0.05;
          this.pendingSlot = refreshed;
          this.goalTile = refreshed.approachTile;
          if (moved) {
            pendingSlotChanged = true;
          }
        } else {
          // Target furniture was deleted while agent was walking to it — stop cleanly instead of teleporting!
          this.stopWalking(true);
          this.statusLabel = 'Checking out the new layout';
          return;
        }
      }

      if (
        pendingSlotChanged ||
        !isPathStillValid(grid, this.path, this.waypointIndex, this.getCurrentTile())
      ) {
        const start = this.getStartTileForPathing(grid);
        const safeGoal = grid.findNearestWalkable(this.goalTile, 3);
        const newRoute = safeGoal ? findSmoothPath(grid, start, safeGoal) : null;
        if (newRoute && newRoute.length > 0) {
          this.path = newRoute;
          this.waypointIndex = newRoute.length > 1 ? 1 : 0;
          this.goalTile = safeGoal;
          this.statusLabel = 'Re-routing around furniture';
        } else {
          this.stopWalking(true);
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
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay = 'afternoon'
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
    if (this.playLeap) {
      this.playLeap.elapsed += dt;
      if (this.playLeap.elapsed >= this.playLeap.duration) {
        this.playLeap = null;
      }
    }
    if (this.stepOver) {
      this.stepOver.elapsed += dt;
      if (this.stepOver.elapsed >= this.stepOver.duration) {
        this.stepOver = null;
      }
    }
    if (this.passOverCooldown > 0) {
      this.passOverCooldown = Math.max(0, this.passOverCooldown - dt);
    }

    // Outdoor excursion or 3D Set Scene stunt (Raja wall-run / Super Milo 2m flight):
    // movement is driven directly by the director so indoor wall/ground clamps don't pull them back!
    if (this.isOutdoors || this.inFreeformMotion) {
      return;
    }

    // Smooth parabolic cat leap up onto or down from elevated surfaces (Kitchen Counter, Coffee Table, Monitor Desk!)
    if (this.jumpArc) {
      this.jumpArc.progress = Math.min(1, this.jumpArc.progress + dt / this.jumpArc.duration);
      const t = this.jumpArc.progress;
      this.position = {
        x: this.jumpArc.from.x + (this.jumpArc.to.x - this.jumpArc.from.x) * t,
        y:
          this.jumpArc.from.y +
          (this.jumpArc.to.y - this.jumpArc.from.y) * t +
          Math.sin(t * Math.PI) * this.jumpArc.peakAdd,
        z: this.jumpArc.from.z + (this.jumpArc.to.z - this.jumpArc.from.z) * t,
      };
      this.yaw = dampAngle(this.yaw, this.jumpArc.targetYaw, 14, dt);
      this.speed = 0.8;
      if (t >= 1) {
        this.position = { ...this.jumpArc.to };
        this.jumpArc = null;
        this.speed = 0;
      }
      return;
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
        // Smart stair-exit flow: if this agent is ALREADY actively walking AWAY from the top/bottom stair
        // (e.g., stepping straight East out of the landing into Bedroom 1!), let them finish clearing cleanly
        // instead of yanking them backwards into the hallway or freezing them in the doorway!
        const clearingStairExit = !wp.isStairStep && wpDistToExit > distToExit + 0.16;

        if (stairComingToOurFloor && distToExit < 0.78 && !clearingStairExit) {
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
        if (stairComingToOurFloor && distToExit < 0.85 && clearingStairExit) {
          this.relaxSeparationTimer = Math.max(this.relaxSeparationTimer, 0.45);
        }

        // Hysteresis guard: ONLY pause if we are heading BACK INTO an active stair exit from outside —
        // never freeze someone who is already walking out of the landing into Bedroom 1!
        const crossingActiveExit =
          stairComingToOurFloor &&
          !clearingStairExit &&
          distToExit < 1.18 &&
          wpDistToExit < 0.88 &&
          wpDistToExit <= distToExit + 0.1;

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

      // Safe Flat-Floor Pass-Over (strictly away from open staircase edges!):
      // - Cats agilely hop right over another cat or Milo blocking a tight hallway/doorway!
      // - Kandy smoothly steps over a cat or Milo with a raised-knee stride!
      // - Milo relaxes separation & gives a tiny terrier hop past another pet!
      if (
        !wp.isStairStep &&
        !this.onStairs &&
        !this.isEnteringStairsNext() &&
        this.passOverCooldown <= 0 &&
        this.isSafeFlatFloorForPassOver(this.floor, this.position)
      ) {
        const gdx = wp.pos.x - this.position.x;
        const gdz = wp.pos.z - this.position.z;
        const glen = Math.hypot(gdx, gdz);
        if (glen > 0.14) {
          const dirX = gdx / glen;
          const dirZ = gdz / glen;
          for (const peer of peers) {
            if (peer.id === this.id || peer.floor !== this.floor || peer.onStairs || peer.isOutdoors) {
              continue;
            }
            if (Math.abs(peer.position.y - this.position.y) > 0.25) continue;
            if (!this.isSafeFlatFloorForPassOver(peer.floor, peer.position)) continue;
            const px = peer.position.x - this.position.x;
            const pz = peer.position.z - this.position.z;
            const pd = Math.hypot(px, pz);
            const triggerDist = this.radius + peer.radius + 0.24;
            if (pd > 0.01 && pd < triggerDist) {
              const aheadDot = (px * dirX + pz * dirZ) / pd;
              if (aheadDot > 0.42) {
                if (this.species === 'cat' && (peer.species === 'cat' || peer.species === 'dog')) {
                  this.triggerPlayLeap(0.36, 0.42);
                  this.relaxSeparationTimer = Math.max(this.relaxSeparationTimer, 0.72);
                  this.passOverCooldown = 1.15;
                  break;
                }
                if (this.species === 'human' && (peer.species === 'cat' || peer.species === 'dog')) {
                  this.stepOver = { elapsed: 0, duration: 0.52 };
                  this.relaxSeparationTimer = Math.max(this.relaxSeparationTimer, 0.75);
                  this.passOverCooldown = 1.15;
                  break;
                }
                if (this.species === 'dog') {
                  if (peer.species === 'cat') {
                    this.triggerPlayLeap(0.2, 0.34);
                  }
                  this.relaxSeparationTimer = Math.max(this.relaxSeparationTimer, 0.72);
                  this.passOverCooldown = 1.15;
                  break;
                }
              }
            }
          }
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
        if (
          !this.inScriptOverride &&
          (this.id === 'raja' || this.id === 'milo') &&
          this.speedMultiplier > 1.2 &&
          this.speed > 1.45
        ) {
          this.soloZoomieHopTimer -= dt;
          if (this.soloZoomieHopTimer <= 0) {
            this.triggerPlayLeap(this.id === 'raja' ? 0.3 : 0.25, 0.38);
            this.soloZoomieHopTimer = 1.35 + Math.random() * 1.1;
          }
        }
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

    // Scripted stationary Kandy/Milo/Cat routine poses (toilet, kettle fill, coffee sip, spray, teddy hump, TP bat, laser crouch):
    // preserve exact alignment & facing without idle peer nudges or open-sightline rotation!
    if (
      this.inScriptOverride &&
      (this.kandyAction !== 'none' || this.miloAction !== 'none' || this.catAction !== 'none')
    ) {
      this.speed = 0;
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
    if (autonomyEnabled && !this.inScriptOverride && getSimConfig().global.freeRoamingEnabled) {
      this.autonomyTimer -= dt;
      if (this.autonomyTimer <= 0) {
        this.pickAutonomousGoal(grid, registry, peers, timeOfDay);
      }
    }
  }

  private nextIdlePauseDuration(): number {
    if (this.energyLevel === 'high') {
      return 2.2 + Math.random() * 2.4; // Lively pets still take natural breathers between roams
    }
    if (this.energyLevel === 'chill') {
      return 6.5 + Math.random() * 5.0; // Queen Rani & Billie take calm regal pauses
    }
    return 4.5 + Math.random() * 4.0;
  }

  private nextActivityDuration(isNap = false): number {
    let base: number;
    if (this.energyLevel === 'high') {
      base = 5.2 + Math.random() * 3.8;
    } else if (this.energyLevel === 'chill') {
      base = 11.0 + Math.random() * 7.5;
    } else {
      base = 8.5 + Math.random() * 6.0;
    }
    if (isNap) {
      if (this.species === 'cat') {
        return base * 1.85; // Longer, cosier cat snoozes!
      }
      if (this.id === 'milo') {
        return base * 2.0; // Longer Milo blanket naps!
      }
      return base * 1.5;
    }
    return base;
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

      const prevPos = { ...this.position };
      const isCatElevatedJump =
        this.species === 'cat' &&
        slot.anchorPos.y - slot.approachTile.floor * FLOOR_HEIGHT >= 0.35;

      this.activeSlot = slot;
      this.desiredIdleYaw = null;
      this.floor = slot.approachTile.floor;
      this.state = this.postureToState(slot.posture);
      this.statusLabel = slot.label;
      const isNapSlot = slot.posture === 'nap';
      const isNightBedSlot =
        slot.defId === 'raja_cat_bed' ||
        slot.defId === 'billie_cat_bed' ||
        slot.defId === 'double_bed' ||
        slot.defId === 'milo_blanket';
      const baseDur = this.nextActivityDuration(isNapSlot);
      this.activityTimer = isNightBedSlot ? baseDur * 1.35 : baseDur;

      if (isCatElevatedJump) {
        const riseH = Math.abs(slot.anchorPos.y - prevPos.y);
        this.jumpArc = {
          from: prevPos,
          to: { ...slot.anchorPos },
          progress: 0,
          duration: riseH > 1.05 ? 0.5 : 0.36,
          peakAdd: riseH > 1.05 ? 0.34 : 0.24,
          targetYaw: slot.facingYaw,
        };
      } else {
        this.position = { ...slot.anchorPos };
      }
    } else if (this.inScriptOverride && this.kandyAction === 'phone_doom_scroll') {
      this.state = 'standing_use';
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
    peers: readonly CharacterAgent[],
    timeOfDay: TimeOfDay = 'afternoon'
  ): void {
    // High-energy pets (Milo & Raja) roam & zoomie more often; chill pets lounge more!
    // When the other floor has no furniture yet (e.g., empty upstairs), reserve ~32% for cross-floor roaming!
    const allSlots: ResolvedInteractionSlot[] = [];
    for (const obj of registry.getAll()) {
      for (const slot of registry.resolveSlots(obj, this.species)) {
        // Canon rule: Milo ONLY snoozes under his plaid blanket (never naps elsewhere)!
        if (this.id === 'milo' && slot.posture === 'nap' && slot.defId !== 'milo_blanket') {
          continue;
        }
        // Cats don't steal another cat's named bed if their own bed is free; Rani uses Kandy's plum double bed at night!
        if (this.id === 'raja' && slot.defId === 'billie_cat_bed') continue;
        if (this.id === 'billie' && slot.defId === 'raja_cat_bed') continue;
        // Only Raja & Billie bat the Baker's Rack VR headset & game controllers (Queen Rani stays dignified!)
        if (this.id === 'rani' && slot.slotId === 'cat_bat_bakers_rack') continue;
        // Don't randomly trigger scripted director routines via plain slot autonomy (handled by HouseholdActivityDirector!)
        if (
          slot.slotId === 'pickup_blanket' ||
          slot.slotId === 'cat_pickup_blanket' ||
          slot.slotId === 'pickup_milo_ball' ||
          slot.slotId === 'cat_pickup_milo_ball' ||
          slot.slotId === 'pickup_milo_teddy' ||
          slot.slotId === 'cat_pickup_milo_teddy' ||
          slot.slotId === 'play_milo_tug_rope' ||
          slot.slotId === 'play_feather_wand' ||
          slot.slotId === 'grab_smoke' ||
          slot.slotId === 'use_loo' ||
          slot.slotId === 'prep_brew' ||
          slot.slotId === 'play_arcade_p1' ||
          slot.slotId === 'play_arcade_p2' ||
          slot.slotId === 'read_comic' ||
          slot.slotId === 'read_it_manual' ||
          slot.slotId === 'read_sport_book' ||
          slot.slotId === 'do_pilates' ||
          slot.slotId === 'lift_weights'
        ) {
          continue;
        }
        if (!getSlotOccupant(slot, peers, this.id, true)) {
          allSlots.push(slot);
        }
      }
    }

    // Nighttime long-sleep routing:
    // - Kandy & Rani head to Kandy's plum double bed (`double_bed` — separate human & cat slots!)
    // - Raja & Billie head to their Bedroom 1 cat beds (`raja_cat_bed` / `billie_cat_bed`)
    // - Milo sleeps under `milo_blanket` (carried upstairs to Bedroom 1 by HouseholdActivityDirector!)
    if (timeOfDay === 'night' && allSlots.length > 0) {
      const preferredNightDefId =
        this.id === 'kandy'
          ? 'double_bed'
          : this.id === 'rani'
            ? 'double_bed'
            : this.id === 'raja'
              ? 'raja_cat_bed'
              : this.id === 'billie'
                ? 'billie_cat_bed'
                : this.id === 'milo'
                  ? 'milo_blanket'
                  : null;
      if (preferredNightDefId && Math.random() < 0.78) {
        const nightSlots = allSlots.filter(
          (s) => s.defId === preferredNightDefId && s.posture === 'nap'
        );
        if (nightSlots.length > 0) {
          // Gentle bedtime stair stagger: if we're downstairs & someone is already climbing up,
          // pause briefly (~0.7..1.4s) so the household forms a smooth single-file bedtime parade!
          const targetUpstairs = nightSlots[0].approachTile.floor === 1;
          const peerClimbingUp =
            this.floor === 0 &&
            targetUpstairs &&
            peers.some((p) => p.id !== this.id && (p.state === 'climbing_up' || p.isEnteringStairsNext()));
          if (peerClimbingUp) {
            this.autonomyTimer = 0.7 + Math.random() * 0.7;
            this.statusLabel = 'Waiting a moment for the stairs';
            return;
          }
          if (this.goToSlot(grid, nightSlots[0], peers)) {
            this.statusLabel =
              this.id === 'kandy'
                ? 'Heading upstairs to bed 😴'
                : this.id === 'rani'
                  ? 'Heading to the plum double bed 👑'
                  : this.id === 'milo'
                    ? 'Tucking under blanket for night 🎀'
                    : 'Heading to cat bed for night sleep';
            return;
          }
        }
      }
    }

    const otherFloorSlots = allSlots.filter(
      (s) => s.approachTile.floor !== this.floor
    );
    const exploreEmptyOtherFloor =
      otherFloorSlots.length === 0 &&
      Math.random() < (this.id === 'milo' ? 0.14 : 0.32);

    const useObjectChance =
      this.energyLevel === 'high' ? 0.62 : this.energyLevel === 'chill' ? 0.78 : 0.68;
    const useObject = !exploreEmptyOtherFloor && Math.random() < useObjectChance;
    if (useObject && allSlots.length > 0) {
      // Cozy daytime Milo blanket snooze preference!
      if (this.id === 'milo' && Math.random() < 0.44) {
        const blanketNap = allSlots.filter(
          (s) => s.defId === 'milo_blanket' && s.posture === 'nap'
        );
        if (blanketNap.length > 0) {
          if (this.goToSlot(grid, blanketNap[0], peers)) {
            this.statusLabel = 'Curling up for a cosy blanket nap 🎀';
            return;
          }
        }
      }

      // Cozy daytime cat snooze preference (cats nap more often & longer instead of pacing non-stop!)
      if (
        this.species === 'cat' &&
        Math.random() < (this.energyLevel === 'chill' ? 0.48 : 0.36)
      ) {
        const napSlots = allSlots.filter((s) => s.posture === 'nap');
        if (napSlots.length > 0) {
          const pickedNap = napSlots[Math.floor(Math.random() * napSlots.length)];
          if (this.goToSlot(grid, pickedNap, peers)) return;
        }
      }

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

      // Cats love occasionally hopping up onto the Kitchen Counter, Coffee Table, or Monitor Desk!
      if (this.species === 'cat' && Math.random() < (this.id === 'raja' ? 0.28 : 0.16)) {
        const jumpSlots = allSlots.filter(
          (s) =>
            s.slotId === 'cat_jump_coffee_table' ||
            s.slotId === 'cat_jump_kitchen_counter' ||
            s.slotId === 'cat_jump_pc_desk'
        );
        if (jumpSlots.length > 0) {
          const pick = jumpSlots[Math.floor(Math.random() * jumpSlots.length)];
          if (this.goToSlot(grid, pick, peers)) return;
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
      const ok = this.walkToTile(
        grid,
        tile,
        this.id === 'milo'
          ? 'Turbo zoomies! 🎀💨'
          : this.id === 'raja'
            ? 'Zoomies patrol! ⚡👼'
            : this.species === 'cat'
              ? 'Prowling regally'
              : 'Strolling around',
        peers
      );
      if (ok && (this.id === 'raja' || this.id === 'milo')) {
        this.speedMultiplier = 1.48;
        this.soloZoomieHopTimer = 0.45 + Math.random() * 0.55;
      }
    } else {
      this.autonomyTimer = 2.0;
    }
  }
}
