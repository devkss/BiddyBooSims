import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  HUMAN_VISITOR_IDS,
  getCastDescriptor,
  type HumanVisitorId,
} from './config/castRegistry';
import {
  CharacterRig,
  type CarriedPropKind,
  type CatRoutineAction,
  type KandyRoutineAction,
  type MiloRoutineAction,
} from './render/CharacterRig';
import {
  animateMiloCowerBlanket,
  buildCatFeatherWandMesh,
  buildMiloBallMesh,
  buildMiloBlanketMesh,
  buildMiloTugRopeMesh,
  setMiloBlanketMode,
} from './render/models/householdProps';
import type { AgentActivityState } from './sim/CharacterAgent';

type PreviewAnimId =
  | 'pose_fixes_qa'
  | 'napping_eyes_qa'
  | 'audit_polish_qa'
  | 'visitors_lineup'
  | 'visitor_spotlight'
  | 'visitor_seated'
  | 'kandy_feather_play'
  | 'milo_feather_play'
  | 'rani_feather_disdain'
  | 'feather_wand_closeup'
  | 'rani_swat_milo'
  | 'milo_blanket_cower'
  | 'pet_rescue_team'
  | 'kandy_comfort_milo'
  | 'phone_seated'
  | 'phone_walking'
  | 'vr_gameplay';

interface PhaseOption {
  id: string;
  label: string;
}

const VISITOR_PICKER_OPTIONS: readonly PhaseOption[] = [
  { id: 'suky', label: '🪷 Suky' },
  { id: 'lacy', label: '🌷 Lacy' },
  { id: 'hope', label: '🦋 Hope' },
  { id: 'maggie', label: '💐 Maggie' },
  { id: 'max', label: '⚒️ Max' },
  { id: 'gavin', label: '🕶️ Gavin' },
];

const VISITOR_SAMPLE_LINES: Record<HumanVisitorId, string> = {
  suky: '🪷 Suky: "Kandy, pour a chilled white wine — and tell those cats to keep off my sari! 🍷✨"',
  lacy: '🌷 Lacy: "Popped round for a cuppa and a quick LEGO build — where’s Milo? 🧱💛"',
  hope: '🦋 Hope: "Kandy! Can we look at your Marvel cards and play Beat Saber next?! 🥽✨"',
  maggie: '💐 Maggie: "Oh Milo, come here for a massive cuddle you gorgeous little boy! 🐶❤️"',
  max: '⚒️ Max: "Alright mate! Brought Japanese snacks — Irons are winning this weekend! ⚒️🇯🇵"',
  gavin: '🕶️ Gavin: "Stick the Music TV on and crack a cold pint — and no, the shades stay on. 🍺🕶️"',
};

const PHASE_OPTIONS: Record<PreviewAnimId, readonly PhaseOption[]> = {
  pose_fixes_qa: [
    { id: 'wash_face', label: '🧼 Wash Face' },
    { id: 'brush_teeth', label: '🪥 Brush Teeth' },
    { id: 'kettlebell_swings', label: '🏋️ Kettlebell' },
    { id: 'groom_beard', label: '🧔 Groom Beard' },
    { id: 'scratch_head', label: '🤔 Scratch Head' },
    { id: 'scratch_bum', label: '🍑 Scratch Bum' },
    { id: 'toilet_pee', label: '🚽 Toilet Pee' },
  ],
  napping_eyes_qa: [
    { id: 'kandy', label: '👓 Kandy Nap' },
    { id: 'maggie', label: '💐 Maggie Nap' },
    { id: 'rani', label: '👑 Rani Nap' },
    { id: 'raja', label: '👼 Raja Nap' },
    { id: 'billie', label: '👼 Billie Nap' },
    { id: 'milo', label: '🎀 Milo Nap' },
  ],
  audit_polish_qa: [
    { id: 'clean_glasses', label: '👓 Clean Glasses' },
    { id: 'take_shower', label: '🚿 Shower Lather' },
    { id: 'cough', label: '😷 Cough' },
    { id: 'arcade_moan', label: '🤦 Arcade Facepalm' },
    { id: 'wash_hands', label: '🧼 Wash Hands' },
    { id: 'wash_dishes', label: '🍽️ Wash Dishes' },
    { id: 'pull_trousers_down', label: '👖 Trousers Grip' },
    { id: 'burpees', label: '🤸 Burpee Plank' },
    { id: 'sofa_game_racing', label: '🎮 Racing Grip' },
    { id: 'watch_tv', label: '📺 Watch TV Remote' },
    { id: 'pet_wake_stretch', label: '🐾 Pet Stretch & Ears' },
  ],
  visitors_lineup: [
    { id: 'auto', label: 'Idle Lineup' },
    { id: 'walking', label: 'All Walking' },
    { id: 'talking', label: 'All Talking' },
    { id: 'cheering', label: 'Wave & Cheer' },
  ],
  visitor_spotlight: VISITOR_PICKER_OPTIONS,
  visitor_seated: VISITOR_PICKER_OPTIONS,
  kandy_feather_play: [
    { id: 'auto', label: 'Auto Play (w/ Raja)' },
    { id: 'auto_rani', label: 'Selective Rani Play' },
    { id: 'stalk', label: 'Tease & Stalk' },
    { id: 'wiggle', label: 'Low Bait & Wiggle' },
    { id: 'pounce', label: 'Pounce & Whip-Away!' },
  ],
  milo_feather_play: [
    { id: 'auto', label: 'Auto Play (w/ Billie)' },
    { id: 'auto_raja', label: 'Auto Play (w/ Raja)' },
    { id: 'stalk', label: 'Wave & Stalk' },
    { id: 'wiggle', label: 'Bow Bait & Wiggle' },
    { id: 'pounce', label: 'Pounce & Hop-Yank!' },
  ],
  rani_feather_disdain: [
    { id: 'auto', label: 'Auto Full Cycle' },
    { id: 'sniff', label: 'Unimpressed Sniff' },
    { id: 'turn_away', label: 'Chin-Up 65° Snub' },
  ],
  feather_wand_closeup: [
    { id: 'auto', label: 'Beside Milo’s Toys' },
  ],
  rani_swat_milo: [
    { id: 'auto', label: 'Auto Full Cycle' },
    { id: 'coil', label: 'Rani Coil & Glare' },
    { id: 'swat', label: 'Double Swat + Recoil' },
    { id: 'crouch', label: 'Milo Flinch & Bolt' },
  ],
  milo_blanket_cower: [
    { id: 'auto', label: 'Scared → Comforted' },
    { id: 'scared', label: 'Scared & Shaking' },
    { id: 'comforted', label: 'Comforted Calm' },
  ],
  pet_rescue_team: [
    { id: 'auto', label: 'Auto (Raja + Billie)' },
    { id: 'raja_protect', label: 'Raja Protects Milo' },
    { id: 'billie_warn', label: 'Billie Warns Rani' },
  ],
  kandy_comfort_milo: [
    { id: 'auto', label: 'Gentle Blanket Pats' },
  ],
  phone_seated: [
    { id: 'auto', label: 'Auto Full Cycle' },
    { id: 'pull', label: 'Pocket Pull-Out' },
    { id: 'scroll', label: 'Doom-Scroll Loop' },
    { id: 'put_away', label: 'Pocket Put-Away' },
  ],
  phone_walking: [
    { id: 'auto', label: 'Auto Full Cycle' },
    { id: 'pull', label: 'Pocket Pull-Out' },
    { id: 'scroll', label: 'Walk & Scroll' },
    { id: 'put_away', label: 'Pocket Put-Away' },
  ],
  vr_gameplay: [
    { id: 'auto', label: 'Auto Full Cycle' },
    { id: 'put_on', label: 'Put On Headset' },
    { id: 'slash', label: 'Beat-Slash' },
    { id: 'aim', label: 'Aim & Grab' },
    { id: 'duck', label: 'Duck & Dodge' },
    { id: 'take_off', label: 'Take Off Headset' },
  ],
};

const PHONE_BUBBLES = [
  '👓 Kandy: "Ooh, new AI coding agent just dropped — let’s have a read… 📱🤖"',
  '👓 Kandy: "Come on Man Utd, check the live score… oh no, hold on! ⚽📱"',
  '👓 Kandy: "England cricket batting collapse again?! Classic! 🏏📱"',
  '👓 Kandy: "Wait, look at the specs on this new 3D printer & GPU… 💻📱"',
];

const VR_BUBBLES = [
  '👓 Kandy: "Right, Meta Quest on — let’s clear a few Beat Saber blocks! 🥽⚔️"',
  '👓 Kandy: "Whoa — duck!! Nearly clipped the virtual wall there! 🥽🏃"',
  '👓 Kandy: "Boom!! Two-handed high score — hope the cats aren’t watching! 🥽🎉"',
];

const MILO_COWER_BUBBLES = [
  '🎀 Milo: "*trembles* I was only playing!! Has she gone?! 👀🛏️"',
  '🎀 Milo: "*peeks nervously* Is Queen Rani still glaring out there?! 🐾😰"',
  '🎀 Milo: "*shivers* Tell her I’ll be quiet, promise!! 👀🛏️"',
];

const host = document.getElementById('preview-canvas-host')!;
const phasePillsEl = document.getElementById('phase-pills')!;
const livePhaseBadgeEl = document.getElementById('live-phase-badge')!;
const sampleBubbleEl = document.getElementById('sample-bubble')!;
const btnRigToggle = document.getElementById('btn-rig-toggle') as HTMLButtonElement;
const btnPlayPause = document.getElementById('btn-play-pause') as HTMLButtonElement;

// 1. Studio Scene, Renderer & OrbitControls
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x131b2b);

const camera = new THREE.PerspectiveCamera(38, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 40);
camera.position.set(1.15, 0.85, 1.55);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(host.clientWidth, host.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
host.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.32, 0);
controls.minDistance = 0.55;
controls.maxDistance = 6.0;
controls.maxPolarAngle = Math.PI * 0.49;

// 2. Warm 3-Point Studio Lighting (0 PointLights)
scene.add(new THREE.HemisphereLight(0xfef3c7, 0x334155, 0.98));
const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
keyLight.position.set(3.2, 5.2, 3.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0xfff1d6, 0.88);
rimLight.position.set(-3.0, 2.8, -2.6);
scene.add(rimLight);

// 3. Circular Oak Turntable Floor & Walk Slat Markers
const turntable = new THREE.Group();
const floorDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(1.85, 1.9, 0.08, 48),
  new THREE.MeshStandardMaterial({ color: 0xb88b5a, roughness: 0.72, metalness: 0.05 })
);
floorDisc.position.y = -0.04;
floorDisc.receiveShadow = true;
turntable.add(floorDisc);

const trimRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.86, 0.025, 10, 48),
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.5 })
);
trimRing.rotation.x = Math.PI / 2;
trimRing.position.y = 0.005;
turntable.add(trimRing);

const walkStrips: THREE.Mesh[] = [];
const stripMat = new THREE.MeshStandardMaterial({
  color: 0x8f663a,
  roughness: 0.82,
  transparent: true,
  opacity: 0.45,
});
for (let i = -3; i <= 3; i++) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.004, 0.055), stripMat);
  strip.position.set(0, 0.003, i * 0.45);
  turntable.add(strip);
  walkStrips.push(strip);
}
scene.add(turntable);

// Cozy navy sofa-style seat prop (Seated Phone)
const seatProp = new THREE.Group();
seatProp.name = 'Preview_NavySeatProp';
const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.78 });
const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.62), navyMat);
cushion.position.set(0, 0.22, -0.06);
cushion.castShadow = true;
cushion.receiveShadow = true;
const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.16), navyMat);
backrest.position.set(0, 0.66, -0.32);
backrest.castShadow = true;
seatProp.add(cushion, backrest);
scene.add(seatProp);

// Milo's Live Plaid Blanket Prop (with MiloCowerBlanketGroup peeking eyes & tremor!)
const blanketProp = buildMiloBlanketMesh();
blanketProp.name = 'Preview_MiloBlanket';
blanketProp.visible = false;
scene.add(blanketProp);

// V2.58 Standalone Cat Feather Stick Toy + Milo's Tug Rope & Ball for Prop Close-Up comparison!
const featherToyShowcase = new THREE.Group();
featherToyShowcase.name = 'Preview_FeatherToyShowcase';
const floorFeatherWand = buildCatFeatherWandMesh();
floorFeatherWand.position.set(0.06, 0, 0.06);
const refTugRope = buildMiloTugRopeMesh();
refTugRope.position.set(-0.34, 0, -0.06);
refTugRope.rotation.y = 0.25;
const refBall = buildMiloBallMesh();
refBall.position.set(-0.22, 0, 0.26);
featherToyShowcase.add(floorFeatherWand, refTugRope, refBall);
featherToyShowcase.visible = false;
scene.add(featherToyShowcase);

// 4. Live Production Household Cast Rigs (3D GLB + Classic Rig Parity!)
const kandyRig = new CharacterRig('kandy');
const raniRig = new CharacterRig('rani');
const rajaRig = new CharacterRig('raja');
const billieRig = new CharacterRig('billie');
const miloRig = new CharacterRig('milo');

const allRigs: CharacterRig[] = [kandyRig, raniRig, rajaRig, billieRig, miloRig];
const visitorRigs = new Map<HumanVisitorId, CharacterRig>();
for (const rig of allRigs) {
  rig.setGlbPilotEnabled(true);
  rig.onGlbPilotReady = () => updateLiveReadout();
  scene.add(rig.root);
}

function ensureVisitorRigsLoaded(): void {
  if (visitorRigs.size === HUMAN_VISITOR_IDS.length) return;
  for (const id of HUMAN_VISITOR_IDS) {
    if (visitorRigs.has(id)) continue;
    const rig = new CharacterRig(id);
    rig.setGlbPilotEnabled(glbEnabled);
    rig.onGlbPilotReady = () => updateLiveReadout();
    rig.root.visible = false;
    scene.add(rig.root);
    visitorRigs.set(id, rig);
    allRigs.push(rig);
  }
}

// 5. Preview State & Sequencer
let activeAnim: PreviewAnimId = 'pose_fixes_qa';
let activePhase = 'wash_face';
let activeCamPreset = 'three_quarter';
let playing = true;
let playbackSpeed = 1.0;
let seqElapsed = 0;
let glbEnabled = true;
let lastKandyAction: KandyRoutineAction = 'none';
let lastRaniAction: CatRoutineAction = 'none';
let lastRajaAction: CatRoutineAction = 'none';
let lastBillieAction: CatRoutineAction = 'none';
let lastMiloAction: MiloRoutineAction = 'none';
let walkScrollZ = 0;
let currentBadgeText = 'Loading 3D GLB Cast…';
let currentBubbleText = '👓 Kandy: "Come on Raja — catch the feather!! *whips away!* Too slow!! 🪶😄"';

function applyCameraPreset(preset: string): void {
  activeCamPreset = preset;
  if (activeAnim === 'visitors_lineup') {
    // Center lineup in the visible viewport to the right of the ~330px left sidebar!
    switch (preset) {
      case 'front':
        camera.position.set(-0.55, 1.24, 6.25);
        controls.target.set(-0.55, 0.94, 0);
        break;
      case 'side_right':
        camera.position.set(5.2, 1.32, 1.8);
        controls.target.set(0, 0.94, 0);
        break;
      case 'over_shoulder':
        camera.position.set(0.55, 1.48, -5.6);
        controls.target.set(0.55, 0.94, 0);
        break;
      case 'closeup':
        camera.position.set(-0.35, 1.48, 3.85);
        controls.target.set(-0.35, 1.34, 0.15);
        break;
      default: // three_quarter
        camera.position.set(-0.55, 1.32, 6.15);
        controls.target.set(-0.55, 0.94, 0);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'audit_polish_qa') {
    if (activePhase === 'pet_wake_stretch') {
      switch (preset) {
        case 'front':
          camera.position.set(0, 0.56, 1.85);
          controls.target.set(0, 0.25, 0);
          break;
        case 'side_right':
          camera.position.set(-1.95, 0.52, 0.15);
          controls.target.set(0, 0.24, 0);
          break;
        case 'closeup':
          camera.position.set(-0.62, 0.42, 0.92);
          controls.target.set(-0.34, 0.24, 0.08);
          break;
        default:
          camera.position.set(-1.25, 0.72, 1.55);
          controls.target.set(0, 0.24, 0);
          break;
      }
      controls.update();
      return;
    }
    const seatedFocus = activePhase === 'sofa_game_racing' || activePhase === 'watch_tv';
    const focusFace =
      activePhase === 'clean_glasses' ||
      activePhase === 'take_shower' ||
      activePhase === 'cough' ||
      activePhase === 'arcade_moan';
    const focusY = activePhase === 'burpees' ? 0.46 : seatedFocus ? 0.96 : focusFace ? 1.54 : 1.04;
    const dist = activePhase === 'burpees' ? 2.45 : seatedFocus ? 1.95 : focusFace ? 1.48 : 2.15;
    switch (preset) {
      case 'front':
        camera.position.set(0.0, focusY + 0.08, dist);
        controls.target.set(0, focusY, 0);
        break;
      case 'side_right':
        camera.position.set(-dist, focusY + 0.06, 0.25);
        controls.target.set(0, focusY, 0);
        break;
      case 'closeup':
        camera.position.set(-0.46, focusY + 0.08, seatedFocus ? 1.15 : 0.96);
        controls.target.set(0, focusY, seatedFocus ? 0.25 : 0.08);
        break;
      default:
        camera.position.set(-dist * 0.52, focusY + 0.14, dist * 0.88);
        controls.target.set(0, focusY, 0);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'pose_fixes_qa') {
    const focusFace =
      activePhase === 'wash_face' ||
      activePhase === 'brush_teeth' ||
      activePhase === 'groom_beard' ||
      activePhase === 'scratch_head';
    const focusY = focusFace ? 1.56 : 0.96;
    const dist = focusFace ? 1.38 : 2.55;
    switch (preset) {
      case 'front':
        camera.position.set(0.0, focusY + 0.08, dist);
        controls.target.set(0, focusY, 0);
        break;
      case 'side_right':
        camera.position.set(-dist, focusY + 0.06, 0.25);
        controls.target.set(0, focusY, 0);
        break;
      case 'over_shoulder':
        camera.position.set(-0.95, 1.16, -1.75);
        controls.target.set(0, 0.96, 0);
        break;
      case 'closeup':
        camera.position.set(-0.42, 1.66, 0.88);
        controls.target.set(-0.02, 1.62, 0.08);
        break;
      default: // three_quarter (automatically frames rear 3/4 for scratch_bum!)
        if (activePhase === 'scratch_bum') {
          camera.position.set(-1.35, 1.18, -1.75);
          controls.target.set(0, 0.98, 0);
        } else {
          camera.position.set(-dist * 0.52, focusY + 0.14, dist * 0.88);
          controls.target.set(0, focusY, 0);
        }
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'napping_eyes_qa') {
    const isHuman = activePhase === 'kandy' || activePhase === 'maggie';
    if (isHuman) {
      // Supine humans lie along -Z (Kandy head near z=-0.76, Maggie head near z=-0.66): frame squarely clear of sidebar!
      const hz = activePhase === 'maggie' ? -0.64 : -0.74;
      switch (preset) {
        case 'front':
          camera.position.set(-0.08, 1.32, hz + 0.28);
          controls.target.set(-0.08, 0.18, hz);
          break;
        case 'side_right':
          camera.position.set(1.2, 0.72, hz + 0.05);
          controls.target.set(0, 0.18, hz);
          break;
        case 'closeup':
          camera.position.set(-0.08, 0.88, hz + 0.24);
          controls.target.set(-0.08, 0.18, hz - 0.02);
          break;
        default:
          camera.position.set(0.68, 1.16, 0.5);
          controls.target.set(-0.05, 0.18, -0.35);
          break;
      }
    } else if (activePhase === 'milo') {
      // Lying-down sleeping Milo (head resting near y=0.22, z=+0.22): frame head & curled body cleanly!
      switch (preset) {
        case 'front':
          camera.position.set(-0.04, 0.28, 0.78);
          controls.target.set(-0.04, 0.2, 0.14);
          break;
        case 'closeup':
          camera.position.set(0.24, 0.3, 0.62);
          controls.target.set(-0.02, 0.22, 0.18);
          break;
        default:
          camera.position.set(0.46, 0.4, 0.72);
          controls.target.set(-0.04, 0.18, 0.08);
          break;
      }
    } else {
      // Curled sleeping cats (`cat_shuijiao`): frame head & closed eyes cleanly from above-front!
      const focusY = 0.12;
      const dist = 0.64;
      switch (preset) {
        case 'front':
          camera.position.set(-0.04, focusY + 0.22, dist);
          controls.target.set(-0.04, focusY, 0.14);
          break;
        case 'side_right':
          camera.position.set(dist, focusY + 0.18, 0.14);
          controls.target.set(0, focusY, 0.12);
          break;
        case 'closeup':
          camera.position.set(0.18, focusY + 0.24, dist * 0.76);
          controls.target.set(-0.04, focusY, 0.14);
          break;
        default:
          camera.position.set(dist * 0.58, focusY + 0.28, dist * 0.85);
          controls.target.set(-0.04, focusY, 0.12);
          break;
      }
    }
    controls.update();
    return;
  }

  if (activeAnim === 'visitor_spotlight' || activeAnim === 'visitor_seated') {
    const vid = (HUMAN_VISITOR_IDS.includes(activePhase as HumanVisitorId)
      ? activePhase
      : 'suky') as HumanVisitorId;
    const desc = getCastDescriptor(vid);
    const isSit = activeAnim === 'visitor_seated';
    const focusY = isSit ? desc.targetHeight * 0.5 : desc.targetHeight * 0.53;
    const headY = isSit ? desc.targetHeight * 0.72 : desc.targetHeight * 0.87;
    const standDist = Math.max(2.55, desc.targetHeight * 1.62);
    switch (preset) {
      case 'front':
        camera.position.set(-0.22, focusY + 0.14, isSit ? 2.35 : standDist);
        controls.target.set(-0.22, focusY, 0);
        break;
      case 'side_right':
        camera.position.set(standDist, focusY + 0.12, 0.18);
        controls.target.set(0, focusY, 0);
        break;
      case 'over_shoulder':
        camera.position.set(0.32, focusY + 0.18, -standDist);
        controls.target.set(0.18, focusY, 0);
        break;
      case 'closeup':
        camera.position.set(0.06, headY + 0.03, 1.04);
        controls.target.set(-0.08, headY, 0.04);
        break;
      default: // three_quarter
        camera.position.set(1.12, focusY + 0.2, isSit ? 2.28 : standDist * 0.96);
        controls.target.set(-0.2, focusY, 0);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'feather_wand_closeup') {
    switch (preset) {
      case 'front':
        camera.position.set(-0.22, 0.42, 0.98);
        controls.target.set(-0.22, 0.04, 0.04);
        break;
      case 'side_right':
        camera.position.set(0.92, 0.36, 0.14);
        controls.target.set(-0.18, 0.04, 0.04);
        break;
      case 'over_shoulder':
        camera.position.set(-0.56, 0.64, -0.68);
        controls.target.set(-0.16, 0.04, 0.04);
        break;
      case 'closeup':
        camera.position.set(0.06, 0.34, 0.72);
        controls.target.set(-0.14, 0.03, 0.05);
        break;
      default: // three_quarter
        camera.position.set(0.42, 0.52, 0.92);
        controls.target.set(-0.2, 0.04, 0.05);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'kandy_feather_play') {
    switch (preset) {
      case 'front':
        camera.position.set(-0.22, 1.24, 3.35);
        controls.target.set(-0.22, 0.88, 0.0);
        break;
      case 'side_right':
        camera.position.set(2.95, 1.12, 0.65);
        controls.target.set(-0.12, 0.82, 0.0);
        break;
      case 'over_shoulder':
        camera.position.set(-1.45, 1.52, -1.05);
        controls.target.set(0.22, 0.56, 0.0);
        break;
      case 'closeup':
        camera.position.set(0.48, 0.84, 1.92);
        controls.target.set(0.08, 0.58, 0.0);
        break;
      default: // three_quarter
        camera.position.set(1.18, 1.32, 3.28);
        controls.target.set(-0.24, 0.88, 0.0);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'milo_feather_play' || activeAnim === 'rani_feather_disdain') {
    const focusY = 0.28;
    switch (preset) {
      case 'front':
        camera.position.set(-0.22, 0.72, 2.22);
        controls.target.set(-0.22, focusY, 0);
        break;
      case 'side_right':
        camera.position.set(2.05, 0.64, 0.36);
        controls.target.set(-0.14, focusY, 0);
        break;
      case 'over_shoulder':
        camera.position.set(-1.24, 0.8, -0.86);
        controls.target.set(0.14, focusY, 0);
        break;
      case 'closeup':
        camera.position.set(0.16, 0.48, 1.48);
        controls.target.set(-0.08, 0.24, 0);
        break;
      default: // three_quarter
        camera.position.set(0.84, 0.8, 2.18);
        controls.target.set(-0.22, focusY, 0);
        break;
    }
    controls.update();
    return;
  }
  if (activeAnim === 'milo_blanket_cower') {
    switch (preset) {
      case 'front':
        camera.position.set(-0.1, 0.34, 0.96);
        controls.target.set(-0.08, 0.1, 0.08);
        break;
      case 'side_right':
        camera.position.set(0.95, 0.36, 0.2);
        controls.target.set(-0.06, 0.1, 0.04);
        break;
      case 'over_shoulder':
        camera.position.set(-0.68, 0.56, 0.72);
        controls.target.set(-0.04, 0.1, 0.06);
        break;
      case 'closeup':
        camera.position.set(0.06, 0.24, 0.68);
        controls.target.set(-0.06, 0.1, 0.12);
        break;
      default: // three_quarter
        camera.position.set(0.46, 0.42, 0.92);
        controls.target.set(-0.08, 0.11, 0.06);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'rani_swat_milo' || activeAnim === 'pet_rescue_team') {
    const focusY = 0.28;
    switch (preset) {
      case 'front':
        camera.position.set(-0.18, 0.72, 2.05);
        controls.target.set(-0.18, focusY, 0);
        break;
      case 'side_right':
        camera.position.set(1.95, 0.64, 0.22);
        controls.target.set(-0.12, focusY, 0);
        break;
      case 'over_shoulder':
        camera.position.set(-1.25, 0.82, 1.05);
        controls.target.set(0.02, focusY, 0);
        break;
      case 'closeup':
        camera.position.set(-0.14, 0.52, 1.48);
        controls.target.set(-0.16, focusY, 0);
        break;
      default: // three_quarter
        camera.position.set(0.85, 0.82, 1.85);
        controls.target.set(-0.18, focusY, 0);
        break;
    }
    controls.update();
    return;
  }

  if (activeAnim === 'kandy_comfort_milo') {
    switch (preset) {
      case 'front':
        camera.position.set(-0.18, 1.05, 2.55);
        controls.target.set(-0.16, 0.62, 0.1);
        break;
      case 'side_right':
        camera.position.set(2.35, 0.92, 0.35);
        controls.target.set(-0.08, 0.58, 0.12);
        break;
      case 'over_shoulder':
        camera.position.set(-1.15, 1.25, -0.95);
        controls.target.set(-0.05, 0.42, 0.28);
        break;
      case 'closeup':
        camera.position.set(0.88, 0.72, 1.32);
        controls.target.set(-0.12, 0.32, 0.26);
        break;
      default: // three_quarter
        camera.position.set(1.38, 1.12, 2.28);
        controls.target.set(-0.18, 0.62, 0.1);
        break;
    }
    controls.update();
    return;
  }

  // Milestone 2 Human camera presets
  const seatY = activeAnim === 'phone_seated' ? 0.96 : 1.08;
  switch (preset) {
    case 'front':
      camera.position.set(0.0, seatY + 0.32, 2.55);
      controls.target.set(0, seatY, 0);
      break;
    case 'side_right':
      camera.position.set(2.9, seatY + 0.26, 0.22);
      controls.target.set(0, seatY - 0.06, 0);
      break;
    case 'over_shoulder':
      camera.position.set(-0.62, seatY + 0.52, -1.05);
      controls.target.set(0.05, seatY + 0.14, 0.35);
      break;
    case 'closeup':
      if (activeAnim === 'vr_gameplay') {
        camera.position.set(0.68, 1.56, 1.05);
        controls.target.set(0, 1.48, 0.08);
      } else {
        camera.position.set(0.72, seatY + 0.34, 1.02);
        controls.target.set(0.04, seatY + 0.2, 0.14);
      }
      break;
    default: // three_quarter
      camera.position.set(1.52, seatY + 0.42, 2.35);
      controls.target.set(0, seatY, 0);
      break;
  }
  controls.update();
}

function renderPhasePills(): void {
  const opts = PHASE_OPTIONS[activeAnim];
  phasePillsEl.innerHTML = '';
  for (const opt of opts) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip-btn${opt.id === activePhase ? ' active' : ''}`;
    btn.textContent = opt.label;
    btn.dataset.phase = opt.id;
    btn.addEventListener('click', () => {
      activePhase = opt.id;
      seqElapsed = 0;
      resetActionCaches();
      renderPhasePills();
      if (
        activeAnim === 'visitor_spotlight' ||
        activeAnim === 'visitor_seated' ||
        activeAnim === 'pose_fixes_qa' ||
        activeAnim === 'napping_eyes_qa' ||
        activeAnim === 'audit_polish_qa'
      ) {
        applyCameraPreset(activeCamPreset);
      }
      syncSceneForElapsed(0.016, true);
    });
    phasePillsEl.appendChild(btn);
  }
}

function resetActionCaches(): void {
  lastKandyAction = 'none';
  lastRaniAction = 'none';
  lastRajaAction = 'none';
  lastBillieAction = 'none';
  lastMiloAction = 'none';
}

function resolveKandyM2Frame(): {
  agentState: AgentActivityState;
  speed: number;
  carried: CarriedPropKind;
  action: KandyRoutineAction;
  actionTime: number;
  label: string;
  bubble: string;
} {
  if (activeAnim === 'phone_seated' || activeAnim === 'phone_walking') {
    const isWalk = activeAnim === 'phone_walking';
    const baseState: AgentActivityState = isWalk ? 'walking' : 'sitting';
    const baseSpeed = isWalk ? 0.95 : 0;
    const bubbleIdx = Math.floor(seqElapsed / 4.2) % PHONE_BUBBLES.length;
    const bubble = PHONE_BUBBLES[bubbleIdx];

    if (activePhase === 'pull') {
      const t = seqElapsed % 1.4;
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_pull_out',
        actionTime: Math.min(1.1, t),
        label: `Phase: Pocket Pull-Out (${t.toFixed(1)}s / 1.1s)`,
        bubble: '👓 Kandy: "Hang on, let me grab my phone from my pocket… 📱"',
      };
    }
    if (activePhase === 'scroll') {
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_doom_scroll',
        actionTime: seqElapsed,
        label: isWalk ? 'Phase: Walking + Doom-Scrolling (w/ Glances)' : 'Phase: Seated Doom-Scrolling (Thumb Flicks)',
        bubble,
      };
    }
    if (activePhase === 'put_away') {
      const t = seqElapsed % 1.35;
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_put_away',
        actionTime: Math.min(1.0, t),
        label: `Phase: Pocket Put-Away (${t.toFixed(1)}s / 1.0s)`,
        bubble: '👓 Kandy: "Right, enough scrolling — back in the pocket! 📱"',
      };
    }

    const c = seqElapsed % 12.0;
    if (c < 0.8) {
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'none',
        action: 'none',
        actionTime: 0,
        label: isWalk ? 'Auto Cycle: Strolling Idle…' : 'Auto Cycle: Seated Relaxing…',
        bubble: '👓 Kandy: "Hmm, wonder what the latest scores are…"',
      };
    }
    if (c < 1.9) {
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_pull_out',
        actionTime: c - 0.8,
        label: 'Auto Cycle: Pulling Phone from Pocket',
        bubble: '👓 Kandy: "Let’s see what’s happening on the feed today… 📱"',
      };
    }
    if (c < 10.1) {
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_doom_scroll',
        actionTime: c - 1.9,
        label: isWalk ? 'Auto Cycle: Walking & Doom-Scrolling' : 'Auto Cycle: Seated Doom-Scrolling',
        bubble,
      };
    }
    if (c < 11.1) {
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_put_away',
        actionTime: c - 10.1,
        label: 'Auto Cycle: Putting Phone Back in Pocket',
        bubble: '👓 Kandy: "Better stop scrolling before Rani yells for the door! 📱"',
      };
    }
    return {
      agentState: baseState,
      speed: baseSpeed,
      carried: 'none',
      action: 'none',
      actionTime: 0,
      label: 'Auto Cycle: Phone Stowed in Pocket',
      bubble: '👓 Kandy: "Back to chilling…"',
    };
  }

  // Meta Quest VR Gameplay
  const vrBubble = VR_BUBBLES[Math.floor(seqElapsed / 4.5) % VR_BUBBLES.length];
  if (activePhase === 'put_on') {
    const t = seqElapsed % 2.8;
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_put_on',
      actionTime: Math.min(2.4, t),
      label: `Phase: Putting On Meta Quest (${Math.min(2.4, t).toFixed(1)}s / 2.4s)`,
      bubble: '👓 Kandy: "Headset on, strap snug, Touch controllers ready! 🥽"',
    };
  }
  if (activePhase === 'slash') {
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: seqElapsed % 4.5,
      label: 'Phase: VR Move 1 — Beat-Saber Dual Slashes',
      bubble: '👓 Kandy: "Left! Right! Down-slash! New Beat Saber combo!! 🥽⚔️"',
    };
  }
  if (activePhase === 'aim') {
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: 4.5 + (seqElapsed % 3.5),
      label: 'Phase: VR Move 2 — 3D Scene Scan, Aim & Virtual Grab',
      bubble: '👓 Kandy: "Ooh, grab that floating holo-cube — pew pew!! 🥽🎯"',
    };
  }
  if (activePhase === 'duck') {
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: 8.0 + (seqElapsed % 4.0),
      label: 'Phase: VR Move 3 — Crouch Wall-Dodge & Victory Fist Pump',
      bubble: '👓 Kandy: "WHOA duck!! Haha — cleared it! YES!! 🥽🏆"',
    };
  }
  if (activePhase === 'take_off') {
    const t = seqElapsed % 2.5;
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_take_off',
      actionTime: Math.min(2.1, t),
      label: `Phase: Taking Off Meta Quest (${Math.min(2.1, t).toFixed(1)}s / 2.1s)`,
      bubble: '👓 Kandy: "Phew, what a workout — back onto the Baker’s Rack! 🥽"',
    };
  }

  const c = seqElapsed % 17.5;
  if (c < 2.4) {
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_put_on',
      actionTime: c,
      label: 'Auto Cycle: Putting On Meta Quest Headset',
      bubble: '👓 Kandy: "Time for a quick VR session in the Living Room! 🥽"',
    };
  }
  if (c < 14.4) {
    const playT = c - 2.4;
    const sub =
      playT < 4.5
        ? 'VR Move 1: Beat-Saber Slashes'
        : playT < 8.0
          ? 'VR Move 2: 3D Scan, Aim & Grab'
          : 'VR Move 3: Crouch-Duck & Fist Pump';
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: playT,
      label: `Auto Cycle: ${sub}`,
      bubble: vrBubble,
    };
  }
  if (c < 16.5) {
    return {
      agentState: 'standing_use',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_take_off',
      actionTime: c - 14.4,
      label: 'Auto Cycle: Taking Off Meta Quest Headset',
      bubble: '👓 Kandy: "Right, headset off and safely back on the Baker’s Rack! 🥽"',
    };
  }
  return {
    agentState: 'idle',
    speed: 0,
    carried: 'vr_gear',
    action: 'none',
    actionTime: 0,
    label: 'Auto Cycle: Holding VR Gear to Return',
    bubble: '👓 Kandy: "Hope Raja didn’t steal my seat while I had the visor on…"',
  };
}

function updateLiveReadout(): void {
  const modeStr = glbEnabled ? '3D GLB' : 'Classic';
  livePhaseBadgeEl.textContent = `${modeStr} • ${currentBadgeText}`;
  sampleBubbleEl.textContent = currentBubbleText;
}

function setKandyActionSynced(action: KandyRoutineAction, elapsedSec: number): void {
  if (action !== lastKandyAction) {
    kandyRig.setKandyAction(action);
    lastKandyAction = action;
  }
  kandyRig.setKandyActionElapsed(elapsedSec);
}

function setRaniActionSynced(action: CatRoutineAction, elapsedSec: number): void {
  if (action !== lastRaniAction) {
    raniRig.setCatAction(action);
    lastRaniAction = action;
  }
  raniRig.setCatActionElapsed(elapsedSec);
}

function setRajaActionSynced(action: CatRoutineAction, elapsedSec: number): void {
  if (action !== lastRajaAction) {
    rajaRig.setCatAction(action);
    lastRajaAction = action;
  }
  rajaRig.setCatActionElapsed(elapsedSec);
}

function setBillieActionSynced(action: CatRoutineAction, elapsedSec: number): void {
  if (action !== lastBillieAction) {
    billieRig.setCatAction(action);
    lastBillieAction = action;
  }
  billieRig.setCatActionElapsed(elapsedSec);
}

function setMiloActionSynced(action: MiloRoutineAction, elapsedSec: number): void {
  if (action !== lastMiloAction) {
    miloRig.setMiloAction(action);
    lastMiloAction = action;
  }
  miloRig.setMiloActionElapsed(elapsedSec);
}

function showBlanketCowerMode(visible: boolean, posX: number, posZ: number, yaw: number, elapsed: number, comforted: boolean): void {
  blanketProp.visible = visible;
  blanketProp.position.set(posX, 0, posZ);
  blanketProp.rotation.set(0, yaw, 0);
  setMiloBlanketMode(blanketProp, visible ? 'cower' : 'flat');
  if (visible) {
    animateMiloCowerBlanket(blanketProp, elapsed, comforted);
  }
}

function syncSceneForElapsed(dt: number, instantSnap = false): void {
  // Default hide all actors & props, then activate the current showcase!
  for (const r of allRigs) r.root.visible = false;
  kandyRig.setCarriedItem('none');
  miloRig.setCarriedItem('none');
  seatProp.visible = false;
  featherToyShowcase.visible = false;
  showBlanketCowerMode(false, 0, 0, 0, 0, false);
  floorDisc.scale.set(1, 1, 1);
  trimRing.scale.set(1, 1, 1);

  for (let i = 0; i < walkStrips.length; i++) {
    walkStrips[i].visible = activeAnim === 'phone_walking';
  }

  if (activeAnim === 'audit_polish_qa') {
    if (activePhase === 'pet_wake_stretch') {
      // Show Milo (-0.44) & Raja (+0.44) cycling a crisp post-nap wake-up stretch + ear twitches!
      miloRig.root.visible = true;
      rajaRig.root.visible = true;
      const cycle = seqElapsed % 3.8;
      if (cycle < 0.9) {
        miloRig.syncAndUpdate(dt, { x: -0.44, y: 0, z: 0 }, 0.35, 'napping', 0, false, 0, -1, -1, instantSnap);
        rajaRig.syncAndUpdate(dt, { x: 0.44, y: 0, z: 0 }, -0.35, 'napping', 0, false, 0, -1, -1, instantSnap);
      } else {
        miloRig.syncAndUpdate(dt, { x: -0.44, y: 0, z: 0 }, 0.35, 'idle', 0, false, 0, -1, -1, false);
        rajaRig.syncAndUpdate(dt, { x: 0.44, y: 0, z: 0 }, -0.35, 'idle', 0, false, 0, -1, -1, false);
      }
      currentBadgeText = `Pet Micro-Life • Wake Stretch (${miloRig.isPetWakeStretching ? 'STRETCHING' : cycle < 0.9 ? 'Napping' : 'Idle + Ear Twitch'})`;
      currentBubbleText = '🐾 Milo & Raja wake from a nap into a full front-paw bow stretch with natural ear twitches!';
      updateLiveReadout();
      return;
    }
    kandyRig.root.visible = true;
    const act = activePhase as KandyRoutineAction;
    const seated = act === 'sofa_game_racing' || act === 'watch_tv';
    seatProp.visible = seated;
    const prop: CarriedPropKind =
      act === 'sofa_game_racing'
        ? 'gamepad_p1'
        : act === 'watch_tv'
          ? 'tv_remote'
          : act === 'wash_dishes'
            ? 'clean_dish'
            : 'none';
    const tOffset =
      act === 'clean_glasses'
        ? 1.5
        : act === 'take_shower'
          ? 1.2
          : act === 'cough'
            ? 0.72
            : act === 'arcade_moan'
              ? 0.6
              : act === 'wash_hands'
                ? 0.9
                : act === 'wash_dishes'
                  ? 0.9
                  : act === 'pull_trousers_down'
                    ? 0.35
                    : act === 'burpees'
                      ? 1.15
                      : act === 'sofa_game_racing'
                        ? 0.95
                        : 2.3;
    kandyRig.setCarriedItem(prop);
    setKandyActionSynced(act, seqElapsed + tOffset);
    kandyRig.syncAndUpdate(
      dt,
      seated ? { x: 0, y: 0.45, z: 0.02 } : { x: 0, y: 0, z: 0 },
      0,
      seated ? 'sitting' : 'standing_use',
      0,
      false,
      0,
      -1,
      -1,
      instantSnap
    );
    currentBadgeText = `Audit Polish QA • ${act} (prop: ${prop})`;
    currentBubbleText = `✨ Inspecting upgraded "${act}" • Orbit 360° or switch angle chips!`;
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'pose_fixes_qa') {
    kandyRig.root.visible = true;
    const act = activePhase as KandyRoutineAction;
    const prop: CarriedPropKind =
      act === 'brush_teeth'
        ? 'toothbrush'
        : act === 'kettlebell_swings'
          ? 'kettlebell'
          : 'none';
    const tOffset =
      act === 'wash_face'
        ? 1.15
        : act === 'brush_teeth'
          ? 1.2
          : act === 'kettlebell_swings'
            ? 0.42
            : act === 'groom_beard'
              ? 1.8
              : act === 'scratch_head'
                ? 1.5
                : act === 'scratch_bum'
                  ? 1.5
                  : 1.0;
    kandyRig.setCarriedItem(prop);
    setKandyActionSynced(act, seqElapsed + tOffset);
    kandyRig.syncAndUpdate(dt, { x: 0, y: 0, z: 0 }, 0, 'standing_use', 0, false, 0, -1, -1, instantSnap);
    currentBadgeText = `Pose Fix QA • ${act} (prop: ${prop})`;
    currentBubbleText = `🎯 Inspecting FK-calibrated "${act}" • Orbit 360° or switch angle chips!`;
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'napping_eyes_qa') {
    if (activePhase === 'maggie') ensureVisitorRigsLoaded();
    const rigMap: Record<string, CharacterRig | undefined> = {
      kandy: kandyRig,
      maggie: visitorRigs.get('maggie'),
      rani: raniRig,
      raja: rajaRig,
      billie: billieRig,
      milo: miloRig,
    };
    const rig = rigMap[activePhase] ?? kandyRig;
    rig.root.visible = true;
    if (activePhase === 'kandy' || activePhase === 'maggie') {
      rig.setCarriedItem('none');
      rig.setKandyAction('none');
      rig.setKandyActionElapsed(0);
    } else if (activePhase === 'milo') {
      rig.setMiloAction('none');
    } else {
      rig.setCatAction('none');
    }
    rig.syncAndUpdate(dt, { x: 0, y: 0, z: 0 }, 0, 'napping', 0, false, 0, -1, -1, instantSnap);
    currentBadgeText = `Napping Closed Eyes • ${activePhase} (eyesClosed=${rig.isEyesClosed})`;
    currentBubbleText = `😴 ${activePhase} peacefully napping with closed sleeping eyelids!`;
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'visitors_lineup') {
    ensureVisitorRigsLoaded();
    floorDisc.scale.set(1.65, 1, 1.35);
    trimRing.scale.set(1.65, 1.35, 1);
    const lineupOrder: Array<{ id: 'kandy' | HumanVisitorId; x: number; z: number; yaw: number }> = [
      { id: 'hope', x: -1.86, z: 0.22, yaw: 0.18 },
      { id: 'maggie', x: -1.24, z: 0.08, yaw: 0.12 },
      { id: 'suky', x: -0.62, z: 0.0, yaw: 0.05 },
      { id: 'lacy', x: 0.0, z: -0.04, yaw: 0.0 },
      { id: 'gavin', x: 0.62, z: 0.0, yaw: -0.05 },
      { id: 'kandy', x: 1.24, z: 0.08, yaw: -0.12 },
      { id: 'max', x: 1.86, z: 0.22, yaw: -0.18 },
    ];
    const modeState: AgentActivityState =
      activePhase === 'walking'
        ? 'walking'
        : activePhase === 'talking'
          ? 'talking'
          : 'idle';
    const spd = activePhase === 'walking' ? 1.15 : 0;
    let readyCount = 0;
    for (const slot of lineupOrder) {
      const rig = slot.id === 'kandy' ? kandyRig : visitorRigs.get(slot.id);
      if (!rig) continue;
      rig.root.visible = true;
      rig.setCarriedItem('none');
      rig.setKandyAction(activePhase === 'cheering' ? 'arcade_cheer' : 'none');
      rig.setKandyActionElapsed(seqElapsed);
      rig.syncAndUpdate(dt, { x: slot.x, y: 0, z: slot.z }, slot.yaw, modeState, spd, false, 0, -1, -1, instantSnap);
      if (rig.isGlbPilotReady) readyCount++;
    }
    currentBadgeText = `Phase 3 Cast Lineup (${readyCount}/7 GLBs Ready) • Hope 1.40m → Max 1.85m`;
    currentBubbleText =
      '👥 Full Family & Friends Height Lineup: 🦋 Hope (1.40m) • 💐 Maggie (1.65m) • 🪷 Suky (1.66m) • 🌷 Lacy (1.68m) • 🕶️ Gavin (1.78m) • 👓 Kandy (1.80m) • ⚒️ Max (1.85m)';
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'visitor_spotlight' || activeAnim === 'visitor_seated') {
    ensureVisitorRigsLoaded();
    const vid = (HUMAN_VISITOR_IDS.includes(activePhase as HumanVisitorId)
      ? activePhase
      : 'suky') as HumanVisitorId;
    const rig = visitorRigs.get(vid);
    const desc = getCastDescriptor(vid);
    if (rig) {
      rig.root.visible = true;
      rig.setCarriedItem('none');
      rig.setKandyAction('none');
      rig.setKandyActionElapsed(seqElapsed);
      if (activeAnim === 'visitor_seated') {
        seatProp.visible = true;
        rig.syncAndUpdate(
          dt,
          { x: 0, y: 0.45, z: 0.02 },
          0,
          'sitting',
          0,
          false,
          0,
          -1,
          -1,
          instantSnap
        );
      } else {
        const c = seqElapsed % 9.0;
        const st: AgentActivityState = c < 3.0 ? 'idle' : c < 6.0 ? 'walking' : 'talking';
        const spd = st === 'walking' ? 1.15 : 0;
        if (st === 'walking' && playing) {
          walkScrollZ = (walkScrollZ - dt * 0.92 * playbackSpeed) % 0.45;
        }
        for (let i = 0; i < walkStrips.length; i++) {
          walkStrips[i].visible = st === 'walking';
          walkStrips[i].position.z = (i - 3) * 0.45 + walkScrollZ;
        }
        rig.syncAndUpdate(dt, { x: 0, y: 0, z: 0 }, 0, st, spd, false, 0, -1, -1, instantSnap);
      }
      const dbg = rig.getInspectorDebugInfo();
      const readyLabel = rig.isGlbPilotReady ? `GLB Ready (${dbg.triangleCount.toLocaleString()} tris)` : 'Loading GLB…';
      currentBadgeText = `${desc.displayName} (${desc.targetHeight.toFixed(2)}m) • ${readyLabel} • ${dbg.activeClip}`;
      currentBubbleText = VISITOR_SAMPLE_LINES[vid];
    }
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'feather_wand_closeup') {
    featherToyShowcase.visible = true;
    currentBadgeText = 'Standalone Cat Feather Stick Toy beside Milo’s Tug Rope & Ball';
    currentBubbleText =
      '🪶 Beechwood dowel + teal foam grip + silver eyelet + curved cord + brass bell + 5 colorful feathers (0 PointLights)';
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'kandy_feather_play') {
    const useRani = activePhase === 'auto_rani';
    const catRig = useRani ? raniRig : rajaRig;
    kandyRig.root.visible = true;
    catRig.root.visible = true;

    let playT = seqElapsed % 3.6;
    if (activePhase === 'stalk') {
      playT = seqElapsed % 1.45;
    } else if (activePhase === 'wiggle') {
      playT = 1.45 + (seqElapsed % 0.75);
    } else if (activePhase === 'pounce') {
      playT = 2.2 + (seqElapsed % 0.8);
    }

    const pounceSurge =
      playT >= 2.24 && playT < 2.8 ? Math.sin(((playT - 2.24) / 0.56) * Math.PI) * 0.16 : 0;
    const catX = 0.68 - pounceSurge;

    kandyRig.setCarriedItem('feather_wand');
    setKandyActionSynced('feather_tease', playT);
    if (useRani) {
      setRaniActionSynced('feather_pounce', playT);
    } else {
      setRajaActionSynced('feather_pounce', playT);
    }

    kandyRig.syncAndUpdate(dt, { x: -0.54, y: 0, z: 0 }, Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);
    catRig.syncAndUpdate(dt, { x: catX, y: 0, z: 0 }, -Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);

    if (playT < 1.45) {
      currentBadgeText = useRani
        ? 'Kandy Waving Feather Wand → Selective Queen Rani Stalks!'
        : 'Kandy Waving Feather Wand → Raja Low Predator Stalk';
      currentBubbleText = useRani
        ? '👑 Queen Rani: "Oh, very well Kandy… ONE dignified royal stalk! 🪶👑"'
        : '👓 Kandy: "Look at the pretty feathers Raja — go on, get it! 🪶😄"';
    } else if (playT < 2.2) {
      currentBadgeText = 'Low Quivering Bait → Iconic Feline Butt-Wiggle Lock-On!';
      currentBubbleText = useRani
        ? '👑 Queen Rani: "*regal butt-wiggle* Target acquired… 🪶👀"'
        : '👼 Raja: "*intense butt-wiggle* LOCKED ON!! HERE I COME!! 🪶🐾"';
    } else if (playT < 2.85) {
      currentBadgeText = 'BALLISTIC POUNCE! → Kandy Whips Wand High Out of Reach!';
      currentBubbleText = '👓 Kandy: "*WHOOSH!* HAHA — TOO SLOW!! Missed it by a whisker! 🪶😂"';
    } else {
      currentBadgeText = 'Baffled Landing Look-Up → Kandy Cheeky Reset';
      currentBubbleText = useRani
        ? '👑 Queen Rani: "Hmph! That feather cheated, Kandy! 👑😤"'
        : '👼 Raja: "WAIT — WHERE DID THE BIRDIE GO?! Again!! 🪶😳"';
    }
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'milo_feather_play') {
    const useRaja = activePhase === 'auto_raja';
    const catRig = useRaja ? rajaRig : billieRig;
    miloRig.root.visible = true;
    catRig.root.visible = true;

    let playT = seqElapsed % 3.6;
    if (activePhase === 'stalk') {
      playT = seqElapsed % 1.45;
    } else if (activePhase === 'wiggle') {
      playT = 1.45 + (seqElapsed % 0.75);
    } else if (activePhase === 'pounce') {
      playT = 2.2 + (seqElapsed % 0.8);
    }

    const pounceSurge =
      playT >= 2.24 && playT < 2.8 ? Math.sin(((playT - 2.24) / 0.56) * Math.PI) * 0.14 : 0;
    const miloHopBack =
      playT >= 2.2 && playT < 2.75 ? Math.sin(((playT - 2.2) / 0.55) * Math.PI) * 0.08 : 0;

    miloRig.setCarriedItem('feather_wand');
    setMiloActionSynced('feather_tease', playT);
    if (useRaja) {
      setRajaActionSynced('feather_pounce', playT);
    } else {
      setBillieActionSynced('feather_pounce', playT);
    }

    miloRig.syncAndUpdate(dt, { x: -0.46 - miloHopBack, y: 0, z: 0 }, Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);
    catRig.syncAndUpdate(dt, { x: 0.5 - pounceSurge, y: 0, z: 0 }, -Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);

    const catName = useRaja ? 'Raja' : 'Billie';
    if (playT < 1.45) {
      currentBadgeText = `Milo Waving Stick in Mouth → ${catName} Stalking Feathers!`;
      currentBubbleText = `🎀 Milo: "*muffled around stick* C’mon ${catName}!! Catch the feathers!! 🪶🐶"`;
    } else if (playT < 2.2) {
      currentBadgeText = `Milo Play-Bow Low Bait → ${catName} Butt-Wiggle Launch Prep!`;
      currentBubbleText = `👼 ${catName}: "*butt wiggle* Right then little pup, I’m getting that feather! 🪶🐾"`;
    } else if (playT < 2.85) {
      currentBadgeText = `POUNCE! → Milo Hops & Yanks Feather Stick Up-and-Away!`;
      currentBubbleText = `🎀 Milo: "*BOING + YANK!* HEHE TOO SLOW ${catName.toUpperCase()}!! 🪶💨"`;
    } else {
      currentBadgeText = `${catName} Lands Baffled → Milo Wags Tail Triumphantly!`;
      currentBubbleText = `👼 ${catName}: "Oi! Cheeky little dog whipped it away at the last second! 🪶😆"`;
    }
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'rani_feather_disdain') {
    miloRig.root.visible = true;
    raniRig.root.visible = true;

    let raniT = seqElapsed % 3.2;
    if (activePhase === 'sniff') {
      raniT = seqElapsed % 0.95;
    } else if (activePhase === 'turn_away') {
      raniT = 1.85 + (seqElapsed % 1.35);
    }

    miloRig.setCarriedItem('feather_wand');
    setMiloActionSynced('feather_tease', seqElapsed % 1.45);
    setRaniActionSynced('feather_disdain', raniT);

    miloRig.syncAndUpdate(dt, { x: -0.46, y: 0, z: 0 }, Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);
    raniRig.syncAndUpdate(dt, { x: 0.46, y: 0, z: 0 }, -Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);

    if (raniT < 0.95) {
      currentBadgeText = 'Milo Enthusiastically Waves Stick → Queen Rani Sniffs Unimpressed';
      currentBubbleText =
        '🎀 Milo: "*waving excitedly* Wanna play Queen Rani?! 🪶🐶" • 👑 Rani: "*sniffs coldly* Really, Milo…"';
    } else {
      currentBadgeText = 'Queen Rani Chin-Up 65° Snub + Annoyed Tail-Tip Flick!';
      currentBubbleText =
        '👑 Queen Rani: "A Queen does NOT chase a slobbery dog-waved stick. Kindly take it elsewhere. 👑😒"';
    }
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'rani_swat_milo') {
    raniRig.root.visible = true;
    miloRig.root.visible = true;

    let raniT = seqElapsed % 2.4;
    let miloAction: MiloRoutineAction = 'none';
    let miloT = 0;
    let miloX = 0.46;
    let miloState: AgentActivityState = 'idle';

    if (activePhase === 'coil') {
      raniT = seqElapsed % 0.65;
      miloAction = 'happy_prance';
      miloT = seqElapsed;
      currentBadgeText = 'Phase: Queen Rani Coils & Glares at Loud Milo';
      currentBubbleText = '👑 Queen Rani: "Milo! Quiet down! You are disturbing my royal peace!! 👑😠"';
    } else if (activePhase === 'swat') {
      const sub = seqElapsed % 0.9;
      raniT = 0.65 + Math.min(0.63, sub);
      miloAction = 'swat_recoil';
      miloT = sub;
      miloX = 0.46 + Math.min(1, sub / 0.35) * 0.16;
      currentBadgeText = 'Phase: Double Creamy-Paw Swat (BAP! BAP!) + Startled Recoil';
      currentBubbleText = '👑 Queen Rani: "*BAP! BAP!* Silence, noisy Chihuahua!!" • 🎀 Milo: "YIP!! 😰"';
    } else if (activePhase === 'crouch') {
      raniT = 1.55;
      miloAction = 'swat_recoil';
      miloT = 0.78 + (seqElapsed % 0.62);
      miloX = 0.64;
      currentBadgeText = 'Phase: Milo Hunched Scramble Ready to Bolt to Blanket';
      currentBubbleText = '🎀 Milo: "Eek!! I was only playing!! Running to my blanket!! 🐾💨"';
    } else {
      // Auto full 2.4s loop: 0..0.65s coil & Milo bouncing -> 0.65..1.35s swat & recoil -> 1.35..2.4s Rani boundary hold & Milo crouch!
      const c = seqElapsed % 2.4;
      raniT = Math.min(1.98, c);
      if (c < 0.65) {
        miloAction = 'happy_prance';
        miloT = c;
        miloX = 0.44;
        currentBadgeText = 'Auto Cycle: Milo Being Loud → Rani Coils to Swat';
        currentBubbleText = '🎀 Milo: "ARF ARF! PLAYTIME!!" • 👑 Rani: "ENOUGH, you noisy creature!! 👑😠"';
      } else if (c < 1.55) {
        miloAction = 'swat_recoil';
        miloT = c - 0.65;
        miloX = 0.44 + Math.min(1, (c - 0.65) / 0.45) * 0.18;
        currentBadgeText = 'Auto Cycle: Rani Double-Swats (BAP!) → Milo Startled Flinch';
        currentBubbleText = '👑 Queen Rani: "*BAP!* Learn some royal manners!!" • 🎀 Milo: "YIP!! 😰"';
      } else {
        miloAction = 'swat_recoil';
        miloT = 0.9 + (c - 1.55) * 0.55;
        miloX = 0.62;
        currentBadgeText = 'Auto Cycle: Rani Holds Glare → Milo Scrambles to Bolt';
        currentBubbleText = '🎀 Milo: "I was just playing!! Bolting for my blanket!! 🛏️💨"';
      }
    }

    setRaniActionSynced('scold_swat', raniT);
    setMiloActionSynced(miloAction, miloT);
    raniRig.syncAndUpdate(dt, { x: -0.44, y: 0, z: 0 }, Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);
    miloRig.syncAndUpdate(dt, { x: miloX, y: 0, z: 0 }, -Math.PI / 2, miloState, 0, false, 0, -1, -1, instantSnap);
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'milo_blanket_cower') {
    const comforted =
      activePhase === 'comforted'
        ? true
        : activePhase === 'scared'
          ? false
          : (seqElapsed % 8.0) >= 4.5;
    showBlanketCowerMode(true, 0, 0, 0, seqElapsed, comforted);
    const bIdx = Math.floor(seqElapsed / 3.2) % MILO_COWER_BUBBLES.length;
    currentBadgeText = comforted
      ? 'Milo Under Blanket — Trembling Calming Down (Comforted)'
      : 'Milo Under Blanket — High-Freq Shaking & Popping Eyes Scanning!';
    currentBubbleText = comforted
      ? '🎀 Milo: "*sniffs* Thanks… I really was only playing… 🥺❤️"'
      : MILO_COWER_BUBBLES[bIdx];
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'pet_rescue_team') {
    const showRaja =
      activePhase === 'raja_protect'
        ? true
        : activePhase === 'billie_warn'
          ? false
          : (seqElapsed % 9.0) < 4.5;

    if (showRaja) {
      rajaRig.root.visible = true;
      showBlanketCowerMode(true, -0.24, 0, 0.22, seqElapsed, true);
      setRajaActionSynced('protect_milo', seqElapsed);
      rajaRig.syncAndUpdate(dt, { x: 0.24, y: 0, z: 0.04 }, -0.35, 'standing_use', 0, false, 0, -1, -1, instantSnap);
      currentBadgeText = 'Raja Standing Guard & Reassuring Milo Under Blanket';
      currentBubbleText =
        '👼 Raja: "Don’t worry little bro — I’ve got your back! She’s all bark, no bite! 💛" • 🎀 Milo: "*peeks out* Has she gone?! 👀"';
    } else {
      billieRig.root.visible = true;
      raniRig.root.visible = true;
      setBillieActionSynced('warn_rani', seqElapsed);
      setRaniActionSynced('none', 0);
      billieRig.syncAndUpdate(dt, { x: -0.34, y: 0, z: 0 }, Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);
      raniRig.syncAndUpdate(dt, { x: 0.34, y: 0, z: 0 }, -Math.PI / 2, 'standing_use', 0, false, 0, -1, -1, instantSnap);
      currentBadgeText = 'Officer / Big-Brother Billie Warning Queen Rani';
      currentBubbleText =
        '👼 Billie: "Leave little Milo alone, Rani. Let the lad play. 🕶️" • 👑 Rani: "Hmph! Fine… for now. 👑😒"';
    }
    updateLiveReadout();
    return;
  }

  if (activeAnim === 'kandy_comfort_milo') {
    kandyRig.root.visible = true;
    // Place Milo's blanket directly beneath Kandy's right patting palm (-X in Kandy's +Z facing = viewer's left!)
    // while keeping Kandy's planted flat left Adidas sneaker (+X) completely clear of the blanket skirt!
    showBlanketCowerMode(true, -0.02, 0.28, 0.25, seqElapsed, true);
    kandyRig.setCarriedItem('none');
    setKandyActionSynced('comfort_milo', seqElapsed);
    kandyRig.syncAndUpdate(dt, { x: 0.08, y: 0, z: -0.18 }, 0, 'standing_use', 0, false, 0, -1, -1, instantSnap);
    currentBadgeText = 'Kandy Single-Knee Kneel + Slow Gentle Blanket Pats';
    currentBubbleText =
      '👓 Kandy: "Aww, it’s okay Milo mate — *pat pat* — you were only playing! Queen Rani’s just being a diva! ❤️"';
    updateLiveReadout();
    return;
  }

  // Milestone 2: Phone & VR previews
  kandyRig.root.visible = true;
  const frame = resolveKandyM2Frame();
  seatProp.visible = activeAnim === 'phone_seated';
  const yPos = activeAnim === 'phone_seated' ? 0.45 : 0;

  kandyRig.setCarriedItem(frame.carried);
  setKandyActionSynced(frame.action, frame.actionTime);
  kandyRig.syncAndUpdate(dt, { x: 0, y: yPos, z: 0 }, 0, frame.agentState, frame.speed, false, 0, -1, -1, instantSnap);

  if (activeAnim === 'phone_walking' && playing) {
    walkScrollZ = (walkScrollZ - dt * 0.92 * playbackSpeed) % 0.45;
  }
  for (let i = 0; i < walkStrips.length; i++) {
    walkStrips[i].visible = activeAnim === 'phone_walking';
    walkStrips[i].position.z = (i - 3) * 0.45 + walkScrollZ;
  }

  currentBadgeText = frame.label;
  currentBubbleText = frame.bubble;
  updateLiveReadout();
}

// 6. Wire UI Events
document.querySelectorAll<HTMLButtonElement>('.anim-card').forEach((card) => {
  card.addEventListener('click', () => {
    const id = card.dataset.anim as PreviewAnimId;
    if (!id) return;
    activeAnim = id;
    activePhase = PHASE_OPTIONS[id][0]?.id ?? 'auto';
    seqElapsed = 0;
    resetActionCaches();
    document.querySelectorAll('.anim-card').forEach((c) => c.classList.toggle('active', c === card));
    renderPhasePills();
    applyCameraPreset('three_quarter');
    syncSceneForElapsed(0.016, true);
  });
});

document.querySelectorAll<HTMLButtonElement>('.chip-btn[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.chip-btn[data-cam]')
      .forEach((b) => b.classList.toggle('active', b === btn));
    applyCameraPreset(btn.dataset.cam ?? 'three_quarter');
  });
});

document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    playbackSpeed = Number(btn.dataset.speed ?? '1');
    document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

btnPlayPause.addEventListener('click', () => {
  playing = !playing;
  btnPlayPause.textContent = playing ? '⏸ Pause' : '▶ Play';
});

btnRigToggle.addEventListener('click', () => {
  glbEnabled = !glbEnabled;
  for (const rig of allRigs) {
    rig.setGlbPilotEnabled(glbEnabled);
  }
  btnRigToggle.textContent = glbEnabled ? '✨ 3D GLB Rig' : '🧱 Classic Rig';
  btnRigToggle.classList.toggle('active', glbEnabled);
  syncSceneForElapsed(0.016, true);
});

const handleResize = () => {
  const w = host.clientWidth;
  const h = Math.max(1, host.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
};
window.addEventListener('resize', handleResize);

renderPhasePills();
applyCameraPreset('three_quarter');
syncSceneForElapsed(0.016, true);

// 7. Render Loop & Disposal
let prevMs = performance.now();
let rafId = 0;
function animate(nowMs: number): void {
  rafId = requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
  prevMs = nowMs;
  if (playing) {
    seqElapsed += rawDt * playbackSpeed;
  }
  syncSceneForElapsed(playing ? rawDt * playbackSpeed : 0.0001);
  controls.update();
  renderer.render(scene, camera);
}
rafId = requestAnimationFrame(animate);

window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(rafId);
  window.removeEventListener('resize', handleResize);
  controls.dispose();
  renderer.dispose();
});
