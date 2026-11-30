import type { TopicThreadDef } from '../../dialogue/types';

/**
 * Multi-beat Topic Packs grounded in PROJECT_BIBLE.md.
 * Supports 2-way, 3-way, human-pet, and pet-pet exchanges with dynamic
 * bio-fact / context slots.
 */
export const STARTER_TOPIC_PACKS: TopicThreadDef[] = [
  // ================= KANDY + QUEEN RANI (Live in Phase 0!) =================
  {
    id: 'kr_door_service',
    title: 'Royal Door Service',
    participants: ['kandy', 'rani'],
    tags: ['royal_door_service', 'cat_flap'],
    rooms: ['kitchen', 'living_room', 'front_door'],
    beats: [
      { speaker: 'rani', text: 'Butler! Front door, if you please. 👑' },
      { speaker: 'kandy', text: 'Rani, the cat flap is right there!' },
      { speaker: 'rani', text: 'Cat flaps are for commoners, Kandy.' },
      { speaker: 'kandy', text: 'Right away, Your Majesty! Always #1.' },
    ],
  },
  {
    id: 'kr_british_rain',
    title: 'British Weather Turn-Back',
    participants: ['kandy', 'rani'],
    tags: ['uk_weather', 'rain'],
    weathers: ['rain', 'snow'],
    beats: [
      { speaker: 'kandy', text: 'Door is open, Rani — fancy the garden?' },
      { speaker: 'rani', text: '{{CTX.weather}}?! No chance, Kandy! 👑🌧️' },
      { speaker: 'kandy', text: 'You literally just meowed to go out!' },
      { speaker: 'rani', text: 'Not wetting my creamy paw. Close it!' },
    ],
  },
  {
    id: 'kr_coffee_table_move',
    title: 'Dollhouse Interior Inspection',
    participants: ['kandy', 'rani'],
    tags: ['living_room', 'nap_spots'],
    rooms: ['living_room', 'bedroom'],
    beats: [
      { speaker: 'rani', text: 'I am inspecting the {{CTX.room}} layout. 👑' },
      { speaker: 'kandy', text: 'Plenty of room around the coffee table!' },
      { speaker: 'rani', text: 'Good. Keep the sofa cushion fluffed.' },
      { speaker: 'kandy', text: 'Yes ma’am — {{A.fact:job_life}}!' },
    ],
  },
  {
    id: 'kr_upstairs_nap',
    title: 'Upstairs Velvet Throne',
    participants: ['kandy', 'rani'],
    tags: ['nap_spots', 'bedroom'],
    rooms: ['bedroom', 'living_room'],
    times: ['afternoon', 'evening', 'night'],
    beats: [
      { speaker: 'rani', text: 'Heading upstairs to my velvet bed. 👑' },
      { speaker: 'kandy', text: 'Save me a corner of the duvet!' },
      { speaker: 'rani', text: 'Only if you bring royal treats first.' },
      { speaker: 'kandy', text: 'Deal — {{A.fact:food_drink}} for me too.' },
    ],
  },
  {
    id: 'kr_lacy_radar',
    title: 'The Lacy Alert',
    participants: ['kandy', 'rani'],
    tags: ['rani_jealousy'],
    beats: [
      { speaker: 'rani', text: 'Tell me honestly — is Lacy coming over? 👑' },
      { speaker: 'kandy', text: 'Relax Rani, it is just us right now!' },
      { speaker: 'rani', text: 'Good. Otherwise I storm out, rain or snow!' },
      { speaker: 'kandy', text: 'Dramatic queen as ever!' },
    ],
  },
  {
    id: 'kr_breakfast_boss',
    title: 'Morning Butler Duty',
    participants: ['kandy', 'rani'],
    tags: ['treats', 'morning'],
    times: ['morning', 'afternoon'],
    rooms: ['kitchen', 'living_room'],
    beats: [
      { speaker: 'rani', text: 'My royal bowl looks disgracefully half-empty. 👑' },
      { speaker: 'kandy', text: 'Let me grab {{A.fact:food_drink}} first!' },
      { speaker: 'rani', text: 'Royalty dines first, butler. Chop chop!' },
      { speaker: 'kandy', text: 'Haha, who needs an alarm with you!' },
    ],
  },

  // ================= KANDY + MAX =================
  {
    id: 'km_football_rivalry',
    title: 'Man Utd vs West Ham',
    participants: ['kandy', 'max'],
    tags: ['football_rivalry'],
    rooms: ['living_room'],
    activities: ['watching_tv', 'hanging_out'],
    beats: [
      { speaker: 'max', text: 'Konnichiwa! Ready for West Ham to win? ⚒️' },
      { speaker: 'kandy', text: "Talk to me about {{A.fact:fandom}}, Max!" },
      { speaker: 'max', text: 'Living in the past! Grab the controller!' },
      { speaker: 'kandy', text: 'Winner makes the next round of brews!' },
    ],
  },
  {
    id: 'km_marvel_doomsday',
    title: 'Avengers: Doomsday Hype',
    participants: ['kandy', 'max'],
    tags: ['marvel_movies'],
    beats: [
      { speaker: 'max', text: 'Still buzzing for Avengers: Doomsday, Kandy!' },
      { speaker: 'kandy', text: 'Same — check out my {{A.fact:fandom}}!' },
      { speaker: 'max', text: 'Japan cinemas are going to go wild!' },
      { speaker: 'kandy', text: 'Sofa marathon before you fly back!' },
    ],
  },

  // ================= KANDY + SUKY =================
  {
    id: 'ks_matchmaking',
    title: 'Big Sister Matchmaking',
    participants: ['kandy', 'suky'],
    tags: ['marriage_teasing'],
    rooms: ['living_room', 'kitchen'],
    beats: [
      { speaker: 'suky', text: 'Still single, Kandy?! I know a lovely lady!' },
      { speaker: 'kandy', text: 'Suky, Queen Rani approves nobody!' },
      { speaker: 'suky', text: 'Honestly! Pass the red wine, little brother.' },
      { speaker: 'kandy', text: 'Only if you stop arranging my wedding!' },
    ],
  },
  {
    id: 'ks_sari_pet_panic',
    title: 'Watch My Sari!',
    participants: ['kandy', 'suky'],
    tags: ['sari', 'pet_moment'],
    activities: ['pet_moment', 'hanging_out'],
    beats: [
      { speaker: 'suky', text: 'EEK!! Watch my pink and gold sari!! 😱' },
      { speaker: 'kandy', text: 'Easy Suky, she is three feet away!' },
      { speaker: 'suky', text: 'One fluffy paw and I faint, Kandy!' },
      { speaker: 'kandy', text: 'Have a sip of red, deep breaths!' },
    ],
  },

  // ================= KANDY + LACY =================
  {
    id: 'kl_retired_tease',
    title: 'No Alarm Clock Teasing',
    participants: ['kandy', 'lacy'],
    tags: ['retired_vs_work', 'lego_flowers'],
    beats: [
      { speaker: 'lacy', text: 'High five! Some of us have work tomorrow!' },
      { speaker: 'kandy', text: 'Sorry Lacy — {{A.fact:job_life}} here!' },
      { speaker: 'lacy', text: 'Wait till I finish my LEGO flower first!' },
      { speaker: 'kandy', text: 'Queen Rani already stormed out in protest!' },
    ],
  },

  // ================= KANDY + GAVIN =================
  {
    id: 'kg_kitchen_disco',
    title: 'Kitchen Disco & Shades',
    participants: ['kandy', 'gavin'],
    tags: ['kitchen_disco', 'music_tv'],
    activities: ['kitchen_disco', 'watching_tv'],
    beats: [
      { speaker: 'gavin', text: 'Crank Music TV! Shades stay ON! 🕶️' },
      { speaker: 'kandy', text: 'Getting on the Kitchen Disco floor, Gav?' },
      { speaker: 'gavin', text: "Two left feet mate — I'll drink and watch!" },
      { speaker: 'kandy', text: 'Even Billie has smoother moves than you!' },
    ],
  },

  // ================= KANDY + MAGGIE =================
  {
    id: 'kmg_new_kitchen',
    title: 'The Italian Quartz Kitchen',
    participants: ['kandy', 'maggie'],
    tags: ['new_kitchen', 'tea_natter'],
    rooms: ['kitchen', 'living_room'],
    beats: [
      { speaker: 'maggie', text: 'Pop the kettle on — heard about my quartz?' },
      { speaker: 'kandy', text: 'Italian quartz AND the boiling tap, Maggie?' },
      { speaker: 'maggie', text: 'Black taps and soft-close cupboards too, love!' },
      { speaker: 'kandy', text: 'Meanwhile Milo is glued straight to your lap!' },
    ],
  },

  // ================= KANDY + HOPE =================
  {
    id: 'kh_marvel_vr',
    title: 'Marvel Packs & VR Co-Op',
    participants: ['kandy', 'hope'],
    tags: ['marvel_cards', 'vr_coop'],
    beats: [
      { speaker: 'hope', text: 'Kandy!! Can we rip Marvel packs first?! 🦋' },
      { speaker: 'kandy', text: 'Course! Then glowing cyan VR Co-Op!' },
      { speaker: 'hope', text: 'Watch me beat your high score, Kandy!' },
      { speaker: 'kandy', text: 'Raja and Billie are cheering you on!' },
    ],
  },

  // ================= 3-WAY PLANNED VISITOR PAIRS =================
  {
    id: 'pair_maggie_max_kandy',
    title: 'Mum & Son Sofa Hangout',
    participants: ['kandy', 'maggie', 'max'],
    tags: ['new_kitchen', 'football_rivalry'],
    beats: [
      { speaker: 'max', text: 'Kickoff time! West Ham taking the crown! ⚒️' },
      { speaker: 'maggie', text: 'Go on Max! Careful not to wake Milo!' },
      { speaker: 'kandy', text: 'Two against one AND quartz kitchen bragging!' },
      { speaker: 'maggie', text: 'Cuppa first, then beat him, Max! 💐' },
    ],
  },
  {
    id: 'pair_lacy_hope_kandy',
    title: 'Puzzles, LEGO & Marvel Cards',
    participants: ['kandy', 'lacy', 'hope'],
    tags: ['lego_flowers', 'marvel_cards'],
    beats: [
      { speaker: 'hope', text: 'Kandy!! Look at this shiny Avengers card! 🦋' },
      { speaker: 'lacy', text: 'Save floor space for our jigsaw puzzle too!' },
      { speaker: 'kandy', text: 'And Queen Rani vanished the second you walked in!' },
      { speaker: 'lacy', text: 'More Raja and Billie cuddles for us! 🌷' },
    ],
  },
  {
    id: 'pair_gavin_max_kandy',
    title: 'Lads Match & Kitchen Disco',
    participants: ['kandy', 'gavin', 'max'],
    tags: ['kitchen_disco', 'football_rivalry'],
    beats: [
      { speaker: 'gavin', text: 'West Ham defending like pub league, Max! 🕶️' },
      { speaker: 'max', text: 'Wait till you see my Tokyo disco moves!' },
      { speaker: 'kandy', text: 'Kitchen Disco lights are on — hit play!' },
      { speaker: 'gavin', text: "Two left feet mate — I'll guard the pints! 🍺" },
    ],
  },
  {
    id: 'pair_suky_maggie_kandy',
    title: 'Tea, Wine & 2-on-1 Natter',
    participants: ['kandy', 'suky', 'maggie'],
    tags: ['marriage_teasing', 'new_kitchen'],
    beats: [
      { speaker: 'suky', text: 'Maggie, tell him he needs a lovely wife! 🪷' },
      { speaker: 'maggie', text: 'And a boiling tap with Italian quartz, Kandy!' },
      { speaker: 'kandy', text: 'Two-on-one ambush on my own navy sofa!' },
      { speaker: 'suky', text: 'Top up our glasses and listen, little brother!' },
    ],
  },

  // ================= PET-TO-PET HOUSEHOLD BANTER =================
  {
    id: 'cats_kitchen_conspiracy',
    title: "Cats' Kitchen Conspiracy",
    participants: ['rani', 'raja', 'billie'],
    tags: ['kitchen_conspiracy', 'pet_moment'],
    rooms: ['kitchen'],
    beats: [
      { speaker: 'rani', text: 'Phase one: demand extra chicken at dusk. 👑' },
      { speaker: 'raja', text: 'Phase two: BAP the coffee mug for distraction!' },
      { speaker: 'billie', text: 'HMPH. I will hold the kitchen flank.' },
      { speaker: 'rani', text: 'Purr-fect. Kandy suspects nothing.' },
    ],
  },
  {
    id: 'billie_milo_bowl',
    title: 'Bowl Guardian Standoff',
    participants: ['billie', 'milo'],
    tags: ['bowl_patrol', 'pet_moment'],
    rooms: ['kitchen'],
    beats: [
      { speaker: 'milo', text: 'Ooh, cat biscuits smell extra fancy today! 🎀' },
      { speaker: 'billie', text: 'HMPH. Back away from the cat bowls.' },
      { speaker: 'milo', text: 'YIP!! My turquoise bowl is way better anyway!' },
      { speaker: 'billie', text: 'Mrow. Thought so.' },
    ],
  },
  {
    id: 'rani_milo_sofa',
    title: 'Royal Glare vs Chihuahua',
    participants: ['rani', 'milo'],
    tags: ['sofa_exile', 'pet_moment'],
    beats: [
      { speaker: 'milo', text: 'TA-DA!! Want to play ball, Rani?! 🎀' },
      { speaker: 'rani', text: 'MEOW!!! Out of my sight, tiny dog! 👑' },
      { speaker: 'milo', text: 'YIP!! Retreating under the navy sofa!!' },
      { speaker: 'rani', text: 'Peace restored to the kingdom.' },
    ],
  },
];
