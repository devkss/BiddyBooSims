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
};

/** Evaluates zero-allocation additive breathing, peer curiosity head-tracking & lazy tail-curl for pets. */
export function evaluateQuadrupedLayeredIdle(
  elapsed: number,
  state: AgentActivityState,
  petAction: string,
  lookAtYaw: number,
  scenePose: string,
  species: 'cat' | 'dog'
): QuadrupedLayeredIdleResult {
  if (
    state === 'napping' ||
    scenePose !== 'none' ||
    QUADRUPED_LOCKED_ACTIONS.has(petAction)
  ) {
    _quadIdleOut.enabled = false;
    _quadIdleOut.breathePitch = 0;
    _quadIdleOut.headYaw = 0;
    _quadIdleOut.headTiltZ = 0;
    _quadIdleOut.tailWagY = 0;
    _quadIdleOut.tailCurlX = 0;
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
  return _quadIdleOut;
}
