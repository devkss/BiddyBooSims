import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRID_DEPTH, GRID_WIDTH, TILE_SIZE } from '../config/houseLayout';
import type { FloorViewMode } from './DollhouseScene';

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private desiredTargetY = 1.9;
  private center = new THREE.Vector3(
    (GRID_WIDTH * TILE_SIZE) / 2,
    1.9,
    (GRID_DEPTH * TILE_SIZE) / 2
  );

  constructor(domElement: HTMLElement, aspect: number) {
    // Low-FOV perspective gives crisp Sims 4 / Two Point dollhouse depth, with close-up zoom to inspect small props
    this.camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 120);
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 30;
    this.controls.panSpeed = 0.85;
    this.controls.rotateSpeed = 0.72;

    this.resetView();
  }

  resetView(): void {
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
    const t = 1 - Math.exp(-6 * dt);
    this.controls.target.y += (this.desiredTargetY - this.controls.target.y) * t;

    // Gently keep pan within dollhouse yard
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -1.5, 14.2);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -1.5, 8.5);
    this.controls.update();
  }
}
