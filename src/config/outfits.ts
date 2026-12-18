import { simRandom } from '../sim/rng';

export type HumanOutfitId =
  | 'default_hoodie_jeans'
  | 'navy_hoodie_black_joggers'
  | 'charcoal_hoodie_navy_joggers'
  | 'man_utd_matchday'
  | 'man_utd_hoodie_jeans'
  | 'white_tee_chinos'
  | 'navy_tee_jeans'
  | 'sage_tee_navy_joggers'
  | 'cosy_hoodie_slippers'
  | 'gym_shorts'
  | 'shower_bare';

export type OutfitTopKind = 'hoodie' | 'tshirt' | 'man_utd_shirt' | 'gym_vest' | 'bare_chest';
export type OutfitBottomKind = 'jeans' | 'joggers' | 'chinos' | 'gym_shorts' | 'bare_nude';
export type OutfitFootwearKind = 'trainers' | 'shoes' | 'slippers' | 'barefoot';

export interface HumanOutfitSpec {
  id: HumanOutfitId;
  label: string;
  shortLabel: string;
  emoji: string;
  category: 'casual' | 'matchday' | 'smart' | 'lounge' | 'gym' | 'shower';
  topKind: OutfitTopKind;
  topHex: number;
  topAccentHex: number;
  bottomKind: OutfitBottomKind;
  bottomHex: number;
  footwearKind: OutfitFootwearKind;
  footwearHex: number;
  /** True when the original untouched `avaturn_look_0` texture/material should be preserved verbatim */
  useOriginalGlbMaterial?: boolean;
  /** True when this outfit automatically activates the animated Sims pixel privacy blur */
  requiresPrivacyBlur?: boolean;
  /** Optional cheeky quip spoken when stepping out of the spin-change puff */
  quip: string;
}

export const HUMAN_OUTFITS: Record<HumanOutfitId, HumanOutfitSpec> = {
  default_hoodie_jeans: {
    id: 'default_hoodie_jeans',
    label: 'Classic Hoodie & Jeans (Trainers)',
    shortLabel: 'Classic Hoodie',
    emoji: '🧥',
    category: 'casual',
    topKind: 'hoodie',
    topHex: 0xd5ba94,
    topAccentHex: 0xc7aa82,
    bottomKind: 'jeans',
    bottomHex: 0x4f7da6,
    footwearKind: 'trainers',
    footwearHex: 0x2a2e38,
    useOriginalGlbMaterial: true,
    quip: 'Back in the trusty classic hoodie & jeans — comfy as ever! 🧥✨',
  },
  man_utd_matchday: {
    id: 'man_utd_matchday',
    label: 'Man Utd #7 ROBSON Shirt & Black Joggers',
    shortLabel: 'Man Utd #7 Robson',
    emoji: '🔴',
    category: 'matchday',
    topKind: 'man_utd_shirt',
    topHex: 0xdc2626,
    topAccentHex: 0xf8fafc,
    bottomKind: 'joggers',
    bottomHex: 0x1c2028,
    footwearKind: 'trainers',
    footwearHex: 0x1e222b,
    quip: 'GLORY GLORY MAN UNITED!! Captain Marvel #7 ROBSON on the back — proper legend! 🔴⚽',
  },
  man_utd_hoodie_jeans: {
    id: 'man_utd_hoodie_jeans',
    label: 'Man Utd Red Hoodie & Jeans (Trainers)',
    shortLabel: 'Red Hoodie',
    emoji: '🔴',
    category: 'matchday',
    topKind: 'hoodie',
    topHex: 0xb91c1c,
    topAccentHex: 0x111827,
    bottomKind: 'jeans',
    bottomHex: 0x3b638a,
    footwearKind: 'trainers',
    footwearHex: 0x262a33,
    quip: 'Red Man Utd hoodie & denim — warm AND loyal! 🔴🧥',
  },
  navy_hoodie_black_joggers: {
    id: 'navy_hoodie_black_joggers',
    label: 'Navy Hoodie, Black Joggers & Slippers',
    shortLabel: 'Navy Hoodie + Slippers',
    emoji: '🩴',
    category: 'lounge',
    topKind: 'hoodie',
    topHex: 0x1e3a5f,
    topAccentHex: 0x162b47,
    bottomKind: 'joggers',
    bottomHex: 0x1a1e26,
    footwearKind: 'slippers',
    footwearHex: 0x475569,
    quip: 'Navy hoodie, black joggers & cosy slippers — peak retirement comfort! 🩴😌',
  },
  charcoal_hoodie_navy_joggers: {
    id: 'charcoal_hoodie_navy_joggers',
    label: 'Charcoal Hoodie & Navy Joggers (Trainers)',
    shortLabel: 'Charcoal & Navy Joggers',
    emoji: '🧥',
    category: 'casual',
    topKind: 'hoodie',
    topHex: 0x374151,
    topAccentHex: 0x262f3b,
    bottomKind: 'joggers',
    bottomHex: 0x1e3050,
    footwearKind: 'trainers',
    footwearHex: 0x222630,
    quip: 'Charcoal hoodie and navy joggers — clean and effortless! 🧥✨',
  },
  white_tee_chinos: {
    id: 'white_tee_chinos',
    label: 'Crisp White T-Shirt, Stone Chinos & Shoes',
    shortLabel: 'White Tee & Chinos',
    emoji: '👕',
    category: 'smart',
    topKind: 'tshirt',
    topHex: 0xf1f5f9,
    topAccentHex: 0xe2e8f0,
    bottomKind: 'chinos',
    bottomHex: 0xcab38b,
    footwearKind: 'shoes',
    footwearHex: 0x4a3122,
    quip: 'White tee, stone chinos & proper shoes — looking smart! 👕👞',
  },
  navy_tee_jeans: {
    id: 'navy_tee_jeans',
    label: 'Navy T-Shirt, Blue Jeans & Smart Shoes',
    shortLabel: 'Navy Tee & Jeans',
    emoji: '👕',
    category: 'smart',
    topKind: 'tshirt',
    topHex: 0x1d3557,
    topAccentHex: 0x142640,
    bottomKind: 'jeans',
    bottomHex: 0x446d96,
    footwearKind: 'shoes',
    footwearHex: 0x3b281c,
    quip: 'Fresh navy T-shirt and jeans — ready for anything! 👕✨',
  },
  sage_tee_navy_joggers: {
    id: 'sage_tee_navy_joggers',
    label: 'Sage T-Shirt, Navy Joggers & Slippers',
    shortLabel: 'Sage Tee + Slippers',
    emoji: '👕',
    category: 'lounge',
    topKind: 'tshirt',
    topHex: 0x5c7c66,
    topAccentHex: 0x4a6653,
    bottomKind: 'joggers',
    bottomHex: 0x1e3050,
    footwearKind: 'slippers',
    footwearHex: 0x5b4636,
    quip: 'Breezy sage tee, navy joggers & plush slippers! 👕🩴',
  },
  cosy_hoodie_slippers: {
    id: 'cosy_hoodie_slippers',
    label: 'Burgundy Hoodie, Black Joggers & Slippers',
    shortLabel: 'Burgundy Lounge',
    emoji: '🩴',
    category: 'lounge',
    topKind: 'hoodie',
    topHex: 0x7c2d3b,
    topAccentHex: 0x61202c,
    bottomKind: 'joggers',
    bottomHex: 0x1a1e26,
    footwearKind: 'slippers',
    footwearHex: 0x52525b,
    quip: 'Evening lounge mode activated — hoodie & fluffy slippers! 🩴☕',
  },
  gym_shorts: {
    id: 'gym_shorts',
    label: 'Gym Kit — Yellow Vest (Black Seams), Black Shorts & Red Slippers',
    shortLabel: 'Gym Kit (Yellow Vest)',
    emoji: '🏋️',
    category: 'gym',
    topKind: 'gym_vest',
    topHex: 0xfacc15,
    topAccentHex: 0x111827,
    bottomKind: 'gym_shorts',
    bottomHex: 0x1c212b,
    footwearKind: 'slippers',
    footwearHex: 0xdc2626,
    quip: 'Yellow gym vest, black shorts & red slippers on — time for press-ups, burpees & weights! 🏋️🔥',
  },
  shower_bare: {
    id: 'shower_bare',
    label: 'Shower Mode (Sims Privacy Blur)',
    shortLabel: 'Shower (Blur)',
    emoji: '🚿',
    category: 'shower',
    topKind: 'bare_chest',
    topHex: 0xb87248,
    topAccentHex: 0xb87248,
    bottomKind: 'bare_nude',
    bottomHex: 0xb87248,
    footwearKind: 'barefoot',
    footwearHex: 0xb87248,
    requiresPrivacyBlur: true,
    quip: 'Time for a nice hot shower! 🚿',
  },
};

export const ALL_HUMAN_OUTFIT_IDS: readonly HumanOutfitId[] = [
  'default_hoodie_jeans',
  'man_utd_matchday',
  'man_utd_hoodie_jeans',
  'navy_hoodie_black_joggers',
  'charcoal_hoodie_navy_joggers',
  'white_tee_chinos',
  'navy_tee_jeans',
  'sage_tee_navy_joggers',
  'cosy_hoodie_slippers',
  'gym_shorts',
  'shower_bare',
];

/** Everyday clothed outfits cycled during normal autonomous Wardrobe changes (excludes gym_shorts & shower_bare). */
export const CASUAL_WARDROBE_OUTFITS: readonly HumanOutfitId[] = [
  'default_hoodie_jeans',
  'man_utd_matchday',
  'man_utd_hoodie_jeans',
  'navy_hoodie_black_joggers',
  'charcoal_hoodie_navy_joggers',
  'white_tee_chinos',
  'navy_tee_jeans',
  'sage_tee_navy_joggers',
  'cosy_hoodie_slippers',
];

export function getHumanOutfitSpec(id: HumanOutfitId): HumanOutfitSpec {
  return HUMAN_OUTFITS[id] ?? HUMAN_OUTFITS.default_hoodie_jeans;
}

/**
 * Picks a contextual fresh normal outfit that differs from `currentOutfit`:
 * - Evening/Night leans toward cosy hoodies + joggers + slippers
 * - Morning/Afternoon mixes Man Utd matchday shirt, crisp tees + chinos/jeans, and hoodies!
 */
export function pickContextualWardrobeOutfit(
  currentOutfit: HumanOutfitId,
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night' = 'afternoon'
): HumanOutfitId {
  const preferred: HumanOutfitId[] =
    timeOfDay === 'evening' || timeOfDay === 'night'
      ? [
          'navy_hoodie_black_joggers',
          'cosy_hoodie_slippers',
          'sage_tee_navy_joggers',
          'charcoal_hoodie_navy_joggers',
          'man_utd_hoodie_jeans',
        ]
      : [
          'man_utd_matchday',
          'white_tee_chinos',
          'navy_tee_jeans',
          'charcoal_hoodie_navy_joggers',
          'man_utd_hoodie_jeans',
          'sage_tee_navy_joggers',
          'default_hoodie_jeans',
          'navy_hoodie_black_joggers',
        ];
  const filtered = preferred.filter((id) => id !== currentOutfit);
  const pool = filtered.length > 0 ? filtered : CASUAL_WARDROBE_OUTFITS.filter((id) => id !== currentOutfit);
  return pool[Math.floor(simRandom() * pool.length)] ?? 'man_utd_matchday';
}
