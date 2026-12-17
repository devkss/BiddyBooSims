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

  wash_face(ctx) {
    // V2.63 Splash & wash face over Oak Vanity Sink (2.2s lean-to-cup-water -> lift-to-cheeks -> gentle face rub!)
    const { t } = ctx;
    const phase = (t % 2.2) / 2.2;
    const lift =
      phase < 0.34
        ? Math.sin((phase / 0.34) * Math.PI * 0.5)
        : phase < 0.78
          ? 1
          : Math.cos(((phase - 0.78) / 0.22) * Math.PI * 0.5);
    const rub = phase >= 0.34 && phase < 0.78 ? Math.sin(t * 14.0) : 0;
    ctx.setBoneCharPose('Spine', 0.22 - lift * 0.06, 0, 0, 0.92);
    ctx.setBoneCharPose('Spine1', 0.26 - lift * 0.08, 0, 0, 0.92);
    ctx.setBoneCharPose('Head', 0.28 - lift * 0.1, rub * 0.05, 0, 0.94);
    // Both arms cup water in basin then bring palms squarely right against Kandy's cheeks!
    ctx.setBoneCharPose('LeftArm', -0.82 - lift * 0.14, 0.14, 0.14 - lift * 0.08, 0.96, true);
    ctx.setBoneCharPose('LeftForeArm', -1.35 - lift * 1.55 + rub * 0.12, -0.18, -0.42 * lift - 0.12, 0.96, true);
    ctx.setBoneCharPose('RightArm', -0.82 - lift * 0.14, -0.14, -0.14 + lift * 0.08, 0.96, true);
    ctx.setBoneCharPose('RightForeArm', -1.35 - lift * 1.55 - rub * 0.12, 0.18, 0.42 * lift + 0.12, 0.96, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  brush_teeth(ctx) {
    // V2.63 Upright mirror toothbrushing — uses proven FK hand-to-mouth geometry so toothbrush bristles sit RIGHT at lips!
    const { t } = ctx;
    const cycle = t % 4.6;
    const spitDip = cycle > 3.7 ? Math.sin(((cycle - 3.7) / 0.9) * Math.PI) : 0;
    const scrub = spitDip < 0.15 ? Math.sin(t * 18.0) : 0;
    const sideShift = spitDip < 0.15 ? Math.sin(t * 1.5) * 0.07 : 0;

    ctx.setBoneCharPose('Spine', 0.04 + spitDip * 0.24, 0, 0, 0.92);
    ctx.setBoneCharPose('Spine1', 0.05 + spitDip * 0.24, sideShift * 0.25, 0, 0.92);
    ctx.setBoneCharPose('Neck', 0.04 + spitDip * 0.14, 0, 0, 0.92);
    ctx.setBoneCharPose('Head', 0.06 + spitDip * 0.34, sideShift, 0.04 * (1 - spitDip), 0.95);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Left arm rests calmly near the vanity counter while Right hand holds toothbrush right at center lips!
    ctx.setBoneCharPose('LeftArm', -0.4 - spitDip * 0.2, 0.08, 0.14, 0.88, true);
    ctx.setBoneCharPose('LeftForeArm', -0.95, -0.12, -0.16, 0.88, true);
    ctx.setBoneCharPose(
      'RightArm',
      -0.84 * (1 - spitDip * 0.35),
      0.06 + sideShift * 0.25,
      -0.02 + scrub * 0.035,
      0.98,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      -2.96 * (1 - spitDip * 0.45) + scrub * 0.08,
      0.12 + scrub * 0.12,
      0.42,
      0.98,
      true
    );
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  take_shower(ctx) {
    // V2.63 Joyful over-bath hot shower: hands folded cleanly onto scalp lathering shampoo -> scrubbing shoulders!
    const { t } = ctx;
    const phase = (t % 5.2) / 5.2;
    const hairWash = phase < 0.5 ? Math.sin((phase / 0.5) * Math.PI) : 0;
    const lather = Math.sin(t * 11.5);
    const sway = Math.sin(t * 2.1);

    ctx.setBoneCharPose('Spine', -0.04, sway * 0.05, sway * 0.03, 0.9);
    ctx.setBoneCharPose('Spine1', -0.05, sway * 0.07, 0, 0.9);
    // Tilt head back happily into the warm overhead spray!
    ctx.setBoneCharPose('Head', -0.22 - hairWash * 0.1, sway * 0.14, sway * 0.05, 0.92);
    if (hairWash > 0.15) {
      // Both hands tucked cleanly onto scalp massaging shampoo foam (never waving straight out!)
      ctx.setBoneCharPose('LeftArm', -1.36 + lather * 0.06, 0.14, 0.42, 0.96, true);
      ctx.setBoneCharPose('LeftForeArm', -2.92 + lather * 0.14, -0.14, -0.42, 0.96, true);
      ctx.setBoneCharPose('RightArm', -1.36 - lather * 0.06, -0.14, -0.42, 0.96, true);
      ctx.setBoneCharPose('RightForeArm', -2.92 - lather * 0.14, 0.14, 0.42, 0.96, true);
    } else {
      // Alternate scrubbing opposite shoulder & chest cleanly under spray
      ctx.setBoneCharPose('LeftArm', -0.78 + lather * 0.1, 0.16, 0.2, 0.95, true);
      ctx.setBoneCharPose('LeftForeArm', -1.78 + lather * 0.16, -0.2, -0.38, 0.95, true);
      ctx.setBoneCharPose('RightArm', -0.84 - lather * 0.1, -0.16, -0.2, 0.95, true);
      ctx.setBoneCharPose('RightForeArm', -1.92 - lather * 0.16, 0.2, 0.4, 0.95, true);
    }
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
