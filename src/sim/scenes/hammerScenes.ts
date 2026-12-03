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
 * Frames all 4 wide spectators, the Mjölnir filing cabinet, Raja's walls/furniture, and Milo's 2m flight!
 */
export const LIVING_ROOM_THOR_SHOT: StageCameraShot = {
  position: { x: 8.75, y: 5.45, z: 12.65 },
  target: { x: 8.75, y: 1.2, z: 2.95 },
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
  position: { x: 8.75, y: 5.45, z: 12.65 },
  target: { x: 8.75, y: 1.15, z: 2.95 },
  lockControls: true,
};

export const LIVING_ROOM_FLIGHT_SHOT: StageCameraShot = {
  position: { x: 8.75, y: 5.8, z: 13.15 },
  target: { x: 8.75, y: 1.52, z: 2.95 },
  lockControls: true,
};

// ==================== SCENE 1: KANDY — THE POWER OF THOR ====================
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
      durationSec: 3.5,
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
      durationSec: 3.5,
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
      durationSec: 3.5,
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
      durationSec: 3.5,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.6 },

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
        'Phew... still worthy. 🔨',
        'Right then — back to normal clothes and a nice brew! 🔨',
        'Not bad for a quiet afternoon in the Living Room! 🔨',
      ],
      durationSec: 2.9,
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Still worthy! 🔨',
    rani: 'Impressed by Thor ⚡',
    raja: 'Hyped from the lightning! ⚡',
    billie: 'Respecting the Thunder God ⚡',
    milo: 'Wagging tail for his hero! ⚡',
  },
};

// ==================== SCENE 2: QUEEN RANI — GODDESS OF OLYMPUS ====================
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
    { type: 'wait', durationSec: 2.3 },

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
      durationSec: 3.4,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.15 },
    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'WHOA!! You are HUGE and SO PRETTY, Goddess Rani!! Catch these flowers!! 🌼✨',
        'SO SHINY!! Most gorgeous sister Goddess in the whole universe!! 🌹✨',
        'Even the sunshine is jealous of your sparkle, Goddess Rani!! 🌼✨',
      ],
      durationSec: 3.4,
      sfx: 'meow_raja',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.15 },
    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH... I have to admit, that Greek drape is flawless. Bowing respectfully. 🌹🏛️',
        'Truly radiant, Goddess Rani. Your coat glows like polished marble. 🌹🏛️',
        'Ten out of ten divinity. Accept these blossoms, Your Grace. 🌼🏛️',
      ],
      durationSec: 3.4,
      sfx: 'purr',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.15 },
    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP!! Pretty Goddess Rani!! So tall, so golden, so gorgeous!! 🌹🎀',
        'Throwing ALL the flowers for the prettiest Queen of Olympus!! WOOF!! 🌼🎀',
        'Bow-wow-bowing to Your Radiant Beauty, Goddess Rani!! 🌹🎀',
      ],
      durationSec: 3.4,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.1 },

    { type: 'play_sfx', sfx: 'petal_toss' },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'Mmm... yes, keep the rose petals coming, devoted mortals. Beauty is a full-time duty. 🏛️👑',
        'Acceptable worship! Such exquisite taste you all have in Goddesses. 🏛️👑',
        'Olympus truly shines brightest in this Living Room — bow a touch deeper next time, Kandy! 🏛️👑',
      ],
      durationSec: 3.4,
      sfx: 'meow_rani',
      accentOverride: '#d97706',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 2.0 },

    { type: 'play_sfx', sfx: 'olympus_revert' },
    { type: 'set_vfx', vfx: 'olympus_gold', active: false },
    { type: 'set_pose', actor: 'all', pose: 'none' },
    { type: 'set_scale', actor: 'rani', scale: 1.0 },
    { type: 'set_costume', actor: 'rani', costume: 'normal' },
    { type: 'set_status', actor: 'rani', label: 'Returning to mortal elegance 👑' },
    { type: 'wait', durationSec: 0.95 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'Now then... back to being merely a regular Queen. 👑',
        'Being this radiant is exhausting — tuna later, Kandy. 👑',
        'You may all rise and resume admiring me at normal height. 👑',
      ],
      durationSec: 2.8,
      sfx: 'purr',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.7 },
  ],
  postSceneStatus: {
    kandy: 'Sweeping up rose petals 🌹',
    rani: 'Basking in Olympus glory 👑',
    raja: 'Still starry-eyed over Goddess Rani 🌼',
    billie: 'Respecting Her Divinity 🏛️',
    milo: 'Happy from throwing petals! 🌹',
  },
};

// ==================== SCENE 3: RAJA — LIGHTNING ZOOMIES (WALLS & FURNITURE FIGURE-OF-8!) ====================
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
        'Uh oh — Raja’s eyeing Mjölnir! Everybody stand well back! ⚡',
        'Somebody guard the coffee mugs — Raja is charging up! 💨',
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
    // 1. Raja stands upright and gives Mjölnir a super-charged paw tap (leaving hammer on cabinet!)
    { type: 'face', actor: 'raja', target: 'trigger_prop' },
    { type: 'set_pose', actor: 'raja', pose: 'bipedal_touch' },
    { type: 'set_status', actor: 'raja', label: 'Zapping Mjölnir with a turbo paw tap! ⚡' },
    { type: 'play_sfx', sfx: 'speedster_zap' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'BOOP!! OOOOH — TINGLY LIGHTNING PAWS!! ENGAGING ZOOMIES!! ⚡💨',
        'ONE TAP AND I CAN SEE THROUGH TIME!! CATCH ME IF YOU CAN!! ⚡💨',
        'TURBO CHARGED!! SOFA, DESK, WALLS — HERE I COME!! ⚡💨',
      ],
      durationSec: 2.6,
      sfx: 'meow_raja',
    },
    { type: 'wait', durationSec: 1.8 },

    // 2. Raja darts to center stage, suits up in Speedster gear, and IGNITES wall-and-furniture figure-of-8s!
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
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    { type: 'wait', durationSec: 1.1 },

    // 3. Staggered dizzy spectator comments while Raja tears across Coffee Table, Armchair, Walls, Desk & Sofa!
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'BLIMEY!! HE’S RUNNING SIDEWAYS ACROSS THE WALLS AND MY MONITOR DESK!! ⚡',
        'OFF THE SOFA, RAJA!! Wait — how is he already on the North wall?! 💨',
        'MY EYES CAN’T KEEP UP!! That tabby just defied gravity!! ⚡',
      ],
      durationSec: 3.1,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.55 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'He just sprinted straight over the armchair and UP the wall!! Unbelievable!! 👑💨',
        'MY TIARA NEARLY BLEW OFF!! Slow down this instant, Raja!! 👑⚡',
        'Running on the walls?! Honestly, show-off!! 👑💨',
      ],
      durationSec: 3.1,
      sfx: 'meow_rani',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.55 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. That figure-of-8 across the sofa and East wall breaks at least four laws of physics. 👼⚡',
        'Paw prints on the wallpaper... impressive friction coefficient, though. 👼💨',
        'Radar can barely track him — Mach 2 zoomies confirmed. 👼⚡',
      ],
      durationSec: 3.1,
      sfx: 'meow_billie',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.55 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP!! BEST PAL RAJA IS THE FLASH!! WALL ZOOMIES FOREVER!! ⚡🎀',
        'WHOA!! HE JUMPED THE COFFEE TABLE AND RAN UP THE WALL!! WOOF!! 💨🎀',
        'GO RAJA!! DO ANOTHER LOOP OVER THE SOFA!! YIP YIP!! ⚡🎀',
      ],
      durationSec: 3.1,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.65 },
    { type: 'play_sfx', sfx: 'speed_whoosh' },
    { type: 'wait', durationSec: 0.7 },

    // 4. Screeching smooth skid-stop right back at Center Stage & revert!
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
    { type: 'set_costume', actor: 'raja', costume: 'normal' },
    { type: 'play_sfx', sfx: 'thor_revert' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'PHEW!! New house lap record!! ...Anyone got biscuits? 👼⚡',
        'TA-DA!! Not a single ornament knocked over! (Mostly!) 👼💨',
        'Best zoomies EVER!! My paws are still tingling! 👼⚡',
      ],
      durationSec: 3.0,
      sfx: 'meow_raja',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Catching his breath after Raja’s blur 💨',
    rani: 'Smoothing her ruffled royal fur 👑',
    raja: 'World-record zoomies champion! ⚡',
    billie: 'Inspecting wall paw-prints 👼',
    milo: 'Pumped up from Raja’s speed run! 🎀',
  },
};

// ==================== SCENE 4: BILLIE — SUPREME SECURITY COMMANDER ====================
export const BILLIE_GUARDIAN_SCENE: SetSceneDef = {
  id: 'billie_guardian',
  title: 'Commander Billie’s House Shield',
  menuLabel: '🛡️ Billie — Supreme Security Commander',
  icon: '🛡️',
  leadId: 'billie',
  triggerObjectDefId: 'mjolnir_filing_cabinet',
  centerStageTile: { floor: 0, x: 17, z: 5 },
  leadGatherStatus: 'Marching solemnly to Mjölnir 🛡️',
  leadWaitStatus: 'Waiting at Mjölnir for full household roll-call 🛡️',
  leadAnticipationLines: [
    'HMPH. Attention, household. Initiating full Living Room security inspection at Mjölnir. 🛡️',
    'All personnel to the Living Room. Commander Billie is activating the perimeter shield. 🛡️',
    'Form up cleanly — time to show how proper house security is run. 🛡️👼',
  ],
  leadAnticipationSfx: 'meow_billie',
  gatherSubtitle: 'Everyone is reporting to the Living Room for Commander Billie’s inspection...',
  performingSubtitle: 'Supreme Security Commander Billie activates the holographic shield dome!',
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
        'Make sure the ginger intruder stays miles from my palace, Billie! 👑',
      ],
      anticipationSfx: 'meow_rani',
    },
    {
      actorId: 'raja',
      idealTile: WIDE_SPECTATOR_TILES[2],
      gatherStatus: 'Trotting over for Billie’s shield show! 🛡️',
      readyStatus: 'Excited to see Billie’s glowing visor! 👼',
      anticipationLines: [
        'WHOA!! Billie’s turning on the laser dome!! Coming!! 🛡️👼',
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
        'Reporting for duty, Captain Billie!! WOOF!! 🎀',
      ],
      anticipationSfx: 'bark_milo',
    },
  ],
  beats: [
    // 1. Billie rises solemnly on two legs and taps Mjölnir (leaving hammer in place!)
    { type: 'face', actor: 'billie', target: 'trigger_prop' },
    { type: 'set_pose', actor: 'billie', pose: 'bipedal_touch' },
    { type: 'set_status', actor: 'billie', label: 'Authorising shield protocol via Mjölnir 🛡️' },
    { type: 'play_sfx', sfx: 'security_alert' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. Biometric paw-print confirmed. Unlocking Level-10 House Defence Grid. 🛡️',
        'One tactical tap. Hammer stays secured; defence matrix online. 🛡️',
        'Authorization accepted. Deploying Supreme Security Shield. 🛡️👼',
      ],
      durationSec: 2.9,
      sfx: 'meow_billie',
    },
    { type: 'wait', durationSec: 2.1 },

    // 2. Billie strides calmly to center stage and activates Commander Armour + Holographic Dome!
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
    { type: 'wait', durationSec: 0.7 },

    // 3. Household snaps to a crisp salute while radar sweeps across the Living Room!
    { type: 'set_pose', actor: 'audience', pose: 'salute' },
    { type: 'set_status', actor: 'audience', label: 'Saluting Commander Billie! 🫡' },
    { type: 'play_sfx', sfx: 'radar_ping' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'Perimeter scan active. Ginger intruders: ZERO. Cat biscuits: 100% fortified. 🛡️',
        'Holographic dome online. All bowls, blankets, and sofas officially protected. 🛡️',
        'Tactical visor sweep complete. This household is impenetrable on my watch. 🛡️👼',
      ],
      durationSec: 3.4,
      accentOverride: '#0284c7',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 1.5 },
    { type: 'play_sfx', sfx: 'radar_ping' },
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'Saluting you, Commander Billie! Best home security system money can’t buy! 🫡🛡️',
        'Love the glowing cyan visor, Billie — feel safer already! 🫡🛡️',
        'Not a single sneaky ginger cat getting past that dome! 🫡🛡️',
      ],
      durationSec: 3.1,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.2 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'Splendid work, Commander! A royal palace deserves a five-star shield! 👑🛡️',
        'Even my tiara feels extra secure under that holographic dome! 👑🛡️',
        'Hmph — very sleek cape, Billie. You have Her Majesty’s commendation. 👑🛡️',
      ],
      durationSec: 3.1,
      sfx: 'meow_rani',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.2 },
    { type: 'play_sfx', sfx: 'radar_ping' },
    {
      type: 'say_pool',
      actor: 'raja',
      lines: [
        'WHOA!! Giant blue forcefield!! Can I bounce a ball off it, Commander Billie?! 🛡️👼',
        'THAT VISOR IS SO COOL!! Best big brother security chief ever!! 🫡👼',
        'Saluting at maximum speed, Captain Billie!! 🛡️👼',
      ],
      durationSec: 3.1,
      sfx: 'meow_raja',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.2 },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP!! Reporting for duty, Commander Billie!! Can I be Deputy Security Dog?! 🫡🎀',
        'WOOF!! My toys AND the cat bowls are both safe now!! Best shield!! 🛡️🎀',
        'Saluting with my best paw, Sir Billie!! 🫡🎀',
      ],
      durationSec: 3.1,
      sfx: 'bark_milo',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.8 },

    // 4. Stand down cleanly!
    { type: 'play_sfx', sfx: 'shield_deactivate' },
    { type: 'set_vfx', vfx: 'billie_shield', active: false },
    { type: 'set_security', actor: 'billie', active: false },
    { type: 'set_pose', actor: 'all', pose: 'none' },
    { type: 'set_costume', actor: 'billie', costume: 'normal' },
    { type: 'set_status', actor: 'billie', label: 'Standing down — house secure 🛡️' },
    {
      type: 'say_pool',
      actor: 'billie',
      lines: [
        'HMPH. At ease, everyone. Carry on — I shall be napping with one eye open. 🛡️',
        'House secured. Dismissed. ...And Milo, stay out of the cat bowls. 🛡️👼',
        'Shield powered down. Good discipline today, team. 🛡️',
      ],
      durationSec: 3.0,
      sfx: 'purr',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Feeling safe under Billie’s watch 🛡️',
    rani: 'Pleased with castle security 👑',
    raja: 'Impressed by the glowing visor 🛡️',
    billie: 'House perimeter 100% secure 🛡️',
    milo: 'Proud Deputy Security Dog! 🎀',
  },
};

// ==================== SCENE 5: MILO — SUPER MILO TAKES FLIGHT (2.0m HIGH!) ====================
export const MILO_SUPERDOG_SCENE: SetSceneDef = {
  id: 'milo_superdog',
  title: 'Super Milo Takes Flight!',
  menuLabel: '🦸 Milo — Super Milo 2m Flight',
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
  performingSubtitle: 'Super Milo soars 2 meters above the Living Room!',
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
    // 1. Milo hops up on two hind legs and boops Mjölnir with his tiny paw (leaving hammer on cabinet!)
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
    { type: 'wait', durationSec: 2.0 },

    // 2. Milo trots to center stage, transforms into Super Milo, and LAUNCHES 2.0m HIGH INTO THE AIR!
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

    // 3. Staggered amazed reactions from below while Super Milo circles 2.0m overhead!
    {
      type: 'say_pool',
      actor: 'kandy',
      lines: [
        'WHOA!! LOOK AT HIM GO — TWO METERS UP!! FLYING SUPER MILO!! 🦸✨',
        'UNBELIEVABLE!! A flying Chihuahua with a red cape!! Go on, Milo!! 🦸✨',
        'UP, UP AND AWAY!! Watch the ceiling light, Super Milo!! 🦸✨',
      ],
      durationSec: 3.3,
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.45 },
    {
      type: 'say_pool',
      actor: 'rani',
      lines: [
        'A FLYING CHIHUAHUA TWO METERS ABOVE MY LIVING ROOM?! ...Okay, I am genuinely impressed! 👑🦸',
        'Look at that little crimson cape fluttering up there! Bravo, Super Milo! 👑✨',
        'Even Her Majesty must crane her neck for this spectacle! Magnificent! 👑🦸',
      ],
      durationSec: 3.3,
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
        'DO A VICTORY LAP ABOVE THE SOFA, SUPER MILO!! WOOHOO!! 🦸👼',
      ],
      durationSec: 3.3,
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
        'Radar confirms: Super Milo is airborne and completely fabulous. 🦸👼',
      ],
      durationSec: 3.3,
      sfx: 'purr',
      faceTarget: 'lead',
    },
    { type: 'wait', durationSec: 1.35 },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'YIP YIP!! I CAN SEE ALL MY TOYS AND THE WHOLE HOUSE FROM UP HERE!! 🦸🎀',
        'SUPER MILO TO THE RESCUE!! BEST VIEW EVER TWO METERS UP!! WOOF!! 🦸🎀',
        'WHEEEE!! Look at my cape go!! Coming in for a superhero landing!! 🦸🎀',
      ],
      durationSec: 3.0,
      sfx: 'bark_milo',
    },
    { type: 'wait', durationSec: 1.4 },

    // 4. Smooth heroic swoop touchdown from 2.0m back to 0.0m at center stage & revert!
    {
      type: 'land_motion',
      actor: 'milo',
      durationSec: 1.05,
      statusLabel: 'Swooping down for a superhero landing! 🦸',
    },
    { type: 'play_sfx', sfx: 'super_land' },
    { type: 'set_vfx', vfx: 'milo_flight', active: false },
    { type: 'set_pose', actor: 'all', pose: 'none' },
    { type: 'set_awe', actor: 'audience', active: false },
    { type: 'face', actor: 'milo', target: 'camera' },
    { type: 'set_costume', actor: 'milo', costume: 'normal' },
    {
      type: 'say_pool',
      actor: 'milo',
      lines: [
        'TA-DA!! Super Milo saves the day!! ...Now where is my lime ball?! 🦸🎀',
        'Nailed the landing!! Best flying Chihuahua ever!! YIP!! 🦸🎀',
        'Safe back on four paws!! Who wants to play tag now?! 🎀',
      ],
      durationSec: 3.0,
      sfx: 'bark_milo',
      faceTarget: 'camera',
    },
    { type: 'wait', durationSec: 0.85 },
  ],
  postSceneStatus: {
    kandy: 'Still grinning at Super Milo 🦸',
    rani: 'Impressed by the flying Chihuahua 👑',
    raja: 'Wanting flying lessons from Milo! 🦸',
    billie: 'Logging Super Milo’s flight plan 🛡️',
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
