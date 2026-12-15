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

  it('Task 2A: Billie Security Walk patrols indoor rooms + garden perimeter via cat flap in clear daytime and releases lease cleanly', () => {
    const h = createHarness();

    expect(
      h.director.triggerBillieSecurityWalk(
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        h.callbacks,
        'clear',
        'afternoon'
      )
    ).toBe(true);
    expect(h.director.isBillieSecurityWalkActive).toBe(true);

    const visitedRooms = new Set<string>();
    let sawOutdoors = false;
    let sawWestLawn = false;
    let sawFrontGarden = false;

    for (let tick = 0; tick < 2400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (!h.agents.billie.isOutdoors && !h.agents.billie.onStairs) {
        visitedRooms.add(h.agents.billie.currentRoom);
      }
      if (h.agents.billie.isOutdoors) {
        sawOutdoors = true;
        if (h.agents.billie.position.x < -3.0) sawWestLawn = true;
        if (h.agents.billie.position.x > 13.0) sawFrontGarden = true;
      }
      if (!h.director.isBillieSecurityWalkActive) break;
    }

    expect(h.director.isBillieSecurityWalkActive).toBe(false);
    expect(h.director.billieSecurityWalkPhase).toBe('idle');
    expect(visitedRooms.has('kitchen')).toBe(true);
    expect(visitedRooms.has('living_room')).toBe(true);
    expect(visitedRooms.has('bedroom_1')).toBe(true);
    expect(visitedRooms.has('bathroom')).toBe(true);
    expect(sawOutdoors).toBe(true);
    expect(sawWestLawn).toBe(true);
    expect(sawFrontGarden).toBe(true);
    expect(h.flaps).toContain(-1);
    expect(h.flaps).toContain(1);
    expect(h.agents.billie.isOutdoors).toBe(false);
    expect(h.agents.billie.inScriptOverride).toBe(false);
    expect(h.agents.billie.isSecurityMode).toBe(false);
    expect(h.leases.hasLease(h.agents.billie)).toBe(false);

    const billieLines = h.bubbles.filter((b) => b.speakerId === 'billie').map((b) => b.text.toLowerCase());
    expect(billieLines.some((l) => l.includes('clear') || l.includes('secure'))).toBe(true);
  });

  it('Task 2B: Billie Security Walk specifically remarks on knocked tabletop props AND Raja shredded bathroom toilet paper', () => {
    const h = createHarness();
    // Knock a Living Room coffee table mug onto the floor and spawn Bathroom TP mess
    expect(h.props.knockProp('coffee_table_mug', 'raja')).toBe(true);
    for (let i = 0; i < 30; i++) h.props.update(0.05, h.world);
    expect(h.props.getKnocked().some((p) => p.id === 'coffee_table_mug')).toBe(true);
    h.director.spawnBathroomTpMessNow(h.callbacks);

    expect(
      h.director.triggerBillieSecurityWalk(
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        h.callbacks,
        'rain',
        'afternoon'
      )
    ).toBe(true);

    for (let tick = 0; tick < 1600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'rain', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (!h.director.isBillieSecurityWalkActive) break;
    }

    expect(h.director.isBillieSecurityWalkActive).toBe(false);
    const billieLines = h.bubbles.filter((b) => b.speakerId === 'billie').map((b) => b.text.toLowerCase());
    expect(billieLines.some((l) => l.includes('coffee mug') || l.includes('knocked'))).toBe(true);
    expect(billieLines.some((l) => l.includes('loo roll') || l.includes('toilet paper'))).toBe(true);
  });

  it('Task 2C: Billie Security Walk skips outdoor garden perimeter cleanly during rain or night', () => {
    for (const scenario of [
      { weather: 'rain' as const, timeOfDay: 'afternoon' as const },
      { weather: 'clear' as const, timeOfDay: 'night' as const },
    ]) {
      const h = createHarness();
      expect(
        h.director.triggerBillieSecurityWalk(
          h.grid,
          h.world,
          h.props,
          h.agents,
          h.allAgents,
          h.callbacks,
          scenario.weather,
          scenario.timeOfDay
        )
      ).toBe(true);

      let sawOutdoors = false;
      for (let tick = 0; tick < 1600; tick++) {
        h.director.update(
          0.05,
          h.grid,
          h.world,
          h.props,
          h.agents,
          h.allAgents,
          false,
          scenario.timeOfDay,
          scenario.weather,
          h.callbacks
        );
        for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, scenario.timeOfDay);
        if (h.agents.billie.isOutdoors) sawOutdoors = true;
        if (!h.director.isBillieSecurityWalkActive) break;
      }

      expect(h.director.isBillieSecurityWalkActive).toBe(false);
      expect(sawOutdoors).toBe(false);
      expect(h.flaps).toHaveLength(0);
      expect(h.leases.hasLease(h.agents.billie)).toBe(false);
    }
  });

  it('Task 2D: preemption mid-patrol by Ginger Intruder (indoors) or Set Scene (outdoors) grounds Billie safely with zero stuck state', () => {
    // 1. Ginger Intruder preempts Billie indoors mid-patrol
    const h1 = createHarness();
    h1.agents.billie.position = { x: 8.25, y: 0, z: 2.75 }; // Living Room
    expect(
      h1.director.triggerBillieSecurityWalk(h1.grid, h1.world, h1.props, h1.agents, h1.allAgents, h1.callbacks, 'clear', 'afternoon')
    ).toBe(true);
    expect(h1.director.isBillieSecurityWalkActive).toBe(true);
    expect(
      h1.director.triggerGingerIntruder(h1.grid, h1.world, h1.agents, h1.allAgents, h1.callbacks)
    ).toBe(true);
    expect(h1.director.isBillieSecurityWalkActive).toBe(false);
    expect(h1.director.isGingerIntruderActive).toBe(true);

    // 2. Set Scene preemption while Billie is OUTDOORS on the garden perimeter!
    const h2 = createHarness();
    expect(
      h2.director.triggerBillieSecurityWalk(h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, h2.callbacks, 'clear', 'afternoon')
    ).toBe(true);

    let reachedOutdoors = false;
    for (let tick = 0; tick < 2000; tick++) {
      h2.director.update(0.05, h2.grid, h2.world, h2.props, h2.agents, h2.allAgents, false, 'afternoon', 'clear', h2.callbacks);
      for (const a of h2.allAgents) a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'afternoon');
      if (h2.agents.billie.isOutdoors && h2.agents.billie.position.x < -2.0) {
        reachedOutdoors = true;
        break;
      }
    }
    expect(reachedOutdoors).toBe(true);

    h2.director.tidyForSetScene(['billie'], h2.agents, h2.world, h2.callbacks, h2.grid);
    expect(h2.director.isBillieSecurityWalkActive).toBe(false);
    expect(h2.agents.billie.isOutdoors).toBe(false);
    expect(h2.agents.billie.inScriptOverride).toBe(false);
    expect(h2.agents.billie.isSecurityMode).toBe(false);
    expect(h2.agents.billie.floor).toBe(0);
    expect(h2.agents.billie.position.y).toBe(0);
    expect(h2.leases.hasLease(h2.agents.billie)).toBe(false);
  });

  it('Pro Review Important #1 & #4: outdoor Security Walk routes through open Front Gate (never through South/East brick walls) and aborts outdoor leg on mid-walk rain', () => {
    const h = createHarness();
    expect(
      h.director.triggerBillieSecurityWalk(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks, 'clear', 'afternoon')
    ).toBe(true);

    let hitSouthBrickWall = false;
    let hitEastBrickWall = false;
    for (let tick = 0; tick < 3600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.billie.isOutdoors) {
        const { x, z } = h.agents.billie.position;
        // Front-garden South return wall: X: 12.55..15.10, Z = 6.86 (±0.18m thickness)
        if (x >= 12.55 && x <= 15.1 && z >= 6.68 && z <= 7.04) hitSouthBrickWall = true;
        // Front-garden East wall south of gate: X = 15.08 (±0.16m), Z: 2.38..6.88
        if (x >= 14.92 && x <= 15.24 && z >= 2.38 && z <= 6.88) hitEastBrickWall = true;
      }
      if (!h.director.isBillieSecurityWalkActive) break;
    }

    expect(h.director.isBillieSecurityWalkActive).toBe(false);
    expect(hitSouthBrickWall).toBe(false);
    expect(hitEastBrickWall).toBe(false);

    // Mid-walk rain cuts garden patrol short without visiting the Front Garden!
    const hRain = createHarness();
    expect(
      hRain.director.triggerBillieSecurityWalk(hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, hRain.callbacks, 'clear', 'afternoon')
    ).toBe(true);

    let weather: 'clear' | 'rain' = 'clear';
    let sawFrontAfterRain = false;
    for (let tick = 0; tick < 2400; tick++) {
      hRain.director.update(0.05, hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, false, 'afternoon', weather, hRain.callbacks);
      for (const a of hRain.allAgents) a.update(0.05, hRain.grid, hRain.world, hRain.allAgents, false, 'afternoon');
      if (weather === 'clear' && hRain.agents.billie.isOutdoors && hRain.agents.billie.position.x < -3.0) {
        weather = 'rain';
      }
      if (weather === 'rain' && hRain.agents.billie.isOutdoors && hRain.agents.billie.position.x > 13.0) {
        sawFrontAfterRain = true;
      }
      if (!hRain.director.isBillieSecurityWalkActive) break;
    }
    expect(weather).toBe('rain');
    expect(hRain.director.isBillieSecurityWalkActive).toBe(false);
    expect(hRain.agents.billie.isOutdoors).toBe(false);
    expect(sawFrontAfterRain).toBe(false);
  });

  it('Pro Review Important #3 & #5: slow-speed/slow-tempo timeouts scale cleanly and v1->v2 migration upgrades named presets without dropping partial JSON', () => {
    // 1. Named v1 preset 'chill_evening' upgrades cleanly to V2.50 canonical values (24s / 16s)
    const upgradedChill = sanitizeSimConfig({
      version: 1,
      activePreset: 'chill_evening',
      durations: { smokeSec: 14, coffeeSipSec: 8 },
    });
    expect(upgradedChill.version).toBe(2);
    expect(upgradedChill.activePreset).toBe('chill_evening');
    expect(upgradedChill.durations.smokeSec).toBe(24);
    expect(upgradedChill.durations.coffeeSipSec).toBe(16);

    // 2. Partial JSON snippet omitting `version` preserves caller overrides instead of discarding them!
    const partialDefault = sanitizeSimConfig({
      activePreset: 'default',
      durations: { smokeSec: 25, coffeeSipSec: 15 },
    });
    expect(partialDefault.durations.smokeSec).toBe(25);
    expect(partialDefault.durations.coffeeSipSec).toBe(15);

    // 3. Slow Kandy coffee fill (coffeeFillSec=6, actionTempo=0.4, speed=0.35) does NOT prematurely timeout!
    updateSimConfig((d) => {
      d.global.actionTempo = 0.4;
      d.characterSpeeds.kandy = 0.35;
      d.durations.coffeeFillSec = 6.0;
      d.durations.coffeeSipSec = 2.0;
    });
    const h = createHarness();
    h.agents.kandy.position = { x: 10.5, y: 0, z: 5.5 }; // Far Living Room corner
    expect(
      h.director.triggerKandyCoffeeRoutine(h.grid, h.world, h.agents, h.allAgents, h.callbacks, 'kitchen')
    ).toBe(true);
    let sawDrinking = false;
    for (let tick = 0; tick < 2000; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.kandyCoffeePhase === 'drinking') sawDrinking = true;
      if (sawDrinking && h.director.kandyCoffeePhase === 'idle') break;
    }
    expect(sawDrinking).toBe(true);
    expect(h.director.kandyCoffeePhase).toBe('idle');
  });
});
