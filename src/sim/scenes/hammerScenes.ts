import type { TileCoord } from '../../config/houseLayout';
import type { StageCameraShot } from '../../render/CameraRig';
import type { SetSceneDef } from '../SetSceneDirector';

export const THOR_INSCRIPTION_QUOTE =
  'Whosoever holds this hammer, if he be worthy, shall possess the power of Thor.';

/**
 * Generously spaced 4-seat spectator semi-circle around Living Room Center Stage (17, 5) = (8.75m, 2.75m):
 * - Every spectator stands 2.12m–2.55m away from the hero in the middle (ZERO crowding!)
 * - Every spectator stands 2.24m–3.00m apart from their neighbours (plenty of breathing room!)
 * - Completely clear of the Mjölnir approach lane (22, 1) -> (17, 5), stairs, doors & furniture!
 */
export const WIDE_SPECTATOR_TILES: readonly [TileCoord, TileCoord, TileCoord, TileCoord] = [
  { floor: 0, x: 12, z: 4 }, // Far West  (6.25m, 2.25m) — 2.55m from center
  { floor: 0, x: 14, z: 8 }, // South-West (7.25m, 4.25m) — 2.12m from center, 2.24m from West
  { floor: 0, x: 20, z: 8 }, // South-East (10.25m, 4.25m) — 2.12m from center, 3.00m from SW
  { floor: 0, x: 22, z: 4 }, // Far East  (11.25m, 2.25m) — 2.55m from center, 2.24m from SE
];

/**
 * Curated Wide Living Room Proscenium Shots (used ONLY for Hammer Set Scenes & grand showstoppers —
 * never for small everyday household behaviours!).
 */
export const LIVING_ROOM_THOR_SHOT: StageCameraShot = {
  position: { x: 8.75, y: 6.1, z: 14.25 },
  target: { x: 8.75, y: 1.55, z: 2.95 },
  lockControls: true,
};

export const LIVING_ROOM_OLYMPUS_SHOT: StageCameraShot = {
  position: { x: 8.75, y: 5.55, z: 12.85 },
  target: { x: 8.75, y: 1.32, z: 2.95 },
  lockControls: true,
};

export const LIVING_ROOM_SPEEDSTER_SHOT: StageCameraShot = {
  position: { x: 8.75, y: 5.75, z: 13.15 },
  target: { x: 8.75, y: 1.18, z: 3.1 },
  lockControls: true,
};

export const LIVING_ROOM_SHIELD_SHOT: StageCameraShot = {
  position: { x: 8.45, y: 5.55, z: 12.85 },
  target: { x: 8.25, y: 1.2, z: 2.9 },
  lockControls: true,
};

export const LIVING_ROOM_FLIGHT_SHOT: StageCameraShot = {
  position: { x: 8.75, y: 5.8, z: 13.15 },
  target: { x: 8.75, y: 1.52, z: 2.95 },
  lockControls: true,
};

// ==================== SCENE 1: KANDY — THE POWER OF THOR (+5s SKY-LEAP & ONE-KNEE SLAM!) ====================
export const KANDY_THOR_SCENE: SetSceneDef = {
  id: 'kandy_thor',
  title: 'The Power of Thor',
  menuLabel: '⚡ Kandy — The Power of Thor',
  icon: '⚡',
  leadId: 'kandy',
  triggerObjectDefId: 'mjolnir_filing_cabinet',
  centerStageTile: { floor: 0, x: 17, z: 5 },
  leadGatherStatus: "Heading for Thor's Hammer ⚡",
  leadWaitStatus: 'Waiting at Mjölnir for everyone to gather ⚡',
  leadAnticipationLines: [
    "Hold everything, gang — let's see if I'm still worthy! ⚡",
    'Gather round the Living Room — time to test Mjölnir! ⚡',
    "Right then! Everyone take your spots — Thor's Hammer calls! ⚡",
  ],
  gatherSubtitle: 'Everyone is finishing up and taking wide viewing spots...',
  performingSubtitle: 'Kandy summons the Power of Thor!',
  cameraShot: LIVING_ROOM_THOR_SHOT,
  forceFloorMode: 'downstairs',
  audienceTracksLead: true,
  maxGatherSec: 20.0,
  autoEligible: true,
  castMarks: [
    {
      actorId: 'rani',
      idealTile: WIDE_SPECTATOR_TILES[0],
      gatherStatus: 'Taking royal front-row spot for Thor ⚡',
      readyStatus: 'Watching Kandy at Mjölnir 👑',
      anticipationLines: [
        'Oh, Kandy is trying the hammer again? Fine, I shall watch. 👑',
        'Make way — Her Majesty requires the best view of this spectacle! 👑',
      ],
      anticipationSfx: 'meow_rani',
    },
    {
      actorId: 'raja',
      idealTile: WIDE_SPECTATOR_TILES[1],
      gatherStatus: 'Zooming to viewing spot for lightning! ⚡',
      readyStatus: 'Bouncing with excitement for Thor! 👼',
      anticipationLines: [
        'OH BOY!! Kandy is going to the hammer — coming!! ⚡👼',
        'WAIT FOR ME!! Best spot in the Living Room!! ⚡👼',
      ],
      anticipationSfx: 'meow_raja',
    },
    {
      actorId: 'billie',
      idealTile: WIDE_SPECTATOR_TILES[2],
      gatherStatus: 'Taking security-checked viewing spot ⚡',
      readyStatus: 'Watching Kandy solemnly 👼',
      anticipationLines: [
        'HMPH. Better make sure everyone stands well back from the lightning. 👼',
        'Alright, I am in position. Show us what you have got, Kandy. 👼',
      ],
      anticipationSfx: 'meow_billie',
    },
    {
      actorId: 'milo',
      idealTile: WIDE_SPECTATOR_TILES[3],
      gatherStatus: 'Scampering into Living Room for Thor! 🎀',
      readyStatus: 'Tail wagging — ready for thunder! 🎀',
      anticipationLines: [
        'YIP!! Hammer time!! Getting to my spot right now!! ⚡🎀',
        'WOOF!! Wait for me, Kandy — I love the shiny cape!! ⚡🎀',
      ],
      anticipationSfx: 'bark_milo',
    },
  ],
  beats: [
    { type: 'face', actor: 'kandy', target: 'trigger_prop' },
    { type: 'set_cabinet_mjolnir', visible: false },
    { type: 'play_sfx', sfx: 'mjolnir_pickup' },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'carry' },
    { type: 'set_status', actor: 'kandy', label: 'Lifting Mjölnir! ⚡' },
    { type: 'wait', durationSec: 0.35 },

    {
      type: 'move_actor',
      actor: 'kandy',
      target: 'center',
      statusLabel: 'Carrying Mjölnir to center stage ⚡',
      timeoutSec: 12.0,
    },

    { type: 'face', actor: 'kandy', target: 'camera' },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'raise' },
    { type: 'set_status', actor: 'kandy', label: 'Raising Mjölnir skyward! ⚡' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [THOR_INSCRIPTION_QUOTE],
      durationSec: 3.8,
      accentOverride: '#0284c7',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 3.5 },

    { type: 'play_sfx', sfx: 'thor_thunder' },
    { type: 'set_costume', actor: 'kandy', costume: 'thor' },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'raise' },
    { type: 'set_vfx', vfx: 'thor_lightning', active: true },
    { type: 'set_status', actor: 'kandy', label: 'God of Thunder! ⚡🔨' },
    { type: 'set_awe', actor: 'audience', active: true },
    { type: 'set_status', actor: 'audience', label: 'Gazing at Thor in awe! ⚡' },
    { type: 'wait', durationSec: 0.6 },

    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'You are my hero! Even a Queen bows to the God of Thunder! ⚡👑',
        'Magnificent! Truly worthy of serving Her Majesty! ⚡👑',
        'My hero!! Though I still expect my dinner on time, Thunder God! ⚡👑',
      ],
      durationSec: 3.4,
      sfx: 'meow_rani',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.0 },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'WHOA!! You are my hero, Kandy! Best lightning show ever!! ⚡👼',
        'CAN I CHASE THE LIGHTNING?! You are my hero!! ⚡👼',
        'SO COOL!! You are my hero — bring thunder biscuits!! ⚡👼',
      ],
      durationSec: 3.4,
      sfx: 'meow_raja',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.0 },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'Okay... you are my hero. That red cape is genuinely impressive. ⚡👼',
        'HMPH. Not bad at all. Officially my hero, Thunder Kandy. ⚡👼',
        'Security team approves. You are my hero! ⚡👼',
      ],
      durationSec: 3.4,
      sfx: 'purr',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.0 },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP!! You are my hero!! Bark of Thunder!! ⚡🎀',
        'BEST HUMAN EVER!! Lightning AND a cape?! You are my hero!! ⚡🎀',
        'AWOO!! Thunder Kandy is my hero!! 10/10 worthy!! ⚡🎀',
      ],
      durationSec: 3.4,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 0.9 },

    // ---- ACTION EXTENSION: ANTICIPATION CROUCH -> SUPERHERO SKY-LEAP -> HOVER & SPIN MJÖLNIR -> ONE-KNEE SLAM! ----
    { type: 'set_pose', actor: 'kandy', pose: 'thor_crouch' },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'carry' },
    { type: 'set_status', actor: 'kandy', label: 'Bending down to launch skyward! ⚡' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'BRING ME THUNDER!! WATCH THIS LANDING, GANG!! ⚡🔨',
        'BY THE POWER OF ASGARD — INCOMING SUPERHERO LANDING!! ⚡🔨',
        'HOLD ONTO YOUR WHISKERS — THUNDER DROP!! ⚡🔨',
      ],
      durationSec: 1.45,
      accentOverride: '#0284c7',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.6 },

    { type: 'play_sfx', sfx: 'super_takeoff' },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'raise' },
    { type: 'set_pose', actor: 'kandy', pose: 'thor_flight' },
    { type: 'start_motion', actor: 'kandy', kind: 'kandy_thor_leap' },
    { type: 'set_pose', actor: 'audience', pose: 'look_up' },
    { type: 'set_status', actor: 'kandy', label: 'Soaring skyward in superhero pose! ⚡🔨' },
    { type: 'wait', durationSec: 3.05 },

    // SLAM STRAIGHT DOWN INTO ICONIC THREE-POINT ONE-KNEE SUPERHERO LANDING + SHOCKWAVE!
    {
      type: 'land_motion',
      actor: 'kandy',
      durationSec: 0.34,
      statusLabel: 'THUNDER SLAM!! ⚡',
    },
    { type: 'face', actor: 'kandy', target: 'camera' },
    { type: 'set_pose', actor: 'kandy', pose: 'superhero_knee' },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'carry' },
    { type: 'play_sfx', sfx: 'thor_slam' },
    { type: 'trigger_burst', burst: 'thor_slam', actor: 'kandy' },
    { type: 'set_pose', actor: 'audience', pose: 'none' },
    { type: 'set_status', actor: 'kandy', label: 'Superhero One-Knee Landing! ⚡🔨' },
    { type: 'wait', durationSec: 0.45 },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'WHOA!! SUPERHERO ONE-KNEE LANDING!! SO BADASS!! ⚡👼',
        '10 OUT OF 10 ON THE KNEE SLAM!! THE FLOOR SHOOK!! ⚡👼',
      ],
      durationSec: 2.8,
      sfx: 'meow_raja',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.15 },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP!! MY HERO!! BEST SUPERHERO LANDING EVER!! ⚡🎀',
        'AWOO!! HARD ON THE KNEES, WORTH IT FOR THE POSE!! ⚡🎀',
      ],
      durationSec: 2.6,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.35 },

    // Stand up smoothly & return Mjölnir to the filing cabinet
    { type: 'set_pose', actor: 'kandy', pose: 'none' },
    { type: 'set_vfx', vfx: 'thor_lightning', active: false },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'carry' },
    {
      type: 'move_actor',
      actor: 'kandy',
      target: 'trigger_prop',
      statusLabel: 'Returning Mjölnir to cabinet ⚡',
      timeoutSec: 12.0,
    },

    { type: 'face', actor: 'kandy', target: 'trigger_prop' },
    { type: 'set_status', actor: 'kandy', label: 'Setting Mjölnir down 🔨' },
    { type: 'wait', durationSec: 0.45 },
    { type: 'set_cabinet_mjolnir', visible: true },
    { type: 'set_mjolnir', actor: 'kandy', mode: 'none' },
    { type: 'set_costume', actor: 'kandy', costume: 'normal' },
    { type: 'set_awe', actor: 'audience', active: false },
    { type: 'play_sfx', sfx: 'thor_revert' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'Phew... still worthy — and the knees held up! 🔨',
        'Right then — back to normal clothes and a nice brew! 🔨',
        'Not bad for a retired superhero! 🔨',
      ],
      durationSec: 2.9,
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Still worthy! 🔨',
    rani: 'Impressed by Thor ⚡',
    raja: 'Hyped from the superhero landing! ⚡',
    billie: 'Respecting the Thunder God ⚡',
    milo: 'Wagging tail for his hero! ⚡',
  },
};

// ==================== SCENE 2: QUEEN RANI — GODDESS OF OLYMPUS (+5s ROYAL PAW-KISS TOUR!) ====================
export const RANI_GODDESS_SCENE: SetSceneDef = {
  id: 'rani_goddess',
  title: 'Goddess Rani of Olympus',
  menuLabel: '🏛️ Queen Rani — Goddess of Olympus',
  icon: '🏛️',
  leadId: 'rani',
  triggerObjectDefId: 'mjolnir_filing_cabinet',
  centerStageTile: { floor: 0, x: 17, z: 5 },
  leadGatherStatus: 'Strutting regally to Mjölnir 👑',
  leadWaitStatus: 'Waiting by Mjölnir for her devoted subjects 👑',
  leadAnticipationLines: [
    'Assemble in the Living Room, subjects! A Queen is about to show how it is REALLY done! 👑',
    'Kandy, boys, Milo — gather round! Behold true elegance at the hammer! 👑',
    'Step lively, everyone! Mount Olympus is calling your Queen! 🏛️👑',
  ],
  leadAnticipationSfx: 'meow_rani',
  gatherSubtitle: 'Subjects are finishing up and giving Goddess Rani plenty of room...',
  performingSubtitle: 'Behold the radiant Goddess Rani of Olympus!',
  cameraShot: LIVING_ROOM_OLYMPUS_SHOT,
  forceFloorMode: 'downstairs',
  audienceTracksLead: true,
  maxGatherSec: 20.0,
  autoEligible: true,
  castMarks: [
    {
      actorId: 'kandy',
      idealTile: WIDE_SPECTATOR_TILES[0],
      gatherStatus: 'Reporting for royal duty in Living Room 👑',
      readyStatus: 'Ready to admire Queen Rani 🌹',
      anticipationLines: [
        'Uh oh — Queen Rani is near Mjölnir! Give her plenty of room, lads! 👑',
        'Right you are, Your Majesty — taking my spot now! 🌹',
      ],
    },
    {
      actorId: 'raja',
      idealTile: WIDE_SPECTATOR_TILES[1],
      gatherStatus: 'Trotting over for Rani’s big moment! 👑',
      readyStatus: 'Ready to toss blossoms for Rani! 🌼',
      anticipationLines: [
        'Ooh! Rani is doing her fancy goddess trick — coming!! 🌼👼',
        'Got my flowers ready, Queen Rani!! 🌹👼',
      ],
      anticipationSfx: 'meow_raja',
    },
    {
      actorId: 'billie',
      idealTile: WIDE_SPECTATOR_TILES[2],
      gatherStatus: 'Taking position for Her Majesty 👑',
      readyStatus: 'Preparing a dignified royal bow 👼',
      anticipationLines: [
        'HMPH. When Rani summons the court, it is wiser not to be late. 👼',
        'Reporting for Olympus duty, Your Highness. 👼',
      ],
      anticipationSfx: 'meow_billie',
    },
    {
      actorId: 'milo',
      idealTile: WIDE_SPECTATOR_TILES[3],
      gatherStatus: 'Scampering to honour Queen Rani! 🎀',
      readyStatus: 'Eager to bow to Queen Rani! 🎀',
      anticipationLines: [
        'YIP!! Queen Rani wants us all in the Living Room!! Coming!! 🌹🎀',
        'Ooh, flower throwing time?! Best day ever!! 🌼🎀',
      ],
      anticipationSfx: 'bark_milo',
    },
  ],
  beats: [
    { type: 'face', actor: 'rani', target: 'trigger_prop' },
    { type: 'set_pose', actor: 'rani', pose: 'bipedal_touch' },
    { type: 'set_status', actor: 'rani', label: 'Standing tall to tap Mjölnir with her paw! 👑' },
    { type: 'play_sfx', sfx: 'olympus_chime' },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'A true Goddess need not lift brute iron... one velvet paw tap suffices! 👑✨',
        'Heavy metal is for mortals — Olympus answers a single delicate touch! 👑✨',
        'Just one royal tap... leaving the hammer right where it belongs! 👑✨',
      ],
      durationSec: 3.0,
      sfx: 'meow_rani',
    },
    { type: 'wait', durationSec: 2.2 },

    { type: 'set_pose', actor: 'rani', pose: 'none' },
    {
      type: 'move_actor',
      actor: 'rani',
      target: 'center',
      statusLabel: 'Gliding royally to center stage 👑',
      timeoutSec: 12.0,
    },

    { type: 'face', actor: 'rani', target: 'camera' },
    { type: 'play_sfx', sfx: 'olympus_fanfare' },
    { type: 'set_costume', actor: 'rani', costume: 'greek_goddess' },
    { type: 'set_scale', actor: 'rani', scale: 2.0 },
    { type: 'set_vfx', vfx: 'olympus_gold', active: true },
    { type: 'set_status', actor: 'rani', label: 'Goddess Rani of Olympus! 🏛️✨' },
    { type: 'wait', durationSec: 0.85 },

    // Devotees bow & shower 3D rose petals & beauty compliments!
    { type: 'set_pose', actor: 'audience', pose: 'bow_and_toss' },
    { type: 'set_status', actor: 'audience', label: 'Bowing & tossing flowers to Goddess Rani! 🌹' },
    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'All hail Goddess Rani — radiant beauty of Mount Olympus! 🌹🏛️',
        'Simply breathtaking, Your Divinity! Roses for the fairest Queen! 🌹🏛️',
        'That golden laurel wreath and ivory silk — pure perfection, Rani! 🌹🏛️',
      ],
      durationSec: 3.2,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.05 },
    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'WHOA!! You are HUGE and SO PRETTY, Goddess Rani!! Catch these flowers!! 🌼✨',
        'SO SHINY!! Most gorgeous sister Goddess in the whole universe!! 🌹✨',
      ],
      durationSec: 3.2,
      sfx: 'meow_raja',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.05 },
    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH... I have to admit, that Greek drape is flawless. Bowing respectfully. 🌹🏛️',
        'Truly radiant, Goddess Rani. Your coat glows like polished marble. 🌹🏛️',
      ],
      durationSec: 3.2,
      sfx: 'purr',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.05 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'Splendid petals! Now... each of my subjects shall kiss the royal paw! 🏛️👑',
        'Acceptable worship — now stand ready for your royal paw-kissing audience! 🏛️👑',
      ],
      durationSec: 3.0,
      sfx: 'meow_rani',
      accentOverride: '#d97706',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 1.0 },

    // ---- NEW +5s+ ROYAL COURT PAW-KISS PROMENADE (KANDY -> RAJA -> BILLIE -> RELUCTANT MILO!) ----
    { type: 'set_pose', actor: 'audience', pose: 'none' },

    // 1. Kandy kisses Goddess Rani's royal paw!
    {
      type: 'move_to_actor',
      actor: 'rani',
      targetActor: 'kandy',
      statusLabel: 'Extending royal paw to Kandy 👑',
      standoffMeters: 1.15,
    },
    { type: 'face', actor: 'rani', target: 'kandy' },
    { type: 'face', actor: 'kandy', target: 'rani' },
    { type: 'set_pose', actor: 'rani', pose: 'extend_paw' },
    { type: 'set_pose', actor: 'kandy', pose: 'kiss_paw' },
    { type: 'play_sfx', sfx: 'kiss_pop' },
    { type: 'trigger_burst', burst: 'paw_kiss_heart', actor: 'kandy' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'A humble kiss upon Your Divinity’s velvet paw, Goddess Rani! 💋👑',
        'Mwah! Forever at Your Majesty’s royal service! 💋🌹',
      ],
      durationSec: 2.5,
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.45 },
    { type: 'set_pose', actor: 'rani', pose: 'none' },
    { type: 'set_pose', actor: 'kandy', pose: 'none' },

    // 2. Raja kisses Goddess Rani's royal paw!
    {
      type: 'move_to_actor',
      actor: 'rani',
      targetActor: 'raja',
      statusLabel: 'Extending royal paw to Raja 👑',
      standoffMeters: 1.05,
    },
    { type: 'face', actor: 'rani', target: 'raja' },
    { type: 'face', actor: 'raja', target: 'rani' },
    { type: 'set_pose', actor: 'rani', pose: 'extend_paw' },
    { type: 'set_pose', actor: 'raja', pose: 'kiss_paw' },
    { type: 'play_sfx', sfx: 'kiss_pop' },
    { type: 'trigger_burst', burst: 'paw_kiss_heart', actor: 'raja' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'MWAH!! Best big sister Goddess paw ever!! So soft!! 💋🌼',
        'Smooch for the giant golden Goddess Rani!! 💋👼',
      ],
      durationSec: 2.5,
      sfx: 'meow_raja',
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.4 },
    { type: 'set_pose', actor: 'rani', pose: 'none' },
    { type: 'set_pose', actor: 'raja', pose: 'none' },

    // 3. Billie gives a dignified ceremonial paw-kiss!
    {
      type: 'move_to_actor',
      actor: 'rani',
      targetActor: 'billie',
      statusLabel: 'Extending royal paw to Billie 👑',
      standoffMeters: 1.05,
    },
    { type: 'face', actor: 'rani', target: 'billie' },
    { type: 'face', actor: 'billie', target: 'rani' },
    { type: 'set_pose', actor: 'rani', pose: 'extend_paw' },
    { type: 'set_pose', actor: 'billie', pose: 'kiss_paw' },
    { type: 'play_sfx', sfx: 'kiss_pop' },
    { type: 'trigger_burst', burst: 'paw_kiss_heart', actor: 'billie' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. One dignified ceremonial paw-kiss for Her Grace. 💋🛡️',
        'Respectful smooch upon the royal paw, Goddess Rani. 💋👼',
      ],
      durationSec: 2.5,
      sfx: 'purr',
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.4 },
    { type: 'set_pose', actor: 'rani', pose: 'none' },
    { type: 'set_pose', actor: 'billie', pose: 'none' },

    // 4. RELUCTANT MILO COMEDY FINALE!!
    {
      type: 'move_to_actor',
      actor: 'rani',
      targetActor: 'milo',
      statusLabel: 'Demanding a paw-kiss from Milo! 👑',
      standoffMeters: 1.05,
    },
    { type: 'face', actor: 'rani', target: 'milo' },
    { type: 'face', actor: 'milo', target: 'rani' },
    { type: 'set_pose', actor: 'rani', pose: 'extend_paw' },
    { type: 'set_startled', actor: 'milo', active: true },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'Ewww, cat cooties?! Do I REALLY have to kiss the giant Goddess paw?! 🎀😳',
        'Wait — I’m a DOG!! Can’t I just wag my tail instead?! 🎀😅',
      ],
      durationSec: 2.6,
      sfx: 'startle_yelp',
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.4 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'KISS THE ROYAL PAW, TINY DOG. 👑✨',
        'DO NOT TEST A TWO-TIMES-SIZED GODDESS, MILO. KISS THE PAW! 👑✨',
      ],
      durationSec: 2.4,
      sfx: 'meow_rani',
      accentOverride: '#d97706',
      faceTarget: 'milo',
    },
    { type: 'wait', durationSec: 1.1 },
    { type: 'set_startled', actor: 'milo', active: false },
    { type: 'set_pose', actor: 'milo', pose: 'kiss_paw' },
    { type: 'play_sfx', sfx: 'kiss_pop' },
    { type: 'trigger_burst', burst: 'paw_kiss_heart', actor: 'milo' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'BLEH!! Okay okay I kissed it!! *mwah* — cat cooties!! 🎀😝',
        'Quickest paw-kiss in Chihuahua history!! Done!! 🎀💋',
      ],
      durationSec: 2.6,
      sfx: 'bark_milo',
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.35 },
    { type: 'set_pose', actor: 'all', pose: 'none' },

    // Goddess Rani glides triumphantly back to center stage & reverts gracefully!
    {
      type: 'move_actor',
      actor: 'rani',
      target: 'center',
      statusLabel: 'Returning to center stage in triumph 👑',
      timeoutSec: 10.0,
    },
    { type: 'face', actor: 'rani', target: 'camera' },
    { type: 'play_sfx', sfx: 'olympus_revert' },
    { type: 'set_vfx', vfx: 'olympus_gold', active: false },
    { type: 'set_scale', actor: 'rani', scale: 1.0 },
    { type: 'set_costume', actor: 'rani', costume: 'normal' },
    { type: 'set_status', actor: 'rani', label: 'Returning to mortal elegance 👑' },
    { type: 'wait', durationSec: 0.95 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'Even the Chihuahua kissed the royal paw. Now back to being merely a regular Queen. 👑',
        'Being this adored is exhausting — salmon later, Kandy. 👑',
      ],
      durationSec: 2.9,
      sfx: 'purr',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.7 },
  ],
  postSceneStatus: {
    kandy: 'Sweeping up rose petals 🌹',
    rani: 'Basking in paw-kiss glory 👑',
    raja: 'Still starry-eyed over Goddess Rani 🌼',
    billie: 'Respecting Her Divinity 🏛️',
    milo: 'Wiping off royal cat cooties! 🎀',
  },
};

// ==================== SCENE 3: RAJA — LIGHTNING ZOOMIES (+5s EXTENDED + KNOCKING & RESTORING PROPS!) ====================
export const RAJA_SPEEDSTER_SCENE: SetSceneDef = {
  id: 'raja_speedster',
  title: 'Raja’s Lightning Zoomies',
  menuLabel: '⚡ Raja — Wall-Run Lightning Zoomies',
  icon: '💨',
  leadId: 'raja',
  triggerObjectDefId: 'mjolnir_filing_cabinet',
  centerStageTile: { floor: 0, x: 17, z: 5 },
  leadGatherStatus: 'Bouncing to Mjölnir at warp speed! ⚡',
  leadWaitStatus: 'Vibrating at Mjölnir — waiting for everyone! 💨',
  leadAnticipationLines: [
    'HEY EVERYONE!! Clear the floor — AND the walls — Raja’s tapping the hammer!! ⚡👼',
    'Get to your spots!! You are NOT ready for turbo lightning zoomies!! 💨👼',
    'Hold onto your mugs!! Raja is about to break the Living Room sound barrier!! ⚡👼',
  ],
  leadAnticipationSfx: 'meow_raja',
  gatherSubtitle: 'Everyone is clearing out wide before Raja hits warp speed...',
  performingSubtitle: 'Raja blazes figure-of-8s across the furniture & walls!',
  cameraShot: LIVING_ROOM_SPEEDSTER_SHOT,
  forceFloorMode: 'downstairs',
  audienceTracksLead: true,
  maxGatherSec: 20.0,
  autoEligible: true,
  castMarks: [
    {
      actorId: 'kandy',
      idealTile: WIDE_SPECTATOR_TILES[0],
      gatherStatus: 'Stepping well clear of Raja’s zoomies! 💨',
      readyStatus: 'Bracing for turbo zoomies! ⚡',
      anticipationLines: [
        'Uh oh — Raja’s eyeing Mjölnir! Guard the coffee mugs, everyone! ⚡',
        'Stand well back — Raja is charging up his lightning paws! 💨',
      ],
    },
    {
      actorId: 'rani',
      idealTile: WIDE_SPECTATOR_TILES[1],
      gatherStatus: 'Moving out of Raja’s chaotic path 👑',
      readyStatus: 'Shielding her tiara from drafts 👑',
      anticipationLines: [
        'Oh heavens — not hyper-speed zoomies again, Raja! 👑',
        'Do NOT disturb my fur as you whizz past, little brother! 👑',
      ],
      anticipationSfx: 'meow_rani',
    },
    {
      actorId: 'billie',
      idealTile: WIDE_SPECTATOR_TILES[2],
      gatherStatus: 'Securing the perimeter for Raja’s sprint 👼',
      readyStatus: 'Monitoring warp-speed tabby 👼',
      anticipationLines: [
        'HMPH. Someone check the structural integrity of the walls. 👼',
        'Standing well clear of the blur. Go on then, Raja. 👼',
      ],
      anticipationSfx: 'meow_billie',
    },
    {
      actorId: 'milo',
      idealTile: WIDE_SPECTATOR_TILES[3],
      gatherStatus: 'Scampering to cheer on best pal Raja! 🎀',
      readyStatus: 'Ready for the ultimate tag show! 🎀',
      anticipationLines: [
        'YIP!! GO RAJA GO!! Fastest best pal in the whole world!! 💨🎀',
        'WOOF!! Zoomies time!! Let’s see the wall-run!! ⚡🎀',
      ],
      anticipationSfx: 'bark_milo',
    },
  ],
  beats: [
    { type: 'face', actor: 'raja', target: 'trigger_prop' },
    { type: 'set_pose', actor: 'raja', pose: 'bipedal_touch' },
    { type: 'set_status', actor: 'raja', label: 'Zapping Mjölnir with a turbo paw tap! ⚡' },
    { type: 'play_sfx', sfx: 'speedster_zap' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'BOOP!! OOOOH — TINGLY LIGHTNING PAWS!! ENGAGING TURBO ZOOMIES!! ⚡💨',
        'ONE TAP AND I CAN SEE THROUGH TIME!! CATCH ME IF YOU CAN!! ⚡💨',
        'TURBO CHARGED!! SOFA, DESK, WALLS — HERE I COME!! ⚡💨',
      ],
      durationSec: 2.6,
      sfx: 'meow_raja',
    },
    { type: 'wait', durationSec: 1.8 },

    { type: 'set_pose', actor: 'raja', pose: 'none' },
    {
      type: 'move_actor',
      actor: 'raja',
      target: 'center',
      statusLabel: 'Revving up at center stage! 💨',
      timeoutSec: 10.0,
    },
    { type: 'play_sfx', sfx: 'speedster_zap' },
    { type: 'set_costume', actor: 'raja', costume: 'speedster' },
    { type: 'set_pose', actor: 'raja', pose: 'speed_run' },
    { type: 'set_vfx', vfx: 'raja_speed', active: true },
    { type: 'start_motion', actor: 'raja', kind: 'raja_wall_figure8' },
    { type: 'set_status', actor: 'raja', label: 'WALL-RUNNING FIGURE-OF-8s!! ⚡💨' },
    { type: 'set_awe', actor: 'audience', active: true },
    { type: 'set_status', actor: 'audience', label: 'Heads spinning watching Raja blur! 💨' },
    // ==================== FIRST HALF: FORWARD FIGURE-OF-8 — KNOCK PROPS & IGNITE PICTURES / TRADING CARD DISPLAYS! ====================
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    { type: 'wait', durationSec: 0.45 },

    // Forward Pass 1 — Knocks Coffee Table props & ignites West Wall Kraven Pictures + 3 Trading Card Displays!
    { type: 'knock_scene_props', surfaceDefIds: ['rustic_iron_coffee_table'] },
    { type: 'play_sfx', sfx: 'prop_knock' },
    { type: 'wait', durationSec: 0.65 },
    { type: 'set_vfx', vfx: 'raja_flames_1', active: true },
    { type: 'play_sfx', sfx: 'fire_ignite' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'OI!! MY COFFEE MUG WENT FLYING — AND HE SET MY COMIC PICTURES & TRADING CARD DISPLAYS ON FIRE!! 🔥⚡',
        'BLIMEY!! SPEEDSTER SPARKS ALL OVER THE KRAVEN PICTURES AND MARVEL CARD CASES!! 🔥💨',
      ],
      durationSec: 3.1,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.55 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },

    // Forward Pass 2 — Ignites North Stair Corner Trading Card Displays!
    { type: 'set_vfx', vfx: 'raja_flames_2', active: true },
    { type: 'play_sfx', sfx: 'fire_ignite' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. Both stair-corner trading card displays just caught fire. Mach 2 tabby confirmed. 🔥👼',
        'Security alert — trading card cabinets smoking! Someone slow Raja down! 🔥👼',
      ],
      durationSec: 3.0,
      sfx: 'meow_billie',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.65 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },

    // Forward Pass 3 — Ignites NE Pet Portrait Gallery Pictures & knocks Monitor Desk mug flying!
    { type: 'set_vfx', vfx: 'raja_flames_3', active: true },
    { type: 'play_sfx', sfx: 'fire_ignite' },
    { type: 'wait', durationSec: 0.55 },
    { type: 'knock_scene_props', surfaceDefIds: ['pc_pedestal_desk'] },
    { type: 'play_sfx', sfx: 'prop_knock' },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'HE SET MY PET PORTRAIT GALLERY PICTURES ABLAZE AND LAUNCHED THE DESK MUG!! PUT THEM OUT, RAJA!! 🔥👑',
        'MY FRAMED ROYAL PORTRAITS ARE ON FIRE!! TURN AROUND RIGHT THIS SECOND!! 🔥👑',
      ],
      durationSec: 3.1,
      sfx: 'meow_rani',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.85 },

    // ==================== SECOND HALF: EXACT REVERSE PATH — PUTTING THINGS BACK & EXTINGUISHING FIRES IN REVERSE ORDER! ====================
    { type: 'play_sfx', sfx: 'speedster_zap' },
    { type: 'start_motion', actor: 'raja', kind: 'raja_wall_figure8_reverse' },
    { type: 'set_status', actor: 'raja', label: 'REVERSE SPEED-FORCE — FIXING EVERYTHING!! ⚡🔄' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'WHOA — TOO HOT!! ENGAGING SPEED-FORCE REVERSE!! RUNNING IT BACKWARDS TO FIX EVERYTHING!! ⚡🔄',
        'REVERSING THE WHOLE ROUTE!! PUTTING EVERY MUG BACK & BLOWING EVERY FIRE OUT!! ⚡🔄',
      ],
      durationSec: 2.9,
      sfx: 'meow_raja',
    },
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    { type: 'wait', durationSec: 1.1 },

    // Reverse Step 1 — Retraces PC Desk first: snaps desk mug right back onto the Monitor Desk!
    { type: 'restore_scene_props', surfaceDefIds: ['pc_pedestal_desk'] },
    { type: 'play_sfx', sfx: 'item_drop' },
    { type: 'wait', durationSec: 0.7 },

    // Reverse Step 2 — Retraces NE Pet Portrait Gallery Pictures: extinguishes Stage 3 flames with steam puffs!
    { type: 'set_vfx', vfx: 'raja_flames_3', active: false },
    { type: 'play_sfx', sfx: 'fire_extinguish' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP!! HE’S RUNNING THE WHOLE PATH BACKWARDS!! DESK MUG BACK & PET PICTURES OUT!! ⚡🔄🎀',
        'WHOA!! BEST PAL RAJA JUST WOOSHED THE PET PORTRAITS COOL IN REVERSE!! WOOF!! 💨🎀',
      ],
      durationSec: 3.0,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.55 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },

    // Reverse Step 3 — Retraces North Stair Corner Trading Card Displays: extinguishes Stage 2 flames with steam puffs!
    { type: 'set_vfx', vfx: 'raja_flames_2', active: false },
    { type: 'play_sfx', sfx: 'fire_extinguish' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'NO WAY!! He’s rewinding his exact trail — the stair-corner card displays are spotless!! 😂⚡',
        'Look at him go backwards along the walls — putting every fire out one by one!! 😂💨',
      ],
      durationSec: 2.9,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.6 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },

    // Reverse Step 4 — Retraces West Wall Trading Card Displays & Kraven Comic Pictures: extinguishes Stage 1 flames!
    { type: 'set_vfx', vfx: 'raja_flames_1', active: false },
    { type: 'play_sfx', sfx: 'fire_extinguish' },
    { type: 'wait', durationSec: 1.1 },

    // Reverse Step 5 — Retraces Coffee Table last: snaps Coffee Table mug, ashtray & cigarettes right back!
    { type: 'restore_scene_props', surfaceDefIds: ['rustic_iron_coffee_table'] },
    { type: 'play_sfx', sfx: 'item_drop' },
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    { type: 'wait', durationSec: 0.75 },

    // Screeching smooth skid-stop back at Center Stage + safety restore guarantee!
    { type: 'play_sfx', sfx: 'speed_stop' },
    {
      type: 'land_motion',
      actor: 'raja',
      durationSec: 0.7,
      statusLabel: 'Screeching to a heroic halt! 💨',
    },
    { type: 'set_vfx', vfx: 'raja_speed', active: false },
    { type: 'set_pose', actor: 'all', pose: 'none' },
    { type: 'set_awe', actor: 'audience', active: false },
    { type: 'face', actor: 'raja', target: 'camera' },
    { type: 'restore_scene_props' },
    { type: 'set_costume', actor: 'raja', costume: 'normal' },
    { type: 'play_sfx', sfx: 'thor_revert' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'PHEW!! Ran the whole route in reverse — every picture & card display cool, and all your mugs back! Biscuits? 👼⚡',
        'TA-DA!! Forward chaos, reverse tidy-up — pictures spotless, cards mint, and a new house lap record! 👼💨',
      ],
      durationSec: 3.1,
      sfx: 'meow_raja',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Relieved his mugs snapped right back! ☕',
    rani: 'Smoothing her ruffled royal fur 👑',
    raja: 'World-record zoomies champion! ⚡',
    billie: 'Inspecting wall paw-prints 👼',
    milo: 'Pumped up from Raja’s speed run! 🎀',
  },
};

// ==================== SCENE 4: BILLIE — COMMANDER SECURITY VS. GINGER INTRUDER! (FULL ACTION-COMEDY REWORK!) ====================
export const BILLIE_GUARDIAN_SCENE: SetSceneDef = {
  id: 'billie_guardian',
  title: 'Commander Billie vs. Ginger Intruder',
  menuLabel: '🛡️ Billie — Security Commander Takedown',
  icon: '🛡️',
  leadId: 'billie',
  triggerObjectDefId: 'mjolnir_filing_cabinet',
  centerStageTile: { floor: 0, x: 17, z: 5 },
  leadGatherStatus: 'Marching solemnly to Mjölnir 🛡️',
  leadWaitStatus: 'Waiting at Mjölnir for full household roll-call 🛡️',
  leadAnticipationLines: [
    'HMPH. Attention, household. Initiating full Living Room security sweep at Mjölnir. 🛡️',
    'All personnel to the Living Room. Commander Billie is activating the defence dome. 🛡️',
    'Form up cleanly — my whiskers tell me an intruder is sniffing near the house. 🛡️👼',
  ],
  leadAnticipationSfx: 'meow_billie',
  gatherSubtitle: 'Everyone is reporting to the Living Room for Commander Billie’s sweep...',
  performingSubtitle: 'Commander Billie activates the Security Dome — RED ALERT!!',
  cameraShot: LIVING_ROOM_SHIELD_SHOT,
  forceFloorMode: 'downstairs',
  audienceTracksLead: true,
  maxGatherSec: 20.0,
  autoEligible: true,
  castMarks: [
    {
      actorId: 'kandy',
      idealTile: WIDE_SPECTATOR_TILES[0],
      gatherStatus: 'Reporting for Billie’s security roll-call 🛡️',
      readyStatus: 'Standing by for Commander Billie 🛡️',
      anticipationLines: [
        'Uh oh — Billie’s in full Security Chief mode! Best report in! 🛡️',
        'Yes sir, Commander Billie — heading to my post! 🛡️',
      ],
    },
    {
      actorId: 'rani',
      idealTile: WIDE_SPECTATOR_TILES[1],
      gatherStatus: 'Attending royal security briefing 👑',
      readyStatus: 'Evaluating Billie’s security protocol 👑',
      anticipationLines: [
        'A Queen appreciates diligent castle security. Proceed, Billie. 👑',
        'Keep that sneaky ginger cat miles from my palace, Billie! 👑',
      ],
      anticipationSfx: 'meow_rani',
    },
    {
      actorId: 'raja',
      idealTile: WIDE_SPECTATOR_TILES[2],
      gatherStatus: 'Trotting over for Billie’s security show! 🛡️',
      readyStatus: 'Excited to see Billie’s glowing visor! 👼',
      anticipationLines: [
        'WHOA!! Billie’s turning on the security dome!! Coming!! 🛡️👼',
        'Wait for me, Commander Billie — I promise I was good!! 👼',
      ],
      anticipationSfx: 'meow_raja',
    },
    {
      actorId: 'milo',
      idealTile: WIDE_SPECTATOR_TILES[3],
      gatherStatus: 'Scampering to attention for Billie! 🎀',
      readyStatus: 'Ready to salute Commander Billie! 🎀',
      anticipationLines: [
        'YIP!! Security inspection!! I didn’t touch the cat bowls, I promise!! 🛡️🎀',
        'Reporting for duty, Commander Billie!! WOOF!! 🎀',
      ],
      anticipationSfx: 'bark_milo',
    },
  ],
  beats: [
    // 1. Billie taps Mjölnir solemnly (leaving hammer on cabinet!)
    { type: 'face', actor: 'billie', target: 'trigger_prop' },
    { type: 'set_pose', actor: 'billie', pose: 'bipedal_touch' },
    { type: 'set_status', actor: 'billie', label: 'Authorising defence grid via Mjölnir 🛡️' },
    { type: 'play_sfx', sfx: 'security_alert' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. Biometric paw-print confirmed. Unlocking Level-10 House Defence Grid. 🛡️',
        'One tactical tap. Hammer stays secured; Commander protocol online. 🛡️',
      ],
      durationSec: 2.7,
      sfx: 'meow_billie',
    },
    { type: 'wait', durationSec: 1.9 },

    // 2. Commander Billie strides to center stage & deploys holographic Shield Dome!
    { type: 'set_pose', actor: 'billie', pose: 'none' },
    {
      type: 'move_actor',
      actor: 'billie',
      target: 'center',
      statusLabel: 'Marching to command center 🛡️',
      timeoutSec: 12.0,
    },
    { type: 'face', actor: 'billie', target: 'camera' },
    { type: 'play_sfx', sfx: 'shield_activate' },
    { type: 'set_costume', actor: 'billie', costume: 'security_commander' },
    { type: 'set_security', actor: 'billie', active: true },
    { type: 'set_vfx', vfx: 'billie_shield', active: true },
    { type: 'set_status', actor: 'billie', label: 'SUPREME SECURITY COMMANDER! 🛡️' },
    { type: 'play_sfx', sfx: 'radar_ping' },
    { type: 'wait', durationSec: 1.0 },

    // 3. SUDDEN RED ALERT!! GINGER INTRUDER CAT BREACHES THE LIVING ROOM!!
    { type: 'set_vfx', vfx: 'billie_red_alert', active: true },
    { type: 'play_sfx', sfx: 'red_alert' },
    { type: 'start_motion', actor: 'ginger', kind: 'ginger_intrude' },
    { type: 'face', actor: 'billie', target: 'ginger' },
    { type: 'set_status', actor: 'billie', label: 'CODE ORANGE: GINGER INTRUDER!! 🚨🛡️' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'WAIT A SECOND... RED ALERT!! GINGER INTRUDER BREACHING THE LIVING ROOM!! 🚨🛡️',
        'CODE ORANGE!! UNAUTHORIZED MARMALADE TRESPASSER DETECTED!! 🚨🛡️',
      ],
      durationSec: 2.8,
      accentOverride: '#dc2626',
      sfx: 'security_alert',
      faceTarget: 'ginger',
    },
    { type: 'wait', durationSec: 1.35 },
    {
      type: 'say_pool',
      actor: 'ginger',
      lines: [
        'Ooh, shiny red alarm lights! Bet you’re hiding the fancy salmon biscuits in here! 🐱😏',
        'Hehe, snuck straight past the cat flap! Don’t mind if I help myself! 🐱😏',
      ],
      durationSec: 2.7,
      sfx: 'meow_ginger',
      faceTarget: 'billie',
    },
    { type: 'wait', durationSec: 1.45 },

    // 4. TRACTOR-BEAM CONTAINMENT CAPTURE!! Lifts Ginger 1.15m in the air spinning helplessly!!
    { type: 'play_sfx', sfx: 'tractor_beam' },
    { type: 'set_vfx', vfx: 'billie_capture', active: true },
    { type: 'set_startled', actor: 'ginger', active: true },
    { type: 'start_motion', actor: 'ginger', kind: 'ginger_captured_spin' },
    { type: 'set_status', actor: 'billie', label: 'Engaging Tractor-Beam Containment Cage! 🛡️' },
    { type: 'set_pose', actor: 'audience', pose: 'salute' },
    { type: 'set_awe', actor: 'audience', active: true },
    { type: 'set_status', actor: 'audience', label: 'Cheering Commander Billie’s takedown! 🫡' },
    {
      type: 'say_pool',
      actor: 'ginger',
      lines: [
        'WHOA!! HEY!! PUT ME DOWN!! THIS FORCEFIELD BUBBLE IS MAKING ME DIZZY!! 🐱😱',
        'MEOW!! ABORT MISSION!! I DON’T EVEN WANT THE BISCUITS ANYMORE!! 🐱😱',
      ],
      durationSec: 3.1,
      sfx: 'startle_yelp',
    },
    { type: 'wait', durationSec: 1.65 },
    { type: 'play_sfx', sfx: 'radar_ping' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'YES COMMANDER BILLIE!! CAUGHT HIM RED-PAWED IN THE TRACTOR BEAM!! 🫡😂',
        'HAHAHA!! Look at that cheeky ginger cat spinning in mid-air!! Go Billie!! 🫡🛡️',
      ],
      durationSec: 3.0,
      faceTarget: 'ginger',
    },
    { type: 'wait', durationSec: 1.5 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'SPLENDID WORK, COMMANDER!! Fling that marmalade trespasser straight over the fence!! 👑😂',
        'Ha! Floating in a glowing bubble like a naughty tangerine! Bravo, Billie! 👑🛡️',
      ],
      durationSec: 3.0,
      sfx: 'meow_rani',
      faceTarget: 'ginger',
    },
    { type: 'wait', durationSec: 1.5 },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'BWAHAHAHA!! FLOATING GINGER CAT CAGE!! BEST SECURITY CHIEF EVER!! 👼🤣',
        'SPIN HIM FASTER, COMMANDER BILLIE!! NO STEALING OUR BOWLS!! 🛡️👼',
      ],
      durationSec: 3.0,
      sfx: 'meow_raja',
      faceTarget: 'ginger',
    },
    { type: 'wait', durationSec: 1.5 },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP YIP!! BARK AT THE FLOATING INTRUDER!! GOTCHA!! 🎀😂',
        'WOOF!! Deputy Security Dog approves this tractor beam 1000%!! 🫡🎀',
      ],
      durationSec: 2.9,
      sfx: 'bark_milo',
      faceTarget: 'ginger',
    },
    { type: 'wait', durationSec: 1.5 },

    // 5. TACTICAL EJECTION!! Whooshes Ginger straight back out of the Living Room!
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. INTRUDER CONTAINED. INITIATING TACTICAL EJECTION — GOOD DAY. 🛡️',
        'NO UNAUTHORIZED SNACKING ON MY WATCH. BEAMING INTRUDER BACK TO THE GARDEN! 🛡️',
      ],
      durationSec: 2.9,
      accentOverride: '#0284c7',
      faceTarget: 'ginger',
    },
    { type: 'wait', durationSec: 1.05 },
    { type: 'play_sfx', sfx: 'tractor_yeet' },
    { type: 'start_motion', actor: 'ginger', kind: 'ginger_eject' },
    {
      type: 'say_pool',
      actor: 'ginger',
      lines: ['WHOOOOOOAAAAA — I’M LEAVING!! SORRY COMMANDER BILLIE!! 🐱💨'],
      durationSec: 2.0,
      sfx: 'meow_ginger',
    },
    { type: 'wait', durationSec: 1.0 },
    { type: 'set_vfx', vfx: 'billie_capture', active: false },
    { type: 'set_vfx', vfx: 'billie_red_alert', active: false },
    { type: 'set_vfx', vfx: 'ginger_visible', active: false },
    { type: 'face', actor: 'billie', target: 'camera' },
    { type: 'play_sfx', sfx: 'radar_ping' },
    { type: 'wait', durationSec: 0.6 },

    // 6. Victorious Stand Down!
    { type: 'play_sfx', sfx: 'shield_deactivate' },
    { type: 'set_vfx', vfx: 'billie_shield', active: false },
    { type: 'set_security', actor: 'billie', active: false },
    { type: 'set_awe', actor: 'audience', active: false },
    { type: 'set_pose', actor: 'all', pose: 'none' },
    { type: 'set_costume', actor: 'billie', costume: 'normal' },
    { type: 'set_status', actor: 'billie', label: 'Threat neutralized — house secure 🛡️' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. Threat neutralized. Perimeter 100% secure. Carry on, everyone. 🛡️',
        'Another ginger intruder dealt with before tea. Dismissed. 🛡️👼',
      ],
      durationSec: 3.0,
      sfx: 'purr',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Still laughing at the floating ginger cat! 😂',
    rani: 'Delighted with Commander Billie’s ejection 👑',
    raja: 'Hyped over the tractor beam! 🛡️',
    billie: 'Ginger intruder neutralized 🛡️',
    milo: 'Proud Deputy Security Dog! 🎀',
  },
};

// ==================== SCENE 5: MILO — SUPER MILO 2m FLIGHT & LASER-EYES ROASTING RANI!! ====================
export const MILO_SUPERDOG_SCENE: SetSceneDef = {
  id: 'milo_superdog',
  title: 'Super Milo Takes Flight!',
  menuLabel: '🦸 Milo — Super Milo 2m Flight & Lasers',
  icon: '🦸',
  leadId: 'milo',
  triggerObjectDefId: 'mjolnir_filing_cabinet',
  centerStageTile: { floor: 0, x: 17, z: 5 },
  leadGatherStatus: 'Scampering excitedly to Mjölnir! 🦸',
  leadWaitStatus: 'Wagging tail at Mjölnir — waiting for everyone! 🦸🎀',
  leadAnticipationLines: [
    'YIP YIP!! EVERYBODY COME WATCH!! Milo is going to touch the magic hammer!! 🦸🎀',
    'WOOF!! Assemble in the Living Room — Super Milo is cleared for takeoff!! 🦸🎀',
    'Come quick, Kandy and cats!! Look up in the sky — it’s Super Milo time!! 🦸🎀',
  ],
  leadAnticipationSfx: 'bark_milo',
  gatherSubtitle: 'Everyone is clearing the airspace for Super Milo...',
  performingSubtitle: 'Super Milo soars 2 meters high — watch out for those laser eyes!',
  cameraShot: LIVING_ROOM_FLIGHT_SHOT,
  forceFloorMode: 'downstairs',
  audienceTracksLead: true,
  maxGatherSec: 20.0,
  autoEligible: true,
  castMarks: [
    {
      actorId: 'kandy',
      idealTile: WIDE_SPECTATOR_TILES[0],
      gatherStatus: 'Clearing the Living Room runway for Milo! 🦸',
      readyStatus: 'Watching little Milo at Mjölnir 🎀',
      anticipationLines: [
        'Aww, look at Milo trotting over to Mjölnir! Give him runway space, everyone! 🦸',
        'Cleared for takeoff, little lad — let’s see what you’ve got! 🎀',
      ],
    },
    {
      actorId: 'rani',
      idealTile: WIDE_SPECTATOR_TILES[1],
      gatherStatus: 'Taking an amused viewing spot for Milo 👑',
      readyStatus: 'Curious what the tiny dog will do 👑',
      anticipationLines: [
        'Hmph. Let us see what a Chihuahua with a bow tie can do with Mjölnir. 👑',
        'Standing back nicely — do try not to trip over your ears, Milo! 👑',
      ],
      anticipationSfx: 'meow_rani',
    },
    {
      actorId: 'raja',
      idealTile: WIDE_SPECTATOR_TILES[2],
      gatherStatus: 'Bouncing into position to cheer Milo! 👼',
      readyStatus: 'Cheering for best pal Milo! 🦸',
      anticipationLines: [
        'YEAH MILO!! Go best pal!! Touch the hammer!! 🦸👼',
        'WOOHOO!! Best pal showtime — I got the best seat!! 👼',
      ],
      anticipationSfx: 'meow_raja',
    },
    {
      actorId: 'billie',
      idealTile: WIDE_SPECTATOR_TILES[3],
      gatherStatus: 'Clearing airspace for Milo 👼',
      readyStatus: 'Standing by as flight control 👼',
      anticipationLines: [
        'HMPH. Living Room airspace cleared for tiny dog operations. 👼',
        'Standing well back. Let’s see this, Milo. 👼',
      ],
      anticipationSfx: 'meow_billie',
    },
  ],
  beats: [
    { type: 'face', actor: 'milo', target: 'trigger_prop' },
    { type: 'set_pose', actor: 'milo', pose: 'bipedal_touch' },
    { type: 'set_status', actor: 'milo', label: 'Booping Mjölnir with his tiny paw! 🦸' },
    { type: 'play_sfx', sfx: 'olympus_chime' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'BOOP!! YIP YIP!! WHOA — MY EARS ARE FLOATING!! UP, UP AND AWAY!! 🦸🎀',
        'ONE TINY PAW TAP!! SUPER MILO POWERS ACTIVATED!! WOOF!! 🦸🎀',
        'TA-DA!! Leave the heavy hammer there — I’m taking to the skies!! 🦸🎀',
      ],
      durationSec: 2.8,
      sfx: 'bark_milo',
    },
    { type: 'wait', durationSec: 1.9 },

    { type: 'set_pose', actor: 'milo', pose: 'none' },
    {
      type: 'move_actor',
      actor: 'milo',
      target: 'center',
      statusLabel: 'Trotting to launch pad! 🦸',
      timeoutSec: 10.0,
    },
    { type: 'face', actor: 'milo', target: 'camera' },
    { type: 'play_sfx', sfx: 'super_takeoff' },
    { type: 'set_costume', actor: 'milo', costume: 'superdog' },
    { type: 'set_pose', actor: 'milo', pose: 'super_fly' },
    { type: 'set_vfx', vfx: 'milo_flight', active: true },
    { type: 'start_motion', actor: 'milo', kind: 'milo_flight_2m' },
    { type: 'set_status', actor: 'milo', label: 'SUPER MILO SOARING 2m HIGH!! 🦸✨' },
    { type: 'set_pose', actor: 'audience', pose: 'look_up' },
    { type: 'set_awe', actor: 'audience', active: true },
    { type: 'set_status', actor: 'audience', label: 'Gazing 2m up at Super Milo! 🦸' },
    { type: 'wait', durationSec: 1.25 },

    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'WHOA!! LOOK AT HIM GO — TWO METERS UP!! FLYING SUPER MILO!! 🦸✨',
        'UNBELIEVABLE!! A flying Chihuahua with a red cape!! Go on, Milo!! 🦸✨',
      ],
      durationSec: 3.2,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.45 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'A FLYING CHIHUAHUA TWO METERS ABOVE MY LIVING ROOM?! ...Okay, genuinely impressive! 👑🦸',
        'Look at that little crimson cape fluttering up there! Bravo, Super Milo! 👑✨',
      ],
      durationSec: 3.2,
      sfx: 'meow_rani',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.45 },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'BEST PAL!! YOU CAN FLY!! TWO METERS HIGH!! TEACH ME NEXT!! 🦸👼',
        'WHOA!! SUPER MILO OVERHEAD!! Best tag partner in the ENTIRE GALAXY!! 👼✨',
      ],
      durationSec: 3.2,
      sfx: 'meow_raja',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.45 },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH... Airspace officially patrolled at two meters altitude. Respect, Super Milo. 🦸👼',
        'Okay, a flying dog in a bow tie was NOT in the security manual. Ten out of ten. 🛡️👼',
      ],
      durationSec: 3.2,
      sfx: 'purr',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.3 },

    // ---- NEW +5s+ FINALE: SUPER MILO SWOOPS TO CENTER & FIRES TWIN RED LASER EYES ROASTING RANI TO A CRISP!! ----
    {
      type: 'start_motion',
      actor: 'milo',
      kind: 'milo_hover_aim',
      aimTargetActor: 'rani',
    },
    { type: 'set_status', actor: 'milo', label: 'Hovering at center — CHARGING LASER EYES!! 🔥🦸' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'WAIT!! I’VE GOT ONE MORE SUPERPOWER — LASER EYES!! OOPS, DON’T SNEEZE!! 🦸🔥',
        'SUPER MILO HEAT VISION ACTIVATING!! Uh oh... ACCHOOOO!! 🦸🔥',
      ],
      durationSec: 2.3,
      sfx: 'bark_milo',
    },
    { type: 'wait', durationSec: 1.2 },

    // ZAP!! TWIN BLAZING CRIMSON EYE-LASER BEAMS STRAIGHT ONTO QUEEN RANI!!
    { type: 'set_vfx', vfx: 'milo_laser', active: true },
    { type: 'play_sfx', sfx: 'laser_fire' },
    { type: 'set_status', actor: 'milo', label: 'FIRING TWIN LASER EYES!! 🔥👀' },
    { type: 'wait', durationSec: 0.85 },

    // POOF!! QUEEN RANI TURNS SMOKING CHARCOAL CARTOON-CRISP!!
    { type: 'set_vfx', vfx: 'milo_laser', active: false },
    { type: 'play_sfx', sfx: 'crisp_poof' },
    { type: 'set_costume', actor: 'rani', costume: 'toasted_crisp' },
    { type: 'set_pose', actor: 'audience', pose: 'none' },
    { type: 'set_awe', actor: 'audience', active: false },
    { type: 'set_startled', actor: 'rani', active: true },
    { type: 'set_status', actor: 'rani', label: 'TOASTED INTO A SMOKING CRISP!! 🔥💨' },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'EXCUSE ME?! DID THAT TINY BOW-TIE CHIHUAHUA JUST TOAST HER MAJESTY INTO A BURNT CRUMPET?! 👑🔥💨',
        'UNBELIEVABLE!! MY GORGEOUS TORTIE COAT IS CHARCOAL!! MY TIARA IS SMOKING!! 👑🔥💨',
        'YOU LITTLE MENACE!! I SMELL LIKE BURNT TOAST!! YOU ARE SO IN TROUBLE!! 👑🔥💨',
      ],
      durationSec: 3.6,
      sfx: 'meow_rani',
      accentOverride: '#334155',
      faceTarget: 'milo',
    },
    { type: 'wait', durationSec: 1.55 },
    { type: 'set_startled', actor: 'rani', active: false },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'OH NO — HE CRISPED THE QUEEN!! Run for your life, Super Milo!! 😂🔥',
        'BWAHAHA!! Look at Rani’s crooked smoking tiara!! Sorry Your Majesty!! 😂💨',
      ],
      durationSec: 3.0,
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.4 },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'BWAHAHAHA!! CRISPY RANI!! DON’T LOOK AT ME, I’M NOT LAUGHING!! 😂💨',
        'WHOA!! EXTRA-CRISPY BIG SISTER!! Best laser eyes EVER, Milo!! 😂🔥',
      ],
      durationSec: 3.0,
      sfx: 'meow_raja',
      faceTarget: 'rani',
    },
    { type: 'wait', durationSec: 1.3 },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'OOPS!! Hehe... laser eyes slipped!! Sorry Queen Rani!! Coming down now!! 🦸🎀😅',
        'YIP!! Didn’t mean to toast you, Queen Rani!! Superhero landing time!! 🦸🎀😅',
      ],
      durationSec: 2.8,
      sfx: 'bark_milo',
    },
    { type: 'wait', durationSec: 0.9 },

    // Smooth touchdown for Super Milo + Queen Rani puffs cleanly BACK TO NORMAL with choice final words!
    {
      type: 'land_motion',
      actor: 'milo',
      durationSec: 1.05,
      statusLabel: 'Swooping down for a superhero landing! 🦸',
    },
    { type: 'play_sfx', sfx: 'super_land' },
    { type: 'set_vfx', vfx: 'milo_flight', active: false },
    { type: 'set_pose', actor: 'all', pose: 'none' },
    { type: 'face', actor: 'milo', target: 'camera' },
    { type: 'set_costume', actor: 'milo', costume: 'normal' },

    // Rani shakes off all the charcoal soot in a royal sparkle puff -> 100% back to normal!
    { type: 'set_costume', actor: 'rani', costume: 'normal' },
    { type: 'play_sfx', sfx: 'olympus_chime' },
    { type: 'set_status', actor: 'rani', label: 'Back to spotless royalty — plotting revenge 👑😤' },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'HMPH!! Soot shaken off — spotless once more! Sleep with ONE eye open tonight, Milo!! 👑😤',
        'Back to perfection! And Kandy, I demand double salmon for emotional laser damages!! 👑😤',
        'Consider your bow tie on thin ice, Super Milo!! ...Though the flying was decent. 👑😤',
      ],
      durationSec: 3.4,
      sfx: 'meow_rani',
      faceTarget: 'milo',
    },
    { type: 'wait', durationSec: 1.45 },
  ],
  postSceneStatus: {
    kandy: 'Still crying laughing over crispy Rani! 😂',
    rani: 'Spotless again — eyeing Milo suspiciously 👑😤',
    raja: 'Giggling about extra-crispy Rani 😂',
    billie: 'Updating house laser-safety policy 🛡️',
    milo: 'Super Milo — hero of the skies! 🦸🎀',
  },
};

export const HAMMER_SCENES: readonly SetSceneDef[] = [
  KANDY_THOR_SCENE,
  RANI_GODDESS_SCENE,
  RAJA_SPEEDSTER_SCENE,
  BILLIE_GUARDIAN_SCENE,
  MILO_SUPERDOG_SCENE,
];
