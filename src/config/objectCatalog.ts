import type { FloorIndex } from './houseLayout';

export type RotationDeg = 0 | 90 | 180 | 270;
export type PostureType = 'stand' | 'sit' | 'nap' | 'eat';
export type AgentSpecies = 'human' | 'cat' | 'dog';

export interface InteractionSlotDef {
  id: string;
  label: string;
  /** Local tile offset relative to unrotated object's top-left (0,0) corner */
  approachOffset: { x: number; z: number };
  /** Exact seat/stand point relative to unrotated object's top-left corner (in tile units) */
  anchorOffset: { x: number; z: number; y: number };
  /** Facing yaw in radians (0 = +Z South, PI = -Z North, PI/2 = +X East, -PI/2 = -X West) */
  facingYaw: number;
  posture: PostureType;
  allowedSpecies: AgentSpecies[];
}

export interface NeedEffects {
  hunger?: number;
  bladder?: number;
  hygiene?: number;
  energy?: number;
  fun?: number;
  social?: number;
}

export interface SmartObjectDef {
  defId: string;
  name: string;
  icon: string;
  category: 'seating' | 'table' | 'appliance' | 'pet' | 'bedroom' | 'bathroom' | 'decor';
  /** Width (X) and Depth (Z) in 0.5m tiles when rotation = 0 */
  footprint: { w: number; h: number };
  movable: boolean;
  /** Optional height for future cat-jumping or knockable props */
  topSurfaceHeight?: number;
  /** True if small pets can hide underneath in Phase 2 */
  petUnderClearance?: boolean;
  /** True if multiple instances of this defId can stack vertically on the same tile */
  stackable?: boolean;
  /** Vertical height in meters added per stacked layer (used when stackable = true) */
  stackHeight?: number;
  /** Maximum items permitted in a single vertical stack (defaults to 8) */
  maxStack?: number;
  /** True if an individual top-of-stack item can be picked up by characters/future guests */
  pickupable?: boolean;
  /** True for high wall-mounted shelves/pegboards that hang above floor items without blocking floor walkability */
  wallMounted?: boolean;
  interactionSlots: InteractionSlotDef[];
  needEffects: NeedEffects;
}

export interface InitialPlacement {
  instanceId: string;
  defId: string;
  floor: FloorIndex;
  x: number;
  z: number;
  rotation: RotationDeg;
  /** Optional per-instance colour variant (e.g. individual Bambu filament spool colour) */
  colorHex?: number;
  /** Optional vertical stack order (0 = floor base, 1 = on top of 0, ...) */
  stackLevel?: number;
}

export const OBJECT_CATALOG: Record<string, SmartObjectDef> = {
  coffee_table: {
    defId: 'coffee_table',
    name: 'Coffee Table',
    icon: '☕',
    category: 'table',
    footprint: { w: 3, h: 2 },
    movable: true,
    topSurfaceHeight: 0.44,
    interactionSlots: [
      {
        id: 'admire',
        label: 'Check Coffee Table',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.5, z: 2.6, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_admire_table',
        label: 'Inspect Coffee Table',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.5, z: 2.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 5 },
  },

  rustic_iron_coffee_table: {
    defId: 'rustic_iron_coffee_table',
    name: 'Wrought-Iron & Pine Coffee Table',
    icon: '🪵',
    category: 'table',
    footprint: { w: 3, h: 2 },
    movable: true,
    topSurfaceHeight: 0.455,
    petUnderClearance: true,
    interactionSlots: [
      {
        id: 'admire_iron_table',
        label: 'Rest Mug on Coffee Table',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.5, z: -0.62, y: 0 },
        facingYaw: 0,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_inspect_iron_table',
        label: 'Sniff Rustic Coffee Table',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.5, z: -0.98, y: 0 },
        facingYaw: 0,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 8 },
  },

  navy_sofa: {
    defId: 'navy_sofa',
    name: 'Navy 3-Seater Leather Recliner Sofa',
    icon: '🛋️',
    category: 'seating',
    footprint: { w: 5, h: 2 },
    movable: true,
    petUnderClearance: true,
    interactionSlots: [
      {
        id: 'sit_left',
        label: 'Sit on Leather Sofa (Left)',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.15, z: 0.72, y: 0.45 },
        facingYaw: Math.PI, // Facing North (-Z) toward Coffee Table & TV
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
      {
        id: 'sit_center',
        label: 'Sit on Leather Sofa (Center)',
        approachOffset: { x: 2, z: -1 },
        anchorOffset: { x: 2.5, z: 0.72, y: 0.45 },
        facingYaw: Math.PI,
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
      {
        id: 'sit_right',
        label: 'Sit on Leather Sofa (Right)',
        approachOffset: { x: 3, z: -1 },
        anchorOffset: { x: 3.85, z: 0.72, y: 0.45 },
        facingYaw: Math.PI,
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
    ],
    needEffects: { energy: 18, fun: 16 },
  },

  navy_armchair: {
    defId: 'navy_armchair',
    name: 'Navy Leather Recliner Armchair',
    icon: '🪑',
    category: 'seating',
    footprint: { w: 2, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'sit_chair',
        label: 'Recline in Leather Armchair',
        approachOffset: { x: 2, z: 1 },
        anchorOffset: { x: 1.18, z: 1.0, y: 0.45 },
        facingYaw: Math.PI / 2, // Facing East (+X) toward Coffee Table
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
    ],
    needEffects: { energy: 16, fun: 12 },
  },

  ottoman: {
    defId: 'ottoman',
    name: 'Plush Ottoman Pouffe',
    icon: '🟣',
    category: 'seating',
    footprint: { w: 2, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'perch_ottoman',
        label: 'Lounge on Pouffe',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.0, z: 1.0, y: 0.42 },
        facingYaw: Math.PI,
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
    ],
    needEffects: { energy: 10, fun: 8 },
  },

  tv_console: {
    defId: 'tv_console',
    name: 'Wall TV & Console',
    icon: '📺',
    category: 'decor',
    footprint: { w: 4, h: 2 },
    movable: true,
    topSurfaceHeight: 0.56,
    interactionSlots: [
      {
        id: 'watch_tv',
        label: 'Watch TV',
        approachOffset: { x: 2, z: 2 },
        anchorOffset: { x: 2.0, z: 2.6, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_watch_tv',
        label: 'Watch TV',
        approachOffset: { x: 2, z: 2 },
        anchorOffset: { x: 2.0, z: 2.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 25 },
  },

  wicker_sideboard: {
    defId: 'wicker_sideboard',
    name: 'Wicker Sideboard & Lamp',
    icon: '🧺',
    category: 'decor',
    footprint: { w: 2, h: 3 },
    movable: true,
    topSurfaceHeight: 0.82,
    interactionSlots: [
      {
        id: 'lamp_check',
        label: 'Adjust Dimmer Lamp',
        approachOffset: { x: -1, z: 1 },
        anchorOffset: { x: -0.65, z: 1.5, y: 0 },
        facingYaw: Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 4 },
  },

  rainbow_wicker_drawer: {
    defId: 'rainbow_wicker_drawer',
    name: 'Wicker & Rainbow Drawer Unit',
    icon: '🌈',
    category: 'decor',
    footprint: { w: 3, h: 1 },
    movable: true,
    topSurfaceHeight: 0.84,
    interactionSlots: [
      {
        id: 'check_rainbow_drawers',
        label: 'Check Rainbow Drawers',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.5, z: 1.75, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'peek_wicker_basket',
        label: 'Sniff Wicker Baskets',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 10 },
  },

  bookcase: {
    defId: 'bookcase',
    name: 'Bookcase',
    icon: '📚',
    category: 'decor',
    footprint: { w: 3, h: 1 },
    movable: true,
    topSurfaceHeight: 1.75,
    interactionSlots: [
      {
        id: 'browse_books',
        label: 'Browse Books & Comics',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.5, z: 1.72, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 18 },
  },

  houseplant: {
    defId: 'houseplant',
    name: 'Potted Monstera Plant',
    icon: '🪴',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    interactionSlots: [],
    needEffects: {},
  },

  floor_lamp: {
    defId: 'floor_lamp',
    name: 'Warm Floor Lamp',
    icon: '💡',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    interactionSlots: [],
    needEffects: {},
  },

  pc_desk: {
    defId: 'pc_desk',
    name: 'PC Desk & Chair',
    icon: '💻',
    category: 'table',
    footprint: { w: 3, h: 2 },
    movable: true,
    topSurfaceHeight: 0.76,
    interactionSlots: [
      {
        id: 'use_pc',
        label: 'Code / Browse PC',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.5, z: 0.35, y: 0.42 },
        facingYaw: 0,
        posture: 'sit',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 20 },
  },

  kitchen_counter: {
    defId: 'kitchen_counter',
    name: 'Kitchen Counters & Hob',
    icon: '🍳',
    category: 'appliance',
    footprint: { w: 6, h: 2 },
    movable: false,
    topSurfaceHeight: 0.88,
    interactionSlots: [
      {
        id: 'brew_coffee',
        label: 'Make Coffee / Tea',
        approachOffset: { x: 3, z: 2 },
        anchorOffset: { x: 3.5, z: 2.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 25, energy: 10 },
  },

  kitchen_cooker_run: {
    defId: 'kitchen_cooker_run',
    name: 'Fitted Oak Cooker & Cupboards',
    icon: '🔥',
    category: 'appliance',
    footprint: { w: 8, h: 2 },
    movable: false,
    topSurfaceHeight: 0.9,
    interactionSlots: [
      {
        id: 'cook_dinner',
        label: 'Cook at Double Oven & Hob',
        approachOffset: { x: 3, z: 2 },
        anchorOffset: { x: 3.85, z: 2.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 35 },
  },

  kitchen_sink_washer_run: {
    defId: 'kitchen_sink_washer_run',
    name: 'Fitted Sink, Corner & Washer',
    icon: '🫧',
    category: 'appliance',
    footprint: { w: 2, h: 10 },
    movable: false,
    topSurfaceHeight: 0.9,
    interactionSlots: [
      {
        id: 'wash_up_sink',
        label: 'Wash Up at Kitchen Sink',
        approachOffset: { x: 2, z: 6 },
        anchorOffset: { x: 2.65, z: 5.85, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'run_washer',
        label: 'Load Washing Machine',
        approachOffset: { x: 2, z: 8 },
        anchorOffset: { x: 2.65, z: 8.12, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hygiene: 15, fun: 4 },
  },

  kitchen_right_return: {
    defId: 'kitchen_right_return',
    name: 'Fitted Kitchen Corner Return',
    icon: '☕',
    category: 'appliance',
    footprint: { w: 2, h: 3 },
    movable: false,
    topSurfaceHeight: 0.9,
    interactionSlots: [
      {
        id: 'prep_brew',
        label: 'Make a Brew on Counter',
        approachOffset: { x: -1, z: 1 },
        anchorOffset: { x: -0.65, z: 1.5, y: 0 },
        facingYaw: Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 12, energy: 10 },
  },

  fridge: {
    defId: 'fridge',
    name: 'Fridge',
    icon: '🧊',
    category: 'appliance',
    footprint: { w: 2, h: 2 },
    movable: true,
    topSurfaceHeight: 1.85,
    interactionSlots: [
      {
        id: 'open_fridge',
        label: 'Grab a Snack',
        approachOffset: { x: 2, z: 1 },
        anchorOffset: { x: 2.65, z: 1.0, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 30 },
  },

  pedal_bin: {
    defId: 'pedal_bin',
    name: 'Kitchen Pedal Bin',
    icon: '🗑️',
    category: 'appliance',
    footprint: { w: 1, h: 1 },
    movable: true,
    interactionSlots: [
      {
        id: 'check_bin',
        label: 'Inspect Pedal Bin',
        approachOffset: { x: 1, z: 0 },
        anchorOffset: { x: 1.58, z: 0.5, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_check_bin',
        label: 'Sniff Pedal Bin',
        approachOffset: { x: 1, z: 0 },
        anchorOffset: { x: 1.98, z: 0.5, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { hygiene: 5 },
  },

  bakers_rack: {
    defId: 'bakers_rack',
    name: "Wrought-Iron Baker's Rack",
    icon: '🥐',
    category: 'appliance',
    footprint: { w: 2, h: 1 },
    movable: true,
    topSurfaceHeight: 0.9,
    interactionSlots: [
      {
        id: 'inspect_bakers_rack',
        label: "Browse Baker's Rack",
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.58, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_inspect_bakers_rack',
        label: "Sniff Baker's Rack",
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { hunger: 8, fun: 6 },
  },

  marvel_bakers_rack: {
    defId: 'marvel_bakers_rack',
    name: "Marvel Collector's Baker's Rack",
    icon: '🦸',
    category: 'decor',
    footprint: { w: 2, h: 1 },
    movable: true,
    topSurfaceHeight: 1.9,
    interactionSlots: [
      {
        id: 'admire_marvel_rack',
        label: 'Admire Marvel Collection',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_inspect_marvel_rack',
        label: 'Inspect Marvel Figurines',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 22 },
  },

  bambu_p2s_printer: {
    defId: 'bambu_p2s_printer',
    name: 'Bambu Lab P2S + AMS 2',
    icon: '🖨️',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    topSurfaceHeight: 0.67,
    interactionSlots: [
      {
        id: 'check_3d_print',
        label: 'Check 3D Print & AMS 2',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_watch_printer',
        label: 'Watch 3D Printer Nozzle',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 20 },
  },

  bambu_spool: {
    defId: 'bambu_spool',
    name: 'Bambu Filament Spool',
    icon: '🧵',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    stackable: true,
    stackHeight: 0.068,
    maxStack: 8,
    pickupable: true,
    topSurfaceHeight: 0.068,
    interactionSlots: [
      {
        id: 'pick_top_spool',
        label: 'Inspect / Pick Top Filament Spool',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_sniff_spools',
        label: 'Sniff Filament Spools',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 8 },
  },

  alcove_maker_shelves: {
    defId: 'alcove_maker_shelves',
    name: '3-Tier Maker Alcove Shelves',
    icon: '🗄️',
    category: 'decor',
    footprint: { w: 3, h: 1 },
    movable: true,
    wallMounted: true,
    topSurfaceHeight: 2.66,
    interactionSlots: [
      {
        id: 'browse_alcove_shelves',
        label: 'Browse Maker Shelves & Filament Boxes',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.5, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 16 },
  },

  maker_pegboard: {
    defId: 'maker_pegboard',
    name: 'SKÅDIS Maker Pegboard Wall',
    icon: '🧰',
    category: 'decor',
    footprint: { w: 2, h: 1 },
    movable: true,
    wallMounted: true,
    topSurfaceHeight: 2.26,
    interactionSlots: [
      {
        id: 'organize_pegboard',
        label: 'Grab Tools from Pegboard',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.9, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 14 },
  },

  terracotta_pot: {
    defId: 'terracotta_pot',
    name: 'Carved Terracotta Pot',
    icon: '🏺',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    topSurfaceHeight: 0.33,
    interactionSlots: [
      {
        id: 'inspect_terracotta_pot',
        label: 'Admire Carved Terracotta Pot',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_sniff_pot',
        label: 'Sniff Terracotta Pot',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 6 },
  },

  dyson_fan: {
    defId: 'dyson_fan',
    name: 'Dyson Purifier Fan',
    icon: '🌀',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    topSurfaceHeight: 0.52,
    interactionSlots: [
      {
        id: 'adjust_dyson_fan',
        label: 'Adjust Dyson Fan Speed',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_breeze_dyson',
        label: 'Feel Cool Dyson Breeze',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 10, energy: 6 },
  },

  marvel_hero_dresser: {
    defId: 'marvel_hero_dresser',
    name: 'Marvel Hero Chest of Drawers',
    icon: '🕷️',
    category: 'decor',
    footprint: { w: 2, h: 1 },
    movable: true,
    topSurfaceHeight: 0.752,
    interactionSlots: [
      {
        id: 'admire_marvel_diorama',
        label: 'Admire Thor & Venom Diorama',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_inspect_marvel_chest',
        label: 'Inspect Spider-Man Statues',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 18 },
  },

  mjolnir_filing_cabinet: {
    defId: 'mjolnir_filing_cabinet',
    name: 'Mjölnir Filing Cabinet',
    icon: '🔨',
    category: 'decor',
    footprint: { w: 1, h: 1 },
    movable: true,
    topSurfaceHeight: 0.56,
    interactionSlots: [
      {
        id: 'lift_mjolnir',
        label: 'Try to Lift Mjölnir',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_sniff_mjolnir',
        label: 'Sniff Thor’s Hammer',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 16 },
  },

  photo_fridge_freezer: {
    defId: 'photo_fridge_freezer',
    name: "Kandy's Memory Fridge-Freezer",
    icon: '🧊',
    category: 'appliance',
    footprint: { w: 2, h: 2 },
    movable: true,
    topSurfaceHeight: 1.82,
    interactionSlots: [
      {
        id: 'grab_fridge_snack',
        label: 'Grab Snack & Admire Fridge Photos',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.0, z: 2.62, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'peek_fridge_side',
        label: 'Open Fridge from Side',
        approachOffset: { x: -1, z: 1 },
        anchorOffset: { x: -0.62, z: 1.45, y: 0 },
        facingYaw: Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_beg_fridge',
        label: 'Wait by Fridge for Treats',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.0, z: 2.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { hunger: 28, fun: 8 },
  },

  sihoo_office_chair: {
    defId: 'sihoo_office_chair',
    name: 'SIHOO Ergonomic Office Chair',
    icon: '💺',
    category: 'seating',
    footprint: { w: 1, h: 1 },
    movable: true,
    topSurfaceHeight: 0.48,
    interactionSlots: [
      {
        id: 'sit_sihoo_office_chair',
        label: 'Sit in SIHOO Office Chair',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 0.52, y: 0.46 },
        facingYaw: 0,
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
      {
        id: 'sit_sihoo_office_chair_side',
        label: 'Sit at PC Desk (SIHOO Chair)',
        approachOffset: { x: -1, z: 0 },
        anchorOffset: { x: 0.5, z: 0.52, y: 0.46 },
        facingYaw: 0,
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
    ],
    needEffects: { energy: 12, fun: 12 },
  },

  pc_pedestal_desk: {
    defId: 'pc_pedestal_desk',
    name: 'Pedestal PC Desk & Monitor',
    icon: '🖥️',
    category: 'table',
    footprint: { w: 3, h: 3 },
    movable: true,
    topSurfaceHeight: 0.74,
    interactionSlots: [
      {
        id: 'check_pc_monitor',
        label: 'Check PC Monitor',
        approachOffset: { x: 0, z: 3 },
        anchorOffset: { x: 0.42, z: 3.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_watch_monitor',
        label: 'Watch Retro Pong Screen',
        approachOffset: { x: 2, z: 3 },
        anchorOffset: { x: 2.58, z: 3.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat', 'dog'],
      },
    ],
    needEffects: { fun: 18 },
  },

  striped_yellow_chair: {
    defId: 'striped_yellow_chair',
    name: 'Mustard Striped Velvet Chair',
    icon: '🪑',
    category: 'seating',
    footprint: { w: 1, h: 1 },
    movable: true,
    topSurfaceHeight: 0.46,
    interactionSlots: [
      {
        id: 'sit_striped_yellow_chair',
        label: 'Sit in Mustard Striped Chair',
        approachOffset: { x: 0, z: 1 },
        anchorOffset: { x: 0.5, z: 0.52, y: 0.44 },
        facingYaw: 0,
        posture: 'sit',
        allowedSpecies: ['human', 'cat', 'dog'],
      },
    ],
    needEffects: { energy: 10, fun: 8 },
  },

  pet_bowls: {
    defId: 'pet_bowls',
    name: 'Cat Food & Water Bowls',
    icon: '🥣',
    category: 'pet',
    footprint: { w: 2, h: 1 },
    movable: true,
    interactionSlots: [
      {
        id: 'eat_bowl',
        label: 'Nibble Cat Treats',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.0, z: -0.68, y: 0 },
        facingYaw: 0,
        posture: 'eat',
        allowedSpecies: ['cat', 'dog'],
      },
      {
        id: 'refill_bowl',
        label: 'Top Up Cat Bowls',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.0, z: -0.75, y: 0 },
        facingYaw: 0,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 35 },
  },

  milo_corner: {
    defId: 'milo_corner',
    name: "Milo's Bowl & Pee Mat",
    icon: '🦴',
    category: 'pet',
    footprint: { w: 2, h: 1 },
    movable: true,
    interactionSlots: [
      {
        id: 'eat_milo_bowl',
        label: 'Munch Turquoise Bowl',
        approachOffset: { x: 2, z: 0 },
        anchorOffset: { x: 2.15, z: 0.5, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'eat',
        allowedSpecies: ['dog'],
      },
      {
        id: 'refill_milo_bowl',
        label: "Top Up Milo's Bowl",
        approachOffset: { x: 2, z: 0 },
        anchorOffset: { x: 2.35, z: 0.5, y: 0 },
        facingYaw: -Math.PI / 2,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 35, bladder: 35 },
  },

  milo_blanket: {
    defId: 'milo_blanket',
    name: "Milo's Plaid Blanket & Toys",
    icon: '🧸',
    category: 'pet',
    footprint: { w: 2, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'snuggle_blanket',
        label: 'Snuggle Plaid Blanket',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.0, z: 1.0, y: 0.06 },
        facingYaw: Math.PI,
        posture: 'nap',
        allowedSpecies: ['dog', 'cat'],
      },
      {
        id: 'play_ball',
        label: 'Play Ball with Milo',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.0, z: -0.65, y: 0 },
        facingYaw: 0,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { energy: 40, fun: 25 },
  },

  cat_tree: {
    defId: 'cat_tree',
    name: 'Cat Tree Tower',
    icon: '🐾',
    category: 'pet',
    footprint: { w: 2, h: 2 },
    movable: true,
    topSurfaceHeight: 1.45,
    interactionSlots: [
      {
        id: 'perch_cat_tree',
        label: 'Lounge on Cat Tree',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.0, z: 1.0, y: 1.15 },
        facingYaw: 0,
        posture: 'sit',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { energy: 30, fun: 35 },
  },

  litter_tray: {
    defId: 'litter_tray',
    name: 'Cat Litter Tray',
    icon: '🪣',
    category: 'pet',
    footprint: { w: 2, h: 1 },
    movable: true,
    interactionSlots: [
      {
        id: 'use_litter',
        label: 'Use Litter Tray',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.0, z: 0.5, y: 0.08 },
        facingYaw: Math.PI,
        posture: 'sit',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { bladder: 45 },
  },

  kitchen_table: {
    defId: 'kitchen_table',
    name: 'Kitchen Bistro Table',
    icon: '🍽️',
    category: 'table',
    footprint: { w: 3, h: 2 },
    movable: true,
    topSurfaceHeight: 0.74,
    interactionSlots: [
      {
        id: 'sit_kitchen',
        label: 'Sit at Kitchen Table',
        approachOffset: { x: 1, z: -1 },
        anchorOffset: { x: 1.5, z: -0.55, y: 0.42 },
        facingYaw: 0,
        posture: 'sit',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hunger: 10, social: 10 },
  },

  double_bed: {
    defId: 'double_bed',
    name: 'Walnut & Plum Double Bed',
    icon: '🛏️',
    category: 'bedroom',
    footprint: { w: 4, h: 7 },
    movable: true,
    petUnderClearance: true,
    interactionSlots: [
      {
        id: 'rest_bed',
        label: 'Rest on Bed',
        approachOffset: { x: -1, z: 3 },
        // Head sits dead-center on the left slate-blue pillow (0.46m from back wall), feet comfortably on plum duvet!
        anchorOffset: { x: 1.2, z: 3.04, y: 0.47 },
        facingYaw: 0,
        posture: 'nap',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_bed_nap',
        label: 'Nap on Duvet',
        approachOffset: { x: 2, z: 7 },
        anchorOffset: { x: 2.75, z: 5.5, y: 0.54 },
        facingYaw: 0,
        posture: 'nap',
        allowedSpecies: ['cat', 'dog'],
      },
    ],
    needEffects: { energy: 50 },
  },

  white_closed_wardrobe: {
    defId: 'white_closed_wardrobe',
    name: 'White Alcove Wardrobe (Doors)',
    icon: '🚪',
    category: 'bedroom',
    footprint: { w: 2, h: 1 },
    movable: true,
    topSurfaceHeight: 2.48,
    interactionSlots: [
      {
        id: 'browse_closed_wardrobe',
        label: 'Browse Wardrobe',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.68, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 8 },
  },

  white_open_wardrobe: {
    defId: 'white_open_wardrobe',
    name: 'White Alcove Wardrobe (Shelves)',
    icon: '📚',
    category: 'bedroom',
    footprint: { w: 2, h: 1 },
    movable: true,
    topSurfaceHeight: 2.48,
    interactionSlots: [
      {
        id: 'check_open_wardrobe',
        label: 'Tidy Wardrobe Shelves',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.68, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_sniff_wardrobe',
        label: 'Inspect Wardrobe Shelves',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 8 },
  },

  bedroom_twin_shelves: {
    defId: 'bedroom_twin_shelves',
    name: 'Twin Floating Wall Shelves',
    icon: '🪵',
    category: 'bedroom',
    footprint: { w: 4, h: 1 },
    movable: true,
    topSurfaceHeight: 1.68,
    interactionSlots: [],
    needEffects: {},
  },

  bedside_table: {
    defId: 'bedside_table',
    name: 'Bedside Lamp Table',
    icon: '🛋️',
    category: 'bedroom',
    footprint: { w: 2, h: 2 },
    movable: true,
    topSurfaceHeight: 0.58,
    interactionSlots: [],
    needEffects: {},
  },

  wardrobe: {
    defId: 'wardrobe',
    name: 'Wardrobe',
    icon: '🚪',
    category: 'bedroom',
    footprint: { w: 4, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'check_outfits',
        label: 'Browse Outfits',
        approachOffset: { x: 2, z: -1 },
        anchorOffset: { x: 2.0, z: -0.68, y: 0 },
        facingYaw: 0,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { fun: 8 },
  },

  oak_white_dresser: {
    defId: 'oak_white_dresser',
    name: 'White & Oak 7-Drawer Chest',
    icon: '🗄️',
    category: 'bedroom',
    footprint: { w: 3, h: 1 },
    movable: true,
    topSurfaceHeight: 0.83,
    interactionSlots: [
      {
        id: 'tidy_dresser',
        label: 'Tidy Bedroom Drawers',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.5, z: 1.72, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'sniff_dresser',
        label: 'Inspect Chest of Drawers',
        approachOffset: { x: 1, z: 1 },
        // Full 0.49m standoff from dresser tile edge so cat noses & golden halos NEVER clip the drawers!
        anchorOffset: { x: 1.5, z: 1.98, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { fun: 6 },
  },

  royal_pet_bed: {
    defId: 'royal_pet_bed',
    name: "Queen Rani's Velvet Bed",
    icon: '👑',
    category: 'pet',
    footprint: { w: 2, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'royal_nap',
        label: 'Royal Cat Nap',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.0, z: 1.0, y: 0.14 },
        facingYaw: 0,
        posture: 'nap',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { energy: 45 },
  },

  bathtub: {
    defId: 'bathtub',
    name: 'Wood-Panel Bath & Glass Shower',
    icon: '🛁',
    category: 'bathroom',
    footprint: { w: 4, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'freshen_up',
        label: 'Take a Warm Shower',
        approachOffset: { x: 2, z: 2 },
        anchorOffset: { x: 2.5, z: 2.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hygiene: 45 },
  },

  bathroom_sink: {
    defId: 'bathroom_sink',
    name: 'Oak Vanity Sink & Lit Mirror',
    icon: '🪞',
    category: 'bathroom',
    footprint: { w: 3, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'wash_hands',
        label: 'Wash Hands',
        approachOffset: { x: 1, z: 2 },
        anchorOffset: { x: 1.5, z: 2.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { hygiene: 18 },
  },

  toilet: {
    defId: 'toilet',
    name: 'Close-Coupled Toilet',
    icon: '🚽',
    category: 'bathroom',
    footprint: { w: 2, h: 2 },
    movable: true,
    interactionSlots: [
      {
        id: 'use_loo',
        label: 'Use Toilet',
        approachOffset: { x: 2, z: 1 },
        anchorOffset: { x: 1.2, z: 1.0, y: 0.42 },
        facingYaw: Math.PI / 2,
        posture: 'sit',
        allowedSpecies: ['human'],
      },
    ],
    needEffects: { bladder: 50 },
  },

  bathroom_radiator: {
    defId: 'bathroom_radiator',
    name: 'Chrome Towel Column Radiator',
    icon: '♨️',
    category: 'bathroom',
    footprint: { w: 2, h: 1 },
    movable: true,
    topSurfaceHeight: 0.94,
    interactionSlots: [
      {
        id: 'warm_towel',
        label: 'Warm Towel on Radiator',
        approachOffset: { x: 1, z: 1 },
        anchorOffset: { x: 1.0, z: 1.65, y: 0 },
        facingYaw: Math.PI,
        posture: 'stand',
        allowedSpecies: ['human'],
      },
      {
        id: 'cat_warm_radiator',
        label: 'Nap by Warm Radiator',
        approachOffset: { x: 1, z: 1 },
        // Curl up parallel alongside the warm chrome radiator so cat noses & halos never clip the bars!
        anchorOffset: { x: 1.0, z: 1.72, y: 0.04 },
        facingYaw: Math.PI / 2,
        posture: 'nap',
        allowedSpecies: ['cat'],
      },
    ],
    needEffects: { energy: 14, fun: 8 },
  },
};

export const INITIAL_PLACEMENTS: InitialPlacement[] = [
  // Downstairs — Kitchen (Real-life U-shaped honey-oak fitted kitchen, sink under West window & washer!)
  { instanceId: 'kitchen_sink_washer_1', defId: 'kitchen_sink_washer_run', floor: 0, x: 0, z: 0, rotation: 0 },
  { instanceId: 'kitchen_cooker_1', defId: 'kitchen_cooker_run', floor: 0, x: 2, z: 0, rotation: 0 },
  { instanceId: 'kitchen_right_return_1', defId: 'kitchen_right_return', floor: 0, x: 8, z: 2, rotation: 0 },

  // Downstairs — Living Room (Navy Sofa flush against South wall under Marvel Comics beside Chimney Breast,
  // Navy Armchair shifted relative to Sofa, Marvel Rack, Rainbow Drawer, & SE Corner Maker Alcove!)
  { instanceId: 'navy_sofa_1', defId: 'navy_sofa', floor: 0, x: 14, z: 12, rotation: 0 },
  { instanceId: 'navy_armchair_1', defId: 'navy_armchair', floor: 0, x: 11, z: 9, rotation: 0 },
  { instanceId: 'rustic_iron_coffee_table_1', defId: 'rustic_iron_coffee_table', floor: 0, x: 15, z: 9, rotation: 0 },
  { instanceId: 'terracotta_pot_1', defId: 'terracotta_pot', floor: 0, x: 16, z: 0, rotation: 0 },
  { instanceId: 'dyson_fan_1', defId: 'dyson_fan', floor: 0, x: 17, z: 0, rotation: 0 },
  { instanceId: 'marvel_bakers_rack_1', defId: 'marvel_bakers_rack', floor: 0, x: 18, z: 0, rotation: 0 },
  { instanceId: 'marvel_hero_dresser_1', defId: 'marvel_hero_dresser', floor: 0, x: 20, z: 0, rotation: 0 },
  { instanceId: 'mjolnir_filing_cabinet_1', defId: 'mjolnir_filing_cabinet', floor: 0, x: 22, z: 0, rotation: 0 },
  { instanceId: 'photo_fridge_freezer_1', defId: 'photo_fridge_freezer', floor: 0, x: 10, z: 12, rotation: 180 },
  { instanceId: 'striped_yellow_chair_1', defId: 'striped_yellow_chair', floor: 0, x: 24, z: 6, rotation: 90 },
  { instanceId: 'striped_yellow_chair_2', defId: 'striped_yellow_chair', floor: 0, x: 24, z: 10, rotation: 90 },
  { instanceId: 'pc_pedestal_desk_1', defId: 'pc_pedestal_desk', floor: 0, x: 22, z: 7, rotation: 90 },
  { instanceId: 'sihoo_office_chair_1', defId: 'sihoo_office_chair', floor: 0, x: 21, z: 8, rotation: 270 },
  { instanceId: 'rainbow_wicker_drawer_1', defId: 'rainbow_wicker_drawer', floor: 0, x: 19, z: 12, rotation: 180 },
  { instanceId: 'bambu_p2s_printer_1', defId: 'bambu_p2s_printer', floor: 0, x: 24, z: 13, rotation: 180 },
  // 6 Individual Stackable Bambu Filament Spools (Bottom -> Top: White, Orange, Green, Yellow, Blue, Red!)
  { instanceId: 'bambu_spool_white_1', defId: 'bambu_spool', floor: 0, x: 23, z: 13, rotation: 180, colorHex: 0xf4f5f7, stackLevel: 0 },
  { instanceId: 'bambu_spool_orange_1', defId: 'bambu_spool', floor: 0, x: 23, z: 13, rotation: 180, colorHex: 0xf97316, stackLevel: 1 },
  { instanceId: 'bambu_spool_green_1', defId: 'bambu_spool', floor: 0, x: 23, z: 13, rotation: 180, colorHex: 0x22a847, stackLevel: 2 },
  { instanceId: 'bambu_spool_yellow_1', defId: 'bambu_spool', floor: 0, x: 23, z: 13, rotation: 180, colorHex: 0xf2cb1d, stackLevel: 3 },
  { instanceId: 'bambu_spool_blue_1', defId: 'bambu_spool', floor: 0, x: 23, z: 13, rotation: 180, colorHex: 0x1d63c6, stackLevel: 4 },
  { instanceId: 'bambu_spool_red_1', defId: 'bambu_spool', floor: 0, x: 23, z: 13, rotation: 180, colorHex: 0xdc2626, stackLevel: 5 },
  // Wall-mounted 3-Tier Maker Shelves above SE alcove printer/spools + SKÅDIS Pegboard on adjacent East wall!
  { instanceId: 'alcove_maker_shelves_1', defId: 'alcove_maker_shelves', floor: 0, x: 22, z: 13, rotation: 180 },
  { instanceId: 'maker_pegboard_1', defId: 'maker_pegboard', floor: 0, x: 24, z: 11, rotation: 90 },

  // Upstairs — Bathroom (Default starting suite matching user's layout screenshot!)
  { instanceId: 'bathroom_sink_1', defId: 'bathroom_sink', floor: 1, x: 0, z: 0, rotation: 0 },
  { instanceId: 'bathtub_1', defId: 'bathtub', floor: 1, x: 6, z: 0, rotation: 0 },
  { instanceId: 'toilet_1', defId: 'toilet', floor: 1, x: 0, z: 8, rotation: 0 },
  { instanceId: 'bathroom_radiator_1', defId: 'bathroom_radiator', floor: 1, x: 3, z: 9, rotation: 180 },

  // Upstairs — Bedroom 1 (NE Chest of Drawers + South Wall Double Bed flanked by Alcove Wardrobes!)
  { instanceId: 'oak_white_dresser_1', defId: 'oak_white_dresser', floor: 1, x: 24, z: 0, rotation: 90 },
  { instanceId: 'white_open_wardrobe_1', defId: 'white_open_wardrobe', floor: 1, x: 17, z: 13, rotation: 180 },
  { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 7, rotation: 180 },
  { instanceId: 'white_closed_wardrobe_1', defId: 'white_closed_wardrobe', floor: 1, x: 23, z: 13, rotation: 180 },
];
