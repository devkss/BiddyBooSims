import * as THREE from 'three';
import {
  FLOOR_HEIGHT,
  TILE_SIZE,
  worldToTile,
  type FloorIndex,
} from '../config/houseLayout';
import {
  OBJECT_CATALOG,
  type RotationDeg,
  type SmartObjectDef,
} from '../config/objectCatalog';
import {
  getRotatedFootprint,
  type WorldRegistry,
} from '../sim/WorldRegistry';
import { buildStylizedFurnitureMesh } from './FurnitureMesh';
import { BAMBU_SPOOL_STACK_COLORS } from './models/bambuPrinter';
import { disposeObject3D } from './resourceManager';

export interface BuildModeCallbacks {
  onStatusChange: (hint: string, holdingExisting: boolean, holdingNew: boolean) => void;
  onObjectCommitted: (instanceId: string, isNew: boolean) => void;
  onObjectDeleted: (instanceId: string, objectName: string) => void;
  onToast: (message: string) => void;
}

export class BuildModeTool {
  active = false;
  holdingId: string | null = null;
  placingNewDefId: string | null = null;
  private placingNewColorHex: number | undefined = undefined;
  private nextSpoolColorIdx = 5; // Starts at Red -> Blue -> Yellow -> Green -> Orange -> White!

  private registry: WorldRegistry;
  private scene: THREE.Scene;
  private furnitureMeshes: Map<string, THREE.Group>;
  private callbacks: BuildModeCallbacks;
  private nextSpawnSeq = 1;

  private previewGroup: THREE.Group | null = null;
  private previewPad: THREE.Mesh | null = null;

  private currentFloor: FloorIndex = 0;
  private currentX = 14;
  private currentZ = 6;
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
    this.syncNextSpawnSeq();
  }

  /** Ensures newly spawned custom IDs never collide with items restored from localStorage! */
  syncNextSpawnSeq(): void {
    let maxSeq = 0;
    for (const obj of this.registry.getAll()) {
      const m = /_custom_(\d+)$/.exec(obj.instanceId);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    this.nextSpawnSeq = Math.max(this.nextSpawnSeq, maxSeq + 1);
  }

  get isHoldingAnything(): boolean {
    return this.holdingId !== null || this.placingNewDefId !== null;
  }

  private getActiveDef(): SmartObjectDef | null {
    if (this.holdingId) {
      return this.registry.get(this.holdingId)?.def ?? null;
    }
    if (this.placingNewDefId) {
      return OBJECT_CATALOG[this.placingNewDefId] ?? null;
    }
    return null;
  }

  setActive(on: boolean): void {
    if (this.active === on) return;
    if (!on && this.isHoldingAnything) {
      this.cancelHold();
    }
    this.active = on;
    this.callbacks.onStatusChange(
      on ? 'Click placed furniture to move, or pick a new item from the Catalog →' : '',
      false,
      false
    );
  }

  pickUp(instanceId: string): boolean {
    if (!this.active) return false;
    let obj = this.registry.get(instanceId);
    if (!obj) return false;
    if (!obj.def.movable) {
      this.callbacks.onToast(`${obj.def.name} is fixed in place.`);
      return false;
    }
    // For stacked items (e.g. Bambu filament spools), always pick up the TOP spool cleanly!
    if (obj.def.stackable) {
      const top = this.registry.getTopOfStack(obj.floor, obj.x, obj.z);
      if (top) obj = top;
    }

    if (this.isHoldingAnything) {
      this.cancelHold();
    }

    this.holdingId = obj.instanceId;
    this.placingNewDefId = null;
    this.placingNewColorHex = obj.colorHex;
    this.currentFloor = obj.floor;
    this.currentX = obj.x;
    this.currentZ = obj.z;
    this.currentRotation = obj.rotation;

    const origMesh = this.furnitureMeshes.get(obj.instanceId);
    if (origMesh) origMesh.visible = false;

    this.createGhostPreview(obj.def, obj.colorHex);
    this.refreshGhostTransform();
    return true;
  }

  /**
   * Starts placing a brand-new furniture copy chosen from the Furniture Catalog Drawer!
   */
  startPlacingNew(defId: string, defaultFloor: FloorIndex): boolean {
    const def = OBJECT_CATALOG[defId];
    if (!def) return false;
    if (!def.movable) {
      this.callbacks.onToast(`${def.name} is a built-in fixture.`);
      return false;
    }
    if (!this.active) {
      this.setActive(true);
    }
    if (this.isHoldingAnything) {
      this.cancelHold();
    }

    this.holdingId = null;
    this.placingNewDefId = defId;
    this.placingNewColorHex =
      defId === 'bambu_spool'
        ? BAMBU_SPOOL_STACK_COLORS[this.nextSpoolColorIdx % BAMBU_SPOOL_STACK_COLORS.length].hex
        : undefined;
    this.currentFloor = defaultFloor;
    this.currentX = 14;
    this.currentZ = 6;
    this.currentRotation = 0;

    this.createGhostPreview(def, this.placingNewColorHex);
    this.refreshGhostTransform();
    return true;
  }

  private createGhostPreview(def: SmartObjectDef, colorHex?: number): void {
    this.disposeGhost();

    const ghost = new THREE.Group();
    const mesh = buildStylizedFurnitureMesh(def.defId, def.footprint.w, def.footprint.h, colorHex);
    const makeTranslucent = (m: THREE.Material): THREE.Material => {
      // Mutate freshly allocated ghost-only materials in place to avoid leaking replaced originals;
      // only clone shared cached template materials (and mark the clone disposable for disposeGhost).
      const target = m.userData?.sharedResource ? m.clone() : m;
      if (target !== m) {
        target.userData = { ...target.userData, sharedResource: false };
      }
      target.transparent = true;
      target.opacity = 0.74;
      return target;
    };
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = Array.isArray(child.material)
          ? child.material.map(makeTranslucent)
          : makeTranslucent(child.material);
        child.castShadow = false;
      }
    });
    mesh.position.y = 0.08;
    ghost.add(mesh);

    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(def.footprint.w * TILE_SIZE, def.footprint.h * TILE_SIZE),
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

    // Crisp front-direction chevron arrow so players can immediately see which side of a radiator,
    // wardrobe, sofa, or dresser is the usable front while rotating with R!
    if (def.interactionSlots.length > 0) {
      const slot = def.interactionSlots[0];
      const cx = def.footprint.w / 2;
      const cz = def.footprint.h / 2;
      const dx = slot.approachOffset.x + 0.5 - cx;
      const dz = slot.approachOffset.z + 0.5 - cz;
      const len = Math.hypot(dx, dz);
      if (len > 0.1) {
        const nx = dx / len;
        const nz = dz / len;
        const arrowShape = new THREE.Shape();
        arrowShape.moveTo(0, 0.14);
        arrowShape.lineTo(0.11, -0.06);
        arrowShape.lineTo(-0.11, -0.06);
        arrowShape.closePath();
        const arrowGeo = new THREE.ShapeGeometry(arrowShape);
        arrowGeo.rotateX(Math.PI / 2); // +Y shape tip points toward +Z in local XZ plane
        const arrow = new THREE.Mesh(
          arrowGeo,
          new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          })
        );
        const edgeDist =
          (Math.abs(nx) > Math.abs(nz)
            ? (def.footprint.w * TILE_SIZE) / 2
            : (def.footprint.h * TILE_SIZE) / 2) + 0.18;
        arrow.position.set(nx * edgeDist, 0.06, nz * edgeDist);
        arrow.rotation.y = Math.atan2(nx, nz);
        ghost.add(arrow);
      }
    }

    this.previewGroup = ghost;
    this.previewPad = pad;
    this.scene.add(ghost);
  }

  private disposeGhost(): void {
    if (this.previewGroup) {
      this.scene.remove(this.previewGroup);
      disposeObject3D(this.previewGroup);
      this.previewGroup = null;
      this.previewPad = null;
    }
  }

  updateHoverPoint(worldPoint: THREE.Vector3, floor: FloorIndex): void {
    if (!this.active || !this.isHoldingAnything) return;
    const def = this.getActiveDef();
    if (!def) return;

    const { w, h } = getRotatedFootprint(def, this.currentRotation);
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
    if (!this.active || !this.isHoldingAnything) return;
    this.currentRotation = ((this.currentRotation + 90) % 360) as RotationDeg;
    this.refreshGhostTransform();
  }

  private refreshGhostTransform(): void {
    const def = this.getActiveDef();
    if (!def || !this.previewGroup || !this.previewPad) return;

    const { w, h } = getRotatedFootprint(def, this.currentRotation);
    const check = this.registry.validateObjectPlacement(
      def,
      this.currentFloor,
      this.currentX,
      this.currentZ,
      this.currentRotation,
      this.holdingId ?? undefined
    );
    this.currentValid = check.valid;
    this.currentReason = check.reason ?? '';

    const cx = (this.currentX + w / 2) * TILE_SIZE;
    const cz = (this.currentZ + h / 2) * TILE_SIZE;
    const stackBelow = def.stackable
      ? this.registry.getStackAt(
          this.currentFloor,
          this.currentX,
          this.currentZ,
          this.holdingId ?? undefined
        ).length
      : 0;
    const cy = this.currentFloor * FLOOR_HEIGHT + stackBelow * (def.stackHeight ?? 0);

    this.previewGroup.position.set(cx, cy, cz);
    this.previewGroup.rotation.y = (-this.currentRotation * Math.PI) / 180;

    const padMat = this.previewPad.material as THREE.MeshBasicMaterial;
    padMat.color.setHex(check.valid ? 0x34d399 : 0xf43f5e);

    const isNew = this.placingNewDefId !== null;
    const stackHint = stackBelow > 0 ? ` [Stack #${stackBelow + 1}]` : '';
    this.callbacks.onStatusChange(
      check.valid
        ? `${isNew ? 'Adding' : 'Moving'} ${def.name}${stackHint} (${this.currentRotation}°) — Click to drop, R to rotate`
        : `Blocked: ${this.currentReason} — Move cursor or press R to rotate`,
      this.holdingId !== null,
      isNew
    );
  }

  commitPlacement(): boolean {
    if (!this.active || !this.isHoldingAnything) return false;
    if (!this.currentValid) {
      this.callbacks.onToast(`Can't place there: ${this.currentReason}`);
      return false;
    }

    if (this.holdingId) {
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
      this.callbacks.onObjectCommitted(id, false);
      this.callbacks.onStatusChange(
        'Moved! Click another item, pick from Catalog, or press Done (B)',
        false,
        false
      );
      return true;
    }

    if (this.placingNewDefId) {
      const defId = this.placingNewDefId;
      const colorHex = this.placingNewColorHex;
      const newId = `${defId}_custom_${this.nextSpawnSeq++}`;
      const res = this.registry.placeNew(
        newId,
        defId,
        this.currentFloor,
        this.currentX,
        this.currentZ,
        this.currentRotation,
        true,
        colorHex
      );
      if (!res.valid) {
        this.callbacks.onToast(res.reason ?? 'Invalid placement');
        return false;
      }

      if (defId === 'bambu_spool') {
        this.nextSpoolColorIdx =
          (this.nextSpoolColorIdx + BAMBU_SPOOL_STACK_COLORS.length - 1) %
          BAMBU_SPOOL_STACK_COLORS.length;
      }
      this.disposeGhost();
      this.placingNewDefId = null;
      this.placingNewColorHex = undefined;
      this.callbacks.onObjectCommitted(newId, true);
      this.callbacks.onStatusChange(
        'Placed new item! Pick another from Catalog or press Done (B)',
        false,
        false
      );
      return true;
    }

    return false;
  }

  deleteHeld(): boolean {
    if (!this.active || !this.holdingId) return false;
    const id = this.holdingId;
    const obj = this.registry.get(id);
    if (!obj) return false;

    const res = this.registry.removeObject(id);
    if (!res.valid) {
      this.callbacks.onToast(res.reason ?? 'Cannot remove item');
      return false;
    }

    this.disposeGhost();
    this.holdingId = null;
    this.callbacks.onObjectDeleted(id, obj.def.name);
    this.callbacks.onStatusChange(
      `Removed ${obj.def.name} — Pick another item or add from Catalog`,
      false,
      false
    );
    return true;
  }

  cancelHold(): void {
    if (!this.isHoldingAnything) return;
    if (this.holdingId) {
      const mesh = this.furnitureMeshes.get(this.holdingId);
      if (mesh) mesh.visible = true;
    }
    this.disposeGhost();
    this.holdingId = null;
    this.placingNewDefId = null;
    this.callbacks.onStatusChange(
      'Cancelled — Click placed furniture to move, or pick from the Catalog →',
      false,
      false
    );
  }
}
