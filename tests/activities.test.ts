import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SoundEngine, type SoundEffectId } from '../src/audio/SoundEngine';
import {
  PERSONALITY_DREAM_EMOJIS,
  SLEEP_SNORE_EMOJIS,
  isEligibleForNightDream,
  pickSleepBubbleChoice,
  type SleepCharacterId,
} from '../src/dialogue/sleepDreams';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  FurnitureCutawayController,
  getFurnitureCutawayStyle,
  getFurnitureWorldBackNormal,
} from '../src/render/FurnitureCutaway';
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

function createHouseholdHarness() {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);
  const props = new TabletopPropManager(false);
  props.update(0, world);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 17, z: 6 },
    maxSpeed: 1.75,
    radius: 0.24,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 20, z: 4 },
    maxSpeed: 1.35,
    radius: 0.16,
    energyLevel: 'chill',
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 15, z: 6 },
    maxSpeed: 2.05,
    radius: 0.16,
    energyLevel: 'high',
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 5, z: 6 },
    maxSpeed: 1.15,
    radius: 0.18,
    energyLevel: 'chill',
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 19, z: 7 },
    maxSpeed: 2.15,
    radius: 0.14,
    energyLevel: 'high',
  });
  const ginger = new CharacterAgent({
    id: 'ginger',
    displayName: 'Ginger Intruder',
    species: 'cat',
    startTile: { floor: 0, x: 7, z: 9 },
    maxSpeed: 1.75,
    radius: 0.16,
    energyLevel: 'high',
  });
  ginger.isOutdoors = true;
  ginger.inScriptOverride = true;

  const agents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
  const allAgents = [kandy, rani, raja, billie, milo];
  const director = new HouseholdActivityDirector();
  director.syncHomePositions(world);

  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: SoundEffectId[] = [];
  const doorState: Record<'front' | 'back', boolean> = { front: false, back: false };
  const flapHistory: Array<-1 | 0 | 1> = [];
  const flowers: Array<{ kind: 'yellow_flower' | 'red_rose' | 'candy_stick'; x: number; z: number }> = [];
  const birdState = { sawActive: false, active: false, maxY: -10, pos: { x: 0, y: 0, z: 0 } };
  const squirrelState = { sawActive: false, active: false, sawBounding: false, pos: { x: 0, y: 0, z: 0 } };
  const cabinetState = { mjolnirVisible: true };
  const routineVfx = {
    counterKettleVisible: true,
    sawKettleHidden: false,
    bathTapActive: false,
    sawBathTapOn: false,
    kitchenTapActive: false,
    sawKitchenTapOn: false,
    peeStreamActive: false,
    sawPeeStreamOn: false,
    flushCount: 0,
    policeSirenActive: false,
    sawPoliceSirenOn: false,
    policeSirenStopCount: 0,
    waterSprayCount: 0,
    tpMessAmount: 0,
    maxTpMessAmount: 0,
    sawTpFluttering: false,
    laserActive: false,
    sawLaserActive: false,
    laserDotPositions: [] as Array<{ x: number; y: number; z: number }>,
    mirrorGlow: 0,
    maxMirrorGlow: 0,
    mirrorLacyOpacity: 0,
    maxMirrorLacyOpacity: 0,
    mirrorPeeActive: false,
    sawMirrorPeeOn: false,
    sawLacyFadingDuringPee: false,
  };
  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    setDoorOpen: (which, open) => {
      doorState[which] = open;
    },
    setCatFlapOpen: (dir) => {
      flapHistory.push(dir);
    },
    spawnGardenFlower: (kind, x, z) => {
      flowers.push({ kind, x, z });
    },
    setGardenBirdState: (active, pos) => {
      birdState.active = active;
      if (active) {
        birdState.sawActive = true;
        if (pos) {
          birdState.pos = { ...pos };
          if (pos.y > birdState.maxY) birdState.maxY = pos.y;
        }
      }
    },
    setGardenSquirrelState: (active, pos, _yaw, bounding) => {
      squirrelState.active = active;
      if (active) {
        squirrelState.sawActive = true;
        if (pos) squirrelState.pos = { ...pos };
        if (bounding) squirrelState.sawBounding = true;
      }
    },
    runTransientWorldMutation: (fn) => fn(),
    playSound: (id) => {
      sounds.push(id);
    },
    setCabinetMjolnirVisible: (visible) => {
      cabinetState.mjolnirVisible = visible;
    },
    setCounterKettleVisible: (visible) => {
      routineVfx.counterKettleVisible = visible;
      if (!visible) routineVfx.sawKettleHidden = true;
    },
    setBathroomTapVFX: (active) => {
      routineVfx.bathTapActive = active;
      if (active) routineVfx.sawBathTapOn = true;
    },
    setKitchenTapVFX: (active) => {
      routineVfx.kitchenTapActive = active;
      if (active) routineVfx.sawKitchenTapOn = true;
    },
    setToiletPeeVFX: (active) => {
      routineVfx.peeStreamActive = active;
      if (active) routineVfx.sawPeeStreamOn = true;
    },
    triggerToiletFlushVFX: () => {
      routineVfx.flushCount += 1;
    },
    setPoliceSiren: (active) => {
      if (active) {
        routineVfx.sawPoliceSirenOn = true;
      } else if (routineVfx.policeSirenActive) {
        routineVfx.policeSirenStopCount += 1;
      }
      routineVfx.policeSirenActive = active;
    },
    triggerWaterSprayVFX: () => {
      routineVfx.waterSprayCount += 1;
    },
    setBathroomTPMessVFX: (amount, fluttering) => {
      routineVfx.tpMessAmount = amount;
      if (amount > routineVfx.maxTpMessAmount) routineVfx.maxTpMessAmount = amount;
      if (fluttering) routineVfx.sawTpFluttering = true;
    },
    setRedLaserDotVFX: (active, _origin, dotPos) => {
      routineVfx.laserActive = active;
      if (active) {
        routineVfx.sawLaserActive = true;
        if (dotPos) routineVfx.laserDotPositions.push({ ...dotPos });
      }
    },
    setMagicMirrorVFX: (glow, lacyOpacity, peeActive) => {
      if (peeActive && lacyOpacity < routineVfx.mirrorLacyOpacity) {
        routineVfx.sawLacyFadingDuringPee = true;
      }
      routineVfx.mirrorGlow = glow;
      if (glow > routineVfx.maxMirrorGlow) routineVfx.maxMirrorGlow = glow;
      routineVfx.mirrorLacyOpacity = lacyOpacity;
      if (lacyOpacity > routineVfx.maxMirrorLacyOpacity) {
        routineVfx.maxMirrorLacyOpacity = lacyOpacity;
      }
      routineVfx.mirrorPeeActive = peeActive;
      if (peeActive) routineVfx.sawMirrorPeeOn = true;
    },
  };

  return {
    grid,
    world,
    props,
    agents,
    allAgents,
    director,
    bubbles,
    sounds,
    doorState,
    flapHistory,
    flowers,
    birdState,
    squirrelState,
    cabinetState,
    routineVfx,
    callbacks,
  };
}

describe('V1.60 Household Activities: Door Service, Cat Flap, Blanket Routine, Milo Guard, Smoking & Thor', () => {
  it('Queen Rani waits STRICTLY outside until Kandy physically opens the Front Door (never enters alone!) and refuses rain', () => {
    // 1. Clear weather: Kandy starts UPSTAIRS in Bathroom, Rani starts DOWNSTAIRS in Living Room!
    const h = createHouseholdHarness();
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 2.75, y: 3, z: 2.75 };

    expect(h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'front')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'rani' && b.text.includes('Front door'))).toBe(true);

    // Step until Rani is outside and Kandy has closed the door behind her
    let sawFrontDoorOpen = false;
    for (let tick = 0; tick < 450; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.doorState.front) sawFrontDoorOpen = true;
      if (h.director.doorServicePhase === 'rani_outside') break;
    }
    expect(sawFrontDoorOpen).toBe(true);
    expect(h.agents.rani.isOutdoors).toBe(true);
    expect(h.doorState.front).toBe(false);

    // Move Kandy away across the Living Room and advance 24s with autonomy OFF:
    // Queen Rani MUST stay waiting OUTSIDE — she CANNOT enter without Kandy physically opening the door!
    h.agents.kandy.position = { x: 7.25, y: 0, z: 4.25 };
    h.agents.kandy.path = [];
    for (let tick = 0; tick < 480; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
    }
    expect(h.director.doorServicePhase).toBe('rani_waiting_return');
    expect(h.agents.rani.isOutdoors).toBe(true);
    expect(h.doorState.front).toBe(false);

    // Now summon Kandy to let Queen Rani back inside -> Kandy walks to the Front Door, opens it & lets her in!
    expect(h.director.summonKandyToLetRaniIn(h.grid, h.agents, h.allAgents, h.callbacks)).toBe(true);
    for (let tick = 0; tick < 400; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (!h.director.isDoorServiceActive) break;
    }

    expect(h.agents.rani.isOutdoors).toBe(false);
    expect(h.doorState.front).toBe(false);

    // 2. Rain weather: Rani inspects open doorway, refuses wet paws, stays indoors!
    const hRain = createHouseholdHarness();
    expect(hRain.director.triggerRaniDoorService(hRain.grid, hRain.agents, hRain.allAgents, hRain.callbacks, 'front')).toBe(true);
    let rainRaniOutdoors = false;
    for (let tick = 0; tick < 400; tick++) {
      hRain.director.update(0.05, hRain.grid, hRain.world, hRain.props, hRain.agents, hRain.allAgents, false, 'afternoon', 'rain', hRain.callbacks);
      for (const a of hRain.allAgents) a.update(0.05, hRain.grid, hRain.world, hRain.allAgents, false, 'afternoon');
      if (hRain.agents.rani.isOutdoors) rainRaniOutdoors = true;
      if (!hRain.director.isDoorServiceActive) break;
    }
    expect(rainRaniOutdoors).toBe(false);
    expect(hRain.bubbles.some((b) => b.speakerId === 'rani' && b.text.includes('creamy paw'))).toBe(true);
    expect(hRain.doorState.front).toBe(false);
  });

  it('Raja & Billie freely use the Back Door cat flap onto the patio, while Queen Rani refuses the cat flap and waits for Kandy to open the Back Door', () => {
    const h = createHouseholdHarness();

    // 1. Queen Rani strictly refuses the cat flap!
    expect(h.director.triggerCatFlapTrip(h.agents.rani, h.grid, h.agents, h.allAgents, h.callbacks)).toBe(false);

    // 2. Raja & Billie push out through the hinged Back Door cat flap onto the patio and return independently (Back Door stays shut!)
    expect(h.director.triggerCatFlapTrip(h.agents.raja, h.grid, h.agents, h.allAgents, h.callbacks)).toBe(true);
    expect(h.director.triggerCatFlapTrip(h.agents.billie, h.grid, h.agents, h.allAgents, h.callbacks)).toBe(true);

    let sawRajaOnPatio = false;
    let sawBillieOnPatio = false;
    for (let tick = 0; tick < 800; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.raja.isOutdoors && h.agents.raja.position.z > 5.2) sawRajaOnPatio = true;
      if (h.agents.billie.isOutdoors && h.agents.billie.position.z > 5.2) sawBillieOnPatio = true;
      if (
        sawRajaOnPatio &&
        sawBillieOnPatio &&
        !h.director.isCatUsingCatFlap('raja') &&
        !h.director.isCatUsingCatFlap('billie')
      ) {
        break;
      }
    }
    expect(sawRajaOnPatio).toBe(true);
    expect(sawBillieOnPatio).toBe(true);
    expect(h.agents.raja.isOutdoors).toBe(false);
    expect(h.agents.billie.isOutdoors).toBe(false);
    expect(h.doorState.back).toBe(false); // Back door NEVER needed to be opened for Raja & Billie!
    expect(h.flapHistory).toContain(-1); // Cat flap swung outward
    expect(h.flapHistory).toContain(1); // Cat flap swung inward
    expect(h.sounds).toContain('cat_flap');

    // 3. Queen Rani demands Kandy open the full Back Door to go out onto the patio & waits for Kandy to let her back in!
    expect(h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'back')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'rani' && b.text.toLowerCase().includes('cat flap'))).toBe(true);

    let sawBackDoorOpen = false;
    let sawRaniOnPatio = false;
    for (let tick = 0; tick < 1200; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, true, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.doorState.back) sawBackDoorOpen = true;
      if (h.agents.rani.isOutdoors && h.agents.rani.position.z > 5.2) sawRaniOnPatio = true;
      if (sawRaniOnPatio && !h.director.isDoorServiceActive) break;
    }
    expect(sawBackDoorOpen).toBe(true);
    expect(sawRaniOnPatio).toBe(true);
    expect(h.agents.rani.isOutdoors).toBe(false);
    expect(h.doorState.back).toBe(false);
  });

  it('Milo carries his plaid blanket upstairs to Bedroom 1 at night to sleep under it, and brings it back downstairs in the morning', () => {
    const h = createHouseholdHarness();
    expect(h.world.get('milo_blanket_1')).toMatchObject({ floor: 0, x: 13, z: 0 });

    // Night falls -> Milo picks up blanket, carries it up stairs to Bedroom 1, drops & sleeps under it!
    let sawMiloCarryingUp = false;
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'night', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'night');
      if (h.agents.milo.carriedItem === 'milo_blanket') sawMiloCarryingUp = true;
      if (h.world.get('milo_blanket_1')?.floor === 1 && h.agents.milo.state === 'napping') break;
    }

    expect(sawMiloCarryingUp).toBe(true);
    const upBlanket = h.world.get('milo_blanket_1')!;
    expect(upBlanket).toMatchObject({ floor: 1, x: 20, z: 4 });
    // Verify all 4 cardinal neighbors around Milo's upstairs blanket stay wide-open walkable carpet!
    expect(h.grid.isWalkable(1, upBlanket.x - 1, upBlanket.z)).toBe(true);
    expect(h.grid.isWalkable(1, upBlanket.x + 1, upBlanket.z)).toBe(true);
    expect(h.grid.isWalkable(1, upBlanket.x, upBlanket.z - 1)).toBe(true);
    expect(h.grid.isWalkable(1, upBlanket.x, upBlanket.z + 1)).toBe(true);
    expect(h.agents.milo.floor).toBe(1);
    expect(h.agents.milo.state).toBe('napping');
    expect(h.agents.milo.getActiveSlot()?.defId).toBe('milo_blanket');

    // Morning arrives -> Milo picks up blanket and carries it back down to under-stair alcove (13, 0)!
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.world.get('milo_blanket_1')?.floor === 0 && !h.director.isMiloBlanketRoutineActive) break;
    }

    expect(h.world.get('milo_blanket_1')).toMatchObject({ floor: 0, x: 13, z: 0 });
    expect(h.agents.milo.carriedItem).toBe('none');
    // Milo stands cleanly on an open walkable tile after dropping his blanket (never trapped inside it!)
    const finalMiloTile = h.agents.milo.getCurrentTile();
    expect(h.grid.isWalkable(finalMiloTile.floor, finalMiloTile.x, finalMiloTile.z)).toBe(true);
  });

  it('Milo acts furiously angry & barks extra loud, startling the thief into shaking before dropping his ball, then carries it back home', () => {
    const h = createHouseholdHarness();
    expect(h.world.get('milo_ball_1')).toMatchObject({ floor: 0, x: 14, z: 0 });

    // Raja pinches Milo's lime ball!
    expect(
      h.director.triggerItemPickup(h.agents.raja, 'milo_ball_1', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let sawRajaCarrying = false;
    let sawMiloAngry = false;
    let sawThiefStartledWhileHolding = false;
    let sawMiloReturning = false;
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.raja.carriedItem === 'milo_ball') sawRajaCarrying = true;
      if (h.agents.milo.isAngry) sawMiloAngry = true;
      if (h.agents.raja.isStartled && h.agents.raja.carriedItem === 'milo_ball') {
        sawThiefStartledWhileHolding = true;
      }
      if (h.agents.milo.carriedItem === 'milo_ball') sawMiloReturning = true;
      if (sawMiloReturning && !h.director.isMiloGuardActive) break;
    }

    expect(sawRajaCarrying).toBe(true);
    expect(sawMiloAngry).toBe(true);
    expect(sawThiefStartledWhileHolding).toBe(true);
    expect(h.sounds).toContain('bark_milo_angry');
    expect(h.sounds).toContain('startle_yelp');
    expect(h.bubbles.some((b) => b.speakerId === 'milo' && b.text.includes('BARK'))).toBe(true);
    expect(sawMiloReturning).toBe(true);
    expect(h.agents.raja.isStartled).toBe(false);
    expect(h.agents.milo.isAngry).toBe(false);
    expect(h.agents.raja.carriedItem).toBe('none');
    expect(h.agents.milo.carriedItem).toBe('none');
    expect(h.world.get('milo_ball_1')).toMatchObject({ floor: 0, x: 14, z: 0 });
  });

  it('Raja jumps onto the coffee table, BAPs a knockable prop off onto the floor, and Kandy tidies it back up', () => {
    const h = createHouseholdHarness();
    expect(h.props.getOnSurface('rustic_iron_coffee_table').length).toBe(3); // Mug, Ashtray, Cigarettes!

    expect(h.director.triggerRajaJumpAndBap(h.grid, h.world, h.props, h.agents, h.allAgents)).toBe(true);

    let sawElevatedRaja = false;
    let sawKnockedProp = false;
    for (let tick = 0; tick < 360; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, true, 'afternoon', 'clear', h.callbacks);
      h.props.update(0.05, h.world);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.raja.position.y >= 0.44) sawElevatedRaja = true;
      if (h.props.getKnocked().length > 0) {
        sawKnockedProp = true;
        break;
      }
    }

    expect(sawElevatedRaja).toBe(true);
    expect(sawKnockedProp).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'raja' && b.text.includes('BAP'))).toBe(true);
    // Kandy was in the same room (Living Room), so he reacted!
    expect(h.bubbles.some((b) => b.speakerId === 'kandy')).toBe(true);
  });

  it('Kandy grabs cigarettes from the coffee table, sits on a sofa or chair, and smokes for 18 seconds (V2.50 calm pace)', () => {
    const h = createHouseholdHarness();
    expect(
      h.director.triggerKandySmokeBreak(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let smokingTicks = 0;
    for (let tick = 0; tick < 700; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.kandy.isSmoking) {
        expect(h.agents.kandy.state).toBe('sitting');
        smokingTicks++;
      } else if (smokingTicks > 0 && h.director.smokeBreakPhase === 'idle') {
        break;
      }
    }

    // 18 seconds at 0.05s/tick = ~360 ticks!
    expect(smokingTicks).toBeGreaterThanOrEqual(355);
    expect(smokingTicks).toBeLessThanOrEqual(365);
    expect(h.sounds).toContain('smoke_lighter');
    expect(h.agents.kandy.isSmoking).toBe(false);
    expect(h.director.smokeBreakPhase).toBe('idle');
  });

  it('tidyForSetScene cleanly wraps up active smoking/guard/outdoor routines for Set Scene participants', () => {
    const h = createHouseholdHarness();
    expect(
      h.director.triggerKandySmokeBreak(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.director.smokeBreakPhase).not.toBe('idle');

    // Subset tidy for just Kandy cleanly ends Kandy's smoke break without throwing
    h.director.tidyForSetScene(['kandy'], h.agents, h.world, h.callbacks);
    expect(h.director.smokeBreakPhase).toBe('idle');
    expect(h.agents.kandy.isSmoking).toBe(false);
    expect(h.agents.kandy.inScriptOverride).toBe(false);
  });

  it('animates Kandy’s smoking arm up/down + smoke rings, toggles Thor costume/raised Mjölnir, and dispatches SoundEngine SFX cleanly', () => {
    const kandyRig = new CharacterRig('kandy');
    let exhaleCount = 0;
    kandyRig.onSmokeExhale = () => {
      exhaleCount++;
    };
    kandyRig.setSmoking(true);

    const armUpper = kandyRig.root.getObjectByName('k_armR_upper')!;
    const headNode = kandyRig.root.getObjectByName('k_head')!;
    expect(armUpper).toBeDefined();
    expect(headNode).toBeDefined();

    let minArmX = Infinity;
    let maxArmX = -Infinity;
    let minHeadX = Infinity;
    let sawSmokeRingVisible = false;
    for (let i = 0; i < 80; i++) {
      kandyRig.syncAndUpdate(0.05, { x: 8, y: 0.4, z: 5 }, 0, 'sitting', 0, false);
      minArmX = Math.min(minArmX, armUpper.rotation.x);
      maxArmX = Math.max(maxArmX, armUpper.rotation.x);
      minHeadX = Math.min(minHeadX, headNode.rotation.x);
      for (let r = 0; r < 4; r++) {
        if (kandyRig.root.getObjectByName(`Kandy_SmokeRing_${r}`)?.visible) {
          sawSmokeRingVisible = true;
        }
      }
    }
    // Right arm clearly lifted to mouth (~ -1.36 rad) and lowered back down (~ -0.35 rad) + blew smoke rings!
    expect(minArmX).toBeLessThan(-1.2);
    expect(maxArmX).toBeGreaterThan(-0.45);
    // Head tilted gently back on exhale without EVER over-accumulating!
    expect(minHeadX).toBeLessThan(-0.08);
    expect(minHeadX).toBeGreaterThan(-0.22);
    expect(exhaleCount).toBeGreaterThanOrEqual(1);
    expect(sawSmokeRingVisible).toBe(true);

    // Stopping smoking & standing up to walk MUST reset Kandy's head strictly back to neutral 0!
    kandyRig.setSmoking(false);
    kandyRig.syncAndUpdate(0.05, { x: 8, y: 0, z: 5 }, 0, 'walking', 1.2, false);
    expect(Math.abs(headNode.rotation.x)).toBeLessThan(0.01);

    // Thor costume & skyward Mjölnir raise verification
    const thorArmor = kandyRig.root.getObjectByName('Kandy_ThorTorsoArmor')!;
    const thorHelmet = kandyRig.root.getObjectByName('Kandy_ThorHelmet')!;
    expect(thorArmor.visible).toBe(false);
    expect(thorHelmet.visible).toBe(false);

    kandyRig.setThorCostume(true);
    kandyRig.setMjolnirMode('raise');
    for (let i = 0; i < 30; i++) {
      kandyRig.syncAndUpdate(0.05, { x: 8.5, y: 0, z: 2.8 }, 0, 'idle', 0, false);
    }
    expect(thorArmor.visible).toBe(true);
    expect(thorHelmet.visible).toBe(true);
    const hammerHeadPos = kandyRig.getMjolnirHeadWorldPosition();
    expect(hammerHeadPos.y).toBeGreaterThan(1.95); // Raised high overhead!

    kandyRig.setThorCostume(false);
    kandyRig.setMjolnirMode('none');
    expect(thorArmor.visible).toBe(false);
    expect(thorHelmet.visible).toBe(false);

    // SoundEngine headless-safe dispatch & mute toggle
    const sfx = new SoundEngine();
    const played: SoundEffectId[] = [];
    sfx.onPlay((id) => played.push(id));
    sfx.play('meow_rani');
    sfx.play('bark_milo_angry');
    sfx.play('thor_thunder');
    expect(played).toEqual(['meow_rani', 'bark_milo_angry', 'thor_thunder']);
    expect(sfx.toggleMute()).toBe(true);
    expect(sfx.isMuted).toBe(true);
  });

  it('Outdoor cats either chase a bird around on the grass or poo on the grass popping up a yellow flower (or a small red rose for Rani!)', () => {
    // 1. Raja chases a garden bird (>= 5s while keeping >= 1.5m distance!), then pounces close to catch & release it!
    const hBird = createHouseholdHarness();
    expect(
      hBird.director.triggerCatFlapTrip(hBird.agents.raja, hBird.grid, hBird.agents, hBird.allAgents, hBird.callbacks, 'chase_bird')
    ).toBe(true);
    let rajaBirdActiveTicks = 0;
    let minRajaChaseGap = Infinity;
    let minRajaCatchGap = Infinity;
    for (let tick = 0; tick < 1000; tick++) {
      hBird.director.update(0.05, hBird.grid, hBird.world, hBird.props, hBird.agents, hBird.allAgents, false, 'afternoon', 'clear', hBird.callbacks);
      for (const a of hBird.allAgents) a.update(0.05, hBird.grid, hBird.world, hBird.allAgents, false, 'afternoon');
      if (hBird.birdState.active) {
        rajaBirdActiveTicks++;
        const d = Math.hypot(
          hBird.birdState.pos.x - hBird.agents.raja.position.x,
          hBird.birdState.pos.z - hBird.agents.raja.position.z
        );
        if (hBird.agents.raja.statusLabel.includes('Chasing a bird')) {
          if (d < minRajaChaseGap) minRajaChaseGap = d;
        } else if (hBird.agents.raja.statusLabel.includes('Caught the robin')) {
          if (d < minRajaCatchGap) minRajaCatchGap = d;
        }
      }
      if (hBird.birdState.sawActive && !hBird.director.isCatUsingCatFlap('raja')) break;
    }
    expect(hBird.birdState.sawActive).toBe(true);
    expect(rajaBirdActiveTicks * 0.05).toBeGreaterThanOrEqual(5.5);
    expect(minRajaChaseGap).toBeGreaterThanOrEqual(1.5); // Strictly >= 1.5m while actively chasing!
    expect(minRajaCatchGap).toBeLessThan(0.55); // Raja closes in at the end to catch & release!
    expect(hBird.bubbles.some((b) => b.speakerId === 'raja' && b.text.toLowerCase().includes('caught the robin'))).toBe(true);
    expect(hBird.birdState.maxY).toBeGreaterThan(2.0); // Bird flew up into the sky after Raja let it go!
    expect(hBird.birdState.active).toBe(false); // Hidden cleanly once gone
    expect(hBird.sounds).toContain('bird_chirp');
    expect(hBird.agents.raja.isOutdoors).toBe(false);

    // 2. Billie poos on the grass -> small YELLOW FLOWER pops up!
    const hYellow = createHouseholdHarness();
    expect(
      hYellow.director.triggerCatFlapTrip(hYellow.agents.billie, hYellow.grid, hYellow.agents, hYellow.allAgents, hYellow.callbacks, 'grass_poo')
    ).toBe(true);
    for (let tick = 0; tick < 900; tick++) {
      hYellow.director.update(0.05, hYellow.grid, hYellow.world, hYellow.props, hYellow.agents, hYellow.allAgents, false, 'afternoon', 'clear', hYellow.callbacks);
      for (const a of hYellow.allAgents) a.update(0.05, hYellow.grid, hYellow.world, hYellow.allAgents, false, 'afternoon');
      if (hYellow.flowers.length > 0 && !hYellow.director.isCatUsingCatFlap('billie')) break;
    }
    expect(hYellow.flowers.length).toBe(1);
    expect(hYellow.flowers[0].kind).toBe('yellow_flower');
    expect(hYellow.sounds).toContain('flower_pop');
    expect(hYellow.agents.billie.isOutdoors).toBe(false);

    // 3. Queen Rani poos on the grass -> small RED ROSE pops up!
    const hRose = createHouseholdHarness();
    expect(
      hRose.director.triggerRaniDoorService(hRose.grid, hRose.agents, hRose.allAgents, hRose.callbacks, 'back', 'grass_poo')
    ).toBe(true);
    for (let tick = 0; tick < 900; tick++) {
      hRose.director.update(0.05, hRose.grid, hRose.world, hRose.props, hRose.agents, hRose.allAgents, true, 'afternoon', 'clear', hRose.callbacks);
      for (const a of hRose.allAgents) a.update(0.05, hRose.grid, hRose.world, hRose.allAgents, false, 'afternoon');
      if (hRose.flowers.length > 0 && !hRose.director.isDoorServiceActive) break;
    }
    expect(hRose.flowers.length).toBe(1);
    expect(hRose.flowers[0].kind).toBe('red_rose');
    expect(hRose.sounds).toContain('flower_pop');
    expect(hRose.bubbles.some((b) => b.speakerId === 'rani' && b.text.toLowerCase().includes('red rose'))).toBe(true);
    expect(hRose.agents.rani.isOutdoors).toBe(false);
  });

  it('Ginger Intruder Cat NEVER enters while Billie is in Kitchen; Billie engages Police Halo + Siren, sprints to confront & eject it, then reverts to normal', () => {
    // Case A: Billie starts in the Kitchen -> MUST stroll out into the Living Room BEFORE Ginger enters the cat flap!
    const hKitchen = createHouseholdHarness();
    expect(hKitchen.agents.billie.currentRoom).toBe('kitchen');
    expect(
      hKitchen.director.triggerGingerIntruder(hKitchen.grid, hKitchen.world, hKitchen.agents, hKitchen.allAgents, hKitchen.callbacks)
    ).toBe(true);
    expect(hKitchen.director.gingerPhase).toBe('waiting_billie_exit');

    let sawBilliePoliceMode = false;
    let sawBillieSprint = false;
    let sawGingerEating = false;
    let sawGingerStartled = false;
    let billieInKitchenWhenGingerEntered = false;
    for (let tick = 0; tick < 950; tick++) {
      const prevPhase = hKitchen.director.gingerPhase;
      hKitchen.director.update(0.05, hKitchen.grid, hKitchen.world, hKitchen.props, hKitchen.agents, hKitchen.allAgents, false, 'afternoon', 'clear', hKitchen.callbacks);
      const peers = hKitchen.director.isGingerVisible ? [...hKitchen.allAgents, hKitchen.agents.ginger!] : hKitchen.allAgents;
      for (const a of peers) a.update(0.05, hKitchen.grid, hKitchen.world, peers, false, 'afternoon');
      if (prevPhase === 'entering_flap' && hKitchen.director.gingerPhase === 'to_bowls') {
        if (hKitchen.agents.billie.currentRoom === 'kitchen') {
          billieInKitchenWhenGingerEntered = true;
        }
      }
      if (hKitchen.agents.billie.isSecurityMode) {
        sawBilliePoliceMode = true;
        if (hKitchen.agents.billie.speedMultiplier > 1.5) sawBillieSprint = true;
      }
      if (hKitchen.director.gingerPhase === 'eating_bowls') sawGingerEating = true;
      if (hKitchen.agents.ginger!.isStartled) sawGingerStartled = true;
      if (sawBilliePoliceMode && !hKitchen.director.isGingerIntruderActive) break;
    }

    expect(billieInKitchenWhenGingerEntered).toBe(false);
    expect(sawGingerEating).toBe(true);
    expect(sawBilliePoliceMode).toBe(true);
    expect(sawBillieSprint).toBe(true);
    expect(sawGingerStartled).toBe(true);
    expect(hKitchen.director.didBillieSmellIntruderFromOtherRoom).toBe(true);
    expect(hKitchen.director.isGingerIntruderActive).toBe(false);
    expect(hKitchen.director.isGingerVisible).toBe(false);
    expect(hKitchen.agents.billie.isSecurityMode).toBe(false);
    expect(hKitchen.agents.billie.speedMultiplier).toBe(1.0);
    expect(hKitchen.routineVfx.sawPoliceSirenOn).toBe(true);
    expect(hKitchen.routineVfx.policeSirenActive).toBe(false);
    expect(hKitchen.flapHistory).toContain(1); // Ginger pushed in
    expect(hKitchen.flapHistory).toContain(-1); // Ginger escorted back out!
    expect(hKitchen.sounds).toContain('security_alert');

    // Case B: Billie starts UPSTAIRS in Bedroom 1 -> smells the ginger intruder, activates Police Halo + Siren, sprints downstairs to Kitchen, tells it off & escorts it out!
    const hUpstairs = createHouseholdHarness();
    hUpstairs.agents.billie.floor = 1;
    hUpstairs.agents.billie.position = { x: 9.75, y: 3, z: 2.25 };
    expect(hUpstairs.agents.billie.currentRoom).toBe('bedroom_1');

    expect(
      hUpstairs.director.triggerGingerIntruder(hUpstairs.grid, hUpstairs.world, hUpstairs.agents, hUpstairs.allAgents, hUpstairs.callbacks)
    ).toBe(true);

    let sawBillieSniffing = false;
    let sawBillieEscorting = false;
    for (let tick = 0; tick < 1100; tick++) {
      hUpstairs.director.update(0.05, hUpstairs.grid, hUpstairs.world, hUpstairs.props, hUpstairs.agents, hUpstairs.allAgents, false, 'afternoon', 'clear', hUpstairs.callbacks);
      const peers = hUpstairs.director.isGingerVisible ? [...hUpstairs.allAgents, hUpstairs.agents.ginger!] : hUpstairs.allAgents;
      for (const a of peers) a.update(0.05, hUpstairs.grid, hUpstairs.world, peers, false, 'afternoon');
      if (hUpstairs.director.gingerPhase === 'billie_sniffing') sawBillieSniffing = true;
      if (hUpstairs.director.gingerPhase === 'escorting_to_flap') sawBillieEscorting = true;
      if (sawBillieEscorting && !hUpstairs.director.isGingerIntruderActive) break;
    }

    expect(sawBillieSniffing).toBe(true);
    expect(hUpstairs.director.didBillieSmellIntruderFromOtherRoom).toBe(true);
    expect(hUpstairs.bubbles.some((b) => b.speakerId === 'billie' && b.text.toLowerCase().includes('intruder'))).toBe(true);
    expect(sawBillieEscorting).toBe(true);
    expect(hUpstairs.agents.billie.floor).toBe(0);
    expect(hUpstairs.agents.billie.currentRoom).toBe('kitchen');
    expect(hUpstairs.director.isGingerIntruderActive).toBe(false);
    expect(hUpstairs.director.isGingerVisible).toBe(false);
    expect(hUpstairs.agents.billie.isSecurityMode).toBe(false);
    expect(hUpstairs.routineVfx.sawPoliceSirenOn).toBe(true);
    expect(hUpstairs.routineVfx.policeSirenActive).toBe(false);
  });

  it('Outdoor pets stay strictly outside house walls/fridge, chase squirrels >= 5s, Milo grows candy sticks & catches/releases squirrels, and flowers spread out', () => {
    const assertOutsideHouseAndFridge = (x: number, z: number) => {
      // Strictly never enter the Living Room + Fridge rectangle (x: 4.8..12.4, z: 0..7.1)
      const insideLivingOrFridge = x > 4.82 && x < 12.42 && z > -0.1 && z < 7.12;
      expect(insideLivingOrFridge).toBe(false);
    };

    // 1. Raja pushes through the cat flap to chase the cheeky garden squirrel for >= 5s!
    const hSq = createHouseholdHarness();
    expect(
      hSq.director.triggerCatFlapTrip(
        hSq.agents.raja,
        hSq.grid,
        hSq.agents,
        hSq.allAgents,
        hSq.callbacks,
        'chase_squirrel'
      )
    ).toBe(true);
    let sqActiveTicks = 0;
    let minRajaSqGap = Infinity;
    for (let tick = 0; tick < 1000; tick++) {
      hSq.director.update(0.05, hSq.grid, hSq.world, hSq.props, hSq.agents, hSq.allAgents, false, 'afternoon', 'clear', hSq.callbacks);
      for (const a of hSq.allAgents) a.update(0.05, hSq.grid, hSq.world, hSq.allAgents, false, 'afternoon');
      if (hSq.agents.raja.isOutdoors) {
        assertOutsideHouseAndFridge(hSq.agents.raja.position.x, hSq.agents.raja.position.z);
      }
      if (hSq.squirrelState.active) {
        sqActiveTicks++;
        if (hSq.agents.raja.statusLabel.includes('Chasing a squirrel')) {
          const d = Math.hypot(
            hSq.squirrelState.pos.x - hSq.agents.raja.position.x,
            hSq.squirrelState.pos.z - hSq.agents.raja.position.z
          );
          if (d < minRajaSqGap) minRajaSqGap = d;
        }
      }
      if (hSq.squirrelState.sawActive && !hSq.director.isCatUsingCatFlap('raja')) break;
    }
    expect(hSq.squirrelState.sawActive).toBe(true);
    expect(hSq.squirrelState.sawBounding).toBe(true);
    expect(sqActiveTicks * 0.05).toBeGreaterThanOrEqual(5.5);
    expect(minRajaSqGap).toBeGreaterThanOrEqual(1.5); // Strictly >= 1.5m while chasing squirrel!
    expect(hSq.squirrelState.active).toBe(false); // Escaped into bushes & hidden cleanly!
    expect(hSq.sounds).toContain('squirrel_chatter');
    expect(hSq.bubbles.some((b) => b.speakerId === 'raja' && b.text.toLowerCase().includes('squirrel'))).toBe(true);
    expect(hSq.agents.raja.isOutdoors).toBe(false);

    // 2. Milo uses the Back Door cat flap to poo on the grass -> grows a STRIPED CANDY STICK!
    const hMiloCandy = createHouseholdHarness();
    expect(
      hMiloCandy.director.triggerCatFlapTrip(
        hMiloCandy.agents.milo,
        hMiloCandy.grid,
        hMiloCandy.agents,
        hMiloCandy.allAgents,
        hMiloCandy.callbacks,
        'grass_poo'
      )
    ).toBe(true);
    for (let tick = 0; tick < 900; tick++) {
      hMiloCandy.director.update(0.05, hMiloCandy.grid, hMiloCandy.world, hMiloCandy.props, hMiloCandy.agents, hMiloCandy.allAgents, false, 'afternoon', 'clear', hMiloCandy.callbacks);
      for (const a of hMiloCandy.allAgents) a.update(0.05, hMiloCandy.grid, hMiloCandy.world, hMiloCandy.allAgents, false, 'afternoon');
      if (hMiloCandy.agents.milo.isOutdoors) {
        assertOutsideHouseAndFridge(hMiloCandy.agents.milo.position.x, hMiloCandy.agents.milo.position.z);
      }
      if (hMiloCandy.flowers.length > 0 && !hMiloCandy.director.isCatUsingCatFlap('milo')) break;
    }
    expect(hMiloCandy.flowers.length).toBe(1);
    expect(hMiloCandy.flowers[0].kind).toBe('candy_stick');
    expect(hMiloCandy.bubbles.some((b) => b.speakerId === 'milo' && b.text.toLowerCase().includes('candy stick'))).toBe(true);
    expect(hMiloCandy.agents.milo.isOutdoors).toBe(false);

    // 3. Milo uses the cat flap to chase a squirrel (>= 5s), CATCHES it, and lets it go!
    const hMiloSq = createHouseholdHarness();
    expect(
      hMiloSq.director.triggerCatFlapTrip(
        hMiloSq.agents.milo,
        hMiloSq.grid,
        hMiloSq.agents,
        hMiloSq.allAgents,
        hMiloSq.callbacks,
        'chase_squirrel'
      )
    ).toBe(true);
    let miloSqTicks = 0;
    let minMiloChaseGap = Infinity;
    let minMiloCatchGap = Infinity;
    for (let tick = 0; tick < 1050; tick++) {
      hMiloSq.director.update(0.05, hMiloSq.grid, hMiloSq.world, hMiloSq.props, hMiloSq.agents, hMiloSq.allAgents, false, 'afternoon', 'clear', hMiloSq.callbacks);
      for (const a of hMiloSq.allAgents) a.update(0.05, hMiloSq.grid, hMiloSq.world, hMiloSq.allAgents, false, 'afternoon');
      if (hMiloSq.agents.milo.isOutdoors) {
        assertOutsideHouseAndFridge(hMiloSq.agents.milo.position.x, hMiloSq.agents.milo.position.z);
      }
      if (hMiloSq.squirrelState.active) {
        miloSqTicks++;
        const d = Math.hypot(
          hMiloSq.squirrelState.pos.x - hMiloSq.agents.milo.position.x,
          hMiloSq.squirrelState.pos.z - hMiloSq.agents.milo.position.z
        );
        if (hMiloSq.agents.milo.statusLabel.includes('Chasing a squirrel')) {
          if (d < minMiloChaseGap) minMiloChaseGap = d;
        } else if (hMiloSq.agents.milo.statusLabel.includes('Caught the squirrel')) {
          if (d < minMiloCatchGap) minMiloCatchGap = d;
        }
      }
      if (hMiloSq.squirrelState.sawActive && !hMiloSq.director.isCatUsingCatFlap('milo')) break;
    }
    expect(miloSqTicks * 0.05).toBeGreaterThanOrEqual(5.5);
    expect(minMiloChaseGap).toBeGreaterThanOrEqual(1.5); // Strictly >= 1.5m while actively chasing!
    expect(minMiloCatchGap).toBeLessThan(0.55); // Milo closes in at the end to catch & release!
    expect(hMiloSq.bubbles.some((b) => b.speakerId === 'milo' && b.text.toLowerCase().includes('caught the squirrel'))).toBe(true);
    expect(hMiloSq.squirrelState.active).toBe(false);
    expect(hMiloSq.agents.milo.isOutdoors).toBe(false);

    // 4. Multiple Billie/Raja grass visits plant spread-out flowers AND never walk through transparent Living Room wall or Fridge!
    const hMeadow = createHouseholdHarness();
    for (let visit = 0; visit < 6; visit++) {
      const pet = visit % 2 === 0 ? hMeadow.agents.billie : hMeadow.agents.raja;
      expect(
        hMeadow.director.triggerCatFlapTrip(pet, hMeadow.grid, hMeadow.agents, hMeadow.allAgents, hMeadow.callbacks, 'grass_poo')
      ).toBe(true);
      for (let tick = 0; tick < 950; tick++) {
        hMeadow.director.update(0.05, hMeadow.grid, hMeadow.world, hMeadow.props, hMeadow.agents, hMeadow.allAgents, false, 'afternoon', 'clear', hMeadow.callbacks);
        for (const a of hMeadow.allAgents) a.update(0.05, hMeadow.grid, hMeadow.world, hMeadow.allAgents, false, 'afternoon');
        if (pet.isOutdoors) {
          assertOutsideHouseAndFridge(pet.position.x, pet.position.z);
        }
        if (!hMeadow.director.isCatUsingCatFlap(pet.id)) break;
      }
    }
    expect(hMeadow.flowers.length).toBe(6);
    for (let i = 0; i < hMeadow.flowers.length; i++) {
      for (let j = i + 1; j < hMeadow.flowers.length; j++) {
        const d = Math.hypot(
          hMeadow.flowers[i].x - hMeadow.flowers[j].x,
          hMeadow.flowers[i].z - hMeadow.flowers[j].z
        );
        expect(d).toBeGreaterThanOrEqual(0.42);
      }
    }
  });

  it('Raja & Milo competitive zoomies race boosts speed, triggers energetic mid-run leaps, and restores normal speed cleanly', () => {
    const h = createHouseholdHarness();
    const petDirector = new PetBehaviorDirector();
    const bubbles: Array<{ speakerId: string; text: string }> = [];
    const sounds: SoundEffectId[] = [];

    expect(
      petDirector.triggerPlayChase(
        h.grid,
        h.agents.raja,
        h.agents.milo,
        (speakerId, _label, _color, text) => bubbles.push({ speakerId, text }),
        h.allAgents,
        (id) => sounds.push(id)
      )
    ).toBe(true);

    let maxRajaSpeedMult = 1;
    let maxMiloSpeedMult = 1;
    let maxRajaLeap = 0;
    let maxMiloLeap = 0;

    for (let tick = 0; tick < 280; tick++) {
      petDirector.update(
        0.05,
        h.grid,
        h.world,
        h.agents.billie,
        h.agents.milo,
        h.agents.raja,
        true,
        (speakerId, _label, _color, text) => bubbles.push({ speakerId, text }),
        h.allAgents,
        (id) => sounds.push(id)
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }
      if (h.agents.raja.speedMultiplier > maxRajaSpeedMult) maxRajaSpeedMult = h.agents.raja.speedMultiplier;
      if (h.agents.milo.speedMultiplier > maxMiloSpeedMult) maxMiloSpeedMult = h.agents.milo.speedMultiplier;
      if (h.agents.raja.leapHeight > maxRajaLeap) maxRajaLeap = h.agents.raja.leapHeight;
      if (h.agents.milo.leapHeight > maxMiloLeap) maxMiloLeap = h.agents.milo.leapHeight;
      if (!petDirector.isPlayChaseActive) break;
    }

    expect(petDirector.isPlayChaseActive).toBe(false);
    expect(maxRajaSpeedMult).toBeGreaterThanOrEqual(1.7);
    expect(maxMiloSpeedMult).toBeGreaterThanOrEqual(1.7);
    expect(maxRajaLeap).toBeGreaterThan(0.2);
    expect(maxMiloLeap).toBeGreaterThan(0.2);
    expect(h.agents.raja.speedMultiplier).toBe(1.0);
    expect(h.agents.milo.speedMultiplier).toBe(1.0);
    expect(sounds).toContain('meow_raja');
    expect(sounds).toContain('bark_milo');
    expect(bubbles.length).toBeGreaterThanOrEqual(3);
  });

  it('Back-view solid furniture cutaway uses Crystal X-Ray Blueprint on ALL sides, skips open Baker’s Rack, and respects Walls: Up', () => {
    // North & South solid pieces ALL use Crystal X-Ray Blueprint ('xray_blueprint')!
    for (const defId of ['kitchen_cooker_run', 'bathtub', 'bathroom_sink']) {
      const n = getFurnitureWorldBackNormal(defId, 0);
      expect(n).not.toBeNull();
      expect(n!.z).toBeCloseTo(-1, 5);
      expect(getFurnitureCutawayStyle(n!)).toBe('xray_blueprint');
    }

    expect(getFurnitureCutawayStyle(getFurnitureWorldBackNormal('navy_sofa', 0)!)).toBe('xray_blueprint');
    expect(getFurnitureCutawayStyle(getFurnitureWorldBackNormal('photo_fridge_freezer', 180)!)).toBe('xray_blueprint');
    expect(getFurnitureCutawayStyle(getFurnitureWorldBackNormal('rainbow_wicker_drawer', 180)!)).toBe('xray_blueprint');
    expect(getFurnitureCutawayStyle(getFurnitureWorldBackNormal('white_closed_wardrobe', 180)!)).toBe('xray_blueprint');

    // V2.55: Baker's Rack now cuts to North-wall wireframe; low/freestanding pieces remain solid!
    expect(getFurnitureWorldBackNormal('marvel_bakers_rack', 0)?.z).toBeCloseTo(-1, 5);
    expect(getFurnitureWorldBackNormal('bakers_rack', 0)?.z).toBeCloseTo(-1, 5);
    expect(getFurnitureWorldBackNormal('bathroom_radiator', 180)).toBeNull();

    // Live controller fades North cooker from behind & South sofa from front using Crystal X-Ray, and restores solid on Walls: Up!
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const cooker = world.get('kitchen_cooker_1')!;
    const sofa = world.get('navy_sofa_1')!;

    const cookerMat = new THREE.MeshStandardMaterial({ color: 0xb47843 });
    const cookerMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.6), cookerMat);
    const cookerGroup = new THREE.Group();
    cookerGroup.add(cookerMesh);

    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x3b4f6e });
    const sofaMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.9), sofaMat);
    const sofaGroup = new THREE.Group();
    sofaGroup.add(sofaMesh);

    const meshes = new Map<string, THREE.Group>([
      [cooker.instanceId, cookerGroup],
      [sofa.instanceId, sofaGroup],
    ]);
    const cutaway = new FurnitureCutawayController();
    const cam = new THREE.PerspectiveCamera();

    // Camera starts on South side first -> sofa swaps to translucent Crystal X-Ray ghost while cooker stays solid!
    const initialCookerVersion = cookerMat.version;
    cam.position.set(6.25, 4.5, 14.0);
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'auto', [cooker, sofa], meshes, null, 0.05);
    }
    expect(cutaway.isFaded(sofa.instanceId)).toBe(true);
    expect((sofaMesh.material as THREE.MeshStandardMaterial).opacity).toBeCloseTo(0.08, 1);
    expect((sofaMesh.material as THREE.MeshStandardMaterial).transparent).toBe(true);
    expect(sofaGroup.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(cutaway.isFaded(cooker.instanceId)).toBe(false);
    expect(cookerMesh.material).toBe(cookerMat);
    expect(cookerMat.opacity).toBe(1);

    // Orbit to North side -> North cooker swaps to Crystal X-Ray ghost with ZERO shader recompiles on cookerMat!
    cam.position.set(6.25, 4.5, -8.0);
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'auto', [cooker, sofa], meshes, null, 0.05);
    }
    expect(cutaway.isFaded(cooker.instanceId)).toBe(true);
    expect((cookerMesh.material as THREE.MeshStandardMaterial).opacity).toBeCloseTo(0.08, 1);
    expect((cookerMesh.material as THREE.MeshStandardMaterial).transparent).toBe(true);
    expect(cookerMat.version).toBe(initialCookerVersion);
    expect(cookerGroup.getObjectByName('FurnitureCutaway_BlueprintOutline')?.visible).toBe(true);
    expect(cutaway.isFaded(sofa.instanceId)).toBe(false);
    expect(sofaMesh.material).toBe(sofaMat);
    expect(sofaMat.opacity).toBe(1);

    // Walls: Up -> everything restores 100% solid original material with zero shader recompiles!
    for (let i = 0; i < 40; i++) {
      cutaway.update(cam, 'up', [cooker, sofa], meshes, null, 0.05);
    }
    expect(cutaway.isFaded(cooker.instanceId)).toBe(false);
    expect(cookerMesh.material).toBe(cookerMat);
    expect(cookerMat.opacity).toBe(1);
    expect(cookerMat.transparent).toBe(false);
    expect(cookerMat.version).toBe(initialCookerVersion);
  });

  it("V2.9 Baker's Rack VR headset & controllers can be knocked off by BOTH Raja and Billie (while PC & printer stay put) and Kandy tidies them back onto the shelf", () => {
    const h = createHouseholdHarness();
    h.agents.kandy.position = { x: 8.75, y: 0, z: 2.25 };
    h.agents.billie.position = { x: 9.25, y: 0, z: 1.75 };
    h.agents.raja.position = { x: 8.25, y: 0, z: 1.75 };

    const stepAll = (autonomy: boolean) => {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, autonomy, 'afternoon', 'clear', h.callbacks);
      h.props.update(0.05, h.world);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
    };

    // 1. Billie bats one of the Baker's Rack VR / game controller items!
    expect(
      h.director.triggerCatBatBakersRack('billie', h.grid, h.world, h.props, h.agents, h.allAgents)
    ).toBe(true);
    for (let tick = 0; tick < 220; tick++) {
      stepAll(false);
      if (h.props.getKnocked().length > 0) break;
    }
    const billieKnocked = h.props.getKnocked();
    expect(billieKnocked.length).toBeGreaterThanOrEqual(1);
    expect(billieKnocked[0].surfaceDefId).toBe('marvel_bakers_rack');
    expect(billieKnocked[0].knockedBy).toBe('billie');
    expect(['vr_headset', 'vr_controller', 'game_controller']).toContain(billieKnocked[0].kind);
    expect(h.props.getById('bakers_rack_pc')?.status).toBe('on_surface');
    expect(h.props.getById('bakers_rack_printer')?.status).toBe('on_surface');

    // Move Billie aside so Raja can also bat a second item off the Baker's Rack!
    h.agents.billie.vacateActiveSlot(h.grid, h.allAgents);
    h.agents.billie.position = { x: 7.25, y: 0, z: 3.25 };

    expect(
      h.director.triggerCatBatBakersRack('raja', h.grid, h.world, h.props, h.agents, h.allAgents)
    ).toBe(true);
    for (let tick = 0; tick < 220; tick++) {
      stepAll(false);
      if (h.props.getKnocked().some((p) => p.knockedBy === 'raja')) break;
    }
    expect(h.props.getKnocked().some((p) => p.knockedBy === 'raja')).toBe(true);

    // Move Raja aside after his swipe so Kandy tidies both knocked Baker's Rack items cleanly back onto the shelf!
    h.agents.raja.vacateActiveSlot(h.grid, h.allAgents);
    h.agents.raja.position = { x: 6.75, y: 0, z: 3.25 };

    for (let tick = 0; tick < 600; tick++) {
      stepAll(true);
      if (h.props.getKnocked().length === 0) break;
    }
    expect(h.props.getKnocked().length).toBe(0);
    expect(h.props.getOnSurface('marvel_bakers_rack').length).toBe(7);
  });

  it('V2.10 lets cats jump up to snooze on Kitchen Counters, Fridge Top (1.82m), Armchair Back & Sofa Back, and generates personality sleep/dream bubbles', () => {
    const h = createHouseholdHarness();

    // 1. Verify ALL new elevated cat snooze perches resolve cleanly on default placements!
    const expectedCatNapSlots: Array<{ instanceId: string; slotId: string; minY: number }> = [
      { instanceId: 'kitchen_cooker_1', slotId: 'cat_nap_cooker_left', minY: 0.9 },
      { instanceId: 'kitchen_cooker_1', slotId: 'cat_nap_cooker_right', minY: 0.9 },
      { instanceId: 'kitchen_sink_washer_1', slotId: 'cat_nap_washer_counter', minY: 0.9 },
      { instanceId: 'kitchen_right_return_1', slotId: 'cat_nap_kitchen_return', minY: 0.9 },
      { instanceId: 'photo_fridge_freezer_1', slotId: 'cat_nap_photo_fridge', minY: 1.8 },
      { instanceId: 'navy_armchair_1', slotId: 'cat_nap_armchair_back', minY: 0.94 },
      { instanceId: 'navy_sofa_1', slotId: 'cat_nap_sofa_back_left', minY: 0.94 },
      { instanceId: 'navy_sofa_1', slotId: 'cat_nap_sofa_back_right', minY: 0.94 },
    ];

    for (const spec of expectedCatNapSlots) {
      const obj = h.world.get(spec.instanceId)!;
      expect(obj, `Missing ${spec.instanceId}`).toBeDefined();
      const catSlots = h.world.resolveSlots(obj, 'cat');
      const found = catSlots.find((s) => s.slotId === spec.slotId);
      expect(found, `Missing cat nap slot ${spec.slotId} on ${spec.instanceId}`).toBeDefined();
      expect(found!.posture).toBe('nap');
      expect(found!.anchorPos.y).toBeGreaterThanOrEqual(spec.minY);
    }

    // 2. Send Raja up to snooze on top of the tall 1.82m Photo Fridge-Freezer & Rani onto the Sofa Back!
    const fridgeSlot = h.world
      .resolveSlots(h.world.get('photo_fridge_freezer_1')!, 'cat')
      .find((s) => s.slotId === 'cat_nap_photo_fridge')!;
    const sofaBackSlot = h.world
      .resolveSlots(h.world.get('navy_sofa_1')!, 'cat')
      .find((s) => s.slotId === 'cat_nap_sofa_back_left')!;

    expect(h.agents.raja.goToSlot(h.grid, fridgeSlot, h.allAgents)).toBe(true);
    expect(h.agents.rani.goToSlot(h.grid, sofaBackSlot, h.allAgents)).toBe(true);

    let sawFridgeLeap = false;
    for (let tick = 0; tick < 240; tick++) {
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.raja.isJumping && h.agents.raja.position.y > 0.5) sawFridgeLeap = true;
      if (
        h.agents.raja.state === 'napping' &&
        !h.agents.raja.isJumping &&
        h.agents.rani.state === 'napping' &&
        !h.agents.rani.isJumping
      ) {
        break;
      }
    }
    expect(sawFridgeLeap).toBe(true);
    expect(h.agents.raja.state).toBe('napping');
    expect(h.agents.raja.position.y).toBeCloseTo(1.82, 2);
    expect(h.agents.rani.state).toBe('napping');
    expect(h.agents.rani.position.y).toBeCloseTo(0.945, 2);

    // 3. Verify Sleep/Snore Emojis & Upstairs Nighttime Personality Dream Bubbles!
    expect(isEligibleForNightDream(0, 'afternoon', 'navy_sofa')).toBe(false);
    expect(isEligibleForNightDream(0, 'night', 'photo_fridge_freezer')).toBe(false);
    expect(isEligibleForNightDream(1, 'afternoon', 'double_bed')).toBe(false);
    expect(isEligibleForNightDream(1, 'night', 'double_bed')).toBe(true);
    expect(isEligibleForNightDream(1, 'night', 'raja_cat_bed')).toBe(true);
    expect(isEligibleForNightDream(1, 'night', 'billie_cat_bed')).toBe(true);
    expect(isEligibleForNightDream(1, 'night', 'milo_blanket')).toBe(true);

    const castIds: SleepCharacterId[] = ['kandy', 'rani', 'raja', 'billie', 'milo'];
    for (const id of castIds) {
      expect(SLEEP_SNORE_EMOJIS[id].length).toBeGreaterThanOrEqual(3);
      expect(PERSONALITY_DREAM_EMOJIS[id].length).toBeGreaterThanOrEqual(4);
      const sleepChoice = pickSleepBubbleChoice(id, false);
      expect(sleepChoice.kind).toBe('sleep');
      expect(sleepChoice.text).toMatch(/💤|😴/);
      const dream1 = pickSleepBubbleChoice(id, true);
      expect(dream1.kind).toBe('dream');
      expect(dream1.text.startsWith('💭')).toBe(true);
      const dream2 = pickSleepBubbleChoice(id, true, dream1.text);
      expect(dream2.text).not.toBe(dream1.text);
    }
  });

  it('V2.11 runs Kandy Poo routine (trousers down -> sit -> wipe -> trousers up -> flush -> wash hands -> tap off), never interrupted by Rani, then sprints downstairs for Rani + modest rig parts', () => {
    const h = createHouseholdHarness();
    // Place Kandy & Raja upstairs near/in the Bathroom so Raja comments on Kandy's toilet trip!
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 2.25, y: 2.8, z: 3.25 };
    h.agents.raja.floor = 1;
    h.agents.raja.position = { x: 2.25, y: 2.8, z: 2.75 };

    expect(
      h.director.triggerKandyToilet(h.grid, h.world, h.agents, h.allAgents, h.callbacks, 'poo')
    ).toBe(true);
    expect(h.director.kandyToiletMode).toBe('poo');
    expect(h.director.isKandyOnToilet).toBe(true);

    let sawPullDown = false;
    let sawSitPoo = false;
    let sawWipe = false;
    let sawPullUp = false;
    let sawFlush = false;
    let sawWashHands = false;
    let sawTapOff = false;
    let raniCalledMidPoo = false;

    for (let tick = 0; tick < 600; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      const phase = h.director.kandyToiletPhase;
      if (phase === 'pulling_down') {
        sawPullDown = true;
        expect(h.agents.kandy.kandyTrousersDown).toBe(true);
        expect(h.agents.kandy.kandyAction).toBe('pull_trousers_down');
      }
      if (phase === 'sitting_poo') {
        sawSitPoo = true;
        expect(h.agents.kandy.state).toBe('sitting');
        expect(h.agents.kandy.kandyTrousersDown).toBe(true);
        expect(h.agents.kandy.kandyAction).toBe('toilet_sit');
        // Queen Rani calls for the Front Door while Kandy is mid-poo — MUST NOT interrupt him!
        if (!raniCalledMidPoo) {
          raniCalledMidPoo = true;
          const startedNow = h.director.triggerRaniDoorService(
            h.grid,
            h.agents,
            h.allAgents,
            h.callbacks,
            'front'
          );
          expect(startedNow).toBe(false);
          expect(h.director.kandyToiletPhase).toBe('sitting_poo');
          expect(h.director.doorServicePhase).toBe('idle');
        }
      }
      if (phase === 'wiping') {
        sawWipe = true;
        expect(h.agents.kandy.kandyAction).toBe('toilet_wipe');
      }
      if (phase === 'pulling_up') {
        sawPullUp = true;
        expect(h.agents.kandy.kandyTrousersDown).toBe(false);
        expect(h.agents.kandy.kandyAction).toBe('pull_trousers_up');
      }
      if (phase === 'flushing') {
        sawFlush = true;
      }
      if (phase === 'washing_hands') {
        sawWashHands = true;
        expect(h.routineVfx.bathTapActive).toBe(true);
        expect(h.agents.kandy.kandyAction).toBe('wash_hands');
      }
      if (phase === 'turning_tap_off') {
        sawTapOff = true;
        expect(h.routineVfx.bathTapActive).toBe(false);
      }
      if (sawTapOff && phase === 'idle') break;
    }

    expect(sawPullDown).toBe(true);
    expect(sawSitPoo).toBe(true);
    expect(sawWipe).toBe(true);
    expect(sawPullUp).toBe(true);
    expect(sawFlush).toBe(true);
    expect(sawWashHands).toBe(true);
    expect(sawTapOff).toBe(true);
    expect(h.director.kandyToiletPhase).toBe('idle');
    expect(h.routineVfx.bathTapActive).toBe(false);
    expect(h.routineVfx.flushCount).toBeGreaterThanOrEqual(1);
    expect(h.sounds).toContain('toilet_flush');
    expect(h.sounds).toContain('tap_running');
    expect(h.bubbles.some((b) => b.speakerId === 'raja')).toBe(true);

    // Immediately after finishing the loo & washing hands, Rani's queued door call starts!
    // Under V2.32, Rani walks to the Front Door FIRST, and ONLY once she arrives there does Kandy sprint downstairs!
    expect(
      h.director.doorServicePhase === 'rani_approaching_out' ||
        h.director.doorServicePhase === 'summoning'
    ).toBe(true);
    for (let tick = 0; tick < 200; tick++) {
      if (h.director.doorServicePhase === 'summoning' && h.agents.kandy.speedMultiplier > 1.5) break;
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
    }
    expect(h.director.doorServicePhase).toBe('summoning');
    expect(h.agents.kandy.speedMultiplier).toBeGreaterThan(1.5);

    // Verify Kandy's 3D rig modest bare-legs, boxer hem, toilet paper, held kettle & held mug meshes!
    const kandyRig = new CharacterRig('kandy');
    const boxerHem = kandyRig.root.getObjectByName('Kandy_ModestBoxerHem');
    const bareThigh = kandyRig.root.getObjectByName('k_legL_bareThigh');
    const ankleCuff = kandyRig.root.getObjectByName('k_legL_trousersAtAnkle');
    const tp = kandyRig.root.getObjectByName('Kandy_ToiletPaper');
    const heldKettle = kandyRig.root.getObjectByName('Kandy_HeldKettle');
    const heldMug = kandyRig.root.getObjectByName('Kandy_HeldCoffeeMug');
    expect(boxerHem?.visible).toBe(false);
    expect(bareThigh?.visible).toBe(false);
    expect(ankleCuff?.visible).toBe(false);
    expect(tp?.visible).toBe(false);
    expect(heldKettle?.visible).toBe(false);
    expect(heldMug?.visible).toBe(false);

    kandyRig.setKandyTrousersDown(true);
    kandyRig.setKandyAction('toilet_wipe');
    expect(boxerHem?.visible).toBe(true);
    expect(bareThigh?.visible).toBe(true);
    expect(ankleCuff?.visible).toBe(true);
    expect(tp?.visible).toBe(true);

    kandyRig.setKandyTrousersDown(false);
    kandyRig.setKandyAction('none');
    kandyRig.setCarriedItem('kettle');
    expect(boxerHem?.visible).toBe(false);
    expect(bareThigh?.visible).toBe(false);
    expect(tp?.visible).toBe(false);
    expect(heldKettle?.visible).toBe(true);
    kandyRig.setCarriedItem('coffee_mug');
    expect(heldKettle?.visible).toBe(false);
    expect(heldMug?.visible).toBe(true);

    // Verify new procedural audio IDs play safely without throwing
    const sfx = new SoundEngine();
    expect(() => {
      sfx.play('toilet_flush');
      sfx.play('tap_running');
      sfx.play('pee_stream');
    }).not.toThrow();
  });

  it('V2.11 runs Kandy Stand-and-Pee routine (3s golden stream -> flush -> wash hands -> tap off) with bathroom Milo commentary', () => {
    const h = createHouseholdHarness();
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 2.25, y: 2.8, z: 3.25 };
    h.agents.milo.floor = 1;
    h.agents.milo.position = { x: 2.25, y: 2.8, z: 2.75 };

    expect(
      h.director.triggerKandyToilet(h.grid, h.world, h.agents, h.allAgents, h.callbacks, 'pee')
    ).toBe(true);
    expect(h.director.kandyToiletMode).toBe('pee');

    let peeStreamDuration = 0;
    let sawWash = false;

    for (let tick = 0; tick < 500; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }
      if (h.routineVfx.peeStreamActive) {
        peeStreamDuration += 0.05;
        expect(h.agents.kandy.kandyTrousersDown).toBe(false);
        expect(h.agents.kandy.kandyAction).toBe('toilet_pee');
      }
      if (h.director.kandyToiletPhase === 'washing_hands') {
        sawWash = true;
      }
      if (sawWash && h.director.kandyToiletPhase === 'idle') break;
    }

    expect(peeStreamDuration).toBeGreaterThanOrEqual(2.85);
    expect(peeStreamDuration).toBeLessThanOrEqual(3.2);
    expect(h.routineVfx.peeStreamActive).toBe(false);
    expect(h.routineVfx.sawBathTapOn).toBe(true);
    expect(h.routineVfx.bathTapActive).toBe(false);
    expect(h.routineVfx.flushCount).toBeGreaterThanOrEqual(1);
    expect(h.sounds).toContain('pee_stream');
    expect(h.sounds).toContain('toilet_flush');
    expect(h.sounds).toContain('tap_running');
    expect(h.bubbles.some((b) => b.speakerId === 'milo')).toBe(true);
  });

  it('V2.11 makes Kandy run downstairs when upstairs and Queen Rani asks for the door, resetting speed on arrival', () => {
    const h = createHouseholdHarness();
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 9.25, y: 2.8, z: 3.25 };

    expect(
      h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'front')
    ).toBe(true);

    // V2.32: Kandy ONLY starts running downstairs once Queen Rani has arrived at the door waiting!
    let sawKandyRunningDownstairs = false;
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }
      if (
        h.agents.kandy.speedMultiplier > 1.5 &&
        h.agents.kandy.statusLabel.toLowerCase().includes('running')
      ) {
        sawKandyRunningDownstairs = true;
      }
      if (h.doorState.front) break;
    }

    expect(sawKandyRunningDownstairs).toBe(true);
    expect(h.doorState.front).toBe(true);
    expect(h.agents.kandy.floor).toBe(0);
    expect(h.agents.kandy.speedMultiplier).toBe(1.0);
  });

  it('V2.11 runs Kandy full Coffee Routine (kettle -> kitchen sink water stream -> brew -> 5s sip in Kitchen OR Living Room Sofa/Armchair -> return mug) with in-room pet comments', () => {
    // Part A: Standing 5s Kitchen Coffee Break with Billie watching in the Kitchen!
    const h1 = createHouseholdHarness();
    h1.agents.kandy.position = { x: 3.25, y: 0, z: 2.25 };
    h1.agents.billie.position = { x: 2.75, y: 0, z: 3.25 };

    expect(
      h1.director.triggerKandyCoffeeRoutine(
        h1.grid,
        h1.world,
        h1.agents,
        h1.allAgents,
        h1.callbacks,
        'kitchen'
      )
    ).toBe(true);

    let kitchenDrinkDuration = 0;
    let sawFillKettle = false;
    let sawReturnMug = false;

    for (let tick = 0; tick < 800; tick++) {
      h1.director.update(
        0.05,
        h1.grid,
        h1.world,
        h1.props,
        h1.agents,
        h1.allAgents,
        false,
        'afternoon',
        'clear',
        h1.callbacks
      );
      for (const a of h1.allAgents) {
        a.update(0.05, h1.grid, h1.world, h1.allAgents, false, 'afternoon');
      }
      if (h1.director.kandyCoffeePhase === 'filling_kettle') {
        sawFillKettle = true;
        expect(h1.routineVfx.kitchenTapActive).toBe(true);
        expect(h1.agents.kandy.carriedItem).toBe('kettle');
        expect(h1.agents.kandy.kandyAction).toBe('fill_kettle');
      }
      if (h1.director.kandyCoffeePhase === 'drinking') {
        kitchenDrinkDuration += 0.05;
        expect(h1.agents.kandy.carriedItem).toBe('coffee_mug');
        expect(h1.agents.kandy.kandyAction).toBe('drink_coffee');
      }
      if (h1.director.kandyCoffeePhase === 'returning_mug') {
        sawReturnMug = true;
      }
      if (sawReturnMug && h1.director.kandyCoffeePhase === 'idle') break;
    }

    expect(sawFillKettle).toBe(true);
    expect(h1.routineVfx.sawKettleHidden).toBe(true);
    expect(h1.routineVfx.counterKettleVisible).toBe(true);
    expect(h1.routineVfx.sawKitchenTapOn).toBe(true);
    expect(h1.routineVfx.kitchenTapActive).toBe(false);
    expect(kitchenDrinkDuration).toBeGreaterThanOrEqual(11.85);
    expect(kitchenDrinkDuration).toBeLessThanOrEqual(12.25);
    expect(sawReturnMug).toBe(true);
    expect(h1.director.kandyCoffeePhase).toBe('idle');
    expect(h1.agents.kandy.carriedItem).toBe('none');
    expect(h1.sounds).toContain('tap_running');
    expect(h1.sounds).toContain('brew_kettle');
    expect(h1.bubbles.filter((b) => b.speakerId === 'billie').length).toBeGreaterThanOrEqual(2);

    // Part B: Seated 5s Living Room Armchair/Sofa Coffee Break with Queen Rani commenting!
    const h2 = createHouseholdHarness();
    h2.agents.kandy.position = { x: 3.25, y: 0, z: 2.25 };
    h2.agents.rani.position = { x: 9.25, y: 0, z: 3.25 };

    expect(
      h2.director.triggerKandyCoffeeRoutine(
        h2.grid,
        h2.world,
        h2.agents,
        h2.allAgents,
        h2.callbacks,
        'living_room'
      )
    ).toBe(true);

    let livingDrinkDuration = 0;
    let satInLivingRoom = false;
    let finishedReturnMug = false;

    for (let tick = 0; tick < 1100; tick++) {
      h2.director.update(
        0.05,
        h2.grid,
        h2.world,
        h2.props,
        h2.agents,
        h2.allAgents,
        false,
        'afternoon',
        'clear',
        h2.callbacks
      );
      for (const a of h2.allAgents) {
        a.update(0.05, h2.grid, h2.world, h2.allAgents, false, 'afternoon');
      }
      if (h2.director.kandyCoffeePhase === 'drinking') {
        livingDrinkDuration += 0.05;
        if (
          h2.agents.kandy.state === 'sitting' &&
          (h2.agents.kandy.getActiveSlot()?.defId === 'navy_armchair' ||
            h2.agents.kandy.getActiveSlot()?.defId === 'navy_sofa')
        ) {
          satInLivingRoom = true;
        }
      }
      if (h2.director.kandyCoffeePhase === 'returning_mug') {
        finishedReturnMug = true;
      }
      if (finishedReturnMug && h2.director.kandyCoffeePhase === 'idle') break;
    }

    expect(satInLivingRoom).toBe(true);
    expect(livingDrinkDuration).toBeGreaterThanOrEqual(11.85);
    expect(livingDrinkDuration).toBeLessThanOrEqual(12.25);
    expect(finishedReturnMug).toBe(true);
    expect(h2.director.kandyCoffeePhase).toBe('idle');
    expect(h2.agents.kandy.carriedItem).toBe('none');
    expect(h2.agents.kandy.currentRoom).toBe('kitchen');
    expect(
      h2.bubbles.some(
        (b) => b.speakerId === 'rani' || b.speakerId === 'raja' || b.speakerId === 'milo'
      )
    ).toBe(true);
  });

  it('V2.12 evacuates Kitchen residents shouting into Living Room to quiver behind sofa / by front door until Police-Halo Billie ejects Ginger, then everyone downstairs thanks Billie', () => {
    const h = createHouseholdHarness();
    // Put Billie UPSTAIRS (definitely NOT in Kitchen!), Kandy & Milo INSIDE Kitchen, Queen Rani downstairs in Living Room, and Raja UPSTAIRS!
    h.agents.billie.floor = 1;
    h.agents.billie.position = { x: 9.75, y: 3.0, z: 2.25 };
    h.agents.kandy.floor = 0;
    h.agents.kandy.position = { x: 3.25, y: 0, z: 2.25 }; // Kitchen
    h.agents.milo.floor = 0;
    h.agents.milo.position = { x: 2.75, y: 0, z: 3.25 }; // Kitchen
    h.agents.rani.floor = 0;
    h.agents.rani.position = { x: 9.75, y: 0, z: 2.25 }; // Living Room (downstairs watcher)
    h.agents.raja.floor = 1;
    h.agents.raja.position = { x: 10.25, y: 3.0, z: 3.25 }; // Upstairs (should NOT thank Billie)

    expect(h.agents.kandy.currentRoom).toBe('kitchen');
    expect(h.agents.milo.currentRoom).toBe('kitchen');
    expect(h.agents.rani.currentRoom).toBe('living_room');

    expect(
      h.director.triggerGingerIntruder(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let sawKandyFleeing = false;
    let sawMiloFleeing = false;
    let sawKandyQuivering = false;
    let sawMiloQuivering = false;
    let sawSofaSpot = false;
    let sawFrontDoorSpot = false;
    let sawBilliePoliceRevertedBeforeFleeDone = false;

    for (let tick = 0; tick < 1200; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      const peers = h.director.isGingerVisible
        ? [...h.allAgents, h.agents.ginger!]
        : h.allAgents;
      for (const a of peers) {
        a.update(0.05, h.grid, h.world, peers, false, 'afternoon');
      }

      const kRef = h.director.getKitchenRefugeeState('kandy');
      const mRef = h.director.getKitchenRefugeeState('milo');
      if (kRef) {
        sawKandyFleeing = true;
        if (kRef.spotKind === 'sofa') sawSofaSpot = true;
        if (kRef.spotKind === 'front_door') sawFrontDoorSpot = true;
        if (kRef.arrived && h.agents.kandy.isStartled && h.agents.kandy.currentRoom === 'living_room') {
          sawKandyQuivering = true;
        }
      }
      if (mRef) {
        sawMiloFleeing = true;
        if (mRef.spotKind === 'sofa') sawSofaSpot = true;
        if (mRef.spotKind === 'front_door') sawFrontDoorSpot = true;
        if (mRef.arrived && h.agents.milo.isStartled && h.agents.milo.currentRoom === 'living_room') {
          sawMiloQuivering = true;
        }
      }
      if (
        h.director.gingerPhase === 'fleeing_away' &&
        !h.agents.billie.isSecurityMode &&
        !h.routineVfx.policeSirenActive
      ) {
        sawBilliePoliceRevertedBeforeFleeDone = true;
      }
      if (sawBilliePoliceRevertedBeforeFleeDone && !h.director.isGingerIntruderActive) {
        // Step a tiny bit more so all staggered downstairs thank-you bubbles flush!
        for (let extra = 0; extra < 30; extra++) {
          h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
        }
        break;
      }
    }

    // 1. Both Kitchen residents fled shouting into Living Room to sofa & front-door hiding spots and quivered!
    expect(sawKandyFleeing).toBe(true);
    expect(sawMiloFleeing).toBe(true);
    expect(sawSofaSpot).toBe(true);
    expect(sawFrontDoorSpot).toBe(true);
    expect(sawKandyQuivering).toBe(true);
    expect(sawMiloQuivering).toBe(true);

    // 2. Billie's Police Halo & Siren turned ON, then immediately reverted once Ginger exited the cat flap!
    expect(h.routineVfx.sawPoliceSirenOn).toBe(true);
    expect(h.routineVfx.policeSirenActive).toBe(false);
    expect(sawBilliePoliceRevertedBeforeFleeDone).toBe(true);
    expect(h.agents.billie.isSecurityMode).toBe(false);
    expect(h.agents.billie.inScriptOverride).toBe(false);

    // 3. Kitchen refugees stopped quivering & returned to normal behavior, and all downstairs residents praised/thanked Billie!
    expect(h.agents.kandy.isStartled).toBe(false);
    expect(h.agents.milo.isStartled).toBe(false);
    expect(h.agents.kandy.inScriptOverride).toBe(false);
    expect(h.agents.milo.inScriptOverride).toBe(false);
    expect(h.bubbles.filter((b) => b.speakerId === 'kandy').length).toBeGreaterThanOrEqual(2); // Panic + Praise!
    expect(h.bubbles.filter((b) => b.speakerId === 'milo').length).toBeGreaterThanOrEqual(2); // Panic + Praise!
    expect(h.bubbles.some((b) => b.speakerId === 'rani' && b.text.toLowerCase().includes('billie'))).toBe(true); // Downstairs thank-you!
    expect(h.bubbles.some((b) => b.speakerId === 'raja')).toBe(false); // Upstairs Raja did not chime in!

    // 4. Verify Billie's 3D fast-spinning glowing Red & Blue Police Halo & SoundEngine continuous siren toggle!
    const billieRig = new CharacterRig('billie');
    const policeHalo = billieRig.root.getObjectByName('Billie_PoliceHalo');
    const normalHalo = billieRig.root.getObjectByName('billie_NormalHaloRing');
    expect(policeHalo?.visible).toBe(false);
    expect(normalHalo?.visible).toBe(true);

    billieRig.setSecurityMode(true);
    for (let i = 0; i < 15; i++) {
      billieRig.syncAndUpdate(0.05, { x: 4, y: 0, z: 3 }, 0, 'walking', 2.2, true);
    }
    expect(policeHalo?.visible).toBe(true);
    expect(normalHalo?.visible).toBe(false);
    expect(billieRig.getHaloSpinRate()).toBeGreaterThan(15);

    billieRig.setSecurityMode(false);
    billieRig.syncAndUpdate(0.05, { x: 4, y: 0, z: 3 }, 0, 'idle', 0, false);
    expect(policeHalo?.visible).toBe(false);
    expect(normalHalo?.visible).toBe(true);

    const sfx = new SoundEngine();
    const played: SoundEffectId[] = [];
    sfx.onPlay((id) => played.push(id));
    sfx.setPoliceSirenActive(true);
    expect(sfx.isPoliceSirenActive).toBe(true);
    expect(played).toContain('police_siren');
    sfx.setPoliceSirenActive(false);
    expect(sfx.isPoliceSirenActive).toBe(false);
  });

  it('V2.13 catches any resident who walks into the Kitchen MID-ALERT, makes them stop scared, recoil, sprint back into Living Room to quiver, and praise Billie afterward', () => {
    const h = createHouseholdHarness();
    // Nobody in the Kitchen at start! Billie is UPSTAIRS, Raja is in the Living Room!
    h.agents.billie.floor = 1;
    h.agents.billie.position = { x: 9.75, y: 3.0, z: 2.25 };
    h.agents.raja.floor = 0;
    h.agents.raja.position = { x: 6.25, y: 0, z: 3.25 }; // Living Room just outside Kitchen doorway
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 9.25, y: 3.0, z: 3.25 };
    h.agents.rani.floor = 1;
    h.agents.rani.position = { x: 10.25, y: 3.0, z: 3.25 };
    h.agents.milo.floor = 1;
    h.agents.milo.position = { x: 8.75, y: 3.0, z: 3.25 };

    expect(
      h.director.triggerGingerIntruder(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let sentRajaInMidAlert = false;
    let sawRajaStartledRecoil = false;
    let sawRajaBoltingBack = false;
    let sawRajaQuiveringInCover = false;

    for (let tick = 0; tick < 1200; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      const peers = h.director.isGingerVisible
        ? [...h.allAgents, h.agents.ginger!]
        : h.allAgents;
      for (const a of peers) {
        a.update(0.05, h.grid, h.world, peers, false, 'afternoon');
      }

      // As soon as Officer Billie's Police Alert & Siren kick in (`billie_intercepting`), send Raja walking casually into the Kitchen!
      if (!sentRajaInMidAlert && h.director.gingerPhase === 'billie_intercepting') {
        sentRajaInMidAlert = true;
        expect(h.director.fleeingKitchenResidentIds).not.toContain('raja');
        expect(
          h.agents.raja.walkToTile(h.grid, { floor: 0, x: 5, z: 6 }, 'Walking into Kitchen', h.allAgents)
        ).toBe(true);
      }

      const rRef = h.director.getKitchenRefugeeState('raja');
      if (rRef) {
        expect(rRef.walkedInDuringAlert).toBe(true);
        if (rRef.recoilTimer > 0 && h.agents.raja.isStartled) {
          sawRajaStartledRecoil = true;
        }
        if (rRef.recoilTimer <= 0 && !rRef.arrived && h.agents.raja.speedMultiplier > 1.5) {
          sawRajaBoltingBack = true;
        }
        if (rRef.arrived && h.agents.raja.isStartled && h.agents.raja.currentRoom === 'living_room') {
          sawRajaQuiveringInCover = true;
        }
      }

      if (sentRajaInMidAlert && !h.director.isGingerIntruderActive) {
        for (let extra = 0; extra < 20; extra++) {
          h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
        }
        break;
      }
    }

    expect(sentRajaInMidAlert).toBe(true);
    expect(sawRajaStartledRecoil).toBe(true);
    expect(sawRajaBoltingBack).toBe(true);
    expect(sawRajaQuiveringInCover).toBe(true);
    expect(h.agents.raja.currentRoom).toBe('living_room');
    expect(h.agents.raja.isStartled).toBe(false);
    expect(h.agents.raja.inScriptOverride).toBe(false);
    // Raja shouted panic line on walk-in AND praised Billie once Ginger was ejected!
    expect(h.bubbles.filter((b) => b.speakerId === 'raja').length).toBeGreaterThanOrEqual(2);
    expect(h.bubbles.some((b) => b.speakerId === 'raja' && b.text.toLowerCase().includes('billie'))).toBe(true);
  });

  it('V2.14 Milo Teddy routine refuses when Kandy is in Living Room; runs 5s hump w/ disgusted cats & happy return when Kandy stays out; Kandy sprays & Milo apologises when Kandy walks in', () => {
    // 1. STRICT GUARD: Never triggers while Kandy is in the Living Room!
    const hGuard = createHouseholdHarness();
    expect(hGuard.agents.kandy.currentRoom).toBe('living_room');
    expect(
      hGuard.director.triggerMiloTeddyRoutine(
        hGuard.grid,
        hGuard.world,
        hGuard.agents,
        hGuard.allAgents,
        hGuard.callbacks
      )
    ).toBe(false);
    expect(hGuard.director.miloTeddyPhase).toBe('idle');

    // 2. UNINTERRUPTED 5-SECOND RUN: Kandy is in Kitchen, Rani in Living Room, Billie enters Living Room mid-hump!
    const hHappy = createHouseholdHarness();
    hHappy.agents.kandy.position = { x: 3.25, y: 0, z: 2.25 }; // Kitchen
    hHappy.agents.rani.position = { x: 9.25, y: 0, z: 2.25 }; // Living Room
    hHappy.agents.billie.position = { x: 4.25, y: 0, z: 3.25 }; // Kitchen (will stroll into Living Room mid-hump!)
    hHappy.agents.raja.floor = 1;
    hHappy.agents.raja.position = { x: 10.25, y: 3.0, z: 3.25 }; // Upstairs

    const originalTeddy = hHappy.world.get('milo_teddy_1')!;
    const origX = originalTeddy.x;
    const origZ = originalTeddy.z;

    expect(
      hHappy.director.triggerMiloTeddyRoutine(
        hHappy.grid,
        hHappy.world,
        hHappy.agents,
        hHappy.allAgents,
        hHappy.callbacks
      )
    ).toBe(true);

    let humpDuration = 0;
    let sawHappyPrance = false;
    let walkedBillieIn = false;

    for (let tick = 0; tick < 800; tick++) {
      hHappy.director.update(
        0.05,
        hHappy.grid,
        hHappy.world,
        hHappy.props,
        hHappy.agents,
        hHappy.allAgents,
        false,
        'afternoon',
        'clear',
        hHappy.callbacks
      );
      for (const a of hHappy.allAgents) {
        a.update(0.05, hHappy.grid, hHappy.world, hHappy.allAgents, false, 'afternoon');
      }
      if (hHappy.director.miloTeddyPhase === 'humping') {
        humpDuration += 0.05;
        expect(hHappy.agents.milo.miloAction).toBe('teddy_hump');
        if (!walkedBillieIn) {
          walkedBillieIn = true;
          hHappy.agents.billie.walkToTile(
            hHappy.grid,
            { floor: 0, x: 13, z: 6 },
            'Walking into Living Room',
            hHappy.allAgents
          );
        }
      }
      if (hHappy.director.miloTeddyPhase === 'happy_celebrate') {
        sawHappyPrance = true;
        expect(hHappy.agents.milo.miloAction).toBe('happy_prance');
      }
      if (sawHappyPrance && hHappy.director.miloTeddyPhase === 'idle') break;
    }

    expect(humpDuration).toBeGreaterThanOrEqual(4.85);
    expect(humpDuration).toBeLessThanOrEqual(5.25);
    expect(sawHappyPrance).toBe(true);
    expect(hHappy.director.wasMiloTeddyCaughtByKandy).toBe(false);
    expect(hHappy.director.miloTeddyPhase).toBe('idle');
    expect(hHappy.agents.milo.miloAction).toBe('none');
    expect(hHappy.agents.milo.carriedItem).toBe('none');
    expect(hHappy.agents.milo.inScriptOverride).toBe(false);
    // Teddy returned to its exact starting position!
    const restoredTeddy = hHappy.world.get('milo_teddy_1')!;
    expect(restoredTeddy.x).toBe(origX);
    expect(restoredTeddy.z).toBe(origZ);
    // Both Rani (in Living Room) & Billie (walked into Living Room mid-hump) made disgusted remarks!
    expect(hHappy.bubbles.some((b) => b.speakerId === 'rani')).toBe(true);
    expect(hHappy.bubbles.some((b) => b.speakerId === 'billie')).toBe(true);
    expect(hHappy.bubbles.some((b) => b.speakerId === 'raja')).toBe(false); // Upstairs

    // 3. CAUGHT BY KANDY MID-HUMP: Kandy enters Living Room -> squirts water bottle + gentle scold -> Milo apologises & returns Teddy!
    const hCaught = createHouseholdHarness();
    hCaught.agents.kandy.position = { x: 4.25, y: 0, z: 3.25 }; // Kitchen
    expect(
      hCaught.director.triggerMiloTeddyRoutine(
        hCaught.grid,
        hCaught.world,
        hCaught.agents,
        hCaught.allAgents,
        hCaught.callbacks
      )
    ).toBe(true);

    let sentKandyIn = false;
    let sawSprayAction = false;
    let caughtHumpDuration = 0;

    for (let tick = 0; tick < 800; tick++) {
      hCaught.director.update(
        0.05,
        hCaught.grid,
        hCaught.world,
        hCaught.props,
        hCaught.agents,
        hCaught.allAgents,
        false,
        'afternoon',
        'clear',
        hCaught.callbacks
      );
      for (const a of hCaught.allAgents) {
        a.update(0.05, hCaught.grid, hCaught.world, hCaught.allAgents, false, 'afternoon');
      }
      if (hCaught.director.miloTeddyPhase === 'humping') {
        caughtHumpDuration += 0.05;
        if (!sentKandyIn && caughtHumpDuration >= 0.4) {
          sentKandyIn = true;
          hCaught.agents.kandy.walkToTile(
            hCaught.grid,
            { floor: 0, x: 13, z: 6 },
            'Walking into Living Room',
            hCaught.allAgents
          );
        }
      }
      if (
        hCaught.director.miloTeddyPhase === 'caught_spray' &&
        hCaught.agents.kandy.kandyAction === 'spray_bottle'
      ) {
        sawSprayAction = true;
        expect(hCaught.agents.kandy.carriedItem).toBe('spray_bottle');
      }
      if (sawSprayAction && hCaught.director.miloTeddyPhase === 'idle') break;
    }

    expect(sentKandyIn).toBe(true);
    expect(caughtHumpDuration).toBeLessThan(4.5); // Interrupted early by Kandy!
    expect(sawSprayAction).toBe(true);
    expect(hCaught.director.wasMiloTeddyCaughtByKandy).toBe(true);
    expect(hCaught.routineVfx.waterSprayCount).toBeGreaterThanOrEqual(1);
    expect(hCaught.sounds).toContain('water_spray');
    expect(hCaught.bubbles.some((b) => b.speakerId === 'kandy')).toBe(true);
    expect(hCaught.bubbles.some((b) => b.speakerId === 'milo' && b.text.toLowerCase().includes('sorry'))).toBe(true);
    expect(hCaught.agents.kandy.carriedItem).toBe('none');
    expect(hCaught.agents.kandy.kandyAction).toBe('none');
    expect(hCaught.agents.kandy.inScriptOverride).toBe(false);
    expect(hCaught.agents.milo.carriedItem).toBe('none');
    expect(hCaught.agents.milo.miloAction).toBe('none');
    expect(hCaught.agents.milo.inScriptOverride).toBe(false);
    expect(hCaught.world.get('milo_teddy_1')?.x).toBe(origX);
    expect(hCaught.world.get('milo_teddy_1')?.z).toBe(origZ);

    // 4. Verify Kandy 3D Spray Bottle prop, Milo hump/prance rig updates, & SoundEngine `water_spray`!
    const kandyRig = new CharacterRig('kandy');
    const bottle = kandyRig.root.getObjectByName('Kandy_SprayBottle');
    expect(bottle?.visible).toBe(false);
    kandyRig.setKandyAction('spray_bottle');
    expect(bottle?.visible).toBe(true);
    kandyRig.setKandyAction('none');
    expect(bottle?.visible).toBe(false);

    const miloRig = new CharacterRig('milo');
    expect(() => {
      miloRig.setMiloAction('teddy_hump');
      miloRig.syncAndUpdate(0.05, { x: 8, y: 0, z: 3 }, Math.PI / 2, 'idle', 0, false);
      miloRig.setMiloAction('happy_prance');
      miloRig.syncAndUpdate(0.05, { x: 8, y: 0, z: 3 }, Math.PI / 2, 'idle', 0, false);
      miloRig.setMiloAction('none');
    }).not.toThrow();

    const sfx = new SoundEngine();
    expect(() => sfx.play('water_spray')).not.toThrow();
  });

  it('V2.15 keeps Billie red-and-blue Police Halo locked ON across the entire Ginger chase even if PetBehaviorDirector cancels Raja/Milo zoomies mid-raid', () => {
    const h = createHouseholdHarness();
    const petDirector = new PetBehaviorDirector();

    h.agents.billie.floor = 1;
    h.agents.billie.position = { x: 9.75, y: 3.0, z: 2.25 };
    h.agents.raja.floor = 0;
    h.agents.raja.position = { x: 6.25, y: 0, z: 3.25 };
    h.agents.milo.floor = 0;
    h.agents.milo.position = { x: 6.75, y: 0, z: 3.25 };

    // Start an active Raja + Milo zoomies play-chase BEFORE the Ginger Intruder raid!
    expect(
      petDirector.triggerPlayChase(
        h.grid,
        h.agents.raja,
        h.agents.milo,
        h.callbacks.showBubble,
        h.allAgents
      )
    ).toBe(true);
    expect(petDirector.isPlayChaseActive).toBe(true);

    expect(
      h.director.triggerGingerIntruder(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let cancelledZoomiesMidRaid = false;
    let policeHaloDroppedPrematurely = false;
    let sawPolicePhase = false;

    for (let tick = 0; tick < 1200; tick++) {
      // Simulate main.ts cancelling PetBehaviorDirector while Billie is in Police Mode!
      if (!cancelledZoomiesMidRaid && h.director.gingerPhase === 'billie_intercepting') {
        cancelledZoomiesMidRaid = true;
        petDirector.cancelAll(h.agents.billie, h.agents.milo, h.agents.raja);
        // MUST NOT clear Billie's Police Halo (`isSecurityMode`) when bowlGuard wasn't active!
        expect(h.agents.billie.isSecurityMode).toBe(true);
        expect(h.agents.billie.inScriptOverride).toBe(true);
      }

      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      const peers = h.director.isGingerVisible
        ? [...h.allAgents, h.agents.ginger!]
        : h.allAgents;
      for (const a of peers) {
        a.update(0.05, h.grid, h.world, peers, false, 'afternoon');
      }

      const ph = h.director.gingerPhase;
      const isActivePolicePhase =
        ph === 'billie_sniffing' ||
        ph === 'billie_intercepting' ||
        ph === 'telling_off' ||
        ph === 'escorting_to_flap' ||
        ph === 'exiting_flap';
      if (isActivePolicePhase) {
        sawPolicePhase = true;
        if (!h.agents.billie.isSecurityMode || !h.routineVfx.policeSirenActive) {
          policeHaloDroppedPrematurely = true;
        }
      }
      if (sawPolicePhase && !h.director.isGingerIntruderActive) break;
    }

    expect(cancelledZoomiesMidRaid).toBe(true);
    expect(sawPolicePhase).toBe(true);
    expect(policeHaloDroppedPrematurely).toBe(false);
    expect(h.agents.billie.isSecurityMode).toBe(false);
    expect(h.routineVfx.policeSirenActive).toBe(false);
  });

  it('V2.16 runs Raja Great Bathroom Toilet-Paper Unravel prank (ribbon + snowstorm + pounce -> Kandy discovers & cleans while Raja plays innocent)', () => {
    const h = createHouseholdHarness();
    // Place Raja upstairs near Bathroom, Billie in Bathroom to witness, and Kandy downstairs!
    h.agents.raja.floor = 1;
    h.agents.raja.position = { x: 2.25, y: 3.0, z: 3.25 };
    h.agents.billie.floor = 1;
    h.agents.billie.position = { x: 2.75, y: 3.0, z: 2.25 }; // Bathroom witness
    h.agents.kandy.floor = 0;
    h.agents.kandy.position = { x: 8.75, y: 0, z: 3.25 };

    expect(
      h.director.triggerRajaToiletPaper(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let sawUnravelBat = false;
    let sawPouncePile = false;
    let sawMessWaiting = false;
    let sentKandyToBathroom = false;
    let sawKandyClean = false;

    for (let tick = 0; tick < 1000; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      if (h.director.rajaToiletPaperPhase === 'unraveling') {
        sawUnravelBat = true;
        expect(h.agents.raja.catAction).toBe('tp_bat');
      }
      if (h.director.rajaToiletPaperPhase === 'pouncing_pile') {
        sawPouncePile = true;
        expect(h.agents.raja.catAction).toBe('tp_pounce');
      }
      if (h.director.rajaToiletPaperPhase === 'mess_waiting') {
        sawMessWaiting = true;
        // V2.32: Raja's prank does NOT auto-summon Kandy from downstairs — send Kandy into the Bathroom!
        if (!sentKandyToBathroom) {
          expect(h.agents.kandy.floor).toBe(0);
          sentKandyToBathroom = true;
          h.agents.kandy.walkToTile(h.grid, { floor: 1, x: 2, z: 4 }, 'Walking into Bathroom', h.allAgents);
        }
      }
      if (h.director.rajaToiletPaperPhase === 'kandy_cleaning') {
        sawKandyClean = true;
        expect(h.agents.kandy.kandyAction).toBe('clean_tp');
      }
      if (sawKandyClean && h.director.rajaToiletPaperPhase === 'idle') break;
    }

    expect(sawUnravelBat).toBe(true);
    expect(sawPouncePile).toBe(true);
    expect(sawMessWaiting).toBe(true);
    expect(sawKandyClean).toBe(true);
    expect(h.routineVfx.maxTpMessAmount).toBeGreaterThanOrEqual(0.95);
    expect(h.routineVfx.sawTpFluttering).toBe(true);
    expect(h.routineVfx.tpMessAmount).toBe(0); // Spotless after Kandy cleans up!
    expect(h.sounds).toContain('tp_unravel');
    expect(h.bubbles.some((b) => b.speakerId === 'billie')).toBe(true); // Witness reacted
    expect(h.bubbles.some((b) => b.speakerId === 'kandy')).toBe(true); // Kandy scolded & cleaned
    expect(h.agents.raja.catAction).toBe('none');
    expect(h.agents.kandy.kandyAction).toBe('none');
  });

  it('V2.16 runs Raja & Kandy Red Laser Pointer Frenzy (butt-wiggle crouch, turbo pounces, confused Milo, Queen Rani secret dainty swipe & 3D pen/SFX)', () => {
    const h = createHouseholdHarness();
    // Put Kandy, Raja, Queen Rani & Milo all in the Living Room for the full show!
    h.agents.kandy.position = { x: 9.25, y: 0, z: 2.25 };
    h.agents.raja.position = { x: 7.75, y: 0, z: 2.75 };
    h.agents.rani.position = { x: 9.75, y: 0, z: 3.75 };
    h.agents.milo.position = { x: 8.75, y: 0, z: 3.75 };

    expect(
      h.director.triggerRajaLaserFrenzy(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let sawLaserCrouch = false;
    let sawPounceSprint = false;
    let sawRaniSwipe = false;

    for (let tick = 0; tick < 900; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      if (h.director.rajaLaserPhase === 'crouch_stalk') {
        sawLaserCrouch = true;
        expect(h.agents.raja.catAction).toBe('laser_crouch');
        expect(h.agents.kandy.kandyAction).toBe('laser_pointer');
      }
      if (h.director.rajaLaserPhase === 'pounce_chase' && h.agents.raja.speedMultiplier > 1.5) {
        sawPounceSprint = true;
      }
      if (h.director.rajaLaserPhase === 'rani_tease' && h.agents.rani.catAction === 'paw_swipe') {
        sawRaniSwipe = true;
      }
      if (sawPounceSprint && h.director.rajaLaserPhase === 'idle') break;
    }

    expect(sawLaserCrouch).toBe(true);
    expect(sawPounceSprint).toBe(true);
    expect(sawRaniSwipe).toBe(true);
    expect(h.director.didRaniSecretlySwipeLaser).toBe(true);
    expect(h.routineVfx.sawLaserActive).toBe(true);
    expect(h.routineVfx.laserActive).toBe(false);
    expect(h.sounds).toContain('laser_click');
    expect(h.sounds).toContain('cat_chatter');
    expect(h.bubbles.some((b) => b.speakerId === 'milo')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'rani' && b.text.includes('Nobody saw that'))).toBe(true);
    expect(h.agents.kandy.carriedItem).toBe('none');
    expect(h.agents.kandy.kandyAction).toBe('none');
    expect(h.agents.raja.catAction).toBe('none');
    expect(h.agents.rani.catAction).toBe('none');

    // Verify 3D Laser Pointer prop & CatRoutineAction rig animations + new SFX!
    const kandyRig = new CharacterRig('kandy');
    const pen = kandyRig.root.getObjectByName('Kandy_LaserPointer');
    expect(pen?.visible).toBe(false);
    kandyRig.setKandyAction('laser_pointer');
    expect(pen?.visible).toBe(true);
    kandyRig.setKandyAction('none');
    expect(pen?.visible).toBe(false);

    const rajaRig = new CharacterRig('raja');
    expect(() => {
      rajaRig.setCatAction('tp_bat');
      rajaRig.syncAndUpdate(0.05, { x: 1, y: 3, z: 4.6 }, 0, 'idle', 0, false);
      rajaRig.setCatAction('tp_pounce');
      rajaRig.syncAndUpdate(0.05, { x: 1.5, y: 3, z: 4.1 }, 0, 'idle', 0, false);
      rajaRig.setCatAction('laser_crouch');
      rajaRig.syncAndUpdate(0.05, { x: 7.5, y: 0, z: 2.5 }, 0, 'idle', 0, false);
      rajaRig.setCatAction('none');
    }).not.toThrow();

    const sfx = new SoundEngine();
    expect(() => {
      sfx.play('tp_unravel');
      sfx.play('cat_chatter');
      sfx.play('laser_click');
    }).not.toThrow();
  });

  it('V2.17 runs Queen Rani Magic Bathroom Mirror routine (jumps on sink -> "prettiest CAT" -> purr -> "WHAT CAT?!" -> glowing Lacy portrait -> furious scoff & pee while Lacy fades -> jumps down disgusted + Bathroom witnesses giggle!)', () => {
    const h = createHouseholdHarness();
    // Place Rani upstairs near Bathroom, Raja already in Bathroom, and Kandy on the upstairs landing ready to walk in mid-scene!
    h.agents.rani.floor = 1;
    h.agents.rani.position = { x: 2.25, y: 3.0, z: 3.25 };
    h.agents.raja.floor = 1;
    h.agents.raja.position = { x: 2.75, y: 3.0, z: 2.25 }; // Already in Bathroom
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 7.75, y: 3.0, z: 1.75 }; // Upstairs Landing — will walk into Bathroom mid-drama!
    h.agents.billie.floor = 0;
    h.agents.billie.position = { x: 3.25, y: 0, z: 2.25 }; // Downstairs — must NOT giggle
    h.agents.milo.floor = 0;
    h.agents.milo.position = { x: 8.75, y: 0, z: 3.25 }; // Downstairs — must NOT giggle

    expect(
      h.director.triggerRaniMagicMirror(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    const seenPhases = new Set<string>();
    let maxRaniY = 0;
    let sawMirrorAdmire = false;
    let sawMirrorPee = false;
    let walkedKandyIntoBathroom = false;

    for (let tick = 0; tick < 900; tick++) {
      h.director.update(
        0.05,
        h.grid,
        h.world,
        h.props,
        h.agents,
        h.allAgents,
        false,
        'afternoon',
        'clear',
        h.callbacks
      );
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      const ph = h.director.raniMagicMirrorPhase;
      seenPhases.add(ph);
      if (h.agents.rani.position.y > maxRaniY) maxRaniY = h.agents.rani.position.y;
      if (h.agents.rani.catAction === 'mirror_admire') sawMirrorAdmire = true;
      if (h.agents.rani.catAction === 'mirror_pee') sawMirrorPee = true;

      // Walk Kandy into the Bathroom right as Lacy appears in the Magic Mirror!
      if (!walkedKandyIntoBathroom && ph === 'mirror_reveal_lacy') {
        walkedKandyIntoBathroom = true;
        h.agents.kandy.position = { x: 2.25, y: 3.0, z: 2.75 };
      }

      if (seenPhases.has('jumping_down') && ph === 'idle') break;
    }

    // 1. Full dramatic sequence hit every single beat!
    for (const expectedPhase of [
      'to_sink',
      'jumping_up',
      'asking_mirror',
      'mirror_reply_cat',
      'rani_purr',
      'rani_what_cat',
      'mirror_reveal_lacy',
      'rani_scoff',
      'rani_peeing_mirror',
      'jumping_down',
      'idle',
    ]) {
      expect(seenPhases.has(expectedPhase)).toBe(true);
    }

    // 2. Rani physically leaped onto the elevated vanity sink (~3.875m+) and landed cleanly back on the Bathroom floor (3.0m)!
    expect(maxRaniY).toBeGreaterThan(3.85);
    expect(h.agents.rani.position.y).toBeCloseTo(3.0, 2);
    expect(h.agents.rani.inFreeformMotion).toBe(false);
    expect(h.agents.rani.inScriptOverride).toBe(false);
    expect(h.agents.rani.catAction).toBe('none');
    expect(h.agents.rani.isAngry).toBe(false);
    expect(sawMirrorAdmire).toBe(true);
    expect(sawMirrorPee).toBe(true);

    // 3. Magic Mirror glow, high-detail Lacy portrait fade-in, pee stream & Lacy fade-out!
    expect(h.routineVfx.maxMirrorGlow).toBeGreaterThanOrEqual(0.95);
    expect(h.routineVfx.maxMirrorLacyOpacity).toBeGreaterThanOrEqual(0.95);
    expect(h.routineVfx.sawMirrorPeeOn).toBe(true);
    expect(h.routineVfx.sawLacyFadingDuringPee).toBe(true);
    expect(h.routineVfx.mirrorGlow).toBe(0);
    expect(h.routineVfx.mirrorLacyOpacity).toBe(0);
    expect(h.routineVfx.mirrorPeeActive).toBe(false);

    // 4. Mirror & Rani dialogue + SFX (mirror_magic x2, purr, pee_stream)!
    expect(h.sounds.filter((s) => s === 'mirror_magic').length).toBeGreaterThanOrEqual(2);
    expect(h.sounds).toContain('purr');
    expect(h.sounds).toContain('pee_stream');
    expect(
      h.bubbles.some((b) => b.speakerId === 'magic_mirror' && b.text.includes('CAT'))
    ).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'magic_mirror' && b.text.includes('Lacey'))
    ).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'rani' && b.text.includes('CAT'))
    ).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'rani' && b.text.toUpperCase().includes('LACEY'))
    ).toBe(true);

    // 5. Bathroom witnesses (both Raja already inside AND Kandy walking in mid-scene) giggled/sniggered at Rani; downstairs pets did not!
    expect(h.bubbles.some((b) => b.speakerId === 'raja')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'kandy')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'billie')).toBe(false);
    expect(h.bubbles.some((b) => b.speakerId === 'milo')).toBe(false);

    // 6. Verify CharacterRig mirror_admire / mirror_pee poses & SoundEngine mirror_magic SFX!
    const raniRig = new CharacterRig('rani');
    expect(() => {
      raniRig.setCatAction('mirror_admire');
      raniRig.syncAndUpdate(0.05, { x: 0.67, y: 3.875, z: 0.54 }, Math.PI, 'idle', 0, false);
      raniRig.setCatAction('mirror_pee');
      raniRig.syncAndUpdate(0.05, { x: 0.67, y: 3.875, z: 0.54 }, 0, 'idle', 0, false);
      raniRig.setCatAction('none');
    }).not.toThrow();

    const sfx = new SoundEngine();
    expect(() => {
      sfx.play('mirror_magic');
    }).not.toThrow();
  });

  it('V2.18 manual Red Laser Pointer Frenzy interrupts Raja+Milo play-chase, casual naps/coffee, works while Rani is outside, queues cleanly if mid-stairs, and still respects Kandy on toilet', () => {
    // 1. Interrupts active Raja & Milo Play-Chase + casual Coffee/Nap cleanly!
    const h = createHouseholdHarness();
    const petDirector = new PetBehaviorDirector();
    h.agents.raja.position = { x: 8.25, y: 0, z: 3.25 };
    h.agents.milo.position = { x: 8.75, y: 0, z: 3.25 };
    expect(
      petDirector.triggerPlayChase(
        h.grid,
        h.agents.raja,
        h.agents.milo,
        h.callbacks.showBubble,
        h.allAgents
      )
    ).toBe(true);
    expect(petDirector.isPlayChaseActive).toBe(true);
    expect(h.agents.raja.inScriptOverride).toBe(true);

    // Kandy is mid-coffee routine too!
    expect(
      h.director.triggerKandyCoffeeRoutine(
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'kitchen'
      )
    ).toBe(true);
    expect(h.director.isKandyMakingCoffee).toBe(true);

    // Clicking Laser Pointer interrupts play-chase + coffee and starts immediately!
    petDirector.cancelPlayChase(h.agents.raja, h.agents.milo);
    expect(petDirector.isPlayChaseActive).toBe(false);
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
    expect(h.director.isRajaLaserFrenzyActive).toBe(true);
    expect(h.director.isKandyMakingCoffee).toBe(false);

    // 2. Works cleanly even when Queen Rani is playing outside on the lawn (`rani_outside`) & Raja is napping!
    const hOutdoorRani = createHouseholdHarness();
    hOutdoorRani.agents.rani.position = { x: 11.75, y: 0, z: 1.25 };
    hOutdoorRani.agents.kandy.position = { x: 11.75, y: 0, z: 0.75 };
    expect(
      hOutdoorRani.director.triggerRaniDoorService(
        hOutdoorRani.grid,
        hOutdoorRani.agents,
        hOutdoorRani.allAgents,
        hOutdoorRani.callbacks,
        'front',
        'grass_poo'
      )
    ).toBe(true);
    // Advance until Rani is outside and Kandy has closed the door behind her (`rani_outside`)
    for (let tick = 0; tick < 200; tick++) {
      hOutdoorRani.director.update(
        0.05,
        hOutdoorRani.grid,
        hOutdoorRani.world,
        hOutdoorRani.props,
        hOutdoorRani.agents,
        hOutdoorRani.allAgents,
        false,
        'afternoon',
        'clear',
        hOutdoorRani.callbacks
      );
      for (const a of hOutdoorRani.allAgents) {
        a.update(0.05, hOutdoorRani.grid, hOutdoorRani.world, hOutdoorRani.allAgents, false, 'afternoon');
      }
      if (hOutdoorRani.director.doorServicePhase === 'rani_outside') break;
    }
    expect(hOutdoorRani.director.doorServicePhase).toBe('rani_outside');
    expect(hOutdoorRani.agents.kandy.inScriptOverride).toBe(false);

    // Put Raja into a casual nap and trigger manual laser pointer!
    hOutdoorRani.agents.raja.state = 'napping';
    expect(
      hOutdoorRani.director.triggerRajaLaserFrenzy(
        hOutdoorRani.grid,
        hOutdoorRani.world,
        hOutdoorRani.agents,
        hOutdoorRani.allAgents,
        hOutdoorRani.callbacks,
        true
      )
    ).toBe(true);
    expect(hOutdoorRani.director.isRajaLaserFrenzyActive).toBe(true);

    // 3. Respects Kandy on the Toilet with a clear human-readable block reason!
    const hToilet = createHouseholdHarness();
    expect(
      hToilet.director.triggerKandyToilet(
        hToilet.grid,
        hToilet.world,
        hToilet.agents,
        hToilet.allAgents,
        hToilet.callbacks,
        'pee'
      )
    ).toBe(true);
    expect(
      hToilet.director.triggerRajaLaserFrenzy(
        hToilet.grid,
        hToilet.world,
        hToilet.agents,
        hToilet.allAgents,
        hToilet.callbacks,
        true
      )
    ).toBe(false);
    expect(hToilet.director.getRajaLaserBlockReason(hToilet.agents)).toContain('bathroom');
  });

  it('V2.19 keeps Queen Rani snout cleanly clear of closed Front & Back Doors while waiting (never poking face through door!) and makes Kandy clean up any Bathroom TP mess BEFORE using the toilet', () => {
    // 1. Front Door & Back Door closed-door standoff clearances (cat snout extends ~0.40m along yaw!)
    const CAT_SNOUT_REACH = 0.4;
    const FRONT_DOOR_OUTER_X = 12.57;
    const FRONT_DOOR_INNER_X = 12.43;
    const BACK_DOOR_OUTER_Z = 5.07;
    const BACK_DOOR_INNER_Z = 4.93;

    // 1a. Front Door: place Rani right beside the closed Front Door inside -> she must stand clear while waiting AND clear outside on stepping stone!
    const hFront = createHouseholdHarness();
    hFront.agents.rani.position = { x: 12.2, y: 0, z: 1.0 }; // Right next to Front Door inside!
    hFront.agents.kandy.position = { x: 9.75, y: 0, z: 1.25 };
    expect(
      hFront.director.triggerRaniDoorService(
        hFront.grid,
        hFront.agents,
        hFront.allAgents,
        hFront.callbacks,
        'front',
        'grass_poo'
      )
    ).toBe(true);

    let checkedFrontInsideWait = false;
    let checkedFrontOutsideWait = false;
    for (let tick = 0; tick < 700; tick++) {
      hFront.director.update(
        0.05,
        hFront.grid,
        hFront.world,
        hFront.props,
        hFront.agents,
        hFront.allAgents,
        false,
        'afternoon',
        'clear',
        hFront.callbacks
      );
      for (const a of hFront.allAgents) {
        a.update(0.05, hFront.grid, hFront.world, hFront.allAgents, false, 'afternoon');
      }
      if (hFront.director.doorServicePhase === 'opening_out') {
        checkedFrontInsideWait = true;
        const snoutX = hFront.agents.rani.position.x + Math.sin(hFront.agents.rani.yaw) * CAT_SNOUT_REACH;
        expect(snoutX).toBeLessThan(FRONT_DOOR_INNER_X);
      }
      // Move Kandy across the Living Room once Rani is outside so she genuinely waits at the closed Front Door!
      if (hFront.director.doorServicePhase === 'rani_outside' && hFront.agents.kandy.position.x > 10.5) {
        hFront.agents.kandy.position = { x: 7.25, y: 0, z: 4.25 };
        hFront.agents.kandy.path = [];
      }
      if (
        hFront.director.doorServicePhase === 'rani_waiting_return' &&
        hFront.agents.rani.state === 'idle'
      ) {
        checkedFrontOutsideWait = true;
        const snoutX = hFront.agents.rani.position.x + Math.sin(hFront.agents.rani.yaw) * CAT_SNOUT_REACH;
        expect(snoutX).toBeGreaterThan(FRONT_DOOR_OUTER_X + 0.05);
        break;
      }
    }
    expect(checkedFrontInsideWait).toBe(true);
    expect(checkedFrontOutsideWait).toBe(true);

    // 1b. Back Door: verify both inside wait & outside patio wait stay strictly clear of closed Back Door!
    const hBack = createHouseholdHarness();
    hBack.agents.rani.position = { x: 3.55, y: 0, z: 4.75 }; // Right next to Back Door inside!
    hBack.agents.kandy.position = { x: 3.25, y: 0, z: 3.25 };
    expect(
      hBack.director.triggerRaniDoorService(
        hBack.grid,
        hBack.agents,
        hBack.allAgents,
        hBack.callbacks,
        'back',
        'grass_poo'
      )
    ).toBe(true);

    let checkedBackInsideWait = false;
    let checkedBackOutsideWait = false;
    for (let tick = 0; tick < 700; tick++) {
      hBack.director.update(
        0.05,
        hBack.grid,
        hBack.world,
        hBack.props,
        hBack.agents,
        hBack.allAgents,
        false,
        'afternoon',
        'clear',
        hBack.callbacks
      );
      for (const a of hBack.allAgents) {
        a.update(0.05, hBack.grid, hBack.world, hBack.allAgents, false, 'afternoon');
      }
      if (hBack.director.doorServicePhase === 'opening_out') {
        checkedBackInsideWait = true;
        const snoutZ = hBack.agents.rani.position.z + Math.cos(hBack.agents.rani.yaw) * CAT_SNOUT_REACH;
        expect(snoutZ).toBeLessThan(BACK_DOOR_INNER_Z);
      }
      // Move Kandy into the Living Room once Rani is on the patio so she genuinely waits at the closed Back Door!
      if (hBack.director.doorServicePhase === 'rani_outside' && hBack.agents.kandy.position.x < 6.0) {
        hBack.agents.kandy.position = { x: 8.25, y: 0, z: 3.25 };
        hBack.agents.kandy.path = [];
      }
      if (
        hBack.director.doorServicePhase === 'rani_waiting_return' &&
        hBack.agents.rani.state === 'idle'
      ) {
        checkedBackOutsideWait = true;
        const snoutZ = hBack.agents.rani.position.z + Math.cos(hBack.agents.rani.yaw) * CAT_SNOUT_REACH;
        expect(snoutZ).toBeGreaterThan(BACK_DOOR_OUTER_Z + 0.05);
        break;
      }
    }
    expect(checkedBackInsideWait).toBe(true);
    expect(checkedBackOutsideWait).toBe(true);

    // 2. Raja TP Unravel -> Kandy busy/interrupted (mess stays on Bathroom floor!) -> Kandy goes to Toilet -> cleans up TP mess FIRST, then completes full toilet routine!
    const hTp = createHouseholdHarness();
    hTp.agents.raja.floor = 1;
    hTp.agents.raja.position = { x: 2.25, y: 3.0, z: 3.25 };
    hTp.agents.kandy.floor = 0;
    hTp.agents.kandy.position = { x: 8.75, y: 0, z: 3.25 };

    expect(
      hTp.director.triggerRajaToiletPaper(hTp.grid, hTp.world, hTp.agents, hTp.allAgents, hTp.callbacks)
    ).toBe(true);

    // Keep Kandy busy making coffee while Raja shreds the roll and leaves it in `mess_waiting`!
    expect(
      hTp.director.triggerKandyCoffeeRoutine(
        hTp.grid,
        hTp.world,
        hTp.agents,
        hTp.allAgents,
        hTp.callbacks,
        'kitchen'
      )
    ).toBe(true);

    for (let tick = 0; tick < 300; tick++) {
      hTp.director.update(
        0.05,
        hTp.grid,
        hTp.world,
        hTp.props,
        hTp.agents,
        hTp.allAgents,
        false,
        'afternoon',
        'clear',
        hTp.callbacks
      );
      for (const a of hTp.allAgents) {
        a.update(0.05, hTp.grid, hTp.world, hTp.allAgents, false, 'afternoon');
      }
      if (hTp.director.rajaToiletPaperPhase === 'mess_waiting' && !hTp.director.isKandyMakingCoffee) {
        break;
      }
    }
    // Wait until Kandy finishes coffee or clear coffee cleanly, ensuring mess is STILL waiting on the Bathroom floor!
    if (hTp.director.isKandyMakingCoffee) {
      for (let tick = 0; tick < 500; tick++) {
        hTp.director.update(0.05, hTp.grid, hTp.world, hTp.props, hTp.agents, hTp.allAgents, false, 'afternoon', 'clear', hTp.callbacks);
        for (const a of hTp.allAgents) a.update(0.05, hTp.grid, hTp.world, hTp.allAgents, false, 'afternoon');
        if (!hTp.director.isKandyMakingCoffee) break;
      }
    }
    expect(hTp.director.bathroomTpMessAmount).toBeGreaterThan(0.5);

    // Now send Kandy straight to the Toilet (even if he was already heading to clean OR still in mess_waiting!)
    expect(
      hTp.director.triggerKandyToilet(hTp.grid, hTp.world, hTp.agents, hTp.allAgents, hTp.callbacks, 'pee')
    ).toBe(true);

    const phaseOrder: string[] = [];
    for (let tick = 0; tick < 800; tick++) {
      hTp.director.update(
        0.05,
        hTp.grid,
        hTp.world,
        hTp.props,
        hTp.agents,
        hTp.allAgents,
        false,
        'afternoon',
        'clear',
        hTp.callbacks
      );
      for (const a of hTp.allAgents) {
        a.update(0.05, hTp.grid, hTp.world, hTp.allAgents, false, 'afternoon');
      }
      const tp = hTp.director.kandyToiletPhase;
      if (phaseOrder[phaseOrder.length - 1] !== tp) {
        phaseOrder.push(tp);
      }
      if (phaseOrder.includes('peeing_stand') && tp === 'idle') break;
    }

    // Verify Kandy cleaned up Raja's TP mess STRICTLY BEFORE peeing, left the floor spotless, and finished the full toilet routine!
    const cleanIdx = phaseOrder.indexOf('cleaning_tp_first');
    const peeIdx = phaseOrder.indexOf('peeing_stand');
    const flushIdx = phaseOrder.indexOf('flushing');
    const washIdx = phaseOrder.indexOf('washing_hands');
    expect(cleanIdx).toBeGreaterThan(-1);
    expect(peeIdx).toBeGreaterThan(cleanIdx);
    expect(flushIdx).toBeGreaterThan(peeIdx);
    expect(washIdx).toBeGreaterThan(flushIdx);
    expect(hTp.director.bathroomTpMessAmount).toBe(0);
    expect(hTp.routineVfx.tpMessAmount).toBe(0);
    expect(hTp.director.rajaToiletPaperPhase).toBe('idle');
    expect(hTp.director.kandyToiletPhase).toBe('idle');
  });
});
