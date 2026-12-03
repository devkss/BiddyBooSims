import { describe, expect, it } from 'vitest';
import { SoundEngine, type SoundEffectId } from '../src/audio/SoundEngine';
import { CharacterRig } from '../src/render/CharacterRig';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  THOR_INSCRIPTION_QUOTE,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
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
  const flowers: Array<{ kind: 'yellow_flower' | 'red_rose'; x: number; z: number }> = [];
  const birdState = { sawActive: false, active: false, maxY: -10 };
  const cabinetState = { mjolnirVisible: true };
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
        if (pos && pos.y > birdState.maxY) birdState.maxY = pos.y;
      }
    },
    runTransientWorldMutation: (fn) => fn(),
    playSound: (id) => {
      sounds.push(id);
    },
    setCabinetMjolnirVisible: (visible) => {
      cabinetState.mjolnirVisible = visible;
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
    cabinetState,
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
    for (let tick = 0; tick < 900; tick++) {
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
    expect(h.world.get('milo_blanket_1')).toMatchObject({ floor: 0, x: 13, z: 13 });

    // Night falls -> Milo picks up blanket, carries it up stairs to Bedroom 1, drops & sleeps under it!
    let sawMiloCarryingUp = false;
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'night', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'night');
      if (h.agents.milo.carriedItem === 'milo_blanket') sawMiloCarryingUp = true;
      if (h.world.get('milo_blanket_1')?.floor === 1 && h.agents.milo.state === 'napping') break;
    }

    expect(sawMiloCarryingUp).toBe(true);
    expect(h.world.get('milo_blanket_1')?.floor).toBe(1);
    expect(h.agents.milo.floor).toBe(1);
    expect(h.agents.milo.state).toBe('napping');
    expect(h.agents.milo.getActiveSlot()?.defId).toBe('milo_blanket');

    // Morning arrives -> Milo picks up blanket and carries it back down to Living Room starting spot (13, 13)!
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'morning', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'morning');
      if (h.world.get('milo_blanket_1')?.floor === 0 && !h.director.isMiloBlanketRoutineActive) break;
    }

    expect(h.world.get('milo_blanket_1')).toMatchObject({ floor: 0, x: 13, z: 13 });
    expect(h.agents.milo.carriedItem).toBe('none');
  });

  it('Milo acts furiously angry & barks extra loud, startling the thief into shaking before dropping his ball, then carries it back home', () => {
    const h = createHouseholdHarness();
    expect(h.world.get('milo_ball_1')).toMatchObject({ floor: 0, x: 14, z: 11 });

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
    expect(h.world.get('milo_ball_1')).toMatchObject({ floor: 0, x: 14, z: 11 });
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

  it('Kandy grabs cigarettes from the coffee table, sits on a sofa or chair, and smokes for 10 seconds', () => {
    const h = createHouseholdHarness();
    expect(
      h.director.triggerKandySmokeBreak(h.grid, h.world, h.props, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    let smokingTicks = 0;
    for (let tick = 0; tick < 500; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.agents.kandy.isSmoking) {
        expect(h.agents.kandy.state).toBe('sitting');
        smokingTicks++;
      } else if (smokingTicks > 0 && h.director.smokeBreakPhase === 'idle') {
        break;
      }
    }

    // 10 seconds at 0.05s/tick = ~200 ticks!
    expect(smokingTicks).toBeGreaterThanOrEqual(195);
    expect(smokingTicks).toBeLessThanOrEqual(205);
    expect(h.sounds).toContain('smoke_lighter');
    expect(h.agents.kandy.isSmoking).toBe(false);
    expect(h.director.smokeBreakPhase).toBe('idle');
  });

  it('Clicking Thor’s Hammer sends Kandy to lift Mjölnir, speak the inscription, transform with thunder & lightning, awe Living Room pets, and revert', () => {
    const h = createHouseholdHarness();
    // Rani, Raja & Milo are in Living Room; Billie is in the Kitchen (should NOT react!)
    expect(h.agents.rani.currentRoom).toBe('living_room');
    expect(h.agents.raja.currentRoom).toBe('living_room');
    expect(h.agents.milo.currentRoom).toBe('living_room');
    expect(h.agents.billie.currentRoom).toBe('kitchen');

    expect(
      h.director.triggerThorWorthiness(h.grid, h.world, h.agents, h.allAgents, h.callbacks, 'mjolnir_filing_cabinet_1')
    ).toBe(true);

    let sawHammerHiddenFromCabinet = false;
    let sawRaisedHammer = false;
    let sawThorTransform = false;
    let sawLightningStorm = false;
    let sawRaniAwe = false;
    let sawRajaAwe = false;
    let sawMiloAwe = false;
    let sawBillieAwe = false;

    for (let tick = 0; tick < 700; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (!h.cabinetState.mjolnirVisible) sawHammerHiddenFromCabinet = true;
      if (h.agents.kandy.mjolnirMode === 'raise') sawRaisedHammer = true;
      if (h.agents.kandy.isThor) sawThorTransform = true;
      if (h.director.isThorLightningActive) sawLightningStorm = true;
      if (h.agents.rani.isInAwe) sawRaniAwe = true;
      if (h.agents.raja.isInAwe) sawRajaAwe = true;
      if (h.agents.milo.isInAwe) sawMiloAwe = true;
      if (h.agents.billie.isInAwe) sawBillieAwe = true;
      if (sawThorTransform && !h.director.isThorActive) break;
    }

    expect(sawHammerHiddenFromCabinet).toBe(true);
    expect(sawRaisedHammer).toBe(true);
    expect(sawThorTransform).toBe(true);
    expect(sawLightningStorm).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'kandy' && b.text === THOR_INSCRIPTION_QUOTE)).toBe(true);
    expect(h.sounds).toContain('mjolnir_pickup');
    expect(h.sounds).toContain('thor_thunder');
    expect(h.sounds).toContain('thor_revert');

    // Living Room pets looked in awe & said hero lines; Kitchen pet Billie stayed undisturbed!
    expect(sawRaniAwe).toBe(true);
    expect(sawRajaAwe).toBe(true);
    expect(sawMiloAwe).toBe(true);
    expect(sawBillieAwe).toBe(false);
    expect(h.bubbles.some((b) => b.speakerId === 'rani' && b.text.toLowerCase().includes('you are my hero'))).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'raja' && b.text.toLowerCase().includes('you are my hero'))).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'milo' && b.text.toLowerCase().includes('you are my hero'))).toBe(true);

    // After returning hammer to cabinet, Kandy reverted cleanly to normal clothes & actions!
    expect(h.director.isThorActive).toBe(false);
    expect(h.director.isThorLightningActive).toBe(false);
    expect(h.cabinetState.mjolnirVisible).toBe(true);
    expect(h.agents.kandy.isThor).toBe(false);
    expect(h.agents.kandy.mjolnirMode).toBe('none');
    expect(h.agents.rani.isInAwe).toBe(false);
    expect(h.agents.milo.isInAwe).toBe(false);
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
    // 1. Raja chases a garden bird around on the green grass until it flies away!
    const hBird = createHouseholdHarness();
    expect(
      hBird.director.triggerCatFlapTrip(hBird.agents.raja, hBird.grid, hBird.agents, hBird.allAgents, hBird.callbacks, 'chase_bird')
    ).toBe(true);
    for (let tick = 0; tick < 700; tick++) {
      hBird.director.update(0.05, hBird.grid, hBird.world, hBird.props, hBird.agents, hBird.allAgents, false, 'afternoon', 'clear', hBird.callbacks);
      for (const a of hBird.allAgents) a.update(0.05, hBird.grid, hBird.world, hBird.allAgents, false, 'afternoon');
      if (hBird.birdState.sawActive && !hBird.director.isCatUsingCatFlap('raja')) break;
    }
    expect(hBird.birdState.sawActive).toBe(true);
    expect(hBird.birdState.maxY).toBeGreaterThan(2.0); // Bird flew up into the sky!
    expect(hBird.birdState.active).toBe(false); // Hidden cleanly once gone
    expect(hBird.sounds).toContain('bird_chirp');
    expect(hBird.agents.raja.isOutdoors).toBe(false);

    // 2. Billie poos on the grass -> small YELLOW FLOWER pops up!
    const hYellow = createHouseholdHarness();
    expect(
      hYellow.director.triggerCatFlapTrip(hYellow.agents.billie, hYellow.grid, hYellow.agents, hYellow.allAgents, hYellow.callbacks, 'grass_poo')
    ).toBe(true);
    for (let tick = 0; tick < 600; tick++) {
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

  it('Ginger Intruder Cat enters via cat flap to eat cat bowls; Billie in Kitchen enters Security Mode & escorts it out (and smells intruder from other rooms too!)', () => {
    // Case A: Billie is ALREADY in the Kitchen -> immediate Security Mode & escort out cat flap!
    const hKitchen = createHouseholdHarness();
    expect(hKitchen.agents.billie.currentRoom).toBe('kitchen');
    expect(
      hKitchen.director.triggerGingerIntruder(hKitchen.grid, hKitchen.world, hKitchen.agents, hKitchen.allAgents, hKitchen.callbacks)
    ).toBe(true);

    let sawBillieSecurityKitchen = false;
    let sawGingerEating = false;
    let sawGingerStartled = false;
    for (let tick = 0; tick < 700; tick++) {
      hKitchen.director.update(0.05, hKitchen.grid, hKitchen.world, hKitchen.props, hKitchen.agents, hKitchen.allAgents, false, 'afternoon', 'clear', hKitchen.callbacks);
      const peers = hKitchen.director.isGingerVisible ? [...hKitchen.allAgents, hKitchen.agents.ginger!] : hKitchen.allAgents;
      for (const a of peers) a.update(0.05, hKitchen.grid, hKitchen.world, peers, false, 'afternoon');
      if (hKitchen.agents.billie.isSecurityMode) sawBillieSecurityKitchen = true;
      if (hKitchen.director.gingerPhase === 'eating_bowls') sawGingerEating = true;
      if (hKitchen.agents.ginger!.isStartled) sawGingerStartled = true;
      if (sawBillieSecurityKitchen && !hKitchen.director.isGingerIntruderActive) break;
    }

    expect(sawGingerEating).toBe(true);
    expect(sawBillieSecurityKitchen).toBe(true);
    expect(sawGingerStartled).toBe(true);
    expect(hKitchen.director.didBillieSmellIntruderFromOtherRoom).toBe(false);
    expect(hKitchen.director.isGingerIntruderActive).toBe(false);
    expect(hKitchen.director.isGingerVisible).toBe(false);
    expect(hKitchen.agents.billie.isSecurityMode).toBe(false);
    expect(hKitchen.flapHistory).toContain(1); // Ginger pushed in
    expect(hKitchen.flapHistory).toContain(-1); // Ginger escorted back out!
    expect(hKitchen.sounds).toContain('security_alert');

    // Case B: Billie starts UPSTAIRS in Bedroom 1 -> smells the ginger intruder, marches downstairs to Kitchen, tells it off & escorts it out!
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
    expect(hUpstairs.bubbles.some((b) => b.speakerId === 'billie' && b.text.toLowerCase().includes('intruder smell'))).toBe(true);
    expect(sawBillieEscorting).toBe(true);
    expect(hUpstairs.agents.billie.floor).toBe(0);
    expect(hUpstairs.agents.billie.currentRoom).toBe('kitchen');
    expect(hUpstairs.director.isGingerIntruderActive).toBe(false);
    expect(hUpstairs.director.isGingerVisible).toBe(false);
    expect(hUpstairs.agents.billie.isSecurityMode).toBe(false);
  });
});
