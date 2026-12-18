import { describe, expect, it } from 'vitest';
import { STARTER_BIOS } from '../src/data/bios/starterBios';
import { STARTER_TOPIC_PACKS } from '../src/data/topicPacks/starterPacks';
import { BioRegistry } from '../src/dialogue/BioRegistry';
import { ConversationGenerator } from '../src/dialogue/ConversationGen';
import {
  pickMirrorGiggleLine,
  pickPetRoutineComment,
  type MirrorGiggleWitnessId,
} from '../src/dialogue/routineComments';
import {
  resolveSpeechBubbleRects,
  type BubbleLayoutItem,
  type BubbleSafeBounds,
} from '../src/dialogue/SpeechOverlay';
import { CameraRig } from '../src/render/CameraRig';
import { CharacterRig, type CharacterRigId } from '../src/render/CharacterRig';
import { HouseholdActivityDirector } from '../src/sim/HouseholdActivityDirector';
import { PetBehaviorDirector } from '../src/sim/PetBehaviorDirector';
import {
  ReplayRecorder,
  type ReplayAgentSnapshot,
  type ReplayFrame,
  type ReplayVfxSnapshot,
} from '../src/sim/ReplayRecorder';

function makeAgentSnap(
  id: CharacterRigId,
  overrides: Partial<ReplayAgentSnapshot> = {}
): ReplayAgentSnapshot {
  return {
    id,
    visible: true,
    floor: 0,
    position: { x: 8, y: 0, z: 3 },
    yaw: 0,
    state: 'idle',
    speed: 0,
    isEnergeticZoomies: false,
    leapHeight: 0,
    leapProgress: -1,
    stepOverProgress: -1,
    carriedItem: 'none',
    isSmoking: false,
    kandyTrousersDown: false,
    kandyAction: 'none',
    miloAction: 'none',
    catAction: 'none',
    costume: 'normal',
    scenePose: 'none',
    scenePitch: 0,
    sceneRoll: 0,
    targetScale: 1,
    mjolnirMode: 'none',
    isAngry: false,
    isStartled: false,
    isInAwe: false,
    isSecurityMode: false,
    isTuckedUnderBlanket: false,
    laserEyes: false,
    statusLabel: 'Relaxing',
    ...overrides,
  };
}

function makeEmptyVfx(): ReplayVfxSnapshot {
  return {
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
  };
}

function makeReplayFrame(
  timeSec: number,
  kandyOverrides: Partial<ReplayAgentSnapshot> = {},
  rajaOverrides: Partial<ReplayAgentSnapshot> = {}
): ReplayFrame {
  return {
    timeSec,
    agents: {
      kandy: makeAgentSnap('kandy', kandyOverrides),
      rani: makeAgentSnap('rani'),
      raja: makeAgentSnap('raja', rajaOverrides),
      billie: makeAgentSnap('billie'),
      milo: makeAgentSnap('milo'),
      ginger: makeAgentSnap('ginger', { visible: false }),
    },
    bubbles: [],
    sleepBubbles: [],
    props: [],
    vfx: makeEmptyVfx(),
  };
}

function assertNoBottomCenterOverlaps(
  rects: ReadonlyArray<{ id: string; x: number; y: number; w: number; h: number }>,
  bounds: BubbleSafeBounds
): void {
  for (const r of rects) {
    const left = r.x - r.w * 0.5;
    const right = r.x + r.w * 0.5;
    const top = r.y - r.h;
    const bottom = r.y;
    expect(left).toBeGreaterThanOrEqual(bounds.minX - 0.5);
    expect(right).toBeLessThanOrEqual(bounds.maxX + 0.5);
    expect(top).toBeGreaterThanOrEqual(bounds.minTop - 0.5);
    expect(bottom).toBeLessThanOrEqual(bounds.maxBottom + 0.5);
  }

  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 - 0.5;
      const topA = a.y - a.h;
      const topB = b.y - b.h;
      const overlapY = topA < b.y - 0.5 && a.y > topB + 0.5;
      expect(overlapX && overlapY, `Bubbles ${a.id} and ${b.id} overlapped!`).toBe(false);
    }
  }
}

describe('Phase 3 (V2.30) — Live UX, Replay Safety & Dialogue Polish', () => {
  it('resolves dense Living Room speech bubble clusters cleanly with exact bottom-center AABB & HUD safe-area clamping', () => {
    const bounds: BubbleSafeBounds = {
      minX: 12,
      maxX: 1268,
      minTop: 84,
      maxBottom: 540, // Above 2-row bottom dock + Replay Bar!
    };

    // 1. Four speakers clustered at identical coordinates near the bottom dock
    const denseItems: BubbleLayoutItem[] = [
      { id: 'kandy', x: 640, y: 610, w: 220, h: 64, priority: 0 },
      { id: 'rani', x: 640, y: 610, w: 210, h: 60, priority: 0 },
      { id: 'raja', x: 640, y: 610, w: 205, h: 58, priority: 0 },
      { id: 'milo', x: 640, y: 610, w: 195, h: 56, priority: 0 },
    ];
    const resolvedDense = resolveSpeechBubbleRects(denseItems, bounds, 10);
    assertNoBottomCenterOverlaps(resolvedDense, bounds);

    // 2. Mixed-height regression case (previously missed by center-anchored Y check!)
    const mixedHeight: BubbleLayoutItem[] = [
      { id: 'tall', x: 500, y: 400, w: 200, h: 80, priority: 0 },
      { id: 'short', x: 500, y: 335, w: 180, h: 30, priority: 0 },
    ];
    const resolvedMixed = resolveSpeechBubbleRects(mixedHeight, bounds, 10);
    assertNoBottomCenterOverlaps(resolvedMixed, bounds);

    // 3. Ceiling-clamped short safe band forces horizontal side-stepping without overlap
    const tightBounds: BubbleSafeBounds = {
      minX: 12,
      maxX: 1268,
      minTop: 90,
      maxBottom: 250,
    };
    const tightItems: BubbleLayoutItem[] = [
      { id: 'a', x: 640, y: 240, w: 190, h: 62, priority: 0 },
      { id: 'b', x: 640, y: 240, w: 190, h: 62, priority: 0 },
      { id: 'c', x: 640, y: 240, w: 190, h: 62, priority: 0 },
      { id: 'd', x: 640, y: 240, w: 190, h: 62, priority: 0 },
    ];
    const resolvedTight = resolveSpeechBubbleRects(tightItems, tightBounds, 10);
    assertNoBottomCenterOverlaps(resolvedTight, tightBounds);
  });

  it('never blends ReplayRecorder leapProgress or stepOverProgress across the -1 grounded sentinel', () => {
    const rec = new ReplayRecorder(60, 10);
    rec.record(0.1, (t) =>
      makeReplayFrame(t, { stepOverProgress: -1 }, { leapProgress: -1 })
    );
    rec.record(0.1, (t) =>
      makeReplayFrame(t, { stepOverProgress: 0.2 }, { leapProgress: 0.3 })
    );
    rec.record(0.1, (t) =>
      makeReplayFrame(t, { stepOverProgress: 0.8 }, { leapProgress: 0.7 })
    );

    const bounds = rec.getTimeBounds();
    // 25% between grounded (-1) and active (0.2 / 0.3) stays cleanly grounded (-1)
    const early = rec.sampleAt(bounds.minSec + 0.025)!;
    expect(early.agents.kandy.stepOverProgress).toBe(-1);
    expect(early.agents.raja.leapProgress).toBe(-1);

    // 75% between grounded (-1) and active (0.2 / 0.3) snaps cleanly to active without negative artifacts
    const late = rec.sampleAt(bounds.minSec + 0.075)!;
    expect(late.agents.kandy.stepOverProgress).toBeCloseTo(0.2, 4);
    expect(late.agents.raja.leapProgress).toBeCloseTo(0.3, 4);

    // Midpoint between two active frames (0.2..0.8 and 0.3..0.7) interpolates smoothly!
    const activeMid = rec.sampleAt(bounds.minSec + 0.15)!;
    expect(activeMid.agents.kandy.stepOverProgress).toBeCloseTo(0.5, 4);
    expect(activeMid.agents.raja.leapProgress).toBeCloseTo(0.5, 4);
  });

  it('snaps CharacterRig scale, attitude, and blends immediately when instantSnap is enabled during paused Replay scrubbing', () => {
    const raniRig = new CharacterRig('rani');
    raniRig.setTargetScale(2.0);
    raniRig.setSceneAttitude(0.45, -0.35);

    // Without instantSnap at paused Replay dt=0.0001, exponential smoothing barely moves
    raniRig.syncAndUpdate(0.0001, { x: 8, y: 0, z: 3 }, 0, 'idle', 0, false, 0, -1, -1, false);
    const rigContainer = raniRig.root.children[0];
    expect(rigContainer.scale.x).toBeLessThan(1.05);

    // With instantSnap=true, scale & attitude snap immediately on the very first scrubbed frame!
    raniRig.syncAndUpdate(0.0001, { x: 8, y: 0, z: 3 }, 0, 'idle', 0, false, 0, -1, -1, true);
    expect(rigContainer.scale.x).toBeCloseTo(2.0, 4);
    expect(rigContainer.rotation.x).toBeCloseTo(0.45, 4);
    expect(rigContainer.rotation.z).toBeCloseTo(-0.35, 4);

    // Snap cleanly back to normal 1.0x / 0 tilt on Live resume!
    raniRig.setTargetScale(1.0);
    raniRig.setSceneAttitude(0, 0);
    raniRig.syncAndUpdate(0.0001, { x: 8, y: 0, z: 3 }, 0, 'idle', 0, false, 0, -1, -1, true);
    expect(rigContainer.scale.x).toBeCloseTo(1.0, 4);
    expect(rigContainer.rotation.x).toBeCloseTo(0, 4);
    expect(rigContainer.rotation.z).toBeCloseTo(0, 4);
  });

  it('does not yank the camera back in endStageShot() after the user unlocks free camera via releaseCameraLock()', () => {
    const fakeDoc = {
      addEventListener: () => {},
      removeEventListener: () => {},
      pointerLockElement: null,
    };
    const fakeDom = {
      style: {},
      clientWidth: 1280,
      clientHeight: 720,
      ownerDocument: fakeDoc,
      getRootNode: () => fakeDoc,
      addEventListener: () => {},
      removeEventListener: () => {},
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    } as unknown as HTMLElement;

    const camRig = new CameraRig(fakeDom, 16 / 9);
    camRig.startStageShot({
      position: { x: 9, y: 4, z: 12 },
      target: { x: 8, y: 1, z: 3.5 },
      lockControls: true,
    });
    expect(camRig.isStageCameraLocked).toBe(true);

    // User presses Esc / Free Camera -> OrbitControls unlock and saved pre-scene pose is cleared
    camRig.releaseCameraLock();
    expect(camRig.isStageCameraLocked).toBe(false);
    expect(camRig.controls.enabled).toBe(true);

    // User orbits to a custom angle
    camRig.camera.position.set(2.5, 5.0, 10.5);
    camRig.controls.target.set(5.0, 1.5, 4.0);
    const userPosBeforeEnd = camRig.camera.position.clone();

    // When the Set Scene ends later, camera must stay at the user's custom orbit!
    camRig.endStageShot();
    for (let i = 0; i < 20; i++) {
      camRig.update(0.05);
    }
    expect(camRig.camera.position.x).toBeCloseTo(userPosBeforeEnd.x, 2);
    expect(camRig.camera.position.z).toBeCloseTo(userPosBeforeEnd.z, 2);
  });

  it('applies staggered post-scene grace cooldowns across HouseholdActivityDirector & PetBehaviorDirector', () => {
    const activityDir = new HouseholdActivityDirector();
    const petDir = new PetBehaviorDirector();

    // Force all cooldowns near zero by constructing & applying grace directly after clearing
    activityDir.applyPostSceneGrace(3.5);
    const actSnap = activityDir.getAutoCooldownSnapshot();
    for (const [key, val] of Object.entries(actSnap)) {
      expect(val, `Cooldown ${key} should be >= 3.5s`).toBeGreaterThanOrEqual(3.5);
    }

    // Even if we reset cooldowns to 0 via high baseSec stagger check, distinct staggered minimums exist
    activityDir.applyPostSceneGrace(80);
    const highSnap = activityDir.getAutoCooldownSnapshot();
    const distinct = new Set(Object.values(highSnap).map((v) => Math.round(v * 10)));
    expect(distinct.size).toBeGreaterThanOrEqual(10);
    expect(highSnap.tidy).toBeGreaterThanOrEqual(80);
    expect(highSnap.raniMirror).toBeGreaterThanOrEqual(87);

    petDir.applyPostSceneGrace(4.0);
    const petSnap = petDir.getCooldownSnapshot();
    expect(petSnap.bowlGuard).toBeGreaterThanOrEqual(4.0);
    expect(petSnap.play).toBeGreaterThanOrEqual(6.0);
  });

  it('provides canon-clean curated cat-to-cat topic packs and eliminates Lacy/velvet throne/Yorkie drift', () => {
    const registry = new BioRegistry(STARTER_BIOS);
    const gen = new ConversationGenerator(registry, STARTER_TOPIC_PACKS);

    // Every household cat-to-cat & pet-to-pet pair hits curated topic packs with zero canon issues!
    const pairs: Array<[string, string]> = [
      ['rani', 'raja'],
      ['rani', 'billie'],
      ['raja', 'billie'],
      ['billie', 'milo'],
      ['rani', 'milo'],
      ['raja', 'milo'],
    ];

    for (const pair of pairs) {
      const conv = gen.generate(pair, {
        room: 'living_room',
        weather: 'clear',
        timeOfDay: 'afternoon',
        activity: 'pet_moment',
        speakerFloor: 0,
        presentObjects: new Set(['double_bed', 'navy_sofa', 'rustic_iron_coffee_table', 'milo_blanket']),
        roomObjects: new Set(['navy_sofa', 'rustic_iron_coffee_table']),
        intactProps: new Set(['coffee_mug']),
        strictContext: true,
      });
      expect(conv.source, `Expected topic_pack for ${pair.join('+')}`).toBe('topic_pack');
      expect(conv.issues, `Canon issues for ${pair.join('+')}`).toEqual([]);
    }

    // Bio synthesizer in bathroom should never emit awkward "Perfect bathroom mood" wording
    const bathConv = gen.generate(['kandy', 'maggie'], {
      room: 'bathroom',
      weather: 'clear',
      timeOfDay: 'afternoon',
      activity: 'hanging_out',
      strictContext: true,
    });
    for (const beat of bathConv.beats) {
      expect(beat.text.toLowerCase()).not.toContain('perfect bathroom mood');
    }

    // Routine comments: zero "Lacey" typo & zero removed "velvet throne"
    const witnesses: MirrorGiggleWitnessId[] = ['kandy', 'raja', 'billie', 'milo'];
    let sawCanonicalLacy = false;
    for (const w of witnesses) {
      for (let i = 0; i < 6; i++) {
        const line = pickMirrorGiggleLine(w, () => i / 6);
        expect(line).not.toMatch(/\bLacey\b/i);
        if (/\bLacy\b/.test(line)) sawCanonicalLacy = true;
      }
    }
    expect(sawCanonicalLacy).toBe(true);
    for (let i = 0; i < 6; i++) {
      const raniCoffee = pickPetRoutineComment('rani', 'coffee_drink', () => i / 6);
      expect(raniCoffee.toLowerCase()).not.toContain('velvet throne');
    }
  });
});
