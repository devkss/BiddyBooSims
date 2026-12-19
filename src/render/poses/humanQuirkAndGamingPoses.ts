import * as THREE from 'three';
import type { HumanPoseEvaluator } from './types';

function smoothstep(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
}

/**
 * Computes whether Kandy's glasses are currently held in hand (off face) during `clean_glasses`.
 * Shared between GLB and Classic rigs for 100% synchronized glasses visibility!
 */
export function isGlassesInHandDuringClean(actionElapsed: number): boolean {
  const u = (actionElapsed % 5.6) / 5.6;
  return u >= 0.16 && u <= 0.86;
}

/**
 * V2.60 Human Micro-Idle Quirks, Watching TV & Sofa Console Gaming Pose Evaluators (GLB).
 * Works cleanly for Kandy AND any future Phase 3 human visitor (`species === 'human'`).
 */
export const HUMAN_QUIRK_AND_GAMING_POSES: Record<string, HumanPoseEvaluator> = {
  /** 1. Grooming / stroking beard thoughtfully (works standing, seated, PC, or idle!). */
  groom_beard(ctx) {
    const { t } = ctx;
    const u = (t % 4.2) / 4.2;
    const lift =
      u < 0.16 ? smoothstep(u / 0.16) : u < 0.82 ? 1 : 1 - smoothstep((u - 0.82) / 0.18);
    const stroke = u >= 0.16 && u < 0.82 ? Math.sin(((u - 0.16) / 0.66) * Math.PI * 5.0) : 0;

    ctx.addBoneCharDelta('Spine1', 0.03 * lift, -0.04 * lift, 0);
    ctx.addBoneCharDelta(
      'Head',
      (0.1 + stroke * 0.025) * lift,
      -0.06 * lift,
      -0.05 * lift
    );
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85 * lift);
    // FK-calibrated chin/beard contact: palm & fingers press right onto Kandy's beard & stroke smoothly along jawline!
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.18, -0.86 - stroke * 0.05, lift),
      0.02 * lift,
      THREE.MathUtils.lerp(-0.06, 0.07, lift),
      lift,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.22, -3.26 + stroke * 0.12, lift),
      0.06 * lift,
      0.56 * lift,
      lift,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 2. Puzzled / idle head scratch directly against right crown & hair. */
  scratch_head(ctx) {
    const { t } = ctx;
    const u = (t % 3.4) / 3.4;
    const lift =
      u < 0.18 ? smoothstep(u / 0.18) : u < 0.80 ? 1 : 1 - smoothstep((u - 0.80) / 0.20);
    const rub = u >= 0.18 && u < 0.80 ? Math.sin(t * 16.0) : 0;

    ctx.addBoneCharDelta('Spine1', 0.02 * lift, -0.04 * lift, -0.04 * lift);
    ctx.addBoneCharDelta(
      'Head',
      0.06 * lift,
      0.08 * lift,
      (-0.14 + rub * 0.025) * lift
    );
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85 * lift);
    // FK-calibrated scalp contact: elbow flared out & high while fingertips press directly onto right crown/hair!
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.15, -2.2 + rub * 0.05, lift),
      0,
      -0.54 * lift,
      lift,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.25, -3.72 + rub * 0.1, lift),
      0,
      0.88 * lift,
      lift,
      true
    );
    ctx.straightenRightWrist();
  },

  /**
   * 3. Take real glasses off face → wipe lenses on shirt/hoodie hem → inspect shine → replace on nose!
   * Paired with `isGlassesInHandDuringClean(t)` hiding face glasses & revealing held glasses in LeftHand.
   */
  clean_glasses(ctx) {
    const { t } = ctx;
    const u = (t % 5.6) / 5.6;

    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    if (u < 0.18) {
      // Phase A: FK-calibrated temple grab — both hands rise directly onto spectacle temple arms!
      const a = smoothstep(u / 0.18);
      ctx.addBoneCharDelta('Head', -0.04 * a, 0, 0);
      ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.2, -1.82, a), 0, THREE.MathUtils.lerp(0.06, 0.14, a), 1, true);
      ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-0.3, -3.82, a), 0, THREE.MathUtils.lerp(-0.08, -0.58, a), 1, true);
      ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.2, -1.82, a), 0, THREE.MathUtils.lerp(-0.06, -0.14, a), 1, true);
      ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.3, -3.82, a), 0, THREE.MathUtils.lerp(0.08, 0.58, a), 1, true);
    } else if (u < 0.64) {
      // Phase B: Lower glasses in front of chest; right hand wipes directly ON the held lenses (`dLR ≈ 0.085m`)!
      const p = (u - 0.18) / 0.46;
      const settle = smoothstep(Math.min(1, p / 0.16));
      const wipeX = Math.sin(t * 14.5) * 0.05;
      const wipeY = Math.cos(t * 14.5) * 0.08;
      const lensSide = p < 0.5 ? -0.05 : 0.05;
      ctx.addBoneCharDelta('Spine1', 0.08 * settle, 0, 0);
      ctx.addBoneCharDelta('Head', THREE.MathUtils.lerp(-0.04, 0.24, settle), lensSide * 0.6 * settle, 0);
      ctx.setBoneCharPose(
        'LeftArm',
        THREE.MathUtils.lerp(-1.82, -0.42, settle),
        0,
        THREE.MathUtils.lerp(0.14, 0.04, settle),
        1,
        true
      );
      ctx.setBoneCharPose(
        'LeftForeArm',
        THREE.MathUtils.lerp(-3.82, -1.76, settle),
        THREE.MathUtils.lerp(0, -0.24, settle),
        THREE.MathUtils.lerp(-0.58, -0.58, settle),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightArm',
        THREE.MathUtils.lerp(-1.82, -0.56 + wipeY * 0.35, settle),
        0,
        THREE.MathUtils.lerp(-0.14, -0.04 + wipeX * 0.5, settle),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightForeArm',
        THREE.MathUtils.lerp(-3.82, -1.78 + wipeY, settle),
        THREE.MathUtils.lerp(0, 0.24, settle),
        THREE.MathUtils.lerp(0.58, 0.72 + lensSide + wipeX, settle),
        1,
        true
      );
    } else if (u < 0.80) {
      // Phase C: Hold glasses up slightly toward the light & inspect lenses critically!
      const p = (u - 0.64) / 0.16;
      const raise = smoothstep(Math.min(1, p / 0.45));
      ctx.addBoneCharDelta('Head', THREE.MathUtils.lerp(0.24, -0.08, raise), Math.sin(p * Math.PI * 2) * 0.16, 0.06 * raise);
      ctx.setBoneCharPose(
        'LeftArm',
        THREE.MathUtils.lerp(-0.35, -0.98, raise),
        0,
        THREE.MathUtils.lerp(0.02, 0.1, raise),
        1,
        true
      );
      ctx.setBoneCharPose(
        'LeftForeArm',
        THREE.MathUtils.lerp(-1.8, -2.25, raise),
        THREE.MathUtils.lerp(-0.25, -0.18, raise),
        THREE.MathUtils.lerp(-0.54, -0.42, raise),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightArm',
        THREE.MathUtils.lerp(-0.6, -0.32, raise),
        0,
        THREE.MathUtils.lerp(-0.04, -0.08, raise),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightForeArm',
        THREE.MathUtils.lerp(-1.76, -0.64, raise),
        THREE.MathUtils.lerp(0.25, 0.1, raise),
        THREE.MathUtils.lerp(0.88, 0.12, raise),
        1,
        true
      );
    } else {
      // Phase D: Continuous transition UP directly onto temples (peaking at u=0.87 for swap),
      // then lowering smoothly back to relaxed sides!
      const p = (u - 0.80) / 0.20;
      if (p < 0.38) {
        const up = smoothstep(p / 0.38);
        ctx.addBoneCharDelta('Head', THREE.MathUtils.lerp(-0.08, -0.03, up), 0, 0.06 * (1 - up));
        ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.98, -1.82, up), 0, THREE.MathUtils.lerp(0.1, 0.14, up), 1, true);
        ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-2.25, -3.82, up), THREE.MathUtils.lerp(-0.18, 0, up), THREE.MathUtils.lerp(-0.42, -0.58, up), 1, true);
        ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.32, -1.82, up), 0, THREE.MathUtils.lerp(-0.08, -0.14, up), 1, true);
        ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.64, -3.82, up), THREE.MathUtils.lerp(0.1, 0, up), THREE.MathUtils.lerp(0.12, 0.58, up), 1, true);
      } else {
        const down = smoothstep((p - 0.38) / 0.62);
        const hold = 1 - down;
        ctx.addBoneCharDelta('Head', -0.03 * hold, 0, 0);
        ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-1.82, -0.22, down), 0, 0.14 * hold, hold, true);
        ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-3.82, -0.32, down), 0, -0.58 * hold, hold, true);
        ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-1.82, -0.22, down), 0, -0.14 * hold, hold, true);
        ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-3.82, -0.32, down), 0, 0.58 * hold, hold, true);
      }
    }
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  /** 4. Cheeky discreet bum scratch + quick guilty glance left & right! */
  scratch_bum(ctx) {
    const { t } = ctx;
    const u = (t % 3.2) / 3.2;

    // Sneaky guilty glance left → right → innocent forward!
    const glanceYaw =
      u < 0.25
        ? Math.sin((u / 0.25) * Math.PI) * 0.44
        : u < 0.55
          ? -Math.sin(((u - 0.25) / 0.30) * Math.PI) * 0.44
          : u < 0.78
            ? Math.sin(((u - 0.55) / 0.23) * Math.PI) * 0.28
            : 0;

    const reach =
      u < 0.20
        ? smoothstep(u / 0.20)
        : u < 0.78
          ? 1
          : 1 - smoothstep((u - 0.78) / 0.22);
    const wiggle = u >= 0.22 && u < 0.76 ? Math.sin(t * 20.0) : 0;

    ctx.addBoneCharDelta('Spine1', 0.05 * reach, -0.09 * reach, 0.03 * reach);
    ctx.addBoneCharDelta('Head', 0.04 * reach, glanceYaw, 0);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85 * reach);
    // FK-calibrated rear reach: upper arm abducts OUTWARD (`rz < 0`) & extends BACKWARD (`rx > 0`) cleanly
    // around the hip so elbow & palm stay strictly BEHIND the right buttock (`z <= -0.17m`, ZERO torso clipping!)
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(0.0, 0.42 + wiggle * 0.04, reach),
      0,
      THREE.MathUtils.lerp(-0.04, -0.22, reach),
      reach,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.08, 0.22 + wiggle * 0.08, reach),
      0,
      THREE.MathUtils.lerp(0.04, 0.52 + wiggle * 0.06, reach),
      reach,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 5. Occasional natural cough into raised fist right against mouth (2 realistic jolts!). */
  cough(ctx) {
    const { t } = ctx;
    const u = (t % 2.6) / 2.6;
    const armLift =
      u < 0.16 ? smoothstep(u / 0.16) : u < 0.78 ? 1 : 1 - smoothstep((u - 0.78) / 0.22);
    // Two distinct crisp chest jolts around u = 0.28 and u = 0.56
    const jolt1 = Math.exp(-Math.pow((u - 0.28) / 0.065, 2));
    const jolt2 = Math.exp(-Math.pow((u - 0.56) / 0.075, 2));
    const jolt = Math.max(jolt1, jolt2 * 0.9);

    ctx.addBoneCharDelta('Spine1', 0.05 * armLift + jolt * 0.15, -0.05 * armLift, 0);
    ctx.addBoneCharDelta('Head', 0.05 * armLift + jolt * 0.14, -0.08 * armLift, 0);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85 * armLift);
    // FK-calibrated palm-to-mouth contact: wrist sits below chin so curled hand/knuckles cover mouth directly!
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.15, -0.92 + jolt * 0.08, armLift),
      0,
      THREE.MathUtils.lerp(-0.06, 0.04, armLift),
      armLift,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.2, -2.96 + jolt * 0.1, armLift),
      0.14 * armLift,
      0.4 * armLift,
      armLift,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 6. Relaxed Watching TV on Sofa/Armchair (lounge + clear handheld black TV remote aim & click!). */
  watch_tv(ctx) {
    const { t } = ctx;
    const cycle = t % 4.0;
    // Clear, readable channel-flip aim with handheld black TV remote at cycle 1.2..3.4s + double click flick!
    const remoteLift =
      cycle >= 1.2 && cycle < 3.4 ? Math.sin(((cycle - 1.2) / 2.2) * Math.PI) : 0;
    const clickFlick =
      cycle >= 2.0 && cycle < 2.6 ? Math.sin(((cycle - 2.0) / 0.3) * Math.PI) * 0.07 : 0;
    const laughBob = Math.sin(t * 2.2) * 0.025;

    ctx.setBoneCharPose('Spine', -0.06, 0, 0, 0.88);
    ctx.setBoneCharPose('Spine1', -0.05 + laughBob, 0, Math.sin(t * 0.7) * 0.03, 0.88);
    ctx.setBoneCharPose('Head', -0.03 + laughBob * 1.4, Math.sin(t * 0.65) * 0.09, 0, 0.88);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Left arm resting comfortably on sofa cushion/lap; right arm lifts clearly aiming TV remote level at screen!
    ctx.setBoneCharPose('LeftArm', -0.26, 0.08, 0.18, 0.85, true);
    ctx.setBoneCharPose('LeftForeArm', -0.96, -0.18, -0.12, 0.85, true);
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.34, -0.78 + clickFlick * 0.4, remoteLift),
      -0.04,
      THREE.MathUtils.lerp(-0.1, -0.04, remoteLift),
      0.96,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-1.24, -1.78 - clickFlick, remoteLift),
      THREE.MathUtils.lerp(0.18, 0.06, remoteLift),
      THREE.MathUtils.lerp(0.12, 0.06, remoteLift),
      0.96,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 7. Sofa Video Game — Car Racing (leaning into steering corners with wrists locked tightly onto 16cm gamepad grips!). */
  sofa_game_racing(ctx) {
    const { t } = ctx;
    const steer = Math.sin(t * 1.65);
    const nitro = Math.max(0, Math.sin(t * 0.9 - 1.1));
    const thumb = Math.sin(t * 16.0) * 0.03;

    ctx.setBoneCharPose('Spine', 0.1 + nitro * 0.08, steer * 0.08, steer * 0.12, 0.96);
    ctx.setBoneCharPose('Spine1', 0.12 + nitro * 0.08, steer * 0.1, steer * 0.16, 0.96);
    ctx.setBoneCharPose('Head', -0.04 + nitro * 0.04, steer * 0.12, steer * 0.14, 0.95);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // FK-locked tight two-hand grip (`dLR ≈ 0.16..0.19m` across full steering lean!)
    ctx.setBoneCharPose('LeftArm', -0.54 - steer * 0.1 + thumb, 0.2, 0.05 + steer * 0.07, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.58 - steer * 0.12 + thumb, -0.46, -0.64, 1, true);
    ctx.setBoneCharPose('RightArm', -0.54 + steer * 0.1 - thumb, -0.2, -0.05 + steer * 0.07, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.58 + steer * 0.12 - thumb, 0.46, 0.64, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  /** 8. Sofa Video Game — Call of Duty FPS (locked-in forward "gamer lean" + rapid trigger bursts!). */
  sofa_game_fps(ctx) {
    const { t } = ctx;
    const aim = Math.sin(t * 2.8) * 0.08;
    const recoil = (t * 3.2) % 1 < 0.22 ? Math.sin(((t * 3.2) % 1) / 0.22 * Math.PI) * 0.09 : 0;
    const jitter = Math.sin(t * 24.0) * 0.035;

    // Classic intense forward gamer-lean, elbows close to knees, eyes locked on crosshair!
    ctx.setBoneCharPose('Spine', 0.18, aim * 0.4, 0, 0.96);
    ctx.setBoneCharPose('Spine1', 0.22 - recoil * 0.35, aim * 0.6, 0, 0.96);
    ctx.setBoneCharPose('Head', -0.16 + recoil * 0.4, aim * 1.1, 0, 0.95);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('LeftArm', -0.68 + jitter, 0.26, 0.08, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.62 - recoil + jitter, -0.48, -0.46, 1, true);
    ctx.setBoneCharPose('RightArm', -0.68 - jitter, -0.26, -0.08, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.62 - recoil - jitter, 0.48, 0.46, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  /** 9. Sofa Video Game — Poker Night (cool lean-back scan + periodic confident ALL-IN push!). */
  sofa_game_poker(ctx) {
    const { t } = ctx;
    const cycle = t % 6.4;
    const allInPush =
      cycle >= 4.4 && cycle < 5.6 ? Math.sin(((cycle - 4.4) / 1.2) * Math.PI) : 0;
    const scan = Math.sin(t * 1.05) * 0.14;

    // Relaxed poker-face lean-back alternating with sudden confident forward ALL-IN lean!
    ctx.setBoneCharPose('Spine', THREE.MathUtils.lerp(-0.08, 0.16, allInPush), 0, 0, 0.94);
    ctx.setBoneCharPose('Spine1', THREE.MathUtils.lerp(-0.06, 0.14, allInPush), scan * 0.25, 0, 0.94);
    ctx.setBoneCharPose(
      'Head',
      THREE.MathUtils.lerp(-0.04, 0.08, allInPush),
      scan,
      Math.cos(t * 0.7) * 0.05,
      0.94
    );
    ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.42, -0.66, allInPush), 0.22, 0.12, 1, true);
    ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-1.32, -1.58, allInPush), -0.42, -0.42, 1, true);
    ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.42, -0.66, allInPush), -0.22, -0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-1.32, -1.58, allInPush), 0.42, 0.42, 1, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
