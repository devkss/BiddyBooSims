import * as THREE from 'three';
import type { HumanPoseEvaluator } from './types';

/**
 * V2.65 Lacy's Package Collection Pose Evaluators (3D GLB — mirrored in Classic `CharacterRig`):
 * - `carry_parcel`: Both arms cradled cleanly forward at waist/chest height holding `lacy_parcel`
 *   squarely in front of torso while leaving legs free to stride naturally down the pavement!
 * - `place_parcel`: Smooth hip-hinge forward bend setting the cardboard courier box gently onto
 *   the indoor Front Door parcel stack before standing back up!
 */
export const HUMAN_PARCEL_POSES: Record<string, HumanPoseEvaluator> = {
  carry_parcel(ctx) {
    const { t } = ctx;
    const sway = Math.sin(t * 4.2) * 0.025;

    // Slight proud counter-lean balancing a hefty courier box (arms only — keep walk-cycle legs intact!)
    ctx.setBoneCharPose('Spine', -0.05, 0, sway * 0.4, 0.82);
    ctx.setBoneCharPose('Spine1', -0.04, 0, sway * 0.4, 0.82);
    ctx.setBoneCharPose('Head', 0.05, Math.sin(t * 1.4) * 0.06, 0, 0.72);

    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Upper arms angled slightly forward & elbows tucked to cradle box sides cleanly
    ctx.setBoneCharPose('LeftArm', -0.46 + sway, 0.14, 0.14, 0.98, true);
    ctx.setBoneCharPose('LeftForeArm', -1.58 + sway, 0.18, -0.22, 0.98, true);
    ctx.setBoneCharPose('RightArm', -0.46 - sway, -0.14, -0.14, 0.98, true);
    ctx.setBoneCharPose('RightForeArm', -1.58 - sway, -0.18, 0.22, 0.98, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  place_parcel(ctx) {
    const { t } = ctx;
    // 1.25s smooth crouch/hinge lowering box to stack (0..0.55) then rising cleanly upright (0.55..1.25)
    const p = Math.min(1, t / 1.25);
    const bend = Math.sin(p * Math.PI);

    ctx.setHipsCharPosition(
      ctx.restHipsCharPos.x,
      ctx.restHipsCharPos.y - bend * 0.18,
      ctx.restHipsCharPos.z - bend * 0.06,
      0.95
    );
    ctx.setBoneCharPose('LeftUpLeg', -0.58 * bend, 0, 0.08, 0.92);
    ctx.setBoneCharPose('LeftLeg', 0.72 * bend, 0, 0, 0.92);
    ctx.setBoneCharPose('RightUpLeg', -0.58 * bend, 0, -0.08, 0.92);
    ctx.setBoneCharPose('RightLeg', 0.72 * bend, 0, 0, 0.92);

    ctx.setBoneCharPose('Spine', 0.44 * bend, 0, 0, 0.95);
    ctx.setBoneCharPose('Spine1', 0.34 * bend, 0, 0, 0.95);
    ctx.setBoneCharPose('Neck', 0.16 * bend, 0, 0, 0.92);
    ctx.setBoneCharPose('Head', 0.24 * bend, 0, 0, 0.92);

    const armX = THREE.MathUtils.lerp(-0.46, -0.82, bend);
    const foreX = THREE.MathUtils.lerp(-1.58, -1.04, bend);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', armX, 0.14, 0.12, 0.98, true);
    ctx.setBoneCharPose('LeftForeArm', foreX, 0.16, -0.2, 0.98, true);
    ctx.setBoneCharPose('RightArm', armX, -0.14, -0.12, 0.98, true);
    ctx.setBoneCharPose('RightForeArm', foreX, -0.16, 0.2, 0.98, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
