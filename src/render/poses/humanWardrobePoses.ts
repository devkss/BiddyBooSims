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
};
