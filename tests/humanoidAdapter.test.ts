import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_ASSET_MANIFEST } from '../src/config/assetManifest';
import { CharacterRig } from '../src/render/CharacterRig';
import {
  findStandardHumanoidBones,
  normalizeHumanoidBoneName,
  polishHumanoidMaterial,
} from '../src/render/HumanoidGlbAdapter';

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

  it('configures Kandy Avaturn GLB & Mixamo animation library in assetManifest', () => {
    const entry = CHARACTER_ASSET_MANIFEST.kandy;
    expect(entry.glbUrl).toBe('./assets/models/kandy_avaturn.glb');
    expect(entry.animLibraryUrl).toBe('./assets/models/mixamo_anims.glb');
    expect(entry.scale).toBe(1);
    expect(entry.yOffset).toBe(0);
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
});
