import type { AgentActivityState } from '../../sim/CharacterAgent';
import type { CarriedPropKind, KandyRoutineAction } from '../CharacterRig';

/**
 * Shared zero-allocation pose context passed to modular human GLB pose evaluators.
 * All bone setters automatically apply the active smooth `actionBlend` envelope (0..1)
 * so every routine transitions cleanly into and out of locomotion/sit clips without popping.
 */
export interface HumanPoseContext {
  readonly action: KandyRoutineAction;
  readonly t: number;
  readonly elapsed: number;
  readonly state: AgentActivityState;
  readonly targetClip: string;
  readonly carriedItem: CarriedPropKind;
  readonly lunchSipBeat: boolean;
  readonly restHipsCharPos: { readonly x: number; readonly y: number; readonly z: number };
  setBoneCharPose(
    boneName: string,
    rx: number,
    ry: number,
    rz: number,
    weight?: number,
    isArm?: boolean
  ): void;
  addBoneCharDelta(boneName: string, dx: number, dy: number, dz: number): void;
  setHipsCharPosition(x: number, y: number, z: number, weight?: number): void;
  straightenLeftWrist(): void;
  straightenRightWrist(): void;
}

export type HumanPoseEvaluator = (ctx: HumanPoseContext) => boolean | void;
