import * as THREE from 'three';
import type { SoundEngine } from '../audio/SoundEngine';
import type { SpeechOverlay } from '../dialogue/SpeechOverlay';
import type { CameraRig } from '../render/CameraRig';
import type { CharacterRig, HouseholdCharacterId } from '../render/CharacterRig';
import type { DollhouseScene, FloorViewMode } from '../render/DollhouseScene';
import type { FurnitureCutawayController } from '../render/FurnitureCutaway';
import {
  animateMiloCowerBlanket,
  buildCatFeatherWandMesh,
  setMiloBlanketMode,
} from '../render/models/householdProps';
import {
  updateMasterDoubleBedSheetsMesh,
  updateWashingBasketFillMesh,
} from '../render/models/bedroomSuite';
import { updateWashingMachineMesh } from '../render/models/fittedKitchen';
import { updateGymWeightsRackMesh } from '../render/models/spareRoomGym';
import type { BuildModeTool } from '../render/BuildModeTool';
import type { AnimatedScreenController } from '../render/screens/AnimatedScreenController';
import type { ActorRegistry } from '../sim/ActorRegistry';
import type { CharacterAgent } from '../sim/CharacterAgent';
import { isHumanSeatedAtNearbyPcDesk } from '../sim/pcDeskHelper';
import type { HouseholdActivityDirector } from '../sim/HouseholdActivityDirector';
import type { PetBehaviorDirector } from '../sim/PetBehaviorDirector';
import type {
  ReplayAgentSnapshot,
  ReplayFrame,
  ReplayRecorder,
  ReplayVfxSnapshot,
} from '../sim/ReplayRecorder';
import type { SetSceneCallbacks, SetSceneDirector } from '../sim/SetSceneDirector';
import type { TabletopPropManager } from '../sim/TabletopPropManager';
import type { WorldRegistry } from '../sim/WorldRegistry';
import type { HudController } from '../ui/HudController';
import { ReplayBarController } from '../ui/ReplayBarController';

export interface ReplaySessionDeps {
  host: HTMLElement;
  renderer: THREE.WebGLRenderer;
  dollhouse: DollhouseScene;
  cameraRig: CameraRig;
  furnitureCutaway: FurnitureCutawayController;
  worldRegistry: WorldRegistry;
  furnitureMeshes: Map<string, THREE.Group>;
  buildTool: BuildModeTool;
  propManager: TabletopPropManager;
  speechOverlay: SpeechOverlay;
  soundEngine: SoundEngine;
  hud: HudController;
  replayRecorder: ReplayRecorder;
  petDirector: PetBehaviorDirector;
  activityDirector: HouseholdActivityDirector;
  setSceneDirector: SetSceneDirector;
  setSceneCallbacks: SetSceneCallbacks;
  rigs: Map<HouseholdCharacterId, CharacterRig>;
  gingerRig: CharacterRig;
  agentsById: Record<HouseholdCharacterId, CharacterAgent>;
  gingerAgent: CharacterAgent;
  actorRegistry?: ActorRegistry;
  screenController?: AnimatedScreenController;
  liveVfxState: ReplayVfxSnapshot;
}

/**
 * Encapsulates the 60-second 3D DVR Instant Replay state machine, snapshot capture,
 * rig/VFX playback hydration (`instantSnap` during paused scrubs & Live resume),
 * and ReplayBarController synchronization cleanly outside `main.ts`.
 */
export class ReplaySessionController {
  readonly bar: ReplayBarController;

  private readonly deps: ReplaySessionDeps;
  private replayMode = false;
  private playingReplay = false;
  private replayTimeSec = 0;
  private playbackRate: 0.5 | 1 = 1;
  private sirenWasActiveBeforeReplay = false;
  private replaySnapNextFrame = false;
  private pendingLiveSnap = false;
  private replayFeatherWandMesh: THREE.Group | null = null;

  constructor(deps: ReplaySessionDeps) {
    this.deps = deps;
    this.bar = new ReplayBarController({
      onScrubTo: (targetSec) => this.enterReplayAt(targetSec, false),
      onStepBack5s: () => this.stepBack5s(),
      onTogglePlayPause: () => this.togglePlayPause(),
      onToggleSpeed: () => {
        this.playbackRate = this.playbackRate === 1 ? 0.5 : 1;
      },
      onReturnToLive: () => this.exitReplayMode(),
    });
  }

  get isReplayMode(): boolean {
    return this.replayMode;
  }

  /** Consumes the one-shot Live resume snap flag on the first Live frame after exiting Replay. */
  consumePendingLiveSnap(): boolean {
    const snap = this.pendingLiveSnap;
    this.pendingLiveSnap = false;
    return snap;
  }

  setBarVisible(visible: boolean): void {
    this.bar.setVisible(visible);
  }

  enterReplayAt(targetSec: number, play = false): void {
    const { replayRecorder, setSceneDirector, setSceneCallbacks, soundEngine, hud, speechOverlay } =
      this.deps;
    const bounds = replayRecorder.getTimeBounds();
    if (bounds.durationSec <= 0.05) return;
    if (!this.replayMode) {
      this.replayMode = true;
      // Always unlock any active Set Scene stage camera so Replay keeps 100% free orbit!
      if (setSceneDirector.isCameraLocked) {
        setSceneDirector.releaseCamera(setSceneCallbacks);
      }
      this.sirenWasActiveBeforeReplay = soundEngine.isPoliceSirenActive;
      if (this.sirenWasActiveBeforeReplay) {
        soundEngine.setPoliceSirenActive(false);
      }
      hud.hideObjectMenu();
      speechOverlay.enterReplayMode();
    }
    this.replayTimeSec = Math.max(bounds.minSec, Math.min(bounds.maxSec, targetSec));
    this.playingReplay = play;
    this.replaySnapNextFrame = true;
  }

  exitReplayMode(): void {
    if (!this.replayMode) return;
    const { speechOverlay, propManager, worldRegistry, liveVfxState, activityDirector, soundEngine } =
      this.deps;
    this.replayMode = false;
    this.playingReplay = false;
    this.replaySnapNextFrame = false;
    this.pendingLiveSnap = true;
    speechOverlay.exitReplayMode();
    propManager.update(0, worldRegistry);
    this.deps.dollhouse.setBmwRoofReplayPose(null);
    this.applyVisualVfxSnapshot(liveVfxState, true);
    if (this.sirenWasActiveBeforeReplay && activityDirector.isGingerIntruderActive) {
      soundEngine.setPoliceSirenActive(true);
    }
    this.sirenWasActiveBeforeReplay = false;
  }

  stepBack5s(): void {
    const bounds = this.deps.replayRecorder.getTimeBounds();
    if (bounds.durationSec <= 0.05) {
      this.deps.hud.showToast('⏪ Recording 60s buffer — try again in a second!');
      return;
    }
    const base = this.replayMode ? this.replayTimeSec : bounds.maxSec;
    this.enterReplayAt(Math.max(bounds.minSec, base - 5.0), false);
  }

  stepForward5s(): void {
    if (!this.replayMode) return;
    const bounds = this.deps.replayRecorder.getTimeBounds();
    const target = this.replayTimeSec + 5.0;
    if (target >= bounds.maxSec - 0.15) {
      this.exitReplayMode();
    } else {
      this.enterReplayAt(target, false);
    }
  }

  togglePlayPause(): void {
    const bounds = this.deps.replayRecorder.getTimeBounds();
    if (bounds.durationSec <= 0.05) return;
    if (!this.replayMode) {
      this.enterReplayAt(bounds.maxSec, false);
      this.deps.hud.showToast(
        '⏸ Paused for inspection — drag the slider or press Space to resume!'
      );
      return;
    }
    if (!this.playingReplay && this.replayTimeSec >= bounds.maxSec - 0.12) {
      this.exitReplayMode();
      return;
    }
    this.playingReplay = !this.playingReplay;
  }

  /**
   * Steps & renders a Replay frame if Replay Mode is active.
   * Returns `true` when Replay rendered the frame (caller should return early from `animate()`),
   * or `false` if Live simulation should proceed.
   */
  renderReplayTick(dt: number): boolean {
    if (!this.replayMode) return false;
    const {
      replayRecorder,
      dollhouse,
      rigs,
      gingerRig,
      propManager,
      worldRegistry,
      speechOverlay,
      hud,
      cameraRig,
      furnitureCutaway,
      furnitureMeshes,
      buildTool,
      host,
      renderer,
    } = this.deps;

    const bounds = replayRecorder.getTimeBounds();
    if (this.playingReplay) {
      this.replayTimeSec += dt * this.playbackRate;
      if (this.replayTimeSec >= bounds.maxSec) {
        this.exitReplayMode();
      }
    }
    if (!this.replayMode) return false;

    const frame = replayRecorder.sampleAt(this.replayTimeSec);
    const floorMode = dollhouse.getFloorMode();
    const animDt = this.playingReplay ? dt * this.playbackRate : 0.0001;
    const snapReplay = !this.playingReplay || this.replaySnapNextFrame;
    this.replaySnapNextFrame = false;

    if (frame) {
      const { actorRegistry } = this.deps;
      if (actorRegistry) {
        for (const entry of actorRegistry.getActive()) {
          if (!entry.rig) continue;
          const snap = frame.agents[entry.id];
          if (snap) {
            this.applyRigReplaySnapshot(entry.rig, snap, animDt, floorMode, snapReplay);
          } else {
            // Visitor was not present at this recorded timestamp — hide cleanly during rewind!
            entry.rig.root.visible = false;
          }
        }
      } else {
        for (const id of ['kandy', 'rani', 'raja', 'billie', 'milo'] as const) {
          const rig = rigs.get(id);
          const snap = frame.agents[id];
          if (rig && snap) {
            this.applyRigReplaySnapshot(rig, snap, animDt, floorMode, snapReplay);
          } else if (rig) {
            rig.root.visible = false;
          }
        }
        const gingerSnap = frame.agents.ginger;
        if (gingerSnap) {
          this.applyRigReplaySnapshot(gingerRig, gingerSnap, animDt, floorMode, snapReplay);
        } else {
          gingerRig.root.visible = false;
        }
      }
      propManager.applyReplaySnapshots(frame.props, worldRegistry);
      this.applyVisualVfxSnapshot(frame.vfx);
      speechOverlay.applyReplaySnapshot(frame.bubbles, frame.sleepBubbles);
      hud.updateAgentStatuses({
        kandy: frame.agents.kandy?.statusLabel ?? '',
        rani: frame.agents.rani?.statusLabel ?? '',
        raja: frame.agents.raja?.statusLabel ?? '',
        billie: frame.agents.billie?.statusLabel ?? '',
        milo: frame.agents.milo?.statusLabel ?? '',
      });
    }

    cameraRig.update(dt);
    dollhouse.update(this.playingReplay ? dt * this.playbackRate : 0, cameraRig.camera);
    this.deps.screenController?.update(this.playingReplay ? dt * this.playbackRate : 0);
    const replayCutawayProps = propManager.getAll?.().map((p) => {
      const snap = frame?.props.find((s) => s.id === p.id);
      return snap
        ? {
            id: p.id,
            surfaceDefId: p.surfaceDefId,
            status: snap.suppressed ? ('knocked' as const) : snap.status,
            mesh: p.mesh,
          }
        : p;
    });
    furnitureCutaway.update(
      cameraRig.camera,
      dollhouse.getWallMode(),
      worldRegistry.getAll(),
      furnitureMeshes,
      buildTool.holdingId,
      dt,
      replayCutawayProps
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
        if (speakerId === 'milo' && frame?.agents.milo?.isTuckedUnderBlanket) {
          const p = frame.agents.milo.position;
          const visible =
            floorMode === 'both' ||
            (floorMode === 'downstairs' && frame.agents.milo.floor === 0) ||
            (floorMode === 'upstairs' && frame.agents.milo.floor === 1);
          return visible ? new THREE.Vector3(p.x, p.y + 0.34, p.z) : null;
        }
        const rig =
          this.deps.actorRegistry?.getRig(speakerId) ??
          (speakerId === 'ginger' ? gingerRig : rigs.get(speakerId as HouseholdCharacterId));
        if (!rig || !rig.root.visible) return null;
        return rig.getHeadWorldPosition();
      },
    });
    this.bar.update({
      isReplayMode: true,
      isPlayingReplay: this.playingReplay,
      playbackRate: this.playbackRate,
      minSec: bounds.minSec,
      maxSec: bounds.maxSec,
      currentSec: this.replayTimeSec,
      chatLog: replayRecorder.getChatLog(),
      chatLogVersion: replayRecorder.chatLogVersion,
    });
    renderer.render(dollhouse.scene, cameraRig.camera);
    return true;
  }

  /** Records a live frame into the rolling 60s DVR buffer (skipped when soft-paused) and refreshes the Replay bar HUD. */
  recordLiveFrame(dt: number, paused = false): void {
    const { replayRecorder } = this.deps;
    if (!paused) {
      replayRecorder.record(dt, (timeSec) => this.captureCurrentReplayFrame(timeSec));
    }
    const bounds = replayRecorder.getTimeBounds();
    this.bar.update({
      isReplayMode: false,
      isPlayingReplay: false,
      playbackRate: this.playbackRate,
      minSec: bounds.minSec,
      maxSec: bounds.maxSec,
      currentSec: bounds.maxSec,
      chatLog: replayRecorder.getChatLog(),
      chatLogVersion: replayRecorder.chatLogVersion,
    });
  }

  private applyRigReplaySnapshot(
    rig: CharacterRig,
    snap: ReplayAgentSnapshot,
    dtAnim: number,
    floorMode: FloorViewMode,
    instantSnap = false
  ): void {
    rig.setCarriedItem(snap.carriedItem);
    rig.setSmoking(snap.isSmoking);
    rig.setKandyTrousersDown(snap.kandyTrousersDown);
    if (snap.outfit) {
      rig.setOutfit?.(snap.outfit);
    }
    rig.setPrivacyBlur?.(Boolean(snap.privacyBlur));
    rig.setKandyAction(snap.kandyAction);
    if (snap.kandyActionElapsed !== undefined) {
      rig.setKandyActionElapsed?.(snap.kandyActionElapsed);
    }
    rig.setMiloAction(snap.miloAction);
    if (snap.miloActionElapsed !== undefined) {
      rig.setMiloActionElapsed?.(snap.miloActionElapsed);
    }
    rig.setCatAction(snap.catAction);
    if (snap.catActionElapsed !== undefined) {
      rig.setCatActionElapsed?.(snap.catActionElapsed);
    }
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
    rig.setLookAtYaw?.(0);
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
    const hidingUnderCowerBlanket = snap.id === 'milo' && snap.miloAction === 'blanket_cower';
    rig.root.visible =
      !hidingUnderCowerBlanket &&
      !snap.offStreetHidden &&
      snap.visible &&
      (floorMode !== 'downstairs' || snap.floor === 0 || snap.position.y < 1.8);
  }

  private applyVisualVfxSnapshot(vfx: ReplayVfxSnapshot, isLiveRestore = false): void {
    const {
      dollhouse,
      rigs,
      setSceneDirector,
      speechOverlay,
      worldRegistry,
      furnitureMeshes,
    } = this.deps;

    dollhouse.setDoorOpen('front', vfx.frontDoorOpen);
    dollhouse.setDoorOpen('back', vfx.backDoorOpen);
    dollhouse.setCatFlapOpen(vfx.catFlapDir);
    dollhouse.setTugRopeVFX(vfx.tugRopeActive, vfx.tugRopePosA, vfx.tugRopePosB);
    dollhouse.setParkedBookVFX(vfx.parkedBookGenre ?? null, vfx.parkedBookPos, vfx.parkedBookRot);
    dollhouse.setKitchenMealVFX(
      vfx.kitchenMealVfx ?? {
        counterItems: [],
        hobPan: 'none',
        ovenState: 'none',
        tableItems: [],
        diningItems: [],
      }
    );
    dollhouse.setDirtySinkVFX(vfx.dirtySinkVfx ?? { items: [], washing: false });
    if (this.deps.screenController) {
      this.deps.screenController.setTvMode(
        vfx.tvScreenMode ?? 'sports',
        Boolean(vfx.tvTwoPlayer)
      );
      this.deps.screenController.setArcadeMode(vfx.arcadeScreenMode ?? 'attract');
      this.deps.screenController.setPcMode(vfx.pcScreenMode ?? 'screensaver');
    }
    const basketFill = vfx.hamperFillCount ?? 0;
    const sheetPalette = vfx.bedSheetPalette ?? 'plum';
    const sheetsStripped = Boolean(vfx.bedSheetsStripped);
    const washerState = {
      phase: vfx.washerPhase ?? ('idle' as const),
      doorOpen: Boolean(vfx.washerDoorOpen),
      hasClothes: Boolean(vfx.washerHasClothes),
      drumAngle: vfx.washerDrumAngle ?? 0,
    };
    for (const obj of worldRegistry.getAll()) {
      const mesh = furnitureMeshes.get(obj.instanceId);
      if (!mesh) continue;
      if (obj.def.defId === 'washing_basket') {
        updateWashingBasketFillMesh(mesh, basketFill);
      } else if (obj.def.defId === 'double_bed') {
        updateMasterDoubleBedSheetsMesh(mesh, sheetPalette, sheetsStripped);
      } else if (obj.def.defId === 'kitchen_sink_washer_run') {
        updateWashingMachineMesh(
          mesh,
          washerState,
          isLiveRestore ? 0 : this.replayTimeSec,
          isLiveRestore || true
        );
      } else if (obj.def.defId === 'gym_weights_rack') {
        updateGymWeightsRackMesh(
          mesh,
          vfx.gymRackDumbbellsOn ?? true,
          vfx.gymRackKettlebellOn ?? true
        );
      }
    }
    dollhouse.setPoliceLightState(vfx.policeLightActive, vfx.policeLightPos);
    if (!isLiveRestore) {
      dollhouse.setBmwRoofReplayPose(vfx.bmwRoofProgress);
    }
    dollhouse.setBathroomTapVFX(vfx.bathTapActive, vfx.bathTapPos, vfx.bathTapRot);
    dollhouse.setShowerVFX?.(Boolean(vfx.showerVfxActive), vfx.showerVfxPos, vfx.showerVfxRot);
    dollhouse.setLacyParcelStackVFX?.(vfx.lacyParcelCount ?? 0, vfx.lacyParcelDropPos);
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

    let hasLiveFeatherWand = false;
    for (const placed of worldRegistry.getAll()) {
      const mesh = furnitureMeshes.get(placed.instanceId);
      if (!mesh) continue;
      if (placed.def.defId === 'mjolnir_filing_cabinet') {
        const h = mesh.getObjectByName('MjolnirDisplayHammer');
        if (h) h.visible = vfx.cabinetMjolnirVisible;
      } else if (placed.def.defId === 'kitchen_right_return') {
        const k = mesh.getObjectByName('Prop_ElectricKettle');
        if (k) k.visible = vfx.counterKettleVisible;
      } else if (placed.def.defId === 'cat_feather_wand') {
        hasLiveFeatherWand = true;
        mesh.visible = isLiveRestore ? true : (vfx.featherWandFloorVisible ?? true);
      } else if (placed.def.defId === 'milo_blanket') {
        const mode = vfx.miloCoweringUnderBlanket
          ? 'cower'
          : vfx.miloUnderBlanketMound
            ? 'nap_mound'
            : 'flat';
        setMiloBlanketMode(mesh, mode);
        if (vfx.miloCoweringUnderBlanket) {
          animateMiloCowerBlanket(
            mesh,
            vfx.miloCowerElapsed ?? 0,
            Boolean(vfx.miloCowerComforted)
          );
        }
      }
    }

    // If Live removed cat_feather_wand_1 mid-carry while Replay rewinds to pre-pickup, show a clean cached floor wand!
    const needGhostFloorWand =
      !isLiveRestore &&
      !hasLiveFeatherWand &&
      Boolean(vfx.featherWandFloorVisible) &&
      Boolean(vfx.featherWandFloorPos);
    if (needGhostFloorWand && vfx.featherWandFloorPos) {
      if (!this.replayFeatherWandMesh) {
        this.replayFeatherWandMesh = buildCatFeatherWandMesh();
        this.replayFeatherWandMesh.name = 'ReplayGhost_CatFeatherWand';
        dollhouse.scene.add(this.replayFeatherWandMesh);
      }
      this.replayFeatherWandMesh.position.set(
        vfx.featherWandFloorPos.x,
        vfx.featherWandFloorPos.y,
        vfx.featherWandFloorPos.z
      );
      this.replayFeatherWandMesh.rotation.y = vfx.featherWandFloorRot ?? 0;
      this.replayFeatherWandMesh.visible = true;
    } else if (this.replayFeatherWandMesh) {
      this.replayFeatherWandMesh.visible = false;
    }
  }

  private captureCurrentReplayFrame(timeSec: number): ReplayFrame {
    const {
      petDirector,
      setSceneDirector,
      activityDirector,
      agentsById,
      gingerAgent,
      speechOverlay,
      propManager,
      liveVfxState,
    } = this.deps;

    const buildAgentSnap = (agent: CharacterAgent, visible: boolean): ReplayAgentSnapshot => {
      const isEnergeticZoomies =
        ((agent.id === 'raja' || agent.id === 'milo') &&
          (petDirector.isPlayChaseActive || agent.speedMultiplier > 1.2)) ||
        (agent.id === 'billie' && agent.isSecurityMode) ||
        agent.speedMultiplier > 1.3;
      const isTuckedUnderBlanket =
        agent.id === 'milo' &&
        ((agent.state === 'napping' && agent.getActiveSlot()?.defId === 'milo_blanket') ||
          agent.miloAction === 'blanket_cower');
      const rigForSnap =
        this.deps.actorRegistry?.get(agent.id)?.rig ??
        this.deps.rigs.get(agent.id as HouseholdCharacterId);
      const effectiveKandyAction =
        agent.kandyAction !== 'none'
          ? agent.kandyAction
          : isHumanSeatedAtNearbyPcDesk(agent, this.deps.worldRegistry)
            ? 'pc_typing'
            : 'none';
      return {
        id: agent.id as ReplayAgentSnapshot['id'],
        visible,
        offStreetHidden: agent.offStreetHidden,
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
        ...(agent.species === 'human'
          ? { outfit: agent.outfit, privacyBlur: agent.privacyBlur }
          : {}),
        kandyAction: effectiveKandyAction,
        ...(agent.species === 'human' && rigForSnap?.getKandyActionElapsed
          ? { kandyActionElapsed: rigForSnap.getKandyActionElapsed() }
          : {}),
        miloAction: agent.miloAction,
        ...(agent.id === 'milo' && rigForSnap?.getMiloActionElapsed
          ? { miloActionElapsed: rigForSnap.getMiloActionElapsed() }
          : {}),
        catAction: agent.catAction,
        ...(agent.species === 'cat' && rigForSnap?.getCatActionElapsed
          ? { catActionElapsed: rigForSnap.getCatActionElapsed() }
          : {}),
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

    const gingerVisibleNow =
      activityDirector.isGingerVisible || setSceneDirector.isGingerSceneVisible;
    const { actorRegistry } = this.deps;
    const agents: Record<string, ReplayAgentSnapshot> = {};
    if (actorRegistry) {
      for (const entry of actorRegistry.getActive()) {
        agents[entry.id] = buildAgentSnap(
          entry.agent,
          entry.id === 'ginger' ? gingerVisibleNow : true
        );
      }
    } else {
      agents.kandy = buildAgentSnap(agentsById.kandy, true);
      agents.rani = buildAgentSnap(agentsById.rani, true);
      agents.raja = buildAgentSnap(agentsById.raja, true);
      agents.billie = buildAgentSnap(agentsById.billie, true);
      agents.milo = buildAgentSnap(agentsById.milo, true);
      agents.ginger = buildAgentSnap(gingerAgent, gingerVisibleNow);
    }
    return {
      timeSec,
      agents,
      bubbles: speechOverlay.getActiveBubbleSnapshots(),
      sleepBubbles: speechOverlay.getSleepBubbleSnapshots(),
      props: propManager.getReplaySnapshots(),
      vfx: {
        ...liveVfxState,
        bathTapPos: liveVfxState.bathTapPos ? { ...liveVfxState.bathTapPos } : undefined,
        kitchenTapPos: liveVfxState.kitchenTapPos ? { ...liveVfxState.kitchenTapPos } : undefined,
        toiletPeePos: liveVfxState.toiletPeePos ? { ...liveVfxState.toiletPeePos } : undefined,
        redLaserOrigin: liveVfxState.redLaserOrigin
          ? { ...liveVfxState.redLaserOrigin }
          : undefined,
        redLaserDot: liveVfxState.redLaserDot ? { ...liveVfxState.redLaserDot } : undefined,
        magicMirrorPos: liveVfxState.magicMirrorPos
          ? { ...liveVfxState.magicMirrorPos }
          : undefined,
        birdPos: liveVfxState.birdPos ? { ...liveVfxState.birdPos } : undefined,
        squirrelPos: liveVfxState.squirrelPos ? { ...liveVfxState.squirrelPos } : undefined,
        billieCapturePos: liveVfxState.billieCapturePos
          ? { ...liveVfxState.billieCapturePos }
          : undefined,
        tugRopePosA: liveVfxState.tugRopePosA ? { ...liveVfxState.tugRopePosA } : undefined,
        tugRopePosB: liveVfxState.tugRopePosB ? { ...liveVfxState.tugRopePosB } : undefined,
        policeLightPos: liveVfxState.policeLightPos
          ? { ...liveVfxState.policeLightPos }
          : undefined,
        parkedBookGenre: liveVfxState.parkedBookGenre ?? null,
        parkedBookPos: liveVfxState.parkedBookPos ? { ...liveVfxState.parkedBookPos } : undefined,
        parkedBookRot: liveVfxState.parkedBookRot,
        featherWandFloorVisible: liveVfxState.featherWandFloorVisible ?? true,
        featherWandFloorPos: liveVfxState.featherWandFloorPos
          ? { ...liveVfxState.featherWandFloorPos }
          : undefined,
        featherWandFloorRot: liveVfxState.featherWandFloorRot,
        lacyParcelCount: liveVfxState.lacyParcelCount ?? 0,
        lacyParcelDropPos: liveVfxState.lacyParcelDropPos
          ? { ...liveVfxState.lacyParcelDropPos }
          : undefined,
        kitchenMealVfx: liveVfxState.kitchenMealVfx
          ? {
              ...liveVfxState.kitchenMealVfx,
              counterItems: [...liveVfxState.kitchenMealVfx.counterItems],
              ovenState: liveVfxState.kitchenMealVfx.ovenState ?? 'none',
              tableItems: [...liveVfxState.kitchenMealVfx.tableItems],
              diningItems: liveVfxState.kitchenMealVfx.diningItems
                ? [...liveVfxState.kitchenMealVfx.diningItems]
                : [],
              counterPos: liveVfxState.kitchenMealVfx.counterPos
                ? { ...liveVfxState.kitchenMealVfx.counterPos }
                : undefined,
              hobPos: liveVfxState.kitchenMealVfx.hobPos
                ? { ...liveVfxState.kitchenMealVfx.hobPos }
                : undefined,
              tablePos: liveVfxState.kitchenMealVfx.tablePos
                ? { ...liveVfxState.kitchenMealVfx.tablePos }
                : undefined,
              diningPos: liveVfxState.kitchenMealVfx.diningPos
                ? { ...liveVfxState.kitchenMealVfx.diningPos }
                : undefined,
            }
          : undefined,
        dirtySinkVfx: liveVfxState.dirtySinkVfx
          ? {
              ...liveVfxState.dirtySinkVfx,
              items: [...liveVfxState.dirtySinkVfx.items],
              sinkPos: liveVfxState.dirtySinkVfx.sinkPos
                ? { ...liveVfxState.dirtySinkVfx.sinkPos }
                : undefined,
            }
          : undefined,
        bmwRoofProgress: this.deps.dollhouse.getBmwRoofProgress(),
        tvScreenMode: liveVfxState.tvScreenMode,
        tvTwoPlayer: liveVfxState.tvTwoPlayer,
        arcadeScreenMode: liveVfxState.arcadeScreenMode,
        hamperFillCount: liveVfxState.hamperFillCount,
        bedSheetPalette: liveVfxState.bedSheetPalette,
        bedSheetsStripped: liveVfxState.bedSheetsStripped,
        washerPhase: liveVfxState.washerPhase,
        washerDoorOpen: liveVfxState.washerDoorOpen,
        washerHasClothes: liveVfxState.washerHasClothes,
        washerDrumAngle: liveVfxState.washerDrumAngle,
        gymRackDumbbellsOn: liveVfxState.gymRackDumbbellsOn ?? true,
        gymRackKettlebellOn: liveVfxState.gymRackKettlebellOn ?? true,
      },
    };
  }
}
