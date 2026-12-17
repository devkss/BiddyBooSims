import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID_DEPTH, GRID_WIDTH, TILE_SIZE } from '../config/houseLayout';
import type { RotationDeg } from '../config/objectCatalog';
import type { PlacedObject } from '../sim/WorldRegistry';
import type { WallCutawayMode } from './WallCutaway';

export type FurnitureCutawayStyle = 'frosted_ghost' | 'xray_blueprint';

/** Minimal structural shape of a tabletop prop tracked alongside wall-hugging cutaway furniture. */
export interface CutawayTabletopProp {
  id: string;
  surfaceDefId: string;
  status: 'on_surface' | 'falling' | 'knocked';
  mesh: THREE.Group;
}

interface BackNormal2D {
  x: number;
  z: number;
}

/**
 * Local-space outward back normals (before Three.js `rotation.y = (-rotation * PI) / 180`)
 * for wall-hugging furniture pieces that fade into Crystal X-Ray Blueprint wireframe when
 * their respective wall cuts down due to camera angle.
 *
 * Low / freestanding center pieces (`rustic_iron_coffee_table`, `pc_pedestal_desk`,
 * `bathroom_radiator`, `dyson_fan`, `terracotta_pot`, `milo_*`, `cat_tree`, etc.) are
 * intentionally omitted so they remain crisp and solid from every camera angle!
 */
export const SOLID_FURNITURE_BACK_NORMALS: Readonly<Record<string, BackNormal2D>> = {
  // Kitchen fitted runs (solid cabinet backs & tiled splashbacks)
  kitchen_cooker_run: { x: 0, z: -1 },
  kitchen_sink_washer_run: { x: -1, z: 0 },
  kitchen_right_return: { x: 1, z: 0 },
  kitchen_unit: { x: 0, z: -1 },
  // Bathroom solid fixtures
  bathtub: { x: 0, z: -1 },
  bathroom_sink: { x: 0, z: -1 },
  // Living Room wall-hugging pieces (North, South, East & West walls — V2.55 includes Rack, Shelves, Pegboard, Bookcase & Arcade!)
  marvel_bakers_rack: { x: 0, z: -1 },
  bakers_rack: { x: 0, z: -1 },
  marvel_hero_dresser: { x: 0, z: -1 },
  mjolnir_filing_cabinet: { x: 0, z: -1 },
  navy_sofa: { x: 0, z: 1 }, // Faces North (-Z) at rot=0 -> backrest faces South (+Z)
  navy_armchair: { x: -1, z: 0 }, // Faces East (+X) at rot=0 -> backrest faces West (-X)
  photo_fridge_freezer: { x: 0, z: -1 },
  rainbow_wicker_drawer: { x: 0, z: -1 },
  bambu_p2s_printer: { x: 0, z: -1 },
  bambu_spool: { x: 0, z: -1 },
  alcove_maker_shelves: { x: 0, z: -1 },
  maker_pegboard: { x: 0, z: -1 },
  white_oak_bookshelf: { x: 0, z: -1 },
  arcade_machine: { x: 0, z: -1 },
  // Upstairs Bedroom solid furniture
  oak_white_dresser: { x: 0, z: -1 },
  white_closed_wardrobe: { x: 0, z: -1 },
  white_open_wardrobe: { x: 0, z: -1 },
  double_bed: { x: 0, z: -1 },
  // Additional solid catalog items if placed via Build Mode
  bookcase: { x: 0, z: -1 },
  tv_console: { x: 0, z: -1 },
  wicker_sideboard: { x: 1, z: 0 },
};

/** Shelf/rack/pegboard units whose smaller shelf items also deserve crisp architectural edge lines. */
const FINE_OUTLINE_DEF_IDS = new Set([
  'alcove_maker_shelves',
  'maker_pegboard',
  'white_oak_bookshelf',
  'marvel_bakers_rack',
  'bakers_rack',
  'bambu_spool',
]);

/** Computes the rotated world-space XZ back normal of a solid furniture piece (or null if see-through). */
export function getFurnitureWorldBackNormal(
  defId: string,
  rotation: RotationDeg
): BackNormal2D | null {
  const local = SOLID_FURNITURE_BACK_NORMALS[defId];
  if (!local) return null;
  const theta = (-rotation * Math.PI) / 180;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: local.x * c + local.z * s,
    z: -local.x * s + local.z * c,
  };
}

/**
 * Uses the Crystal X-Ray Blueprint cutaway style (`~8%` glass tint + crisp architectural
 * edge wireframe) on ALL sides (North, South, East & West) whenever viewed from behind
 * with wall cutaway active!
 */
export function getFurnitureCutawayStyle(_worldBack?: BackNormal2D): FurnitureCutawayStyle {
  return 'xray_blueprint';
}

interface TrackedMeshState {
  mesh: THREE.Mesh;
  origMaterial: THREE.Material | THREE.Material[];
  origCastShadow: boolean;
}

interface TrackedFurnitureEntry {
  instanceId: string;
  defId: string;
  group: THREE.Group;
  meshes: TrackedMeshState[];
  topChildCount: number;
  firstChildRef: THREE.Object3D | null;
  ghostMat: THREE.MeshStandardMaterial;
  usingGhostMaterial: boolean;
  outlineGroup: THREE.Group | null;
  outlineGeo: THREE.BufferGeometry | null;
  outlineMat: THREE.LineBasicMaterial | null;
  currentFade: number; // 0 = solid, 1 = fully cut away
  lastAppliedFade: number;
  lastStyle: FurnitureCutawayStyle | null;
}

function inspectTopLevelChildren(group: THREE.Group): { count: number; first: THREE.Object3D | null } {
  let count = 0;
  let first: THREE.Object3D | null = null;
  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    if (child.userData?.isCutawayOutline) continue;
    if (first === null) first = child;
    count++;
  }
  return { count, first };
}

/**
 * Smoothly fades wall-hugging furniture (including Living Room shelves, pegboard, bookcase,
 * arcade cabinet, and Baker's Rack + its on-surface tabletop props) into Crystal X-Ray Blueprint
 * wireframe whenever the camera looks at it from behind (mirroring `WallCutaway`'s camera-direction
 * check), while leaving everything solid in `Walls: Up` or while actively dragging in Build Mode!
 */
export class FurnitureCutawayController {
  private entries = new Map<string, TrackedFurnitureEntry>();
  private propEntries = new Map<string, TrackedFurnitureEntry>();
  private readonly liveIdsScratch = new Set<string>();
  private readonly livePropIdsScratch = new Set<string>();
  private readonly surfaceFadeScratch = new Map<string, number>();
  private houseCenter = new THREE.Vector3(
    (GRID_WIDTH * TILE_SIZE) / 2,
    0,
    (GRID_DEPTH * TILE_SIZE) / 2
  );
  private camDir = new THREE.Vector3();

  /** True when a furniture piece is currently faded enough that play-mode clicks should pass through it. */
  isFaded(instanceId: string): boolean {
    const entry = this.entries.get(instanceId);
    return entry ? entry.currentFade > 0.35 : false;
  }

  /**
   * Restores original material & disposes cutaway resources for a single furniture instance
   * (call BEFORE `disposeObject3D(group)` when deleting furniture so original materials are not leaked).
   */
  release(instanceId: string): void {
    const entry = this.entries.get(instanceId);
    if (!entry) return;
    this.disposeEntryResources(entry);
    this.entries.delete(instanceId);
  }

  /** Restores original materials & disposes all cutaway resources (call BEFORE rebuilding all furniture meshes). */
  clear(): void {
    for (const entry of this.entries.values()) {
      this.disposeEntryResources(entry);
    }
    this.entries.clear();
    for (const entry of this.propEntries.values()) {
      this.disposeEntryResources(entry);
    }
    this.propEntries.clear();
  }

  /** Removes stale tracking records & disposes cutaway GPU resources whenever furniture is deleted or rebuilt. */
  pruneMissing(liveIds: ReadonlySet<string>): void {
    for (const [id, entry] of [...this.entries.entries()]) {
      if (!liveIds.has(id)) {
        this.disposeEntryResources(entry);
        this.entries.delete(id);
      }
    }
  }

  private pruneMissingProps(livePropIds: ReadonlySet<string>): void {
    for (const [id, entry] of [...this.propEntries.entries()]) {
      if (!livePropIds.has(id)) {
        this.disposeEntryResources(entry);
        this.propEntries.delete(id);
      }
    }
  }

  private disposeEntryResources(entry: TrackedFurnitureEntry): void {
    if (entry.usingGhostMaterial) {
      for (const item of entry.meshes) {
        item.mesh.material = item.origMaterial;
        item.mesh.castShadow = item.origCastShadow;
      }
      entry.usingGhostMaterial = false;
    }
    if (entry.outlineGroup) {
      entry.outlineGroup.parent?.remove(entry.outlineGroup);
      entry.outlineGroup = null;
    }
    if (entry.outlineGeo) {
      entry.outlineGeo.dispose();
      entry.outlineGeo = null;
    }
    if (entry.outlineMat) {
      entry.outlineMat.dispose();
      entry.outlineMat = null;
    }
    entry.ghostMat.dispose();
  }

  private getOrCreateEntry(
    id: string,
    defId: string,
    group: THREE.Group,
    store: Map<string, TrackedFurnitureEntry> = this.entries
  ): TrackedFurnitureEntry {
    const existing = store.get(id);
    const top = inspectTopLevelChildren(group);
    if (
      existing &&
      existing.group === group &&
      existing.topChildCount === top.count &&
      existing.firstChildRef === top.first
    ) {
      return existing;
    }
    if (existing) {
      this.disposeEntryResources(existing);
    }

    const meshes: TrackedMeshState[] = [];

    group.traverse((obj) => {
      if (obj.userData?.isCutawayOutline) return;
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        meshes.push({
          mesh,
          origMaterial: mesh.material,
          origCastShadow: mesh.castShadow,
        });
      }
    });

    // All furniture ghost materials share identical shader defines (transparent, no map),
    // so Three.js compiles a single WebGLProgram once and never recompiles opaque materials mid-orbit!
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.45,
      metalness: 0.05,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });

    const entry: TrackedFurnitureEntry = {
      instanceId: id,
      defId,
      group,
      meshes,
      topChildCount: top.count,
      firstChildRef: top.first,
      ghostMat,
      usingGhostMaterial: false,
      outlineGroup: null,
      outlineGeo: null,
      outlineMat: null,
      currentFade: 0,
      lastAppliedFade: 0,
      lastStyle: null,
    };
    store.set(id, entry);
    return entry;
  }

  /** Lazily builds a single merged architectural edge wireframe (`1 LineSegments` draw call) for solid panels. */
  private ensureBlueprintOutline(entry: TrackedFurnitureEntry, minDiagOverride?: number): void {
    if (entry.outlineGroup) return;

    const outlineGroup = new THREE.Group();
    outlineGroup.name = 'FurnitureCutaway_BlueprintOutline';
    outlineGroup.userData.isCutawayOutline = true;
    outlineGroup.visible = false;

    const outlineMat = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    entry.group.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(entry.group.matrixWorld).invert();
    const localMat = new THREE.Matrix4();
    const tmpSize = new THREE.Vector3();
    const edgeGeos: THREE.BufferGeometry[] = [];
    const minDiag =
      minDiagOverride ?? (FINE_OUTLINE_DEF_IDS.has(entry.defId) ? 0.11 : 0.24);

    for (const { mesh } of entry.meshes) {
      const geo = mesh.geometry;
      if (!geo || !geo.attributes?.position) continue;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox) continue;
      geo.boundingBox.getSize(tmpSize);
      // Skip tiny micro-props (knobs, handles, screws) so the blueprint wireframe stays clean & architectural!
      if (tmpSize.length() < minDiag) continue;

      const edgesGeo = new THREE.EdgesGeometry(geo, 32);
      if (edgesGeo.attributes.position && edgesGeo.attributes.position.count > 0) {
        localMat.multiplyMatrices(invRoot, mesh.matrixWorld);
        edgesGeo.applyMatrix4(localMat);
        edgeGeos.push(edgesGeo);
      } else {
        edgesGeo.dispose();
      }
    }

    let mergedGeo: THREE.BufferGeometry | null = null;
    if (edgeGeos.length === 1) {
      mergedGeo = edgeGeos[0];
    } else if (edgeGeos.length > 1) {
      mergedGeo = mergeGeometries(edgeGeos, false);
      for (const g of edgeGeos) g.dispose();
    }

    if (mergedGeo) {
      const lines = new THREE.LineSegments(mergedGeo, outlineMat);
      lines.userData.isCutawayOutline = true;
      outlineGroup.add(lines);
    }

    entry.group.add(outlineGroup);
    entry.outlineGroup = outlineGroup;
    entry.outlineGeo = mergedGeo;
    entry.outlineMat = outlineMat;
  }

  private applyFadeToEntry(
    entry: TrackedFurnitureEntry,
    fade: number,
    style: FurnitureCutawayStyle,
    minOutlineDiag?: number
  ): void {
    const isSolid = fade < 0.01;
    if (isSolid) {
      if (entry.usingGhostMaterial) {
        for (const item of entry.meshes) {
          item.mesh.material = item.origMaterial;
          item.mesh.castShadow = item.origCastShadow;
        }
        entry.usingGhostMaterial = false;
      }
      if (entry.outlineGroup) {
        entry.outlineGroup.visible = false;
      }
    } else {
      const targetOpacity = style === 'xray_blueprint' ? 0.08 : 0.22;
      entry.ghostMat.opacity = 0.55 + (targetOpacity - 0.55) * fade;
      if (!entry.usingGhostMaterial) {
        for (const item of entry.meshes) {
          item.mesh.material = entry.ghostMat;
        }
        entry.usingGhostMaterial = true;
      }
      for (const item of entry.meshes) {
        item.mesh.castShadow = fade < 0.35 ? item.origCastShadow : false;
      }
      if (style === 'xray_blueprint') {
        this.ensureBlueprintOutline(entry, minOutlineDiag);
        if (entry.outlineGroup && entry.outlineMat) {
          entry.outlineGroup.visible = true;
          entry.outlineMat.opacity = fade * 0.46;
        }
      } else if (entry.outlineGroup) {
        entry.outlineGroup.visible = false;
      }
    }

    entry.lastAppliedFade = fade;
    entry.lastStyle = style;
  }

  update(
    camera: THREE.Camera,
    wallMode: WallCutawayMode,
    placedObjects: readonly PlacedObject[],
    furnitureMeshes: ReadonlyMap<string, THREE.Group>,
    heldInstanceId: string | null,
    dt: number,
    tabletopProps?: readonly CutawayTabletopProp[]
  ): void {
    this.camDir.subVectors(camera.position, this.houseCenter).setY(0);
    if (this.camDir.lengthSq() > 1e-6) {
      this.camDir.normalize();
    }

    const smooth = 1 - Math.exp(-10.5 * Math.max(0.001, dt));
    const liveIds = this.liveIdsScratch;
    const surfaceFadeByDefId = this.surfaceFadeScratch;
    liveIds.clear();
    surfaceFadeByDefId.clear();

    for (const placed of placedObjects) {
      const worldBack = getFurnitureWorldBackNormal(placed.def.defId, placed.rotation);
      if (!worldBack) continue;

      const group = furnitureMeshes.get(placed.instanceId);
      if (!group) continue;

      liveIds.add(placed.instanceId);
      const entry = this.getOrCreateEntry(placed.instanceId, placed.def.defId, group);
      const style = getFurnitureCutawayStyle(worldBack);

      let targetFade = 0;
      if (wallMode !== 'up' && placed.instanceId !== heldInstanceId) {
        const dot = worldBack.x * this.camDir.x + worldBack.z * this.camDir.z;
        if (dot > 0.18) {
          targetFade = 1;
        }
      }

      entry.currentFade += (targetFade - entry.currentFade) * smooth;
      if (Math.abs(targetFade - entry.currentFade) < 0.006) {
        entry.currentFade = targetFade;
      }

      if (
        Math.abs(entry.currentFade - entry.lastAppliedFade) > 0.004 ||
        entry.lastStyle !== style
      ) {
        this.applyFadeToEntry(entry, entry.currentFade, style);
      }

      // Match TabletopPropManager.getParentObject (binds props strictly to the FIRST placed instance per defId!)
      if (!surfaceFadeByDefId.has(placed.def.defId)) {
        surfaceFadeByDefId.set(placed.def.defId, entry.currentFade);
      }
    }

    this.pruneMissing(liveIds);

    // Mirror cutaway onto any `on_surface` tabletop props resting on a faded wall-hugging unit
    // (e.g. Baker's Rack VR headset, VR controllers, PC tower, printer & gamepads!), restoring
    // them instantaneously to solid whenever knocked off or when the wall comes back up!
    if (tabletopProps) {
      const livePropIds = this.livePropIdsScratch;
      livePropIds.clear();
      for (const prop of tabletopProps) {
        const parentFade =
          prop.status === 'on_surface' ? (surfaceFadeByDefId.get(prop.surfaceDefId) ?? 0) : 0;
        const existing = this.propEntries.get(prop.id);
        if (parentFade < 0.01 && !existing) continue;

        livePropIds.add(prop.id);
        const entry = this.getOrCreateEntry(
          prop.id,
          prop.surfaceDefId,
          prop.mesh,
          this.propEntries
        );
        entry.currentFade = parentFade;
        if (
          Math.abs(entry.currentFade - entry.lastAppliedFade) > 0.004 ||
          entry.lastStyle !== 'xray_blueprint'
        ) {
          this.applyFadeToEntry(entry, entry.currentFade, 'xray_blueprint', 0.06);
        }
      }
      this.pruneMissingProps(livePropIds);
    }
  }
}
