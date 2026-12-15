import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { OBJECT_CATALOG } from '../src/config/objectCatalog';
import { resetSimConfig } from '../src/config/simConfig';
import { buildStylizedFurnitureMesh } from '../src/render/FurnitureMesh';
import { LAYOUT_STORAGE_KEY, loadLayoutPlacements } from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { WorldRegistry } from '../src/sim/WorldRegistry';

afterEach(() => {
  resetSimConfig();
});

describe('Milestone 2 (V2.51) — Living Room Arcade Machine, White/Oak Bookshelf & Resumable Reading', () => {
  it('Task 1: places 2-Player Arcade Machine (24,3..4) and White/Oak Bookshelf (24,5) on East Wall without moving any existing furniture', () => {
    expect(OBJECT_CATALOG.arcade_machine).toBeDefined();
    expect(OBJECT_CATALOG.white_oak_bookshelf).toBeDefined();

    expect(OBJECT_CATALOG.arcade_machine.footprint).toEqual({ w: 2, h: 1 });
    expect(OBJECT_CATALOG.white_oak_bookshelf.footprint).toEqual({ w: 1, h: 1 });

    const arcadeSlots = OBJECT_CATALOG.arcade_machine.interactionSlots;
    expect(arcadeSlots.some((s) => s.id === 'play_arcade_p1')).toBe(true);
    expect(arcadeSlots.some((s) => s.id === 'play_arcade_p2')).toBe(true);

    const bookSlots = OBJECT_CATALOG.white_oak_bookshelf.interactionSlots;
    expect(bookSlots.some((s) => s.id === 'read_comic')).toBe(true);
    expect(bookSlots.some((s) => s.id === 'read_it_manual')).toBe(true);
    expect(bookSlots.some((s) => s.id === 'read_sport_book')).toBe(true);

    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);

    const arcade = world.get('arcade_machine_1');
    const shelf = world.get('white_oak_bookshelf_1');
    const chair1 = world.get('striped_yellow_chair_1');
    const desk = world.get('pc_pedestal_desk_1');

    expect(arcade).toMatchObject({ floor: 0, x: 24, z: 3, rotation: 90 });
    expect(shelf).toMatchObject({ floor: 0, x: 24, z: 5, rotation: 90 });
    // Existing furniture strictly untouched!
    expect(chair1).toMatchObject({ floor: 0, x: 24, z: 6, rotation: 90 });
    expect(desk).toMatchObject({ floor: 0, x: 22, z: 7, rotation: 90 });

    // Footprint tiles occupied by the exact objects
    expect(grid.getCell(0, 24, 3)?.occupantId).toBe('arcade_machine_1');
    expect(grid.getCell(0, 24, 4)?.occupantId).toBe('arcade_machine_1');
    expect(grid.getCell(0, 24, 5)?.occupantId).toBe('white_oak_bookshelf_1');

    // Front Door clearance (z=1..2) & East-wall approach tiles (x=23, z=3..5) remain open & walkable!
    expect(grid.isWalkable(0, 23, 3)).toBe(true);
    expect(grid.isWalkable(0, 23, 4)).toBe(true);
    expect(grid.isWalkable(0, 23, 5)).toBe(true);
    expect(grid.isWalkable(0, 24, 1)).toBe(true);
    expect(grid.isWalkable(0, 24, 2)).toBe(true);

    // Resolved slots point cleanly onto (23,3), (23,4), and (23,5) facing East (+X = Math.PI/2)
    const resolvedArcade = world.resolveSlots(arcade!, 'human');
    expect(resolvedArcade).toHaveLength(2);
    expect(resolvedArcade[0].approachTile).toEqual({ floor: 0, x: 23, z: 3 });
    expect(resolvedArcade[1].approachTile).toEqual({ floor: 0, x: 23, z: 4 });

    const resolvedShelf = world.resolveSlots(shelf!, 'human');
    expect(resolvedShelf).toHaveLength(3);
    expect(resolvedShelf[0].approachTile).toEqual({ floor: 0, x: 23, z: 5 });
  });

  it('Task 1: builds 3D Arcade Machine (blank matte CRT screen, 0 PointLights) and White/Oak Bookshelf (0 PointLights)', () => {
    const arcadeMesh = buildStylizedFurnitureMesh('arcade_machine', 2, 1);
    const shelfMesh = buildStylizedFurnitureMesh('white_oak_bookshelf', 1, 1);

    let arcadeMeshes = 0;
    let arcadePointLights = 0;
    let crtScreenMat: THREE.MeshStandardMaterial | null = null;
    arcadeMesh.traverse((child) => {
      if (child instanceof THREE.PointLight) arcadePointLights++;
      if (child instanceof THREE.Mesh) {
        arcadeMeshes++;
        if (child.name === 'Arcade_BlankCrtScreen') {
          crtScreenMat = child.material as THREE.MeshStandardMaterial;
        }
      }
    });

    expect(arcadeMeshes).toBeGreaterThanOrEqual(15);
    expect(arcadePointLights).toBe(0);
    expect(crtScreenMat).not.toBeNull();
    // Blank matte CRT screen: dark non-emissive screen reserved for future screen pass!
    expect(crtScreenMat!.emissiveIntensity).toBe(0);

    let shelfMeshes = 0;
    let shelfPointLights = 0;
    shelfMesh.traverse((child) => {
      if (child instanceof THREE.PointLight) shelfPointLights++;
      if (child instanceof THREE.Mesh) shelfMeshes++;
    });

    expect(shelfMeshes).toBeGreaterThanOrEqual(20); // Frame + oak shelves + comics/IT manuals/sport books!
    expect(shelfPointLights).toBe(0);
  });

  it('Task 1: LayoutStorage additive migration injects Arcade Machine and White/Oak Bookshelf into saved layouts cleanly', () => {
    const store = new Map<string, string>();
    const fakeStorage: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    // Simulate a V2.50 saved layout (before arcade_machine & white_oak_bookshelf existed)
    store.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        appliedMigrations: ['v1.51_striped_yellow_chair_1'],
        placements: [
          { instanceId: 'navy_sofa_1', defId: 'navy_sofa', floor: 0, x: 14, z: 12, rotation: 0 },
          { instanceId: 'striped_yellow_chair_1', defId: 'striped_yellow_chair', floor: 0, x: 24, z: 6, rotation: 90 },
        ],
      })
    );

    const loaded = loadLayoutPlacements(fakeStorage);
    expect(loaded).not.toBeNull();
    expect(loaded!.some((p) => p.defId === 'arcade_machine' && p.x === 24 && p.z === 3 && p.rotation === 90)).toBe(true);
    expect(loaded!.some((p) => p.defId === 'white_oak_bookshelf' && p.x === 24 && p.z === 5 && p.rotation === 90)).toBe(true);
  });
});
