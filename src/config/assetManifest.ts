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
    scale: 1,
    yOffset: 0,
  },
  raja: {
    glbUrl: null,
    scale: 1,
    yOffset: 0,
  },
  billie: {
    glbUrl: null,
    scale: 1,
    yOffset: 0,
  },
  milo: {
    glbUrl: null,
    scale: 1,
    yOffset: 0,
  },
};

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
