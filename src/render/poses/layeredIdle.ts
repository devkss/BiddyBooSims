/**
 * V2.59 Layered Micro-Idle & Room-Aware Look-At System (`LayeredIdleSystem`).
 *
 * Pure zero-allocation evaluators run AFTER base animation clips & routine poses:
 * - Subtle breathing & weight shifts for humans and pets
 * - Smooth room-aware head-tracking toward nearby speaking or moving peers (never twisting necks backwards!)
 * - Cute quadruped idle curiosity head-tilts & lazy loaf/sit tail curls
 * - Automatically gates cleanly to 0 during naps, Set Scene stunts, and precision scripted poses.
 */

import type { AgentActivityState } from '../../sim/CharacterAgent';

export interface PeerLookCandidate {
  id: string;
  floor: number;
  room: string;
  position: { x: number; z: number };
  isOutdoors?: boolean;
  isTalking?: boolean;
  speed?: number;
}

export interface HumanLayeredIdleResult {
  enabled: boolean;
  breatheSpineX: number;
  swaySpineZ: number;
  neckYaw: number;
  headYaw: number;
  headPitch: number;
}

export interface QuadrupedLayeredIdleResult {
  enabled: boolean;
  breathePitch: number;
  headYaw: number;
  headTiltZ: number;
  tailWagY: number;
  tailCurlX: number;
  /** Intermittent natural ear flick angle (radians, 0 when resting; active during idle & subtle nap dreams!) */
  earTwitchL: number;
  earTwitchR: number;
}

export interface PetWakeStretchPose {
  active: boolean;
  /** 0..1 smooth bow-stretch intensity */
  amount: number;
  /** Forward body bow pitch (radians) */
  pitch: number;
  /** Gentle chest dip offset (meters) */
  dropY: number;
  /** Front legs extending forward (radians) */
  frontLegExtendX: number;
  /** Playful spinal arch (radians) */
  spineArchX: number;
  /** Head/neck lifted curiously forward (radians) */
  headLiftX: number;
  /** Happy high tail curl (radians) */
  tailLiftX: number;
}

export const PET_WAKE_STRETCH_DURATION = 1.9;

const _wakeStretchOut: PetWakeStretchPose = {
  active: false,
  amount: 0,
  pitch: 0,
  dropY: 0,
  frontLegExtendX: 0,
  spineArchX: 0,
  headLiftX: 0,
  tailLiftX: 0,
};

/**
 * Pure zero-allocation evaluator for a natural cat/dog post-nap wake-up stretch (play-bow + arch + tail lift):
 * - `0.00..0.28`: smooth ease into deep front-paw bow stretch
 * - `0.28..0.72`: delicious full stretch hold with gentle shiver
 * - `0.72..1.00`: graceful release back to relaxed standing posture
 */
export function evaluatePetWakeStretch(elapsedSinceWake: number): PetWakeStretchPose {
  if (elapsedSinceWake < 0 || elapsedSinceWake >= PET_WAKE_STRETCH_DURATION) {
    _wakeStretchOut.active = false;
    _wakeStretchOut.amount = 0;
    _wakeStretchOut.pitch = 0;
    _wakeStretchOut.dropY = 0;
    _wakeStretchOut.frontLegExtendX = 0;
    _wakeStretchOut.spineArchX = 0;
    _wakeStretchOut.headLiftX = 0;
    _wakeStretchOut.tailLiftX = 0;
    return _wakeStretchOut;
  }
  const u = elapsedSinceWake / PET_WAKE_STRETCH_DURATION;
  const smooth = (x: number) => {
    const c = clamp(x, 0, 1);
    return c * c * (3 - 2 * c);
  };
  const amt =
    u < 0.28
      ? smooth(u / 0.28)
      : u < 0.72
        ? 1
        : 1 - smooth((u - 0.72) / 0.28);
  const quiver = u >= 0.25 && u <= 0.75 ? Math.sin(elapsedSinceWake * 18.0) * 0.015 * amt : 0;

  _wakeStretchOut.active = amt > 0.002;
  _wakeStretchOut.amount = amt;
  _wakeStretchOut.pitch = 0.26 * amt + quiver;
  _wakeStretchOut.dropY = -0.052 * amt;
  _wakeStretchOut.frontLegExtendX = -0.76 * amt;
  _wakeStretchOut.spineArchX = -0.24 * amt;
  _wakeStretchOut.headLiftX = -0.22 * amt;
  _wakeStretchOut.tailLiftX = 0.46 * amt + quiver * 2.0;
  return _wakeStretchOut;
}

const HUMAN_PRECISION_ACTIONS = new Set([
  'toilet_wipe',
  'eat_meal',
  'eat_lunch',
  'read_book',
  'phone_pull_out',
  'phone_doom_scroll',
  'phone_put_away',
  'vr_put_on',
  'vr_play',
  'vr_take_off',
  'comfort_milo',
  'belly_rub',
  'feather_tease',
  'clean_tp',
  'pull_trousers_down',
  'pull_trousers_up',
  'reach_high_cupboard',
  'reach_low_cupboard',
  'pc_typing',
  'groom_beard',
  'scratch_head',
  'clean_glasses',
  'scratch_bum',
  'cough',
  'watch_tv',
  'sofa_game_racing',
  'sofa_game_fps',
  'sofa_game_poker',
  'browse_wardrobe',
  'change_clothes_spin',
  'toss_hamper',
  'strip_bed_sheets',
  'make_bed_sheets',
  'load_unload_washer',
  'put_away_dresser',
  'wash_face',
  'brush_teeth',
  'take_shower',
  'pilates_exercise',
  'press_ups',
  'burpees',
  'dumbbell_curls',
  'kettlebell_swings',
  'carry_parcel',
  'place_parcel',
]);

const QUADRUPED_LOCKED_ACTIONS = new Set([
  'feather_pounce',
  'feather_disdain',
  'feather_tease',
  'scold_swat',
  'swat_recoil',
  'blanket_cower',
  'protect_milo',
  'warn_rani',
  'tug_pull',
  'tug_dragged_upside_down',
  'belly_roll',
  'belly_roll_bliss',
  'affection_nuzzle',
  'teddy_hump',
  'happy_prance',
  'sulk',
  'tp_bat',
  'tp_pounce',
  'mirror_admire',
  'mirror_pee',
  'laser_crouch',
  'paw_swipe',
  'watch_washer',
]);

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes a natural clamped relative head-turn yaw (`-0.42..+0.42 rad`) toward the highest-priority
 * peer in the same indoor room/floor (active speaker within 4.2m, or nearest front-hemisphere peer
 * within 2.8m). Never twists necks past ±75° forward cone.
 */
export function computeRoomLookAtYaw(
  selfId: string,
  selfFloor: number,
  selfRoom: string,
  selfPos: { x: number; z: number },
  selfYaw: number,
  peers: readonly PeerLookCandidate[],
  activeSpeakerId?: string | null
): number {
  let bestScore = -Infinity;
  let bestRelYaw = 0;

  for (let i = 0; i < peers.length; i++) {
    const peer = peers[i];
    if (peer.id === selfId || peer.isOutdoors || peer.floor !== selfFloor) continue;
    if (peer.room !== selfRoom) continue;

    const dx = peer.position.x - selfPos.x;
    const dz = peer.position.z - selfPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.28 || dist > 4.2) continue;

    const targetYaw = Math.atan2(dx, dz);
    const relYaw = normalizeAngle(targetYaw - selfYaw);
    // Strict front-hemisphere cone (±75° / 1.31 rad) so heads never twist unnaturally backwards!
    if (Math.abs(relYaw) > 1.31) continue;

    const isSpeaking = peer.id === activeSpeakerId || Boolean(peer.isTalking);
    if (!isSpeaking && dist > 2.8) continue;

    const movingBonus = (peer.speed ?? 0) > 0.25 ? 1.2 : 0;
    const score = (isSpeaking ? 8.0 : 2.0) + movingBonus - dist;
    if (score > bestScore) {
      bestScore = score;
      bestRelYaw = relYaw;
    }
  }

  if (bestScore === -Infinity) return 0;
  return clamp(bestRelYaw * 0.55, -0.42, 0.42);
}

const _humanIdleOut: HumanLayeredIdleResult = {
  enabled: false,
  breatheSpineX: 0,
  swaySpineZ: 0,
  neckYaw: 0,
  headYaw: 0,
  headPitch: 0,
};

/** Evaluates zero-allocation additive breathing, subtle weight sway & room look-at for humans. */
export function evaluateHumanLayeredIdle(
  elapsed: number,
  state: AgentActivityState,
  activeAction: string,
  lookAtYaw: number,
  isSmoking: boolean,
  scenePose: string
): HumanLayeredIdleResult {
  if (
    state === 'napping' ||
    scenePose !== 'none' ||
    isSmoking ||
    HUMAN_PRECISION_ACTIONS.has(activeAction)
  ) {
    _humanIdleOut.enabled = false;
    _humanIdleOut.breatheSpineX = 0;
    _humanIdleOut.swaySpineZ = 0;
    _humanIdleOut.neckYaw = 0;
    _humanIdleOut.headYaw = 0;
    _humanIdleOut.headPitch = 0;
    return _humanIdleOut;
  }

  const standingCalm = state === 'idle' || state === 'standing_use';
  const seatedCalm = state === 'sitting';
  const gentleAmp = standingCalm ? 1.0 : seatedCalm ? 0.72 : 0.35;
  const clampedLook = clamp(lookAtYaw, -0.42, 0.42);
  // Subtle organic curiosity drift only when idle/seated and no specific peer is tracked
  const ambientGlance =
    Math.abs(clampedLook) < 0.03 && (standingCalm || seatedCalm) && activeAction === 'none'
      ? Math.sin(elapsed * 0.52) * 0.08
      : 0;
  const combinedYaw = clampedLook + ambientGlance;

  _humanIdleOut.enabled = true;
  _humanIdleOut.breatheSpineX = Math.sin(elapsed * 1.95) * 0.015 * gentleAmp;
  _humanIdleOut.swaySpineZ = standingCalm ? Math.sin(elapsed * 0.68) * 0.013 : 0;
  _humanIdleOut.neckYaw = combinedYaw * 0.36;
  _humanIdleOut.headYaw = combinedYaw * 0.64;
  _humanIdleOut.headPitch =
    Math.abs(clampedLook) > 0.08 ? 0.03 : Math.sin(elapsed * 0.92) * 0.018 * gentleAmp;
  return _humanIdleOut;
}

const _quadIdleOut: QuadrupedLayeredIdleResult = {
  enabled: false,
  breathePitch: 0,
  headYaw: 0,
  headTiltZ: 0,
  tailWagY: 0,
  tailCurlX: 0,
  earTwitchL: 0,
  earTwitchR: 0,
};

/** Evaluates zero-allocation additive breathing, peer curiosity head-tracking, lazy tail-curl & ear twitches for pets. */
export function evaluateQuadrupedLayeredIdle(
  elapsed: number,
  state: AgentActivityState,
  petAction: string,
  lookAtYaw: number,
  scenePose: string,
  species: 'cat' | 'dog'
): QuadrupedLayeredIdleResult {
  // Subtle crisp intermittent ear flicks (even softly during peaceful naps for adorable dream twitches!)
  const phaseL = (elapsed % 5.4) / 5.4;
  const phaseR = ((elapsed + 2.3) % 6.2) / 6.2;
  const pulseL =
    Math.exp(-Math.pow((phaseL - 0.34) / 0.032, 2)) +
    0.55 * Math.exp(-Math.pow((phaseL - 0.41) / 0.025, 2));
  const pulseR = Math.exp(-Math.pow((phaseR - 0.52) / 0.03, 2));
  const earScale = species === 'dog' ? 0.32 : 0.26;

  if (scenePose !== 'none' || QUADRUPED_LOCKED_ACTIONS.has(petAction)) {
    _quadIdleOut.enabled = false;
    _quadIdleOut.breathePitch = 0;
    _quadIdleOut.headYaw = 0;
    _quadIdleOut.headTiltZ = 0;
    _quadIdleOut.tailWagY = 0;
    _quadIdleOut.tailCurlX = 0;
    _quadIdleOut.earTwitchL = 0;
    _quadIdleOut.earTwitchR = 0;
    return _quadIdleOut;
  }

  if (state === 'napping') {
    // Keep body/head still while napping, emitting only gentle dream ear twitches & soft breathing!
    _quadIdleOut.enabled = false;
    _quadIdleOut.breathePitch = Math.sin(elapsed * 1.45) * 0.008;
    _quadIdleOut.headYaw = 0;
    _quadIdleOut.headTiltZ = 0;
    _quadIdleOut.tailWagY = 0;
    _quadIdleOut.tailCurlX = 0;
    _quadIdleOut.earTwitchL = pulseL * earScale * 0.58;
    _quadIdleOut.earTwitchR = pulseR * earScale * 0.58;
    return _quadIdleOut;
  }

  const calm = state === 'idle' || state === 'sitting' || state === 'standing_use';
  const clampedLook = clamp(lookAtYaw, -0.45, 0.45);
  const trackingPeer = Math.abs(clampedLook) > 0.07;

  _quadIdleOut.enabled = true;
  _quadIdleOut.breathePitch = Math.sin(elapsed * 2.55) * (calm ? 0.014 : 0.008);
  _quadIdleOut.headYaw = clampedLook * 0.72;
  // Adorable slight curiosity head-tilt when locking eyes on a speaking human or nearby pet!
  _quadIdleOut.headTiltZ = trackingPeer
    ? Math.sign(clampedLook) * 0.09 + Math.sin(elapsed * 1.4) * 0.025
    : calm
      ? Math.sin(elapsed * 0.85) * 0.03
      : 0;
  _quadIdleOut.tailWagY =
    species === 'dog'
      ? Math.sin(elapsed * (trackingPeer ? 7.2 : 4.2)) * (calm ? 0.16 : 0.08)
      : Math.sin(elapsed * 1.65) * (calm ? 0.14 : 0.05);
  _quadIdleOut.tailCurlX = species === 'cat' && calm ? Math.sin(elapsed * 0.95) * 0.08 : 0;
  _quadIdleOut.earTwitchL = calm ? pulseL * earScale : pulseL * earScale * 0.35;
  _quadIdleOut.earTwitchR = calm ? pulseR * earScale : pulseR * earScale * 0.35;
  return _quadIdleOut;
}
