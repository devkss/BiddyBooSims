import * as THREE from 'three';
import type { HumanPoseEvaluator } from './types';

export const HUMAN_KITCHEN_POSES: Partial<Record<string, HumanPoseEvaluator>> = {
  fill_kettle(ctx) {
    const { t } = ctx;
    ctx.addBoneCharDelta('Spine1', 0.1, 0, 0);
    ctx.addBoneCharDelta('Head', 0.16, 0, 0);
    ctx.setBoneCharPose('RightArm', -0.82, 0.08, -0.06, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.22, 0.06, 0, 1, true);
    const tapReach = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) : 0;
    ctx.setBoneCharPose('LeftArm', -0.42 - tapReach * 0.5, 0, 0.08, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.92 - tapReach * 0.35, 0, 0, 1, true);
  },

  drink_coffee(ctx) {
    if (ctx.targetClip === 'stand_drink' || ctx.targetClip === 'sit_drink') return false;
    const { t, state } = ctx;
    const SIP_CYCLE = 2.5;
    const phase = (t % SIP_CYCLE) / SIP_CYCLE;
    const smooth = (x: number) => x * x * (3 - 2 * x);
    let lift = 0;
    if (phase < 0.34) lift = smooth(phase / 0.34);
    else if (phase < 0.54) lift = 1;
    else if (phase < 0.86) lift = 1 - smooth((phase - 0.54) / 0.32);

    const restUpperX = state === 'sitting' ? -0.34 : -0.26;
    const restForeX = state === 'sitting' ? -1.18 : -1.05;
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(restUpperX, -1.12, lift),
      THREE.MathUtils.lerp(0, 0.22, lift),
      THREE.MathUtils.lerp(-0.12, 0.18, lift),
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(restForeX, -2.25, lift),
      THREE.MathUtils.lerp(0.08, 0.34, lift),
      THREE.MathUtils.lerp(0, 0.3, lift),
      1,
      true
    );
    if (lift > 0.05) {
      ctx.addBoneCharDelta('Head', -0.09 * lift, 0, 0);
    }
  },

  reach_high_cupboard(ctx) {
    // Reaching gracefully up to head-height oak wall cupboard for cereal box, bowl, or plate!
    const lift = Math.sin(Math.min(1, ctx.t / 0.65) * Math.PI * 0.5);
    ctx.addBoneCharDelta('Spine1', -0.06 * lift, 0, 0);
    ctx.addBoneCharDelta('Head', -0.24 * lift, 0, 0);
    ctx.setBoneCharPose('RightArm', -0.4 - lift * 1.85, -0.06, 0.14, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.65 - lift * 0.25, 0.06, 0.08, 1, true);
  },

  reach_low_cupboard(ctx) {
    // Bending neatly toward floor-level oak base cupboard for frying pan!
    const bend = Math.sin(Math.min(1, ctx.t / 0.6) * Math.PI * 0.5);
    ctx.addBoneCharDelta('Spine1', 0.44 * bend, 0, 0);
    ctx.addBoneCharDelta('Head', 0.26 * bend, 0, 0);
    ctx.setBoneCharPose('RightArm', -0.78 * bend, 0, 0.08, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.42 * bend, 0, 0, 1, true);
    ctx.setBoneCharPose('LeftArm', -0.32 * bend, 0, -0.14, 1, true);
  },

  cook_hob(ctx) {
    // Standing at stove gently stirring/shaking sausages & eggs in frying pan!
    const { t } = ctx;
    const stir = Math.sin(t * 6.4);
    ctx.addBoneCharDelta('Spine1', 0.12, 0, 0);
    ctx.addBoneCharDelta('Head', 0.24, Math.sin(t * 1.4) * 0.06, 0);
    ctx.setBoneCharPose('RightArm', -0.64 + stir * 0.07, -0.12, 0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.2 + stir * 0.14, 0.14, 0.1, 1, true);
    ctx.setBoneCharPose('LeftArm', -0.52, 0.14, -0.14, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.08, -0.12, -0.1, 1, true);
  },

  eat_meal(ctx) {
    // Sims-4 seated eating cycle (3.2s): Left hand holds Cereal Bowl or Breakfast/Dinner Plate DEAD-CENTER
    // & strictly level right in front of Kandy; Right hand scoops & lifts straight to center lips!
    const { t } = ctx;
    const EAT_CYCLE = 3.2;
    const phase = (t % EAT_CYCLE) / EAT_CYCLE;
    const smooth = (x: number) => x * x * (3 - 2 * x);
    let lift = 0;
    let scoopDip = 0;
    let chewNod = 0;
    if (phase < 0.28) {
      scoopDip = Math.sin((phase / 0.28) * Math.PI);
    } else if (phase < 0.44) {
      lift = smooth((phase - 0.28) / 0.16);
    } else if (phase < 0.58) {
      lift = 1;
    } else if (phase < 0.76) {
      lift = 1 - smooth((phase - 0.58) / 0.18);
    } else {
      chewNod = Math.sin(((phase - 0.76) / 0.24) * Math.PI * 4) * 0.035;
    }

    ctx.setBoneCharPose('Spine', 0.03, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine1', 0.04 + (1 - lift) * 0.03, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine2', 0.03, 0, 0, 0.95);
    ctx.setBoneCharPose('Neck', 0.04 + (1 - lift) * 0.04, 0, 0, 0.94);
    ctx.setBoneCharPose(
      'Head',
      0.08 + (1 - lift) * 0.14 + chewNod,
      Math.sin(t * 0.85) * 0.04,
      0,
      0.95
    );
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.9);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.9);

    ctx.setBoneCharPose('LeftArm', -0.34, 0, 0.04, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.52, 0, -0.58, 1, true);
    ctx.straightenLeftWrist();

    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.45, -0.85, lift),
      0,
      THREE.MathUtils.lerp(-0.2, 0.0, lift),
      1,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-1.6 + scoopDip * 0.08, -3.05, lift),
      0,
      THREE.MathUtils.lerp(0.55, 0.4, lift),
      1,
      true
    );
    ctx.straightenRightWrist();
  },

  eat_lunch(ctx) {
    // Seated Lunch at Round Oak Pedestal Table (6.4s 2-beat cycle: sandwich bite <-> coffee sip)
    const { t, lunchSipBeat } = ctx;
    const BEAT = 3.2;
    const beatLocal = t % BEAT;
    const phase = beatLocal / BEAT;
    const smooth = (x: number) => x * x * (3 - 2 * x);
    let lift = 0;
    let chewNod = 0;
    if (phase >= 0.16 && phase < 0.36) {
      lift = smooth((phase - 0.16) / 0.2);
    } else if (phase >= 0.36 && phase < 0.56) {
      lift = 1;
    } else if (phase >= 0.56 && phase < 0.76) {
      lift = 1 - smooth((phase - 0.56) / 0.2);
    } else if (phase >= 0.76) {
      chewNod = Math.sin(((phase - 0.76) / 0.24) * Math.PI * 4) * 0.032;
    }

    ctx.setBoneCharPose('Spine', 0.03, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine1', 0.04 + (1 - lift) * 0.03, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine2', 0.02, 0, 0, 0.95);
    ctx.setBoneCharPose('Neck', 0.03 + (1 - lift) * 0.04, 0, 0, 0.94);
    ctx.setBoneCharPose(
      'Head',
      (lunchSipBeat ? -0.05 * lift : 0.05) + (1 - lift) * 0.12 + chewNod,
      Math.sin(t * 0.75) * 0.05,
      0,
      0.95
    );
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.9);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.9);

    ctx.setBoneCharPose('LeftArm', -0.36, 0, 0.08, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.24, 0, -0.26, 1, true);
    ctx.straightenLeftWrist();

    if (lunchSipBeat) {
      ctx.setBoneCharPose(
        'RightArm',
        THREE.MathUtils.lerp(-0.42, -1.12, lift),
        THREE.MathUtils.lerp(0, 0.22, lift),
        THREE.MathUtils.lerp(-0.14, 0.18, lift),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightForeArm',
        THREE.MathUtils.lerp(-1.22, -2.25, lift),
        THREE.MathUtils.lerp(0.08, 0.34, lift),
        THREE.MathUtils.lerp(0, 0.3, lift),
        1,
        true
      );
    } else {
      ctx.setBoneCharPose(
        'RightArm',
        THREE.MathUtils.lerp(-0.46, -0.85, lift),
        0,
        THREE.MathUtils.lerp(-0.18, 0.0, lift),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightForeArm',
        THREE.MathUtils.lerp(-1.42, -3.05, lift),
        0,
        THREE.MathUtils.lerp(0.32, 0.4, lift),
        1,
        true
      );
    }
    ctx.straightenRightWrist();
  },

  wash_dishes(ctx) {
    // FK-calibrated sink dish-washing: left hand holds dish steadily while right hand scrubs directly onto it (`dLR ≈ 0.075m`)!
    const { t } = ctx;
    const scrub = Math.sin(t * 10.5);
    const circle = Math.cos(t * 10.5);
    ctx.addBoneCharDelta('Spine1', 0.16, 0, 0);
    ctx.addBoneCharDelta('Head', 0.26, scrub * 0.04, 0);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', -0.58 + scrub * 0.04, 0, 0.04, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.36 - scrub * 0.06, -0.22, -0.54, 1, true);
    ctx.setBoneCharPose('RightArm', -0.6 - scrub * 0.06, 0, -0.04 + circle * 0.03, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.38 + scrub * 0.12, 0.24, 0.58 + circle * 0.05, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
