import * as THREE from 'three';
import type { HumanPoseEvaluator } from './types';

export const HUMAN_BATHROOM_POSES: Partial<Record<string, HumanPoseEvaluator>> = {
  pull_trousers_down(ctx) {
    // FK-calibrated waistband side grip: both hands grip right at hip waistband (`z ≈ 0.12m`) & slide down thighs!
    const prog = Math.min(1, ctx.t / 0.78);
    ctx.addBoneCharDelta('Spine', 0.08 * prog, 0, 0);
    ctx.addBoneCharDelta('Spine1', 0.12 + prog * 0.24, 0, 0);
    ctx.addBoneCharDelta('Head', 0.18 + prog * 0.12, 0, 0);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.18, 0.02, prog), 0, THREE.MathUtils.lerp(0.16, 0.14, prog), 1, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.18, 0.02, prog), 0, THREE.MathUtils.lerp(-0.16, -0.14, prog), 1, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-0.22, -0.12, prog), 0, THREE.MathUtils.lerp(-0.1, -0.06, prog), 1, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.22, -0.12, prog), 0, THREE.MathUtils.lerp(0.1, 0.06, prog), 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  pull_trousers_up(ctx) {
    const prog = Math.min(1, ctx.t / 0.78);
    const w = 1 - prog;
    ctx.addBoneCharDelta('Spine', 0.08 * w, 0, 0);
    ctx.addBoneCharDelta('Spine1', 0.12 + w * 0.24, 0, 0);
    ctx.addBoneCharDelta('Head', 0.18 + w * 0.12, 0, 0);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.18, 0.02, w), 0, THREE.MathUtils.lerp(0.16, 0.14, w), 1, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.18, 0.02, w), 0, THREE.MathUtils.lerp(-0.16, -0.14, w), 1, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-0.22, -0.12, w), 0, THREE.MathUtils.lerp(-0.1, -0.06, w), 1, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.22, -0.12, w), 0, THREE.MathUtils.lerp(0.1, 0.06, w), 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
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
    // Tasteful standing pose: relaxed elbows at sides with both hands tucked naturally close in front of groin
    ctx.addBoneCharDelta('Spine1', 0.06 + Math.sin(t * 2.2) * 0.015, 0, 0);
    ctx.addBoneCharDelta('Head', 0.18, Math.sin(t * 0.9) * 0.06, 0);
    ctx.setBoneCharPose('LeftArm', -0.18, 0, 0.04, 1, true);
    ctx.setBoneCharPose('RightArm', -0.18, 0, -0.04, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -0.32, -0.18, -0.48, 1, true);
    ctx.setBoneCharPose('RightForeArm', -0.32, 0.18, 0.48, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  wash_hands(ctx) {
    const { t } = ctx;
    // FK-calibrated close palm-over-palm lathering right under the tap (`dLR ≈ 0.07m`!)
    ctx.addBoneCharDelta('Spine1', 0.14, 0, 0);
    ctx.addBoneCharDelta('Head', 0.22, 0, 0);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    const scrub = t < 0.32 ? 0 : Math.sin(t * 16.0);
    const rubZ = t < 0.32 ? 0 : Math.cos(t * 16.0);
    ctx.setBoneCharPose('LeftArm', -0.62 + scrub * 0.05, 0, 0.04, 1, true);
    ctx.setBoneCharPose('RightArm', -0.62 - scrub * 0.05, 0, -0.04, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.38 - scrub * 0.09, -0.22, -0.56 + rubZ * 0.04, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.38 + scrub * 0.09, 0.22, 0.56 + rubZ * 0.04, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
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
    // V2.67 Splash & wash face over Oak Vanity Sink (2.4s lean-to-cup-water -> palms pressed right onto cheeks -> circular wash!)
    const { t } = ctx;
    const phase = (t % 2.4) / 2.4;
    const lift =
      phase < 0.28
        ? Math.sin((phase / 0.28) * Math.PI * 0.5)
        : phase < 0.8
          ? 1
          : Math.cos(((phase - 0.8) / 0.2) * Math.PI * 0.5);
    const rubX = phase >= 0.28 && phase < 0.8 ? Math.sin(t * 12.5) : 0;
    const rubY = phase >= 0.28 && phase < 0.8 ? Math.cos(t * 12.5) : 0;
    // Lean over basin to scoop water, then tuck chin slightly so cupped palms press directly onto cheeks!
    ctx.setBoneCharPose('Spine', THREE.MathUtils.lerp(0.24, 0.1, lift), 0, 0, 0.94);
    ctx.setBoneCharPose('Spine1', THREE.MathUtils.lerp(0.26, 0.08, lift), 0, 0, 0.94);
    ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(0.28, 0.14, lift) + rubY * 0.025, rubX * 0.04, 0, 0.96);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // FK-calibrated cheek contact (`dist <= 0.03m` to cheeks): elbows tucked naturally forward, forearms folded tightly up!
    ctx.setBoneCharPose(
      'LeftArm',
      THREE.MathUtils.lerp(-0.76, -1.24 + rubY * 0.05, lift),
      0.06 * lift,
      THREE.MathUtils.lerp(0.14, 0.03 + rubX * 0.04, lift),
      0.98,
      true
    );
    ctx.setBoneCharPose(
      'LeftForeArm',
      THREE.MathUtils.lerp(-1.25, -3.48 + rubY * 0.1, lift),
      -0.1 * lift,
      THREE.MathUtils.lerp(-0.18, -0.5 + rubX * 0.06, lift),
      0.98,
      true
    );
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.76, -1.24 - rubY * 0.05, lift),
      -0.06 * lift,
      THREE.MathUtils.lerp(-0.14, -0.03 + rubX * 0.04, lift),
      0.98,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-1.25, -3.48 - rubY * 0.1, lift),
      0.1 * lift,
      THREE.MathUtils.lerp(0.18, 0.5 + rubX * 0.06, lift),
      0.98,
      true
    );
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  brush_teeth(ctx) {
    // V2.67 Upright mirror toothbrushing: right hand positioned cleanly to Kandy's right (`x ≈ -0.145m`) so the
    // 16.6cm toothbrush bristle tip sits squarely ON/IN his open mouth while the handle stays comfortably in his fist!
    const { t } = ctx;
    const cycle = t % 4.6;
    const spitDip = cycle > 3.7 ? Math.sin(((cycle - 3.7) / 0.9) * Math.PI) : 0;
    const scrub = spitDip < 0.15 ? Math.sin(t * 17.5) : 0;
    const scrubV = spitDip < 0.15 ? Math.cos(t * 17.5) : 0;
    const sideShift = spitDip < 0.15 ? Math.sin(t * 1.4) * 0.06 : 0;

    ctx.setBoneCharPose('Spine', 0.04 + spitDip * 0.24, 0, 0, 0.92);
    ctx.setBoneCharPose('Spine1', 0.04 + spitDip * 0.24, sideShift * 0.2, 0, 0.92);
    ctx.setBoneCharPose('Neck', 0.03 + spitDip * 0.14, 0, 0, 0.92);
    ctx.setBoneCharPose('Head', 0.05 + spitDip * 0.34, sideShift, 0.03 * (1 - spitDip), 0.95);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Left arm rests calmly near the vanity counter
    ctx.setBoneCharPose('LeftArm', -0.38 - spitDip * 0.2, 0.06, 0.14, 0.88, true);
    ctx.setBoneCharPose('LeftForeArm', -0.92, -0.1, -0.14, 0.88, true);
    // Right hand offset cleanly to Kandy's right cheek (`x ≈ -0.145m`) with crisp side-to-side brushing oscillation!
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.9 + scrubV * 0.03, -0.52, spitDip),
      sideShift * 0.2,
      THREE.MathUtils.lerp(-0.22 + scrub * 0.045, -0.1, spitDip),
      0.98,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-3.12 + scrubV * 0.06, -1.65, spitDip),
      scrub * 0.1,
      THREE.MathUtils.lerp(0.34 + scrub * 0.05, 0.18, spitDip),
      0.98,
      true
    );
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  take_shower(ctx) {
    // FK-calibrated over-bath hot shower: both hands directly on top-sides of scalp massaging shampoo -> chest/shoulder wash!
    const { t } = ctx;
    const phase = (t % 5.2) / 5.2;
    const hairWash = phase < 0.5 ? Math.sin((phase / 0.5) * Math.PI) : 0;
    const lather = Math.sin(t * 12.0);
    const latherB = Math.cos(t * 12.0);
    const sway = Math.sin(t * 2.1);

    ctx.setBoneCharPose('Spine', -0.04, sway * 0.05, sway * 0.03, 0.9);
    ctx.setBoneCharPose('Spine1', -0.05, sway * 0.07, 0, 0.9);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Tilt head back happily into the warm overhead spray!
    ctx.setBoneCharPose('Head', -0.18 - hairWash * 0.08, sway * 0.12, sway * 0.04, 0.92);
    if (hairWash > 0.15) {
      // FK-calibrated scalp contact (`err < 0.02m` to top/sides of hair!): vigorous circular shampoo lather!
      ctx.setBoneCharPose('LeftArm', -2.4 + lather * 0.06, 0, 0.29 + latherB * 0.04, 0.98, true);
      ctx.setBoneCharPose('LeftForeArm', -4.16 + lather * 0.12, 0, -0.68 - latherB * 0.05, 0.98, true);
      ctx.setBoneCharPose('RightArm', -2.4 - lather * 0.06, 0, -0.29 + latherB * 0.04, 0.98, true);
      ctx.setBoneCharPose('RightForeArm', -4.16 - lather * 0.12, 0, 0.68 - latherB * 0.05, 0.98, true);
    } else {
      // Scrub opposite shoulder & upper chest closely under warm spray
      ctx.setBoneCharPose('LeftArm', -0.62 + lather * 0.08, 0, 0.06, 0.96, true);
      ctx.setBoneCharPose('LeftForeArm', -2.28 + lather * 0.14, -0.18, -0.72, 0.96, true);
      ctx.setBoneCharPose('RightArm', -0.66 - lather * 0.08, 0, -0.06, 0.96, true);
      ctx.setBoneCharPose('RightForeArm', -2.36 - lather * 0.14, 0.18, 0.72, 0.96, true);
    }
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
