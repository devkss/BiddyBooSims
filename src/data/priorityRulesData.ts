import { CAST_REGISTRY, type CastMemberId } from '../config/castRegistry';

export type PriorityTierKey = 'tier-lock' | 'tier-scene' | 'tier-manual' | 'tier-routine' | 'tier-ambient';

const castSpeed = (id: CastMemberId): string => `${CAST_REGISTRY[id].maxSpeed.toFixed(2)} m/s`;

export interface PriorityTierSpec {
  tier: string;
  title: string;
  color: string;
  summary: string;
}

export interface CharacterRuleRow {
  name: string;
  tierKey: PriorityTierKey;
  tierLabel: string;
  frequency: string;
  duration: string;
  interruptedBy: string;
  blocksOrTriggers: string;
  simKnobs: string;
}

export interface CharacterRulesGroup {
  id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo' | 'ginger';
  emoji: string;
  name: string;
  accent: string;
  subtitle: string;
  rules: readonly CharacterRuleRow[];
}

export interface SharedObjectRule {
  icon: string;
  objectName: string;
  defIds: string;
  users: string;
  interactionEffect: string;
  conflictGuard: string;
}

export interface MasterMatrixRow {
  behavior: string;
  characters: string;
  tierKey: PriorityTierKey;
  tierLabel: string;
  freq: string;
  duration: string;
  interruptedBy: string;
  blocksOrEffects: string;
  sharedObject: string;
}

export const PRIORITY_LADDER: readonly PriorityTierSpec[] = [
  {
    tier: 'Tier 0',
    title: 'Physical & Edit Locks',
    color: '#ef4444',
    summary: 'Build/Move Mode, Mid-Staircase Climb, & Jumping/Freeform stunts. Never aborted mid-air or mid-stair.',
  },
  {
    tier: 'Tier 1',
    title: 'Uninterruptible Core',
    color: '#fb7185',
    summary: 'Kandy Toilet, Officer Billie & Kitchen Refugees (Ginger Raid), Rani Door Service, & Outdoor Cat Flap trips.',
  },
  {
    tier: 'Tier 2',
    title: 'Full-Cast Set Scenes',
    color: '#c084fc',
    summary: 'All 5 Hammer Set Scenes. Wait for Tier 1, cleanly tear down Tier 4–5, and apply 3.5s–11.6s grace after.',
  },
  {
    tier: 'Tier 3',
    title: 'Player Manual Queue',
    color: '#38bdf8',
    summary: 'FIFO per-character queue for every user click. Beats Autonomy and waits cleanly for Tier 1–2 locks.',
  },
  {
    tier: 'Tier 4',
    title: 'Household Routines',
    color: '#34d399',
    summary: 'Coffee, Smoke, Tidy, Teddy, TP Prank, Laser, Magic Mirror, Belly Rolls, Tug-of-War, Blanket, Toy/Bowl Guard & Zoomies.',
  },
  {
    tier: 'Tier 5',
    title: 'Ambient & Banter',
    color: '#94a3b8',
    summary: 'Autonomous roaming, furniture slots, and ambient chats (18–28s). Instantly yields to Tiers 1–4.',
  },
];

export const CHARACTER_RULES_DATA: readonly CharacterRulesGroup[] = [
  {
    id: 'kandy',
    emoji: '👓',
    name: 'Kandy',
    accent: '#f59e0b',
    subtitle: `Human • Base speed ${castSpeed('kandy')} • Never interrupted in Bathroom privacy`,
    rules: [
      {
        name: '🚽 50/50 Toilet Routine',
        tierKey: 'tier-lock',
        tierLabel: '🔒 Tier 1 Lock',
        frequency: 'Start 58s • Repeat 62–96s',
        duration: 'Poo: 2.0s sit + 1.65s wipe + 2.6s wash | Pee: 3.0s + 2.6s wash',
        interruptedBy: 'NONE (Build Mode only)',
        blocksOrTriggers: 'Queues Rani Door Service (pendingRaniDoorOut); cleans Raja TP mess first (2.2s); waits politely if Rani is on Sink.',
        simKnobs: 'Freq • Poo/Pee Ratio • Sit/Wipe/Pee Duration • Lock Toggle',
      },
      {
        name: '👑 Answering Rani’s Door Call',
        tierKey: 'tier-lock',
        tierLabel: '🔒 Tier 1 Lock',
        frequency: 'Triggered when Rani waits at door',
        duration: 'Walk + 0.85s open + 0.75s close',
        interruptedBy: 'Toilet Lock (waits until Kandy finishes)',
        blocksOrTriggers: 'Only dispatches AFTER Rani physically arrives at the door. Preempts Kandy’s Coffee, Smoke, Tidy, & Laser.',
        simKnobs: 'Sprint Speed • Reminder Interval (7–9s)',
      },
      {
        name: '☕ Full Coffee Routine',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 46s • Repeat 50–82s',
        duration: '1.25s kettle + 2.2s tap + 1.25s brew + 12.0s sip',
        interruptedBy: 'Tier 1 (Rani Door, Ginger Raid), Set Scenes, Manual Click',
        blocksOrTriggers: 'Hides static counter kettle while carried; restores kettle cleanly on cancel.',
        simKnobs: 'Freq • Sip Duration (12s) • Kitchen vs Sofa Chance',
      },
      {
        name: '🚬 Relaxed Smoke Break',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 38s • Repeat 55–80s',
        duration: '18.0s seated smoking + smoke rings',
        interruptedBy: 'Tier 1 (Rani Door, Ginger Raid), Set Scenes, Manual Click',
        blocksOrTriggers: 'Requires intact cigarettes on Coffee Table (waits for Tidy if knocked off).',
        simKnobs: 'Freq • Smoke Duration (18s)',
      },
      {
        name: '🕹️ 2-Player Retro Arcade Machine',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 64s • Repeat 64–78s (daytime) + Click / Pill Menu',
        duration: '14.0s joystick play + 2.8s high-score cheer or game-over moan',
        interruptedBy: 'Tier 1 (Rani Door, Ginger Raid, Toilet), Set Scenes, Manual Click',
        blocksOrTriggers: 'Supports 1P solo or 2P side-by-side human play at East Wall cabinet; releases both leases cleanly on cancel.',
        simKnobs: 'Routine Enable • Cooldown (64s) • Session Length (14s)',
      },
      {
        name: '📚 White & Oak Bookshelf (Resumable Reading)',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 72s • Repeat 72–88s (daytime) + Click / Pill Menu',
        duration: '22.0s seated reading with periodic 3.8s page flips + return to shelf',
        interruptedBy: 'Organic interruptions (Rani Door, Toilet, Set Scenes) PAUSE & park book on Coffee Table, then auto-resume! Manual click clears.',
        blocksOrTriggers: 'Choose Comic Book, IT Manual, or Sport Book; displays live open book in hands or parked on Coffee Table.',
        simKnobs: 'Routine Enable • Cooldown (72s) • Reading Length (22s)',
      },
      {
        name: '🍳 50/50 Cereal or Cooked Breakfast',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: '8:00–11:00 AM UK auto (repeat 210s) + Pill / Kitchen Click anytime',
        duration: '6.5s hob sizzle (cooked) • 12.0s sofa eating + dirty dishes to Sink',
        interruptedBy: 'Rani Door parks items on nearest Counter/Table & auto-resumes; Ginger Raid parks on Counter & hides, then resumes! Manual click clears.',
        blocksOrTriggers: 'Cereal uses Fridge, Counter, Wall Cupboard & dual-hand Milk+Bowl; Cooked uses Floor Pan, Hob, Wall Plate, Sink & Coffee Table.',
        simKnobs: 'Routine Enable • Cooldown (210s) • Cook (6.5s) • Eat (12s)',
      },
      {
        name: '🫧 Kitchen Sink Dirty-Dish Wash-Up',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Automatic whenever Kandy enters Kitchen & dirty dishes are in Sink (+ Pill / Sink Click)',
        duration: '7.5s soapy tap scrubbing + put-away to wall & floor cupboards',
        interruptedBy: 'Tier 1–3 (turns tap OFF immediately & keeps unwashed dishes safely in Sink)',
        blocksOrTriggers: 'Clears persistent dirty Cereal Bowl, Frying Pan & Breakfast Plate stack from stainless Kitchen Sink.',
        simKnobs: 'Routine Enable • Cooldown (18s) • Wash Length (7.5s)',
      },
      {
        name: '💕 Per-Pet Belly Rubs & 🧹 Tidy / Spray / Laser',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Tidy 12s • Laser 64–92s • Belly on pet roll',
        duration: 'Belly rub 4.2s • Spray 1.9s • Laser ~14s',
        interruptedBy: 'Tier 1, Set Scenes, Manual Click',
        blocksOrTriggers: 'Entering Living Room interrupts Milo’s Teddy hump with water spray; entering Bathroom auto-cleans Raja’s TP mess first!',
        simKnobs: 'Belly Bonus • Laser Freq • Spray Reaction Toggle',
      },
    ],
  },
  {
    id: 'rani',
    emoji: '👑',
    name: 'Queen Rani',
    accent: '#ec4899',
    subtitle: `Tortie Cat • Base speed ${castSpeed('rani')} • Refuses Cat Flap & Rain/Snow`,
    rules: [
      {
        name: '👑 Royal Front/Back Door Service',
        tierKey: 'tier-lock',
        tierLabel: '🔒 Tier 1 Lock',
        frequency: 'Start 26s • Repeat 42–48s',
        duration: 'Outdoors ~12–20s (turns back in Rain/Snow after 2.0s)',
        interruptedBy: 'Set Scene only when indoors; NEVER uses Cat Flap',
        blocksOrTriggers: 'Summons Kandy ONLY once Rani reaches the door; waits outside until Kandy physically opens door.',
        simKnobs: 'Freq • Rain/Snow Turn-Back Toggle • Outdoor Stay Length',
      },
      {
        name: '🪞 Enchanted Magic Bathroom Mirror',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 62s • Repeat 78–106s',
        duration: '~15.4s full Lacey reveal + pee + jump down',
        interruptedBy: 'Set Scenes, Manual Click (never starts while Kandy is at sink)',
        blocksOrTriggers: 'Occupies Bathroom Sink — Kandy politely waits after flushing toilet until Rani jumps down!',
        simKnobs: 'Freq • Stage Timings • Witness Giggle Toggle',
      },
      {
        name: '🐾 Belly-Up Rolls, Mocking & 🌈 Tug Drag',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Shared Belly 44–72s • Accepts Tug 44%',
        duration: 'Belly 6.2s wait / 4.2s rub • Drag Milo 3.4s + 1.4s laugh',
        interruptedBy: 'Tier 1 (Ginger Raid), Set Scenes, Manual Click',
        blocksOrTriggers: 'Mocks nearby rolling pets within 4.8m and NEVER obliges. Never bats Marvel Baker’s Rack.',
        simKnobs: 'Tug Accept % • Drag Duration • Mock Toggle',
      },
    ],
  },
  {
    id: 'raja',
    emoji: '👼',
    name: 'Raja',
    accent: '#eab308',
    subtitle: `Angel Tabby • Base speed ${castSpeed('raja')} • High energy & mischief`,
    rules: [
      {
        name: '🚪 Back Door Cat Flap Garden Trips',
        tierKey: 'tier-lock',
        tierLabel: '🔒 Tier 1 Lock',
        frequency: 'Shared Cat Flap Start 28s • Repeat 44–64s',
        duration: 'Bird/Squirrel chase ≥5.5s or yellow flower bloom',
        interruptedBy: 'Set Scene recalls cleanly; uninterruptible by manual clicks while outside',
        blocksOrTriggers: 'Shares garden bird & squirrel exclusive locks so two pets never chase the same critter.',
        simKnobs: 'Freq • Min Chase Time (5.5s)',
      },
      {
        name: '🧻 Bathroom TP Unravel Prank',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 66s • Repeat 72–100s',
        duration: '3.4s unravel + 2.1s pounce → leaves persistent mess',
        interruptedBy: 'Set Scenes, Manual Click (keeps existing mess on floor)',
        blocksOrTriggers: 'NEVER triggers while Kandy is in Bathroom. Mess waits until Kandy naturally enters Bathroom.',
        simKnobs: 'Freq • Unravel Duration • Mess Auto-Clean Rule',
      },
      {
        name: '🔴 Laser Frenzy, 💨 Tag Zoomies, 🐾 BAP! & 🌈 Tug',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Zoomies 16–26s • Laser 64–92s • Accepts Tug 72%',
        duration: 'Zoomies ~14s • Tug 3×(2.0s + 1.15s) • Belly oblige 4.2s',
        interruptedBy: 'Ginger Intruder (cancels Zoomies if in Kitchen!), Set Scenes, Manual Click',
        blocksOrTriggers: 'Knocking Coffee Table cigarettes blocks Kandy Smoke Break until Kandy tidies them.',
        simKnobs: 'Zoomies Freq/Speed • Tug Accept % • Knock-Off Chance',
      },
    ],
  },
  {
    id: 'billie',
    emoji: '👼',
    name: 'Billie',
    accent: '#64748b',
    subtitle: `Angel Guard Tomcat • Base speed ${castSpeed('billie')} • Security Chief`,
    rules: [
      {
        name: '🚨 Officer Billie vs. Ginger Intruder',
        tierKey: 'tier-lock',
        tierLabel: '🔒 Tier 1 Lock',
        frequency: 'Start 32s • Repeat 58–80s (daytime)',
        duration: 'Smells → intercepts → 1.75s tell-off → escorts out flap',
        interruptedBy: 'NONE while active (full-cast Set Scenes only via clean teardown)',
        blocksOrTriggers: 'Evacuates Kandy, Rani, Raja & Milo from Kitchen behind sofa/front door; cancels Zoomies; pauses Bowl Guard.',
        simKnobs: 'Raid Freq • Siren Audio • Kitchen Evacuation Toggle',
      },
      {
        name: '🛡️ Regular Security Walk (Rooms & Garden)',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 68s • Repeat 62–86s (daytime) + Right-click pill',
        duration: '4 indoor rooms + West Lawn & Front Verge perimeter loop',
        interruptedBy: 'Ginger Intruder (immediate emergency takeover), Set Scenes, Manual Click',
        blocksOrTriggers: 'Calls out knocked tabletop props & Raja’s shredded bathroom loo roll; skips outdoor leg cleanly in rain or at night.',
        simKnobs: 'Routine Enable • Security Walk Cooldown (68s)',
      },
      {
        name: '🥣 Kitchen Bowl Guardian',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Reactive (8s cooldown after intercept)',
        duration: '1.45s glare + 2.0s hold at bowls',
        interruptedBy: 'Ginger Intruder, Set Scenes, Manual Click',
        blocksOrTriggers: 'Triggers whenever Milo eats from cat bowls (pet_bowls); redirects Milo to his own turquoise bowl.',
        simKnobs: 'Cooldown (8s) • Guard Active Toggle',
      },
      {
        name: '🚪 Cat Flap, 🐾 Baker’s Rack BAP!, Belly & 🌈 Tug',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Cat Flap 44–64s • Accepts Tug 58%',
        duration: 'Tug 3×(2.0s + 1.15s) • Belly nuzzle 4.2s',
        interruptedBy: 'Ginger Intruder, Set Scenes, Manual Click',
        blocksOrTriggers: 'Knocks Baker’s Rack VR/gamepads (never PC/Printer); gives big-brother nuzzles to belly-up pets.',
        simKnobs: 'Tug Accept % • Baker’s Rack Knock Toggle',
      },
    ],
  },
  {
    id: 'milo',
    emoji: '🎀',
    name: 'Milo',
    accent: '#14b8a6',
    subtitle: `Blue-Merle Pup • Base speed ${castSpeed('milo')} • 95% Cat Height • Toy Protector`,
    rules: [
      {
        name: '🌈 Rainbow Braided Tug-of-War',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 48s • Repeat 48–90s (daytime)',
        duration: '1.45s ask/cat • 3×(2.0s+1.15s) or Rani 3.4s drag or 4.2s sulk',
        interruptedBy: 'Tier 1 (Ginger Raid), Set Scenes, Manual Click (always restores rope!)',
        blocksOrTriggers: 'Mutually exclusive with Teddy, Blanket, Toy Guard & Belly Roll. Asks Raja/Billie/Rani strictly nearest-first.',
        simKnobs: 'Freq • Round Length • Win Odds • Cat Accept Rates',
      },
      {
        name: '🧸 2× Brown Teddy Living Room Routine',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Start 54s • Repeat 58–90s (daytime)',
        duration: '5.0s hump + 1.55s prance (or 1.9s Kandy spray interrupt)',
        interruptedBy: 'Kandy entering Living Room (water spray!), Set Scenes, Manual Click',
        blocksOrTriggers: 'STRICT RULE: NEVER starts while Kandy is in Living Room. Nearby cats act disgusted.',
        simKnobs: 'Freq • Hump Duration (5s) • Kandy Catch Toggle',
      },
      {
        name: '🛏️ Night/Morning Blanket & 🛡️ Protective Toy Guard',
        tierKey: 'tier-routine',
        tierLabel: '🎭 Tier 4',
        frequency: 'Blanket on Night/Morning • Guard Start 34s / Repeat 48–68s',
        duration: 'Bark 1.25s + startled drop 0.45s + return home',
        interruptedBy: 'Set Scenes & Build Mode (always restores item near home tile!)',
        blocksOrTriggers: 'Protects Blanket, Lime Ball, 2× Teddy, & Rainbow Tug Rope from Kandy/cats.',
        simKnobs: 'Guard Freq • Night Blanket Auto Toggle',
      },
    ],
  },
  {
    id: 'ginger',
    emoji: '🐱',
    name: 'Ginger Intruder',
    accent: '#f97316',
    subtitle: 'Visiting Tabby • Lazy-loaded GLB • Enters via Kitchen Cat Flap',
    rules: [
      {
        name: '🚨 Kitchen Cat-Flap Bowl Raid',
        tierKey: 'tier-lock',
        tierLabel: '🔒 Tier 1 Event',
        frequency: 'Start 32s • Repeat 58–80s (daytime)',
        duration: 'Waits if Billie exiting → enters flap → raids bowls → escorted out',
        interruptedBy: 'Full-Cast Set Scenes & Build Mode only',
        blocksOrTriggers: 'Triggers Tier 1 Kitchen evacuation for Kandy, Rani, Raja & Milo + Officer Billie Police Halo!',
        simKnobs: 'Raid Freq • Enable/Disable Intruder Toggle',
      },
      {
        name: '🛡️ Commander Billie Set Scene Cameo',
        tierKey: 'tier-scene',
        tierLabel: '⚡ Tier 2 Scene',
        frequency: 'When Billie Set Scene triggers',
        duration: 'Full captured-spin & perimeter ejection choreography',
        interruptedBy: 'Build Mode only',
        blocksOrTriggers: 'Lazily loads ginger_meshy.glb if not already cached.',
        simKnobs: 'Set Scene Auto Freq (115–160s)',
      },
    ],
  },
];

export const SHARED_OBJECT_RULES: readonly SharedObjectRule[] = [
  {
    icon: '🚽',
    objectName: 'Upstairs Toilet & Wall Loo Roll',
    defIds: 'toilet',
    users: 'Kandy (Toilet Routine) ↔ Raja (TP Unravel Prank)',
    interactionEffect:
      'Raja unspools a persistent 3D tissue snowstorm around the loo. Kandy does NOT rush up for it — instead, the next time Kandy enters the Bathroom (randomly or for his toilet routine), he cleans Raja’s mess FIRST (2.2s) before continuing!',
    conflictGuard: 'Raja never starts TP Prank if Kandy is in the Bathroom or mid-toilet.',
  },
  {
    icon: '🪞',
    objectName: 'Upstairs Bathroom Sink & Magic Mirror',
    defIds: 'bathroom_sink',
    users: 'Queen Rani (Magic Mirror) ↔ Kandy (Post-Toilet Hand Wash)',
    interactionEffect:
      'Both routines share the exact Bathroom Sink space. If Queen Rani is perched on the sink consulting the Magic Mirror when Kandy finishes flushing the toilet, Kandy waits patiently beside the loo until she jumps down!',
    conflictGuard: 'Zero overlapping animations at the sink; Rani won’t start Magic Mirror while Kandy is washing hands.',
  },
  {
    icon: '🪵',
    objectName: 'Living Room Coffee Table & Tabletop Props',
    defIds: 'rustic_iron_coffee_table',
    users: 'Kandy (Smoke Break & Tidy) ↔ Raja/Billie (BAP!) ↔ Red Laser Spot #3',
    interactionEffect:
      'Kandy’s Smoke Break requires the cigarette pack intact on the table. If Raja or Billie bats cigarettes/ashtray/mug onto the floor, Kandy Tidy-Up (12s cooldown) restores them first. Red Laser Frenzy also bounces onto the tabletop!',
    conflictGuard: 'Set Scenes temporarily restore knocked props cleanly on completion.',
  },
  {
    icon: '🔨',
    objectName: 'Mjölnir Filing Cabinet',
    defIds: 'mjolnir_filing_cabinet',
    users: 'All 5 Household Cast (5 Hammer Set Scenes) ↔ Cat Sniff',
    interactionEffect:
      'Clicking or auto-triggering launches a Tier 2 Full-Cast Set Scene: hides display hammer during Thor scene, cleanly cancels Tier 4 routines (restoring carried items!), and applies staggered 3.5s–11.6s grace cooldowns afterward.',
    conflictGuard: 'Waits for Kandy Toilet & mid-staircase climbs before starting (queues via Manual Action Queue!).',
  },
  {
    icon: '🚪',
    objectName: 'Front Door, Back Door & Cat Flap',
    defIds: 'exterior_doors',
    users: 'Queen Rani (Door Service) ↔ Kandy ↔ Raja/Billie/Milo (Cat Flap) ↔ Ginger',
    interactionEffect:
      'Rani exclusively demands Kandy open Front/Back doors (turns back in Rain/Snow). Kandy only runs once Rani reaches the door. Raja, Billie & Milo share the swinging Back Door Cat Flap; Ginger waits briefly if Billie is mid-exit.',
    conflictGuard: 'Garden Bird & Squirrel have exclusive single-owner locks so two outdoor pets never chase the same critter.',
  },
  {
    icon: '🥣',
    objectName: 'Kitchen Cat Bowls & Milo Corner',
    defIds: 'pet_bowls / milo_corner',
    users: 'Rani/Raja/Billie (Eating) ↔ Milo (Sneak) ↔ Billie (Bowl Guard) ↔ Ginger (Raid)',
    interactionEffect:
      'Milo sneaking from cat bowls triggers Billie Bowl Guardian to march over and send him back to his turquoise bowl. Ginger raiding the bowls escalates to Tier 1 Kitchen Panic Evacuation & Officer Billie Police Halo!',
    conflictGuard: 'Slot occupancy prevents two pets eating from the exact same bowl slot simultaneously.',
  },
  {
    icon: '📺',
    objectName: 'Under-TV Milo Toy Alcove (4 Protected Items)',
    defIds: 'milo_teddy / milo_blanket / milo_ball / milo_tug_rope',
    users: 'Milo (Teddy, Blanket, Tug-of-War, Toy Guard) ↔ Kandy & Cats (Pinch / Tug)',
    interactionEffect:
      'All 4 toys register home tiles in syncHomePositions. Any thief lifting one triggers Milo Toy Guard. Tug-of-War, 2× Teddy, Night Blanket, and Toy Guard are strictly mutually exclusive on Milo and ALWAYS restore items on cancel.',
    conflictGuard: '2× Teddy NEVER triggers while Kandy is in Living Room; if Kandy enters mid-hump he sprays Milo!',
  },
  {
    icon: '☕',
    objectName: 'Kitchen Right Return Counter & Kettle',
    defIds: 'kitchen_right_return',
    users: 'Kandy (Coffee Routine) ↔ Raja/Billie (Counter Jump & BAP!)',
    interactionEffect:
      'Static counter kettle mesh hides while Kandy carries it to the Kitchen Sink and reappears cleanly when returned (or on any interruption/Build Mode entry).',
    conflictGuard: 'Transient carry visibility never overwrites saved Build Mode localStorage layout.',
  },
  {
    icon: '🦸',
    objectName: 'Marvel Baker’s Rack (Tech & VR Shelves)',
    defIds: 'marvel_bakers_rack',
    users: 'Raja & Billie (BAP! VR/Gamepads) ↔ Kandy (Tidy-Up)',
    interactionEffect:
      'Bottom shelf PC Tower & Home Printer are permanently anchored (un-knockable). Top two shelves (VR Headset, 2 VR Controllers, 2 Gamepads) can be batted off ONLY by Raja or Billie, triggering Kandy Tidy-Up.',
    conflictGuard: 'Queen Rani’s interaction slots strictly filter out cat_bat_bakers_rack.',
  },
];

export const MASTER_MATRIX_ROWS: readonly MasterMatrixRow[] = [
  {
    behavior: '🚽 Kandy 50/50 Toilet',
    characters: 'Kandy (+Rani/Raja)',
    tierKey: 'tier-lock',
    tierLabel: '🔒 Tier 1',
    freq: '58s / 62–96s',
    duration: 'Poo ~8s • Pee ~7s',
    interruptedBy: 'None (Build Mode only)',
    blocksOrEffects: 'Queues Rani Door; cleans TP first; waits if Rani on sink',
    sharedObject: 'Toilet & Bath Sink',
  },
  {
    behavior: '🚨 Ginger Intruder Raid',
    characters: 'Billie, Ginger + Kitchen',
    tierKey: 'tier-lock',
    tierLabel: '🔒 Tier 1',
    freq: '32s / 58–80s',
    duration: '~15–22s total',
    interruptedBy: 'Full Set Scene / Build',
    blocksOrEffects: 'Evacuates Kitchen; cancels Zoomies; locks Billie',
    sharedObject: 'Cat Flap & Cat Bowls',
  },
  {
    behavior: '👑 Rani Royal Door Service',
    characters: 'Rani, Kandy',
    tierKey: 'tier-lock',
    tierLabel: '🔒 Tier 1',
    freq: '26s / 42–48s',
    duration: 'Out ~12–20s (2s rain)',
    interruptedBy: 'Waits for Kandy Toilet',
    blocksOrEffects: 'Kandy runs only once Rani arrives; preempts Kandy Tier 4',
    sharedObject: 'Front / Back Door',
  },
  {
    behavior: '🚪 Cat Flap Garden Trips',
    characters: 'Raja, Billie, Milo',
    tierKey: 'tier-lock',
    tierLabel: '🔒 Tier 1',
    freq: '28s / 44–64s',
    duration: 'Chase ≥5.5s / ~14s',
    interruptedBy: 'Set Scene recall / Build',
    blocksOrEffects: 'Exclusive bird & squirrel locks; never Rani',
    sharedObject: 'Back Door Cat Flap',
  },
  {
    behavior: '⚡ 5 Hammer Set Scenes',
    characters: 'All 5 Cast (+Ginger)',
    tierKey: 'tier-scene',
    tierLabel: '⚡ Tier 2',
    freq: '95s / 115–160s',
    duration: '~20–28s showtime',
    interruptedBy: 'Waits for Tier 1 & Stairs',
    blocksOrEffects: 'Tears down Tier 4–5; restores items; 3.5–11.6s grace',
    sharedObject: 'Mjölnir Cabinet',
  },
  {
    behavior: '⏳ Manual Action Queue',
    characters: 'Any Selected Cast',
    tierKey: 'tier-manual',
    tierLabel: '⏳ Tier 3',
    freq: 'On User Click',
    duration: 'FIFO until clear',
    interruptedBy: 'Build Mode clears queue',
    blocksOrEffects: 'Beats Autonomy; waits smoothly for Tier 1–2 locks',
    sharedObject: 'Any Clicked Target',
  },
  {
    behavior: '☕ Kandy Full Coffee',
    characters: 'Kandy',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '46s / 50–82s',
    duration: '~10s brew + 12.0s sip',
    interruptedBy: 'Tier 1–3',
    blocksOrEffects: 'Hides counter kettle while held; restores on cancel',
    sharedObject: 'Kitchen Counter / Sofa',
  },
  {
    behavior: '🚬 Kandy Smoke Break',
    characters: 'Kandy',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '38s / 55–80s',
    duration: '18.0s seated smoke',
    interruptedBy: 'Tier 1–3',
    blocksOrEffects: 'Requires intact cigarettes on Coffee Table',
    sharedObject: 'Coffee Table',
  },
  {
    behavior: '🕹️ 2P Arcade Machine',
    characters: 'Kandy / Humans',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '64s / 64–78s',
    duration: '14.0s play + 2.8s react',
    interruptedBy: 'Tier 1–3',
    blocksOrEffects: '1P solo or 2P side-by-side; high-score cheer or game-over moan',
    sharedObject: 'East Wall Arcade Cabinet',
  },
  {
    behavior: '📚 Resumable Book Reading',
    characters: 'Kandy / Humans',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '72s / 72–88s',
    duration: '22.0s read + page flips',
    interruptedBy: 'Organic interrupts park on table & auto-resume; Manual clears',
    blocksOrEffects: 'Comics / IT Manuals / Sport Books; live parked book on Coffee Table',
    sharedObject: 'White/Oak Bookshelf & Coffee Table',
  },
  {
    behavior: '🍳 Kandy 50/50 Breakfast',
    characters: 'Kandy',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '8–11 AM UK / 210s + Menu',
    duration: '6.5s cook • 12.0s eat',
    interruptedBy: 'Rani Door / Ginger pause & park on Counter/Table, then auto-resume',
    blocksOrEffects: '50/50 Cereal or Cooked; leaves used bowl, frying pan & plate in Kitchen Sink',
    sharedObject: 'Fridge, Hob, Counter, Sofa & Sink',
  },
  {
    behavior: '🫧 Kitchen Sink Wash-Up',
    characters: 'Kandy',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: 'On Kitchen entry w/ dirty sink',
    duration: '7.5s wash + put-away',
    interruptedBy: 'Tier 1–3 (tap OFF; preserves unwashed dishes)',
    blocksOrEffects: 'Soapy tap scrub + returns clean dishes to wall & floor cupboards',
    sharedObject: 'Kitchen Sink & Cupboards',
  },
  {
    behavior: '🧹 Kandy Tabletop Tidy',
    characters: 'Kandy',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '10s / 12s reactive',
    duration: '~2–4s per prop',
    interruptedBy: 'Tier 1–3',
    blocksOrEffects: 'Restores knocked mugs, cigarettes, VR & gamepads',
    sharedObject: 'Tables & Baker’s Rack',
  },
  {
    behavior: '🐾 Belly-Up Rolls & Rubs',
    characters: 'All 4 Pets + Kandy',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '34s / 44–72s',
    duration: '6.2s wait + 4.2s rub',
    interruptedBy: 'Tier 1–3',
    blocksOrEffects: 'Rani mocks & NEVER obliges; Kandy gives 4 unique styles',
    sharedObject: 'Open Floor Tile',
  },
  {
    behavior: '🌈 Milo Rainbow Tug-of-War',
    characters: 'Milo + Nearest Cat',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '48s / 48–90s',
    duration: '3×3.15s / 3.4s drag / 4.2s sulk',
    interruptedBy: 'Tier 1–3 (restores rope)',
    blocksOrEffects: 'Asks nearest-first; exclusive with Milo Teddy/Blanket/Guard',
    sharedObject: 'Rainbow Rope (Under TV)',
  },
  {
    behavior: '🧸 Milo 2× Teddy Routine',
    characters: 'Milo (+Kandy, Cats)',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '54s / 58–90s',
    duration: '5.0s hump (or 1.9s spray)',
    interruptedBy: 'Kandy enters Living Room!',
    blocksOrEffects: 'NEVER starts if Kandy in Living Room; cats disgusted',
    sharedObject: '2× Teddy (Under TV)',
  },
  {
    behavior: '🧻 Raja Bathroom TP Prank',
    characters: 'Raja (+Kandy later)',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '66s / 72–100s',
    duration: '3.4s rip + 2.1s pounce',
    interruptedBy: 'Tier 1–3 (keeps mess)',
    blocksOrEffects: 'Never if Kandy in Bath; Kandy cleans first on next visit',
    sharedObject: 'Toilet Loo Roll',
  },
  {
    behavior: '🔴 Red Laser Frenzy',
    characters: 'Kandy, Raja (+Rani/Milo)',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '56s / 64–92s',
    duration: '~14s (5 spots + swipe)',
    interruptedBy: 'Tier 1–3',
    blocksOrEffects: 'Rani sneaks 1 paw swipe; manual click preempts casual idles',
    sharedObject: 'Coffee Table & Floor',
  },
  {
    behavior: '🪞 Rani Magic Mirror',
    characters: 'Rani (+Bath Witnesses)',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '62s / 78–106s',
    duration: '~15.4s Lacey reveal + pee',
    interruptedBy: 'Tier 2–3',
    blocksOrEffects: 'Blocks Kandy hand-wash at Bathroom Sink until finished',
    sharedObject: 'Bathroom Sink & Mirror',
  },
  {
    behavior: '🛏️ Milo Night Blanket',
    characters: 'Milo',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: 'Night / Morning shift',
    duration: 'Carry up / down stairs',
    interruptedBy: 'Set Scene / Build Mode',
    blocksOrEffects: 'Exclusive with Milo Tug/Teddy/Guard; restores home on cancel',
    sharedObject: 'Plaid Blanket & Bed 1',
  },
  {
    behavior: '🛡️ Milo Toy Guard',
    characters: 'Milo + Any Thief',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '34s / 48–68s',
    duration: '1.25s bark + return',
    interruptedBy: 'Tier 1–3 (restores toy)',
    blocksOrEffects: 'Protects Blanket, Lime Ball, 2× Teddy & Rainbow Tug Rope',
    sharedObject: 'Under-TV Toy Alcove',
  },
  {
    behavior: '🛡️ Billie Security Walk',
    characters: 'Billie',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: '68s / 62–86s',
    duration: 'Rooms + Garden loop',
    interruptedBy: 'Ginger Raid, Tier 1–3',
    blocksOrEffects: 'Remarks on knocked tabletop props & Bathroom TP mess; skips garden in rain/night',
    sharedObject: 'All Rooms & Garden Cat Flap',
  },
  {
    behavior: '🥣 Bowl Guard & 💨 Zoomies',
    characters: 'Billie / Raja / Milo',
    tierKey: 'tier-routine',
    tierLabel: '🎭 Tier 4',
    freq: 'Guard 8s • Zoom 10s/16–26s',
    duration: 'Guard 3.5s • Zoom ~14s',
    interruptedBy: 'Ginger Raid, Tier 1–3',
    blocksOrEffects: 'Redirects Milo to own bowl; Zoomies cancel on Kitchen Raid',
    sharedObject: 'Cat Bowls & Open Floor',
  },
];
