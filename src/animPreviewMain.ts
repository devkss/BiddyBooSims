import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CharacterRig,
  type CarriedPropKind,
  type CatRoutineAction,
  type KandyRoutineAction,
  type MiloRoutineAction,
} from './render/CharacterRig';
import {
  animateMiloCowerBlanket,
  buildMiloBlanketMesh,
  setMiloBlanketMode,
} from './render/models/householdProps';
import type { AgentActivityState } from './sim/CharacterAgent';

type PreviewAnimId =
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

const PHASE_OPTIONS: Record<PreviewAnimId, readonly PhaseOption[]> = {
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

// 4. Live Production Household Cast Rigs (3D GLB + Classic Rig Parity!)
const kandyRig = new CharacterRig('kandy');
const raniRig = new CharacterRig('rani');
const rajaRig = new CharacterRig('raja');
const billieRig = new CharacterRig('billie');
const miloRig = new CharacterRig('milo');

const allRigs = [kandyRig, raniRig, rajaRig, billieRig, miloRig];
for (const rig of allRigs) {
  rig.setGlbPilotEnabled(true);
  rig.onGlbPilotReady = () => updateLiveReadout();
  scene.add(rig.root);
}

// 5. Preview State & Sequencer
let activeAnim: PreviewAnimId = 'rani_swat_milo';
let activePhase = 'auto';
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
let currentBubbleText = '👑 Queen Rani: "Milo! Quiet down this instant — *BAP!*"';

function applyCameraPreset(preset: string): void {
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
  seatProp.visible = false;
  showBlanketCowerMode(false, 0, 0, 0, 0, false);

  for (let i = 0; i < walkStrips.length; i++) {
    walkStrips[i].visible = activeAnim === 'phone_walking';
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
    activePhase = 'auto';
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
