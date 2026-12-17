import * as THREE from 'three';
import { SoundEngine } from './audio/SoundEngine';
import { ManualActionQueue } from './app/ManualActionQueue';
import { ReplaySessionController } from './app/ReplaySessionController';
import { SleepBubbleController } from './app/SleepBubbleController';
import type { TestHarnessDeps } from './app/TestHarnessRunner';
import { attachWebGlContextGuard } from './app/WebGlContextGuard';
import { WorldInteractionController } from './app/WorldInteractionController';
import { isAdminSessionUnlocked } from './config/adminAuth';
import {
  getRoomAtTile,
  type FloorIndex,
} from './config/houseLayout';
import { INITIAL_PLACEMENTS } from './config/objectCatalog';
import {
  getSimConfig,
  isRoutineAutoEnabled,
  sampleRoutineCooldown,
} from './config/simConfig';
import {
  resolveSeason,
  SEASON_META,
  type SeasonKind,
  type SeasonMode,
} from './config/season';
import { CAST_REGISTRY, CORE_RESIDENT_IDS, type CastMemberId } from './config/castRegistry';
import { APP_VERSION } from './config/version';
import { BioRegistry } from './dialogue/BioRegistry';
import { ConversationGenerator } from './dialogue/ConversationGen';
import { SpeechOverlay } from './dialogue/SpeechOverlay';
import type { DialogueRoom, TimeOfDay, WeatherKind } from './dialogue/types';
import { BuildModeTool } from './render/BuildModeTool';
import { CameraRig } from './render/CameraRig';
import { DollhouseScene, type FloorViewMode } from './render/DollhouseScene';
import { CharacterRig, type HouseholdCharacterId } from './render/CharacterRig';
import { FurnitureCutawayController } from './render/FurnitureCutaway';
import { createFurnitureMeshGroup } from './render/FurnitureMesh';
import { animateMiloCowerBlanket, setMiloBlanketMode } from './render/models/householdProps';
import {
  updateMasterDoubleBedSheetsMesh,
  updateWashingBasketFillMesh,
  type BedSheetPaletteId,
} from './render/models/bedroomSuite';
import {
  updateWashingMachineMesh,
  type WasherVisualState,
} from './render/models/fittedKitchen';
import { updateGymWeightsRackMesh } from './render/models/spareRoomGym';
import { disposeObject3D } from './render/resourceManager';
import { ActorRegistry } from './sim/ActorRegistry';
import { AgentLeaseManager } from './sim/AgentLeaseManager';
import { CharacterAgent } from './sim/CharacterAgent';
import { isHumanSeatedAtNearbyPcDesk } from './sim/pcDeskHelper';
import { classifyChatActivity, discoverChatCandidates } from './sim/ChatDiscovery';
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
import { PetBehaviorDirector } from './sim/PetBehaviorDirector';
import {
  ReplayRecorder,
  type ReplayVfxSnapshot,
} from './sim/ReplayRecorder';
import { SetSceneDirector, type SetSceneCallbacks } from './sim/SetSceneDirector';
import { HAMMER_SCENES } from './sim/scenes/hammerScenes';
import {
  TabletopPropManager,
  type KnockableSurfaceDefId,
} from './sim/TabletopPropManager';
import { WorldRegistry, type PlacedObject } from './sim/WorldRegistry';
import type { AdminModalController, SimStudioTab } from './ui/AdminModalController';
import { HudController, type TimeMode } from './ui/HudController';
import {
  MobileViewportController,
  classifyViewportLayout,
  getMobileGpuProfile,
} from './ui/MobileViewportController';
import type { RigInspectorController } from './ui/RigInspectorController';
import type { SimStudioController } from './ui/SimStudioController';
import type { WallCutawayMode } from './render/WallCutaway';
import type { DeskMonitorScreenHandle, MonitorScreenMode } from './render/models/pcPedestalDesk';
import { AnimatedScreenController } from './render/screens/AnimatedScreenController';
import { computeRoomLookAtYaw, type PeerLookCandidate } from './render/poses/layeredIdle';

// ---------- 1. Renderer & Scene Bootstrap ----------
const versionEl = document.getElementById('app-version');
if (versionEl) versionEl.textContent = APP_VERSION;

const host = document.getElementById('canvas-host') as HTMLDivElement;
const speechLayer = document.getElementById('speech-layer') as HTMLDivElement;

// Pre-detect phone touch GPU profile before WebGL/Scene bootstrap (Desktop & Tablet stay at full 2x DPR & 2048 shadows!)
const initialTouchPrimary =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const initialQueryMobile = (() => {
  try {
    const m = new URLSearchParams(window.location.search).get('mobile');
    return m === '1' || m === 'true' || m === 'phone' || m === 'tablet' ? 'mobile' : 'auto';
  } catch {
    return 'auto' as const;
  }
})();
const initialLayoutMode = classifyViewportLayout({
  width: window.innerWidth,
  height: window.innerHeight,
  isCoarseTouchPrimary: initialTouchPrimary,
  queryOverride: initialQueryMobile,
});
const initialGpuProfile = getMobileGpuProfile(
  initialLayoutMode,
  Math.min(window.innerWidth, window.innerHeight) <= 540
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, initialGpuProfile.maxPixelRatio));
renderer.setSize(host.clientWidth, host.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
host.appendChild(renderer.domElement);

let showWebGlContextToast: ((msg: string) => void) | null = null;
const webglContextGuard = attachWebGlContextGuard(renderer.domElement, {
  onLost: () => {
    showWebGlContextToast?.('⚠️ Graphics paused (WebGL context lost) — restoring automatically…');
  },
  onRestored: () => {
    renderer.shadowMap.needsUpdate = true;
    renderer.setSize(host.clientWidth, host.clientHeight);
    showWebGlContextToast?.('✅ 3D graphics restored!');
  },
});

const dollhouse = new DollhouseScene({ shadowMapSize: initialGpuProfile.shadowMapSize });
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

let washingBasketFillCount = 0;
let liveBedSheetPalette: BedSheetPaletteId = 'plum';
let liveBedSheetsStripped = false;
let liveWasherState: WasherVisualState = {
  phase: 'idle',
  doorOpen: false,
  drumAngle: 0,
  hasClothes: false,
};
let washerVisualClockSec = 0;
let liveGymRackDumbbellsOn = true;
let liveGymRackKettlebellOn = true;

function applyWashingBasketFill(): void {
  for (const placed of worldRegistry.getAll()) {
    if (placed.def.defId === 'washing_basket') {
      const mesh = furnitureMeshes.get(placed.instanceId);
      if (mesh) updateWashingBasketFillMesh(mesh, washingBasketFillCount);
    }
  }
}

function applyBedSheetsVisual(): void {
  for (const placed of worldRegistry.getAll()) {
    if (placed.def.defId === 'double_bed') {
      const mesh = furnitureMeshes.get(placed.instanceId);
      if (mesh) updateMasterDoubleBedSheetsMesh(mesh, liveBedSheetPalette, liveBedSheetsStripped);
    }
  }
}

function applyWashingMachineVisual(elapsed: number, instantSnap = false): void {
  for (const placed of worldRegistry.getAll()) {
    if (placed.def.defId === 'kitchen_sink_washer_run') {
      const mesh = furnitureMeshes.get(placed.instanceId);
      if (mesh) updateWashingMachineMesh(mesh, liveWasherState, elapsed, instantSnap);
    }
  }
}

function applyGymWeightsRackVisual(): void {
  for (const placed of worldRegistry.getAll()) {
    if (placed.def.defId === 'gym_weights_rack') {
      const mesh = furnitureMeshes.get(placed.instanceId);
      if (mesh) {
        updateGymWeightsRackMesh(mesh, liveGymRackDumbbellsOn, liveGymRackKettlebellOn);
      }
    }
  }
}

function rebuildAllFurnitureMeshes(): void {
  furnitureCutaway.clear();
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
  applyWashingBasketFill();
  applyBedSheetsVisual();
  applyWashingMachineVisual(washerVisualClockSec, true);
  applyGymWeightsRackVisual();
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
      furnitureCutaway.release(id);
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

// ---------- 3. Full Household Cast: Kandy + Queen Rani, Raja, Billie & Milo (from CAST_REGISTRY) ----------
const actorRegistry = new ActorRegistry();
const spawnFromCast = (id: CastMemberId): CharacterAgent => {
  const desc = CAST_REGISTRY[id];
  const agent = new CharacterAgent({
    id: desc.id,
    displayName: desc.displayName,
    species: desc.species,
    startTile: desc.startTile,
    maxSpeed: desc.maxSpeed,
    radius: desc.radius,
    energyLevel: desc.energyLevel,
  });
  agent.statusLabel = desc.defaultStatusLabel;
  return agent;
};

const kandyAgent = spawnFromCast('kandy');
const raniAgent = spawnFromCast('rani');
const rajaAgent = spawnFromCast('raja');
const billieAgent = spawnFromCast('billie');
const miloAgent = spawnFromCast('milo');

const agentById: Record<HouseholdCharacterId, CharacterAgent> = {
  kandy: kandyAgent,
  rani: raniAgent,
  raja: rajaAgent,
  billie: billieAgent,
  milo: miloAgent,
};
const gingerAgent = spawnFromCast('ginger');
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

const rigs = new Map<HouseholdCharacterId, CharacterRig>(
  CORE_RESIDENT_IDS.map((id) => [id, new CharacterRig(id)])
);

for (const id of CORE_RESIDENT_IDS) {
  const rig = rigs.get(id)!;
  dollhouse.scene.add(rig.root);
  actorRegistry.register({
    descriptor: CAST_REGISTRY[id],
    agent: agentById[id],
    rig,
  });
}

// Lazy-load visiting Ginger Intruder's 3D GLB on first raid / Billie scene instead of at cold boot!
const gingerRig = new CharacterRig('ginger', { deferGlbLoad: true });
gingerRig.root.visible = false;
dollhouse.scene.add(gingerRig.root);
actorRegistry.register({
  descriptor: CAST_REGISTRY.ginger,
  agent: gingerAgent,
  rig: gingerRig,
});

// ---------- 4. Context-Aware Conversation Engine + Pet & Household Activity Directors ----------
const bioRegistry = new BioRegistry();
const convGen = new ConversationGenerator(bioRegistry);
const speechOverlay = new SpeechOverlay(speechLayer);
const soundEngine = new SoundEngine();
const leaseManager = new AgentLeaseManager();
const petDirector = new PetBehaviorDirector(leaseManager);
const activityDirector = new HouseholdActivityDirector(leaseManager);
const setSceneDirector = new SetSceneDirector(leaseManager);
const replayRecorder = new ReplayRecorder();
const sleepBubbleController = new SleepBubbleController();
let replaySession: ReplaySessionController | null = null;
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
  miloCoweringUnderBlanket: false,
  miloCowerComforted: false,
  miloCowerElapsed: 0,
  featherWandFloorVisible: true,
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
  tugRopeActive: false,
  policeLightActive: false,
  bmwRoofProgress: 0,
  parkedBookGenre: null,
  kitchenMealVfx: { counterItems: [], hobPan: 'none', ovenState: 'none', tableItems: [], diningItems: [] },
  dirtySinkVfx: { items: [], washing: false },
  tvScreenMode: 'sports',
  tvTwoPlayer: false,
  arcadeScreenMode: 'attract',
  pcScreenMode: 'screensaver',
  hamperFillCount: 0,
  bedSheetPalette: 'plum',
  bedSheetsStripped: false,
  washerPhase: 'idle',
  washerDoorOpen: false,
  washerHasClothes: false,
  washerDrumAngle: 0,
  showerVfxActive: false,
  gymRackDumbbellsOn: true,
  gymRackKettlebellOn: true,
};
for (const sceneDef of HAMMER_SCENES) {
  setSceneDirector.registerScene(sceneDef);
}
activityDirector.syncHomePositions(worldRegistry);

// Keep lightweight passive gesture & visibility listeners so Web Audio unlocks on first gesture
// AND automatically recovers after iOS Safari 'interrupted' states (backgrounding / phone calls).
const ensureAudioUnlocked = () => {
  if (soundEngine.isUnlocked) return;
  soundEngine.unlock();
};
window.addEventListener('pointerdown', ensureAudioUnlocked, { passive: true });
window.addEventListener('touchend', ensureAudioUnlocked, { passive: true });
window.addEventListener('keydown', ensureAudioUnlocked, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    ensureAudioUnlocked();
  }
});

const kandyRigRef = rigs.get('kandy');
if (kandyRigRef) {
  kandyRigRef.onSmokeExhale = () => {
    if (!replaySession?.isReplayMode) {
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
  setShowerVFX: (active, tubCenter, rot) => {
    liveVfxState.showerVfxActive = active;
    liveVfxState.showerVfxPos = tubCenter ? { ...tubCenter } : undefined;
    liveVfxState.showerVfxRot = rot;
    dollhouse.setShowerVFX(active, tubCenter, rot);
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
  setTugRopeVFX: (active, posA, posB) => {
    liveVfxState.tugRopeActive = active;
    liveVfxState.tugRopePosA = active && posA ? { ...posA } : undefined;
    liveVfxState.tugRopePosB = active && posB ? { ...posB } : undefined;
    dollhouse.setTugRopeVFX(active, posA, posB);
  },
  setParkedBookVFX: (genre, tableCenter, rot) => {
    liveVfxState.parkedBookGenre = genre;
    liveVfxState.parkedBookPos = genre && tableCenter ? { ...tableCenter } : undefined;
    liveVfxState.parkedBookRot = genre ? rot : undefined;
    dollhouse.setParkedBookVFX(genre, tableCenter, rot);
  },
  setKitchenMealVFX: (state) => {
    liveVfxState.kitchenMealVfx = {
      ...state,
      counterItems: [...state.counterItems],
      ovenState: state.ovenState ?? 'none',
      tableItems: [...state.tableItems],
      diningItems: [...(state.diningItems ?? [])],
      counterPos: state.counterPos ? { ...state.counterPos } : undefined,
      hobPos: state.hobPos ? { ...state.hobPos } : undefined,
      tablePos: state.tablePos ? { ...state.tablePos } : undefined,
      diningPos: state.diningPos ? { ...state.diningPos } : undefined,
      diningRot: state.diningRot,
    };
    dollhouse.setKitchenMealVFX(state);
  },
  setDirtySinkVFX: (state) => {
    liveVfxState.dirtySinkVfx = {
      ...state,
      items: [...state.items],
      sinkPos: state.sinkPos ? { ...state.sinkPos } : undefined,
    };
    dollhouse.setDirtySinkVFX(state);
  },
  triggerOutfitChangePuff: (pos, floor) => {
    dollhouse.triggerOutfitChangePuff(pos, floor);
  },
  setWashingBasketFill: (count) => {
    washingBasketFillCount = count;
    liveVfxState.hamperFillCount = count;
    applyWashingBasketFill();
  },
  setBedSheetsVisual: (palette, stripped) => {
    liveBedSheetPalette = palette;
    liveBedSheetsStripped = stripped;
    liveVfxState.bedSheetPalette = palette;
    liveVfxState.bedSheetsStripped = stripped;
    applyBedSheetsVisual();
  },
  setWashingMachineVisual: (state) => {
    liveWasherState = { ...state };
    liveVfxState.washerPhase = state.phase;
    liveVfxState.washerDoorOpen = state.doorOpen;
    liveVfxState.washerHasClothes = state.hasClothes;
    liveVfxState.washerDrumAngle = state.drumAngle;
    applyWashingMachineVisual(washerVisualClockSec);
  },
  setGymRackPropsVisible: (dumbbellsOnRack, kettlebellOnRack) => {
    liveGymRackDumbbellsOn = dumbbellsOnRack;
    liveGymRackKettlebellOn = kettlebellOnRack;
    liveVfxState.gymRackDumbbellsOn = dumbbellsOnRack;
    liveVfxState.gymRackKettlebellOn = kettlebellOnRack;
    applyGymWeightsRackVisual();
  },
  setLacyParcelStackVFX: (count, pos) => {
    liveVfxState.lacyParcelCount = count;
    liveVfxState.lacyParcelDropPos = pos ? { ...pos } : undefined;
    dollhouse.setLacyParcelStackVFX(count, pos);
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
      navGrid,
      propManager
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
let seasonMode: SeasonMode = 'auto';
let autonomyEnabled = true;
let navDebugVisible = false;
let selectedAgentId: HouseholdCharacterId = 'kandy';
let ambientChatCooldown = 5.5;

function getResolvedSeason(): SeasonKind {
  return resolveSeason(seasonMode);
}

function getUkHourForAuto(): number | undefined {
  if (timeMode !== 'auto') return undefined;
  try {
    const raw = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) return parsed % 24;
  } catch {
    // Fallback to local clock if Intl timeZone is unavailable
  }
  return new Date().getHours();
}

function getUkTimeOfDay(): TimeOfDay {
  if (timeMode !== 'auto') return timeMode;
  const hr = getUkHourForAuto() ?? new Date().getHours();
  if (hr < 12) return 'morning';
  if (hr < 17) return 'afternoon';
  if (hr < 21) return 'evening';
  return 'night';
}

function updateSkyMood(): void {
  const tod = getUkTimeOfDay();
  dollhouse.setGardenEnvironment(getResolvedSeason(), weather, tod);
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
function triggerHouseholdChat(forcedCast?: string[], fromUserButton = false): boolean {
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

  const indoorFree = actorRegistry
    .getActiveAgents()
    .filter((a) => a.id !== 'ginger' && isChatEligible(a));

  let speakers: string[] | null = null;
  if (forcedCast && forcedCast.length >= 2) {
    const forcedAgents = forcedCast
      .map((id) => actorRegistry.getAgent(id))
      .filter((a): a is CharacterAgent => Boolean(a));
    const sameRoom =
      forcedAgents.length === forcedCast.length &&
      forcedAgents.every(isChatEligible) &&
      forcedAgents.every((a) => a.currentRoom === forcedAgents[0].currentRoom);
    if (sameRoom) {
      speakers = forcedCast;
    }
  }

  if (!speakers) {
    const candidateGroups = discoverChatCandidates(indoorFree, 4.8);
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

  const speakerAgents = speakers
    .map((id) => actorRegistry.getAgent(id))
    .filter((a): a is CharacterAgent => Boolean(a));
  if (speakerAgents.length < 2) return false;

  const lead = speakerAgents[0];
  const partner = speakerAgents[1];
  const simRoom = lead.currentRoom;
  const room = ROOM_TO_DIALOGUE_ROOM[simRoom] ?? 'living_room';

  // Pause & face each other briefly so conversations feel genuinely interactive!
  lead.pauseForConversation(4.0, partner.position);
  partner.pauseForConversation(4.0, lead.position);
  for (let i = 2; i < speakerAgents.length; i++) {
    speakerAgents[i].pauseForConversation(4.0, lead.position);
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

  const conv = convGen.generate(speakers, {
    room,
    weather,
    timeOfDay: getUkTimeOfDay(),
    activity: classifyChatActivity(speakerAgents, room),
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
  if (actionTrigger && getSimConfig().interruptions.chatTriggersActions) {
    pendingChatActionTimer = window.setTimeout(() => {
      pendingChatActionTimer = null;
      if (replaySession?.isReplayMode || buildTool.active || setSceneDirector.isSceneActive) return;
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
let worldInteraction: WorldInteractionController | null = null;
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
    mobileViewport?.setWallModeLabel(mode);
  },
  onToggleBuildMode: () => toggleBuildMode(),
  onRotateHeld: () => buildTool.rotate90(),
  onDeleteHeld: () => buildTool.deleteHeld(),
  onCancelHeld: () => buildTool.cancelHold(),
  onResetLayout: () => {
    if (replaySession?.isReplayMode) {
      hud.showToast('⏪ Return to Live before resetting house layout.');
      return;
    }
    buildTool.cancelHold();
    clearSavedLayout();
    manualActionQueue.clear();
    setSceneDirector.cancelActiveScene(activityAgents, setSceneCallbacks);
    petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
    activityDirector.cancelAll(activityAgents, worldRegistry, activityCallbacks, navGrid);
    activityDirector.clearDirtySink(activityCallbacks);
    activityDirector.clearDirtyHamper(activityCallbacks);
    activityDirector.resetWasherAndBedVisuals(activityCallbacks);
    activityDirector.clearLacyParcelStack(activityCallbacks, true);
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
    const verb = mobileViewport?.isTouchLayout ? 'Tap' : 'Click';
    hud.showToast(`Selected ${agent.displayName} — ${verb} any floor tile or furniture!`);
  },
  onCharacterPillContextMenu: (agentId, screenX, screenY) => {
    worldInteraction?.openCharacterPillMenu(agentId, screenX, screenY);
  },
  onToggleAutonomy: () => {
    autonomyEnabled = !autonomyEnabled;
    if (!autonomyEnabled) {
      petDirector.cancelPlayChase(rajaAgent, miloAgent);
    }
    hud.setAutonomyUI(autonomyEnabled);
  },
  onSparkChat: () => {
    if (replaySession?.isReplayMode) {
      hud.showToast('⏪ Return to Live to spark a new household chat!');
      return;
    }
    triggerHouseholdChat(undefined, true);
    ambientChatCooldown = 16;
  },
  onCycleWeather: () => {
    if (replaySession?.isReplayMode) {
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
    if (replaySession?.isReplayMode) {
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
  onCycleSeason: () => {
    if (replaySession?.isReplayMode) {
      hud.showToast('⏪ Return to Live to change the garden season!');
      return;
    }
    const order: SeasonMode[] = ['auto', 'spring', 'summer', 'autumn', 'winter'];
    seasonMode = order[(order.indexOf(seasonMode) + 1) % order.length];
    const resolved = getResolvedSeason();
    hud.setSeasonUI(seasonMode, resolved);
    updateSkyMood();
    const meta = SEASON_META[resolved];
    hud.showToast(
      seasonMode === 'auto'
        ? `${meta.emoji} Auto UK Season (${meta.label}) — ${meta.plumDescription}`
        : `${meta.emoji} ${meta.label} — ${meta.plumDescription}`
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
showWebGlContextToast = (msg) => hud.showToast(msg);

function refreshCatalogPlacedCounts(): void {
  const counts: Record<string, number> = {};
  for (const placed of worldRegistry.getAll()) {
    counts[placed.def.defId] = (counts[placed.def.defId] ?? 0) + 1;
  }
  hud.refreshCatalogCounts(counts);
}
refreshCatalogPlacedCounts();
hud.setTimeUI(timeMode, getUkTimeOfDay());
hud.setSeasonUI(seasonMode, getResolvedSeason());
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
      applyWashingBasketFill();
      applyBedSheetsVisual();
      applyWashingMachineVisual(washerVisualClockSec);
      applyGymWeightsRackVisual();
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
      furnitureCutaway.release(instanceId);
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
  if (next && replaySession?.isReplayMode) {
    replaySession?.exitReplayMode();
  }
  if (next) {
    clearPendingChatAction();
    // Cleanly cancel active scenes & household routines before entering Build Mode so carried
    // items (Milo's blanket/teddy/ball) are restored to the world before furniture is edited!
    manualActionQueue.clear();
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
  replaySession?.setBarVisible(!next);
  hud.hideObjectMenu();
  adminModal?.refreshBuildModeState();
  if (next) {
    refreshCatalogPlacedCounts();
    hud.showToast('Build/Move Mode: Click furniture to move/remove, or add new items from the Catalog!');
  }
}

let simStudio: SimStudioController | null = null;
let simStudioPromise: Promise<SimStudioController> | null = null;
let adminModal: AdminModalController | null = null;
let adminModalPromise: Promise<AdminModalController> | null = null;
let rigInspector: RigInspectorController | null = null;
let rigInspectorPromise: Promise<RigInspectorController> | null = null;
let manualPcMonitorMode: MonitorScreenMode | null = null;
let manualPcMonitorOverrideTimer = 0;
const screenController = new AnimatedScreenController();
screenController.attachWallTvScreen(dollhouse.getWallTvScreenMesh());

function getLivePcMonitorHandle(): DeskMonitorScreenHandle | null {
  const pcObj = worldRegistry.getAll().find((o) => o.def.defId === 'pc_pedestal_desk');
  if (!pcObj) return null;
  const mesh = furnitureMeshes.get(pcObj.instanceId);
  const handle = mesh?.userData?.monitorScreen as DeskMonitorScreenHandle | undefined;
  return handle ?? null;
}

function getLiveArcadeScreenMesh(): THREE.Mesh | null {
  const arcadeObj = worldRegistry.getAll().find((o) => o.def.defId === 'arcade_machine');
  if (!arcadeObj) return null;
  const mesh = furnitureMeshes.get(arcadeObj.instanceId);
  const screen = mesh?.userData?.arcadeScreenMesh as THREE.Mesh | undefined;
  return screen ?? null;
}

function syncAnimatedScreenAttachments(): void {
  screenController.attachWallTvScreen(dollhouse.getWallTvScreenMesh());
  screenController.attachArcadeScreen(getLiveArcadeScreenMesh());
  screenController.attachPcMonitor(getLivePcMonitorHandle());
}
syncAnimatedScreenAttachments();

function setPcMonitorModeFromUser(mode: MonitorScreenMode): void {
  manualPcMonitorMode = mode;
  manualPcMonitorOverrideTimer = 45;
  const handle = getLivePcMonitorHandle();
  if (handle) {
    screenController.attachPcMonitor(handle);
    screenController.setPcMode(mode);
  }
}

function ensureRigInspectorLoaded(): Promise<RigInspectorController> {
  if (rigInspector) return Promise.resolve(rigInspector);
  if (!rigInspectorPromise) {
    rigInspectorPromise = import('./ui/RigInspectorController')
      .then(({ RigInspectorController }) => {
        rigInspector = new RigInspectorController({
          onOpenChanged: () => adminModal?.refreshBuildModeState(),
          onToast: (msg) => hud.showToast(msg),
        });
        return rigInspector;
      })
      .catch((err) => {
        rigInspectorPromise = null;
        throw err;
      });
  }
  return rigInspectorPromise;
}

function ensureSimStudioLoaded(): Promise<SimStudioController> {
  if (simStudio) return Promise.resolve(simStudio);
  if (!simStudioPromise) {
    simStudioPromise = Promise.all([
      import('./app/TestHarnessRunner'),
      import('./ui/SimStudioController'),
    ])
      .then(([{ TestHarnessRunner }, { SimStudioController }]) => {
        const harness = new TestHarnessRunner(testHarnessDeps);
        simStudio = new SimStudioController({
          harness,
          deps: testHarnessDeps,
          onVisibilityChanged: () => adminModal?.refreshBuildModeState(),
        });
        return simStudio;
      })
      .catch((err) => {
        simStudioPromise = null;
        throw err;
      });
  }
  return simStudioPromise;
}

function ensureAdminModalLoaded(): Promise<AdminModalController> {
  if (adminModal) return Promise.resolve(adminModal);
  if (!adminModalPromise) {
    adminModalPromise = import('./ui/AdminModalController')
      .then(({ AdminModalController }) => {
        adminModal = new AdminModalController({
          onLaunchBuildMode: () => toggleBuildMode(),
          onOpenSimStudio: (tab: SimStudioTab) => {
            void ensureSimStudioLoaded()
              .then((studio) => studio.open(tab))
              .catch(() => hud.showToast('❌ Could not load SIM Studio right now.'));
          },
          onOpenRigInspector: () => {
            void ensureRigInspectorLoaded()
              .then((inspector) => inspector.open(selectedAgentId))
              .catch(() => hud.showToast('❌ Could not load Rig & Action Inspector right now.'));
          },
          onToast: (msg) => hud.showToast(msg),
          isBuildModeActive: () => buildTool.active,
          isSimStudioOpen: () => Boolean(simStudio?.isActiveOrMinimized),
          isRigInspectorOpen: () => Boolean(rigInspector?.isOpen),
          skipAdminButtonBind: true,
        });
        return adminModal;
      })
      .catch((err) => {
        adminModalPromise = null;
        throw err;
      });
  }
  return adminModalPromise;
}

function openAdminModal(afterUnlock?: () => void): void {
  void ensureAdminModalLoaded()
    .then((modal) => modal.open(afterUnlock))
    .catch(() => hud.showToast('❌ Could not load Admin menu right now.'));
}

// Keep top-bar Admin button responsive & accurately badged before lazy-loading AdminModalController
const topAdminBtn = document.getElementById('btn-admin') as HTMLButtonElement | null;
if (topAdminBtn) {
  if (isAdminSessionUnlocked()) {
    topAdminBtn.classList.add('unlocked');
    topAdminBtn.textContent = '🔓 Admin';
  }
  topAdminBtn.addEventListener('click', () => openAdminModal());
}

function requestBuildModeToggle(): void {
  if (buildTool.active || (adminModal?.isUnlocked ?? isAdminSessionUnlocked())) {
    toggleBuildMode();
    return;
  }
  openAdminModal(() => toggleBuildMode());
}

// Instant NavGrid, agent re-routing, and persistent localStorage save whenever furniture changes!
let isSyncingExternalLayout = false;
worldRegistry.onChange(() => {
  if (isTransientScriptMutation) {
    return;
  }
  if (replaySession?.isReplayMode) {
    replaySession?.exitReplayMode();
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

// ---------- 6. Instant Replay Session & World Pointer/Keyboard Controllers ----------
const manualActionQueue = new ManualActionQueue();

replaySession = new ReplaySessionController({
  host,
  renderer,
  dollhouse,
  cameraRig,
  furnitureCutaway,
  worldRegistry,
  furnitureMeshes,
  buildTool,
  propManager,
  speechOverlay,
  soundEngine,
  hud,
  replayRecorder,
  petDirector,
  activityDirector,
  setSceneDirector,
  setSceneCallbacks,
  rigs,
  gingerRig,
  agentsById: agentById,
  gingerAgent,
  actorRegistry,
  screenController,
  liveVfxState,
});

worldInteraction = new WorldInteractionController({
  host,
  renderer,
  dollhouse,
  cameraRig,
  furnitureCutaway,
  navGrid,
  worldRegistry,
  furnitureMeshes,
  propManager,
  buildTool,
  hud,
  rigs,
  agents,
  agentById,
  activityAgents,
  petDirector,
  activityDirector,
  activityCallbacks,
  setSceneDirector,
  setSceneCallbacks,
  replaySession,
  manualActionQueue,
  getSelectedAgentId: () => selectedAgentId,
  toggleBuildMode: requestBuildModeToggle,
  isAdminOverlayOpen: () => Boolean(adminModal?.isOpen),
  closeAdminOverlay: () => adminModal?.close(),
  isSimStudioOpen: () => Boolean(simStudio?.isOpen),
  closeSimStudio: () => simStudio?.close(),
  isRigInspectorOpen: () => Boolean(rigInspector?.isOpen),
  closeRigInspector: () => rigInspector?.close(),
  setPcMonitorMode: setPcMonitorModeFromUser,
  onCanvasPointerDown: () => {
    mobileViewport?.dismissFloatingDrawers();
  },
  getWeather: () => weather,
  getTimeOfDay: () => getUkTimeOfDay(),
  onSparkChat: () => {
    if (replaySession?.isReplayMode) {
      hud.showToast('⏪ Return to Live to spark a new household chat!');
      return;
    }
    triggerHouseholdChat(undefined, true);
    ambientChatCooldown = 16;
  },
});

const mobileViewport: MobileViewportController = new MobileViewportController({
  onSparkChat: () => {
    if (replaySession?.isReplayMode) {
      hud.showToast('⏪ Return to Live to spark a new household chat!');
      return;
    }
    triggerHouseholdChat(undefined, true);
    ambientChatCooldown = 16;
  },
  onCycleWallMode: () => {
    const order: WallCutawayMode[] = ['auto', 'down', 'up'];
    const current = dollhouse.getWallMode();
    const next = order[(order.indexOf(current) + 1) % order.length];
    dollhouse.setWallMode(next);
    hud.setWallModeActive(next);
    hud.showToast(
      next === 'auto'
        ? '🧱 Walls: Auto cutaway'
        : next === 'down'
          ? '🧱 Walls: Cut down for full room view'
          : '🧱 Walls: Full height up'
    );
    return next;
  },
  onOpenAdmin: () => {
    openAdminModal();
  },
  onViewportChanged: (_layout, gpu) => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, gpu.maxPixelRatio));
    if (host.clientWidth > 0 && host.clientHeight > 0) {
      cameraRig.resize(host.clientWidth, host.clientHeight);
      renderer.setSize(host.clientWidth, host.clientHeight);
    }
    hud.hideObjectMenu();
  },
  onToast: (msg) => hud.showToast(msg),
});
mobileViewport.setWallModeLabel(dollhouse.getWallMode());

// ---------- 7. Kickoff Welcome Walk & Fixed-Delta Animation Loop ----------
// Send Kandy & the pets moving right away so the whole 5-star household feels alive!
setTimeout(() => {
  if (buildTool.active || replaySession?.isReplayMode || setSceneDirector.isSceneActive) return;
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

function stepLiveSimulation(dt: number, syncVisuals: boolean, snapLive = false): void {
  const currentTime = getUkTimeOfDay();
  const simCfg = getSimConfig();
  const directorsPaused = buildTool.active;
  if (!directorsPaused) {
    // 0. Drain any queued manual user commands FIRST so player requests always beat autonomous wandering!
    manualActionQueue.update(dt);

    setSceneDirector.update(
      dt,
      navGrid,
      worldRegistry,
      activityAgents,
      agents,
      autonomyEnabled && !manualActionQueue.hasPendingChannel('scene'),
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
      (id) => soundEngine.play(id),
      (id) => manualActionQueue.hasPendingFor(id as HouseholdCharacterId)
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
      silenceOtherDirectors,
      (id) => manualActionQueue.hasPendingFor(id as HouseholdCharacterId),
      getUkHourForAuto()
    );
  }

  propManager.update(dt, worldRegistry);
  if (syncVisuals) {
    washerVisualClockSec += dt;
    applyWashingMachineVisual(washerVisualClockSec, snapLive);
  }

  const activePeers = activityDirector.isGingerVisible ? [...agents, gingerAgent] : agents;
  const activeSpeakerId = syncVisuals ? speechOverlay.getPrimaryActiveSpeakerId() : null;
  const lookCandidates: PeerLookCandidate[] = syncVisuals
    ? activePeers.map((peer) => ({
        id: peer.id,
        floor: peer.floor,
        room: peer.currentRoom,
        position: peer.position,
        isOutdoors: peer.isOutdoors,
        isTalking: peer.state === 'talking' || peer.id === activeSpeakerId,
        speed: peer.speed,
      }))
    : [];
  for (const agent of agents) {
    agent.update(
      dt,
      navGrid,
      worldRegistry,
      activePeers,
      autonomyEnabled &&
        !directorsPaused &&
        !setSceneDirector.isParticipant(agent.id) &&
        !manualActionQueue.hasPendingFor(agent.id as HouseholdCharacterId),
      currentTime
    );
    if (syncVisuals) {
      const rig = rigs.get(agent.id as HouseholdCharacterId)!;
      const isEnergeticZoomies =
        ((agent.id === 'raja' || agent.id === 'milo') &&
          (petDirector.isPlayChaseActive || agent.speedMultiplier > 1.2)) ||
        (agent.id === 'billie' && agent.isSecurityMode) ||
        agent.speedMultiplier > 1.3;
      const isMiloUnderBlanket =
        agent.id === 'milo' &&
        ((agent.state === 'napping' && agent.getActiveSlot()?.defId === 'milo_blanket') ||
          agent.miloAction === 'blanket_cower');
      const seatedAtPcDesk = isHumanSeatedAtNearbyPcDesk(agent, worldRegistry);
      rig.setCarriedItem(agent.carriedItem);
      rig.setSmoking(agent.isSmoking);
      rig.setKandyTrousersDown(agent.kandyTrousersDown);
      if (agent.species === 'human') {
        rig.setOutfit(agent.outfit);
        rig.setPrivacyBlur(agent.privacyBlur);
      }
      rig.setKandyAction(
        agent.kandyAction !== 'none'
          ? agent.kandyAction
          : seatedAtPcDesk
            ? 'pc_typing'
            : 'none'
      );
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
      rig.setLookAtYaw(
        agent.isOutdoors
          ? 0
          : computeRoomLookAtYaw(
              agent.id,
              agent.floor,
              agent.currentRoom,
              agent.position,
              agent.yaw,
              lookCandidates,
              activeSpeakerId
            )
      );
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

      // Hide upstairs characters cleanly when viewing Downstairs-only, AND hide Milo's full rig
      // while he is tucked inside his V2.57 organic creased cower blanket (`MiloCowerBlanketGroup`)!
      const floorMode = dollhouse.getFloorMode();
      const hidingUnderCowerBlanket =
        agent.id === 'milo' && agent.miloAction === 'blanket_cower';
      rig.root.visible =
        !hidingUnderCowerBlanket &&
        !agent.offStreetHidden &&
        (floorMode !== 'downstairs' || agent.floor === 0 || agent.position.y < 1.8);
    }
  }

  // Update & sync the visiting Ginger Intruder Cat (during either Kitchen raid OR Commander Billie's Set Scene!)
  const gingerVisible = activityDirector.isGingerVisible || setSceneDirector.isGingerSceneVisible;
  if (gingerVisible) {
    if (syncVisuals) gingerRig.ensureBaseGlbLoaded();
    if (!setSceneDirector.isGingerSceneVisible) {
      gingerAgent.update(dt, navGrid, worldRegistry, activePeers, false, currentTime);
    }
    if (syncVisuals) {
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
    }
  } else if (syncVisuals) {
    gingerRig.root.visible = false;
  }

  // Subtle cozy cat purr when any cat is napping peacefully on a visible floor!
  ambientPurrTimer -= dt;
  if (ambientPurrTimer <= 0) {
    ambientPurrTimer = 8.5 + Math.random() * 5.0;
    const floorMode = dollhouse.getFloorMode();
    const sleepingCat = [raniAgent, rajaAgent, billieAgent].find(
      (c) => c.state === 'napping' && (floorMode !== 'downstairs' || c.floor === 0)
    );
    if (sleepingCat && syncVisuals) {
      soundEngine.play('purr');
    }
  }

  // Update floating sleeping/snoring emojis & upstairs nighttime personality dream bubbles!
  if (simCfg.global.sleepBubblesEnabled) {
    sleepBubbleController.update(
      dt,
      currentTime,
      silenceOtherDirectors,
      dollhouse.getFloorMode(),
      actorRegistry.getActiveAgents().filter((a) => a.id !== 'ginger'),
      speechOverlay
    );
  }

  // 2. Periodic bio-driven household banter (strictly silenced during full-cast Set Scenes!)
  if (autonomyEnabled && !silenceOtherDirectors && isRoutineAutoEnabled('ambientChat')) {
    ambientChatCooldown -= dt;
    if (ambientChatCooldown <= 0) {
      triggerHouseholdChat();
      ambientChatCooldown = sampleRoutineCooldown('ambientChat', 0.45);
    }
  }
}

const testHarnessDeps: TestHarnessDeps = {
  navGrid,
  worldRegistry,
  propManager,
  agents,
  agentById,
  activityAgents,
  activityDirector,
  petDirector,
  setSceneDirector,
  manualActionQueue,
  activityCallbacks,
  triggerSetScene: (sceneId) =>
    setSceneDirector.triggerScene(
      sceneId,
      navGrid,
      worldRegistry,
      activityAgents,
      agents,
      setSceneCallbacks
    ),
  cancelSetScene: () => {
    if (setSceneDirector.isSceneActive) {
      setSceneDirector.cancelActiveScene(activityAgents, setSceneCallbacks);
    }
  },
  triggerChat: () => triggerHouseholdChat(undefined, true),
  clearPendingChatAction,
  getWeather: () => weather,
  setWeather: (w) => {
    weather = w;
    hud.setWeatherUI(weather);
    updateSkyMood();
  },
  getTimeMode: () => timeMode,
  getResolvedTime: () => getUkTimeOfDay(),
  setTimeMode: (m) => {
    timeMode = m;
    hud.setTimeUI(timeMode, getUkTimeOfDay());
    updateSkyMood();
  },
  getSeasonMode: () => seasonMode,
  getResolvedSeason: () => getResolvedSeason(),
  setSeasonMode: (m) => {
    seasonMode = m;
    hud.setSeasonUI(seasonMode, getResolvedSeason());
    updateSkyMood();
  },
  getFloorMode: () => dollhouse.getFloorMode(),
  setFloorMode: (mode) => {
    dollhouse.setFloorMode(mode);
    cameraRig.setFloorFocus(mode);
    hud.setFloorModeActive(mode);
  },
  getAutonomy: () => autonomyEnabled,
  setAutonomy: (enabled) => {
    autonomyEnabled = enabled;
    hud.setAutonomyUI(autonomyEnabled);
  },
  getAmbientChatCooldown: () => ambientChatCooldown,
  setAmbientChatCooldown: (sec) => {
    ambientChatCooldown = sec;
  },
  focusCharacter: (id) => {
    selectedAgentId = id;
    const a = agentById[id];
    cameraRig.focusPoint(a.position.x, a.position.y, a.position.z);
  },
  stepSimulationSeconds: (totalSec) => {
    if (replaySession?.isReplayMode || buildTool.active) return;
    const steps = Math.max(1, Math.round(totalSec / 0.05));
    for (let i = 0; i < steps; i++) {
      stepLiveSimulation(0.05, i === steps - 1, i === steps - 1);
    }
  },
  showToast: (msg) => hud.showToast(msg),
  showBubble: (speakerId, label, color, text, dur) => {
    speechOverlay.showSingleBubble(speakerId, label, color, text, dur ?? 2.8);
  },
};

function animate(): void {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.05);

  // Pause simulation & GPU rendering cleanly while Portrait-blocked, WebGL context lost, or Admin Rig Inspector is open!
  if (mobileViewport.isPortraitBlocked || webglContextGuard.isContextLost() || rigInspector?.isOpen) {
    return;
  }

  mobileViewport.setReplayActiveBadge(Boolean(replaySession?.isReplayMode));

  // ---- REPLAY MODE: Pause live simulation safely & render scrubbed 60s DVR frame with 100% free camera! ----
  if (replaySession?.renderReplayTick(rawDt)) {
    return;
  }

  const simCfg = getSimConfig();
  const snapLive = replaySession?.consumePendingLiveSnap() ?? false;
  const simDtTotal = simCfg.global.paused ? 0 : rawDt * simCfg.global.timeScale;

  if (simDtTotal > 0) {
    // Sub-step in <= 0.05s slices so 2x–4x fast-forward never tunnels walls or skips waypoints!
    const subSteps = Math.max(1, Math.ceil(simDtTotal / 0.05));
    const subDt = simDtTotal / subSteps;
    for (let i = 0; i < subSteps; i++) {
      stepLiveSimulation(subDt, i === subSteps - 1, snapLive && i === 0);
    }
  } else if (snapLive) {
    // Exiting Replay while SIM Studio Paused: snap all live rig transforms, actions & visibility immediately!
    stepLiveSimulation(0, true, true);
  } else {
    // Even when soft-paused via SIM Studio, keep floor-mode & under-blanket visibility synced!
    const floorMode = dollhouse.getFloorMode();
    for (const agent of agents) {
      const rig = rigs.get(agent.id as HouseholdCharacterId);
      if (rig) {
        const hidingUnderCowerBlanket =
          agent.id === 'milo' && agent.miloAction === 'blanket_cower';
        rig.root.visible =
          !hidingUnderCowerBlanket &&
          !agent.offStreetHidden &&
          (floorMode !== 'downstairs' || agent.floor === 0 || agent.position.y < 1.8);
      }
    }
  }

  const dt = rawDt;

  // V2.60 Unified 6 Hz Animated Screen Controller (Wall TV + 2P Arcade CRT + PC Monitor — 0 extra PointLights!)
  const screenDt = simCfg.global.paused ? 0 : dt;
  screenController.attachArcadeScreen(getLiveArcadeScreenMesh());
  screenController.attachPcMonitor(getLivePcMonitorHandle());
  if (manualPcMonitorOverrideTimer > 0 && screenDt > 0) {
    manualPcMonitorOverrideTimer = Math.max(0, manualPcMonitorOverrideTimer - screenDt);
    if (manualPcMonitorOverrideTimer <= 0) manualPcMonitorMode = null;
  }
  let desiredPcMode: MonitorScreenMode = manualPcMonitorMode ?? 'screensaver';
  if (!manualPcMonitorMode) {
    const liveCast = actorRegistry.getActiveAgents();
    const humanAtPc = liveCast.some(
      (a) =>
        isHumanSeatedAtNearbyPcDesk(a, worldRegistry) ||
        (a.species === 'human' && a.getActiveSlot()?.defId === 'pc_pedestal_desk')
    );
    const catAtPc = liveCast.some(
      (a) => a.species === 'cat' && a.getActiveSlot()?.defId === 'pc_pedestal_desk'
    );
    desiredPcMode = humanAtPc ? 'code_scroll' : catAtPc ? 'pong_live' : 'screensaver';
  }
  const desiredTvMode = activityDirector.tvPowerMode;
  const desiredTv2P = activityDirector.isTvTwoPlayerActive;
  const desiredArcadeMode = activityDirector.liveArcadeScreenMode;
  liveVfxState.tvScreenMode = desiredTvMode;
  liveVfxState.tvTwoPlayer = desiredTv2P;
  liveVfxState.arcadeScreenMode = desiredArcadeMode;
  liveVfxState.pcScreenMode = desiredPcMode;

  screenController.setTvMode(desiredTvMode, desiredTv2P);
  screenController.setArcadeMode(desiredArcadeMode);
  screenController.setPcMode(desiredPcMode);
  screenController.update(screenDt);

  // Sync pooled Police Halo strobe light for Officer Billie (always-visible light pool -> zero shader stalls!)
  const policeLightOn = billieAgent.isSecurityMode && billieAgent.costume !== 'security_commander';
  liveVfxState.policeLightActive = policeLightOn;
  liveVfxState.policeLightPos = policeLightOn ? { ...billieAgent.position } : undefined;
  dollhouse.setPoliceLightState(policeLightOn, billieAgent.position);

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

  // Toggle Milo's cozy blanket between folded flat pad, sleeping mound, and V2.57 organic creased cower tent!
  const miloCowerNow =
    activityDirector.isMiloCoweringUnderBlanket && miloAgent.miloAction === 'blanket_cower';
  const miloCowerComforted = activityDirector.isMiloCowerComforted;
  const miloCowerElapsed = activityDirector.miloCowerElapsedSec;
  const miloMoundNow =
    !miloCowerNow &&
    miloAgent.state === 'napping' &&
    miloAgent.getActiveSlot()?.defId === 'milo_blanket';
  liveVfxState.miloUnderBlanketMound = miloMoundNow;
  liveVfxState.miloCoweringUnderBlanket = miloCowerNow;
  liveVfxState.miloCowerComforted = miloCowerComforted;
  liveVfxState.miloCowerElapsed = miloCowerElapsed;
  const miloBlanketObj = worldRegistry.getAll().find((o) => o.def.defId === 'milo_blanket');
  if (miloBlanketObj) {
    const blanketMesh = furnitureMeshes.get(miloBlanketObj.instanceId);
    if (blanketMesh) {
      setMiloBlanketMode(
        blanketMesh,
        miloCowerNow ? 'cower' : miloMoundNow ? 'nap_mound' : 'flat'
      );
      if (miloCowerNow) {
        animateMiloCowerBlanket(blanketMesh, miloCowerElapsed, miloCowerComforted);
      }
    }
  }
  const featherWandFloorObj = worldRegistry.getAll().find((o) => o.def.defId === 'cat_feather_wand');
  liveVfxState.featherWandFloorVisible = Boolean(featherWandFloorObj);
  if (featherWandFloorObj) {
    liveVfxState.featherWandFloorPos = worldRegistry.getWorldCenter(featherWandFloorObj);
    liveVfxState.featherWandFloorRot = (-featherWandFloorObj.rotation * Math.PI) / 180;
  }

  // 3. Camera, Wall & Back-View Solid Furniture Cutaway, HUD & 3D Speech Bubble projection
  cameraRig.update(dt);
  dollhouse.update(simDtTotal > 0 ? Math.min(simDtTotal, 0.1) : 0, cameraRig.camera);
  furnitureCutaway.update(
    cameraRig.camera,
    dollhouse.getWallMode(),
    worldRegistry.getAll(),
    furnitureMeshes,
    buildTool.holdingId,
    dt,
    propManager.getAll()
  );
  hud.updateAgentStatuses({
    kandy: kandyAgent.statusLabel,
    rani: raniAgent.statusLabel,
    raja: rajaAgent.statusLabel,
    billie: billieAgent.statusLabel,
    milo: miloAgent.statusLabel,
  });

  speechOverlay.update(simDtTotal, cameraRig.camera, host.clientWidth, host.clientHeight, {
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
        ((miloAgent.state === 'napping' && miloAgent.getActiveSlot()?.defId === 'milo_blanket') ||
          miloAgent.miloAction === 'blanket_cower')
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
      const rig =
        actorRegistry.getRig(speakerId) ?? rigs.get(speakerId as HouseholdCharacterId);
      if (!rig || !rig.root.visible) return null;
      return rig.getHeadWorldPosition();
    },
    onSpeakerTalk: (speakerId, durationSec) => {
      if (speakerId === 'ginger') {
        gingerAgent.setTalking(durationSec);
        soundEngine.play('meow_ginger');
        return;
      }
      const target = actorRegistry.getAgent(speakerId) ?? agents.find((a) => a.id === speakerId);
      target?.setTalking(durationSec);
      if (speakerId === 'rani') soundEngine.play('meow_rani');
      else if (speakerId === 'raja') soundEngine.play('meow_raja');
      else if (speakerId === 'billie') soundEngine.play('meow_billie');
      else if (speakerId === 'milo') {
        soundEngine.play(miloAgent.isAngry ? 'bark_milo_angry' : 'bark_milo');
      }
    },
  });

  // 4. Record rolling 60-second Instant Replay buffer (paused when SIM Studio is soft-paused) & update bottom DVR bar + chat log
  if (!buildTool.active) {
    replaySession?.recordLiveFrame(dt, simCfg.global.paused);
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

