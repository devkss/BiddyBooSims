import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRID_DEPTH, GRID_WIDTH, TILE_SIZE } from '../config/houseLayout';
import type { FloorViewMode } from './DollhouseScene';

export interface StageCameraShot {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  lockControls?: boolean;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private desiredTargetY = 1.9;
  private center = new THREE.Vector3(
    (GRID_WIDTH * TILE_SIZE) / 2,
    1.9,
    (GRID_DEPTH * TILE_SIZE) / 2
  );

  // Smooth optional Stage Shot glide for Set Scenes (never used for small everyday actions!)
  private stageShotActive = false;
  private stageShotPos = new THREE.Vector3();
  private stageShotTarget = new THREE.Vector3();
  private savedPos: THREE.Vector3 | null = null;
  private savedTarget: THREE.Vector3 | null = null;
  private savedDesiredTargetY = 1.9;
  private restoringShot = false;

  constructor(domElement: HTMLElement, aspect: number) {
    // Low-FOV perspective gives crisp Sims 4 / Two Point dollhouse depth, with close-up zoom to inspect small props
    this.camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 120);
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 38;
    this.controls.panSpeed = 0.85;
    this.controls.rotateSpeed = 0.72;

    this.resetView();
  }

  get isStageCameraLocked(): boolean {
    return this.stageShotActive && !this.controls.enabled;
  }

  /**
   * Smoothly glides the camera to a curated Set Scene Stage Shot and optionally locks OrbitControls.
   * Saves the user's prior viewpoint so endStageShot() returns cleanly where they were looking!
   */
  startStageShot(shot: StageCameraShot): void {
    if (!this.savedPos) {
      this.savedPos = this.camera.position.clone();
      this.savedTarget = this.controls.target.clone();
      this.savedDesiredTargetY = this.desiredTargetY;
    }
    this.stageShotPos.set(shot.position.x, shot.position.y, shot.position.z);
    this.stageShotTarget.set(shot.target.x, shot.target.y, shot.target.z);
    this.desiredTargetY = shot.target.y;
    this.stageShotActive = true;
    this.restoringShot = false;
    this.controls.enabled = !(shot.lockControls ?? true);
  }

  /** Unlocks OrbitControls immediately (e.g. Esc key) while letting the scene keep playing! */
  releaseCameraLock(): void {
    this.stageShotActive = false;
    this.restoringShot = false;
    this.savedPos = null;
    this.savedTarget = null;
    this.controls.enabled = true;
  }

  /** Smoothly returns the camera back to the user's pre-scene framing and re-enables OrbitControls. */
  endStageShot(): void {
    this.stageShotActive = false;
    this.controls.enabled = true;
    if (this.savedPos && this.savedTarget) {
      this.restoringShot = true;
      this.desiredTargetY = this.savedDesiredTargetY;
    }
  }

  resetView(): void {
    this.stageShotActive = false;
    this.restoringShot = false;
    this.savedPos = null;
    this.savedTarget = null;
    this.controls.enabled = true;
    this.controls.target.set(this.center.x, 2.25, this.center.z);
    this.desiredTargetY = 2.25;
    this.camera.position.set(this.center.x + 3.4, 8.2, this.center.z + 17.8);
    this.controls.update();
  }

  setFloorFocus(mode: FloorViewMode): void {
    if (mode === 'downstairs') {
      this.desiredTargetY = 0.95;
    } else if (mode === 'upstairs') {
      this.desiredTargetY = 3.85;
    } else {
      this.desiredTargetY = 1.95;
    }
  }

  focusPoint(x: number, y: number, z: number): void {
    this.controls.target.set(x, y + 0.8, z);
    this.desiredTargetY = y + 0.8;
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    if (this.stageShotActive) {
      const k = 1 - Math.exp(-4.8 * dt);
      this.camera.position.lerp(this.stageShotPos, k);
      this.controls.target.lerp(this.stageShotTarget, k);
      this.camera.lookAt(this.controls.target);
      if (this.controls.enabled) {
        this.controls.update();
      }
      return;
    }

    if (this.restoringShot && this.savedPos && this.savedTarget) {
      const k = 1 - Math.exp(-5.2 * dt);
      this.camera.position.lerp(this.savedPos, k);
      this.controls.target.lerp(this.savedTarget, k);
      if (
        this.camera.position.distanceTo(this.savedPos) < 0.08 &&
        this.controls.target.distanceTo(this.savedTarget) < 0.05
      ) {
        this.restoringShot = false;
        this.savedPos = null;
        this.savedTarget = null;
      }
      this.controls.update();
      return;
    }

    const t = 1 - Math.exp(-6 * dt);
    this.controls.target.y += (this.desiredTargetY - this.controls.target.y) * t;

    // Gently keep pan across the full West Summer House garden, Dollhouse & East Front Street (BMW E93!)
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -11.5, 19.2);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -2.5, 9.5);
    this.controls.update();
  }
}
