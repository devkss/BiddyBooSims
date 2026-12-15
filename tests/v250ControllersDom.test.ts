// @vitest-environment happy-dom
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCharacterPillActions } from '../src/app/CharacterPillActions';
import { ManualActionQueue } from '../src/app/ManualActionQueue';
import { WorldInteractionController } from '../src/app/WorldInteractionController';
import { CAST_REGISTRY } from '../src/config/castRegistry';
import type { HouseholdCharacterId } from '../src/render/CharacterRig';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { HudController, type HudHandlers } from '../src/ui/HudController';

function mountHudDom(): void {
  document.body.innerHTML = `
    <div class="hud-top"></div>
    <button id="btn-build-mode"></button>
    <div id="scene-banner" class="hidden">
      <span id="scene-banner-title"></span>
      <span id="scene-banner-sub"></span>
      <button id="btn-scene-freecam"></button>
    </div>
    <div id="build-banner" class="hidden">
      <span id="build-hint"></span>
      <button id="btn-rotate-obj"></button>
      <button id="btn-delete-obj"></button>
      <button id="btn-cancel-obj"></button>
      <button id="btn-reset-layout"></button>
      <button id="btn-exit-build"></button>
    </div>
    <aside id="catalog-drawer" class="hidden">
      <input id="catalog-search" />
      <div id="catalog-tabs"></div>
      <div id="catalog-grid"></div>
      <span id="catalog-count"></span>
    </aside>
    <div class="cast-dock">
      <button class="cast-card active" data-select-agent="kandy"><div id="status-kandy"></div></button>
      <button class="cast-card" data-select-agent="rani"><div id="status-rani"></div></button>
      <button class="cast-card" data-select-agent="raja"><div id="status-raja"></div></button>
      <button class="cast-card" data-select-agent="billie"><div id="status-billie"></div></button>
      <button class="cast-card" data-select-agent="milo"><div id="status-milo"></div></button>
    </div>
    <button id="btn-autonomy"></button>
    <button id="btn-chat-now"></button>
    <button id="btn-weather"></button>
    <button id="btn-time"></button>
    <button id="btn-season"></button>
    <button id="btn-sound"></button>
    <button id="btn-kandy-model"></button>
    <button id="btn-debug-nav"></button>
    <button id="btn-reset-cam"></button>
    <div id="hud-toast" class="hidden"></div>
    <div id="object-menu" class="hidden">
      <div id="object-menu-title"></div>
      <div id="object-menu-actions"></div>
    </div>
  `;
}

function makeAgent(id: HouseholdCharacterId | 'ginger'): CharacterAgent {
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

function makeHudHandlers(overrides: Partial<HudHandlers> = {}): HudHandlers {
  return {
    onFloorMode: vi.fn(),
    onWallMode: vi.fn(),
    onToggleBuildMode: vi.fn(),
    onRotateHeld: vi.fn(),
    onDeleteHeld: vi.fn(),
    onCancelHeld: vi.fn(),
    onResetLayout: vi.fn(),
    onSelectCatalogItem: vi.fn(),
    onSelectAgent: vi.fn(),
    onToggleAutonomy: vi.fn(),
    onSparkChat: vi.fn(),
    onCycleWeather: vi.fn(),
    onCycleTime: vi.fn(),
    onToggleSound: vi.fn(),
    onToggleNavDebug: vi.fn(),
    onResetCamera: vi.fn(),
    ...overrides,
  };
}

function createInteractionHarness(opts: { replayMode?: boolean; buildMode?: boolean } = {}) {
  mountHudDom();
  const navGrid = new NavGrid();
  const worldRegistry = new WorldRegistry(navGrid, true);
  const propManager = new TabletopPropManager(false);
  const leases = new AgentLeaseManager();
  const activityDirector = new HouseholdActivityDirector(leases);
  const petDirector = new PetBehaviorDirector(leases);
  const manualActionQueue = new ManualActionQueue();

  const agentById: Record<HouseholdCharacterId, CharacterAgent> = {
    kandy: makeAgent('kandy'),
    rani: makeAgent('rani'),
    raja: makeAgent('raja'),
    billie: makeAgent('billie'),
    milo: makeAgent('milo'),
  };
  const ginger = makeAgent('ginger');
  ginger.isOutdoors = true;
  const agents = Object.values(agentById);
  const activityAgents: ActivityAgents = { ...agentById, ginger };
  const activityCallbacks: ActivityCallbacks = {
    showBubble: vi.fn(),
    setDoorOpen: vi.fn(),
    setCatFlapOpen: vi.fn(),
    runTransientWorldMutation: (fn) => fn(),
  };

  let controller!: WorldInteractionController;
  const onSelectAgent = vi.fn();
  const onSparkChat = vi.fn();
  const hud = new HudController(
    makeHudHandlers({
      onSelectAgent,
      onSparkChat,
      onCharacterPillContextMenu: (agentId, x, y) => {
        controller.openCharacterPillMenu(agentId, x, y);
      },
    })
  );

  const canvas = document.createElement('canvas');
  const host = document.createElement('div');
  host.appendChild(canvas);
  document.body.appendChild(host);

  const replaySession = { isReplayMode: Boolean(opts.replayMode) };
  const buildTool = { active: Boolean(opts.buildMode), isHoldingAnything: false };

  controller = new WorldInteractionController({
    host,
    renderer: { domElement: canvas, setSize: vi.fn() } as unknown as THREE.WebGLRenderer,
    dollhouse: {
      getFloorMode: () => 'both',
      floorPickPlanes: [],
      walls: { floorGroups: [], exteriorDoorPickTargets: [] },
      showMoveMarker: vi.fn(),
    } as never,
    cameraRig: { camera: new THREE.PerspectiveCamera(), resize: vi.fn() } as never,
    furnitureCutaway: { isFaded: () => false } as never,
    navGrid,
    worldRegistry,
    furnitureMeshes: new Map(),
    propManager,
    buildTool: buildTool as never,
    hud,
    rigs: new Map(),
    agents,
    agentById,
    activityAgents,
    petDirector,
    activityDirector,
    activityCallbacks,
    setSceneDirector: {
      isSceneActive: false,
      isFullCastScene: false,
      isParticipant: () => false,
    } as never,
    setSceneCallbacks: {} as never,
    replaySession: replaySession as never,
    manualActionQueue,
    getSelectedAgentId: () => 'kandy',
    toggleBuildMode: vi.fn(),
    getWeather: () => 'clear',
    getTimeOfDay: () => 'afternoon',
    onSparkChat,
  });

  return {
    hud,
    controller,
    activityDirector,
    petDirector,
    manualActionQueue,
    agentById,
    agents,
    activityAgents,
    activityCallbacks,
    navGrid,
    worldRegistry,
    propManager,
    replaySession,
    buildTool,
    onSelectAgent,
    onSparkChat,
  };
}

let activeHud: HudController | null = null;
let activeController: WorldInteractionController | null = null;

afterEach(() => {
  vi.useRealTimers();
  activeController?.dispose();
  activeController = null;
  activeHud?.dispose();
  activeHud = null;
  document.body.innerHTML = '';
});

describe('Milestone 1 (V2.50) Task 3 — Right-Click Character Pill Behaviour Menu', () => {
  it('builds valid, non-empty behaviour menus for all 5 residents', () => {
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    const allIds: HouseholdCharacterId[] = ['kandy', 'rani', 'raja', 'billie', 'milo'];
    for (const id of allIds) {
      const menu = buildCharacterPillActions(id, {
        navGrid: h.navGrid,
        worldRegistry: h.worldRegistry,
        propManager: h.propManager,
        agentById: h.agentById,
        agents: h.agents,
        activityAgents: h.activityAgents,
        activityDirector: h.activityDirector,
        activityCallbacks: h.activityCallbacks,
        petDirector: h.petDirector,
        getWeather: () => 'clear',
        getTimeOfDay: () => 'afternoon',
        onSparkChat: h.onSparkChat,
        isAgentFree: () => true,
        submitManualAction: vi.fn(),
        commandAgentToFurniture: vi.fn(),
      });
      expect(menu.title.length).toBeGreaterThan(3);
      expect(menu.actions.length).toBeGreaterThanOrEqual(5);
    }

    const billieMenu = buildCharacterPillActions('billie', {
      navGrid: h.navGrid,
      worldRegistry: h.worldRegistry,
      propManager: h.propManager,
      agentById: h.agentById,
      agents: h.agents,
      activityAgents: h.activityAgents,
      activityDirector: h.activityDirector,
      activityCallbacks: h.activityCallbacks,
      petDirector: h.petDirector,
      getWeather: () => 'clear',
      getTimeOfDay: () => 'afternoon',
      onSparkChat: h.onSparkChat,
      isAgentFree: () => true,
      submitManualAction: vi.fn(),
      commandAgentToFurniture: vi.fn(),
    });
    expect(billieMenu.actions.some((a) => a.label.includes('Security Walk'))).toBe(true);
  });

  it('right-clicking a character pill opens #object-menu and choosing an option hides menu and launches/queues the action', () => {
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    const billiePill = document.querySelector<HTMLButtonElement>('[data-select-agent="billie"]')!;
    const menuEl = document.getElementById('object-menu')!;
    expect(menuEl.classList.contains('hidden')).toBe(true);

    const ctxEvt = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 280,
      clientY: 600,
    });
    billiePill.dispatchEvent(ctxEvt);

    expect(ctxEvt.defaultPrevented).toBe(true);
    expect(menuEl.classList.contains('hidden')).toBe(false);
    expect(document.getElementById('object-menu-title')!.textContent).toContain('Billie');

    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button'));
    const secBtn = buttons.find((b) => b.textContent?.includes('Security Walk'));
    expect(secBtn).toBeDefined();

    secBtn!.click();
    expect(menuEl.classList.contains('hidden')).toBe(true);
    expect(h.activityDirector.isBillieSecurityWalkActive).toBe(true);
  });

  it('clicking outside #object-menu closes it cleanly while clicking inside keeps it open until button click', () => {
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    const kandyPill = document.querySelector<HTMLButtonElement>('[data-select-agent="kandy"]')!;
    const menuEl = document.getElementById('object-menu')!;
    kandyPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 600 }));
    expect(menuEl.classList.contains('hidden')).toBe(false);

    // Pointerdown inside menu should NOT dismiss it prematurely
    menuEl.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menuEl.classList.contains('hidden')).toBe(false);

    // Pointerdown outside menu (document.body) dismisses cleanly!
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menuEl.classList.contains('hidden')).toBe(true);
  });

  it('blocks pill behaviour menu in Replay Mode and Build Mode and shows a helpful toast instead', () => {
    // 1. Replay Mode
    const h1 = createInteractionHarness({ replayMode: true });
    activeHud = h1.hud;
    activeController = h1.controller;
    const pill1 = document.querySelector<HTMLButtonElement>('[data-select-agent="rani"]')!;
    pill1.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 180, clientY: 600 }));
    expect(document.getElementById('object-menu')!.classList.contains('hidden')).toBe(true);
    expect(document.getElementById('hud-toast')!.textContent).toContain('Replay');
    h1.controller.dispose();
    h1.hud.dispose();

    // 2. Build Mode
    const h2 = createInteractionHarness({ buildMode: true });
    activeHud = h2.hud;
    activeController = h2.controller;
    const pill2 = document.querySelector<HTMLButtonElement>('[data-select-agent="raja"]')!;
    pill2.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 220, clientY: 600 }));
    expect(document.getElementById('object-menu')!.classList.contains('hidden')).toBe(true);
    expect(document.getElementById('hud-toast')!.textContent).toContain('Build Mode');
  });

  it('touch long-press (450ms without dragging) opens the pill menu and suppresses trailing tap-select click', () => {
    vi.useFakeTimers();
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    const miloPill = document.querySelector<HTMLButtonElement>('[data-select-agent="milo"]')!;
    const menuEl = document.getElementById('object-menu')!;

    // 1. Dragged touch (> 10px) cancels long-press cleanly
    miloPill.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: 300, clientY: 580 })
    );
    miloPill.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: 325, clientY: 580 })
    );
    vi.advanceTimersByTime(500);
    expect(menuEl.classList.contains('hidden')).toBe(true);
    miloPill.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', clientX: 325, clientY: 580 })
    );

    // 2. Stationary 450ms touch opens Milo's behaviour menu and suppresses follow-up click!
    miloPill.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: 300, clientY: 580 })
    );
    vi.advanceTimersByTime(460);
    expect(menuEl.classList.contains('hidden')).toBe(false);
    expect(document.getElementById('object-menu-title')!.textContent).toContain('Milo');

    miloPill.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', clientX: 300, clientY: 580 })
    );
    miloPill.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(h.onSelectAgent).not.toHaveBeenCalled();
  });

  it('Pro Review Critical #1: pill actions queue cleanly instead of silently dropping when preconditions are temporarily unmet', () => {
    // 1. Rani Magic Mirror while Rani is napping wakes Rani cleanly & starts; while Kandy washes hands it QUEUES!
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    h.agentById.rani.state = 'napping';
    const raniPill = document.querySelector<HTMLButtonElement>('[data-select-agent="rani"]')!;
    raniPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 160, clientY: 600 }));
    const mirrorBtn = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button')).find(
      (b) => b.textContent?.includes('Magic Mirror')
    )!;
    mirrorBtn.click();
    expect(h.activityDirector.isRaniMagicMirrorActive).toBe(true);

    // 2. Raja TP Prank while Kandy is standing in the Bathroom QUEUES instead of silently dropping!
    h.agentById.kandy.floor = 1;
    h.agentById.kandy.position = { x: 2.25, y: 3.1, z: 2.25 }; // Upstairs Bathroom
    const rajaPill = document.querySelector<HTMLButtonElement>('[data-select-agent="raja"]')!;
    rajaPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 220, clientY: 600 }));
    const tpBtn = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button')).find(
      (b) => b.textContent?.includes('Toilet-Paper Prank')
    )!;
    tpBtn.click();
    expect(h.activityDirector.isRajaTpPrankActive).toBe(false);
    expect(h.manualActionQueue.hasPendingFor('raja')).toBe(true);

    // 3. Raja Zoomies while Milo is upstairs on Floor 1 QUEUES instead of silently dropping!
    h.agentById.milo.floor = 1;
    h.agentById.raja.floor = 0;
    rajaPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 220, clientY: 600 }));
    const zoomBtn = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button')).find(
      (b) => b.textContent?.includes('Zoomies')
    )!;
    zoomBtn.click();
    expect(h.petDirector.isPlayChaseActive).toBe(false);
    expect(h.manualActionQueue.hasPendingFor('milo')).toBe(true);

    // 4. Billie Ginger Intruder Patrol while Set Scene is active QUEUES instead of silently dropping!
    const hScene = createInteractionHarness();
    activeHud = hScene.hud;
    activeController = hScene.controller;
    // Simulate active Set Scene owning Billie
    (hScene.controller as unknown as { deps: { setSceneDirector: { isFullCastScene: boolean } } }).deps.setSceneDirector.isFullCastScene = true;
    const billiePill = document.querySelector<HTMLButtonElement>('[data-select-agent="billie"]')!;
    billiePill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 280, clientY: 600 }));
    const gingerBtn = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button')).find(
      (b) => b.textContent?.includes('Ginger Intruder')
    )!;
    gingerBtn.click();
    expect(hScene.activityDirector.isGingerIntruderActive).toBe(false);
    expect(hScene.manualActionQueue.hasPendingFor('billie')).toBe(true);
    hScene.controller.dispose();
    hScene.hud.dispose();
  });

  it('Milestone 2 (V2.51) Task 4B: Kandy right-click pill menu includes Arcade Machine & Read a Book and launches cleanly', () => {
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    const kandyPill = document.querySelector<HTMLButtonElement>('[data-select-agent="kandy"]')!;
    kandyPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 600 }));
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button'));
    const arcadeBtn = buttons.find((b) => b.textContent?.includes('Arcade'));
    const bookBtn = buttons.find((b) => b.textContent?.includes('Read a Book'));

    expect(arcadeBtn).toBeDefined();
    expect(bookBtn).toBeDefined();

    arcadeBtn!.click();
    expect(h.activityDirector.isArcadeGameActive).toBe(true);

    // Pro Review Important #5: explicit manual pill command immediately cancels active Arcade/Reading & starts the new action!
    kandyPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 600 }));
    const bookBtn2 = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button')).find(
      (b) => b.textContent?.includes('Read a Book')
    )!;
    bookBtn2.click();
    expect(h.activityDirector.isArcadeGameActive).toBe(false);
    expect(h.activityDirector.isReadingBookActive).toBe(true);
  });

  it('Milestone 3 (V2.52) Task 4B: Kandy right-click pill menu offers Breakfast (50/50, Cereal, Cooked) & Sink Wash-Up and yields cleanly to manual overrides', () => {
    const h = createInteractionHarness();
    activeHud = h.hud;
    activeController = h.controller;

    const kandyPill = document.querySelector<HTMLButtonElement>('[data-select-agent="kandy"]')!;
    kandyPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 600 }));
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button'));
    const cerealBtn = buttons.find((b) => b.textContent?.includes('Cereal Breakfast'));
    const cookedBtn = buttons.find((b) => b.textContent?.includes('Cooked Breakfast'));
    const randomBtn = buttons.find((b) => b.textContent?.includes('Make Breakfast (50/50)'));
    const washBtn = buttons.find((b) => b.textContent?.includes('Wash'));

    expect(cerealBtn).toBeDefined();
    expect(cookedBtn).toBeDefined();
    expect(randomBtn).toBeDefined();
    expect(washBtn).toBeDefined();

    cerealBtn!.click();
    expect(h.activityDirector.isMealActive).toBe(true);
    expect(h.activityDirector.activeMealKind).toBe('cereal_breakfast');

    // Clicking another explicit Kandy command immediately cancels active Breakfast!
    kandyPill.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 600 }));
    const arcadeBtn = Array.from(document.querySelectorAll<HTMLButtonElement>('#object-menu-actions button')).find(
      (b) => b.textContent?.includes('Arcade')
    )!;
    arcadeBtn.click();
    expect(h.activityDirector.isMealActive).toBe(false);
    expect(h.activityDirector.isArcadeGameActive).toBe(true);
  });
});
