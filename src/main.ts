import * as THREE from 'three';
import { SoundEngine } from './audio/SoundEngine';
import {
  getRoomAtTile,
  isInsideHouse,
  tileToWorld,
  worldToTile,
  type FloorIndex,
} from './config/houseLayout';
import { INITIAL_PLACEMENTS } from './config/objectCatalog';
import { APP_VERSION } from './config/version';
import { BioRegistry } from './dialogue/BioRegistry';
import { ConversationGenerator } from './dialogue/ConversationGen';
import { SpeechOverlay } from './dialogue/SpeechOverlay';
import {
  isEligibleForNightDream,
  pickSleepBubbleChoice,
  type SleepCharacterId,
} from './dialogue/sleepDreams';
import type { DialogueRoom, TimeOfDay, WeatherKind } from './dialogue/types';
import { BuildModeTool } from './render/BuildModeTool';
import { CameraRig } from './render/CameraRig';
import { DollhouseScene, type FloorViewMode } from './render/DollhouseScene';
import { CharacterRig, type HouseholdCharacterId } from './render/CharacterRig';
import { FurnitureCutawayController } from './render/FurnitureCutaway';
import { createFurnitureMeshGroup } from './render/FurnitureMesh';
import { disposeObject3D } from './render/resourceManager';
import { CharacterAgent } from './sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityCallbacks,
} from './sim/HouseholdActivityDirector';
import {
  LAYOUT_STORAGE_KEY,
  clearSavedLayout,
  loadLayoutPlacements,
  saveLayoutPlacements,
} from './sim/LayoutStorage';
import { NavGrid } from './sim/NavGrid';
import { getSlotOccupant } from './sim/Occupancy';
import { PetBehaviorDirector } from './sim/PetBehaviorDirector';
import {
  ReplayRecorder,
  type ReplayAgentSnapshot,
  type ReplayFrame,
  type ReplayVfxSnapshot,
} from './sim/ReplayRecorder';
import { SetSceneDirector, type SetSceneCallbacks } from './sim/SetSceneDirector';
import { HAMMER_SCENES } from './sim/scenes/hammerScenes';
import {
  TabletopPropManager,
  type KnockableSurfaceDefId,
} from './sim/TabletopPropManager';
import { WorldRegistry, type PlacedObject } from './sim/WorldRegistry';
import { HudController, type TimeMode } from './ui/HudController';
import { ReplayBarController } from './ui/ReplayBarController';

// ---------- 1. Renderer & Scene Bootstrap ----------
const versionEl = document.getElementById('app-version');
if (versionEl) versionEl.textContent = APP_VERSION;

const host = document.getElementById('canvas-host') as HTMLDivElement;
const speechLayer = document.getElementById('speech-layer') as HTMLDivElement;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(host.clientWidth, host.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
host.appendChild(renderer.domElement);

const dollhouse = new DollhouseScene();
const furnitureCutaway = new FurnitureCutawayController();
const cameraRig = new CameraRig(renderer.domElement, host.clientWidth / host.clientHeight);

// ---------- 2. Simulation Core: NavGrid + WorldRegistry (Restores Saved Layout!) ----------
const navGrid = new NavGrid();
const savedLayout = loadLayoutPlacements();
const worldRegistry = new WorldRegistry(navGrid, true, savedLayout);

// Build & sync 3D furniture meshes
const furnitureMeshes = new Map<string, THREE.Group>();

function syncFurnitureMeshTransform(placed: PlacedObject): void {
  const mesh = furnitureMeshes.get(placed.instanceId);
  if (!mesh) return;
  const center = worldRegistry.getWorldCenter(placed);
  mesh.position.set(center.x, center.y, center.z);
  mesh.rotation.y = (-placed.rotation * Math.PI) / 180;

  // Ensure mesh lives in its current floor's container for clean floor toggling
  const desiredParent = dollhouse.floorContainers[placed.floor];
  if (mesh.parent !== desiredParent) {
    desiredParent.add(mesh);
  }
}

function rebuildAllFurnitureMeshes(): void {
  for (const mesh of furnitureMeshes.values()) {
    mesh.parent?.remove(mesh);
    disposeObject3D(mesh);
  }
  furnitureMeshes.clear();
  for (const placed of worldRegistry.getAll()) {
    const group = createFurnitureMeshGroup(placed);
    furnitureMeshes.set(placed.instanceId, group);
    dollhouse.floorContainers[placed.floor].add(group);
    syncFurnitureMeshTransform(placed);
  }
}

rebuildAllFurnitureMeshes();

/**
 * Incrementally syncs furniture meshes when an activity script temporarily lifts or drops
 * a movable pet item (like Milo carrying his blanket upstairs or a cat pinching his ball).
 */
function syncDynamicFurnitureMeshes(): void {
  const liveIds = new Set<string>();
  for (const placed of worldRegistry.getAll()) {
    liveIds.add(placed.instanceId);
    if (!furnitureMeshes.has(placed.instanceId)) {
      const group = createFurnitureMeshGroup(placed);
      furnitureMeshes.set(placed.instanceId, group);
      dollhouse.floorContainers[placed.floor].add(group);
    }
    syncFurnitureMeshTransform(placed);
  }
  for (const [id, mesh] of [...furnitureMeshes.entries()]) {
    if (!liveIds.has(id)) {
      mesh.parent?.remove(mesh);
      disposeObject3D(mesh);
      furnitureMeshes.delete(id);
    }
  }
}

// Knockable tabletop & countertop props (mugs on Kitchen Counter, Coffee Table & Monitor Desk + Ashtray & Cigarettes!)
const propManager = new TabletopPropManager(true);
dollhouse.floorContainers[0].add(propManager.rootGroup);
propManager.update(0, worldRegistry);

// ---------- 3. Full Household Cast: Kandy + Queen Rani, Raja, Billie & Milo ----------
const kandyAgent = new CharacterAgent({
  id: 'kandy',
  displayName: 'Kandy',
  species: 'human',
  startTile: { floor: 0, x: 17, z: 6 },
  maxSpeed: 1.75,
  radius: 0.24,
  energyLevel: 'normal',
});
kandyAgent.statusLabel = 'Enjoying retired life';

const raniAgent = new CharacterAgent({
  id: 'rani',
  displayName: 'Queen Rani',
  species: 'cat',
  startTile: { floor: 0, x: 20, z: 4 },
  maxSpeed: 1.32,
  radius: 0.16,
  energyLevel: 'chill',
});
raniAgent.statusLabel = 'Surveying her kingdom';

const rajaAgent = new CharacterAgent({
  id: 'raja',
  displayName: 'Raja',
  species: 'cat',
  startTile: { floor: 0, x: 15, z: 6 },
  maxSpeed: 2.05,
  radius: 0.16,
  energyLevel: 'high',
});
rajaAgent.statusLabel = 'Ready for zoomies';

const billieAgent = new CharacterAgent({
  id: 'billie',
  displayName: 'Billie',
  species: 'cat',
  startTile: { floor: 0, x: 5, z: 6 },
  maxSpeed: 1.15,
  radius: 0.18,
  energyLevel: 'chill',
});
billieAgent.statusLabel = 'Surveying the Kitchen';

const miloAgent = new CharacterAgent({
  id: 'milo',
  displayName: 'Milo',
  species: 'dog',
  startTile: { floor: 0, x: 19, z: 7 },
  maxSpeed: 2.15,
  radius: 0.14,
  energyLevel: 'high',
});
miloAgent.statusLabel = 'Ready to play with Raja!';

const agentById: Record<HouseholdCharacterId, CharacterAgent> = {
  kandy: kandyAgent,
  rani: raniAgent,
  raja: rajaAgent,
  billie: billieAgent,
  milo: miloAgent,
};
const gingerAgent = new CharacterAgent({
  id: 'ginger',
  displayName: 'Ginger Intruder',
  species: 'cat',
  startTile: { floor: 0, x: 7, z: 9 },
  maxSpeed: 1.75,
  radius: 0.16,
  energyLevel: 'high',
});
gingerAgent.isOutdoors = true;
gingerAgent.inScriptOverride = true;

const activityAgents = {
  ...agentById,
  ginger: gingerAgent,
};

const agents: CharacterAgent[] = [
  kandyAgent,
  raniAgent,
  rajaAgent,
  billieAgent,
  miloAgent,
];

const rigs = new Map<HouseholdCharacterId, CharacterRig>([
  ['kandy', new CharacterRig('kandy')],
  ['rani', new CharacterRig('rani')],
  ['raja', new CharacterRig('raja')],
  ['billie', new CharacterRig('billie')],
  ['milo', new CharacterRig('milo')],
]);

for (const rig of rigs.values()) {
  dollhouse.scene.add(rig.root);
}

// Lazy-load visiting Ginger Intruder's 3D GLB on first raid / Billie scene instead of at cold boot!
const gingerRig = new CharacterRig('ginger', { deferGlbLoad: true });
gingerRig.root.visible = false;
dollhouse.scene.add(gingerRig.root);

// ---------- 4. Context-Aware Conversation Engine + Pet & Household Activity Directors ----------
const bioRegistry = new BioRegistry();
const convGen = new ConversationGenerator(bioRegistry);
const speechOverlay = new SpeechOverlay(speechLayer);
const soundEngine = new SoundEngine();
const petDirector = new PetBehaviorDirector();
const activityDirector = new HouseholdActivityDirector();
const setSceneDirector = new SetSceneDirector();
const replayRecorder = new ReplayRecorder();
speechOverlay.onBubbleShown = (speakerId, speakerName, accentColor, text) => {
  replayRecorder.logSpeech(speakerId, speakerName, accentColor, text);
};

// Live VFX state mirror for lossless 60-second Instant Replay capture & clean Back-to-Live restore
const liveVfxState: ReplayVfxSnapshot = {
  frontDoorOpen: false,
  backDoorOpen: false,
  catFlapDir: 0,
  cabinetMjolnirVisible: true,
  counterKettleVisible: true,
  miloUnderBlanketMound: false,
  bathTapActive: false,
  kitchenTapActive: false,
  toiletPeeActive: false,
  tpMessAmount: 0,
  tpMessFluttering: false,
  redLaserActive: false,
  magicMirrorGlow: 0,
  magicMirrorLacyOpacity: 0,
  magicMirrorPeeActive: false,
  birdActive: false,
  squirrelActive: false,
  thorLightningActive: false,
  olympusActive: false,
  rajaSpeedActive: false,
  rajaFlamesLevel: 0,
  billieShieldActive: false,
  billieRedAlert: false,
  miloFlightActive: false,
  miloLaserActive: false,
  sceneTranslucent: false,
};
for (const sceneDef of HAMMER_SCENES) {
  setSceneDirector.registerScene(sceneDef);
}
activityDirector.syncHomePositions(worldRegistry);

// Unlock Web Audio context smoothly on the first valid user gesture; keep listeners attached
// until AudioContext actually reaches 'running' (avoids burning unlock on Shift/Tab/Esc).
const unlockAudioUntilRunning = () => {
  soundEngine.unlock();
  if (soundEngine.isUnlocked) {
    window.removeEventListener('pointerdown', unlockAudioUntilRunning);
    window.removeEventListener('keydown', unlockAudioUntilRunning);
  }
};
window.addEventListener('pointerdown', unlockAudioUntilRunning);
window.addEventListener('keydown', unlockAudioUntilRunning);

const kandyRigRef = rigs.get('kandy');
if (kandyRigRef) {
  kandyRigRef.onSmokeExhale = () => {
    if (!isReplayMode) {
      soundEngine.play('smoke_exhale');
    }
  };
}

let cabinetMjolnirVisible = true;
function applyCabinetMjolnirVisibility(): void {
  for (const placed of worldRegistry.getAll()) {
    if (placed.def.defId !== 'mjolnir_filing_cabinet') continue;
    const mesh = furnitureMeshes.get(placed.instanceId);
    const displayHammer = mesh?.getObjectByName('MjolnirDisplayHammer');
    if (displayHammer) {
      displayHammer.visible = cabinetMjolnirVisible;
    }
  }
}

let counterKettleVisible = true;
function applyCounterKettleVisibility(): void {
  for (const placed of worldRegistry.getAll()) {
    if (placed.def.defId !== 'kitchen_right_return') continue;
    const mesh = furnitureMeshes.get(placed.instanceId);
    const kettle = mesh?.getObjectByName('Prop_ElectricKettle');
    if (kettle) {
      kettle.visible = counterKettleVisible;
    }
  }
}

let isTransientScriptMutation = false;
const activityCallbacks: ActivityCallbacks = {
  showBubble: (speakerId, label, color, text, dur) => {
    speechOverlay.showSingleBubble(speakerId, label, color, text, dur ?? 2.8);
  },
  setDoorOpen: (which, open) => {
    if (which === 'front') liveVfxState.frontDoorOpen = open;
    else liveVfxState.backDoorOpen = open;
    dollhouse.setDoorOpen(which, open);
  },
  setCatFlapOpen: (dir) => {
    liveVfxState.catFlapDir = dir;
    dollhouse.setCatFlapOpen(dir);
  },
  spawnGardenFlower: (kind, x, z) => {
    dollhouse.spawnGardenFlower(kind, x, z);
  },
  setGardenBirdState: (active, pos, yaw, flapping) => {
    liveVfxState.birdActive = active;
    liveVfxState.birdPos = pos ? { ...pos } : undefined;
    liveVfxState.birdYaw = yaw;
    liveVfxState.birdFlapping = flapping;
    dollhouse.setGardenBirdState(active, pos, yaw, flapping);
  },
  setGardenSquirrelState: (active, pos, yaw, bounding) => {
    liveVfxState.squirrelActive = active;
    liveVfxState.squirrelPos = pos ? { ...pos } : undefined;
    liveVfxState.squirrelYaw = yaw;
    liveVfxState.squirrelBounding = bounding;
    dollhouse.setGardenSquirrelState(active, pos, yaw, bounding);
  },
  runTransientWorldMutation: (fn) => {
    isTransientScriptMutation = true;
    try {
      fn();
    } finally {
      isTransientScriptMutation = false;
    }
    syncDynamicFurnitureMeshes();
    applyCabinetMjolnirVisibility();
    applyCounterKettleVisibility();
    refreshCatalogPlacedCounts();
  },
  playSound: (id) => {
    soundEngine.play(id);
  },
  setCabinetMjolnirVisible: (visible) => {
    cabinetMjolnirVisible = visible;
    liveVfxState.cabinetMjolnirVisible = visible;
    applyCabinetMjolnirVisibility();
  },
  setCounterKettleVisible: (visible) => {
    counterKettleVisible = visible;
    liveVfxState.counterKettleVisible = visible;
    applyCounterKettleVisibility();
  },
  setBathroomTapVFX: (active, sinkCenter, rot) => {
    liveVfxState.bathTapActive = active;
    liveVfxState.bathTapPos = sinkCenter ? { ...sinkCenter } : undefined;
    liveVfxState.bathTapRot = rot;
    dollhouse.setBathroomTapVFX(active, sinkCenter, rot);
  },
  setKitchenTapVFX: (active, sinkCenter, rot) => {
    liveVfxState.kitchenTapActive = active;
    liveVfxState.kitchenTapPos = sinkCenter ? { ...sinkCenter } : undefined;
    liveVfxState.kitchenTapRot = rot;
    dollhouse.setKitchenTapVFX(active, sinkCenter, rot);
  },
  setToiletPeeVFX: (active, toiletCenter, rot) => {
    liveVfxState.toiletPeeActive = active;
    liveVfxState.toiletPeePos = toiletCenter ? { ...toiletCenter } : undefined;
    liveVfxState.toiletPeeRot = rot;
    dollhouse.setToiletPeeVFX(active, toiletCenter, rot);
  },
  triggerToiletFlushVFX: (toiletCenter, rot) => {
    dollhouse.triggerToiletFlushVFX(toiletCenter, rot);
  },
  setPoliceSiren: (active) => {
    soundEngine.setPoliceSirenActive(active);
  },
  triggerWaterSprayVFX: (origin, target) => {
    dollhouse.triggerWaterSprayVFX(origin, target);
  },
  setBathroomTPMessVFX: (amount, fluttering) => {
    liveVfxState.tpMessAmount = amount;
    liveVfxState.tpMessFluttering = Boolean(fluttering);
    dollhouse.setBathroomTPMessVFX(amount, fluttering);
  },
  setRedLaserDotVFX: (active, origin, dotPos) => {
    const beamOrigin =
      active && kandyRigRef ? kandyRigRef.getLaserPointerTipWorldPosition() : origin;
    liveVfxState.redLaserActive = active;
    liveVfxState.redLaserOrigin = beamOrigin ? { ...beamOrigin } : undefined;
    liveVfxState.redLaserDot = dotPos ? { ...dotPos } : undefined;
    dollhouse.setRedLaserDotVFX(active, beamOrigin, dotPos);
  },
  setMagicMirrorVFX: (glow, lacyOpacity, peeActive, sinkCenter, rot) => {
    liveVfxState.magicMirrorGlow = glow;
    liveVfxState.magicMirrorLacyOpacity = lacyOpacity;
    liveVfxState.magicMirrorPeeActive = peeActive;
    if (sinkCenter) liveVfxState.magicMirrorPos = { ...sinkCenter };
    if (rot !== undefined) liveVfxState.magicMirrorRot = rot;
    dollhouse.setMagicMirrorVFX(glow, lacyOpacity, peeActive, sinkCenter, rot);
  },
};

let preSceneFloorMode: FloorViewMode | null = null;
const sceneKnockedPropIds = new Set<string>();
const setSceneCallbacks: SetSceneCallbacks = {
  showBubble: (speakerId, label, color, text, dur) => {
    speechOverlay.showSingleBubble(speakerId, label, color, text, dur ?? 3.2);
  },
  playSound: (id) => {
    soundEngine.play(id);
  },
  prepareHouseholdForScene: (participants) => {
    if (
      participants.includes('billie') ||
      participants.includes('milo') ||
      participants.includes('raja')
    ) {
      petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
    }
    activityDirector.tidyForSetScene(
      participants,
      activityAgents,
      worldRegistry,
      activityCallbacks,
      navGrid
    );
    // Warm-preload participating hero costume GLBs & Ginger (if Billie participates) during the 4–8s gather walk!
    for (const id of participants) {
      rigs.get(id)?.preloadCostumeGlb();
    }
    if (participants.includes('billie')) {
      gingerRig.ensureBaseGlbLoaded();
    }
  },
  startStageShot: (shot) => {
    cameraRig.startStageShot(shot);
  },
  endStageShot: () => {
    cameraRig.endStageShot();
  },
  releaseCameraLock: () => {
    cameraRig.releaseCameraLock();
  },
  setFloorModeForScene: (mode) => {
    if (preSceneFloorMode === null) {
      preSceneFloorMode = dollhouse.getFloorMode();
    }
    dollhouse.setFloorMode(mode);
    hud.setFloorModeActive(mode);
  },
  restoreFloorMode: () => {
    if (preSceneFloorMode !== null) {
      const restore = preSceneFloorMode;
      preSceneFloorMode = null;
      dollhouse.setFloorMode(restore);
      cameraRig.setFloorFocus(restore);
      hud.setFloorModeActive(restore);
    }
  },
  setSceneBanner: (active, title, subtitle, cameraLocked) => {
    hud.setSceneBannerUI(active, title, subtitle, cameraLocked);
  },
  setCabinetMjolnirVisible: (visible) => {
    cabinetMjolnirVisible = visible;
    liveVfxState.cabinetMjolnirVisible = visible;
    applyCabinetMjolnirVisibility();
  },
  knockSceneProps: (surfaceDefIds) => {
    for (const defId of surfaceDefIds) {
      const intact = propManager.getKnockableOnSurface(defId as KnockableSurfaceDefId, 'raja');
      for (const p of intact) {
        if (propManager.knockProp(p.id, 'raja')) {
          sceneKnockedPropIds.add(p.id);
        }
      }
    }
  },
  restoreSceneProps: (surfaceDefIds) => {
    if (surfaceDefIds && surfaceDefIds.length > 0) {
      const filter = new Set(surfaceDefIds);
      for (const id of [...sceneKnockedPropIds]) {
        const prop = propManager.getById(id);
        if (prop && filter.has(prop.surfaceDefId)) {
          propManager.resetProp(id);
          sceneKnockedPropIds.delete(id);
        }
      }
      return;
    }
    for (const id of sceneKnockedPropIds) {
      propManager.resetProp(id);
    }
    sceneKnockedPropIds.clear();
  },
  triggerThorSlamShockwave: (pos) => {
    dollhouse.triggerThorSlamShockwave(pos);
  },
  triggerPawKissHeart: (pos) => {
    dollhouse.triggerPawKissHeart(pos);
  },
  onSceneEnded: () => {
    clearPendingChatAction();
    activityDirector.applyPostSceneGrace();
    petDirector.applyPostSceneGrace();
    ambientChatCooldown = Math.max(ambientChatCooldown, 4.5);
  },
};

let pendingChatActionTimer: number | null = null;
function clearPendingChatAction(): void {
  if (pendingChatActionTimer !== null) {
    window.clearTimeout(pendingChatActionTimer);
    pendingChatActionTimer = null;
  }
}

let weather: WeatherKind = 'clear';
let timeMode: TimeMode = 'auto';
let autonomyEnabled = true;
let navDebugVisible = false;
let selectedAgentId: HouseholdCharacterId = 'kandy';
let ambientChatCooldown = 5.5;

function getUkTimeOfDay(): TimeOfDay {
  if (timeMode !== 'auto') return timeMode;
  const hr = new Date().getHours();
  if (hr < 12) return 'morning';
  if (hr < 17) return 'afternoon';
  if (hr < 21) return 'evening';
  return 'night';
}

function updateSkyMood(): void {
  const tod = getUkTimeOfDay();
  if (tod === 'night') {
    dollhouse.scene.background = new THREE.Color(
      weather === 'snow' ? 0x26354d : 0x1e293b
    );
    return;
  }
  if (tod === 'morning') {
    dollhouse.scene.background = new THREE.Color(
      weather === 'clear' ? 0xfce7cf : weather === 'rain' ? 0xa3b3c4 : 0xdbeafe
    );
    return;
  }
  dollhouse.scene.background = new THREE.Color(
    weather === 'clear' ? 0xcdeaff : weather === 'rain' ? 0x9ab0c7 : 0xdbeafe
  );
}

const ROOM_TO_DIALOGUE_ROOM: Record<string, DialogueRoom> = {
  kitchen: 'kitchen',
  living_room: 'living_room',
  bedroom_1: 'bedroom',
  bedroom_2: 'bedroom',
  bathroom: 'bathroom',
  landing: 'bedroom',
};

/**
 * Finds speakers genuinely co-located in the SAME room & within conversational range (`<= 4.8m`),
 * builds live object/prop context, makes speakers face each other, and dispatches any linked physical action.
 * Exception: Queen Rani may shout across rooms to ask to go out (`triggerRaniDoorService`)!
 */
function triggerHouseholdChat(forcedCast?: HouseholdCharacterId[], fromUserButton = false): boolean {
  if (setSceneDirector.isFullCastScene) {
    if (fromUserButton) {
      hud.showToast(`🎬 ${setSceneDirector.activeSceneTitle} is in progress — enjoy the show!`);
    }
    return false;
  }
  const isChatEligible = (a: CharacterAgent): boolean =>
    !a.onStairs &&
    !a.isOutdoors &&
    !a.inScriptOverride &&
    !a.isStartled &&
    !a.inFreeformMotion &&
    !setSceneDirector.isParticipant(a.id);

  const indoorFree = agents.filter(isChatEligible);

  let speakers: HouseholdCharacterId[] | null = null;
  if (forcedCast && forcedCast.length >= 2) {
    const forcedAgents = forcedCast.map((id) => agentById[id]);
    const sameRoom =
      forcedAgents.every(isChatEligible) &&
      forcedAgents.every((a) => a.currentRoom === forcedAgents[0].currentRoom);
    if (sameRoom) {
      speakers = forcedCast;
    }
  }

  if (!speakers) {
    // Group indoor characters by exact room
    const byRoom = new Map<string, CharacterAgent[]>();
    for (const a of indoorFree) {
      const list = byRoom.get(a.currentRoom) ?? [];
      list.push(a);
      byRoom.set(a.currentRoom, list);
    }

    const candidateGroups: HouseholdCharacterId[][] = [];
    for (const roomAgents of byRoom.values()) {
      if (roomAgents.length < 2) continue;
      // Special 3-cat Kitchen Conspiracy when all 3 cats are actually in the Kitchen together!
      const catsHere = roomAgents.filter((a) => a.species === 'cat');
      if (roomAgents[0].currentRoom === 'kitchen' && catsHere.length === 3) {
        candidateGroups.push(['rani', 'raja', 'billie']);
      }
      // Every co-located pair within 4.8m in the same room!
      for (let i = 0; i < roomAgents.length; i++) {
        for (let j = i + 1; j < roomAgents.length; j++) {
          const a = roomAgents[i];
          const b = roomAgents[j];
          if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) <= 4.8) {
            // Put Kandy first if present so topic packs match cleanly
            const pair: HouseholdCharacterId[] =
              b.id === 'kandy'
                ? [b.id as HouseholdCharacterId, a.id as HouseholdCharacterId]
                : [a.id as HouseholdCharacterId, b.id as HouseholdCharacterId];
            candidateGroups.push(pair);
          }
        }
      }
    }

    if (candidateGroups.length > 0) {
      speakers = candidateGroups[Math.floor(Math.random() * candidateGroups.length)];
    } else {
      // Cross-room exception: Queen Rani can shout from anywhere to ask Kandy for the front door!
      if (activityDirector.triggerRaniDoorService(navGrid, agentById, agents, activityCallbacks)) {
        return true;
      }
      if (fromUserButton) {
        hud.showToast('Everyone is in different rooms right now — wait until two meet, or move them together!');
      }
      return false;
    }
  }

  const lead = agentById[speakers[0]];
  const partner = agentById[speakers[1]];
  const simRoom = lead.currentRoom;
  const room = ROOM_TO_DIALOGUE_ROOM[simRoom] ?? 'living_room';

  // Pause & face each other briefly so conversations feel genuinely interactive!
  lead.pauseForConversation(4.0, partner.position);
  partner.pauseForConversation(4.0, lead.position);
  if (speakers[2]) {
    agentById[speakers[2]].pauseForConversation(4.0, lead.position);
  }

  // Build exact live world & room object/prop awareness
  const presentObjects = new Set<string>();
  const roomObjects = new Set<string>();
  for (const obj of worldRegistry.getAll()) {
    presentObjects.add(obj.def.defId);
    const objRoom = getRoomAtTile(obj.floor, obj.x, obj.z);
    if (objRoom === simRoom) {
      roomObjects.add(obj.def.defId);
    }
  }

  const intactProps = new Set<string>();
  if (simRoom === 'kitchen' && roomObjects.has('kitchen_right_return')) {
    intactProps.add('kettle');
    intactProps.add('teapot');
  }
  for (const p of propManager.getAll()) {
    if (p.status !== 'on_surface') continue;
    const parent = propManager.getParentObject(worldRegistry, p.surfaceDefId);
    if (parent && getRoomAtTile(parent.floor, parent.x, parent.z) === simRoom) {
      intactProps.add(p.kind);
    }
  }

  const allPets = speakers.every((id) => id !== 'kandy');
  const conv = convGen.generate(speakers, {
    room,
    weather,
    timeOfDay: getUkTimeOfDay(),
    activity: allPets ? 'pet_moment' : room === 'kitchen' ? 'tea_coffee' : 'hanging_out',
    presentObjects,
    roomObjects,
    intactProps,
    speakerFloor: lead.floor,
    strictContext: true,
  });
  speechOverlay.playConversation(conv);

  // Schedule the linked physical action briefly after beat 0 so speech lands before characters move!
  clearPendingChatAction();
  const actionTrigger = conv.actionTrigger;
  if (actionTrigger) {
    pendingChatActionTimer = window.setTimeout(() => {
      pendingChatActionTimer = null;
      if (isReplayMode || buildTool.active || setSceneDirector.isSceneActive) return;
      const canAct = (a: CharacterAgent): boolean =>
        !a.inScriptOverride && !a.onStairs && !a.isOutdoors && !a.isStartled && !a.inFreeformMotion;

      if (actionTrigger === 'rani_door_service') {
        if (canAct(raniAgent) && canAct(kandyAgent)) {
          activityDirector.triggerRaniDoorService(navGrid, agentById, agents, activityCallbacks);
        }
      } else if (actionTrigger === 'rani_go_upstairs_bed') {
        if (canAct(raniAgent)) {
          activityDirector.triggerRaniUpstairsBed(navGrid, worldRegistry, agentById, agents);
        }
      } else if (actionTrigger === 'kandy_make_brew') {
        if (canAct(kandyAgent)) {
          activityDirector.triggerKandyBrew(navGrid, worldRegistry, agentById, agents, activityCallbacks);
        }
      } else if (actionTrigger === 'rani_glare_milo_sofa') {
        if (canAct(raniAgent) && canAct(miloAgent)) {
          activityDirector.triggerRaniGlareMiloSofa(navGrid, worldRegistry, agentById, agents);
        }
      } else if (actionTrigger === 'raja_bap_mug') {
        if (canAct(rajaAgent)) {
          activityDirector.triggerRajaJumpAndBap(navGrid, worldRegistry, propManager, agentById, agents);
        }
      } else if (actionTrigger === 'kandy_smoke_break') {
        if (canAct(kandyAgent)) {
          activityDirector.triggerKandySmokeBreak(
            navGrid,
            worldRegistry,
            propManager,
            agentById,
            agents,
            activityCallbacks
          );
        }
      }
    }, 1550);
  }

  return true;
}

// Blocked-path playful bubbles!
kandyAgent.onBlocked = () => {
  speechOverlay.showSingleBubble(
    'kandy',
    '👓 Kandy',
    '#d97706',
    'Whoa — furniture blocking my path!',
    2.8
  );
};
raniAgent.onBlocked = () => {
  speechOverlay.showSingleBubble(
    'rani',
    '👑 Queen Rani',
    '#9d174d',
    'Hmph! Move this furniture immediately! 👑',
    2.8
  );
};
rajaAgent.onBlocked = () => {
  speechOverlay.showSingleBubble(
    'raja',
    '👼 Raja',
    '#ca8a04',
    'Hey! That blocks my zoomies lane! 👼',
    2.8
  );
};
billieAgent.onBlocked = () => {
  speechOverlay.showSingleBubble(
    'billie',
    '👼 Billie',
    '#334155',
    'HMPH. Path blocked.',
    2.8
  );
};
miloAgent.onBlocked = () => {
  speechOverlay.showSingleBubble(
    'milo',
    '🎀 Milo',
    '#0d9488',
    'YIP!! Move that so I can reach my ball! 🎀',
    2.8
  );
};

// ---------- 5. Build / Move Mode + HUD Controller ----------
const hud = new HudController({
  onFloorMode: (mode: FloorViewMode) => {
    dollhouse.setFloorMode(mode);
    cameraRig.setFloorFocus(mode);
    if (buildTool.active) {
      dollhouse.setBuildGridVisible(true);
    }
    hud.hideObjectMenu();
  },
  onWallMode: (mode) => {
    dollhouse.setWallMode(mode);
  },
  onToggleBuildMode: () => toggleBuildMode(),
  onRotateHeld: () => buildTool.rotate90(),
  onDeleteHeld: () => buildTool.deleteHeld(),
  onCancelHeld: () => buildTool.cancelHold(),
  onResetLayout: () => {
    if (isReplayMode) {
      hud.showToast('⏪ Return to Live before resetting house layout.');
      return;
    }
    buildTool.cancelHold();
    clearSavedLayout();
    setSceneDirector.cancelActiveScene(activityAgents, setSceneCallbacks);
    petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
    activityDirector.cancelAll(activityAgents, worldRegistry, activityCallbacks, navGrid);
    dollhouse.clearGardenFlowers();
    isSyncingExternalLayout = true;
    worldRegistry.loadPlacements(INITIAL_PLACEMENTS, true);
    isSyncingExternalLayout = false;
    rebuildAllFurnitureMeshes();
    activityDirector.syncHomePositions(worldRegistry);
    propManager.update(0, worldRegistry);
    buildTool.syncNextSpawnSeq();
    refreshCatalogPlacedCounts();
    hud.showToast('Restored default house furniture layout!');
  },
  onSelectCatalogItem: (defId) => {
    const defaultFloor: FloorIndex = dollhouse.getFloorMode() === 'upstairs' ? 1 : 0;
    buildTool.startPlacingNew(defId, defaultFloor);
  },
  onSelectAgent: (id) => {
    selectedAgentId = id;
    const agent = agentById[id];
    cameraRig.focusPoint(agent.position.x, agent.position.y, agent.position.z);
    hud.showToast(`Selected ${agent.displayName} — Click any floor tile or furniture!`);
  },
  onToggleAutonomy: () => {
    autonomyEnabled = !autonomyEnabled;
    hud.setAutonomyUI(autonomyEnabled);
  },
  onSparkChat: () => {
    if (isReplayMode) {
      hud.showToast('⏪ Return to Live to spark a new household chat!');
      return;
    }
    triggerHouseholdChat(undefined, true);
    ambientChatCooldown = 16;
  },
  onCycleWeather: () => {
    if (isReplayMode) {
      hud.showToast('⏪ Return to Live to change the weather!');
      return;
    }
    const order: WeatherKind[] = ['clear', 'rain', 'snow'];
    weather = order[(order.indexOf(weather) + 1) % order.length];
    hud.setWeatherUI(weather);
    updateSkyMood();
    hud.showToast(
      weather === 'clear'
        ? 'Sunny UK weather!'
        : weather === 'rain'
          ? 'British rain — Queen Rani refuses wet paws!'
          : 'Snowy day — cosy inside!'
    );
    triggerHouseholdChat();
  },
  onCycleTime: () => {
    if (isReplayMode) {
      hud.showToast('⏪ Return to Live to change time of day!');
      return;
    }
    const order: TimeMode[] = ['auto', 'morning', 'afternoon', 'night'];
    timeMode = order[(order.indexOf(timeMode) + 1) % order.length];
    const resolved = getUkTimeOfDay();
    hud.setTimeUI(timeMode, resolved);
    updateSkyMood();
    hud.showToast(
      timeMode === 'night'
        ? '🌙 Night time — Milo takes his blanket to Bedroom 1 & cats head to bed!'
        : timeMode === 'morning'
          ? '🌅 Morning — Milo brings his plaid blanket back downstairs!'
          : timeMode === 'afternoon'
            ? '☀️ Afternoon — cats roam, snooze & jump on tables!'
            : `🕒 Auto UK clock (${resolved})`
    );
  },
  onToggleSound: () => {
    const muted = soundEngine.toggleMute();
    hud.setSoundUI(muted);
    hud.showToast(muted ? '🔇 Sound effects muted' : '🔊 Sound effects ON!');
  },
  onToggleKandyModel: () => {
    const pilotIds: HouseholdCharacterId[] = ['kandy', 'rani', 'raja', 'billie', 'milo'];
    const coreRigs: CharacterRig[] = pilotIds
      .map((id) => rigs.get(id))
      .filter((r): r is CharacterRig => Boolean(r));
    const pilotRigs: CharacterRig[] = [...coreRigs, gingerRig];
    if (coreRigs.length === 0) return;
    const next = !coreRigs[0].isGlbPilotEnabled;
    for (const r of pilotRigs) {
      r.setGlbPilotEnabled(next);
    }
    const readyCount = coreRigs.filter((r) => r.isGlbPilotReady).length;
    hud.setKandyModelUI(next, readyCount, coreRigs.length);
    hud.showToast(
      next && readyCount > 0
        ? '✨ Full 3D Cast (Kandy, Rani, Raja, Billie, Milo & Ginger) active!'
        : next
          ? '⏳ Loading 3D Cast models…'
          : '🧱 Classic procedural rigs restored!'
    );
  },
  onReleaseSceneCamera: () => {
    setSceneDirector.releaseCamera(setSceneCallbacks);
    hud.showToast('🎥 Camera unlocked — orbit freely while the scene plays!');
  },
  onToggleNavDebug: () => {
    navDebugVisible = !navDebugVisible;
    dollhouse.setNavDebugVisible(navDebugVisible);
    hud.setNavDebugUI(navDebugVisible);
  },
  onResetCamera: () => {
    cameraRig.resetView();
  },
});

function refreshCatalogPlacedCounts(): void {
  const counts: Record<string, number> = {};
  for (const placed of worldRegistry.getAll()) {
    counts[placed.def.defId] = (counts[placed.def.defId] ?? 0) + 1;
  }
  hud.refreshCatalogCounts(counts);
}
refreshCatalogPlacedCounts();
hud.setTimeUI(timeMode, getUkTimeOfDay());
updateSkyMood();

// Track the 5 core household residents for the HUD ready indicator (visiting Ginger lazy-loads on first raid!)
const corePilotCastRigs: CharacterRig[] = (['kandy', 'rani', 'raja', 'billie', 'milo'] as HouseholdCharacterId[])
  .map((id) => rigs.get(id))
  .filter((r): r is CharacterRig => Boolean(r));
const syncPilotCastHud = () => {
  const enabled = corePilotCastRigs[0]?.isGlbPilotEnabled ?? true;
  const readyCount = corePilotCastRigs.filter((r) => r.isGlbPilotReady).length;
  hud.setKandyModelUI(enabled, readyCount, corePilotCastRigs.length);
};
syncPilotCastHud();
for (const rig of corePilotCastRigs) {
  rig.onGlbPilotReady = syncPilotCastHud;
}

const buildTool = new BuildModeTool(dollhouse.scene, worldRegistry, furnitureMeshes, {
  onStatusChange: (hint, holdingExisting, holdingNew) => {
    hud.setBuildModeUI(buildTool.active, hint, holdingExisting, holdingNew);
  },
  onObjectCommitted: (instanceId, isNew) => {
    const placed = worldRegistry.get(instanceId);
    if (placed) {
      if (isNew) {
        const group = createFurnitureMeshGroup(placed);
        furnitureMeshes.set(placed.instanceId, group);
        dollhouse.floorContainers[placed.floor].add(group);
      }
      // Re-sync all transforms so any stacked items re-settle immediately when one is lifted or dropped!
      for (const item of worldRegistry.getAll()) {
        syncFurnitureMeshTransform(item);
      }
      refreshCatalogPlacedCounts();
      hud.showToast(
        isNew
          ? `Added ${placed.def.name} — A* navigation grid updated!`
          : `Moved ${placed.def.name} — A* navigation grid updated live!`
      );
    }
  },
  onObjectDeleted: (instanceId, objectName) => {
    const mesh = furnitureMeshes.get(instanceId);
    if (mesh) {
      mesh.parent?.remove(mesh);
      disposeObject3D(mesh);
      furnitureMeshes.delete(instanceId);
    }
    for (const item of worldRegistry.getAll()) {
      syncFurnitureMeshTransform(item);
    }
    refreshCatalogPlacedCounts();
    hud.showToast(`Removed ${objectName} from house.`);
  },
  onToast: (msg) => hud.showToast(msg),
});

function toggleBuildMode(): void {
  const next = !buildTool.active;
  if (next && isReplayMode) {
    exitReplayMode();
  }
  if (next) {
    clearPendingChatAction();
    // Cleanly cancel active scenes & household routines before entering Build Mode so carried
    // items (Milo's blanket/teddy/ball) are restored to the world before furniture is edited!
    if (setSceneDirector.isSceneActive) {
      setSceneDirector.cancelActiveScene(activityAgents, setSceneCallbacks);
    }
    petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
    activityDirector.cancelAll(activityAgents, worldRegistry, activityCallbacks, navGrid);
  } else {
    // Stagger autonomous routines cleanly after exiting Build Mode!
    activityDirector.applyPostSceneGrace();
    petDirector.applyPostSceneGrace();
    ambientChatCooldown = Math.max(ambientChatCooldown, 4.0);
  }
  buildTool.setActive(next);
  dollhouse.setBuildGridVisible(next);
  replayBar.setVisible(!next);
  hud.hideObjectMenu();
  if (next) {
    refreshCatalogPlacedCounts();
    hud.showToast('Build/Move Mode: Click furniture to move/remove, or add new items from the Catalog!');
  }
}

// Instant NavGrid, agent re-routing, and persistent localStorage save whenever furniture changes!
let isSyncingExternalLayout = false;
worldRegistry.onChange(() => {
  if (isTransientScriptMutation) {
    return;
  }
  if (isReplayMode) {
    exitReplayMode();
  }
  replayRecorder.clear();
  // Always cancel active routines FIRST so carried items (blanket/teddy/ball) are restored
  // to WorldRegistry BEFORE persisting to localStorage or syncing home positions!
  setSceneDirector.cancelActiveScene(activityAgents, setSceneCallbacks);
  petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
  activityDirector.cancelAll(activityAgents, worldRegistry, activityCallbacks, navGrid);
  if (!isSyncingExternalLayout) {
    saveLayoutPlacements(worldRegistry.getAll());
    activityDirector.syncHomePositions(worldRegistry);
  }
  for (const agent of agents) {
    agent.handleWorldChanged(navGrid, worldRegistry, agents);
  }
});

// Live cross-tab sync: if furniture is edited in another open browser tab, update smoothly here too!
window.addEventListener('storage', (e) => {
  if (e.key !== LAYOUT_STORAGE_KEY) return;
  const latest = loadLayoutPlacements() ?? INITIAL_PLACEMENTS;
  buildTool.cancelHold();
  setSceneDirector.cancelActiveScene(activityAgents, setSceneCallbacks);
  petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
  activityDirector.cancelAll(activityAgents, worldRegistry, activityCallbacks, navGrid);
  isSyncingExternalLayout = true;
  worldRegistry.loadPlacements(latest, true);
  isSyncingExternalLayout = false;
  rebuildAllFurnitureMeshes();
  activityDirector.syncHomePositions(worldRegistry);
  propManager.update(0, worldRegistry);
  buildTool.syncNextSpawnSeq();
  refreshCatalogPlacedCounts();
});

// ---------- 6. Pointer Raycasting & Keyboard Shortcuts ----------
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downX = 0;
let downY = 0;

function updatePointerNDC(e: PointerEvent | MouseEvent): void {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

function raycastFloor(): { point: THREE.Vector3; floor: FloorIndex } | null {
  const mode = dollhouse.getFloorMode();
  const planes =
    mode === 'downstairs'
      ? [dollhouse.floorPickPlanes[0]]
      : [dollhouse.floorPickPlanes[1], dollhouse.floorPickPlanes[0]];

  raycaster.setFromCamera(pointerNDC, cameraRig.camera);
  const hits = raycaster.intersectObjects(planes, false);
  for (const hit of hits) {
    const floor = hit.object.userData.floorPickPlane as FloorIndex;
    const tile = worldToTile(hit.point.x, hit.point.z, floor);
    // Ignore clicks in the outdoor Back Patio recess outside the L-shaped house
    if (!isInsideHouse(tile.x, tile.z)) {
      continue;
    }
    // In Full Cutaway, let clicks inside the stairwell opening fall through to floor 0
    if (
      floor === 1 &&
      !navGrid.getCell(1, tile.x, tile.z)?.baseWalkable &&
      mode === 'both'
    ) {
      continue;
    }
    return { point: hit.point, floor };
  }
  return null;
}

function raycastFurnitureHit(): { obj: PlacedObject; hitMjolnirHammer: boolean } | null {
  const mode = dollhouse.getFloorMode();
  const targets: THREE.Object3D[] = [];
  for (const placed of worldRegistry.getAll()) {
    if (placed.floor === 1 && mode === 'downstairs') continue;
    const mesh = furnitureMeshes.get(placed.instanceId);
    if (mesh && mesh.visible) targets.push(mesh);
  }
  raycaster.setFromCamera(pointerNDC, cameraRig.camera);
  const hits = raycaster.intersectObjects(targets, true);
  if (hits.length === 0) return null;
  // Skip Option B wireframe outlines & (outside Build Mode) pass clicks right through back-cutaway transparent furniture!
  let chosenHit: THREE.Intersection | null = null;
  for (const h of hits) {
    if (h.object.userData?.isCutawayOutline) continue;
    const candidateId = h.object.userData.objectId as string | undefined;
    if (!candidateId) continue;
    if (!buildTool.active && furnitureCutaway.isFaded(candidateId)) continue;
    chosenHit = h;
    break;
  }
  if (!chosenHit) return null;
  const hitObj = chosenHit.object;
  const objId = hitObj.userData.objectId as string | undefined;
  const obj = objId ? worldRegistry.get(objId) ?? null : null;
  if (!obj) return null;

  let hitMjolnirHammer = false;
  let cur: THREE.Object3D | null = hitObj;
  while (cur) {
    if (cur.name === 'MjolnirDisplayHammer') {
      hitMjolnirHammer = true;
      break;
    }
    cur = cur.parent;
  }
  return { obj, hitMjolnirHammer };
}

function raycastFurniture(): PlacedObject | null {
  return raycastFurnitureHit()?.obj ?? null;
}

function raycastExteriorDoor(): 'front' | 'back' | null {
  const targets = dollhouse.walls.exteriorDoorPickTargets.filter((t) => {
    let cur: THREE.Object3D | null = t;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  });
  if (targets.length === 0) return null;
  raycaster.setFromCamera(pointerNDC, cameraRig.camera);
  const hits = raycaster.intersectObjects(targets, true);
  if (hits.length === 0) return null;
  const kind = hits[0].object.userData.exteriorDoor as 'front' | 'back' | undefined;
  return kind ?? null;
}

function raycastClickedRani(): boolean {
  const raniRig = rigs.get('rani');
  if (!raniRig || !raniRig.root.visible) return false;
  raycaster.setFromCamera(pointerNDC, cameraRig.camera);
  return raycaster.intersectObject(raniRig.root, true).length > 0;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!buildTool.active || !buildTool.isHoldingAnything) return;
  updatePointerNDC(e);
  const hit = raycastFloor();
  if (hit) {
    buildTool.updateHoverPoint(hit.point, hit.floor);
  }
});

renderer.domElement.addEventListener('contextmenu', (e) => {
  if (buildTool.active && buildTool.isHoldingAnything) {
    e.preventDefault();
    buildTool.rotate90();
  }
});

/**
 * Guards manual player click commands against mid-stair, outdoor, mid-jump, or uninterruptible
 * routines, and cleanly tears down any interruptible routine involving `agent` before moving them.
 */
function prepareAgentForManualCommand(agent: CharacterAgent): boolean {
  if (agent.onStairs) {
    hud.showToast(`🪜 Wait until ${agent.displayName} finishes climbing the stairs!`);
    return false;
  }
  if (agent.isOutdoors) {
    hud.showToast(`🌿 Wait until ${agent.displayName} comes back inside!`);
    return false;
  }
  if (agent.inFreeformMotion || agent.isJumping) {
    hud.showToast(`⏳ ${agent.displayName} is mid-motion — try again in a moment!`);
    return false;
  }
  const reason = activityDirector.getUninterruptibleRoutineReason(
    agent.id as HouseholdCharacterId
  );
  if (reason) {
    hud.showToast(reason);
    return false;
  }
  petDirector.cancelForAgent(agent.id, billieAgent, miloAgent, rajaAgent);
  activityDirector.cancelInterruptibleRoutinesForAgent(
    agent.id as HouseholdCharacterId,
    activityAgents,
    worldRegistry,
    activityCallbacks,
    navGrid
  );
  return true;
}

renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 6) return; // Ignore camera orbit drags

  updatePointerNDC(e);
  hud.hideObjectMenu();

  // Mode A: Build / Move Mode
  if (buildTool.active) {
    if (buildTool.isHoldingAnything) {
      const hit = raycastFloor();
      if (hit) buildTool.updateHoverPoint(hit.point, hit.floor);
      buildTool.commitPlacement();
      return;
    }
    const clickedObj = raycastFurniture();
    if (clickedObj) {
      buildTool.pickUp(clickedObj.instanceId);
    }
    return;
  }

  // Mode B: Live Sims Play Mode
  if (isReplayMode) {
    hud.showToast('⏪ Replay Mode active — click ● Live (or press Esc) to interact live!');
    return;
  }
  const activeAgent = agentById[selectedAgentId];

  // During an active Set Scene involving this character (or full cast), keep choreography uninterrupted!
  if (setSceneDirector.isFullCastScene || setSceneDirector.isParticipant(activeAgent.id)) {
    hud.showToast(`🎬 ${setSceneDirector.activeSceneTitle} in progress — enjoy the show!`);
    return;
  }

  // If Queen Rani is waiting outside & the user clicks on Rani herself, send Kandy to open her door!
  if (activityDirector.isRaniWaitingOutside && raycastClickedRani()) {
    if (activityDirector.summonKandyToLetRaniIn(navGrid, agentById, agents, activityCallbacks)) {
      const doorLabel = activityDirector.activeRaniDoor === 'back' ? 'Back Door' : 'Front Door';
      hud.showToast(`👑 Kandy is heading to open the ${doorLabel} for Queen Rani!`);
    }
    return;
  }

  // Click Front Door or Kitchen Back Door (w/ Cat Flap!)
  const clickedDoor = raycastExteriorDoor();
  if (clickedDoor) {
    // 1. If Queen Rani is waiting outside that door, immediately send Kandy to open it for her!
    if (activityDirector.isRaniWaitingOutside && activityDirector.activeRaniDoor === clickedDoor) {
      if (activityDirector.summonKandyToLetRaniIn(navGrid, agentById, agents, activityCallbacks)) {
        hud.showToast(
          `👑 Kandy is opening the ${clickedDoor === 'back' ? 'Back Door' : 'Front Door'} to let Queen Rani in!`
        );
      }
      return;
    }
    // 2. Back Door Cat Flap: Raja, Billie & Milo push straight through independently; Queen Rani refuses & summons Kandy!
    if (
      clickedDoor === 'back' &&
      (activeAgent.id === 'raja' || activeAgent.id === 'billie' || activeAgent.id === 'milo')
    ) {
      if (!prepareAgentForManualCommand(activeAgent)) return;
      if (activityDirector.triggerCatFlapTrip(activeAgent, navGrid, agentById, agents, activityCallbacks)) {
        hud.showToast(`🚪 ${activeAgent.displayName} is using the Back Door cat flap!`);
      }
      return;
    }
    // 3. Otherwise trigger Queen Rani's Royal Door Service on the clicked door (Front or Back)!
    if (activityDirector.triggerRaniDoorService(navGrid, agentById, agents, activityCallbacks, clickedDoor)) {
      hud.showToast(
        clickedDoor === 'back'
          ? '👑 Queen Rani refuses the cat flap — Kandy is opening the Back Door!'
          : '👑 Queen Rani summoned Kandy to open the Front Door!'
      );
      return;
    }
  }

  const furnitureHit = raycastFurnitureHit();
  const clickedObj = furnitureHit?.obj ?? null;
  if (clickedObj) {
    // Clicking Thor's Hammer (Mjölnir) Filing Cabinet opens the Set Scene picker (Thor, Goddess Rani, + Cat Sniff!)
    const objectScenes = setSceneDirector.getScenesForObject(clickedObj.def.defId);
    if (objectScenes.length > 0) {
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = objectScenes.map(
        (scene) => ({
          label: scene.menuLabel,
          onClick: () => {
            if (
              setSceneDirector.triggerScene(
                scene.id,
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                setSceneCallbacks,
                clickedObj.instanceId
              )
            ) {
              dollhouse.showMoveMarker(tileToWorld(clickedObj.x, clickedObj.z + 1, clickedObj.floor));
              hud.showToast(`${scene.icon} ${scene.title} — everyone is gathering in the Living Room!`);
            } else {
              hud.showToast('Set Scene cannot start right now — try again in a moment!');
            }
          },
        })
      );

      // If a cat is selected, also offer casual non-scene "Sniff Thor's Hammer"
      if (activeAgent.species === 'cat') {
        const catSlot = worldRegistry.resolveSlots(clickedObj, 'cat')[0];
        if (catSlot) {
          actions.push({
            label: catSlot.label,
            onClick: () => {
              if (!prepareAgentForManualCommand(activeAgent)) return;
              if (activeAgent.goToSlot(navGrid, catSlot, agents)) {
                dollhouse.showMoveMarker(
                  tileToWorld(catSlot.approachTile.x, catSlot.approachTile.z, catSlot.approachTile.floor)
                );
              }
            },
          });
        }
      }

      hud.showActionMenu(e.clientX, e.clientY, "🔨 Thor's Hammer — Set Scenes", actions);
      return;
    }

    // Clicking the Upstairs Toilet as Kandy lets you run 50/50 random, Sit-for-Poo, or Stand-and-Pee directly!
    if (clickedObj.def.defId === 'toilet' && activeAgent.id === 'kandy') {
      hud.showActionMenu(e.clientX, e.clientY, '🚽 Bathroom Toilet Routine', [
        {
          label: '🚽 Use Toilet (50/50 Poo or Pee)',
          onClick: () => {
            if (!activityDirector.triggerKandyToilet(navGrid, worldRegistry, agentById, agents, activityCallbacks, 'random')) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '🧻 Sit for Poo (Trousers, Wipe, Flush & Wash)',
          onClick: () => {
            if (!activityDirector.triggerKandyToilet(navGrid, worldRegistry, agentById, agents, activityCallbacks, 'poo')) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '💧 Stand & Pee (3s Stream, Flush & Wash)',
          onClick: () => {
            if (!activityDirector.triggerKandyToilet(navGrid, worldRegistry, agentById, agents, activityCallbacks, 'pee')) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
      ]);
      return;
    }

    // Clicking the Bathroom Sink & Mirror as Queen Rani triggers her Magic Bathroom Mirror routine!
    if (clickedObj.def.defId === 'bathroom_sink' && activeAgent.id === 'rani') {
      hud.showActionMenu(e.clientX, e.clientY, '🪞 Magic Bathroom Mirror', [
        {
          label: '👑 Ask Magic Mirror "Who’s the Prettiest?" (Lacey Reveal!)',
          disabled: activityDirector.isRaniMagicMirrorActive,
          onClick: () => {
            if (
              activityDirector.triggerRaniMagicMirror(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks
              )
            ) {
              hud.showToast('🪞 Queen Rani is strutting upstairs to ask the Magic Mirror!');
            } else {
              hud.showToast('Queen Rani or the Bathroom sink is busy right now!');
            }
          },
        },
      ]);
      return;
    }

    // Clicking the Upstairs Toilet as Raja triggers his cheeky Bathroom Toilet-Paper Unravel prank!
    if (clickedObj.def.defId === 'toilet' && activeAgent.id === 'raja') {
      hud.showActionMenu(e.clientX, e.clientY, '🧻 Bathroom Toilet Roll', [
        {
          label: '🧻 Unravel Toilet Paper Snowstorm!! (Raja Prank)',
          disabled: activityDirector.isRajaTpPrankActive,
          onClick: () => {
            petDirector.cancelPlayChase(rajaAgent, miloAgent);
            if (
              activityDirector.triggerRajaToiletPaper(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks
              )
            ) {
              hud.showToast('🧻 Raja is sneaking upstairs to unravel the toilet roll!');
            } else if (kandyAgent.floor === 1 && kandyAgent.currentRoom === 'bathroom') {
              hud.showToast('👀 Raja waits until Kandy leaves the Bathroom first!');
            } else {
              hud.showToast('Raja is busy right now!');
            }
          },
        },
      ]);
      return;
    }

    // Clicking the Living Room Coffee Table as Kandy or Raja includes the Red Laser Pointer Frenzy!
    if (
      clickedObj.def.defId === 'rustic_iron_coffee_table' &&
      (activeAgent.id === 'kandy' || activeAgent.id === 'raja')
    ) {
      const tableSlots = worldRegistry.resolveSlots(clickedObj, activeAgent.species);
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = [
        {
          label: '🔴 Red Laser Pointer Frenzy with Raja!',
          disabled: activityDirector.isRajaLaserFrenzyActive,
          onClick: () => {
            // Interrupt Raja & Milo's zoomies play-chase regardless of whether Kandy or Raja is selected!
            petDirector.cancelPlayChase(rajaAgent, miloAgent);
            if (
              activityDirector.triggerRajaLaserFrenzy(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks,
                true
              )
            ) {
              hud.showToast('🔴 Red laser dot active — watch Raja crouch, wiggle & pounce!');
            } else {
              hud.showToast(
                activityDirector.getRajaLaserBlockReason(activityAgents) ??
                  'Kandy or Raja is busy right now!'
              );
            }
          },
        },
        ...tableSlots.map((slot) => {
          const occ = getSlotOccupant(slot, agents, activeAgent.id, true);
          return {
            label: occ ? `${slot.label} (${occ.displayName})` : slot.label,
            disabled: Boolean(occ),
            onClick: () => {
              if (!prepareAgentForManualCommand(activeAgent)) return;
              if (slot.slotId === 'grab_smoke' && activeAgent.id === 'kandy') {
                if (
                  !activityDirector.triggerKandySmokeBreak(
                    navGrid,
                    worldRegistry,
                    propManager,
                    agentById,
                    agents,
                    activityCallbacks
                  )
                ) {
                  hud.showToast('Cigarette pack is knocked off the table or Kandy is busy!');
                }
                return;
              }
              if (activeAgent.goToSlot(navGrid, slot, agents)) {
                dollhouse.showMoveMarker(
                  tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
                );
              }
            },
          };
        }),
      ];
      hud.showActionMenu(e.clientX, e.clientY, '🪵 Living Room Coffee Table', actions);
      return;
    }

    // Clicking the Kitchen Kettle Counter as Kandy launches the full Kettle -> Sink Fill -> 5s Coffee Break routine!
    if (clickedObj.def.defId === 'kitchen_right_return' && activeAgent.id === 'kandy') {
      hud.showActionMenu(e.clientX, e.clientY, '☕ Kitchen Kettle & Coffee Break', [
        {
          label: '☕ Make Coffee (Random Kitchen or Living Room)',
          onClick: () => {
            if (!activityDirector.triggerKandyCoffeeRoutine(navGrid, worldRegistry, agentById, agents, activityCallbacks)) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '🫖 Make Coffee & Drink in Kitchen (5s)',
          onClick: () => {
            if (!activityDirector.triggerKandyCoffeeRoutine(navGrid, worldRegistry, agentById, agents, activityCallbacks, 'kitchen')) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '🛋️ Make Coffee & Drink on Sofa / Armchair (5s)',
          onClick: () => {
            if (!activityDirector.triggerKandyCoffeeRoutine(navGrid, worldRegistry, agentById, agents, activityCallbacks, 'living_room')) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
      ]);
      return;
    }

    // Clicking Kitchen Cat Bowls includes a one-click option to preview Officer Billie vs. Ginger Intruder!
    if (clickedObj.def.defId === 'pet_bowls') {
      const bowlSlots = worldRegistry.resolveSlots(clickedObj, activeAgent.species);
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = bowlSlots.map(
        (slot) => {
          const occ = getSlotOccupant(slot, agents, activeAgent.id, true);
          return {
            label: occ ? `${slot.label} (${occ.displayName})` : slot.label,
            disabled: Boolean(occ),
            onClick: () => {
              if (!prepareAgentForManualCommand(activeAgent)) return;
              if (activeAgent.goToSlot(navGrid, slot, agents)) {
                dollhouse.showMoveMarker(
                  tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
                );
              }
            },
          };
        }
      );
      actions.push({
        label: '🚨 Trigger Ginger Intruder Raid (Officer Billie!)',
        disabled: activityDirector.isGingerIntruderActive,
        onClick: () => {
          if (
            activityDirector.triggerGingerIntruder(
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks
            )
          ) {
            hud.showToast('🐱 Ginger Intruder sneaking toward the Kitchen cat flap!');
          } else {
            hud.showToast('Billie is busy or outside right now!');
          }
        },
      });
      hud.showActionMenu(e.clientX, e.clientY, '🥣 Cat Food & Water Bowls', actions);
      return;
    }

    // Clicking Milo's Brown Teddy Bear as Milo lets you preview his cheeky Living Room Teddy routine!
    if (clickedObj.def.defId === 'milo_teddy' && activeAgent.id === 'milo') {
      const teddySlots = worldRegistry.resolveSlots(clickedObj, 'dog');
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = teddySlots.map(
        (slot) => ({
          label: slot.label,
          onClick: () => {
            if (!prepareAgentForManualCommand(activeAgent)) return;
            if (activeAgent.goToSlot(navGrid, slot, agents)) {
              dollhouse.showMoveMarker(
                tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
              );
            }
          },
        })
      );
      actions.push({
        label: '😈 Take Mr. Teddy to Living Room Center (5s!)',
        disabled: activityDirector.isMiloTeddyRoutineActive,
        onClick: () => {
          petDirector.cancelPlayChase(rajaAgent, miloAgent);
          if (
            activityDirector.triggerMiloTeddyRoutine(
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks
            )
          ) {
            hud.showToast('🧸 Milo is sneaking Mr. Teddy to the center of the Living Room!');
          } else if (kandyAgent.floor === 0 && kandyAgent.currentRoom === 'living_room') {
            hud.showToast(
              '👀 Milo won’t try that while Kandy is in the Living Room! Move Kandy to the Kitchen or Upstairs first!'
            );
          } else {
            hud.showToast('Milo is busy right now!');
          }
        },
      });
      hud.showActionMenu(e.clientX, e.clientY, "🧸 Milo's Brown Teddy Bear", actions);
      return;
    }

    const dispatchSlotAction = (slot: ReturnType<typeof worldRegistry.resolveSlots>[number]) => {
      if (slot.slotId === 'lift_mjolnir') {
        setSceneDirector.triggerScene(
          'kandy_thor',
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          setSceneCallbacks,
          slot.objectId
        );
        return;
      }
      if (!prepareAgentForManualCommand(activeAgent)) return;
      if (slot.slotId === 'grab_smoke' && activeAgent.id === 'kandy') {
        if (!activityDirector.triggerKandySmokeBreak(navGrid, worldRegistry, propManager, agentById, agents, activityCallbacks)) {
          hud.showToast('Cigarette pack is knocked off the table or Kandy is busy!');
        }
        return;
      }
      if (slot.slotId === 'use_loo' && activeAgent.id === 'kandy') {
        if (!activityDirector.triggerKandyToilet(navGrid, worldRegistry, agentById, agents, activityCallbacks, 'random')) {
          hud.showToast('Kandy is busy right now!');
        }
        return;
      }
      if (slot.slotId === 'prep_brew' && activeAgent.id === 'kandy') {
        if (!activityDirector.triggerKandyBrew(navGrid, worldRegistry, agentById, agents, activityCallbacks)) {
          hud.showToast('Kandy is busy right now!');
        }
        return;
      }
      if (
        (slot.slotId === 'pickup_blanket' ||
          slot.slotId === 'cat_pickup_blanket' ||
          slot.slotId === 'pickup_milo_ball' ||
          slot.slotId === 'cat_pickup_milo_ball' ||
          slot.slotId === 'pickup_milo_teddy' ||
          slot.slotId === 'cat_pickup_milo_teddy') &&
        activeAgent.id !== 'milo'
      ) {
        activityDirector.triggerItemPickup(
          activeAgent,
          slot.objectId,
          navGrid,
          worldRegistry,
          agentById,
          agents,
          activityCallbacks
        );
        return;
      }

      const occupant = getSlotOccupant(slot, agents, activeAgent.id, true);
      if (occupant) {
        hud.showToast(`${slot.label} is currently taken by ${occupant.displayName}!`);
        return;
      }
      if (activeAgent.goToSlot(navGrid, slot, agents)) {
        dollhouse.showMoveMarker(
          tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
        );
      }
    };

    // When clicking anywhere on a vertical stack (e.g. Bambu spools), interact with the TOP spool!
    const targetObj = clickedObj.def.stackable
      ? worldRegistry.getTopOfStack(clickedObj.floor, clickedObj.x, clickedObj.z) ?? clickedObj
      : clickedObj;
    const slots = worldRegistry
      .resolveSlots(targetObj, activeAgent.species)
      .filter((s) => !(activeAgent.id === 'rani' && s.slotId === 'cat_bat_bakers_rack'));
    if (slots.length === 1) {
      dispatchSlotAction(slots[0]);
      return;
    }
    if (slots.length > 1) {
      hud.showObjectMenu(
        e.clientX,
        e.clientY,
        clickedObj.def.name,
        slots,
        (slot) => dispatchSlotAction(slot),
        (slot) => getSlotOccupant(slot, agents, activeAgent.id, true)?.displayName ?? null
      );
      return;
    }
  }

  // Click any walkable floor tile to command smooth multi-floor A* walking
  const floorHit = raycastFloor();
  if (floorHit) {
    if (!prepareAgentForManualCommand(activeAgent)) return;
    const tile = worldToTile(floorHit.point.x, floorHit.point.z, floorHit.floor);
    if (activeAgent.walkToTile(navGrid, tile, `Walking to floor ${tile.floor + 1}`, agents)) {
      dollhouse.showMoveMarker(tileToWorld(tile.x, tile.z, tile.floor));
    }
  }
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const key = e.key.toLowerCase();
  if (key === 'b') {
    toggleBuildMode();
  } else if (key === 'r' && buildTool.active && buildTool.isHoldingAnything) {
    buildTool.rotate90();
  } else if ((key === 'delete' || key === 'backspace') && buildTool.active && buildTool.holdingId) {
    buildTool.deleteHeld();
  } else if (key === 'escape') {
    if (buildTool.isHoldingAnything) {
      buildTool.cancelHold();
    } else if (isReplayMode) {
      exitReplayMode();
      hud.showToast('● Returned to live simulation!');
    } else if (setSceneDirector.isCameraLocked) {
      setSceneDirector.releaseCamera(setSceneCallbacks);
      hud.showToast('🎥 Camera unlocked — orbit freely while the scene plays!');
    } else {
      hud.hideObjectMenu();
    }
  } else if (key === ' ' && !buildTool.active) {
    e.preventDefault();
    toggleReplayPlayPause();
  } else if (key === '[' && !buildTool.active) {
    stepReplayBack5s();
  } else if (key === ']' && !buildTool.active) {
    const bounds = replayRecorder.getTimeBounds();
    if (isReplayMode) {
      const target = replayTimeSec + 5.0;
      if (target >= bounds.maxSec - 0.15) {
        exitReplayMode();
      } else {
        enterReplayAt(target, false);
      }
    }
  } else if (key === '1') {
    dollhouse.setFloorMode('downstairs');
    cameraRig.setFloorFocus('downstairs');
    hud.setFloorModeActive('downstairs');
  } else if (key === '2') {
    dollhouse.setFloorMode('upstairs');
    cameraRig.setFloorFocus('upstairs');
    hud.setFloorModeActive('upstairs');
  } else if (key === '3') {
    dollhouse.setFloorMode('both');
    cameraRig.setFloorFocus('both');
    hud.setFloorModeActive('both');
  }
});

window.addEventListener('resize', () => {
  cameraRig.resize(host.clientWidth, host.clientHeight);
  renderer.setSize(host.clientWidth, host.clientHeight);
});

// ---------- 6b. 60-Second 3D DVR Instant Replay & Clickable Conversation Log ----------
let isReplayMode = false;
let isPlayingReplay = false;
let replayTimeSec = 0;
let replayPlaybackRate: 0.5 | 1 = 1;
let sirenWasActiveBeforeReplay = false;
let replaySnapNextFrame = false;
let pendingLiveSnap = false;

function enterReplayAt(targetSec: number, play = false): void {
  const bounds = replayRecorder.getTimeBounds();
  if (bounds.durationSec <= 0.05) return;
  if (!isReplayMode) {
    isReplayMode = true;
    // Always unlock any active Set Scene stage camera so Replay keeps 100% free orbit!
    if (setSceneDirector.isCameraLocked) {
      setSceneDirector.releaseCamera(setSceneCallbacks);
    }
    sirenWasActiveBeforeReplay = soundEngine.isPoliceSirenActive;
    if (sirenWasActiveBeforeReplay) {
      soundEngine.setPoliceSirenActive(false);
    }
    hud.hideObjectMenu();
    speechOverlay.enterReplayMode();
  }
  replayTimeSec = Math.max(bounds.minSec, Math.min(bounds.maxSec, targetSec));
  isPlayingReplay = play;
  replaySnapNextFrame = true;
}

function exitReplayMode(): void {
  if (!isReplayMode) return;
  isReplayMode = false;
  isPlayingReplay = false;
  replaySnapNextFrame = false;
  pendingLiveSnap = true;
  speechOverlay.exitReplayMode();
  propManager.update(0, worldRegistry);
  applyVisualVfxSnapshot(liveVfxState);
  if (sirenWasActiveBeforeReplay && activityDirector.isGingerIntruderActive) {
    soundEngine.setPoliceSirenActive(true);
  }
  sirenWasActiveBeforeReplay = false;
}

function stepReplayBack5s(): void {
  const bounds = replayRecorder.getTimeBounds();
  if (bounds.durationSec <= 0.05) {
    hud.showToast('⏪ Recording 60s buffer — try again in a second!');
    return;
  }
  const base = isReplayMode ? replayTimeSec : bounds.maxSec;
  enterReplayAt(Math.max(bounds.minSec, base - 5.0), false);
}

function toggleReplayPlayPause(): void {
  const bounds = replayRecorder.getTimeBounds();
  if (bounds.durationSec <= 0.05) return;
  if (!isReplayMode) {
    enterReplayAt(bounds.maxSec, false);
    hud.showToast('⏸ Paused for inspection — drag the slider or press Space to resume!');
    return;
  }
  if (!isPlayingReplay && replayTimeSec >= bounds.maxSec - 0.12) {
    exitReplayMode();
    return;
  }
  isPlayingReplay = !isPlayingReplay;
}

const replayBar = new ReplayBarController({
  onScrubTo: (targetSec) => enterReplayAt(targetSec, false),
  onStepBack5s: () => stepReplayBack5s(),
  onTogglePlayPause: () => toggleReplayPlayPause(),
  onToggleSpeed: () => {
    replayPlaybackRate = replayPlaybackRate === 1 ? 0.5 : 1;
  },
  onReturnToLive: () => exitReplayMode(),
});

function applyRigReplaySnapshot(
  rig: CharacterRig,
  snap: ReplayAgentSnapshot,
  dtAnim: number,
  floorMode: FloorViewMode,
  instantSnap = false
): void {
  rig.setCarriedItem(snap.carriedItem);
  rig.setSmoking(snap.isSmoking);
  rig.setKandyTrousersDown(snap.kandyTrousersDown);
  rig.setKandyAction(snap.kandyAction);
  rig.setMiloAction(snap.miloAction);
  rig.setCatAction(snap.catAction);
  rig.setCostume(snap.costume);
  rig.setScenePose(snap.scenePose);
  rig.setSceneAttitude(snap.scenePitch, snap.sceneRoll);
  rig.setTargetScale(snap.targetScale);
  rig.setMjolnirMode(snap.mjolnirMode);
  rig.setAngry(snap.isAngry);
  rig.setStartled(snap.isStartled);
  rig.setInAwe(snap.isInAwe);
  rig.setSecurityMode(snap.isSecurityMode);
  rig.setTuckedUnderBlanket(snap.isTuckedUnderBlanket);
  rig.setLaserEyes(snap.laserEyes);
  rig.syncAndUpdate(
    dtAnim,
    snap.position,
    snap.yaw,
    snap.state,
    snap.speed,
    snap.isEnergeticZoomies,
    snap.leapHeight,
    snap.leapProgress,
    snap.stepOverProgress,
    instantSnap
  );
  rig.root.visible =
    snap.visible && (floorMode !== 'downstairs' || snap.floor === 0 || snap.position.y < 1.8);
}

function applyVisualVfxSnapshot(vfx: ReplayVfxSnapshot): void {
  dollhouse.setDoorOpen('front', vfx.frontDoorOpen);
  dollhouse.setDoorOpen('back', vfx.backDoorOpen);
  dollhouse.setCatFlapOpen(vfx.catFlapDir);
  dollhouse.setBathroomTapVFX(vfx.bathTapActive, vfx.bathTapPos, vfx.bathTapRot);
  dollhouse.setKitchenTapVFX(vfx.kitchenTapActive, vfx.kitchenTapPos, vfx.kitchenTapRot);
  dollhouse.setToiletPeeVFX(vfx.toiletPeeActive, vfx.toiletPeePos, vfx.toiletPeeRot);
  dollhouse.setBathroomTPMessVFX(vfx.tpMessAmount, vfx.tpMessFluttering);
  dollhouse.setRedLaserDotVFX(vfx.redLaserActive, vfx.redLaserOrigin, vfx.redLaserDot);
  dollhouse.setMagicMirrorVFX(
    vfx.magicMirrorGlow,
    vfx.magicMirrorLacyOpacity,
    vfx.magicMirrorPeeActive,
    vfx.magicMirrorPos,
    vfx.magicMirrorRot
  );
  dollhouse.setGardenBirdState(vfx.birdActive, vfx.birdPos, vfx.birdYaw, vfx.birdFlapping);
  dollhouse.setGardenSquirrelState(
    vfx.squirrelActive,
    vfx.squirrelPos,
    vfx.squirrelYaw,
    vfx.squirrelBounding
  );
  dollhouse.setThorLightning(
    vfx.thorLightningActive,
    vfx.thorLightningActive ? rigs.get('kandy')!.getMjolnirHeadWorldPosition() : undefined
  );
  dollhouse.setOlympusVFX(
    vfx.olympusActive,
    vfx.olympusActive ? rigs.get('rani')!.root.position : undefined
  );
  dollhouse.setRajaSpeedVFX(
    vfx.rajaSpeedActive,
    vfx.rajaSpeedActive ? rigs.get('raja')!.root.position : undefined
  );
  dollhouse.setRajaFlamesLevel(vfx.rajaFlamesLevel);
  dollhouse.setBillieShieldVFX(
    vfx.billieShieldActive,
    vfx.billieShieldActive ? setSceneDirector.getCenterStageWorld() : undefined,
    vfx.billieRedAlert,
    vfx.billieCapturePos
  );
  dollhouse.setMiloFlightVFX(
    vfx.miloFlightActive,
    vfx.miloFlightActive ? rigs.get('milo')!.root.position : undefined,
    vfx.miloFlightActive ? setSceneDirector.getCenterStageWorld() : undefined
  );
  const miloRigNow = rigs.get('milo')!;
  const raniRigNow = rigs.get('rani')!;
  if (vfx.miloLaserActive) {
    const [eyeL, eyeR] = miloRigNow.getLaserEyeWorldPositions();
    const raniTarget = raniRigNow.getHeadWorldPosition().add(new THREE.Vector3(0, -0.22, 0));
    dollhouse.setMiloLaserVFX(true, eyeL, eyeR, raniTarget);
  } else {
    dollhouse.setMiloLaserVFX(false);
  }
  speechOverlay.setCutsceneTranslucent(vfx.sceneTranslucent);

  // Visual-only cabinet Mjölnir, counter kettle & Milo blanket mound sync
  for (const placed of worldRegistry.getAll()) {
    const mesh = furnitureMeshes.get(placed.instanceId);
    if (!mesh) continue;
    if (placed.def.defId === 'mjolnir_filing_cabinet') {
      const h = mesh.getObjectByName('MjolnirDisplayHammer');
      if (h) h.visible = vfx.cabinetMjolnirVisible;
    } else if (placed.def.defId === 'kitchen_right_return') {
      const k = mesh.getObjectByName('Prop_ElectricKettle');
      if (k) k.visible = vfx.counterKettleVisible;
    } else if (placed.def.defId === 'milo_blanket') {
      const m = mesh.getObjectByName('MiloUnderBlanketMound');
      if (m) m.visible = vfx.miloUnderBlanketMound;
    }
  }
}

function captureCurrentReplayFrame(timeSec: number): ReplayFrame {
  const buildAgentSnap = (
    agent: CharacterAgent,
    visible: boolean
  ): ReplayAgentSnapshot => {
    const isEnergeticZoomies =
      ((agent.id === 'raja' || agent.id === 'milo') &&
        (petDirector.isPlayChaseActive || agent.speedMultiplier > 1.2)) ||
      (agent.id === 'billie' && agent.isSecurityMode) ||
      agent.speedMultiplier > 1.3;
    const isTuckedUnderBlanket =
      agent.id === 'milo' &&
      agent.state === 'napping' &&
      agent.getActiveSlot()?.defId === 'milo_blanket';
    return {
      id: agent.id as ReplayAgentSnapshot['id'],
      visible,
      floor: agent.floor,
      position: { ...agent.position },
      yaw: agent.yaw,
      state: agent.state,
      speed: agent.speed,
      isEnergeticZoomies,
      leapHeight: agent.leapHeight,
      leapProgress: agent.leapProgress,
      stepOverProgress: agent.stepOverProgress,
      carriedItem: agent.carriedItem,
      isSmoking: agent.isSmoking,
      kandyTrousersDown: agent.kandyTrousersDown,
      kandyAction: agent.kandyAction,
      miloAction: agent.miloAction,
      catAction: agent.catAction,
      costume: agent.costume !== 'normal' ? agent.costume : agent.isThor ? 'thor' : 'normal',
      scenePose: agent.scenePose,
      scenePitch: agent.scenePitch,
      sceneRoll: agent.sceneRoll,
      targetScale: agent.targetScale,
      mjolnirMode: agent.mjolnirMode,
      isAngry: agent.isAngry,
      isStartled: agent.isStartled,
      isInAwe: agent.isInAwe,
      isSecurityMode: agent.isSecurityMode,
      isTuckedUnderBlanket,
      laserEyes: agent.id === 'milo' && setSceneDirector.isMiloLaserVFXActive,
      statusLabel: agent.statusLabel,
    };
  };

  const gingerVisibleNow = activityDirector.isGingerVisible || setSceneDirector.isGingerSceneVisible;
  return {
    timeSec,
    agents: {
      kandy: buildAgentSnap(kandyAgent, true),
      rani: buildAgentSnap(raniAgent, true),
      raja: buildAgentSnap(rajaAgent, true),
      billie: buildAgentSnap(billieAgent, true),
      milo: buildAgentSnap(miloAgent, true),
      ginger: buildAgentSnap(gingerAgent, gingerVisibleNow),
    },
    bubbles: speechOverlay.getActiveBubbleSnapshots(),
    sleepBubbles: speechOverlay.getSleepBubbleSnapshots(),
    props: propManager.getReplaySnapshots(),
    vfx: {
      ...liveVfxState,
      bathTapPos: liveVfxState.bathTapPos ? { ...liveVfxState.bathTapPos } : undefined,
      kitchenTapPos: liveVfxState.kitchenTapPos ? { ...liveVfxState.kitchenTapPos } : undefined,
      toiletPeePos: liveVfxState.toiletPeePos ? { ...liveVfxState.toiletPeePos } : undefined,
      redLaserOrigin: liveVfxState.redLaserOrigin ? { ...liveVfxState.redLaserOrigin } : undefined,
      redLaserDot: liveVfxState.redLaserDot ? { ...liveVfxState.redLaserDot } : undefined,
      magicMirrorPos: liveVfxState.magicMirrorPos ? { ...liveVfxState.magicMirrorPos } : undefined,
      birdPos: liveVfxState.birdPos ? { ...liveVfxState.birdPos } : undefined,
      squirrelPos: liveVfxState.squirrelPos ? { ...liveVfxState.squirrelPos } : undefined,
      billieCapturePos: liveVfxState.billieCapturePos
        ? { ...liveVfxState.billieCapturePos }
        : undefined,
    },
  };
}

// ---------- 7. Kickoff Welcome Walk & Fixed-Delta Animation Loop ----------
// Send Kandy & the pets moving right away so the whole 5-star household feels alive!
setTimeout(() => {
  if (buildTool.active || isReplayMode || setSceneDirector.isSceneActive) return;
  if (!kandyAgent.inScriptOverride && !kandyAgent.onStairs && !kandyAgent.isOutdoors) {
    kandyAgent.walkToTile(navGrid, { floor: 0, x: 20, z: 6 }, 'Strolling through Living Room', agents);
  }
  if (!rajaAgent.inScriptOverride && !rajaAgent.onStairs && !rajaAgent.isOutdoors) {
    rajaAgent.walkToTile(navGrid, { floor: 1, x: 20, z: 6 }, 'Exploring upstairs!', agents);
  }
  if (!miloAgent.inScriptOverride && !miloAgent.onStairs && !miloAgent.isOutdoors) {
    miloAgent.walkToTile(navGrid, { floor: 0, x: 6, z: 5 }, 'Checking out the Kitchen!', agents);
  }
  triggerHouseholdChat(['kandy', 'rani']);
}, 900);

const clock = new THREE.Clock();
let debugRefreshTimer = 0;
let ambientPurrTimer = 8.5;

function collectBlockedTiles(): Array<{ floor: FloorIndex; x: number; z: number }> {
  const blocked: Array<{ floor: FloorIndex; x: number; z: number }> = [];
  for (const floor of [0, 1] as const) {
    for (let z = 0; z < navGrid.depth; z++) {
      for (let x = 0; x < navGrid.width; x++) {
        if (!navGrid.isWalkable(floor, x, z)) {
          blocked.push({ floor, x, z });
        }
      }
    }
  }
  return blocked;
}

const sleepBubbleTrackers = new Map<
  SleepCharacterId,
  { timer: number; lastText: string; lastKind: 'sleep' | 'dream' | null }
>();

function updateSleepAndDreamBubbles(
  dt: number,
  currentTime: TimeOfDay,
  suppress: boolean
): void {
  const floorMode = dollhouse.getFloorMode();
  for (const agent of agents) {
    const id = agent.id as SleepCharacterId;
    const floorVisible =
      floorMode === 'both' ||
      (floorMode === 'downstairs' && agent.floor === 0) ||
      (floorMode === 'upstairs' && agent.floor === 1);
    const isSleeping = !suppress && !agent.isOutdoors && agent.state === 'napping' && floorVisible;

    if (!isSleeping) {
      if (sleepBubbleTrackers.has(id)) {
        sleepBubbleTrackers.delete(id);
        speechOverlay.setSleepBubble(id, null);
      }
      continue;
    }

    const canDream = isEligibleForNightDream(
      agent.floor,
      currentTime,
      agent.getActiveSlot()?.defId
    );
    let state = sleepBubbleTrackers.get(id);
    if (!state) {
      // Show a cozy sleep/snore emoji first, then roll into personality dreams if upstairs at night!
      const initial = pickSleepBubbleChoice(id, false);
      state = {
        timer: canDream ? 2.2 + Math.random() * 2.0 : 3.8 + Math.random() * 2.2,
        lastText: initial.text,
        lastKind: initial.kind,
      };
      sleepBubbleTrackers.set(id, state);
      speechOverlay.setSleepBubble(id, initial.kind, initial.text);
      continue;
    }

    state.timer -= dt;
    if (state.timer <= 0) {
      // Upstairs at night in bed/blanket: alternate naturally between personality dream bubbles (~65%) and snoozing emojis!
      const wantDream =
        canDream && (state.lastKind !== 'dream' || Math.random() < 0.55);
      const next = pickSleepBubbleChoice(id, wantDream, state.lastText);
      state.lastText = next.text;
      state.lastKind = next.kind;
      state.timer = wantDream ? 4.2 + Math.random() * 2.4 : 3.4 + Math.random() * 2.0;
      speechOverlay.setSleepBubble(id, next.kind, next.text);
    }
  }
}

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const currentTime = getUkTimeOfDay();

  // ---- REPLAY MODE: Pause live simulation safely & render scrubbed 60s DVR frame with 100% free camera! ----
  if (isReplayMode) {
    const bounds = replayRecorder.getTimeBounds();
    if (isPlayingReplay) {
      replayTimeSec += dt * replayPlaybackRate;
      if (replayTimeSec >= bounds.maxSec) {
        exitReplayMode();
      }
    }
    if (isReplayMode) {
      const frame = replayRecorder.sampleAt(replayTimeSec);
      const floorMode = dollhouse.getFloorMode();
      const animDt = isPlayingReplay ? dt * replayPlaybackRate : 0.0001;
      const snapReplay = !isPlayingReplay || replaySnapNextFrame;
      replaySnapNextFrame = false;
      if (frame) {
        for (const id of ['kandy', 'rani', 'raja', 'billie', 'milo'] as const) {
          applyRigReplaySnapshot(rigs.get(id)!, frame.agents[id], animDt, floorMode, snapReplay);
        }
        applyRigReplaySnapshot(gingerRig, frame.agents.ginger, animDt, floorMode, snapReplay);
        propManager.applyReplaySnapshots(frame.props, worldRegistry);
        applyVisualVfxSnapshot(frame.vfx);
        speechOverlay.applyReplaySnapshot(frame.bubbles, frame.sleepBubbles);
        hud.updateAgentStatuses({
          kandy: frame.agents.kandy.statusLabel,
          rani: frame.agents.rani.statusLabel,
          raja: frame.agents.raja.statusLabel,
          billie: frame.agents.billie.statusLabel,
          milo: frame.agents.milo.statusLabel,
        });
      }

      cameraRig.update(dt);
      dollhouse.update(isPlayingReplay ? dt * replayPlaybackRate : 0.008, cameraRig.camera);
      furnitureCutaway.update(
        cameraRig.camera,
        dollhouse.getWallMode(),
        worldRegistry.getAll(),
        furnitureMeshes,
        buildTool.holdingId,
        dt
      );
      speechOverlay.update(dt, cameraRig.camera, host.clientWidth, host.clientHeight, {
        getHeadWorldPos: (speakerId) => {
          if (speakerId === 'magic_mirror') {
            if (dollhouse.getFloorMode() === 'downstairs') return null;
            const sinkObj = worldRegistry
              .getAll()
              .find((o) => o.def.defId === 'bathroom_sink' && o.floor === 1);
            if (!sinkObj) return null;
            const center = worldRegistry.getWorldCenter(sinkObj);
            const rad = (-sinkObj.rotation * Math.PI) / 180;
            return new THREE.Vector3(
              center.x + -0.11 * Math.cos(rad) + -0.34 * Math.sin(rad),
              center.y + 2.08,
              center.z - -0.11 * Math.sin(rad) + -0.34 * Math.cos(rad)
            );
          }
          if (speakerId === 'ginger') {
            return gingerRig.root.visible ? gingerRig.getHeadWorldPosition() : null;
          }
          if (speakerId === 'milo' && frame?.agents.milo.isTuckedUnderBlanket) {
            const p = frame.agents.milo.position;
            const visible =
              floorMode === 'both' ||
              (floorMode === 'downstairs' && frame.agents.milo.floor === 0) ||
              (floorMode === 'upstairs' && frame.agents.milo.floor === 1);
            return visible ? new THREE.Vector3(p.x, p.y + 0.34, p.z) : null;
          }
          const rig = rigs.get(speakerId as HouseholdCharacterId);
          if (!rig || !rig.root.visible) return null;
          return rig.getHeadWorldPosition();
        },
      });
      replayBar.update({
        isReplayMode: true,
        isPlayingReplay,
        playbackRate: replayPlaybackRate,
        minSec: bounds.minSec,
        maxSec: bounds.maxSec,
        currentSec: replayTimeSec,
        chatLog: replayRecorder.getChatLog(),
        chatLogVersion: replayRecorder.chatLogVersion,
      });
      renderer.render(dollhouse.scene, cameraRig.camera);
      return;
    }
  }

  // 1. Simulation update + Set Scene Director + Pet & Household Activity Directors
  // Pause autonomous scene/pet/household directors while Build/Move Mode is active so carried
  // items never disappear or trigger scripts mid-edit!
  const directorsPaused = buildTool.active;
  if (!directorsPaused) {
    setSceneDirector.update(
      dt,
      navGrid,
      worldRegistry,
      activityAgents,
      agents,
      autonomyEnabled,
      currentTime,
      setSceneCallbacks
    );
  }

  const silenceOtherDirectors = setSceneDirector.isFullCastScene || directorsPaused;

  // If Raja or Milo dashes into the Kitchen during an active Ginger Intruder raid, stop zoomies immediately so they flee scared!
  if (
    !directorsPaused &&
    activityDirector.isGingerIntruderActive &&
    petDirector.isPlayChaseActive &&
    ((rajaAgent.floor === 0 && rajaAgent.currentRoom === 'kitchen') ||
      (miloAgent.floor === 0 && miloAgent.currentRoom === 'kitchen') ||
      activityDirector.fleeingKitchenResidentIds.includes('raja') ||
      activityDirector.fleeingKitchenResidentIds.includes('milo'))
  ) {
    petDirector.cancelPlayChase(rajaAgent, miloAgent);
  }

  if (!directorsPaused) {
    petDirector.update(
      dt,
      navGrid,
      worldRegistry,
      billieAgent,
      miloAgent,
      rajaAgent,
      autonomyEnabled && !silenceOtherDirectors,
      (speakerId, label, color, text, dur) => {
        speechOverlay.showSingleBubble(speakerId, label, color, text, dur ?? 2.6);
      },
      agents,
      (id) => soundEngine.play(id)
    );

    activityDirector.update(
      dt,
      navGrid,
      worldRegistry,
      propManager,
      activityAgents,
      agents,
      autonomyEnabled,
      currentTime,
      weather,
      activityCallbacks,
      silenceOtherDirectors
    );
  }

  propManager.update(dt, worldRegistry);

  const snapLive = pendingLiveSnap;
  pendingLiveSnap = false;
  const activePeers = activityDirector.isGingerVisible ? [...agents, gingerAgent] : agents;
  for (const agent of agents) {
    agent.update(
      dt,
      navGrid,
      worldRegistry,
      activePeers,
      autonomyEnabled && !directorsPaused && !setSceneDirector.isParticipant(agent.id),
      currentTime
    );
    const rig = rigs.get(agent.id as HouseholdCharacterId)!;
    const isEnergeticZoomies =
      ((agent.id === 'raja' || agent.id === 'milo') &&
        (petDirector.isPlayChaseActive || agent.speedMultiplier > 1.2)) ||
      (agent.id === 'billie' && agent.isSecurityMode) ||
      agent.speedMultiplier > 1.3;
    const isMiloUnderBlanket =
      agent.id === 'milo' &&
      agent.state === 'napping' &&
      agent.getActiveSlot()?.defId === 'milo_blanket';
    rig.setCarriedItem(agent.carriedItem);
    rig.setSmoking(agent.isSmoking);
    rig.setKandyTrousersDown(agent.kandyTrousersDown);
    rig.setKandyAction(agent.kandyAction);
    rig.setMiloAction(agent.miloAction);
    rig.setCatAction(agent.catAction);
    rig.setCostume(agent.costume !== 'normal' ? agent.costume : agent.isThor ? 'thor' : 'normal');
    rig.setScenePose(agent.scenePose);
    rig.setSceneAttitude(agent.scenePitch, agent.sceneRoll);
    rig.setTargetScale(agent.targetScale);
    rig.setMjolnirMode(agent.mjolnirMode);
    rig.setAngry(agent.isAngry);
    rig.setStartled(agent.isStartled);
    rig.setInAwe(agent.isInAwe);
    rig.setSecurityMode(agent.isSecurityMode);
    rig.setTuckedUnderBlanket(isMiloUnderBlanket);
    rig.syncAndUpdate(
      dt,
      agent.position,
      agent.yaw,
      agent.state,
      agent.speed,
      isEnergeticZoomies,
      agent.leapHeight,
      agent.leapProgress,
      agent.stepOverProgress,
      snapLive
    );

    // Hide upstairs characters cleanly when viewing Downstairs-only
    const floorMode = dollhouse.getFloorMode();
    rig.root.visible = floorMode !== 'downstairs' || agent.floor === 0 || agent.position.y < 1.8;
  }

  // Update & sync the visiting Ginger Intruder Cat (during either Kitchen raid OR Commander Billie's Set Scene!)
  const gingerVisible = activityDirector.isGingerVisible || setSceneDirector.isGingerSceneVisible;
  if (gingerVisible) {
    gingerRig.ensureBaseGlbLoaded();
    if (!setSceneDirector.isGingerSceneVisible) {
      gingerAgent.update(dt, navGrid, worldRegistry, activePeers, false, currentTime);
    }
    gingerRig.setStartled(gingerAgent.isStartled);
    gingerRig.setSceneAttitude(gingerAgent.scenePitch, gingerAgent.sceneRoll);
    gingerRig.syncAndUpdate(
      dt,
      gingerAgent.position,
      gingerAgent.yaw,
      gingerAgent.state,
      gingerAgent.speed,
      false,
      0,
      -1,
      -1,
      snapLive
    );
    gingerRig.root.visible = true;
  } else {
    gingerRig.root.visible = false;
  }

  // Sync pooled Police Halo strobe light for Officer Billie (always-visible light pool -> zero shader stalls!)
  dollhouse.setPoliceLightState(
    billieAgent.isSecurityMode && billieAgent.costume !== 'security_commander',
    billieAgent.position
  );

  // Sync room-wide 3D Thor lightning bolts straight from Kandy's raised Mjölnir head!
  const kandyRigLive = rigs.get('kandy')!;
  liveVfxState.thorLightningActive = setSceneDirector.isThorLightningActive;
  dollhouse.setThorLightning(
    setSceneDirector.isThorLightningActive,
    setSceneDirector.isThorLightningActive ? kandyRigLive.getMjolnirHeadWorldPosition() : undefined
  );

  // Sync Olympus golden sunbeam (follows Goddess Rani during her Paw-Kiss Promenade!) & 3D tossed petals!
  liveVfxState.olympusActive = setSceneDirector.isOlympusVFXActive;
  dollhouse.setOlympusVFX(
    setSceneDirector.isOlympusVFXActive,
    setSceneDirector.isOlympusVFXActive ? raniAgent.position : undefined,
    setSceneDirector.isOlympusVFXActive
      ? setSceneDirector.getOlympusThrowerPositions(activityAgents)
      : undefined
  );

  // Sync Raja's 3D wall/furniture Speedster ribbon + friction flames, Billie's Red-Alert Dome + Capture Cage, & Super Milo's 2m Flight + Laser Eyes!
  liveVfxState.rajaSpeedActive = setSceneDirector.isRajaSpeedVFXActive;
  liveVfxState.rajaFlamesLevel = setSceneDirector.rajaFlamesStage;
  liveVfxState.sceneTranslucent = setSceneDirector.isSceneActive;
  liveVfxState.billieShieldActive = setSceneDirector.isBillieShieldVFXActive;
  liveVfxState.billieRedAlert = setSceneDirector.isBillieRedAlertActive;
  liveVfxState.billieCapturePos = setSceneDirector.isBillieCaptureActive
    ? { ...gingerAgent.position }
    : undefined;
  liveVfxState.miloFlightActive = setSceneDirector.isMiloFlightVFXActive;
  liveVfxState.miloLaserActive = setSceneDirector.isMiloLaserVFXActive;

  dollhouse.setRajaSpeedVFX(
    setSceneDirector.isRajaSpeedVFXActive,
    setSceneDirector.isRajaSpeedVFXActive ? rajaAgent.position : undefined
  );
  dollhouse.setRajaFlamesLevel(setSceneDirector.rajaFlamesStage);
  speechOverlay.setCutsceneTranslucent(setSceneDirector.isSceneActive);
  dollhouse.setBillieShieldVFX(
    setSceneDirector.isBillieShieldVFXActive,
    setSceneDirector.isBillieShieldVFXActive ? setSceneDirector.getCenterStageWorld() : undefined,
    setSceneDirector.isBillieRedAlertActive,
    setSceneDirector.isBillieCaptureActive ? gingerAgent.position : undefined
  );
  dollhouse.setMiloFlightVFX(
    setSceneDirector.isMiloFlightVFXActive,
    setSceneDirector.isMiloFlightVFXActive ? miloAgent.position : undefined,
    setSceneDirector.isMiloFlightVFXActive ? setSceneDirector.getCenterStageWorld() : undefined
  );

  const miloRigLive = rigs.get('milo')!;
  const raniRigLive = rigs.get('rani')!;
  miloRigLive.setLaserEyes(setSceneDirector.isMiloLaserVFXActive);
  if (setSceneDirector.isMiloLaserVFXActive) {
    const [eyeL, eyeR] = miloRigLive.getLaserEyeWorldPositions();
    const raniTarget = raniRigLive.getHeadWorldPosition().add(new THREE.Vector3(0, -0.22, 0));
    dollhouse.setMiloLaserVFX(true, eyeL, eyeR, raniTarget);
  } else {
    dollhouse.setMiloLaserVFX(false);
  }

  // Subtle cozy cat purr when any cat is napping peacefully on a visible floor!
  ambientPurrTimer -= dt;
  if (ambientPurrTimer <= 0) {
    ambientPurrTimer = 8.5 + Math.random() * 5.0;
    const floorMode = dollhouse.getFloorMode();
    const sleepingCat = [raniAgent, rajaAgent, billieAgent].find(
      (c) => c.state === 'napping' && (floorMode !== 'downstairs' || c.floor === 0)
    );
    if (sleepingCat) {
      soundEngine.play('purr');
    }
  }

  // Toggle Milo's raised cozy plaid blanket mound whenever Milo burrows underneath to snooze!
  const miloMoundNow =
    miloAgent.state === 'napping' && miloAgent.getActiveSlot()?.defId === 'milo_blanket';
  liveVfxState.miloUnderBlanketMound = miloMoundNow;
  const miloBlanketObj = worldRegistry.getAll().find((o) => o.def.defId === 'milo_blanket');
  if (miloBlanketObj) {
    const blanketMesh = furnitureMeshes.get(miloBlanketObj.instanceId);
    const mound = blanketMesh?.getObjectByName('MiloUnderBlanketMound');
    if (mound) {
      mound.visible = miloMoundNow;
    }
  }

  // Update floating sleeping/snoring emojis & upstairs nighttime personality dream bubbles!
  updateSleepAndDreamBubbles(dt, currentTime, silenceOtherDirectors);

  // 2. Periodic bio-driven household banter (strictly silenced during full-cast Set Scenes!)
  if (autonomyEnabled && !silenceOtherDirectors) {
    ambientChatCooldown -= dt;
    if (ambientChatCooldown <= 0) {
      triggerHouseholdChat();
      ambientChatCooldown = 18 + Math.random() * 10;
    }
  }

  // 3. Camera, Wall & Back-View Solid Furniture Cutaway, HUD & 3D Speech Bubble projection
  cameraRig.update(dt);
  dollhouse.update(dt, cameraRig.camera);
  furnitureCutaway.update(
    cameraRig.camera,
    dollhouse.getWallMode(),
    worldRegistry.getAll(),
    furnitureMeshes,
    buildTool.holdingId,
    dt
  );
  hud.updateAgentStatuses({
    kandy: kandyAgent.statusLabel,
    rani: raniAgent.statusLabel,
    raja: rajaAgent.statusLabel,
    billie: billieAgent.statusLabel,
    milo: miloAgent.statusLabel,
  });

  speechOverlay.update(dt, cameraRig.camera, host.clientWidth, host.clientHeight, {
    getHeadWorldPos: (speakerId) => {
      if (speakerId === 'magic_mirror') {
        if (dollhouse.getFloorMode() === 'downstairs') return null;
        const sinkObj = worldRegistry
          .getAll()
          .find((o) => o.def.defId === 'bathroom_sink' && o.floor === 1);
        if (!sinkObj) return null;
        const center = worldRegistry.getWorldCenter(sinkObj);
        const rad = (-sinkObj.rotation * Math.PI) / 180;
        const lx = -0.11;
        const lz = -0.34;
        return new THREE.Vector3(
          center.x + lx * Math.cos(rad) + lz * Math.sin(rad),
          center.y + 2.08,
          center.z - lx * Math.sin(rad) + lz * Math.cos(rad)
        );
      }
      if (speakerId === 'ginger') {
        return gingerRig.root.visible ? gingerRig.getHeadWorldPosition() : null;
      }
      if (
        speakerId === 'milo' &&
        miloAgent.state === 'napping' &&
        miloAgent.getActiveSlot()?.defId === 'milo_blanket'
      ) {
        const mode = dollhouse.getFloorMode();
        const visible =
          mode === 'both' ||
          (mode === 'downstairs' && miloAgent.floor === 0) ||
          (mode === 'upstairs' && miloAgent.floor === 1);
        return visible
          ? new THREE.Vector3(miloAgent.position.x, miloAgent.position.y + 0.34, miloAgent.position.z)
          : null;
      }
      const rig = rigs.get(speakerId as HouseholdCharacterId);
      if (!rig || !rig.root.visible) return null;
      return rig.getHeadWorldPosition();
    },
    onSpeakerTalk: (speakerId, durationSec) => {
      if (speakerId === 'ginger') {
        gingerAgent.setTalking(durationSec);
        soundEngine.play('meow_ginger');
        return;
      }
      const target = agents.find((a) => a.id === speakerId);
      target?.setTalking(durationSec);
      if (speakerId === 'rani') soundEngine.play('meow_rani');
      else if (speakerId === 'raja') soundEngine.play('meow_raja');
      else if (speakerId === 'billie') soundEngine.play('meow_billie');
      else if (speakerId === 'milo') {
        soundEngine.play(miloAgent.isAngry ? 'bark_milo_angry' : 'bark_milo');
      }
    },
  });

  // 4. Record rolling 60-second Instant Replay buffer & update bottom DVR bar + chat log
  if (!buildTool.active) {
    replayRecorder.record(dt, (timeSec) => captureCurrentReplayFrame(timeSec));
    const bounds = replayRecorder.getTimeBounds();
    replayBar.update({
      isReplayMode: false,
      isPlayingReplay: false,
      playbackRate: replayPlaybackRate,
      minSec: bounds.minSec,
      maxSec: bounds.maxSec,
      currentSec: bounds.maxSec,
      chatLog: replayRecorder.getChatLog(),
      chatLogVersion: replayRecorder.chatLogVersion,
    });
  }

  // 5. Optional A* & NavGrid live overlay
  if (navDebugVisible) {
    debugRefreshTimer -= dt;
    if (debugRefreshTimer <= 0) {
      debugRefreshTimer = 0.15;
      const debugColors: Record<HouseholdCharacterId, number> = {
        kandy: 0xf59e0b,
        rani: 0xec4899,
        raja: 0xeab308,
        billie: 0x64748b,
        milo: 0x14b8a6,
      };
      dollhouse.updateNavDebug(
        collectBlockedTiles(),
        agents.map((a) => ({
          color: debugColors[a.id as HouseholdCharacterId],
          points: [a.position, ...a.path.slice(a.waypointIndex).map((w) => w.pos)],
        }))
      );
    }
  }

  renderer.render(dollhouse.scene, cameraRig.camera);
}

animate();
