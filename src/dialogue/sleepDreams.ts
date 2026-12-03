import type { TimeOfDay } from './types';

export type SleepCharacterId = 'kandy' | 'rani' | 'raja' | 'billie' | 'milo';
export type SleepBubbleKind = 'sleep' | 'dream';

export interface SleepBubbleChoice {
  kind: SleepBubbleKind;
  text: string;
}

/** Furniture defIds that qualify for cozy upstairs nighttime bed/blanket dream bubbles */
export const NIGHT_DREAM_BED_DEFS: ReadonlySet<string> = new Set([
  'double_bed',
  'raja_cat_bed',
  'billie_cat_bed',
  'milo_blanket',
  'royal_pet_bed',
]);

/** Gentle sleeping / snoring emoji badges shown whenever a cat, Milo, or Kandy is snoozing */
export const SLEEP_SNORE_EMOJIS: Readonly<Record<SleepCharacterId, readonly string[]>> = {
  kandy: ['💤', '😴 💤', '💤 😴'],
  rani: ['💤 👑', '😴 💤', '💤', '💤 😸'],
  raja: ['💤', '😴 💤', '💤 🐾', '💤 😸'],
  billie: ['💤', '😴 💤', '💤 🐾'],
  milo: ['💤 🎀', '😴 💤', '💤 🐾'],
};

/**
 * Character-personality nighttime dream bubbles when sleeping upstairs in beds or under blanket!
 * Every dream reflects that character's bio, favourite toys, powers & quirks.
 */
export const PERSONALITY_DREAM_EMOJIS: Readonly<Record<SleepCharacterId, readonly string[]>> = {
  kandy: [
    '💭 ☕ 🔨 ⚡', // Morning brew & Thor's Hammer!
    '💭 🦸‍♂️ 🕷️ 🃏', // Marvel comics & trading cards!
    '💭 🥽 🎮 🖨️', // Meta Quest VR, gaming & Bambu 3D printing!
    '💭 👑 🐱 🐾 🎀', // Dreaming of his beloved cats & Milo!
    '💭 ⚽ 🏆 ☕', // Footie & a hot cuppa!
  ],
  rani: [
    '💭 👑 🏛️ 🌹', // Goddess Rani of Olympus & roses!
    '💭 🐟 🍤 👑', // Royal salmon & prawns banquet!
    '💭 🚪 👓 🛎️', // Butler Kandy opening the door on command!
    '💭 🐦 🌹 ☀️', // Sunny garden bird-watching & red roses!
    '💭 👑 ✨ 🛋️', // Reigning supreme over the house!
  ],
  raja: [
    '💭 ⚡ 💨 🏃‍♂️', // Speedster wall-run lightning zoomies!
    '💭 🐦 🌿 🐾', // Catching & releasing garden robins!
    '💭 ☕ 💥 🎮', // Bapping coffee mugs & controllers!
    '💭 🎀 🐕 ⚡', // Turbo zoomies race with best pal Milo!
    '💭 🐟 🍗 ⚡', // High-speed snack fuel!
  ],
  billie: [
    '💭 🛡️ 🚨 🐱', // Commander Security evicting the Ginger Intruder!
    '💭 🥣 🐟 🛡️', // Guarding the kitchen cat bowls!
    '💭 🥽 🎮 💥', // Security drop-testing VR & game controllers!
    '💭 🐿️ 🌿 👀', // Patrolling the garden perimeter!
    '💭 🛡️ ⭐ 😴', // Off-duty security chief snooze!
  ],
  milo: [
    '💭 🐿️ 🎀 🏃', // Chasing & catching garden squirrels!
    '💭 🍬 🍭 🌿', // Growing candy sticks on the lawn!
    '💭 🧸 🎾 🛏️', // Guarding his teddy, lime ball & plaid blanket!
    '💭 🦸‍♂️ 🐶 ✨', // Super Milo flying 2m above the Living Room!
    '💭 🦴 🥩 🎀', // Doggy treats & belly rubs!
  ],
};

/**
 * True when this character is currently sleeping upstairs in a bed or blanket at night,
 * qualifying for personality-matched emoji dream bubbles!
 */
export function isEligibleForNightDream(
  floor: 0 | 1,
  timeOfDay: TimeOfDay,
  activeSlotDefId?: string | null
): boolean {
  return (
    floor === 1 &&
    timeOfDay === 'night' &&
    typeof activeSlotDefId === 'string' &&
    NIGHT_DREAM_BED_DEFS.has(activeSlotDefId)
  );
}

/**
 * Picks the next sleeping/snoring emoji or nighttime personality dream bubble,
 * avoiding immediate repeats for variety.
 */
export function pickSleepBubbleChoice(
  characterId: SleepCharacterId,
  wantDream: boolean,
  lastText?: string,
  rand: () => number = Math.random
): SleepBubbleChoice {
  const pool = wantDream
    ? PERSONALITY_DREAM_EMOJIS[characterId]
    : SLEEP_SNORE_EMOJIS[characterId];
  const filtered = pool.length > 1 && lastText ? pool.filter((item) => item !== lastText) : pool;
  const idx = Math.floor(rand() * filtered.length) % filtered.length;
  return {
    kind: wantDream ? 'dream' : 'sleep',
    text: filtered[idx],
  };
}
