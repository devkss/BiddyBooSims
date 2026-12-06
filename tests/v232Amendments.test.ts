import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ManualActionQueue } from '../src/app/ManualActionQueue';
import { INITIAL_PLACEMENTS } from '../src/config/objectCatalog';
import { CharacterRig } from '../src/render/CharacterRig';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { SetSceneDirector } from '../src/sim/SetSceneDirector';
import { HAMMER_SCENES } from '../src/sim/scenes/hammerScenes';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createV232Harness() {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid);
  world.loadPlacements(INITIAL_PLACEMENTS, true);
  const props = new TabletopPropManager();
  props.update(0, world);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: { floor: 0, x: 18, z: 6 },
    maxSpeed: 1.85,
    radius: 0.28,
    energyLevel: 'normal',
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 1, x: 18, z: 6 }, // Upstairs in Bedroom 1!
    maxSpeed: 1.55,
    radius: 0.16,
    energyLevel: 'chill',
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 1, x: 4, z: 6 },
    maxSpeed: 2.05,
    radius: 0.15,
    energyLevel: 'high',
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: { floor: 0, x: 16, z: 4 },
    maxSpeed: 1.65,
    radius: 0.16,
    energyLevel: 'normal',
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: { floor: 0, x: 14, z: 8 },
    maxSpeed: 1.8,
    radius: 0.17,
    energyLevel: 'high',
  });

  const agents: ActivityAgents = { kandy, rani, raja, billie, milo };
  const allAgents = [kandy, rani, raja, billie, milo];
  const director = new HouseholdActivityDirector();
  director.syncHomePositions(world);

  const doorState: Record<'front' | 'back', boolean> = { front: false, back: false };
  const bubbles: Array<{ speakerId: string; text: string }> = [];
  let bathTapActive = false;
  let tpMess = 0;

  const callbacks: ActivityCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    setDoorOpen: (which, open) => {
      doorState[which] = open;
    },
    runTransientWorldMutation: (fn) => fn(),
    setBathroomTapVFX: (active) => {
      bathTapActive = active;
    },
    setBathroomTPMessVFX: (amount) => {
      tpMess = amount;
    },
  };

  return {
    grid,
    world,
    props,
    agents,
    allAgents,
    director,
    doorState,
    bubbles,
    getBathTapActive: () => bathTapActive,
    getTpMess: () => tpMess,
    callbacks,
  };
}

describe('V2.32 User Amendments (Tasks 1–7)', () => {
  it('1. Matches Kandy underwear material color identically to his bare legs on toilet trousers-down', () => {
    const kandyRig = new CharacterRig('kandy');
    const boxerHem = kandyRig.root.getObjectByName('Kandy_ModestBoxerHem') as THREE.Mesh | undefined;
    const bareThigh = kandyRig.root.getObjectByName('k_legL_bareThigh') as THREE.Mesh | undefined;
    const bareShin = kandyRig.root.getObjectByName('k_legL_bareShin') as THREE.Mesh | undefined;

    expect(boxerHem).toBeDefined();
    expect(bareThigh).toBeDefined();
    expect(bareShin).toBeDefined();

    const boxerMat = boxerHem!.material as THREE.MeshStandardMaterial;
    const thighMat = bareThigh!.material as THREE.MeshStandardMaterial;
    const shinMat = bareShin!.material as THREE.MeshStandardMaterial;

    expect(boxerMat.color.getHex()).toBe(thighMat.color.getHex());
    expect(boxerMat.color.getHex()).toBe(shinMat.color.getHex());
  });

  it('2. Animates Thor Kandy with anticipation crouch -> superhero flight ascent -> floating top-only hammer spin -> one-knee slam', () => {
    const h = createV232Harness();
    const sceneDirector = new SetSceneDirector();
    for (const s of HAMMER_SCENES) sceneDirector.registerScene(s);
    h.agents.rani.floor = 0;
    h.agents.rani.position = { x: 8.5, y: 0, z: 4.0 };
    h.agents.raja.floor = 0;
    h.agents.raja.position = { x: 7.5, y: 0, z: 4.0 };

    const started = sceneDirector.triggerScene(
      'kandy_thor',
      h.grid,
      h.world,
      h.agents,
      h.allAgents,
      { showBubble: h.callbacks.showBubble }
    );
    expect(started).toBe(true);

    const kandyRig = new CharacterRig('kandy');
    const mjolnir = kandyRig.root.getObjectByName('Mjolnir_Handheld')!;
    const legLThigh = kandyRig.root.getObjectByName('k_legL_thigh')!;
    const legRThigh = kandyRig.root.getObjectByName('k_legR_thigh')!;

    let sawCrouch = false;
    let sawFlightAscent = false;
    let sawHoverSpin = false;
    let sawLandingKnee = false;
    const spinRotations: number[] = [];
    const ascentRotations: number[] = [];

    for (let tick = 0; tick < 1600; tick++) {
      sceneDirector.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', {
        showBubble: h.callbacks.showBubble,
      });
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      const k = h.agents.kandy;
      kandyRig.setCostume(k.costume);
      kandyRig.setMjolnirMode(k.mjolnirMode);
      kandyRig.setScenePose(k.scenePose);
      kandyRig.syncAndUpdate(0.05, k.position, k.yaw, k.state, k.speed, false);

      if (k.scenePose === 'thor_crouch') {
        sawCrouch = true;
        expect(k.position.y).toBeLessThan(0.1);
      } else if (k.scenePose === 'thor_flight' && k.position.y > 0.2) {
        if (!sawHoverSpin) {
          sawFlightAscent = true;
          ascentRotations.push(mjolnir.rotation.x);
        }
        // Superhero flight leg pose: left knee bent forward-up (-X), right leg extended back (+X)!
        expect(legLThigh.rotation.x).toBeLessThan(-0.7);
        expect(legRThigh.rotation.x).toBeGreaterThan(0.15);
      } else if (k.scenePose === 'thor_hover_spin') {
        sawHoverSpin = true;
        expect(k.position.y).toBeGreaterThan(1.45);
        expect(legLThigh.rotation.x).toBeLessThan(-0.7);
        expect(legRThigh.rotation.x).toBeGreaterThan(0.15);
        spinRotations.push(mjolnir.rotation.x);
      } else if (k.scenePose === 'superhero_knee') {
        sawLandingKnee = true;
      }

      if (sawLandingKnee && !sceneDirector.isSceneActive) break;
    }

    expect(sawCrouch).toBe(true);
    expect(sawFlightAscent).toBe(true);
    expect(sawHoverSpin).toBe(true);
    expect(sawLandingKnee).toBe(true);
    // Hammer spins rapidly ONLY during floating apex (`thor_hover_spin`)!
    expect(spinRotations.length).toBeGreaterThan(20);
    const spinDelta = Math.abs(spinRotations[spinRotations.length - 1] - spinRotations[0]);
    expect(spinDelta).toBeGreaterThan(10);
    // Hammer stays steady (NOT spinning!) during ascent (`thor_flight`), whereas top hover spins > 50 rad!
    expect(ascentRotations.length).toBeGreaterThan(3);
    const ascentSpread =
      Math.max(...ascentRotations.slice(3)) - Math.min(...ascentRotations.slice(3));
    expect(ascentSpread).toBeLessThan(0.45);
    expect(spinDelta).toBeGreaterThan(40);
  });

  it('3. Leaves Raja TP mess untouched while Kandy is downstairs; Kandy cleans it FIRST when entering Bathroom and resumes his Bathroom goal', () => {
    const h = createV232Harness();
    h.agents.kandy.floor = 0;
    h.agents.kandy.position = { x: 8.75, y: 0, z: 3.25 };

    expect(
      h.director.triggerRajaToiletPaper(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    // Run 30 simulated seconds (600 ticks): Raja finishes shredding & pouncing, mess waits on floor,
    // and Kandy MUST stay downstairs undisturbed (NOT auto-summoned by Raja's prank!)
    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
    }

    expect(h.director.rajaToiletPaperPhase).toBe('mess_waiting');
    expect(h.getTpMess()).toBeGreaterThan(0.9);
    expect(h.agents.kandy.floor).toBe(0);
    expect(h.agents.kandy.inScriptOverride).toBe(false);

    // Now send Kandy casually into the Bathroom to use the Bathroom Sink!
    const sinkObj = h.world.getAll().find((o) => o.def.defId === 'bathroom_sink')!;
    const sinkSlot = h.world.resolveSlots(sinkObj, 'human')[0]!;
    expect(h.agents.kandy.goToSlot(h.grid, sinkSlot, h.allAgents)).toBe(true);

    let sawCleaningFirst = false;
    let sawResumedSinkAfterCleaning = false;

    for (let tick = 0; tick < 900; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (h.director.rajaToiletPaperPhase === 'kandy_cleaning') {
        sawCleaningFirst = true;
      }
      if (sawCleaningFirst && h.director.rajaToiletPaperPhase === 'idle') {
        if (
          h.agents.kandy.getActiveSlot()?.objectId === sinkObj.instanceId ||
          h.agents.kandy.getPendingSlot()?.objectId === sinkObj.instanceId
        ) {
          sawResumedSinkAfterCleaning = true;
          break;
        }
      }
    }

    expect(sawCleaningFirst).toBe(true);
    expect(h.getTpMess()).toBe(0);
    expect(sawResumedSinkAfterCleaning).toBe(true);
  });

  it('4. Keeps Kandy free while Queen Rani is still coming downstairs; Kandy ONLY heads to the door once Rani arrives waiting', () => {
    const h = createV232Harness();
    // Rani starts UPSTAIRS in Bedroom 1; Kandy starts DOWNSTAIRS in Living Room!
    expect(h.agents.rani.floor).toBe(1);
    expect(h.agents.kandy.floor).toBe(0);
    const kandyStartX = h.agents.kandy.position.x;

    expect(
      h.director.triggerRaniDoorService(h.grid, h.agents, h.allAgents, h.callbacks, 'front', 'grass_poo')
    ).toBe(true);
    expect(h.director.doorServicePhase).toBe('rani_approaching_out');

    // While Rani is still upstairs / walking down stairs, Kandy must NOT be summoned or moving to the door!
    let sawRaniStillOnFloor1OrStairs = false;
    let kandyMovedPrematurely = false;
    let sawKandyDispatchedOnceRaniArrived = false;

    for (let tick = 0; tick < 600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (h.agents.rani.floor === 1 || h.agents.rani.onStairs) {
        sawRaniStillOnFloor1OrStairs = true;
        if (h.agents.kandy.inScriptOverride || Math.abs(h.agents.kandy.position.x - kandyStartX) > 0.1) {
          kandyMovedPrematurely = true;
        }
      }
      if (h.director.doorServicePhase === 'summoning' && h.agents.kandy.inScriptOverride) {
        // Rani MUST already be on Floor 0 right near the Front Door!
        expect(h.agents.rani.floor).toBe(0);
        expect(h.agents.rani.onStairs).toBe(false);
        expect(Math.hypot(h.agents.rani.position.x - 11.75, h.agents.rani.position.z - 1.25)).toBeLessThan(0.9);
        sawKandyDispatchedOnceRaniArrived = true;
        break;
      }
    }

    expect(sawRaniStillOnFloor1OrStairs).toBe(true);
    expect(kandyMovedPrematurely).toBe(false);
    expect(sawKandyDispatchedOnceRaniArrived).toBe(true);
  });

  it('5. ManualActionQueue queues user requests while busy and executes them in strict FIFO order the instant characters become free', () => {
    const queue = new ManualActionQueue();
    let kandyBusy = true;
    const log: string[] = [];

    const r1 = queue.submit({
      channel: 'kandy',
      label: '☕ Make Coffee',
      agentIds: ['kandy'],
      dedupeKey: 'coffee',
      canRunNow: () => !kandyBusy,
      execute: () => {
        log.push('coffee');
        kandyBusy = true;
        return true;
      },
    });
    expect(r1.status).toBe('queued');
    expect(r1.channelPending).toBe(1);
    expect(queue.hasPendingFor('kandy')).toBe(true);

    // Duplicate click on same action does not spam queue
    const rDup = queue.submit({
      channel: 'kandy',
      label: '☕ Make Coffee',
      agentIds: ['kandy'],
      dedupeKey: 'coffee',
      canRunNow: () => !kandyBusy,
      execute: () => true,
    });
    expect(rDup.status).toBe('duplicate');

    // Second distinct manual command queues cleanly behind first in FIFO order!
    const r2 = queue.submit({
      channel: 'kandy',
      label: '🚽 Use Toilet',
      agentIds: ['kandy'],
      dedupeKey: 'toilet',
      canRunNow: () => !kandyBusy,
      execute: () => {
        log.push('toilet');
        kandyBusy = true;
        return true;
      },
    });
    expect(r2.status).toBe('queued');
    expect(r2.channelPending).toBe(2);

    // Still busy -> nothing runs yet
    expect(queue.update(0.05)).toEqual([]);
    expect(log).toEqual([]);

    // Kandy finishes current task -> FIRST queued command runs immediately!
    kandyBusy = false;
    expect(queue.update(0.05)).toEqual(['☕ Make Coffee']);
    expect(log).toEqual(['coffee']);
    expect(queue.getPendingCount('kandy')).toBe(1);

    // Kandy finishes coffee -> SECOND queued command runs immediately!
    kandyBusy = false;
    expect(queue.update(0.05)).toEqual(['🚽 Use Toilet']);
    expect(log).toEqual(['coffee', 'toilet']);
    expect(queue.getPendingCount('kandy')).toBe(0);
    expect(queue.hasPendingFor('kandy')).toBe(false);
  });

  it('6. Tilts Kandy head gently BACK looking upward (and never bends torso forward!) when blowing smoke rings', () => {
    const kandyRig = new CharacterRig('kandy');
    kandyRig.setSmoking(true);

    const torso = kandyRig.root.getObjectByName('k_torso')!;
    const head = kandyRig.root.getObjectByName('k_head')!;

    let maxTorsoForwardX = -Infinity;
    let minHeadPitchX = Infinity;
    for (let i = 0; i < 80; i++) {
      kandyRig.syncAndUpdate(0.05, { x: 8, y: 0.4, z: 5 }, 0, 'sitting', 0, false);
      maxTorsoForwardX = Math.max(maxTorsoForwardX, torso.rotation.x);
      minHeadPitchX = Math.min(minHeadPitchX, head.rotation.x);
    }

    // Negative X = tilted BACK/UP; positive X = bent forward!
    expect(maxTorsoForwardX).toBeLessThanOrEqual(0);
    expect(minHeadPitchX).toBeLessThan(-0.14);
  });

  it('7. Makes Kandy wait politely after flushing until Queen Rani gets off the Bathroom sink (Magic Mirror) before washing hands', () => {
    const h = createV232Harness();
    // Place Kandy right by the toilet & Rani right inside the Bathroom heading to her Magic Mirror!
    h.agents.kandy.floor = 1;
    h.agents.kandy.position = { x: 1.75, y: 3.0, z: 3.25 };
    h.agents.rani.floor = 1;
    h.agents.rani.position = { x: 1.25, y: 3.0, z: 1.75 };

    // Start Rani's Magic Mirror routine FIRST so she leaps up onto the Bathroom sink!
    expect(
      h.director.triggerRaniMagicMirror(h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    // Advance until Rani is actively perched on the sink asking the mirror
    for (let tick = 0; tick < 120; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.raniMagicMirrorPhase === 'asking_mirror') break;
    }
    expect(h.director.raniMagicMirrorPhase).toBe('asking_mirror');

    // Now Kandy starts a quick Stand & Pee toilet routine while Rani is perched on the sink!
    expect(
      h.director.triggerKandyToilet(h.grid, h.world, h.agents, h.allAgents, h.callbacks, 'pee')
    ).toBe(true);

    let sawKandyWaitingForRaniAtSink = false;
    let washedHandsWhileRaniOnSink = false;
    let sawKandyWashAfterRaniLeft = false;

    for (let tick = 0; tick < 800; tick++) {
      h.director.update(0.05, h.grid, h.world, h.props, h.agents, h.allAgents, false, 'afternoon', 'clear', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (
        h.director.kandyToiletPhase === 'to_sink' &&
        h.director.raniMagicMirrorPhase !== 'idle' &&
        h.agents.kandy.statusLabel.toLowerCase().includes('waiting')
      ) {
        sawKandyWaitingForRaniAtSink = true;
        expect(h.getBathTapActive()).toBe(false);
      }
      if (h.director.kandyToiletPhase === 'washing_hands') {
        if (h.director.raniMagicMirrorPhase !== 'idle') {
          washedHandsWhileRaniOnSink = true;
        } else {
          sawKandyWashAfterRaniLeft = true;
        }
      }
      if (sawKandyWashAfterRaniLeft && h.director.kandyToiletPhase === 'idle') break;
    }

    expect(sawKandyWaitingForRaniAtSink).toBe(true);
    expect(washedHandsWhileRaniOnSink).toBe(false);
    expect(sawKandyWashAfterRaniLeft).toBe(true);
    expect(h.director.kandyToiletPhase).toBe('idle');
    expect(h.getBathTapActive()).toBe(false);
  });
});
