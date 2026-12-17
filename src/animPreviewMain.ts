import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CharacterRig, type CarriedPropKind, type KandyRoutineAction } from './render/CharacterRig';
import type { AgentActivityState } from './sim/CharacterAgent';

type PreviewAnimId = 'phone_seated' | 'phone_walking' | 'vr_gameplay';

interface PhaseOption {
  id: string;
  label: string;
}

const PHASE_OPTIONS: Record<PreviewAnimId, readonly PhaseOption[]> = {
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
camera.position.set(1.55, 1.55, 2.35);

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
controls.target.set(0, 1.05, 0);
controls.minDistance = 0.85;
controls.maxDistance = 6.0;
controls.maxPolarAngle = Math.PI * 0.49;

// 2. Warm 3-Point Studio Lighting (0 extra scene complexity)
scene.add(new THREE.HemisphereLight(0xfef3c7, 0x334155, 0.95));
const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
keyLight.position.set(3.2, 5.2, 3.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
rimLight.position.set(-3.0, 2.8, -2.6);
scene.add(rimLight);

// 3. Circular Oak Turntable Floor & Subtle Treadmill Ring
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

// Moving subtle wood slat markers on floor to make walking speed super readable during Strolling Doom-Scroll!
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

// Cozy navy sofa-style seat prop shown only for Seated Phone Doom-Scroll!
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

// 4. Live Production Kandy Rig (3D GLB + Classic Rig Parity!)
const kandyRig = new CharacterRig('kandy');
kandyRig.setGlbPilotEnabled(true);
kandyRig.onGlbPilotReady = () => {
  updateLiveReadout();
};
scene.add(kandyRig.root);

// 5. Preview State & Sequencer
let activeAnim: PreviewAnimId = 'phone_seated';
let activePhase = 'auto';
let playing = true;
let playbackSpeed = 1.0;
let seqElapsed = 0;
let glbEnabled = true;
let lastAction: KandyRoutineAction = 'none';
let walkScrollZ = 0;

function applyCameraPreset(preset: string): void {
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
      lastAction = 'none';
      renderPhasePills();
      syncKandyPoseForElapsed(0.016, true);
    });
    phasePillsEl.appendChild(btn);
  }
}

function resolveAnimationFrame(): {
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

    // Auto full cycle: 0.8s idle -> 1.1s pull-out -> 8.2s scroll -> 1.0s put-away -> 0.9s idle (12.0s total)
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
        label: 'Auto Cycle: Pulling Phone from Right Pocket…',
        bubble: '👓 Kandy: "Let’s grab the phone from my pocket… 📱"',
      };
    }
    if (c < 10.1) {
      return {
        agentState: baseState,
        speed: baseSpeed,
        carried: 'smartphone',
        action: 'phone_doom_scroll',
        actionTime: c - 1.9,
        label: isWalk ? 'Auto Cycle: Walking & Doom-Scrolling 📱' : 'Auto Cycle: Seated Doom-Scrolling 📱',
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
        label: 'Auto Cycle: Slipping Phone Back in Pocket…',
        bubble: '👓 Kandy: "Right, back in the trouser pocket! 📱"',
      };
    }
    return {
      agentState: baseState,
      speed: baseSpeed,
      carried: 'none',
      action: 'none',
      actionTime: 0,
      label: 'Auto Cycle: Done — Back to Idle!',
      bubble: '👓 Kandy: "Good catch-up that!"',
    };
  }

  // Meta Quest VR Gameplay
  if (activePhase === 'put_on') {
    const t = seqElapsed % 2.8;
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_put_on',
      actionTime: Math.min(2.4, t),
      label: `Phase: Putting On Meta Quest 3 (${Math.min(2.4, t).toFixed(1)}s / 2.4s)`,
      bubble: '👓 Kandy: "Headset on, straps snug — calibrating guardian boundary… 🥽"',
    };
  }
  if (activePhase === 'slash') {
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: seqElapsed % 4.5,
      label: 'Phase: VR Play — Beat-Saber Dual Rhythm Slashing ⚔️',
      bubble: VR_BUBBLES[0],
    };
  }
  if (activePhase === 'aim') {
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: 4.5 + (seqElapsed % 3.5),
      label: 'Phase: VR Play — 3D World Scan, Aim & Virtual Grab 🎯',
      bubble: '👓 Kandy: "Locking onto targets — grabbing that virtual console! 🥽🎯"',
    };
  }
  if (activePhase === 'duck') {
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: 8.0 + (seqElapsed % 4.0),
      label: 'Phase: VR Play — Obstacle Crouch-Duck, Dodge & Cheer! 🏃',
      bubble: VR_BUBBLES[1],
    };
  }
  if (activePhase === 'take_off') {
    const t = seqElapsed % 2.5;
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_take_off',
      actionTime: Math.min(2.1, t),
      label: `Phase: Taking Off Meta Quest 3 (${Math.min(2.1, t).toFixed(1)}s / 2.1s)`,
      bubble: '👓 Kandy: "Phew, what a workout — back onto the Baker’s Rack! 🥽"',
    };
  }

  // Auto Full VR Cycle: 0.7s carry -> 2.4s put-on -> 12.0s 3-move play -> 2.1s take-off -> 0.8s carry (18.0s total)
  const c = seqElapsed % 18.0;
  if (c < 0.7) {
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_gear',
      action: 'none',
      actionTime: 0,
      label: 'Auto Cycle: Carrying Meta Quest from Baker’s Rack…',
      bubble: '👓 Kandy: "Right, fancy a quick VR session in the Living Room! 🥽"',
    };
  }
  if (c < 3.1) {
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_put_on',
      actionTime: c - 0.7,
      label: 'Auto Cycle: Putting On Meta Quest Headset 🥽',
      bubble: '👓 Kandy: "Slipping the Quest over my eyes & grabbing Touch controllers… 🥽"',
    };
  }
  if (c < 15.1) {
    const pt = c - 3.1;
    const subLabel =
      pt < 4.5
        ? 'Auto Cycle: VR Play — Beat-Saber Dual Slashing ⚔️'
        : pt < 8.0
          ? 'Auto Cycle: VR Play — 3D Scan, Aim & Grab 🎯'
          : 'Auto Cycle: VR Play — Duck, Dodge & Victory Pump! 🎉';
    const bubble = pt < 4.5 ? VR_BUBBLES[0] : pt < 8.0 ? VR_BUBBLES[1] : VR_BUBBLES[2];
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_controllers',
      action: 'vr_play',
      actionTime: pt,
      label: subLabel,
      bubble,
    };
  }
  if (c < 17.2) {
    return {
      agentState: 'idle',
      speed: 0,
      carried: 'vr_gear',
      action: 'vr_take_off',
      actionTime: c - 15.1,
      label: 'Auto Cycle: Taking Off Meta Quest Headset…',
      bubble: '👓 Kandy: "Brilliant session — popping the VR gear back on the rack! 🥽"',
    };
  }
  return {
    agentState: 'idle',
    speed: 0,
    carried: 'vr_gear',
    action: 'none',
    actionTime: 0,
    label: 'Auto Cycle: Carrying VR Gear Back to Baker’s Rack',
    bubble: '👓 Kandy: "Nice & tidy back on Shelf 2!"',
  };
}

let lastReadoutLabel = '';
let lastReadoutBubble = '';
function updateLiveReadout(): void {
  const frame = resolveAnimationFrame();
  const rigTag = glbEnabled
    ? kandyRig.isGlbPilotReady
      ? '3D GLB'
      : 'Loading 3D GLB…'
    : 'Classic Rig';
  const fullLabel = `[${rigTag}] ${frame.label}`;
  if (fullLabel !== lastReadoutLabel) {
    lastReadoutLabel = fullLabel;
    livePhaseBadgeEl.textContent = fullLabel;
  }
  if (frame.bubble !== lastReadoutBubble) {
    lastReadoutBubble = frame.bubble;
    sampleBubbleEl.textContent = frame.bubble;
  }
}

function syncKandyPoseForElapsed(dt: number, instantSnap = false): void {
  const frame = resolveAnimationFrame();
  seatProp.visible = activeAnim === 'phone_seated';
  const yPos = activeAnim === 'phone_seated' ? 0.45 : 0;

  if (frame.action !== lastAction) {
    kandyRig.setKandyAction(frame.action);
    lastAction = frame.action;
  }
  kandyRig.setCarriedItem(frame.carried);
  // Sync exact sequence clock onto CharacterRig so phase locking & looping match 1:1!
  kandyRig.setKandyActionElapsed(frame.actionTime);
  kandyRig.syncAndUpdate(dt, { x: 0, y: yPos, z: 0 }, 0, frame.agentState, frame.speed, false, 0, -1, -1, instantSnap);

  // Subtle floor tread scroll when previewing Strolling Doom-Scroll!
  if (activeAnim === 'phone_walking' && playing) {
    walkScrollZ = (walkScrollZ - dt * 0.92 * playbackSpeed) % 0.45;
  }
  for (let i = 0; i < walkStrips.length; i++) {
    walkStrips[i].visible = activeAnim === 'phone_walking';
    walkStrips[i].position.z = (i - 3) * 0.45 + walkScrollZ;
  }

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
    lastAction = 'none';
    document.querySelectorAll('.anim-card').forEach((c) => c.classList.toggle('active', c === card));
    renderPhasePills();
    applyCameraPreset('three_quarter');
    syncKandyPoseForElapsed(0.016, true);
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
  kandyRig.setGlbPilotEnabled(glbEnabled);
  btnRigToggle.textContent = glbEnabled ? '✨ 3D GLB Rig' : '🧱 Classic Rig';
  btnRigToggle.classList.toggle('active', glbEnabled);
  syncKandyPoseForElapsed(0.016, true);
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
syncKandyPoseForElapsed(0.016, true);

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
  syncKandyPoseForElapsed(playing ? rawDt * playbackSpeed : 0.0001);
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
