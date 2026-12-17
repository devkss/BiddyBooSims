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

    ctx.addBoneCharDelta('Spine1', 0.04 * lift, -0.04 * lift, 0);
    ctx.addBoneCharDelta(
      'Head',
      (0.08 + stroke * 0.03) * lift,
      -0.08 * lift,
      -0.07 * lift
    );
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.78 * lift);
    // Right elbow tucked inward across ribcage & forearm bent acutely so fingers stroke right along chin & beard!
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.18, -0.78 - stroke * 0.05, lift),
      0.04 * lift,
      THREE.MathUtils.lerp(-0.08, 0.08, lift),
      lift,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.22, -2.84 + stroke * 0.14, lift),
      0.10 * lift,
      0.56 * lift,
      lift,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 2. Puzzled / idle head scratch near right temple & crown. */
  scratch_head(ctx) {
    const { t } = ctx;
    const u = (t % 3.4) / 3.4;
    const lift =
      u < 0.18 ? smoothstep(u / 0.18) : u < 0.80 ? 1 : 1 - smoothstep((u - 0.80) / 0.20);
    const rub = u >= 0.18 && u < 0.80 ? Math.sin(t * 16.0) : 0;

    ctx.addBoneCharDelta('Spine1', 0.03 * lift, -0.05 * lift, -0.04 * lift);
    ctx.addBoneCharDelta(
      'Head',
      0.06 * lift,
      0.12 * lift,
      (-0.15 + rub * 0.025) * lift
    );
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.8 * lift);
    // Elbow lifted outward cleanly beside head; forearm bends in to scratch scalp!
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.15, -1.68 + rub * 0.05, lift),
      -0.18 * lift,
      -0.68 * lift,
      lift,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.25, -2.52 + rub * 0.12, lift),
      0.14 * lift,
      0.78 * lift,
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

    if (u < 0.18) {
      // Phase A: Both hands rise cleanly to temples to lift glasses off nose
      const a = smoothstep(u / 0.18);
      ctx.addBoneCharDelta('Head', -0.04 * a, 0, 0);
      ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-0.2, -1.22, a), 0.12 * a, 0.36 * a, 1, true);
      ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-0.3, -2.36, a), -0.18 * a, -0.44 * a, 1, true);
      ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-0.2, -1.22, a), -0.12 * a, -0.36 * a, 1, true);
      ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-0.3, -2.36, a), 0.18 * a, 0.44 * a, 1, true);
    } else if (u < 0.64) {
      // Phase B: Lower glasses in front of chest; right hand briskly polishes left & right lenses!
      const p = (u - 0.18) / 0.46;
      const settle = smoothstep(Math.min(1, p / 0.16));
      const wipe = Math.sin(t * 14.5) * 0.16;
      const lensSide = p < 0.5 ? -0.06 : 0.06;
      ctx.addBoneCharDelta('Spine1', 0.08 * settle, 0, 0);
      ctx.addBoneCharDelta('Head', THREE.MathUtils.lerp(-0.04, 0.28, settle), lensSide * 0.8 * settle, 0);
      ctx.setBoneCharPose(
        'LeftArm',
        THREE.MathUtils.lerp(-1.22, -0.56, settle),
        THREE.MathUtils.lerp(0.12, 0.18, settle),
        THREE.MathUtils.lerp(0.36, 0.08, settle),
        1,
        true
      );
      ctx.setBoneCharPose(
        'LeftForeArm',
        THREE.MathUtils.lerp(-2.36, -1.58, settle),
        THREE.MathUtils.lerp(-0.18, -0.42, settle),
        THREE.MathUtils.lerp(-0.44, -0.36, settle),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightArm',
        THREE.MathUtils.lerp(-1.22, -0.54 + wipe * 0.35, settle),
        THREE.MathUtils.lerp(-0.12, -0.18 + lensSide, settle),
        THREE.MathUtils.lerp(-0.36, -0.08, settle),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightForeArm',
        THREE.MathUtils.lerp(-2.36, -1.56 + wipe, settle),
        THREE.MathUtils.lerp(0.18, 0.44 + wipe * 0.5, settle),
        THREE.MathUtils.lerp(0.44, 0.42, settle),
        1,
        true
      );
    } else if (u < 0.80) {
      // Phase C: Hold glasses up slightly toward the light & inspect lenses critically!
      const p = (u - 0.64) / 0.16;
      const raise = smoothstep(Math.min(1, p / 0.45));
      ctx.addBoneCharDelta('Head', THREE.MathUtils.lerp(0.28, -0.08, raise), Math.sin(p * Math.PI * 2) * 0.16, 0.06 * raise);
      ctx.setBoneCharPose(
        'LeftArm',
        THREE.MathUtils.lerp(-0.56, -0.96, raise),
        THREE.MathUtils.lerp(0.18, 0.12, raise),
        THREE.MathUtils.lerp(0.08, 0.12, raise),
        1,
        true
      );
      ctx.setBoneCharPose(
        'LeftForeArm',
        THREE.MathUtils.lerp(-1.58, -1.84, raise),
        THREE.MathUtils.lerp(-0.42, -0.32, raise),
        THREE.MathUtils.lerp(-0.36, -0.28, raise),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightArm',
        THREE.MathUtils.lerp(-0.54, -0.32, raise),
        THREE.MathUtils.lerp(-0.18, -0.06, raise),
        THREE.MathUtils.lerp(-0.08, -0.1, raise),
        1,
        true
      );
      ctx.setBoneCharPose(
        'RightForeArm',
        THREE.MathUtils.lerp(-1.56, -0.62, raise),
        THREE.MathUtils.lerp(0.44, 0.12, raise),
        THREE.MathUtils.lerp(0.42, 0.1, raise),
        1,
        true
      );
    } else {
      // Phase D: Continuous transition from Phase C inspection UP to temples (peaking at u=0.87 for swap),
      // then lowering smoothly back to relaxed sides!
      const p = (u - 0.80) / 0.20;
      if (p < 0.38) {
        const up = smoothstep(p / 0.38);
        ctx.addBoneCharDelta('Head', THREE.MathUtils.lerp(-0.08, -0.03, up), 0, 0.06 * (1 - up));
        ctx.setBoneCharPose(
          'LeftArm',
          THREE.MathUtils.lerp(-0.96, -1.24, up),
          THREE.MathUtils.lerp(0.12, 0.12, up),
          THREE.MathUtils.lerp(0.12, 0.34, up),
          1,
          true
        );
        ctx.setBoneCharPose(
          'LeftForeArm',
          THREE.MathUtils.lerp(-1.84, -2.38, up),
          THREE.MathUtils.lerp(-0.32, -0.18, up),
          THREE.MathUtils.lerp(-0.28, -0.42, up),
          1,
          true
        );
        ctx.setBoneCharPose(
          'RightArm',
          THREE.MathUtils.lerp(-0.32, -1.24, up),
          THREE.MathUtils.lerp(-0.06, -0.12, up),
          THREE.MathUtils.lerp(-0.1, -0.34, up),
          1,
          true
        );
        ctx.setBoneCharPose(
          'RightForeArm',
          THREE.MathUtils.lerp(-0.62, -2.38, up),
          THREE.MathUtils.lerp(0.12, 0.18, up),
          THREE.MathUtils.lerp(0.1, 0.42, up),
          1,
          true
        );
      } else {
        const down = smoothstep((p - 0.38) / 0.62);
        const hold = 1 - down;
        ctx.addBoneCharDelta('Head', -0.03 * hold, 0, 0);
        ctx.setBoneCharPose('LeftArm', THREE.MathUtils.lerp(-1.24, -0.22, down), 0.12 * hold, 0.34 * hold, hold, true);
        ctx.setBoneCharPose('LeftForeArm', THREE.MathUtils.lerp(-2.38, -0.32, down), -0.18 * hold, -0.42 * hold, hold, true);
        ctx.setBoneCharPose('RightArm', THREE.MathUtils.lerp(-1.24, -0.22, down), -0.12 * hold, -0.34 * hold, hold, true);
        ctx.setBoneCharPose('RightForeArm', THREE.MathUtils.lerp(-2.38, -0.32, down), 0.18 * hold, 0.42 * hold, hold, true);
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

    ctx.addBoneCharDelta('Spine1', 0.05 * reach, -0.10 * reach, 0.04 * reach);
    ctx.addBoneCharDelta('Head', 0.04 * reach, glanceYaw, 0);
    // Right hand reaches neatly behind hip/back pocket with rapid cheeky scratch wiggle
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(0.0, 0.52 + wiggle * 0.06, reach),
      0.16 * reach,
      0.18 * reach,
      reach,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.12, -0.58 + wiggle * 0.14, reach),
      -0.38 * reach,
      0.34 * reach,
      reach,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 5. Occasional natural cough into raised bent fist/elbow (2 realistic jolts!). */
  cough(ctx) {
    const { t } = ctx;
    const u = (t % 2.6) / 2.6;
    const armLift =
      u < 0.16 ? smoothstep(u / 0.16) : u < 0.78 ? 1 : 1 - smoothstep((u - 0.78) / 0.22);
    // Two distinct crisp chest jolts around u = 0.28 and u = 0.56
    const jolt1 = Math.exp(-Math.pow((u - 0.28) / 0.065, 2));
    const jolt2 = Math.exp(-Math.pow((u - 0.56) / 0.075, 2));
    const jolt = Math.max(jolt1, jolt2 * 0.9);

    ctx.addBoneCharDelta('Spine1', -0.05 * armLift + jolt * 0.22, -0.06 * armLift, 0);
    ctx.addBoneCharDelta('Head', -0.06 * armLift + jolt * 0.20, -0.12 * armLift, 0);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.8 * armLift);
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.15, -1.06 + jolt * 0.12, armLift),
      0.02 * armLift,
      THREE.MathUtils.lerp(-0.08, 0.06, armLift),
      armLift,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.2, -3.08 + jolt * 0.12, armLift),
      0.14 * armLift,
      0.54 * armLift,
      armLift,
      true
    );
    ctx.straightenRightWrist();
  },

  /** 6. Relaxed Watching TV on Sofa/Armchair (lounge + periodic remote click / chuckle / goal pump!). */
  watch_tv(ctx) {
    const { t } = ctx;
    const cycle = t % 6.0;
    // Periodic subtle remote-click gesture at cycle 4.2..5.2s, gentle laugh/chuckle bob elsewhere
    const remoteLift =
      cycle >= 4.2 && cycle < 5.2 ? Math.sin(((cycle - 4.2) / 1.0) * Math.PI) : 0;
    const laughBob = Math.sin(t * 2.2) * 0.025;

    ctx.setBoneCharPose('Spine', -0.06, 0, 0, 0.88);
    ctx.setBoneCharPose('Spine1', -0.05 + laughBob, 0, Math.sin(t * 0.7) * 0.03, 0.88);
    ctx.setBoneCharPose('Head', -0.03 + laughBob * 1.4, Math.sin(t * 0.65) * 0.09, 0, 0.88);
    // Left arm resting comfortably on sofa cushion/lap; right arm lifts occasionally to aim TV remote!
    ctx.setBoneCharPose('LeftArm', -0.26, 0.08, 0.18, 0.85, true);
    ctx.setBoneCharPose('LeftForeArm', -0.96, -0.18, -0.12, 0.85, true);
    ctx.setBoneCharPose(
      'RightArm',
      THREE.MathUtils.lerp(-0.28, -0.82, remoteLift),
      -0.06,
      THREE.MathUtils.lerp(-0.18, -0.08, remoteLift),
      0.9,
      true
    );
    ctx.setBoneCharPose(
      'RightForeArm',
      THREE.MathUtils.lerp(-0.98, -1.42, remoteLift),
      0.24,
      0.14,
      0.9,
      true
    );
  },

  /** 7. Sofa Video Game — Car Racing (leaning dramatically into steering corners with gamepad!). */
  sofa_game_racing(ctx) {
    const { t } = ctx;
    const steer = Math.sin(t * 1.65);
    const nitro = Math.max(0, Math.sin(t * 0.9 - 1.1));
    const thumb = Math.sin(t * 16.0) * 0.04;

    ctx.setBoneCharPose('Spine', 0.10 + nitro * 0.08, steer * 0.08, steer * 0.12, 0.96);
    ctx.setBoneCharPose('Spine1', 0.12 + nitro * 0.08, steer * 0.10, steer * 0.16, 0.96);
    ctx.setBoneCharPose('Head', -0.04 + nitro * 0.04, steer * 0.12, steer * 0.14, 0.95);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0, 0.85);
    // Both hands clutching wireless gamepad tilted dynamically into each hairpin turn!
    ctx.setBoneCharPose('LeftArm', -0.58 - steer * 0.14 + thumb, 0.22, 0.12 + steer * 0.12, 1, true);
    ctx.setBoneCharPose('LeftForeArm', -1.52 - steer * 0.18 + thumb, -0.45, -0.44, 1, true);
    ctx.setBoneCharPose('RightArm', -0.58 + steer * 0.14 - thumb, -0.22, -0.12 + steer * 0.12, 1, true);
    ctx.setBoneCharPose('RightForeArm', -1.52 + steer * 0.18 - thumb, 0.45, 0.44, 1, true);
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
