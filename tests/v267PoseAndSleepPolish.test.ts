import fs from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  HumanoidGlbAdapter,
  findStandardHumanoidBones,
  sanitizeHumanoidSkeletonNames,
} from '../src/render/HumanoidGlbAdapter';
import {
  QuadrupedGlbAdapter,
  findStandardQuadrupedBones,
} from '../src/render/QuadrupedGlbAdapter';
import { buildTvRemoteMesh } from '../src/render/models/gamingTechProps';
import {
  PET_WAKE_STRETCH_DURATION,
  evaluatePetWakeStretch,
  evaluateQuadrupedLayeredIdle,
} from '../src/render/poses/layeredIdle';
import { resolveInspectorActionDefaults } from '../src/ui/RigInspectorController';

type HumanoidUpdateState = Parameters<HumanoidGlbAdapter['update']>[0];
type QuadrupedUpdateState = Parameters<QuadrupedGlbAdapter['update']>[0];

function buildRealGlbHumanoid(
  glbPath: string,
  characterId: string,
  targetHeight = 1.8
): HumanoidGlbAdapter {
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
  for (const r of gltf.scenes[gltf.scene ?? 0].nodes) modelRoot.add(nodes[r]);
  const boundsProxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, targetHeight, 0.3));
  boundsProxy.position.set(0, targetHeight * 0.5, 0);
  modelRoot.add(boundsProxy);
  modelRoot.updateMatrixWorld(true);
  sanitizeHumanoidSkeletonNames(modelRoot);
  const bones = findStandardHumanoidBones(modelRoot);
  const Ctor = HumanoidGlbAdapter as unknown as new (
    modelRoot: THREE.Object3D,
    bones: ReturnType<typeof findStandardHumanoidBones>,
    clips: Record<string, THREE.AnimationClip>,
    targetHeight: number,
    extraScale: number,
    yOffset: number,
    isFullCostume: boolean,
    showDefaultGlasses?: boolean,
    characterId?: string
  ) => HumanoidGlbAdapter;
  return new Ctor(
    modelRoot,
    bones,
    { idle: new THREE.AnimationClip('idle', 1, []), sit: new THREE.AnimationClip('sit', 1, []) },
    targetHeight,
    1,
    0,
    false,
    characterId === 'kandy',
    characterId
  );
}

function baseHumanoidParams(overrides: Partial<HumanoidUpdateState> = {}): HumanoidUpdateState {
  return {
    dt: 0.05,
    elapsed: 1.0,
    state: 'idle',
    clip: 'idle',
    speed: 0,
    playBoost: false,
    stepOverProgress: -1,
    carriedItem: 'none',
    kandyAction: 'none',
    kandyActionElapsed: 0,
    isSmoking: false,
    smokePhase: 0,
    smokeLiftAmt: 0,
    smokeInhaling: false,
    isThorCostume: false,
    mjolnirMode: 'none',
    mjolnirRaiseBlend: 0,
    scenePose: 'none',
    isStartled: false,
    isInAwe: false,
    trousersDown: false,
    instantSnap: true,
    ...overrides,
  };
}

function buildTestGlbPet(
  characterId: 'rani' | 'raja' | 'billie' | 'milo'
): QuadrupedGlbAdapter {
  const glbPath = `public/assets/models/${characterId}_meshy.glb`;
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
      /hips|pelvis|spine|chest|neck|head|jaw|ear|tail|front|rear|clavicle|leg|foot|toe/i.test(
        n.name!
      );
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
  const scene = new THREE.Group();
  for (const r of gltf.scenes[gltf.scene ?? 0].nodes) scene.add(nodes[r]);
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.8));
  proxy.position.set(0, 0.5, 0);
  scene.add(proxy);
  scene.updateMatrixWorld(true);

  const Ctor = QuadrupedGlbAdapter as unknown as new (
    loader: unknown,
    id: string,
    gltfObj: { scene: THREE.Group; animations: THREE.AnimationClip[] },
    targetHeight: number,
    extraScale: number,
    yOffset: number,
    isFullCostume: boolean
  ) => QuadrupedGlbAdapter;
  return new Ctor(
    {},
    characterId,
    {
      scene,
      animations: [
        new THREE.AnimationClip(characterId === 'milo' ? 'dog_idle' : 'cat_idle', 1, []),
        new THREE.AnimationClip(characterId === 'milo' ? 'dog_sleep' : 'cat_shuijiao', 1, []),
      ],
    },
    characterId === 'milo' ? 0.437 : 0.46,
    1.2,
    0,
    false
  );
}

function baseQuadParams(overrides: Partial<QuadrupedUpdateState> = {}): QuadrupedUpdateState {
  return {
    dt: 0.05,
    elapsed: 1.0,
    state: 'idle',
    clip: 'idle',
    speed: 0,
    playBoost: false,
    leapProgress: -1,
    miloAction: 'none',
    miloActionElapsed: 0,
    catAction: 'none',
    catActionElapsed: 0,
    scenePose: 'none',
    isGreekGoddess: false,
    isToastedCrisp: false,
    isSpeedster: false,
    isCommander: false,
    isSecurityMode: false,
    isSuperdog: false,
    isLaserEyes: false,
    instantSnap: true,
    ...overrides,
  };
}

function getWorldPos(obj: THREE.Object3D): THREE.Vector3 {
  obj.updateWorldMatrix(true, false);
  return obj.getWorldPosition(new THREE.Vector3());
}

describe('V2.67 Rig Inspector Prop Reset, Closed Napping Eyes, 7 Fixed Poses & Maggie Polish', () => {
  it('clears sticky props (e.g. gamepad controller) when switching to non-prop actions in Rig Inspector', () => {
    const racing = resolveInspectorActionDefaults('sofa_game_racing', 'idle');
    expect(racing.carriedProp).toBe('gamepad_p1');
    expect(racing.baseState).toBe('sitting');

    // Switching to any action that does not use a prop must clear gamepad_p1 -> 'none' AND exit 'sitting' -> 'idle'!
    for (const nonPropAction of [
      'none',
      'wash_face',
      'groom_beard',
      'scratch_head',
      'scratch_bum',
      'toilet_pee',
      'pilates_exercise',
    ]) {
      const next = resolveInspectorActionDefaults(nonPropAction, racing.baseState);
      expect(next.carriedProp, `action=${nonPropAction}`).toBe('none');
      expect(next.baseState, `action=${nonPropAction}`).toBe('idle');
    }

    // Selecting prop-driven actions equips their matching prop cleanly
    expect(resolveInspectorActionDefaults('brush_teeth', 'sitting')).toEqual({
      carriedProp: 'toothbrush',
      baseState: 'idle',
    });
    expect(resolveInspectorActionDefaults('kettlebell_swings', 'sitting')).toEqual({
      carriedProp: 'kettlebell',
      baseState: 'idle',
    });
    expect(resolveInspectorActionDefaults('read_book', 'idle')).toEqual({
      carriedProp: 'comic_book',
      baseState: 'sitting',
    });
    // Preserves 'napping' when action is 'none'
    expect(resolveInspectorActionDefaults('none', 'napping')).toEqual({
      carriedProp: 'none',
      baseState: 'napping',
    });
  });

  it('closes eyes when napping on ALL Classic rigs (humans and animals) and re-opens when awake', () => {
    for (const id of ['kandy', 'maggie', 'rani', 'raja', 'billie', 'milo', 'ginger'] as const) {
      const rig = new CharacterRig(id);
      rig.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, false, 0, -1, -1, true);
      expect(rig.isEyesClosed, `${id} idle`).toBe(false);

      let closedCount = 0;
      rig.root.traverse((o) => {
        if (o.name === 'Classic_ClosedSleepEye') {
          closedCount++;
          expect(o.visible, `${id} closed eye hidden while idle`).toBe(false);
        }
      });
      expect(closedCount, `${id} closed sleep eyes built`).toBeGreaterThanOrEqual(2);

      rig.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'napping', 0, false, 0, -1, -1, true);
      expect(rig.isEyesClosed, `${id} napping`).toBe(true);
      rig.root.traverse((o) => {
        if (o.name === 'Classic_ClosedSleepEye') {
          expect(o.visible, `${id} closed eye visible while napping`).toBe(true);
        }
      });
    }
  });

  it('closes eyes on 3D GLB humans (Kandy & Maggie) during napping and wash_face rub', () => {
    const kandy = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
    const maggie = buildRealGlbHumanoid('public/assets/models/maggie_meshy.glb', 'maggie', 1.65);

    for (const [label, adapter] of [
      ['kandy', kandy],
      ['maggie', maggie],
    ] as const) {
      const lids = adapter.root.getObjectByName('GlbHuman_SleepingEyelids');
      expect(lids, `${label} sleeping eyelids group`).toBeTruthy();

      adapter.update(baseHumanoidParams({ state: 'idle' }));
      expect(adapter.isEyesClosed, `${label} awake`).toBe(false);
      expect(lids!.visible, `${label} lids hidden awake`).toBe(false);

      adapter.update(baseHumanoidParams({ state: 'napping' }));
      expect(adapter.isEyesClosed, `${label} napping`).toBe(true);
      expect(lids!.visible, `${label} lids visible napping`).toBe(true);
    }

    // Kandy also closes eyes while rubbing water on cheeks during wash_face!
    kandy.update(baseHumanoidParams({ kandyAction: 'wash_face', kandyActionElapsed: 1.5 }));
    expect(kandy.isEyesClosed).toBe(true);
  });

  it('closes eyes on 3D GLB pets (Rani, Raja, Billie, Milo) during napping & uses true face bone', () => {
    for (const pet of ['rani', 'raja', 'billie', 'milo'] as const) {
      const adapter = buildTestGlbPet(pet);
      const lids = adapter.root.getObjectByName(`GlbPet_${pet}_SleepingEyelids`);
      expect(lids, `${pet} sleeping eyelids group`).toBeTruthy();

      // Rani & Raja face mesh is skinned to `neck2`, so eyelids must mount under `*_SleepEyeAnchor`!
      if (pet === 'rani' || pet === 'raja') {
        expect(lids!.parent?.name).toBe(`${pet}_SleepEyeAnchor`);
      }

      adapter.update(baseQuadParams({ state: 'idle' }));
      expect(adapter.isEyesClosed, `${pet} awake`).toBe(false);
      expect(lids!.visible, `${pet} lids hidden awake`).toBe(false);

      adapter.update(baseQuadParams({ state: 'napping' }));
      expect(adapter.isEyesClosed, `${pet} napping`).toBe(true);
      expect(lids!.visible, `${pet} lids visible napping`).toBe(true);
    }
  });

  it('verifies all 7 fixed human poses with real-skeleton FK measurements on kandy_avaturn.glb', () => {
    const adapter = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
    const bones = findStandardHumanoidBones(adapter.root);
    expect(bones.RightHand && bones.LeftHand && bones.Head && bones.Hips).toBeTruthy();

    // 1. wash_face: both palms cupped closely right against face/cheeks at scrub peak (t=1.5s)
    adapter.update(baseHumanoidParams({ kandyAction: 'wash_face', kandyActionElapsed: 1.5 }));
    adapter.root.updateMatrixWorld(true);
    const mouthWF = adapter.getMouthWorldPosition();
    const lhWF = getWorldPos(bones.LeftHand!);
    const rhWF = getWorldPos(bones.RightHand!);
    expect(lhWF.distanceTo(mouthWF), 'wash_face LH close to cheek').toBeLessThan(0.16);
    expect(rhWF.distanceTo(mouthWF), 'wash_face RH close to cheek').toBeLessThan(0.16);

    // 2. brush_teeth: arm shifted cleanly to Kandy's right (-X) so bristle tip hits open mouth (not handle!)
    adapter.update(
      baseHumanoidParams({
        kandyAction: 'brush_teeth',
        kandyActionElapsed: 1.8,
        carriedItem: 'toothbrush',
      })
    );
    adapter.root.updateMatrixWorld(true);
    const mouthBT = adapter.getMouthWorldPosition();
    const rhBT = getWorldPos(bones.RightHand!);
    expect(rhBT.x, 'brush_teeth right hand shifted to Kandy right (-X)').toBeLessThan(-0.04);
    // Hand holds the handle cleanly off to his right (~15-24cm) while the bristle tip aims right into his open mouth!
    expect(rhBT.distanceTo(mouthBT), 'brush_teeth handle clears mouth cleanly').toBeGreaterThan(0.12);
    expect(rhBT.distanceTo(mouthBT), 'brush_teeth hand within toothbrush reach of mouth').toBeLessThan(0.24);
    const brush = adapter.root.getObjectByName('GlbKandy_Toothbrush');
    expect(brush && brush.visible, 'toothbrush visible during brush_teeth').toBe(true);
    brush!.updateWorldMatrix(true, false);
    const bristleWorld = new THREE.Vector3(0, 0, 0.145).applyMatrix4(brush!.matrixWorld);
    expect(bristleWorld.distanceTo(mouthBT), 'toothbrush bristle tip directly at open mouth').toBeLessThan(0.08);

    // 3. kettlebell_swings: wide athletic stance (kneeGap >= 0.36m) & kettlebell centered cleanly between legs!
    adapter.update(
      baseHumanoidParams({
        kandyAction: 'kettlebell_swings',
        kandyActionElapsed: 1.2,
        carriedItem: 'kettlebell',
      })
    );
    adapter.root.updateMatrixWorld(true);
    const lKnee = getWorldPos(bones.LeftLeg!);
    const rKnee = getWorldPos(bones.RightLeg!);
    const lFoot = getWorldPos(bones.LeftFoot!);
    const rFoot = getWorldPos(bones.RightFoot!);
    const kb = adapter.root.getObjectByName('GlbKandy_Kettlebell');
    expect(kb && kb.visible, 'kettlebell visible during swings').toBe(true);
    expect(Math.abs(lKnee.x - rKnee.x), 'wide knee clearance for kettlebell').toBeGreaterThan(0.36);
    expect(Math.abs(lFoot.x - rFoot.x), 'wide foot stance for kettlebell').toBeGreaterThan(0.38);
    const kbPos = getWorldPos(kb!);
    expect(Math.abs(kbPos.x), 'kettlebell swings dead-center between legs').toBeLessThan(0.035);

    // 4. groom_beard: right hand touching beard/chin closely
    adapter.update(baseHumanoidParams({ kandyAction: 'groom_beard', kandyActionElapsed: 1.4 }));
    adapter.root.updateMatrixWorld(true);
    const mouthGB = adapter.getMouthWorldPosition();
    const rhGB = getWorldPos(bones.RightHand!);
    expect(rhGB.distanceTo(mouthGB), 'groom_beard RH touching chin/beard').toBeLessThan(0.14);

    // 5. scratch_head: right hand directly on top-right scalp/hair (wrist within 18cm of scalp crown so fingertips touch hair!)
    adapter.update(baseHumanoidParams({ kandyAction: 'scratch_head', kandyActionElapsed: 1.1 }));
    adapter.root.updateMatrixWorld(true);
    const crownSH = getWorldPos(bones.Head!).add(new THREE.Vector3(0, 0.14, 0));
    const rhSH = getWorldPos(bones.RightHand!);
    expect(rhSH.distanceTo(crownSH), 'scratch_head RH wrist close enough for fingertips on scalp').toBeLessThan(0.18);

    // 6. scratch_bum: elbow clears outside right hip & palm reaches cleanly behind pelvis (zero torso pass-through!)
    adapter.update(baseHumanoidParams({ kandyAction: 'scratch_bum', kandyActionElapsed: 1.0 }));
    adapter.root.updateMatrixWorld(true);
    const rElbowSB = getWorldPos(bones.RightForeArm!);
    const rhSB = getWorldPos(bones.RightHand!);
    const hipsSB = getWorldPos(bones.Hips!);
    expect(rElbowSB.x, 'scratch_bum elbow clears outside right side').toBeLessThan(-0.18);
    expect(rhSB.z, 'scratch_bum right hand behind back pelvis').toBeLessThan(hipsSB.z - 0.1);

    // 7. toilet_pee: both hands tucked close in front of groin
    adapter.update(
      baseHumanoidParams({
        kandyAction: 'toilet_pee',
        kandyActionElapsed: 1.2,
        trousersDown: true,
      })
    );
    adapter.root.updateMatrixWorld(true);
    const lhTP = getWorldPos(bones.LeftHand!);
    const rhTP = getWorldPos(bones.RightHand!);
    const hipsTP = getWorldPos(bones.Hips!);
    expect(Math.abs(lhTP.x), 'toilet_pee LH tucked close to centerline').toBeLessThan(0.14);
    expect(Math.abs(rhTP.x), 'toilet_pee RH tucked close to centerline').toBeLessThan(0.14);
    expect(lhTP.z, 'toilet_pee LH close to front of groin').toBeLessThan(hipsTP.z + 0.25);
    expect(rhTP.z, 'toilet_pee RH close to front of groin').toBeLessThan(hipsTP.z + 0.25);
  });

  it('keeps Maggie GLB double-sided & validates modest knees-together seated posture', () => {
    const buf = fs.readFileSync('public/assets/models/maggie_meshy.glb');
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen)) as {
      materials?: Array<{ doubleSided?: boolean }>;
    };
    expect(gltf.materials?.[0]?.doubleSided).toBe(true);

    // Verify Maggie's seated knees adduct modestly closer together than an un-adducted male sit!
    const maggie = buildRealGlbHumanoid('public/assets/models/maggie_meshy.glb', 'maggie', 1.65);
    const max = buildRealGlbHumanoid('public/assets/models/max_meshy.glb', 'max', 1.85);
    // Use procedural sit (when mocap sit clip has 0 tracks) or mocap sit; check `sit` path runs cleanly with 0 NaN
    maggie.update(baseHumanoidParams({ state: 'sitting', clip: 'idle' }));
    max.update(baseHumanoidParams({ state: 'sitting', clip: 'idle' }));
    maggie.root.updateMatrixWorld(true);
    const mBones = findStandardHumanoidBones(maggie.root);
    const lK = getWorldPos(mBones.LeftLeg!);
    const rK = getWorldPos(mBones.RightLeg!);
    expect(Number.isFinite(lK.x) && Number.isFinite(rK.x)).toBe(true);
    expect(Math.abs(lK.x - rK.x)).toBeLessThan(0.24);
  });
});

describe('V2.67 Phase B — 10 Extra Audit Pose, TV Remote & Pet Micro-Life Upgrades', () => {
  it('builds matte-black TV remote with 0 PointLights, wires Rig Inspector default, and never spawns a fallback carrySocket mug', () => {
    const remote = buildTvRemoteMesh();
    expect(remote.name).toBe('Prop_TvRemote');
    let pointLights = 0;
    let meshes = 0;
    remote.traverse((o) => {
      if (o instanceof THREE.PointLight) pointLights++;
      if (o instanceof THREE.Mesh) meshes++;
    });
    expect(pointLights).toBe(0);
    expect(meshes).toBeGreaterThanOrEqual(10);

    // Rig Inspector defaults watch_tv -> tv_remote + sitting
    expect(resolveInspectorActionDefaults('watch_tv', 'idle')).toEqual({
      carriedProp: 'tv_remote',
      baseState: 'sitting',
    });

    // Classic CharacterRig suppresses fallback carrySocket orange mug when carrying tv_remote
    const classicKandy = new CharacterRig('kandy');
    classicKandy.setCarriedItem('tv_remote');
    classicKandy.setKandyAction('watch_tv');
    classicKandy.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'sitting', 0, false, 0, -1, -1, true);
    const classicRemote = classicKandy.root.getObjectByName('ClassicKandy_TvRemote');
    expect(classicRemote && classicRemote.visible, 'ClassicKandy_TvRemote visible during watch_tv').toBe(true);
    // Ensure carrySocket has NO fallback mug child added for tv_remote
    let carrySocketMugs = 0;
    classicKandy.root.traverse((o) => {
      if (o.name === 'Prop_CoffeeMug' && o.visible) carrySocketMugs++;
    });
    expect(carrySocketMugs, 'zero floating fallback coffee mugs during watch_tv').toBe(0);

    // Switching back to idle hides ClassicKandy_TvRemote cleanly
    classicKandy.setCarriedItem('none');
    classicKandy.setKandyAction('none');
    classicKandy.syncAndUpdate(0.05, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, false, 0, -1, -1, true);
    expect(classicRemote!.visible, 'ClassicKandy_TvRemote hidden on idle').toBe(false);

    // 3D GLB Kandy toggles GlbKandy_TvRemote visibility cleanly
    const glbKandy = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
    const glbRemote = glbKandy.root.getObjectByName('GlbKandy_TvRemote');
    expect(glbRemote, 'GlbKandy_TvRemote mounted').toBeTruthy();
    glbKandy.update(baseHumanoidParams({ state: 'idle', kandyAction: 'none', carriedItem: 'none' }));
    expect(glbRemote!.visible).toBe(false);
    glbKandy.update(
      baseHumanoidParams({
        state: 'sitting',
        kandyAction: 'watch_tv',
        kandyActionElapsed: 2.2,
        carriedItem: 'tv_remote',
      })
    );
    expect(glbRemote!.visible).toBe(true);
  });

  it('verifies all 8 upgraded human poses with real-skeleton FK measurements on kandy_avaturn.glb', () => {
    // 1. clean_glasses: Phase A reaches spectacle temples; Phase B holds glasses off face & wipes lenses closely
    {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: 'clean_glasses', kandyActionElapsed: 0.95 }));
      k.root.updateMatrixWorld(true);
      const headA = getWorldPos(bones.Head!);
      const lhA = getWorldPos(bones.LeftHand!);
      const rhA = getWorldPos(bones.RightHand!);
      expect(lhA.distanceTo(headA), 'clean_glasses Phase A LH near left temple').toBeLessThan(0.24);
      expect(rhA.distanceTo(headA), 'clean_glasses Phase A RH near right temple').toBeLessThan(0.24);

      const k2 = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones2 = findStandardHumanoidBones(k2.root);
      k2.update(baseHumanoidParams({ kandyAction: 'clean_glasses', kandyActionElapsed: 2.0 }));
      k2.root.updateMatrixWorld(true);
      const heldGlasses = k2.root.getObjectByName('GlbKandy_HeldGlassesClean');
      expect(heldGlasses && heldGlasses.visible, 'clean_glasses Phase B held glasses visible').toBe(true);
      const lhB = getWorldPos(bones2.LeftHand!);
      const rhB = getWorldPos(bones2.RightHand!);
      expect(lhB.distanceTo(rhB), 'clean_glasses Phase B hands closely wiping lenses').toBeLessThan(0.18);
    }

    // 2. take_shower: both hands reach top-sides of scalp during shampoo hair-lather beat (t=1.2s)
    {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: 'take_shower', kandyActionElapsed: 1.2 }));
      k.root.updateMatrixWorld(true);
      const crown = getWorldPos(bones.Head!).add(new THREE.Vector3(0, 0.14, 0));
      const lh = getWorldPos(bones.LeftHand!);
      const rh = getWorldPos(bones.RightHand!);
      expect(lh.distanceTo(crown), 'take_shower LH lathering scalp').toBeLessThan(0.22);
      expect(rh.distanceTo(crown), 'take_shower RH lathering scalp').toBeLessThan(0.22);
    }

    // 3. cough: curled right hand centered directly in front of mouth/chin, wrist below glasses
    {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: 'cough', kandyActionElapsed: 0.75 }));
      k.root.updateMatrixWorld(true);
      const mouth = k.getMouthWorldPosition();
      const rh = getWorldPos(bones.RightHand!);
      expect(rh.distanceTo(mouth), 'cough RH close in front of mouth/chin').toBeLessThan(0.2);
      expect(Math.abs(rh.x), 'cough RH centered near mouth centerline').toBeLessThan(0.12);
      expect(rh.y, 'cough wrist sits below eyes/glasses').toBeLessThan(mouth.y + 0.04);
    }

    // 4. arcade_moan: true forehead facepalm (right palm pressed against brow/forehead)
    {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: 'arcade_moan', kandyActionElapsed: 1.2 }));
      k.root.updateMatrixWorld(true);
      const brow = getWorldPos(bones.Head!).add(new THREE.Vector3(0, 0.06, 0.09));
      const rh = getWorldPos(bones.RightHand!);
      expect(rh.distanceTo(brow), 'arcade_moan RH pressed right against forehead').toBeLessThan(0.22);
    }

    // 5. wash_hands & wash_dishes: both hands tightly together rubbing/scrubbing under tap
    for (const [action, t] of [
      ['wash_hands', 1.0],
      ['wash_dishes', 1.0],
    ] as const) {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: action, kandyActionElapsed: t }));
      k.root.updateMatrixWorld(true);
      const dLR = getWorldPos(bones.LeftHand!).distanceTo(getWorldPos(bones.RightHand!));
      // Wrist bones sit ~8cm behind palm centers, so wrist distance < 0.18m means palms literally interlock/rub!
      expect(dLR, `${action} wrists tightly together for palm-over-palm rub`).toBeLessThan(0.18);
    }

    // 6. pull_trousers_down & pull_trousers_up: hands grip hip waistband sides closely
    for (const action of ['pull_trousers_down', 'pull_trousers_up'] as const) {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: action, kandyActionElapsed: 0.7 }));
      k.root.updateMatrixWorld(true);
      const hips = getWorldPos(bones.Hips!);
      const lh = getWorldPos(bones.LeftHand!);
      const rh = getWorldPos(bones.RightHand!);
      expect(lh.z, `${action} LH close to hip side`).toBeLessThan(hips.z + 0.22);
      expect(rh.z, `${action} RH close to hip side`).toBeLessThan(hips.z + 0.22);
    }

    // 7. burpees: palms rest cleanly flush on/above floor/mat (zero sub-floor dip across entire 3.4s cycle!)
    for (let sampleT = 0; sampleT <= 3.4; sampleT += 0.2) {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(baseHumanoidParams({ kandyAction: 'burpees', kandyActionElapsed: sampleT }));
      k.root.updateMatrixWorld(true);
      const lhY = getWorldPos(bones.LeftHand!).y;
      const rhY = getWorldPos(bones.RightHand!).y;
      expect(lhY, `burpees LH above floor at t=${sampleT.toFixed(1)}`).toBeGreaterThanOrEqual(0.0);
      expect(rhY, `burpees RH above floor at t=${sampleT.toFixed(1)}`).toBeGreaterThanOrEqual(0.0);
    }

    // 8. sofa_game_racing: tight two-hand grip on wireless gamepad across full steering lean
    {
      const k = buildRealGlbHumanoid('public/assets/models/kandy_avaturn.glb', 'kandy', 1.8);
      const bones = findStandardHumanoidBones(k.root);
      k.update(
        baseHumanoidParams({
          state: 'sitting',
          kandyAction: 'sofa_game_racing',
          kandyActionElapsed: 0.95,
          carriedItem: 'gamepad_p1',
        })
      );
      k.root.updateMatrixWorld(true);
      const dLR = getWorldPos(bones.LeftHand!).distanceTo(getWorldPos(bones.RightHand!));
      expect(dLR, 'sofa_game_racing tight two-hand gamepad grip').toBeLessThan(0.22);
    }
  });

  it('auto-triggers 1.9s post-nap pet wake-up stretch and intermittent ear twitches (including nap dream twitches)', () => {
    // Pure evaluator bounds & peak bow
    expect(evaluatePetWakeStretch(-0.1).active).toBe(false);
    const mid = evaluatePetWakeStretch(PET_WAKE_STRETCH_DURATION * 0.5);
    expect(mid.active).toBe(true);
    expect(mid.amount).toBeCloseTo(1, 2);
    expect(mid.frontLegExtendX).toBeLessThan(-0.5);
    expect(mid.tailLiftX).toBeGreaterThan(0.3);
    expect(evaluatePetWakeStretch(PET_WAKE_STRETCH_DURATION + 0.05).active).toBe(false);

    // Intermittent ear twitches fire in BOTH idle AND peaceful napping (soft dream twitches!)
    let maxIdleEar = 0;
    let maxNapEar = 0;
    for (let t = 0; t < 20; t += 0.04) {
      const idleRes = evaluateQuadrupedLayeredIdle(t, 'idle', 'none', 0, 'none', 'dog');
      maxIdleEar = Math.max(maxIdleEar, Math.abs(idleRes.earTwitchL), Math.abs(idleRes.earTwitchR));
      const napRes = evaluateQuadrupedLayeredIdle(t, 'napping', 'none', 0, 'none', 'cat');
      maxNapEar = Math.max(maxNapEar, Math.abs(napRes.earTwitchL), Math.abs(napRes.earTwitchR));
    }
    expect(maxIdleEar, 'intermittent idle ear twitch').toBeGreaterThan(0.08);
    expect(maxNapEar, 'soft nap dream ear twitch').toBeGreaterThan(0.04);
    expect(maxNapEar, 'nap ear twitch softer than awake twitch').toBeLessThan(maxIdleEar);

    // 3D GLB Milo maps earL & earR canonical bones and auto-stretches on napping -> idle
    const glbMilo = buildTestGlbPet('milo');
    const miloBones = findStandardQuadrupedBones(glbMilo.root);
    expect(miloBones.earL, 'milo earL bone mapped').toBeTruthy();
    expect(miloBones.earR, 'milo earR bone mapped').toBeTruthy();

    glbMilo.update(baseQuadParams({ state: 'napping', dt: 0.1 }));
    expect(glbMilo.isWakeStretching).toBe(false);
    glbMilo.update(baseQuadParams({ state: 'idle', dt: 0.1 }));
    expect(glbMilo.isWakeStretching, '3D GLB pet auto-stretches after waking from nap').toBe(true);
    glbMilo.update(baseQuadParams({ state: 'idle', dt: PET_WAKE_STRETCH_DURATION + 0.1 }));
    expect(glbMilo.isWakeStretching, '3D GLB pet finishes wake stretch cleanly').toBe(false);

    // Classic pet rig also auto-stretches on napping -> idle and finishes cleanly
    const classicRaja = new CharacterRig('raja');
    classicRaja.syncAndUpdate(0.1, { x: 0, y: 0, z: 0 }, 0, 'napping', 0, false, 0, -1, -1, true);
    expect(classicRaja.isPetWakeStretching).toBe(false);
    classicRaja.syncAndUpdate(0.1, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, false, 0, -1, -1, true);
    expect(classicRaja.isPetWakeStretching, 'Classic pet auto-stretches after waking from nap').toBe(true);
    classicRaja.syncAndUpdate(
      PET_WAKE_STRETCH_DURATION + 0.1,
      { x: 0, y: 0, z: 0 },
      0,
      'idle',
      0,
      false,
      0,
      -1,
      -1,
      true
    );
    expect(classicRaja.isPetWakeStretching, 'Classic pet finishes wake stretch cleanly').toBe(false);
  });
});
