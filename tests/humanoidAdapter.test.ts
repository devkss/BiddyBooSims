import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_ASSET_MANIFEST, PROP_ASSET_MANIFEST } from '../src/config/assetManifest';
import { HUMAN_VISITOR_IDS } from '../src/config/castRegistry';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  findStandardHumanoidBones,
  normalizeHumanoidBoneName,
  polishHumanoidMaterial,
} from '../src/render/HumanoidGlbAdapter';
import { synthesizeAvaturnFacialMorphs } from '../src/render/humanoidFacialMorphs';
import {
  findStandardQuadrupedBones,
  normalizeQuadrupedBoneName,
  polishQuadrupedFurMaterial,
} from '../src/render/QuadrupedGlbAdapter';

describe('Humanoid GLB Pilot Adapter (V2.21)', () => {
  it('normalizes Mixamo, ReadyPlayerMe, and Blender/Armature bone names cleanly', () => {
    expect(normalizeHumanoidBoneName('mixamorig:Hips')).toBe('Hips');
    expect(normalizeHumanoidBoneName('mixamorigHips')).toBe('Hips');
    expect(normalizeHumanoidBoneName('mixamorig_RightHand')).toBe('RightHand');
    expect(normalizeHumanoidBoneName('Armature_LeftForeArm')).toBe('LeftForeArm');
    expect(normalizeHumanoidBoneName('LeftUpLeg')).toBe('LeftUpLeg');
    expect(normalizeHumanoidBoneName('pelvis')).toBe('Hips');
    expect(normalizeHumanoidBoneName('LeftUpperArm')).toBe('LeftArm');
    expect(normalizeHumanoidBoneName('RightShin')).toBe('RightLeg');
  });

  it('finds standard humanoid bones inside a hierarchical Three.js skeleton', () => {
    const root = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'mixamorig:Hips';
    const spine = new THREE.Bone();
    spine.name = 'mixamorig:Spine2';
    const head = new THREE.Bone();
    head.name = 'mixamorig:Head';
    const rightHand = new THREE.Bone();
    rightHand.name = 'mixamorig:RightHand';
    const leftUpLeg = new THREE.Bone();
    leftUpLeg.name = 'mixamorig:LeftUpLeg';

    hips.add(spine, leftUpLeg);
    spine.add(head, rightHand);
    root.add(hips);

    const found = findStandardHumanoidBones(root);
    expect(found.Hips).toBe(hips);
    expect(found.Spine2).toBe(spine);
    expect(found.Head).toBe(head);
    expect(found.RightHand).toBe(rightHand);
    expect(found.LeftUpLeg).toBe(leftUpLeg);
  });

  it('configures Kandy Avaturn GLB, Thor costume GLB, and Mixamo + Meshy mocap packs in assetManifest', () => {
    const entry = CHARACTER_ASSET_MANIFEST.kandy;
    expect(entry.glbUrl).toBe('./assets/models/kandy_avaturn.glb');
    expect(entry.animLibraryUrl).toBe('./assets/models/mixamo_anims.glb');
    expect(entry.extraAnimLibraries).toEqual(['./assets/models/kandy_mocap_pack.glb']);
    expect(entry.thorGlbUrl).toBe('./assets/models/kandy_thor.glb');
    expect(entry.scale).toBe(1);
    expect(entry.yOffset).toBe(0);

    const thorTex = new THREE.Texture();
    const thorMat = new THREE.MeshStandardMaterial({ map: thorTex, metalness: 1, roughness: 1 });
    thorMat.name = 'Material_0';
    polishHumanoidMaterial('mesh_0', thorMat);
    expect(thorMat.metalness).toBeLessThanOrEqual(0.25);
    expect(thorMat.emissiveMap).toBe(thorTex);
    expect(thorMat.emissiveIntensity).toBeGreaterThan(0.15);
  });

  it('keeps zero-risk Classic Kandy fallback & 1-click pilot toggle safe in headless Node', () => {
    const rig = new CharacterRig('kandy');
    expect(rig.isGlbPilotEnabled).toBe(true);
    // In headless Node (no window), external GLB is skipped and Classic Kandy remains active
    expect(rig.isGlbPilotReady).toBe(false);
    expect(rig.isGlbPilotActive).toBe(false);

    // Toggling off and on is completely safe even before an external GLB finishes loading
    rig.setGlbPilotEnabled(false);
    expect(rig.isGlbPilotEnabled).toBe(false);
    expect(rig.isGlbPilotActive).toBe(false);

    rig.syncAndUpdate(0.016, { x: 2, y: 0, z: 3 }, 0.4, 'walking', 1.4);
    const headPos = rig.getHeadWorldPosition();
    expect(headPos.y).toBeGreaterThan(1.5);
    expect(headPos.y).toBeLessThan(2.2);

    rig.setGlbPilotEnabled(true);
    expect(rig.isGlbPilotEnabled).toBe(true);
  });

  it('polishes Avaturn skin, hair, and clothing PBR materials without touching glass lenses', () => {
    const tex = new THREE.Texture();

    const skinMat = new THREE.MeshStandardMaterial({ map: tex, metalness: 1, roughness: 1 });
    skinMat.name = 'avaturn_body_material';
    polishHumanoidMaterial('avaturn_body', skinMat);
    expect(skinMat.metalness).toBe(0);
    expect(skinMat.roughness).toBeLessThanOrEqual(0.75);
    expect(skinMat.emissiveMap).toBe(tex);
    expect(skinMat.emissiveIntensity).toBeGreaterThan(0.15);

    const hairMat = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.15, roughness: 0.85 });
    hairMat.name = 'avaturn_hair_0_material';
    polishHumanoidMaterial('avaturn_hair_0', hairMat);
    expect(hairMat.metalness).toBeLessThan(0.05);
    expect(hairMat.emissiveIntensity).toBeGreaterThan(0.1);

    const lensMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.1, roughness: 0 });
    lensMat.name = 'avaturn_glasses_1_material';
    polishHumanoidMaterial('avaturn_glasses_1', lensMat);
    expect(lensMat.emissiveIntensity).toBe(1);
    expect(lensMat.emissiveMap).toBeNull();
  });

  it('normalizes Meshy & Blender quadruped bones and configures Queen Rani 3D GLB cleanly', () => {
    expect(normalizeQuadrupedBoneName('hips')).toBe('hips');
    expect(normalizeQuadrupedBoneName('chest')).toBe('chest');
    expect(normalizeQuadrupedBoneName('spine_03')).toBe('spineUpper');
    expect(normalizeQuadrupedBoneName('neck2')).toBe('neck');
    expect(normalizeQuadrupedBoneName('head')).toBe('head');
    expect(normalizeQuadrupedBoneName('tail_01')).toBe('tailBase');
    expect(normalizeQuadrupedBoneName('frontUprL')).toBe('frontLegL');
    expect(normalizeQuadrupedBoneName('rearLegR_01')).toBe('rearLegR');

    const root = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'hips';
    const chest = new THREE.Bone();
    chest.name = 'chest';
    const head = new THREE.Bone();
    head.name = 'head';
    const frontL = new THREE.Bone();
    frontL.name = 'frontUprL';
    hips.add(chest);
    chest.add(head, frontL);
    root.add(hips);

    const found = findStandardQuadrupedBones(root);
    expect(found.hips).toBe(hips);
    expect(found.chest).toBe(chest);
    expect(found.head).toBe(head);
    expect(found.frontLegL).toBe(frontL);

    expect(CHARACTER_ASSET_MANIFEST.rani.glbUrl).toBe('./assets/models/rani_meshy.glb');
    expect(CHARACTER_ASSET_MANIFEST.raja.glbUrl).toBe('./assets/models/raja_meshy.glb');
    expect(CHARACTER_ASSET_MANIFEST.billie.glbUrl).toBe('./assets/models/billie_meshy.glb');
    expect(CHARACTER_ASSET_MANIFEST.milo.glbUrl).toBe('./assets/models/milo_meshy.glb');
    expect(CHARACTER_ASSET_MANIFEST.ginger.glbUrl).toBe('./assets/models/ginger_meshy.glb');

    expect(CHARACTER_ASSET_MANIFEST.rani.costumeGlbUrl).toBe('./assets/models/rani_goddess.glb');
    expect(CHARACTER_ASSET_MANIFEST.raja.costumeGlbUrl).toBe('./assets/models/raja_speedster.glb');
    expect(CHARACTER_ASSET_MANIFEST.billie.costumeGlbUrl).toBe('./assets/models/billie_commander.glb');
    expect(CHARACTER_ASSET_MANIFEST.milo.costumeGlbUrl).toBe('./assets/models/milo_superdog.glb');
    expect(PROP_ASSET_MANIFEST.mjolnir).toBe('./assets/models/mjolnir_meshy.glb');
    expect(PROP_ASSET_MANIFEST.rani_tiara).toBe('./assets/models/rani_tiara_meshy.glb');

    for (const petId of ['rani', 'raja', 'billie', 'milo', 'ginger'] as const) {
      expect(CHARACTER_ASSET_MANIFEST[petId].scale).toBe(1.2);
    }

    expect(normalizeQuadrupedBoneName('rearUpr.L')).toBe('rearLegL');
    expect(normalizeQuadrupedBoneName('rearUpr.R')).toBe('rearLegR');
    expect(normalizeQuadrupedBoneName('frontUpr.L')).toBe('frontLegL');
    expect(normalizeQuadrupedBoneName('frontUpr.R')).toBe('frontLegR');

    const furTex = new THREE.Texture();
    const furMat = new THREE.MeshStandardMaterial({ map: furTex, metalness: 1, roughness: 1 });
    polishQuadrupedFurMaterial(furMat);
    expect(furMat.metalness).toBe(0);
    expect(furMat.roughness).toBeLessThanOrEqual(0.85);
    expect(furMat.emissiveMap).toBe(furTex);
    expect(furMat.emissiveIntensity).toBeGreaterThan(0.1);

    const costumeMat = new THREE.MeshStandardMaterial({ map: furTex, metalness: 1, roughness: 1 });
    polishQuadrupedFurMaterial(costumeMat, 'raja', true);
    expect(costumeMat.metalness).toBeGreaterThan(0);
    expect(costumeMat.metalness).toBeLessThanOrEqual(0.3);

    const billieFur = new THREE.MeshStandardMaterial({ map: furTex, metalness: 1, roughness: 1 });
    polishQuadrupedFurMaterial(billieFur, 'billie');
    expect(billieFur.emissiveIntensity).toBeGreaterThan(furMat.emissiveIntensity);

    const raniRig = new CharacterRig('rani');
    expect(raniRig.isGlbPilotEnabled).toBe(true);
    expect(raniRig.isGlbPilotReady).toBe(false);
    raniRig.setGlbPilotEnabled(false);
    raniRig.syncAndUpdate(0.016, { x: 1, y: 0, z: 2 }, 0, 'walking', 1.1);
    expect(raniRig.getHeadWorldPosition().y).toBeGreaterThan(0.4);
  });

  it('synthesizes warm Avaturn smile/brow/open facial morphs and Classic Kandy smile without breaking native morphs', () => {
    // Build a synthetic humanoid face/body SkinnedMesh matching Avaturn proportions (-0.935 .. +1.0)
    const verts: number[] = [];
    // Body anchor verts
    for (let i = 0; i < 40; i++) {
      verts.push(0, -0.935 + (i / 39) * 1.934, 0.01);
    }
    // Dense front-face grid covering lips (y~0.80), cheeks (y~0.835), nose tip (z=0.092), and brows (y~0.89)
    for (let ix = -10; ix <= 10; ix++) {
      for (let iy = 0; iy <= 24; iy++) {
        const x = ix * 0.005;
        const y = 0.77 + iy * 0.0055;
        const z = Math.abs(x) < 0.006 && Math.abs(y - 0.83) < 0.01 ? 0.092 : 0.072 - Math.abs(x) * 0.35;
        verts.push(x, y, z);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mesh = new THREE.SkinnedMesh(geom, new THREE.MeshStandardMaterial());

    expect(synthesizeAvaturnFacialMorphs(mesh)).toBe(true);
    expect(mesh.morphTargetDictionary).toEqual({
      mouthSmile: 0,
      mouthOpen: 1,
      effortGrimace: 2,
    });
    expect(mesh.morphTargetInfluences).toHaveLength(3);
    expect(geom.morphTargetsRelative).toBe(true);

    const smileAttr = geom.morphAttributes.position[0];
    const effortAttr = geom.morphAttributes.position[2];
    const posAttr = geom.getAttribute('position');
    let maxCornerDy = 0;
    let maxInnerBrowDy = 0;
    let minOuterBrowDy = 0;
    let minEffortInnerBrowDy = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const x = Math.abs(posAttr.getX(i));
      const y = posAttr.getY(i);
      const dy = smileAttr.getY(i);
      if (Math.abs(x - 0.03) < 0.006 && Math.abs(y - 0.80) < 0.006) {
        maxCornerDy = Math.max(maxCornerDy, dy);
      }
      if (Math.abs(x - 0.015) < 0.006 && Math.abs(y - 0.892) < 0.006) {
        maxInnerBrowDy = Math.max(maxInnerBrowDy, dy);
        minEffortInnerBrowDy = Math.min(minEffortInnerBrowDy, effortAttr.getY(i));
      }
      if (Math.abs(x - 0.045) < 0.006 && Math.abs(y - 0.892) < 0.006) {
        minOuterBrowDy = Math.min(minOuterBrowDy, dy);
      }
    }
    expect(maxCornerDy).toBeGreaterThan(0.008);
    expect(maxInnerBrowDy).toBeGreaterThan(0.005);
    expect(minOuterBrowDy).toBeLessThan(-0.002);
    expect(minEffortInnerBrowDy).toBeLessThan(-0.004);

    // Must be a safe no-op if morph targets already exist!
    expect(synthesizeAvaturnFacialMorphs(mesh)).toBe(false);

    // Classic Kandy includes symmetrical curved smile, exertion brows & breathing mouth
    const kandyRig = new CharacterRig('kandy');
    const classicSmile = kandyRig.root.getObjectByName('Kandy_ClassicSmile');
    expect(classicSmile).toBeTruthy();
    expect(kandyRig.root.getObjectByName('Kandy_ClassicBrowL')).toBeTruthy();
    expect(kandyRig.root.getObjectByName('Kandy_ClassicEffortMouth')).toBeTruthy();
  });

  it('configures all 6 Phase 3 Meshy Mixamo visitors, optimizes GLB sizes (<1.5MB), and calibrates visitor morphs/materials without eyewear warp', () => {
    for (const id of HUMAN_VISITOR_IDS) {
      const entry = CHARACTER_ASSET_MANIFEST[id];
      expect(entry, `assetManifest entry for ${id}`).toBeDefined();
      expect(entry.glbUrl).toBe(`./assets/models/${id}_meshy.glb`);
      expect(entry.animLibraryUrl).toBe('./assets/models/mixamo_anims.glb');
      expect(entry.extraAnimLibraries).toEqual(['./assets/models/kandy_mocap_pack.glb']);

      const diskPath = path.resolve('public', 'assets', 'models', `${id}_meshy.glb`);
      expect(fs.existsSync(diskPath), `${diskPath} exists`).toBe(true);
      const sizeBytes = fs.statSync(diskPath).size;
      expect(sizeBytes).toBeGreaterThan(200 * 1024);
      expect(sizeBytes).toBeLessThan(1.5 * 1024 * 1024);
    }

    // Non-costume Meshy visitor material gets warm low-metalness skin/fabric calibration
    const visitorTex = new THREE.Texture();
    const visitorMat = new THREE.MeshStandardMaterial({ map: visitorTex, metalness: 1, roughness: 1 });
    visitorMat.name = 'Material_0';
    polishHumanoidMaterial('Mesh_0', visitorMat, false);
    expect(visitorMat.metalness).toBeLessThanOrEqual(0.08);
    expect(visitorMat.roughness).toBeGreaterThanOrEqual(0.55);
    expect(visitorMat.emissiveMap).toBe(visitorTex);
    expect(visitorMat.emissive.getHex()).toBe(0xfff5ec);

    // Single-mesh Meshy facial morphs preserve rigid brow/glasses vertices while enabling talking mouthOpen
    const verts: number[] = [];
    for (let i = 0; i < 40; i++) {
      verts.push(0, -0.935 + (i / 39) * 1.934, 0.01);
    }
    for (let ix = -10; ix <= 10; ix++) {
      for (let iy = 0; iy <= 24; iy++) {
        const x = ix * 0.005;
        const y = 0.77 + iy * 0.0055;
        const z = Math.abs(x) < 0.006 && Math.abs(y - 0.83) < 0.01 ? 0.092 : 0.072 - Math.abs(x) * 0.35;
        verts.push(x, y, z);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mesh = new THREE.SkinnedMesh(geom, new THREE.MeshStandardMaterial());

    expect(synthesizeAvaturnFacialMorphs(mesh, { singleMeshMeshy: true })).toBe(true);
    const smileAttr = geom.morphAttributes.position[0];
    const openAttr = geom.morphAttributes.position[1];
    const posAttr = geom.getAttribute('position');
    let maxBrowDy = 0;
    let minOpenDy = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      if (y > 0.875) {
        maxBrowDy = Math.max(maxBrowDy, Math.abs(smileAttr.getY(i)));
      }
      minOpenDy = Math.min(minOpenDy, openAttr.getY(i));
    }
    expect(maxBrowDy).toBe(0);
    expect(minOpenDy).toBeLessThan(-0.008);

    // Phase 3 visitors MUST NOT request Kandy's procedural default overlay glasses
    for (const id of HUMAN_VISITOR_IDS) {
      const rig = new CharacterRig(id, { deferGlbLoad: true });
      expect(rig.root.getObjectByName('GlbKandy_Glasses')).toBeUndefined();
    }
  });
});
