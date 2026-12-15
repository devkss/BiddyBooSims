import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { SoundEffectId } from '../src/audio/SoundEngine';
import { CAST_REGISTRY } from '../src/config/castRegistry';
import { OBJECT_CATALOG } from '../src/config/objectCatalog';
import { createDefaultSimConfig, resetSimConfig } from '../src/config/simConfig';
import { buildStylizedFurnitureMesh } from '../src/render/FurnitureMesh';
import { CharacterRig } from '../src/render/CharacterRig';
import { DollhouseVfxController } from '../src/render/vfx/DollhouseVfxController';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { LAYOUT_STORAGE_KEY, loadLayoutPlacements } from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { ReplayRecorder, type ReplayVfxSnapshot } from '../src/sim/ReplayRecorder';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { createSeededRng, setSimRng, withSeededRng } from '../src/sim/rng';

function makeAgent(id: keyof typeof CAST_REGISTRY): CharacterAgent {
  const d = CAST_REGISTRY[id];
  return new CharacterAgent({
    id: d.id,
    displayName: d.displayName,
    species: d.species,
    startTile: d.startTile,
    maxSpeed: d.maxSpeed,
    radius: d.radius,
    energyLevel: d.energyLevel,
  });
}

function createActivityHarness(extraAgents: CharacterAgent[] = []) {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  const leases = new AgentLeaseManager();
  const director = new HouseholdActivityDirector(leases);
  const agents: ActivityAgents = {
    kandy: makeAgent('kandy'),
    rani: makeAgent('rani'),
    raja: makeAgent('raja'),
    billie: makeAgent('billie'),
    milo: makeAgent('milo'),
    ginger: makeAgent('ginger'),
  };
  agents.ginger!.isOutdoors = true;
  const allAgents = [agents.kandy, agents.rani, agents.raja, agents.billie, agents.milo, ...extraAgents];
  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: SoundEffectId[] = [];
  const parkedBooks: Array<string | null> = [];
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => bubbles.push({ speakerId, text }),
    setDoorOpen: () => {},
    setCatFlapOpen: () => {},
    setParkedBookVFX: (genre) => parkedBooks.push(genre),
    playSound: (id) => sounds.push(id),
    runTransientWorldMutation: (fn) => fn(),
  };
  return { grid, world, props, leases, director, agents, allAgents, bubbles, sounds, parkedBooks, callbacks };
}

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

  it('Task 2A: Kandy plays 1P Arcade solo with joystick pose, high-score cheer and game-over moan outcomes, and clean lease release', () => {
    const def = createDefaultSimConfig();
    expect(def.routines.arcadeGame).toBeDefined();
    expect(def.durations.arcadePlaySec).toBe(14);

    // 1. High-score cheer outcome
    const hWin = createActivityHarness();
    expect(
      hWin.director.triggerArcadeGame(
        hWin.agents.kandy,
        null,
        hWin.grid,
        hWin.world,
        hWin.agents,
        hWin.allAgents,
        hWin.callbacks,
        { forcedOutcome: 'high_score' }
      )
    ).toBe(true);
    expect(hWin.director.isArcadeGameActive).toBe(true);

    let sawPlaying = false;
    let sawCheer = false;
    for (let tick = 0; tick < 800; tick++) {
      hWin.director.update(0.05, hWin.grid, hWin.world, hWin.props, hWin.agents, hWin.allAgents, false, 'afternoon', 'clear', hWin.callbacks);
      for (const a of hWin.allAgents) a.update(0.05, hWin.grid, hWin.world, hWin.allAgents, false, 'afternoon');
      if (hWin.agents.kandy.kandyAction === 'play_arcade') sawPlaying = true;
      if (hWin.agents.kandy.kandyAction === 'arcade_cheer') sawCheer = true;
      if (!hWin.director.isArcadeGameActive) break;
    }

    expect(hWin.director.isArcadeGameActive).toBe(false);
    expect(hWin.director.arcadeGamePhase).toBe('idle');
    expect(sawPlaying).toBe(true);
    expect(sawCheer).toBe(true);
    expect(hWin.sounds).toContain('arcade_beep');
    expect(hWin.sounds).toContain('arcade_cheer');
    expect(hWin.agents.kandy.kandyAction).toBe('none');
    expect(hWin.leases.hasLease(hWin.agents.kandy)).toBe(false);
    expect(hWin.bubbles.some((b) => b.speakerId === 'kandy' && b.text.toLowerCase().includes('score'))).toBe(true);

    // 2. Game-over moan outcome
    const hLose = createActivityHarness();
    expect(
      hLose.director.triggerArcadeGame(
        hLose.agents.kandy,
        null,
        hLose.grid,
        hLose.world,
        hLose.agents,
        hLose.allAgents,
        hLose.callbacks,
        { forcedOutcome: 'moan' }
      )
    ).toBe(true);

    let sawMoan = false;
    for (let tick = 0; tick < 800; tick++) {
      hLose.director.update(0.05, hLose.grid, hLose.world, hLose.props, hLose.agents, hLose.allAgents, false, 'afternoon', 'clear', hLose.callbacks);
      for (const a of hLose.allAgents) a.update(0.05, hLose.grid, hLose.world, hLose.allAgents, false, 'afternoon');
      if (hLose.agents.kandy.kandyAction === 'arcade_moan') sawMoan = true;
      if (!hLose.director.isArcadeGameActive) break;
    }

    expect(hLose.director.isArcadeGameActive).toBe(false);
    expect(sawMoan).toBe(true);
    expect(hLose.sounds).toContain('arcade_moan');
    expect(hLose.leases.hasLease(hLose.agents.kandy)).toBe(false);
  });

  it('Task 2B: supports 2-Player side-by-side human arcade play (Kandy + Max) and releases both leases on completion or cancelAll', () => {
    const max = makeAgent('max');
    max.floor = 0;
    max.position = { x: 10.25, y: 0, z: 2.25 };
    const h = createActivityHarness([max]);

    expect(
      h.director.triggerArcadeGame(
        h.agents.kandy,
        max,
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        { forcedOutcome: 'high_score' }
      )
    ).toBe(true);

    let sawBothPlaying = false;
    let sawMaxReact = false;
    for (let tick = 0; tick < 900; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.kandy.kandyAction === 'play_arcade' && max.kandyAction === 'play_arcade') {
        sawBothPlaying = true;
      }
      if (max.kandyAction === 'arcade_cheer' || max.kandyAction === 'arcade_moan') {
        sawMaxReact = true;
      }
      if (!h.director.isArcadeGameActive) break;
    }

    expect(h.director.isArcadeGameActive).toBe(false);
    expect(sawBothPlaying).toBe(true);
    expect(sawMaxReact).toBe(true);
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    expect(h.leases.hasLease(max)).toBe(false);
    expect(max.kandyAction).toBe('none');

    // Mid-game cancelAll cleans up BOTH players atomically!
    expect(
      h.director.triggerArcadeGame(h.agents.kandy, max, h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    h.director.cancelAll(h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.isArcadeGameActive).toBe(false);
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    expect(h.leases.hasLease(max)).toBe(false);
    expect(h.agents.kandy.kandyAction).toBe('none');
    expect(max.kandyAction).toBe('none');
  });

  it('Task 3A: human reads Comic, IT Manual, or Sport Book from White/Oak Bookshelf on sofa/chair with page flips and returns book cleanly', () => {
    for (const genre of ['comic_book', 'it_manual', 'sport_book'] as const) {
      const h = createActivityHarness();
      expect(
        h.director.triggerReadingBook(
          h.agents.kandy,
          genre,
          h.grid,
          h.world,
          h.agents,
          h.allAgents,
          h.callbacks
        )
      ).toBe(true);

      let sawReadingPose = false;
      let sawCarryingGenre = false;
      let sawReturning = false;

      for (let tick = 0; tick < 1100; tick++) {
        h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
        for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
        if (h.agents.kandy.carriedItem === genre) sawCarryingGenre = true;
        if (h.agents.kandy.kandyAction === 'read_book' && h.agents.kandy.state === 'sitting') {
          sawReadingPose = true;
        }
        if (h.director.readingBookPhase === 'returning_book') sawReturning = true;
        if (!h.director.isReadingBookActive) break;
      }

      expect(h.director.isReadingBookActive).toBe(false);
      expect(h.director.hasPausedReading).toBe(false);
      expect(sawCarryingGenre).toBe(true);
      expect(sawReadingPose).toBe(true);
      expect(sawReturning).toBe(true);
      expect(h.sounds.filter((s) => s === 'book_page_flip').length).toBeGreaterThanOrEqual(3);
      expect(h.agents.kandy.carriedItem).toBe('none');
      expect(h.agents.kandy.kandyAction).toBe('none');
      expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
    }
  });

  it('Task 3B: interruption by Queen Rani Door Service parks open book visibly on Coffee Table, then Kandy picks it up and resumes reading!', () => {
    const h = createActivityHarness();
    expect(
      h.director.triggerReadingBook(
        h.agents.kandy,
        'it_manual',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks
      )
    ).toBe(true);

    // Step until Kandy is comfortably seated reading (~3s in)
    let readTicks = 0;
    for (let tick = 0; tick < 500; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.readingBookPhase === 'reading') {
        readTicks++;
        if (readTicks >= 60) break;
      }
    }
    expect(readTicks).toBeGreaterThanOrEqual(60);

    // Interrupt with Queen Rani Front Door Service!
    expect(
      h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'front', 'grass_poo')
    ).toBe(true);

    let sawPausedWithParkedBook = false;
    let sawResumingToTable = false;
    let sawSecondReadingSession = false;

    for (let tick = 0; tick < 2200; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.hasPausedReading && h.parkedBooks.includes('it_manual')) {
        sawPausedWithParkedBook = true;
      }
      if (sawPausedWithParkedBook && h.director.readingBookPhase === 'to_parked_book') {
        sawResumingToTable = true;
      }
      if (sawResumingToTable && h.director.readingBookPhase === 'reading') {
        sawSecondReadingSession = true;
      }
      if (sawSecondReadingSession && !h.director.isReadingBookActive && !h.director.hasPausedReading) {
        break;
      }
    }

    expect(sawPausedWithParkedBook).toBe(true);
    expect(sawResumingToTable).toBe(true);
    expect(sawSecondReadingSession).toBe(true);
    expect(h.director.isReadingBookActive).toBe(false);
    expect(h.director.hasPausedReading).toBe(false);
    // Final parked book VFX state is hidden (null) once picked up!
    expect(h.parkedBooks[h.parkedBooks.length - 1]).toBeNull();
    expect(h.agents.kandy.carriedItem).toBe('none');
    expect(h.leases.hasLease(h.agents.kandy)).toBe(false);
  });

  it('Task 3C: explicit manual override (cancelInterruptibleRoutinesForAgent) or cancelAll clears paused reading and hides parked book', () => {
    const h = createActivityHarness();
    expect(
      h.director.triggerReadingBook(
        h.agents.kandy,
        'sport_book',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks
      )
    ).toBe(true);

    for (let tick = 0; tick < 400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.readingBookPhase === 'reading') break;
    }
    expect(h.director.readingBookPhase).toBe('reading');

    // Organic Set Scene pauses and parks the book
    h.director.tidyForSetScene(['kandy'], h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.hasPausedReading).toBe(true);
    expect(h.parkedBooks[h.parkedBooks.length - 1]).toBe('sport_book');

    // Explicit manual override clears paused reading & hides parked book!
    h.director.cancelInterruptibleRoutinesForAgent('kandy', h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.hasPausedReading).toBe(false);
    expect(h.parkedBooks[h.parkedBooks.length - 1]).toBeNull();
  });

  it('Task 4A: DollhouseVfxController parked Coffee Table book VFX & dual-rig held book/arcade poses run cleanly with 0 added PointLights', () => {
    const scene = new THREE.Scene();
    const l1 = new THREE.PointLight(0xffffff, 0, 5);
    const l2 = new THREE.PointLight(0xffffff, 0, 5);
    scene.add(l1, l2);
    const vfx = new DollhouseVfxController(scene, l1, l2);

    const countLights = () => {
      let n = 0;
      scene.traverse((c) => {
        if (c instanceof THREE.PointLight) n++;
      });
      return n;
    };
    expect(countLights()).toBe(2);

    vfx.setParkedBookVFX('comic_book', { x: 8.25, y: 0, z: 5.0 }, 0);
    const parkedGroup = scene.getObjectByName('CoffeeTable_ParkedBookVFX');
    expect(parkedGroup).toBeDefined();
    expect(parkedGroup!.visible).toBe(true);
    expect(parkedGroup!.getObjectByName('OpenBook_comic_book')!.visible).toBe(true);
    expect(parkedGroup!.getObjectByName('OpenBook_it_manual')!.visible).toBe(false);
    expect(countLights()).toBe(2); // Zero added PointLights!

    vfx.setParkedBookVFX('it_manual', { x: 8.25, y: 0, z: 5.0 }, 0);
    expect(parkedGroup!.getObjectByName('OpenBook_it_manual')!.visible).toBe(true);
    expect(parkedGroup!.getObjectByName('OpenBook_comic_book')!.visible).toBe(false);

    vfx.setParkedBookVFX(null);
    expect(parkedGroup!.visible).toBe(false);

    // Classic CharacterRig parity across Kandy & parametric visitor Max for all 3 books & 4 poses
    for (const rigId of ['kandy', 'max'] as const) {
      const rig = new CharacterRig(rigId, { deferGlbLoad: true });
      const carrySocket = (rig as unknown as { carrySocket: THREE.Group }).carrySocket;
      for (const item of ['comic_book', 'it_manual', 'sport_book'] as const) {
        rig.setCarriedItem(item);
        // Critical #1: carrying a book MUST NEVER fall through to spawn a phantom Coffee Mug in carrySocket!
        expect(carrySocket.children.length).toBe(0);
        for (const act of ['play_arcade', 'arcade_cheer', 'arcade_moan', 'read_book'] as const) {
          rig.setKandyAction(act);
          rig.syncAndUpdate(0.1, { x: 8, y: 0, z: 4 }, 0, 'sitting', 0);
        }
        const openBook = rig.root.getObjectByName(`OpenBook_${item}`);
        expect(openBook).toBeDefined();
        expect(openBook!.visible).toBe(true);
        // Critical #1b: clearing carried item MUST immediately hide held open book without waiting for syncAndUpdate!
        rig.setCarriedItem('none');
        expect(openBook!.visible).toBe(false);
      }
      expect(Number.isFinite(rig.root.position.y)).toBe(true);
    }
  });

  it('Task 5: plain CharacterAgent autonomy excludes scripted arcade and bookshelf slots (director owns them)', () => {
    const h = createActivityHarness();
    const scriptedIds = new Set([
      'play_arcade_p1',
      'play_arcade_p2',
      'read_comic',
      'read_it_manual',
      'read_sport_book',
    ]);
    withSeededRng(20260251, () => {
      for (let tick = 0; tick < 1200; tick++) {
        h.agents.kandy.update(0.1, h.grid, h.world, h.allAgents, true, 'afternoon');
        const activeId = h.agents.kandy.getActiveSlot()?.slotId;
        const pendingId = h.agents.kandy.getPendingSlot()?.slotId;
        expect(activeId ? scriptedIds.has(activeId) : false).toBe(false);
        expect(pendingId ? scriptedIds.has(pendingId) : false).toBe(false);
      }
    });
  });

  it('Pro Review Critical #2 & Minor #2: tidyForSetScene and cancelInterruptibleRoutinesForAgent vacate sofa slot/ground height and tear down 2P player2 cleanly', () => {
    // 1. Seated reader vacated cleanly on tidyForSetScene
    const h1 = createActivityHarness();
    expect(
      h1.director.triggerReadingBook(
        h1.agents.kandy,
        'comic_book',
        h1.grid,
        h1.world,
        h1.agents,
        h1.allAgents,
        h1.callbacks
      )
    ).toBe(true);
    for (let tick = 0; tick < 600; tick++) {
      h1.director.update(0.05, h1.grid, h1.world, h1.props, h1.agents, h1.allAgents, false, 'afternoon', 'clear', h1.callbacks);
      for (const a of h1.allAgents) a.update(0.05, h1.grid, h1.world, h1.allAgents, false, 'afternoon');
      if (h1.director.readingBookPhase === 'reading') break;
    }
    expect(h1.director.readingBookPhase).toBe('reading');
    expect(h1.agents.kandy.getActiveSlot()).not.toBeNull();
    expect(h1.agents.kandy.position.y).toBeGreaterThan(0.2);

    h1.director.tidyForSetScene(['kandy'], h1.agents, h1.world, h1.callbacks, h1.grid);
    expect(h1.agents.kandy.getActiveSlot()).toBeNull();
    expect(h1.agents.kandy.position.y).toBeCloseTo(0, 2);
    expect(h1.director.hasPausedReading).toBe(true);

    // 2. Seated reader vacated cleanly on cancelInterruptibleRoutinesForAgent
    const h2 = createActivityHarness();
    expect(
      h2.director.triggerReadingBook(
        h2.agents.kandy,
        'sport_book',
        h2.grid,
        h2.world,
        h2.agents,
        h2.allAgents,
        h2.callbacks
      )
    ).toBe(true);
    for (let tick = 0; tick < 600; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'afternoon', 'clear', h2.callbacks);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'afternoon');
      if (h2.director.readingBookPhase === 'reading') break;
    }
    expect(h2.director.readingBookPhase).toBe('reading');
    h2.director.cancelInterruptibleRoutinesForAgent('kandy', h2.agents, h2.world, h2.callbacks, h2.grid);
    expect(h2.agents.kandy.getActiveSlot()).toBeNull();
    expect(h2.agents.kandy.position.y).toBeCloseTo(0, 2);
    expect(h2.director.hasPausedReading).toBe(false);

    // 3. 2P arcade player2 preemption tears down both players cleanly
    const max = makeAgent('max');
    max.position = { x: 9.0, y: 0, z: 3.5 };
    const h3 = createActivityHarness([max]);
    expect(
      h3.director.triggerArcadeGame(
        h3.agents.kandy,
        max,
        h3.grid,
        h3.world,
        h3.agents,
        h3.allAgents,
        h3.callbacks
      )
    ).toBe(true);
    h3.director.cancelInterruptibleRoutinesForAgent(max.id as 'kandy', h3.agents, h3.world, h3.callbacks, h3.grid);
    expect(h3.director.isArcadeGameActive).toBe(false);
    expect(h3.leases.hasLease(h3.agents.kandy)).toBe(false);
    expect(h3.leases.hasLease(max)).toBe(false);
  });

  it('Pro Review Important #1 & #3: interruption during to_parked_book preserves pausedReading and deleted Coffee Table never spawns a floating book', () => {
    // 1. Interruption during to_parked_book preserves pausedReading so the book is never abandoned!
    const h = createActivityHarness();
    expect(
      h.director.triggerReadingBook(
        h.agents.kandy,
        'it_manual',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks
      )
    ).toBe(true);
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.readingBookPhase === 'reading') break;
    }
    // Pause via Set Scene -> book parks on table
    h.director.tidyForSetScene(['kandy'], h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.hasPausedReading).toBe(true);
    // Advance until Kandy starts walking back in to_parked_book
    for (let tick = 0; tick < 100; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.readingBookPhase === 'to_parked_book') break;
    }
    expect(h.director.readingBookPhase).toBe('to_parked_book');

    // Second interruption mid-walk to the parked book!
    h.director.tidyForSetScene(['kandy'], h.agents, h.world, h.callbacks, h.grid);
    expect(h.director.readingBookPhase).toBe('idle');
    expect(h.director.hasPausedReading).toBe(true);

    // 2. Deleted Coffee Table in Build Mode -> never spawns a floating mid-air book!
    const h2 = createActivityHarness();
    expect(h2.world.removeObject('rustic_iron_coffee_table_1').valid).toBe(true);
    expect(
      h2.director.triggerReadingBook(
        h2.agents.kandy,
        'comic_book',
        h2.grid,
        h2.world,
        h2.agents,
        h2.allAgents,
        h2.callbacks
      )
    ).toBe(true);
    for (let tick = 0; tick < 600; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'afternoon', 'clear', h2.callbacks);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'afternoon');
      if (h2.director.readingBookPhase === 'reading') break;
    }
    h2.director.tidyForSetScene(['kandy'], h2.agents, h2.world, h2.callbacks, h2.grid);
    expect(h2.director.hasPausedReading).toBe(false);
    expect(h2.parkedBooks.filter((b) => b !== null)).toHaveLength(0);
  });

  it('Pro Review Important #2 & #4 & Minor #2: ReplayRecorder snapshots parkedBookVFX, ArcadeAndReading uses simRandom(), and autonomous start skips napping Kandy', () => {
    // 1. ReplayRecorder snapshots parked book fields cleanly
    const rec = new ReplayRecorder();
    const baseVfx: ReplayVfxSnapshot = {
      frontDoorOpen: false,
      backDoorOpen: false,
      catFlapDir: 0,
      cabinetMjolnirVisible: true,
      counterKettleVisible: true,
      miloUnderBlanketMound: false,
      bathTapActive: false,
      kitchenTapActive: false,
      toiletPeeActive: false,
      tpMessAmount: 0,
      tpMessFluttering: false,
      redLaserActive: false,
      magicMirrorGlow: 0,
      magicMirrorLacyOpacity: 0,
      magicMirrorPeeActive: false,
      birdActive: false,
      squirrelActive: false,
      thorLightningActive: false,
      olympusActive: false,
      rajaSpeedActive: false,
      rajaFlamesLevel: 0,
      billieShieldActive: false,
      billieRedAlert: false,
      miloFlightActive: false,
      miloLaserActive: false,
      sceneTranslucent: false,
      tugRopeActive: false,
      policeLightActive: false,
      bmwRoofProgress: 0,
      parkedBookGenre: 'it_manual',
      parkedBookPos: { x: 8.25, y: 0, z: 5.0 },
      parkedBookRot: 90,
    };
    rec.record(0.1, (timeSec) => ({ timeSec, agents: {}, bubbles: [], sleepBubbles: [], props: [], vfx: { ...baseVfx } }));
    rec.record(0.2, (timeSec) => ({
      timeSec,
      agents: {},
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: { ...baseVfx, parkedBookGenre: null, parkedBookPos: undefined, parkedBookRot: undefined },
    }));
    expect(rec.sampleAt(0.11)?.vfx.parkedBookGenre).toBe('it_manual');
    expect(rec.sampleAt(0.11)?.vfx.parkedBookPos).toEqual({ x: 8.25, y: 0, z: 5.0 });
    expect(rec.sampleAt(0.29)?.vfx.parkedBookGenre).toBeNull();

    // 2. simRandom() determinism without patching Math.random
    const pickGenresWithSeed = (seed: number) => {
      const genres: string[] = [];
      setSimRng(createSeededRng(seed));
      try {
        for (let i = 0; i < 4; i++) {
          const h = createActivityHarness();
          expect(
            h.director.triggerReadingBook(
              h.agents.kandy,
              undefined,
              h.grid,
              h.world,
              h.agents,
              h.allAgents,
              h.callbacks
            )
          ).toBe(true);
          genres.push(h.agents.kandy.statusLabel);
        }
      } finally {
        setSimRng(null);
      }
      return genres;
    };
    expect(pickGenresWithSeed(77771)).toEqual(pickGenresWithSeed(77771));

    // 3. Autonomous arcade & reading skip when Kandy is napping!
    const hNap = createActivityHarness();
    hNap.agents.kandy.state = 'napping';
    for (let tick = 0; tick < 200; tick++) {
      hNap.director.update(1.0, hNap.grid, hNap.world, hNap.props, hNap.agents, hNap.allAgents, true, 'afternoon', 'clear', hNap.callbacks);
    }
    expect(hNap.director.isArcadeGameActive).toBe(false);
    expect(hNap.director.isReadingBookActive).toBe(false);
  });
});
