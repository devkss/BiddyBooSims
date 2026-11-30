import type { CharacterBio } from '../../dialogue/types';

/**
 * Starter Character Bios seeded directly from Docs/PROJECT_BIBLE.md.
 * When you supply richer personal bios, drop them right here (or in JSON files
 * imported by BioRegistry) — the generator weaves every new bioFact,
 * runningJoke, catchphrase, and boundary rule automatically!
 */
export const STARTER_BIOS: CharacterBio[] = [
  {
    id: 'kandy',
    displayName: 'Kandy',
    emoji: '👓',
    accentColor: '#d97706',
    species: 'human',
    role: 'Pet Dad & Devoted Butler to Queen Rani',
    voice: {
      tone: ['warm', 'wry', 'laid-back', 'retired-cheeky'],
      catchphrases: [
        'No alarm clock life!',
        'Twenty league titles, mate!',
        'Right away, Your Majesty!',
        'Kettle is always on!',
      ],
      openers: [
        'Fancy a brew?',
        'Quiet day in the house!',
        'Guess who is boss today?',
        'Living the retired dream!',
      ],
      reactions: [
        'Haha, fair play!',
        'Classic BiddyBoo house!',
        'I should have known!',
        'Never a dull moment here!',
      ],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 'k_retired',
        category: 'job_life',
        summary: 'Happily retired and loves joking about having no alarm clock.',
        shortHook: 'zero alarm clocks',
        contextHints: ['morning', 'afternoon'],
      },
      {
        id: 'k_manutd',
        category: 'fandom',
        summary: 'Loyal Man Utd football fan proud of their 20 league titles.',
        shortHook: "Man Utd's 20 titles",
        contextHints: ['watching_tv', 'living_room'],
      },
      {
        id: 'k_marvel',
        category: 'fandom',
        summary: 'Huge Marvel collector with a Trading Card Wall Display and Card Vault.',
        shortHook: 'Marvel Card Vault pulls',
        contextHints: ['living_room', 'watching_tv'],
      },
      {
        id: 'k_coffee',
        category: 'food_drink',
        summary: 'Loves fresh coffee, cooking, and putting the kettle on for guests.',
        shortHook: 'fresh kitchen coffee',
        contextHints: ['kitchen', 'tea_coffee', 'morning'],
      },
      {
        id: 'k_coding',
        category: 'hobby',
        summary: 'Codes and games on his living room PC desk and exercises in gym gear.',
        shortHook: 'coding at the PC desk',
        contextHints: ['living_room', 'afternoon'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['back to the office Monday'],
      canonRules: [
        'Queen Rani is openly his #1 favourite.',
        'Happily retired — never complains about commuting to work.',
      ],
    },
    relationships: {
      rani: {
        targetId: 'rani',
        dynamic: 'Devoted butler to his #1 favourite cat queen',
        sharedTopics: ['royal_door_service', 'uk_weather', 'nap_spots', 'treats'],
        runningJokes: ['refusing the cat flap', 'demanding front door service'],
      },
      max: {
        targetId: 'max',
        dynamic: 'Proud godfather & friendly football rival',
        sharedTopics: ['football_rivalry', 'japan_life', 'marvel_movies'],
        runningJokes: ['West Ham vs Man Utd', 'Avengers: Doomsday hype'],
      },
      suky: {
        targetId: 'suky',
        dynamic: 'Teasing younger brother to stylish older sister',
        sharedTopics: ['marriage_teasing', 'family_memories', 'tidying_up'],
        runningJokes: ['trying to arrange a marriage', 'guarding her sari from pets'],
      },
      lacy: {
        targetId: 'lacy',
        dynamic: 'Warm neighbourly banter & retirement teasing',
        sharedTopics: ['retired_vs_work', 'lego_flowers', 'rani_jealousy'],
        runningJokes: ['no work tomorrow', 'Rani storming out dramatically'],
      },
      gavin: {
        targetId: 'gavin',
        dynamic: '59yo best mates & Kitchen Disco legends',
        sharedTopics: ['kitchen_disco', 'music_tv', 'pints'],
        runningJokes: ['sunglasses indoors', 'two left feet'],
      },
      maggie: {
        targetId: 'maggie',
        dynamic: 'Dear friend, tea buddy & Milo co-parent',
        sharedTopics: ['new_kitchen', 'tea_natter', 'milo_spoiling'],
        runningJokes: ['Italian quartz worktops', 'boiling water tap'],
      },
      hope: {
        targetId: 'hope',
        dynamic: 'Cool godfather ("Kandy", never Uncle!) & Marvel/VR buddy',
        sharedTopics: ['marvel_cards', 'vr_coop', 'cat_cuddles'],
        runningJokes: ['ripping shiny Marvel packs', 'VR high scores'],
      },
    },
  },

  {
    id: 'rani',
    displayName: 'Queen Rani',
    emoji: '👑',
    accentColor: '#9d174d',
    species: 'cat',
    role: 'Queen of the House (Fluffy Tortie)',
    voice: {
      tone: ['regal', 'aloof', 'imperious', 'witty'],
      catchphrases: [
        'Open the door, butler! 👑',
        'Cat flaps are beneath me.',
        'My kingdom, my rules. 👑',
        'Has she gone?!',
      ],
      openers: [
        'Kandy, attend me! 👑',
        'I demand fresh treats.',
        'Is that rain outside?',
        'Admire my golden tiara.',
      ],
      reactions: [
        'Hmph. Acceptable.',
        'Only the best for Royalty.',
        'Absolutely not! 👑',
        'Purr-haps later.',
      ],
      maxWordsPerBeat: 9,
    },
    bioFacts: [
      {
        id: 'r_tiara',
        category: 'possession',
        summary: 'Wears a gleaming golden royal tiara and rules both floors.',
        shortHook: 'my royal golden tiara',
        contextHints: ['living_room', 'bedroom'],
      },
      {
        id: 'r_no_flap',
        category: 'quirk',
        summary: 'Refuses the kitchen cat flap and makes Kandy open the door.',
        shortHook: 'proper door service',
        contextHints: ['kitchen', 'front_door'],
      },
      {
        id: 'r_weather',
        category: 'pet_peeve',
        summary: 'Refuses to wet her creamy-blonde paw in British rain or snow.',
        shortHook: 'keeping my pale paw dry',
        contextHints: ['rain', 'snow', 'front_door'],
      },
      {
        id: 'r_conspiracy',
        category: 'hobby',
        summary: "Masterminds the Cats' Kitchen Conspiracy with Raja and Billie.",
        shortHook: 'the Kitchen Conspiracy',
        contextHints: ['kitchen', 'pet_moment'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['love the cat flap', 'I adore Lacy'],
      canonRules: [
        'Never uses the cat flap willingly.',
        'Always storms out jealously when Lacy visits, even in rain or snow.',
      ],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Regal Queen commanding her devoted human butler',
        sharedTopics: ['royal_door_service', 'uk_weather', 'treats', 'nap_spots'],
        runningJokes: ['wet paws in British rain', 'instant butler service'],
      },
      raja: {
        targetId: 'raja',
        dynamic: 'Dignified sister swatting playful joker brother',
        sharedTopics: ['kitchen_conspiracy', 'table_mischief'],
        runningJokes: ['BAP! Calm down Raja!'],
      },
      billie: {
        targetId: 'billie',
        dynamic: 'Quiet mutual respect with gruff guardian tomcat',
        sharedTopics: ['kitchen_conspiracy', 'cat_tv'],
        runningJokes: ['respectful mrow greetings'],
      },
      milo: {
        targetId: 'milo',
        dynamic: 'Terrifying queen vs tiny trembling Chihuahua',
        sharedTopics: ['sofa_exile'],
        runningJokes: ['one loud MEOW sends Milo under the sofa'],
      },
      lacy: {
        targetId: 'lacy',
        dynamic: 'Fierce royal jealousy — storms out immediately',
        sharedTopics: ['jealous_exit'],
        runningJokes: ['Has she gone?!'],
        petAffinity: 'jealous_leave',
      },
    },
  },

  {
    id: 'raja',
    displayName: 'Raja',
    emoji: '👼',
    accentColor: '#ca8a04',
    species: 'cat',
    role: 'Playful Joker Angel Cat',
    voice: {
      tone: ['cheeky', 'bouncy', 'mischievous'],
      catchphrases: ['BAP! Off the table! 👼', 'Ek-ek-ek! Birdie!', 'Zoomies time!!'],
      openers: ['Watch this mug slide!', 'Who wants zoomies?!', 'My halo is glowing!'],
      reactions: ['Oops, gravity did it!', 'Haha, worth it!', 'Blep! 👅'],
      maxWordsPerBeat: 9,
    },
    bioFacts: [
      {
        id: 'rj_bap',
        category: 'quirk',
        summary: 'Knocks mugs, remotes, and trophies off tables with a cheeky BAP!',
        shortHook: 'bapping the coffee mug',
        contextHints: ['living_room', 'kitchen'],
      },
      {
        id: 'rj_blep',
        category: 'quirk',
        summary: 'Sleeps with a tiny pink tongue blep and a floating golden halo.',
        shortHook: 'my sleepy pink blep',
        contextHints: ['bedroom', 'night'],
      },
    ],
    boundaries: {
      forbiddenPhrases: [],
      canonRules: ['Beloved angel cat with floating golden halo and playful spirit.'],
    },
    relationships: {
      rani: {
        targetId: 'rani',
        dynamic: 'Playful brother risking royal swats',
        sharedTopics: ['kitchen_conspiracy', 'zoomies'],
        runningJokes: ['dodging Rani swats'],
      },
      billie: {
        targetId: 'billie',
        dynamic: 'Mischief partner to stoic big brother',
        sharedTopics: ['kitchen_conspiracy', 'cat_flap'],
        runningJokes: ['Billie rolling his eyes'],
      },
      milo: {
        targetId: 'milo',
        dynamic: 'Best playmate for indoor chases',
        sharedTopics: ['play_chase', 'ball_games'],
        runningJokes: ['tag around the sofa'],
      },
    },
  },

  {
    id: 'billie',
    displayName: 'Billie',
    emoji: '👼',
    accentColor: '#334155',
    species: 'cat',
    role: 'Strong Silent Guardian Angel Cat',
    voice: {
      tone: ['stoic', 'gruff', 'warm-hearted', 'terse'],
      catchphrases: ['HMPH.', 'Mrow. ♥', 'Bowl is guarded.'],
      openers: ['HMPH. All quiet.', 'Mrow. Watching the bowls.', 'Good tune, this.'],
      reactions: ['HMPH. Fair enough.', 'Nod.', 'Mrow.'],
      maxWordsPerBeat: 7,
    },
    bioFacts: [
      {
        id: 'b_guardian',
        category: 'quirk',
        summary: 'Guards the cat food bowls whenever Milo tries sneaking a bite.',
        shortHook: 'guarding the cat bowls',
        contextHints: ['kitchen', 'pet_moment'],
      },
      {
        id: 'b_disco',
        category: 'hobby',
        summary: 'Surprisingly groovy dancer on his hind legs during Kitchen Disco.',
        shortHook: 'secret Kitchen Disco grooves',
        contextHints: ['kitchen_disco', 'kitchen'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['OMG yay bestie'],
      canonRules: ['Keeps speech brief, gruff, and stoic ("HMPH.").'],
    },
    relationships: {
      rani: {
        targetId: 'rani',
        dynamic: 'Quiet affectionate respect',
        sharedTopics: ['kitchen_conspiracy', 'quiet_naps'],
        runningJokes: ['gentle mrow hello'],
      },
      milo: {
        targetId: 'milo',
        dynamic: 'Stern bowl-patrol bouncer',
        sharedTopics: ['bowl_patrol'],
        runningJokes: ['one glare stops Milo'],
      },
    },
  },

  {
    id: 'milo',
    displayName: 'Milo',
    emoji: '🎀',
    accentColor: '#0d9488',
    species: 'dog',
    role: 'Yappy Bow-Tie Chihuahua',
    voice: {
      tone: ['excited', 'loyal', 'yappy', 'dramatic'],
      catchphrases: ['TA-DA! 🎀', 'MY BALL!!', "I'll protect you Kandy!! 🛡️"],
      openers: ['YIP YIP! Look at me!', 'Where is my lime ball?!', 'Is Mum Maggie coming?!'],
      reactions: ['YIP!! So exciting!', 'Uh-oh, hide under sofa!', 'TA-DA!! 🐾'],
      maxWordsPerBeat: 9,
    },
    bioFacts: [
      {
        id: 'm_ball',
        category: 'possession',
        summary: 'Fiercely guards his lime-yellow ball and loves fetch with Kandy.',
        shortHook: 'my lime-yellow ball',
        contextHints: ['living_room', 'pet_moment'],
      },
      {
        id: 'm_bodyguard',
        category: 'quirk',
        summary: 'Sprints to protect Kandy whenever the 3 cats conspire in the kitchen.',
        shortHook: 'bodyguard duty against cats',
        contextHints: ['kitchen', 'pet_moment'],
      },
    ],
    boundaries: {
      forbiddenPhrases: [],
      canonRules: ['Terrified of Rani; devoted to Mum Maggie, Kandy, and Max.'],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Loyal tiny bodyguard & fetch partner',
        sharedTopics: ['ball_games', 'bodyguard_duty', 'teddy_trouble'],
        runningJokes: ['water spray bottle warning'],
      },
      maggie: {
        targetId: 'maggie',
        dynamic: "Mum Maggie's spoiled baby boy",
        sharedTopics: ['cuddles', 'front_door_barks'],
        runningJokes: ['leaping straight into her arms'],
      },
      max: {
        targetId: 'max',
        dynamic: "Max's ecstatic shadow",
        sharedTopics: ['following_max'],
        runningJokes: ['glued to Max heels'],
      },
    },
  },

  {
    id: 'max',
    displayName: 'Max',
    emoji: '⚒️',
    accentColor: '#7c2d12',
    species: 'human',
    role: '24yo Godson (English Teacher in Japan)',
    age: 24,
    voice: {
      tone: ['upbeat', 'cheeky', 'energetic', 'polite'],
      catchphrases: ['Konnichiwa, Kandy!', 'Come on you Irons! ⚒️', 'Doomsday is gonna be huge!'],
      openers: ['Konnichiwa! Ready for kickoff?', 'Brought Tokyo vibes home!', 'Rematch on the telly?'],
      reactions: ['Haha, no chance!', 'Wait till West Ham score!', 'Class banter, Kandy!'],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 'mx_japan',
        category: 'job_life',
        summary: 'Teaches English in Japan and greets Kandy with a polite Japanese bow.',
        shortHook: 'teaching English in Japan',
        contextHints: ['front_door', 'hanging_out'],
      },
      {
        id: 'mx_westham',
        category: 'fandom',
        summary: 'Passionate West Ham fan who battles Kandy on football video games.',
        shortHook: 'West Ham vs Man Utd',
        contextHints: ['watching_tv', 'living_room'],
      },
      {
        id: 'mx_marvel',
        category: 'fandom',
        summary: 'Loves Marvel movies and is super hyped for Avengers: Doomsday.',
        shortHook: 'Avengers: Doomsday theories',
        contextHints: ['watching_tv', 'living_room'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['Go Man Utd'],
      canonRules: ['Always backs West Ham; all 3 cats like him and Milo shadows him.'],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Cheeky godson & FIFA/Marvel rival',
        sharedTopics: ['football_rivalry', 'marvel_movies', 'japan_life'],
        runningJokes: ['West Ham glory', 'Japanese bow greeting'],
      },
      maggie: {
        targetId: 'maggie',
        dynamic: 'Affectionate son teasing Mum about her kitchen',
        sharedTopics: ['new_kitchen', 'football_cheering'],
        runningJokes: ['Mum showing off the boiling tap'],
      },
      gavin: {
        targetId: 'gavin',
        dynamic: 'Lads match banter & Tokyo disco moves',
        sharedTopics: ['kitchen_disco', 'football_rivalry'],
        runningJokes: ['teaching Gavin Tokyo club moves'],
      },
    },
  },

  {
    id: 'suky',
    displayName: 'Suky',
    emoji: '🪷',
    accentColor: '#db2777',
    species: 'human',
    role: 'Older Sister (Turning 60!)',
    age: 60,
    voice: {
      tone: ['loving', 'dramatic', 'house-proud', 'teasing'],
      catchphrases: ['Still single, Kandy?!', 'EEK!! Watch my sari!! 😱', 'Pass the red wine!'],
      openers: ['Have you tidied in here?', 'Pour us a nice red!', 'Mum would laugh at this!'],
      reactions: ['Honestly, little brother!', 'Keep those paws back!', 'Bless Mum and Dad. ♥'],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 's_matchmaker',
        category: 'quirk',
        summary: 'Always lovingly tries to arrange a marriage for Kandy.',
        shortHook: 'finding Kandy a wife',
        contextHints: ['living_room', 'hanging_out'],
      },
      {
        id: 's_sari',
        category: 'pet_peeve',
        summary: 'Wears a gorgeous pink and gold sari and is NOT animal-friendly.',
        shortHook: 'keeping paws off my sari',
        contextHints: ['pet_moment', 'living_room'],
      },
      {
        id: 's_memories',
        category: 'memory',
        summary: 'Loves sipping red wine and reminiscing warmly about late Mum and Dad.',
        shortHook: 'red wine & Mum and Dad stories',
        contextHints: ['evening', 'living_room'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['come cuddle on my lap kitty', 'love dog hair on my sari'],
      canonRules: ['Strictly NOT animal-friendly — startles when pets get close to her sari.'],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Bossy loving big sister & persistent matchmaker',
        sharedTopics: ['marriage_teasing', 'family_memories', 'tidying_up'],
        runningJokes: ['Still single, Kandy?!', 'feather duster rescue'],
        petAffinity: 'not_animal_friendly',
      },
      maggie: {
        targetId: 'maggie',
        dynamic: 'Tea, wine & 2-on-1 playful teasing of Kandy',
        sharedTopics: ['marriage_teasing', 'new_kitchen', 'tea_natter'],
        runningJokes: ['teaming up on Kandy on the sofa'],
      },
    },
  },

  {
    id: 'lacy',
    displayName: 'Lacy',
    emoji: '🌷',
    accentColor: '#9f1239',
    species: 'human',
    role: "Pretty Neighbour & Hope's Mum",
    voice: {
      tone: ['playful', 'stylish', 'warm', 'cheeky'],
      catchphrases: ['Some of us have work tomorrow!', 'High five, Kandy!', 'Look at this LEGO bloom!'],
      openers: ['Alright retired legend?!', 'Where did Queen Rani bolt to?', 'Puzzle space ready?'],
      reactions: ['Must be nice, no alarm!', 'Raja and Billie love me!', 'Almost finished this petal!'],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 'l_lego',
        category: 'hobby',
        summary: 'Builds LEGO botanical flowers on the sofa and loves floor jigsaw puzzles.',
        shortHook: 'my LEGO botanical flower',
        contextHints: ['living_room', 'hanging_out'],
      },
      {
        id: 'l_work',
        category: 'job_life',
        summary: 'Playfully teases Kandy about his retired life while she works tomorrow.',
        shortHook: 'my early work alarm',
        contextHints: ['evening', 'morning', 'hanging_out'],
      },
    ],
    boundaries: {
      forbiddenPhrases: [],
      canonRules: ['Raja & Billie adore her; Rani always storms out jealously when Lacy arrives.'],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Warm neighbourly teasing & crafty hangouts',
        sharedTopics: ['retired_vs_work', 'lego_flowers', 'rani_jealousy'],
        runningJokes: ['lucky retired life', 'Rani dramatic exit'],
      },
      hope: {
        targetId: 'hope',
        dynamic: 'Proud mum enjoying puzzles and cards together',
        sharedTopics: ['puzzles_and_cards', 'cat_cuddles'],
        runningJokes: ['Raja and Billie cuddle pile'],
      },
    },
  },

  {
    id: 'gavin',
    displayName: 'Gavin',
    emoji: '🕶️',
    accentColor: '#4f46e5',
    species: 'human',
    role: '59yo Best Mate & Kitchen Disco DJ',
    age: 59,
    voice: {
      tone: ['laddish', 'chill', 'musical', 'cheeky'],
      catchphrases: [
        "Two left feet mate — I'll watch!",
        'Shades stay ON!',
        'Crank up Music TV!',
        'Cheers mate! 🍺',
      ],
      openers: ['Disco lights on yet, mate?', 'Cold pint ready?', 'Tune!! Listen to that bass!'],
      reactions: ['Proper classic that!', 'You dance, I sip!', 'Top night as always!'],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 'g_shades',
        category: 'possession',
        summary: 'Wears dark sunglasses that NEVER come off, day or night.',
        shortHook: 'my permanent dark shades',
        contextHints: ['kitchen_disco', 'night'],
      },
      {
        id: 'g_nodance',
        category: 'quirk',
        summary: 'Loves Music TV and Kitchen Disco but insists he cannot dance.',
        shortHook: 'two left feet & a frothy pint',
        contextHints: ['kitchen_disco', 'watching_tv'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['watch me dance', 'taking my sunglasses off'],
      canonRules: [
        'Dark sunglasses NEVER come off.',
        'Loves music but NEVER dances — drinks his pint and watches.',
      ],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Lifelong best mates & Kitchen Disco duo',
        sharedTopics: ['kitchen_disco', 'music_tv', 'pints'],
        runningJokes: ['crawling home tipsy', 'Billie out-dancing everyone'],
      },
      max: {
        targetId: 'max',
        dynamic: 'Cheeky pint-holding match heckler',
        sharedTopics: ['football_rivalry', 'kitchen_disco'],
        runningJokes: ['heckling West Ham over a pint'],
      },
    },
  },

  {
    id: 'maggie',
    displayName: 'Maggie',
    emoji: '💐',
    accentColor: '#2563eb',
    species: 'human',
    role: "68yo Dear Friend, Milo's & Max's Mum",
    age: 68,
    voice: {
      tone: ['bubbly', 'affectionate', 'proud', 'chatty'],
      catchphrases: [
        'Wait till you see my quartz worktops!',
        'Where is my baby boy Milo?!',
        'Pop the kettle on, love!',
        'Soft-close cupboards, Kandy!',
      ],
      openers: ['Kettle on, Kandy love?', 'Come to Mummy, Milo!', 'Did I mention the boiling tap?'],
      reactions: ['Oh, worth every penny!', 'Look at my little Milo!', 'Lovely cuppa this!'],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 'mg_kitchen',
        category: 'possession',
        summary: 'Brags excitedly about her expensive new Italian quartz kitchen and boiling tap.',
        shortHook: 'my Italian quartz worktops',
        contextHints: ['kitchen', 'tea_coffee', 'living_room'],
      },
      {
        id: 'mg_milo',
        category: 'quirk',
        summary: 'Milo leaps straight into her arms for her entire visit.',
        shortHook: 'my baby boy Milo',
        contextHints: ['front_door', 'pet_moment'],
      },
    ],
    boundaries: {
      forbiddenPhrases: [],
      canonRules: ['Proud of her new expensive kitchen; adores Milo and son Max.'],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Warm sofa tea natter & kitchen bragging',
        sharedTopics: ['new_kitchen', 'tea_natter', 'milo_spoiling'],
        runningJokes: ['black taps & soft-close cupboards', 'Milo barking when she leaves'],
      },
      suky: {
        targetId: 'suky',
        dynamic: 'Partner in crime teasing Kandy over tea and wine',
        sharedTopics: ['new_kitchen', 'marriage_teasing'],
        runningJokes: ['2-on-1 sofa ambush'],
      },
      max: {
        targetId: 'max',
        dynamic: 'Proud mum cheering Max on the sofa',
        sharedTopics: ['football_cheering', 'new_kitchen'],
        runningJokes: ['holding Milo during FIFA'],
      },
    },
  },

  {
    id: 'hope',
    displayName: 'Hope',
    emoji: '🦋',
    accentColor: '#7c3aed',
    species: 'human',
    role: "10yo Goddaughter (Lacy's Daughter)",
    age: 10,
    voice: {
      tone: ['enthusiastic', 'bouncy', 'bright', 'playful'],
      catchphrases: [
        'Kandy!! Can we rip Marvel packs?!',
        'VR Co-Op time, Kandy!! 🥽',
        'Raja! Billie! Cuddle pile! 🦋',
      ],
      openers: ['Kandy!! Guess what!!', 'Got any shiny Marvel cards?', 'Ready for VR Co-Op?!'],
      reactions: ['WHOA! Legendary pull!!', 'Best day ever, Kandy!', 'Yay!! Kitty cuddles!'],
      maxWordsPerBeat: 10,
    },
    bioFacts: [
      {
        id: 'h_cards',
        category: 'hobby',
        summary: 'Loves ripping Marvel Trading Card packs with Kandy.',
        shortHook: 'shiny Marvel card packs',
        contextHints: ['living_room', 'hanging_out'],
      },
      {
        id: 'h_vr',
        category: 'hobby',
        summary: 'Plays glowing cyan VR Co-Op adventures with Kandy.',
        shortHook: 'glowing cyan VR Co-Op',
        contextHints: ['living_room', 'watching_tv'],
      },
    ],
    boundaries: {
      forbiddenPhrases: ['Uncle Kandy', 'uncle kandy'],
      canonRules: ['CRITICAL: Always calls him "Kandy" — NEVER "Uncle Kandy"!'],
    },
    relationships: {
      kandy: {
        targetId: 'kandy',
        dynamic: 'Super excited goddaughter & Marvel/VR co-op teammate',
        sharedTopics: ['marvel_cards', 'vr_coop', 'cat_cuddles'],
        runningJokes: ['bouncing at the front door', 'pulling a rare holo'],
      },
      lacy: {
        targetId: 'lacy',
        dynamic: 'Bouncy daughter hanging out with Mum',
        sharedTopics: ['puzzles_and_cards', 'cat_cuddles'],
        runningJokes: ['smothered by Raja and Billie'],
      },
    },
  },
];
