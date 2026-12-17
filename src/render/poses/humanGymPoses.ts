import * as THREE from 'three';
import type { HumanPoseEvaluator } from './types';

/**
 * V2.64 Spare Room Home Gym Pose Evaluators (3D GLB — mirrored cleanly in Classic `CharacterRig`):
 * - `pilates_exercise`: Supine floor Pilates on `pilates_mat` cycling between The Hundred /
 *   Alternating Single-Leg Extensions (0..3.6s) and Pilates Glute Bridge (3.6..7.2s)
 * - `dumbbell_curls`: Athletic standing Alternating Bicep Curls (0..3.4s) & Twin Overhead
 *   Shoulder Presses (3.4..5.6s) with twin hex rubber dumbbells
 * - `kettlebell_swings`: Crisp Russian hip-hinge Kettlebell Swings (1.55s pendulum cadence)
 */
export const HUMAN_GYM_POSES: Record<string, HumanPoseEvaluator> = {
  pilates_exercise(ctx) {
    const { t } = ctx;
    const cycle = t % 7.2;
    const inHundred = cycle < 3.6;

    if (inHundred) {
      // Phase A: Classic Pilates "The Hundred" & Alternating Single-Leg Extensions!
      // Character-space: Hips = -1.52 lies supine (head toward -Z bolster, feet toward +Z).
      const pulse = Math.sin(t * 11.5);
      const alt = Math.sin(t * 2.9);
      const lExt = alt * 0.5 + 0.5;
      const rExt = 1 - lExt;

      ctx.setHipsCharPosition(0, 0.15, 0, 0.98);
      ctx.setBoneCharPose('Hips', -1.52, 0, 0, 0.98);
      // Gentle upper-core abdominal curl lifting shoulder blades & head off the mat
      ctx.setBoneCharPose('Spine', -1.36, 0, 0, 0.96);
      ctx.setBoneCharPose('Spine1', -1.16, 0, 0, 0.96);
      ctx.setBoneCharPose('Spine2', -1.04, 0, 0, 0.96);
      ctx.setBoneCharPose('Neck', -0.96, 0, 0, 0.94);
      ctx.setBoneCharPose('Head', -0.84, 0, 0, 0.94);

      // Both straight arms floating slightly above hips pulsing rhythmically
      ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
      ctx.setBoneCharPose('LeftArm', -1.3 + pulse * 0.1, 0, 0.16, 0.96, true);
      ctx.setBoneCharPose('LeftForeArm', -1.32 + pulse * 0.12, 0, 0.12, 0.96, true);
      ctx.setBoneCharPose('RightArm', -1.3 + pulse * 0.1, 0, -0.16, 0.96, true);
      ctx.setBoneCharPose('RightForeArm', -1.32 + pulse * 0.12, 0, -0.12, 0.96, true);

      // Alternating tabletop knee-tuck (-3.00 / -1.55) <-> 45° straight hover (-2.26 / -2.22)!
      ctx.setBoneCharPose('LeftUpLeg', THREE.MathUtils.lerp(-2.96, -2.26, lExt), 0, 0.06, 0.96);
      ctx.setBoneCharPose('LeftLeg', THREE.MathUtils.lerp(-1.54, -2.22, lExt), 0, 0.03, 0.96);
      ctx.setBoneCharPose('LeftFoot', THREE.MathUtils.lerp(-1.42, -1.95, lExt), 0, 0, 0.9);
      ctx.setBoneCharPose('RightUpLeg', THREE.MathUtils.lerp(-2.96, -2.26, rExt), 0, -0.06, 0.96);
      ctx.setBoneCharPose('RightLeg', THREE.MathUtils.lerp(-1.54, -2.22, rExt), 0, -0.03, 0.96);
      ctx.setBoneCharPose('RightFoot', THREE.MathUtils.lerp(-1.42, -1.95, rExt), 0, 0, 0.9);
    } else {
      // Phase B: Controlled Pilates Glute Bridge (feet planted flat on mat, hips lifting smoothly!)
      const u = (cycle - 3.6) / 3.6;
      const bridge = Math.sin(u * Math.PI * 2) * 0.5 + 0.5;

      ctx.setHipsCharPosition(0, 0.15 + bridge * 0.24, 0.05, 0.98);
      ctx.setBoneCharPose('Hips', -1.52 + bridge * 0.24, 0, 0, 0.98);
      ctx.setBoneCharPose('Spine', -1.52 + bridge * 0.17, 0, 0, 0.96);
      ctx.setBoneCharPose('Spine1', -1.52 + bridge * 0.09, 0, 0, 0.96);
      ctx.setBoneCharPose('Spine2', -1.52, 0, 0, 0.96);
      ctx.setBoneCharPose('Neck', -1.48, 0, 0, 0.94);
      ctx.setBoneCharPose('Head', -1.42, Math.sin(t * 1.2) * 0.06, 0, 0.94);

      // Arms grounded flat on the Pilates mat beside hips for bridge stability
      ctx.setBoneCharPose('LeftArm', -1.52, 0, 0.18, 0.95, true);
      ctx.setBoneCharPose('LeftForeArm', -1.52, 0, 0.14, 0.95, true);
      ctx.setBoneCharPose('RightArm', -1.52, 0, -0.18, 0.95, true);
      ctx.setBoneCharPose('RightForeArm', -1.52, 0, -0.14, 0.95, true);

      // Bent knees with heels firmly planted close to the mat surface
      const upLegX = -2.42 + bridge * 0.28;
      const shinX = -0.4 - bridge * 0.14;
      ctx.setBoneCharPose('LeftUpLeg', upLegX, 0, 0.08, 0.96);
      ctx.setBoneCharPose('LeftLeg', shinX, 0, 0.04, 0.96);
      ctx.setBoneCharPose('LeftFoot', 0.08, 0, 0, 0.9);
      ctx.setBoneCharPose('RightUpLeg', upLegX, 0, -0.08, 0.96);
      ctx.setBoneCharPose('RightLeg', shinX, 0, -0.04, 0.96);
      ctx.setBoneCharPose('RightFoot', 0.08, 0, 0, 0.9);
    }

    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  dumbbell_curls(ctx) {
    const { t } = ctx;
    const cycle = t % 5.6;

    // Grounded athletic stance (feet hip-width apart, engaged core)
    ctx.setBoneCharPose('LeftUpLeg', -0.06, 0, 0.07, 0.85);
    ctx.setBoneCharPose('LeftLeg', 0.1, 0, 0, 0.85);
    ctx.setBoneCharPose('RightUpLeg', -0.06, 0, -0.07, 0.85);
    ctx.setBoneCharPose('RightLeg', 0.1, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);

    if (cycle < 3.4) {
      // Alternating Bicep Curls with twin matte-black hex dumbbells!
      const wave = Math.sin(t * 3.0);
      const lCurl = Math.max(0, wave);
      const rCurl = Math.max(0, -wave);
      const brace = Math.abs(wave) * 0.04;

      ctx.setBoneCharPose('Spine', -0.02 - brace, (lCurl - rCurl) * 0.04, 0, 0.9);
      ctx.setBoneCharPose('Spine1', -0.02, (lCurl - rCurl) * 0.05, 0, 0.9);
      ctx.setBoneCharPose('Head', 0.04, (lCurl - rCurl) * 0.08, 0, 0.9);

      ctx.setBoneCharPose('LeftArm', -0.14 - lCurl * 0.24, 0.06, 0.22, 0.96, true);
      ctx.setBoneCharPose('LeftForeArm', -0.38 - lCurl * 2.04, -0.06, 0.02, 0.96, true);
      ctx.setBoneCharPose('RightArm', -0.14 - rCurl * 0.24, -0.06, -0.22, 0.96, true);
      ctx.setBoneCharPose('RightForeArm', -0.38 - rCurl * 2.04, 0.06, -0.02, 0.96, true);
    } else {
      // Twin Overhead Dumbbell Shoulder Press!
      const u = (cycle - 3.4) / 2.2;
      const press = Math.sin(u * Math.PI);

      ctx.setBoneCharPose('Spine', -0.04 - press * 0.04, 0, 0, 0.92);
      ctx.setBoneCharPose('Spine1', -0.04 - press * 0.04, 0, 0, 0.92);
      ctx.setBoneCharPose('Head', -0.02 - press * 0.08, 0, 0, 0.92);

      const armX = THREE.MathUtils.lerp(-0.92, -2.72, press);
      const armZ = THREE.MathUtils.lerp(0.56, 0.28, press);
      const foreX = THREE.MathUtils.lerp(-2.48, -2.86, press);
      const foreZ = THREE.MathUtils.lerp(-0.18, -0.08, press);

      ctx.setBoneCharPose('LeftArm', armX, 0.08 * (1 - press), armZ, 0.96, true);
      ctx.setBoneCharPose('LeftForeArm', foreX, -0.08, foreZ, 0.96, true);
      ctx.setBoneCharPose('RightArm', armX, -0.08 * (1 - press), -armZ, 0.96, true);
      ctx.setBoneCharPose('RightForeArm', foreX, 0.08, -foreZ, 0.96, true);
    }

    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  kettlebell_swings(ctx) {
    const { t } = ctx;
    // Crisp 1.55s Russian Kettlebell Swing cadence (0 = bottom hip-hinge, 1 = upright chest-high float!)
    const u = (t % 1.55) / 1.55;
    const swing = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
    const hinge = 1 - swing;

    // Grounded hip-hinge vertical dip & crisp glute snap at top
    ctx.setHipsCharPosition(
      ctx.restHipsCharPos.x,
      ctx.restHipsCharPos.y - hinge * 0.095,
      ctx.restHipsCharPos.z - hinge * 0.055 + swing * 0.018,
      0.94
    );

    const upLegX = -0.54 * hinge;
    const kneeX = 0.62 * hinge;
    const footX = -0.08 * hinge;
    ctx.setBoneCharPose('LeftUpLeg', upLegX, 0, 0.1, 0.92);
    ctx.setBoneCharPose('LeftLeg', kneeX, 0, 0, 0.92);
    ctx.setBoneCharPose('LeftFoot', footX, 0, 0, 0.88);
    ctx.setBoneCharPose('RightUpLeg', upLegX, 0, -0.1, 0.92);
    ctx.setBoneCharPose('RightLeg', kneeX, 0, 0, 0.92);
    ctx.setBoneCharPose('RightFoot', footX, 0, 0, 0.88);

    // Flat athletic back hinge -> proud upright lock at top
    ctx.setBoneCharPose('Spine', THREE.MathUtils.lerp(0.38, -0.05, swing), 0, 0, 0.95);
    ctx.setBoneCharPose('Spine1', THREE.MathUtils.lerp(0.28, -0.04, swing), 0, 0, 0.95);
    ctx.setBoneCharPose('Neck', THREE.MathUtils.lerp(0.06, -0.02, swing), 0, 0, 0.92);
    ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(0.08, -0.02, swing), 0, 0, 0.92);

    // Both arms extended cleanly together inward gripping the kettlebell handle at torso centerline!
    const armX = THREE.MathUtils.lerp(-0.26, -1.46, swing);
    const foreX = THREE.MathUtils.lerp(-0.34, -1.48, swing);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', armX, 0.2, -0.16, 0.98, true);
    ctx.setBoneCharPose('LeftForeArm', foreX, 0.18, -0.22, 0.98, true);
    ctx.setBoneCharPose('RightArm', armX, -0.2, 0.16, 0.98, true);
    ctx.setBoneCharPose('RightForeArm', foreX, -0.18, 0.22, 0.98, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
