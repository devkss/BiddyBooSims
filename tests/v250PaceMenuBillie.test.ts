import { afterEach, describe, expect, it } from 'vitest';
import { CAST_REGISTRY } from '../src/config/castRegistry';
import {
  createDefaultSimConfig,
  resetSimConfig,
  sanitizeSimConfig,
  updateSimConfig,
} from '../src/config/simConfig';
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';
import { withSeededRng } from '../src/sim/rng';

function createAgent(id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo' | 'ginger'): CharacterAgent {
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

function createHarness() {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  const leases = new AgentLeaseManager();
  const director = new HouseholdActivityDirector(leases);
  const agents: ActivityAgents = {
    kandy: createAgent('kandy'),
    rani: createAgent('rani'),
    raja: createAgent('raja'),
    billie: createAgent('billie'),
    milo: createAgent('milo'),
    ginger: createAgent('ginger'),
  };
  agents.ginger!.isOutdoors = true;
  const allAgents = [agents.kandy, agents.rani, agents.raja, agents.billie, agents.milo];
  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const flaps: Array<-1 | 0 | 1> = [];
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => bubbles.push({ speakerId, text }),
    setDoorOpen: () => {},
    setCatFlapOpen: (dir) => flaps.push(dir),
    runTransientWorldMutation: (fn) => fn(),
  };
  return { grid, world, props, leases, director, agents, allAgents, bubbles, flaps, callbacks };
}

afterEach(() => {
  resetSimConfig();
});

describe('Milestone 1 (V2.50) — Calmer Pace & Billie Security Walk', () => {
  it('Task 1: defaults adopt calmer V2.50 smoke/coffee durations, billieSecurityWalk config, and v1->v2 default migration', () => {
    const def = createDefaultSimConfig();
    expect(def.version).toBe(2);
    expect(def.durations.smokeSec).toBe(18);
    expect(def.durations.coffeeSipSec).toBe(12);
    expect((def.routines as Record<string, { enabled: boolean; cooldownSec: number }>).billieSecurityWalk).toEqual({
      enabled: true,
      cooldownSec: 68,
    });

    // Returning user with v1 saved 'default' preset upgrades cleanly to calmer V2.50 defaults
    const upgradedDefault = sanitizeSimConfig({
      version: 1,
      activePreset: 'default',
      durations: { smokeSec: 10, coffeeSipSec: 5 },
    });
    expect(upgradedDefault.version).toBe(2);
    expect(upgradedDefault.durations.smokeSec).toBe(18);
    expect(upgradedDefault.durations.coffeeSipSec).toBe(12);

    // Returning user with v1 'custom' preset preserves their own explicit overrides
    const preservedCustom = sanitizeSimConfig({
      version: 1,
      activePreset: 'custom',
      durations: { smokeSec: 9, coffeeSipSec: 6 },
    });
    expect(preservedCustom.durations.smokeSec).toBe(9);
    expect(preservedCustom.durations.coffeeSipSec).toBe(6);
  });

  it('Task 1: Kandy smoke break (~18s) and coffee sipping (~12s) complete without premature hard-timeout even at slow tempo', () => {
    updateSimConfig((draft) => {
      draft.global.actionTempo = 0.75; // 18/0.75 = 24s smoke, 12/0.75 = 16s coffee sip!
    });

    // Smoke break test
    const hs = createHarness();
    expect(
      hs.director.triggerKandySmokeBreak(hs.grid, hs.world, hs.props, hs.agents, hs.allAgents, hs.callbacks)
    ).toBe(true);
    let smokeSec = 0;
    for (let tick = 0; tick < 900; tick++) {
      hs.director.update(0.05, hs.grid, hs.world, hs.props, hs.agents, hs.allAgents, false, 'afternoon', 'clear', hs.callbacks);
      for (const a of hs.allAgents) a.update(0.05, hs.grid, hs.world, hs.allAgents, false, 'afternoon');
      if (hs.agents.kandy.isSmoking) smokeSec += 0.05;
      else if (smokeSec > 0 && hs.director.smokeBreakPhase === 'idle') break;
    }
    expect(smokeSec).toBeGreaterThanOrEqual(23.5);
    expect(hs.director.smokeBreakPhase).toBe('idle');

    // Coffee sipping test
    const hc = createHarness();
    hc.agents.kandy.position = { x: 3.25, y: 0, z: 2.25 };
    expect(
      hc.director.triggerKandyCoffeeRoutine(hc.grid, hc.world, hc.agents, hc.allAgents, hc.callbacks, 'kitchen')
    ).toBe(true);
    let sipSec = 0;
    let sawReturn = false;
    for (let tick = 0; tick < 900; tick++) {
      hc.director.update(0.05, hc.grid, hc.world, hc.props, hc.agents, hc.allAgents, false, 'afternoon', 'clear', hc.callbacks);
      for (const a of hc.allAgents) a.update(0.05, hc.grid, hc.world, hc.allAgents, false, 'afternoon');
      if (hc.director.kandyCoffeePhase === 'drinking') sipSec += 0.05;
      if (hc.director.kandyCoffeePhase === 'returning_mug') sawReturn = true;
      if (sawReturn && hc.director.kandyCoffeePhase === 'idle') break;
    }
    expect(sipSec).toBeGreaterThanOrEqual(15.5);
    expect(sawReturn).toBe(true);
    expect(hc.director.kandyCoffeePhase).toBe('idle');
  });

  it('Task 1: cats snooze more often and longer during daytime, and Milo naps regularly on his plaid blanket', () => {
    const metrics = withSeededRng(20260250, () => {
      const h = createHarness();
      let catNapTicks = 0;
      let miloBlanketNapTicks = 0;
      let maxRaniNapStreak = 0;
      let curRaniNapStreak = 0;

      // Simulate 160 seconds of calm afternoon autonomy
      for (let tick = 0; tick < 1600; tick++) {
        for (const a of h.allAgents) {
          a.update(0.1, h.grid, h.world, h.allAgents, true, 'afternoon');
        }
        for (const cat of [h.agents.rani, h.agents.raja, h.agents.billie]) {
          if (cat.state === 'napping') catNapTicks++;
        }
        if (h.agents.rani.state === 'napping') {
          curRaniNapStreak++;
          if (curRaniNapStreak > maxRaniNapStreak) maxRaniNapStreak = curRaniNapStreak;
        } else {
          curRaniNapStreak = 0;
        }
        if (h.agents.milo.state === 'napping' && h.agents.milo.getActiveSlot()?.defId === 'milo_blanket') {
          miloBlanketNapTicks++;
        }
      }
      return {
        catNapSec: catNapTicks * 0.1,
        miloBlanketNapSec: miloBlanketNapTicks * 0.1,
        maxRaniNapSec: maxRaniNapStreak * 0.1,
      };
    });

    // Across 3 cats over 160s, total cat nap time should be substantial (>= 90s combined),
    // Queen Rani should take at least one genuine long snooze (>= 16s),
    // and Milo should nap under his plaid blanket (>= 10s) even in the afternoon!
    expect(metrics.catNapSec).toBeGreaterThanOrEqual(90);
    expect(metrics.maxRaniNapSec).toBeGreaterThanOrEqual(16);
    expect(metrics.miloBlanketNapSec).toBeGreaterThanOrEqual(10);
  });
});
