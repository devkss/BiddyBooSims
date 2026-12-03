import * as THREE from 'three';
import {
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
import type { DialogueRoom, TimeOfDay, WeatherKind } from './dialogue/types';
import { BuildModeTool } from './render/BuildModeTool';
import { CameraRig } from './render/CameraRig';
import { DollhouseScene, type FloorViewMode } from './render/DollhouseScene';
import { CharacterRig, type HouseholdCharacterId } from './render/CharacterRig';
import { createFurnitureMeshGroup } from './render/FurnitureMesh';
import { disposeObject3D } from './render/resourceManager';
import { CharacterAgent } from './sim/CharacterAgent';
import {
  LAYOUT_STORAGE_KEY,
  clearSavedLayout,
  loadLayoutPlacements,
  saveLayoutPlacements,
} from './sim/LayoutStorage';
import { NavGrid } from './sim/NavGrid';
import { getSlotOccupant } from './sim/Occupancy';
import { PetBehaviorDirector } from './sim/PetBehaviorDirector';
import { ShuffleBag } from './sim/ShuffleBag';
import { WorldRegistry, type PlacedObject } from './sim/WorldRegistry';
import { HudController } from './ui/HudController';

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

// ---------- 4. Bio-Driven Conversation Engine + Pet Behavior Director ----------
const bioRegistry = new BioRegistry();
const convGen = new ConversationGenerator(bioRegistry);
const speechOverlay = new SpeechOverlay(speechLayer);
const petDirector = new PetBehaviorDirector();

const householdPairBag = new ShuffleBag<HouseholdCharacterId[]>([
  ['kandy', 'rani'],
  ['kandy', 'raja'],
  ['kandy', 'billie'],
  ['kandy', 'milo'],
  ['rani', 'raja', 'billie'],
  ['billie', 'milo'],
  ['rani', 'milo'],
  ['raja', 'milo'],
]);

let weather: WeatherKind = 'clear';
let autonomyEnabled = true;
let navDebugVisible = false;
let selectedAgentId: HouseholdCharacterId = 'kandy';
let ambientChatCooldown = 5.5;

function getUkTimeOfDay(): TimeOfDay {
  const hr = new Date().getHours();
  if (hr < 12) return 'morning';
  if (hr < 17) return 'afternoon';
  if (hr < 21) return 'evening';
  return 'night';
}

function triggerHouseholdChat(forcedCast?: HouseholdCharacterId[]): void {
  const speakers = forcedCast ?? householdPairBag.next() ?? ['kandy', 'rani'];
  const lead = agentById[speakers[0]];
  const roomMap: Record<string, DialogueRoom> = {
    kitchen: 'kitchen',
    living_room: 'living_room',
    bedroom_1: 'bedroom',
    bedroom_2: 'bedroom',
    bathroom: 'bathroom',
    landing: 'bedroom',
  };
  const room = roomMap[lead.currentRoom] ?? 'living_room';
  const allPets = speakers.every((id) => id !== 'kandy');
  const conv = convGen.generate(speakers, {
    room,
    weather,
    timeOfDay: getUkTimeOfDay(),
    activity: allPets ? 'pet_moment' : room === 'kitchen' ? 'tea_coffee' : 'hanging_out',
  });
  speechOverlay.playConversation(conv);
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
    buildTool.cancelHold();
    clearSavedLayout();
    isSyncingExternalLayout = true;
    worldRegistry.loadPlacements(INITIAL_PLACEMENTS, true);
    isSyncingExternalLayout = false;
    rebuildAllFurnitureMeshes();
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
    triggerHouseholdChat();
    ambientChatCooldown = 16;
  },
  onCycleWeather: () => {
    const order: WeatherKind[] = ['clear', 'rain', 'snow'];
    weather = order[(order.indexOf(weather) + 1) % order.length];
    hud.setWeatherUI(weather);
    dollhouse.scene.background = new THREE.Color(
      weather === 'clear' ? 0xcdeaff : weather === 'rain' ? 0x9ab0c7 : 0xdbeafe
    );
    hud.showToast(
      weather === 'clear'
        ? 'Sunny UK weather!'
        : weather === 'rain'
          ? 'British rain — Queen Rani refuses wet paws!'
          : 'Snowy day — cosy inside!'
    );
    triggerHouseholdChat();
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
  buildTool.setActive(next);
  dollhouse.setBuildGridVisible(next);
  hud.hideObjectMenu();
  if (next) {
    refreshCatalogPlacedCounts();
    hud.showToast('Build/Move Mode: Click furniture to move/remove, or add new items from the Catalog!');
  }
}

// Instant NavGrid, agent re-routing, and persistent localStorage save whenever furniture changes!
let isSyncingExternalLayout = false;
worldRegistry.onChange(() => {
  if (!isSyncingExternalLayout) {
    saveLayoutPlacements(worldRegistry.getAll());
  }
  petDirector.cancelAll(billieAgent, miloAgent, rajaAgent);
  for (const agent of agents) {
    agent.handleWorldChanged(navGrid, worldRegistry);
  }
});

// Live cross-tab sync: if furniture is edited in another open browser tab, update smoothly here too!
window.addEventListener('storage', (e) => {
  if (e.key !== LAYOUT_STORAGE_KEY) return;
  const latest = loadLayoutPlacements() ?? INITIAL_PLACEMENTS;
  buildTool.cancelHold();
  isSyncingExternalLayout = true;
  worldRegistry.loadPlacements(latest, true);
  isSyncingExternalLayout = false;
  rebuildAllFurnitureMeshes();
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

function raycastFurniture(): PlacedObject | null {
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
  const objId = hits[0].object.userData.objectId as string | undefined;
  return objId ? worldRegistry.get(objId) ?? null : null;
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
  const activeAgent = agentById[selectedAgentId];
  petDirector.cancelPlayForUserCommand(activeAgent.id, rajaAgent, miloAgent);
  const clickedObj = raycastFurniture();
  if (clickedObj) {
    // When clicking anywhere on a vertical stack (e.g. Bambu spools), interact with the TOP spool!
    const targetObj = clickedObj.def.stackable
      ? worldRegistry.getTopOfStack(clickedObj.floor, clickedObj.x, clickedObj.z) ?? clickedObj
      : clickedObj;
    const slots = worldRegistry.resolveSlots(targetObj, activeAgent.species);
    if (slots.length === 1) {
      const occupant = getSlotOccupant(slots[0], agents, activeAgent.id, true);
      if (occupant) {
        hud.showToast(`${slots[0].label} is currently taken by ${occupant.displayName}!`);
        return;
      }
      if (activeAgent.goToSlot(navGrid, slots[0], agents)) {
        dollhouse.showMoveMarker(
          tileToWorld(
            slots[0].approachTile.x,
            slots[0].approachTile.z,
            slots[0].approachTile.floor
          )
        );
      }
      return;
    }
    if (slots.length > 1) {
      hud.showObjectMenu(
        e.clientX,
        e.clientY,
        clickedObj.def.name,
        slots,
        (slot) => {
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
        },
        (slot) => getSlotOccupant(slot, agents, activeAgent.id, true)?.displayName ?? null
      );
      return;
    }
  }

  // Click any walkable floor tile to command smooth multi-floor A* walking
  const floorHit = raycastFloor();
  if (floorHit) {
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
    } else {
      hud.hideObjectMenu();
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

// ---------- 7. Kickoff Welcome Walk & Fixed-Delta Animation Loop ----------
// Send Kandy & the pets moving right away so the whole 5-star household feels alive!
setTimeout(() => {
  kandyAgent.walkToTile(navGrid, { floor: 0, x: 20, z: 6 }, 'Strolling through Living Room', agents);
  rajaAgent.walkToTile(navGrid, { floor: 1, x: 20, z: 6 }, 'Exploring upstairs!', agents);
  miloAgent.walkToTile(navGrid, { floor: 0, x: 6, z: 5 }, 'Checking out the Kitchen!', agents);
  triggerHouseholdChat(['kandy', 'rani']);
}, 900);

const clock = new THREE.Clock();
let debugRefreshTimer = 0;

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

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // 1. Simulation update + signature pet behaviors (Billie Bowl Guardian & Raja-Milo Play!)
  petDirector.update(
    dt,
    navGrid,
    worldRegistry,
    billieAgent,
    miloAgent,
    rajaAgent,
    autonomyEnabled,
    (speakerId, label, color, text, dur) => {
      speechOverlay.showSingleBubble(speakerId, label, color, text, dur ?? 2.6);
    },
    agents
  );

  for (const agent of agents) {
    agent.update(dt, navGrid, worldRegistry, agents, autonomyEnabled);
    const rig = rigs.get(agent.id as HouseholdCharacterId)!;
    const isRajaPlayingWithMilo = agent.id === 'raja' && petDirector.isPlayChaseActive;
    rig.syncAndUpdate(
      dt,
      agent.position,
      agent.yaw,
      agent.state,
      agent.speed,
      isRajaPlayingWithMilo
    );

    // Hide upstairs characters cleanly when viewing Downstairs-only
    const floorMode = dollhouse.getFloorMode();
    rig.root.visible = floorMode !== 'downstairs' || agent.floor === 0 || agent.position.y < 1.8;
  }

  // 2. Periodic bio-driven household banter
  if (autonomyEnabled) {
    ambientChatCooldown -= dt;
    if (ambientChatCooldown <= 0) {
      triggerHouseholdChat();
      ambientChatCooldown = 18 + Math.random() * 10;
    }
  }

  // 3. Camera, Wall Cutaway, HUD & 3D Speech Bubble projection
  cameraRig.update(dt);
  dollhouse.update(dt, cameraRig.camera);
  hud.updateAgentStatuses({
    kandy: kandyAgent.statusLabel,
    rani: raniAgent.statusLabel,
    raja: rajaAgent.statusLabel,
    billie: billieAgent.statusLabel,
    milo: miloAgent.statusLabel,
  });

  speechOverlay.update(dt, cameraRig.camera, host.clientWidth, host.clientHeight, {
    getHeadWorldPos: (speakerId) => {
      const rig = rigs.get(speakerId as HouseholdCharacterId);
      if (!rig || !rig.root.visible) return null;
      return rig.getHeadWorldPosition();
    },
    onSpeakerTalk: (speakerId, durationSec) => {
      const target = agents.find((a) => a.id === speakerId);
      target?.setTalking(durationSec);
    },
  });

  // 4. Optional A* & NavGrid live overlay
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
