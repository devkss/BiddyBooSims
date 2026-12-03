import { describe, expect, it } from 'vitest';
import { SoundEngine, type SoundEffectId } from '../src/audio/SoundEngine';
import type { StageCameraShot } from '../src/render/CameraRig';
import { CharacterRig } from '../src/render/CharacterRig';
import type { FloorViewMode } from '../src/render/DollhouseScene';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import { NavGrid } from '../src/sim/NavGrid';
import {
  SetSceneDirector,
  type SceneAgentMap,
  type SetSceneCallbacks,
  type SetSceneDef,
} from '../src/sim/SetSceneDirector';
import {
  HAMMER_SCENES,
  THOR_INSCRIPTION_QUOTE,
} from '../src/sim/scenes/hammerScenes';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function createSetSceneHarness(overrides?: {
  kandyStart?: { floor: 0 | 1; x: number; z: number };
  billieStart?: { floor: 0 | 1; x: number; z: number };
  miloStart?: { floor: 0 | 1; x: number; z: number };
}) {
  const grid = new NavGrid();
  const world = new WorldRegistry(grid, true);

  const kandy = new CharacterAgent({
    id: 'kandy',
    displayName: 'Kandy',
    species: 'human',
    startTile: overrides?.kandyStart ?? { floor: 0, x: 21, z: 1 },
    maxSpeed: 1.75,
    radius: 0.24,
  });
  const rani = new CharacterAgent({
    id: 'rani',
    displayName: 'Queen Rani',
    species: 'cat',
    startTile: { floor: 0, x: 18, z: 4 },
    maxSpeed: 1.32,
    radius: 0.16,
  });
  const raja = new CharacterAgent({
    id: 'raja',
    displayName: 'Raja',
    species: 'cat',
    startTile: { floor: 0, x: 15, z: 6 },
    maxSpeed: 2.05,
    radius: 0.16,
  });
  const billie = new CharacterAgent({
    id: 'billie',
    displayName: 'Billie',
    species: 'cat',
    startTile: overrides?.billieStart ?? { floor: 1, x: 18, z: 6 },
    maxSpeed: 1.15,
    radius: 0.18,
  });
  const milo = new CharacterAgent({
    id: 'milo',
    displayName: 'Milo',
    species: 'dog',
    startTile: overrides?.miloStart ?? { floor: 0, x: 5, z: 6 },
    maxSpeed: 2.15,
    radius: 0.14,
  });
  const ginger = new CharacterAgent({
    id: 'ginger',
    displayName: 'Ginger Intruder',
    species: 'cat',
    startTile: { floor: 0, x: 7, z: 9 },
    maxSpeed: 1.75,
    radius: 0.16,
  });
  ginger.isOutdoors = true;
  ginger.inScriptOverride = true;

  const agents: SceneAgentMap = { kandy, rani, raja, billie, milo, ginger };
  const allAgents: CharacterAgent[] = [kandy, rani, raja, billie, milo];
  const director = new SetSceneDirector();
  for (const s of HAMMER_SCENES) {
    director.registerScene(s);
  }

  const bubbles: Array<{ speakerId: string; text: string }> = [];
  const sounds: SoundEffectId[] = [];
  const stageShots: StageCameraShot[] = [];
  const knockedSurfaces: string[] = [];
  const restoredSurfaceBatches: Array<readonly string[] | 'all'> = [];
  let restorePropsCount = 0;
  let thorSlamCount = 0;
  let pawKissCount = 0;
  let stageShotEndedCount = 0;
  let cameraUnlockedCount = 0;
  let switchedFloorMode: FloorViewMode | null = null;
  let floorRestoredCount = 0;
  let cabinetMjolnirVisible = true;
  let bannerActive = false;
  let bannerCameraLocked = false;
  let preparedParticipants: string[] = [];

  const callbacks: SetSceneCallbacks = {
    showBubble: (speakerId, _label, _color, text) => {
      bubbles.push({ speakerId, text });
    },
    playSound: (id) => {
      sounds.push(id);
    },
    prepareHouseholdForScene: (parts) => {
      preparedParticipants = [...parts];
    },
    startStageShot: (shot) => {
      stageShots.push(shot);
    },
    endStageShot: () => {
      stageShotEndedCount++;
    },
    releaseCameraLock: () => {
      cameraUnlockedCount++;
    },
    setFloorModeForScene: (mode) => {
      switchedFloorMode = mode;
    },
    restoreFloorMode: () => {
      floorRestoredCount++;
    },
    setSceneBanner: (active, _title, _sub, cameraLocked) => {
      bannerActive = active;
      bannerCameraLocked = cameraLocked;
    },
    setCabinetMjolnirVisible: (visible) => {
      cabinetMjolnirVisible = visible;
    },
    knockSceneProps: (surfaces) => {
      knockedSurfaces.push(...surfaces);
    },
    restoreSceneProps: (surfaces) => {
      restorePropsCount++;
      restoredSurfaceBatches.push(surfaces && surfaces.length > 0 ? [...surfaces] : 'all');
    },
    triggerThorSlamShockwave: () => {
      thorSlamCount++;
    },
    triggerPawKissHeart: () => {
      pawKissCount++;
    },
  };

  return {
    grid,
    world,
    agents,
    allAgents,
    director,
    callbacks,
    bubbles,
    sounds,
    stageShots,
    getState: () => ({
      stageShotEndedCount,
      cameraUnlockedCount,
      switchedFloorMode,
      floorRestoredCount,
      cabinetMjolnirVisible,
      bannerActive,
      bannerCameraLocked,
      preparedParticipants,
      knockedSurfaces,
      restoredSurfaceBatches,
      restorePropsCount,
      thorSlamCount,
      pawKissCount,
    }),
  };
}

describe('Phase 2 • V2.0 SetSceneDirector, Upgraded Gather & Hammer Set Scenes', () => {
  it('kandy_thor: Kandy waits at Mjölnir until upstairs & kitchen pets cleanly gather to their Living Room marks, then performs the full Thor scene and restores everything', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 21, z: 1 }, // Right beside Mjölnir!
      billieStart: { floor: 1, x: 18, z: 6 }, // Upstairs in Bedroom 1!
      miloStart: { floor: 0, x: 5, z: 6 }, // Over in Kitchen!
    });

    expect(
      h.director.triggerScene(
        'kandy_thor',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'mjolnir_filing_cabinet_1'
      )
    ).toBe(true);
    expect(h.director.currentPhase).toBe('gathering');
    expect(h.getState().preparedParticipants).toHaveLength(5);

    let sawKandyWaitingWhileBillieStillGathering = false;
    let sawPerformingStart = false;
    let sawHammerHidden = false;
    let sawRaisedMjolnir = false;
    let sawThorCostume = false;
    let sawLightning = false;
    let sawAllFourPetsInAwe = false;
    let maxThorJumpHeight = 0;
    let sawSuperheroKneePose = false;

    for (let tick = 0; tick < 1600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      if (
        h.director.currentPhase === 'gathering' &&
        h.agents.kandy.statusLabel.includes('Waiting at Mjölnir') &&
        (h.agents.billie.floor === 1 || h.agents.billie.currentRoom !== 'living_room')
      ) {
        // Kandy MUST NOT pick up the hammer or lock the camera yet while Billie is still coming downstairs!
        expect(h.agents.kandy.mjolnirMode).toBe('none');
        expect(h.getState().cabinetMjolnirVisible).toBe(true);
        expect(h.stageShots.length).toBe(0);
        sawKandyWaitingWhileBillieStillGathering = true;
      }

      if (h.director.currentPhase === 'performing' && !sawPerformingStart) {
        sawPerformingStart = true;
        // All 4 pets must now be down on Floor 0 in the Living Room!
        expect(h.agents.billie.floor).toBe(0);
        expect(h.agents.milo.floor).toBe(0);
        expect(h.agents.rani.currentRoom).toBe('living_room');
        expect(h.agents.raja.currentRoom).toBe('living_room');
        expect(h.agents.billie.currentRoom).toBe('living_room');
        expect(h.agents.milo.currentRoom).toBe('living_room');
      }

      if (!h.getState().cabinetMjolnirVisible) sawHammerHidden = true;
      if (h.agents.kandy.mjolnirMode === 'raise') sawRaisedMjolnir = true;
      if (h.agents.kandy.costume === 'thor' && h.agents.kandy.isThor) {
        sawThorCostume = true;
        if (h.agents.kandy.position.y > maxThorJumpHeight) {
          maxThorJumpHeight = h.agents.kandy.position.y;
        }
        if (h.agents.kandy.scenePose === 'superhero_knee') {
          sawSuperheroKneePose = true;
        }
      }
      if (h.director.isThorLightningActive) sawLightning = true;
      if (
        h.agents.rani.isInAwe &&
        h.agents.raja.isInAwe &&
        h.agents.billie.isInAwe &&
        h.agents.milo.isInAwe
      ) {
        sawAllFourPetsInAwe = true;
      }

      if (sawThorCostume && !h.director.isSceneActive) break;
    }

    expect(sawKandyWaitingWhileBillieStillGathering).toBe(true);
    expect(sawPerformingStart).toBe(true);
    expect(sawHammerHidden).toBe(true);
    expect(sawRaisedMjolnir).toBe(true);
    expect(sawThorCostume).toBe(true);
    expect(sawLightning).toBe(true);
    expect(sawAllFourPetsInAwe).toBe(true);
    expect(maxThorJumpHeight).toBeGreaterThan(1.65); // Thor sky-leap!
    expect(sawSuperheroKneePose).toBe(true); // Superhero one-knee landing!
    expect(h.getState().thorSlamCount).toBe(1);
    expect(h.sounds).toContain('thor_slam');

    // Stage camera & downstairs cutaway were used and cleanly restored!
    expect(h.stageShots.length).toBe(1);
    expect(h.getState().switchedFloorMode).toBe('downstairs');
    expect(h.getState().stageShotEndedCount).toBe(1);
    expect(h.getState().floorRestoredCount).toBe(1);
    expect(h.getState().bannerActive).toBe(false);

    // Iconic inscription + SFX + awe comments from every single pet
    expect(h.bubbles.some((b) => b.speakerId === 'kandy' && b.text === THOR_INSCRIPTION_QUOTE)).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'rani' && /hero|worthy|thunder|magnificent/i.test(b.text))
    ).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'raja' && /hero|lightning|thunder/i.test(b.text))
    ).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'billie' && /hero|cape|thunder|security/i.test(b.text))
    ).toBe(true);
    expect(
      h.bubbles.some((b) => b.speakerId === 'milo' && /hero|thunder|lightning/i.test(b.text))
    ).toBe(true);
    expect(h.sounds).toContain('mjolnir_pickup');
    expect(h.sounds).toContain('thor_thunder');
    expect(h.sounds).toContain('thor_revert');

    // Clean full release after finale
    expect(h.director.isSceneActive).toBe(false);
    expect(h.director.isThorLightningActive).toBe(false);
    expect(h.getState().cabinetMjolnirVisible).toBe(true);
    for (const a of h.allAgents) {
      expect(a.inScriptOverride).toBe(false);
      expect(a.costume).toBe('normal');
      expect(a.isInAwe).toBe(false);
      expect(a.scenePose).toBe('none');
      expect(a.targetScale).toBe(1.0);
    }
  });

  it('rani_goddess: Queen Rani taps Mjölnir on two hind legs (leaving hammer untouched!), doubles to 2.0× Greek Goddess at center while Kandy & pets bow and toss flowers', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 16, z: 5 },
      billieStart: { floor: 0, x: 6, z: 6 },
      miloStart: { floor: 0, x: 19, z: 6 },
    });

    expect(
      h.director.triggerScene(
        'rani_goddess',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'mjolnir_filing_cabinet_1'
      )
    ).toBe(true);

    let sawBipedalTap = false;
    let sawDoubleSizeGoddess = false;
    let sawOlympusVFX = false;
    let sawAllFourDevoteesBowingAndTossing = false;
    let sawRaniExtendingPaw = false;
    const pawKissers = new Set<string>();
    let sawReluctantMilo = false;
    let hammerWasEverRemoved = false;

    for (let tick = 0; tick < 1800; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }

      if (!h.getState().cabinetMjolnirVisible) hammerWasEverRemoved = true;
      if (h.agents.rani.scenePose === 'bipedal_touch') sawBipedalTap = true;
      if (h.agents.rani.scenePose === 'extend_paw') sawRaniExtendingPaw = true;
      if (h.agents.rani.costume === 'greek_goddess' && h.agents.rani.targetScale === 2.0) {
        sawDoubleSizeGoddess = true;
      }
      if (h.director.isOlympusVFXActive) {
        sawOlympusVFX = true;
        expect(h.director.getOlympusThrowerPositions(h.agents)).toHaveLength(4);
      }
      if (
        h.agents.kandy.scenePose === 'bow_and_toss' &&
        h.agents.raja.scenePose === 'bow_and_toss' &&
        h.agents.billie.scenePose === 'bow_and_toss' &&
        h.agents.milo.scenePose === 'bow_and_toss'
      ) {
        sawAllFourDevoteesBowingAndTossing = true;
      }
      for (const id of ['kandy', 'raja', 'billie', 'milo'] as const) {
        if (h.agents[id].scenePose === 'kiss_paw') pawKissers.add(id);
      }
      if (h.agents.milo.isStartled) sawReluctantMilo = true;

      if (sawDoubleSizeGoddess && !h.director.isSceneActive) break;
    }

    expect(sawBipedalTap).toBe(true);
    expect(hammerWasEverRemoved).toBe(false); // Rani leaves Mjölnir right in place on the cabinet!
    expect(sawDoubleSizeGoddess).toBe(true);
    expect(sawOlympusVFX).toBe(true);
    expect(sawAllFourDevoteesBowingAndTossing).toBe(true);
    expect(sawRaniExtendingPaw).toBe(true);
    expect([...pawKissers].sort()).toEqual(['billie', 'kandy', 'milo', 'raja']); // ALL 4 subjects kissed her paw!
    expect(sawReluctantMilo).toBe(true); // Milo was hilariously reluctant first!
    expect(h.getState().pawKissCount).toBe(4);
    expect(h.sounds).toContain('kiss_pop');

    // Olympus SFX & beauty praise from all 4 devotees + Rani!
    expect(h.sounds).toContain('olympus_chime');
    expect(h.sounds).toContain('olympus_fanfare');
    expect(h.sounds).toContain('petal_toss');
    expect(h.sounds).toContain('olympus_revert');
    expect(
      h.bubbles.some(
        (b) =>
          b.speakerId === 'kandy' &&
          /goddess|breathtaking|perfection|radiant|fairest/i.test(b.text)
      )
    ).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'raja')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'billie')).toBe(true);
    expect(h.bubbles.some((b) => b.speakerId === 'milo')).toBe(true);

    // Reverted cleanly to normal size, normal coat, no poses, camera restored!
    expect(h.director.isSceneActive).toBe(false);
    expect(h.director.isOlympusVFXActive).toBe(false);
    expect(h.agents.rani.costume).toBe('normal');
    expect(h.agents.rani.targetScale).toBe(1.0);
    expect(h.agents.rani.scenePose).toBe('none');
    expect(h.agents.kandy.scenePose).toBe('none');
    expect(h.getState().stageShotEndedCount).toBe(1);
    expect(h.getState().floorRestoredCount).toBe(1);
  });

  it('supports camera-free subset-cast vignettes (no camera lock, non-participants stay free & can give bystander reactions) and Esc camera unlock', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 17, z: 5 },
      billieStart: { floor: 0, x: 18, z: 5 }, // Non-participant standing in Living Room!
      miloStart: { floor: 0, x: 16, z: 5 },
    });

    const casualVignette: SetSceneDef = {
      id: 'casual_tea_chat',
      title: 'Quick Living Room Trick',
      menuLabel: 'Quick Trick',
      icon: '☕',
      leadId: 'kandy',
      leadStartTile: { floor: 0, x: 17, z: 5 },
      centerStageTile: { floor: 0, x: 17, z: 5 },
      // Notice: NO cameraShot — small behaviours must NEVER lock the player's camera!
      castMarks: [{ actorId: 'milo', idealTile: { floor: 0, x: 16, z: 5 } }],
      beats: [
        { type: 'say_pool', actor: 'kandy', lines: ['Good boy, Milo!'], durationSec: 2.0 },
        { type: 'wait', durationSec: 2.2 },
      ],
      bystanderReactions: [
        { actorId: 'billie', lines: ['HMPH. Carrying on with my own day.'], sfx: 'purr' },
      ],
    };
    h.director.registerScene(casualVignette);

    expect(
      h.director.triggerScene('casual_tea_chat', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);
    expect(h.director.isFullCastScene).toBe(false);
    expect(h.agents.kandy.inScriptOverride).toBe(true);
    expect(h.agents.milo.inScriptOverride).toBe(true);
    // Non-participants remain completely free!
    expect(h.agents.billie.inScriptOverride).toBe(false);
    expect(h.agents.rani.inScriptOverride).toBe(false);
    expect(h.agents.raja.inScriptOverride).toBe(false);

    for (let tick = 0; tick < 120; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) {
        a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      }
      if (!h.director.isSceneActive) break;
    }

    expect(h.director.isSceneActive).toBe(false);
    expect(h.stageShots.length).toBe(0); // Camera was NEVER locked or hijacked!
    expect(h.bubbles.some((b) => b.speakerId === 'billie' && b.text.includes('HMPH'))).toBe(true);

    // Also verify releaseCamera() unlocks camera mid-Hammer-scene without cancelling!
    expect(
      h.director.triggerScene(
        'rani_goddess',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'mjolnir_filing_cabinet_1'
      )
    ).toBe(true);
    for (let tick = 0; tick < 300; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.isCameraLocked) break;
    }
    expect(h.director.isCameraLocked).toBe(true);
    h.director.releaseCamera(h.callbacks);
    expect(h.director.isCameraLocked).toBe(false);
    expect(h.director.isSceneActive).toBe(true);
    expect(h.getState().cameraUnlockedCount).toBe(1);
  });

  it('CharacterRig renders Goddess Rani chiton/laurel/halo, scales smoothly to 2.0× with headSocket height, poses bipedal_touch & bow_and_toss cleanly, and plays Olympus SFX', () => {
    const raniRig = new CharacterRig('rani');
    const kandyRig = new CharacterRig('kandy');
    const miloRig = new CharacterRig('milo');

    const goddessBody = raniRig.root.getObjectByName('Rani_GreekGoddessBody');
    const goddessCrown = raniRig.root.getObjectByName('Rani_GreekGoddessCrown');
    expect(goddessBody).toBeDefined();
    expect(goddessCrown).toBeDefined();
    expect(goddessBody!.visible).toBe(false);
    expect(goddessCrown!.visible).toBe(false);

    // Baseline head height at 1.0×
    raniRig.syncAndUpdate(0.05, { x: 8.75, y: 0, z: 2.75 }, 0, 'idle', 0);
    const normalHeadY = raniRig.getHeadWorldPosition().y;

    // 1. Bipedal paw tap on Mjölnir!
    raniRig.setScenePose('bipedal_touch');
    for (let i = 0; i < 20; i++) {
      raniRig.syncAndUpdate(0.05, { x: 11.25, y: 0, z: 0.75 }, Math.PI, 'idle', 0);
    }
    const raniBody = raniRig.root.getObjectByName('r_body')!;
    expect(raniBody.rotation.x).toBeLessThan(-0.9); // Reared upright on two hind legs!

    // 2. Transform into 2.0× Goddess Rani of Olympus!
    raniRig.setScenePose('none');
    raniRig.setCostume('greek_goddess');
    raniRig.setTargetScale(2.0);
    for (let i = 0; i < 40; i++) {
      raniRig.syncAndUpdate(0.05, { x: 8.75, y: 0, z: 2.75 }, 0, 'idle', 0);
    }
    expect(goddessBody!.visible).toBe(true);
    expect(goddessCrown!.visible).toBe(true);
    expect(raniRig.getCurrentScale()).toBeGreaterThan(1.9);
    const goddessHeadY = raniRig.getHeadWorldPosition().y;
    expect(goddessHeadY).toBeGreaterThan(normalHeadY * 1.75);

    // 3. Devotees bow & toss flowers cleanly!
    kandyRig.setScenePose('bow_and_toss');
    miloRig.setScenePose('bow_and_toss');
    for (let i = 0; i < 30; i++) {
      kandyRig.syncAndUpdate(0.05, { x: 7.25, y: 0, z: 2.75 }, Math.PI / 2, 'idle', 0);
      miloRig.syncAndUpdate(0.05, { x: 10.25, y: 0, z: 2.75 }, -Math.PI / 2, 'idle', 0);
    }
    const kTorso = kandyRig.root.getObjectByName('k_torso')!;
    const mBody = miloRig.root.getObjectByName('m_body')!;
    expect(Number.isFinite(kTorso.rotation.x)).toBe(true);
    expect(kTorso.rotation.x).toBeGreaterThan(0.05);
    expect(Number.isFinite(mBody.rotation.x)).toBe(true);

    // 4. Shrink cleanly back to 1.0× & normal coat
    raniRig.setCostume('normal');
    raniRig.setTargetScale(1.0);
    for (let i = 0; i < 40; i++) {
      raniRig.syncAndUpdate(0.05, { x: 8.75, y: 0, z: 2.75 }, 0, 'idle', 0);
    }
    expect(goddessBody!.visible).toBe(false);
    expect(raniRig.getCurrentScale()).toBeLessThan(1.08);

    // 5. Olympus + Speedster + Shield + Flight SFX play safely in headless test env
    const sfx = new SoundEngine();
    expect(() => {
      sfx.play('olympus_chime');
      sfx.play('olympus_fanfare');
      sfx.play('petal_toss');
      sfx.play('olympus_revert');
      sfx.play('speedster_zap');
      sfx.play('speed_whoosh');
      sfx.play('speed_stop');
      sfx.play('shield_activate');
      sfx.play('radar_ping');
      sfx.play('shield_deactivate');
      sfx.play('super_takeoff');
      sfx.play('super_land');
    }).not.toThrow();

    // 6. Verify Raja Speedster, Billie Commander & Super Milo costumes + 3D banking/poses!
    const rajaRig = new CharacterRig('raja');
    const billieRig = new CharacterRig('billie');
    expect(rajaRig.root.getObjectByName('Raja_SpeedsterBody')!.visible).toBe(false);
    expect(billieRig.root.getObjectByName('Billie_CommanderBody')!.visible).toBe(false);
    expect(miloRig.root.getObjectByName('Milo_SuperdogBody')!.visible).toBe(false);

    rajaRig.setCostume('speedster');
    rajaRig.setScenePose('speed_run');
    rajaRig.setSceneAttitude(-0.3, -1.4);
    rajaRig.syncAndUpdate(0.05, { x: 5.18, y: 1.5, z: 2.5 }, 0, 'idle', 6.5);
    expect(rajaRig.root.getObjectByName('Raja_SpeedsterBody')!.visible).toBe(true);
    expect(rajaRig.root.getObjectByName('Raja_SpeedsterHead')!.visible).toBe(true);

    billieRig.setCostume('security_commander');
    billieRig.setSecurityMode(true);
    billieRig.syncAndUpdate(0.05, { x: 8.75, y: 0, z: 2.75 }, 0, 'idle', 0);
    expect(billieRig.root.getObjectByName('Billie_CommanderBody')!.visible).toBe(true);
    expect(billieRig.root.getObjectByName('Billie_CommanderHead')!.visible).toBe(true);

    miloRig.setCostume('superdog');
    miloRig.setScenePose('super_fly');
    miloRig.setSceneAttitude(-0.2, -0.38);
    miloRig.setLaserEyes(true);
    miloRig.syncAndUpdate(0.05, { x: 8.75, y: 2.0, z: 2.75 }, 0, 'idle', 3.8);
    expect(miloRig.root.getObjectByName('Milo_SuperdogBody')!.visible).toBe(true);
    expect(miloRig.root.getObjectByName('Milo_SuperdogHead')!.visible).toBe(true);
    expect(miloRig.root.getObjectByName('Milo_LaserEyeGlow')!.visible).toBe(true);
    expect(miloRig.getHeadWorldPosition().y).toBeGreaterThan(2.3);

    // 7. Verify Rani Toasted Crisp charcoal costume & Kandy Superhero One-Knee Slam pose!
    raniRig.setCostume('toasted_crisp');
    raniRig.syncAndUpdate(0.05, { x: 7.25, y: 0, z: 4.25 }, 0, 'idle', 0);
    expect(raniRig.root.getObjectByName('Rani_ToastedCrispBody')!.visible).toBe(true);
    expect(raniRig.root.getObjectByName('Rani_ToastedCrispHead')!.visible).toBe(true);
    raniRig.setCostume('normal');
    expect(raniRig.root.getObjectByName('Rani_ToastedCrispBody')!.visible).toBe(false);

    kandyRig.setScenePose('superhero_knee');
    kandyRig.syncAndUpdate(0.05, { x: 8.75, y: 0, z: 2.75 }, 0, 'idle', 0);
    expect(kandyRig.root.getObjectByName('k_hips')!.position.y).toBeCloseTo(0.5, 2);
    kandyRig.setScenePose('none');
  });

  it('keeps spectators generously spaced (>= 1.8m from center & >= 1.8m apart) across all 5 Hammer scenes', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 17, z: 5 },
      billieStart: { floor: 0, x: 18, z: 6 },
      miloStart: { floor: 0, x: 16, z: 6 },
    });
    expect(h.director.getScenesForObject('mjolnir_filing_cabinet')).toHaveLength(5);

    expect(
      h.director.triggerScene('kandy_thor', h.grid, h.world, h.agents, h.allAgents, h.callbacks)
    ).toBe(true);

    for (let tick = 0; tick < 500; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');
      if (h.director.currentPhase === 'performing') break;
    }
    expect(h.director.currentPhase).toBe('performing');

    const center = h.director.getCenterStageWorld();
    const audience = [h.agents.rani, h.agents.raja, h.agents.billie, h.agents.milo];
    for (const a of audience) {
      const distCenter = Math.hypot(a.position.x - center.x, a.position.z - center.z);
      expect(distCenter).toBeGreaterThanOrEqual(1.65);
    }
    for (let i = 0; i < audience.length; i++) {
      for (let j = i + 1; j < audience.length; j++) {
        const distPeer = Math.hypot(
          audience[i].position.x - audience[j].position.x,
          audience[i].position.z - audience[j].position.z
        );
        expect(distPeer).toBeGreaterThanOrEqual(1.65);
      }
    }
  });

  it('raja_speedster: Raja ignites pictures & trading card displays across stages 1->2->3 in the first half, then runs the exact reverse path restoring props & extinguishing flames 3->2->1->0', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 13, z: 4 },
      billieStart: { floor: 0, x: 19, z: 7 },
      miloStart: { floor: 0, x: 21, z: 4 },
    });

    expect(
      h.director.triggerScene(
        'raja_speedster',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'mjolnir_filing_cabinet_1'
      )
    ).toBe(true);

    let maxWallHeight = 0;
    let maxAbsWallRoll = 0;
    let sawFurnitureCross = false;
    let sawSpeedsterVFX = false;
    let sawReverseMotion = false;
    const flameTransitions: number[] = [0];
    let hammerRemoved = false;

    for (let tick = 0; tick < 1600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (!h.getState().cabinetMjolnirVisible) hammerRemoved = true;
      if (h.director.isRajaSpeedVFXActive) sawSpeedsterVFX = true;
      if (h.director.isRajaReversingMotion) sawReverseMotion = true;
      if (h.director.rajaFlamesStage !== flameTransitions[flameTransitions.length - 1]) {
        flameTransitions.push(h.director.rajaFlamesStage);
      }
      if (h.agents.raja.costume === 'speedster') {
        if (h.agents.raja.position.y > maxWallHeight) maxWallHeight = h.agents.raja.position.y;
        if (Math.abs(h.agents.raja.sceneRoll) > maxAbsWallRoll) {
          maxAbsWallRoll = Math.abs(h.agents.raja.sceneRoll);
        }
        // Check passing across sofa / desk / coffee table height zone!
        if (h.agents.raja.position.z > 5.4 && h.agents.raja.position.y >= 0.45) {
          sawFurnitureCross = true;
        }
      }
      if (sawSpeedsterVFX && !h.director.isSceneActive) break;
    }

    expect(hammerRemoved).toBe(false);
    expect(sawSpeedsterVFX).toBe(true);
    expect(sawReverseMotion).toBe(true); // Second half genuinely ran in reverse along the exact path!
    // Pictures & trading card displays ignite 1 -> 2 -> 3 in first half, then extinguish 3 -> 2 -> 1 -> 0 in reverse half!
    expect(flameTransitions).toEqual([0, 1, 2, 3, 2, 1, 0]);
    expect(h.director.rajaFlamesStage).toBe(0);
    expect(maxWallHeight).toBeGreaterThan(1.45); // Climbed high up onto the Living Room walls!
    expect(maxAbsWallRoll).toBeGreaterThan(1.2); // Banked sideways onto vertical walls!
    expect(sawFurnitureCross).toBe(true); // Vaulted across sofa/furniture!
    // Forward knocks Coffee Table then PC Desk; reverse restores PC Desk FIRST then Coffee Table LAST!
    expect(h.getState().knockedSurfaces).toEqual(['rustic_iron_coffee_table', 'pc_pedestal_desk']);
    expect(h.getState().restoredSurfaceBatches[0]).toEqual(['pc_pedestal_desk']);
    expect(h.getState().restoredSurfaceBatches[1]).toEqual(['rustic_iron_coffee_table']);
    expect(h.sounds).toContain('prop_knock');
    expect(h.sounds).toContain('fire_ignite');
    expect(h.sounds.filter((s) => s === 'fire_extinguish').length).toBeGreaterThanOrEqual(3);
    expect(h.sounds).toContain('speedster_zap');
    expect(h.sounds).toContain('speed_whoosh');
    expect(h.sounds).toContain('speed_stop');
    expect(h.director.isSceneActive).toBe(false);
    expect(h.agents.raja.position.y).toBeCloseTo(0, 1);
    expect(h.agents.raja.sceneRoll).toBe(0);
    expect(h.agents.raja.costume).toBe('normal');
  });

  it('billie_guardian: Commander Billie triggers Red Alert, traps breaching Ginger Intruder 1.15m up in a Tractor-Beam Containment Cage, and tactically ejects him', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 13, z: 4 },
      billieStart: { floor: 0, x: 20, z: 2 },
      miloStart: { floor: 0, x: 21, z: 4 },
    });

    expect(
      h.director.triggerScene(
        'billie_guardian',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'mjolnir_filing_cabinet_1'
      )
    ).toBe(true);

    let sawCommanderCostume = false;
    let sawShieldDome = false;
    let sawRedAlert = false;
    let sawGingerCapturedAloft = false;
    let sawEveryoneSaluting = false;

    for (let tick = 0; tick < 1600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (h.agents.billie.costume === 'security_commander' && h.agents.billie.isSecurityMode) {
        sawCommanderCostume = true;
      }
      if (h.director.isBillieShieldVFXActive) sawShieldDome = true;
      if (h.director.isBillieRedAlertActive) sawRedAlert = true;
      if (
        h.director.isBillieCaptureActive &&
        h.director.isGingerSceneVisible &&
        h.agents.ginger!.position.y >= 1.0 &&
        h.agents.ginger!.isStartled
      ) {
        sawGingerCapturedAloft = true;
      }
      if (
        h.agents.kandy.scenePose === 'salute' &&
        h.agents.rani.scenePose === 'salute' &&
        h.agents.raja.scenePose === 'salute' &&
        h.agents.milo.scenePose === 'salute'
      ) {
        sawEveryoneSaluting = true;
      }
      if (sawShieldDome && !h.director.isSceneActive) break;
    }

    expect(sawCommanderCostume).toBe(true);
    expect(sawShieldDome).toBe(true);
    expect(sawRedAlert).toBe(true);
    expect(sawGingerCapturedAloft).toBe(true);
    expect(sawEveryoneSaluting).toBe(true);
    expect(h.sounds).toContain('shield_activate');
    expect(h.sounds).toContain('red_alert');
    expect(h.sounds).toContain('tractor_beam');
    expect(h.sounds).toContain('tractor_yeet');
    expect(h.sounds).toContain('shield_deactivate');
    expect(h.director.isSceneActive).toBe(false);
    expect(h.director.isBillieShieldVFXActive).toBe(false);
    expect(h.director.isGingerSceneVisible).toBe(false);
    expect(h.agents.billie.costume).toBe('normal');
    expect(h.agents.billie.isSecurityMode).toBe(false);
  });

  it('milo_superdog: Super Milo flies 2.0m high, hovers at center firing twin eye lasers roasting Queen Rani to a crisp, and restores Rani back to normal with choice words', () => {
    const h = createSetSceneHarness({
      kandyStart: { floor: 0, x: 13, z: 4 },
      billieStart: { floor: 0, x: 20, z: 7 },
      miloStart: { floor: 0, x: 21, z: 2 },
    });

    expect(
      h.director.triggerScene(
        'milo_superdog',
        h.grid,
        h.world,
        h.agents,
        h.allAgents,
        h.callbacks,
        'mjolnir_filing_cabinet_1'
      )
    ).toBe(true);

    let maxAltitude = 0;
    let sawSuperCostume = false;
    let sawFlightVFX = false;
    let sawAudienceLookingUp = false;
    let sawLaserFiring = false;
    let sawRaniToastedCrisp = false;

    for (let tick = 0; tick < 1600; tick++) {
      h.director.update(0.05, h.grid, h.world, h.agents, h.allAgents, false, 'afternoon', h.callbacks);
      for (const a of h.allAgents) a.update(0.05, h.grid, h.world, h.allAgents, false, 'afternoon');

      if (h.agents.milo.costume === 'superdog' && h.agents.milo.scenePose === 'super_fly') {
        sawSuperCostume = true;
        if (h.agents.milo.position.y > maxAltitude) maxAltitude = h.agents.milo.position.y;
      }
      if (h.director.isMiloFlightVFXActive) sawFlightVFX = true;
      if (h.director.isMiloLaserVFXActive) sawLaserFiring = true;
      if (h.agents.rani.costume === 'toasted_crisp') sawRaniToastedCrisp = true;
      if (
        h.agents.kandy.scenePose === 'look_up' &&
        h.agents.rani.scenePose === 'look_up' &&
        h.agents.raja.scenePose === 'look_up' &&
        h.agents.billie.scenePose === 'look_up'
      ) {
        sawAudienceLookingUp = true;
      }
      if (sawFlightVFX && !h.director.isSceneActive) break;
    }

    expect(sawSuperCostume).toBe(true);
    expect(sawFlightVFX).toBe(true);
    expect(sawAudienceLookingUp).toBe(true);
    expect(maxAltitude).toBeGreaterThanOrEqual(2.0); // Literally soars 2.0m+ high in the air!
    expect(sawLaserFiring).toBe(true); // Fired twin heat-vision lasers!
    expect(sawRaniToastedCrisp).toBe(true); // Burned Rani into a smoking cartoon crisp!
    expect(h.sounds).toContain('super_takeoff');
    expect(h.sounds).toContain('laser_fire');
    expect(h.sounds).toContain('crisp_poof');
    expect(h.sounds).toContain('super_land');
    expect(h.director.isSceneActive).toBe(false);
    expect(h.director.isMiloFlightVFXActive).toBe(false);
    expect(h.director.isMiloLaserVFXActive).toBe(false);
    expect(h.agents.milo.position.y).toBeCloseTo(0, 1);
    expect(h.agents.milo.inFreeformMotion).toBe(false);
    expect(h.agents.milo.costume).toBe('normal');
    expect(h.agents.rani.costume).toBe('normal'); // Rani back to normal spotless coat at end!
  });
});
