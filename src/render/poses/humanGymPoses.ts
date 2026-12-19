import * as THREE from 'three';
import type { HumanPoseContext, HumanPoseEvaluator } from './types';

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(v: number): number {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
}

function easeOutCubic(v: number): number {
  const c = clamp01(v);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(v: number): number {
  const c = clamp01(v);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export interface GymExertionFacialState {
  active: boolean;
  /** 0..1 physical strain / brow furrow / clenched jaw effort */
  effort: number;
  /** 0..1 mouth opening for sharp exhales & rhythmic heavy panting */
  breathOpen: number;
  /** 0..1 subtle smile (drops during hard reps, brief proud grin on jump apex/lockout) */
  smile: number;
  /** Small rhythmic chest/ribcage breathing heave (radians) */
  chestHeave: number;
}

const NEUTRAL_EXERTION: GymExertionFacialState = {
  active: false,
  effort: 0,
  breathOpen: 0,
  smile: 0.68,
  chestHeave: 0,
};

/**
 * Evaluates a single video-researched Press-Up rep (`u` in `0..1`):
 * - `0.00..0.46`: Controlled eccentric descent (chest drops toward mat, elbows flare 38° back)
 * - `0.46..0.56`: Brief tense chest-hover hold (~2 inches above floor)
 * - `0.56..0.86`: Crisp concentric push-up back to locked high plank
 * - `0.86..1.00`: Top-plank core lock & heavy recovery breath
 */
export function evaluatePressUpRep(u: number): { down: number; effort: number; exhale: number } {
  if (u < 0.46) {
    const p = smoothstep(u / 0.46);
    return { down: p, effort: 0.22 + p * 0.48, exhale: 0.14 + (1 - p) * 0.18 };
  }
  if (u < 0.56) {
    return { down: 1, effort: 0.88, exhale: 0.22 };
  }
  if (u < 0.86) {
    const p = (u - 0.56) / 0.30;
    const up = easeOutCubic(p);
    // Concentric drive = peak facial strain & sharp exhale puff!
    const peakDrive = Math.sin(p * Math.PI);
    return { down: 1 - up, effort: 0.52 + peakDrive * 0.48, exhale: 0.32 + peakDrive * 0.46 };
  }
  const r = (u - 0.86) / 0.14;
  return { down: 0, effort: 0.24 * (1 - r), exhale: 0.26 + Math.sin(r * Math.PI) * 0.28 };
}

/**
 * Applies exact biomechanical High-Plank <-> Bottom Push-Up pose (`down` in `0..1`, `blend` in `0..1`)
 * in character space:
 * - Rigid 180° body line (Ear -> Shoulder -> Hip -> Knee -> Ankle) pivoting around planted balls of feet!
 * - Elbows flare naturally 35-42° back beside ribs (NEVER chicken-winged 90° out) while forearms stay
 *   nearly vertical keeping wrists stacked directly over hands planted cleanly on the mat!
 */
function applyPronePressUpPose(
  ctx: HumanPoseContext,
  down: number,
  t: number,
  blend = 1.0
): void {
  const breathe = Math.sin(t * 5.2) * 0.012 * (1 - down * 0.6);

  // Body inclination rotates cleanly around anchored toes: High Plank (~18° above floor) -> Bottom (~3.5°)
  // Elevated +2.4cm above floor so both palms sit strictly flush on top of the Pilates mat (never dipping < y=0!).
  const bodyPitch = THREE.MathUtils.lerp(1.26, 1.5, down);
  const hipsY = THREE.MathUtils.lerp(0.374, 0.168, down) + breathe * 0.35;
  const hipsZ = THREE.MathUtils.lerp(-0.04, 0.01, down);

  ctx.setHipsCharPosition(0, hipsY, hipsZ, blend);
  ctx.setBoneCharPose('Hips', bodyPitch, 0, 0, blend);
  ctx.setBoneCharPose('Spine', bodyPitch - 0.02 + breathe, 0, 0, blend);
  ctx.setBoneCharPose('Spine1', bodyPitch - 0.03 + breathe, 0, 0, blend);
  ctx.setBoneCharPose('Spine2', bodyPitch - 0.02, 0, 0, blend);

  // Neutral cervical spine looking slightly forward-down at the mat ahead of fingertips
  const headPitch = bodyPitch - THREE.MathUtils.lerp(0.34, 0.46, down);
  ctx.setBoneCharPose('Neck', headPitch + 0.14, 0, 0, blend);
  ctx.setBoneCharPose('Head', headPitch, Math.sin(t * 1.4) * 0.03, 0, blend);

  // Straight locked plank legs with dorsiflexed ankles planting balls of feet firmly on the mat
  ctx.setBoneCharPose('LeftUpLeg', bodyPitch + 0.01, 0, 0.06, blend);
  ctx.setBoneCharPose('LeftLeg', bodyPitch + 0.03, 0, 0.02, blend);
  ctx.setBoneCharPose('LeftFoot', bodyPitch - 1.04, 0, 0, blend);
  ctx.setBoneCharPose('RightUpLeg', bodyPitch + 0.01, 0, -0.06, blend);
  ctx.setBoneCharPose('RightLeg', bodyPitch + 0.03, 0, -0.02, blend);
  ctx.setBoneCharPose('RightFoot', bodyPitch - 1.04, 0, 0, blend);

  // Scapular protraction at top -> slight retraction at bottom; 38° athletic elbow flare back toward ribs!
  ctx.setBoneCharPose('LeftShoulder', 0, 0, -0.06 * down, blend * 0.85);
  ctx.setBoneCharPose('RightShoulder', 0, 0, 0.06 * down, blend * 0.85);

  // High Plank: straight down (-Y) into mat. Bottom: upper arm angles UP-BACK (+1.72) & out (+0.50) at ~38°
  // while forearm stays almost vertical (-0.06) keeping wrists stacked over planted palms!
  const upperX = THREE.MathUtils.lerp(-0.05, 1.72, down);
  const upperZ = THREE.MathUtils.lerp(0.11, 0.50, down);
  const foreX = THREE.MathUtils.lerp(-0.04, -0.08, down);
  const foreZ = THREE.MathUtils.lerp(0.04, -0.22, down);

  ctx.setBoneCharPose('LeftArm', upperX, 0.08 * down, upperZ, blend, true);
  ctx.setBoneCharPose('LeftForeArm', foreX, -0.25 * down, foreZ, blend, true);
  ctx.setBoneCharPose('RightArm', upperX, -0.08 * down, -upperZ, blend, true);
  ctx.setBoneCharPose('RightForeArm', foreX, 0.25 * down, -foreZ, blend, true);
  ctx.straightenLeftWrist();
  ctx.straightenRightWrist();
}

/**
 * Applies a deep athletic crouch / squat-plant pose (`depth` in `0..1`, `reachMat` in `0..1`)
 * used for Burpee Phase 1 (Squat Plant), Phase 4 (Tuck-In), and Phase 6 (Cushioned Landing).
 */
function applyBurpeeSquatPose(
  ctx: HumanPoseContext,
  depth: number,
  reachMat: number,
  blend = 1.0
): void {
  const restY = ctx.restHipsCharPos.y;
  const hipsY = THREE.MathUtils.lerp(restY, 0.45, depth);
  const hipsZ = THREE.MathUtils.lerp(0, -0.14, depth);

  ctx.setHipsCharPosition(0, hipsY, hipsZ, blend);
  ctx.setBoneCharPose('Hips', 0.24 * depth, 0, 0, blend);
  ctx.setBoneCharPose('Spine', 0.62 * depth, 0, 0, blend);
  ctx.setBoneCharPose('Spine1', 0.74 * depth, 0, 0, blend);
  ctx.setBoneCharPose('Spine2', 0.80 * depth, 0, 0, blend);
  ctx.setBoneCharPose('Neck', 0.36 * depth, 0, 0, blend);
  ctx.setBoneCharPose('Head', 0.20 * depth, 0, 0, blend);

  // Knees flex ~90°, shins angle slightly forward, feet planted wide & flat
  ctx.setBoneCharPose('LeftUpLeg', -1.32 * depth, 0.08 * depth, 0.14 * depth, blend);
  ctx.setBoneCharPose('LeftLeg', 0.56 * depth, 0, 0.02, blend);
  ctx.setBoneCharPose('LeftFoot', 0.04 * depth, 0, 0, blend);
  ctx.setBoneCharPose('RightUpLeg', -1.32 * depth, -0.08 * depth, -0.14 * depth, blend);
  ctx.setBoneCharPose('RightLeg', 0.56 * depth, 0, -0.02, blend);
  ctx.setBoneCharPose('RightFoot', 0.04 * depth, 0, 0, blend);

  ctx.setBoneCharPose('LeftShoulder', 0, 0, 0, blend * 0.85);
  ctx.setBoneCharPose('RightShoulder', 0, 0, 0, blend * 0.85);
  const armX = THREE.MathUtils.lerp(-0.18 * depth, -0.34, reachMat);
  const foreX = THREE.MathUtils.lerp(-0.42 * depth, -0.26, reachMat);
  const armZ = THREE.MathUtils.lerp(0.16, 0.12, reachMat);
  ctx.setBoneCharPose('LeftArm', armX, 0, armZ, blend, true);
  ctx.setBoneCharPose('LeftForeArm', foreX, 0, 0.04, blend, true);
  ctx.setBoneCharPose('RightArm', armX, 0, -armZ, blend, true);
  ctx.setBoneCharPose('RightForeArm', foreX, 0, -0.04, blend, true);
  ctx.straightenLeftWrist();
  ctx.straightenRightWrist();
}

/**
 * Evaluates a complete 6-phase biomechanical Full Burpee (`u` in `0..1`, `3.4s` cycle):
 * 1. `0.00..0.15`: Rapid Squat Drop & Hand Plant
 * 2. `0.15..0.27`: Explosive Foot Thrust Back into 180° High Plank
 * 3. `0.27..0.53`: Full Chest-to-Floor Push-Up (down + explosive press up)
 * 4. `0.53..0.66`: Explosive Core Tuck-In (feet snap forward behind hands)
 * 5. `0.66..0.86`: Triple-Extension Vertical Jump & Overhead Arms Reach
 * 6. `0.86..1.00`: Cushioned Athletic Squat Landing & Reset
 */
function applyFullBurpeePose(ctx: HumanPoseContext, u: number, t: number): void {
  const restY = ctx.restHipsCharPos.y;

  if (u < 0.15) {
    // Phase 1: Squat Drop & Hand Plant
    const p = smoothstep(u / 0.15);
    applyBurpeeSquatPose(ctx, p, smoothstep((u - 0.03) / 0.12));
    return;
  }

  if (u < 0.27) {
    // Phase 2: Foot Thrust Back (Squat Plant -> High Plank)
    const p = easeOutCubic((u - 0.15) / 0.12);
    applyBurpeeSquatPose(ctx, 1, 1, 1);
    applyPronePressUpPose(ctx, 0, t, p);
    return;
  }

  if (u < 0.53) {
    // Phase 3: Full Chest-to-Floor Push-Up inside the burpee!
    const pu = (u - 0.27) / 0.26;
    const down =
      pu < 0.44
        ? smoothstep(pu / 0.44)
        : pu < 0.54
          ? 1
          : 1 - easeOutCubic((pu - 0.54) / 0.46);
    applyPronePressUpPose(ctx, down, t, 1.0);
    return;
  }

  if (u < 0.66) {
    // Phase 4: Explosive Foot Thrust In (High Plank -> Athletic Spring Crouch)
    const p = easeOutCubic((u - 0.53) / 0.13);
    applyPronePressUpPose(ctx, 0, t, 1);
    applyBurpeeSquatPose(ctx, 1, 1 - p * 0.45, p);
    return;
  }

  if (u < 0.86) {
    // Phase 5: Explosive Vertical Jump & Overhead Reach!
    const p = (u - 0.66) / 0.20;
    const launch = smoothstep(Math.min(1, p / 0.25));
    const airArc = Math.sin(clamp01((p - 0.10) / 0.85) * Math.PI);
    const crouchRem = 1 - launch;

    const jumpY = THREE.MathUtils.lerp(0.45, restY, launch) + airArc * 0.34;
    ctx.setHipsCharPosition(0, jumpY, -0.14 * crouchRem, 0.98);
    ctx.setBoneCharPose('Hips', 0.22 * crouchRem - 0.04 * airArc, 0, 0, 0.96);
    ctx.setBoneCharPose('Spine', 0.55 * crouchRem - 0.06 * airArc, 0, 0, 0.96);
    ctx.setBoneCharPose('Spine1', 0.65 * crouchRem - 0.06 * airArc, 0, 0, 0.96);
    ctx.setBoneCharPose('Spine2', 0.68 * crouchRem - 0.05 * airArc, 0, 0, 0.96);
    ctx.setBoneCharPose('Neck', 0.28 * crouchRem - 0.06 * airArc, 0, 0, 0.94);
    ctx.setBoneCharPose('Head', 0.16 * crouchRem - 0.12 * airArc, 0, 0, 0.94);

    // Triple extension (hips + knees straight, ankles plantar-flexed slightly in mid-air!)
    const kneeTuck = crouchRem * 1.25;
    const airPoint = airArc * 0.24;
    ctx.setBoneCharPose('LeftUpLeg', -kneeTuck + 0.04 * airArc, 0, 0.10 * crouchRem + 0.06, 0.96);
    ctx.setBoneCharPose('LeftLeg', 0.56 * crouchRem + 0.14 * airArc, 0, 0, 0.96);
    ctx.setBoneCharPose('LeftFoot', airPoint, 0, 0, 0.92);
    ctx.setBoneCharPose('RightUpLeg', -kneeTuck + 0.04 * airArc, 0, -0.10 * crouchRem - 0.06, 0.96);
    ctx.setBoneCharPose('RightLeg', 0.56 * crouchRem + 0.14 * airArc, 0, 0, 0.96);
    ctx.setBoneCharPose('RightFoot', airPoint, 0, 0, 0.92);

    // Both arms launch explosively overhead into athletic V-clap / high reach!
    const reachUp = easeOutCubic(Math.min(1, p / 0.52));
    const dropDown = smoothstep((p - 0.72) / 0.28);
    const armLift = reachUp * (1 - dropDown * 0.45);
    const armX = THREE.MathUtils.lerp(-0.42, -2.84, armLift);
    const foreX = THREE.MathUtils.lerp(-0.55, -2.92, armLift);
    const armZ = THREE.MathUtils.lerp(0.14, 0.26, armLift);

    ctx.setBoneCharPose('LeftShoulder', 0, 0, 0.14 * armLift, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, -0.14 * armLift, 0.85);
    ctx.setBoneCharPose('LeftArm', armX, 0, armZ, 0.98, true);
    ctx.setBoneCharPose('LeftForeArm', foreX, 0, -0.06 * armLift, 0.98, true);
    ctx.setBoneCharPose('RightArm', armX, 0, -armZ, 0.98, true);
    ctx.setBoneCharPose('RightForeArm', foreX, 0, 0.06 * armLift, 0.98, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
    return;
  }

  // Phase 6: Cushioned Athletic Squat Landing (0.86..1.00) absorbing kinetic impact smoothly!
  const lp = (u - 0.86) / 0.14;
  const absorb = Math.sin(lp * Math.PI) * 0.42;
  applyBurpeeSquatPose(ctx, absorb, 0, 0.96);
}

/**
 * Pure phase-synced Russian Kettlebell Swing evaluator (`u` in `0..1`, `1.48s` cycle) capturing
 * authentic **hip-before-arms ballistic lag**:
 * - Hips snap explosively to tall plank BEFORE the bell floats up to sternum height!
 * - Torso stays tall during the gravity drop ("play chicken with the bell") and hinges back ONLY
 *   when forearms graze upper thighs!
 */
export function evaluateKettlebellSwingPhase(u: number): {
  /** 0 = tall hard plank lock, 1 = deep backswing hip-hinge */
  hinge: number;
  /** -0.36 (behind thighs at backswing) .. +1.0 (chest-high float) */
  armSwing: number;
  /** 0..1 explosive glute-snap exertion spike */
  driveEffort: number;
  /** 0..1 sharp exhale / recovery panting */
  exhale: number;
} {
  let hinge = 0;
  let armSwing = 0;
  let driveEffort = 0.25;
  let exhale = 0.25;

  if (u < 0.26) {
    // 1. Deep Backswing Load: hips drive deeply back as bell passes behind thighs
    const p = smoothstep(u / 0.26);
    hinge = THREE.MathUtils.lerp(0.75, 1.0, p);
    armSwing = THREE.MathUtils.lerp(-0.18, -0.36, p);
    driveEffort = 0.35 + p * 0.25;
    exhale = 0.16;
  } else if (u < 0.45) {
    // 2. Explosive Hip-Snap Drive: hips snap violently to 0 (locked tall plank) AHEAD of the arms!
    const p = (u - 0.26) / 0.19;
    hinge = 1 - easeOutCubic(p);
    armSwing = THREE.MathUtils.lerp(-0.36, 0.72, easeInOutQuad(p));
    const burst = Math.sin(p * Math.PI);
    driveEffort = 0.55 + burst * 0.45;
    exhale = 0.35 + burst * 0.52;
  } else if (u < 0.67) {
    // 3. Weightless Top Float: hips stay HARD-LOCKED tall plank while bell coasts to chest apex!
    const p = (u - 0.45) / 0.22;
    hinge = 0;
    armSwing = 0.72 + Math.sin(p * Math.PI) * 0.28;
    driveEffort = 0.42 * (1 - p * 0.5);
    exhale = 0.42 + (1 - p) * 0.22;
  } else if (u < 0.83) {
    // 4. Gravity Drop ("Chicken Game"): torso stays upright until forearms near upper thighs!
    const p = smoothstep((u - 0.67) / 0.16);
    hinge = p * 0.12;
    armSwing = THREE.MathUtils.lerp(0.72, 0.06, p);
    driveEffort = 0.18;
    exhale = 0.26 + Math.sin(p * Math.PI) * 0.18;
  } else {
    // 5. Late Hinge Catch: forearms connect with hips -> hips snap back smoothly into hinge!
    const p = smoothstep((u - 0.83) / 0.17);
    hinge = THREE.MathUtils.lerp(0.12, 0.75, p);
    armSwing = THREE.MathUtils.lerp(0.06, -0.18, p);
    driveEffort = 0.28 + p * 0.18;
    exhale = 0.18;
  }

  return { hinge, armSwing, driveEffort, exhale };
}

/**
 * Pure smooth asymmetric bicep curl rep curve (`p` in `0..1`):
 * Explosive concentric lift (0..0.34), peak bicep squeeze (0.34..0.48), controlled slow eccentric (0.48..0.88).
 */
export function evaluateBicepCurlRep(p: number): { curl: number; effort: number } {
  if (p < 0.34) {
    const up = easeOutCubic(p / 0.34);
    return { curl: up, effort: 0.35 + up * 0.55 };
  }
  if (p < 0.48) {
    return { curl: 1.0, effort: 0.92 };
  }
  if (p < 0.88) {
    const down = smoothstep((p - 0.48) / 0.40);
    return { curl: 1 - down, effort: 0.42 * (1 - down) + 0.12 };
  }
  return { curl: 0, effort: 0.12 };
}

/**
 * Computes realistic phase-synced facial exertion, brow furrow, heavy breathing mouth open,
 * and chest heave for all 5 gym actions — consumed by BOTH 3D GLB morphs & Classic Kandy!
 */
export function evaluateGymExertion(action: string, elapsed: number): GymExertionFacialState {
  if (
    action !== 'press_ups' &&
    action !== 'burpees' &&
    action !== 'pilates_exercise' &&
    action !== 'dumbbell_curls' &&
    action !== 'kettlebell_swings'
  ) {
    return NEUTRAL_EXERTION;
  }

  // Rhythmic heavy breathing baseline (~1.45 Hz athletic panting during intense workout)
  const pantWave = 0.5 + 0.5 * Math.sin(elapsed * 8.6);
  const heave = Math.sin(elapsed * 8.6) * 0.018;

  if (action === 'press_ups') {
    const u = (elapsed % 2.0) / 2.0;
    const { effort, exhale } = evaluatePressUpRep(u);
    return {
      active: true,
      effort,
      breathOpen: Math.min(0.82, exhale * 0.72 + pantWave * 0.18),
      smile: Math.max(0.04, 0.24 - effort * 0.20),
      chestHeave: heave,
    };
  }

  if (action === 'burpees') {
    const u = (elapsed % 3.4) / 3.4;
    let effort = 0.35;
    let breathOpen = 0.28 + pantWave * 0.36;
    let smile = 0.12;
    if (u >= 0.27 && u < 0.53) {
      // Push-up inside burpee: high strain
      effort = 0.82;
      breathOpen = 0.38 + pantWave * 0.24;
      smile = 0.04;
    } else if (u >= 0.66 && u < 0.86) {
      // Explosive jump apex: sharp exertion burst + triumphant flash grin!
      effort = 0.76;
      breathOpen = 0.62;
      smile = 0.42;
    } else if (u >= 0.86) {
      // Heavy landing panting!
      effort = 0.32;
      breathOpen = 0.52 + pantWave * 0.34;
      smile = 0.18;
    }
    return { active: true, effort, breathOpen: Math.min(0.92, breathOpen), smile, chestHeave: heave * 1.35 };
  }

  if (action === 'pilates_exercise') {
    // Combined Mat Circuit: 0..6.0s Press-Ups -> 6.6..13.4s Full Burpees
    const c = elapsed % 14.0;
    if (c < 6.0) {
      return evaluateGymExertion('press_ups', c);
    }
    if (c >= 6.6 && c < 13.4) {
      return evaluateGymExertion('burpees', c - 6.6);
    }
    return {
      active: true,
      effort: 0.28,
      breathOpen: 0.38 + pantWave * 0.34,
      smile: 0.24,
      chestHeave: heave * 1.2,
    };
  }

  if (action === 'kettlebell_swings') {
    const u = (elapsed % 1.48) / 1.48;
    const { driveEffort, exhale } = evaluateKettlebellSwingPhase(u);
    return {
      active: true,
      effort: driveEffort,
      breathOpen: Math.min(0.86, exhale * 0.78 + pantWave * 0.20),
      smile: Math.max(0.06, 0.26 - driveEffort * 0.20),
      chestHeave: heave * 1.15,
    };
  }

  // `dumbbell_curls` (7.6s continuous Curl-to-Press)
  const c = elapsed % 7.6;
  if (c < 4.4) {
    const rep = (c % 2.2) / 2.2;
    const { effort } = evaluateBicepCurlRep(rep);
    return {
      active: true,
      effort,
      breathOpen: Math.min(0.68, 0.16 + effort * 0.34 + pantWave * 0.16),
      smile: Math.max(0.08, 0.32 - effort * 0.22),
      chestHeave: heave * 0.9,
    };
  }
  const pressU = (c - 4.4) / 3.2;
  const peakPress = pressU >= 0.22 && pressU <= 0.65 ? Math.sin(((pressU - 0.22) / 0.43) * Math.PI) : 0;
  const effort = 0.38 + peakPress * 0.60;
  return {
    active: true,
    effort,
    breathOpen: Math.min(0.82, 0.24 + peakPress * 0.44 + pantWave * 0.20),
    smile: Math.max(0.06, 0.28 - peakPress * 0.22),
    chestHeave: heave * 1.1,
  };
}

/**
 * Video-researched Spare Room Home Gym Pose Evaluators (3D GLB — mirrored cleanly in Classic `CharacterRig`):
 * - `press_ups`: Biomechanical 180° rigid-plank Press-Ups with 38° elbow flare & vertical forearms
 * - `burpees`: Full 6-phase plyometric Burpees (Squat Plant -> Plank Thrust -> Push-Up -> Tuck-In -> Vertical Jump -> Cushioned Landing)
 * - `pilates_exercise`: Seamless Mat Circuit alternating 3 crisp Press-Ups & 2 Full Burpees (0 robotic supine flapping!)
 * - `dumbbell_curls`: Smooth continuous Alternating Supinating Bicep Curls -> Knee-Dip Overhead Shoulder Press
 * - `kettlebell_swings`: Ballistic hip-dominant Russian Kettlebell Swings with true hip-before-arms phase lag
 */
export const HUMAN_GYM_POSES: Record<string, HumanPoseEvaluator> = {
  press_ups(ctx) {
    const u = (ctx.t % 2.0) / 2.0;
    const { down } = evaluatePressUpRep(u);
    applyPronePressUpPose(ctx, down, ctx.t, 0.98);
  },

  burpees(ctx) {
    const u = (ctx.t % 3.4) / 3.4;
    applyFullBurpeePose(ctx, u, ctx.t);
  },

  pilates_exercise(ctx) {
    // Seamless 14.0s Mat Workout Circuit:
    //  - 0.0..6.0s: 3 crisp Press-Ups on the mat
    //  - 6.0..6.6s: Athletic tuck-in & rise smoothly into standing
    //  - 6.6..13.4s: 2 explosive Full Burpees (2 x 3.4s)
    //  - 13.4..14.0s: Smooth squat-plant & kick-back into High Plank ready for next press-up set!
    const c = ctx.t % 14.0;
    if (c < 6.0) {
      const u = (c % 2.0) / 2.0;
      const { down } = evaluatePressUpRep(u);
      applyPronePressUpPose(ctx, down, ctx.t, 0.98);
      return;
    }
    if (c < 6.6) {
      const p = (c - 6.0) / 0.6;
      if (p < 0.5) {
        const tuck = easeOutCubic(p / 0.5);
        applyPronePressUpPose(ctx, 0, ctx.t, 1);
        applyBurpeeSquatPose(ctx, 1, 1 - tuck * 0.5, tuck);
      } else {
        const stand = smoothstep((p - 0.5) / 0.5);
        applyBurpeeSquatPose(ctx, 1 - stand, 0, 0.96);
      }
      return;
    }
    if (c < 13.4) {
      const bu = ((c - 6.6) % 3.4) / 3.4;
      applyFullBurpeePose(ctx, bu, ctx.t);
      return;
    }
    // 13.4..14.0s: Smooth entry back into High Plank
    const ep = (c - 13.4) / 0.6;
    if (ep < 0.5) {
      const drop = smoothstep(ep / 0.5);
      applyBurpeeSquatPose(ctx, drop, drop, 0.96);
    } else {
      const plank = easeOutCubic((ep - 0.5) / 0.5);
      applyBurpeeSquatPose(ctx, 1, 1, 1);
      applyPronePressUpPose(ctx, 0, ctx.t, plank);
    }
  },

  dumbbell_curls(ctx) {
    const { t } = ctx;
    const cycle = t % 7.6;
    const breathHeave = Math.sin(t * 7.8) * 0.014;

    if (cycle < 4.4) {
      // Phase A (0..4.4s): Alternating Supinating Bicep Curls with natural torso counter-weight shift!
      // Left arm curls 0.0..2.2s, Right arm curls 2.2..4.4s with asymmetric explosive lift + slow eccentric
      const isLeft = cycle < 2.2;
      const repP = (cycle % 2.2) / 2.2;
      const { curl } = evaluateBicepCurlRep(repP);
      const lCurl = isLeft ? curl : 0;
      const rCurl = isLeft ? 0 : curl;
      const diff = lCurl - rCurl; // +1 when left curling, -1 when right curling

      // Subtle grounded athletic stance shifting slight weight onto working side
      ctx.setHipsCharPosition(diff * 0.018, ctx.restHipsCharPos.y - 0.025, 0, 0.9);
      ctx.setBoneCharPose('Hips', 0.02, -diff * 0.05, -diff * 0.025, 0.9);
      ctx.setBoneCharPose('LeftUpLeg', -0.09, 0, 0.08, 0.88);
      ctx.setBoneCharPose('LeftLeg', 0.14, 0, 0, 0.88);
      ctx.setBoneCharPose('RightUpLeg', -0.09, 0, -0.08, 0.88);
      ctx.setBoneCharPose('RightLeg', 0.14, 0, 0, 0.88);

      // Subtle chest brace & opposite counter-lean + head glances subtly toward working bicep!
      const brace = curl * 0.055;
      ctx.setBoneCharPose('Spine', -0.02 - brace + breathHeave, diff * 0.06, -diff * 0.04, 0.92);
      ctx.setBoneCharPose('Spine1', -0.03 - brace * 0.6 + breathHeave, diff * 0.08, -diff * 0.035, 0.92);
      ctx.setBoneCharPose('Spine2', -0.02, diff * 0.04, 0, 0.9);
      ctx.setBoneCharPose('Neck', 0.02, diff * 0.08, 0, 0.9);
      ctx.setBoneCharPose('Head', 0.06 + curl * 0.04, diff * 0.14, -diff * 0.03, 0.92);

      // Shoulders stay packed down & stable; upper arm stays near ribcage, drifting slightly forward at peak squeeze
      ctx.setBoneCharPose('LeftShoulder', 0, 0, -0.04 * lCurl, 0.85);
      ctx.setBoneCharPose('RightShoulder', 0, 0, 0.04 * rCurl, 0.85);

      // Authentic forearm supination twist (ry rotates smoothly from neutral hammer grip -> palm-up peak curl!)
      ctx.setBoneCharPose('LeftArm', -0.10 - lCurl * 0.30, 0.05, 0.17 + lCurl * 0.03, 0.97, true);
      ctx.setBoneCharPose(
        'LeftForeArm',
        -0.28 - lCurl * 2.08,
        -0.08 - lCurl * 0.62,
        0.04 - lCurl * 0.12,
        0.97,
        true
      );
      ctx.setBoneCharPose('RightArm', -0.10 - rCurl * 0.30, -0.05, -0.17 - rCurl * 0.03, 0.97, true);
      ctx.setBoneCharPose(
        'RightForeArm',
        -0.28 - rCurl * 2.08,
        0.08 + rCurl * 0.62,
        -0.04 + rCurl * 0.12,
        0.97,
        true
      );
    } else {
      // Phase B (4.4..7.6s): Continuous Twin Curl-to-Shoulder-Rack -> Athletic Knee-Dip -> Overhead Press -> Controlled Return!
      const p = cycle - 4.4; // 0..3.2s
      let rackBlend = 0; // 0 = sides, 1 = shoulder rack
      let pressAmt = 0; // 0 = shoulder rack, 1 = locked overhead
      let kneeDip = 0; // 0..1 athletic push-press dip

      if (p < 0.62) {
        // Smooth twin curl up to shoulder rack (ZERO snap cut!)
        rackBlend = smoothstep(p / 0.62);
      } else if (p < 0.92) {
        // Brief athletic knee-dip anticipation loading the press!
        rackBlend = 1;
        kneeDip = Math.sin(((p - 0.62) / 0.30) * Math.PI);
      } else if (p < 1.95) {
        // Explosive overhead shoulder press + brief top lockout hold
        rackBlend = 1;
        const upP = (p - 0.92) / 1.03;
        pressAmt = upP < 0.72 ? easeOutCubic(upP / 0.72) : 1.0;
      } else if (p < 2.65) {
        // Controlled eccentric lowering back down to shoulders
        rackBlend = 1;
        pressAmt = 1 - smoothstep((p - 1.95) / 0.70);
      } else {
        // Smooth controlled un-curl back to sides ready to loop seamlessly!
        rackBlend = 1 - smoothstep((p - 2.65) / 0.55);
      }

      const dipY = kneeDip * 0.065;
      ctx.setHipsCharPosition(0, ctx.restHipsCharPos.y - 0.025 - dipY, -dipY * 0.35, 0.92);
      ctx.setBoneCharPose('Hips', 0.02 + kneeDip * 0.12, 0, 0, 0.9);
      ctx.setBoneCharPose('LeftUpLeg', -0.09 - kneeDip * 0.34, 0, 0.09, 0.9);
      ctx.setBoneCharPose('LeftLeg', 0.14 + kneeDip * 0.44, 0, 0, 0.9);
      ctx.setBoneCharPose('RightUpLeg', -0.09 - kneeDip * 0.34, 0, -0.09, 0.9);
      ctx.setBoneCharPose('RightLeg', 0.14 + kneeDip * 0.44, 0, 0, 0.9);

      ctx.setBoneCharPose('Spine', -0.02 - pressAmt * 0.05 + kneeDip * 0.08 + breathHeave, 0, 0, 0.93);
      ctx.setBoneCharPose('Spine1', -0.03 - pressAmt * 0.05 + breathHeave, 0, 0, 0.93);
      ctx.setBoneCharPose('Spine2', -0.02 - pressAmt * 0.03, 0, 0, 0.92);
      ctx.setBoneCharPose('Neck', -0.02 - pressAmt * 0.06, 0, 0, 0.92);
      ctx.setBoneCharPose('Head', 0.02 - pressAmt * 0.12, 0, 0, 0.92);

      // Smooth two-stage arm interpolation: sides -> shoulder rack -> overhead press!
      const rackArmX = THREE.MathUtils.lerp(-0.10, -0.96, rackBlend);
      const rackArmZ = THREE.MathUtils.lerp(0.17, 0.54, rackBlend);
      const rackForeX = THREE.MathUtils.lerp(-0.28, -2.42, rackBlend);
      const rackForeZ = THREE.MathUtils.lerp(0.04, -0.16, rackBlend);

      const armX = THREE.MathUtils.lerp(rackArmX, -2.82, pressAmt);
      const armZ = THREE.MathUtils.lerp(rackArmZ, 0.22, pressAmt);
      const foreX = THREE.MathUtils.lerp(rackForeX, -2.92, pressAmt);
      const foreZ = THREE.MathUtils.lerp(rackForeZ, -0.08, pressAmt);

      ctx.setBoneCharPose('LeftShoulder', 0, 0, 0.14 * pressAmt, 0.85);
      ctx.setBoneCharPose('RightShoulder', 0, 0, -0.14 * pressAmt, 0.85);
      ctx.setBoneCharPose('LeftArm', armX, 0.08 * rackBlend * (1 - pressAmt), armZ, 0.97, true);
      ctx.setBoneCharPose('LeftForeArm', foreX, -0.22 * rackBlend, foreZ, 0.97, true);
      ctx.setBoneCharPose('RightArm', armX, -0.08 * rackBlend * (1 - pressAmt), -armZ, 0.97, true);
      ctx.setBoneCharPose('RightForeArm', foreX, 0.22 * rackBlend, -foreZ, 0.97, true);
    }

    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },

  kettlebell_swings(ctx) {
    const { t } = ctx;
    // Video-researched 1.48s ballistic Russian Kettlebell Swing with wide athletic stance & hip-before-arms lag!
    // Wide abducted thighs (`kneeGap >= 0.42m`, `footGap >= 0.45m`) leave a generous clear triangle so the
    // centered cast-iron kettlebell swings cleanly BETWEEN the legs without ever clipping the groin or thighs!
    const u = (t % 1.48) / 1.48;
    const { hinge, armSwing } = evaluateKettlebellSwingPhase(u);
    const lockTall = 1 - hinge;

    // Horizontal hip-hinge backward (-Z) with calibrated vertical drop keeping both wide-stance feet grounded!
    ctx.setHipsCharPosition(
      ctx.restHipsCharPos.x,
      ctx.restHipsCharPos.y - 0.025 - hinge * 0.15,
      ctx.restHipsCharPos.z - hinge * 0.16 + lockTall * 0.022,
      0.96
    );

    // Wide athletic kettlebell stance (thighs abducted ±0.32 rad, toes subtly turned out ±0.18 rad, shins vertical!)
    const upLegX = -0.58 * hinge + 0.02 * lockTall;
    const kneeX = 0.56 * hinge + 0.03 * lockTall;
    const footX = -0.04 * hinge;
    ctx.setBoneCharPose('Hips', 0.14 * hinge - 0.04 * lockTall, 0, 0, 0.94);
    ctx.setBoneCharPose('LeftUpLeg', upLegX, 0.18, 0.32, 0.96);
    ctx.setBoneCharPose('LeftLeg', kneeX, 0, 0.02, 0.96);
    ctx.setBoneCharPose('LeftFoot', footX, 0, 0, 0.9);
    ctx.setBoneCharPose('RightUpLeg', upLegX, -0.18, -0.32, 0.96);
    ctx.setBoneCharPose('RightLeg', kneeX, 0, -0.02, 0.96);
    ctx.setBoneCharPose('RightFoot', footX, 0, 0, 0.9);

    // Neutral athletic hip-hinge spine -> proud tall braced plank at top float!
    ctx.setBoneCharPose('Spine', THREE.MathUtils.lerp(-0.04, 0.56, hinge), 0, 0, 0.96);
    ctx.setBoneCharPose('Spine1', THREE.MathUtils.lerp(-0.04, 0.44, hinge), 0, 0, 0.96);
    ctx.setBoneCharPose('Spine2', THREE.MathUtils.lerp(-0.02, 0.38, hinge), 0, 0, 0.95);
    // Neutral cervical gaze: eyes track floor 2m ahead on hinge -> horizon at plank!
    ctx.setBoneCharPose('Neck', THREE.MathUtils.lerp(-0.02, -0.16, hinge), 0, 0, 0.92);
    ctx.setBoneCharPose('Head', THREE.MathUtils.lerp(-0.02, -0.38, hinge), 0, 0, 0.92);

    // Straight pendulum arms angled cleanly inward so both palms grip the centered handle squarely at x = 0:
    // armSwing = -0.36 (deep backswing cleanly BETWEEN knees/thighs!) -> +1.0 (weightless sternum float!)
    const swingT = (armSwing + 0.36) / 1.36;
    const armX = THREE.MathUtils.lerp(0.20, -1.50, swingT);
    const foreX = THREE.MathUtils.lerp(0.26, -1.56, swingT);
    ctx.setBoneCharPose('LeftShoulder', 0, 0, -0.04 * lockTall, 0.85);
    ctx.setBoneCharPose('RightShoulder', 0, 0, 0.04 * lockTall, 0.85);
    ctx.setBoneCharPose('LeftArm', armX, 0, -0.20, 0.98, true);
    ctx.setBoneCharPose('LeftForeArm', foreX, 0, -0.24, 0.98, true);
    ctx.setBoneCharPose('RightArm', armX, 0, 0.20, 0.98, true);
    ctx.setBoneCharPose('RightForeArm', foreX, 0, 0.24, 0.98, true);
    ctx.straightenLeftWrist();
    ctx.straightenRightWrist();
  },
};
