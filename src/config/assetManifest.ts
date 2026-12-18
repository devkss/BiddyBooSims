/**
 * Hot-Swappable 3D Asset Manifest.
 *
 * Leave `glbUrl` as `null` to render the high-craft built-in stylized cartoon
 * rigs & furniture immediately. To upgrade any character or furniture piece
 * with a Mixamo / Blender / Meshy / Kenney / Quaternius `.glb` file later,
 * drop the file in `public/assets/models/` and set `glbUrl` here — zero
 * simulation or pathfinding code changes required!
 */

export interface CharacterAssetEntry {
  glbUrl: string | null;
  /** Optional external Mixamo/Xbot animation library GLB to retarget onto `glbUrl` */
  animLibraryUrl?: string | null;
  /** Optional additional external animation library GLBs (e.g. Meshy daily-life mocap pack) */
  extraAnimLibraries?: string[];
  /** Optional dedicated full-costume GLB (e.g. sculpted 3D Thor Kandy) hot-swapped during costume mode */
  thorGlbUrl?: string | null;
  /** Optional dedicated full-costume quadruped GLB (e.g. Goddess Rani, Speedster Raja, Commander Billie, Super Milo) */
  costumeGlbUrl?: string | null;
  scale?: number;
  yOffset?: number;
  /** Optional animation clip name map if external GLB uses custom names */
  clipMap?: Partial<Record<'idle' | 'walk' | 'run' | 'sit' | 'climb' | 'nap' | 'talk', string>>;
}

export interface FurnitureAssetEntry {
  glbUrl: string | null;
  scale?: number;
  yOffset?: number;
  rotationOffsetY?: number;
}

export const CHARACTER_ASSET_MANIFEST: Record<string, CharacterAssetEntry> = {
  kandy: {
    glbUrl: './assets/models/kandy_avaturn.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    thorGlbUrl: './assets/models/kandy_thor.glb',
    scale: 1,
    yOffset: 0,
  },
  rani: {
    glbUrl: './assets/models/rani_meshy.glb',
    costumeGlbUrl: './assets/models/rani_goddess.glb',
    scale: 1.2,
    yOffset: 0,
  },
  raja: {
    glbUrl: './assets/models/raja_meshy.glb',
    costumeGlbUrl: './assets/models/raja_speedster.glb',
    scale: 1.2,
    yOffset: 0,
  },
  billie: {
    glbUrl: './assets/models/billie_meshy.glb',
    costumeGlbUrl: './assets/models/billie_commander.glb',
    scale: 1.2,
    yOffset: 0,
  },
  milo: {
    glbUrl: './assets/models/milo_meshy.glb',
    costumeGlbUrl: './assets/models/milo_superdog.glb',
    scale: 1.2,
    yOffset: 0,
  },
  ginger: {
    glbUrl: './assets/models/ginger_meshy.glb',
    scale: 1.2,
    yOffset: 0,
  },
  // ---------- Phase 3 Canon Human Visitors (Meshy 7.5 Hero Quality + Mixamo Biped/Finger Rigs) ----------
  max: {
    glbUrl: './assets/models/max_meshy.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    scale: 1,
    yOffset: 0,
  },
  suky: {
    glbUrl: './assets/models/suky_meshy.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    scale: 1,
    yOffset: 0,
  },
  lacy: {
    glbUrl: './assets/models/lacy_meshy.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    scale: 1,
    yOffset: 0,
  },
  gavin: {
    glbUrl: './assets/models/gavin_meshy.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    scale: 1,
    yOffset: 0,
  },
  maggie: {
    glbUrl: './assets/models/maggie_meshy.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    scale: 1,
    yOffset: 0,
  },
  hope: {
    glbUrl: './assets/models/hope_meshy.glb',
    animLibraryUrl: './assets/models/mixamo_anims.glb',
    extraAnimLibraries: ['./assets/models/kandy_mocap_pack.glb'],
    scale: 1,
    yOffset: 0,
  },
};

export const PROP_ASSET_MANIFEST = {
  mjolnir: './assets/models/mjolnir_meshy.glb',
  rani_tiara: './assets/models/rani_tiara_meshy.glb',
} as const;

export const FURNITURE_ASSET_MANIFEST: Record<string, FurnitureAssetEntry> = {
  coffee_table: { glbUrl: null },
  navy_sofa: { glbUrl: null },
  navy_armchair: { glbUrl: null },
  ottoman: { glbUrl: null },
  tv_console: { glbUrl: null },
  wicker_sideboard: { glbUrl: null },
  rainbow_wicker_drawer: { glbUrl: null },
  bookcase: { glbUrl: null },
  houseplant: { glbUrl: null },
  floor_lamp: { glbUrl: null },
  pc_desk: { glbUrl: null },
  kitchen_counter: { glbUrl: null },
  kitchen_cooker_run: { glbUrl: null },
  kitchen_sink_washer_run: { glbUrl: null },
  kitchen_right_return: { glbUrl: null },
  fridge: { glbUrl: null },
  pedal_bin: { glbUrl: null },
  bakers_rack: { glbUrl: null },
  pet_bowls: { glbUrl: null },
  milo_corner: { glbUrl: null },
  milo_blanket: { glbUrl: null },
  milo_tug_rope: { glbUrl: null },
  cat_feather_wand: { glbUrl: null },
  cat_tree: { glbUrl: null },
  litter_tray: { glbUrl: null },
  kitchen_table: { glbUrl: null },
  double_bed: { glbUrl: null },
  bedside_table: { glbUrl: null },
  wardrobe: { glbUrl: null },
  royal_pet_bed: { glbUrl: null },
  bathtub: { glbUrl: null },
  bathroom_sink: { glbUrl: null },
  toilet: { glbUrl: null },
};
