import { APP_VERSION } from './config/version';
import {
  CHARACTER_RULES_DATA,
  MASTER_MATRIX_ROWS,
  PRIORITY_LADDER,
  SHARED_OBJECT_RULES,
} from './data/priorityRulesData';

type ActorFilterId = 'all' | 'kandy' | 'rani' | 'raja' | 'billie' | 'milo' | 'ginger';

interface CastCardData {
  id: Exclude<ActorFilterId, 'all'>;
  name: string;
  emoji: string;
  role: string;
  speciesHeight: string;
  accent: string;
  swatches: Array<{ hex: string; label: string }>;
  swatchCaption: string;
  summary: string;
  costume: string;
  glbLabel: string;
  stats: Array<{ label: string; value: number }>;
  highlights: string[];
  portraitSvg: string;
}

interface SceneCardData {
  id: string;
  icon: string;
  title: string;
  leadId: Exclude<ActorFilterId, 'all'>;
  leadLabel: string;
  accent: string;
  quote: string;
  costumeBadge: string;
  vfxBadge: string;
  steps: [string, string, string, string];
}

interface BehaviorCardData {
  id: string;
  icon: string;
  title: string;
  category: string;
  actors: Array<Exclude<ActorFilterId, 'all'>>;
  description: string;
  manualTrigger: string;
  specialRule: string;
}

interface VisitorPreviewData {
  emoji: string;
  name: string;
  role: string;
  summary: string;
}

const CAST_DATA: readonly CastCardData[] = [
  {
    id: 'kandy',
    name: 'Kandy',
    emoji: '👓',
    role: 'Pet Dad & Royal Butler',
    speciesHeight: 'Human • 1.80m GLB',
    accent: '#f59e0b',
    swatches: [
      { hex: '#e09b6c', label: 'Tan skin' },
      { hex: '#d5ba94', label: 'Beige hoodie' },
      { hex: '#4f7da6', label: 'Blue jeans' },
      { hex: '#1d1816', label: 'Glasses' },
    ],
    swatchCaption: 'Salt-and-pepper beard & glasses',
    summary:
      'Retired, chilled, and openly devoted to Queen Rani. Makes proper coffee, enjoys a smoke break, sweeps up pet pranks, and gives uniquely tailored belly rubs to all 4 pets.',
    costume: '⚡ God of Thunder (Thor) — Sculpted Asgardian armor, crimson cape & lightning Mjölnir',
    glbLabel: 'kandy_avaturn + kandy_thor',
    stats: [
      { label: 'Devotion to Rani', value: 100 },
      { label: 'Patience', value: 92 },
      { label: 'Marvel Fandom', value: 98 },
      { label: 'Belly-Rub Skill', value: 100 },
    ],
    highlights: ['50/50 Toilet', 'Full Coffee Brew', 'Smoke Rings', 'Per-Pet Rubs', 'TP Auto-Clean'],
    portraitSvg: `<svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
      <circle cx="32" cy="28" r="16" fill="#e09b6c"/>
      <path d="M16 25 C17 12 47 12 48 25 C44 19 20 19 16 25 Z" fill="#3b3737"/>
      <path d="M19 32 C20 44 44 44 45 32 C41 37 23 37 19 32 Z" fill="#464446"/>
      <rect x="19" y="24" width="11" height="7" rx="2" fill="#0f172a" stroke="#111" stroke-width="2"/>
      <rect x="34" y="24" width="11" height="7" rx="2" fill="#0f172a" stroke="#111" stroke-width="2"/>
      <line x1="30" y1="27" x2="34" y2="27" stroke="#111" stroke-width="2"/>
      <path d="M14 58 C16 46 48 46 50 58 Z" fill="#d5ba94"/>
    </svg>`,
  },
  {
    id: 'rani',
    name: 'Queen Rani',
    emoji: '👑',
    role: 'Queen of the House',
    speciesHeight: 'Tortie Cat • 0.552m (1.2×)',
    accent: '#ec4899',
    swatches: [
      { hex: '#8c4c24', label: 'Chestnut' },
      { hex: '#423631', label: 'Charcoal' },
      { hex: '#edd0a4', label: 'Cream left paw' },
      { hex: '#fad24d', label: '24k Tiara' },
    ],
    swatchCaption: 'Tortie coat, creamy paw & tiara',
    summary:
      'Regal, aloof queen who refuses the cat flap, turns back from British rain, consults the Magic Bathroom Mirror, mocks other pets’ belly rolls, and drags upside-down Milo in tug-of-war!',
    costume: '🏛️ Goddess Rani of Olympus — 2.0× scale, ivory & gold chiton, laurel sunburst halo',
    glbLabel: 'rani_meshy + rani_goddess',
    stats: [
      { label: 'Royal Dignity', value: 100 },
      { label: 'Sassy Attitude', value: 96 },
      { label: 'Rain Tolerance', value: 4 },
      { label: 'Obliging Others', value: 0 },
    ],
    highlights: ['Royal Door Service', 'Magic Mirror', 'Red Garden Roses', 'Drags Milo', 'Secret Laser Swipe'],
    portraitSvg: `<svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
      <polygon points="16,28 21,12 30,22" fill="#6e3a1c"/>
      <polygon points="48,28 43,12 34,22" fill="#3a2e29"/>
      <circle cx="32" cy="36" r="17" fill="#8c4c24"/>
      <path d="M32 19 A17 17 0 0 1 49 36 L34 36 Z" fill="#423631"/>
      <circle cx="24" cy="40" r="6" fill="#cfa06c" opacity="0.8"/>
      <circle cx="25" cy="34" r="3" fill="#a4ca94"/>
      <circle cx="39" cy="34" r="3" fill="#a4ca94"/>
      <polygon points="22,20 26,11 32,16 38,11 42,20" fill="#fad24d" stroke="#b87400" stroke-width="1"/>
      <circle cx="32" cy="15" r="2" fill="#f43f8e"/>
    </svg>`,
  },
  {
    id: 'raja',
    name: 'Raja',
    emoji: '👼',
    role: 'Playful Angel Joker',
    speciesHeight: 'Tabby Cat • 0.552m (1.2×)',
    accent: '#eab308',
    swatches: [
      { hex: '#958b7e', label: 'Silver tabby' },
      { hex: '#292421', label: 'Dark stripes' },
      { hex: '#c8df5c', label: 'Chartreuse eyes' },
      { hex: '#fde047', label: 'Slim Halo' },
    ],
    swatchCaption: 'Spotted tabby, pink blep & halo',
    summary:
      'High-energy prankster with a subtle slim floating golden halo. Unspools Bathroom loo roll, chases Kandy’s red laser dot, bats Baker’s Rack VR gear, and plays tag & tug-of-war with Milo.',
    costume: '⚡ Speedster Raja — Crimson lightning suit, golden ear-fins & wall-run trails',
    glbLabel: 'raja_meshy + raja_speedster',
    stats: [
      { label: 'Zoomies Speed', value: 100 },
      { label: 'Mischief Level', value: 98 },
      { label: 'Laser Focus', value: 95 },
      { label: 'Cuddle Energy', value: 88 },
    ],
    highlights: ['Bathroom TP Prank', 'Red Laser Frenzy', 'Baker Rack BAP!', 'Tag & Tug w/ Milo', 'Cat Flap'],
    portraitSvg: `<svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
      <ellipse cx="32" cy="10" rx="14" ry="3.2" fill="none" stroke="#fde047" stroke-width="2.2"/>
      <polygon points="17,30 21,15 30,24" fill="#958b7e"/>
      <polygon points="47,30 43,15 34,24" fill="#958b7e"/>
      <circle cx="32" cy="38" r="16" fill="#958b7e"/>
      <path d="M26 24 L29 30 M32 23 L32 30 M38 24 L35 30" stroke="#292421" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="25" cy="37" r="3" fill="#c8df5c"/>
      <circle cx="39" cy="37" r="3" fill="#c8df5c"/>
      <ellipse cx="32" cy="45" rx="3" ry="2.2" fill="#ee7c91"/>
    </svg>`,
  },
  {
    id: 'billie',
    name: 'Billie',
    emoji: '👼',
    role: 'Strong Silent Guardian',
    speciesHeight: 'Black Tomcat • 0.552m (1.2×)',
    accent: '#64748b',
    swatches: [
      { hex: '#2a2629', label: 'Black fur' },
      { hex: '#9dcab1', label: 'Seafoam eyes' },
      { hex: '#fde047', label: 'Angel Halo' },
      { hex: '#3b82f6', label: 'Police Halo' },
    ],
    swatchCaption: 'Left-ear notch & Police Halo',
    summary:
      'Broad, stoic angel tomcat with a heart of gold. Guards the cat bowls from sneaky Milo, activates a flashing red-blue Police Halo to eject Ginger Intruder, and plays fair Best-of-3 tug!',
    costume: '🛡️ Security Commander Billie — Tactical visor, cape & glowing Security Dome',
    glbLabel: 'billie_meshy + billie_commander',
    stats: [
      { label: 'Security Sense', value: 100 },
      { label: 'Stoic Cool', value: 96 },
      { label: 'Protective Heart', value: 98 },
      { label: 'Words Spoken', value: 18 },
    ],
    highlights: ['Police Halo Patrol', 'Bowl Guardian', 'Best-of-3 Tug', 'Big-Brother Nuzzles', 'Cat Flap'],
    portraitSvg: `<svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
      <ellipse cx="32" cy="10" rx="14" ry="3.2" fill="none" stroke="#fde047" stroke-width="2.2"/>
      <polygon points="15,32 19,16 29,24" fill="#2a2629"/>
      <polygon points="49,32 45,16 35,24" fill="#2a2629"/>
      <polygon points="17,19 21,21 19,23" fill="#0f172a"/>
      <ellipse cx="32" cy="39" rx="18" ry="16" fill="#2a2629"/>
      <circle cx="25" cy="37" r="3.2" fill="#9dcab1"/>
      <circle cx="39" cy="37" r="3.2" fill="#9dcab1"/>
      <path d="M28 45 Q32 43 36 45" stroke="#94a3b8" stroke-width="1.8" fill="none"/>
    </svg>`,
  },
  {
    id: 'milo',
    name: 'Milo',
    emoji: '🎀',
    role: 'Yappy Bow-Tie Chihuahua',
    speciesHeight: 'Dog • 0.524m (95% Cat Height)',
    accent: '#14b8a6',
    swatches: [
      { hex: '#9097a2', label: 'Blue merle' },
      { hex: '#d4ab7c', label: 'Tan cheeks' },
      { hex: '#0d9488', label: 'Turquoise bow' },
      { hex: '#ec4899', label: 'Pink knot' },
    ],
    swatchCaption: 'Radar ears & turquoise bow tie',
    summary:
      'Energetic blue-merle pup standing proud at 95% cat height. Fiercely guards his under-TV toys (2× Teddy, Blanket, Lime Ball, Rainbow Tug Rope), carries his blanket upstairs at night, and adores tummy tickles!',
    costume: '🦸 Super Milo — Royal-blue tunic, crimson cape, 2m flight & laser eyes',
    glbLabel: 'milo_meshy + milo_superdog',
    stats: [
      { label: 'Enthusiasm', value: 100 },
      { label: 'Toy Guarding', value: 97 },
      { label: 'Belly-Kick Speed', value: 100 },
      { label: 'Subtlety w/ Teddy', value: 8 },
    ],
    highlights: ['Rainbow Tug-of-War', '2× Brown Teddy', 'Night Blanket Carry', 'Toy Guard', 'Garden Candy Sticks'],
    portraitSvg: `<svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
      <polygon points="10,24 18,12 27,26" fill="#9097a2"/>
      <polygon points="54,24 46,12 37,26" fill="#9097a2"/>
      <circle cx="32" cy="34" r="14" fill="#9097a2"/>
      <circle cx="24" cy="36" r="5" fill="#d4ab7c" opacity="0.85"/>
      <circle cx="40" cy="36" r="5" fill="#d4ab7c" opacity="0.85"/>
      <circle cx="26" cy="32" r="2.8" fill="#1e1b18"/>
      <circle cx="38" cy="32" r="2.8" fill="#1e1b18"/>
      <circle cx="32" cy="37" r="2.4" fill="#1e1b18"/>
      <polygon points="22,50 32,54 22,58" fill="#0d9488"/>
      <polygon points="42,50 32,54 42,58" fill="#0d9488"/>
      <circle cx="32" cy="54" r="3" fill="#ec4899"/>
    </svg>`,
  },
  {
    id: 'ginger',
    name: 'Ginger Intruder',
    emoji: '🐱',
    role: 'Cheeky Cat-Flap Raider',
    speciesHeight: 'Visiting Tabby • 0.552m (Lazy GLB)',
    accent: '#f97316',
    swatches: [
      { hex: '#ea580c', label: 'Ginger coat' },
      { hex: '#fed7aa', label: 'Cream muzzle' },
      { hex: '#9a3412', label: 'Tabby stripes' },
    ],
    swatchCaption: 'Neighbourhood bowl raider',
    summary:
      'Audacious orange tabby from next door who sneaks in through the Kitchen Back Door cat flap to raid the cat bowls — triggering Kitchen evacuation panic until Officer Billie marches him straight back out!',
    costume: '🚨 Wanted Intruder — Target of Officer Billie’s Police Halo & Commander Shield Scene',
    glbLabel: 'ginger_meshy (lazy-loaded)',
    stats: [
      { label: 'Audacity', value: 100 },
      { label: 'Sneakiness', value: 78 },
      { label: 'Chance vs Billie', value: 0 },
      { label: 'Escape Speed', value: 94 },
    ],
    highlights: ['Cat-Flap Bowl Raid', 'Spooks Kitchen Cast', 'Ejected by Billie', 'Commander Scene Cameo'],
    portraitSvg: `<svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">
      <polygon points="16,28 21,13 30,23" fill="#ea580c"/>
      <polygon points="48,28 43,13 34,23" fill="#ea580c"/>
      <circle cx="32" cy="37" r="16" fill="#f97316"/>
      <path d="M24 24 L27 30 M32 23 L32 30 M40 24 L37 30" stroke="#9a3412" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="25" cy="36" r="3" fill="#fde047"/>
      <circle cx="39" cy="36" r="3" fill="#fde047"/>
      <ellipse cx="32" cy="43" rx="6" ry="4" fill="#fed7aa"/>
    </svg>`,
  },
];

const SCENES_DATA: readonly SceneCardData[] = [
  {
    id: 'kandy_thor',
    icon: '⚡',
    title: 'The Power of Thor',
    leadId: 'kandy',
    leadLabel: 'Lead: Kandy → Thor',
    accent: '#38bdf8',
    quote: '“Whosoever holds this hammer, if he be worthy, shall possess the power of Thor.”',
    costumeBadge: 'kandy_thor.glb',
    vfxBadge: 'Lightning Storm + Top Spin',
    steps: [
      'Lifts Mjölnir from cabinet & recites the Asgardian inscription',
      'Thunderclap transform into 3D Thor + anticipation knee crouch',
      'Rockets skyward in superhero flight & whips Mjölnir spinning at apex',
      'Crashes down in an iconic three-point one-knee superhero slam!',
    ],
  },
  {
    id: 'rani_goddess',
    icon: '🏛️',
    title: 'Goddess Rani of Olympus',
    leadId: 'rani',
    leadLabel: 'Lead: Queen Rani → Goddess',
    accent: '#ec4899',
    quote: '“Kneel, mortals — Her Majesty requires flower petals and reverent paw kisses!”',
    costumeBadge: 'rani_goddess.glb (2.0×)',
    vfxBadge: 'Olympus Rays + Petals',
    steps: [
      'Stands bipedally to tap Mjölnir without even needing to lift it',
      'Golden Olympus rays transform Rani into a 2.0× Greek Goddess',
      'Kandy & all 3 pets bow repeatedly tossing celebratory blossoms',
      'Subjects step forward to kneel and kiss Rani’s extended creamy paw!',
    ],
  },
  {
    id: 'raja_speedster',
    icon: '⚡',
    title: 'Raja’s Lightning Zoomies',
    leadId: 'raja',
    leadLabel: 'Lead: Raja → Speedster',
    accent: '#eab308',
    quote: '“Blink and you’ll miss me — warp-speed figure-of-8s across the walls!!”',
    costumeBadge: 'raja_speedster.glb',
    vfxBadge: 'Speed Bolts + Wall Flames',
    steps: [
      'Taps Mjölnir & sparks into his crimson Speedster hero suit',
      'Launches cleanly into continuous non-stop high-speed figure-of-8s',
      'Banks up across the Living Room furniture & walls trailing sparks',
      'Skids to a triumphant center-stage bow to cheering applause!',
    ],
  },
  {
    id: 'billie_guardian',
    icon: '🛡️',
    title: 'Commander Billie vs. Ginger Intruder',
    leadId: 'billie',
    leadLabel: 'Lead: Billie → Security Commander',
    accent: '#60a5fa',
    quote: '“RED ALERT!! Perimeter dome online — move along, Ginger!”',
    costumeBadge: 'billie_commander.glb',
    vfxBadge: 'Security Dome + Red Alert',
    steps: [
      'Activates Security Commander armor, visor & glowing dome shield',
      'Red Alert alarm sounds as Ginger Intruder tries sneaking inside',
      'Commander Billie intercepts Ginger nose-to-nose at the perimeter',
      'Marches Ginger back outside while Kandy & pets salute Officer Billie!',
    ],
  },
  {
    id: 'milo_superdog',
    icon: '🦸',
    title: 'Super Milo Takes Flight!',
    leadId: 'milo',
    leadLabel: 'Lead: Milo → Super Milo',
    accent: '#14b8a6',
    quote: '“UP, UP AND AWOO!! Oops—sorry about your tiara, Queen Rani!!”',
    costumeBadge: 'milo_superdog.glb',
    vfxBadge: '2m Flight + Laser Eyes',
    steps: [
      'Dons royal-blue tunic & crimson cape as everyone looks skyward',
      'Soars 2 meters high banking superhero loops around the Living Room',
      'Fires glowing crimson laser eyes — accidentally toasting Queen Rani!',
      'Lands proudly while smoky, crooked-tiara Rani glares indignantly!',
    ],
  },
];

const BEHAVIORS_DATA: readonly BehaviorCardData[] = [
  {
    id: 'belly_rolls',
    icon: '🐾',
    title: 'All-Pets Belly-Up Floor Rolls & Kandy Rubs',
    category: 'Pet Play & Affection',
    actors: ['kandy', 'rani', 'raja', 'billie', 'milo'],
    description:
      'All 4 pets roll belly-up on the floor asking/demanding rubs. Nearby Raja, Billie, or Milo oblige with nuzzles while the roller kicks happily. Kandy kneels with 4 unique styles (royal velvet for Rani, bongo-belly for Raja, soothing scritches for Billie, baby-talk tickles for Milo)!',
    manualTrigger: 'Click ANY pet directly → Roll Belly-Up or Have Kandy Give Extra-Affectionate Rubs!',
    specialRule: 'Queen Rani ALWAYS ignores or mocks other rolling pets and NEVER obliges.',
  },
  {
    id: 'rainbow_tug',
    icon: '🌈',
    title: 'Milo’s Rainbow Braided Tug-of-War',
    category: 'Pet Play & Affection',
    actors: ['milo', 'raja', 'billie', 'rani'],
    description:
      'Milo fetches his rainbow tug rope beside his lime ball under the TV and invites Raja, Billie, & Rani in nearest-first order. With Billie/Raja: 3 quick 50/50 Best-of-3 rounds in center Living Room with a live stretched rainbow rope! With Rani: she drags upside-down Milo across the floor laughing! If all 3 say no, Milo puts the rope back & sulks.',
    manualTrigger: 'Click the Rainbow Tug Rope under the TV, or click Milo → Play Rainbow Tug-of-War!',
    specialRule: 'Milo always carries the rainbow rope back to its home spot next to his lime ball under the TV.',
  },
  {
    id: 'kandy_toilet',
    icon: '🚽',
    title: 'Kandy 50/50 Bathroom Toilet Routine',
    category: 'Kandy Routine',
    actors: ['kandy', 'rani', 'raja'],
    description:
      '50% Sit-for-Poo (trousers down over skin-matched boxers → 2s sit → gentle knee-level wipe → trousers up → flush → soapy hand wash) vs. 50% Stand-and-Pee (3s golden arc → flush → hand wash).',
    manualTrigger: 'Select Kandy → click Upstairs Toilet (50/50, Sit for Poo, or Stand & Pee).',
    specialRule: 'Uninterruptible (Rani waits!). Cleans Raja’s TP mess FIRST if present, and waits if Rani is on the sink!',
  },
  {
    id: 'kandy_coffee',
    icon: '☕',
    title: 'Kandy Full Coffee Routine',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Grabs counter kettle → fills under running kitchen sink stream → brews steaming mug → carries it to Kitchen or Living Room Sofa/Armchair → 12s relaxed sipping cycle → returns mug.',
    manualTrigger: 'Right-click Kandy pill → Make Coffee (or click Kitchen Right Counter).',
    specialRule: 'Pets in the room chime in with cheeky remarks while Kandy brews and sips.',
  },
  {
    id: 'kandy_smoke',
    icon: '🚬',
    title: 'Kandy Relaxed Smoke Break (18s)',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Grabs a cigarette from the Living Room Coffee Table, sits comfortably for 18 seconds, raises cigarette to mouth, and tilts his head gently back looking up to blow expanding 3D smoke rings.',
    manualTrigger: 'Right-click Kandy pill → Smoke Break (or click Living Room Coffee Table → Grab Smoke).',
    specialRule: 'Requires cigarette pack intact on coffee table (Kandy tidies it first if a cat knocked it off!).',
  },
  {
    id: 'arcade_machine',
    icon: '🕹️',
    title: '2-Player Retro Arcade Machine (1P / 2P)',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Step up to the East Wall 2-player upright arcade cabinet (solo or side-by-side with another human), work the joysticks & buttons, and celebrate New High Scores with arms-up cheers or groan on Game Over!',
    manualTrigger: 'Click the East Wall Arcade Machine (1P or 2P) or right-click Kandy pill → Play Arcade Machine.',
    specialRule: 'V2.60 live 6Hz CRT screen cycles Attract Mode, active Pixel Space-Shooter gameplay, flashing NEW HIGH SCORE, and GAME OVER with 0 added PointLights!',
  },
  {
    id: 'watch_live_tv',
    icon: '📺',
    title: 'Living Room Live TV (5 Channels)',
    category: 'Kandy Routine',
    actors: ['kandy', 'rani', 'raja', 'billie', 'milo'],
    description:
      'Relax on the Navy Sofa or Armchair switching the North Wall TV across 5 live 6Hz animated channels — Sports (Man Utd match!), Breaking News, Films, TV Series, and Comedy — complete with channel-click SFX and live pet reactions!',
    manualTrigger: 'Click the North Wall TV directly, click the Navy Sofa, or right-click Kandy’s pill → Watch TV.',
    specialRule: 'Works for Kandy and future human visitors; synced live into the 60s 3D DVR Instant Replay buffer!',
  },
  {
    id: 'sofa_console_gaming',
    icon: '🎮',
    title: 'Sofa Console Video Gaming (1P / 2P)',
    category: 'Kandy Routine',
    actors: ['kandy', 'rani', 'raja', 'billie', 'milo'],
    description:
      'Pick up the white/cyan P1 wireless controller (and midnight/amber P2 controller when visitors join!) to play Car Racing (lean steering!), Call of Duty FPS (focused aim & recoil!), or Poker Night (card peek & fist-pump!) live on the Living Room Wall TV!',
    manualTrigger: 'Click the North Wall TV or Navy Sofa, or right-click Kandy’s pill → Play Video Games.',
    specialRule: 'Engineered from day one for 2-player side-by-side Sofa co-op/versus with a P1/P2 split HUD!',
  },
  {
    id: 'human_micro_quirks',
    icon: '🧔',
    title: 'Human Micro-Idle Quirks (Beard, Head, Glasses, Bum, Cough)',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Between routines (or seated at the PC Desk!), Kandy naturally strokes his beard while thinking, scratches his head, lifts his real 3D glasses OFF his face to polish both lenses and inspect them before slipping them back on, sneaks a cheeky discreet bum scratch with guilty left-right glances, or coughs into his bent hand!',
    manualTrigger: 'Autonomous when standing idle or seated at the PC Desk, or right-click Kandy’s pill → Quick Quirk.',
    specialRule: 'Respects character traits automatically — beard grooming only triggers on bearded humans, and Gavin’s dark shades never come off!',
  },
  {
    id: 'wardrobe_clothes_change',
    icon: '👕',
    title: 'Bigger Wardrobe Clothes Change & Bedroom 1 Washing Basket',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Kandy heads upstairs to his Bedroom 1 Wardrobe to choose from T-shirts, his iconic Man Utd #7 ROBSON red matchday shirt (with Captain Marvel back print, gold crest & white V-collar), extra hoodies, black & navy joggers, stone chinos, his Yellow Black-Seamed Gym Vest & Red Gym Slippers kit, cosy fleece slippers, and smart shoes! He browses hangers, performs a brisk Sims 360° spin-change in a sparkle puff cloud, and carries his worn clothes bundle across to toss neatly into the Bedroom 1 Woven Washing Basket!',
    manualTrigger: 'Click either Bedroom 1 Wardrobe (pick any exact outfit!), click the Bedroom 1 Washing Basket, or right-click Kandy’s pill → Change Clothes.',
    specialRule: 'Supports both 3D GLB and Classic rigs with zero extra downloads; worn outfits visibly pile up inside the Bedroom 1 Washing Basket for laundry runs!',
  },
  {
    id: 'change_bed_sheets',
    icon: '🛏️',
    title: 'Change Bed Sheets & Queen Rani Fresh-Sheet Inspection',
    category: 'Kandy Routine',
    actors: ['kandy', 'rani'],
    description:
      'Kandy strips the Bedroom 1 Double Bed (visibly exposing the bare cream mattress!), tosses the old sheets into the Woven Washing Basket, fetches crisp fresh linens from the Wardrobe, and billows & tucks a brand-new UK duvet & pillowcase palette across 5 sets (Plum Velvet, Sage Botanical, Hotel Navy, Dusky Rose, Charcoal Slate) — triggering Queen Rani’s smug fresh-sheet inspection cameo!',
    manualTrigger: 'Click the Bedroom 1 Double Bed (choose any of the 5 sheet palettes or Cycle Next!) or right-click Kandy’s pill → Change Bed Sheets.',
    specialRule: 'Never strips the bed underneath a sleeping cat, and restores bedding cleanly if interrupted mid-routine!',
  },
  {
    id: 'washing_machine_loop',
    icon: '🫧',
    title: 'Full Kitchen Washing Machine Laundry Loop (+Cat Hypnosis Cameo)',
    category: 'Kandy Routine',
    actors: ['kandy', 'raja', 'billie'],
    description:
      'Once Bedroom 1’s Washing Basket accumulates dirty clothes & bed sheets, Kandy scoops the basket, carries the load downstairs to the animated front-loading Kitchen Washing Machine, swings open the porthole door, loads the spinning sudsy drum & starts the 40° cycle (staying free while it tumbles and Raja or Billie sits hypnotized watching the spinning socks!). When the cycle chimes done, Kandy decants the warm folded stack and tucks it neatly into Bedroom 1’s White & Oak 7-Drawer Chest!',
    manualTrigger: 'Click the Bedroom 1 Washing Basket, Kitchen Sink & Washer, Bedroom 1 Dresser, or right-click Kandy’s pill → Do Laundry (Washing Machine).',
    specialRule: 'Interrupted loads safely restore dirty items back into the Washing Basket with zero lost laundry; synced into 60s DVR Replay!',
  },
  {
    id: 'resumable_reading',
    icon: '📚',
    title: 'White & Oak Bookshelf — Resumable Reading',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Pick a Comic Book, IT Manual, or Sport Book from the White & Oak Bookshelf, sit on the sofa or armchair flipping pages periodically, and return the book neatly when finished.',
    manualTrigger: 'Click the White & Oak Bookshelf (choose Comic / IT Manual / Sport Book) or right-click Kandy pill → Read a Book.',
    specialRule: 'If interrupted (Rani’s door call, Toilet, Set Scene), Kandy parks the open book visibly on the Coffee Table and picks it right back up afterward!',
  },
  {
    id: 'kandy_phone_scroll',
    icon: '📱',
    title: 'Kandy Mobile Phone Doom-Scrolling',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Kandy keeps his flagship smartphone in his right trouser pocket. While sitting comfortably or strolling leisurely indoors, he pulls it out to doom-scroll the latest AI news, Man Utd results, England cricket & football updates, and new tech reviews before slipping it back into his pocket!',
    manualTrigger: 'Right-click Kandy pill → Doom-Scroll Mobile Phone, SIM Studio, or autonomous indoors.',
    specialRule: 'Adapts naturally between seated reading (tilted posture) and strolling reading (stabilized chest hold with look-ahead glances).',
  },
  {
    id: 'kandy_vr_play',
    icon: '🥽',
    title: 'Kandy Meta Quest VR Headset Gameplay',
    category: 'Kandy Routine',
    actors: ['kandy', 'rani', 'raja', 'billie', 'milo'],
    description:
      'Kandy walks to the Marvel Baker’s Rack, picks up his Meta Quest 3 headset & both Touch Plus controllers off Shelf 2, clears center Living Room space, slips on the visor (hiding his glasses), and plays Beat-Saber slashes, 3D grab-aiming, and crouch-ducks while nearby pets react — before neatly placing all 3 items back on Shelf 2!',
    manualTrigger: 'Click the Marvel Baker’s Rack as Kandy → Play Meta Quest VR Headset, right-click Kandy pill, or autonomous.',
    specialRule: 'Suppresses Shelf 2 VR props cleanly in live view & 60s DVR Replay while worn, and ALWAYS restores them if interrupted!',
  },
  {
    id: 'rani_door',
    icon: '👑',
    title: 'Queen Rani Royal Front/Back Door Service',
    category: 'Door & Garden',
    actors: ['rani', 'kandy'],
    description:
      'Rani refuses the cat flap and walks to the Front or Back Door to summon Kandy. Outside she chases birds/squirrels or blooms small red roses, then waits outside until Kandy opens the door.',
    manualTrigger: 'Click Front or Back Door (or click Rani while she’s waiting outside!).',
    specialRule: 'Kandy ONLY runs to the door once Rani has arrived & is waiting. Rani turns back in Rain/Snow!',
  },
  {
    id: 'cat_flap',
    icon: '🚪',
    title: 'Back Door Cat Flap Garden Excursions',
    category: 'Door & Garden',
    actors: ['raja', 'billie', 'milo'],
    description:
      'Raja, Billie, and Milo freely push through the swinging Kitchen cat flap onto the patio & lawn to chase the flapping robin, pursue the bounding squirrel, or bloom yellow flowers / Milo candy sticks.',
    manualTrigger: 'Select Raja, Billie, or Milo → click Kitchen Back Door.',
    specialRule: 'Queen Rani NEVER uses the cat flap! Milo can even catch & release the garden squirrel.',
  },
  {
    id: 'ginger_raid',
    icon: '🚨',
    title: 'Ginger Intruder & Officer Billie Police Halo',
    category: 'Security',
    actors: ['billie', 'ginger', 'kandy', 'rani', 'raja', 'milo'],
    description:
      'Ginger sneaks in via the cat flap to raid the cat bowls. Kitchen residents bolt in panic behind the sofa/front door while Officer Billie smells him from any room, activates his flashing red-blue Police Halo + siren, and marches Ginger right back out!',
    manualTrigger: 'Click Kitchen Cat Bowls → Trigger Ginger Intruder Raid (Officer Billie!).',
    specialRule: 'Everyone downstairs praises & thanks Officer Billie once Ginger flees past the patio.',
  },
  {
    id: 'milo_teddy',
    icon: '🧸',
    title: 'Milo’s 2× Brown Teddy Living Room Routine',
    category: 'Prank & Comedy',
    actors: ['milo', 'kandy', 'rani', 'raja', 'billie'],
    description:
      'Milo carries his 2×-larger brown teddy bear to center Living Room for a cheeky 5s hump while nearby cats act disgusted. If Kandy walks in, he gently squirts Milo with a 3D water spray bottle; otherwise Milo celebrates with a happy prance!',
    manualTrigger: 'Select Milo → click Brown Teddy Bear under TV (when Kandy isn’t in Living Room).',
    specialRule: 'NEVER triggers while Kandy is currently inside the Living Room!',
  },
  {
    id: 'raja_tp',
    icon: '🧻',
    title: 'Raja’s Bathroom Toilet-Paper Unravel Prank',
    category: 'Prank & Comedy',
    actors: ['raja', 'kandy'],
    description:
      'Raja sneaks upstairs, stands on his hind legs batting the South-wall loo roll into a 3D white tissue snowstorm, and pounces in the shredded pile.',
    manualTrigger: 'Select Raja → click Upstairs Toilet (when Kandy isn’t in Bathroom).',
    specialRule: 'Kandy does NOT rush up for it — he cleans Raja’s mess FIRST the next time he enters the Bathroom!',
  },
  {
    id: 'laser_frenzy',
    icon: '🔴',
    title: 'Red Laser Pointer Frenzy',
    category: 'Pet Play & Affection',
    actors: ['kandy', 'raja', 'rani', 'milo'],
    description:
      'Kandy flicks on a glowing red laser beam darting across the Living Room floor & coffee table. Raja drops into butt-wiggle crouch-stalks & pounces, Milo gets confused, and Queen Rani sneaks one dainty swipe!',
    manualTrigger: 'Select Kandy or Raja → click Living Room Coffee Table → Red Laser Pointer Frenzy!',
    specialRule: 'Manual click cleanly interrupts casual idling and queues if Kandy or Raja is busy.',
  },
  {
    id: 'magic_mirror',
    icon: '🪞',
    title: 'Queen Rani’s Enchanted Magic Mirror',
    category: 'Prank & Comedy',
    actors: ['rani', 'kandy', 'raja', 'billie', 'milo'],
    description:
      'Rani leaps onto the Bathroom sink to ask the enchanted mirror who’s prettiest — when glowing neighbour Lacy appears in the glass, Rani scoffs indignantly and pees on the mirror while Bathroom witnesses giggle!',
    manualTrigger: 'Select Queen Rani → click Upstairs Bathroom Sink.',
    specialRule: 'Kandy politely waits outside the sink until Rani jumps down before washing his hands.',
  },
  {
    id: 'milo_blanket',
    icon: '🛏️',
    title: 'Milo Night / Morning Plaid Blanket Carry',
    category: 'Pet Play & Affection',
    actors: ['milo'],
    description:
      'At Night, Milo picks up his sky-blue plaid blanket from under the TV, carries it upstairs to Bedroom 1, and curls up inside the cozy blanket mound. In the Morning he carries it right back downstairs!',
    manualTrigger: 'Cycle the bottom HUD 🕒 Time button to Night or Morning.',
    specialRule: 'Protected under-TV home spot syncs dynamically even if moved in Build Mode.',
  },
  {
    id: 'milo_guard',
    icon: '🛡️',
    title: 'Milo’s Protective Toy & Blanket Guard',
    category: 'Security',
    actors: ['milo', 'kandy', 'rani', 'raja', 'billie'],
    description:
      'If Kandy or any cat pinches Milo’s Blanket, Lime Ball, 2× Teddy, or Rainbow Tug Rope, furious Milo chases them down barking until the startled thief drops it, then carries it proudly back home!',
    manualTrigger: 'Select Kandy or any cat → click Milo’s Blanket, Ball, Teddy, or Rainbow Rope to pinch.',
    specialRule: 'Automatically restores carried items safely if interrupted by Build Mode or a Set Scene.',
  },
  {
    id: 'billie_security_walk',
    icon: '🛡️',
    title: 'Billie’s Room & Garden Security Walk',
    category: 'Security',
    actors: ['billie'],
    description:
      'Billie conducts a regular patrol across the Kitchen, Living Room, Bedroom 1 & Bathroom — calling out knocked tabletop props or Raja’s shredded loo roll — then loops out the cat flap to check the West Lawn & Front Garden in clear daytime.',
    manualTrigger: 'Right-click Billie’s bottom character pill → Security Walk (Rooms & Garden), or autonomous.',
    specialRule: 'Skips the outdoor leg cleanly during rain or night, and yields immediately to an active Ginger Intruder raid!',
  },
  {
    id: 'bowl_guardian',
    icon: '🥣',
    title: 'Billie’s Kitchen Bowl Guardian',
    category: 'Security',
    actors: ['billie', 'milo'],
    description:
      'Whenever cheeky Milo tries sneaking nibbles from the cats’ bowls instead of his own turquoise bone bowl, stoic Billie marches over glaring (“HMPH.”) and sends Milo straight back to his corner!',
    manualTrigger: 'Autonomous whenever Milo sneaks to the Kitchen Cat Bowls.',
    specialRule: 'Cleanly yields if Officer Billie is called away for a Ginger Intruder raid.',
  },
  {
    id: 'tag_zoomies',
    icon: '💨',
    title: 'Raja & Milo Best-Pals Tag Zoomies',
    category: 'Pet Play & Affection',
    actors: ['raja', 'milo'],
    description:
      'Raja and Milo erupt into high-speed indoor tag chases around the furniture with springy mid-sprint play leaps, bounce passes, and live score trash-talk!',
    manualTrigger: 'Autonomous bursts every ~10–35 seconds while both are awake indoors.',
    specialRule: 'Instantly cancels into scared Kitchen evacuation if Ginger Intruder enters the Kitchen.',
  },
  {
    id: 'surface_bap',
    icon: '🐾',
    title: 'Cat Surface-Jump Knock-Offs (“BAP!”) & Tidy',
    category: 'Prank & Comedy',
    actors: ['raja', 'billie', 'kandy'],
    description:
      'Raja and Billie leap onto the Coffee Table, PC Desk, Kitchen Counter, and Marvel Baker’s Rack to bat mugs, ashtrays, VR headsets, VR controllers, and gamepads onto the floor — and Kandy later tidies them back!',
    manualTrigger: 'Select Raja or Billie → click Coffee Table, PC Desk, Counter, or Baker’s Rack.',
    specialRule: 'PC Tower & Printer stay anchored on the bottom shelf; Queen Rani never bats the Baker’s Rack.',
  },
  {
    id: 'kandy_breakfast',
    icon: '🍳',
    title: 'Kandy 50/50 Cereal or Cooked Breakfast',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      '50/50 Cereal (Fridge milk → Counter → head-height cupboard cereal & bowl → pour cereal & return box → pour milk & spoon → carry BOTH milk & bowl back to Fridge → eat on Sofa → drop bowl in Sink) or Cooked (Fridge eggs & sausages → Counter → floor cupboard frying pan → Hob sizzle → wall cupboard plate → pan in Sink → plate to Coffee Table → eat centered on Sofa → plate in Sink)!',
    manualTrigger: 'Automatic 8:00–11:00 AM UK time, or anytime via right-click Kandy pill / Kitchen Counter, Hob, or Fridge.',
    specialRule:
      'Rani Door Service parks carried items on nearest Counter/Table & resumes; Ginger Intruder parks on Counter while Kandy hides behind sofa, then resumes after Ginger leaves!',
  },
  {
    id: 'kandy_lunch',
    icon: '🥪',
    title: 'Kandy 50/50 Ham or Cheese Sandwich & Coffee Lunch',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      '50/50 Ham or Mature Cheddar from Fridge → Kitchen Counter → head-height cupboard for bread → assembles fresh triangle sandwiches on plate → stores bread & filling back → brews steaming coffee → carries both plate & mug to the Round Oak Pedestal Table → alternates sandwich bites & coffee sips → drops plate in Kitchen Sink!',
    manualTrigger: 'Automatic 1:00–3:00 PM UK time (or HUD Afternoon), or anytime via right-click Kandy pill / Fridge / Kitchen Counter.',
    specialRule:
      'Seats Kandy at the Round Oak Pedestal Table (SIHOO chair → Mustard chair → Sofa fallback) strictly clear of desk mat & mug; Rani Door & Ginger interruptions park & resume seamlessly!',
  },
  {
    id: 'kandy_dinner',
    icon: '🍗',
    title: 'Kandy Oven-Roasted Chicken & Veg Dinner',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Gets chicken & vegetables from Fridge → seasons roasting tray on Counter → slides tray into built-in Double Oven (warm glowing oven window & rising steam while roasting) → pulls golden roast out → grabs plate from wall cupboard & plates up → pops roasting tray in Sink → eats centered on Sofa with knife & fork → drops dinner plate in Sink!',
    manualTrigger: 'Automatic 6:00–9:00 PM UK time (or HUD Evening), or anytime via right-click Kandy pill / Fridge / Kitchen Oven.',
    specialRule:
      'Mid-roast Ginger or Rani interruptions keep the oven cooking safely while Kandy handles the interruption, then returns to finish plating & eating!',
  },
  {
    id: 'kitchen_sink_washup',
    icon: '🫧',
    title: 'Kitchen Sink Dirty-Dish Stack & Wash-Up',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Used breakfast bowls, lunch sandwich plates, dinner plates, frying pans, roasting trays, and cutlery stay visibly stacked inside the stainless Kitchen Sink until Kandy next enters the Kitchen — when he runs the tap with soapy bubbles, scrubs clean, and puts bowls/plates back in wall cupboards and pans/trays in floor cupboards.',
    manualTrigger: 'Automatic whenever Kandy enters the Kitchen with dirty dishes in the sink, or via right-click Kandy pill / Kitchen Sink click.',
    specialRule:
      'Interruptions immediately shut the tap OFF while keeping unwashed dishes safely in the sink until finished.',
  },
  {
    id: 'kandy_garden_smoke',
    icon: '🌿',
    title: 'Kandy Back-Door Garden Smoke (West Patio)',
    category: 'Door & Garden',
    actors: ['kandy', 'rani', 'raja', 'billie', 'milo'],
    description:
      'In clear daytime weather, Kandy grabs his cigarettes from the Coffee Table, opens and closes the Kitchen Back Door, sits on an unoccupied West Patio chair or lounge sofa cushion for a relaxed 18s smoke watching the animals play on the lawn, then walks back inside closing the door behind him!',
    manualTrigger: 'Right-click Kandy pill → Smoke in the Garden, click the West Patio Sofa/Chair or Kitchen Back Door as Kandy, or autonomous.',
    specialRule:
      'Shares patio cushion occupancy safely with snoozing pets, never closes the Back Door on Queen Rani, and heads straight back inside if rain starts!',
  },
  {
    id: 'outdoor_garden_chase',
    icon: '💨',
    title: 'Outdoor Raja + Milo Chase, Lawn Rolls & Patio Snoozing',
    category: 'Door & Garden',
    actors: ['raja', 'milo', 'billie', 'rani'],
    description:
      'Raja and Milo zoom out through the cat flap for role-swapping Best-Pals tag chases across the West Garden Lawn; all 4 pets can roll belly-up in the sunny grass, sit & snooze on distinct West Patio cushions, and chase fence-aware squirrels & birds while ambient Robins, Blue Tits & Blackbirds visit the garden feeders!',
    manualTrigger: 'Right-click any pet pill (Outdoor Garden Chase / Roll on Lawn / Snooze on Patio Furniture) or click the West Patio sofa/chair.',
    specialRule:
      'Unified OutdoorWorldGraph keeps ground squirrels & pets strictly clear of all fences, walls, furniture & the BMW while birds fly high over fences; Queen Rani still demands Kandy open the Back Door!',
  },
  {
    id: 'rani_swat_milo',
    icon: '👑',
    title: 'Queen Rani Swats Milo, Under-Blanket Cowering & Household Rescue',
    category: 'Pet Play & Affection',
    actors: ['rani', 'milo', 'raja', 'billie', 'kandy'],
    description:
      'Between 8:00 AM and 10:00 PM when lively Milo gets too rowdy, Queen Rani stalks over, tells him off, and fires a coiled double-swat! Startled Milo recoils, bolts to his sky-blue plaid blanket, and hides beneath its creased draped folds with popping darting eyes, twitching Chihuahua bat-ears & trembling paws (“I was only playing!! Has she gone?!”). Nearby Raja rushes to stand sentinel & reassure him, nearby Billie marches up to warn Rani to leave little Milo alone, and nearby Kandy kneels with gentle comforting pats whenever Raja isn’t already there!',
    manualTrigger: 'Autonomous 8:00 AM–10:00 PM UK time (or HUD daytime/evening), or anytime via right-click Queen Rani or Milo pill / SIM Studio Test Harness.',
    specialRule:
      'Strictly blocked at night (10 PM–8 AM) for autonomous triggers; Kandy only steps in to pat Milo when Raja isn’t already guarding him, and every rescuer releases independently if summoned away!',
  },
  {
    id: 'cat_feather_wand',
    icon: '🪶',
    title: 'Cat Feather Stick Tease & Last-Second Whip-Away',
    category: 'Pet Play & Affection',
    actors: ['kandy', 'milo', 'raja', 'billie', 'rani'],
    description:
      'Resting right beside Milo’s under-TV toys, ONLY Kandy (in his right hand) or Milo (clamped in his mouth!) can pick up the Cat Feather Stick Toy and wave its gravity-draped string & 5 colorful feathers in front of the nearest free cat! Cats drop into a low stalk and gyro-stabilized butt-wiggle before launching a ballistic pounce — only for Kandy or Milo to ALWAYS whip the feathers cleanly out of reach at the last instant!',
    manualTrigger: 'Click the Cat Feather Stick Toy next to Milo’s toys, right-click Kandy or Milo’s pill, or SIM Studio Test Harness.',
    specialRule:
      'Cats can NEVER pick up the wand; Queen Rani stays selective (45% chance to indulge Kandy for a royal pounce) and ALWAYS refuses Milo with a chin-up 65° disdainful snub!',
  },
  {
    id: 'bathroom_sink_hygiene',
    icon: '🪥',
    title: 'Wash Face & Brush Teeth (Oak Vanity Sink)',
    category: 'Kandy Routine',
    actors: ['kandy'],
    description:
      'Humans walk upstairs to the Oak Vanity Sink & Lit Mirror, turn on the running tap with floating bubbles, splash & wash their face, and brush their teeth with a sculpted sky-blue toothbrush before rinsing minty-fresh!',
    manualTrigger: 'Click the Oak Vanity Sink as Kandy/human, right-click Kandy’s pill, or SIM Studio Test Harness.',
    specialRule:
      'Strictly preserves Queen Rani’s Magic Bathroom Mirror menu and never overlaps with Rani’s Mirror, Toilet hand-washing, or Over-Bath Shower!',
  },
  {
    id: 'over_bath_shower',
    icon: '🚿',
    title: 'Over-Bath Hot Shower (Sims Pixel Blur + Fresh Clothes)',
    category: 'Kandy Routine',
    actors: ['kandy', 'raja', 'billie'],
    description:
      'Humans step inside the Wood-Panel Bathtub behind the curved glass shower screen beneath the 2.16m chrome shower head with dense 36-tile animated Sims Pixel Privacy Blur, sparkling falling spray & rising steam (0 PointLights), off-key shower singing, a brisk 360° spin-change into fresh clothes, and a Bedroom 1 Washing Basket hamper toss!',
    manualTrigger: 'Click the Bathtub as Kandy/human, right-click Kandy’s pill, or SIM Studio Test Harness.',
    specialRule:
      'Uninterruptible privacy lock inside the tub (Rani Door & Toilet wait politely!); Build Mode or Set Scenes ALWAYS clear blur, restore normal clothes, and return Kandy cleanly onto the bathmat.',
  },
  {
    id: 'spare_room_gym_routine',
    icon: '🏋️',
    title: 'Bedroom 2 Spare Room Home Gym Routine → Post-Workout Shower',
    category: 'Kandy Routine',
    actors: ['kandy', 'milo', 'raja'],
    description:
      'Bedroom 2 is furnished with an Oak Small Single Bed, non-blocking Teal Exercise Mat, and Matte-Black Dumbbells & Kettlebell Rack! Humans spin-change at the Bedroom 1 Wardrobe into the Yellow Black-Seamed Gym Vest, Black Shorts & Red Gym Slippers, hit the mat for video-researched Press-Ups & 6-phase Full Burpees (with Milo or Raja trotting over to "help" on the mat!), lift twin hex Dumbbells (alternating supinating bicep curls flowing smoothly into knee-dip overhead shoulder presses) and swing the 16kg Kettlebell (ballistic hip-hinge with authentic hip-before-arms lag) — all complete with phase-synced furrowed-brow exertion & heavy-breathing facial expressions! Automatically chains straight into an Over-Bath Hot Shower, fresh normal clothes, and sweaty gym kit tossed in the Washing Basket!',
    manualTrigger: 'Click the Pilates Mat or Dumbbells & Kettlebell Rack in Bedroom 2, right-click Kandy’s pill → Spare Room Gym & Shower Routine, or SIM Studio Test Harness.',
    specialRule:
      'Lifting Dumbbells or Kettlebell hides them from the rack in real time & 60s DVR Replay and ALWAYS restores them on interruption; if the Bathtub is removed in Build Mode, Kandy smoothly spin-changes back into fresh normal clothes at the Wardrobe.',
  },
  {
    id: 'collect_lacy_package',
    icon: '📦',
    title: 'Collect Lacy’s Package & Hallway Parcel Stack (+ Officer Billie Scan)',
    category: 'Door & Garden',
    actors: ['kandy', 'billie'],
    description:
      'A crisp text ping arrives from neighbour Lacy (“Hey Kandy! Courier dropped a parcel at my door — could you grab it please? 📦💕”)! Kandy pulls out his phone to reply, steps out the Front Door, walks South down the extended British pavement past the parked white BMW 335i E93, vanishes smoothly around the street bend to No. 33, and walks back cradling a taped cardboard parcel addressed to LACY · NO. 33! Inside, he stacks up to 3 parcels neatly in the NE Front Door hallway corner until Lacy or Hope arrive to collect them — while Officer Billie occasionally trots over to sniff-inspect every new parcel for contraband!',
    manualTrigger: 'Click the Front Door as Kandy/human, click the stacked parcels in the NE hallway corner, right-click Kandy’s pill → Collect Lacy’s Package / Clear Stack, or SIM Studio Test Harness.',
    specialRule:
      'Caps cleanly at 3 stacked parcels (synced to 60s DVR Replay & Build Mode fallback); never collides with the BMW, front gate, or Queen Rani’s Front Door service, and any mid-street interruption safely restores visibility indoors!',
  },
];

const VISITORS_DATA: readonly VisitorPreviewData[] = [
  {
    emoji: '⚒️',
    name: 'Max',
    role: 'Kandy’s 24yo Godson (Teaches in Japan)',
    summary: 'West Ham shirt, Japanese bow (“Konnichiwa!”), Milo shadows him everywhere, football video games vs. Man Utd & Marvel movies.',
  },
  {
    emoji: '🪷',
    name: 'Suky',
    role: 'Kandy’s Older Sister (Pink & Gold Sari)',
    summary: 'Startled by pets (“Watch my sari!”), tidies with a feather duster, sips white wine reminiscing about Mum & Dad, and tries to arrange Kandy’s marriage.',
  },
  {
    emoji: '🌷',
    name: 'Lacy',
    role: 'Pretty Neighbour & Hope’s Mum',
    summary: 'Adored by Raja & Billie, builds LEGO flowers & floor puzzles — makes jealous Queen Rani storm out EVEN IN RAIN OR SNOW until she leaves (“Has she gone!”).',
  },
  {
    emoji: '🕶️',
    name: 'Gavin',
    role: 'Kandy’s 59yo Best Mate (Shades Always On)',
    summary: 'Triggers Music TV & Kitchen Disco, proclaims he cannot dance while sipping a frothy pint, and crawls home drunk leaving Kandy tipsy for 30s.',
  },
  {
    emoji: '💐',
    name: 'Maggie',
    role: 'Milo & Max’s Mum • Dear Friend',
    summary: 'Milo leaps straight into her arms for her whole visit while she pops the kettle on and brags proudly about her new Italian-quartz kitchen!',
  },
  {
    emoji: '🦋',
    name: 'Hope',
    role: 'Kandy’s 10yo Goddaughter (Lacy’s Daughter)',
    summary: 'Strict canon rule: calls him “Kandy” — NEVER “Uncle Kandy”! Rips Marvel Trading Card packs & plays VR Co-Op while smothered with love by Raja & Billie.',
  },
];

// Sync version tags cleanly from single source of truth
const versionEl = document.getElementById('app-version');
const footerVersionEl = document.getElementById('footer-version');
if (versionEl) versionEl.textContent = APP_VERSION;
if (footerVersionEl) footerVersionEl.textContent = APP_VERSION;

const castGrid = document.getElementById('cast-grid') as HTMLDivElement;
const scenesGrid = document.getElementById('scenes-grid') as HTMLDivElement;
const behaviorsGrid = document.getElementById('behaviors-grid') as HTMLDivElement;
const behaviorFilterBar = document.getElementById('behavior-actor-filters') as HTMLDivElement;
const priorityLadderEl = document.getElementById('priority-ladder') as HTMLDivElement | null;
const rulesSubtabsEl = document.getElementById('rules-subtabs') as HTMLDivElement | null;
const rulesCharactersGrid = document.getElementById('rules-characters-grid') as HTMLDivElement | null;
const rulesObjectsGrid = document.getElementById('rules-objects-grid') as HTMLDivElement | null;
const rulesMatrixBody = document.getElementById('rules-matrix-body') as HTMLTableSectionElement | null;
const visitorsGrid = document.getElementById('visitors-grid') as HTMLDivElement;
const searchInput = document.getElementById('guide-search') as HTMLInputElement;
const clearSearchBtn = document.getElementById('btn-clear-search') as HTMLButtonElement;
const sectionTabs = document.getElementById('section-tabs') as HTMLDivElement;

let activeSection = 'all';
let activeActorFilter: ActorFilterId = 'all';
let activeRulesView: 'all' | 'characters' | 'objects' | 'matrix' = 'all';
let searchQuery = '';

function matchesQuery(text: string): boolean {
  if (!searchQuery) return true;
  return text.toLowerCase().includes(searchQuery);
}

function renderCast(): void {
  castGrid.innerHTML = '';
  const visible = CAST_DATA.filter((c) =>
    matchesQuery(
      `${c.name} ${c.role} ${c.speciesHeight} ${c.summary} ${c.costume} ${c.highlights.join(' ')}`
    )
  );
  if (visible.length === 0) {
    castGrid.innerHTML = `<div class="empty-state">No cast profiles match “${escapeHtml(searchQuery)}”.</div>`;
    return;
  }

  for (const c of visible) {
    const card = document.createElement('article');
    card.className = 'cast-card';
    card.style.setProperty('--card-accent', c.accent);

    const swatchesHtml = c.swatches
      .map(
        (s) =>
          `<span class="swatch" style="background:${s.hex}" title="${escapeHtml(s.label)}"></span>`
      )
      .join('');

    const statsHtml = c.stats
      .map(
        (st) => `
        <div class="stat-item">
          <div class="stat-label-row"><span>${escapeHtml(st.label)}</span><strong>${st.value}%</strong></div>
          <div class="stat-track"><div class="stat-fill" style="width:${st.value}%"></div></div>
        </div>`
      )
      .join('');

    const tagsHtml = c.highlights
      .map((h) => `<span class="mini-tag">${escapeHtml(h)}</span>`)
      .join('');

    card.innerHTML = `
      <div class="cast-top">
        <div class="cast-avatar-svg">${c.portraitSvg}</div>
        <div>
          <div class="cast-name-row">
            <h3>${c.emoji} ${escapeHtml(c.name)}</h3>
            <span class="role-pill">${escapeHtml(c.role)}</span>
          </div>
          <div class="cast-meta">${escapeHtml(c.speciesHeight)}</div>
          <div class="swatch-row">${swatchesHtml}<span class="swatch-caption">${escapeHtml(c.swatchCaption)}</span></div>
        </div>
      </div>
      <p class="cast-desc">${escapeHtml(c.summary)}</p>
      <div class="costume-box"><strong>Hero Mode:</strong> ${escapeHtml(c.costume)}</div>
      <div class="stat-bars">${statsHtml}</div>
      <div class="tag-list">${tagsHtml}</div>
      <div class="cast-footer">
        <span class="glb-note">${escapeHtml(c.glbLabel)}</span>
        <button class="filter-jump-btn" data-jump-actor="${c.id}">Show Behaviors →</button>
      </div>
    `;
    castGrid.appendChild(card);
  }

  castGrid.querySelectorAll<HTMLButtonElement>('[data-jump-actor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const actor = btn.dataset.jumpActor as ActorFilterId;
      activeActorFilter = actor;
      setSection('behaviors');
      renderBehaviorFilterBar();
      renderBehaviors();
      document
        .querySelector('[data-section-panel="behaviors"]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function renderScenes(): void {
  scenesGrid.innerHTML = '';
  const visible = SCENES_DATA.filter((sc) =>
    matchesQuery(
      `${sc.title} ${sc.leadLabel} ${sc.quote} ${sc.costumeBadge} ${sc.vfxBadge} ${sc.steps.join(' ')}`
    )
  );
  if (visible.length === 0) {
    scenesGrid.innerHTML = `<div class="empty-state">No Set Scenes match “${escapeHtml(searchQuery)}”.</div>`;
    return;
  }

  for (const sc of visible) {
    const card = document.createElement('article');
    card.className = 'scene-card';
    card.style.setProperty('--scene-accent', sc.accent);
    const stepsHtml = sc.steps
      .map(
        (step, idx) => `
        <div class="beat-step">
          <div class="beat-num">Step ${idx + 1}</div>
          <div>${escapeHtml(step)}</div>
        </div>`
      )
      .join('');

    card.innerHTML = `
      <div class="scene-head">
        <div>
          <h3 class="scene-title">${sc.icon} ${escapeHtml(sc.title)}</h3>
          <div class="scene-lead">${escapeHtml(sc.leadLabel)} • Trigger: Click Mjölnir Filing Cabinet (or Auto)</div>
        </div>
        <div class="tag-list">
          <span class="badge-chip gold">${escapeHtml(sc.costumeBadge)}</span>
          <span class="badge-chip">${escapeHtml(sc.vfxBadge)}</span>
        </div>
      </div>
      <div class="scene-quote">${escapeHtml(sc.quote)}</div>
      <div class="beat-timeline">${stepsHtml}</div>
    `;
    scenesGrid.appendChild(card);
  }
}

function renderBehaviorFilterBar(): void {
  const filters: Array<{ id: ActorFilterId; label: string }> = [
    { id: 'all', label: `✨ All (${BEHAVIORS_DATA.length})` },
    { id: 'kandy', label: '👓 Kandy' },
    { id: 'rani', label: '👑 Queen Rani' },
    { id: 'raja', label: '👼 Raja' },
    { id: 'billie', label: '👼 Billie' },
    { id: 'milo', label: '🎀 Milo' },
    { id: 'ginger', label: '🐱 Ginger' },
  ];
  behaviorFilterBar.innerHTML = '';
  for (const f of filters) {
    const btn = document.createElement('button');
    btn.className = 'actor-filter-btn' + (activeActorFilter === f.id ? ' active' : '');
    btn.textContent = f.label;
    btn.addEventListener('click', () => {
      activeActorFilter = f.id;
      renderBehaviorFilterBar();
      renderBehaviors();
    });
    behaviorFilterBar.appendChild(btn);
  }
}

function renderBehaviors(): void {
  behaviorsGrid.innerHTML = '';
  const visible = BEHAVIORS_DATA.filter((b) => {
    if (activeActorFilter !== 'all' && !b.actors.includes(activeActorFilter)) return false;
    return matchesQuery(
      `${b.title} ${b.category} ${b.description} ${b.manualTrigger} ${b.specialRule} ${b.actors.join(' ')}`
    );
  });

  if (visible.length === 0) {
    behaviorsGrid.innerHTML = `<div class="empty-state">No behaviors match the current filter/search.</div>`;
    return;
  }

  for (const b of visible) {
    const card = document.createElement('article');
    card.className = 'behavior-card';
    card.innerHTML = `
      <div class="behavior-top">
        <h3 class="behavior-title">${b.icon} ${escapeHtml(b.title)}</h3>
        <span class="cat-pill">${escapeHtml(b.category)}</span>
      </div>
      <p class="behavior-desc">${escapeHtml(b.description)}</p>
      <div class="trigger-box"><strong>How to Trigger:</strong> ${escapeHtml(b.manualTrigger)}</div>
      <div class="rule-box"><strong>Key Rule:</strong> ${escapeHtml(b.specialRule)}</div>
    `;
    behaviorsGrid.appendChild(card);
  }
}

function renderPriorityRules(): void {
  if (priorityLadderEl) {
    priorityLadderEl.innerHTML = PRIORITY_LADDER.map(
      (t) => `
      <div class="ladder-step" style="--tier-color:${t.color}">
        <span class="ladder-tier">${escapeHtml(t.tier)}</span>
        <span class="ladder-title">${escapeHtml(t.title)}</span>
        <span class="ladder-desc">${escapeHtml(t.summary)}</span>
      </div>`
    ).join('');
  }

  if (rulesCharactersGrid) {
    rulesCharactersGrid.innerHTML = '';
    const groups = CHARACTER_RULES_DATA.filter((g) => {
      if (!searchQuery) return true;
      const blob = `${g.name} ${g.subtitle} ${g.rules
        .map((r) => `${r.name} ${r.tierLabel} ${r.frequency} ${r.duration} ${r.interruptedBy} ${r.blocksOrTriggers} ${r.simKnobs}`)
        .join(' ')}`;
      return matchesQuery(blob);
    });
    if (groups.length === 0) {
      rulesCharactersGrid.innerHTML = `<div class="empty-state">No character priority rules match “${escapeHtml(searchQuery)}”.</div>`;
    } else {
      for (const g of groups) {
        const card = document.createElement('article');
        card.className = 'rules-char-card';
        card.style.setProperty('--char-accent', g.accent);
        const itemsHtml = g.rules
          .map(
            (r) => `
          <div class="char-rule-item">
            <div class="char-rule-top">
              <span class="char-rule-name">${escapeHtml(r.name)}</span>
              <span class="pill-badge ${r.tierKey}">${escapeHtml(r.tierLabel)}</span>
            </div>
            <div class="char-rule-meta">
              <span><strong>Freq:</strong> ${escapeHtml(r.frequency)}</span>
              <span><strong>Length:</strong> ${escapeHtml(r.duration)}</span>
            </div>
            <div class="char-rule-io">
              <strong>Interrupted by:</strong> ${escapeHtml(r.interruptedBy)} •
              <strong>Effects:</strong> ${escapeHtml(r.blocksOrTriggers)}
            </div>
            <div class="char-rule-io"><strong>Live SIM Studio Knobs:</strong> ${escapeHtml(r.simKnobs)}</div>
          </div>`
          )
          .join('');
        card.innerHTML = `
          <div class="rules-char-head">
            <h4>${g.emoji} ${escapeHtml(g.name)}</h4>
            <span class="rules-char-sub">${escapeHtml(g.subtitle)}</span>
          </div>
          ${itemsHtml}
        `;
        rulesCharactersGrid.appendChild(card);
      }
    }
  }

  if (rulesObjectsGrid) {
    rulesObjectsGrid.innerHTML = '';
    const objs = SHARED_OBJECT_RULES.filter((o) =>
      matchesQuery(`${o.objectName} ${o.defIds} ${o.users} ${o.interactionEffect} ${o.conflictGuard}`)
    );
    if (objs.length === 0) {
      rulesObjectsGrid.innerHTML = `<div class="empty-state">No shared object rules match “${escapeHtml(searchQuery)}”.</div>`;
    } else {
      for (const o of objs) {
        const card = document.createElement('article');
        card.className = 'rules-obj-card';
        card.innerHTML = `
          <h4>${o.icon} ${escapeHtml(o.objectName)}</h4>
          <div class="obj-users">${escapeHtml(o.users)}</div>
          <p class="obj-effect">${escapeHtml(o.interactionEffect)}</p>
          <div class="obj-guard"><strong>Guard:</strong> ${escapeHtml(o.conflictGuard)}</div>
        `;
        rulesObjectsGrid.appendChild(card);
      }
    }
  }

  if (rulesMatrixBody) {
    rulesMatrixBody.innerHTML = '';
    const rows = MASTER_MATRIX_ROWS.filter((r) =>
      matchesQuery(
        `${r.behavior} ${r.characters} ${r.tierLabel} ${r.freq} ${r.duration} ${r.interruptedBy} ${r.blocksOrEffects} ${r.sharedObject}`
      )
    );
    if (rows.length === 0) {
      rulesMatrixBody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:18px;color:#94a3b8;">No matrix rows match “${escapeHtml(searchQuery)}”.</td></tr>`;
    } else {
      for (const r of rows) {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${escapeHtml(r.behavior)}</strong></td>
          <td>${escapeHtml(r.characters)}</td>
          <td><span class="pill-badge ${r.tierKey}">${escapeHtml(r.tierLabel)}</span></td>
          <td class="mono-cell">${escapeHtml(r.freq)}</td>
          <td>${escapeHtml(r.duration)}</td>
          <td>${escapeHtml(r.interruptedBy)}</td>
          <td>${escapeHtml(r.blocksOrEffects)}</td>
          <td>${escapeHtml(r.sharedObject)}</td>
        `;
        rulesMatrixBody.appendChild(tr);
      }
    }
  }
}

function setRulesView(view: 'all' | 'characters' | 'objects' | 'matrix'): void {
  activeRulesView = view;
  rulesSubtabsEl?.querySelectorAll<HTMLButtonElement>('[data-rules-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.rulesView === view);
  });
  document.querySelectorAll<HTMLElement>('[data-rules-block]').forEach((block) => {
    const bView = block.dataset.rulesBlock;
    block.classList.toggle('hidden', view !== 'all' && bView !== view);
  });
}

function renderVisitors(): void {
  visitorsGrid.innerHTML = '';
  const visible = VISITORS_DATA.filter((v) =>
    matchesQuery(`${v.name} ${v.role} ${v.summary}`)
  );
  if (visible.length === 0) {
    visitorsGrid.innerHTML = `<div class="empty-state">No Phase 3 visitors match “${escapeHtml(searchQuery)}”.</div>`;
    return;
  }
  for (const v of visible) {
    const card = document.createElement('article');
    card.className = 'visitor-card';
    card.innerHTML = `
      <h3>${v.emoji} ${escapeHtml(v.name)}</h3>
      <div class="visitor-role">${escapeHtml(v.role)}</div>
      <p>${escapeHtml(v.summary)}</p>
    `;
    visitorsGrid.appendChild(card);
  }
}

function setSection(section: string): void {
  activeSection = section;
  sectionTabs.querySelectorAll<HTMLButtonElement>('.tab-pill').forEach((btn) => {
    const isAct = btn.dataset.section === section;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });
  document.querySelectorAll<HTMLElement>('[data-section-panel]').forEach((panel) => {
    const pSec = panel.dataset.sectionPanel;
    panel.classList.toggle('hidden', section !== 'all' && pSec !== section);
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

sectionTabs.querySelectorAll<HTMLButtonElement>('.tab-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    setSection(btn.dataset.section ?? 'all');
  });
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value.trim().toLowerCase();
  clearSearchBtn.classList.toggle('hidden', searchQuery.length === 0);
  if (searchQuery.length > 0 && activeSection !== 'all') {
    setSection('all');
  }
  renderCast();
  renderScenes();
  renderBehaviors();
  renderPriorityRules();
  renderVisitors();
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  clearSearchBtn.classList.add('hidden');
  renderCast();
  renderScenes();
  renderBehaviors();
  renderPriorityRules();
  renderVisitors();
});

rulesSubtabsEl?.querySelectorAll<HTMLButtonElement>('[data-rules-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setRulesView((btn.dataset.rulesView as typeof activeRulesView) ?? 'all');
  });
});

// ==================== PRINT-FRIENDLY A4 PREVIEW & PDF DOWNLOAD ====================
const printPreviewBtn = document.getElementById('btn-print-preview') as HTMLButtonElement | null;
const printPdfBtn = document.getElementById('btn-print-pdf') as HTMLButtonElement | null;
const printBanner = document.getElementById('print-preview-banner') as HTMLDivElement | null;
const bannerPrintBtn = document.getElementById('btn-banner-print') as HTMLButtonElement | null;
const bannerExitBtn = document.getElementById('btn-banner-exit') as HTMLButtonElement | null;

let isPrintPreview = false;
let savedStateBeforePrint: {
  section: string;
  actor: ActorFilterId;
  rulesView: 'all' | 'characters' | 'objects' | 'matrix';
  query: string;
  title: string;
} | null = null;

function expandFullGuideForPrint(): void {
  if (!savedStateBeforePrint) {
    savedStateBeforePrint = {
      section: activeSection,
      actor: activeActorFilter,
      rulesView: activeRulesView,
      query: searchQuery,
      title: document.title,
    };
  }
  activeActorFilter = 'all';
  searchQuery = '';
  searchInput.value = '';
  clearSearchBtn.classList.add('hidden');
  setSection('all');
  setRulesView('all');
  renderCast();
  renderScenes();
  renderBehaviorFilterBar();
  renderBehaviors();
  renderPriorityRules();
  renderVisitors();
  document.title = `BiddyBooSims — Cast, Behaviors & Scenes Guide (${APP_VERSION})`;
}

function restoreStateAfterPrint(): void {
  if (!savedStateBeforePrint) return;
  const prev = savedStateBeforePrint;
  savedStateBeforePrint = null;
  document.title = prev.title;
  activeActorFilter = prev.actor;
  searchQuery = prev.query;
  searchInput.value = prev.query;
  clearSearchBtn.classList.toggle('hidden', prev.query.length === 0);
  setSection(prev.section);
  setRulesView(prev.rulesView);
  renderCast();
  renderScenes();
  renderBehaviorFilterBar();
  renderBehaviors();
  renderPriorityRules();
  renderVisitors();
}

function setPrintPreviewMode(active: boolean): void {
  if (isPrintPreview === active) return;
  isPrintPreview = active;
  document.body.classList.toggle('print-preview-mode', active);
  printBanner?.classList.toggle('hidden', !active);
  printPreviewBtn?.classList.toggle('active-preview', active);
  if (printPreviewBtn) {
    printPreviewBtn.textContent = active ? '✕ Exit Print Preview' : '📄 Print Preview';
  }
  if (active) {
    expandFullGuideForPrint();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    restoreStateAfterPrint();
  }
}

function triggerPrintOrPdf(): void {
  const wasPreview = isPrintPreview;
  if (!wasPreview) {
    expandFullGuideForPrint();
  } else {
    document.title = `BiddyBooSims — Cast, Behaviors & Scenes Guide (${APP_VERSION})`;
  }
  // Allow one animation frame so full expanded cards & light-paper styles settle before print snapshot
  requestAnimationFrame(() => {
    window.print();
  });
}

window.addEventListener('beforeprint', () => {
  if (!isPrintPreview) {
    expandFullGuideForPrint();
  } else {
    document.title = `BiddyBooSims — Cast, Behaviors & Scenes Guide (${APP_VERSION})`;
  }
});

window.addEventListener('afterprint', () => {
  if (!isPrintPreview) {
    restoreStateAfterPrint();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isPrintPreview) {
    setPrintPreviewMode(false);
  }
});

printPreviewBtn?.addEventListener('click', () => setPrintPreviewMode(!isPrintPreview));
bannerExitBtn?.addEventListener('click', () => setPrintPreviewMode(false));
printPdfBtn?.addEventListener('click', triggerPrintOrPdf);
bannerPrintBtn?.addEventListener('click', triggerPrintOrPdf);

// Initial render
renderCast();
renderScenes();
renderBehaviorFilterBar();
renderBehaviors();
renderPriorityRules();
renderVisitors();
setSection('all');
setRulesView('all');
