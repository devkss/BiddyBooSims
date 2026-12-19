import * as THREE from 'three';
import { evaluateFeatherPlayCycle } from '../models/householdProps';
import type { HumanPoseContext, HumanPoseEvaluator } from './types';

function evaluatePhonePocketTransition(ctx: HumanPoseContext, isPullOut: boolean): void {
  const { t, state } = ctx;
  const dur = isPullOut ? 1.1 : 1.0;
  const raw = THREE.MathUtils.clamp(t / dur, 0, 1);
  const prog = isPullOut ? raw : 1 - raw;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const seated = state === 'sitting';

  if (seated) {
    ctx.setBoneCharPose('Spine', 0.04, 0, 0, 0.94);
    ctx.setBoneCharPose('Spine1', 0.06, -0.04 * (1 - prog), -0.03 * (1 - prog), 0.94);
    ctx.setBoneCharPose('Spine2', 0.04, 0, 0, 0.94);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    const leftRaise = prog > 0.55 ? smooth((prog - 0.55) / 0.45) : 0;
    ctx.setBoneCharPose(
      'LeftArm',
      THREE.MathUtils.lerp(-0.34, -0.44, leftRaise),
      THREE.MathUtils.lerp(0, -0.1, leftRaise),
      THREE.MathUtils.lerp(0.12, -0.06, leftRaise),
      0.95,
      true
    );
    ctx.setBoneCharPose(
      'LeftForeArm',
      THREE.MathUtils.lerp(-1.18, -1.82, leftRaise),
      THREE.MathUtils.lerp(0, -0.22, leftRaise),
      THREE.MathUtils.lerp(-0.18, -0.24, leftRaise),
      0.95,
      true
    );
    ctx.straightenLeftWrist();
  }

  if (prog < 0.35) {
    const r = smooth(prog / 0.35);
    if (!seated) {
      ctx.addBoneCharDelta('Spine1', 0.04 * r, -0.05 * r, -0.04 * r);
      ctx.addBoneCharDelta('Head', 0.12 * r, -0.1 * r, 0);
    } else {
      ctx.setBoneCharPose('Neck', 0.06 * r, -0.06 * r, 0, 0.94);
      ctx.setBoneCharPose('Head', 0.1 * r, -0.1 * r, 0, 0.94);
    }
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(seated ? -0.24 : -0.08, seated ? -0.14 : 0.14, r),
      0,
      THREE.MathUtils.lerp(-0.1, -0.22, r),
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(seated ? -0.82 : -0.24, seated ? -0.62 : -0.62, r),
      0,
      THREE.MathUtils.lerp(0.06, 0.18, r),
      1,
      true
    );
  } else if (prog < 0.6) {
    const e = smooth((prog - 0.35) / 0.25);
    if (!seated) {
      ctx.addBoneCharDelta(
        'Spine1',
        THREE.MathUtils.lerp(0.04, 0.06, e),
        THREE.MathUtils.lerp(-0.05, 0, e),
        THREE.MathUtils.lerp(-0.04, 0, e)
      );
      ctx.addBoneCharDelta(
        'Head',
        THREE.MathUtils.lerp(0.12, 0.2, e),
        THREE.MathUtils.lerp(-0.1, 0, e),
        0
      );
    } else {
      ctx.setBoneCharPose(
        'Neck',
        THREE.MathUtils.lerp(0.06, 0.12, e),
        THREE.MathUtils.lerp(-0.06, 0, e),
        0,
        0.94
      );
      ctx.setBoneCharPose(
        'Head',
        THREE.MathUtils.lerp(0.1, 0.18, e),
        THREE.MathUtils.lerp(-0.1, 0, e),
        0,
        0.94
      );
    }
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(seated ? -0.14 : 0.14, -0.34, e),
      0,
      THREE.MathUtils.lerp(-0.22, -0.1, e),
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.62, -1.36, e),
      THREE.MathUtils.lerp(0, 0.16, e),
      THREE.MathUtils.lerp(0.18, 0.22, e),
      1,
      true
    );
  } else {
    const l = smooth((prog - 0.6) / 0.4);
    if (!seated) {
      ctx.addBoneCharDelta('Spine1', 0.06 + 0.02 * l, 0, 0);
      ctx.addBoneCharDelta('Neck', 0.14 * l, 0, 0);
      ctx.addBoneCharDelta('Head', 0.2 + 0.12 * l, 0, 0);
    } else {
      ctx.setBoneCharPose('Neck', THREE.MathUtils.lerp(0.12, 0.19, l), 0, 0, 0.94);
      ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(0.18, 0.24, l), 0, 0, 0.95);
    }
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.34, seated ? -0.52 : -0.46, l),
      THREE.MathUtils.lerp(0, 0.12, l),
      THREE.MathUtils.lerp(-0.1, 0.08, l),
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-1.36, seated ? -2.08 : -1.96, l),
      THREE.MathUtils.lerp(0.16, 0.26, l),
      THREE.MathUtils.lerp(0.22, 0.28, l),
      1,
      true
    );
  }
  ctx.straightenRightWrist();
}

function evaluateVrHeadsetTransition(ctx: HumanPoseContext, isPutOn: boolean): void {
  const { t } = ctx;
  const dur = isPutOn ? 2.4 : 2.1;
  const raw = THREE.MathUtils.clamp(t / dur, 0, 1);
  const prog = isPutOn ? raw : 1 - raw;
  const smooth = (x: number) => x * x * (3 - 2 * x);

  if (prog < 0.48) {
    const a = smooth(prog / 0.48);
    ctx.addBoneCharDelta('Spine1', -0.04 * a, 0, 0);
    ctx.setBoneCharPose('Head', -0.16 * a, 0, 0, 0.9);
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.48, -1.36, a), 0, THREE.MathUtils.lerp(0.04, 0.34, a), 1, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-1.18, -1.98, a), 0, THREE.MathUtils.lerp(-0.08, -0.26, a), 1, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.48, -1.36, a), 0, THREE.MathUtils.lerp(-0.04, -0.34, a), 1, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-1.18, -1.98, a), 0, THREE.MathUtils.lerp(0.08, 0.26, a), 1, true);
  } else if (prog < 0.72) {
    const s = smooth((prog - 0.48) / 0.24);
    const settle = Math.sin(s * Math.PI);
    ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(-0.16, 0.04, s), 0, 0, 0.92);
    ctx.setBoneCharPose('LeftArm', -1.36 - settle * 0.08, 0, 0.38, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.98 - settle * 0.36, 0, -0.32, 1, true);
    ctx.setBoneCharPose('RightArm', -1.36 - settle * 0.08, 0, -0.38, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.98 - settle * 0.36, 0, 0.32, 1, true);
  } else {
    const d = smooth((prog - 0.72) / 0.28);
    ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(0.04, 0.0, d), Math.sin(d * Math.PI) * 0.14, 0, 0.9);
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-1.36, -0.58, d), 0, THREE.MathUtils.lerp(0.38, 0.14, d), 1, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-1.98, -1.58, d), 0, THREE.MathUtils.lerp(-0.32, -0.06, d), 1, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-1.36, -0.58, d), 0, THREE.MathUtils.lerp(-0.38, -0.14, d), 1, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-1.98, -1.58, d), 0, THREE.MathUtils.lerp(0.32, 0.06, d), 1, true);
  }
  ctx.straightenLeftWrist();
  ctx.straightenRightWrist();
}

export const HUMAN_LEISURE_POSES: Partial<Record<string, HumanPoseEvaluator>> = {
  spray_bottle(ctx) {
    const pump = Math.sin(ctx.t * 16.0) * 0.08;
    ctx.addBoneCharDelta('Spine1', 0.12, 0, 0);
    ctx.addBoneCharDelta('Head', 0.22, 0, 0);
    ctx.setBoneCharPose('RightArm', -0.92 + pump, 0.08, -0.06, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.25 - pump * 0.5, 0.04, 0, 1, true);
  },

  laser_pointer(ctx) {
    const { t } = ctx;
    ctx.addBoneCharDelta('Spine1', 0.08, 0, 0);
    ctx.addBoneCharDelta('Head', 0.16, Math.sin(t * 2.2) * 0.22, 0);
    ctx.setBoneCharPose(
      'RightArm',
      -0.84 + Math.sin(t * 2.1) * 0.14,
      Math.sin(t * 2.6) * 0.32,
      -0.08,
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      -1.15 + Math.cos(t * 2.8) * 0.12,
      Math.sin(t * 2.6) * 0.38,
      0,
      1,
      true
    );
  },

  feather_tease(ctx) {
    const { t } = ctx;
    const { teaseSweep, baitAmt, whipAwayAmt } = evaluateFeatherPlayCycle(t);
    const figure8Lift = Math.cos(t * 9.8) * 0.07 * (1 - baitAmt) * (1 - whipAwayAmt);
    const baitJitter = Math.sin(t * 18.0) * 0.09 * baitAmt;

    ctx.setBoneCharPose('Spine', 0.07 - whipAwayAmt * 0.06, teaseSweep * 0.04, 0, 0.92);
    ctx.setBoneCharPose('Spine1', 0.12 - whipAwayAmt * 0.09, teaseSweep * 0.06, 0, 0.92);
    ctx.setBoneCharPose('Neck', 0.08 - whipAwayAmt * 0.08, teaseSweep * 0.06, 0, 0.92);
    ctx.setBoneCharPose(
      'Head',
      0.26 - whipAwayAmt * 0.24,
      teaseSweep * 0.14 + whipAwayAmt * 0.1,
      -whipAwayAmt * 0.06,
      0.95
    );
    ctx.setBoneCharPose('LeftArm', -0.18, 0, 0.14, 0.9, true);
    ctx.setBoneCharPose('LeftForeArm', -0.46, -0.06, 0.08, 0.9, true);

    const baseArmX = THREE.MathUtils.lerp(-0.66, -0.52, baitAmt);
    const baseForeX = THREE.MathUtils.lerp(-1.14, -0.88, baitAmt);
    const rArmX = THREE.MathUtils.lerp(baseArmX + figure8Lift, -1.16, whipAwayAmt);
    const rArmY = teaseSweep * 0.24 * (1 - whipAwayAmt * 0.5) + whipAwayAmt * 0.24;
    const rArmZ = THREE.MathUtils.lerp(-0.12, -0.26, whipAwayAmt);
    const rForeX = THREE.MathUtils.lerp(baseForeX - figure8Lift * 1.4, -1.78, whipAwayAmt);
    const rForeY =
      (teaseSweep * 0.44 + baitJitter) * (1 - whipAwayAmt * 0.4) + whipAwayAmt * 0.34;

    ctx.setBoneCharPose('RightArm', rArmX, rArmY, rArmZ, 1, true);
    ctx.setBoneCharPose('RightForeArm', rForeX, rForeY, -whipAwayAmt * 0.1, 1, true);
    ctx.straightenRightWrist();
  },

  belly_rub(ctx) {
    const { t } = ctx;
    const rub = Math.sin(t * 14.0);
    const sway = Math.sin(t * 3.8);
    ctx.setHipsCharPosition(0, 0.56, 0, 1);
    ctx.setBoneCharPose('Spine', 0.56, sway * 0.04, 0, 1);
    ctx.setBoneCharPose('Spine1', 0.66, sway * 0.05, 0, 1);
    ctx.setBoneCharPose('Head', 0.44, sway * 0.08, 0, 1);
    ctx.setBoneCharPose('LeftUpLeg', -1.32, 0, 0.16, 1);
    ctx.setBoneCharPose('LeftLeg', 0.04, 0, 0, 1);
    ctx.setBoneCharPose('RightUpLeg', 0.34, 0, -0.14, 1);
    ctx.setBoneCharPose('RightLeg', 1.62, 0, 0, 1);
    ctx.setBoneCharPose('LeftArm', -0.24 + rub * 0.1, 0.14, -0.14, 1, true);
    ctx.setBoneCharPose('RightArm', -0.24 - rub * 0.1, -0.14, 0.14, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.34 - rub * 0.14, -0.18, -0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.34 + rub * 0.14, 0.18, 0.12, 1, true);
  },

  comfort_milo(ctx) {
    const { t } = ctx;
    const patCycle = (t % 1.6) / 1.6;
    const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
    const patPress =
      patCycle < 0.45
        ? ease(patCycle / 0.45)
        : patCycle < 0.58
          ? 1.0
          : 1.0 - ease((patCycle - 0.58) / 0.42);
    const warmSway = Math.sin(t * 2.1);

    ctx.setHipsCharPosition(0, 0.5, 0, 1);
    ctx.setBoneCharPose('Spine', 0.94 + patPress * 0.06, warmSway * 0.025, 0, 1);
    ctx.setBoneCharPose('Spine1', 1.02 + patPress * 0.06, warmSway * 0.035, 0, 1);
    ctx.setBoneCharPose('Spine2', 0.96 + patPress * 0.05, warmSway * 0.025, 0, 1);
    ctx.setBoneCharPose('Neck', 0.42 + patPress * 0.03, warmSway * 0.03, 0, 1);
    ctx.setBoneCharPose('Head', 0.52 + patPress * 0.04, warmSway * 0.05, warmSway * 0.03, 1);
    ctx.setBoneCharPose('LeftUpLeg', -1.64, 0, 0.22, 1);
    ctx.setBoneCharPose('LeftLeg', 0.04, 0, 0, 1);
    ctx.setBoneCharPose('LeftFoot', 0.0, 0, 0, 1);
    ctx.setBoneCharPose('RightUpLeg', 0.32, 0, -0.14, 1);
    ctx.setBoneCharPose('RightLeg', 1.62, 0, 0, 1);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', -0.22, 0.06, 0.06, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.52, -0.06, -0.04, 1, true);
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.42, -0.54, patPress),
      -0.06,
      0.22,
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.84, -0.26, patPress),
      0.08,
      0.12,
      1,
      true
    );
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  play_arcade(ctx) {
    const { t } = ctx;
    const stick = Math.sin(t * 11.5);
    const mash = Math.sin(t * 22.0);
    ctx.addBoneCharDelta('Spine1', 0.11 + Math.sin(t * 3.8) * 0.03, Math.sin(t * 2.6) * 0.04, 0);
    ctx.addBoneCharDelta('Head', 0.08, Math.sin(t * 3.1) * 0.07, 0);
    ctx.setBoneCharPose('LeftArm', -0.68 + stick * 0.06, 0.12, -0.14, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.24 + stick * 0.12, -0.14, -0.18, 1, true);
    ctx.setBoneCharPose('RightArm', -0.66 - mash * 0.04, -0.12, 0.14, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.22 + mash * 0.09, 0.14, 0.18, 1, true);
  },

  arcade_cheer(ctx) {
    const { t } = ctx;
    const pump = Math.sin(t * 10.5);
    ctx.addBoneCharDelta('Spine1', -0.08, 0, 0);
    ctx.addBoneCharDelta('Head', -0.12 + pump * 0.05, Math.sin(t * 4.0) * 0.08, 0);
    ctx.setBoneCharPose('LeftArm', -2.55 + pump * 0.16, 0.12, -0.26, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -2.85 + pump * 0.22, 0, -0.18, 1, true);
    ctx.setBoneCharPose('RightArm', -2.55 - pump * 0.16, -0.12, 0.26, 1, true);
    ctx.setBoneCharPose('RightForeArm', -2.85 - pump * 0.22, 0, 0.18, 1, true);
  },

  arcade_moan(ctx) {
    // FK-calibrated disappointed forehead facepalm: right palm pressed directly on brow + slow head shake!
    const { t } = ctx;
    const shake = Math.sin(t * 6.5);
    ctx.addBoneCharDelta('Spine1', 0.16, 0, 0);
    ctx.addBoneCharDelta('Head', 0.2, shake * 0.16, 0);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', -0.24, 0, 0.14, 0.9, true);
    ctx.setBoneCharPose('LeftForeArm', -0.68, -0.1, -0.12, 0.9, true);
    ctx.setBoneCharPose('RightArm', -1.34, 0, 0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', -3.16, 0.14, 0.44 + shake * 0.04, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  /** V2.59 Quick Win: Relaxed seated keyboard typing + periodic mouse glide at the PC Pedestal Desk! */
  pc_typing(ctx) {
    const { t } = ctx;
    // 4.2s work cycle: 0..2.9s brisk alternating typing -> 2.9..4.2s right-hand mouse glide & screen scan!
    const cycle = t % 4.2;
    const mousePhase = cycle >= 2.9 ? Math.sin(((cycle - 2.9) / 1.3) * Math.PI) : 0;
    const typeActive = 1 - mousePhase;
    const keyL = Math.sin(t * 14.5) * 0.06 * typeActive;
    const keyR = Math.sin(t * 16.8 + 1.3) * 0.06 * typeActive;
    const mouseSweep = Math.sin(t * 5.2) * 0.09 * mousePhase;

    ctx.setBoneCharPose('Spine', 0.04, 0, 0, 0.94);
    ctx.setBoneCharPose('Spine1', 0.07 + Math.sin(t * 1.4) * 0.012, 0, 0, 0.94);
    ctx.setBoneCharPose('Spine2', 0.04, 0, 0, 0.94);
    ctx.setBoneCharPose('Neck', 0.04, 0, 0, 0.92);
    ctx.setBoneCharPose(
      'Head',
      0.06 + Math.sin(t * 0.9) * 0.025,
      Math.sin(t * 1.15) * 0.07,
      0,
      0.94
    );
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Elbows tucked naturally near ribs, forearms raised to desk height with palms pronated DOWN over keyboard & mouse!
    ctx.setBoneCharPose('LeftArm', -0.26 + keyL * 0.35, 0.06, 0.1, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.56 + keyL, -1.18, -0.18, 1, true);
    ctx.setBoneCharPose(
      'RightArm',
      -0.26 + keyR * 0.35,
      -0.06 - mousePhase * 0.12 + mouseSweep,
      -0.1 - mousePhase * 0.08,
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      -1.56 + keyR + mousePhase * 0.06,
      1.18 - mouseSweep * 0.35,
      0.18 - mousePhase * 0.18,
      1,
      true
    );
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  read_book(ctx) {
    const { t } = ctx;
    const cycle = t % 3.8;
    const flip = cycle < 0.65 ? Math.sin((cycle / 0.65) * Math.PI) : 0;
    ctx.setBoneCharPose('Spine', 0.03, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine1', 0.05, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine2', 0.04, 0, 0, 0.95);
    ctx.setBoneCharPose('Neck', 0.12, 0, 0, 0.94);
    ctx.setBoneCharPose(
      'Head',
      0.28 + Math.sin(t * 1.1) * 0.03,
      Math.sin(t * 0.85) * 0.06,
      0,
      0.95
    );
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.9);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.9);
    ctx.setBoneCharPose('LeftArm', -0.42, 0, 0.06, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.68, 0, -0.34, 1, true);
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.42, -0.52, flip),
      0,
      THREE.MathUtils.lerp(-0.06, 0.08, flip),
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-1.68, -1.86, flip),
      0,
      THREE.MathUtils.lerp(0.34, 0.62, flip),
      1,
      true
    );
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  phone_pull_out(ctx) {
    evaluatePhonePocketTransition(ctx, true);
  },

  phone_put_away(ctx) {
    evaluatePhonePocketTransition(ctx, false);
  },

  phone_doom_scroll(ctx) {
    const { t, state } = ctx;
    const seated = state === 'sitting';
    const walking = state === 'walking';
    const scrollCycle = (t % 1.95) / 1.95;
    const thumbFlick =
      scrollCycle >= 0.72 && scrollCycle < 0.9
        ? Math.sin(((scrollCycle - 0.72) / 0.18) * Math.PI)
        : 0;
    const reactCycle = (t % 6.5) / 6.5;
    const headReactionYaw =
      reactCycle >= 0.65 && reactCycle < 0.88
        ? Math.sin(((reactCycle - 0.65) / 0.23) * Math.PI * 3) * 0.09
        : Math.sin(t * 0.7) * 0.025;
    const glanceCycle = (t % 4.6) / 4.6;
    const walkGlanceUp =
      walking && glanceCycle >= 0.78 && glanceCycle < 0.94
        ? Math.sin(((glanceCycle - 0.78) / 0.16) * Math.PI)
        : 0;
    const microSway = Math.sin(t * 1.15);

    if (seated) {
      ctx.setBoneCharPose('Spine', 0.06 + microSway * 0.015, 0, microSway * 0.015, 0.94);
      ctx.setBoneCharPose('Spine1', 0.09 + microSway * 0.015, 0, 0, 0.94);
      ctx.setBoneCharPose('Spine2', 0.05, 0, 0, 0.94);
      ctx.setBoneCharPose('Neck', 0.19, 0, 0, 0.94);
      ctx.setBoneCharPose('Head', 0.24 + thumbFlick * 0.025, headReactionYaw, 0.02 * microSway, 0.95);
      ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('RightArm', -0.52 + microSway * 0.02, 0.12, 0.08, 1, true);
      ctx.setBoneCharPose('RightForeArm', -2.08 + thumbFlick * 0.09, 0.26, 0.28 + thumbFlick * 0.05, 1, true);
      ctx.setBoneCharPose('LeftArm', -0.44 - microSway * 0.015, -0.1, -0.06, 0.96, true);
      ctx.setBoneCharPose('LeftForeArm', -1.82 + thumbFlick * 0.02, -0.22, -0.24, 0.96, true);
      ctx.straightenLeftWrist();
      ctx.straightenRightWrist();
    } else {
      ctx.addBoneCharDelta('Spine1', 0.07, 0, 0);
      ctx.setBoneCharPose('Neck', 0.21 - walkGlanceUp * 0.12, 0, 0, 0.9);
      ctx.setBoneCharPose('Head', 0.27 - walkGlanceUp * 0.22 + thumbFlick * 0.02, headReactionYaw, 0, 0.92);
      ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('RightArm', -0.46 + microSway * 0.02, 0.12, 0.08, 1, true);
      ctx.setBoneCharPose('RightForeArm', -1.96 + thumbFlick * 0.09, 0.24, 0.26 + thumbFlick * 0.05, 1, true);
      if (walking) {
        ctx.setBoneCharPose('LeftArm', -0.14 + Math.sin(t * 4.2) * 0.08, 0, 0.08, 0.55, true);
        ctx.setBoneCharPose('LeftForeArm', -0.42, 0, 0, 0.55, true);
      } else {
        ctx.setBoneCharPose('LeftArm', -0.34, -0.08, -0.04, 0.9, true);
        ctx.setBoneCharPose('LeftForeArm', -1.58, -0.18, -0.2, 0.9, true);
        ctx.straightenLeftWrist();
      }
      ctx.straightenRightWrist();
    }
  },

  vr_put_on(ctx) {
    evaluateVrHeadsetTransition(ctx, true);
  },

  vr_take_off(ctx) {
    evaluateVrHeadsetTransition(ctx, false);
  },

  vr_play(ctx) {
    const { t, restHipsCharPos } = ctx;
    const cycle = t % 12.0;
    const smooth = (x: number) => x * x * (3 - 2 * x);

    let hipDrop = 0.04;
    let hipSwayX = 0;
    let kneeFlex = 0.22;
    let torsoPitch = 0.06;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0;
    let headYaw = 0;
    let lArmX = -0.6;
    let lArmZ = 0.14;
    let lForeX = -1.6;
    let lForeZ = -0.08;
    let rArmX = -0.6;
    let rArmZ = -0.14;
    let rForeX = -1.6;
    let rForeZ = 0.08;

    if (cycle < 4.5) {
      const beat = cycle * 3.6;
      const rSwing = Math.sin(beat);
      const lSwing = Math.sin(beat + Math.PI);
      const bounce = Math.abs(Math.sin(beat));
      hipSwayX = Math.sin(beat * 0.5) * 0.045;
      kneeFlex = 0.24 + bounce * 0.14;
      torsoPitch = 0.09;
      torsoYaw = (rSwing - lSwing) * 0.14;
      torsoRoll = Math.sin(beat * 0.5) * 0.06;
      headPitch = -0.04 + Math.sin(beat * 0.5) * 0.05;
      headYaw = torsoYaw * 0.9;

      rArmX = -0.95 - rSwing * 0.68;
      rArmZ = -0.26 - Math.max(0, rSwing) * 0.24;
      rForeX = -1.45 - rSwing * 0.72;
      rForeZ = 0.16 - rSwing * 0.22;

      lArmX = -0.95 - lSwing * 0.68;
      lArmZ = 0.26 + Math.max(0, lSwing) * 0.24;
      lForeX = -1.45 - lSwing * 0.72;
      lForeZ = -0.16 + lSwing * 0.22;
    } else if (cycle < 8.0) {
      const u = (cycle - 4.5) / 3.5;
      const scanYaw = Math.sin(u * Math.PI * 2.0) * 0.42;
      const scanPitch = -0.14 * Math.sin(u * Math.PI);
      const recoil =
        (u > 0.28 && u < 0.38) || (u > 0.62 && u < 0.72)
          ? Math.sin(((u > 0.5 ? u - 0.62 : u - 0.28) / 0.1) * Math.PI)
          : 0;
      const leftReach = Math.sin(Math.min(1, Math.max(0, (u - 0.15) / 0.7)) * Math.PI);

      hipSwayX = scanYaw * 0.07;
      kneeFlex = 0.18;
      torsoPitch = 0.05;
      torsoYaw = scanYaw * 0.48;
      headYaw = scanYaw * 0.95;
      headPitch = scanPitch;

      rArmX = -1.38 - recoil * 0.14;
      rArmZ = -0.08 + scanYaw * 0.18;
      rForeX = -1.52 - recoil * 0.2;
      rForeZ = 0.06;

      lArmX = THREE.MathUtils.lerp(-0.58, -1.24, leftReach);
      lArmZ = THREE.MathUtils.lerp(0.16, 0.22, leftReach);
      lForeX = THREE.MathUtils.lerp(-1.62, -1.78, leftReach);
      lForeZ = -0.14;
    } else {
      const u = (cycle - 8.0) / 4.0;
      if (u < 0.68) {
        const duckPhase = u / 0.68;
        const duck =
          duckPhase < 0.25
            ? smooth(duckPhase / 0.25)
            : duckPhase < 0.72
              ? 1
              : 1 - smooth((duckPhase - 0.72) / 0.28);
        const dodgeLean = Math.sin(duckPhase * Math.PI) * 0.16;
        hipSwayX = dodgeLean * 0.45;
        kneeFlex = 0.22 + duck * 0.85;
        torsoPitch = 0.06 + duck * 0.28;
        torsoRoll = dodgeLean;
        torsoYaw = -dodgeLean * 0.5;
        headPitch = -0.18 * duck;
        headYaw = dodgeLean * 0.8;

        lArmX = THREE.MathUtils.lerp(-0.62, -1.12, duck);
        lArmZ = THREE.MathUtils.lerp(0.16, 0.26, duck);
        lForeX = THREE.MathUtils.lerp(-1.6, -2.32, duck);
        lForeZ = -0.22;
        rArmX = THREE.MathUtils.lerp(-0.62, -1.12, duck);
        rArmZ = THREE.MathUtils.lerp(-0.16, -0.26, duck);
        rForeX = THREE.MathUtils.lerp(-1.6, -2.32, duck);
        rForeZ = 0.22;
      } else {
        const v = (u - 0.68) / 0.32;
        const pump = Math.sin(v * Math.PI * 2.0) * 0.5 + 0.5;
        const rise = Math.sin(v * Math.PI);
        kneeFlex = 0.12;
        torsoPitch = -0.04 * rise;
        headPitch = -0.12 * rise;
        lArmX = -1.55 - pump * 0.38;
        lArmZ = 0.52;
        lForeX = -1.85 - pump * 0.32;
        lForeZ = -0.04;
        rArmX = -1.55 - pump * 0.38;
        rArmZ = -0.52;
        rForeX = -1.85 - pump * 0.32;
        rForeZ = 0.04;
      }
    }

    const thighAng = kneeFlex * 0.68;
    const shinAng = kneeFlex * 0.58;
    hipDrop = Math.min(0.165, 0.39 * (1 - Math.cos(thighAng)) + 0.39 * (1 - Math.cos(shinAng)));

    ctx.setHipsCharPosition(
      restHipsCharPos.x + hipSwayX,
      restHipsCharPos.y - hipDrop,
      restHipsCharPos.z,
      1
    );
    ctx.setBoneCharPose('LeftUpLeg', -thighAng, 0, 0.08, 0.92);
    ctx.setBoneCharPose('LeftLeg', thighAng + shinAng, 0, 0, 0.92);
    ctx.setBoneCharPose('RightUpLeg', -thighAng, 0, -0.08, 0.92);
    ctx.setBoneCharPose('RightLeg', thighAng + shinAng, 0, 0, 0.92);
    ctx.setBoneCharPose('Spine', torsoPitch * 0.45, torsoYaw * 0.4, torsoRoll * 0.45, 0.94);
    ctx.setBoneCharPose('Spine1', torsoPitch * 0.55, torsoYaw * 0.6, torsoRoll * 0.55, 0.94);
    ctx.setBoneCharPose('Spine2', torsoPitch * 0.25, torsoYaw * 0.35, 0, 0.92);
    ctx.setBoneCharPose('Neck', headPitch * 0.35, headYaw * 0.35, 0, 0.94);
    ctx.setBoneCharPose('Head', headPitch, headYaw, torsoRoll * 0.3, 0.96);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', lArmX, 0, lArmZ, 1, true);
    ctx.setBoneCharPose('LeftForeArm', lForeX, 0, lForeZ, 1, true);
    ctx.setBoneCharPose('RightArm', rArmX, 0, rArmZ, 1, true);
    ctx.setBoneCharPose('RightForeArm', rForeX, 0, rForeZ, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
