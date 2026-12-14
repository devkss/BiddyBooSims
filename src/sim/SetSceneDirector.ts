import type { SoundEffectId } from '../audio/SoundEngine';
import {
  FLOOR_HEIGHT,
  tileToWorld,
  worldToTile,
  type TileCoord,
  type Vec3,
} from '../config/houseLayout';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
} from '../config/simConfig';
import type { StageCameraShot } from '../render/CameraRig';
import type { CostumeKind, MjolnirMode, ScenePose } from '../render/CharacterRig';
import type { FloorViewMode } from '../render/DollhouseScene';
import type { TimeOfDay } from '../dialogue/types';
import { AgentLeaseManager, LOCK_PRIORITY } from './AgentLeaseManager';
import type { CharacterAgent } from './CharacterAgent';
import type { NavGrid } from './NavGrid';
import type { PetBubbleCallback } from './PetBehaviorDirector';
import type { PlacedObject, WorldRegistry } from './WorldRegistry';

export type SceneParticipantId = 'kandy' | 'rani' | 'raja' | 'billie' | 'milo';
export type SceneGuestId = SceneParticipantId | 'ginger';

export type SceneActorTarget = SceneGuestId | 'lead' | 'audience' | 'all';

export type SetScenePhase = 'idle' | 'gathering' | 'performing';
export type SceneMotionKind =
  | 'raja_wall_figure8'
  | 'raja_wall_figure8_reverse'
  | 'milo_flight_2m'
  | 'kandy_thor_leap'
  | 'milo_hover_aim'
  | 'ginger_intrude'
  | 'ginger_captured_spin'
  | 'ginger_eject';
export type SceneVfxKind =
  | 'thor_lightning'
  | 'olympus_gold'
  | 'raja_speed'
  | 'raja_flames_1'
  | 'raja_flames_2'
  | 'raja_flames_3'
  | 'billie_shield'
  | 'billie_red_alert'
  | 'billie_capture'
  | 'milo_flight'
  | 'milo_laser'
  | 'ginger_visible';

export interface StageMarkSpec {
  actorId: SceneParticipantId;
  idealTile: TileCoord;
  /** Optional custom status while marching to stage mark */
  gatherStatus?: string;
  /** Optional custom status once settled at mark waiting for scene start */
  readyStatus?: string;
  /** Optional pool of on-topic lines this character may say while gathering */
  anticipationLines?: readonly string[];
  anticipationSfx?: SoundEffectId;
}

export interface BystanderReactionSpec {
  actorId: SceneParticipantId;
  lines: readonly string[];
  sfx?: SoundEffectId;
}

export type SceneBeat =
  | { type: 'camera_shot'; shot: StageCameraShot }
  | {
      type: 'move_actor';
      actor: SceneParticipantId | 'lead';
      target: 'center' | 'trigger_prop' | TileCoord;
      statusLabel: string;
      timeoutSec?: number;
    }
  | {
      type: 'move_to_actor';
      actor: SceneParticipantId | 'lead';
      targetActor: SceneParticipantId;
      statusLabel: string;
      standoffMeters?: number;
      timeoutSec?: number;
    }
  | {
      type: 'face';
      actor: SceneActorTarget;
      target: 'camera' | 'trigger_prop' | 'lead' | 'center' | SceneGuestId | Vec3;
    }
  | { type: 'set_pose'; actor: SceneActorTarget; pose: ScenePose }
  | { type: 'set_costume'; actor: SceneActorTarget; costume: CostumeKind }
  | { type: 'set_scale'; actor: SceneParticipantId | 'lead'; scale: number }
  | { type: 'set_mjolnir'; actor: SceneParticipantId | 'lead'; mode: MjolnirMode }
  | { type: 'set_cabinet_mjolnir'; visible: boolean }
  | { type: 'set_awe'; actor: SceneActorTarget; active: boolean }
  | { type: 'set_startled'; actor: SceneActorTarget; active: boolean }
  | { type: 'set_security'; actor: SceneActorTarget; active: boolean }
  | { type: 'set_status'; actor: SceneActorTarget; label: string }
  | { type: 'set_vfx'; vfx: SceneVfxKind; active: boolean }
  | {
      type: 'trigger_burst';
      burst: 'thor_slam' | 'paw_kiss_heart';
      actor?: SceneGuestId | 'lead';
    }
  | { type: 'knock_scene_props'; surfaceDefIds: readonly string[] }
  | { type: 'restore_scene_props'; surfaceDefIds?: readonly string[] }
  | {
      type: 'start_motion';
      actor: SceneGuestId | 'lead';
      kind: SceneMotionKind;
      aimTargetActor?: SceneParticipantId;
    }
  | {
      type: 'land_motion';
      actor: SceneGuestId | 'lead';
      durationSec?: number;
      statusLabel?: string;
    }
  | { type: 'play_sfx'; sfx: SoundEffectId }
  | {
      type: 'say_pool';
      actor: SceneGuestId | 'lead';
      lines: readonly string[];
      durationSec?: number;
      sfx?: SoundEffectId;
      accentOverride?: string;
      faceTarget?: 'camera' | 'lead' | 'center' | SceneGuestId;
    }
  | { type: 'wait'; durationSec: number };

export interface SetSceneDef {
  id: string;
  title: string;
  menuLabel: string;
  icon: string;
  leadId: SceneParticipantId;
  /** Optional furniture defId that triggers this scene (e.g. 'mjolnir_filing_cabinet') */
  triggerObjectDefId?: string;
  /** Fallback start tile for lead if no triggerObjectDefId is set */
  leadStartTile?: TileCoord;
  /** Center stage tile for hero performance (e.g. Living Room center { floor: 0, x: 17, z: 5 }) */
  centerStageTile: TileCoord;
  /** Audience/co-star stage marks arranged cleanly out of the lead's lane */
  castMarks: readonly StageMarkSpec[];
  /** Optional lead gather/wait labels & anticipation chatter */
  leadGatherStatus?: string;
  leadWaitStatus?: string;
  leadAnticipationLines?: readonly string[];
  leadAnticipationSfx?: SoundEffectId;
  /** Subtitle shown in top Scene Banner during Gather & Performance */
  gatherSubtitle?: string;
  performingSubtitle?: string;
  /**
   * Optional curated stage camera shot (ONLY for showstopper scenes like Hammer scenes & big Guest moments!).
   * Leave undefined for small or casual scenes so the player's camera stays completely free.
   */
  cameraShot?: StageCameraShot;
  /** Optional temporary floor view switch during performance (restored cleanly on scene end) */
  forceFloorMode?: FloorViewMode;
  /** If true, audience members smoothly keep their gaze locked on the lead throughout the performance */
  audienceTracksLead?: boolean;
  /** Maximum gather duration before gracefully settling any blocked walker (default 20s) */
  maxGatherSec?: number;
  /** Ordered choreography beats executed once ALL cast members are in position */
  beats: readonly SceneBeat[];
  /** Optional closing status labels set on actors once released back to normal life */
  postSceneStatus?: Partial<Record<SceneParticipantId, string>>;
  /** Eligible for rare autonomous household triggers during daytime */
  autoEligible?: boolean;
  /**
   * Optional bystander comments for future subset-cast vignettes (e.g. Kandy + Guest):
   * non-participants stay free and may chime in if they happen to be in the same room!
   */
  bystanderReactions?: readonly BystanderReactionSpec[];
}

export interface SetSceneCallbacks {
  showBubble: PetBubbleCallback;
  playSound?: (id: SoundEffectId) => void;
  /** Cleanly finishes/cancels conflicting household & pet routines for participating characters */
  prepareHouseholdForScene?: (participants: readonly SceneParticipantId[]) => void;
  /** Optional curated stage camera glide (ONLY invoked when scene.cameraShot is defined!) */
  startStageShot?: (shot: StageCameraShot) => void;
  /** Restores camera cleanly when a stage shot ends */
  endStageShot?: () => void;
  /** Immediately releases camera lock (Esc / Free Camera button) while scene continues */
  releaseCameraLock?: () => void;
  /** Optional temporary floor switch (e.g. 'downstairs') while performing */
  setFloorModeForScene?: (mode: FloorViewMode) => void;
  /** Restores player's previous floor view after scene ends */
  restoreFloorMode?: () => void;
  /** Updates top HUD Set Scene banner */
  setSceneBanner?: (
    active: boolean,
    title: string,
    subtitle: string,
    cameraLocked: boolean
  ) => void;
  /** Shows/hides the display Mjölnir prop on the filing cabinet */
  setCabinetMjolnirVisible?: (visible: boolean) => void;
  /** Knocks intact tabletop props on the specified surfaces (e.g. Raja's speedster slipstream!) */
  knockSceneProps?: (surfaceDefIds: readonly string[]) => void;
  /** Restores scene-knocked tabletop props cleanly back onto their surfaces (all or specific surfaces in reverse order!) */
  restoreSceneProps?: (surfaceDefIds?: readonly string[]) => void;
  /** Fires one-shot expanding impact shockwave ring when Thor Kandy lands on one knee */
  triggerThorSlamShockwave?: (pos: Vec3) => void;
  /** Fires floating pink-gold hearts burst when a subject kisses Goddess Rani's extended paw */
  triggerPawKissHeart?: (pos: Vec3) => void;
  /** Invoked whenever a Set Scene finishes or is cancelled (e.g. to stagger post-scene cooldowns) */
  onSceneEnded?: (cancelled: boolean) => void;
}

export type SceneAgentMap = Record<SceneParticipantId, CharacterAgent> & {
  ginger?: CharacterAgent;
};

interface GatherTrack {
  actorId: SceneParticipantId;
  isLead: boolean;
  targetTile: TileCoord;
  targetWorld: Vec3;
  faceTarget: Vec3;
  gatherStatus: string;
  readyStatus: string;
  dispatched: boolean;
  ready: boolean;
  retryTimer: number;
}

interface ActiveMoveBeat {
  actorId: SceneParticipantId;
  targetWorld: Vec3;
  targetFloor: 0 | 1;
  timeout: number;
  retryTimer: number;
  targetTile: TileCoord;
  statusLabel: string;
}

interface ActiveStuntMotion {
  actorId: SceneGuestId;
  kind: SceneMotionKind;
  elapsed: number;
  startPos: Vec3;
  aimTargetActor?: SceneParticipantId;
  landing: boolean;
  landElapsed: number;
  landDuration: number;
  landStartPos: Vec3;
  landStartPitch: number;
  landStartRoll: number;
}

interface StuntWaypoint {
  x: number;
  y: number;
  z: number;
  roll: number;
}

/**
 * Raja's 12-waypoint 3D Figure-of-8 Speedster Circuit across the Living Room!
 * Blasts across center -> Coffee Table -> Armchair -> sideways up the West Wall ->
 * North Wall -> center crossover -> NE Wall -> sideways along East Wall -> PC Monitor Desk ->
 * Navy 3-Seater Sofa -> back through center!
 */
const RAJA_FIGURE8_WAYPOINTS: readonly StuntWaypoint[] = [
  { x: 8.75, y: 0.02, z: 2.75, roll: 0.0 },    // Center crossover (heading SW cleanly!)
  { x: 8.15, y: 0.48, z: 4.92, roll: 0.14 },   // Rustic Iron Coffee Table top!
  { x: 7.45, y: 0.52, z: 6.18, roll: 0.16 },   // Navy 3-Seater Leather Sofa left!
  { x: 5.95, y: 0.5, z: 4.95, roll: -0.32 },   // Navy Leather Armchair!
  { x: 5.18, y: 1.48, z: 3.45, roll: -1.42 },  // Sideways wall-run on WEST WALL!
  { x: 5.2, y: 1.56, z: 1.25, roll: -1.42 },   // West Wall Kraven Pictures & 3 Trading Card Displays!
  { x: 5.85, y: 1.62, z: 0.28, roll: -1.32 },  // North Stair Corner Trading Card Displays!
  { x: 8.75, y: 0.04, z: 2.75, roll: 0.0 },    // Center crossover (heading SE cleanly!)
  { x: 9.65, y: 0.52, z: 6.18, roll: 0.22 },   // Navy 3-Seater Leather Sofa right!
  { x: 11.42, y: 0.78, z: 4.15, roll: 0.24 },  // PC Pedestal Monitor Desk top!
  { x: 12.22, y: 1.52, z: 2.25, roll: 1.42 },  // Sideways wall-run on EAST WALL!
  { x: 10.95, y: 1.72, z: 0.28, roll: 1.32 },  // NE Pet Portrait Gallery Pictures!
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleRawClosedFigure8(phase01: number): StuntWaypoint {
  const pts = RAJA_FIGURE8_WAYPOINTS;
  const n = pts.length;
  const u = (((phase01 % 1) + 1) % 1) * n;
  const i1 = Math.floor(u) % n;
  const t = u - Math.floor(u);
  const p0 = pts[(i1 - 1 + n) % n];
  const p1 = pts[i1];
  const p2 = pts[(i1 + 1) % n];
  const p3 = pts[(i1 + 2) % n];
  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
    y: Math.max(0.02, catmullRom(p0.y, p1.y, p2.y, p3.y, t)),
    z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
    roll: catmullRom(p0.roll, p1.roll, p2.roll, p3.roll, t),
  };
}

// Arc-length reparameterized lookup table so Raja maintains constant blistering speed
// around EVERY bend with zero hairpins, corner slowdowns, or first-lap pauses!
const RAJA_ARC_SAMPLES = 256;
const RAJA_ARC_CUMULATIVE: number[] = (() => {
  const cum: number[] = [0];
  let prev = sampleRawClosedFigure8(0);
  for (let i = 1; i <= RAJA_ARC_SAMPLES; i++) {
    const cur = sampleRawClosedFigure8(i / RAJA_ARC_SAMPLES);
    const seg = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    cum.push(cum[i - 1] + seg);
    prev = cur;
  }
  const total = cum[RAJA_ARC_SAMPLES] || 1;
  for (let i = 0; i <= RAJA_ARC_SAMPLES; i++) {
    cum[i] /= total;
  }
  return cum;
})();

function sampleClosedFigure8(arcPhase01: number): StuntWaypoint {
  const target = (((arcPhase01 % 1) + 1) % 1);
  let lo = 0;
  let hi = RAJA_ARC_SAMPLES;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (RAJA_ARC_CUMULATIVE[mid] <= target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const span = Math.max(1e-6, RAJA_ARC_CUMULATIVE[hi] - RAJA_ARC_CUMULATIVE[lo]);
  const frac = (target - RAJA_ARC_CUMULATIVE[lo]) / span;
  const rawPhase = (lo + frac) / RAJA_ARC_SAMPLES;
  return sampleRawClosedFigure8(rawPhase);
}

const SPEAKER_META: Record<SceneGuestId, { label: string; color: string }> = {
  kandy: { label: '👓 Kandy', color: '#d97706' },
  rani: { label: '👑 Queen Rani', color: '#9d174d' },
  raja: { label: '👼 Raja', color: '#ca8a04' },
  billie: { label: '👼 Billie', color: '#334155' },
  milo: { label: '🎀 Milo', color: '#0d9488' },
  ginger: { label: '🐱 Ginger Intruder', color: '#ea580c' },
};

/**
 * Data-driven Set Scene & Upgraded Gather Director (Phase 2 • V2.0).
 *
 * Orchestrates reusable repeatable set scenes (Thor Hammer, Goddess Rani, and future
 * pet Hammer scenes & Guest vignettes):
 * 1. `gathering` — Cleanly tidies ongoing activities, resolves non-overlapping Living Room
 *    stage marks, sends cast to their marks, and holds the Lead at the trigger prop until
 *    EVERY participant is cleanly in position (no random off-topic chatter!).
 * 2. `performing` — Executes ordered choreography beats (costumes, 2× growth, bipedal/bow
 *    poses, thunder/Olympus VFX, optional stage camera glide, randomized personality pools).
 * 3. `cleanup` — Restores camera, floor mode, costumes, scale, poses, props, and releases
 *    everyone smoothly back into normal autonomous household life!
 */
export class SetSceneDirector {
  private readonly leases: AgentLeaseManager;
  private scenes = new Map<string, SetSceneDef>();
  private sceneOrder: string[] = [];

  constructor(leases: AgentLeaseManager = new AgentLeaseManager()) {
    this.leases = leases;
  }

  private phase: SetScenePhase = 'idle';
  private activeDef: SetSceneDef | null = null;
  private triggerObjectId: string | null = null;
  private triggerPropWorld: Vec3 = { x: 11.25, y: 0, z: 0.25 };
  private triggerApproachTile: TileCoord = { floor: 0, x: 22, z: 1 };
  private centerStageTile: TileCoord = { floor: 0, x: 17, z: 5 };
  private centerStageWorld: Vec3 = tileToWorld(17, 5, 0);

  private participants: SceneParticipantId[] = [];
  private audienceIds: SceneParticipantId[] = [];
  private gatherTracks: GatherTrack[] = [];
  private gatherTimer = 0;
  private gatherAnticipationTimer = 0;
  private gatherAnticipationFired = false;

  private beatIndex = 0;
  private waitTimer = 0;
  private activeMove: ActiveMoveBeat | null = null;
  private activeMotion: ActiveStuntMotion | null = null;
  private stageShotStarted = false;
  private floorModeSwitched = false;
  private cameraLocked = false;

  private thorLightningActive = false;
  private olympusVFXActive = false;
  private rajaSpeedVFXActive = false;
  private rajaFlamesLevel: 0 | 1 | 2 | 3 = 0;
  private rajaFigure8Phase = 0;
  private billieShieldVFXActive = false;
  private billieRedAlertActive = false;
  private billieCaptureActive = false;
  private miloFlightVFXActive = false;
  private miloLaserVFXActive = false;
  private gingerSceneVisible = false;
  private propsKnockedByScene = false;

  private lastPickedPoolIndex = new Map<string, number>();
  private firedBystanders = new Set<SceneParticipantId>();
  private bystanderCheckTimer = 1.5;

  private autoCooldown = 95;
  private lastAutoSceneIndex = -1;

  registerScene(def: SetSceneDef): void {
    if (!this.scenes.has(def.id)) {
      this.sceneOrder.push(def.id);
    }
    this.scenes.set(def.id, def);
  }

  getScene(sceneId: string): SetSceneDef | undefined {
    return this.scenes.get(sceneId);
  }

  getScenesForObject(defId: string): SetSceneDef[] {
    return this.sceneOrder
      .map((id) => this.scenes.get(id)!)
      .filter((def) => def.triggerObjectDefId === defId);
  }

  get isSceneActive(): boolean {
    return this.phase !== 'idle';
  }

  get currentPhase(): SetScenePhase {
    return this.phase;
  }

  get activeSceneId(): string | null {
    return this.activeDef?.id ?? null;
  }

  get activeSceneTitle(): string {
    return this.activeDef?.title ?? '';
  }

  get activeTriggerObjectId(): string | null {
    return this.triggerObjectId;
  }

  get isFullCastScene(): boolean {
    return this.isSceneActive && this.participants.length >= 5;
  }

  get isCameraLocked(): boolean {
    return this.cameraLocked;
  }

  get isThorLightningActive(): boolean {
    return this.thorLightningActive;
  }

  get isOlympusVFXActive(): boolean {
    return this.olympusVFXActive;
  }

  get isRajaSpeedVFXActive(): boolean {
    return this.rajaSpeedVFXActive;
  }

  get rajaFlamesStage(): 0 | 1 | 2 | 3 {
    return this.rajaFlamesLevel;
  }

  get isRajaReversingMotion(): boolean {
    return (
      this.activeMotion !== null &&
      !this.activeMotion.landing &&
      this.activeMotion.kind === 'raja_wall_figure8_reverse'
    );
  }

  get isBillieShieldVFXActive(): boolean {
    return this.billieShieldVFXActive;
  }

  get isBillieRedAlertActive(): boolean {
    return this.billieRedAlertActive;
  }

  get isBillieCaptureActive(): boolean {
    return this.billieCaptureActive;
  }

  get isMiloFlightVFXActive(): boolean {
    return this.miloFlightVFXActive;
  }

  get isMiloLaserVFXActive(): boolean {
    return this.miloLaserVFXActive;
  }

  get isGingerSceneVisible(): boolean {
    return this.gingerSceneVisible;
  }

  getAutoCooldown(): number {
    return this.autoCooldown;
  }

  zeroAutoCooldown(): void {
    this.autoCooldown = 0;
  }

  getActiveSceneTitle(): string | null {
    return this.activeDef ? `${this.activeDef.icon} ${this.activeDef.title} (${this.phase})` : null;
  }

  getParticipants(): readonly SceneParticipantId[] {
    return this.participants;
  }

  isParticipant(actorId: string): boolean {
    return this.participants.includes(actorId as SceneParticipantId);
  }

  getOlympusCenter(): Vec3 {
    return { ...this.centerStageWorld };
  }

  getCenterStageWorld(): Vec3 {
    return { ...this.centerStageWorld };
  }

  getOlympusThrowerPositions(agents: SceneAgentMap): Vec3[] {
    return this.audienceIds.map((id) => ({ ...agents[id].position }));
  }

  /**
   * Unlocks the stage camera immediately (e.g. Esc or Free Camera button)
   * while letting the Set Scene keep playing uninterrupted!
   */
  releaseCamera(callbacks: SetSceneCallbacks): void {
    if (!this.isSceneActive || !this.cameraLocked) return;
    this.cameraLocked = false;
    callbacks.releaseCameraLock?.();
    if (this.activeDef) {
      callbacks.setSceneBanner?.(
        true,
        `${this.activeDef.icon} ${this.activeDef.title}`,
        `${this.activeDef.performingSubtitle ?? 'Scene in progress'} • Free camera active`,
        false
      );
    }
  }

  /**
   * Starts a registered Set Scene:
   * - Cleanly tidies current household activities for participants
   * - Resolves unique non-overlapping Living Room stage marks
   * - Walks everyone to their marks while the lead walks to (and waits at!) the trigger prop
   */
  triggerScene(
    sceneId: string,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    callbacks: SetSceneCallbacks,
    triggerObjectInstanceId?: string
  ): boolean {
    if (this.phase !== 'idle') return false;
    const def = this.scenes.get(sceneId);
    if (!def) return false;

    // 1. Validate trigger furniture if required
    let triggerObj: PlacedObject | undefined;
    if (def.triggerObjectDefId) {
      triggerObj =
        (triggerObjectInstanceId ? registry.get(triggerObjectInstanceId) : undefined) ??
        registry.getAll().find((o) => o.def.defId === def.triggerObjectDefId);
      if (!triggerObj) return false;
    }

    // 2. Build participant list (lead + audience)
    const audienceIds: SceneParticipantId[] = [];
    for (const m of def.castMarks) {
      if (m.actorId !== def.leadId && !audienceIds.includes(m.actorId)) {
        audienceIds.push(m.actorId);
      }
    }
    const participants: SceneParticipantId[] = [def.leadId, ...audienceIds];

    // 3. Cleanly finish/cancel conflicting routines (smoke, Milo guard, outdoor doors, play chase!)
    if (getSimConfig().interruptions.setScenesPreemptRoutines) {
      callbacks.prepareHouseholdForScene?.(participants);
    }
    recordSimTrace('scene', `Set Scene triggered: ${def.icon} ${def.title}`);

    // 4. Resolve Center Stage & Trigger Prop world coordinates and approach tiles
    const reserved: TileCoord[] = [];
    const leadAgent = agents[def.leadId];

    const centerTile =
      this.findUniqueWalkableTile(grid, def.centerStageTile, reserved, 4) ?? def.centerStageTile;
    this.centerStageTile = centerTile;
    this.centerStageWorld = tileToWorld(centerTile.x, centerTile.z, centerTile.floor);

    let leadTargetTile: TileCoord;
    if (triggerObj) {
      this.triggerObjectId = triggerObj.instanceId;
      this.triggerPropWorld = registry.getWorldCenter(triggerObj);
      const matchingSlot =
        registry.resolveSlots(triggerObj, leadAgent.species)[0] ??
        registry.resolveSlots(triggerObj, 'human')[0];
      const desiredApproach = matchingSlot?.approachTile ?? {
        floor: triggerObj.floor,
        x: triggerObj.x,
        z: triggerObj.z + 1,
      };
      leadTargetTile =
        this.findUniqueWalkableTile(grid, desiredApproach, reserved, 3) ?? desiredApproach;
    } else {
      this.triggerObjectId = null;
      const fallbackLead = def.leadStartTile ?? centerTile;
      leadTargetTile = this.findUniqueWalkableTile(grid, fallbackLead, reserved, 3) ?? fallbackLead;
      this.triggerPropWorld = tileToWorld(
        leadTargetTile.x,
        leadTargetTile.z,
        leadTargetTile.floor
      );
    }
    this.triggerApproachTile = leadTargetTile;
    reserved.push(leadTargetTile);
    // Keep center stage tile reserved so audience marks never stand right in the hero's center spot!
    const markReserved: TileCoord[] = [...reserved, centerTile];

    // 5. Build Gather tracks for Lead + every Audience cast member
    const tracks: GatherTrack[] = [];
    const leadTargetWorld = tileToWorld(
      leadTargetTile.x,
      leadTargetTile.z,
      leadTargetTile.floor
    );
    tracks.push({
      actorId: def.leadId,
      isLead: true,
      targetTile: leadTargetTile,
      targetWorld: leadTargetWorld,
      faceTarget: this.triggerPropWorld,
      gatherStatus: def.leadGatherStatus ?? `Heading to stage for ${def.title}`,
      readyStatus: def.leadWaitStatus ?? 'Waiting for everyone to get in position...',
      dispatched: false,
      ready: false,
      retryTimer: 0,
    });

    for (const mark of def.castMarks) {
      if (mark.actorId === def.leadId) continue;
      const resolvedMark =
        this.findUniqueWalkableTile(grid, mark.idealTile, markReserved, 4) ?? mark.idealTile;
      markReserved.push(resolvedMark);
      tracks.push({
        actorId: mark.actorId,
        isLead: false,
        targetTile: resolvedMark,
        targetWorld: tileToWorld(resolvedMark.x, resolvedMark.z, resolvedMark.floor),
        faceTarget: this.centerStageWorld,
        gatherStatus: mark.gatherStatus ?? 'Getting into position in the Living Room!',
        readyStatus: mark.readyStatus ?? 'In position — ready for the show!',
        dispatched: false,
        ready: false,
        retryTimer: 0,
      });
    }

    // 6. Claim every participant and immediately dispatch everyone not currently on stairs
    this.activeDef = def;
    this.participants = participants;
    this.audienceIds = audienceIds;
    this.gatherTracks = tracks;
    this.gatherTimer = 0;
    this.gatherAnticipationTimer = 1.1;
    this.gatherAnticipationFired = false;
    this.beatIndex = 0;
    this.waitTimer = 0;
    this.activeMove = null;
    this.activeMotion = null;
    this.stageShotStarted = false;
    this.floorModeSwitched = false;
    this.cameraLocked = false;
    this.thorLightningActive = false;
    this.olympusVFXActive = false;
    this.rajaSpeedVFXActive = false;
    this.rajaFlamesLevel = 0;
    this.rajaFigure8Phase = 0;
    this.billieShieldVFXActive = false;
    this.billieRedAlertActive = false;
    this.billieCaptureActive = false;
    this.miloFlightVFXActive = false;
    this.miloLaserVFXActive = false;
    this.gingerSceneVisible = false;
    this.propsKnockedByScene = false;
    this.firedBystanders.clear();
    this.bystanderCheckTimer = 1.5;
    this.phase = 'gathering';

    for (const track of this.gatherTracks) {
      const agent = agents[track.actorId];
      this.leases.tryAcquire(agent, {
        ownerId: 'set_scene',
        priority: LOCK_PRIORITY.scene,
        allowPreempt: true,
      });
      this.tryDispatchGatherWalk(track, agent, grid, allAgents);
    }

    // 7. Show non-intrusive Gather banner & fire lead's opening anticipation line!
    callbacks.setSceneBanner?.(
      true,
      `${def.icon} ${def.title}`,
      def.gatherSubtitle ?? 'Everyone is finishing up and taking their places...',
      false
    );

    if (def.leadAnticipationLines && def.leadAnticipationLines.length > 0) {
      const line = this.pickFromPool(`${def.id}:lead_gather`, def.leadAnticipationLines);
      const meta = SPEAKER_META[def.leadId];
      callbacks.showBubble(def.leadId, meta.label, meta.color, line, 3.0);
      if (def.leadAnticipationSfx) {
        callbacks.playSound?.(def.leadAnticipationSfx);
      }
    }

    return true;
  }

  /**
   * Immediately cancels any running Set Scene and cleanly restores camera, floor mode,
   * VFX, display props, costumes, scales, poses, and actor autonomy.
   */
  cancelActiveScene(agents: SceneAgentMap, callbacks: SetSceneCallbacks): void {
    if (this.phase === 'idle') return;
    this.finishScene(agents, callbacks, true);
  }

  /**
   * Main per-frame update driving Gathering -> Performing -> Cleanup (plus rare autonomous triggers).
   */
  update(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    autonomyEnabled: boolean,
    timeOfDay: TimeOfDay,
    callbacks: SetSceneCallbacks
  ): void {
    // 0. Rare autonomous Set Scene trigger during daytime when all 5 characters are indoors & free!
    if (this.phase === 'idle') {
      if (autonomyEnabled && timeOfDay !== 'night' && isRoutineAutoEnabled('setScenes')) {
        this.autoCooldown -= dt;
        if (this.autoCooldown <= 0) {
          this.tryTriggerAutonomousScene(grid, registry, agents, allAgents, callbacks);
        }
      }
      return;
    }

    const def = this.activeDef;
    if (!def) {
      this.phase = 'idle';
      return;
    }

    // 1. GATHERING PHASE: Everyone tidies up and walks to their stage mark; lead waits at hammer!
    if (this.phase === 'gathering') {
      this.updateGathering(dt, grid, agents, allAgents, callbacks, def);
      return;
    }

    // 2. PERFORMING PHASE: Execute ordered choreography beats!
    if (this.phase === 'performing') {
      this.updatePerforming(dt, grid, agents, allAgents, callbacks, def);
    }
  }

  // ==================== GATHERING PHASE ====================
  private updateGathering(
    dt: number,
    grid: NavGrid,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    callbacks: SetSceneCallbacks,
    def: SetSceneDef
  ): void {
    this.gatherTimer += dt;

    // Optional single on-topic audience excitement bubble mid-gather (NO off-topic chatter!)
    if (!this.gatherAnticipationFired) {
      this.gatherAnticipationTimer -= dt;
      if (this.gatherAnticipationTimer <= 0) {
        this.gatherAnticipationFired = true;
        const marksWithLines = def.castMarks.filter(
          (m) => m.anticipationLines && m.anticipationLines.length > 0
        );
        if (marksWithLines.length > 0) {
          const chosenMark =
            marksWithLines[Math.floor(Math.random() * marksWithLines.length)];
          const line = this.pickFromPool(
            `${def.id}:gather:${chosenMark.actorId}`,
            chosenMark.anticipationLines!
          );
          const meta = SPEAKER_META[chosenMark.actorId];
          callbacks.showBubble(chosenMark.actorId, meta.label, meta.color, line, 2.8);
          if (chosenMark.anticipationSfx) {
            callbacks.playSound?.(chosenMark.anticipationSfx);
          }
        }
      }
    }

    let readyCount = 0;
    for (const track of this.gatherTracks) {
      const agent = agents[track.actorId];

      // If agent was climbing stairs or jumping when triggered, dispatch the instant they land!
      if (!track.dispatched) {
        if (!agent.onStairs && !agent.isJumping) {
          this.tryDispatchGatherWalk(track, agent, grid, allAgents);
        }
        continue;
      }

      const dist = Math.hypot(
        agent.position.x - track.targetWorld.x,
        agent.position.z - track.targetWorld.z
      );
      const arrived =
        agent.floor === track.targetTile.floor &&
        !agent.onStairs &&
        !agent.isJumping &&
        (dist <= 0.28 || (agent.path.length === 0 && dist <= 0.42));

      if (arrived) {
        agent.stopWalking(false);
        if (agent.state !== 'talking') {
          agent.state = 'idle';
        }
        agent.faceToward(track.faceTarget);
        agent.statusLabel = track.readyStatus;
        track.ready = true;
        readyCount++;
        continue;
      }

      track.ready = false;

      // If path stalled (e.g. momentary peer collision near stairs), re-dispatch cleanly
      if (agent.path.length === 0 && !agent.onStairs && !agent.isJumping) {
        track.retryTimer += dt;
        if (track.retryTimer >= 0.45) {
          track.retryTimer = 0;
          const ok = agent.walkToTile(grid, track.targetTile, track.gatherStatus, allAgents);
          if (!ok) {
            const alt = this.findUniqueWalkableTile(grid, track.targetTile, [], 3);
            if (alt) {
              track.targetTile = alt;
              track.targetWorld = tileToWorld(alt.x, alt.z, alt.floor);
              agent.walkToTile(grid, alt, track.gatherStatus, allAgents);
            }
          }
        }
      } else {
        track.retryTimer = 0;
      }
    }

    const maxGather = def.maxGatherSec ?? 20.0;
    const allReady = readyCount === this.gatherTracks.length;
    const anyClimbingOrJumping = this.gatherTracks.some((track) => {
      const a = agents[track.actorId];
      return a.onStairs || a.isJumping;
    });
    const timedOut = this.gatherTimer >= maxGather;

    // Never start the show while a participant is still mid-staircase or mid-jump!
    if (anyClimbingOrJumping) {
      return;
    }

    if (!allReady && !timedOut) {
      return;
    }

    // Safety fallback if custom Build Mode walls made a mark unreachable after maxGatherSec:
    if (!allReady && timedOut) {
      for (const track of this.gatherTracks) {
        if (track.ready) continue;
        const agent = agents[track.actorId];
        if (agent.onStairs || agent.isJumping) continue;
        if (agent.getActiveSlot()) {
          agent.vacateActiveSlot(grid, allAgents);
        }
        agent.stopWalking(true);
        agent.floor = track.targetTile.floor;
        agent.position = { ...track.targetWorld };
        agent.state = 'idle';
        agent.faceToward(track.faceTarget);
        track.ready = true;
      }
    }

    // ALL IN POSITION! Begin Performance!
    this.phase = 'performing';
    this.beatIndex = 0;
    this.waitTimer = 0;
    this.activeMove = null;

    if (def.forceFloorMode) {
      callbacks.setFloorModeForScene?.(def.forceFloorMode);
      this.floorModeSwitched = true;
    }
    if (def.cameraShot) {
      callbacks.startStageShot?.(def.cameraShot);
      this.stageShotStarted = true;
      this.cameraLocked = def.cameraShot.lockControls ?? true;
    }

    callbacks.setSceneBanner?.(
      true,
      `${def.icon} ${def.title}`,
      def.performingSubtitle ?? 'Showtime!',
      this.cameraLocked
    );

    // Advance initial instant beats immediately on this tick!
    this.advanceBeats(grid, agents, allAgents, callbacks, def);
  }

  private tryDispatchGatherWalk(
    track: GatherTrack,
    agent: CharacterAgent,
    grid: NavGrid,
    allAgents: readonly CharacterAgent[]
  ): void {
    if (agent.onStairs || agent.isJumping) {
      track.dispatched = false;
      return;
    }
    if (agent.getActiveSlot()) {
      agent.vacateActiveSlot(grid, allAgents);
    }

    const dist = Math.hypot(
      agent.position.x - track.targetWorld.x,
      agent.position.z - track.targetWorld.z
    );
    if (agent.floor === track.targetTile.floor && dist <= 0.28) {
      agent.stopWalking(true);
      agent.state = 'idle';
      agent.faceToward(track.faceTarget);
      agent.statusLabel = track.readyStatus;
      track.dispatched = true;
      track.ready = true;
      return;
    }

    const ok = agent.walkToTile(grid, track.targetTile, track.gatherStatus, allAgents);
    track.dispatched = true;
    track.ready = false;
    if (!ok) {
      const alt = this.findUniqueWalkableTile(grid, track.targetTile, [], 4);
      if (alt) {
        track.targetTile = alt;
        track.targetWorld = tileToWorld(alt.x, alt.z, alt.floor);
        agent.walkToTile(grid, alt, track.gatherStatus, allAgents);
      }
    }
  }

  // ==================== PERFORMING PHASE ====================
  private updatePerforming(
    dt: number,
    grid: NavGrid,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    callbacks: SetSceneCallbacks,
    def: SetSceneDef
  ): void {
    // Keep audience eyes smoothly tracking the lead throughout the choreography!
    if (def.audienceTracksLead !== false) {
      const leadPos = agents[def.leadId].position;
      for (const audId of this.audienceIds) {
        const aud = agents[audId];
        if (aud.path.length === 0 && !aud.onStairs) {
          aud.faceToward(leadPos);
        }
      }
    }

    // Drive concurrent 3D stunt motion (Raja wall-run, Super Milo flight/hover, Thor leap, Ginger capture!)
    if (this.activeMotion) {
      const finishedLanding = this.updateActiveMotion(dt, agents);
      if (this.activeMotion.landing) {
        if (finishedLanding) {
          const actor = this.getGuestAgent(this.activeMotion.actorId, agents);
          if (actor) {
            actor.inFreeformMotion = false;
            actor.scenePitch = 0;
            actor.sceneRoll = 0;
            actor.speed = 0;
            actor.state = 'idle';
          }
          this.activeMotion = null;
          this.advanceBeats(grid, agents, allAgents, callbacks, def);
        }
        return;
      }
    }

    // Optional bystander reactions for subset-cast vignettes (non-participants staying free!)
    if (def.bystanderReactions && def.bystanderReactions.length > 0 && !this.isFullCastScene) {
      this.bystanderCheckTimer -= dt;
      if (this.bystanderCheckTimer <= 0) {
        this.bystanderCheckTimer = 2.0;
        const leadRoom = agents[def.leadId].currentRoom;
        for (const spec of def.bystanderReactions) {
          if (this.isParticipant(spec.actorId) || this.firedBystanders.has(spec.actorId)) {
            continue;
          }
          const bystander = agents[spec.actorId];
          if (
            bystander.currentRoom === leadRoom &&
            !bystander.onStairs &&
            !bystander.isOutdoors &&
            !bystander.inScriptOverride
          ) {
            this.firedBystanders.add(spec.actorId);
            const line = this.pickFromPool(`${def.id}:bystander:${spec.actorId}`, spec.lines);
            const meta = SPEAKER_META[spec.actorId];
            bystander.faceToward(agents[def.leadId].position);
            callbacks.showBubble(spec.actorId, meta.label, meta.color, line, 3.2);
            if (spec.sfx) callbacks.playSound?.(spec.sfx);
            break;
          }
        }
      }
    }

    // Handle active wait beat
    if (this.waitTimer > 0) {
      this.waitTimer -= dt;
      if (this.waitTimer > 0) return;
      this.waitTimer = 0;
      this.advanceBeats(grid, agents, allAgents, callbacks, def);
      return;
    }

    // Handle active move_actor beat
    if (this.activeMove) {
      const mv = this.activeMove;
      const actor = agents[mv.actorId];
      mv.timeout -= dt;
      const dist = Math.hypot(
        actor.position.x - mv.targetWorld.x,
        actor.position.z - mv.targetWorld.z
      );
      const arrived =
        (actor.floor === mv.targetFloor && dist <= 0.55) ||
        (actor.path.length === 0 && actor.floor === mv.targetFloor && dist <= 0.85) ||
        mv.timeout <= 0;

      if (arrived) {
        actor.stopWalking(false);
        if (actor.state === 'walking') actor.state = 'idle';
        this.activeMove = null;
        this.advanceBeats(grid, agents, allAgents, callbacks, def);
      } else if (actor.path.length === 0 && !actor.onStairs) {
        mv.retryTimer += dt;
        if (mv.retryTimer >= 0.4) {
          mv.retryTimer = 0;
          actor.walkToTile(grid, mv.targetTile, mv.statusLabel, allAgents);
        }
      }
      return;
    }

    this.advanceBeats(grid, agents, allAgents, callbacks, def);
  }

  private advanceBeats(
    grid: NavGrid,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    callbacks: SetSceneCallbacks,
    def: SetSceneDef
  ): void {
    while (this.beatIndex < def.beats.length) {
      const beat = def.beats[this.beatIndex++];
      const blocking = this.executeBeat(beat, this.beatIndex - 1, grid, agents, allAgents, callbacks, def);
      if (blocking) {
        return;
      }
    }

    // All beats complete! Cleanly restore everything & release cast!
    this.finishScene(agents, callbacks, false);
  }

  /**
   * Executes one beat. Returns `true` if the director must pause until the beat completes
   * (`wait` or `move_actor`), or `false` if instant.
   */
  private executeBeat(
    beat: SceneBeat,
    beatIdx: number,
    grid: NavGrid,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    callbacks: SetSceneCallbacks,
    def: SetSceneDef
  ): boolean {
    switch (beat.type) {
      case 'camera_shot': {
        callbacks.startStageShot?.(beat.shot);
        this.stageShotStarted = true;
        this.cameraLocked = beat.shot.lockControls ?? true;
        callbacks.setSceneBanner?.(
          true,
          `${def.icon} ${def.title}`,
          def.performingSubtitle ?? 'Showtime!',
          this.cameraLocked
        );
        return false;
      }

      case 'move_actor': {
        const actorId = beat.actor === 'lead' ? def.leadId : beat.actor;
        const actor = agents[actorId];
        const targetTile =
          beat.target === 'center'
            ? this.centerStageTile
            : beat.target === 'trigger_prop'
              ? this.triggerApproachTile
              : beat.target;
        const targetWorld = tileToWorld(targetTile.x, targetTile.z, targetTile.floor);
        const alreadyClose =
          actor.floor === targetTile.floor &&
          Math.hypot(actor.position.x - targetWorld.x, actor.position.z - targetWorld.z) <= 0.45;
        if (alreadyClose) {
          actor.statusLabel = beat.statusLabel;
          return false;
        }
        actor.walkToTile(grid, targetTile, beat.statusLabel, allAgents);
        this.activeMove = {
          actorId,
          targetTile,
          targetWorld,
          targetFloor: targetTile.floor,
          timeout: beat.timeoutSec ?? 12.0,
          retryTimer: 0,
          statusLabel: beat.statusLabel,
        };
        return true;
      }

      case 'move_to_actor': {
        const actorId = beat.actor === 'lead' ? def.leadId : beat.actor;
        const actor = agents[actorId];
        const target = agents[beat.targetActor];
        const standoff = beat.standoffMeters ?? 1.05;
        const dx = this.centerStageWorld.x - target.position.x;
        const dz = this.centerStageWorld.z - target.position.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const desiredX = target.position.x + (dx / len) * standoff;
        const desiredZ = target.position.z + (dz / len) * standoff;
        const rawTile = worldToTile(desiredX, desiredZ, target.floor);
        const targetTile = this.findUniqueWalkableTile(grid, rawTile, [], 3) ?? rawTile;
        const targetWorld = tileToWorld(targetTile.x, targetTile.z, targetTile.floor);
        const alreadyClose =
          actor.floor === targetTile.floor &&
          Math.hypot(actor.position.x - targetWorld.x, actor.position.z - targetWorld.z) <= 0.45;
        if (alreadyClose) {
          actor.statusLabel = beat.statusLabel;
          actor.faceToward(target.position);
          return false;
        }
        actor.walkToTile(grid, targetTile, beat.statusLabel, allAgents);
        this.activeMove = {
          actorId,
          targetTile,
          targetWorld,
          targetFloor: targetTile.floor,
          timeout: beat.timeoutSec ?? 9.0,
          retryTimer: 0,
          statusLabel: beat.statusLabel,
        };
        return true;
      }

      case 'face': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          if (beat.target === 'camera') {
            a.faceToward({ x: a.position.x, y: a.position.y, z: a.position.z + 4.0 });
            a.yaw = 0;
          } else if (beat.target === 'trigger_prop') {
            a.faceToward(this.triggerPropWorld);
          } else if (beat.target === 'lead') {
            a.faceToward(agents[def.leadId].position);
          } else if (beat.target === 'center') {
            a.faceToward(this.centerStageWorld);
          } else if (typeof beat.target === 'string') {
            const other = this.getGuestAgent(beat.target, agents);
            if (other) a.faceToward(other.position);
          } else {
            a.faceToward(beat.target);
          }
        }
        return false;
      }

      case 'set_pose': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          a.scenePose = beat.pose;
          if (beat.pose !== 'none') {
            a.stopWalking(true);
            a.state = 'idle';
          }
        }
        return false;
      }

      case 'set_costume': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          a.costume = beat.costume;
          a.isThor = beat.costume === 'thor';
        }
        return false;
      }

      case 'set_scale': {
        const actorId = beat.actor === 'lead' ? def.leadId : beat.actor;
        agents[actorId].targetScale = beat.scale;
        return false;
      }

      case 'set_mjolnir': {
        const actorId = beat.actor === 'lead' ? def.leadId : beat.actor;
        agents[actorId].mjolnirMode = beat.mode;
        return false;
      }

      case 'set_cabinet_mjolnir': {
        callbacks.setCabinetMjolnirVisible?.(beat.visible);
        return false;
      }

      case 'set_awe': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          a.isInAwe = beat.active;
        }
        return false;
      }

      case 'set_startled': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          a.isStartled = beat.active;
        }
        return false;
      }

      case 'set_security': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          a.isSecurityMode = beat.active;
        }
        return false;
      }

      case 'set_status': {
        const list = this.resolveTargetActors(beat.actor, agents, def);
        for (const a of list) {
          a.statusLabel = beat.label;
        }
        return false;
      }

      case 'set_vfx': {
        if (beat.vfx === 'thor_lightning') {
          this.thorLightningActive = beat.active;
        } else if (beat.vfx === 'olympus_gold') {
          this.olympusVFXActive = beat.active;
        } else if (beat.vfx === 'raja_speed') {
          this.rajaSpeedVFXActive = beat.active;
        } else if (beat.vfx === 'raja_flames_1') {
          this.rajaFlamesLevel = beat.active ? (Math.max(this.rajaFlamesLevel, 1) as 0 | 1 | 2 | 3) : 0;
        } else if (beat.vfx === 'raja_flames_2') {
          this.rajaFlamesLevel = beat.active
            ? (Math.max(this.rajaFlamesLevel, 2) as 0 | 1 | 2 | 3)
            : (Math.min(this.rajaFlamesLevel, 1) as 0 | 1 | 2 | 3);
        } else if (beat.vfx === 'raja_flames_3') {
          this.rajaFlamesLevel = beat.active
            ? 3
            : (Math.min(this.rajaFlamesLevel, 2) as 0 | 1 | 2 | 3);
        } else if (beat.vfx === 'billie_shield') {
          this.billieShieldVFXActive = beat.active;
        } else if (beat.vfx === 'billie_red_alert') {
          this.billieRedAlertActive = beat.active;
        } else if (beat.vfx === 'billie_capture') {
          this.billieCaptureActive = beat.active;
        } else if (beat.vfx === 'milo_flight') {
          this.miloFlightVFXActive = beat.active;
        } else if (beat.vfx === 'milo_laser') {
          this.miloLaserVFXActive = beat.active;
        } else if (beat.vfx === 'ginger_visible') {
          this.gingerSceneVisible = beat.active;
          if (!beat.active && agents.ginger) {
            agents.ginger.inFreeformMotion = false;
            agents.ginger.isStartled = false;
            agents.ginger.scenePitch = 0;
            agents.ginger.sceneRoll = 0;
          }
        }
        return false;
      }

      case 'trigger_burst': {
        const refId: SceneGuestId =
          !beat.actor || beat.actor === 'lead' ? def.leadId : beat.actor;
        const pos = this.getGuestAgent(refId, agents)?.position ?? this.centerStageWorld;
        if (beat.burst === 'thor_slam') {
          callbacks.triggerThorSlamShockwave?.({ ...pos });
        } else if (beat.burst === 'paw_kiss_heart') {
          callbacks.triggerPawKissHeart?.({ ...pos });
        }
        return false;
      }

      case 'knock_scene_props': {
        this.propsKnockedByScene = true;
        callbacks.knockSceneProps?.(beat.surfaceDefIds);
        return false;
      }

      case 'restore_scene_props': {
        if (!beat.surfaceDefIds || beat.surfaceDefIds.length === 0) {
          this.propsKnockedByScene = false;
        }
        callbacks.restoreSceneProps?.(beat.surfaceDefIds);
        return false;
      }

      case 'start_motion': {
        const actorId: SceneGuestId = beat.actor === 'lead' ? def.leadId : beat.actor;
        const actor = this.getGuestAgent(actorId, agents);
        if (!actor) return false;
        // Acquire 'set_scene' lease BEFORE mutating Ginger's position/isOutdoors/inFreeformMotion
        // so any preempted 'ginger_raid' teardown finishes first and cannot overwrite scene state!
        if (actorId === 'ginger') {
          this.leases.tryAcquire(actor, {
            ownerId: 'set_scene',
            priority: LOCK_PRIORITY.scene,
            allowPreempt: true,
          });
        }
        actor.stopWalking(false);
        actor.inFreeformMotion = true;
        if (beat.kind === 'raja_wall_figure8') {
          this.rajaFigure8Phase = 0;
        }
        if (actorId === 'ginger') {
          this.gingerSceneVisible = true;
          actor.floor = 0;
          actor.isOutdoors = false;
          if (beat.kind === 'ginger_intrude') {
            actor.position = { x: 4.85, y: 0, z: 2.75 };
            actor.state = 'walking';
          }
        }
        this.activeMotion = {
          actorId,
          kind: beat.kind,
          elapsed: 0,
          startPos: { ...actor.position },
          aimTargetActor: beat.aimTargetActor,
          landing: false,
          landElapsed: 0,
          landDuration: 0.85,
          landStartPos: { ...actor.position },
          landStartPitch: actor.scenePitch,
          landStartRoll: actor.sceneRoll,
        };
        if (beat.kind === 'raja_wall_figure8' || beat.kind === 'raja_wall_figure8_reverse') {
          actor.state = 'walking';
          actor.speed = 6.5;
          this.updateActiveMotion(0, agents);
        }
        return false;
      }

      case 'land_motion': {
        const actorId: SceneGuestId = beat.actor === 'lead' ? def.leadId : beat.actor;
        const actor = this.getGuestAgent(actorId, agents);
        if (!actor) return false;
        if (!this.activeMotion || this.activeMotion.actorId !== actorId) {
          actor.position = { ...this.centerStageWorld };
          actor.floor = this.centerStageTile.floor;
          actor.inFreeformMotion = false;
          actor.scenePitch = 0;
          actor.sceneRoll = 0;
          return false;
        }
        if (beat.statusLabel) {
          actor.statusLabel = beat.statusLabel;
        }
        this.activeMotion.landing = true;
        this.activeMotion.landElapsed = 0;
        this.activeMotion.landDuration = beat.durationSec ?? 0.9;
        this.activeMotion.landStartPos = { ...actor.position };
        this.activeMotion.landStartPitch = actor.scenePitch;
        this.activeMotion.landStartRoll = actor.sceneRoll;
        return true;
      }

      case 'play_sfx': {
        callbacks.playSound?.(beat.sfx);
        return false;
      }

      case 'say_pool': {
        const actorId: SceneGuestId = beat.actor === 'lead' ? def.leadId : beat.actor;
        const actor = this.getGuestAgent(actorId, agents);
        if (!actor) return false;
        const line = this.pickFromPool(`${def.id}:beat:${beatIdx}:${actorId}`, beat.lines);
        const meta = SPEAKER_META[actorId];
        if (beat.faceTarget === 'camera') {
          actor.faceToward({ x: actor.position.x, y: actor.position.y, z: actor.position.z + 4.0 });
        } else if (beat.faceTarget === 'lead') {
          actor.faceToward(agents[def.leadId].position);
        } else if (beat.faceTarget === 'center') {
          actor.faceToward(this.centerStageWorld);
        } else if (beat.faceTarget) {
          const other = this.getGuestAgent(beat.faceTarget, agents);
          if (other) actor.faceToward(other.position);
        }
        actor.setTalking(Math.min(2.6, beat.durationSec ?? 3.2));
        callbacks.showBubble(
          actorId,
          meta.label,
          beat.accentOverride ?? meta.color,
          line,
          beat.durationSec ?? 3.4
        );
        if (beat.sfx) {
          callbacks.playSound?.(beat.sfx);
        }
        return false;
      }

      case 'wait': {
        this.waitTimer = beat.durationSec;
        return true;
      }
    }
  }

  private updateActiveMotion(dt: number, agents: SceneAgentMap): boolean {
    const m = this.activeMotion;
    if (!m) return true;
    const actor = this.getGuestAgent(m.actorId, agents);
    if (!actor) return true;
    actor.floor = 0;

    if (m.landing) {
      m.landElapsed += dt;
      const rawT = Math.min(1, m.landElapsed / Math.max(0.05, m.landDuration));
      const isThorSlam = m.kind === 'kandy_thor_leap';
      // Stop spinning Mjölnir the instant Thor dives downward, accelerating like a meteor into his one-knee landing!
      if (isThorSlam) {
        actor.scenePose = 'thor_flight';
        actor.mjolnirMode = 'carry';
      }
      const ease = isThorSlam ? rawT * rawT : rawT * rawT * (3 - 2 * rawT);
      const tx = this.centerStageWorld.x;
      const ty = this.centerStageWorld.y;
      const tz = this.centerStageWorld.z;
      const nx = m.landStartPos.x + (tx - m.landStartPos.x) * ease;
      const ny = m.landStartPos.y + (ty - m.landStartPos.y) * ease;
      const nz = m.landStartPos.z + (tz - m.landStartPos.z) * ease;
      const dx = tx - actor.position.x;
      const dz = tz - actor.position.z;
      if (Math.hypot(dx, dz) > 0.08) {
        actor.yaw = Math.atan2(dx, dz);
      } else {
        actor.yaw = 0;
      }
      actor.position = { x: nx, y: Math.max(0, ny), z: nz };
      actor.scenePitch = isThorSlam
        ? 0.22 * Math.sin(rawT * Math.PI)
        : m.landStartPitch * (1 - ease);
      actor.sceneRoll = m.landStartRoll * (1 - ease);
      actor.speed = (1 - ease) * 3.0;
      return rawT >= 1;
    }

    m.elapsed += dt;

    if (m.kind === 'kandy_thor_leap') {
      // Phase 1 (0..0.68s): Rocket skyward to 1.60m in 3/4 superhero flight leg pose (NO hammer spin yet!)
      // Phase 2 (>= 0.68s): Float heroically at apex (cleanly framed below stage banner!) while spinning Mjölnir rapidly!
      const LIFT_SEC = 0.68;
      const PEAK_Y = 1.6;
      const cx = this.centerStageWorld.x;
      const cz = this.centerStageWorld.z;
      if (m.elapsed < LIFT_SEC) {
        const t = m.elapsed / LIFT_SEC;
        const ease = 1 - Math.pow(1 - t, 3);
        actor.position = { x: cx, y: PEAK_Y * ease, z: cz };
        actor.yaw = 0.42 * ease;
        actor.scenePitch = -0.16 * (1 - ease * 0.45);
        actor.scenePose = 'thor_flight';
      } else {
        const hoverT = m.elapsed - LIFT_SEC;
        actor.position = { x: cx, y: PEAK_Y + Math.sin(hoverT * 4.5) * 0.075, z: cz };
        actor.yaw = 0.42 + Math.sin(hoverT * 1.8) * 0.08;
        actor.scenePitch = -0.05;
        actor.scenePose = 'thor_hover_spin';
        actor.statusLabel = 'Hovering & spinning Mjölnir! ⚡🔨';
      }
      actor.sceneRoll = 0;
      actor.speed = 0;
      return false;
    }

    if (m.kind === 'raja_wall_figure8' || m.kind === 'raja_wall_figure8_reverse') {
      // High-speed 3D Figure-of-8 across Coffee Table, Armchair, West Pictures/Cards, North Cards,
      // NE Pet Portraits, East Wall, PC Desk & Navy Sofa!
      // In the second half (`raja_wall_figure8_reverse`), Raja retraces the EXACT path in reverse order!
      const LAP_SEC = 3.15;
      const isReverse = m.kind === 'raja_wall_figure8_reverse';
      const deltaPhase = dt / LAP_SEC;
      this.rajaFigure8Phase = isReverse
        ? (((this.rajaFigure8Phase - deltaPhase) % 1) + 1) % 1
        : (this.rajaFigure8Phase + deltaPhase) % 1;
      const phase = this.rajaFigure8Phase;
      const lookAhead = isReverse
        ? (((phase - 0.015) % 1) + 1) % 1
        : (phase + 0.015) % 1;
      const cur = sampleClosedFigure8(phase);
      const next = sampleClosedFigure8(lookAhead);
      const dx = next.x - cur.x;
      const dy = next.y - cur.y;
      const dz = next.z - cur.z;
      const horiz = Math.max(0.001, Math.hypot(dx, dz));
      actor.position = { x: cur.x, y: cur.y, z: cur.z };
      actor.yaw = Math.atan2(dx, dz);
      actor.scenePitch = Math.max(-0.72, Math.min(0.72, -Math.atan2(dy, horiz)));
      // When reversing direction along a wall (yaw flips 180°), negate roll so paws stay planted flat on the wall!
      actor.sceneRoll = isReverse ? -cur.roll : cur.roll;
      actor.speed = 6.5;
      return false;
    }

    if (m.kind === 'milo_flight_2m') {
      // Super Milo takes off cleanly to 2.0m height and flies triumphant banked victory ovals above the Living Room!
      const cx = this.centerStageWorld.x;
      const cz = this.centerStageWorld.z;
      const TARGET_ALT = 2.0;
      const RX = 2.05;
      const RZ = 1.4;
      const TAKEOFF_SEC = 0.95;

      if (m.elapsed < TAKEOFF_SEC) {
        const t = m.elapsed / TAKEOFF_SEC;
        const ease = t * t * (3 - 2 * t);
        const ang = ease * 0.65;
        const r = ease;
        const x = cx + Math.cos(ang) * RX * r;
        const z = cz + Math.sin(ang) * RZ * r;
        const y = TARGET_ALT * ease;
        const dx = x - actor.position.x;
        const dz = z - actor.position.z;
        if (Math.hypot(dx, dz) > 0.01) {
          actor.yaw = Math.atan2(dx, dz);
        }
        actor.position = { x, y, z };
        actor.scenePitch = -0.48 * (1 - ease * 0.6);
        actor.sceneRoll = -0.25 * ease;
        actor.speed = 3.2;
      } else {
        const flyT = m.elapsed - TAKEOFF_SEC;
        const ang = 0.65 + flyT * 1.72; // Grand aerial loop every ~3.65s!
        const nextAng = ang + 0.06;
        const x = cx + Math.cos(ang) * RX;
        const z = cz + Math.sin(ang) * RZ;
        const y = TARGET_ALT + Math.sin(ang * 2) * 0.12; // Cruises right around 2.0m high (1.88m..2.12m)!
        const nx = cx + Math.cos(nextAng) * RX;
        const nz = cz + Math.sin(nextAng) * RZ;
        const ny = TARGET_ALT + Math.sin(nextAng * 2) * 0.12;
        const dx = nx - x;
        const dy = ny - y;
        const dz = nz - z;
        actor.position = { x, y, z };
        actor.yaw = Math.atan2(dx, dz);
        actor.scenePitch = Math.max(-0.35, Math.min(0.35, -Math.atan2(dy, Math.hypot(dx, dz))));
        actor.sceneRoll = -0.38;
        actor.speed = 3.8;
      }
      return false;
    }

    if (m.kind === 'milo_hover_aim') {
      // Super Milo swoops smoothly into Living Room center at y = 1.65m and hovers aimed squarely at Queen Rani!
      const cx = this.centerStageWorld.x;
      const cz = this.centerStageWorld.z;
      const HOVER_Y = 1.65;
      const SWOOP_SEC = 0.72;
      const t = Math.min(1, m.elapsed / SWOOP_SEC);
      const ease = t * t * (3 - 2 * t);
      const x = m.startPos.x + (cx - m.startPos.x) * ease;
      const z = m.startPos.z + (cz - m.startPos.z) * ease;
      const bob = t >= 1 ? Math.sin((m.elapsed - SWOOP_SEC) * 5.0) * 0.05 : 0;
      const y = m.startPos.y + (HOVER_Y - m.startPos.y) * ease + bob;
      actor.position = { x, y, z };
      const tgt = m.aimTargetActor ? agents[m.aimTargetActor] : agents.rani;
      const dx = tgt.position.x - x;
      const dz = tgt.position.z - z;
      actor.yaw = Math.atan2(dx, dz);
      actor.scenePitch = 0.22; // Slight downward aim toward Rani!
      actor.sceneRoll = 0;
      actor.speed = t < 1 ? 2.6 : 0.4;
      return false;
    }

    if (m.kind === 'ginger_intrude') {
      // Cheeky Ginger Intruder sneaks right through the Kitchen archway into Commander Billie's Living Room!
      const WALK_SEC = 1.45;
      const t = Math.min(1, m.elapsed / WALK_SEC);
      const ease = t * t * (3 - 2 * t);
      const sx = 4.95;
      const sz = 2.75;
      const ex = 7.45;
      const ez = 2.55;
      actor.position = {
        x: sx + (ex - sx) * ease,
        y: 0,
        z: sz + (ez - sz) * ease,
      };
      actor.yaw = Math.atan2(ex - sx, ez - sz);
      actor.state = t < 1 ? 'walking' : 'idle';
      actor.speed = t < 1 ? 1.85 : 0;
      actor.scenePitch = 0;
      actor.sceneRoll = 0;
      return false;
    }

    if (m.kind === 'ginger_captured_spin') {
      // Commander Billie's Tractor-Beam Containment Cage hoists Ginger 1.15m off the floor spinning helplessly!
      const LIFT_SEC = 0.65;
      const t = Math.min(1, m.elapsed / LIFT_SEC);
      const ease = t * t * (3 - 2 * t);
      const cx = this.centerStageWorld.x;
      const cz = this.centerStageWorld.z;
      const orbitAng = Math.max(0, m.elapsed - LIFT_SEC) * 1.45 + Math.PI * 0.88;
      const orbitR = 1.05;
      const targetX = cx + Math.cos(orbitAng) * orbitR;
      const targetZ = cz + Math.sin(orbitAng) * orbitR;
      const targetY = 1.15 + Math.sin(m.elapsed * 4.5) * 0.09;
      actor.position = {
        x: m.startPos.x + (targetX - m.startPos.x) * ease,
        y: m.startPos.y + (targetY - m.startPos.y) * ease,
        z: m.startPos.z + (targetZ - m.startPos.z) * ease,
      };
      actor.yaw = m.elapsed * 4.2;
      actor.scenePitch = Math.sin(m.elapsed * 6.5) * 0.42;
      actor.sceneRoll = Math.cos(m.elapsed * 5.2) * 0.55;
      actor.state = 'walking';
      actor.speed = 3.2;
      return false;
    }

    if (m.kind === 'ginger_eject') {
      // Tactical ejection: whooshes Ginger straight back West out through the Kitchen archway!
      const EJECT_SEC = 0.85;
      const t = Math.min(1, m.elapsed / EJECT_SEC);
      const ease = t * t;
      const ex = 2.6;
      const ey = 1.45;
      const ez = 2.75;
      actor.position = {
        x: m.startPos.x + (ex - m.startPos.x) * ease,
        y: m.startPos.y + (ey - m.startPos.y) * ease,
        z: m.startPos.z + (ez - m.startPos.z) * ease,
      };
      actor.yaw = m.elapsed * 9.0;
      actor.sceneRoll = m.elapsed * 7.5;
      actor.speed = 6.0;
      if (t >= 1) {
        this.gingerSceneVisible = false;
      }
      return false;
    }

    return false;
  }

  private finishScene(
    agents: SceneAgentMap,
    callbacks: SetSceneCallbacks,
    cancelled: boolean
  ): void {
    const def = this.activeDef;
    const gingerWasUsedByScene = this.gingerSceneVisible || def?.id === 'billie_guardian';
    this.thorLightningActive = false;
    this.olympusVFXActive = false;
    this.rajaSpeedVFXActive = false;
    this.rajaFlamesLevel = 0;
    this.rajaFigure8Phase = 0;
    this.billieShieldVFXActive = false;
    this.billieRedAlertActive = false;
    this.billieCaptureActive = false;
    this.miloFlightVFXActive = false;
    this.miloLaserVFXActive = false;
    this.gingerSceneVisible = false;
    callbacks.setCabinetMjolnirVisible?.(true);

    if (this.propsKnockedByScene) {
      this.propsKnockedByScene = false;
      callbacks.restoreSceneProps?.();
    }

    if (this.stageShotStarted) {
      callbacks.endStageShot?.();
    }
    if (this.floorModeSwitched) {
      callbacks.restoreFloorMode?.();
    }
    callbacks.setSceneBanner?.(false, '', '', false);

    for (const id of this.participants) {
      const a = agents[id];
      const expectedFloorY = a.floor * FLOOR_HEIGHT;
      // If cancelled mid-wall-run, mid-leap, or mid-2m-flight (NOT mid-staircase!), safely return to ground level!
      if (!a.onStairs && (a.inFreeformMotion || Math.abs(a.position.y - expectedFloorY) > 0.15)) {
        a.floor = this.centerStageTile.floor;
        a.position = { ...this.centerStageWorld };
      }
      if (!this.leases.release(a, 'set_scene')) {
        a.releaseScriptSafely();
      }
      a.statusLabel = cancelled
        ? 'Relaxing'
        : def?.postSceneStatus?.[id] ?? 'Relaxing';
    }

    if (agents.ginger && gingerWasUsedByScene) {
      if (!this.leases.release(agents.ginger, 'set_scene')) {
        agents.ginger.releaseScriptSafely();
      }
      agents.ginger.isOutdoors = true;
    }

    this.phase = 'idle';
    this.activeDef = null;
    this.triggerObjectId = null;
    this.participants = [];
    this.audienceIds = [];
    this.gatherTracks = [];
    this.gatherTimer = 0;
    this.beatIndex = 0;
    this.waitTimer = 0;
    this.activeMove = null;
    this.activeMotion = null;
    this.stageShotStarted = false;
    this.floorModeSwitched = false;
    this.cameraLocked = false;
    this.firedBystanders.clear();
    this.autoCooldown = sampleRoutineCooldown('setScenes', 0.35);
    callbacks.onSceneEnded?.(cancelled);
  }

  private tryTriggerAutonomousScene(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: SceneAgentMap,
    allAgents: readonly CharacterAgent[],
    callbacks: SetSceneCallbacks
  ): void {
    const eligible = this.sceneOrder
      .map((id) => this.scenes.get(id)!)
      .filter((d) => d.autoEligible);
    if (eligible.length === 0) {
      this.autoCooldown = 60;
      return;
    }

    // Only auto-start when all 5 household members are indoors, off stairs, and not busy in another script
    const allAvailable = allAgents.every(
      (a) => !a.isOutdoors && !a.onStairs && !a.inScriptOverride
    );
    if (!allAvailable) {
      this.autoCooldown = 22;
      return;
    }

    this.lastAutoSceneIndex = (this.lastAutoSceneIndex + 1) % eligible.length;
    const chosen = eligible[this.lastAutoSceneIndex];
    const started = this.triggerScene(chosen.id, grid, registry, agents, allAgents, callbacks);
    if (!started) {
      this.autoCooldown = 35;
    }
  }

  // ==================== HELPERS ====================
  private getGuestAgent(id: SceneGuestId, agents: SceneAgentMap): CharacterAgent | undefined {
    if (id === 'ginger') return agents.ginger;
    return agents[id];
  }

  private resolveTargetActors(
    target: SceneActorTarget,
    agents: SceneAgentMap,
    def: SetSceneDef
  ): CharacterAgent[] {
    if (target === 'lead') return [agents[def.leadId]];
    if (target === 'audience') return this.audienceIds.map((id) => agents[id]);
    if (target === 'all') return this.participants.map((id) => agents[id]);
    const single = this.getGuestAgent(target, agents);
    return single ? [single] : [];
  }

  private pickFromPool(key: string, lines: readonly string[]): string {
    if (lines.length <= 1) return lines[0] ?? '';
    const prev = this.lastPickedPoolIndex.get(key) ?? -1;
    let idx = Math.floor(Math.random() * lines.length);
    if (idx === prev) {
      idx = (idx + 1) % lines.length;
    }
    this.lastPickedPoolIndex.set(key, idx);
    return lines[idx];
  }

  private findUniqueWalkableTile(
    grid: NavGrid,
    ideal: TileCoord,
    reserved: readonly TileCoord[],
    maxRadius: number
  ): TileCoord | null {
    const hasSpace = (x: number, z: number, minDistTiles: number): boolean =>
      reserved.every(
        (r) => r.floor !== ideal.floor || Math.hypot(r.x - x, r.z - z) >= minDistTiles
      );

    // Prefer keeping >= 2 tiles (1.0m+) elbow room from any other reserved mark or center stage!
    for (const minGap of [2, 1]) {
      if (grid.isWalkable(ideal.floor, ideal.x, ideal.z) && hasSpace(ideal.x, ideal.z, minGap)) {
        return { ...ideal };
      }
      for (let radius = 1; radius <= maxRadius; radius++) {
        let best: TileCoord | null = null;
        let bestDist = Infinity;
        for (let dz = -radius; dz <= radius; dz++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
            const x = ideal.x + dx;
            const z = ideal.z + dz;
            if (!grid.isWalkable(ideal.floor, x, z) || !hasSpace(x, z, minGap)) continue;
            const d = Math.hypot(dx, dz);
            if (d < bestDist) {
              bestDist = d;
              best = { floor: ideal.floor, x, z };
            }
          }
        }
        if (best) return best;
      }
    }

    return grid.findNearestWalkable(ideal, maxRadius + 2);
  }
}
