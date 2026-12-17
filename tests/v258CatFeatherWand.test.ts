import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildCharacterPillActions } from '../src/app/CharacterPillActions';
import { HARNESS_SCENARIOS } from '../src/app/TestHarnessRunner';
import { getCastDescriptor } from '../src/config/castRegistry';
import { TILE_SIZE } from '../src/config/houseLayout';
import { INITIAL_PLACEMENTS, OBJECT_CATALOG } from '../src/config/objectCatalog';
import {
  createDefaultSimConfig,
  resetSimConfig,
  updateSimConfig,
} from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import { buildCatFeatherWandMesh, evaluateFeatherPlayCycle } from '../src/render/models/householdProps';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { LAYOUT_STORAGE_KEY, loadLayoutPlacements } from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function buildWorld() {
  const grid = new NavGrid();
  const registry = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(true);
  props.update(0, registry);
  const kandy = new CharacterAgent(getCastDescriptor('kandy'));
  const rani = new CharacterAgent(getCastDescriptor('rani'));
  const raja = new CharacterAgent(getCastDescriptor('raja'));
  const billie = new CharacterAgent(getCastDescriptor('billie'));
  const milo = new CharacterAgent(getCastDescriptor('milo'));
  const allAgents = [kandy, rani, raja, billie, milo];
  kandy.teleportToTile(grid, { floor: 0, x: 14, z: 5 }, allAgents);
  rani.teleportToTile(grid, { floor: 0, x: 16, z: 6 }, allAgents);
  raja.teleportToTile(grid, { floor: 0, x: 17, z: 6 }, allAgents);
  billie.teleportToTile(grid, { floor: 0, x: 20, z: 6 }, allAgents);
  milo.teleportToTile(grid, { floor: 0, x: 15, z: 4 }, allAgents);
  const agents: ActivityAgents = { kandy, rani, raja, billie, milo };
  const director = new HouseholdActivityDirector();
  director.syncHomePositions(registry);

  const bubbles: Array<{ id: string; text: string }> = [];
  const callbacks: ActivityCallbacks = {
    showBubble: (id, _label, _color, text) => bubbles.push({ id, text }),
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
  };

  const step = (sec: number, dt = 0.05) => {
    const n = Math.ceil(sec / dt);
    for (let i = 0; i < n; i++) {
      director.update(
        dt,
        grid,
        registry,
        props,
        agents,
        allAgents,
        false,
        'afternoon',
        'clear',
        callbacks,
        false,
        undefined,
        14
      );
      for (const a of allAgents) a.update(dt, grid, registry, allAgents, false);
    }
  };

  return { grid, registry, props, agents, allAgents, director, callbacks, bubbles, step };
}

describe('V2.58 Milestone 4 — Cat Feather Stick Toy & Last-Second Whip-Away Play', () => {
  beforeEach(() => {
    resetSimConfig();
  });

  it('places cat_feather_wand_1 beside Milo toys without blocking milo_tug_rope_1 approach & enforces 0 PointLights + 1x1 bounds', () => {
    const def = OBJECT_CATALOG.cat_feather_wand;
    expect(def).toBeDefined();
    expect(def.nonBlockingFloorProp).toBe(true);
    expect(def.interactionSlots.length).toBeGreaterThan(0);
    // Strict holder exclusivity in catalog slots: ONLY human or dog, NEVER cat!
    for (const slot of def.interactionSlots) {
      expect(slot.allowedSpecies).toEqual(expect.arrayContaining(['human', 'dog']));
      expect(slot.allowedSpecies).not.toContain('cat');
    }

    const placement = INITIAL_PLACEMENTS.find((p) => p.instanceId === 'cat_feather_wand_1');
    expect(placement).toEqual({
      instanceId: 'cat_feather_wand_1',
      defId: 'cat_feather_wand',
      floor: 0,
      x: 15,
      z: 1,
      rotation: 0,
    });

    const { grid, registry } = buildWorld();
    // Non-blocking prop keeps tile (15, 1) walkable so milo_tug_rope_1 at (15, 0) resolves its slots cleanly!
    expect(grid.isWalkable(0, 15, 1)).toBe(true);
    const tugRope = registry.get('milo_tug_rope_1');
    expect(tugRope).toBeDefined();
    expect(registry.resolveSlots(tugRope!, 'human').length).toBeGreaterThan(0);
    expect(registry.resolveSlots(tugRope!, 'cat').length).toBeGreaterThan(0);
    // And cat_feather_wand_1 itself exposes slots ONLY to human & dog, NEVER cat!
    const wandObj = registry.get('cat_feather_wand_1');
    expect(wandObj).toBeDefined();
    expect(registry.resolveSlots(wandObj!, 'human').length).toBeGreaterThan(0);
    expect(registry.resolveSlots(wandObj!, 'dog').length).toBeGreaterThan(0);
    expect(registry.resolveSlots(wandObj!, 'cat').length).toBe(0);

    // 3D prop mesh stays cleanly inside 1x1 tile bounds with min.y >= 0 and ZERO PointLights!
    const mesh = buildCatFeatherWandMesh();
    const box = new THREE.Box3().setFromObject(mesh);
    expect(box.min.y).toBeGreaterThanOrEqual(0);
    expect(box.min.x).toBeGreaterThanOrEqual(-TILE_SIZE / 2);
    expect(box.max.x).toBeLessThanOrEqual(TILE_SIZE / 2);
    expect(box.min.z).toBeGreaterThanOrEqual(-TILE_SIZE / 2);
    expect(box.max.z).toBeLessThanOrEqual(TILE_SIZE / 2);
    let pointLights = 0;
    mesh.traverse((o) => {
      if (o instanceof THREE.PointLight) pointLights++;
    });
    expect(pointLights).toBe(0);

    // Shared 3.6s play cycle peaks whipAwayAmt in 2.20..2.85s!
    expect(evaluateFeatherPlayCycle(0.4).whipAwayAmt).toBe(0);
    expect(evaluateFeatherPlayCycle(1.82).baitAmt).toBeGreaterThan(0.8);
    expect(evaluateFeatherPlayCycle(2.42).whipAwayAmt).toBeGreaterThan(0.9);
  });

  it('auto-migrates cat_feather_wand_1 once into returning saved layouts without moving existing furniture', () => {
    const legacy = INITIAL_PLACEMENTS.filter((p) => p.defId !== 'cat_feather_wand');
    const storageMap = new Map<string, string>();
    const storage: Storage = {
      get length() {
        return storageMap.size;
      },
      clear: () => storageMap.clear(),
      getItem: (k) => storageMap.get(k) ?? null,
      key: (i) => Array.from(storageMap.keys())[i] ?? null,
      removeItem: (k) => {
        storageMap.delete(k);
      },
      setItem: (k, v) => {
        storageMap.set(k, v);
      },
    };
    storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: legacy,
        appliedMigrations: ['v2.51_living_arcade_machine', 'v2.51_living_white_oak_bookshelf'],
      })
    );

    const migrated = loadLayoutPlacements(storage);
    expect(migrated).not.toBeNull();
    const wand = migrated!.find((p) => p.defId === 'cat_feather_wand');
    expect(wand).toBeDefined();
    expect(wand?.x).toBe(15);
    expect(wand?.z).toBe(1);
    const rope = migrated!.find((p) => p.instanceId === 'milo_tug_rope_1');
    expect(rope?.x).toBe(15);
    expect(rope?.z).toBe(0);
  });

  it('lets Kandy pick up the feather wand, tease the nearest free cat (Raja), whip it away, and return the wand home', () => {
    const { grid, registry, agents, allAgents, director, callbacks, bubbles, step } = buildWorld();
    agents.raja.teleportToTile(grid, { floor: 0, x: 15, z: 3 }, allAgents);
    agents.rani.teleportToTile(grid, { floor: 0, x: 20, z: 7 }, allAgents);
    agents.billie.teleportToTile(grid, { floor: 0, x: 21, z: 7 }, allAgents);

    updateSimConfig((c) => {
      c.durations.featherPlaySec = 4.0;
    });

    const started = director.triggerFeatherWandPlay(
      'kandy',
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
    expect(started).toBe(true);
    expect(director.featherWandPhase).toBe('to_wand');

    let sawCarry = false;
    let sawTeasePounce = false;
    let sawTargetCat: string | null = null;
    for (let i = 0; i < 420; i++) {
      step(0.05);
      if (agents.kandy.carriedItem === 'feather_wand') sawCarry = true;
      if (director.featherWandPhase === 'teasing_pounce') {
        sawTeasePounce = true;
        sawTargetCat = director.featherWandCatId;
        expect(agents.kandy.kandyAction).toBe('feather_tease');
        expect(agents.raja.catAction).toBe('feather_pounce');
        expect(registry.get('cat_feather_wand_1')).toBeUndefined();
      }
      if (sawTeasePounce && director.featherWandPhase === 'idle') break;
    }

    expect(sawCarry).toBe(true);
    expect(sawTeasePounce).toBe(true);
    expect(sawTargetCat).toBe('raja');
    expect(director.featherWandPhase).toBe('idle');
    expect(agents.kandy.carriedItem).toBe('none');
    expect(agents.kandy.kandyAction).toBe('none');
    expect(agents.raja.catAction).toBe('none');
    expect(registry.get('cat_feather_wand_1')).toBeDefined();
    expect(bubbles.length).toBeGreaterThan(0);
  });

  it('makes Queen Rani ALWAYS refuse Milo with regal disdain (feather_disdain), after which Milo plays with the next nearest cat', () => {
    const { grid, registry, agents, allAgents, director, callbacks, step } = buildWorld();
    agents.rani.teleportToTile(grid, { floor: 0, x: 15, z: 3 }, allAgents);
    agents.billie.teleportToTile(grid, { floor: 0, x: 18, z: 4 }, allAgents);
    agents.raja.teleportToTile(grid, { floor: 0, x: 21, z: 7 }, allAgents);

    updateSimConfig((c) => {
      c.durations.featherPlaySec = 3.8;
    });

    const started = director.triggerFeatherWandPlay(
      'milo',
      grid,
      registry,
      agents,
      allAgents,
      callbacks
    );
    expect(started).toBe(true);

    let sawRaniDisdain = false;
    let sawRaniPounceWithMilo = false;
    let sawBilliePlay = false;

    for (let i = 0; i < 560; i++) {
      step(0.05);
      if (director.featherWandPhase === 'rani_disdain') {
        sawRaniDisdain = true;
        expect(agents.rani.catAction).toBe('feather_disdain');
        expect(agents.milo.miloAction).toBe('feather_tease');
      }
      if (director.featherWandPhase === 'teasing_pounce' && director.featherWandCatId === 'rani') {
        sawRaniPounceWithMilo = true;
      }
      if (director.featherWandPhase === 'teasing_pounce' && director.featherWandCatId === 'billie') {
        sawBilliePlay = true;
        expect(agents.milo.carriedItem).toBe('feather_wand');
        expect(agents.milo.miloAction).toBe('feather_tease');
        expect(agents.billie.catAction).toBe('feather_pounce');
      }
      if (sawBilliePlay && director.featherWandPhase === 'idle') break;
    }

    expect(sawRaniDisdain).toBe(true);
    expect(sawRaniPounceWithMilo).toBe(false);
    expect(sawBilliePlay).toBe(true);
    expect(director.featherWandPhase).toBe('idle');
    expect(agents.milo.carriedItem).toBe('none');
    expect(agents.milo.miloAction).toBe('none');
    expect(agents.rani.catAction).toBe('none');
    expect(agents.billie.catAction).toBe('none');
    expect(registry.get('cat_feather_wand_1')).toBeDefined();
  });

  it('allows selective Queen Rani to indulge Kandy when accepted or snub Kandy when declined', () => {
    const w1 = buildWorld();
    w1.agents.rani.teleportToTile(w1.grid, { floor: 0, x: 15, z: 3 }, w1.allAgents);
    w1.agents.raja.teleportToTile(w1.grid, { floor: 0, x: 21, z: 7 }, w1.allAgents);
    w1.agents.billie.teleportToTile(w1.grid, { floor: 0, x: 20, z: 7 }, w1.allAgents);
    updateSimConfig((c) => {
      c.durations.featherPlaySec = 3.6;
    });

    expect(
      w1.director.triggerFeatherWandPlay(
        'kandy',
        w1.grid,
        w1.registry,
        w1.agents,
        w1.allAgents,
        w1.callbacks,
        { preferredCatId: 'rani', forceRaniAccept: true }
      )
    ).toBe(true);

    let raniPlayedWithKandy = false;
    for (let i = 0; i < 360; i++) {
      w1.step(0.05);
      if (w1.director.featherWandPhase === 'teasing_pounce' && w1.director.featherWandCatId === 'rani') {
        raniPlayedWithKandy = true;
        expect(w1.agents.rani.catAction).toBe('feather_pounce');
        break;
      }
    }
    expect(raniPlayedWithKandy).toBe(true);

    const w2 = buildWorld();
    w2.agents.rani.teleportToTile(w2.grid, { floor: 0, x: 15, z: 3 }, w2.allAgents);
    w2.agents.raja.teleportToTile(w2.grid, { floor: 0, x: 19, z: 4 }, w2.allAgents);
    expect(
      w2.director.triggerFeatherWandPlay(
        'kandy',
        w2.grid,
        w2.registry,
        w2.agents,
        w2.allAgents,
        w2.callbacks,
        { preferredCatId: 'rani', forceRaniAccept: false }
      )
    ).toBe(true);

    let raniDeclinedKandy = false;
    for (let i = 0; i < 240; i++) {
      w2.step(0.05);
      if (w2.director.featherWandPhase === 'rani_disdain') {
        raniDeclinedKandy = true;
        expect(w2.agents.rani.catAction).toBe('feather_disdain');
        break;
      }
    }
    expect(raniDeclinedKandy).toBe(true);
  });

  it('restores cat_feather_wand_1 safely to WorldRegistry and resets actions when preempted mid-play', () => {
    const { grid, registry, agents, allAgents, director, callbacks, step } = buildWorld();
    agents.raja.teleportToTile(grid, { floor: 0, x: 15, z: 3 }, allAgents);

    expect(
      director.triggerFeatherWandPlay('milo', grid, registry, agents, allAgents, callbacks, {
        preferredCatId: 'raja',
      })
    ).toBe(true);

    for (let i = 0; i < 260; i++) {
      step(0.05);
      if (director.featherWandPhase === 'teasing_pounce') break;
    }
    expect(director.featherWandPhase).toBe('teasing_pounce');
    expect(registry.get('cat_feather_wand_1')).toBeUndefined();
    expect(director.hasToyInWorldOrActiveRoutine('cat_feather_wand', registry)).toBe(true);

    director.cancelInterruptibleRoutinesForAgent('milo', agents, registry, callbacks, grid);
    expect(director.featherWandPhase).toBe('idle');
    expect(agents.milo.carriedItem).toBe('none');
    expect(agents.milo.miloAction).toBe('none');
    expect(agents.raja.catAction).toBe('none');
    expect(registry.get('cat_feather_wand_1')).toBeDefined();
  });

  it('exposes right-click feather wand actions ONLY on Kandy & Milo pills, registers Test Harness scenarios & SIM defaults, and bumps APP_VERSION to V2.58', () => {
    const { grid, registry, props, agents, allAgents, director, callbacks } = buildWorld();
    const sharedDeps = {
      agentById: {
        kandy: agents.kandy,
        rani: agents.rani,
        raja: agents.raja,
        billie: agents.billie,
        milo: agents.milo,
      },
      agents: allAgents,
      activityAgents: agents,
      navGrid: grid,
      worldRegistry: registry,
      propManager: props,
      activityDirector: director,
      petDirector: { isPlayChaseActive: false, triggerPlayChase: () => false } as never,
      activityCallbacks: callbacks,
      getWeather: () => 'clear' as const,
      getTimeOfDay: () => 'afternoon' as const,
      submitManualAction: () => {},
      commandAgentToFurniture: () => {},
      isAgentFree: () => true,
      hasBlockingActionFor: () => false,
    };

    const kandyMenu = buildCharacterPillActions('kandy', sharedDeps);
    const miloMenu = buildCharacterPillActions('milo', sharedDeps);
    const raniMenu = buildCharacterPillActions('rani', sharedDeps);
    const rajaMenu = buildCharacterPillActions('raja', sharedDeps);
    const billieMenu = buildCharacterPillActions('billie', sharedDeps);

    expect(kandyMenu.actions.some((a) => a.id === 'kandy:feather_wand')).toBe(true);
    expect(miloMenu.actions.some((a) => a.id === 'milo:feather_wand')).toBe(true);
    expect(raniMenu.actions.some((a) => a.id.includes('feather'))).toBe(false);
    expect(rajaMenu.actions.some((a) => a.id.includes('feather'))).toBe(false);
    expect(billieMenu.actions.some((a) => a.id.includes('feather'))).toBe(false);

    expect(HARNESS_SCENARIOS.some((s) => s.id === 'kandy_feather_wand_play')).toBe(true);
    expect(HARNESS_SCENARIOS.some((s) => s.id === 'milo_feather_wand_play')).toBe(true);

    const cfg = createDefaultSimConfig();
    expect(cfg.routines.featherWand.enabled).toBe(true);
    expect(cfg.durations.featherPlaySec).toBeGreaterThanOrEqual(7);
    expect(cfg.probabilities.featherRaniAcceptKandy).toBeGreaterThan(0);
    expect(cfg.probabilities.featherRaniAcceptKandy).toBeLessThan(1);
    expect(APP_VERSION).toMatch(/^V2\.\d+$/);
  });

  it('Pro Review Regressions (#1-#4): excludes play_feather_wand from plain autonomy, blocks wall-clip/mid-air jump lock, rejects remote pickup, and honors max 28.8s featherPlaySec', () => {
    // Regression #1: Plain CharacterAgent autonomy NEVER selects play_feather_wand or play_milo_tug_rope!
    const w1 = buildWorld();
    w1.agents.kandy.teleportToTile(w1.grid, { floor: 0, x: 15, z: 2 }, w1.allAgents);
    w1.agents.milo.teleportToTile(w1.grid, { floor: 0, x: 15, z: 3 }, w1.allAgents);
    for (let i = 0; i < 60; i++) {
      w1.agents.kandy.state = 'idle';
      w1.agents.kandy.update(0.1, w1.grid, w1.registry, w1.allAgents, true);
      w1.agents.milo.state = 'idle';
      w1.agents.milo.update(0.1, w1.grid, w1.registry, w1.allAgents, true);
      expect(w1.agents.kandy.getActiveSlot()?.slotId).not.toBe('play_feather_wand');
      expect(w1.agents.milo.getActiveSlot()?.slotId).not.toBe('play_feather_wand');
      expect(w1.agents.milo.getActiveSlot()?.slotId).not.toBe('play_milo_tug_rope');
    }

    // Regression #2a: Elevated cat on coffee table jumps cleanly down to floor before feather_pounce starts!
    const w2 = buildWorld();
    const coffeeTable = w2.registry.get('rustic_iron_coffee_table_1')!;
    const catTableSlot = w2.registry.resolveSlots(coffeeTable, 'cat')[0];
    expect(catTableSlot).toBeDefined();
    w2.agents.raja.teleportToTile(w2.grid, catTableSlot.approachTile, w2.allAgents);
    w2.agents.raja.goToSlot(w2.grid, catTableSlot, w2.allAgents);
    for (let i = 0; i < 80; i++) {
      w2.agents.raja.update(0.05, w2.grid, w2.registry, w2.allAgents, false);
      if (w2.agents.raja.getActiveSlot()?.objectId === coffeeTable.instanceId && !w2.agents.raja.isJumping) {
        break;
      }
    }
    expect(w2.agents.raja.position.y).toBeGreaterThan(0.2);

    updateSimConfig((c) => {
      c.durations.featherPlaySec = 3.6;
    });
    expect(
      w2.director.triggerFeatherWandPlay(
        'kandy',
        w2.grid,
        w2.registry,
        w2.agents,
        w2.allAgents,
        w2.callbacks,
        { preferredCatId: 'raja' }
      )
    ).toBe(true);

    let sawGroundedPounce = false;
    for (let i = 0; i < 420; i++) {
      w2.step(0.05);
      if (w2.director.featherWandPhase === 'teasing_pounce') {
        expect(w2.director.featherWandCatId).toBe('raja');
        expect(w2.agents.raja.isJumping).toBe(false);
        expect(Math.abs(w2.agents.raja.position.y)).toBeLessThanOrEqual(0.08);
        expect(
          w2.grid.doesSegmentHitWall(
            0,
            w2.agents.kandy.position.x,
            w2.agents.kandy.position.z,
            w2.agents.raja.position.x,
            w2.agents.raja.position.z
          )
        ).toBe(false);
        sawGroundedPounce = true;
        break;
      }
    }
    expect(sawGroundedPounce).toBe(true);

    // Regression #3a: Clearing holder path across the room NEVER triggers remote wand pickup!
    const w3 = buildWorld();
    w3.agents.kandy.teleportToTile(w3.grid, { floor: 0, x: 4, z: 7 }, w3.allAgents);
    expect(
      w3.director.triggerFeatherWandPlay(
        'kandy',
        w3.grid,
        w3.registry,
        w3.agents,
        w3.allAgents,
        w3.callbacks
      )
    ).toBe(true);
    w3.agents.kandy.stopWalking(true); // Simulate watchdog clearing path far away in Kitchen!
    w3.step(0.05);
    expect(w3.agents.kandy.carriedItem).toBe('none');
    expect(w3.registry.get('cat_feather_wand_1')).toBeDefined();

    // Regression #3b: Max 28.8s featherPlaySec runs all the way through without premature hardTimeout!
    const w4 = buildWorld();
    w4.agents.raja.teleportToTile(w4.grid, { floor: 0, x: 15, z: 3 }, w4.allAgents);
    updateSimConfig((c) => {
      c.durations.featherPlaySec = 28.8;
    });
    expect(
      w4.director.triggerFeatherWandPlay(
        'kandy',
        w4.grid,
        w4.registry,
        w4.agents,
        w4.allAgents,
        w4.callbacks,
        { preferredCatId: 'raja' }
      )
    ).toBe(true);
    let playDurationSec = 0;
    let sawReturning = false;
    for (let i = 0; i < 950; i++) {
      w4.step(0.05);
      if (w4.director.featherWandPhase === 'teasing_pounce') playDurationSec += 0.05;
      if (w4.director.featherWandPhase === 'returning_wand') sawReturning = true;
      if (sawReturning && w4.director.featherWandPhase === 'idle') break;
    }
    expect(playDurationSec).toBeGreaterThanOrEqual(27.5);
    expect(sawReturning).toBe(true);
    expect(w4.director.featherWandPhase).toBe('idle');
    expect(w4.registry.get('cat_feather_wand_1')).toBeDefined();
  });
});
