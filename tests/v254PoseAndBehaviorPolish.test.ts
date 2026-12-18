import fs from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { resetSimConfig } from '../src/config/simConfig';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  HumanoidGlbAdapter,
  findStandardHumanoidBones,
  sanitizeHumanoidSkeletonNames,
} from '../src/render/HumanoidGlbAdapter';

type HumanoidUpdateParams = Parameters<HumanoidGlbAdapter['update']>[0];
import { AgentLeaseManager } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { NavGrid } from '../src/sim/NavGrid';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

/**
 * Loads the REAL `kandy_avaturn.glb` bone hierarchy & bind poses directly from disk (no WebGL needed!)
 * plus a synthetic forward-slumped `sit` clip matching the real Meshy sitting mocap clip's spine lean,
 * so Vitest mathematically verifies exact 3D world-space bone/prop kinematics for Smoking, Reading,
 * Toilet Sitting, and Eating!
 */
function createRealGlbAdapterFromDisk(
  glbPath: string,
  options: { isFullCostume?: boolean; showDefaultGlasses?: boolean } = {}
) {
  const buf = fs.readFileSync(glbPath);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen)) as {
    scene?: number;
    scenes: Array<{ nodes: number[] }>;
    nodes: Array<{
      name?: string;
      children?: number[];
      translation?: [number, number, number];
      rotation?: [number, number, number, number];
      scale?: [number, number, number];
    }>;
  };

  const nodes: THREE.Object3D[] = gltf.nodes.map((n, idx) => {
    const isBone =
      Boolean(n.name) &&
      /hips|spine|neck|head|shoulder|arm|hand|leg|foot|toe/i.test(n.name!);
    const obj = isBone ? new THREE.Bone() : new THREE.Object3D();
    obj.name = n.name || `node_${idx}`;
    if (n.translation) obj.position.fromArray(n.translation);
    if (n.rotation) obj.quaternion.fromArray(n.rotation);
    if (n.scale) obj.scale.fromArray(n.scale);
    return obj;
  });
  gltf.nodes.forEach((n, idx) => {
    if (n.children) {
      for (const c of n.children) nodes[idx].add(nodes[c]);
    }
  });

  const modelRoot = new THREE.Group();
  for (const r of gltf.scenes[gltf.scene ?? 0].nodes) {
    modelRoot.add(nodes[r]);
  }
  // Add lightweight bounding box proxy matching Kandy's exact 1.80m standing bounds (0..1.80)
  const boundsProxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.3));
  boundsProxy.position.set(0, 0.9, 0);
  modelRoot.add(boundsProxy);
  modelRoot.updateMatrixWorld(true);

  sanitizeHumanoidSkeletonNames(modelRoot);
  const bones = findStandardHumanoidBones(modelRoot);

  // Build a realistic forward-slumped `sit` AnimationClip (Spine +0.18 rad, Spine1 +0.20 rad forward slump!)
  const sitTracks: THREE.KeyframeTrack[] = [];
  for (const [key, rx] of [
    ['Spine', 0.18],
    ['Spine1', 0.20],
  ] as const) {
    const bone = bones[key];
    if (!bone) continue;
    const slumped = bone.quaternion
      .clone()
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0, 'XYZ')));
    sitTracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${bone.name}.quaternion`,
        [0, 1],
        [slumped.x, slumped.y, slumped.z, slumped.w, slumped.x, slumped.y, slumped.z, slumped.w]
      )
    );
  }
  const sitClip = new THREE.AnimationClip('sit', 1, sitTracks);
  const idleClip = new THREE.AnimationClip('idle', 1, []);
  const walkTracks: THREE.KeyframeTrack[] = [];
  if (bones.RightUpLeg) {
    const q0 = bones.RightUpLeg.quaternion.clone();
    const q1 = q0.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0, 'XYZ')));
    walkTracks.push(
      new THREE.QuaternionKeyframeTrack(
        `${bones.RightUpLeg.name}.quaternion`,
        [0, 0.5, 1],
        [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w, q0.x, q0.y, q0.z, q0.w]
      )
    );
  }
  const walkClip = new THREE.AnimationClip('walk', 1, walkTracks);

  // Invoke private constructor cleanly for real-skeleton FK verification
  const Ctor = HumanoidGlbAdapter as unknown as new (
    modelRoot: THREE.Object3D,
    bones: ReturnType<typeof findStandardHumanoidBones>,
    clips: Record<string, THREE.AnimationClip>,
    targetHeight: number,
    extraScale: number,
    yOffset: number,
    isFullCostume: boolean,
    showDefaultGlasses?: boolean
  ) => HumanoidGlbAdapter;

  const adapter = new Ctor(
    modelRoot,
    bones,
    { idle: idleClip, sit: sitClip, walk: walkClip },
    1.8,
    1,
    0,
    options.isFullCostume ?? false,
    options.showDefaultGlasses ?? true
  );
  return { adapter, bones, modelRoot };
}

function createRealKandyGlbAdapterWithSlumpedSit() {
  return createRealGlbAdapterFromDisk('public/assets/models/kandy_avaturn.glb');
}

function makeBaseParams(overrides: Partial<HumanoidUpdateParams> = {}): HumanoidUpdateParams {
  return {
    dt: 0.05,
    elapsed: 1.0,
    clip: 'idle',
    state: 'sitting',
    speed: 0,
    playBoost: false,
    stepOverProgress: -1,
    isSmoking: false,
    smokePhase: 0,
    smokeLiftAmt: 0,
    smokeInhaling: false,
    carriedItem: 'none',
    kandyAction: 'none',
    kandyActionElapsed: 0,
    trousersDown: false,
    isThorCostume: false,
    scenePose: 'none',
    mjolnirMode: 'none',
    mjolnirRaiseBlend: 0,
    isStartled: false,
    isInAwe: false,
    instantSnap: true,
    ...overrides,
  };
}

function worldPosOf(obj: THREE.Object3D, localPt = new THREE.Vector3()): THREE.Vector3 {
  obj.updateWorldMatrix(true, false);
  return localPt.clone().applyMatrix4(obj.matrixWorld);
}

function worldDirOf(obj: THREE.Object3D, localDir: THREE.Vector3): THREE.Vector3 {
  obj.updateWorldMatrix(true, false);
  return localDir.clone().transformDirection(obj.matrixWorld).normalize();
}

describe('V2.54 — Real-Skeleton FK & Behavior Polish (Smoking, Reading, Toilet & Eating)', () => {
  afterEach(() => {
    resetSimConfig();
    setSimRng(null);
  });

  it('1. Smoking: cigarette filter lands right at center lips (never by ear!), ember points forward, and Classic Kandy moves hand inward to mouth', () => {
    const { adapter, bones } = createRealKandyGlbAdapterWithSlumpedSit();
    adapter.update(
      makeBaseParams({
        state: 'sitting',
        isSmoking: true,
        smokePhase: 0.32,
        smokeLiftAmt: 1.0,
        smokeInhaling: true,
      })
    );
    adapter.root.updateMatrixWorld(true);

    const mouth = adapter.root.getObjectByName('GlbKandy_MouthSocket')!;
    const cig = adapter.root.getObjectByName('GlbKandy_SmokingVFX')!;
    expect(mouth).toBeTruthy();
    expect(cig).toBeTruthy();
    expect(cig.visible).toBe(true);

    const mouthPos = worldPosOf(mouth);
    const filterPos = worldPosOf(cig, new THREE.Vector3(0, 0, 0.012));
    const emberPos = worldPosOf(cig, new THREE.Vector3(0, 0, 0.088));
    const elbowPos = worldPosOf(bones.RightForeArm!);
    const headPos = worldPosOf(bones.Head!);

    // Filter must be right at Kandy's CENTER lips — NEVER off by his ear or behind his face!
    expect(filterPos.distanceTo(mouthPos)).toBeLessThanOrEqual(0.055);
    expect(Math.abs(filterPos.x)).toBeLessThanOrEqual(0.04);
    expect(filterPos.z).toBeGreaterThanOrEqual(mouthPos.z - 0.01);
    // Ember points strictly FORWARD away from lips (never backward into cheek/ear!)
    expect(emberPos.z - filterPos.z).toBeGreaterThanOrEqual(0.045);
    // Elbow stays comfortably down-front by ribcage (never up beside head/ear!)
    expect(elbowPos.y).toBeLessThan(headPos.y - 0.18);
    expect(elbowPos.z).toBeGreaterThan(0.08);

    // Classic Kandy dual-rig check (BOTH sitting AND standing!): filter meets center mouth & ember points forward!
    for (const smokeState of ['sitting', 'idle'] as const) {
      const classic = new CharacterRig('kandy');
      classic.setGlbPilotEnabled(false);
      classic.setSmoking(true);
      // Advance ~1.0s into smoking drag (phase ~ 0.32 -> smokeLiftAmt = 1)
      for (let i = 0; i < 20; i++) {
        classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, smokeState, 0);
      }
      classic.root.updateMatrixWorld(true);
      const classicHand = classic.root.getObjectByName('k_armR_hand')!;
      const classicMouth = classic.root.getObjectByName('k_mouthSocket')!;
      const classicCig = classic.root.getObjectByName('Kandy_SmokingVFX')!;
      expect(classicCig).toBeTruthy();
      expect(classicCig.visible).toBe(true);
      const cHandP = worldPosOf(classicHand);
      const cMouthP = worldPosOf(classicMouth);
      const cFilterP = worldPosOf(classicCig, new THREE.Vector3(0, 0, 0.024));
      const cEmberP = worldPosOf(classicCig, new THREE.Vector3(0, 0, 0.092));
      expect(Math.abs(cHandP.x)).toBeLessThan(0.1);
      expect(cFilterP.distanceTo(cMouthP)).toBeLessThanOrEqual(0.055);
      // Ember MUST point forward away from lips (never backward into cheek/chest!)
      expect(cEmberP.z - cFilterP.z).toBeGreaterThanOrEqual(0.045);
    }
  });

  it('2. Reading: open book stays rock-steady on LeftHand centered in front of chest with pages tilted toward eyes while RightHand flips pages', () => {
    const { adapter, bones } = createRealKandyGlbAdapterWithSlumpedSit();
    adapter.update(
      makeBaseParams({
        state: 'sitting',
        carriedItem: 'comic_book',
        kandyAction: 'read_book',
        kandyActionElapsed: 1.5, // Steady reading (outside 0..0.65 flip window)
      })
    );
    adapter.root.updateMatrixWorld(true);

    const leftAnchor = adapter.root.getObjectByName('GlbKandy_LeftHandPropAnchor')!;
    const book = adapter.root.getObjectByName('OpenBook_comic_book')!;
    expect(leftAnchor).toBeTruthy();
    expect(book).toBeTruthy();
    expect(book.parent).toBe(leftAnchor);
    expect(book.visible).toBe(true);

    const bookCenterSteady = worldPosOf(book);
    const headPos = worldPosOf(bones.Head!);
    const pageNormal = worldDirOf(book, new THREE.Vector3(0, 1, 0));
    const toEyes = headPos.clone().sub(bookCenterSteady).normalize();

    // Book centered directly in front of chest, open pages facing Kandy's eyes (dot >= 0.85)!
    expect(Math.abs(bookCenterSteady.x)).toBeLessThanOrEqual(0.04);
    expect(bookCenterSteady.z).toBeGreaterThanOrEqual(0.3);
    expect(pageNormal.dot(toEyes)).toBeGreaterThanOrEqual(0.85);

    // Mid-page-flip (t = 0.32s): right hand sweeps across page while book stays 100% steady!
    adapter.update(
      makeBaseParams({
        state: 'sitting',
        carriedItem: 'comic_book',
        kandyAction: 'read_book',
        kandyActionElapsed: 0.32,
      })
    );
    adapter.root.updateMatrixWorld(true);
    const bookCenterMidFlip = worldPosOf(book);
    expect(bookCenterMidFlip.distanceTo(bookCenterSteady)).toBeLessThan(0.01);

    // Transitioning read_book -> walking mid-flip resets Book_TurningPage cleanly back to 0.18!
    const glbPagePivot = book.getObjectByName('Book_TurningPage')!;
    expect(glbPagePivot.rotation.z).toBeGreaterThan(0.8);
    adapter.update(
      makeBaseParams({
        state: 'walking',
        carriedItem: 'comic_book',
        kandyAction: 'none',
        kandyActionElapsed: 0,
      })
    );
    expect(glbPagePivot.rotation.z).toBeCloseTo(0.18, 2);

    // Classic Kandy & Classic non-Kandy human visitor ('max') mount held book on Left forearm,
    // advance Book_TurningPage during read_book, and reset turning page when returning to walk!
    for (const humanId of ['kandy', 'max'] as const) {
      const classic = new CharacterRig(humanId);
      classic.setGlbPilotEnabled(false);
      classic.setCarriedItem('comic_book');
      classic.setKandyAction('read_book');
      for (let i = 0; i < 7; i++) {
        classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
      }
      classic.root.updateMatrixWorld(true);
      const cBook = classic.root.getObjectByName('OpenBook_comic_book')!;
      const cLeftFore = classic.root.getObjectByName('k_armL_fore')!;
      const cPagePivot = cBook.getObjectByName('Book_TurningPage')!;
      expect(cBook).toBeTruthy();
      expect(cBook.parent).toBe(cLeftFore);
      expect(cPagePivot.rotation.z).toBeGreaterThan(0.8);

      // Returning to walk resets Book_TurningPage flat cleanly
      classic.setKandyAction('none');
      classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'walking', 1.2);
      expect(cPagePivot.rotation.z).toBeCloseTo(0.18, 2);
    }

    // Switching setGlbPilotEnabled(false) while carrying a book syncs Classic OpenBook immediately!
    const toggled = new CharacterRig('kandy');
    toggled.setCarriedItem('it_manual');
    toggled.setGlbPilotEnabled(false);
    const toggledBook = toggled.root.getObjectByName('OpenBook_it_manual');
    expect(toggledBook).toBeTruthy();
    expect(toggledBook?.visible).toBe(true);
  });

  it('3. Toilet: seated toilet_sit overrides sit-mocap forward slump to stay upright (~3-5 deg) with hands resting calmly over thighs', () => {
    const { adapter, bones } = createRealKandyGlbAdapterWithSlumpedSit();
    adapter.update(
      makeBaseParams({
        state: 'sitting',
        kandyAction: 'toilet_sit',
        kandyActionElapsed: 0.8,
        trousersDown: true,
      })
    );
    adapter.root.updateMatrixWorld(true);

    const hipsPos = worldPosOf(bones.Hips!);
    const headPos = worldPosOf(bones.Head!);
    const leftHandPos = worldPosOf(bones.LeftHand!);
    const rightHandPos = worldPosOf(bones.RightHand!);

    // Upright seated torso: head must NOT lean way forward past hips (delta Z <= 0.05m)!
    expect(headPos.z - hipsPos.z).toBeLessThanOrEqual(0.05);
    // Both hands resting forward over upper thighs/lap (relaxed, below chest, ahead of hips)
    expect(leftHandPos.z).toBeGreaterThan(hipsPos.z + 0.14);
    expect(rightHandPos.z).toBeGreaterThan(hipsPos.z + 0.14);
    expect(leftHandPos.y).toBeLessThan(headPos.y - 0.42);
    expect(rightHandPos.y).toBeLessThan(headPos.y - 0.42);

    // Also verify toilet_wipe Phase 2 stays discreet near seated hip (NEVER reaching 45cm forward into radiator
    // and NEVER lifting right hand up by his chin/mouth!)
    adapter.update(
      makeBaseParams({
        state: 'sitting',
        kandyAction: 'toilet_wipe',
        kandyActionElapsed: 1.05,
        trousersDown: true,
      })
    );
    adapter.root.updateMatrixWorld(true);
    const wipeHead = worldPosOf(bones.Head!);
    const wipeLeft = worldPosOf(bones.LeftHand!);
    const wipeRight = worldPosOf(bones.RightHand!);
    expect(wipeLeft.z).toBeLessThanOrEqual(0.24);
    expect(wipeRight.y).toBeLessThan(wipeHead.y - 0.42);

    // Classic Kandy upright seated toilet torso check!
    const classic = new CharacterRig('kandy');
    classic.setGlbPilotEnabled(false);
    classic.setKandyAction('toilet_sit');
    classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
    const cTorso = classic.root.getObjectByName('k_torso')!;
    expect(cTorso.rotation.x).toBeLessThanOrEqual(0.08);
  });

  it('4. Eating: bowl/plate stays dead-center & level in front of Kandy on LeftHand while RightHand spoon/fork scoops dish center & lifts cleanly to center lips', () => {
    const { adapter } = createRealKandyGlbAdapterWithSlumpedSit();

    // Test BOTH Cereal Bowl (with Silver Spoon) AND Cooked Breakfast Plate (with Silver Fork)!
    for (const [carried, dishName, utensilName] of [
      ['cereal_bowl', 'GlbLeftEat_cereal_bowl', 'GlbKandy_EatingSpoon'],
      ['breakfast_plate', 'GlbLeftEat_breakfast_plate', 'GlbKandy_EatingFork'],
    ] as const) {
      // Scoop phase (t = 0.55s inside 3.2s Sims-4 eating cycle)
      adapter.update(
        makeBaseParams({
          state: 'sitting',
          carriedItem: carried,
          kandyAction: 'eat_meal',
          kandyActionElapsed: 0.55,
        })
      );
      adapter.root.updateMatrixWorld(true);

      const leftAnchor = adapter.root.getObjectByName('GlbKandy_LeftHandPropAnchor')!;
      const dish = adapter.root.getObjectByName(dishName)!;
      const utensil = adapter.root.getObjectByName(utensilName)!;
      const rightWalkDish = adapter.root.getObjectByName(`GlbKitchenProp_${carried}`);
      const mouth = adapter.root.getObjectByName('GlbKandy_MouthSocket')!;

      expect(dish).toBeTruthy();
      expect(dish.parent).toBe(leftAnchor);
      expect(dish.visible).toBe(true);
      expect(utensil).toBeTruthy();
      expect(utensil.visible).toBe(true);
      // Right-hand carrying dish MUST be hidden while eating so Kandy never waves his whole plate/bowl!
      expect(rightWalkDish?.visible).toBe(false);

      const dishCenter = worldPosOf(dish);
      const dishUp = worldDirOf(dish, new THREE.Vector3(0, 1, 0));
      // Dish MUST sit dead-center directly in front of Kandy (NOT off to one side!) and strictly level!
      expect(Math.abs(dishCenter.x)).toBeLessThanOrEqual(0.045);
      expect(dishCenter.z).toBeGreaterThanOrEqual(0.28);
      expect(dishUp.y).toBeGreaterThanOrEqual(0.95);

      const utensilTipAtScoop = worldPosOf(utensil, new THREE.Vector3(0, 0, 0.088));
      expect(utensilTipAtScoop.distanceTo(dishCenter)).toBeLessThanOrEqual(0.12);

      // Bite-at-mouth phase (t = 1.48s inside 3.2s cycle -> peak lift to lips!)
      adapter.update(
        makeBaseParams({
          state: 'sitting',
          carriedItem: carried,
          kandyAction: 'eat_meal',
          kandyActionElapsed: 1.48,
        })
      );
      adapter.root.updateMatrixWorld(true);

      const dishCenterAtBite = worldPosOf(dish);
      const mouthPos = worldPosOf(mouth);
      const utensilTipAtBite = worldPosOf(utensil, new THREE.Vector3(0, 0, 0.088));

      // Dish remains rock-steady centered in front while spoon/fork lifts right to center lips!
      expect(dishCenterAtBite.distanceTo(dishCenter)).toBeLessThan(0.02);
      expect(utensilTipAtBite.distanceTo(mouthPos)).toBeLessThanOrEqual(0.055);
      expect(Math.abs(utensilTipAtBite.x)).toBeLessThanOrEqual(0.04);
    }

    // Classic Kandy dual-rig eating FK parity (both cereal_bowl + spoon AND breakfast_plate + fork)!
    for (const [carried, dishName, utensilName] of [
      ['cereal_bowl', 'ClassicLeftEat_cereal_bowl', 'ClassicKandy_EatingSpoon'],
      ['breakfast_plate', 'ClassicLeftEat_breakfast_plate', 'ClassicKandy_EatingFork'],
    ] as const) {
      const classic = new CharacterRig('kandy');
      classic.setGlbPilotEnabled(false);
      classic.setCarriedItem(carried);
      classic.setKandyAction('eat_meal');
      // Scoop phase (11 * 0.05 = 0.55s)
      for (let i = 0; i < 11; i++) {
        classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
      }
      classic.root.updateMatrixWorld(true);
      const cDish = classic.root.getObjectByName(dishName)!;
      const cUtensil = classic.root.getObjectByName(utensilName)!;
      const cMouth = classic.root.getObjectByName('k_mouthSocket')!;
      expect(cDish?.visible).toBe(true);
      expect(cUtensil?.visible).toBe(true);
      const cDishPos = worldPosOf(cDish);
      const cTipScoop = worldPosOf(cUtensil, new THREE.Vector3(0, 0, 0.072));
      expect(Math.abs(cDishPos.x)).toBeLessThanOrEqual(0.045);
      expect(cTipScoop.distanceTo(cDishPos)).toBeLessThanOrEqual(0.09);

      // Bite phase (advance to ~1.50s -> lift = 1)
      for (let i = 0; i < 19; i++) {
        classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0);
      }
      classic.root.updateMatrixWorld(true);
      const cMouthPos = worldPosOf(cMouth);
      const cTipBite = worldPosOf(cUtensil, new THREE.Vector3(0, 0, 0.072));
      expect(cTipBite.distanceTo(cMouthPos)).toBeLessThanOrEqual(0.055);
      expect(Math.abs(cTipBite.x)).toBeLessThanOrEqual(0.045);

      // Transitioning eat_meal -> none + scenePose('bow') MUST hide eating dish/utensil immediately!
      classic.setKandyAction('none');
      classic.setScenePose('bow');
      classic.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'idle', 0);
      expect(cDish.visible).toBe(false);
      expect(cUtensil.visible).toBe(false);
      const cWalkDish = classic.root.getObjectByName(`ClassicKitchenProp_${carried}`)!;
      expect(cWalkDish.visible).toBe(true);
    }

    // MealAndKitchenModule integration: Cooked Breakfast sits centered on navy_sofa (`sit_center`),
    // pulls breakfast_plate onto Kandy's lap (`carriedItem === 'breakfast_plate'`), cleanly survives
    // a mid-eating interruption (Rani Door Service parks plate -> resumes), and finishes in dirty sink!
    resetSimConfig();
    setSimRng(createSeededRng(254));
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    props.update(0, world);
    const leases = new AgentLeaseManager();
    const director = new HouseholdActivityDirector(leases);
    const kandy = new CharacterAgent({
      id: 'kandy',
      displayName: 'Kandy',
      species: 'human',
      startTile: { floor: 0, x: 14, z: 6 },
      maxSpeed: 1.75,
      radius: 0.24,
    });
    const rani = new CharacterAgent({
      id: 'rani',
      displayName: 'Queen Rani',
      species: 'cat',
      startTile: { floor: 0, x: 7, z: 7 },
      maxSpeed: 1.35,
      radius: 0.16,
    });
    const raja = new CharacterAgent({
      id: 'raja',
      displayName: 'Raja',
      species: 'cat',
      startTile: { floor: 0, x: 6, z: 7 },
      maxSpeed: 2.05,
      radius: 0.16,
    });
    const billie = new CharacterAgent({
      id: 'billie',
      displayName: 'Billie',
      species: 'cat',
      startTile: { floor: 0, x: 5, z: 6 },
      maxSpeed: 1.15,
      radius: 0.18,
    });
    const milo = new CharacterAgent({
      id: 'milo',
      displayName: 'Milo',
      species: 'dog',
      startTile: { floor: 0, x: 8, z: 7 },
      maxSpeed: 2.15,
      radius: 0.14,
    });
    const ginger = new CharacterAgent({
      id: 'ginger',
      displayName: 'Ginger',
      species: 'cat',
      startTile: { floor: 0, x: 7, z: 9 },
      maxSpeed: 1.75,
      radius: 0.16,
    });
    const agents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
    const allAgents = [kandy, rani, raja, billie, milo];
    let lastTableItems: string[] = [];
    const callbacks: ActivityCallbacks = {
      showBubble: () => {},
      setDoorOpen: () => {},
      runTransientWorldMutation: (fn) => fn(),
      setKitchenMealVFX: (cfg) => {
        lastTableItems = [...cfg.tableItems];
      },
    };
    director.syncHomePositions(world);
    expect(
      director.triggerKandyBreakfast('cooked_breakfast', grid, world, agents, allAgents, callbacks)
    ).toBe(true);

    let eatingSlotId: string | null = null;
    let carriedWhileEating: string = 'none';
    let pausedMidMeal = false;
    let parkedOnTable = false;
    let resumedMeal = false;
    for (let tick = 0; tick < 6000; tick++) {
      director.update(
        0.05,
        grid,
        world,
        props,
        agents,
        allAgents,
        pausedMidMeal,
        'morning',
        'clear',
        callbacks,
        pausedMidMeal,
        undefined,
        9
      );
      for (const a of allAgents) a.update(0.05, grid, world, allAgents, false, 'morning');
      if (!pausedMidMeal && director.activeMealStepId === 'sofa_eat_cooked' && director.mealPhase === 'performing_step') {
        eatingSlotId = kandy.getActiveSlot()?.slotId ?? null;
        carriedWhileEating = kandy.carriedItem;
        // Simulate real Queen Rani Door Service mid-eating interruption!
        pausedMidMeal = true;
        expect(director.triggerRaniDoorService(grid, agents, allAgents, callbacks, 'front')).toBe(true);
      }
      if (pausedMidMeal && director.hasPausedMeal && lastTableItems.includes('breakfast_plate')) {
        parkedOnTable = true;
      }
      if (parkedOnTable && director.isMealActive) {
        resumedMeal = true;
      }
      if (resumedMeal && !director.isMealActive && director.dirtySinkItems.includes('breakfast_plate')) {
        break;
      }
    }
    expect(eatingSlotId).toBe('sit_center');
    expect(carriedWhileEating).toBe('breakfast_plate');
    expect(parkedOnTable).toBe(true);
    expect(resumedMeal).toBe(true);
    expect(director.dirtySinkItems).toContain('breakfast_plate');
  });

  it('5. Thor GLB bone sanitization fixes AnimationMixer clip binding & respects showDefaultGlasses option', () => {
    const { adapter, bones } = createRealGlbAdapterFromDisk('public/assets/models/kandy_thor.glb', {
      isFullCostume: true,
    });
    // Bone names must contain ZERO ":" characters so Three.js PropertyBinding resolves every track!
    expect(bones.Hips?.name).not.toContain(':');
    expect(bones.RightUpLeg?.name).not.toContain(':');

    const qBefore = bones.RightUpLeg!.quaternion.clone();
    adapter.update(
      makeBaseParams({
        clip: 'walk',
        state: 'walking',
        speed: 1.5,
        dt: 0.4,
        instantSnap: false,
      })
    );
    expect(qBefore.angleTo(bones.RightUpLeg!.quaternion)).toBeGreaterThan(0.15);

    // Non-Kandy human GLBs with showDefaultGlasses=false do NOT mount Kandy's procedural rectangular glasses
    const nonKandy = createRealGlbAdapterFromDisk('public/assets/models/kandy_avaturn.glb', {
      showDefaultGlasses: false,
    });
    expect(nonKandy.adapter.root.getObjectByName('GlbKandy_Glasses')).toBeUndefined();

    // Real Phase 3 Meshy visitor GLB also sanitizes Mixamo ":" bones cleanly and mounts zero Kandy glasses
    const suky = createRealGlbAdapterFromDisk('public/assets/models/suky_meshy.glb', {
      showDefaultGlasses: false,
    });
    expect(suky.bones.Hips?.name).not.toContain(':');
    expect(suky.adapter.root.getObjectByName('GlbKandy_Glasses')).toBeUndefined();
  });

  it('6. Idle Sitting: straightens slumped sit-mocap spine upright & rests both hands comfortably forward on mid-thighs', () => {
    const { adapter, bones } = createRealKandyGlbAdapterWithSlumpedSit();
    adapter.update(
      makeBaseParams({
        state: 'sitting',
        kandyAction: 'none',
        isSmoking: false,
        elapsed: 0.5,
      })
    );
    adapter.root.updateMatrixWorld(true);

    const headPos = worldPosOf(bones.Head!);
    const spinePos = worldPosOf(bones.Spine!);
    const spine2Up = worldDirOf(bones.Spine2!, new THREE.Vector3(0, 1, 0));
    const leftHandPos = worldPosOf(bones.LeftHand!);
    const rightHandPos = worldPosOf(bones.RightHand!);

    // Spine stays comfortably upright/slightly reclined — ZERO 45-deg forward hunch!
    expect(spine2Up.y).toBeGreaterThan(0.95);
    expect(spine2Up.z).toBeLessThan(0.18);
    expect(headPos.z - spinePos.z).toBeLessThan(0.12);

    // Both hands rest naturally down & forward over mid-thighs (never hovering up by chin or dangling behind!)
    expect(leftHandPos.y).toBeLessThan(headPos.y - 0.50);
    expect(rightHandPos.y).toBeLessThan(headPos.y - 0.50);
    expect(leftHandPos.z).toBeGreaterThan(0.14);
    expect(rightHandPos.z).toBeGreaterThan(0.14);
    expect(Math.abs(leftHandPos.y - rightHandPos.y)).toBeLessThan(0.06);
  });

  it('7. Press-Ups & Full Burpees: real GLB maintains grounded prone plank hands/toes and launches airborne on burpee jump apex', () => {
    const { adapter, bones } = createRealKandyGlbAdapterWithSlumpedSit();

    // High Plank (press_ups t=0.0 -> down=0) vs Bottom Push-Up (t=1.0 -> down=1)
    adapter.update(
      makeBaseParams({
        state: 'standing_use',
        kandyAction: 'press_ups',
        kandyActionElapsed: 0.0,
      })
    );
    adapter.root.updateMatrixWorld(true);
    const topHips = worldPosOf(bones.Hips!);
    const topHead = worldPosOf(bones.Head!);
    const topHandL = worldPosOf(bones.LeftHand!);
    const topFootL = worldPosOf(bones.LeftFoot!);

    adapter.update(
      makeBaseParams({
        state: 'standing_use',
        kandyAction: 'press_ups',
        kandyActionElapsed: 1.0,
      })
    );
    adapter.root.updateMatrixWorld(true);
    const botHips = worldPosOf(bones.Hips!);
    const botHead = worldPosOf(bones.Head!);
    const botHandL = worldPosOf(bones.LeftHand!);

    // Prone orientation: head is forward (+Z) of hips and feet are behind (-Z) hips!
    expect(topHead.z).toBeGreaterThan(topHips.z + 0.35);
    expect(topFootL.z).toBeLessThan(topHips.z - 0.35);
    // Chest/hips visibly descend from high plank to bottom push-up while hands stay grounded near floor!
    expect(topHips.y - botHips.y).toBeGreaterThan(0.14);
    expect(topHead.y - botHead.y).toBeGreaterThan(0.18);
    expect(topHandL.y).toBeLessThan(0.24);
    expect(botHandL.y).toBeLessThan(0.24);

    // Full Burpee Jump Apex (u = 0.76 -> t = 2.584s): Kandy leaps cleanly airborne with both hands high overhead!
    adapter.update(
      makeBaseParams({
        state: 'standing_use',
        kandyAction: 'burpees',
        kandyActionElapsed: 2.58,
      })
    );
    adapter.root.updateMatrixWorld(true);
    const jumpHips = worldPosOf(bones.Hips!);
    const jumpHead = worldPosOf(bones.Head!);
    const jumpHandL = worldPosOf(bones.LeftHand!);
    expect(jumpHips.y).toBeGreaterThan(1.12);
    expect(jumpHandL.y).toBeGreaterThan(jumpHead.y + 0.25);
  });
});
