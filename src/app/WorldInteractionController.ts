import * as THREE from 'three';
import {
  HUMAN_OUTFITS,
  type HumanOutfitId,
} from '../config/outfits';
import {
  isInsideHouse,
  tileToWorld,
  worldToTile,
  type FloorIndex,
} from '../config/houseLayout';
import type { AffectionPetId } from '../dialogue/petAffectionAndTug';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { CameraRig } from '../render/CameraRig';
import type { CharacterRig, HouseholdCharacterId } from '../render/CharacterRig';
import type { DollhouseScene } from '../render/DollhouseScene';
import type { FurnitureCutawayController } from '../render/FurnitureCutaway';
import type { BuildModeTool } from '../render/BuildModeTool';
import type { MonitorScreenMode } from '../render/models/pcPedestalDesk';
import {
  TV_MODE_LABELS,
  type SofaGameKind,
  type TvChannelKind,
  type TvScreenMode,
} from '../render/screens/AnimatedScreenController';
import type { CharacterAgent } from '../sim/CharacterAgent';
import type {
  ActivityAgents,
  ActivityCallbacks,
  HouseholdActivityDirector,
} from '../sim/HouseholdActivityDirector';
import type { NavGrid } from '../sim/NavGrid';
import { getSlotOccupant } from '../sim/Occupancy';
import type { PetBehaviorDirector } from '../sim/PetBehaviorDirector';
import type { SetSceneCallbacks, SetSceneDirector } from '../sim/SetSceneDirector';
import type { TabletopPropManager } from '../sim/TabletopPropManager';
import type { PlacedObject, WorldRegistry } from '../sim/WorldRegistry';
import type { HudController } from '../ui/HudController';
import { buildCharacterPillActions } from './CharacterPillActions';
import type { ManualActionQueue, QueuedManualAction } from './ManualActionQueue';
import {
  ObjectMenuRegistry,
  openWallTvActionMenu,
  registerModularObjectMenus,
} from './menus/ObjectMenuRegistry';
import type { ReplaySessionController } from './ReplaySessionController';

export interface WorldInteractionDeps {
  host: HTMLElement;
  renderer: THREE.WebGLRenderer;
  dollhouse: DollhouseScene;
  cameraRig: CameraRig;
  furnitureCutaway: FurnitureCutawayController;
  navGrid: NavGrid;
  worldRegistry: WorldRegistry;
  furnitureMeshes: Map<string, THREE.Group>;
  propManager: TabletopPropManager;
  buildTool: BuildModeTool;
  hud: HudController;
  rigs: Map<HouseholdCharacterId, CharacterRig>;
  agents: CharacterAgent[];
  agentById: Record<HouseholdCharacterId, CharacterAgent>;
  activityAgents: ActivityAgents;
  petDirector: PetBehaviorDirector;
  activityDirector: HouseholdActivityDirector;
  activityCallbacks: ActivityCallbacks;
  setSceneDirector: SetSceneDirector;
  setSceneCallbacks: SetSceneCallbacks;
  replaySession: ReplaySessionController;
  manualActionQueue: ManualActionQueue;
  getSelectedAgentId: () => HouseholdCharacterId;
  toggleBuildMode: () => void;
  isAdminOverlayOpen?: () => boolean;
  closeAdminOverlay?: () => void;
  isSimStudioOpen?: () => boolean;
  closeSimStudio?: () => void;
  isRigInspectorOpen?: () => boolean;
  closeRigInspector?: () => void;
  setPcMonitorMode?: (mode: MonitorScreenMode) => void;
  onCanvasPointerDown?: () => void;
  getWeather?: () => WeatherKind;
  getTimeOfDay?: () => TimeOfDay;
  onSparkChat?: () => void;
}

export interface RankedRaycastHit<T = unknown> {
  kind:
    | 'rani_outside'
    | 'bmw'
    | 'patio_seat'
    | 'door'
    | 'pet'
    | 'furniture'
    | 'wall_tv'
    | 'lacy_parcels';
  distance: number;
  payload: T;
}

/** Returns true iff `obj` and every ancestor up to scene root has `.visible === true`. */
export function isSubtreeVisible(obj: THREE.Object3D | null): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Resolves overlapping 3D raycast hits by true camera distance so closer interior pets/furniture
 * always win over farther exterior doors or the parked BMW E93 seen through cutaway rooms,
 * and rejects exterior hits occluded behind a closer walkable floor or opaque solid wall.
 */
export function pickNearestRaycastHit(
  candidates: ReadonlyArray<RankedRaycastHit<unknown>>,
  maxExteriorDistance = Infinity
): RankedRaycastHit<unknown> | null {
  let best: RankedRaycastHit<unknown> | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (
      (c.kind === 'bmw' ||
        c.kind === 'rani_outside' ||
        c.kind === 'patio_seat' ||
        c.kind === 'wall_tv') &&
      c.distance > maxExteriorDistance
    ) {
      continue;
    }
    if (!best || c.distance < best.distance) {
      best = c;
    }
  }
  return best;
}

/**
 * Tracks active touch/mouse pointer gestures safely across window releases & blur events:
 * - Suppresses false taps after 2-finger pinch-zoom / pan
 * - Prevents off-canvas pointer release from leaving phantom IDs stuck in `activePointers`
 * - Uses 14px tap slop on touchscreens vs 6px on desktop mouse
 */
export class PointerGestureTracker {
  private readonly activePointers = new Set<number>();
  private hadMultiTouch = false;
  private downPointerId: number | null = null;
  private downPointerType = 'mouse';
  private downX = 0;
  private downY = 0;

  onPointerDown(pointerId: number, pointerType: string, clientX: number, clientY: number): void {
    this.activePointers.add(pointerId);
    if (this.activePointers.size > 1) {
      this.hadMultiTouch = true;
    } else {
      this.hadMultiTouch = false;
      this.downPointerId = pointerId;
      this.downPointerType = pointerType || 'mouse';
      this.downX = clientX;
      this.downY = clientY;
    }
  }

  onPointerCancel(pointerId: number): void {
    this.activePointers.delete(pointerId);
    if (this.activePointers.size === 0) {
      this.hadMultiTouch = false;
      this.downPointerId = null;
    }
  }

  resetAll(): void {
    this.activePointers.clear();
    this.hadMultiTouch = false;
    this.downPointerId = null;
  }

  /** Returns `true` iff this release completes a clean single-pointer tap on the canvas. */
  onPointerUp(
    pointerId: number,
    pointerType: string,
    button: number,
    clientX: number,
    clientY: number,
    releasedOnCanvas: boolean
  ): boolean {
    const tracked = this.activePointers.has(pointerId);
    this.activePointers.delete(pointerId);
    const wasMultiTouch = this.hadMultiTouch;
    const matchedDown = this.downPointerId === pointerId;
    if (this.activePointers.size === 0) {
      this.hadMultiTouch = false;
      this.downPointerId = null;
    }
    if (!tracked || !releasedOnCanvas || wasMultiTouch || !matchedDown) {
      return false;
    }
    const isTouch = (pointerType || this.downPointerType) === 'touch';
    if (!isTouch && button !== 0) return false;
    const moved = Math.hypot(clientX - this.downX, clientY - this.downY);
    const maxTapSlop = isTouch ? 14 : 6;
    return moved <= maxTapSlop;
  }
}

/**
 * Handles all 3D canvas pointer raycasting, Sims-style object context menus,
 * click-to-walk / manual command guards, keyboard shortcuts, and viewport resize events.
 */
export class WorldInteractionController {
  private readonly deps: WorldInteractionDeps;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private readonly gestureTracker = new PointerGestureTracker();
  private readonly abortController = new AbortController();
  private readonly menuRegistry = new ObjectMenuRegistry();

  constructor(deps: WorldInteractionDeps) {
    this.deps = deps;
    registerModularObjectMenus(this.menuRegistry);
    this.bindEvents();
  }

  /** Detaches all canvas and window event listeners cleanly. */
  dispose(): void {
    this.abortController.abort();
    this.gestureTracker.resetAll();
  }

  /**
   * Opens the right-click / long-press behaviour menu for a bottom character pill.
   * Respects Replay Mode & Build Mode guards and routes every selection through `ManualActionQueue`.
   */
  openCharacterPillMenu(agentId: HouseholdCharacterId, screenX: number, screenY: number): void {
    const {
      hud,
      replaySession,
      buildTool,
      navGrid,
      worldRegistry,
      propManager,
      agentById,
      agents,
      activityAgents,
      activityDirector,
      activityCallbacks,
      petDirector,
      dollhouse,
      getWeather,
      getTimeOfDay,
      onSparkChat,
    } = this.deps;

    if (replaySession.isReplayMode) {
      hud.showToast('⏪ Replay Mode active — click ● Live (or press Esc) to queue character behaviours!');
      return;
    }
    if (buildTool.active) {
      hud.showToast('🛠️ Exit Build Mode before queuing character behaviours!');
      return;
    }

    const findBestFurnitureSlot = (
      agent: CharacterAgent,
      defIds: readonly string[],
      preferredSlotIds: readonly string[]
    ) => {
      for (const defId of defIds) {
        const objs = worldRegistry.getAll().filter((o) => o.def.defId === defId);
        for (const obj of objs) {
          const slots = worldRegistry.resolveSlots(obj, agent.species);
          const ordered = [
            ...slots.filter((s) => preferredSlotIds.some((p) => s.slotId.includes(p) || s.posture === p)),
            ...slots.filter((s) => !preferredSlotIds.some((p) => s.slotId.includes(p) || s.posture === p)),
          ];
          const free = ordered.find((s) => !getSlotOccupant(s, agents, agent.id, true));
          if (free) return free;
        }
      }
      return null;
    };

    const menu = buildCharacterPillActions(agentId, {
      navGrid,
      worldRegistry,
      propManager,
      agentById,
      agents,
      activityAgents,
      activityDirector,
      activityCallbacks,
      petDirector,
      getWeather: getWeather ?? (() => 'clear'),
      getTimeOfDay: getTimeOfDay ?? (() => 'afternoon'),
      onSparkChat,
      isAgentFree: (agent) => this.isAgentFreeForManualCommand(agent),
      submitManualAction: (opts) => this.submitManualAction(opts),
      commandAgentToFurniture: (agent, defIds, preferredSlotIds, label, dedupeKey) => {
        this.submitManualAction({
          channel: agent.id as HouseholdCharacterId,
          ownerLabel: agent.displayName,
          label,
          agentIds: [agent.id as HouseholdCharacterId],
          dedupeKey,
          canRunNow: () =>
            this.isAgentFreeForManualCommand(agent) &&
            findBestFurnitureSlot(agent, defIds, preferredSlotIds) !== null,
          execute: () => {
            const slot = findBestFurnitureSlot(agent, defIds, preferredSlotIds);
            if (!slot) return false;
            if (agent.goToSlot(navGrid, slot, agents)) {
              dollhouse.showMoveMarker(
                tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
              );
              return true;
            }
            return false;
          },
          immediateToast: `${label} — ${agent.displayName} is on the way!`,
        });
      },
    });

    hud.showActionMenu(screenX, screenY, menu.title, menu.actions);
  }

  private updatePointerNDC(e: PointerEvent | MouseEvent): void {
    const rect = this.deps.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastFloor(): { point: THREE.Vector3; floor: FloorIndex; distance: number } | null {
    const { dollhouse, cameraRig, navGrid } = this.deps;
    const mode = dollhouse.getFloorMode();
    const planes =
      mode === 'downstairs'
        ? [dollhouse.floorPickPlanes[0]]
        : [dollhouse.floorPickPlanes[1], dollhouse.floorPickPlanes[0]];

    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObjects(planes, false);
    for (const hit of hits) {
      const floor = hit.object.userData.floorPickPlane as FloorIndex;
      const tile = worldToTile(hit.point.x, hit.point.z, floor);
      if (!isInsideHouse(tile.x, tile.z)) {
        continue;
      }
      if (
        floor === 1 &&
        !navGrid.getCell(1, tile.x, tile.z)?.baseWalkable &&
        mode === 'both'
      ) {
        continue;
      }
      return { point: hit.point, floor, distance: hit.distance };
    }
    return null;
  }

  private raycastOpaqueWallDistance(): number {
    const { dollhouse, cameraRig } = this.deps;
    const mode = dollhouse.getFloorMode();
    const groups =
      mode === 'downstairs'
        ? [dollhouse.walls.floorGroups[0]]
        : mode === 'upstairs'
          ? [dollhouse.walls.floorGroups[1]]
          : [dollhouse.walls.floorGroups[0], dollhouse.walls.floorGroups[1]];
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObjects(groups, true);
    for (const h of hits) {
      if (!isSubtreeVisible(h.object)) continue;
      if (h.object.userData?.exteriorDoor) continue;
      if (h.object instanceof THREE.Mesh) {
        const mats = Array.isArray(h.object.material) ? h.object.material : [h.object.material];
        const opaqueEnough = mats.some((m) => m && (!m.transparent || m.opacity >= 0.45));
        if (opaqueEnough) return h.distance;
      }
    }
    return Infinity;
  }

  private raycastFurnitureHit(): { obj: PlacedObject; hitMjolnirHammer: boolean; distance: number } | null {
    const { dollhouse, worldRegistry, furnitureMeshes, cameraRig, buildTool, furnitureCutaway } =
      this.deps;
    const mode = dollhouse.getFloorMode();
    const targets: THREE.Object3D[] = [];
    for (const placed of worldRegistry.getAll()) {
      if (placed.floor === 1 && mode === 'downstairs') continue;
      const mesh = furnitureMeshes.get(placed.instanceId);
      if (mesh && mesh.visible) targets.push(mesh);
    }
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;

    let chosenHit: THREE.Intersection | null = null;
    for (const h of hits) {
      if (!isSubtreeVisible(h.object)) continue;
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
    return { obj, hitMjolnirHammer, distance: chosenHit.distance };
  }

  private raycastFurniture(): PlacedObject | null {
    return this.raycastFurnitureHit()?.obj ?? null;
  }

  private raycastWestPatioSeat(): {
    seatId: 'patio_sofa_west' | 'patio_sofa_east' | 'patio_rattan_chair';
    distance: number;
  } | null {
    const { dollhouse, cameraRig } = this.deps;
    const targets = (dollhouse.garden?.westPatioSeatTargets ?? []).filter((t) => isSubtreeVisible(t));
    if (targets.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      if (!isSubtreeVisible(h.object)) continue;
      const seatId = h.object.userData.westPatioSeat as
        | 'patio_sofa_west'
        | 'patio_sofa_east'
        | 'patio_rattan_chair'
        | undefined;
      if (seatId) return { seatId, distance: h.distance };
    }
    return null;
  }

  private raycastExteriorDoor(): { kind: 'front' | 'back'; distance: number } | null {
    const { dollhouse, cameraRig } = this.deps;
    const targets = dollhouse.walls.exteriorDoorPickTargets.filter((t) => isSubtreeVisible(t));
    if (targets.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      if (!isSubtreeVisible(h.object)) continue;
      const kind = h.object.userData.exteriorDoor as 'front' | 'back' | undefined;
      if (kind) return { kind, distance: h.distance };
    }
    return null;
  }

  private raycastBmwConvertible(): { distance: number } | null {
    const { dollhouse, cameraRig } = this.deps;
    const carRoot = dollhouse.garden.bmwCar.root;
    if (!carRoot.visible) return null;
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObject(carRoot, true);
    for (const h of hits) {
      if (isSubtreeVisible(h.object)) return { distance: h.distance };
    }
    return null;
  }

  private raycastLacyParcelStack(): { distance: number } | null {
    const { dollhouse, cameraRig } = this.deps;
    const target = dollhouse.getLacyParcelStackTarget?.();
    if (!target || !target.visible) return null;
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObject(target, true);
    for (const h of hits) {
      if (isSubtreeVisible(h.object)) return { distance: h.distance };
    }
    return null;
  }

  private raycastClickedRani(): { distance: number } | null {
    const raniRig = this.deps.rigs.get('rani');
    if (!raniRig || !raniRig.root.visible) return null;
    this.raycaster.setFromCamera(this.pointerNDC, this.deps.cameraRig.camera);
    const hits = this.raycaster.intersectObject(raniRig.root, true);
    for (const h of hits) {
      if (isSubtreeVisible(h.object)) return { distance: h.distance };
    }
    return null;
  }

  private raycastClickedPet(): { id: AffectionPetId; distance: number } | null {
    const petIds: AffectionPetId[] = ['rani', 'raja', 'billie', 'milo'];
    const targets: THREE.Object3D[] = [];
    const rootToId = new Map<THREE.Object3D, AffectionPetId>();
    for (const id of petIds) {
      const rig = this.deps.rigs.get(id);
      if (rig && rig.root.visible) {
        targets.push(rig.root);
        rootToId.set(rig.root, id);
      }
    }
    if (targets.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNDC, this.deps.cameraRig.camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      if (!isSubtreeVisible(h.object)) continue;
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        const id = rootToId.get(cur);
        if (id) return { id, distance: h.distance };
        cur = cur.parent;
      }
    }
    return null;
  }

  /**
   * Returns true when `agent` is currently free to accept a manual user command right away
   * (not inside a Set Scene, mid-stairs, outdoors, mid-leap/motion, or busy in an active scripted routine).
   */
  private isAgentFreeForManualCommand(agent: CharacterAgent): boolean {
    const { setSceneDirector, activityDirector } = this.deps;
    if (setSceneDirector.isFullCastScene || setSceneDirector.isParticipant(agent.id)) {
      return false;
    }
    if (agent.onStairs || agent.isOutdoors || agent.inFreeformMotion || agent.isJumping) {
      return false;
    }
    if (agent.inScriptOverride) {
      return false;
    }
    if (activityDirector.getUninterruptibleRoutineReason(agent.id as HouseholdCharacterId)) {
      return false;
    }
    return true;
  }

  /**
   * Submits ANY manual user command through `ManualActionQueue`:
   * - Runs immediately if all involved characters & preconditions are currently free.
   * - Otherwise queues next in FIFO order (never silently ignored!) and informs the user with a toast.
   */
  private submitManualAction(
    opts: Omit<QueuedManualAction, 'onStarted' | 'onDropped'> & {
      ownerLabel: string;
      immediateToast?: string;
      queuedStartToast?: string;
      droppedToast?: string;
    }
  ): void {
    const {
      hud,
      manualActionQueue,
      activityDirector,
      activityAgents,
      activityCallbacks,
      worldRegistry,
      navGrid,
      setSceneDirector,
    } = this.deps;

    // Explicit non-scene manual commands immediately yield Tier-4 interruptible Arcade/Reading/Meal/Wash/Phone/VR/Garden-approach routines,
    // except when re-clicking the exact already-running Phone/VR routine or when `evaluate()` already rejects as 'drop'!
    if (opts.channel !== 'scene' && opts.evaluate?.() !== 'drop') {
      for (const id of opts.agentIds) {
        const isSamePhoneOrVr =
          id === 'kandy' &&
          ((opts.dedupeKey === 'kandy:phone_scroll' && activityDirector.isKandyPhoneScrolling) ||
            (opts.dedupeKey === 'kandy:vr_play' && activityDirector.isKandyPlayingVr));
        if (isSamePhoneOrVr) continue;
        if (
          (activityDirector.isAgentInArcadeOrReading(id) ||
            activityDirector.isAgentInMealOrWash(id) ||
            activityDirector.isAgentInPhoneOrVr(id) ||
            Boolean(activityDirector.isAgentInTvOrGamingOrQuirk?.(id)) ||
            Boolean(activityDirector.isAgentInWardrobeOrLaundry?.(id)) ||
            Boolean(activityDirector.isAgentInBathroomHygiene?.(id)) ||
            Boolean(activityDirector.isAgentInGymRoutine?.(id)) ||
            Boolean(activityDirector.isAgentInLacyParcel?.(id)) ||
            activityDirector.isAgentInInterruptibleGardenApproach(id)) &&
          !setSceneDirector.isFullCastScene &&
          !setSceneDirector.isParticipant(id) &&
          !activityDirector.getUninterruptibleRoutineReason(id)
        ) {
          activityDirector.cancelInterruptibleRoutinesForAgent(
            id,
            activityAgents,
            worldRegistry,
            activityCallbacks,
            navGrid
          );
        }
      }
    }

    const res = manualActionQueue.submit({
      channel: opts.channel,
      label: opts.label,
      agentIds: opts.agentIds,
      dedupeKey: opts.dedupeKey,
      ttlSec: opts.ttlSec,
      evaluate: opts.evaluate,
      canRunNow: opts.canRunNow,
      execute: () => {
        if (opts.channel !== 'scene') {
          for (const id of opts.agentIds) {
            activityDirector.clearPausedReadingForAgent(id, activityCallbacks);
          }
        }
        return opts.execute();
      },
      onStarted: (wasQueued) => {
        if (wasQueued) {
          hud.showToast(opts.queuedStartToast ?? `▶ Starting queued action: ${opts.label}`);
        } else if (opts.immediateToast) {
          hud.showToast(opts.immediateToast);
        }
      },
      onDropped: () => {
        if (opts.droppedToast) {
          hud.showToast(opts.droppedToast);
        }
      },
    });

    if (res.status === 'queued') {
      const suffix = res.channelPending > 1 ? ` (${res.channelPending} queued)` : '';
      hud.showToast(`⏳ Queued next for ${opts.ownerLabel}: ${opts.label}${suffix}`);
    } else if (res.status === 'duplicate') {
      hud.showToast(`⏳ Already queued for ${opts.ownerLabel}: ${opts.label}`);
    }
  }

  private queueSetScene(sceneId: string, title: string, icon: string, triggerObj: PlacedObject): void {
    const {
      setSceneDirector,
      setSceneCallbacks,
      navGrid,
      worldRegistry,
      activityAgents,
      activityDirector,
      agents,
      dollhouse,
    } = this.deps;
    const allCastIds: HouseholdCharacterId[] = ['kandy', 'rani', 'raja', 'billie', 'milo'];
    this.submitManualAction({
      channel: 'scene',
      ownerLabel: 'Household',
      label: `${icon} ${title}`,
      agentIds: allCastIds,
      dedupeKey: `scene:${sceneId}`,
      canRunNow: () =>
        !setSceneDirector.isSceneActive &&
        !activityDirector.isKandyOnToilet &&
        !agents.some((a) => a.onStairs),
      execute: () => {
        const ok = setSceneDirector.triggerScene(
          sceneId,
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          setSceneCallbacks,
          triggerObj.instanceId
        );
        if (ok) {
          dollhouse.showMoveMarker(
            tileToWorld(triggerObj.x, triggerObj.z + 1, triggerObj.floor)
          );
        }
        return ok;
      },
      immediateToast: `${icon} ${title} — everyone is gathering in the Living Room!`,
      queuedStartToast: `🎬 Starting queued scene: ${icon} ${title}!`,
    });
  }

  private queueDirectSlotAction(
    activeAgent: CharacterAgent,
    objectId: string,
    slotId: string,
    slotLabel: string
  ): void {
    const {
      navGrid,
      worldRegistry,
      propManager,
      activityDirector,
      activityCallbacks,
      agentById,
      agents,
      dollhouse,
    } = this.deps;
    const agentId = activeAgent.id as HouseholdCharacterId;

    if (slotId === 'lift_mjolnir') {
      const obj = worldRegistry.get(objectId);
      if (obj) {
        this.queueSetScene('kandy_thor', 'Kandy — The Power of Thor', '⚡', obj);
      }
      return;
    }

    if (slotId === 'grab_smoke' && agentId === 'kandy') {
      this.submitManualAction({
        channel: 'kandy',
        ownerLabel: activeAgent.displayName,
        label: '🚬 Smoke Break',
        agentIds: ['kandy'],
        dedupeKey: 'kandy:smoke',
        canRunNow: () =>
          this.isAgentFreeForManualCommand(activeAgent) &&
          activityDirector.smokeBreakPhase === 'idle' &&
          !activityDirector.isKandyGardenSmoking &&
          propManager.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes'),
        execute: () =>
          activityDirector.triggerKandySmokeBreak(
            navGrid,
            worldRegistry,
            propManager,
            agentById,
            agents,
            activityCallbacks
          ),
      });
      return;
    }

    if (slotId === 'use_loo' && agentId === 'kandy') {
      this.submitManualAction({
        channel: 'kandy',
        ownerLabel: activeAgent.displayName,
        label: '🚽 Use Toilet',
        agentIds: ['kandy'],
        dedupeKey: 'kandy:toilet:random',
        canRunNow: () =>
          this.isAgentFreeForManualCommand(activeAgent) && !activityDirector.isKandyOnToilet,
        execute: () =>
          activityDirector.triggerKandyToilet(
            navGrid,
            worldRegistry,
            agentById,
            agents,
            activityCallbacks,
            'random'
          ),
      });
      return;
    }

    if (slotId === 'prep_brew' && agentId === 'kandy') {
      this.submitManualAction({
        channel: 'kandy',
        ownerLabel: activeAgent.displayName,
        label: '☕ Make Coffee',
        agentIds: ['kandy'],
        dedupeKey: 'kandy:coffee:random',
        canRunNow: () =>
          this.isAgentFreeForManualCommand(activeAgent) && !activityDirector.isKandyMakingCoffee,
        execute: () =>
          activityDirector.triggerKandyBrew(
            navGrid,
            worldRegistry,
            agentById,
            agents,
            activityCallbacks
          ),
      });
      return;
    }

    if (
      (slotId === 'pickup_blanket' ||
        slotId === 'cat_pickup_blanket' ||
        slotId === 'pickup_milo_ball' ||
        slotId === 'cat_pickup_milo_ball' ||
        slotId === 'pickup_milo_teddy' ||
        slotId === 'cat_pickup_milo_teddy' ||
        slotId === 'pickup_milo_tug_rope' ||
        slotId === 'cat_pickup_milo_tug_rope') &&
      agentId !== 'milo'
    ) {
      this.submitManualAction({
        channel: agentId,
        ownerLabel: activeAgent.displayName,
        label: slotLabel,
        agentIds: [agentId],
        dedupeKey: `${agentId}:pickup:${objectId}`,
        canRunNow: () =>
          this.isAgentFreeForManualCommand(activeAgent) &&
          activityDirector.miloGuardPhase === 'idle' &&
          !activityDirector.isMiloBlanketRoutineActive &&
          !activityDirector.isMiloTeddyRoutineActive &&
          !activityDirector.isRaniSwatMiloActive &&
          Boolean(worldRegistry.get(objectId)),
        execute: () =>
          activityDirector.triggerItemPickup(
            activeAgent,
            objectId,
            navGrid,
            worldRegistry,
            agentById,
            agents,
            activityCallbacks
          ),
      });
      return;
    }

    if (slotId === 'play_feather_wand' && (agentId === 'kandy' || agentId === 'milo')) {
      const holder = agentById[agentId];
      this.submitManualAction({
        channel: agentId,
        ownerLabel: holder.displayName,
        label: '🪶 Cat Feather Stick Play',
        agentIds: [agentId],
        dedupeKey: `${agentId}:feather_wand`,
        evaluate: () => {
          if (!activityDirector.hasToyInWorldOrActiveRoutine('cat_feather_wand', worldRegistry)) {
            return 'drop';
          }
          return this.isAgentFreeForManualCommand(holder) && !activityDirector.isFeatherWandActive
            ? 'ready'
            : 'wait';
        },
        execute: () =>
          activityDirector.triggerFeatherWandPlay(
            agentId,
            navGrid,
            worldRegistry,
            agentById,
            agents,
            activityCallbacks,
            { allowNapping: true }
          ),
        immediateToast:
          agentId === 'kandy'
            ? '🪶 Kandy is fetching the Cat Feather Stick Toy to tease the nearest cat!'
            : '🪶 Milo is grabbing the Cat Feather Stick Toy in his mouth to tease a cat!',
        droppedToast:
          '🪶 No awake indoor cat is currently free to play (or the feather stick was removed).',
      });
      return;
    }

    if (slotId === 'play_milo_tug_rope' && agentId === 'milo') {
      this.submitManualAction({
        channel: 'milo',
        ownerLabel: 'Milo',
        label: '🌈 Rainbow Tug-of-War',
        agentIds: ['milo'],
        dedupeKey: 'milo:tug_rope',
        evaluate: () => {
          if (!activityDirector.hasToyInWorldOrActiveRoutine('milo_tug_rope', worldRegistry)) return 'drop';
          return this.isAgentFreeForManualCommand(agentById.milo) && !activityDirector.isMiloTugActive
            ? 'ready'
            : 'wait';
        },
        execute: () =>
          activityDirector.triggerMiloTugRope(
            navGrid,
            worldRegistry,
            agentById,
            agents,
            activityCallbacks,
            { allowNapping: true }
          ),
        immediateToast: '🌈 Milo is fetching his rainbow tug rope to challenge the nearest cat!',
      });
      return;
    }

    this.submitManualAction({
      channel: agentId,
      ownerLabel: activeAgent.displayName,
      label: slotLabel,
      agentIds: [agentId],
      dedupeKey: `${agentId}:slot:${objectId}:${slotId}`,
      canRunNow: () => {
        if (!this.isAgentFreeForManualCommand(activeAgent)) return false;
        const freshObj = worldRegistry.get(objectId);
        if (!freshObj) return false;
        const freshSlot = worldRegistry
          .resolveSlots(freshObj, activeAgent.species)
          .find((s) => s.slotId === slotId);
        if (!freshSlot) return false;
        return !getSlotOccupant(freshSlot, agents, activeAgent.id, true);
      },
      execute: () => {
        const freshObj = worldRegistry.get(objectId);
        if (!freshObj) return false;
        const freshSlot = worldRegistry
          .resolveSlots(freshObj, activeAgent.species)
          .find((s) => s.slotId === slotId);
        if (!freshSlot) return false;
        if (getSlotOccupant(freshSlot, agents, activeAgent.id, true)) return false;
        if (activeAgent.goToSlot(navGrid, freshSlot, agents)) {
          dollhouse.showMoveMarker(
            tileToWorld(
              freshSlot.approachTile.x,
              freshSlot.approachTile.z,
              freshSlot.approachTile.floor
            )
          );
          return true;
        }
        return false;
      },
    });
  }

  private bindEvents(): void {
    const { renderer, buildTool, host, cameraRig, dollhouse, hud } = this.deps;
    const signal = this.abortController.signal;

    renderer.domElement.addEventListener(
      'pointerdown',
      (e) => {
        this.gestureTracker.onPointerDown(e.pointerId, e.pointerType || 'mouse', e.clientX, e.clientY);
        this.deps.onCanvasPointerDown?.();
      },
      { signal }
    );

    window.addEventListener(
      'pointercancel',
      (e) => {
        this.gestureTracker.onPointerCancel(e.pointerId);
      },
      { signal }
    );

    window.addEventListener(
      'blur',
      () => {
        this.gestureTracker.resetAll();
      },
      { signal }
    );

    renderer.domElement.addEventListener(
      'pointermove',
      (e) => {
        if (!buildTool.active || !buildTool.isHoldingAnything) return;
        this.updatePointerNDC(e);
        const hit = this.raycastFloor();
        if (hit) {
          buildTool.updateHoverPoint(hit.point, hit.floor);
        }
      },
      { signal }
    );

    renderer.domElement.addEventListener(
      'contextmenu',
      (e) => {
        if (buildTool.active && buildTool.isHoldingAnything) {
          e.preventDefault();
          buildTool.rotate90();
        }
      },
      { signal }
    );

    window.addEventListener('pointerup', (e) => this.handlePointerUp(e), { signal });
    window.addEventListener('keydown', (e) => this.handleKeyDown(e), { signal });

    const handleResize = () => {
      if (host.clientWidth > 0 && host.clientHeight > 0) {
        cameraRig.resize(host.clientWidth, host.clientHeight);
        renderer.setSize(host.clientWidth, host.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize, { signal });
    window.visualViewport?.addEventListener('resize', handleResize, { signal });

    // Keep unused reference guard clean
    void dollhouse;
    void hud;
  }

  private handlePointerUp(e: PointerEvent): void {
    const releasedOnCanvas = e.target === this.deps.renderer.domElement;
    if (
      !this.gestureTracker.onPointerUp(
        e.pointerId,
        e.pointerType || 'mouse',
        e.button,
        e.clientX,
        e.clientY,
        releasedOnCanvas
      )
    ) {
      return;
    }

    const {
      hud,
      buildTool,
      replaySession,
      agentById,
      getSelectedAgentId,
      setSceneDirector,
      setSceneCallbacks,
      activityDirector,
      activityAgents,
      activityCallbacks,
      petDirector,
      navGrid,
      worldRegistry,
      propManager,
      agents,
      dollhouse,
    } = this.deps;

    this.updatePointerNDC(e);
    hud.hideObjectMenu();

    // Mode A: Build / Move Mode
    if (buildTool.active) {
      if (buildTool.isHoldingAnything) {
        const hit = this.raycastFloor();
        if (hit) buildTool.updateHoverPoint(hit.point, hit.floor);
        buildTool.commitPlacement();
        return;
      }
      const clickedObj = this.raycastFurniture();
      if (clickedObj) {
        buildTool.pickUp(clickedObj.instanceId);
      }
      return;
    }

    // Mode B: Live Sims Play Mode
    if (replaySession.isReplayMode) {
      hud.showToast('⏪ Replay Mode active — click ● Live (or press Esc) to interact live!');
      return;
    }
    const activeAgent = agentById[getSelectedAgentId()];

    // Gather all 3D interactive hits and pick strictly by nearest camera distance so closer
    // interior pets/furniture are NEVER hijacked by the parked BMW or exterior doors behind them!
    const candidates: RankedRaycastHit<unknown>[] = [];
    if (activityDirector.isRaniWaitingOutside) {
      const raniHit = this.raycastClickedRani();
      if (raniHit) {
        candidates.push({ kind: 'rani_outside', distance: raniHit.distance, payload: true });
      }
    }
    const bmwHit = this.raycastBmwConvertible();
    if (bmwHit) {
      candidates.push({ kind: 'bmw', distance: bmwHit.distance, payload: true });
    }
    const patioSeatHit = this.raycastWestPatioSeat();
    if (patioSeatHit) {
      candidates.push({
        kind: 'patio_seat',
        distance: patioSeatHit.distance,
        payload: patioSeatHit.seatId,
      });
    }
    const doorHit = this.raycastExteriorDoor();
    if (doorHit) {
      candidates.push({ kind: 'door', distance: doorHit.distance, payload: doorHit.kind });
    }
    const petHit = this.raycastClickedPet();
    if (petHit && !agentById[petHit.id].isOutdoors) {
      candidates.push({ kind: 'pet', distance: petHit.distance, payload: petHit.id });
    }
    const furnitureHit = this.raycastFurnitureHit();
    if (furnitureHit) {
      candidates.push({ kind: 'furniture', distance: furnitureHit.distance, payload: furnitureHit.obj });
    }
    const tvHit = this.raycastWallTv();
    if (tvHit) {
      candidates.push({ kind: 'wall_tv', distance: tvHit.distance, payload: true });
    }
    const parcelHit = this.raycastLacyParcelStack();
    if (parcelHit) {
      candidates.push({ kind: 'lacy_parcels', distance: parcelHit.distance, payload: true });
    }

    const floorHit = this.raycastFloor();
    const maxExteriorDistance = Math.min(
      floorHit ? floorHit.distance : Infinity,
      this.raycastOpaqueWallDistance()
    );
    const nearest = pickNearestRaycastHit(candidates, maxExteriorDistance);

    if (nearest?.kind === 'lacy_parcels') {
      const count = activityDirector.lacyParcelCount;
      const runner = activeAgent.species === 'human' ? activeAgent : agentById.kandy;
      hud.showActionMenu(e.clientX, e.clientY, `📦 Lacey’s Parcel Stack (${count}/3)`, [
        {
          label:
            count >= 3
              ? '📦 Stack Full (3/3 — Ready for Lacey/Hope Pickup!)'
              : `📦 ${runner.displayName}: Collect Another Parcel for Lacey (${count}/3)`,
          disabled: count >= 3,
          onClick: () =>
            this.submitManualAction({
              channel: runner.id as HouseholdCharacterId,
              ownerLabel: runner.displayName,
              label: '📦 Collect Lacey’s Package',
              agentIds: [runner.id as HouseholdCharacterId],
              dedupeKey: `${runner.id}:lacy_parcel`,
              evaluate: () => {
                if (activityDirector.lacyParcelCount >= 3) return 'drop';
                return this.isAgentFreeForManualCommand(runner) &&
                  activityDirector.lacyParcelPhase === 'idle' &&
                  !activityDirector.isDoorServiceActive
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerLacyParcelCollection(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { actor: runner, force: true }
                ),
              immediateToast: `📱 Lacey texted ${runner.displayName} — popping down the street to grab her parcel!`,
              droppedToast: '📦 All 3 of Lacey’s parcels are already stacked by the front door!',
            }),
        },
        {
          label: '💐 Simulate Lacey / Hope Pickup (Clear Stack)',
          onClick: () => {
            const cleared = activityDirector.clearLacyParcelStack(activityCallbacks);
            if (cleared > 0) {
              hud.showToast(
                `📦 Cleared ${cleared} stacked parcel${cleared === 1 ? '' : 's'} — Lacey & Hope picked them up!`
              );
            }
          },
        },
      ]);
      return;
    }

    if (nearest?.kind === 'wall_tv') {
      openWallTvActionMenu({
        event: e,
        activeAgent,
        hud,
        currentTvMode: activityDirector.tvPowerMode,
        setWallTvMode: (mode: TvScreenMode) =>
          activityDirector.setWallTvMode(mode, activityCallbacks),
        triggerWatchTv: (agent, channel) => this.submitWatchTvAction(agent, channel),
        triggerSofaGaming: (agent, game) => this.submitSofaGamingAction(agent, game),
      });
      return;
    }

    if (nearest?.kind === 'rani_outside') {
      const doorLabel = activityDirector.activeRaniDoor === 'back' ? 'Back Door' : 'Front Door';
      this.submitManualAction({
        channel: 'kandy',
        ownerLabel: 'Kandy',
        label: `👑 Let Queen Rani in (${doorLabel})`,
        agentIds: ['kandy'],
        dedupeKey: 'kandy:let_rani_in',
        evaluate: () => {
          if (!activityDirector.isRaniWaitingOutside) return 'drop';
          return !setSceneDirector.isSceneActive &&
            !agentById.kandy.onStairs &&
            !activityDirector.isKandyOnToilet &&
            !agentById.kandy.inScriptOverride
            ? 'ready'
            : 'wait';
        },
        execute: () =>
          activityDirector.summonKandyToLetRaniIn(navGrid, agentById, agents, activityCallbacks),
        immediateToast: `👑 Kandy is heading to open the ${doorLabel} for Queen Rani!`,
      });
      return;
    }

    // Click the parked Alpine White 2009 BMW 335i E93 Convertible on the East street -> Roof Down / Up!
    // Strictly decorative & unreachable by characters/pets — user-controlled hardtop fold only.
    if (nearest?.kind === 'bmw') {
      const car = dollhouse.garden.bmwCar;
      const roofState = car.getRoofState();
      const willPutDown = roofState.target === 'up';
      hud.showActionMenu(e.clientX, e.clientY, '🚗 2009 BMW 335i E93 (YC09 XUF)', [
        {
          label: willPutDown
            ? roofState.isMoving
              ? '☀️ Reverse — Put Hardtop Roof Down'
              : '☀️ Put Convertible Roof Down'
            : roofState.isMoving
              ? '🌂 Reverse — Put Hardtop Roof Back Up'
              : '🌂 Put Convertible Roof Back Up',
          onClick: () => {
            const next = car.toggleRoof();
            activityCallbacks.playSound?.('car_roof_motor');
            hud.showToast(
              next === 'down'
                ? '🚗 Folding the BMW 335i E93 3-piece hardtop roof down… ☀️'
                : '🚗 Raising the BMW 335i E93 3-piece hardtop roof back up… 🌂'
            );
          },
        },
      ]);
      return;
    }

    // Click West Patio Sofa or Rattan Chair -> Kandy Garden Smoke OR Pet Patio Snooze / Lawn Roll!
    if (nearest?.kind === 'patio_seat') {
      const seatId = nearest.payload as 'patio_sofa_west' | 'patio_sofa_east' | 'patio_rattan_chair';
      const seatTitle =
        seatId === 'patio_rattan_chair' ? '🪑 West Patio Rattan Chair' : '🛋️ West Patio Lounge Sofa';
      if (activeAgent.id === 'kandy') {
        hud.showActionMenu(e.clientX, e.clientY, seatTitle, [
          {
            label: '🌿🚬 Smoke Here & Watch the Garden',
            onClick: () =>
              this.submitManualAction({
                channel: 'kandy',
                ownerLabel: 'Kandy',
                label: '🌿🚬 Garden Smoke Break',
                agentIds: ['kandy'],
                dedupeKey: 'kandy:garden_smoke',
                evaluate: () => {
                  if (
                    (this.deps.getWeather?.() ?? 'clear') !== 'clear' ||
                    (this.deps.getTimeOfDay?.() ?? 'afternoon') === 'night' ||
                    !propManager.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes')
                  ) {
                    return 'drop';
                  }
                  return this.isAgentFreeForManualCommand(agentById.kandy) &&
                    !activityDirector.isKandyGardenSmoking
                    ? 'ready'
                    : 'wait';
                },
                execute: () =>
                  activityDirector.triggerKandyGardenSmoke(
                    navGrid,
                    worldRegistry,
                    propManager,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    this.deps.getWeather?.() ?? 'clear',
                    this.deps.getTimeOfDay?.() ?? 'afternoon',
                    seatId
                  ),
                immediateToast: '🌿🚬 Kandy is heading out the Back Door for a patio smoke!',
                droppedToast: '🌧️ Garden smoke needs clear daytime weather & cigarettes on table.',
              }),
          },
        ]);
      } else if (activeAgent.id === 'rani') {
        hud.showActionMenu(e.clientX, e.clientY, seatTitle, [
          {
            label: '🛋️ Queen Rani: Snooze on Patio Furniture (Back Door)',
            onClick: () =>
              this.submitManualAction({
                channel: 'rani',
                ownerLabel: 'Queen Rani',
                label: '🛋️ Royal Patio Snooze',
                agentIds: ['rani', 'kandy'],
                dedupeKey: 'rani:patio_snooze',
                canRunNow: () =>
                  this.isAgentFreeForManualCommand(agentById.rani) &&
                  !activityDirector.isDoorServiceActive &&
                  !activityDirector.isKandyOnToilet &&
                  this.isAgentFreeForManualCommand(agentById.kandy),
                execute: () =>
                  activityDirector.triggerRaniDoorService(
                    navGrid,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    'back',
                    'patio_snooze',
                    seatId
                  ),
                immediateToast: '👑 Queen Rani wants the Back Door opened to lounge on the patio!',
              }),
          },
          {
            label: '🌿🐾 Queen Rani: Roll on West Garden Lawn',
            onClick: () =>
              this.submitManualAction({
                channel: 'rani',
                ownerLabel: 'Queen Rani',
                label: '🌿🐾 Royal Lawn Roll',
                agentIds: ['rani', 'kandy'],
                dedupeKey: 'rani:lawn_roll',
                canRunNow: () =>
                  this.isAgentFreeForManualCommand(agentById.rani) &&
                  !activityDirector.isDoorServiceActive &&
                  !activityDirector.isKandyOnToilet &&
                  this.isAgentFreeForManualCommand(agentById.kandy),
                execute: () =>
                  activityDirector.triggerRaniDoorService(
                    navGrid,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    'back',
                    'lawn_roll'
                  ),
                immediateToast: '👑 Queen Rani wants the Back Door opened for a sunlit lawn roll!',
              }),
          },
        ]);
      } else {
        const petId = activeAgent.id as HouseholdCharacterId;
        hud.showActionMenu(e.clientX, e.clientY, seatTitle, [
          {
            label: `🛋️ ${activeAgent.displayName}: Snooze on Patio Furniture`,
            onClick: () =>
              this.submitManualAction({
                channel: petId,
                ownerLabel: activeAgent.displayName,
                label: '🛋️ Snooze on Patio Furniture',
                agentIds: [petId],
                dedupeKey: `${petId}:patio_snooze`,
                evaluate: () => {
                  if (
                    (this.deps.getWeather?.() ?? 'clear') !== 'clear' ||
                    (this.deps.getTimeOfDay?.() ?? 'afternoon') === 'night'
                  ) {
                    return 'drop';
                  }
                  return this.isAgentFreeForManualCommand(activeAgent) &&
                    !activityDirector.isCatUsingCatFlap(petId as 'raja' | 'billie' | 'milo')
                    ? 'ready'
                    : 'wait';
                },
                execute: () =>
                  activityDirector.triggerCatFlapTrip(
                    activeAgent,
                    navGrid,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    'patio_snooze',
                    this.deps.getWeather?.() ?? 'clear',
                    this.deps.getTimeOfDay?.() ?? 'afternoon',
                    seatId
                  ),
                immediateToast: `🛋️ ${activeAgent.displayName} is heading out to snooze on the patio furniture!`,
                droppedToast: '🌧️ Patio snoozing requires clear daytime weather.',
              }),
          },
          {
            label: `🌿🐾 ${activeAgent.displayName}: Roll on West Lawn`,
            onClick: () =>
              this.submitManualAction({
                channel: petId,
                ownerLabel: activeAgent.displayName,
                label: '🌿🐾 Roll on Lawn',
                agentIds: [petId],
                dedupeKey: `${petId}:lawn_roll`,
                evaluate: () => {
                  if (
                    (this.deps.getWeather?.() ?? 'clear') !== 'clear' ||
                    (this.deps.getTimeOfDay?.() ?? 'afternoon') === 'night'
                  ) {
                    return 'drop';
                  }
                  return this.isAgentFreeForManualCommand(activeAgent) &&
                    !activityDirector.isCatUsingCatFlap(petId as 'raja' | 'billie' | 'milo')
                    ? 'ready'
                    : 'wait';
                },
                execute: () =>
                  activityDirector.triggerCatFlapTrip(
                    activeAgent,
                    navGrid,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    'lawn_roll',
                    this.deps.getWeather?.() ?? 'clear',
                    this.deps.getTimeOfDay?.() ?? 'afternoon'
                  ),
                immediateToast: `🌿🐾 ${activeAgent.displayName} is heading out to roll on the lawn!`,
                droppedToast: '🌧️ Lawn rolling requires clear daytime weather.',
              }),
          },
        ]);
      }
      return;
    }

    // Click Front Door or Kitchen Back Door (w/ Cat Flap!)
    if (nearest?.kind === 'door') {
      const clickedDoor = nearest.payload as 'front' | 'back';
      const doorLabel = clickedDoor === 'back' ? 'Back Door' : 'Front Door';
      if (activityDirector.isRaniWaitingOutside && activityDirector.activeRaniDoor === clickedDoor) {
        this.submitManualAction({
          channel: 'kandy',
          ownerLabel: 'Kandy',
          label: `👑 Let Queen Rani in (${doorLabel})`,
          agentIds: ['kandy'],
          dedupeKey: `kandy:let_rani_in:${clickedDoor}`,
          evaluate: () => {
            if (!activityDirector.isRaniWaitingOutside) return 'drop';
            return !setSceneDirector.isSceneActive &&
              !agentById.kandy.onStairs &&
              !activityDirector.isKandyOnToilet &&
              !agentById.kandy.inScriptOverride
              ? 'ready'
              : 'wait';
          },
          execute: () =>
            activityDirector.summonKandyToLetRaniIn(navGrid, agentById, agents, activityCallbacks),
          immediateToast: `👑 Kandy is opening the ${doorLabel} to let Queen Rani in!`,
        });
        return;
      }
      if (
        clickedDoor === 'back' &&
        (activeAgent.id === 'raja' || activeAgent.id === 'billie' || activeAgent.id === 'milo')
      ) {
        if (activityDirector.isCatUsingCatFlap(activeAgent.id)) {
          if (
            activityDirector.triggerCatFlapTrip(
              activeAgent,
              navGrid,
              agentById,
              agents,
              activityCallbacks
            )
          ) {
            hud.showToast(`🚪 ${activeAgent.displayName} is coming back through the cat flap!`);
          }
          return;
        }
        const petId = activeAgent.id as HouseholdCharacterId;
        this.submitManualAction({
          channel: petId,
          ownerLabel: activeAgent.displayName,
          label: '🚪 Back Door Cat Flap',
          agentIds: [petId],
          dedupeKey: `${petId}:cat_flap`,
          evaluate: () => {
            if (
              (this.deps.getWeather?.() ?? 'clear') !== 'clear' ||
              (this.deps.getTimeOfDay?.() ?? 'afternoon') === 'night'
            ) {
              return 'drop';
            }
            return this.isAgentFreeForManualCommand(activeAgent) ? 'ready' : 'wait';
          },
          execute: () =>
            activityDirector.triggerCatFlapTrip(
              activeAgent,
              navGrid,
              agentById,
              agents,
              activityCallbacks,
              undefined,
              this.deps.getWeather?.() ?? 'clear',
              this.deps.getTimeOfDay?.() ?? 'afternoon'
            ),
          immediateToast: `🚪 ${activeAgent.displayName} is using the Back Door cat flap!`,
          droppedToast: '🌧️ Outdoor cat-flap trips require clear daytime weather.',
        });
        return;
      }
      if (clickedDoor === 'back' && activeAgent.id === 'kandy') {
        hud.showActionMenu(e.clientX, e.clientY, '🚪 Kitchen Back Door', [
          {
            label: '🌿🚬 Go Smoke on West Patio',
            onClick: () =>
              this.submitManualAction({
                channel: 'kandy',
                ownerLabel: 'Kandy',
                label: '🌿🚬 Garden Smoke Break',
                agentIds: ['kandy'],
                dedupeKey: 'kandy:garden_smoke',
                evaluate: () => {
                  if (
                    (this.deps.getWeather?.() ?? 'clear') !== 'clear' ||
                    (this.deps.getTimeOfDay?.() ?? 'afternoon') === 'night' ||
                    !propManager.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes')
                  ) {
                    return 'drop';
                  }
                  return this.isAgentFreeForManualCommand(agentById.kandy) &&
                    !activityDirector.isKandyGardenSmoking
                    ? 'ready'
                    : 'wait';
                },
                execute: () =>
                  activityDirector.triggerKandyGardenSmoke(
                    navGrid,
                    worldRegistry,
                    propManager,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    this.deps.getWeather?.() ?? 'clear',
                    this.deps.getTimeOfDay?.() ?? 'afternoon'
                  ),
                immediateToast: '🌿🚬 Kandy is heading out the Back Door for a garden smoke!',
                droppedToast: '🌧️ Garden smoke needs clear daytime weather & cigarettes on table.',
              }),
          },
          {
            label: '👑 Open Back Door for Queen Rani',
            onClick: () =>
              this.submitManualAction({
                channel: 'rani',
                ownerLabel: 'Queen Rani',
                label: '👑 Back Door Service',
                agentIds: ['rani', 'kandy'],
                dedupeKey: 'rani:door:back',
                canRunNow: () =>
                  this.isAgentFreeForManualCommand(agentById.rani) &&
                  this.isAgentFreeForManualCommand(agentById.kandy) &&
                  !activityDirector.isDoorServiceActive &&
                  !activityDirector.isKandyOnToilet,
                execute: () =>
                  activityDirector.triggerRaniDoorService(
                    navGrid,
                    agentById,
                    agents,
                    activityCallbacks,
                    'back'
                  ),
                immediateToast: '👑 Queen Rani refuses the cat flap — heading to the Back Door!',
              }),
          },
        ]);
        return;
      }
      if (clickedDoor === 'front' && activeAgent.species === 'human') {
        const parcelCount = activityDirector.lacyParcelCount;
        const frontActions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = [
          {
            label:
              parcelCount >= 3
                ? '📦 Lacey’s Parcels Full (3/3 Stacked Inside)'
                : `📦 ${activeAgent.displayName}: Collect Lacey’s Package (${parcelCount}/3)`,
            disabled: parcelCount >= 3,
            onClick: () =>
              this.submitManualAction({
                channel: activeAgent.id as HouseholdCharacterId,
                ownerLabel: activeAgent.displayName,
                label: '📦 Collect Lacey’s Package',
                agentIds: [activeAgent.id as HouseholdCharacterId],
                dedupeKey: `${activeAgent.id}:lacy_parcel`,
                evaluate: () => {
                  if (activityDirector.lacyParcelCount >= 3) return 'drop';
                  return this.isAgentFreeForManualCommand(activeAgent) &&
                    activityDirector.lacyParcelPhase === 'idle' &&
                    !activityDirector.isDoorServiceActive
                    ? 'ready'
                    : 'wait';
                },
                execute: () =>
                  activityDirector.triggerLacyParcelCollection(
                    navGrid,
                    worldRegistry,
                    activityAgents,
                    agents,
                    activityCallbacks,
                    { actor: activeAgent, force: true }
                  ),
                immediateToast: `📱 Lacey texted ${activeAgent.displayName} — popping down the street to grab her parcel!`,
                droppedToast: '📦 All 3 of Lacey’s parcels are already stacked inside the front door!',
              }),
          },
        ];
        if (parcelCount > 0) {
          frontActions.push({
            label: `💐 Clear Lacey’s Parcel Stack (${parcelCount}/3 Pickup)`,
            onClick: () => {
              const cleared = activityDirector.clearLacyParcelStack(activityCallbacks);
              if (cleared > 0) {
                hud.showToast(
                  `📦 Cleared ${cleared} stacked parcel${cleared === 1 ? '' : 's'} for Lacey & Hope!`
                );
              }
            },
          });
        }
        frontActions.push({
          label: '👑 Open Front Door for Queen Rani',
          onClick: () =>
            this.submitManualAction({
              channel: 'rani',
              ownerLabel: 'Queen Rani',
              label: '👑 Front Door Service',
              agentIds: ['rani', 'kandy'],
              dedupeKey: 'rani:door:front',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.rani) &&
                this.isAgentFreeForManualCommand(agentById.kandy) &&
                !activityDirector.isDoorServiceActive &&
                !activityDirector.isKandyOnToilet,
              execute: () =>
                activityDirector.triggerRaniDoorService(
                  navGrid,
                  agentById,
                  agents,
                  activityCallbacks,
                  'front'
                ),
              immediateToast: '👑 Queen Rani is heading to the Front Door!',
            }),
        });
        hud.showActionMenu(e.clientX, e.clientY, '🚪 Front Door ("KANDY")', frontActions);
        return;
      }
      this.submitManualAction({
        channel: 'rani',
        ownerLabel: 'Queen Rani',
        label: `👑 ${doorLabel} Service`,
        agentIds: ['rani', 'kandy'],
        dedupeKey: `rani:door:${clickedDoor}`,
        canRunNow: () =>
          this.isAgentFreeForManualCommand(agentById.rani) &&
          this.isAgentFreeForManualCommand(agentById.kandy) &&
          !activityDirector.isDoorServiceActive &&
          !activityDirector.isKandyOnToilet,
        execute: () =>
          activityDirector.triggerRaniDoorService(
            navGrid,
            agentById,
            agents,
            activityCallbacks,
            clickedDoor
          ),
        immediateToast:
          clickedDoor === 'back'
            ? '👑 Queen Rani refuses the cat flap — heading to the Back Door!'
            : '👑 Queen Rani is heading to the Front Door!',
      });
      return;
    }

    // Click any household pet -> Belly-Up Floor Roll & Affection Menu (+ Milo Rainbow Tug-of-War!)
    if (nearest?.kind === 'pet') {
      const clickedPetId = nearest.payload as AffectionPetId;
      const petAgent = agentById[clickedPetId];
      const petActions: Array<{ label: string; onClick: () => void }> = [
        {
          label: `🐾 ${petAgent.displayName}: Roll Belly-Up for Rubs!`,
          onClick: () => {
            this.submitManualAction({
              channel: clickedPetId,
              ownerLabel: petAgent.displayName,
              label: '🐾 Belly-Up Floor Roll',
              agentIds: [clickedPetId],
              dedupeKey: `belly:${clickedPetId}:any`,
              canRunNow: () =>
                this.isAgentFreeForManualCommand(petAgent) && !activityDirector.isBellyRollActive,
              execute: () =>
                activityDirector.triggerPetBellyRoll(
                  clickedPetId,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  true
                ),
              immediateToast: `🐾 ${petAgent.displayName} rolled belly-up looking for rubs!`,
            });
          },
        },
        {
          label: `💕 Have Kandy Give ${petAgent.displayName} Extra-Affectionate Rubs!`,
          onClick: () => {
            this.submitManualAction({
              channel: 'kandy',
              ownerLabel: `Kandy & ${petAgent.displayName}`,
              label: `💕 Belly Rubs for ${petAgent.displayName}`,
              agentIds: ['kandy', clickedPetId],
              dedupeKey: `belly:${clickedPetId}:kandy`,
              canRunNow: () =>
                this.isAgentFreeForManualCommand(petAgent) &&
                this.isAgentFreeForManualCommand(agentById.kandy) &&
                !activityDirector.isBellyRollActive,
              execute: () =>
                activityDirector.triggerPetBellyRoll(
                  clickedPetId,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'kandy',
                  true
                ),
              immediateToast: `💕 Kandy is coming over to give ${petAgent.displayName} extra-affectionate belly rubs!`,
            });
          },
        },
      ];

      if (clickedPetId === 'milo') {
        petActions.push({
          label: '🌈 Play Rainbow Tug-of-War! (Asks Nearest Cat)',
          onClick: () => {
            this.submitManualAction({
              channel: 'milo',
              ownerLabel: 'Milo',
              label: '🌈 Rainbow Tug-of-War',
              agentIds: ['milo'],
              dedupeKey: 'milo:tug_rope',
              evaluate: () => {
                if (!activityDirector.hasToyInWorldOrActiveRoutine('milo_tug_rope', worldRegistry)) {
                  return 'drop';
                }
                return this.isAgentFreeForManualCommand(agentById.milo) &&
                  !activityDirector.isMiloTugActive
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerMiloTugRope(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { allowNapping: true }
                ),
              immediateToast: '🌈 Milo is fetching his rainbow tug rope!',
            });
          },
        });
      }

      hud.showActionMenu(e.clientX, e.clientY, `${petAgent.displayName} — Affection & Play`, petActions);
      return;
    }

    if (nearest?.kind === 'furniture') {
      const clickedObj = nearest.payload as PlacedObject;
      if (this.handleFurnitureContextMenu(e, clickedObj, activeAgent)) {
        return;
      }

      const targetObj = clickedObj.def.stackable
        ? worldRegistry.getTopOfStack(clickedObj.floor, clickedObj.x, clickedObj.z) ?? clickedObj
        : clickedObj;
      const slots = worldRegistry
        .resolveSlots(targetObj, activeAgent.species)
        .filter((s) => !(activeAgent.id === 'rani' && s.slotId === 'cat_bat_bakers_rack'));
      if (slots.length === 1) {
        const s = slots[0];
        this.queueDirectSlotAction(activeAgent, s.objectId, s.slotId, s.label);
        return;
      }
      if (slots.length > 1) {
        hud.showObjectMenu(
          e.clientX,
          e.clientY,
          clickedObj.def.name,
          slots,
          (slot) => this.queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
          (slot) => getSlotOccupant(slot, agents, activeAgent.id, true)?.displayName ?? null
        );
        return;
      }
    }

    // Click any walkable floor tile to command smooth multi-floor A* walking (queued if busy!)
    if (floorHit) {
      const tile = worldToTile(floorHit.point.x, floorHit.point.z, floorHit.floor);
      const agentId = activeAgent.id as HouseholdCharacterId;
      this.submitManualAction({
        channel: agentId,
        ownerLabel: activeAgent.displayName,
        label: `Walk to Floor ${tile.floor + 1}`,
        agentIds: [agentId],
        dedupeKey: `${agentId}:walk:${tile.floor}:${tile.x}:${tile.z}`,
        evaluate: () => {
          if (!navGrid.isWalkable(tile.floor, tile.x, tile.z)) return 'drop';
          return this.isAgentFreeForManualCommand(activeAgent) ? 'ready' : 'wait';
        },
        execute: () => {
          if (activeAgent.walkToTile(navGrid, tile, `Walking to floor ${tile.floor + 1}`, agents)) {
            dollhouse.showMoveMarker(tileToWorld(tile.x, tile.z, tile.floor));
            return true;
          }
          return false;
        },
        droppedToast: `🚫 ${activeAgent.displayName} can't reach that spot right now.`,
      });
    }

    void petDirector;
    void setSceneCallbacks;
    void activityAgents;
    void propManager;
  }

  private handleFurnitureContextMenu(
    e: PointerEvent,
    clickedObj: PlacedObject,
    activeAgent: CharacterAgent
  ): boolean {
    const {
      setSceneDirector,
      setSceneCallbacks,
      navGrid,
      worldRegistry,
      activityAgents,
      activityDirector,
      activityCallbacks,
      petDirector,
      propManager,
      agentById,
      agents,
      dollhouse,
      hud,
    } = this.deps;

    // 1. Thor's Hammer Filing Cabinet -> Set Scene Picker (+ Cat Sniff)
    const objectScenes = setSceneDirector.getScenesForObject(clickedObj.def.defId);
    if (objectScenes.length > 0) {
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> =
        objectScenes.map((scene) => ({
          label: scene.menuLabel,
          onClick: () => this.queueSetScene(scene.id, scene.title, scene.icon, clickedObj),
        }));

      if (activeAgent.species === 'cat') {
        const catSlot = worldRegistry.resolveSlots(clickedObj, 'cat')[0];
        if (catSlot) {
          actions.push({
            label: catSlot.label,
            onClick: () =>
              this.queueDirectSlotAction(activeAgent, catSlot.objectId, catSlot.slotId, catSlot.label),
          });
        }
      }

      hud.showActionMenu(e.clientX, e.clientY, "🔨 Thor's Hammer — Set Scenes", actions);
      return true;
    }

    // 1b. Modular per-defId object menus (V2.59+: PC Desk, upcoming TV/Wardrobe/Laundry/Gym/Parcels!)
    if (
      this.menuRegistry.tryOpen({
        event: e,
        clickedObj,
        activeAgent,
        worldRegistry,
        hud,
        queueDirectSlotAction: (agent, objectId, slotId, label) =>
          this.queueDirectSlotAction(agent, objectId, slotId, label),
        setPcMonitorMode: this.deps.setPcMonitorMode,
        setWallTvMode: (mode: TvScreenMode) =>
          activityDirector.setWallTvMode(mode, activityCallbacks),
        triggerWatchTv: (agent, channel) => this.submitWatchTvAction(agent, channel),
        triggerSofaGaming: (agent, game) => this.submitSofaGamingAction(agent, game),
        triggerClothesChange: (agent, outfit) => this.submitClothesChangeAction(agent, outfit),
        triggerChangeBedSheets: (agent, palette) => this.submitChangeBedSheetsAction(agent, palette),
        triggerWashingMachineRun: (agent) => this.submitWashingMachineAction(agent),
        triggerBathroomSinkHygiene: (agent, mode) =>
          this.submitBathroomSinkHygieneAction(agent, mode),
        triggerShowerRoutine: (agent) => this.submitShowerAction(agent),
        triggerGymRoutine: (agent) => this.submitGymRoutineAction(agent),
        dirtyHamperCount: activityDirector.dirtyHamperItems?.length ?? 0,
        currentBedSheetPalette: activityDirector.bedSheetCurrentPalette ?? 'plum',
        washerCyclePhase: activityDirector.washerCyclePhase ?? 'idle',
      })
    ) {
      return true;
    }

    // 2. Upstairs Toilet as Kandy -> Random / Poo / Pee
    if (clickedObj.def.defId === 'toilet' && activeAgent.id === 'kandy') {
      const queueToilet = (mode: 'random' | 'poo' | 'pee', label: string) => {
        this.submitManualAction({
          channel: 'kandy',
          ownerLabel: 'Kandy',
          label,
          agentIds: ['kandy'],
          dedupeKey: `kandy:toilet:${mode}`,
          canRunNow: () =>
            this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isKandyOnToilet,
          execute: () =>
            activityDirector.triggerKandyToilet(
              navGrid,
              worldRegistry,
              agentById,
              agents,
              activityCallbacks,
              mode
            ),
        });
      };
      hud.showActionMenu(e.clientX, e.clientY, '🚽 Bathroom Toilet Routine', [
        {
          label: '🚽 Use Toilet (50/50 Poo or Pee)',
          onClick: () => queueToilet('random', '🚽 Use Toilet'),
        },
        {
          label: '🧻 Sit for Poo (Trousers, Wipe, Flush & Wash)',
          onClick: () => queueToilet('poo', '🧻 Sit for Poo'),
        },
        {
          label: '💧 Stand & Pee (3s Stream, Flush & Wash)',
          onClick: () => queueToilet('pee', '💧 Stand & Pee'),
        },
      ]);
      return true;
    }

    // 3. Bathroom Sink & Mirror as Queen Rani -> Magic Mirror (Lacey Reveal!)
    if (clickedObj.def.defId === 'bathroom_sink' && activeAgent.id === 'rani') {
      hud.showActionMenu(e.clientX, e.clientY, '🪞 Magic Bathroom Mirror', [
        {
          label: '👑 Ask Magic Mirror "Who’s the Prettiest?" (Lacey Reveal!)',
          onClick: () => {
            this.submitManualAction({
              channel: 'rani',
              ownerLabel: 'Queen Rani',
              label: '🪞 Magic Bathroom Mirror',
              agentIds: ['rani'],
              dedupeKey: 'rani:magic_mirror',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.rani) &&
                !activityDirector.isRaniMagicMirrorActive &&
                !activityDirector.isDoorServiceActive &&
                activityDirector.kandyToiletPhase !== 'to_sink' &&
                activityDirector.kandyToiletPhase !== 'washing_hands' &&
                activityDirector.kandyToiletPhase !== 'turning_tap_off' &&
                activityDirector.sinkHygienePhase === 'idle' &&
                activityDirector.showerPhase === 'idle',
              execute: () =>
                activityDirector.triggerRaniMagicMirror(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🪞 Queen Rani is strutting upstairs to ask the Magic Mirror!',
            });
          },
        },
      ]);
      return true;
    }

    // 4. Upstairs Toilet as Raja -> Toilet Paper Unravel Prank
    if (clickedObj.def.defId === 'toilet' && activeAgent.id === 'raja') {
      hud.showActionMenu(e.clientX, e.clientY, '🧻 Bathroom Toilet Roll', [
        {
          label: '🧻 Unravel Toilet Paper Snowstorm!! (Raja Prank)',
          onClick: () => {
            this.submitManualAction({
              channel: 'raja',
              ownerLabel: 'Raja',
              label: '🧻 Unravel Toilet Roll',
              agentIds: ['raja'],
              dedupeKey: 'raja:tp_prank',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.raja) &&
                !activityDirector.isRajaTpPrankActive &&
                !(
                  agentById.kandy.floor === 1 &&
                  agentById.kandy.currentRoom === 'bathroom'
                ),
              execute: () =>
                activityDirector.triggerRajaToiletPaper(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🧻 Raja is sneaking upstairs to unravel the toilet roll!',
            });
          },
        },
      ]);
      return true;
    }

    // 5. Living Room Coffee Table as Kandy or Raja -> Red Laser Pointer Frenzy + Slots
    if (
      clickedObj.def.defId === 'rustic_iron_coffee_table' &&
      (activeAgent.id === 'kandy' || activeAgent.id === 'raja')
    ) {
      const tableSlots = worldRegistry.resolveSlots(clickedObj, activeAgent.species);
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = [
        {
          label: '🔴 Red Laser Pointer Frenzy with Raja!',
          onClick: () => {
            this.submitManualAction({
              channel: 'kandy',
              ownerLabel: 'Kandy & Raja',
              label: '🔴 Red Laser Pointer Frenzy',
              agentIds: ['kandy', 'raja'],
              dedupeKey: 'laser_frenzy',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.kandy) &&
                this.isAgentFreeForManualCommand(agentById.raja) &&
                !activityDirector.isRajaLaserFrenzyActive,
              execute: () =>
                activityDirector.triggerRajaLaserFrenzy(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  true
                ),
              immediateToast: '🔴 Red laser dot active — watch Raja crouch, wiggle & pounce!',
            });
          },
        },
        ...tableSlots.map((slot) => {
          const occ = getSlotOccupant(slot, agents, activeAgent.id, true);
          return {
            label: occ ? `${slot.label} (Queue after ${occ.displayName})` : slot.label,
            onClick: () =>
              this.queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
          };
        }),
      ];
      hud.showActionMenu(e.clientX, e.clientY, '🪵 Living Room Coffee Table', actions);
      return true;
    }

    // 6. Kitchen Counter as Kandy -> Full Coffee Routine
    if (clickedObj.def.defId === 'kitchen_right_return' && activeAgent.id === 'kandy') {
      const queueCoffee = (loc: 'kitchen' | 'living_room' | undefined, label: string) => {
        this.submitManualAction({
          channel: 'kandy',
          ownerLabel: 'Kandy',
          label,
          agentIds: ['kandy'],
          dedupeKey: `kandy:coffee:${loc ?? 'random'}`,
          canRunNow: () =>
            this.isAgentFreeForManualCommand(agentById.kandy) &&
            !activityDirector.isKandyMakingCoffee,
          execute: () =>
            activityDirector.triggerKandyCoffeeRoutine(
              navGrid,
              worldRegistry,
              agentById,
              agents,
              activityCallbacks,
              loc
            ),
        });
      };
      hud.showActionMenu(e.clientX, e.clientY, '☕ Kitchen Kettle & Coffee Break', [
        {
          label: '☕ Make Coffee (Random Kitchen or Living Room)',
          onClick: () => queueCoffee(undefined, '☕ Make Coffee'),
        },
        {
          label: '🫖 Make Coffee & Drink in Kitchen (12s)',
          onClick: () => queueCoffee('kitchen', '🫖 Coffee in Kitchen'),
        },
        {
          label: '🛋️ Make Coffee & Drink on Sofa / Armchair (12s)',
          onClick: () => queueCoffee('living_room', '🛋️ Coffee in Living Room'),
        },
        {
          label: '🍳 Make Breakfast (50/50 Cereal or Cooked)',
          onClick: () =>
            this.submitManualAction({
              channel: 'kandy',
              ownerLabel: 'Kandy',
              label: '🍳 Make Breakfast (50/50)',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:breakfast:random',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyBreakfast(
                  undefined,
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🍳 Kandy is heading to the Fridge to make breakfast!',
            }),
        },
        {
          label: '🥪 Make Lunch (Ham/Cheese Sandwich & Coffee)',
          onClick: () =>
            this.submitManualAction({
              channel: 'kandy',
              ownerLabel: 'Kandy',
              label: '🥪 Make Lunch (50/50)',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:lunch:random',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyLunch(
                  undefined,
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🥪 Kandy is heading to the Fridge to make a lunch sandwich & coffee!',
            }),
        },
        {
          label: '🍗 Make Roast Chicken & Veg Dinner (Oven)',
          onClick: () =>
            this.submitManualAction({
              channel: 'kandy',
              ownerLabel: 'Kandy',
              label: '🍗 Roast Chicken Dinner',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:dinner:roast',
              canRunNow: () =>
                this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyDinner(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🍗 Kandy is prepping chicken & veg for the oven!',
            }),
        },
      ]);
      return true;
    }

    // 6a. Kitchen Cooker / Hob, Sink & Washer, or Fridge -> Washer for all humans + Breakfast & Sink Dishes for Kandy!
    if (
      (clickedObj.def.defId === 'kitchen_sink_washer_run' && activeAgent.species === 'human') ||
      ((clickedObj.def.defId === 'kitchen_cooker_run' ||
        clickedObj.def.defId === 'photo_fridge_freezer' ||
        clickedObj.def.defId === 'fridge') &&
        activeAgent.id === 'kandy')
    ) {
      const queueMeal = (kind: 'cereal_breakfast' | 'cooked_breakfast' | undefined, label: string) => {
        this.submitManualAction({
          channel: 'kandy',
          ownerLabel: 'Kandy',
          label,
          agentIds: ['kandy'],
          dedupeKey: `kandy:breakfast:${kind ?? 'random'}`,
          canRunNow: () =>
            this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isMealActive,
          execute: () =>
            activityDirector.triggerKandyBreakfast(
              kind,
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks
            ),
          immediateToast: `${label} — Kandy is starting breakfast!`,
        });
      };
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = [];
      if (clickedObj.def.defId === 'kitchen_sink_washer_run') {
        const wPhase = activityDirector.washerCyclePhase;
        const hamperCount = activityDirector.dirtyHamperItems.length;
        actions.push({
          label:
            wPhase === 'done'
              ? '🫧 Decant Clean Washing → Bedroom Dresser'
              : wPhase === 'washing' || wPhase === 'spin'
                ? `🌀 Washing Machine Running (${wPhase === 'spin' ? 'Spin Dry!' : 'Washing Suds'})`
                : hamperCount > 0
                  ? `🧺 Collect Hamper & Run Washing Machine (${hamperCount} item${hamperCount === 1 ? '' : 's'})`
                  : '🫧 Run a Load in Washing Machine',
          disabled: wPhase === 'washing' || wPhase === 'spin',
          onClick: () => this.submitWashingMachineAction(activeAgent),
        });
        if (activeAgent.id === 'kandy') {
          const dirtyCount = activityDirector.dirtySinkItems.length;
          actions.push({
            label:
              dirtyCount > 0
                ? `🫧 Wash Dirty Kitchen Dishes (${dirtyCount} in sink)`
                : '🫧 Kitchen Sink is Sparkling Clean',
            disabled: dirtyCount === 0,
            onClick: () =>
              this.submitManualAction({
                channel: 'kandy',
                ownerLabel: 'Kandy',
                label: '🫧 Wash Sink Dishes',
                agentIds: ['kandy'],
                dedupeKey: 'kandy:sink_wash',
                evaluate: () => {
                  if (activityDirector.dirtySinkItems.length === 0) return 'drop';
                  return this.isAgentFreeForManualCommand(agentById.kandy) &&
                    !activityDirector.isSinkWashActive
                    ? 'ready'
                    : 'wait';
                },
                execute: () =>
                  activityDirector.triggerKandySinkWashUp(
                    navGrid,
                    worldRegistry,
                    activityAgents,
                    agents,
                    activityCallbacks
                  ),
                immediateToast: '🫧 Kandy is washing up the dishes in the Kitchen Sink!',
              }),
          });
        }
      }
      if (activeAgent.id === 'kandy') {
        actions.push(
          { label: '🍳 Make Breakfast (50/50)', onClick: () => queueMeal(undefined, '🍳 Make Breakfast (50/50)') },
          { label: '🥣 Make Cereal Breakfast', onClick: () => queueMeal('cereal_breakfast', '🥣 Cereal Breakfast') },
          { label: '🍳 Make Cooked Breakfast', onClick: () => queueMeal('cooked_breakfast', '🍳 Cooked Breakfast') },
          {
            label: '🥪 Make Lunch (50/50 Sandwich & Coffee)',
            onClick: () =>
              this.submitManualAction({
                channel: 'kandy',
                ownerLabel: 'Kandy',
                label: '🥪 Make Lunch (50/50)',
                agentIds: ['kandy'],
                dedupeKey: 'kandy:lunch:random',
                canRunNow: () =>
                  this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isMealActive,
                execute: () =>
                  activityDirector.triggerKandyLunch(
                    undefined,
                    navGrid,
                    worldRegistry,
                    activityAgents,
                    agents,
                    activityCallbacks
                  ),
                immediateToast: '🥪 Kandy is making a sandwich & coffee for lunch!',
              }),
          },
          {
            label: '🍗 Make Roast Chicken & Veg Dinner (Oven)',
            onClick: () =>
              this.submitManualAction({
                channel: 'kandy',
                ownerLabel: 'Kandy',
                label: '🍗 Roast Chicken Dinner',
                agentIds: ['kandy'],
                dedupeKey: 'kandy:dinner:roast',
                canRunNow: () =>
                  this.isAgentFreeForManualCommand(agentById.kandy) && !activityDirector.isMealActive,
                execute: () =>
                  activityDirector.triggerKandyDinner(
                    navGrid,
                    worldRegistry,
                    activityAgents,
                    agents,
                    activityCallbacks
                  ),
                immediateToast: '🍗 Kandy is prepping chicken & vegetables for the oven!',
              }),
          }
        );
      }
      const slots = worldRegistry.resolveSlots(clickedObj, activeAgent.species);
      for (const slot of slots) {
        const occupant = getSlotOccupant(slot, agents, activeAgent.id, true);
        actions.push({
          label: occupant ? `${slot.label} (Occupied by ${occupant.displayName})` : slot.label,
          disabled: Boolean(occupant),
          onClick: () =>
            this.queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
        });
      }
      hud.showActionMenu(
        e.clientX,
        e.clientY,
        clickedObj.def.defId === 'kitchen_sink_washer_run'
          ? '🫧 Kitchen Sink & Washing Up'
          : clickedObj.def.defId === 'photo_fridge_freezer' || clickedObj.def.defId === 'fridge'
            ? '🧊 Fridge & Daily Meals'
            : '🔥 Fitted Kitchen Oven, Hob & Cupboards',
        actions
      );
      return true;
    }

    // 6b. Living Room 2-Player Arcade Machine (1P solo or 2P co-op/vs human play!)
    if (clickedObj.def.defId === 'arcade_machine' && activeAgent.species === 'human') {
      const otherHuman =
        agents.find((a) => a !== activeAgent && a.species === 'human' && !a.isOutdoors) ?? null;
      const queueArcade = (partner: CharacterAgent | null, label: string) => {
        const agentIds: HouseholdCharacterId[] = [activeAgent.id as HouseholdCharacterId];
        if (partner && partner.id in agentById) {
          agentIds.push(partner.id as HouseholdCharacterId);
        }
        this.submitManualAction({
          channel: activeAgent.id,
          ownerLabel: activeAgent.displayName,
          label,
          agentIds,
          dedupeKey: `arcade:${activeAgent.id}:${partner?.id ?? '1p'}`,
          canRunNow: () =>
            this.isAgentFreeForManualCommand(activeAgent) &&
            (!partner || this.isAgentFreeForManualCommand(partner)) &&
            !activityDirector.isArcadeGameActive,
          execute: () =>
            activityDirector.triggerArcadeGame(
              activeAgent,
              partner,
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks
            ),
          immediateToast: partner
            ? `🕹️ ${activeAgent.displayName} & ${partner.displayName} are heading to the 2P Arcade Machine!`
            : `🕹️ ${activeAgent.displayName} is heading over to play the Arcade Machine!`,
          droppedToast: '🕹️ Arcade Machine stayed busy — command cleared.',
        });
      };

      const actions: Array<{ label: string; onClick: () => void }> = [
        {
          label: '🕹️ Play 1-Player Arcade',
          onClick: () => queueArcade(null, '🕹️ Play 1P Arcade'),
        },
      ];
      if (otherHuman) {
        actions.push({
          label: `🕹️ Play 2-Player Arcade with ${otherHuman.displayName}`,
          onClick: () => queueArcade(otherHuman, `🕹️ 2P Arcade with ${otherHuman.displayName}`),
        });
      }
      hud.showActionMenu(e.clientX, e.clientY, '🕹️ 2-Player Retro Arcade Machine', actions);
      return true;
    }

    // 6c. White & Oak Bookshelf (Comics, IT Manuals & Sport Books — resumable reading!)
    if (clickedObj.def.defId === 'white_oak_bookshelf' && activeAgent.species === 'human') {
      const queueRead = (genre: 'comic_book' | 'it_manual' | 'sport_book', label: string) => {
        this.submitManualAction({
          channel: activeAgent.id,
          ownerLabel: activeAgent.displayName,
          label,
          agentIds: [activeAgent.id as HouseholdCharacterId],
          dedupeKey: `read:${activeAgent.id}:${genre}`,
          canRunNow: () =>
            this.isAgentFreeForManualCommand(activeAgent) &&
            !activityDirector.isReadingBookActive,
          execute: () =>
            activityDirector.triggerReadingBook(
              activeAgent,
              genre,
              navGrid,
              worldRegistry,
              activityAgents,
              agents,
              activityCallbacks
            ),
          immediateToast: `${label} — ${activeAgent.displayName} is picking a book from the shelf!`,
          droppedToast: '📚 No free reading seat right now — command cleared.',
        });
      };
      hud.showActionMenu(e.clientX, e.clientY, '📚 White & Oak Bookshelf', [
        { label: '💥 Read a Comic Book', onClick: () => queueRead('comic_book', '💥 Read Comic Book') },
        { label: '💻 Read an IT Manual', onClick: () => queueRead('it_manual', '💻 Read IT Manual') },
        { label: '⚽ Read a Sport Book', onClick: () => queueRead('sport_book', '⚽ Read Sport Book') },
      ]);
      return true;
    }

    // 6d. Marvel Collector's Baker's Rack as Kandy -> Play Meta Quest VR Headset + Admire Collection!
    if (clickedObj.def.defId === 'marvel_bakers_rack' && activeAgent.id === 'kandy') {
      const gearIntact =
        propManager.getById('bakers_rack_vr_headset')?.status === 'on_surface' &&
        propManager.getById('bakers_rack_vr_ctrl_left')?.status === 'on_surface' &&
        propManager.getById('bakers_rack_vr_ctrl_right')?.status === 'on_surface' &&
        !propManager.isPropSuppressed('bakers_rack_vr_headset');
      const rackSlots = worldRegistry.resolveSlots(clickedObj, 'human');
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> = [
        {
          label: gearIntact
            ? '🥽 Play Meta Quest VR Headset (Living Room)'
            : '🥽 Meta Quest VR (Needs Tidying / In Use)',
          disabled: !gearIntact,
          onClick: () =>
            this.submitManualAction({
              channel: 'kandy',
              ownerLabel: 'Kandy',
              label: '🥽 Play Meta Quest VR',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:vr_play',
              evaluate: () => {
                const stillIntact =
                  propManager.getById('bakers_rack_vr_headset')?.status === 'on_surface' &&
                  propManager.getById('bakers_rack_vr_ctrl_left')?.status === 'on_surface' &&
                  propManager.getById('bakers_rack_vr_ctrl_right')?.status === 'on_surface' &&
                  !propManager.isPropSuppressed('bakers_rack_vr_headset') &&
                  !propManager.isPropSuppressed('bakers_rack_vr_ctrl_left') &&
                  !propManager.isPropSuppressed('bakers_rack_vr_ctrl_right');
                if (!stillIntact) return 'drop';
                return this.isAgentFreeForManualCommand(agentById.kandy) &&
                  !activityDirector.isKandyPlayingVr
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerKandyVrGameplay(
                  navGrid,
                  worldRegistry,
                  propManager,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🥽 Kandy is grabbing the Meta Quest VR headset from Shelf 2!',
              droppedToast: '🥽 VR gear was knocked off the Baker’s Rack — Kandy will tidy it first!',
            }),
        },
        ...rackSlots.map((slot) => ({
          label: slot.label,
          onClick: () =>
            this.queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
        })),
      ];
      hud.showActionMenu(e.clientX, e.clientY, "🦸 Marvel Collector's Baker's Rack", actions);
      return true;
    }

    // 7. Kitchen Cat Bowls -> Regular slots + Trigger Ginger Intruder Raid
    if (clickedObj.def.defId === 'pet_bowls') {
      const bowlSlots = worldRegistry.resolveSlots(clickedObj, activeAgent.species);
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> =
        bowlSlots.map((slot) => {
          const occ = getSlotOccupant(slot, agents, activeAgent.id, true);
          return {
            label: occ ? `${slot.label} (Queue after ${occ.displayName})` : slot.label,
            onClick: () =>
              this.queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
          };
        });
      actions.push({
        label: '🚨 Trigger Ginger Intruder Raid (Officer Billie!)',
        onClick: () => {
          this.submitManualAction({
            channel: 'billie',
            ownerLabel: 'Officer Billie',
            label: '🚨 Ginger Intruder Raid',
            agentIds: ['billie'],
            dedupeKey: 'ginger_intruder',
            canRunNow: () =>
              this.isAgentFreeForManualCommand(agentById.billie) &&
              !activityDirector.isGingerIntruderActive,
            execute: () =>
              activityDirector.triggerGingerIntruder(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks
              ),
            immediateToast: '🐱 Ginger Intruder sneaking toward the Kitchen cat flap!',
          });
        },
      });
      hud.showActionMenu(e.clientX, e.clientY, '🥣 Cat Food & Water Bowls', actions);
      return true;
    }

    // 8. Milo's Brown Teddy Bear as Milo -> Cheeky Living Room Teddy Routine
    if (clickedObj.def.defId === 'milo_teddy' && activeAgent.id === 'milo') {
      const teddySlots = worldRegistry.resolveSlots(clickedObj, 'dog');
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> =
        teddySlots.map((slot) => ({
          label: slot.label,
          onClick: () =>
            this.queueDirectSlotAction(activeAgent, slot.objectId, slot.slotId, slot.label),
        }));
      actions.push({
        label: '😈 Take Mr. Teddy to Living Room Center (5s!)',
        onClick: () => {
          this.submitManualAction({
            channel: 'milo',
            ownerLabel: 'Milo',
            label: '🧸 Mr. Teddy in Living Room',
            agentIds: ['milo'],
            dedupeKey: 'milo:teddy',
            evaluate: () => {
              if (!activityDirector.hasToyInWorldOrActiveRoutine('milo_teddy', worldRegistry)) {
                return 'drop';
              }
              return this.isAgentFreeForManualCommand(agentById.milo) &&
                !activityDirector.isMiloTeddyRoutineActive &&
                !(
                  agentById.kandy.floor === 0 &&
                  agentById.kandy.currentRoom === 'living_room'
                )
                ? 'ready'
                : 'wait';
            },
            execute: () =>
              activityDirector.triggerMiloTeddyRoutine(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks,
                true
              ),
            immediateToast: '🧸 Milo is sneaking Mr. Teddy to the center of the Living Room!',
          });
        },
      });
      hud.showActionMenu(e.clientX, e.clientY, "🧸 Milo's Brown Teddy Bear", actions);
      return true;
    }

    // 9. Milo's Rainbow Tug Rope -> Play Tug-of-War or Pinch!
    if (clickedObj.def.defId === 'milo_tug_rope') {
      const actions: Array<{ label: string; onClick: () => void }> = [
        {
          label: '🌈 Milo: Play Rainbow Tug-of-War! (Asks Nearest Cat)',
          onClick: () => {
            this.submitManualAction({
              channel: 'milo',
              ownerLabel: 'Milo',
              label: '🌈 Rainbow Tug-of-War',
              agentIds: ['milo'],
              dedupeKey: 'milo:tug_rope',
              evaluate: () => {
                if (!activityDirector.hasToyInWorldOrActiveRoutine('milo_tug_rope', worldRegistry)) {
                  return 'drop';
                }
                return this.isAgentFreeForManualCommand(agentById.milo) &&
                  !activityDirector.isMiloTugActive
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerMiloTugRope(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { allowNapping: true }
                ),
              immediateToast: '🌈 Milo is fetching his rainbow tug rope!',
            });
          },
        },
      ];
      if (activeAgent.id !== 'milo') {
        const pickupSlot = worldRegistry
          .resolveSlots(clickedObj, activeAgent.species)
          .find(
            (s) => s.slotId === 'pickup_milo_tug_rope' || s.slotId === 'cat_pickup_milo_tug_rope'
          );
        if (pickupSlot) {
          actions.push({
            label: pickupSlot.label,
            onClick: () =>
              this.queueDirectSlotAction(
                activeAgent,
                pickupSlot.objectId,
                pickupSlot.slotId,
                pickupSlot.label
              ),
          });
        }
      }
      hud.showActionMenu(e.clientX, e.clientY, "🌈 Milo's Rainbow Tug Rope", actions);
      return true;
    }

    // 10. V2.58 Cat Feather Stick Toy -> ONLY Kandy or Milo may pick it up & wave it for the cats!
    if (clickedObj.def.defId === 'cat_feather_wand') {
      const actions: Array<{ label: string; onClick: () => void }> = [
        {
          label: '👓 Kandy: Tease Nearest Cat w/ Feather Stick! 🪶',
          onClick: () =>
            this.queueDirectSlotAction(
              agentById.kandy,
              clickedObj.instanceId,
              'play_feather_wand',
              '🪶 Kandy Tease Cat w/ Feather Stick'
            ),
        },
        {
          label: '🎀 Milo: Wave Feather Stick in Mouth! 🪶',
          onClick: () =>
            this.queueDirectSlotAction(
              agentById.milo,
              clickedObj.instanceId,
              'play_feather_wand',
              '🪶 Milo Wave Feather Stick'
            ),
        },
      ];
      hud.showActionMenu(e.clientX, e.clientY, '🪶 Cat Feather Stick Toy (Kandy or Milo)', actions);
      return true;
    }

    void setSceneCallbacks;
    void petDirector;
    void propManager;
    void dollhouse;
    return false;
  }

  private raycastWallTv(): { distance: number } | null {
    const tvMesh = this.deps.dollhouse.getWallTvScreenMesh?.();
    if (!tvMesh || !isSubtreeVisible(tvMesh)) return null;
    this.raycaster.setFromCamera(this.pointerNDC, this.deps.cameraRig.camera);
    const hits = this.raycaster.intersectObject(tvMesh, false);
    if (hits.length === 0) return null;
    return { distance: hits[0].distance };
  }

  private submitWatchTvAction(agent: CharacterAgent, channel?: TvChannelKind): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    const chLabel = channel ? TV_MODE_LABELS[channel] : 'TV';
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label: `📺 Watch ${chLabel}`,
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:watch_tv:${channel ?? 'random'}`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.tvWatchPhase === 'idle' &&
        activityDirector.sofaGamingPhase === 'idle',
      execute: () =>
        activityDirector.triggerWatchTv(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          channel,
          agent
        ),
      immediateToast: `📺 ${agent.displayName} is heading to the Navy Sofa to watch ${chLabel}!`,
    });
  }

  private submitSofaGamingAction(agent: CharacterAgent, gameKind?: SofaGameKind): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    const gLabel = gameKind ? TV_MODE_LABELS[gameKind].replace(' (Console)', '') : 'Console Game';
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label: `🎮 Play ${gLabel}`,
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:sofa_gaming:${gameKind ?? 'random'}`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.sofaGamingPhase === 'idle' &&
        activityDirector.tvWatchPhase === 'idle',
      execute: () =>
        activityDirector.triggerSofaGaming(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          gameKind,
          agent
        ),
      immediateToast: `🎮 ${agent.displayName} is grabbing a controller for ${gLabel}!`,
    });
  }

  private submitClothesChangeAction(agent: CharacterAgent, targetOutfit?: HumanOutfitId): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    const label = targetOutfit
      ? `${HUMAN_OUTFITS[targetOutfit].emoji} Change → ${HUMAN_OUTFITS[targetOutfit].shortLabel}`
      : '👕 Change Clothes (Wardrobe)';
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label,
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:wardrobe_change:${targetOutfit ?? 'random'}`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.wardrobeChangePhase === 'idle',
      execute: () =>
        activityDirector.triggerClothesChange(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          targetOutfit,
          agent,
          this.deps.getTimeOfDay?.() ?? 'afternoon'
        ),
      immediateToast: `👕 ${agent.displayName} is heading upstairs to the Wardrobe to change clothes!`,
    });
  }

  private submitChangeBedSheetsAction(
    agent: CharacterAgent,
    targetPalette?: import('../render/models/bedroomSuite').BedSheetPaletteId
  ): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label: '🛏️ Change Bed Sheets',
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:bed_sheets:${targetPalette ?? 'next'}`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) && activityDirector.bedSheetPhase === 'idle',
      execute: () =>
        activityDirector.triggerChangeBedSheets(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          targetPalette,
          agent
        ),
      immediateToast: `🛏️ ${agent.displayName} is heading upstairs to change the bed sheets!`,
    });
  }

  private submitWashingMachineAction(agent: CharacterAgent): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    const isDone = activityDirector.washerCyclePhase === 'done';
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label: isDone ? '🫧 Decant Clean Washing' : '🫧 Do Laundry (Washing Machine)',
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:washing_machine`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.laundryRunPhase === 'idle' &&
        activityDirector.washerCyclePhase !== 'washing' &&
        activityDirector.washerCyclePhase !== 'spin',
      execute: () =>
        activityDirector.triggerWashingMachineRun(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          agent,
          true
        ),
      immediateToast: isDone
        ? `🫧 ${agent.displayName} is decanting the clean washing for the Bedroom Dresser!`
        : `🧺 ${agent.displayName} is collecting the laundry for the Washing Machine!`,
    });
  }

  private submitBathroomSinkHygieneAction(
    agent: CharacterAgent,
    mode: 'wash_face' | 'brush_teeth' | 'both'
  ): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    const label =
      mode === 'wash_face'
        ? '💦 Wash Face'
        : mode === 'brush_teeth'
          ? '🪥 Brush Teeth'
          : '🧼 Wash Face & Brush Teeth';
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label,
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:bathroom_sink_hygiene:${mode}`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.sinkHygienePhase === 'idle' &&
        activityDirector.showerPhase === 'idle' &&
        !activityDirector.isKandyOnToilet &&
        !activityDirector.isRaniMagicMirrorActive,
      execute: () =>
        activityDirector.triggerBathroomSinkHygiene(
          mode,
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          agent
        ),
      immediateToast: `${label} — ${agent.displayName} is heading to the Bathroom Sink!`,
    });
  }

  private submitShowerAction(agent: CharacterAgent): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label: '🚿 Take a Hot Shower',
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:over_bath_shower`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.showerPhase === 'idle' &&
        activityDirector.sinkHygienePhase === 'idle' &&
        !activityDirector.isKandyOnToilet &&
        !activityDirector.isRaniMagicMirrorActive,
      execute: () =>
        activityDirector.triggerShowerRoutine(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          { actor: agent }
        ),
      immediateToast: `🚿 ${agent.displayName} is heading upstairs for a hot over-bath shower!`,
    });
  }

  private submitGymRoutineAction(agent: CharacterAgent): void {
    const { navGrid, worldRegistry, activityAgents, agents, activityDirector, activityCallbacks } =
      this.deps;
    this.submitManualAction({
      channel: agent.id as HouseholdCharacterId,
      ownerLabel: agent.displayName,
      label: '🏋️ Spare Room Gym & Shower Routine',
      agentIds: [agent.id as HouseholdCharacterId],
      dedupeKey: `${agent.id}:spare_room_gym`,
      canRunNow: () =>
        this.isAgentFreeForManualCommand(agent) &&
        activityDirector.gymPhase === 'idle' &&
        activityDirector.showerPhase === 'idle',
      execute: () =>
        activityDirector.triggerGymRoutine(
          navGrid,
          worldRegistry,
          activityAgents,
          agents,
          activityCallbacks,
          { actor: agent, force: true }
        ),
      immediateToast: `🏋️ ${agent.displayName} is changing into gym shorts for a Bedroom 2 Pilates & Weights session!`,
    });
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const {
      toggleBuildMode,
      buildTool,
      replaySession,
      setSceneDirector,
      setSceneCallbacks,
      dollhouse,
      cameraRig,
      hud,
    } = this.deps;

    const key = e.key.toLowerCase();
    if (key === 'escape' && this.deps.isRigInspectorOpen?.()) {
      this.deps.closeRigInspector?.();
      return;
    }
    if (this.deps.isRigInspectorOpen?.()) {
      return;
    }
    if (key === 'escape' && this.deps.isAdminOverlayOpen?.()) {
      this.deps.closeAdminOverlay?.();
      return;
    }
    if (this.deps.isAdminOverlayOpen?.()) {
      return;
    }
    if (key === 'b') {
      toggleBuildMode();
    } else if (key === 'r' && buildTool.active && buildTool.isHoldingAnything) {
      buildTool.rotate90();
    } else if ((key === 'delete' || key === 'backspace') && buildTool.active && buildTool.holdingId) {
      buildTool.deleteHeld();
    } else if (key === 'escape') {
      if (buildTool.isHoldingAnything) {
        buildTool.cancelHold();
      } else if (replaySession.isReplayMode) {
        replaySession.exitReplayMode();
        hud.showToast('● Returned to live simulation!');
      } else if (setSceneDirector.isCameraLocked) {
        setSceneDirector.releaseCamera(setSceneCallbacks);
        hud.showToast('🎥 Camera unlocked — orbit freely while the scene plays!');
      } else if (this.deps.isSimStudioOpen?.()) {
        this.deps.closeSimStudio?.();
      } else {
        hud.hideObjectMenu();
      }
    } else if (key === ' ' && !buildTool.active) {
      e.preventDefault();
      replaySession.togglePlayPause();
    } else if (key === '[' && !buildTool.active) {
      replaySession.stepBack5s();
    } else if (key === ']' && !buildTool.active) {
      replaySession.stepForward5s();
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
  }
}
