import * as THREE from 'three';
import {
  FLOOR_HEIGHT,
  TILE_SIZE,
  worldToTile,
  type FloorIndex,
} from '../config/houseLayout';
import type { RotationDeg } from '../config/objectCatalog';
import {
  getRotatedFootprint,
  type PlacedObject,
  type WorldRegistry,
} from '../sim/WorldRegistry';
import { buildStylizedFurnitureMesh } from './FurnitureMesh';

export interface BuildModeCallbacks {
  onStatusChange: (hint: string, holdingObject: boolean) => void;
  onObjectCommitted: (instanceId: string) => void;
  onToast: (message: string) => void;
}

export class BuildModeTool {
  active = false;
  holdingId: string | null = null;

  private registry: WorldRegistry;
  private scene: THREE.Scene;
  private furnitureMeshes: Map<string, THREE.Group>;
  private callbacks: BuildModeCallbacks;

  private previewGroup: THREE.Group | null = null;
  private previewPad: THREE.Mesh | null = null;

  private currentFloor: FloorIndex = 0;
  private currentX = 0;
  private currentZ = 0;
  private currentRotation: RotationDeg = 0;
  private currentValid = false;
  private currentReason = '';

  constructor(
    scene: THREE.Scene,
    registry: WorldRegistry,
    furnitureMeshes: Map<string, THREE.Group>,
    callbacks: BuildModeCallbacks
  ) {
    this.scene = scene;
    this.registry = registry;
    this.furnitureMeshes = furnitureMeshes;
    this.callbacks = callbacks;
  }

  setActive(on: boolean): void {
    if (this.active === on) return;
    if (!on && this.holdingId) {
      this.cancelHold();
    }
    this.active = on;
    this.callbacks.onStatusChange(
      on ? 'Click any movable furniture to pick it up' : '',
      false
    );
  }

  pickUp(instanceId: string): boolean {
    if (!this.active) return false;
    const obj = this.registry.get(instanceId);
    if (!obj) return false;
    if (!obj.def.movable) {
      this.callbacks.onToast(`${obj.def.name} is fixed in place.`);
      return false;
    }

    if (this.holdingId) {
      this.cancelHold();
    }

    this.holdingId = instanceId;
    this.currentFloor = obj.floor;
    this.currentX = obj.x;
    this.currentZ = obj.z;
    this.currentRotation = obj.rotation;

    // Hide original mesh while holding ghost preview
    const origMesh = this.furnitureMeshes.get(instanceId);
    if (origMesh) origMesh.visible = false;

    this.createGhostPreview(obj);
    this.refreshGhostTransform();
    this.callbacks.onStatusChange(
      `Moving ${obj.def.name} — Move cursor, press R to rotate 90°, Click to place`,
      true
    );
    return true;
  }

  private createGhostPreview(obj: PlacedObject): void {
    this.disposeGhost();

    const ghost = new THREE.Group();
    const mesh = buildStylizedFurnitureMesh(
      obj.def.defId,
      obj.def.footprint.w,
      obj.def.footprint.h
    );
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const clonedMat = (child.material as THREE.MeshStandardMaterial).clone();
        clonedMat.transparent = true;
        clonedMat.opacity = 0.72;
        child.material = clonedMat;
        child.castShadow = false;
      }
    });
    mesh.position.y = 0.08;
    ghost.add(mesh);

    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(
        obj.def.footprint.w * TILE_SIZE,
        obj.def.footprint.h * TILE_SIZE
      ),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.04;
    ghost.add(pad);

    this.previewGroup = ghost;
    this.previewPad = pad;
    this.scene.add(ghost);
  }

  private disposeGhost(): void {
    if (this.previewGroup) {
      this.scene.remove(this.previewGroup);
      this.previewGroup = null;
      this.previewPad = null;
    }
  }

  updateHoverPoint(worldPoint: THREE.Vector3, floor: FloorIndex): void {
    if (!this.active || !this.holdingId) return;
    const obj = this.registry.get(this.holdingId);
    if (!obj) return;

    const { w, h } = getRotatedFootprint(obj.def, this.currentRotation);
    const hovered = worldToTile(worldPoint.x, worldPoint.z, floor);
    const nextX = hovered.x - Math.floor(w / 2);
    const nextZ = hovered.z - Math.floor(h / 2);

    if (
      floor !== this.currentFloor ||
      nextX !== this.currentX ||
      nextZ !== this.currentZ
    ) {
      this.currentFloor = floor;
      this.currentX = nextX;
      this.currentZ = nextZ;
      this.refreshGhostTransform();
    }
  }

  rotate90(): void {
    if (!this.active || !this.holdingId) return;
    this.currentRotation = ((this.currentRotation + 90) % 360) as RotationDeg;
    this.refreshGhostTransform();
  }

  private refreshGhostTransform(): void {
    if (!this.holdingId || !this.previewGroup || !this.previewPad) return;
    const obj = this.registry.get(this.holdingId);
    if (!obj) return;

    const { w, h } = getRotatedFootprint(obj.def, this.currentRotation);
    const check = this.registry.validateObjectPlacement(
      obj.def,
      this.currentFloor,
      this.currentX,
      this.currentZ,
      this.currentRotation,
      this.holdingId
    );
    this.currentValid = check.valid;
    this.currentReason = check.reason ?? '';

    const cx = (this.currentX + w / 2) * TILE_SIZE;
    const cz = (this.currentZ + h / 2) * TILE_SIZE;
    const cy = this.currentFloor * FLOOR_HEIGHT;

    this.previewGroup.position.set(cx, cy, cz);
    this.previewGroup.rotation.y = (-this.currentRotation * Math.PI) / 180;

    const padMat = this.previewPad.material as THREE.MeshBasicMaterial;
    padMat.color.setHex(check.valid ? 0x34d399 : 0xf43f5e);

    this.callbacks.onStatusChange(
      check.valid
        ? `Placing ${obj.def.name} (${this.currentRotation}°) — Click to drop, R to rotate`
        : `Blocked: ${this.currentReason} — Move or press R to rotate`,
      true
    );
  }

  commitPlacement(): boolean {
    if (!this.active || !this.holdingId) return false;
    if (!this.currentValid) {
      this.callbacks.onToast(`Can't place there: ${this.currentReason}`);
      return false;
    }

    const id = this.holdingId;
    const res = this.registry.moveObject(
      id,
      this.currentFloor,
      this.currentX,
      this.currentZ,
      this.currentRotation
    );
    if (!res.valid) {
      this.callbacks.onToast(res.reason ?? 'Invalid placement');
      return false;
    }

    this.disposeGhost();
    const mesh = this.furnitureMeshes.get(id);
    if (mesh) mesh.visible = true;

    this.holdingId = null;
    this.callbacks.onObjectCommitted(id);
    this.callbacks.onStatusChange('Placed! Click another item or press Done (B)', false);
    return true;
  }

  cancelHold(): void {
    if (!this.holdingId) return;
    const mesh = this.furnitureMeshes.get(this.holdingId);
    if (mesh) mesh.visible = true;
    this.disposeGhost();
    this.holdingId = null;
    this.callbacks.onStatusChange('Cancelled — Click any movable furniture to pick it up', false);
  }
}
