import * as THREE from 'three';
import { getCastDescriptor, type RigDescriptor } from '../../config/castRegistry';
import type { CharacterRigId, RigClipName } from '../CharacterRig';
import { buildCoffeeMugMesh, buildKettleMesh } from '../models/householdProps';
import { buildMjolnirHandheldMesh } from '../models/marvelCollectorFurniture';
import { buildSimsPrivacyBlurGroup, createManUtdBackPrintTexture } from '../CharacterOutfitSystem';
import { getSparkleTexture, stdMat } from './classicMaterials';

export { getSparkleTexture, stdMat };

export function quatTrack(
  nodeName: string,
  times: number[],
  eulers: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

export function posTrack(
  nodeName: string,
  times: number[],
  positions: Array<[number, number, number]>
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values);
}


export interface ClassicRigRefs {
  haloGroup: THREE.Group | null;
  haloNormalRing: THREE.Mesh | null;
  haloMat: THREE.MeshStandardMaterial | null;
  haloAuraMesh: THREE.Mesh | null;
  haloAuraMat: THREE.MeshBasicMaterial | null;
  haloGlintSprite: THREE.Sprite | null;
  policeHaloGroup: THREE.Group | null;
  policeBlueMat: THREE.MeshStandardMaterial | null;
  policeRedMat: THREE.MeshStandardMaterial | null;
  policeBlueAuraMat: THREE.MeshBasicMaterial | null;
  policeRedAuraMat: THREE.MeshBasicMaterial | null;
  haloBaseY: number;

  tiaraGoldMat: THREE.MeshStandardMaterial | null;
  tiaraGemMat: THREE.MeshStandardMaterial | null;
  tiaraSparkles: Array<{ sprite: THREE.Sprite; anchor: THREE.Vector3 }>;

  kandyHead: THREE.Group | null;
  kandyClassicGlassesGroup: THREE.Group | null;
  kandyArmLUpper: THREE.Group | null;
  kandyArmLFore: THREE.Group | null;
  kandyArmRUpper: THREE.Group | null;
  kandyArmRFore: THREE.Group | null;
  kandyRightHand: THREE.Group | null;
  kandyMouthSocket: THREE.Object3D | null;
  kandyCasualParts: THREE.Object3D[];
  kandyJeansParts: THREE.Object3D[];
  kandyBareLegParts: THREE.Object3D[];
  kandyTopMat: THREE.MeshStandardMaterial | null;
  kandyTopAccentMat: THREE.MeshStandardMaterial | null;
  kandyBottomMat: THREE.MeshStandardMaterial | null;
  kandyShoeMat: THREE.MeshStandardMaterial | null;
  kandyClassicChestMesh: THREE.Object3D | null;
  kandyClassicBareChestMesh: THREE.Object3D | null;
  kandyClassicUpperSleeveMeshes: THREE.Object3D[];
  kandyClassicBareUpperArmMeshes: THREE.Object3D[];
  kandyClassicLowerSleeveMeshes: THREE.Object3D[];
  kandyClassicBareForearmMeshes: THREE.Object3D[];
  kandyClassicPelvisMesh: THREE.Object3D | null;
  kandyClassicThighClothMeshes: THREE.Object3D[];
  kandyClassicLowerLegClothMeshes: THREE.Object3D[];
  kandyClassicBareGymShinMeshes: THREE.Object3D[];
  kandyClassicShoeMeshes: THREE.Object3D[];
  kandyClassicSlipperMeshes: THREE.Object3D[];
  kandyClassicSlipperMats: THREE.MeshStandardMaterial[];
  kandyClassicBareFootMeshes: THREE.Object3D[];
  kandyClassicManUtdCrest: THREE.Group | null;
  kandyClassicGymVestTrim: THREE.Group | null;
  kandyClassicSmile: THREE.Mesh | null;
  kandyClassicEffortMouth: THREE.Mesh | null;
  kandyClassicBrowL: THREE.Mesh | null;
  kandyClassicBrowR: THREE.Mesh | null;
  kandyClassicPrivacyBlur: THREE.Group | null;
  kandyToiletPaperMesh: THREE.Group | null;
  kandyHeldKettle: THREE.Group | null;
  kandyHeldMug: THREE.Group | null;
  kandyHeldSprayBottle: THREE.Group | null;
  kandyHeldLaserPointer: THREE.Group | null;
  kandyLaserTipSocket: THREE.Object3D | null;
  kandyMugSteamPuffs: THREE.Mesh[];
  thorCostumeParts: THREE.Object3D[];
  thorCapePivot: THREE.Group | null;
  kandyMjolnirGroup: THREE.Group | null;
  mjolnirAuraMat: THREE.MeshBasicMaterial | null;
  mjolnirHeadSocket: THREE.Object3D | null;

  goddessCostumeParts: THREE.Object3D[];
  goddessShawlPivot: THREE.Group | null;
  goddessHaloRing: THREE.Mesh | null;
  raniTiaraGroup: THREE.Group | null;
  toastedCrispParts: THREE.Object3D[];
  crispSmokePuffs: THREE.Mesh[];
  speedsterCostumeParts: THREE.Object3D[];
  commanderCostumeParts: THREE.Object3D[];
  billieCapePivot: THREE.Group | null;
  billieVisorMat: THREE.MeshBasicMaterial | null;
  superdogCostumeParts: THREE.Object3D[];
  miloCapePivot: THREE.Group | null;
  miloEyeSocketL: THREE.Object3D | null;
  miloEyeSocketR: THREE.Object3D | null;
  miloLaserEyeGlow: THREE.Group | null;
  classicOpenEyes: THREE.Object3D[];
  classicClosedEyes: THREE.Object3D[];
}

export interface BuiltClassicCharacter {
  mesh: THREE.Group;
  clips: Record<RigClipName, THREE.AnimationClip>;
  refs: ClassicRigRefs;
}

/**
 * Procedural Classic Three.js character & costume geometry + keyframe clip builder for all
 * 6 BiddyBooSims characters (Kandy, Queen Rani, Raja, Billie, Milo & Ginger Intruder).
 * Extracted from CharacterRig so Classic fallback geometry stays cleanly modularized.
 */
class ClassicCharacterBuilder {
  private readonly characterId: CharacterRigId;

  private haloGroup: THREE.Group | null = null;
  private haloNormalRing: THREE.Mesh | null = null;
  private haloMat: THREE.MeshStandardMaterial | null = null;
  private haloAuraMesh: THREE.Mesh | null = null;
  private haloAuraMat: THREE.MeshBasicMaterial | null = null;
  private haloGlintSprite: THREE.Sprite | null = null;
  private policeHaloGroup: THREE.Group | null = null;
  private policeBlueMat: THREE.MeshStandardMaterial | null = null;
  private policeRedMat: THREE.MeshStandardMaterial | null = null;
  private policeBlueAuraMat: THREE.MeshBasicMaterial | null = null;
  private policeRedAuraMat: THREE.MeshBasicMaterial | null = null;
  private haloBaseY = 0;

  private tiaraGoldMat: THREE.MeshStandardMaterial | null = null;
  private tiaraGemMat: THREE.MeshStandardMaterial | null = null;
  private tiaraSparkles: Array<{ sprite: THREE.Sprite; anchor: THREE.Vector3 }> = [];

  private kandyHead: THREE.Group | null = null;
  private kandyClassicGlassesGroup: THREE.Group | null = null;
  private kandyArmLUpper: THREE.Group | null = null;
  private kandyArmLFore: THREE.Group | null = null;
  private kandyArmRUpper: THREE.Group | null = null;
  private kandyArmRFore: THREE.Group | null = null;
  private kandyRightHand: THREE.Group | null = null;
  private kandyMouthSocket: THREE.Object3D | null = null;
  private kandyCasualParts: THREE.Object3D[] = [];
  private kandyJeansParts: THREE.Object3D[] = [];
  private kandyBareLegParts: THREE.Object3D[] = [];
  private kandyTopMat: THREE.MeshStandardMaterial | null = null;
  private kandyTopAccentMat: THREE.MeshStandardMaterial | null = null;
  private kandyBottomMat: THREE.MeshStandardMaterial | null = null;
  private kandyShoeMat: THREE.MeshStandardMaterial | null = null;
  private kandyClassicChestMesh: THREE.Object3D | null = null;
  private kandyClassicBareChestMesh: THREE.Object3D | null = null;
  private kandyClassicUpperSleeveMeshes: THREE.Object3D[] = [];
  private kandyClassicBareUpperArmMeshes: THREE.Object3D[] = [];
  private kandyClassicLowerSleeveMeshes: THREE.Object3D[] = [];
  private kandyClassicBareForearmMeshes: THREE.Object3D[] = [];
  private kandyClassicPelvisMesh: THREE.Object3D | null = null;
  private kandyClassicThighClothMeshes: THREE.Object3D[] = [];
  private kandyClassicLowerLegClothMeshes: THREE.Object3D[] = [];
  private kandyClassicBareGymShinMeshes: THREE.Object3D[] = [];
  private kandyClassicShoeMeshes: THREE.Object3D[] = [];
  private kandyClassicSlipperMeshes: THREE.Object3D[] = [];
  private kandyClassicSlipperMats: THREE.MeshStandardMaterial[] = [];
  private kandyClassicBareFootMeshes: THREE.Object3D[] = [];
  private kandyClassicManUtdCrest: THREE.Group | null = null;
  private kandyClassicGymVestTrim: THREE.Group | null = null;
  private kandyClassicSmile: THREE.Mesh | null = null;
  private kandyClassicEffortMouth: THREE.Mesh | null = null;
  private kandyClassicBrowL: THREE.Mesh | null = null;
  private kandyClassicBrowR: THREE.Mesh | null = null;
  private kandyClassicPrivacyBlur: THREE.Group | null = null;
  private kandyToiletPaperMesh: THREE.Group | null = null;
  private kandyHeldKettle: THREE.Group | null = null;
  private kandyHeldMug: THREE.Group | null = null;
  private kandyHeldSprayBottle: THREE.Group | null = null;
  private kandyHeldLaserPointer: THREE.Group | null = null;
  private kandyLaserTipSocket: THREE.Object3D | null = null;
  private kandyMugSteamPuffs: THREE.Mesh[] = [];
  private thorCostumeParts: THREE.Object3D[] = [];
  private thorCapePivot: THREE.Group | null = null;
  private kandyMjolnirGroup: THREE.Group | null = null;
  private mjolnirAuraMat: THREE.MeshBasicMaterial | null = null;
  private mjolnirHeadSocket: THREE.Object3D | null = null;

  private goddessCostumeParts: THREE.Object3D[] = [];
  private goddessShawlPivot: THREE.Group | null = null;
  private goddessHaloRing: THREE.Mesh | null = null;
  private raniTiaraGroup: THREE.Group | null = null;
  private toastedCrispParts: THREE.Object3D[] = [];
  private crispSmokePuffs: THREE.Mesh[] = [];
  private speedsterCostumeParts: THREE.Object3D[] = [];
  private commanderCostumeParts: THREE.Object3D[] = [];
  private billieCapePivot: THREE.Group | null = null;
  private billieVisorMat: THREE.MeshBasicMaterial | null = null;
  private superdogCostumeParts: THREE.Object3D[] = [];
  private miloCapePivot: THREE.Group | null = null;
  private miloEyeSocketL: THREE.Object3D | null = null;
  private miloEyeSocketR: THREE.Object3D | null = null;
  private miloLaserEyeGlow: THREE.Group | null = null;
  private classicOpenEyes: THREE.Object3D[] = [];
  private classicClosedEyes: THREE.Object3D[] = [];

  private registerClassicSleepEye(
    head: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    radius: number,
    openParts: THREE.Object3D[],
    lashHex = 0x1a1412
  ): void {
    for (const o of openParts) this.classicOpenEyes.push(o);
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.92, Math.max(0.0028, radius * 0.18), 6, 12, Math.PI * 0.8),
      stdMat(lashHex, 0.55)
    );
    arc.name = 'Classic_ClosedSleepEye';
    arc.rotation.z = Math.PI + Math.PI * 0.1;
    arc.scale.set(1.05, 0.58, 0.7);
    arc.position.set(x, y - radius * 0.1, z + radius * 0.45);
    arc.visible = false;
    head.add(arc);
    this.classicClosedEyes.push(arc);
  }

  constructor(characterId: CharacterRigId) {
    this.characterId = characterId;
  }

  build(): BuiltClassicCharacter {
    let built: { mesh: THREE.Group; clips: Record<RigClipName, THREE.AnimationClip> };
    switch (this.characterId) {
      case 'kandy':
        built = this.buildKandyProcedural();
        break;
      case 'rani':
        built = this.buildRaniProcedural();
        break;
      case 'raja':
        built = this.buildRajaProcedural();
        break;
      case 'billie':
        built = this.buildBillieProcedural();
        break;
      case 'milo':
        built = this.buildMiloProcedural();
        break;
      case 'ginger':
        built = this.buildGingerIntruderProcedural();
        break;
      default:
        built = this.buildParametricHumanoidProcedural(getCastDescriptor(this.characterId));
        break;
    }

    return {
      mesh: built.mesh,
      clips: built.clips,
      refs: {
        haloGroup: this.haloGroup,
        haloNormalRing: this.haloNormalRing,
        haloMat: this.haloMat,
        haloAuraMesh: this.haloAuraMesh,
        haloAuraMat: this.haloAuraMat,
        haloGlintSprite: this.haloGlintSprite,
        policeHaloGroup: this.policeHaloGroup,
        policeBlueMat: this.policeBlueMat,
        policeRedMat: this.policeRedMat,
        policeBlueAuraMat: this.policeBlueAuraMat,
        policeRedAuraMat: this.policeRedAuraMat,
        haloBaseY: this.haloBaseY,
        tiaraGoldMat: this.tiaraGoldMat,
        tiaraGemMat: this.tiaraGemMat,
        tiaraSparkles: this.tiaraSparkles,
        kandyHead: this.kandyHead,
        kandyClassicGlassesGroup: this.kandyClassicGlassesGroup,
        kandyArmLUpper: this.kandyArmLUpper,
        kandyArmLFore: this.kandyArmLFore,
        kandyArmRUpper: this.kandyArmRUpper,
        kandyArmRFore: this.kandyArmRFore,
        kandyRightHand: this.kandyRightHand,
        kandyMouthSocket: this.kandyMouthSocket,
        kandyCasualParts: this.kandyCasualParts,
        kandyJeansParts: this.kandyJeansParts,
        kandyBareLegParts: this.kandyBareLegParts,
        kandyTopMat: this.kandyTopMat,
        kandyTopAccentMat: this.kandyTopAccentMat,
        kandyBottomMat: this.kandyBottomMat,
        kandyShoeMat: this.kandyShoeMat,
        kandyClassicChestMesh: this.kandyClassicChestMesh,
        kandyClassicBareChestMesh: this.kandyClassicBareChestMesh,
        kandyClassicUpperSleeveMeshes: this.kandyClassicUpperSleeveMeshes,
        kandyClassicBareUpperArmMeshes: this.kandyClassicBareUpperArmMeshes,
        kandyClassicLowerSleeveMeshes: this.kandyClassicLowerSleeveMeshes,
        kandyClassicBareForearmMeshes: this.kandyClassicBareForearmMeshes,
        kandyClassicPelvisMesh: this.kandyClassicPelvisMesh,
        kandyClassicThighClothMeshes: this.kandyClassicThighClothMeshes,
        kandyClassicLowerLegClothMeshes: this.kandyClassicLowerLegClothMeshes,
        kandyClassicBareGymShinMeshes: this.kandyClassicBareGymShinMeshes,
        kandyClassicShoeMeshes: this.kandyClassicShoeMeshes,
        kandyClassicSlipperMeshes: this.kandyClassicSlipperMeshes,
        kandyClassicSlipperMats: this.kandyClassicSlipperMats,
        kandyClassicBareFootMeshes: this.kandyClassicBareFootMeshes,
        kandyClassicManUtdCrest: this.kandyClassicManUtdCrest,
        kandyClassicGymVestTrim: this.kandyClassicGymVestTrim,
        kandyClassicSmile: this.kandyClassicSmile,
        kandyClassicEffortMouth: this.kandyClassicEffortMouth,
        kandyClassicBrowL: this.kandyClassicBrowL,
        kandyClassicBrowR: this.kandyClassicBrowR,
        kandyClassicPrivacyBlur: this.kandyClassicPrivacyBlur,
        kandyToiletPaperMesh: this.kandyToiletPaperMesh,
        kandyHeldKettle: this.kandyHeldKettle,
        kandyHeldMug: this.kandyHeldMug,
        kandyHeldSprayBottle: this.kandyHeldSprayBottle,
        kandyHeldLaserPointer: this.kandyHeldLaserPointer,
        kandyLaserTipSocket: this.kandyLaserTipSocket,
        kandyMugSteamPuffs: this.kandyMugSteamPuffs,
        thorCostumeParts: this.thorCostumeParts,
        thorCapePivot: this.thorCapePivot,
        kandyMjolnirGroup: this.kandyMjolnirGroup,
        mjolnirAuraMat: this.mjolnirAuraMat,
        mjolnirHeadSocket: this.mjolnirHeadSocket,
        goddessCostumeParts: this.goddessCostumeParts,
        goddessShawlPivot: this.goddessShawlPivot,
        goddessHaloRing: this.goddessHaloRing,
        raniTiaraGroup: this.raniTiaraGroup,
        toastedCrispParts: this.toastedCrispParts,
        crispSmokePuffs: this.crispSmokePuffs,
        speedsterCostumeParts: this.speedsterCostumeParts,
        commanderCostumeParts: this.commanderCostumeParts,
        billieCapePivot: this.billieCapePivot,
        billieVisorMat: this.billieVisorMat,
        superdogCostumeParts: this.superdogCostumeParts,
        miloCapePivot: this.miloCapePivot,
        miloEyeSocketL: this.miloEyeSocketL,
        miloEyeSocketR: this.miloEyeSocketR,
        miloLaserEyeGlow: this.miloLaserEyeGlow,
        classicOpenEyes: this.classicOpenEyes,
        classicClosedEyes: this.classicClosedEyes,
      },
    };
  }

  private buildKandyProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    // Exact PROJECT_BIBLE.md palette for Kandy:
    const skinMat = stdMat(0xe09b6c, 0.7);
    const hairDarkMat = stdMat(0x353232, 0.85);
    const hairSilverMat = stdMat(0x9aa0a6, 0.8);
    const glassesMat = stdMat(0x1d1816, 0.28, 0.25);
    const hoodieMat = stdMat(0xd5ba94, 0.88);
    const hoodiePocketMat = stdMat(0xc7aa82, 0.9);
    const jeansMat = stdMat(0x4f7da6, 0.82);
    const shoeMat = stdMat(0x363b47, 0.65);
    const soleMat = stdMat(0xf1f5f9, 0.7);
    this.kandyTopMat = hoodieMat;
    this.kandyTopAccentMat = hoodiePocketMat;
    this.kandyBottomMat = jeansMat;
    this.kandyShoeMat = shoeMat;

    const fig = new THREE.Group();
    fig.name = 'kandy_root';

    const hips = new THREE.Group();
    hips.name = 'k_hips';
    hips.position.set(0, 0.88, 0);
    fig.add(hips);

    // Animated Sims Pixel Privacy Blur mounted on Classic Hips (for Shower / Wardrobe Inspector!)
    const privacyBlur = buildSimsPrivacyBlurGroup();
    privacyBlur.position.set(0, 0.14, 0);
    hips.add(privacyBlur);
    this.kandyClassicPrivacyBlur = privacyBlur;

    // Pelvis / Jeans waistband
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.24), jeansMat);
    pelvis.castShadow = true;
    hips.add(pelvis);
    this.kandyClassicPelvisMesh = pelvis;

    // Torso (warm beige pullover hoodie!)
    const torso = new THREE.Group();
    torso.name = 'k_torso';
    torso.position.set(0, 0.08, 0);
    hips.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.27), hoodieMat);
    chest.position.set(0, 0.27, 0);
    chest.castShadow = true;
    torso.add(chest);
    this.kandyClassicChestMesh = chest;

    const bareChest = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.51, 0.245), skinMat);
    bareChest.name = 'ClassicKandy_BareChest';
    bareChest.position.set(0, 0.27, 0);
    bareChest.castShadow = true;
    bareChest.visible = false;
    torso.add(bareChest);
    this.kandyClassicBareChestMesh = bareChest;

    // Iconic Man Utd Matchday Shirt collar, left-chest crest badge & Captain Marvel ROBSON #7 back print!
    const muCrest = new THREE.Group();
    muCrest.name = 'ClassicKandy_ManUtdCrest';
    muCrest.visible = false;
    const muWhite = stdMat(0xf8fafc, 0.5);
    const muGold = stdMat(0xfacc15, 0.35);
    const muCollar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.285), muWhite);
    muCollar.position.set(0, 0.525, 0.002);
    const muBadge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.015), muGold);
    muBadge.position.set(0.11, 0.39, 0.14);
    const muSponsor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.014), muWhite);
    muSponsor.position.set(0, 0.3, 0.14);
    const robsonTex = createManUtdBackPrintTexture();
    const robsonBackMat = new THREE.MeshStandardMaterial({
      map: robsonTex,
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.06,
      roughness: 0.55,
    });
    const robsonBackPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.34), robsonBackMat);
    robsonBackPlane.name = 'ClassicKandy_ManUtdRobson7BackPrint';
    robsonBackPlane.rotation.y = Math.PI;
    robsonBackPlane.position.set(0, 0.29, -0.142);
    muCrest.add(muCollar, muBadge, muSponsor, robsonBackPlane);
    torso.add(muCrest);
    this.kandyClassicManUtdCrest = muCrest;

    // Yellow Gym Vest jet-black seams (collar, armhole trims, side seams & waist hem!)
    const gymVestTrim = new THREE.Group();
    gymVestTrim.name = 'ClassicKandy_GymVestTrim';
    gymVestTrim.visible = false;
    const vestSeamMat = stdMat(0x111827, 0.72);
    const vestCollar = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.032, 0.286), vestSeamMat);
    vestCollar.position.set(0, 0.524, 0);
    const vestHem = new THREE.Mesh(new THREE.BoxGeometry(0.452, 0.028, 0.282), vestSeamMat);
    vestHem.position.set(0, 0.022, 0);
    for (const side of [-1, 1]) {
      const armTrim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.24, 0.284), vestSeamMat);
      armTrim.position.set(side * 0.222, 0.40, 0);
      const sideSeam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.49, 0.036), vestSeamMat);
      sideSeam.position.set(side * 0.222, 0.26, 0);
      gymVestTrim.add(armTrim, sideSeam);
    }
    gymVestTrim.add(vestCollar, vestHem);
    torso.add(gymVestTrim);
    this.kandyClassicGymVestTrim = gymVestTrim;

    // Hoodie front kangaroo pocket & folded hood collar behind neck
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.04), hoodiePocketMat);
    pocket.position.set(0, 0.14, 0.14);
    torso.add(pocket);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.14), hoodiePocketMat);
    hood.position.set(0, 0.5, -0.14);
    hood.rotation.x = 0.25;
    torso.add(hood);

    // Drawstrings
    const stringMat = stdMat(0xf5efe6, 0.8);
    const strL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), stringMat);
    strL.position.set(-0.05, 0.41, 0.145);
    const strR = strL.clone();
    strR.position.x = 0.05;
    torso.add(strL, strR);
    this.kandyCasualParts.push(pocket, hood, strL, strR);

    // ---- THOR ASGARDIAN ARMOR & BILLOWING CRIMSON CAPE (hidden until Thor transformation!) ----
    const thorArmorMat = stdMat(0x1f2937, 0.34, 0.62);
    const thorSilverMat = stdMat(0xdbe4ee, 0.22, 0.84);
    const thorDiscMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.48,
      roughness: 0.2,
      metalness: 0.85,
    });
    const thorCapeMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const thorGoldMat = stdMat(0xeab308, 0.25, 0.8);

    const thorTorsoGroup = new THREE.Group();
    thorTorsoGroup.name = 'Kandy_ThorTorsoArmor';
    thorTorsoGroup.visible = false;
    const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.475, 0.545, 0.305), thorArmorMat);
    breastplate.position.set(0, 0.275, 0);
    breastplate.castShadow = true;
    thorTorsoGroup.add(breastplate);

    // 6 Iconic Silver-Blue Asgardian Breastplate Discs (2 cols x 3 rows)
    for (const dx of [-0.115, 0.115]) {
      for (const dy of [0.16, 0.295, 0.43]) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.022, 16), thorDiscMat);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(dx, dy, 0.155);
        thorTorsoGroup.add(disc);
      }
    }
    // Forged Asgardian Waist Belt + Silver Buckle
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.485, 0.075, 0.315), thorSilverMat);
    belt.position.set(0, 0.035, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.03), thorGoldMat);
    buckle.position.set(0, 0.035, 0.16);
    thorTorsoGroup.add(belt, buckle);

    // Sculpted Silver Shoulder Pauldrons & Golden Cape Clasps
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), thorSilverMat);
      pauldron.scale.set(1.05, 0.75, 1.15);
      pauldron.position.set(sx * 0.27, 0.51, 0);
      pauldron.castShadow = true;
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 12), thorGoldMat);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(sx * 0.16, 0.51, 0.148);
      thorTorsoGroup.add(pauldron, clasp);
    }

    // Flowing Crimson Red Superhero Cape (pivots dynamically on walk & thunder storm!)
    const capePivot = new THREE.Group();
    capePivot.name = 'Kandy_ThorCapePivot';
    capePivot.position.set(0, 0.52, -0.145);
    const capeMain = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.18, 0.032), thorCapeMat);
    capeMain.position.set(0, -0.59, -0.025);
    capeMain.castShadow = true;
    const capeTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.16, 0.03), thorCapeMat);
    capeTrimL.position.set(-0.27, -0.58, -0.005);
    capeTrimL.rotation.y = 0.28;
    const capeTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.16, 0.03), thorCapeMat);
    capeTrimR.position.set(0.27, -0.58, -0.005);
    capeTrimR.rotation.y = -0.28;
    capePivot.add(capeMain, capeTrimL, capeTrimR);
    capePivot.rotation.x = 0.12;
    thorTorsoGroup.add(capePivot);
    torso.add(thorTorsoGroup);
    this.thorCapePivot = capePivot;
    this.thorCostumeParts.push(thorTorsoGroup);

    // Head
    const head = new THREE.Group();
    head.name = 'k_head';
    head.position.set(0, 0.56, 0);
    torso.add(head);
    this.kandyHead = head;

    const mouthSocket = new THREE.Object3D();
    mouthSocket.name = 'k_mouthSocket';
    mouthSocket.position.set(0, 0.135, 0.15);
    head.add(mouthSocket);
    this.kandyMouthSocket = mouthSocket;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
    neck.position.set(0, 0.03, 0);
    head.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.29, 0.26), skinMat);
    skull.position.set(0, 0.2, 0);
    skull.castShadow = true;
    head.add(skull);

    // Close-cropped salt-and-pepper hair
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.085, 0.275), hairDarkMat);
    hairTop.position.set(0, 0.335, -0.005);
    head.add(hairTop);

    const silverStreak1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.12), hairSilverMat);
    silverStreak1.position.set(-0.1, 0.335, 0.04);
    const silverStreak2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.1), hairSilverMat);
    silverStreak2.position.set(0.105, 0.335, -0.02);
    head.add(silverStreak1, silverStreak2);

    // Neatly trimmed dark beard with silver-grey flecks
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.13), hairDarkMat);
    beard.position.set(0, 0.1, 0.082);
    head.add(beard);
    const beardSilver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.04), hairSilverMat);
    beardSilver.position.set(0, 0.085, 0.135);
    head.add(beardSilver);

    // Friendly warm curved smile nestled symmetrically inside Kandy's trimmed beard!
    const smileGeom = new THREE.TorusGeometry(0.036, 0.0072, 8, 16, Math.PI * 0.72);
    smileGeom.rotateZ(Math.PI + Math.PI * 0.14);
    const smileArc = new THREE.Mesh(smileGeom, stdMat(0xf4dcd0, 0.55));
    smileArc.name = 'Kandy_ClassicSmile';
    smileArc.position.set(0, 0.148, 0.146);
    smileArc.scale.set(1.18, 0.66, 0.85);
    head.add(smileArc);
    this.kandyClassicSmile = smileArc;

    // Expressive exertion / heavy-breathing mouth & animated brows for workouts!
    const effortMouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 10, 8),
      stdMat(0x2a1414, 0.85)
    );
    effortMouth.name = 'Kandy_ClassicEffortMouth';
    effortMouth.position.set(0, 0.144, 0.145);
    effortMouth.scale.set(1.25, 0.72, 0.35);
    effortMouth.visible = false;
    head.add(effortMouth);
    this.kandyClassicEffortMouth = effortMouth;

    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.016), hairDarkMat);
    browL.name = 'Kandy_ClassicBrowL';
    browL.position.set(0.064, 0.272, 0.136);
    head.add(browL);
    this.kandyClassicBrowL = browL;

    const browR = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.016), hairDarkMat);
    browR.name = 'Kandy_ClassicBrowR';
    browR.position.set(-0.064, 0.272, 0.136);
    head.add(browR);
    this.kandyClassicBrowR = browR;

    // Bold black rectangular glasses + eyes
    const eyeMat = stdMat(0x1f2937, 0.2);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
    });
    const glassesGroup = new THREE.Group();
    glassesGroup.name = 'Kandy_ClassicGlasses';
    head.add(glassesGroup);
    this.kandyClassicGlassesGroup = glassesGroup;
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.068, 0.03), glassesMat);
      frame.position.set(side * 0.065, 0.225, 0.138);
      glassesGroup.add(frame);

      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.044, 0.034), lensMat);
      lens.position.set(side * 0.065, 0.225, 0.139);
      glassesGroup.add(lens);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat);
      eye.position.set(side * 0.062, 0.225, 0.131);
      head.add(eye);
      this.registerClassicSleepEye(head, side * 0.062, 0.225, 0.131, 0.019, [eye]);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, 0.028), glassesMat);
    bridge.position.set(0, 0.23, 0.14);
    glassesGroup.add(bridge);

    // ---- WINGED SILVER ASGARDIAN THOR HELMET + ELECTRIC-BLUE LIGHTNING EYES ----
    const thorHeadGroup = new THREE.Group();
    thorHeadGroup.name = 'Kandy_ThorHelmet';
    thorHeadGroup.visible = false;
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.178, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      thorSilverMat
    );
    helmDome.position.set(0, 0.29, -0.005);
    helmDome.scale.set(1.0, 0.92, 1.02);
    helmDome.castShadow = true;
    const helmBand = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.052, 0.295), thorSilverMat);
    helmBand.position.set(0, 0.292, -0.005);
    const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.065, 0.28), thorSilverMat);
    helmCrest.position.set(0, 0.43, -0.01);
    thorHeadGroup.add(helmDome, helmBand, helmCrest);

    const thorEyeMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    for (const side of [-1, 1]) {
      // Sculpted silver temple wings flaring back & upward!
      const wingMain = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.125, 0.16), thorSilverMat);
      wingMain.position.set(side * 0.185, 0.365, -0.035);
      wingMain.rotation.z = -side * 0.34;
      wingMain.rotation.x = 0.26;
      wingMain.castShadow = true;
      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.08, 0.11), thorSilverMat);
      wingTip.position.set(side * 0.225, 0.435, -0.075);
      wingTip.rotation.z = -side * 0.48;
      wingTip.rotation.x = 0.32;
      // Glowing electric-blue eyes shining right behind Kandy's glasses!
      const glowEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), thorEyeMat);
      glowEye.position.set(side * 0.064, 0.225, 0.146);
      thorHeadGroup.add(wingMain, wingTip, glowEye);
    }
    head.add(thorHeadGroup);
    this.thorCostumeParts.push(thorHeadGroup);

    // Articulated Arms (Upper + Forearm + Hand)
    const buildArm = (side: -1 | 1, namePrefix: string) => {
      const upper = new THREE.Group();
      upper.name = `${namePrefix}_upper`;
      upper.position.set(side * 0.28, 0.46, 0);
      torso.add(upper);

      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.27, 0.13), hoodieMat);
      sleeve.position.set(0, -0.12, 0);
      sleeve.castShadow = true;
      upper.add(sleeve);
      this.kandyClassicUpperSleeveMeshes.push(sleeve);

      const bareUpper = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.265, 0.115), skinMat);
      bareUpper.position.set(0, -0.12, 0);
      bareUpper.castShadow = true;
      bareUpper.visible = false;
      upper.add(bareUpper);
      this.kandyClassicBareUpperArmMeshes.push(bareUpper);

      const thorUpperSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.265, 0.142), thorArmorMat);
      thorUpperSleeve.position.set(0, -0.12, 0);
      thorUpperSleeve.visible = false;
      upper.add(thorUpperSleeve);
      this.thorCostumeParts.push(thorUpperSleeve);

      const fore = new THREE.Group();
      fore.name = `${namePrefix}_fore`;
      fore.position.set(0, -0.25, 0);
      upper.add(fore);

      const lowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.22, 0.115), hoodieMat);
      lowerSleeve.position.set(0, -0.1, 0);
      lowerSleeve.castShadow = true;
      fore.add(lowerSleeve);
      this.kandyClassicLowerSleeveMeshes.push(lowerSleeve);

      const bareFore = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.22, 0.098), skinMat);
      bareFore.position.set(0, -0.1, 0);
      bareFore.castShadow = true;
      bareFore.visible = false;
      fore.add(bareFore);
      this.kandyClassicBareForearmMeshes.push(bareFore);

      // Forged silver Asgardian vambrace/gauntlet
      const vambrace = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.21, 0.13), thorSilverMat);
      vambrace.position.set(0, -0.105, 0);
      vambrace.visible = false;
      fore.add(vambrace);
      this.thorCostumeParts.push(vambrace);

      const handGroup = new THREE.Group();
      handGroup.name = `${namePrefix}_hand`;
      handGroup.position.set(0, -0.23, 0);
      fore.add(handGroup);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
      handGroup.add(hand);

      if (side === -1) {
        this.kandyArmLUpper = upper;
        this.kandyArmLFore = fore;

        // Crisp white 3D folded toilet paper square held in South-side hand during toilet wipe!
        const tpGroup = new THREE.Group();
        tpGroup.name = 'Kandy_ToiletPaper';
        const tpMat = stdMat(0xfbfbfa, 0.9, 0.01);
        const sheet1 = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.095, 0.009), tpMat);
        sheet1.position.set(0, -0.02, 0.042);
        sheet1.rotation.x = 0.25;
        const sheet2 = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.082, 0.008), tpMat);
        sheet2.position.set(0.01, -0.032, 0.05);
        sheet2.rotation.set(0.32, 0.14, -0.1);
        tpGroup.add(sheet1, sheet2);
        tpGroup.visible = false;
        handGroup.add(tpGroup);
        this.kandyToiletPaperMesh = tpGroup;
      } else {
        this.kandyArmRUpper = upper;
        this.kandyArmRFore = fore;
        this.kandyRightHand = handGroup;

        // Handheld Electric Kettle attached cleanly to Kandy's right hand during Coffee Routine!
        const heldKettle = buildKettleMesh();
        heldKettle.name = 'Kandy_HeldKettle';
        heldKettle.scale.setScalar(0.92);
        heldKettle.position.set(-0.02, -0.09, 0.1);
        heldKettle.visible = false;
        handGroup.add(heldKettle);
        this.kandyHeldKettle = heldKettle;

        // Handheld Steaming Coffee Mug attached directly to Kandy's right hand for sipping!
        const heldMug = buildCoffeeMugMesh(0xd97706);
        heldMug.name = 'Kandy_HeldCoffeeMug';
        heldMug.position.set(-0.02, -0.045, 0.07);
        heldMug.rotation.y = Math.PI / 2;
        for (let s = 0; s < 2; s++) {
          const wisp = new THREE.Mesh(
            new THREE.SphereGeometry(0.022, 8, 8),
            new THREE.MeshBasicMaterial({
              color: 0xf8fafc,
              transparent: true,
              opacity: 0.28,
              depthWrite: false,
            })
          );
          wisp.position.set(0, 0.12 + s * 0.05, 0);
          heldMug.add(wisp);
          this.kandyMugSteamPuffs.push(wisp);
        }
        heldMug.visible = false;
        handGroup.add(heldMug);
        this.kandyHeldMug = heldMug;

        // Handheld Water Spray Bottle for Kandy gently squirting cheeky Milo!
        const sprayBottle = new THREE.Group();
        sprayBottle.name = 'Kandy_SprayBottle';
        const bottleMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          roughness: 0.25,
          metalness: 0.08,
          transparent: true,
          opacity: 0.8,
        });
        const nozzleMat = stdMat(0xf8fafc, 0.45, 0.05);
        const triggerMat = stdMat(0xef4444, 0.4, 0.05);
        const bottleBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.042, 0.145, 12),
          bottleMat
        );
        bottleBody.position.set(0, -0.02, 0.05);
        const bottleNeck = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.024, 0.038, 10),
          nozzleMat
        );
        bottleNeck.position.set(0, 0.068, 0.05);
        const sprayerHead = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.078), nozzleMat);
        sprayerHead.position.set(0, 0.095, 0.068);
        const nozzleTip = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.011, 0.02, 8),
          triggerMat
        );
        nozzleTip.rotation.x = Math.PI / 2;
        nozzleTip.position.set(0, 0.095, 0.114);
        const triggerLever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.016), triggerMat);
        triggerLever.position.set(0, 0.066, 0.085);
        triggerLever.rotation.x = 0.28;
        sprayBottle.add(bottleBody, bottleNeck, sprayerHead, nozzleTip, triggerLever);
        sprayBottle.visible = false;
        handGroup.add(sprayBottle);
        this.kandyHeldSprayBottle = sprayBottle;

        // Sleek silver handheld Red Laser Pointer pen for playing with Raja!
        const laserPen = new THREE.Group();
        laserPen.name = 'Kandy_LaserPointer';
        const penBarrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.011, 0.011, 0.145, 10),
          stdMat(0xcbd5e1, 0.25, 0.72)
        );
        penBarrel.rotation.x = Math.PI / 2;
        penBarrel.position.set(0, -0.005, 0.07);
        const penBtn = new THREE.Mesh(
          new THREE.BoxGeometry(0.014, 0.01, 0.024),
          stdMat(0x1e293b, 0.5, 0.1)
        );
        penBtn.position.set(0, 0.008, 0.068);
        const penTip = new THREE.Mesh(
          new THREE.SphereGeometry(0.013, 8, 8),
          new THREE.MeshStandardMaterial({
            color: 0xff2244,
            emissive: 0xff1122,
            emissiveIntensity: 2.6,
            roughness: 0.15,
          })
        );
        penTip.position.set(0, -0.005, 0.148);
        const tipSocket = new THREE.Object3D();
        tipSocket.position.set(0, -0.005, 0.155);
        laserPen.add(penBarrel, penBtn, penTip, tipSocket);
        laserPen.visible = false;
        handGroup.add(laserPen);
        this.kandyHeldLaserPointer = laserPen;
        this.kandyLaserTipSocket = tipSocket;

        // Handheld Thor's Hammer (Mjölnir) attached to Kandy's right hand!
        const mjolnir = buildMjolnirHandheldMesh();
        mjolnir.visible = false;
        handGroup.add(mjolnir);
        this.kandyMjolnirGroup = mjolnir;
        const auraMesh = mjolnir.getObjectByName('MjolnirElectricAura') as THREE.Mesh | undefined;
        this.mjolnirAuraMat = (auraMesh?.material as THREE.MeshBasicMaterial) ?? null;
        this.mjolnirHeadSocket = mjolnir.getObjectByName('MjolnirHeadSocket') ?? null;
      }
    };
    buildArm(-1, 'k_armL');
    buildArm(1, 'k_armR');

    // Modest skin-matched underwear hem visible ONLY when jeans are pulled down on the loo (matches bare legs exactly!)
    const boxerHem = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.15, 0.255), skinMat);
    boxerHem.name = 'Kandy_ModestBoxerHem';
    boxerHem.position.set(0, -0.05, 0);
    boxerHem.visible = false;
    hips.add(boxerHem);
    this.kandyBareLegParts.push(boxerHem);

    // Articulated Legs (Thigh + Shin + Casual Trainer / Bare-Legs-Trousers-Down / Asgardian Boots)
    const buildLeg = (side: -1 | 1, namePrefix: string) => {
      const thigh = new THREE.Group();
      thigh.name = `${namePrefix}_thigh`;
      thigh.position.set(side * 0.11, -0.06, 0);
      hips.add(thigh);

      const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.17), jeansMat);
      thighMesh.position.set(0, -0.2, 0);
      thighMesh.castShadow = true;
      thigh.add(thighMesh);
      this.kandyJeansParts.push(thighMesh);
      this.kandyClassicThighClothMeshes.push(thighMesh);

      // Bare skin-toned thigh (shown ONLY while trousers are pulled down on toilet!)
      const bareThigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.39, 0.145), skinMat);
      bareThigh.name = `${namePrefix}_bareThigh`;
      bareThigh.position.set(0, -0.2, 0);
      bareThigh.castShadow = true;
      bareThigh.visible = false;
      thigh.add(bareThigh);
      this.kandyBareLegParts.push(bareThigh);

      const thorThigh = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.405, 0.182), thorArmorMat);
      thorThigh.position.set(0, -0.2, 0);
      thorThigh.visible = false;
      thigh.add(thorThigh);
      this.thorCostumeParts.push(thorThigh);

      const shin = new THREE.Group();
      shin.name = `${namePrefix}_shin`;
      shin.position.set(0, -0.4, 0);
      thigh.add(shin);

      const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.36, 0.155), jeansMat);
      shinMesh.position.set(0, -0.17, 0);
      shinMesh.castShadow = true;
      shin.add(shinMesh);
      this.kandyJeansParts.push(shinMesh);
      this.kandyClassicLowerLegClothMeshes.push(shinMesh);

      const bareGymShin = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.35, 0.13), skinMat);
      bareGymShin.name = `${namePrefix}_bareGymShin`;
      bareGymShin.position.set(0, -0.17, 0);
      bareGymShin.castShadow = true;
      bareGymShin.visible = false;
      shin.add(bareGymShin);
      this.kandyClassicBareGymShinMeshes.push(bareGymShin);

      // Bare lower knee/calf + bunched denim trouser cuffs resting around ankles above shoes!
      const bareShin = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.24, 0.132), skinMat);
      bareShin.name = `${namePrefix}_bareShin`;
      bareShin.position.set(0, -0.115, 0);
      bareShin.castShadow = true;
      bareShin.visible = false;
      shin.add(bareShin);
      this.kandyBareLegParts.push(bareShin);

      const bunchedCuff = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.125, 0.188), jeansMat);
      bunchedCuff.name = `${namePrefix}_trousersAtAnkle`;
      bunchedCuff.position.set(0, -0.275, 0.005);
      bunchedCuff.castShadow = true;
      bunchedCuff.visible = false;
      shin.add(bunchedCuff);
      this.kandyBareLegParts.push(bunchedCuff);

      // Asgardian silver-trimmed armoured boot greave
      const thorBoot = new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.38, 0.174), thorArmorMat);
      thorBoot.position.set(0, -0.18, 0);
      thorBoot.visible = false;
      const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.18), thorSilverMat);
      bootTrim.position.set(0, -0.03, 0);
      thorBoot.add(bootTrim);
      shin.add(thorBoot);
      this.thorCostumeParts.push(thorBoot);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.09, 0.26), shoeMat);
      shoe.position.set(0, -0.37, 0.045);
      shoe.castShadow = true;
      shin.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.27), soleMat);
      sole.position.set(0, -0.415, 0.045);
      shin.add(sole);
      this.kandyClassicShoeMeshes.push(shoe, sole);

      // Cosy plush fleece slipper for Classic mode
      const slipMat = stdMat(0x475569, 0.9);
      this.kandyClassicSlipperMats.push(slipMat);
      const slipperGroup = new THREE.Group();
      slipperGroup.name = `${namePrefix}_slipper`;
      slipperGroup.visible = false;
      const slipBody = new THREE.Mesh(new THREE.BoxGeometry(0.162, 0.085, 0.26), slipMat);
      slipBody.position.set(0, -0.375, 0.045);
      const slipCuff = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.036, 0.16), stdMat(0xf5efe6, 0.94));
      slipCuff.position.set(0, -0.328, 0.01);
      slipperGroup.add(slipBody, slipCuff);
      shin.add(slipperGroup);
      this.kandyClassicSlipperMeshes.push(slipperGroup);

      // Clean bare foot for Classic Gym Shorts & Shower!
      const bareFoot = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.068, 0.235), skinMat);
      bareFoot.name = `${namePrefix}_bareFoot`;
      bareFoot.position.set(0, -0.388, 0.04);
      bareFoot.visible = false;
      shin.add(bareFoot);
      this.kandyClassicBareFootMeshes.push(bareFoot);
    };
    buildLeg(-1, 'k_legL');
    buildLeg(1, 'k_legR');

    return {
      mesh: fig,
      clips: this.buildHumanoidClips(),
    };
  }

  /**
   * Parametric stylized humanoid builder for Phase 3 Human Visitors
   * (Max, Suky, Lacy, Gavin, Maggie, Hope) driven directly from `CAST_REGISTRY`.
   * Reuses the shared `k_*` bone hierarchy and `buildHumanoidClips()` so walking,
   * stair climbing, sitting, napping, talking, and Set Scene poses work out of the box.
   */
  private buildParametricHumanoidProcedural(descriptor: RigDescriptor): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const palette = descriptor.classicPalette ?? {
      skinHex: 0xe6bc98,
      hairHex: 0x3f342d,
      topHex: 0x64748b,
      bottomHex: 0x334155,
      shoeHex: 0x1e293b,
      glasses: 'none' as const,
      hairStyle: 'short' as const,
      outfitKind: 'casual' as const,
    };

    const skinMat = stdMat(palette.skinHex, 0.72);
    const hairMat = stdMat(palette.hairHex, 0.84);
    const hairHighlightMat = stdMat(palette.hairHighlightHex ?? palette.hairHex, 0.8);
    const topMat = stdMat(palette.topHex, 0.86);
    const topAccentMat = stdMat(palette.topAccentHex ?? palette.topHex, 0.82);
    const bottomMat = stdMat(palette.bottomHex, 0.84);
    const shoeMat = stdMat(palette.shoeHex, 0.65);
    const soleMat = stdMat(palette.soleHex ?? 0xf1f5f9, 0.72);
    this.kandyTopMat = topMat;
    this.kandyTopAccentMat = topAccentMat;
    this.kandyBottomMat = bottomMat;
    this.kandyShoeMat = shoeMat;

    const outfitKind = palette.outfitKind ?? 'casual';
    const hairStyle = palette.hairStyle ?? 'short';
    const isSkirtOrDress = outfitKind === 'skirt' || outfitKind === 'dress' || outfitKind === 'sari';
    const isShorts = outfitKind === 'shorts';
    const isChild = descriptor.targetHeight < 1.5;

    const fig = new THREE.Group();
    fig.name = `${descriptor.id}_root`;
    // Scale uniformly from Kandy's 1.80m reference bone space so canon height differences
    // (Hope 1.40m < Maggie/Suky/Lacy ~1.65-1.68m < Gavin 1.78m < Kandy 1.80m < Max 1.85m)
    // apply cleanly while keeping keyframed clip tracks identical.
    fig.scale.setScalar(descriptor.targetHeight / 1.8);

    const hips = new THREE.Group();
    hips.name = 'k_hips';
    hips.position.set(0, 0.88, 0);
    fig.add(hips);

    // Animated 3D Sims Privacy Blur attached to every parametric human visitor too!
    const visitorBlur = buildSimsPrivacyBlurGroup();
    visitorBlur.position.set(0, 0.14, 0);
    hips.add(visitorBlur);
    this.kandyClassicPrivacyBlur = visitorBlur;

    // Pelvis / Waistband / Skirt or Dress flare
    const pelvis = new THREE.Mesh(
      new THREE.BoxGeometry(isChild ? 0.34 : 0.37, 0.16, 0.23),
      bottomMat
    );
    pelvis.castShadow = true;
    hips.add(pelvis);

    if (isSkirtOrDress) {
      const skirtHeight = outfitKind === 'sari' ? 0.72 : outfitKind === 'dress' ? 0.46 : 0.36;
      const skirtRadiusTop = 0.19;
      const skirtRadiusBottom = outfitKind === 'sari' ? 0.24 : 0.27;
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(skirtRadiusTop, skirtRadiusBottom, skirtHeight, 12),
        bottomMat
      );
      skirt.position.set(0, -skirtHeight * 0.5 + 0.04, 0);
      skirt.scale.set(1.06, 1, 0.76);
      skirt.castShadow = true;
      hips.add(skirt);

      if (outfitKind === 'sari' || outfitKind === 'dress') {
        const hemTrim = new THREE.Mesh(
          new THREE.CylinderGeometry(
            skirtRadiusBottom * 0.99,
            skirtRadiusBottom * 1.02,
            0.055,
            12
          ),
          topAccentMat
        );
        hemTrim.position.set(0, -skirtHeight + 0.065, 0);
        hemTrim.scale.set(1.06, 1, 0.76);
        hips.add(hemTrim);
      }
    }

    // Torso
    const torso = new THREE.Group();
    torso.name = 'k_torso';
    torso.position.set(0, 0.08, 0);
    hips.add(torso);

    const chestWidth = isChild ? 0.38 : 0.42;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(chestWidth, 0.52, 0.25), topMat);
    chest.position.set(0, 0.27, 0);
    chest.castShadow = true;
    torso.add(chest);

    // Outfit-specific torso accents
    if (palette.topAccentHex !== undefined) {
      if (outfitKind === 'sari') {
        // Diagonal gold-bordered silk sari pallu draped across chest & over left shoulder
        const sariDrape = new THREE.Group();
        sariDrape.name = 'visitor_sari_drape';
        const palluBand = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.56, 0.275),
          topAccentMat
        );
        palluBand.position.set(-0.04, 0.28, 0.005);
        palluBand.rotation.z = -0.44;
        const palluTail = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.44, 0.05),
          topMat
        );
        palluTail.position.set(-0.15, 0.22, -0.15);
        const palluBorder = new THREE.Mesh(
          new THREE.BoxGeometry(0.165, 0.06, 0.055),
          topAccentMat
        );
        palluBorder.position.set(-0.15, 0.02, -0.15);
        sariDrape.add(palluBand, palluTail, palluBorder);
        torso.add(sariDrape);
      } else if (outfitKind === 'skirt') {
        // Delicate white scalloped lace collar for Lacy
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.17, 0.065, 10),
          topAccentMat
        );
        collar.position.set(0, 0.51, 0.01);
        collar.scale.set(1.12, 1, 0.85);
        torso.add(collar);
      } else if (outfitKind === 'shorts') {
        // Football jersey collar + horizontal chest accent band (Max West Ham claret & blue!)
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.265), topAccentMat);
        collar.position.set(0, 0.51, 0);
        const chestBand = new THREE.Mesh(
          new THREE.BoxGeometry(chestWidth + 0.01, 0.075, 0.26),
          topAccentMat
        );
        chestBand.position.set(0, 0.36, 0);
        torso.add(collar, chestBand);
      } else if (outfitKind === 'dress') {
        // Waist sash & floral trim accents
        const sash = new THREE.Mesh(
          new THREE.BoxGeometry(chestWidth + 0.015, 0.06, 0.265),
          topAccentMat
        );
        sash.position.set(0, 0.07, 0);
        torso.add(sash);
      } else {
        // Striped shirt / butterfly chest emblem
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(chestWidth + 0.01, 0.065, 0.26),
          topAccentMat
        );
        stripe.position.set(0, 0.33, 0);
        const stripe2 = stripe.clone();
        stripe2.position.y = 0.19;
        torso.add(stripe, stripe2);
      }
    }

    // Head
    const head = new THREE.Group();
    head.name = 'k_head';
    head.position.set(0, 0.56, 0);
    torso.add(head);
    this.kandyHead = head;

    const mouthSocket = new THREE.Object3D();
    mouthSocket.name = 'k_mouthSocket';
    mouthSocket.position.set(0, 0.135, 0.15);
    head.add(mouthSocket);
    this.kandyMouthSocket = mouthSocket;

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skinMat);
    neck.position.set(0, 0.03, 0);
    head.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.25), skinMat);
    skull.position.set(0, 0.2, 0);
    skull.castShadow = true;
    head.add(skull);

    // Hair styles driven by descriptor.classicPalette.hairStyle
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.27), hairMat);
    hairTop.position.set(0, 0.33, -0.005);
    head.add(hairTop);

    if (palette.hairHighlightHex !== undefined) {
      const highlight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.092, 0.13), hairHighlightMat);
      highlight.position.set(-0.08, 0.332, 0.03);
      head.add(highlight);
    }

    if (hairStyle === 'long' || hairStyle === 'sari_drape') {
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.34, 0.085), hairMat);
      backHair.position.set(0, 0.16, -0.115);
      backHair.castShadow = true;
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.12), hairMat);
      sideL.position.set(-0.145, 0.2, -0.02);
      const sideR = sideL.clone();
      sideR.position.x = 0.145;
      head.add(backHair, sideL, sideR);
    } else if (hairStyle === 'ponytail') {
      const ponytail = new THREE.Group();
      ponytail.name = 'visitor_ponytail';
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.014, 8, 12), topAccentMat);
      tie.position.set(0, 0.26, -0.145);
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.26, 8), hairMat);
      plume.position.set(0, 0.15, -0.2);
      plume.rotation.x = 0.42;
      plume.castShadow = true;
      ponytail.add(tie, plume);
      head.add(ponytail);
    }

    if (palette.beard) {
      const beard = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.095, 0.12), hairMat);
      beard.position.set(0, 0.1, 0.08);
      head.add(beard);
    }

    // Eyes & optional glasses / signature sunglasses (Gavin!)
    const eyeMat = stdMat(0x1f2937, 0.2);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat);
      eye.position.set(side * 0.06, 0.222, 0.128);
      head.add(eye);
      this.registerClassicSleepEye(head, side * 0.06, 0.222, 0.128, 0.019, [eye]);
    }

    if (palette.glasses === 'sunglasses' || palette.glasses === 'rect') {
      const glassesGroup = new THREE.Group();
      glassesGroup.name =
        palette.glasses === 'sunglasses' ? 'visitor_sunglasses' : 'visitor_glasses';
      const frameMat = stdMat(0x111827, 0.22, 0.35);
      const lensMat =
        palette.glasses === 'sunglasses'
          ? new THREE.MeshStandardMaterial({
              color: 0x0f172a,
              roughness: 0.08,
              metalness: 0.45,
              transparent: true,
              opacity: 0.94,
            })
          : new THREE.MeshStandardMaterial({
              color: 0xe0f2fe,
              transparent: true,
              opacity: 0.35,
              roughness: 0.1,
            });
      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.064, 0.028), frameMat);
        frame.position.set(side * 0.064, 0.222, 0.134);
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.046, 0.032), lensMat);
        lens.position.set(side * 0.064, 0.222, 0.136);
        glassesGroup.add(frame, lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.026), frameMat);
      bridge.position.set(0, 0.228, 0.136);
      glassesGroup.add(bridge);
      head.add(glassesGroup);
      if (palette.glasses === 'rect') {
        this.kandyClassicGlassesGroup = glassesGroup;
      }
    }

    // Articulated Arms
    const sleeveMat = outfitKind === 'shorts' ? topAccentMat : topMat;
    const foreArmMat = outfitKind === 'shorts' || outfitKind === 'dress' || outfitKind === 'sari'
      ? skinMat
      : topMat;

    const buildArm = (side: -1 | 1, namePrefix: string) => {
      const upper = new THREE.Group();
      upper.name = `${namePrefix}_upper`;
      upper.position.set(side * (chestWidth * 0.5 + 0.06), 0.46, 0);
      torso.add(upper);

      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.12), sleeveMat);
      sleeve.position.set(0, -0.12, 0);
      sleeve.castShadow = true;
      upper.add(sleeve);

      const fore = new THREE.Group();
      fore.name = `${namePrefix}_fore`;
      fore.position.set(0, -0.25, 0);
      upper.add(fore);

      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.22, 0.105), foreArmMat);
      lowerArm.position.set(0, -0.1, 0);
      lowerArm.castShadow = true;
      fore.add(lowerArm);

      const handGroup = new THREE.Group();
      handGroup.name = `${namePrefix}_hand`;
      handGroup.position.set(0, -0.23, 0);
      fore.add(handGroup);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
      handGroup.add(hand);

      if (side === -1) {
        this.kandyArmLUpper = upper;
        this.kandyArmLFore = fore;
      } else {
        this.kandyArmRUpper = upper;
        this.kandyArmRFore = fore;
        this.kandyRightHand = handGroup;
      }
    };
    buildArm(-1, 'k_armL');
    buildArm(1, 'k_armR');

    // Articulated Legs
    const thighMat = isShorts || outfitKind === 'casual' ? bottomMat : skinMat;
    const shinMat = outfitKind === 'casual' ? bottomMat : skinMat;
    const buildLeg = (side: -1 | 1, namePrefix: string) => {
      const thigh = new THREE.Group();
      thigh.name = `${namePrefix}_thigh`;
      thigh.position.set(side * 0.105, -0.06, 0);
      hips.add(thigh);

      const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.16), thighMat);
      thighMesh.position.set(0, -0.2, 0);
      thighMesh.castShadow = true;
      thigh.add(thighMesh);

      const shin = new THREE.Group();
      shin.name = `${namePrefix}_shin`;
      shin.position.set(0, -0.4, 0);
      thigh.add(shin);

      const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.36, 0.145), shinMat);
      shinMesh.position.set(0, -0.17, 0);
      shinMesh.castShadow = true;
      shin.add(shinMesh);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.25), shoeMat);
      shoe.position.set(0, -0.37, 0.042);
      shoe.castShadow = true;
      shin.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.028, 0.26), soleMat);
      sole.position.set(0, -0.415, 0.042);
      shin.add(sole);
    };
    buildLeg(-1, 'k_legL');
    buildLeg(1, 'k_legR');

    return {
      mesh: fig,
      clips: this.buildHumanoidClips(),
    };
  }

  private buildHumanoidClips(): Record<RigClipName, THREE.AnimationClip> {
    // Build smooth keyframed AnimationClips for THREE.AnimationMixer
    const idleClip = new THREE.AnimationClip('idle', 2.4, [
      posTrack('k_hips', [0, 1.2, 2.4], [[0, 0.88, 0], [0, 0.90, 0], [0, 0.88, 0]]),
      quatTrack('k_hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_torso', [0, 1.2, 2.4], [[0, 0, 0], [0.02, 0.03, 0], [0, 0, 0]]),
      quatTrack('k_head', [0, 0.8, 1.6, 2.4], [[0, 0, 0], [0.02, 0.09, 0], [0.01, -0.07, 0], [0, 0, 0]]),
      quatTrack('k_armL_upper', [0, 1.2, 2.4], [[0.04, 0, 0.08], [0.08, 0, 0.11], [0.04, 0, 0.08]]),
      quatTrack('k_armR_upper', [0, 1.2, 2.4], [[0.04, 0, -0.08], [0.08, 0, -0.11], [0.04, 0, -0.08]]),
      quatTrack('k_armL_fore', [0, 2.4], [[-0.14, 0, 0], [-0.14, 0, 0]]),
      quatTrack('k_armR_fore', [0, 2.4], [[-0.14, 0, 0], [-0.14, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legR_thigh', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legL_shin', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legR_shin', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    ]);

    const tWalk = [0, 0.2, 0.4, 0.6, 0.8];
    const walkClip = new THREE.AnimationClip('walk', 0.8, [
      posTrack('k_hips', tWalk, [
        [0, 0.88, 0],
        [0, 0.925, 0],
        [0, 0.88, 0],
        [0, 0.925, 0],
        [0, 0.88, 0],
      ]),
      quatTrack('k_hips', tWalk, [
        [0, 0.06, 0.025],
        [0, 0, 0],
        [0, -0.06, -0.025],
        [0, 0, 0],
        [0, 0.06, 0.025],
      ]),
      quatTrack('k_torso', tWalk, [
        [0.05, -0.06, 0],
        [0.04, 0, 0],
        [0.05, 0.06, 0],
        [0.04, 0, 0],
        [0.05, -0.06, 0],
      ]),
      quatTrack('k_legL_thigh', tWalk, [
        [-0.55, 0, 0],
        [0.02, 0, 0],
        [0.52, 0, 0],
        [-0.08, 0, 0],
        [-0.55, 0, 0],
      ]),
      quatTrack('k_legL_shin', tWalk, [
        [0.14, 0, 0],
        [0.08, 0, 0],
        [0.32, 0, 0],
        [0.58, 0, 0],
        [0.14, 0, 0],
      ]),
      quatTrack('k_legR_thigh', tWalk, [
        [0.52, 0, 0],
        [-0.08, 0, 0],
        [-0.55, 0, 0],
        [0.02, 0, 0],
        [0.52, 0, 0],
      ]),
      quatTrack('k_legR_shin', tWalk, [
        [0.32, 0, 0],
        [0.58, 0, 0],
        [0.14, 0, 0],
        [0.08, 0, 0],
        [0.32, 0, 0],
      ]),
      quatTrack('k_armL_upper', tWalk, [
        [0.44, 0, 0.08],
        [0.02, 0, 0.06],
        [-0.44, 0, 0.08],
        [0.02, 0, 0.06],
        [0.44, 0, 0.08],
      ]),
      quatTrack('k_armR_upper', tWalk, [
        [-0.44, 0, -0.08],
        [0.02, 0, -0.06],
        [0.44, 0, -0.08],
        [0.02, 0, -0.06],
        [-0.44, 0, -0.08],
      ]),
      quatTrack('k_armL_fore', tWalk, [
        [-0.18, 0, 0],
        [-0.36, 0, 0],
        [-0.52, 0, 0],
        [-0.32, 0, 0],
        [-0.18, 0, 0],
      ]),
      quatTrack('k_armR_fore', tWalk, [
        [-0.52, 0, 0],
        [-0.32, 0, 0],
        [-0.18, 0, 0],
        [-0.36, 0, 0],
        [-0.52, 0, 0],
      ]),
    ]);

    const tClimb = [0, 0.18, 0.36, 0.54, 0.72];
    const climbClip = new THREE.AnimationClip('climb', 0.72, [
      posTrack('k_hips', tClimb, [
        [0, 0.86, 0],
        [0, 0.94, 0],
        [0, 0.86, 0],
        [0, 0.94, 0],
        [0, 0.86, 0],
      ]),
      quatTrack('k_torso', tClimb, [
        [0.16, 0, 0],
        [0.18, 0, 0],
        [0.16, 0, 0],
        [0.18, 0, 0],
        [0.16, 0, 0],
      ]),
      quatTrack('k_legL_thigh', tClimb, [
        [-0.95, 0, 0],
        [-0.15, 0, 0],
        [0.35, 0, 0],
        [-0.4, 0, 0],
        [-0.95, 0, 0],
      ]),
      quatTrack('k_legL_shin', tClimb, [
        [0.95, 0, 0],
        [0.2, 0, 0],
        [0.25, 0, 0],
        [0.85, 0, 0],
        [0.95, 0, 0],
      ]),
      quatTrack('k_legR_thigh', tClimb, [
        [0.35, 0, 0],
        [-0.4, 0, 0],
        [-0.95, 0, 0],
        [-0.15, 0, 0],
        [0.35, 0, 0],
      ]),
      quatTrack('k_legR_shin', tClimb, [
        [0.25, 0, 0],
        [0.85, 0, 0],
        [0.95, 0, 0],
        [0.2, 0, 0],
        [0.25, 0, 0],
      ]),
      quatTrack('k_armL_upper', tClimb, [
        [0.5, 0, 0.1],
        [0, 0, 0.1],
        [-0.55, 0, 0.1],
        [0, 0, 0.1],
        [0.5, 0, 0.1],
      ]),
      quatTrack('k_armR_upper', tClimb, [
        [-0.55, 0, -0.1],
        [0, 0, -0.1],
        [0.5, 0, -0.1],
        [0, 0, -0.1],
        [-0.55, 0, -0.1],
      ]),
    ]);

    const sitClip = new THREE.AnimationClip('sit', 2.4, [
      posTrack('k_hips', [0, 1.2, 2.4], [[0, 0.16, 0], [0, 0.175, 0], [0, 0.16, 0]]),
      quatTrack('k_hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_torso', [0, 1.2, 2.4], [[-0.08, 0, 0], [-0.05, 0.03, 0], [-0.08, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.4], [[-1.45, 0, 0.06], [-1.45, 0, 0.06]]),
      quatTrack('k_legR_thigh', [0, 2.4], [[-1.45, 0, -0.06], [-1.45, 0, -0.06]]),
      quatTrack('k_legL_shin', [0, 2.4], [[1.45, 0, 0], [1.45, 0, 0]]),
      quatTrack('k_legR_shin', [0, 2.4], [[1.45, 0, 0], [1.45, 0, 0]]),
      quatTrack('k_armL_upper', [0, 2.4], [[-0.35, 0, 0.12], [-0.35, 0, 0.12]]),
      quatTrack('k_armR_upper', [0, 2.4], [[-0.35, 0, -0.12], [-0.35, 0, -0.12]]),
      quatTrack('k_armL_fore', [0, 2.4], [[-0.55, 0, 0], [-0.55, 0, 0]]),
      quatTrack('k_armR_fore', [0, 2.4], [[-0.55, 0, 0], [-0.55, 0, 0]]),
    ]);

    const napClip = new THREE.AnimationClip('nap', 2.6, [
      posTrack('k_hips', [0, 1.3, 2.6], [[0, 0.20, -0.22], [0, 0.215, -0.22], [0, 0.20, -0.22]]),
      quatTrack('k_hips', [0, 2.6], [[-1.50, 0, 0], [-1.50, 0, 0]]),
      quatTrack('k_torso', [0, 1.3, 2.6], [[0, 0, 0], [0.025, 0, 0], [0, 0, 0]]),
      quatTrack('k_head', [0, 1.3, 2.6], [[0.14, 0, 0], [0.16, 0.04, 0], [0.14, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.6], [[0.05, 0, 0.04], [0.05, 0, 0.04]]),
      quatTrack('k_legR_thigh', [0, 2.6], [[0.05, 0, -0.04], [0.05, 0, -0.04]]),
      quatTrack('k_legL_shin', [0, 2.6], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legR_shin', [0, 2.6], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_armL_upper', [0, 2.6], [[0.12, 0, 0.18], [0.12, 0, 0.18]]),
      quatTrack('k_armR_upper', [0, 2.6], [[0.12, 0, -0.18], [0.12, 0, -0.18]]),
      quatTrack('k_armL_fore', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
      quatTrack('k_armR_fore', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    ]);

    const talkClip = new THREE.AnimationClip('talk', 1.4, [
      posTrack('k_hips', [0, 0.7, 1.4], [[0, 0.88, 0], [0, 0.90, 0], [0, 0.88, 0]]),
      quatTrack('k_head', [0, 0.35, 0.7, 1.05, 1.4], [
        [0, 0, 0],
        [0.08, 0.14, 0.04],
        [-0.04, -0.1, -0.03],
        [0.06, 0.08, 0],
        [0, 0, 0],
      ]),
      quatTrack('k_armR_upper', [0, 0.4, 0.9, 1.4], [
        [-0.2, 0, -0.1],
        [-0.75, 0.15, -0.22],
        [-0.45, -0.08, -0.14],
        [-0.2, 0, -0.1],
      ]),
      quatTrack('k_armR_fore', [0, 0.4, 0.9, 1.4], [
        [-0.35, 0, 0],
        [-0.95, 0, 0],
        [-0.55, 0, 0],
        [-0.35, 0, 0],
      ]),
      quatTrack('k_armL_upper', [0, 0.7, 1.4], [
        [-0.15, 0, 0.1],
        [-0.45, -0.1, 0.18],
        [-0.15, 0, 0.1],
      ]),
    ]);

    return {
      idle: idleClip,
      walk: walkClip,
      climb: climbClip,
      sit: sitClip,
      nap: napClip,
      eat: idleClip,
      talk: talkClip,
    };
  }

  private buildRaniProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    // Exact PROJECT_BIBLE.md palette for Queen Rani:
    // Roasted chestnut base (#8c4c24), warm charcoal-espresso dark patches (#423631),
    // warm caramel-apricot right cheek (#cfa06c), signature creamy-blonde front-left paw (#edd0a4),
    // piercing pale sage-green eyes (#a4ca94), golden royal tiara!
    const chestnutMat = stdMat(0x8c4c24, 0.85);
    const espressoMat = stdMat(0x423631, 0.86);
    const caramelMat = stdMat(0xcfa06c, 0.85);
    const creamPawMat = stdMat(0xedd0a4, 0.85);
    const sageEyeMat = stdMat(0xa4ca94, 0.2);
    const pupilMat = stdMat(0x141414, 0.1);
    const noseMat = stdMat(0xd98a7c, 0.55);
    const goldTiaraMat = new THREE.MeshStandardMaterial({
      color: 0xfad24d,
      metalness: 0.62,
      roughness: 0.2,
      emissive: 0xb87400,
      emissiveIntensity: 0.28,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xf43f8e,
      metalness: 0.28,
      roughness: 0.14,
      emissive: 0xec4899,
      emissiveIntensity: 0.35,
    });
    const sideGemMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.2,
      roughness: 0.1,
      emissive: 0xfef08a,
      emissiveIntensity: 0.28,
    });
    this.tiaraGoldMat = goldTiaraMat;
    this.tiaraGemMat = gemMat;

    const cat = new THREE.Group();
    cat.name = 'rani_root';

    const body = new THREE.Group();
    body.name = 'r_body';
    body.position.set(0, 0.25, 0);
    cat.add(body);

    // Fluffy rounded tortie torso + charcoal-espresso & caramel tortie patches
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.44), chestnutMat);
    torso.castShadow = true;
    body.add(torso);

    const chestFluff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), caramelMat);
    chestFluff.position.set(0, -0.01, 0.18);
    body.add(chestFluff);

    // Tortie espresso patches on back & flank
    const patch1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.18), espressoMat);
    patch1.position.set(-0.05, 0.075, -0.04);
    const patch2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.14), espressoMat);
    patch2.position.set(0.065, 0.03, 0.09);
    const patch3 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.12), caramelMat);
    patch3.position.set(-0.06, 0.02, -0.14);
    body.add(patch1, patch2, patch3);

    // ---- GREEK GODDESS OF OLYMPUS COSTUME FOR QUEEN RANI (hidden until Goddess scene!) ----
    const chitonIvoryMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.16,
      roughness: 0.48,
      metalness: 0.06,
    });
    const olympusGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.82,
    });
    const silkShawlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });

    const goddessBodyGroup = new THREE.Group();
    goddessBodyGroup.name = 'Rani_GreekGoddessBody';
    goddessBodyGroup.visible = false;

    // Flowing pleated ivory-white Greek chiton tunic draped elegantly over Rani's torso
    const chitonMain = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.218, 0.435), chitonIvoryMat);
    chitonMain.position.set(0, -0.008, -0.005);
    chitonMain.castShadow = true;
    goddessBodyGroup.add(chitonMain);

    // Sculpted side pleated drapery folds & golden Grecian hem trim
    for (const sx of [-1, 1]) {
      const drapeSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.165, 0.38), chitonIvoryMat);
      drapeSkirt.position.set(sx * 0.128, -0.068, -0.01);
      drapeSkirt.rotation.z = -sx * 0.16;
      const goldHem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.39), olympusGoldMat);
      goldHem.position.set(sx * 0.136, -0.145, -0.01);
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), olympusGoldMat);
      clasp.position.set(sx * 0.095, 0.105, 0.145);
      goddessBodyGroup.add(drapeSkirt, goldHem, clasp);
    }

    // Shimmering 24k gold diagonal Grecian sash + sculpted gold waist girdle
    const goldBelt = new THREE.Mesh(new THREE.BoxGeometry(0.264, 0.038, 0.052), olympusGoldMat);
    goldBelt.position.set(0, 0.01, 0.02);
    const goldSash = new THREE.Mesh(new THREE.BoxGeometry(0.262, 0.03, 0.34), olympusGoldMat);
    goldSash.position.set(0, 0.095, 0.01);
    goldSash.rotation.y = 0.28;
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 20), olympusGoldMat);
    collarTrim.rotation.x = Math.PI / 2 - 0.35;
    collarTrim.position.set(0, 0.07, 0.185);
    goddessBodyGroup.add(goldBelt, goldSash, collarTrim);

    // Billowing luminous ivory & gold Olympian silk cape/shawl trailing regally behind!
    const shawlPivot = new THREE.Group();
    shawlPivot.name = 'Rani_GoddessShawlPivot';
    shawlPivot.position.set(0, 0.105, 0.1);
    const shawlCloth = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.02, 0.56), silkShawlMat);
    shawlCloth.position.set(0, 0.02, -0.28);
    shawlCloth.rotation.x = 0.16;
    const shawlGoldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.296, 0.022, 0.034), olympusGoldMat);
    shawlGoldEdge.position.set(0, -0.025, -0.55);
    shawlPivot.add(shawlCloth, shawlGoldEdge);
    goddessBodyGroup.add(shawlPivot);
    body.add(goddessBodyGroup);
    this.goddessShawlPivot = shawlPivot;
    this.goddessCostumeParts.push(goddessBodyGroup);

    // Head group
    const head = new THREE.Group();
    head.name = 'r_head';
    head.position.set(0, 0.1, 0.24);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.19, 0.2), chestnutMat);
    cranium.position.set(0, 0.07, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    // Signature warm caramel-apricot RIGHT cheek (-X in local +Z forward space!)
    const rightCheek = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), caramelMat);
    rightCheek.position.set(-0.075, 0.04, 0.11);
    head.add(rightCheek);

    // Espresso patch over left ear brow
    const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.11), espressoMat);
    leftBrow.position.set(0.06, 0.12, 0.07);
    head.add(leftBrow);

    // Snout & pink nose
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.05), caramelMat);
    muzzle.position.set(0, 0.03, 0.155);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), noseMat);
    nose.position.set(0, 0.045, 0.182);
    head.add(nose);

    // Piercing pale sage-green eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), sageEyeMat);
      eye.position.set(side * 0.052, 0.088, 0.145);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.032, 0.012), pupilMat);
      pupil.position.set(side * 0.052, 0.088, 0.168);
      head.add(pupil);
      this.registerClassicSleepEye(head, side * 0.052, 0.088, 0.156, 0.026, [eye, pupil]);
    }

    // Fluffy pointed ears
    const earGeo = new THREE.ConeGeometry(0.048, 0.1, 4);
    const earL = new THREE.Mesh(earGeo, espressoMat);
    earL.position.set(0.072, 0.2, 0.04);
    earL.rotation.z = -0.18;
    const earR = new THREE.Mesh(earGeo, chestnutMat);
    earR.position.set(-0.072, 0.2, 0.04);
    earR.rotation.z = 0.18;
    head.add(earL, earR);

    // Bigger, Regal Golden Royal Tiara with 5 sculpted spires, jewels & subtle periodic sparkle!
    const tiara = new THREE.Group();
    tiara.position.set(0, 0.178, 0.068);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.014, 10, 20, Math.PI * 1.45),
      goldTiaraMat
    );
    band.rotation.x = Math.PI / 2;
    band.rotation.z = -Math.PI * 0.225;
    tiara.add(band);

    // 5-spire royal tiara silhouette (tall center peak + 2 medium inner + 2 outer spires)
    const spires: Array<[number, number, number, number, number]> = [
      [0, 0.105, 0.072, 0.02, 0.012],
      [-0.046, 0.076, 0.058, 0.016, 0.009],
      [0.046, 0.076, 0.058, 0.016, 0.009],
      [-0.074, 0.052, 0.03, 0.013, 0],
      [0.074, 0.052, 0.03, 0.013, 0],
    ];
    for (const [tx, th, tz, radius, pearlR] of spires) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(radius, th, 4), goldTiaraMat);
      spire.position.set(tx, th / 2, tz);
      tiara.add(spire);
      if (pearlR > 0) {
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(pearlR, 8, 8), goldTiaraMat);
        pearl.position.set(tx, th + pearlR * 0.45, tz);
        tiara.add(pearl);
      }
    }

    // Center rose-ruby gem + twin diamond-white side gems
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024), gemMat);
    gem.position.set(0, 0.046, 0.084);
    tiara.add(gem);
    for (const side of [-1, 1]) {
      const sideGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), sideGemMat);
      sideGem.position.set(side * 0.046, 0.034, 0.068);
      tiara.add(sideGem);
    }

    // Subtle 4-point star glint sprites placed at key crown jewel spots (hidden between sparkles)
    const sparkleTex = getSparkleTexture();
    const sparkleAnchors = [
      new THREE.Vector3(0, 0.112, 0.084),
      new THREE.Vector3(-0.048, 0.082, 0.066),
      new THREE.Vector3(0.048, 0.082, 0.066),
    ];
    for (const anchor of sparkleAnchors) {
      const sMat = new THREE.SpriteMaterial({
        ...(sparkleTex ? { map: sparkleTex } : {}),
        color: 0xfff8dc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(sMat);
      sprite.position.copy(anchor);
      sprite.scale.set(0.001, 0.001, 1);
      sprite.visible = false;
      tiara.add(sprite);
      this.tiaraSparkles.push({ sprite, anchor });
    }
    head.add(tiara);
    this.raniTiaraGroup = tiara;

    // ---- CARTOON TOASTED-CRISP CHARCOAL SOOT COSTUME FOR QUEEN RANI (when Super Milo lasers her!) ----
    const sootMat = new THREE.MeshStandardMaterial({
      color: 0x1a1817,
      roughness: 0.98,
      metalness: 0.02,
    });
    const sootAshMat = new THREE.MeshStandardMaterial({
      color: 0x2d2926,
      roughness: 0.95,
    });
    const crispBody = new THREE.Group();
    crispBody.name = 'Rani_ToastedCrispBody';
    crispBody.visible = false;
    const sootTorso = new THREE.Mesh(new THREE.BoxGeometry(0.244, 0.222, 0.464), sootMat);
    const sootChest = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), sootAshMat);
    sootChest.position.set(0, -0.01, 0.185);
    crispBody.add(sootTorso, sootChest);

    // 5 rising wispy cartoon soot smoke puffs drifting off crisp Rani's back & crown!
    const crispSmokeGeo = new THREE.SphereGeometry(0.055, 8, 8);
    for (let i = 0; i < 5; i++) {
      const puffMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x334155 : 0x64748b,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(crispSmokeGeo, puffMat);
      puff.name = `Rani_CrispSmoke_${i}`;
      crispBody.add(puff);
      this.crispSmokePuffs.push(puff);
    }
    body.add(crispBody);
    this.toastedCrispParts.push(crispBody);

    const crispHead = new THREE.Group();
    crispHead.name = 'Rani_ToastedCrispHead';
    crispHead.visible = false;
    // Slightly enlarged matte charcoal head shell leaving ONLY her wide shocked pale green eyes gleaming!
    const sootCranium = new THREE.Mesh(new THREE.BoxGeometry(0.228, 0.206, 0.194), sootMat);
    sootCranium.position.set(0, 0.07, 0.044);
    const sootSnout = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.068, 0.056), sootAshMat);
    sootSnout.position.set(0, 0.028, 0.156);
    const sootEarGeo = new THREE.ConeGeometry(0.054, 0.112, 4);
    const sootEarL = new THREE.Mesh(sootEarGeo, sootMat);
    sootEarL.position.set(0.072, 0.2, 0.04);
    sootEarL.rotation.z = -0.18;
    const sootEarR = new THREE.Mesh(sootEarGeo, sootMat);
    sootEarR.position.set(-0.072, 0.2, 0.04);
    sootEarR.rotation.z = 0.18;
    crispHead.add(sootCranium, sootSnout, sootEarL, sootEarR);
    head.add(crispHead);
    this.toastedCrispParts.push(crispHead);

    // ---- GOLDEN OLIVE-LEAF LAUREL WREATH CROWN & RADIANT OLYMPUS HALO (hidden until Goddess scene!) ----
    const goddessCrownGroup = new THREE.Group();
    goddessCrownGroup.name = 'Rani_GreekGoddessCrown';
    goddessCrownGroup.visible = false;

    const laurelBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.012, 8, 24),
      olympusGoldMat
    );
    laurelBand.rotation.x = Math.PI / 2 - 0.14;
    laurelBand.position.set(0, 0.165, 0.055);
    goddessCrownGroup.add(laurelBand);

    // 12 Sculpted 24k Gold Olive Laurel Leaves flaring gracefully around Rani's brow!
    for (let i = 0; i < 12; i++) {
      const side = i < 6 ? -1 : 1;
      const idx = i % 6;
      const ang = (idx / 5) * Math.PI * 0.78 - Math.PI * 0.12;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), olympusGoldMat);
      leaf.scale.set(0.55, 1.45, 0.35);
      leaf.position.set(
        side * Math.cos(ang * 0.65) * 0.122,
        0.18 + idx * 0.012,
        0.055 + Math.sin(ang) * 0.105
      );
      leaf.rotation.z = -side * (0.45 + idx * 0.08);
      leaf.rotation.y = side * 0.35;
      goddessCrownGroup.add(leaf);
    }

    // Luminous golden Olympus sunburst halo behind Goddess Rani's head!
    const sunburstHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.014, 10, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunburstHalo.position.set(0, 0.16, -0.05);
    goddessCrownGroup.add(sunburstHalo);
    this.goddessHaloRing = sunburstHalo;

    head.add(goddessCrownGroup);
    this.goddessCostumeParts.push(goddessCrownGroup);

    // 4 Articulated Cat Legs (with SIGNATURE creamy-blonde FRONT-LEFT paw tip!)
    const buildCatLeg = (
      name: string,
      x: number,
      z: number,
      legMat: THREE.Material,
      pawMat: THREE.Material
    ) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.05, z);
      body.add(leg);

      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.18, 8), legMat);
      limb.position.set(0, -0.09, 0);
      limb.castShadow = true;
      leg.add(limb);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pawMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.18, 0.012);
      leg.add(paw);
    };

    // Local +Z is forward -> +X is character's LEFT side!
    buildCatLeg('r_legFL', 0.075, 0.15, chestnutMat, creamPawMat); // Creamy-blonde front-left paw!
    buildCatLeg('r_legFR', -0.075, 0.15, espressoMat, chestnutMat);
    buildCatLeg('r_legBL', 0.075, -0.15, espressoMat, espressoMat);
    buildCatLeg('r_legBR', -0.075, -0.15, chestnutMat, caramelMat);

    // Multi-segment fluffy swishing tail
    const tail1 = new THREE.Group();
    tail1.name = 'r_tail1';
    tail1.position.set(0, 0.04, -0.22);
    body.add(tail1);

    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.18, 8), chestnutMat);
    tMesh1.position.set(0, 0.09, -0.03);
    tMesh1.rotation.x = -0.35;
    tMesh1.castShadow = true;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'r_tail2';
    tail2.position.set(0, 0.17, -0.06);
    tail1.add(tail2);

    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.18, 8), espressoMat);
    tMesh2.position.set(0, 0.09, -0.02);
    tMesh2.rotation.x = -0.22;
    tail2.add(tMesh2);

    // Quadruped keyframe AnimationClips for Queen Rani
    const idleClip = new THREE.AnimationClip('idle', 2.4, [
      posTrack('r_body', [0, 1.2, 2.4], [[0, 0.25, 0], [0, 0.262, 0], [0, 0.25, 0]]),
      quatTrack('r_body', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_head', [0, 0.9, 1.8, 2.4], [
        [0, 0, 0],
        [-0.04, 0.15, 0.04],
        [0.02, -0.12, -0.03],
        [0, 0, 0],
      ]),
      quatTrack('r_tail1', [0, 0.8, 1.6, 2.4], [
        [0, 0, 0.12],
        [0, 0, -0.22],
        [0, 0, 0.18],
        [0, 0, 0.12],
      ]),
      quatTrack('r_tail2', [0, 0.8, 1.6, 2.4], [
        [0, 0, 0.2],
        [0, 0, -0.25],
        [0, 0, 0.24],
        [0, 0, 0.2],
      ]),
      quatTrack('r_legFL', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_legFR', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_legBL', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_legBR', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    ]);

    const tWalk = [0, 0.14, 0.28, 0.42, 0.56];
    const walkClip = new THREE.AnimationClip('walk', 0.56, [
      posTrack('r_body', tWalk, [
        [0, 0.25, 0],
        [0, 0.275, 0],
        [0, 0.25, 0],
        [0, 0.275, 0],
        [0, 0.25, 0],
      ]),
      quatTrack('r_body', tWalk, [
        [0, 0.03, 0.03],
        [0, 0, 0],
        [0, -0.03, -0.03],
        [0, 0, 0],
        [0, 0.03, 0.03],
      ]),
      quatTrack('r_legFL', tWalk, [[-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0]]),
      quatTrack('r_legBR', tWalk, [[-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0]]),
      quatTrack('r_legFR', tWalk, [[0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_legBL', tWalk, [[0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_tail1', tWalk, [
        [0.12, 0, 0.18],
        [0.12, 0, 0],
        [0.12, 0, -0.18],
        [0.12, 0, 0],
        [0.12, 0, 0.18],
      ]),
    ]);

    const climbClip = new THREE.AnimationClip('climb', 0.48, [
      posTrack('r_body', [0, 0.24, 0.48], [[0, 0.24, 0], [0, 0.31, 0], [0, 0.24, 0]]),
      quatTrack('r_body', [0, 0.24, 0.48], [[-0.28, 0, 0], [-0.36, 0, 0], [-0.28, 0, 0]]),
      quatTrack('r_legFL', [0, 0.24, 0.48], [[-0.75, 0, 0], [0.45, 0, 0], [-0.75, 0, 0]]),
      quatTrack('r_legFR', [0, 0.24, 0.48], [[-0.65, 0, 0], [0.5, 0, 0], [-0.65, 0, 0]]),
      quatTrack('r_legBL', [0, 0.24, 0.48], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_legBR', [0, 0.24, 0.48], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_tail1', [0, 0.24, 0.48], [[0.2, 0, 0.15], [0.2, 0, -0.15], [0.2, 0, 0.15]]),
    ]);

    const sitClip = new THREE.AnimationClip('sit', 2.2, [
      posTrack('r_body', [0, 1.1, 2.2], [[0, 0.19, 0], [0, 0.2, 0], [0, 0.19, 0]]),
      quatTrack('r_body', [0, 2.2], [[-0.42, 0, 0], [-0.42, 0, 0]]),
      quatTrack('r_head', [0, 1.1, 2.2], [[0.35, 0, 0], [0.35, 0.12, 0], [0.35, 0, 0]]),
      quatTrack('r_legBL', [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack('r_legBR', [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack('r_legFL', [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack('r_legFR', [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack('r_tail1', [0, 1.1, 2.2], [[-0.9, 0, 0.35], [-0.9, 0, 0.55], [-0.9, 0, 0.35]]),
    ]);

    const napClip = new THREE.AnimationClip('nap', 2.6, [
      posTrack('r_body', [0, 1.3, 2.6], [[0, 0.12, 0], [0, 0.132, 0], [0, 0.12, 0]]),
      quatTrack('r_body', [0, 2.6], [[0, 0, 0.18], [0, 0, 0.18]]),
      quatTrack('r_head', [0, 2.6], [[0.22, 0.45, -0.12], [0.22, 0.45, -0.12]]),
      quatTrack('r_legFL', [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack('r_legFR', [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack('r_legBL', [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack('r_legBR', [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack('r_tail1', [0, 2.6], [[-1.1, 0.6, 0.4], [-1.1, 0.6, 0.4]]),
    ]);

    const eatClip = new THREE.AnimationClip('eat', 1.0, [
      posTrack('r_body', [0, 0.5, 1.0], [[0, 0.22, 0], [0, 0.21, 0], [0, 0.22, 0]]),
      quatTrack('r_head', [0, 0.5, 1.0], [[0.55, 0, 0], [0.72, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_tail1', [0, 0.5, 1.0], [[0.2, 0, 0.25], [0.2, 0, -0.25], [0.2, 0, 0.25]]),
    ]);

    const talkClip = new THREE.AnimationClip('talk', 1.2, [
      posTrack('r_body', [0, 0.6, 1.2], [[0, 0.25, 0], [0, 0.265, 0], [0, 0.25, 0]]),
      quatTrack('r_head', [0, 0.4, 0.8, 1.2], [
        [0, 0, 0],
        [-0.14, 0.12, 0.08],
        [-0.06, -0.12, -0.06],
        [0, 0, 0],
      ]),
      quatTrack('r_tail1', [0, 0.3, 0.6, 0.9, 1.2], [
        [0.15, 0, 0.35],
        [0.15, 0, -0.35],
        [0.15, 0, 0.35],
        [0.15, 0, -0.35],
        [0.15, 0, 0.35],
      ]),
    ]);

    return {
      mesh: cat,
      clips: {
        idle: idleClip,
        walk: walkClip,
        climb: climbClip,
        sit: sitClip,
        nap: napClip,
        eat: eatClip,
        talk: talkClip,
      },
    };
  }

  private createAngelHalo(yPos: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, yPos, 0.04);

    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      metalness: 0.58,
      roughness: 0.18,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.0085, 10, 28), haloMat);
    ring.name = `${this.characterId}_NormalHaloRing`;
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    // Subtle thin golden aura sheath (same sleek profile when idle or spinning!)
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.07,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const aura = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.0135, 8, 28), auraMat);
    aura.rotation.x = Math.PI / 2;
    group.add(aura);

    // Delicate star glint that sweeps smoothly around the halo rim during its glow/spin moment
    const glintTex = getSparkleTexture();
    const glintMat = new THREE.SpriteMaterial({
      ...(glintTex ? { map: glintTex } : {}),
      color: 0xfffbeb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glint = new THREE.Sprite(glintMat);
    glint.position.set(0.092, 0.008, 0);
    glint.scale.set(0.001, 0.001, 1);
    glint.visible = false;
    group.add(glint);

    // Billie's Fast-Spinning Glowing Police Red & Blue Halo (active when alerted to the Ginger Intruder!)
    if (this.characterId === 'billie') {
      const policeGroup = new THREE.Group();
      policeGroup.name = 'Billie_PoliceHalo';
      policeGroup.visible = false;

      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x2563eb,
        emissiveIntensity: 2.4,
        metalness: 0.25,
        roughness: 0.15,
      });
      const redMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 2.4,
        metalness: 0.25,
        roughness: 0.15,
      });
      const blueAuraMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const redAuraMat = new THREE.MeshBasicMaterial({
        color: 0xf87171,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const halfGeo = new THREE.TorusGeometry(0.098, 0.0185, 10, 20, Math.PI);
      const halfAuraGeo = new THREE.TorusGeometry(0.098, 0.034, 8, 20, Math.PI);

      const blueArc = new THREE.Mesh(halfGeo, blueMat);
      blueArc.rotation.x = Math.PI / 2;
      const blueAura = new THREE.Mesh(halfAuraGeo, blueAuraMat);
      blueAura.rotation.x = Math.PI / 2;

      const redArc = new THREE.Mesh(halfGeo, redMat);
      redArc.rotation.x = Math.PI / 2;
      redArc.rotation.z = Math.PI;
      const redAura = new THREE.Mesh(halfAuraGeo, redAuraMat);
      redAura.rotation.x = Math.PI / 2;
      redAura.rotation.z = Math.PI;

      // Bright opposing beacon orbs at each semicircle apex so high-speed spin pops visually!
      const orbGeo = new THREE.SphereGeometry(0.025, 10, 10);
      const blueOrb = new THREE.Mesh(orbGeo, blueMat);
      blueOrb.position.set(0, 0.012, 0.098);
      const redOrb = new THREE.Mesh(orbGeo, redMat);
      redOrb.position.set(0, 0.012, -0.098);

      // Police strobe illumination is handled by DollhouseScene's always-visible pooled VFX light (zero shader recompiles!)
      policeGroup.add(blueArc, blueAura, redArc, redAura, blueOrb, redOrb);
      group.add(policeGroup);

      this.policeHaloGroup = policeGroup;
      this.policeBlueMat = blueMat;
      this.policeRedMat = redMat;
      this.policeBlueAuraMat = blueAuraMat;
      this.policeRedAuraMat = redAuraMat;
    }

    this.haloGroup = group;
    this.haloNormalRing = ring;
    this.haloMat = haloMat;
    this.haloAuraMesh = aura;
    this.haloAuraMat = auraMat;
    this.haloGlintSprite = glint;
    this.haloBaseY = yPos;
    return group;
  }

  private buildQuadrupedClips(
    prefix: string,
    bodyY: number,
    wagAmplitude = 0.22
  ): Record<RigClipName, THREE.AnimationClip> {
    const b = `${prefix}_body`;
    const h = `${prefix}_head`;
    const fl = `${prefix}_legFL`;
    const fr = `${prefix}_legFR`;
    const bl = `${prefix}_legBL`;
    const br = `${prefix}_legBR`;
    const t1 = `${prefix}_tail1`;
    const t2 = `${prefix}_tail2`;

    const idleClip = new THREE.AnimationClip('idle', 2.2, [
      posTrack(b, [0, 1.1, 2.2], [[0, bodyY, 0], [0, bodyY + 0.012, 0], [0, bodyY, 0]]),
      quatTrack(b, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(h, [0, 0.8, 1.6, 2.2], [
        [0, 0, 0],
        [-0.04, 0.16, 0.04],
        [0.03, -0.14, -0.03],
        [0, 0, 0],
      ]),
      quatTrack(t1, [0, 0.55, 1.1, 1.65, 2.2], [
        [0, 0, wagAmplitude],
        [0, 0, -wagAmplitude],
        [0, 0, wagAmplitude],
        [0, 0, -wagAmplitude],
        [0, 0, wagAmplitude],
      ]),
      quatTrack(t2, [0, 0.55, 1.1, 1.65, 2.2], [
        [0, 0, wagAmplitude * 1.15],
        [0, 0, -wagAmplitude * 1.15],
        [0, 0, wagAmplitude * 1.15],
        [0, 0, -wagAmplitude * 1.15],
        [0, 0, wagAmplitude * 1.15],
      ]),
      quatTrack(fl, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(fr, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(bl, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(br, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    ]);

    const tw = [0, 0.13, 0.26, 0.39, 0.52];
    const walkClip = new THREE.AnimationClip('walk', 0.52, [
      posTrack(b, tw, [
        [0, bodyY, 0],
        [0, bodyY + 0.026, 0],
        [0, bodyY, 0],
        [0, bodyY + 0.026, 0],
        [0, bodyY, 0],
      ]),
      quatTrack(b, tw, [
        [0, 0.035, 0.035],
        [0, 0, 0],
        [0, -0.035, -0.035],
        [0, 0, 0],
        [0, 0.035, 0.035],
      ]),
      quatTrack(fl, tw, [[-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0]]),
      quatTrack(br, tw, [[-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0]]),
      quatTrack(fr, tw, [[0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0]]),
      quatTrack(bl, tw, [[0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0]]),
      quatTrack(t1, tw, [
        [0.14, 0, wagAmplitude],
        [0.14, 0, 0],
        [0.14, 0, -wagAmplitude],
        [0.14, 0, 0],
        [0.14, 0, wagAmplitude],
      ]),
    ]);

    const climbClip = new THREE.AnimationClip('climb', 0.46, [
      posTrack(b, [0, 0.23, 0.46], [[0, bodyY - 0.01, 0], [0, bodyY + 0.06, 0], [0, bodyY - 0.01, 0]]),
      quatTrack(b, [0, 0.23, 0.46], [[-0.28, 0, 0], [-0.36, 0, 0], [-0.28, 0, 0]]),
      quatTrack(fl, [0, 0.23, 0.46], [[-0.75, 0, 0], [0.45, 0, 0], [-0.75, 0, 0]]),
      quatTrack(fr, [0, 0.23, 0.46], [[-0.65, 0, 0], [0.5, 0, 0], [-0.65, 0, 0]]),
      quatTrack(bl, [0, 0.23, 0.46], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
      quatTrack(br, [0, 0.23, 0.46], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
    ]);

    const sitClip = new THREE.AnimationClip('sit', 2.2, [
      posTrack(b, [0, 1.1, 2.2], [[0, bodyY - 0.055, 0], [0, bodyY - 0.045, 0], [0, bodyY - 0.055, 0]]),
      quatTrack(b, [0, 2.2], [[-0.42, 0, 0], [-0.42, 0, 0]]),
      quatTrack(h, [0, 1.1, 2.2], [[0.35, 0, 0], [0.35, 0.14, 0], [0.35, 0, 0]]),
      quatTrack(bl, [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack(br, [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack(fl, [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack(fr, [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack(t1, [0, 1.1, 2.2], [[-0.85, 0, 0.3], [-0.85, 0, 0.55], [-0.85, 0, 0.3]]),
    ]);

    const napClip = new THREE.AnimationClip('nap', 2.6, [
      posTrack(b, [0, 1.3, 2.6], [[0, bodyY * 0.48, 0], [0, bodyY * 0.53, 0], [0, bodyY * 0.48, 0]]),
      quatTrack(b, [0, 2.6], [[0, 0, 0.18], [0, 0, 0.18]]),
      quatTrack(h, [0, 2.6], [[0.22, 0.45, -0.12], [0.22, 0.45, -0.12]]),
      quatTrack(fl, [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack(fr, [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack(bl, [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack(br, [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack(t1, [0, 2.6], [[-1.1, 0.6, 0.4], [-1.1, 0.6, 0.4]]),
    ]);

    const eatClip = new THREE.AnimationClip('eat', 1.0, [
      posTrack(b, [0, 0.5, 1.0], [[0, bodyY - 0.025, 0], [0, bodyY - 0.035, 0], [0, bodyY - 0.025, 0]]),
      quatTrack(h, [0, 0.5, 1.0], [[0.55, 0, 0], [0.72, 0, 0], [0.55, 0, 0]]),
      quatTrack(t1, [0, 0.5, 1.0], [[0.2, 0, wagAmplitude], [0.2, 0, -wagAmplitude], [0.2, 0, wagAmplitude]]),
    ]);

    const talkClip = new THREE.AnimationClip('talk', 1.0, [
      posTrack(b, [0, 0.5, 1.0], [[0, bodyY, 0], [0, bodyY + 0.02, 0], [0, bodyY, 0]]),
      quatTrack(h, [0, 0.35, 0.7, 1.0], [
        [0, 0, 0],
        [-0.14, 0.14, 0.08],
        [-0.05, -0.14, -0.06],
        [0, 0, 0],
      ]),
      quatTrack(t1, [0, 0.25, 0.5, 0.75, 1.0], [
        [0.18, 0, wagAmplitude * 1.4],
        [0.18, 0, -wagAmplitude * 1.4],
        [0.18, 0, wagAmplitude * 1.4],
        [0.18, 0, -wagAmplitude * 1.4],
        [0.18, 0, wagAmplitude * 1.4],
      ]),
    ]);

    return {
      idle: idleClip,
      walk: walkClip,
      climb: climbClip,
      sit: sitClip,
      nap: napClip,
      eat: eatClip,
      talk: talkClip,
    };
  }

  /**
   * Raja — Sleek athletic silver-brown spotted/mackerel tabby (#958b7e) with
   * crisp dark stripes (#292421), creamy belly (#ddd3c4), solid black tail tip,
   * chartreuse eyes (#c8df5c), pink tongue blep (#ee7c91), & floating golden angel halo!
   */
  private buildRajaProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const tabbyMat = stdMat(0x958b7e, 0.84);
    const stripeMat = stdMat(0x292421, 0.86);
    const bellyMat = stdMat(0xddd3c4, 0.88);
    const eyeMat = stdMat(0xc8df5c, 0.18);
    const pupilMat = stdMat(0x141414, 0.1);
    const noseMat = stdMat(0xd9786a, 0.55);
    const blepMat = stdMat(0xee7c91, 0.4);

    const cat = new THREE.Group();
    cat.name = 'raja_root';

    const body = new THREE.Group();
    body.name = 'rj_body';
    body.position.set(0, 0.25, 0);
    cat.add(body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.19, 0.45), tabbyMat);
    torso.castShadow = true;
    body.add(torso);

    // Creamy belly
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.36), bellyMat);
    belly.position.set(0, -0.085, 0.01);
    body.add(belly);

    // Mackerel tabby stripes & spots along back and flanks
    for (const sz of [-0.14, -0.04, 0.06, 0.14]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.05, 0.032), stripeMat);
      stripe.position.set(0, 0.075, sz);
      body.add(stripe);
    }
    const spotL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.06), stripeMat);
    spotL.position.set(0.102, 0.0, -0.06);
    const spotR = spotL.clone();
    spotR.position.set(-0.102, 0.01, 0.04);
    body.add(spotL, spotR);

    // ---- FLASH SPEEDSTER HERO COSTUME FOR RAJA (hidden until Lightning Zoomies scene!) ----
    const speedRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.22,
    });
    const speedGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.68,
      roughness: 0.2,
      metalness: 0.72,
    });
    const speedGoggleMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
    });

    const speedBodyGroup = new THREE.Group();
    speedBodyGroup.name = 'Raja_SpeedsterBody';
    speedBodyGroup.visible = false;
    const speedSuit = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.205, 0.42), speedRedMat);
    speedSuit.position.set(0, 0.002, 0.005);
    speedBodyGroup.add(speedSuit);
    // Golden racing lightning trim along both flanks + chest lightning bolt crest!
    for (const sx of [-1, 1]) {
      const boltStripe = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, 0.36), speedGoldMat);
      boltStripe.position.set(sx * 0.114, 0.015, 0.0);
      boltStripe.rotation.x = 0.08;
      speedBodyGroup.add(boltStripe);
    }
    const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), speedGoldMat);
    chestCrest.scale.set(0.9, 1.35, 0.32);
    chestCrest.position.set(0, 0.005, 0.228);
    const speedBelt = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.032, 0.045), speedGoldMat);
    speedBelt.position.set(0, 0.01, -0.02);
    speedBodyGroup.add(chestCrest, speedBelt);
    body.add(speedBodyGroup);
    this.speedsterCostumeParts.push(speedBodyGroup);

    // Head
    const head = new THREE.Group();
    head.name = 'rj_head';
    head.position.set(0, 0.1, 0.25);
    body.add(head);

    // Golden Flash ear-wings & amber aerodynamic speed goggles on Raja's head!
    const speedHeadGroup = new THREE.Group();
    speedHeadGroup.name = 'Raja_SpeedsterHead';
    speedHeadGroup.visible = false;
    const goggleStrap = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.044, 0.065), speedRedMat);
    goggleStrap.position.set(0, 0.092, 0.128);
    const goggleVisor = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.042, 0.024), speedGoggleMat);
    goggleVisor.position.set(0, 0.092, 0.168);
    speedHeadGroup.add(goggleStrap, goggleVisor);
    for (const sx of [-1, 1]) {
      const earWing = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.115, 4), speedGoldMat);
      earWing.position.set(sx * 0.125, 0.145, 0.04);
      earWing.rotation.z = -sx * 0.78;
      earWing.rotation.x = -0.35;
      speedHeadGroup.add(earWing);
    }
    head.add(speedHeadGroup);
    this.speedsterCostumeParts.push(speedHeadGroup);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.18, 0.2), tabbyMat);
    cranium.position.set(0, 0.07, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    // Forehead tabby "M" stripes
    const browStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.02), stripeMat);
    browStripe.position.set(0, 0.125, 0.148);
    head.add(browStripe);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.055), bellyMat);
    muzzle.position.set(0, 0.03, 0.155);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), noseMat);
    nose.position.set(0, 0.046, 0.185);
    head.add(nose);

    // Signature tiny pink tongue BLEP!
    const blep = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.022), blepMat);
    blep.position.set(0, 0.012, 0.184);
    head.add(blep);

    // Bright chartreuse yellow-green eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 10), eyeMat);
      eye.position.set(side * 0.05, 0.088, 0.145);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.034, 0.012), pupilMat);
      pupil.position.set(side * 0.05, 0.088, 0.169);
      head.add(pupil);
      this.registerClassicSleepEye(head, side * 0.05, 0.088, 0.156, 0.027, [eye, pupil], 0x4b5563);
    }

    // Tall pointed ears
    const earGeo = new THREE.ConeGeometry(0.045, 0.12, 4);
    const earL = new THREE.Mesh(earGeo, tabbyMat);
    earL.position.set(0.068, 0.21, 0.04);
    earL.rotation.z = -0.14;
    const earR = new THREE.Mesh(earGeo, tabbyMat);
    earR.position.set(-0.068, 0.21, 0.04);
    earR.rotation.z = 0.14;
    head.add(earL, earR);

    // Floating Golden Angel Halo!
    head.add(this.createAngelHalo(0.32));

    // Sleek tabby legs
    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.05, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.185, 8), tabbyMat);
      limb.position.set(0, -0.09, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), bellyMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.185, 0.012);
      leg.add(paw);
    };
    buildLeg('rj_legFL', 0.07, 0.16);
    buildLeg('rj_legFR', -0.07, 0.16);
    buildLeg('rj_legBL', 0.07, -0.16);
    buildLeg('rj_legBR', -0.07, -0.16);

    // Sleek tail with SOLID BLACK tail tip!
    const tail1 = new THREE.Group();
    tail1.name = 'rj_tail1';
    tail1.position.set(0, 0.04, -0.22);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.19, 8), tabbyMat);
    tMesh1.position.set(0, 0.09, -0.03);
    tMesh1.rotation.x = -0.35;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'rj_tail2';
    tail2.position.set(0, 0.17, -0.06);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.19, 8), stripeMat);
    tMesh2.position.set(0, 0.09, -0.02);
    tMesh2.rotation.x = -0.2;
    tail2.add(tMesh2);

    return { mesh: cat, clips: this.buildQuadrupedClips('rj', 0.25, 0.28) };
  }

  /**
   * Cheeky Neighbourhood Ginger Intruder Cat — Warm marmalade-orange tabby (#e57a25)
   * with deep russet mackerel stripes (#9a3412), creamy-white chest/muzzle/paws,
   * mischievous bright green eyes, & striped ginger tail (NO angel halo or crown!).
   */
  private buildGingerIntruderProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const gingerMat = stdMat(0xe57a25, 0.84);
    const stripeMat = stdMat(0x9a3412, 0.86);
    const creamMat = stdMat(0xfef3c7, 0.88);
    const eyeMat = stdMat(0x4ade80, 0.18);
    const pupilMat = stdMat(0x141414, 0.1);
    const noseMat = stdMat(0xfb7185, 0.55);

    const cat = new THREE.Group();
    cat.name = 'ginger_root';

    const body = new THREE.Group();
    body.name = 'gn_body';
    body.position.set(0, 0.25, 0);
    cat.add(body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.195, 0.46), gingerMat);
    torso.castShadow = true;
    body.add(torso);

    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.055, 0.36), creamMat);
    belly.position.set(0, -0.085, 0.01);
    body.add(belly);

    const chestBib = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.06), creamMat);
    chestBib.position.set(0, -0.02, 0.215);
    body.add(chestBib);

    // Rich marmalade russet tabby stripes along back and flanks
    for (const sz of [-0.14, -0.04, 0.06, 0.14]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.052, 0.035), stripeMat);
      stripe.position.set(0, 0.075, sz);
      body.add(stripe);
    }

    const head = new THREE.Group();
    head.name = 'gn_head';
    head.position.set(0, 0.1, 0.25);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), gingerMat);
    cranium.position.set(0, 0.07, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    const browStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.036, 0.022), stripeMat);
    browStripe.position.set(0, 0.125, 0.148);
    head.add(browStripe);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.062, 0.055), creamMat);
    muzzle.position.set(0, 0.03, 0.155);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), noseMat);
    nose.position.set(0, 0.046, 0.185);
    head.add(nose);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 10), eyeMat);
      eye.position.set(side * 0.05, 0.088, 0.145);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.034, 0.012), pupilMat);
      pupil.position.set(side * 0.05, 0.088, 0.169);
      head.add(pupil);
      this.registerClassicSleepEye(head, side * 0.05, 0.088, 0.156, 0.027, [eye, pupil]);
    }

    const earGeo = new THREE.ConeGeometry(0.046, 0.118, 4);
    const earL = new THREE.Mesh(earGeo, gingerMat);
    earL.position.set(0.068, 0.21, 0.04);
    earL.rotation.z = -0.14;
    const earR = new THREE.Mesh(earGeo, gingerMat);
    earR.position.set(-0.068, 0.21, 0.04);
    earR.rotation.z = 0.14;
    head.add(earL, earR);

    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.05, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.027, 0.185, 8), gingerMat);
      limb.position.set(0, -0.09, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), creamMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.185, 0.012);
      leg.add(paw);
    };
    buildLeg('gn_legFL', 0.072, 0.16);
    buildLeg('gn_legFR', -0.072, 0.16);
    buildLeg('gn_legBL', 0.072, -0.16);
    buildLeg('gn_legBR', -0.072, -0.16);

    const tail1 = new THREE.Group();
    tail1.name = 'gn_tail1';
    tail1.position.set(0, 0.04, -0.22);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.19, 8), gingerMat);
    tMesh1.position.set(0, 0.09, -0.03);
    tMesh1.rotation.x = -0.35;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'gn_tail2';
    tail2.position.set(0, 0.17, -0.06);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.19, 8), stripeMat);
    tMesh2.position.set(0, 0.09, -0.02);
    tMesh2.rotation.x = -0.2;
    tail2.add(tMesh2);

    return { mesh: cat, clips: this.buildQuadrupedClips('gn', 0.25, 0.25) };
  }

  /**
   * Billie — Broad, stocky, jowly old black tomcat (#2a2629 with warm espresso
   * sheen #493c37), wise seafoam-mint green eyes (#9dcab1), signature V-shaped
   * battle notch in his left ear, & floating golden angel halo!
   */
  private buildBillieProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const blackMat = stdMat(0x2a2629, 0.8);
    const espressoSheenMat = stdMat(0x493c37, 0.78);
    const eyeMat = stdMat(0x9dcab1, 0.2);
    const pupilMat = stdMat(0x111111, 0.1);
    const noseMat = stdMat(0x3f363a, 0.55);

    const cat = new THREE.Group();
    cat.name = 'billie_root';

    const body = new THREE.Group();
    body.name = 'b_body';
    body.position.set(0, 0.26, 0);
    cat.add(body);

    // Broad stocky tomcat torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.23, 0.47), blackMat);
    torso.castShadow = true;
    body.add(torso);

    // Subtle warm espresso sunlight sheen across shoulders/back
    const sheen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.3), espressoSheenMat);
    sheen.position.set(0, 0.098, 0.02);
    body.add(sheen);

    // Broad sturdy chest
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 10), blackMat);
    chest.position.set(0, -0.01, 0.19);
    body.add(chest);

    // ---- SUPREME SECURITY COMMANDER COSTUME FOR BILLIE (hidden until Security Commander scene!) ----
    const cmdNavyMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x0f172a,
      emissiveIntensity: 0.28,
      roughness: 0.36,
      metalness: 0.42,
    });
    const cmdGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.8,
    });
    const cmdCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });
    this.billieVisorMat = cmdCyanMat;

    const cmdBodyGroup = new THREE.Group();
    cmdBodyGroup.name = 'Billie_CommanderBody';
    cmdBodyGroup.visible = false;
    const tactVest = new THREE.Mesh(new THREE.BoxGeometry(0.292, 0.242, 0.43), cmdNavyMat);
    tactVest.position.set(0, 0.005, 0.005);
    tactVest.castShadow = true;
    cmdBodyGroup.add(tactVest);
    // Golden Commander shoulder epaulettes + chest shield star + tactical gold trim!
    for (const sx of [-1, 1]) {
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.11), cmdGoldMat);
      epaulette.position.set(sx * 0.135, 0.125, 0.12);
      cmdBodyGroup.add(epaulette);
    }
    const chestStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), cmdGoldMat);
    chestStar.scale.set(1.0, 1.0, 0.34);
    chestStar.position.set(0, 0.01, 0.238);
    const chestGlow = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 18), cmdCyanMat);
    chestGlow.position.set(0, 0.01, 0.232);
    cmdBodyGroup.add(chestStar, chestGlow);

    // Royal-blue & gold fluttering Commander Cape!
    const billieCapePivot = new THREE.Group();
    billieCapePivot.name = 'Billie_CommanderCapePivot';
    billieCapePivot.position.set(0, 0.125, 0.12);
    const billieCape = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.02, 0.56), cmdNavyMat);
    billieCape.position.set(0, 0.015, -0.28);
    billieCape.rotation.x = 0.14;
    const billieCapeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.316, 0.024, 0.036), cmdGoldMat);
    billieCapeTrim.position.set(0, -0.024, -0.55);
    billieCapePivot.add(billieCape, billieCapeTrim);
    cmdBodyGroup.add(billieCapePivot);
    body.add(cmdBodyGroup);
    this.billieCapePivot = billieCapePivot;
    this.commanderCostumeParts.push(cmdBodyGroup);

    // Broad jowly tomcat head
    const head = new THREE.Group();
    head.name = 'b_head';
    head.position.set(0, 0.11, 0.25);
    body.add(head);

    // Futuristic glowing cyan holographic Security Visor + gold crest across Billie's brow!
    const cmdHeadGroup = new THREE.Group();
    cmdHeadGroup.name = 'Billie_CommanderHead';
    cmdHeadGroup.visible = false;
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.254, 0.056, 0.06), cmdNavyMat);
    visorFrame.position.set(0, 0.098, 0.128);
    const visorLens = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.044, 0.026), cmdCyanMat);
    visorLens.position.set(0, 0.098, 0.172);
    const visorCrest = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.068, 4), cmdGoldMat);
    visorCrest.position.set(0, 0.155, 0.148);
    cmdHeadGroup.add(visorFrame, visorLens, visorCrest);
    head.add(cmdHeadGroup);
    this.commanderCostumeParts.push(cmdHeadGroup);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.21), blackMat);
    cranium.position.set(0, 0.075, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    // Signature wide jowly cheeks!
    for (const side of [-1, 1]) {
      const jowl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), blackMat);
      jowl.position.set(side * 0.095, 0.032, 0.095);
      head.add(jowl);
    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), noseMat);
    nose.position.set(0, 0.048, 0.168);
    head.add(nose);

    // Wise pale seafoam-mint green eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
      eye.position.set(side * 0.058, 0.095, 0.152);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.03, 0.012), pupilMat);
      pupil.position.set(side * 0.058, 0.095, 0.175);
      head.add(pupil);
      this.registerClassicSleepEye(head, side * 0.058, 0.095, 0.163, 0.026, [eye, pupil], 0x5c534f);
    }

    // Right ear (intact)
    const earR = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.095, 4), blackMat);
    earR.position.set(-0.082, 0.205, 0.04);
    earR.rotation.z = 0.2;
    head.add(earR);

    // Left ear (+X) with SIGNATURE V-SHAPED BATTLE NOTCH!
    const earLBase = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.042), blackMat);
    earLBase.position.set(0.082, 0.19, 0.04);
    const earLInner = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 4), blackMat);
    earLInner.position.set(0.062, 0.228, 0.04);
    earLInner.rotation.z = 0.15;
    const earLOuter = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.036, 4), blackMat);
    earLOuter.position.set(0.102, 0.22, 0.04);
    earLOuter.rotation.z = -0.25;
    head.add(earLBase, earLInner, earLOuter);

    // Floating Golden Angel Halo!
    head.add(this.createAngelHalo(0.32));

    // Sturdy tomcat legs
    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.06, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.19, 8), blackMat);
      limb.position.set(0, -0.095, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), espressoSheenMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.19, 0.012);
      leg.add(paw);
    };
    buildLeg('b_legFL', 0.092, 0.16);
    buildLeg('b_legFR', -0.092, 0.16);
    buildLeg('b_legBL', 0.092, -0.16);
    buildLeg('b_legBR', -0.092, -0.16);

    // Thick sturdy tail
    const tail1 = new THREE.Group();
    tail1.name = 'b_tail1';
    tail1.position.set(0, 0.04, -0.23);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.18, 8), blackMat);
    tMesh1.position.set(0, 0.085, -0.03);
    tMesh1.rotation.x = -0.3;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'b_tail2';
    tail2.position.set(0, 0.16, -0.055);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.16, 8), espressoSheenMat);
    tMesh2.position.set(0, 0.08, -0.02);
    tMesh2.rotation.x = -0.18;
    tail2.add(tMesh2);

    return { mesh: cat, clips: this.buildQuadrupedClips('b', 0.26, 0.14) };
  }

  /**
   * Milo — Small nimble blue-merle & tan Chihuahua (#9097a2 with #3f4550 merle
   * dapples, sandy-tan #d4ab7c cheeks/eyebrows/legs, crisp white chest),
   * HUGE radar Chihuahua ears, turquoise collar, jaunty teal bow tie with pink
   * knot accent, and tiny glossy green bell!
   */
  private buildMiloProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const merleMat = stdMat(0x9097a2, 0.84);
    const dappleMat = stdMat(0x3f4550, 0.86);
    const tanMat = stdMat(0xd4ab7c, 0.84);
    const whiteMat = stdMat(0xf8fafc, 0.86);
    const earInnerMat = stdMat(0xe8b4b8, 0.78);
    const eyeMat = stdMat(0x1c1411, 0.12);
    const collarMat = stdMat(0x14b8a6, 0.45);
    const bowMat = stdMat(0x0d9488, 0.4);
    const pinkKnotMat = stdMat(0xf472b6, 0.4);
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      metalness: 0.6,
      roughness: 0.2,
    });

    const dog = new THREE.Group();
    dog.name = 'milo_root';
    // Match Milo at 95% of the cats' height on Classic procedural rig too!
    dog.scale.setScalar(1.22);

    const body = new THREE.Group();
    body.name = 'm_body';
    body.position.set(0, 0.2, 0);
    dog.add(body);

    // Compact Chihuahua torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.155, 0.34), merleMat);
    torso.castShadow = true;
    body.add(torso);

    // Crisp white chest
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), whiteMat);
    chest.position.set(0, -0.01, 0.145);
    body.add(chest);

    // Blue-merle dark dapples on back & flanks
    const dap1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.11), dappleMat);
    dap1.position.set(0.045, 0.055, -0.03);
    const dap2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.09), dappleMat);
    dap2.position.set(-0.05, 0.03, 0.07);
    const dap3 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.08), dappleMat);
    dap3.position.set(-0.04, 0.04, -0.11);
    body.add(dap1, dap2, dap3);

    // Turquoise collar + jaunty bow tie with pink knot + glossy green bell!
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.016, 8, 16), collarMat);
    collar.position.set(0, 0.04, 0.165);
    collar.rotation.x = 0.55;
    body.add(collar);

    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.005, 0.228);
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.055, 4), bowMat);
    wingL.rotation.z = -Math.PI / 2;
    wingL.position.set(0.028, 0, 0);
    const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.055, 4), bowMat);
    wingR.rotation.z = Math.PI / 2;
    wingR.position.set(-0.028, 0, 0);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), pinkKnotMat);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), bellMat);
    bell.position.set(0, -0.028, 0.008);
    bowGroup.add(wingL, wingR, knot, bell);
    body.add(bowGroup);

    // ---- SUPER MILO HERO COSTUME (fluttering crimson cape + royal-blue crest tunic + hero mask!) ----
    const superBlueMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.25,
      roughness: 0.36,
      metalness: 0.22,
    });
    const superRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.28,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const superGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.52,
      roughness: 0.22,
      metalness: 0.78,
    });

    const superBodyGroup = new THREE.Group();
    superBodyGroup.name = 'Milo_SuperdogBody';
    superBodyGroup.visible = false;
    const superTunic = new THREE.Mesh(new THREE.BoxGeometry(0.194, 0.168, 0.32), superBlueMat);
    superTunic.position.set(0, 0.004, -0.005);
    superTunic.castShadow = true;
    const superBelt = new THREE.Mesh(new THREE.BoxGeometry(0.204, 0.03, 0.044), superGoldMat);
    superBelt.position.set(0, 0.005, -0.02);
    const superCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), superGoldMat);
    superCrest.scale.set(1.15, 1.0, 0.28);
    superCrest.position.set(0, 0.055, 0.168);
    const superMedallion = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), superGoldMat);
    superMedallion.position.set(0, 0.088, 0.14);
    superBodyGroup.add(superTunic, superBelt, superCrest, superMedallion);

    // Heroic fluttering bright-crimson Superdog Cape!
    const miloCapePivot = new THREE.Group();
    miloCapePivot.name = 'Milo_SuperdogCapePivot';
    miloCapePivot.position.set(0, 0.088, 0.1);
    const miloCape = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.018, 0.48), superRedMat);
    miloCape.position.set(0, 0.02, -0.24);
    miloCape.rotation.x = 0.12;
    const miloCapeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.02, 0.032), superGoldMat);
    miloCapeTrim.position.set(0, -0.012, -0.47);
    miloCapePivot.add(miloCape, miloCapeTrim);
    superBodyGroup.add(miloCapePivot);
    body.add(superBodyGroup);
    this.miloCapePivot = miloCapePivot;
    this.superdogCostumeParts.push(superBodyGroup);

    // Chihuahua apple-dome head
    const head = new THREE.Group();
    head.name = 'm_head';
    head.position.set(0, 0.095, 0.19);
    body.add(head);

    // Sleek crimson Super Milo hero domino eye-mask & golden brow emblem (keeps huge radar ears proud!)
    const superHeadGroup = new THREE.Group();
    superHeadGroup.name = 'Milo_SuperdogHead';
    superHeadGroup.visible = false;
    const maskBand = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.036, 0.042), superRedMat);
    maskBand.position.set(0, 0.088, 0.106);
    const browStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), superGoldMat);
    browStar.position.set(0, 0.126, 0.118);
    superHeadGroup.add(maskBand, browStar);
    head.add(superHeadGroup);
    this.superdogCostumeParts.push(superHeadGroup);

    // Milo laser-eye sockets + blazing crimson glow lenses for Super Milo heat-vision finale!
    const eyeSocketL = new THREE.Object3D();
    eyeSocketL.position.set(0.046, 0.082, 0.138);
    const eyeSocketR = new THREE.Object3D();
    eyeSocketR.position.set(-0.046, 0.082, 0.138);
    head.add(eyeSocketL, eyeSocketR);
    this.miloEyeSocketL = eyeSocketL;
    this.miloEyeSocketR = eyeSocketR;

    const laserGlowGroup = new THREE.Group();
    laserGlowGroup.name = 'Milo_LaserEyeGlow';
    laserGlowGroup.visible = false;
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff1f2 });
    for (const sx of [-1, 1]) {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), laserMat);
      glow.position.set(sx * 0.046, 0.082, 0.128);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), laserCoreMat);
      core.position.set(sx * 0.046, 0.082, 0.145);
      laserGlowGroup.add(glow, core);
    }
    head.add(laserGlowGroup);
    this.miloLaserEyeGlow = laserGlowGroup;

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), merleMat);
    cranium.position.set(0, 0.07, 0.03);
    cranium.castShadow = true;
    head.add(cranium);

    // Sandy-tan cheeks & expressive eyebrows
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), tanMat);
      cheek.position.set(side * 0.058, 0.042, 0.082);
      head.add(cheek);

      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), tanMat);
      brow.position.set(side * 0.042, 0.118, 0.108);
      head.add(brow);

      // Glossy dark espresso eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
      eye.position.set(side * 0.046, 0.082, 0.112);
      head.add(eye);
      this.registerClassicSleepEye(head, side * 0.046, 0.082, 0.116, 0.024, [eye]);
    }

    // Short cute Chihuahua muzzle & nose
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.05, 0.065), tanMat);
    muzzle.position.set(0, 0.044, 0.125);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    nose.position.set(0, 0.056, 0.158);
    head.add(nose);

    // HUGE RADAR CHIHUAHUA EARS!
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.082, 0.145, 0.02);
      ear.rotation.z = -side * 0.52;
      ear.rotation.x = 0.12;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.165, 4), dappleMat);
      outer.scale.set(1.0, 1.0, 0.45);
      outer.position.y = 0.06;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.125, 4), earInnerMat);
      inner.scale.set(1.0, 1.0, 0.4);
      inner.position.set(0, 0.05, 0.012);
      ear.add(outer, inner);
      head.add(ear);
    }

    // Nimble sandy-tan Chihuahua legs
    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.045, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.145, 8), tanMat);
      limb.position.set(0, -0.072, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), whiteMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.145, 0.01);
      leg.add(paw);
    };
    buildLeg('m_legFL', 0.058, 0.12);
    buildLeg('m_legFR', -0.058, 0.12);
    buildLeg('m_legBL', 0.058, -0.12);
    buildLeg('m_legBR', -0.058, -0.12);

    // Perky wagging curved Chihuahua tail
    const tail1 = new THREE.Group();
    tail1.name = 'm_tail1';
    tail1.position.set(0, 0.045, -0.17);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 8), merleMat);
    tMesh1.position.set(0, 0.06, -0.015);
    tMesh1.rotation.x = 0.25;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'm_tail2';
    tail2.position.set(0, 0.11, 0.0);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.09, 8), whiteMat);
    tMesh2.position.set(0, 0.04, 0.015);
    tMesh2.rotation.x = 0.55;
    tail2.add(tMesh2);

    return { mesh: dog, clips: this.buildQuadrupedClips('m', 0.2, 0.46) };
  }
}

export function buildClassicCharacter(characterId: CharacterRigId): BuiltClassicCharacter {
  return new ClassicCharacterBuilder(characterId).build();
}
