import { describe, expect, it } from 'vitest';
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

interface IntegratedHarness {
  grid: NavGrid;
  world: WorldRegistry;
  props: TabletopPropManager;
  agents: ActivityAgents;
  allAgents: CharacterAgent[];
  director: HouseholdActivityDirector;
  petDirector: PetBehaviorDirector;
  callbacks: ActivityCallbacks;
  bubbles: Array<{ id: string; text: string }>;
  tugVfxActive: boolean;
  stepTick: (
    dt?: number,
    opts?: { autonomy?: boolean; suppressAuto?: boolean }
  ) => void;
}

function createIntegratedHarness(): IntegratedHarness {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(true);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 14, z: 6 },
    maxSpeed: 1.75,
    radius: 0.28,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 19, z: 7 },
    maxSpeed: 1.35,
    radius: 0.22,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 15, z: 5 },
    maxSpeed: 1.65,
    radius: 0.21,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 5, z: 5 },
    maxSpeed: 1.4,
    radius: 0.22,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 6, z: 4 },
    maxSpeed: 1.55,
    radius: 0.22,
  });

  const agents: ActivityAgents = { kandy, rani, raja, billie, milo };
  const allAgents = [kandy, rani, raja, billie, milo];
  const director = new HouseholdActivityDirector();
  const petDirector = new PetBehaviorDirector();
  director.syncHomePositions(world);

  const bubbles: Array<{ id: string; text: string }> = [];
  const harness: IntegratedHarness = {
    grid,
    world,
    props,
    agents,
    allAgents,
    director,
    petDirector,
    bubbles,
    tugVfxActive: false,
    callbacks: {
      showBubble: (id, _label, _color, text) => {
        bubbles.push({ id, text });
      },
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn) => fn(),
      setTugRopeVFX: (active) => {
        harness.tugVfxActive = active;
      },
    },
    stepTick: (dt = 0.05, opts = {}) => {
      const autonomy = opts.autonomy ?? false;
      const suppressAuto = opts.suppressAuto ?? true;
      director.update(
        dt,
        grid,
        world,
        props,
        agents,
        allAgents,
        autonomy,
        'afternoon',
        'clear',
        harness.callbacks,
        suppressAuto
      );
      petDirector.update(
        dt,
        grid,
        world,
        billie,
        milo,
        raja,
        autonomy,
        harness.callbacks.showBubble,
        allAgents
      );
      for (const a of allAgents) {
        a.update(dt, grid, world, allAgents, autonomy, 'afternoon');
      }
    },
  };

  return harness;
}

describe('V2.44 — Milo Tug-of-War / Red Laser / Bowl Guard / Cat Flap Floor-Burial & Wall-Clipping Regression Suite', () => {
  it('1. Bowl Guard teardown in billie_holding NEVER strips Milo script lock during Tug-of-War + Red Laser + Cat Flap autonomy', () => {
    const h = createIntegratedHarness();
    const { milo, billie, raja, kandy } = h.agents;

    // 1. Put Milo sneaking food from the Kitchen cat bowls so Billie Bowl Guardian fires
    const catBowls = h.world.getAll().find((o) => o.def.defId === 'pet_bowls')!;
    expect(catBowls).toBeDefined();
    const bowlSlot = h.world.resolveSlots(catBowls, 'dog')[0];
    expect(bowlSlot).toBeDefined();
    expect(milo.goToSlot(h.grid, bowlSlot, h.allAgents)).toBe(true);

    // Step until Milo is actively eating from pet_bowls and Billie Bowl Guardian triggers
    h.petDirector.zeroCooldowns();
    let bowlGuardTriggered = false;
    for (let i = 0; i < 200; i++) {
      h.stepTick(0.05, { autonomy: false, suppressAuto: true });
      if (h.petDirector.isBowlGuardActive) {
        bowlGuardTriggered = true;
        break;
      }
    }
    expect(bowlGuardTriggered).toBe(true);
    expect(milo.inScriptOverride).toBe(true);

    // 2. Step until Billie finishes staring down and releases Milo into billie_holding (2.0s window!)
    let enteredHoldingWindow = false;
    for (let i = 0; i < 200; i++) {
      h.stepTick(0.05, { autonomy: false, suppressAuto: true });
      if (h.petDirector.isBowlGuardActive && !milo.inScriptOverride) {
        enteredHoldingWindow = true;
        break;
      }
    }
    expect(enteredHoldingWindow).toBe(true);
    expect(h.petDirector.isBowlGuardActive).toBe(true);
    expect(billie.inScriptOverride).toBe(true);

    // 3. Reproduce exact video overlap: Kandy & Raja start Red Laser Frenzy AND Milo starts Tug-of-War
    //    while Billie is still in `billie_holding`!
    const laserOk = h.director.triggerRajaLaserFrenzy(
      h.grid,
      h.world,
      h.agents,
      h.allAgents,
      h.callbacks,
      true
    );
    expect(laserOk).toBe(true);
    expect(kandy.inScriptOverride).toBe(true);
    expect(raja.inScriptOverride).toBe(true);

    const tugOk = h.director.triggerMiloTugRope(
      h.grid,
      h.world,
      h.agents,
      h.allAgents,
      h.callbacks,
      {
        forcedDecisions: { billie: true, rani: false, raja: false },
        forcedRoundWinners: ['milo', 'cat', 'milo'],
      }
    );
    expect(tugOk).toBe(true);
    expect(milo.inScriptOverride).toBe(true);

    // 4. Zero ALL autonomous cooldowns so Cat Flap & Zoomies try aggressively to fire on every tick
    //    as Billie's `billie_holding` finishes and calls `teardownBowlGuard`!
    h.director.zeroAllAutoCooldowns();
    h.petDirector.zeroCooldowns();

    let sawBowlGuardEndDuringTug = false;
    let sawTugComplete = false;
    for (let i = 0; i < 700; i++) {
      h.stepTick(0.05, { autonomy: true, suppressAuto: false });

      if (h.director.isMiloTugActive) {
        if (!h.petDirector.isBowlGuardActive) {
          sawBowlGuardEndDuringTug = true;
        }
        // CRITICAL INVARIANTS while Tug-of-War is active:
        expect(milo.inScriptOverride).toBe(true);
        expect(milo.isOutdoors).toBe(false);
        expect(h.director.isCatUsingCatFlap('milo')).toBe(false);
        expect(h.petDirector.isPlayChaseActive).toBe(false);
        expect(milo.position.y).toBeGreaterThanOrEqual(-0.001);
      } else {
        sawTugComplete = true;
      }

      // Universal invariant: Milo must NEVER be buried below floor level (GRASS_Y = -0.11m) while inside the house!
      const insideHouse =
        milo.position.x >= 0.35 &&
        milo.position.x <= 11.65 &&
        milo.position.z >= 0.35 &&
        milo.position.z <= 4.65;
      if (insideHouse) {
        expect(milo.position.y).toBeGreaterThanOrEqual(-0.001);
      }
    }

    expect(sawBowlGuardEndDuringTug).toBe(true);
    expect(sawTugComplete).toBe(true);
    expect(h.tugVfxActive).toBe(false);
    expect(h.world.getAll().some((o) => o.def.defId === 'milo_tug_rope')).toBe(true);
  });

  it('2. Cat Flap to_flap_in NEVER marks Milo outdoors from Living Room if his path empties early', () => {
    const h = createIntegratedHarness();
    const { milo } = h.agents;

    // Place Milo deep inside the Living Room
    milo.position = { x: 9.25, y: 0, z: 3.25 };
    milo.floor = 0;

    const ok = h.director.triggerCatFlapTrip(
      milo,
      h.grid,
      h.agents,
      h.allAgents,
      h.callbacks
    );
    expect(ok).toBe(true);
    expect(h.director.isCatUsingCatFlap('milo')).toBe(true);

    // Forcibly wipe Milo's path 4 times in a row while still in Living Room (exceeding repath retries!)
    for (let retry = 0; retry < 4; retry++) {
      milo.path = [];
      h.stepTick(0.05);
      // MUST NEVER flip isOutdoors=true or sink to GRASS_Y inside Living Room!
      expect(milo.isOutdoors).toBe(false);
      expect(milo.position.y).toBeGreaterThanOrEqual(-0.001);
    }

    // After exceeding repath retries while not at the Kitchen cat flap, trip must abort cleanly indoors
    expect(h.director.isCatUsingCatFlap('milo')).toBe(false);
    expect(milo.isOutdoors).toBe(false);
    expect(milo.inScriptOverride).toBe(false);
    expect(milo.position.y).toBeGreaterThanOrEqual(-0.001);

    // Now test single transient path clear: Milo repaths cleanly to Kitchen cat flap and only goes outdoors AT the flap!
    const ok2 = h.director.triggerCatFlapTrip(
      milo,
      h.grid,
      h.agents,
      h.allAgents,
      h.callbacks
    );
    expect(ok2).toBe(true);
    h.stepTick(0.05);
    milo.path = []; // single transient interruption

    let wentOutdoorsAtFlap = false;
    for (let i = 0; i < 400; i++) {
      h.stepTick(0.05);
      if (milo.isOutdoors) {
        // Must have reached the Kitchen Back Door cat flap (3.5, 4.52) before going outdoors!
        const distToFlap = Math.hypot(milo.position.x - 3.5, milo.position.z - 4.52);
        expect(distToFlap).toBeLessThan(1.05);
        wentOutdoorsAtFlap = true;
        break;
      }
      expect(milo.position.y).toBeGreaterThanOrEqual(-0.001);
    }
    expect(wentOutdoorsAtFlap).toBe(true);
  });

  it('3. Cat Flap strictly refuses pets busy in Tug-of-War or Belly Roll even if script override were cleared', () => {
    const h = createIntegratedHarness();
    const { milo } = h.agents;

    const tugOk = h.director.triggerMiloTugRope(
      h.grid,
      h.world,
      h.agents,
      h.allAgents,
      h.callbacks
    );
    expect(tugOk).toBe(true);

    // Even if a rogue caller cleared inScriptOverride, isPetBusyInHouseholdRoutine blocks Cat Flap!
    milo.inScriptOverride = false;
    const flapDuringTug = h.director.triggerCatFlapTrip(
      milo,
      h.grid,
      h.agents,
      h.allAgents,
      h.callbacks
    );
    expect(flapDuringTug).toBe(false);
    expect(h.director.isCatUsingCatFlap('milo')).toBe(false);

    // Clean up Tug and test Belly Roll exclusion
    h.director.cancelAll(h.agents, h.world, h.callbacks, h.grid);
    const bellyOk = h.director.triggerPetBellyRoll(
      'milo',
      h.grid,
      h.agents,
      h.allAgents,
      h.callbacks,
      'billie'
    );
    expect(bellyOk).toBe(true);
    milo.inScriptOverride = false;
    const flapDuringBelly = h.director.triggerCatFlapTrip(
      milo,
      h.grid,
      h.agents,
      h.allAgents,
      h.callbacks
    );
    expect(flapDuringBelly).toBe(false);
  });

  it('4. Red Laser Frenzy teardown preserves Queen Rani active belly_roll animation', () => {
    const h = createIntegratedHarness();
    const { rani, raja, kandy } = h.agents;

    // Keep Rani in Kitchen initially so she does not join laser rani_tease; Kandy & Raja in Living Room
    rani.position = { x: 2.25, y: 0, z: 2.25 };
    kandy.position = { x: 7.25, y: 0, z: 3.25 };
    raja.position = { x: 7.75, y: 0, z: 2.75 };

    expect(
      h.director.triggerRajaLaserFrenzy(
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        true
      )
    ).toBe(true);

    // Advance until laser reaches finishing phase (right before teardownRajaLaserFrenzy fires)
    let reachedFinishing = false;
    for (let i = 0; i < 400; i++) {
      h.stepTick(0.05);
      if (h.director.rajaLaserPhase === 'finishing') {
        reachedFinishing = true;
        break;
      }
    }
    expect(reachedFinishing).toBe(true);

    // Start Queen Rani's belly roll with Billie right before Red Laser tears down!
    expect(
      h.director.triggerPetBellyRoll(
        'rani',
        h.grid,
        h.agents,
        h.allAgents,
        h.callbacks,
        'billie'
      )
    ).toBe(true);
    expect(rani.catAction).toBe('belly_roll');

    // Step past Red Laser teardown
    for (let i = 0; i < 40; i++) {
      h.stepTick(0.05);
      if (!h.director.isRajaLaserFrenzyActive) break;
    }
    expect(h.director.isRajaLaserFrenzyActive).toBe(false);
    // Rani's belly_roll (or belly_roll_bliss) MUST still be intact!
    expect(['belly_roll', 'belly_roll_bliss']).toContain(rani.catAction);
    expect(h.director.isBellyRollActive).toBe(true);
  });

  it('5. Raja + Milo Play-Chase refuses outdoor/freeform/napping pets and aborts safely without wiping outdoor overrides', () => {
    const h = createIntegratedHarness();
    const { raja, milo } = h.agents;

    // Place Raja & Milo close together on floor 0
    raja.position = { x: 7.5, y: 0, z: 2.5 };
    milo.position = { x: 8.2, y: 0, z: 2.5 };
    h.petDirector.zeroCooldowns();

    milo.isOutdoors = true;
    expect(
      h.petDirector.triggerPlayChase(h.grid, raja, milo, h.callbacks.showBubble, h.allAgents)
    ).toBe(false);
    milo.isOutdoors = false;

    milo.inFreeformMotion = true;
    expect(
      h.petDirector.triggerPlayChase(h.grid, raja, milo, h.callbacks.showBubble, h.allAgents)
    ).toBe(false);
    milo.inFreeformMotion = false;

    raja.state = 'napping';
    expect(
      h.petDirector.triggerPlayChase(h.grid, raja, milo, h.callbacks.showBubble, h.allAgents)
    ).toBe(false);
    raja.state = 'idle';

    // When both are indoors and free, Play-Chase starts cleanly
    expect(
      h.petDirector.triggerPlayChase(h.grid, raja, milo, h.callbacks.showBubble, h.allAgents)
    ).toBe(true);
    expect(h.petDirector.isPlayChaseActive).toBe(true);

    // If Milo somehow flips outdoors mid-chase, Play-Chase aborts immediately without wiping Milo's outdoor override
    milo.isOutdoors = true;
    h.petDirector.update(
      0.05,
      h.grid,
      h.world,
      h.agents.billie,
      milo,
      raja,
      true,
      h.callbacks.showBubble,
      h.allAgents
    );
    expect(h.petDirector.isPlayChaseActive).toBe(false);
    expect(milo.inScriptOverride).toBe(true);
    expect(raja.inScriptOverride).toBe(false);
  });
});
