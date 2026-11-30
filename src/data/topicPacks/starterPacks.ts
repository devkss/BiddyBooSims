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
    title: 'Auntie in Birmingham Matchmaking',
    participants: ['kandy', 'suky'],
    tags: ['marriage_teasing'],
    rooms: ['living_room', 'kitchen'],
    beats: [
      { speaker: 'suky', text: 'Still single at 61, Kandy?! Auntie in Birmingham found someone!' },
      { speaker: 'kandy', text: 'Suky, stop plotting with Auntie — happily single here!' },
      { speaker: 'suky', text: 'Pour the chilled white wine, little brother, hear me out! 🥂' },
      { speaker: 'kandy', text: 'Only if you drop the wedding plans, sis!' },
    ],
  },
  {
    id: 'ks_xrp_millionaires',
    title: 'XRP Crypto Millionaires Yet?',
    participants: ['kandy', 'suky'],
    tags: ['xrp_millionaires'],
    rooms: ['living_room', 'kitchen'],
    activities: ['hanging_out', 'tea_coffee'],
    beats: [
      { speaker: 'suky', text: 'Oi crypto guru — when is XRP making us millionaires?! 📈' },
      { speaker: 'kandy', text: 'Patience sis, hold steady — you sound like Maggie!' },
      { speaker: 'suky', text: 'Thirty years in banking and I trusted my little brother!' },
      { speaker: 'kandy', text: 'Wait till it moons, first white wine is on me!' },
    ],
  },
  {
    id: 'ks_70s_comics_panic',
    title: '1970s Comic Book Panic!',
    participants: ['kandy', 'suky'],
    tags: ['comics_panic'],
    rooms: ['living_room'],
    beats: [
      { speaker: 'suky', text: 'Ooh look, your 1970s comics... shall I rip a page?! 😈' },
      { speaker: 'kandy', text: 'NOOO!! SUKY PUT THAT DOWN RIGHT NOW!! 😱' },
      { speaker: 'suky', text: 'Hahaha! Fastest I have seen you move all year!' },
      { speaker: 'kandy', text: 'Do NOT mess with mint 1970s comics, sis!' },
    ],
  },
  {
    id: 'ks_cleaning_tornado',
    title: 'Musical Cleaning Tornado',
    participants: ['kandy', 'suky'],
    tags: ['cleaning_tornado'],
    rooms: ['kitchen', 'living_room'],
    beats: [
      { speaker: 'suky', text: 'Put some music on — I cannot sit still, cleaning tornado time! 🪷' },
      { speaker: 'kandy', text: 'Sit down sis! Just please do not rearrange my cupboards again!' },
      { speaker: 'suky', text: 'I stopped touching your cupboards ages ago, relax!' },
      { speaker: 'kandy', text: 'Haha, sit down and have a white wine with me!' },
    ],
  },
  {
    id: 'ks_white_wine_memories',
    title: 'White Wine, Snap & Mum and Dad',
    participants: ['kandy', 'suky'],
    tags: ['family_memories'],
    times: ['evening', 'night'],
    rooms: ['living_room'],
    beats: [
      { speaker: 'suky', text: 'Top up my white wine — remember playing Snap with Mum? ♥' },
      { speaker: 'kandy', text: 'Always! Still miss Mum and Dad every day, sis.' },
      { speaker: 'suky', text: 'Mum would be laughing at your grey beard and these cats!' },
      { speaker: 'kandy', text: 'Cheers to Mum and Dad — best memories ever. 🥂' },
    ],
  },
  {
    id: 'ks_farmland_debate',
    title: 'Banker Brain vs Soft Heart (India Land)',
    participants: ['kandy', 'suky'],
    tags: ['farmland_debate'],
    rooms: ['living_room', 'kitchen'],
    beats: [
      { speaker: 'suky', text: 'Listen to thirty years of banking — sell the farmland in India!' },
      { speaker: 'kandy', text: 'No way sis, gift it to our uncle’s family who farm it!' },
      { speaker: 'suky', text: 'You have got too big a heart and zero business sense!' },
      { speaker: 'kandy', text: 'That is why I have got my practical big sister!' },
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
      { speaker: 'kandy', text: 'Have a sip of white wine, deep breaths!' },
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

  // ================= KANDY + GAVIN ("Gav" / "Dude") =================
  {
    id: 'kg_kitchen_disco',
    title: 'Kitchen Disco & Bar-Leaner Shades',
    participants: ['kandy', 'gavin'],
    tags: ['kitchen_disco', 'music_tv'],
    activities: ['kitchen_disco', 'watching_tv'],
    beats: [
      { speaker: 'gavin', text: 'Crank Music TV up! Shades stay f***ing ON! 🕶️' },
      { speaker: 'kandy', text: 'Come on Gav, get on the dance floor dude!' },
      { speaker: 'gavin', text: "B******* mate — strictly a bar-leaner, I'll drink and watch!" },
      { speaker: 'kandy', text: 'Same as The Basement days — pint glued to your hand!' },
    ],
  },
  {
    id: 'kg_gran_turismo_vs_pool',
    title: 'Gran Turismo vs Pub Pool Scoreboard',
    participants: ['kandy', 'gavin'],
    tags: ['gran_turismo', 'pub_pool'],
    rooms: ['living_room'],
    activities: ['watching_tv', 'hanging_out'],
    beats: [
      { speaker: 'gavin', text: 'Get Gran Turismo on — time for another f***ing thrashing! 🏎️' },
      { speaker: 'kandy', text: 'Big talk dude, remember who owns the pub pool table!' },
      { speaker: 'gavin', text: 'Sh** luck on the baize! Nobody touches me on track!' },
      { speaker: 'kandy', text: 'Haha, grab the controller then Gav — rematch!' },
    ],
  },
  {
    id: 'kg_bmw_e93',
    title: 'BMW 335i Convertible Jealousy',
    participants: ['kandy', 'gavin'],
    tags: ['bmw_335i'],
    rooms: ['living_room', 'front_door'],
    beats: [
      { speaker: 'gavin', text: 'Oi, you keeping my old BMW 335i spotless or what?!' },
      { speaker: 'kandy', text: 'Roof down, gleaming outside dude — ready for a spin?' },
      { speaker: 'gavin', text: 'F***ing jealous mate... still love riding shotgun in her!' },
      { speaker: 'kandy', text: 'Glad she stayed in the family, Gav!' },
    ],
  },
  {
    id: 'kg_formula_1_sky',
    title: 'Formula 1 on Sky (No Football!)',
    participants: ['kandy', 'gavin'],
    tags: ['formula_1'],
    rooms: ['living_room'],
    activities: ['watching_tv', 'hanging_out'],
    beats: [
      { speaker: 'gavin', text: 'Turn that football sh** off — F1 qualifying is live! 🏎️' },
      { speaker: 'kandy', text: 'Cheeky dude, using my Sky and hijacking the remote!' },
      { speaker: 'gavin', text: 'Only proper sport on telly, mate — pour us a pint!' },
      { speaker: 'kandy', text: 'Haha, alright Gav — lights out and away we go!' },
    ],
  },
  {
    id: 'kg_tester_to_coder',
    title: '90s Code Bugs & Tech Banter',
    participants: ['kandy', 'gavin'],
    tags: ['tech_coding'],
    rooms: ['living_room', 'kitchen'],
    beats: [
      { speaker: 'gavin', text: 'Remember breaking all your buggy code back in Chelmsford?!' },
      { speaker: 'kandy', text: 'Dude, you were a tester for five minutes before copying me!' },
      { speaker: 'gavin', text: 'Best f***ing coder you ever trained — what tech you building now?' },
      { speaker: 'kandy', text: 'Grab a brew Gav, wait till you see this PC setup!' },
    ],
  },
  {
    id: 'kg_chelmsford_haunts',
    title: 'Rendezvous, Harlequins & Smoky After-Parties',
    participants: ['kandy', 'gavin'],
    tags: ['chelmsford_nights'],
    times: ['evening', 'night'],
    beats: [
      { speaker: 'gavin', text: 'Remember lunchtime pints at The Rendezvous and Harlequins?! 🍺' },
      { speaker: 'kandy', text: 'Then back to mine with music blaring and smoky clouds, dude!' },
      { speaker: 'gavin', text: 'Bit of a bad influence back then, wasn’t I?! Haha!' },
      { speaker: 'kandy', text: 'Still the loudest bloke in Chelmsford, Gav!' },
    ],
  },
  {
    id: 'kg_old_man_shades',
    title: 'Old-Man Shirt & Cool Shades',
    participants: ['kandy', 'gavin'],
    tags: ['fashion_roast', 'shades'],
    rooms: ['living_room', 'kitchen', 'front_door'],
    beats: [
      { speaker: 'kandy', text: 'Dude, another short-sleeved grandad shirt and shades indoors?!' },
      { speaker: 'gavin', text: 'F*** off mate — dark shades make me look cool! 🕶️' },
      { speaker: 'kandy', text: 'Jeans and grandad shirt Gav, it is literally raining out!' },
      { speaker: 'gavin', text: 'Pure Chelmsford style, mate — jealous of the look!' },
    ],
  },
  {
    id: 'kg_rani_adores_gavin',
    title: 'Queen Rani Loves Gavin!',
    participants: ['kandy', 'gavin'],
    tags: ['pet_lover', 'royal_fussing'],
    nearbyPets: ['rani'],
    activities: ['pet_moment', 'hanging_out'],
    beats: [
      { speaker: 'gavin', text: 'Come here Queen Rani! Who is a f***ing gorgeous girl?! 👑' },
      { speaker: 'kandy', text: 'Unbelievable dude — she ignores everyone except you!' },
      { speaker: 'gavin', text: 'Gift of the gab works on royalty too, mate!' },
      { speaker: 'kandy', text: 'Don’t get too comfy Gav, I’m still head butler!' },
    ],
  },

  // ================= GAVIN + QUEEN RANI (Pet Lover Canon!) =================
  {
    id: 'gr_gavin_rani_cuddles',
    title: 'Royal Approval for Gav',
    participants: ['gavin', 'rani'],
    tags: ['pet_lover', 'royal_fussing'],
    beats: [
      { speaker: 'gavin', text: 'Alright Your Majesty! Ready for chin scratches, gorgeous? 🕶️' },
      { speaker: 'rani', text: 'Purrr... Gav actually knows how to fuss Royalty. 👑' },
      { speaker: 'gavin', text: 'Best bloody cat in Chelmsford, you are!' },
      { speaker: 'rani', text: 'Do not stop, loud sunglasses human. Purrr.' },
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
    title: 'Lads F1, Football & Kitchen Disco',
    participants: ['kandy', 'gavin', 'max'],
    tags: ['kitchen_disco', 'formula_1', 'football_rivalry'],
    beats: [
      { speaker: 'max', text: 'West Ham are smashing Man Utd tonight, Kandy! ⚒️' },
      { speaker: 'gavin', text: 'B******* to football — stick the f***ing F1 or Music TV on! 🕶️' },
      { speaker: 'kandy', text: 'Relax dude! Kitchen Disco lights on — Max, show Gav your Tokyo moves!' },
      { speaker: 'gavin', text: "Strictly bar-leaning mate — I'll guard the pints and watch! 🍺" },
    ],
  },
  {
    id: 'pair_suky_maggie_kandy',
    title: 'Tea, White Wine & 2-on-1 Natter',
    participants: ['kandy', 'suky', 'maggie'],
    tags: ['marriage_teasing', 'new_kitchen'],
    beats: [
      { speaker: 'suky', text: 'Maggie, Auntie in Birmingham wants him married at 61! 🪷' },
      { speaker: 'maggie', text: 'And he needs Italian quartz worktops like mine, love!' },
      { speaker: 'kandy', text: 'Two-on-one ambush on my own navy sofa!' },
      { speaker: 'suky', text: 'Top up my white wine and listen, little brother! 🥂' },
    ],
  },
  {
    id: 'pair_suky_maggie_xrp',
    title: 'XRP Millionaires Club (2-on-1)',
    participants: ['kandy', 'suky', 'maggie'],
    tags: ['xrp_millionaires', 'tea_natter'],
    beats: [
      { speaker: 'suky', text: 'Maggie, ask our crypto genius when XRP makes us rich! 🪷' },
      { speaker: 'maggie', text: 'Ooh yes Kandy — I can buy another boiling tap! 💐' },
      { speaker: 'kandy', text: 'Give XRP a minute, ladies — trust the process!' },
      { speaker: 'suky', text: 'Careful or I am heading straight for your 1970s comics!' },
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
