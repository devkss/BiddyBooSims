import type { HumanPoseEvaluator } from './types';

export const HUMAN_BATHROOM_POSES: Partial<Record<string, HumanPoseEvaluator>> = {
  pull_trousers_down(ctx) {
    const prog = Math.min(1, ctx.t / 0.78);
    ctx.addBoneCharDelta('Spine1', 0.14 + prog * 0.2, 0, 0);
    ctx.setBoneCharPose('LeftArm', -0.32 - prog * 0.35, 0, -0.1, 1, true);
    ctx.setBoneCharPose('RightArm', -0.32 - prog * 0.35, 0, 0.1, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.58 - prog * 0.3, 0, -0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.58 - prog * 0.3, 0, 0.12, 1, true);
  },

  pull_trousers_up(ctx) {
    const prog = Math.min(1, ctx.t / 0.78);
    const w = 1 - prog;
    ctx.addBoneCharDelta('Spine1', 0.14 + w * 0.2, 0, 0);
    ctx.setBoneCharPose('LeftArm', -0.32 - w * 0.35, 0, -0.1, 1, true);
    ctx.setBoneCharPose('RightArm', -0.32 - w * 0.35, 0, 0.1, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.58 - w * 0.3, 0, -0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.58 - w * 0.3, 0, 0.12, 1, true);
  },

  toilet_sit(ctx) {
    // Upright relaxed seated toilet pose (~3-5 deg, completely overriding sit-mocap forward slump!)
    // with both hands resting calmly forward over upper thighs/lap (matching Sims 1-3 reference!)
    const { t } = ctx;
    ctx.setBoneCharPose('Spine', 0.02, 0, 0, 0.96);
    ctx.setBoneCharPose('Spine1', 0.03 + Math.sin(t * 1.5) * 0.015, 0, 0, 0.96);
    ctx.setBoneCharPose('Spine2', 0.02, 0, 0, 0.96);
    ctx.setBoneCharPose('Neck', 0.03, 0, 0, 0.94);
    ctx.setBoneCharPose(
      'Head',
      0.08 + Math.sin(t * 1.1) * 0.03,
      Math.sin(t * 0.85) * 0.14,
      0,
      0.95
    );
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', -0.26, 0, 0.06, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', -0.95, 0, -0.18, 0.95, true);
    ctx.setBoneCharPose('RightArm', -0.26, 0, -0.06, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', -0.95, 0, 0.18, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  toilet_wipe(ctx) {
    const prog = Math.min(1, ctx.t / 1.55);
    if (prog < 0.42) {
      // Phase 1: gentle upright reach to side for toilet paper while right hand rests calmly on thigh!
      const r = Math.sin((prog / 0.42) * Math.PI * 0.5);
      ctx.setBoneCharPose('Spine', 0.03, 0.06 * r, 0, 0.95);
      ctx.setBoneCharPose('Spine1', 0.04, 0.12 * r, 0.02 * r, 0.95);
      ctx.setBoneCharPose('Spine2', 0.03, 0.08 * r, 0, 0.95);
      ctx.setBoneCharPose('Neck', 0.03, 0.08 * r, 0, 0.94);
      ctx.setBoneCharPose('Head', 0.07, 0.18 * r, 0, 0.94);
      ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('LeftArm', -0.22 * r, 0, 0.42 * r, 1, true);
      ctx.setBoneCharPose('LeftForeArm', -0.78 * r, 0, 0.18 * r, 1, true);
      ctx.setBoneCharPose('RightArm', -0.26, 0, -0.06, 0.95, true);
      ctx.setBoneCharPose('RightForeArm', -0.95, 0, 0.18, 0.95, true);
      ctx.straightenLeftWrist();
      ctx.straightenRightWrist();
    } else {
      // Phase 2: tidy discreet seated hip/lap wipe (TP hand stays tucked near hip z<=0.20m clear of radiator!)
      const sweep = Math.sin(((prog - 0.42) / 0.58) * Math.PI * 2);
      ctx.setBoneCharPose('Spine', 0.05, -0.04, 0, 0.95);
      ctx.setBoneCharPose('Spine1', 0.07, -0.05, -0.02, 0.95);
      ctx.setBoneCharPose('Spine2', 0.05, -0.04, -0.02, 0.95);
      ctx.setBoneCharPose('Neck', 0.04, 0, 0, 0.94);
      ctx.setBoneCharPose('Head', 0.1, 0.05, 0, 0.94);
      ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('LeftArm', -0.2 + sweep * 0.06, 0, -0.04, 1, true);
      ctx.setBoneCharPose('LeftForeArm', -0.55 + sweep * 0.1, 0, -0.45, 1, true);
      ctx.setBoneCharPose('RightArm', -0.26, 0, -0.06, 0.95, true);
      ctx.setBoneCharPose('RightForeArm', -0.95, 0, 0.18, 0.95, true);
      ctx.straightenLeftWrist();
      ctx.straightenRightWrist();
    }
  },

  toilet_flush(ctx) {
    const press = Math.sin(Math.min(1, ctx.t / 0.9) * Math.PI);
    ctx.addBoneCharDelta('Spine1', 0.12 * press, 0, 0);
    ctx.setBoneCharPose('RightArm', -0.86 * press, 0, -0.08, press, true);
    ctx.setBoneCharPose('RightForeArm', -1.2 * press, 0, 0, press, true);
  },

  toilet_pee(ctx) {
    const { t } = ctx;
    ctx.addBoneCharDelta('Spine1', 0.05 + Math.sin(t * 2.2) * 0.02, 0, 0);
    ctx.addBoneCharDelta('Head', 0.14, Math.sin(t * 0.9) * 0.08, 0);
    ctx.setBoneCharPose('LeftArm', -0.32, 0, -0.1, 1, true);
    ctx.setBoneCharPose('RightArm', -0.32, 0, 0.1, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.88, -0.22, -0.22, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.88, 0.22, 0.22, 1, true);
  },

  wash_hands(ctx) {
    const { t } = ctx;
    ctx.addBoneCharDelta('Spine1', 0.14, 0, 0);
    ctx.addBoneCharDelta('Head', 0.2, 0, 0);
    const scrub = t < 0.32 ? 0 : Math.sin(t * 16.0);
    ctx.setBoneCharPose('LeftArm', -0.72 + scrub * 0.08, 0, -0.18, 1, true);
    ctx.setBoneCharPose('RightArm', -0.72 - scrub * 0.08, 0, 0.18, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.35 - scrub * 0.14, -0.24, -0.25, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.35 + scrub * 0.14, 0.24, 0.25, 1, true);
  },

  clean_tp(ctx) {
    const { t } = ctx;
    const sweep = Math.sin(t * 9.5);
    ctx.addBoneCharDelta('Spine1', 0.36 + Math.abs(sweep) * 0.08, 0, 0);
    ctx.addBoneCharDelta('Head', 0.22, sweep * 0.12, 0);
    ctx.setBoneCharPose('LeftArm', -0.82 + sweep * 0.18, 0, -0.14, 1, true);
    ctx.setBoneCharPose('RightArm', -0.82 - sweep * 0.18, 0, 0.14, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.12, -0.16, -0.15, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.12, 0.16, 0.15, 1, true);
  },
};
