import * as THREE from 'three';
import type { HumanPoseEvaluator } from './types';

function smoothstep(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
}

/**
 * V2.61 Wardrobe & Laundry Pose Evaluators (GLB — mirrored in Classic `CharacterRig`):
 * - `browse_wardrobe`: reach up to flip hangers & pick out a fresh outfit
 * - `change_clothes_spin`: joyful elbows-in brisk Sims 360° spin-change hop!
 * - `toss_hamper`: lean gently forward over Bedroom 1 Washing Basket & drop worn clothes inside!
 */
export const HUMAN_WARDROBE_POSES: Record<string, HumanPoseEvaluator> = {
  browse_wardrobe(ctx) {
    const { t } = ctx;
    const flick = Math.sin(t * 4.2);
    const look = Math.sin(t * 2.1);

    ctx.setBoneCharPose('Spine', 0.05, 0, 0, 0.85);
    ctx.setBoneCharPose('Spine1', 0.06, look * 0.06, 0, 0.85);
    ctx.setBoneCharPose('Head', -0.06 + Math.sin(t * 1.6) * 0.04, look * 0.16, -0.05, 0.9);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.75);
    // Right arm lifted smoothly to wardrobe hanging rail sliding hangers left & right
    ctx.setBoneCharPose('RightArm', -1.25 + flick * 0.08, -0.1 + flick * 0.18, -0.14, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', -1.48 - flick * 0.12, 0.24, 0.22, 0.95, true);
    // Left arm rests casually near waist/hip while deciding what to wear
    ctx.setBoneCharPose('LeftArm', -0.26, 0.12, 0.28, 0.85, true);
    ctx.setBoneCharPose('LeftForeArm', -1.45, -0.24, -0.44, 0.85, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  change_clothes_spin(ctx) {
    const { t } = ctx;
    const u = Math.min(1, (t % 1.6) / 1.6);
    // Energetic Sims spin-change anticipation crouch -> mid-spin hop -> ta-da open flourish!
    const hop = u > 0.14 && u < 0.78 ? Math.sin(((u - 0.14) / 0.64) * Math.PI) : 0;
    const flourish = u >= 0.72 ? smoothstep((u - 0.72) / 0.22) * (1 - smoothstep(Math.max(0, (u - 0.92) / 0.08))) : 0;
    const tuck = hop;

    ctx.setBoneCharPose('Spine', 0.06 - hop * 0.08, 0, 0, 0.9);
    ctx.setBoneCharPose('Spine1', -0.04 * hop - 0.08 * flourish, 0, 0, 0.9);
    ctx.setBoneCharPose('Head', -0.08 * flourish, 0, 0, 0.9);

    // Elbows tucked neatly in during spin, then crisp proud outward "ta-da!" check at the end!
    const armRx = THREE.MathUtils.lerp(-0.42, -0.82, tuck) * (1 - flourish) + -0.36 * flourish;
    const armRz = THREE.MathUtils.lerp(0.18, 0.34, tuck) * (1 - flourish) + 0.68 * flourish;
    const foreRx = THREE.MathUtils.lerp(-1.35, -2.05, tuck) * (1 - flourish) + -0.78 * flourish;

    ctx.setBoneCharPose('LeftArm', armRx, 0.14 * tuck, armRz, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', foreRx, -0.26, -0.34 * tuck, 0.95, true);
    ctx.setBoneCharPose('RightArm', armRx, -0.14 * tuck, -armRz, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', foreRx, 0.26, 0.34 * tuck, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  toss_hamper(ctx) {
    const { t } = ctx;
    const u = Math.min(1, (t % 1.4) / 1.4);
    const lean =
      u < 0.38
        ? smoothstep(u / 0.38)
        : u < 0.72
          ? 1
          : 1 - smoothstep((u - 0.72) / 0.28);
    const drop = u >= 0.44 && u < 0.78 ? Math.sin(((u - 0.44) / 0.34) * Math.PI) : 0;

    ctx.setBoneCharPose('Spine', 0.16 * lean, 0, 0, 0.9);
    ctx.setBoneCharPose('Spine1', 0.18 * lean, 0, 0, 0.9);
    ctx.setBoneCharPose('Head', 0.24 * lean, 0, 0, 0.9);
    // Both arms extend slightly forward-down over the hamper rim and release clothes neatly inside!
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.22, -0.72 + drop * 0.22, lean), 0.16 * lean, 0.14 * lean, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-0.35, -1.18 + drop * 0.45, lean), -0.24 * lean, -0.18 * lean, 0.95, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.22, -0.72 + drop * 0.22, lean), -0.16 * lean, -0.14 * lean, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.35, -1.18 + drop * 0.45, lean), 0.24 * lean, 0.18 * lean, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  strip_bed_sheets(ctx) {
    const { t } = ctx;
    const tug = Math.sin(t * 4.4);
    const gather = Math.sin(t * 2.2) * 0.5 + 0.5;
    ctx.setBoneCharPose('Spine', 0.24 + gather * 0.08, tug * 0.06, 0, 0.92);
    ctx.setBoneCharPose('Spine1', 0.22 + gather * 0.06, tug * 0.08, 0, 0.92);
    ctx.setBoneCharPose('Head', 0.3, tug * 0.1, 0, 0.9);
    // Both arms reach forward over the mattress and pull/gather the duvet corners inward!
    ctx.setBoneCharPose('LeftArm', -0.95 + tug * 0.24, 0.22, 0.28 - gather * 0.18, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', -0.82 - gather * 0.42, -0.22, -0.24, 0.95, true);
    ctx.setBoneCharPose('RightArm', -0.95 - tug * 0.24, -0.22, -0.28 + gather * 0.18, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', -0.82 - gather * 0.42, 0.22, 0.24, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  make_bed_sheets(ctx) {
    const { t } = ctx;
    const cycle = (t % 2.4) / 2.4;
    // Iconic Sims fresh-duvet billow: symmetric graceful lift-and-waft across the bed -> smooth corners!
    const billow = cycle < 0.44 ? Math.sin((cycle / 0.44) * Math.PI) : 0;
    const smoothSweep = cycle >= 0.44 ? Math.sin(((cycle - 0.44) / 0.56) * Math.PI * 2) : 0;
    ctx.setBoneCharPose('Spine', THREE.MathUtils.lerp(0.2, 0.02, billow), smoothSweep * 0.05, 0, 0.92);
    ctx.setBoneCharPose('Spine1', THREE.MathUtils.lerp(0.18, 0.0, billow), smoothSweep * 0.06, 0, 0.92);
    ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(0.24, -0.04, billow), smoothSweep * 0.1, 0, 0.9);
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.82, -1.26, billow), 0.14, 0.22 + smoothSweep * 0.12, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-0.98, -0.52, billow), -0.14, -0.14, 0.95, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.82, -1.26, billow), -0.14, -0.22 + smoothSweep * 0.12, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.98, -0.52, billow), 0.14, 0.14, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  load_unload_washer(ctx) {
    const { t } = ctx;
    const reach = Math.sin(t * 3.2) * 0.5 + 0.5;
    // Grounded half-squat stoop with feet planted flat on the kitchen floor while reaching into the front-loading porthole!
    ctx.setHipsCharPosition(ctx.restHipsCharPos.x, ctx.restHipsCharPos.y - 0.075, ctx.restHipsCharPos.z - 0.04, 0.92);
    ctx.setBoneCharPose('LeftUpLeg', -0.52, 0, 0.06, 0.9);
    ctx.setBoneCharPose('LeftLeg', 0.72, 0, 0, 0.9);
    ctx.setBoneCharPose('LeftFoot', -0.2, 0, 0, 0.85);
    ctx.setBoneCharPose('RightUpLeg', -0.52, 0, -0.06, 0.9);
    ctx.setBoneCharPose('RightLeg', 0.72, 0, 0, 0.9);
    ctx.setBoneCharPose('RightFoot', -0.2, 0, 0, 0.85);
    ctx.setBoneCharPose('Spine', 0.36, 0, 0, 0.92);
    ctx.setBoneCharPose('Spine1', 0.3, 0, 0, 0.92);
    ctx.setBoneCharPose('Head', 0.18, Math.sin(t * 1.9) * 0.08, 0, 0.9);
    ctx.setBoneCharPose('LeftArm', -0.64 - reach * 0.26, 0.16, 0.14, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', -1.16 + reach * 0.34, -0.14, -0.14, 0.95, true);
    ctx.setBoneCharPose('RightArm', -0.64 - reach * 0.26, -0.16, -0.14, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', -1.16 + reach * 0.34, 0.14, 0.14, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  put_away_dresser(ctx) {
    const { t } = ctx;
    const tuck = Math.sin(t * 3.8);
    ctx.setBoneCharPose('Spine', 0.14, 0, 0, 0.88);
    ctx.setBoneCharPose('Spine1', 0.16, tuck * 0.05, 0, 0.88);
    ctx.setBoneCharPose('Head', 0.22, tuck * 0.1, 0, 0.9);
    // Open waist-height dresser drawer & place neatly folded clean clothes inside!
    ctx.setBoneCharPose('LeftArm', -0.68 + tuck * 0.12, 0.18, 0.16, 0.95, true);
    ctx.setBoneCharPose('LeftForeArm', -1.06 - tuck * 0.14, -0.22, -0.2, 0.95, true);
    ctx.setBoneCharPose('RightArm', -0.68 - tuck * 0.12, -0.18, -0.16, 0.95, true);
    ctx.setBoneCharPose('RightForeArm', -1.06 + tuck * 0.14, 0.22, 0.2, 0.95, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
