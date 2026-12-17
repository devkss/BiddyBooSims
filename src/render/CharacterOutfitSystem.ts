import * as THREE from 'three';
import { getHumanOutfitSpec, type HumanOutfitId } from '../config/outfits';

export type OutfitGeometryMask =
  | 'full'
  | 'tshirt'
  | 'hoodie_only_toilet'
  | 'tshirt_only_toilet'
  | 'gym_shorts'
  | 'none';

export interface PartitionedGlbOutfitMesh {
  mesh: THREE.SkinnedMesh;
  originalMaterial: THREE.Material | THREE.Material[];
  lumMap: THREE.CanvasTexture | null;
  topMat: THREE.MeshStandardMaterial;
  bottomMat: THREE.MeshStandardMaterial;
  masks: Record<
    OutfitGeometryMask,
    { index: THREE.BufferAttribute; topCount: number; bottomCount: number }
  >;
}

export interface GlbOutfitAttachments {
  bareForearms: THREE.Group[];
  bareUpperArms: THREE.Group[];
  bareTorso: THREE.Group | null;
  bareNudeThighs: THREE.Group[];
  bareGymShins: THREE.Group[];
  gymShortTrim: THREE.Group[];
  gymShortTrimMat: THREE.MeshStandardMaterial;
  manUtdDetails: THREE.Group | null;
  slippers: THREE.Group[];
  slipperMats: THREE.MeshStandardMaterial[];
  bareFeet: THREE.Group[];
  privacyBlur: THREE.Group | null;
  shoeAltMat: THREE.MeshStandardMaterial;
  originalShoeMats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
}

/**
 * Derives a per-instance luminance-normalized grayscale copy of an Avaturn garment albedo map
 * so tinting `topMat.color` / `bottomMat.color` produces rich, crisp colors (Man Utd Red,
 * White Tee, Stone Chinos, Black/Navy Joggers) while keeping every realistic fold & crease!
 * Owned strictly by the `PartitionedGlbOutfitMesh` and disposed cleanly in `disposeExtraResources()`.
 */
function createNormalizedLuminanceTexture(
  src: THREE.Texture | null | undefined
): THREE.CanvasTexture | null {
  if (!src || typeof document === 'undefined') return null;
  const img = src.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || !('width' in img) || !('height' in img) || !img.width || !img.height) return null;

  try {
    const w = Math.min(512, img.width);
    const h = Math.min(512, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    // Normalize average garment luminance upward toward ~0.88 so light colors (white tee, stone chinos)
    // and vivid reds (Man Utd shirt) stay bright & clean instead of muddy dark brown!
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const lifted = Math.min(255, Math.round(148 + (lum / 255) * 107));
      px[i] = lifted;
      px[i + 1] = lifted;
      px[i + 2] = lifted;
    }
    ctx.putImageData(data, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = src.flipY;
    tex.wrapS = src.wrapS;
    tex.wrapT = src.wrapT;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Partitions Avaturn's merged `avaturn_look_0` `SkinnedMesh` into 5 clean anatomical triangle regions
 * (`upperTorso`, `upperSleeves`, `forearmSleeves`, `upperLegs`, `lowerLegs`) rendered with two
 * independent materials (`topMat` & `bottomMat`) so hoodies, T-shirts, Man Utd matchday kit,
 * joggers, chinos, jeans, gym shorts, and toilet trousers-down all work cleanly with 0 Blender exports!
 */
export function partitionGlbOutfitMesh(mesh: THREE.SkinnedMesh): PartitionedGlbOutfitMesh | null {
  const geom = mesh.geometry;
  const idxAttr = geom.index;
  const posAttr = geom.attributes.position as THREE.BufferAttribute | undefined;
  const skinIdx = geom.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWgt = geom.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!idxAttr || !posAttr || !skinIdx || !skinWgt || !mesh.skeleton) return null;

  const legJoints = new Set<number>();
  const lowerLegJoints = new Set<number>();
  const foreArmJoints = new Set<number>();
  const upperArmJoints = new Set<number>();

  mesh.skeleton.bones.forEach((b, i) => {
    const n = b.name.toLowerCase();
    if (/upleg|thigh/i.test(n)) {
      legJoints.add(i);
    } else if (/leg|foot|toe/i.test(n)) {
      legJoints.add(i);
      lowerLegJoints.add(i);
    } else if (/forearm|hand|thumb|index|middle|ring|pinky/i.test(n)) {
      foreArmJoints.add(i);
    } else if (/arm/i.test(n)) {
      upperArmJoints.add(i);
    }
  });
  if (legJoints.size === 0) return null;

  // Vertex classes:
  // 0 = upperTorso, 1 = upperSleeves, 2 = forearmSleeves, 3 = upperLegs, 4 = lowerLegs
  const vClass = new Uint8Array(posAttr.count);
  const tmpVert = new THREE.Vector3();

  for (let v = 0; v < posAttr.count; v++) {
    let legW = 0;
    let lowerLegW = 0;
    let foreW = 0;
    let upperArmW = 0;
    const jx = [skinIdx.getX(v), skinIdx.getY(v), skinIdx.getZ(v), skinIdx.getW(v)];
    const wx = [skinWgt.getX(v), skinWgt.getY(v), skinWgt.getZ(v), skinWgt.getW(v)];
    for (let k = 0; k < 4; k++) {
      if (legJoints.has(jx[k])) legW += wx[k];
      if (lowerLegJoints.has(jx[k])) lowerLegW += wx[k];
      if (foreArmJoints.has(jx[k])) foreW += wx[k];
      if (upperArmJoints.has(jx[k])) upperArmW += wx[k];
    }

    tmpVert.fromBufferAttribute(posAttr, v);
    mesh.applyBoneTransform(v, tmpVert);

    if (legW > 0.35 || tmpVert.y < 0.87) {
      vClass[v] = lowerLegW > 0.35 || tmpVert.y < 0.52 ? 4 : 3;
    } else if (foreW > 0.32) {
      vClass[v] = 2;
    } else if (upperArmW > 0.35) {
      vClass[v] = 1;
    } else {
      vClass[v] = 0;
    }
  }

  const upperTorsoTris: number[] = [];
  const upperSleeveTris: number[] = [];
  const forearmSleeveTris: number[] = [];
  const upperLegTris: number[] = [];
  const lowerLegTris: number[] = [];

  for (let i = 0; i < idxAttr.count; i += 3) {
    const a = idxAttr.getX(i);
    const b = idxAttr.getX(i + 1);
    const c = idxAttr.getX(i + 2);
    const ca = vClass[a];
    const cb = vClass[b];
    const cc = vClass[c];

    const isLeg = ca >= 3 || cb >= 3 || cc >= 3;
    if (isLeg) {
      if (ca === 4 || cb === 4 || cc === 4) {
        lowerLegTris.push(a, b, c);
      } else {
        upperLegTris.push(a, b, c);
      }
    } else if (ca === 2 || cb === 2 || cc === 2) {
      forearmSleeveTris.push(a, b, c);
    } else if (ca === 1 || cb === 1 || cc === 1) {
      upperSleeveTris.push(a, b, c);
    } else {
      upperTorsoTris.push(a, b, c);
    }
  }

  if (upperTorsoTris.length === 0 || upperLegTris.length + lowerLegTris.length === 0) {
    return null;
  }

  const TypedArr = idxAttr.array instanceof Uint32Array ? Uint32Array : Uint16Array;
  const pack = (topLists: number[][], botLists: number[][]) => {
    const topArr: number[] = [];
    for (const l of topLists) {
      for (let i = 0; i < l.length; i++) topArr.push(l[i]);
    }
    const botArr: number[] = [];
    for (const l of botLists) {
      for (let i = 0; i < l.length; i++) botArr.push(l[i]);
    }
    const combined = new TypedArr(topArr.length + botArr.length);
    combined.set(topArr, 0);
    combined.set(botArr, topArr.length);
    return {
      index: new THREE.BufferAttribute(combined, 1),
      topCount: topArr.length,
      bottomCount: botArr.length,
    };
  };

  const baseMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const srcStd = baseMat instanceof THREE.MeshStandardMaterial ? baseMat : null;
  const lumMap = createNormalizedLuminanceTexture(srcStd?.map ?? null);

  const topMat = new THREE.MeshStandardMaterial({
    color: 0xd5ba94,
    map: lumMap,
    normalMap: srcStd?.normalMap ?? null,
    normalScale: srcStd?.normalScale ? srcStd.normalScale.clone() : new THREE.Vector2(1, 1),
    aoMap: srcStd?.aoMap ?? null,
    aoMapIntensity: srcStd?.aoMapIntensity ?? 1,
    roughness: 0.86,
    metalness: 0.02,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: 0x4f7da6,
    map: lumMap,
    normalMap: srcStd?.normalMap ?? null,
    normalScale: srcStd?.normalScale ? srcStd.normalScale.clone() : new THREE.Vector2(1, 1),
    aoMap: srcStd?.aoMap ?? null,
    aoMapIntensity: srcStd?.aoMapIntensity ?? 1,
    roughness: 0.88,
    metalness: 0.02,
  });

  return {
    mesh,
    originalMaterial: mesh.material,
    lumMap,
    topMat,
    bottomMat,
    masks: {
      full: pack([upperTorsoTris, upperSleeveTris, forearmSleeveTris], [upperLegTris, lowerLegTris]),
      tshirt: pack([upperTorsoTris, upperSleeveTris], [upperLegTris, lowerLegTris]),
      hoodie_only_toilet: pack([upperTorsoTris, upperSleeveTris, forearmSleeveTris], []),
      tshirt_only_toilet: pack([upperTorsoTris, upperSleeveTris], []),
      gym_shorts: pack([], [upperLegTris]),
      none: pack([], []),
    },
  };
}

/**
 * Builds the reusable dense animated 3D Sims Pixel Privacy Blur cloud (36 overlapping frosted
 * mosaic quads tightly wrapping torso & pelvis across 3 staggered vertical tiers + inner core,
 * strictly 0 PointLights) mounted on Hips during shower/nude transitions or Rig Inspector preview!
 */
export function buildSimsPrivacyBlurGroup(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Sims_PrivacyBlur';
  g.visible = false;

  const palette = [0xf2d4ba, 0xe4b896, 0xf8e5d4, 0xd8a37e, 0xf4eee8, 0xc9936d, 0xedd0b6];
  const outerGeo = new THREE.BoxGeometry(0.145, 0.145, 0.022);
  const innerGeo = new THREE.BoxGeometry(0.165, 0.165, 0.024);

  // 3 tightly packed cylindrical mosaic tiers (10 tiles each = 30 tiles) covering hips -> chest
  const tiers = [
    { y: -0.22, r: 0.225, count: 10, phaseOff: 0.0 },
    { y: 0.04, r: 0.235, count: 10, phaseOff: 0.31 },
    { y: 0.30, r: 0.24, count: 10, phaseOff: 0.16 },
  ];
  let idxGlobal = 0;
  for (const tier of tiers) {
    for (let i = 0; i < tier.count; i++) {
      const angle = (i / tier.count) * Math.PI * 2 + tier.phaseOff;
      const mat = new THREE.MeshBasicMaterial({
        color: palette[idxGlobal % palette.length],
        transparent: true,
        opacity: 0.93,
        depthWrite: false,
      });
      const tile = new THREE.Mesh(outerGeo, mat);
      tile.position.set(Math.sin(angle) * tier.r, tier.y, Math.cos(angle) * tier.r);
      tile.rotation.y = angle;
      tile.userData.blurAngle = angle;
      tile.userData.blurRadius = tier.r;
      tile.userData.blurBaseY = tier.y;
      tile.userData.blurPhase = idxGlobal * 0.67;
      g.add(tile);
      idxGlobal++;
    }
  }

  // 6 slightly larger front/back/side inner overlap tiles for seamless 360° Sims modesty!
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const r = 0.185;
    const baseY = i % 2 === 0 ? -0.06 : 0.18;
    const mat = new THREE.MeshBasicMaterial({
      color: palette[(idxGlobal + i) % palette.length],
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const tile = new THREE.Mesh(innerGeo, mat);
    tile.position.set(Math.sin(angle) * r, baseY, Math.cos(angle) * r);
    tile.rotation.y = angle;
    tile.userData.blurAngle = angle;
    tile.userData.blurRadius = r;
    tile.userData.blurBaseY = baseY;
    tile.userData.blurPhase = (idxGlobal + i) * 0.89;
    g.add(tile);
  }
  return g;
}

/** Animates the 36 Sims mosaic tiles with playful stepped ~9 Hz pixel-shimmer & gentle jitter. */
export function updateSimsPrivacyBlurGroup(group: THREE.Group | null, elapsed: number): void {
  if (!group || !group.visible) return;
  // Crisp ~9 Hz stepped shimmer for iconic Sims mosaic charm!
  const stepT = Math.floor(elapsed * 9) / 9;
  const children = group.children;
  for (let i = 0; i < children.length; i++) {
    const tile = children[i];
    const angle = (tile.userData.blurAngle as number) ?? 0;
    const radius = (tile.userData.blurRadius as number) ?? 0.23;
    const baseY = (tile.userData.blurBaseY as number) ?? 0.05;
    const ph = (tile.userData.blurPhase as number) ?? 0;
    const a = angle + Math.sin(stepT * 2.4 + ph) * 0.12;
    const r = radius + Math.cos(stepT * 3.1 + ph) * 0.018;
    tile.position.set(
      Math.sin(a) * r,
      baseY + Math.sin(stepT * 2.9 + ph * 1.3) * 0.032,
      Math.cos(a) * r
    );
    tile.rotation.y = a;
    const sc = 0.92 + 0.18 * Math.abs(Math.sin(stepT * 4.7 + ph));
    tile.scale.set(sc, sc, 1);
  }
}

/**
 * Builds bone-mounted anatomical & wardrobe attachments on a 3D GLB humanoid skeleton:
 * - Seamless tapered bare forearms (for T-shirts & Man Utd shirt)
 * - Sculpted athletic bare torso (LatheGeometry), smooth deltoids/upper arms, bare shins & tailored gym-short cuffs
 * - Man Utd collar trim & gold/red chest crest badge
 * - True floor-flat character-space shearling moccasin slippers & flush ankle bridge for real GLB bare feet
 * - Dense 36-tile animated Sims Privacy Blur
 */
export function buildGlbOutfitAttachments(
  modelRoot: THREE.Object3D,
  bones: Partial<Record<string, THREE.Bone>>,
  builtInShoeMeshes: readonly THREE.Mesh[],
  bareSkinMat: THREE.MeshStandardMaterial
): GlbOutfitAttachments {
  const bareForearms: THREE.Group[] = [];
  const bareUpperArms: THREE.Group[] = [];
  const bareNudeThighs: THREE.Group[] = [];
  const bareGymShins: THREE.Group[] = [];
  const gymShortTrim: THREE.Group[] = [];
  const slippers: THREE.Group[] = [];
  const slipperMats: THREE.MeshStandardMaterial[] = [];
  const bareFeet: THREE.Group[] = [];

  const gymShortTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.86,
    metalness: 0.02,
  });

  const alignToChild = (_bone: THREE.Bone, child: THREE.Bone | undefined, fallbackLen: number) => {
    const len = child ? Math.max(0.14, child.position.length()) : fallbackLen;
    const dir =
      child && child.position.lengthSq() > 0.0001
        ? child.position.clone().normalize()
        : new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return { len, q };
  };

  // 1. Seamless Tapered Bare Forearms (tucked slightly up into short sleeve & cleanly into wrist!)
  for (const [foreKey, handKey] of [
    ['LeftForeArm', 'LeftHand'],
    ['RightForeArm', 'RightHand'],
  ] as const) {
    const fore = bones[foreKey];
    if (!fore) continue;
    const { len, q } = alignToChild(fore, bones[handKey], 0.26);
    const g = new THREE.Group();
    g.name = `GlbKandy_BareForeArm_${foreKey}`;
    g.quaternion.copy(q);
    g.visible = false;
    const totalLen = len + 0.045;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.031, 0.043, totalLen, 16),
      bareSkinMat
    );
    cyl.position.y = len * 0.5 - 0.008;
    cyl.castShadow = true;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), bareSkinMat);
    elbow.position.y = -0.01;
    g.add(cyl, elbow);
    fore.add(g);
    bareForearms.push(g);
  }

  // 2. Smooth Bare Upper Arms (for Shorts-Only Gym Kit & Shower)
  for (const [armKey, foreKey] of [
    ['LeftArm', 'LeftForeArm'],
    ['RightArm', 'RightForeArm'],
  ] as const) {
    const arm = bones[armKey];
    if (!arm) continue;
    const { len, q } = alignToChild(arm, bones[foreKey], 0.28);
    const g = new THREE.Group();
    g.name = `GlbKandy_BareUpperArm_${armKey}`;
    g.quaternion.copy(q);
    g.visible = false;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.043, 0.054, len + 0.04, 16),
      bareSkinMat
    );
    cyl.position.y = len * 0.5;
    cyl.castShadow = true;
    // Softly contoured deltoid cap blending seamlessly into chest yoke
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 14), bareSkinMat);
    shoulder.scale.set(1.06, 1.05, 0.96);
    shoulder.position.y = 0.012;
    g.add(cyl, shoulder);
    arm.add(g);
    bareUpperArms.push(g);
  }

  // 3. Sculpted Athletic Bare Torso (smooth LatheGeometry from waist -> ribcage -> broad pecs -> sloped traps -> neck!)
  let bareTorso: THREE.Group | null = null;
  const spine1 = bones.Spine1 ?? bones.Spine;
  if (spine1) {
    const tg = new THREE.Group();
    tg.name = 'GlbKandy_BareTorso';
    tg.visible = false;

    const torsoProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.02, -0.22),
      new THREE.Vector2(0.148, -0.20),
      new THREE.Vector2(0.142, -0.10),
      new THREE.Vector2(0.148, 0.02),
      new THREE.Vector2(0.165, 0.15),
      new THREE.Vector2(0.172, 0.24),
      new THREE.Vector2(0.162, 0.30),
      new THREE.Vector2(0.112, 0.35),
      new THREE.Vector2(0.068, 0.385),
      new THREE.Vector2(0.062, 0.43),
      new THREE.Vector2(0.01, 0.44),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 24), bareSkinMat);
    torsoMesh.scale.set(1.09, 1.0, 0.72);
    torsoMesh.position.set(0, 0.0, 0.004);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;

    // Soft shoulder-bridge clavicles connecting torso smoothly into LeftArm / RightArm deltoids
    const clavicleL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), bareSkinMat);
    clavicleL.scale.set(1.35, 0.75, 0.85);
    clavicleL.position.set(-0.145, 0.285, 0.0);
    const clavicleR = clavicleL.clone();
    clavicleR.position.x = 0.145;

    tg.add(torsoMesh, clavicleL, clavicleR);
    spine1.add(tg);
    bareTorso = tg;
  }

  // 3b. Clean Bare Upper Thighs for Shower Mode (behind Sims Privacy Blur) + Tailored Gym Shorts Trim!
  if (bones.Hips) {
    const wb = new THREE.Group();
    wb.name = 'GlbKandy_GymShortsWaistband';
    wb.visible = false;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.158, 0.162, 0.065, 22),
      gymShortTrimMat
    );
    band.scale.set(1.11, 1.0, 0.78);
    band.position.set(0, 0.045, 0.004);
    wb.add(band);
    bones.Hips.add(wb);
    gymShortTrim.push(wb);
  }

  for (const [upKey, kneeKey] of [
    ['LeftUpLeg', 'LeftLeg'],
    ['RightUpLeg', 'RightLeg'],
  ] as const) {
    const up = bones[upKey];
    if (!up) continue;
    const { len, q } = alignToChild(up, bones[kneeKey], 0.415);

    const g = new THREE.Group();
    g.name = `GlbKandy_BareNudeThigh_${upKey}`;
    g.quaternion.copy(q);
    g.visible = false;
    const thighCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.082, len + 0.03, 16),
      bareSkinMat
    );
    thighCyl.position.y = len * 0.5;
    thighCyl.castShadow = true;
    g.add(thighCyl);
    up.add(g);
    bareNudeThighs.push(g);

    // Crisp tailored athletic shorts knee-hem cuff eliminating any jagged triangle boundary at the knees!
    const hem = new THREE.Group();
    hem.name = `GlbKandy_GymShortsHem_${upKey}`;
    hem.quaternion.copy(q);
    hem.visible = false;
    const cuffMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.069, 0.074, 0.075, 18),
      gymShortTrimMat
    );
    cuffMesh.position.y = len * 0.85;
    cuffMesh.castShadow = true;
    hem.add(cuffMesh);
    up.add(hem);
    gymShortTrim.push(hem);
  }

  // 4. Clean Bare Shins/Calves for Gym Shorts & Shower (tapered smoothly down to real GLB ankle!)
  for (const [legKey, footKey] of [
    ['LeftLeg', 'LeftFoot'],
    ['RightLeg', 'RightFoot'],
  ] as const) {
    const leg = bones[legKey];
    if (!leg) continue;
    const { len, q } = alignToChild(leg, bones[footKey], 0.43);
    const g = new THREE.Group();
    g.name = `GlbKandy_BareGymShin_${legKey}`;
    g.quaternion.copy(q);
    g.visible = false;
    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.056, len + 0.025, 16),
      bareSkinMat
    );
    calf.position.y = len * 0.5;
    calf.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.057, 14, 12), bareSkinMat);
    knee.position.y = 0.008;
    g.add(calf, knee);
    leg.add(g);
    bareGymShins.push(g);
  }

  // 5. Iconic Man Utd Red Matchday Shirt Collar Trim & Gold/Red Chest Crest Badge
  let manUtdDetails: THREE.Group | null = null;
  const spine2 = bones.Spine2 ?? bones.Spine1;
  if (spine2) {
    const mu = new THREE.Group();
    mu.name = 'GlbKandy_ManUtdKitDetails';
    mu.visible = false;
    const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const crestGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const crestRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 });
    // Crisp white V-neck collar accent
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.014), whiteTrimMat);
    collarL.position.set(-0.032, 0.148, 0.118);
    collarL.rotation.z = -0.45;
    const collarR = collarL.clone();
    collarR.position.x = 0.032;
    collarR.rotation.z = 0.45;
    // Left-chest Man Utd shield crest!
    const crestOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.02, 0.008, 12),
      crestGoldMat
    );
    crestOuter.rotation.x = Math.PI / 2;
    crestOuter.position.set(0.072, 0.078, 0.132);
    const crestInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.014, 0.01, 10),
      crestRedMat
    );
    crestInner.rotation.x = Math.PI / 2;
    crestInner.position.set(0.072, 0.078, 0.134);
    // Clean white sponsor bar across mid-chest for instant football shirt silhouette!
    const sponsorBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.008), whiteTrimMat);
    sponsorBar.position.set(0, 0.015, 0.142);
    mu.add(collarL, collarR, crestOuter, crestInner, sponsorBar);
    spine2.add(mu);
    manUtdDetails = mu;
  }

  // 6. True Floor-Flat Character-Space Shearling Slippers & Seamless Barefoot Ankle Collar
  // Compute bind-pose world transforms so slippers align DEAD-FLAT on the carpet (+Y up, +Z forward!)
  // regardless of Mixamo/Avaturn's 55° pitched `LeftFoot`/`RightFoot` bone axes!
  modelRoot.updateMatrixWorld(true);
  const rootWorldQuat = modelRoot.getWorldQuaternion(new THREE.Quaternion());
  const rootWorldPos = modelRoot.getWorldPosition(new THREE.Vector3());
  const rootWorldScale = modelRoot.getWorldScale(new THREE.Vector3());
  const scaleY = Math.max(0.1, rootWorldScale.y);

  const fleeceCuffMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.94 });
  const slipperSoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  for (const footKey of ['LeftFoot', 'RightFoot'] as const) {
    const foot = bones[footKey];
    if (!foot) continue;

    const footWorldQuat = foot.getWorldQuaternion(new THREE.Quaternion());
    const footWorldPos = foot.getWorldPosition(new THREE.Vector3());
    const footToCharQuat = footWorldQuat.clone().invert().multiply(rootWorldQuat);
    // Height of ankle bone above the ground in model-local units (typically ~0.08–0.11m)
    const ankleHeight = Math.max(0.055, Math.min(0.13, (footWorldPos.y - rootWorldPos.y) / scaleY));
    const soleY = -ankleHeight + 0.01;

    const slipMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    slipperMats.push(slipMat);

    // Plush flat-soled moccasin slipper wrapping cleanly over Kandy's real GLB foot!
    const sg = new THREE.Group();
    sg.name = `GlbKandy_Slipper_${footKey}`;
    sg.quaternion.copy(footToCharQuat);
    sg.visible = false;

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.02, 0.275), slipperSoleMat);
    sole.position.set(0, soleY, 0.068);
    sole.castShadow = true;

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.064, 0.255), slipMat);
    upper.position.set(0, soleY + 0.04, 0.065);
    upper.castShadow = true;

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.057, 14, 10), slipMat);
    toeCap.scale.set(1.0, 0.56, 1.05);
    toeCap.position.set(0, soleY + 0.036, 0.185);
    toeCap.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.02, 10, 16), fleeceCuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, soleY + 0.072, 0.008);

    sg.add(sole, upper, toeCap, cuff);
    foot.add(sg);
    slippers.push(sg);

    // Barefoot mode: Avaturn's built-in `avaturn_body` already contains real sculpted bare feet
    // underneath the hidden shoe meshes — add ONLY a subtle flush ankle collar joining `bareGymShins`!
    const bf = new THREE.Group();
    bf.name = `GlbKandy_BareFoot_${footKey}`;
    bf.quaternion.copy(footToCharQuat);
    bf.visible = false;
    const ankleJoin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.037, 0.039, 0.045, 14),
      bareSkinMat
    );
    ankleJoin.position.set(0, -0.012, 0.0);
    bf.add(ankleJoin);
    foot.add(bf);
    bareFeet.push(bf);
  }

  // 7. Dense Animated 36-Tile Sims 3D Pixel Privacy Blur mounted on Hips
  let privacyBlur: THREE.Group | null = null;
  if (bones.Hips) {
    privacyBlur = buildSimsPrivacyBlurGroup();
    bones.Hips.add(privacyBlur);
  }

  const originalShoeMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  for (const sm of builtInShoeMeshes) {
    originalShoeMats.set(sm, sm.material);
  }
  const shoeAltMat = new THREE.MeshStandardMaterial({
    color: 0x4a3122,
    roughness: 0.42,
    metalness: 0.08,
  });

  return {
    bareForearms,
    bareUpperArms,
    bareTorso,
    bareNudeThighs,
    bareGymShins,
    gymShortTrim,
    gymShortTrimMat,
    manUtdDetails,
    slippers,
    slipperMats,
    bareFeet,
    privacyBlur,
    shoeAltMat,
    originalShoeMats,
  };
}

/**
 * Applies a `HumanOutfitId` (+ `trousersDown` & `privacyBlur` flags) cleanly to a 3D GLB humanoid!
 * Runs only when state changes (zero per-frame geometry allocation!).
 */
export function applyGlbHumanOutfitState(
  partitioned: PartitionedGlbOutfitMesh | null,
  attachments: GlbOutfitAttachments | null,
  builtInShoeMeshes: readonly THREE.Mesh[],
  outfitId: HumanOutfitId,
  trousersDown: boolean,
  privacyBlur: boolean,
  isThorCostume: boolean
): void {
  const spec = getHumanOutfitSpec(outfitId);
  const effectiveBlur = !isThorCostume && (privacyBlur || Boolean(spec.requiresPrivacyBlur));

  if (attachments?.privacyBlur) {
    attachments.privacyBlur.visible = effectiveBlur;
  }

  if (isThorCostume) {
    // Thor full-costume model owns all meshes; hide casual bare overlays cleanly!
    if (attachments) {
      for (const f of attachments.bareForearms) f.visible = false;
      for (const u of attachments.bareUpperArms) u.visible = false;
      if (attachments.bareTorso) attachments.bareTorso.visible = false;
      for (const nt of attachments.bareNudeThighs) nt.visible = false;
      for (const s of attachments.bareGymShins) s.visible = false;
      for (const gt of attachments.gymShortTrim) gt.visible = false;
      if (attachments.manUtdDetails) attachments.manUtdDetails.visible = false;
      for (const sl of attachments.slippers) sl.visible = false;
      for (const bf of attachments.bareFeet) bf.visible = false;
    }
    return;
  }

  if (partitioned) {
    const isShortSleeve = spec.topKind === 'tshirt' || spec.topKind === 'man_utd_shirt';
    const isBareChest = spec.topKind === 'bare_chest';
    const isBareNude = spec.bottomKind === 'bare_nude';
    const isGymShorts = spec.bottomKind === 'gym_shorts';

    let maskKey: OutfitGeometryMask = 'full';
    if (isBareChest && isBareNude) {
      maskKey = 'none';
    } else if (isBareChest && isGymShorts) {
      maskKey = trousersDown ? 'none' : 'gym_shorts';
    } else if (trousersDown) {
      maskKey = isShortSleeve ? 'tshirt_only_toilet' : 'hoodie_only_toilet';
    } else if (isShortSleeve) {
      maskKey = 'tshirt';
    } else {
      maskKey = 'full';
    }

    const chosen = partitioned.masks[maskKey];
    const geom = partitioned.mesh.geometry;
    if (chosen.index.count === 0) {
      partitioned.mesh.visible = false;
    } else {
      partitioned.mesh.visible = true;
      geom.setIndex(chosen.index);
      geom.clearGroups();
      if (
        spec.useOriginalGlbMaterial &&
        (maskKey === 'full' || maskKey === 'hoodie_only_toilet')
      ) {
        partitioned.mesh.material = partitioned.originalMaterial;
      } else {
        partitioned.topMat.color.setHex(spec.topHex);
        partitioned.bottomMat.color.setHex(spec.bottomHex);
        partitioned.topMat.roughness = spec.topKind === 'man_utd_shirt' ? 0.62 : 0.86;
        partitioned.bottomMat.roughness = spec.bottomKind === 'chinos' ? 0.78 : 0.88;
        if (chosen.topCount > 0) {
          geom.addGroup(0, chosen.topCount, 0);
        }
        if (chosen.bottomCount > 0) {
          geom.addGroup(chosen.topCount, chosen.bottomCount, 1);
        }
        partitioned.mesh.material = [partitioned.topMat, partitioned.bottomMat];
      }
    }
  }

  if (attachments) {
    const showBareForearms =
      spec.topKind === 'tshirt' ||
      spec.topKind === 'man_utd_shirt' ||
      spec.topKind === 'bare_chest';
    const showBareUpper = spec.topKind === 'bare_chest';
    const isBareNude = spec.bottomKind === 'bare_nude';
    const isGymShorts = spec.bottomKind === 'gym_shorts';
    const showNudeThighs = isBareNude;
    const showGymShins =
      isBareNude || (!trousersDown && isGymShorts);
    const showGymTrim = !trousersDown && isGymShorts;

    for (const f of attachments.bareForearms) f.visible = showBareForearms;
    for (const u of attachments.bareUpperArms) u.visible = showBareUpper;
    if (attachments.bareTorso) attachments.bareTorso.visible = showBareUpper;
    for (const nt of attachments.bareNudeThighs) nt.visible = showNudeThighs;
    for (const s of attachments.bareGymShins) s.visible = showGymShins;
    attachments.gymShortTrimMat.color.setHex(spec.bottomHex);
    for (const gt of attachments.gymShortTrim) gt.visible = showGymTrim;
    if (attachments.manUtdDetails) {
      attachments.manUtdDetails.visible = spec.topKind === 'man_utd_shirt';
    }

    const showBuiltInShoes =
      spec.footwearKind === 'trainers' || spec.footwearKind === 'shoes';
    for (const sm of builtInShoeMeshes) {
      sm.visible = showBuiltInShoes;
      if (showBuiltInShoes) {
        if (spec.footwearKind === 'shoes') {
          attachments.shoeAltMat.color.setHex(spec.footwearHex);
          sm.material = attachments.shoeAltMat;
        } else {
          const orig = attachments.originalShoeMats.get(sm);
          if (orig) sm.material = orig;
        }
      }
    }
    for (const sl of attachments.slippers) {
      sl.visible = spec.footwearKind === 'slippers';
    }
    for (const smat of attachments.slipperMats) {
      smat.color.setHex(spec.footwearHex);
    }
    for (const bf of attachments.bareFeet) {
      bf.visible = spec.footwearKind === 'barefoot';
    }
  }
}
