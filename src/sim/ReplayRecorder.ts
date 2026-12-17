import type { DirtySinkVfxState, KitchenMealVfxState } from './activities/types';
import type { FloorIndex, Vec3 } from '../config/houseLayout';
import type { HumanOutfitId } from '../config/outfits';
import type { BedSheetPaletteId } from '../render/models/bedroomSuite';
import type { WasherVisualPhase } from '../render/models/fittedKitchen';
import type {
  ArcadeScreenMode,
  TvScreenMode,
} from '../render/screens/AnimatedScreenController';
import type { MonitorScreenMode } from '../render/models/pcPedestalDesk';
import type {
  CarriedPropKind,
  CatRoutineAction,
  CharacterRigId,
  CostumeKind,
  KandyRoutineAction,
  MiloRoutineAction,
  MjolnirMode,
  ScenePose,
} from '../render/CharacterRig';
import type { AgentActivityState } from './CharacterAgent';

export const REPLAY_WINDOW_SEC = 60;
export const REPLAY_SAMPLE_HZ = 15;
export const REPLAY_SAMPLE_INTERVAL_SEC = 1 / REPLAY_SAMPLE_HZ;

export interface ReplayAgentSnapshot {
  id: CharacterRigId;
  visible: boolean;
  offStreetHidden?: boolean;
  floor: FloorIndex;
  position: Vec3;
  yaw: number;
  state: AgentActivityState;
  speed: number;
  isEnergeticZoomies: boolean;
  leapHeight: number;
  leapProgress: number;
  stepOverProgress: number;
  carriedItem: CarriedPropKind;
  isSmoking: boolean;
  kandyTrousersDown: boolean;
  outfit?: HumanOutfitId;
  privacyBlur?: boolean;
  kandyAction: KandyRoutineAction;
  kandyActionElapsed?: number;
  miloAction: MiloRoutineAction;
  miloActionElapsed?: number;
  catAction: CatRoutineAction;
  catActionElapsed?: number;
  costume: CostumeKind;
  scenePose: ScenePose;
  scenePitch: number;
  sceneRoll: number;
  targetScale: number;
  mjolnirMode: MjolnirMode;
  isAngry: boolean;
  isStartled: boolean;
  isInAwe: boolean;
  isSecurityMode: boolean;
  isTuckedUnderBlanket: boolean;
  laserEyes: boolean;
  statusLabel: string;
}

export interface ReplayBubbleSnapshot {
  speakerId: string;
  speakerName: string;
  accentColor: string;
  text: string;
}

export interface ReplaySleepBubbleSnapshot {
  speakerId: string;
  kind: 'sleep' | 'dream';
  text: string;
}

export interface ReplayPropSnapshot {
  id: string;
  status: 'on_surface' | 'falling' | 'knocked';
  fallProgress: number;
  suppressed?: boolean;
}

export interface ReplayVfxSnapshot {
  frontDoorOpen: boolean;
  backDoorOpen: boolean;
  catFlapDir: -1 | 0 | 1;
  cabinetMjolnirVisible: boolean;
  counterKettleVisible: boolean;
  miloUnderBlanketMound: boolean;
  miloCoweringUnderBlanket?: boolean;
  miloCowerComforted?: boolean;
  miloCowerElapsed?: number;
  featherWandFloorVisible?: boolean;
  featherWandFloorPos?: Vec3;
  featherWandFloorRot?: number;
  bathTapActive: boolean;
  bathTapPos?: Vec3;
  bathTapRot?: number;
  kitchenTapActive: boolean;
  kitchenTapPos?: Vec3;
  kitchenTapRot?: number;
  toiletPeeActive: boolean;
  toiletPeePos?: Vec3;
  toiletPeeRot?: number;
  tpMessAmount: number;
  tpMessFluttering: boolean;
  redLaserActive: boolean;
  redLaserOrigin?: Vec3;
  redLaserDot?: Vec3;
  magicMirrorGlow: number;
  magicMirrorLacyOpacity: number;
  magicMirrorPeeActive: boolean;
  magicMirrorPos?: Vec3;
  magicMirrorRot?: number;
  birdActive: boolean;
  birdPos?: Vec3;
  birdYaw?: number;
  birdFlapping?: boolean;
  squirrelActive: boolean;
  squirrelPos?: Vec3;
  squirrelYaw?: number;
  squirrelBounding?: boolean;
  thorLightningActive: boolean;
  olympusActive: boolean;
  rajaSpeedActive: boolean;
  rajaFlamesLevel: 0 | 1 | 2 | 3;
  billieShieldActive: boolean;
  billieRedAlert: boolean;
  billieCapturePos?: Vec3;
  miloFlightActive: boolean;
  miloLaserActive: boolean;
  sceneTranslucent: boolean;
  tugRopeActive: boolean;
  tugRopePosA?: Vec3;
  tugRopePosB?: Vec3;
  policeLightActive: boolean;
  policeLightPos?: Vec3;
  bmwRoofProgress: number;
  parkedBookGenre?: 'comic_book' | 'it_manual' | 'sport_book' | null;
  parkedBookPos?: Vec3;
  parkedBookRot?: number;
  kitchenMealVfx?: KitchenMealVfxState;
  dirtySinkVfx?: DirtySinkVfxState;
  tvScreenMode?: TvScreenMode;
  tvTwoPlayer?: boolean;
  arcadeScreenMode?: ArcadeScreenMode;
  pcScreenMode?: MonitorScreenMode;
  hamperFillCount?: number;
  bedSheetPalette?: BedSheetPaletteId;
  bedSheetsStripped?: boolean;
  washerPhase?: WasherVisualPhase;
  washerDoorOpen?: boolean;
  washerHasClothes?: boolean;
  washerDrumAngle?: number;
  showerVfxActive?: boolean;
  showerVfxPos?: Vec3;
  showerVfxRot?: number;
  gymRackDumbbellsOn?: boolean;
  gymRackKettlebellOn?: boolean;
  lacyParcelCount?: number;
  lacyParcelDropPos?: Vec3;
}

export interface ReplayFrame {
  timeSec: number;
  agents: Record<string, ReplayAgentSnapshot>;
  bubbles: ReplayBubbleSnapshot[];
  sleepBubbles: ReplaySleepBubbleSnapshot[];
  props: ReplayPropSnapshot[];
  vfx: ReplayVfxSnapshot;
}

export interface ReplayChatLogEntry {
  id: number;
  timeSec: number;
  speakerId: string;
  speakerName: string;
  accentColor: string;
  text: string;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

function lerpOptVec3(a: Vec3 | undefined, b: Vec3 | undefined, t: number): Vec3 | undefined {
  if (a && b) return lerpVec3(a, b, t);
  return t < 0.5 ? (a ? { ...a } : undefined) : (b ? { ...b } : undefined);
}

/** Never blends across the `-1` grounded sentinel (which would yield bogus negative arc poses). */
function lerpSentinelProgress(a: number, b: number, t: number): number {
  if (a < 0 && b < 0) return -1;
  if (a < 0 || b < 0) return t < 0.5 ? a : b;
  return lerp(a, b, t);
}

/**
 * Lightweight 60-second 3D DVR Instant Replay Ring Buffer + Clickable Conversation Log.
 *
 * - Records visual + dialogue snapshots at 15 Hz across a rolling 60-second window (max ~900 frames).
 * - Smoothly interpolates character positions, yaws, leaps, VFX fades, and falling props when
 *   scrubbing backward/forward so replay looks fluid at 60 fps while live AI stays safely paused!
 * - Tracks every dialogue bubble spoken in the last 60 seconds with exact timestamps so users can
 *   click any line in the chat log to jump the 3D scene straight to that exact moment!
 */
export class ReplayRecorder {
  private readonly windowSec: number;
  private readonly sampleIntervalSec: number;
  private frames: ReplayFrame[] = [];
  private chatLog: ReplayChatLogEntry[] = [];
  private clockSec = 0;
  private accumSec = 0;
  private nextLogId = 1;
  private logVersion = 0;

  constructor(windowSec = REPLAY_WINDOW_SEC, sampleHz = REPLAY_SAMPLE_HZ) {
    this.windowSec = Math.max(5, windowSec);
    this.sampleIntervalSec = 1 / Math.max(2, sampleHz);
  }

  get currentClockSec(): number {
    return this.clockSec;
  }

  get frameCount(): number {
    return this.frames.length;
  }

  get chatLogVersion(): number {
    return this.logVersion;
  }

  /** Clears all recorded frames & chat entries (e.g. after Build Mode layout changes or Reset Layout). */
  clear(): void {
    this.frames = [];
    this.chatLog = [];
    this.clockSec = 0;
    this.accumSec = 0;
    this.logVersion += 1;
  }

  /**
   * Advances the recording clock during Live Mode and captures a snapshot whenever the
   * sample interval elapses (or immediately on the very first frame).
   */
  record(dt: number, buildFrame: (timeSec: number) => ReplayFrame): boolean {
    const safeDt = Math.max(0, Math.min(dt, 0.25));
    this.clockSec += safeDt;
    this.accumSec += safeDt;

    const shouldCapture = this.frames.length === 0 || this.accumSec >= this.sampleIntervalSec;
    if (!shouldCapture) return false;

    if (this.frames.length > 0) {
      this.accumSec = this.accumSec % this.sampleIntervalSec;
    } else {
      this.accumSec = 0;
    }

    this.frames.push(buildFrame(this.clockSec));
    this.pruneOld();
    return true;
  }

  /** Records a spoken dialogue bubble into the rolling 60-second clickable conversation log. */
  logSpeech(speakerId: string, speakerName: string, accentColor: string, text: string): void {
    const clean = text.trim();
    if (!clean) return;
    const prev = this.chatLog[this.chatLog.length - 1];
    if (
      prev &&
      prev.speakerId === speakerId &&
      prev.text === clean &&
      this.clockSec - prev.timeSec < 0.4
    ) {
      return;
    }
    this.chatLog.push({
      id: this.nextLogId++,
      timeSec: this.clockSec,
      speakerId,
      speakerName,
      accentColor,
      text: clean,
    });
    this.pruneOld();
    this.logVersion += 1;
  }

  private pruneOld(): void {
    const cutoff = this.clockSec - this.windowSec;
    let frameDrop = 0;
    while (frameDrop < this.frames.length - 1 && this.frames[frameDrop].timeSec < cutoff) {
      frameDrop += 1;
    }
    if (frameDrop > 0) {
      this.frames.splice(0, frameDrop);
    }

    let logDrop = 0;
    while (logDrop < this.chatLog.length && this.chatLog[logDrop].timeSec < cutoff) {
      logDrop += 1;
    }
    if (logDrop > 0) {
      this.chatLog.splice(0, logDrop);
      this.logVersion += 1;
    }
  }

  getTimeBounds(): { minSec: number; maxSec: number; durationSec: number } {
    if (this.frames.length === 0) {
      return { minSec: 0, maxSec: 0, durationSec: 0 };
    }
    const minSec = this.frames[0].timeSec;
    const maxSec = this.frames[this.frames.length - 1].timeSec;
    return {
      minSec,
      maxSec,
      durationSec: Math.max(0, maxSec - minSec),
    };
  }

  getLatestFrame(): ReplayFrame | null {
    return this.frames.length > 0 ? this.frames[this.frames.length - 1] : null;
  }

  getChatLog(): readonly ReplayChatLogEntry[] {
    return this.chatLog;
  }

  /**
   * Returns a smoothly interpolated 3D ReplayFrame at `targetSec` (clamped cleanly inside
   * the recorded `[minSec, maxSec]` window).
   */
  sampleAt(targetSec: number): ReplayFrame | null {
    const n = this.frames.length;
    if (n === 0) return null;
    if (n === 1 || targetSec <= this.frames[0].timeSec) {
      return this.frames[0];
    }
    if (targetSec >= this.frames[n - 1].timeSec) {
      return this.frames[n - 1];
    }

    // Binary search for the right frame pair [lo, lo+1] bracketing targetSec
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.frames[mid].timeSec <= targetSec) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const a = this.frames[lo];
    const b = this.frames[hi];
    const span = Math.max(1e-5, b.timeSec - a.timeSec);
    const t = Math.max(0, Math.min(1, (targetSec - a.timeSec) / span));
    const snap = t < 0.5 ? a : b;

    const agentIds = new Set<string>([...Object.keys(a.agents), ...Object.keys(b.agents)]);
    const blendedAgents: Record<string, ReplayAgentSnapshot> = {};
    for (const id of agentIds) {
      const aa = a.agents[id];
      const ab = b.agents[id];
      if (!aa && ab) {
        // Dynamic visitor arrived in frame B: include cleanly once past midpoint
        if (t >= 0.5) {
          blendedAgents[id] = { ...ab, position: { ...ab.position } };
        }
        continue;
      }
      if (aa && !ab) {
        // Dynamic visitor departed after frame A: include cleanly while before midpoint
        if (t < 0.5) {
          blendedAgents[id] = { ...aa, position: { ...aa.position } };
        }
        continue;
      }
      if (!aa || !ab) continue;

      const base = t < 0.5 ? aa : ab;
      const distSq =
        (ab.position.x - aa.position.x) ** 2 +
        (ab.position.y - aa.position.y) ** 2 +
        (ab.position.z - aa.position.z) ** 2;
      // Avoid smearing across large teleports/respawns (> 2.5m in 66ms)
      const smoothPos = aa.visible && ab.visible && distSq < 6.25;
      blendedAgents[id] = {
        ...base,
        position: smoothPos ? lerpVec3(aa.position, ab.position, t) : { ...base.position },
        yaw: smoothPos ? lerpAngle(aa.yaw, ab.yaw, t) : base.yaw,
        speed: lerp(aa.speed, ab.speed, t),
        leapHeight: lerp(aa.leapHeight, ab.leapHeight, t),
        leapProgress: lerpSentinelProgress(aa.leapProgress, ab.leapProgress, t),
        stepOverProgress: lerpSentinelProgress(aa.stepOverProgress, ab.stepOverProgress, t),
        scenePitch: lerp(aa.scenePitch, ab.scenePitch, t),
        sceneRoll: lerp(aa.sceneRoll, ab.sceneRoll, t),
        targetScale: lerp(aa.targetScale, ab.targetScale, t),
        kandyActionElapsed:
          aa.kandyAction === ab.kandyAction &&
          aa.kandyActionElapsed !== undefined &&
          ab.kandyActionElapsed !== undefined
            ? lerp(aa.kandyActionElapsed, ab.kandyActionElapsed, t)
            : base.kandyActionElapsed,
        miloActionElapsed:
          aa.miloAction === ab.miloAction &&
          aa.miloActionElapsed !== undefined &&
          ab.miloActionElapsed !== undefined
            ? lerp(aa.miloActionElapsed, ab.miloActionElapsed, t)
            : base.miloActionElapsed,
        catActionElapsed:
          aa.catAction === ab.catAction &&
          aa.catActionElapsed !== undefined &&
          ab.catActionElapsed !== undefined
            ? lerp(aa.catActionElapsed, ab.catActionElapsed, t)
            : base.catActionElapsed,
      };
    }

    const propMapB = new Map(b.props.map((p) => [p.id, p]));
    const blendedProps: ReplayPropSnapshot[] = a.props.map((pa) => {
      const pb = propMapB.get(pa.id);
      if (!pb) return { ...pa };
      if (pa.status === 'falling' && pb.status === 'falling') {
        const suppressed = t < 0.5 ? pa.suppressed : pb.suppressed;
        return {
          id: pa.id,
          status: 'falling',
          fallProgress: lerp(pa.fallProgress, pb.fallProgress, t),
          ...(suppressed ? { suppressed: true } : {}),
        };
      }
      return t < 0.5 ? { ...pa } : { ...pb };
    });

    const va = a.vfx;
    const vb = b.vfx;
    const vs = snap.vfx;
    const blendedVfx: ReplayVfxSnapshot = {
      ...vs,
      tpMessAmount: lerp(va.tpMessAmount, vb.tpMessAmount, t),
      magicMirrorGlow: lerp(va.magicMirrorGlow, vb.magicMirrorGlow, t),
      magicMirrorLacyOpacity: lerp(va.magicMirrorLacyOpacity, vb.magicMirrorLacyOpacity, t),
      redLaserOrigin: lerpOptVec3(va.redLaserOrigin, vb.redLaserOrigin, t),
      redLaserDot: lerpOptVec3(va.redLaserDot, vb.redLaserDot, t),
      birdPos: lerpOptVec3(va.birdPos, vb.birdPos, t),
      birdYaw:
        va.birdYaw !== undefined && vb.birdYaw !== undefined
          ? lerpAngle(va.birdYaw, vb.birdYaw, t)
          : vs.birdYaw,
      squirrelPos: lerpOptVec3(va.squirrelPos, vb.squirrelPos, t),
      squirrelYaw:
        va.squirrelYaw !== undefined && vb.squirrelYaw !== undefined
          ? lerpAngle(va.squirrelYaw, vb.squirrelYaw, t)
          : vs.squirrelYaw,
      billieCapturePos: lerpOptVec3(va.billieCapturePos, vb.billieCapturePos, t),
      tugRopePosA: lerpOptVec3(va.tugRopePosA, vb.tugRopePosA, t),
      tugRopePosB: lerpOptVec3(va.tugRopePosB, vb.tugRopePosB, t),
      policeLightPos: lerpOptVec3(va.policeLightPos, vb.policeLightPos, t),
      bmwRoofProgress: lerp(va.bmwRoofProgress, vb.bmwRoofProgress, t),
      washerDrumAngle:
        va.washerDrumAngle !== undefined && vb.washerDrumAngle !== undefined
          ? lerpAngle(va.washerDrumAngle, vb.washerDrumAngle, t)
          : vs.washerDrumAngle,
      miloCowerElapsed:
        va.miloCoweringUnderBlanket &&
        vb.miloCoweringUnderBlanket &&
        va.miloCowerElapsed !== undefined &&
        vb.miloCowerElapsed !== undefined
          ? lerp(va.miloCowerElapsed, vb.miloCowerElapsed, t)
          : vs.miloCowerElapsed,
    };

    return {
      timeSec: targetSec,
      agents: blendedAgents,
      bubbles: snap.bubbles,
      sleepBubbles: snap.sleepBubbles,
      props: blendedProps,
      vfx: blendedVfx,
    };
  }
}
