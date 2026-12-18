import type { TileCoord, Vec3 } from './houseLayout';
import type { AgentSpecies } from './objectCatalog';
import type { EnergyLevel } from '../sim/CharacterAgent';

export type CoreResidentId = 'kandy' | 'rani' | 'raja' | 'billie' | 'milo';
export type HumanVisitorId = 'max' | 'suky' | 'lacy' | 'gavin' | 'maggie' | 'hope';
export type CastMemberId = CoreResidentId | 'ginger' | HumanVisitorId;
export type CastRole = 'resident' | 'intruder' | 'visitor';
export type CastArchetype = 'humanoid' | 'cat' | 'dog';

export interface HumanoidClassicPalette {
  skinHex: number;
  hairHex: number;
  hairHighlightHex?: number;
  topHex: number;
  topAccentHex?: number;
  bottomHex: number;
  shoeHex: number;
  soleHex?: number;
  glasses?: 'rect' | 'sunglasses' | 'none';
  beard?: boolean;
  hairStyle?: 'short' | 'long' | 'ponytail' | 'sari_drape';
  outfitKind?: 'casual' | 'shorts' | 'skirt' | 'dress' | 'sari';
}

export interface CastCapabilities {
  canSmoke?: boolean;
  canUseCatFlap?: boolean;
  hasHeroCostume?: boolean;
  hasBespokeKandyRoutines?: boolean;
}

export interface RigDescriptor {
  id: CastMemberId;
  displayName: string;
  role: CastRole;
  species: AgentSpecies;
  archetype: CastArchetype;
  startTile: TileCoord;
  maxSpeed: number;
  radius: number;
  energyLevel: EnergyLevel;
  defaultStatusLabel: string;
  /** Real-world target standing/shoulder height in meters (scaled onto GLB & parametric classic rigs). */
  targetHeight: number;
  /** Y coordinate of floating speech/sleep head socket in local rig space. */
  headSocketY: number;
  /** Standing carried-prop socket offset in local rig space. */
  carrySocketPos: Vec3;
  /** Sitting carried-prop Y height in local rig space. */
  carrySittingY: number;
  capabilities: CastCapabilities;
  classicPalette?: HumanoidClassicPalette;
}

export const CORE_RESIDENT_IDS: readonly CoreResidentId[] = [
  'kandy',
  'rani',
  'raja',
  'billie',
  'milo',
] as const;

export const HUMAN_VISITOR_IDS: readonly HumanVisitorId[] = [
  'max',
  'suky',
  'lacy',
  'gavin',
  'maggie',
  'hope',
] as const;

/**
 * Single source of truth for all 12 BiddyBooSims cast members:
 * - 5 core household stars (Kandy, Queen Rani, Raja, Billie, Milo)
 * - 1 visiting neighbourhood intruder cat (Ginger)
 * - 6 canon Phase 3 Human Visitors (Max, Suky, Lacy, Gavin, Maggie, Hope)
 *
 * Consumed by `main.ts` spawning, `ActorRegistry`, `CharacterRig`,
 * `ClassicCharacterBuilders`, and `priorityRulesData.ts` so speeds, heights,
 * and canon identities never drift across code and UI.
 */
export const CAST_REGISTRY: Readonly<Record<CastMemberId, RigDescriptor>> = {
  kandy: {
    id: 'kandy',
    displayName: 'Kandy',
    role: 'resident',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 17, z: 6 },
    maxSpeed: 1.75,
    radius: 0.24,
    energyLevel: 'normal',
    defaultStatusLabel: 'Enjoying retired life',
    targetHeight: 1.8,
    headSocketY: 1.88,
    carrySocketPos: { x: 0.3, y: 0.88, z: 0.26 },
    carrySittingY: 0.72,
    capabilities: {
      canSmoke: true,
      hasHeroCostume: true,
      hasBespokeKandyRoutines: true,
    },
    classicPalette: {
      skinHex: 0xe09b6c,
      hairHex: 0x353232,
      hairHighlightHex: 0x9aa0a6,
      topHex: 0xd5ba94,
      topAccentHex: 0xc7aa82,
      bottomHex: 0x4f7da6,
      shoeHex: 0x363b47,
      soleHex: 0xf1f5f9,
      glasses: 'rect',
      beard: true,
      hairStyle: 'short',
      outfitKind: 'casual',
    },
  },
  rani: {
    id: 'rani',
    displayName: 'Queen Rani',
    role: 'resident',
    species: 'cat',
    archetype: 'cat',
    startTile: { floor: 0, x: 20, z: 4 },
    maxSpeed: 1.32,
    radius: 0.16,
    energyLevel: 'chill',
    defaultStatusLabel: 'Surveying her kingdom',
    targetHeight: 0.46,
    headSocketY: 0.76,
    carrySocketPos: { x: 0, y: 0.28, z: 0.34 },
    carrySittingY: 0.28,
    capabilities: { canUseCatFlap: false, hasHeroCostume: true },
  },
  raja: {
    id: 'raja',
    displayName: 'Raja',
    role: 'resident',
    species: 'cat',
    archetype: 'cat',
    startTile: { floor: 0, x: 15, z: 6 },
    maxSpeed: 2.05,
    radius: 0.16,
    energyLevel: 'high',
    defaultStatusLabel: 'Ready for zoomies',
    targetHeight: 0.46,
    headSocketY: 0.76,
    carrySocketPos: { x: 0, y: 0.28, z: 0.34 },
    carrySittingY: 0.28,
    capabilities: { canUseCatFlap: true, hasHeroCostume: true },
  },
  billie: {
    id: 'billie',
    displayName: 'Billie',
    role: 'resident',
    species: 'cat',
    archetype: 'cat',
    startTile: { floor: 0, x: 5, z: 6 },
    maxSpeed: 1.15,
    radius: 0.18,
    energyLevel: 'chill',
    defaultStatusLabel: 'Surveying the Kitchen',
    targetHeight: 0.46,
    headSocketY: 0.76,
    carrySocketPos: { x: 0, y: 0.28, z: 0.34 },
    carrySittingY: 0.28,
    capabilities: { canUseCatFlap: true, hasHeroCostume: true },
  },
  milo: {
    id: 'milo',
    displayName: 'Milo',
    role: 'resident',
    species: 'dog',
    archetype: 'dog',
    startTile: { floor: 0, x: 19, z: 7 },
    maxSpeed: 2.15,
    radius: 0.14,
    energyLevel: 'high',
    defaultStatusLabel: 'Ready to play with Raja!',
    targetHeight: 0.437,
    headSocketY: 0.62,
    carrySocketPos: { x: 0, y: 0.2, z: 0.26 },
    carrySittingY: 0.2,
    capabilities: { canUseCatFlap: true, hasHeroCostume: true },
  },
  ginger: {
    id: 'ginger',
    displayName: 'Ginger Intruder',
    role: 'intruder',
    species: 'cat',
    archetype: 'cat',
    startTile: { floor: 0, x: 7, z: 9 },
    maxSpeed: 1.75,
    radius: 0.16,
    energyLevel: 'high',
    defaultStatusLabel: 'Lurking near the garden patio',
    targetHeight: 0.46,
    headSocketY: 0.76,
    carrySocketPos: { x: 0, y: 0.28, z: 0.34 },
    carrySittingY: 0.28,
    capabilities: { canUseCatFlap: true },
  },

  // ---------- Phase 3 Canon Human Visitors ----------
  max: {
    id: 'max',
    displayName: 'Max',
    role: 'visitor',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 23, z: 2 },
    maxSpeed: 1.75,
    radius: 0.24,
    energyLevel: 'high',
    defaultStatusLabel: 'Visiting from Japan! ⚒️',
    targetHeight: 1.85, // Tall (1.03x Kandy)
    headSocketY: 1.94,
    carrySocketPos: { x: 0.31, y: 0.91, z: 0.27 },
    carrySittingY: 0.74,
    capabilities: {},
    classicPalette: {
      skinHex: 0xebd1b8,
      hairHex: 0x3b2c22,
      hairHighlightHex: 0xd1d5db, // Signature silver front streak
      topHex: 0x7a263a, // Claret West Ham shirt
      topAccentHex: 0x60b6e8, // Sky-blue sleeves/trim
      bottomHex: 0x555c4a, // Olive cargo shorts
      shoeHex: 0xf8fafc, // White trainers
      soleHex: 0xcbd5e1,
      glasses: 'none',
      beard: true, // Neat moustache & stubble
      hairStyle: 'short',
      outfitKind: 'shorts',
    },
  },
  suky: {
    id: 'suky',
    displayName: 'Suky',
    role: 'visitor',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 23, z: 2 },
    maxSpeed: 1.55,
    radius: 0.23,
    energyLevel: 'normal',
    defaultStatusLabel: 'Visiting with a feather duster & white wine 🪷',
    targetHeight: 1.66,
    headSocketY: 1.74,
    carrySocketPos: { x: 0.28, y: 0.81, z: 0.24 },
    carrySittingY: 0.68,
    capabilities: {},
    classicPalette: {
      skinHex: 0xd9966a,
      hairHex: 0x261f1e,
      hairHighlightHex: 0x6b6665,
      topHex: 0xe11d74, // Vibrant pink Indian sari
      topAccentHex: 0xf5b942, // Rich gold sari border & pallu
      bottomHex: 0xbe185d,
      shoeHex: 0xd4a34a,
      soleHex: 0x926b26,
      glasses: 'none',
      beard: false,
      hairStyle: 'sari_drape',
      outfitKind: 'sari',
    },
  },
  lacy: {
    id: 'lacy',
    displayName: 'Lacy',
    role: 'visitor',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 23, z: 2 },
    maxSpeed: 1.62,
    radius: 0.22,
    energyLevel: 'normal',
    defaultStatusLabel: 'Popping round for LEGO & puzzles 🌷',
    targetHeight: 1.68,
    headSocketY: 1.76,
    carrySocketPos: { x: 0.28, y: 0.82, z: 0.24 },
    carrySittingY: 0.68,
    capabilities: {},
    classicPalette: {
      skinHex: 0xf0c9ad,
      hairHex: 0xc89b54, // Honey-blonde hair
      hairHighlightHex: 0xe6c88a,
      topHex: 0xf4ede4, // Cream lace-collar knit sweater
      topAccentHex: 0xffffff, // Delicate lace collar trim
      bottomHex: 0x7f1d3a, // Pleated burgundy skirt
      shoeHex: 0x8b4a26, // Tall cognac leather boots
      soleHex: 0x3b261d,
      glasses: 'rect', // Dark plum rectangular glasses
      beard: false,
      hairStyle: 'long',
      outfitKind: 'skirt',
    },
  },
  gavin: {
    id: 'gavin',
    displayName: 'Gavin',
    role: 'visitor',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 23, z: 2 },
    maxSpeed: 1.65,
    radius: 0.24,
    energyLevel: 'normal',
    defaultStatusLabel: 'Ready for Music TV & a cold pint 🕶️',
    targetHeight: 1.78,
    headSocketY: 1.86,
    carrySocketPos: { x: 0.3, y: 0.87, z: 0.26 },
    carrySittingY: 0.72,
    capabilities: {},
    classicPalette: {
      skinHex: 0xe8b896,
      hairHex: 0xb8bcc2, // Short cropped silver-grey hair
      hairHighlightHex: 0xe2e8f0,
      topHex: 0x5b82bf, // Blue & white vertical striped shirt
      topAccentHex: 0xf1f5f9,
      bottomHex: 0x334155, // Jeans
      shoeHex: 0x27272a,
      soleHex: 0xe4e4e7,
      glasses: 'sunglasses', // Dark shades NEVER come off!
      beard: false,
      hairStyle: 'short',
      outfitKind: 'casual',
    },
  },
  maggie: {
    id: 'maggie',
    displayName: 'Maggie',
    role: 'visitor',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 23, z: 2 },
    maxSpeed: 1.52,
    radius: 0.23,
    energyLevel: 'chill',
    defaultStatusLabel: 'Giving Milo massive cuddles 💐',
    targetHeight: 1.65,
    headSocketY: 1.73,
    carrySocketPos: { x: 0.28, y: 0.8, z: 0.24 },
    carrySittingY: 0.67,
    capabilities: {},
    classicPalette: {
      skinHex: 0xf1ccb0,
      hairHex: 0xe2c275, // Blonde hair
      hairHighlightHex: 0xf5e3ad,
      topHex: 0x0d7a94, // Teal tropical floral dress
      topAccentHex: 0x67e8f9,
      bottomHex: 0x1d4ed8,
      shoeHex: 0x1e3a8a,
      soleHex: 0xe2e8f0,
      glasses: 'none',
      beard: false,
      hairStyle: 'long',
      outfitKind: 'dress',
    },
  },
  hope: {
    id: 'hope',
    displayName: 'Hope',
    role: 'visitor',
    species: 'human',
    archetype: 'humanoid',
    startTile: { floor: 0, x: 23, z: 2 },
    maxSpeed: 1.88,
    radius: 0.19,
    energyLevel: 'high',
    defaultStatusLabel: 'Ready for Marvel cards & VR with Kandy! 🦋',
    targetHeight: 1.4, // 0.78x Kandy child height
    headSocketY: 1.48,
    carrySocketPos: { x: 0.24, y: 0.69, z: 0.21 },
    carrySittingY: 0.58,
    capabilities: {},
    classicPalette: {
      skinHex: 0xf2ccb0,
      hairHex: 0x9c7248, // Golden light-brown ponytail
      hairHighlightHex: 0xc8a16b,
      topHex: 0x8b5cf6, // Purple butterfly jumper
      topAccentHex: 0xf472b6, // Pink butterfly motif
      bottomHex: 0x4f7da6, // Jeans
      shoeHex: 0xec4899,
      soleHex: 0xffffff,
      glasses: 'none',
      beard: false,
      hairStyle: 'ponytail',
      outfitKind: 'casual',
    },
  },
};

const FALLBACK_HUMANOID_DESCRIPTOR: RigDescriptor = {
  id: 'max',
  displayName: 'Visitor',
  role: 'visitor',
  species: 'human',
  archetype: 'humanoid',
  startTile: { floor: 0, x: 23, z: 2 },
  maxSpeed: 1.65,
  radius: 0.23,
  energyLevel: 'normal',
  defaultStatusLabel: 'Visiting the dollhouse',
  targetHeight: 1.72,
  headSocketY: 1.8,
  carrySocketPos: { x: 0.29, y: 0.84, z: 0.25 },
  carrySittingY: 0.7,
  capabilities: {},
  classicPalette: {
    skinHex: 0xe6bc98,
    hairHex: 0x3f342d,
    topHex: 0x64748b,
    bottomHex: 0x334155,
    shoeHex: 0x1e293b,
    glasses: 'none',
    hairStyle: 'short',
    outfitKind: 'casual',
  },
};

export function isKnownCastMemberId(id: string): id is CastMemberId {
  return Object.prototype.hasOwnProperty.call(CAST_REGISTRY, id);
}

export function getCastDescriptor(id: string): RigDescriptor {
  if (isKnownCastMemberId(id)) {
    return CAST_REGISTRY[id];
  }
  return {
    ...FALLBACK_HUMANOID_DESCRIPTOR,
    id: id as CastMemberId,
    displayName: id,
  };
}
