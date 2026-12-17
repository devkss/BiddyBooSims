import fs from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_VERSION } from '../src/config/version';
import {
  FurnitureCutawayController,
  getFurnitureCutawayStyle,
  getFurnitureWorldBackNormal,
} from '../src/render/FurnitureCutaway';
import { createFurnitureMeshGroup } from '../src/render/FurnitureMesh';
import { buildFrontGardenStructure } from '../src/render/models/frontGardenStructure';
import { NavGrid } from '../src/sim/NavGrid';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function stubMockCanvasDocument() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const base: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    measureText: () => ({ width: 40 }),
  };
  const ctx = new Proxy(base, {
    get(target, prop: string) {
      return prop in target ? target[prop] : noop;
    },
  });
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => ctx,
    }),
  });
  vi.stubGlobal(
    'Image',
    class MockImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      set src(_v: string) {
        // No-op image decode in unit test
      }
    }
  );
}

describe('V2.55 (Milestone 1) — Red Car Removal & Living Room Wireframe Cutaway', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('removes the parked Red Car completely while preserving the gravel driveway, fence, bins, gate, and white BMW E93', () => {
    stubMockCanvasDocument();
    const built = buildFrontGardenStructure();
    expect(built.group.getObjectByName('Parked_Red_Driveway_Car')).toBeUndefined();
    expect(built.group.getObjectByName('North_Side_Gravel_Driveway')).toBeTruthy();
    expect(built.group.getObjectByName('Front_Garden_Wheelie_Bins')).toBeTruthy();
    expect(built.group.getObjectByName('Front_Garden_Brick_Wall')).toBeTruthy();
    expect(built.group.getObjectByName('Front_Garden_Wooden_Gate')).toBeTruthy();
    expect(built.group.getObjectByName('BMW_335i_E93_Convertible')).toBe(built.bmwCar.root);

    let pointLights = 0;
    built.group.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLights++;
    });
    expect(pointLights).toBe(0);
  });

  it('registers exact outward back normals for South shelves/spools, East pegboard/bookcase/arcade, and North Baker’s Rack', () => {
    // South wall (rot=180 -> world +Z)
    for (const defId of ['alcove_maker_shelves', 'bambu_spool', 'bambu_p2s_printer']) {
      const n = getFurnitureWorldBackNormal(defId, 180);
      expect(n, defId).not.toBeNull();
      expect(n!.x).toBeCloseTo(0, 5);
      expect(n!.z).toBeCloseTo(1, 5);
      expect(getFurnitureCutawayStyle(n!)).toBe('xray_blueprint');
    }

    // East wall (rot=90 -> world +X)
    for (const defId of ['maker_pegboard', 'white_oak_bookshelf', 'arcade_machine']) {
      const n = getFurnitureWorldBackNormal(defId, 90);
      expect(n, defId).not.toBeNull();
      expect(n!.x).toBeCloseTo(1, 5);
      expect(n!.z).toBeCloseTo(0, 5);
      expect(getFurnitureCutawayStyle(n!)).toBe('xray_blueprint');
    }

    // North wall (rot=0 -> world -Z)
    for (const defId of ['marvel_bakers_rack', 'bakers_rack']) {
      const n = getFurnitureWorldBackNormal(defId, 0);
      expect(n, defId).not.toBeNull();
      expect(n!.x).toBeCloseTo(0, 5);
      expect(n!.z).toBeCloseTo(-1, 5);
      expect(getFurnitureCutawayStyle(n!)).toBe('xray_blueprint');
    }

    // Low/freestanding center pieces stay solid from all angles
    for (const defId of ['rustic_iron_coffee_table', 'pc_pedestal_desk', 'bathroom_radiator', 'dyson_fan']) {
      expect(getFurnitureWorldBackNormal(defId, 0)).toBeNull();
    }
  });

  it('wireframes South maker shelves & items, East pegboard/bookcase/arcade, and North Baker’s Rack + on-surface props when their respective walls cut down', () => {
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(true);
    props.update(0, world);

    const targetIds = [
      'alcove_maker_shelves_1',
      'bambu_spool_red_1',
      'maker_pegboard_1',
      'white_oak_bookshelf_1',
      'arcade_machine_1',
      'marvel_bakers_rack_1',
    ] as const;

    const placedList = targetIds.map((id) => world.get(id)!);
    const meshes = new Map<string, THREE.Group>();
    for (const placed of placedList) {
      meshes.set(placed.instanceId, createFurnitureMeshGroup(placed));
    }

    // Capture original material of a Baker's Rack tabletop prop (VR headset) to assert zero shader recompiles!
    const vrHeadsetProp = props.getById('bakers_rack_vr_headset')!;
    let vrFirstMesh: THREE.Mesh | null = null;
    vrHeadsetProp.mesh.traverse((o) => {
      if (!vrFirstMesh && (o as THREE.Mesh).isMesh) vrFirstMesh = o as THREE.Mesh;
    });
    expect(vrFirstMesh).not.toBeNull();
    const vrOrigMat = vrFirstMesh!.material as THREE.Material;
    const vrOrigVersion = vrOrigMat.version;

    const cutaway = new FurnitureCutawayController();
    const cam = new THREE.PerspectiveCamera();

    const stepCam = (x: number, y: number, z: number, wallMode: 'auto' | 'down' | 'up' = 'auto') => {
      cam.position.set(x, y, z);
      for (let i = 0; i < 40; i++) {
        cutaway.update(cam, wallMode, placedList, meshes, null, 0.05, props.getAll());
      }
    };

    // 1. Orbit South -> South wall shelves (with items!) & spool go wireframe; East & North stay solid!
    stepCam(6.25, 4.5, 15.0);
    expect(cutaway.isFaded('alcove_maker_shelves_1')).toBe(true);
    expect(cutaway.isFaded('bambu_spool_red_1')).toBe(true);
    expect(meshes.get('alcove_maker_shelves_1')?.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(cutaway.isFaded('maker_pegboard_1')).toBe(false);
    expect(cutaway.isFaded('white_oak_bookshelf_1')).toBe(false);
    expect(cutaway.isFaded('arcade_machine_1')).toBe(false);
    expect(cutaway.isFaded('marvel_bakers_rack_1')).toBe(false);
    expect(vrFirstMesh!.material).toBe(vrOrigMat);

    // 2. Orbit East -> East pegboard, bookcase & arcade cabinet go wireframe; South & North stay solid!
    stepCam(21.0, 4.5, 3.5);
    expect(cutaway.isFaded('maker_pegboard_1')).toBe(true);
    expect(cutaway.isFaded('white_oak_bookshelf_1')).toBe(true);
    expect(cutaway.isFaded('arcade_machine_1')).toBe(true);
    expect(meshes.get('maker_pegboard_1')?.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(meshes.get('white_oak_bookshelf_1')?.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(meshes.get('arcade_machine_1')?.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(cutaway.isFaded('alcove_maker_shelves_1')).toBe(false);
    expect(cutaway.isFaded('marvel_bakers_rack_1')).toBe(false);

    // 3. Orbit North -> North Baker's Rack AND its on-surface VR/PC/printer/gamepad props go wireframe!
    stepCam(6.25, 4.5, -8.0);
    expect(cutaway.isFaded('marvel_bakers_rack_1')).toBe(true);
    expect(meshes.get('marvel_bakers_rack_1')?.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(vrFirstMesh!.material).not.toBe(vrOrigMat);
    expect((vrFirstMesh!.material as THREE.MeshStandardMaterial).transparent).toBe(true);
    expect(vrOrigMat.version).toBe(vrOrigVersion);
    expect(vrHeadsetProp.mesh.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);

    // 4. Knocking a prop off the Baker's Rack immediately restores it to solid on the floor!
    props.knockProp('bakers_rack_vr_headset', 'raja');
    props.update(1.0, world);
    cutaway.update(cam, 'auto', placedList, meshes, null, 0.05, props.getAll());
    expect(vrFirstMesh!.material).toBe(vrOrigMat);
    expect(vrHeadsetProp.mesh.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(false);

    // 5. Walls: Down still fades camera-facing North rack + props while keeping opposite South shelves solid!
    props.resetProp('bakers_rack_vr_headset');
    props.update(0, world);
    stepCam(6.25, 4.5, -8.0, 'down');
    expect(cutaway.isFaded('marvel_bakers_rack_1')).toBe(true);
    expect(cutaway.isFaded('alcove_maker_shelves_1')).toBe(false);
    expect(vrFirstMesh!.material).not.toBe(vrOrigMat);

    // 6. Multi-instance safety: a second Build-Mode Baker's Rack rotated South (180°) fading from South
    //    MUST NOT wireframe the props sitting on the solid first North marvel_bakers_rack_1!
    const extraRack = {
      ...world.get('marvel_bakers_rack_1')!,
      instanceId: 'marvel_bakers_rack_2',
      rotation: 180 as const,
    };
    const extraRackGroup = createFurnitureMeshGroup(extraRack);
    meshes.set(extraRack.instanceId, extraRackGroup);
    const listWithSecondRack = [...placedList, extraRack];
    cam.position.set(6.25, 4.5, 15.0);
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'auto', listWithSecondRack, meshes, null, 0.05, props.getAll());
    }
    expect(cutaway.isFaded('marvel_bakers_rack_2')).toBe(true);
    expect(cutaway.isFaded('marvel_bakers_rack_1')).toBe(false);
    expect(vrFirstMesh!.material).toBe(vrOrigMat);

    // 7. Build Mode rotation (270° -> West back normal) & kitchen_right_return mug props cutaway!
    const kitchenReturn = world.get('kitchen_right_return_1')!;
    const kitchenReturnGroup = createFurnitureMeshGroup(kitchenReturn);
    meshes.set(kitchenReturn.instanceId, kitchenReturnGroup);
    const kitchenMug = props.getById('kitchen_mug_1')!;
    let mugFirstMesh: THREE.Mesh | null = null;
    kitchenMug.mesh.traverse((o) => {
      if (!mugFirstMesh && (o as THREE.Mesh).isMesh) mugFirstMesh = o as THREE.Mesh;
    });
    const mugOrigMat = mugFirstMesh!.material as THREE.Material;
    const rotatedBookshelf = { ...world.get('white_oak_bookshelf_1')!, rotation: 270 as const };
    cam.position.set(-8.0, 4.5, 3.5); // West camera -> cuts 270°-rotated bookshelf (-X back normal)!
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'auto', [rotatedBookshelf, kitchenReturn], meshes, null, 0.05, props.getAll());
    }
    expect(cutaway.isFaded('white_oak_bookshelf_1')).toBe(true);
    expect(mugFirstMesh!.material).toBe(mugOrigMat); // Kitchen return faces East (+X), solid from West!

    // 8. Instant Replay status override: when Replay passes scrubbed status 'knocked' while live prop is 'on_surface',
    //    prop stays solid even when North Baker's Rack is faded; and clear() restores all materials & detaches outlines!
    stepCam(6.25, 4.5, -8.0, 'auto');
    expect(vrFirstMesh!.material).not.toBe(vrOrigMat);
    const replayScrubbedProps = props.getAll().map((p) =>
      p.id === 'bakers_rack_vr_headset' ? { ...p, status: 'knocked' as const } : p
    );
    cutaway.update(cam, 'auto', placedList, meshes, null, 0.05, replayScrubbedProps);
    expect(vrFirstMesh!.material).toBe(vrOrigMat);

    // Re-fade VR headset, then verify clear() restores materials & detaches blueprint outlines cleanly!
    cutaway.update(cam, 'auto', placedList, meshes, null, 0.05, props.getAll());
    expect(vrFirstMesh!.material).not.toBe(vrOrigMat);
    cutaway.clear();
    expect(vrFirstMesh!.material).toBe(vrOrigMat);
    expect(vrHeadsetProp.mesh.getObjectByName('FurnitureCutaway_BlueprintOutline')).toBeUndefined();
    expect(meshes.get('marvel_bakers_rack_1')?.getObjectByName('FurnitureCutaway_BlueprintOutline')).toBeUndefined();

    // 9. Walls: Up restores everything back to 100% solid!
    stepCam(6.25, 4.5, -8.0, 'up');
    expect(cutaway.isFaded('marvel_bakers_rack_1')).toBe(false);
    expect(vrFirstMesh!.material).toBe(vrOrigMat);
    cutaway.clear();
  });

  it('keeps app & document versions at or beyond V2.55 (2.55.0+)', () => {
    expect(APP_VERSION).toMatch(/^V2\.(5[5-9]|[6-9]\d)$/);
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string };
    expect(pkg.version).toMatch(/^2\.(5[5-9]|[6-9]\d)\.0$/);
    expect(fs.readFileSync('index.html', 'utf8')).toContain(APP_VERSION);
    expect(fs.readFileSync('lab.html', 'utf8')).toContain(APP_VERSION);
    expect(fs.readFileSync('guide.html', 'utf8')).toContain(APP_VERSION);
  });
});
