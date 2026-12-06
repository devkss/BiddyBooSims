import * as THREE from 'three';
import {
  isInsideHouse,
  tileToWorld,
  worldToTile,
  type FloorIndex,
} from '../config/houseLayout';
import type { CameraRig } from '../render/CameraRig';
import type { CharacterRig, HouseholdCharacterId } from '../render/CharacterRig';
import type { DollhouseScene } from '../render/DollhouseScene';
import type { FurnitureCutawayController } from '../render/FurnitureCutaway';
import type { BuildModeTool } from '../render/BuildModeTool';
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
  getSelectedAgentId: () => HouseholdCharacterId;
  toggleBuildMode: () => void;
}

/**
 * Handles all 3D canvas pointer raycasting, Sims-style object context menus,
 * click-to-walk / manual command guards, keyboard shortcuts, and viewport resize events.
 */
export class WorldInteractionController {
  private readonly deps: WorldInteractionDeps;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private downX = 0;
  private downY = 0;

  constructor(deps: WorldInteractionDeps) {
    this.deps = deps;
    this.bindEvents();
  }

  private updatePointerNDC(e: PointerEvent | MouseEvent): void {
    const rect = this.deps.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastFloor(): { point: THREE.Vector3; floor: FloorIndex } | null {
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
      return { point: hit.point, floor };
    }
    return null;
  }

  private raycastFurnitureHit(): { obj: PlacedObject; hitMjolnirHammer: boolean } | null {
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

  private raycastFurniture(): PlacedObject | null {
    return this.raycastFurnitureHit()?.obj ?? null;
  }

  private raycastExteriorDoor(): 'front' | 'back' | null {
    const { dollhouse, cameraRig } = this.deps;
    const targets = dollhouse.walls.exteriorDoorPickTargets.filter((t) => {
      let cur: THREE.Object3D | null = t;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
    if (targets.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNDC, cameraRig.camera);
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;
    const kind = hits[0].object.userData.exteriorDoor as 'front' | 'back' | undefined;
    return kind ?? null;
  }

  private raycastClickedRani(): boolean {
    const raniRig = this.deps.rigs.get('rani');
    if (!raniRig || !raniRig.root.visible) return false;
    this.raycaster.setFromCamera(this.pointerNDC, this.deps.cameraRig.camera);
    return this.raycaster.intersectObject(raniRig.root, true).length > 0;
  }

  /**
   * Guards manual player click commands against mid-stair, outdoor, mid-jump, or uninterruptible
   * routines, and cleanly tears down any interruptible routine involving `agent` before moving them.
   */
  private prepareAgentForManualCommand(agent: CharacterAgent): boolean {
    const {
      hud,
      activityDirector,
      petDirector,
      agentById,
      activityAgents,
      worldRegistry,
      activityCallbacks,
      navGrid,
    } = this.deps;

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
    petDirector.cancelForAgent(agent.id, agentById.billie, agentById.milo, agentById.raja);
    activityDirector.cancelInterruptibleRoutinesForAgent(
      agent.id as HouseholdCharacterId,
      activityAgents,
      worldRegistry,
      activityCallbacks,
      navGrid
    );
    return true;
  }

  private bindEvents(): void {
    const { renderer, buildTool, host, cameraRig, dollhouse, hud } = this.deps;

    renderer.domElement.addEventListener('pointerdown', (e) => {
      this.downX = e.clientX;
      this.downY = e.clientY;
    });

    renderer.domElement.addEventListener('pointermove', (e) => {
      if (!buildTool.active || !buildTool.isHoldingAnything) return;
      this.updatePointerNDC(e);
      const hit = this.raycastFloor();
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

    renderer.domElement.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    window.addEventListener('keydown', (e) => this.handleKeyDown(e));

    window.addEventListener('resize', () => {
      cameraRig.resize(host.clientWidth, host.clientHeight);
      renderer.setSize(host.clientWidth, host.clientHeight);
    });

    // Keep unused reference guard clean
    void dollhouse;
    void hud;
  }

  private handlePointerUp(e: PointerEvent): void {
    if (e.button !== 0) return;
    const moved = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    if (moved > 6) return;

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

    if (setSceneDirector.isFullCastScene || setSceneDirector.isParticipant(activeAgent.id)) {
      hud.showToast(`🎬 ${setSceneDirector.activeSceneTitle} in progress — enjoy the show!`);
      return;
    }

    if (activityDirector.isRaniWaitingOutside && this.raycastClickedRani()) {
      if (activityDirector.summonKandyToLetRaniIn(navGrid, agentById, agents, activityCallbacks)) {
        const doorLabel = activityDirector.activeRaniDoor === 'back' ? 'Back Door' : 'Front Door';
        hud.showToast(`👑 Kandy is heading to open the ${doorLabel} for Queen Rani!`);
      }
      return;
    }

    // Click Front Door or Kitchen Back Door (w/ Cat Flap!)
    const clickedDoor = this.raycastExteriorDoor();
    if (clickedDoor) {
      if (activityDirector.isRaniWaitingOutside && activityDirector.activeRaniDoor === clickedDoor) {
        if (activityDirector.summonKandyToLetRaniIn(navGrid, agentById, agents, activityCallbacks)) {
          hud.showToast(
            `👑 Kandy is opening the ${clickedDoor === 'back' ? 'Back Door' : 'Front Door'} to let Queen Rani in!`
          );
        }
        return;
      }
      if (
        clickedDoor === 'back' &&
        (activeAgent.id === 'raja' || activeAgent.id === 'billie' || activeAgent.id === 'milo')
      ) {
        if (!this.prepareAgentForManualCommand(activeAgent)) return;
        if (
          activityDirector.triggerCatFlapTrip(
            activeAgent,
            navGrid,
            agentById,
            agents,
            activityCallbacks
          )
        ) {
          hud.showToast(`🚪 ${activeAgent.displayName} is using the Back Door cat flap!`);
        }
        return;
      }
      if (
        activityDirector.triggerRaniDoorService(
          navGrid,
          agentById,
          agents,
          activityCallbacks,
          clickedDoor
        )
      ) {
        hud.showToast(
          clickedDoor === 'back'
            ? '👑 Queen Rani refuses the cat flap — Kandy is opening the Back Door!'
            : '👑 Queen Rani summoned Kandy to open the Front Door!'
        );
        return;
      }
    }

    const furnitureHit = this.raycastFurnitureHit();
    const clickedObj = furnitureHit?.obj ?? null;
    if (clickedObj) {
      if (this.handleFurnitureContextMenu(e, clickedObj, activeAgent)) {
        return;
      }

      const dispatchSlotAction = (
        slot: ReturnType<typeof worldRegistry.resolveSlots>[number]
      ) => {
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
        if (!this.prepareAgentForManualCommand(activeAgent)) return;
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
        if (slot.slotId === 'use_loo' && activeAgent.id === 'kandy') {
          if (
            !activityDirector.triggerKandyToilet(
              navGrid,
              worldRegistry,
              agentById,
              agents,
              activityCallbacks,
              'random'
            )
          ) {
            hud.showToast('Kandy is busy right now!');
          }
          return;
        }
        if (slot.slotId === 'prep_brew' && activeAgent.id === 'kandy') {
          if (
            !activityDirector.triggerKandyBrew(
              navGrid,
              worldRegistry,
              agentById,
              agents,
              activityCallbacks
            )
          ) {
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
    const floorHit = this.raycastFloor();
    if (floorHit) {
      if (!this.prepareAgentForManualCommand(activeAgent)) return;
      const tile = worldToTile(floorHit.point.x, floorHit.point.z, floorHit.floor);
      if (activeAgent.walkToTile(navGrid, tile, `Walking to floor ${tile.floor + 1}`, agents)) {
        dollhouse.showMoveMarker(tileToWorld(tile.x, tile.z, tile.floor));
      }
    }

    void petDirector;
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
              dollhouse.showMoveMarker(
                tileToWorld(clickedObj.x, clickedObj.z + 1, clickedObj.floor)
              );
              hud.showToast(
                `${scene.icon} ${scene.title} — everyone is gathering in the Living Room!`
              );
            } else {
              hud.showToast('Set Scene cannot start right now — try again in a moment!');
            }
          },
        }));

      if (activeAgent.species === 'cat') {
        const catSlot = worldRegistry.resolveSlots(clickedObj, 'cat')[0];
        if (catSlot) {
          actions.push({
            label: catSlot.label,
            onClick: () => {
              if (!this.prepareAgentForManualCommand(activeAgent)) return;
              if (activeAgent.goToSlot(navGrid, catSlot, agents)) {
                dollhouse.showMoveMarker(
                  tileToWorld(
                    catSlot.approachTile.x,
                    catSlot.approachTile.z,
                    catSlot.approachTile.floor
                  )
                );
              }
            },
          });
        }
      }

      hud.showActionMenu(e.clientX, e.clientY, "🔨 Thor's Hammer — Set Scenes", actions);
      return true;
    }

    // 2. Upstairs Toilet as Kandy -> Random / Poo / Pee
    if (clickedObj.def.defId === 'toilet' && activeAgent.id === 'kandy') {
      hud.showActionMenu(e.clientX, e.clientY, '🚽 Bathroom Toilet Routine', [
        {
          label: '🚽 Use Toilet (50/50 Poo or Pee)',
          onClick: () => {
            if (
              !activityDirector.triggerKandyToilet(
                navGrid,
                worldRegistry,
                agentById,
                agents,
                activityCallbacks,
                'random'
              )
            ) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '🧻 Sit for Poo (Trousers, Wipe, Flush & Wash)',
          onClick: () => {
            if (
              !activityDirector.triggerKandyToilet(
                navGrid,
                worldRegistry,
                agentById,
                agents,
                activityCallbacks,
                'poo'
              )
            ) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '💧 Stand & Pee (3s Stream, Flush & Wash)',
          onClick: () => {
            if (
              !activityDirector.triggerKandyToilet(
                navGrid,
                worldRegistry,
                agentById,
                agents,
                activityCallbacks,
                'pee'
              )
            ) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
      ]);
      return true;
    }

    // 3. Bathroom Sink & Mirror as Queen Rani -> Magic Mirror (Lacey Reveal!)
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
      return true;
    }

    // 4. Upstairs Toilet as Raja -> Toilet Paper Unravel Prank
    if (clickedObj.def.defId === 'toilet' && activeAgent.id === 'raja') {
      hud.showActionMenu(e.clientX, e.clientY, '🧻 Bathroom Toilet Roll', [
        {
          label: '🧻 Unravel Toilet Paper Snowstorm!! (Raja Prank)',
          disabled: activityDirector.isRajaTpPrankActive,
          onClick: () => {
            petDirector.cancelPlayChase(agentById.raja, agentById.milo);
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
            } else if (
              agentById.kandy.floor === 1 &&
              agentById.kandy.currentRoom === 'bathroom'
            ) {
              hud.showToast('👀 Raja waits until Kandy leaves the Bathroom first!');
            } else {
              hud.showToast('Raja is busy right now!');
            }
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
          disabled: activityDirector.isRajaLaserFrenzyActive,
          onClick: () => {
            petDirector.cancelPlayChase(agentById.raja, agentById.milo);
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
              if (!this.prepareAgentForManualCommand(activeAgent)) return;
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
      return true;
    }

    // 6. Kitchen Counter as Kandy -> Full Coffee Routine
    if (clickedObj.def.defId === 'kitchen_right_return' && activeAgent.id === 'kandy') {
      hud.showActionMenu(e.clientX, e.clientY, '☕ Kitchen Kettle & Coffee Break', [
        {
          label: '☕ Make Coffee (Random Kitchen or Living Room)',
          onClick: () => {
            if (
              !activityDirector.triggerKandyCoffeeRoutine(
                navGrid,
                worldRegistry,
                agentById,
                agents,
                activityCallbacks
              )
            ) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '🫖 Make Coffee & Drink in Kitchen (5s)',
          onClick: () => {
            if (
              !activityDirector.triggerKandyCoffeeRoutine(
                navGrid,
                worldRegistry,
                agentById,
                agents,
                activityCallbacks,
                'kitchen'
              )
            ) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
        {
          label: '🛋️ Make Coffee & Drink on Sofa / Armchair (5s)',
          onClick: () => {
            if (
              !activityDirector.triggerKandyCoffeeRoutine(
                navGrid,
                worldRegistry,
                agentById,
                agents,
                activityCallbacks,
                'living_room'
              )
            ) {
              hud.showToast('Kandy is busy right now!');
            }
          },
        },
      ]);
      return true;
    }

    // 7. Kitchen Cat Bowls -> Regular slots + Trigger Ginger Intruder Raid
    if (clickedObj.def.defId === 'pet_bowls') {
      const bowlSlots = worldRegistry.resolveSlots(clickedObj, activeAgent.species);
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> =
        bowlSlots.map((slot) => {
          const occ = getSlotOccupant(slot, agents, activeAgent.id, true);
          return {
            label: occ ? `${slot.label} (${occ.displayName})` : slot.label,
            disabled: Boolean(occ),
            onClick: () => {
              if (!this.prepareAgentForManualCommand(activeAgent)) return;
              if (activeAgent.goToSlot(navGrid, slot, agents)) {
                dollhouse.showMoveMarker(
                  tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
                );
              }
            },
          };
        });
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
      return true;
    }

    // 8. Milo's Brown Teddy Bear as Milo -> Cheeky Living Room Teddy Routine
    if (clickedObj.def.defId === 'milo_teddy' && activeAgent.id === 'milo') {
      const teddySlots = worldRegistry.resolveSlots(clickedObj, 'dog');
      const actions: Array<{ label: string; onClick: () => void; disabled?: boolean }> =
        teddySlots.map((slot) => ({
          label: slot.label,
          onClick: () => {
            if (!this.prepareAgentForManualCommand(activeAgent)) return;
            if (activeAgent.goToSlot(navGrid, slot, agents)) {
              dollhouse.showMoveMarker(
                tileToWorld(slot.approachTile.x, slot.approachTile.z, slot.approachTile.floor)
              );
            }
          },
        }));
      actions.push({
        label: '😈 Take Mr. Teddy to Living Room Center (5s!)',
        disabled: activityDirector.isMiloTeddyRoutineActive,
        onClick: () => {
          petDirector.cancelPlayChase(agentById.raja, agentById.milo);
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
          } else if (
            agentById.kandy.floor === 0 &&
            agentById.kandy.currentRoom === 'living_room'
          ) {
            hud.showToast(
              '👀 Milo won’t try that while Kandy is in the Living Room! Move Kandy to the Kitchen or Upstairs first!'
            );
          } else {
            hud.showToast('Milo is busy right now!');
          }
        },
      });
      hud.showActionMenu(e.clientX, e.clientY, "🧸 Milo's Brown Teddy Bear", actions);
      return true;
    }

    return false;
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
