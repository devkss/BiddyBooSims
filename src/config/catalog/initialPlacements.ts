import type { InitialPlacement } from './types';

/**
 * Default house furniture layout used on fresh visits or after clicking "Reset Layout".
 */
export const INITIAL_PLACEMENTS: InitialPlacement[] = [
  // Downstairs — Kitchen (Real-life U-shaped honey-oak fitted kitchen + separate Cat & Milo bowls!)
  { instanceId: 'kitchen_sink_washer_1', defId: 'kitchen_sink_washer_run', floor: 0, x: 0, z: 0, rotation: 0 },
  { instanceId: 'kitchen_cooker_1', defId: 'kitchen_cooker_run', floor: 0, x: 2, z: 0, rotation: 0 },
  { instanceId: 'kitchen_right_return_1', defId: 'kitchen_right_return', floor: 0, x: 8, z: 2, rotation: 0 },
  { instanceId: 'pet_bowls_1', defId: 'pet_bowls', floor: 0, x: 3, z: 9, rotation: 0 },
  { instanceId: 'milo_corner_1', defId: 'milo_corner', floor: 0, x: 8, z: 5, rotation: 0 },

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
  // East wall additions (V2.51): 2-Player Arcade Machine (z=3..4) & White/Oak Bookshelf (z=5) between Front Door & chair!
  { instanceId: 'arcade_machine_1', defId: 'arcade_machine', floor: 0, x: 24, z: 3, rotation: 90 },
  { instanceId: 'white_oak_bookshelf_1', defId: 'white_oak_bookshelf', floor: 0, x: 24, z: 5, rotation: 90 },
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
  // Milo's Standalone Movable & Pickupable Teddy, Blanket, Lime Ball & Rainbow Tug Rope (Under-TV North Alcove!)
  { instanceId: 'milo_teddy_1', defId: 'milo_teddy', floor: 0, x: 12, z: 0, rotation: 0 },
  { instanceId: 'milo_blanket_1', defId: 'milo_blanket', floor: 0, x: 13, z: 0, rotation: 0 },
  { instanceId: 'milo_ball_1', defId: 'milo_ball', floor: 0, x: 14, z: 0, rotation: 0 },
  { instanceId: 'milo_tug_rope_1', defId: 'milo_tug_rope', floor: 0, x: 15, z: 0, rotation: 0 },
  // V2.58 Cat Feather Stick Toy resting right beside Milo's toys (non-blocking so milo_tug_rope_1 approach stays open!)
  { instanceId: 'cat_feather_wand_1', defId: 'cat_feather_wand', floor: 0, x: 15, z: 1, rotation: 0 },

  // Upstairs — Bathroom (Default starting suite matching user's layout screenshot!)
  { instanceId: 'bathroom_sink_1', defId: 'bathroom_sink', floor: 1, x: 0, z: 0, rotation: 0 },
  { instanceId: 'bathtub_1', defId: 'bathtub', floor: 1, x: 6, z: 0, rotation: 0 },
  { instanceId: 'toilet_1', defId: 'toilet', floor: 1, x: 0, z: 8, rotation: 0 },
  { instanceId: 'bathroom_radiator_1', defId: 'bathroom_radiator', floor: 1, x: 3, z: 9, rotation: 180 },

  // Upstairs — Bedroom 1 (NE Chest, Raja & Billie Night Cat Beds, + South Wall Plum Double Bed & Wardrobes!)
  { instanceId: 'oak_white_dresser_1', defId: 'oak_white_dresser', floor: 1, x: 24, z: 0, rotation: 90 },
  { instanceId: 'raja_cat_bed_1', defId: 'raja_cat_bed', floor: 1, x: 19, z: 0, rotation: 0 },
  { instanceId: 'billie_cat_bed_1', defId: 'billie_cat_bed', floor: 1, x: 21, z: 0, rotation: 0 },
  { instanceId: 'white_open_wardrobe_1', defId: 'white_open_wardrobe', floor: 1, x: 17, z: 13, rotation: 180 },
  { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 7, rotation: 180 },
  { instanceId: 'white_closed_wardrobe_1', defId: 'white_closed_wardrobe', floor: 1, x: 23, z: 13, rotation: 180 },
  // V2.61 Bedroom 1 Woven Washing Basket (Pick C: flush against West divider wall just inside Bedroom 1 door!)
  { instanceId: 'washing_basket_1', defId: 'washing_basket', floor: 1, x: 17, z: 3, rotation: 270 },

  // Upstairs — Bedroom 2 Spare Room & Home Gym (V2.64: Small Single Bed, non-blocking Pilates Mat, & Weights Rack!)
  { instanceId: 'small_single_bed_1', defId: 'small_single_bed', floor: 1, x: 10, z: 6, rotation: 0 },
  { instanceId: 'pilates_mat_1', defId: 'pilates_mat', floor: 1, x: 13, z: 9, rotation: 0 },
  { instanceId: 'gym_weights_rack_1', defId: 'gym_weights_rack', floor: 1, x: 16, z: 10, rotation: 90 },
];
