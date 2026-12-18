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
  shortSleeveCuffs: THREE.Group[];
  shortSleeveCuffMat: THREE.MeshStandardMaterial;
  tshirtCollar: THREE.Group | null;
  tshirtCollarMat: THREE.MeshStandardMaterial;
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
 * Partitions Avaturn's merged `avaturn_look_0` `SkinnedMesh` into clean anatomical triangle regions
 * (`upperTorso`, `hood`, `upperSleeves`, `forearmSleeves`, `upperLegs`, `lowerLegs`) using
 * **topological connected-component analysis (Union-Find)** so separate garment panels (hoodie body,
 * hoodie waist ribbing, hoodie hood, sleeves, wrist cuffs, and trouser leg/hip panels) NEVER bleed
 * across the waist seam — eliminating any jagged/V-triangle "underpants on the outside" artifact!
 * Falls back gracefully to per-vertex bone-weight splitting on single-component synthetic test meshes.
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
  const neckJoints = new Set<number>();

  mesh.skeleton.bones.forEach((b, i) => {
    const n = b.name.toLowerCase();
    if (/upleg|thigh/i.test(n)) {
      legJoints.add(i);
    } else if (/leg|foot|toe/i.test(n)) {
      legJoints.add(i);
      lowerLegJoints.add(i);
    } else if (/forearm|hand|thumb|index|middle|ring|pinky/i.test(n)) {
      foreArmJoints.add(i);
    } else if (/arm|shoulder/i.test(n)) {
      upperArmJoints.add(i);
    } else if (/neck|head/i.test(n)) {
      neckJoints.add(i);
    }
  });
  if (legJoints.size === 0) return null;

  const vCount = posAttr.count;
  const vLegW = new Float32Array(vCount);
  const vLowerLegW = new Float32Array(vCount);
  const vForeW = new Float32Array(vCount);
  const vUpperArmW = new Float32Array(vCount);
  const vNeckW = new Float32Array(vCount);
  const vWorldY = new Float32Array(vCount);
  const vBindX = new Float32Array(vCount);
  const vBindY = new Float32Array(vCount);

  const tmpVert = new THREE.Vector3();
  let globalMinBindY = Infinity;
  let globalMaxBindY = -Infinity;

  for (let v = 0; v < vCount; v++) {
    let legW = 0;
    let lowerLegW = 0;
    let foreW = 0;
    let upperArmW = 0;
    let neckW = 0;
    const jx = [skinIdx.getX(v), skinIdx.getY(v), skinIdx.getZ(v), skinIdx.getW(v)];
    const wx = [skinWgt.getX(v), skinWgt.getY(v), skinWgt.getZ(v), skinWgt.getW(v)];
    for (let k = 0; k < 4; k++) {
      if (legJoints.has(jx[k])) legW += wx[k];
      if (lowerLegJoints.has(jx[k])) lowerLegW += wx[k];
      if (foreArmJoints.has(jx[k])) foreW += wx[k];
      if (upperArmJoints.has(jx[k])) upperArmW += wx[k];
      if (neckJoints.has(jx[k])) neckW += wx[k];
    }
    vLegW[v] = legW;
    vLowerLegW[v] = lowerLegW;
    vForeW[v] = foreW;
    vUpperArmW[v] = upperArmW;
    vNeckW[v] = neckW;

    const bx = posAttr.getX(v);
    const by = posAttr.getY(v);
    vBindX[v] = bx;
    vBindY[v] = by;
    if (by < globalMinBindY) globalMinBindY = by;
    if (by > globalMaxBindY) globalMaxBindY = by;

    tmpVert.fromBufferAttribute(posAttr, v);
    mesh.applyBoneTransform(v, tmpVert);
    vWorldY[v] = tmpVert.y;
  }

  // Build topological connected components via Union-Find across triangle indices
  const parent = new Int32Array(vCount);
  for (let i = 0; i < vCount; i++) parent[i] = i;
  const findRoot = (a: number): number => {
    let r = a;
    while (parent[r] !== r) r = parent[r];
    let cur = a;
    while (parent[cur] !== r) {
      const next = parent[cur];
      parent[cur] = r;
      cur = next;
    }
    return r;
  };
  const unite = (a: number, b: number) => {
    const ra = findRoot(a);
    const rb = findRoot(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let i = 0; i < idxAttr.count; i += 3) {
    const a = idxAttr.getX(i);
    const b = idxAttr.getX(i + 1);
    const c = idxAttr.getX(i + 2);
    unite(a, b);
    unite(b, c);
  }

  interface CompStats {
    verts: number;
    legVerts: number;
    armVerts: number;
    foreOnlyVerts: number;
    neckVerts: number;
    minBindY: number;
    maxBindY: number;
    minAbsBindX: number;
    maxAbsBindX: number;
  }
  const comps = new Map<number, CompStats>();
  for (let v = 0; v < vCount; v++) {
    const r = findRoot(v);
    let st = comps.get(r);
    if (!st) {
      st = {
        verts: 0,
        legVerts: 0,
        armVerts: 0,
        foreOnlyVerts: 0,
        neckVerts: 0,
        minBindY: Infinity,
        maxBindY: -Infinity,
        minAbsBindX: Infinity,
        maxAbsBindX: 0,
      };
      comps.set(r, st);
    }
    st.verts++;
    if (vLegW[v] > 0.35) st.legVerts++;
    if (vUpperArmW[v] + vForeW[v] > 0.35) st.armVerts++;
    if (vForeW[v] > 0.6) st.foreOnlyVerts++;
    if (vNeckW[v] > 0.15) st.neckVerts++;
    if (vBindY[v] < st.minBindY) st.minBindY = vBindY[v];
    if (vBindY[v] > st.maxBindY) st.maxBindY = vBindY[v];
    const ax = Math.abs(vBindX[v]);
    if (ax < st.minAbsBindX) st.minAbsBindX = ax;
    if (ax > st.maxAbsBindX) st.maxAbsBindX = ax;
  }

  const upperTorsoTris: number[] = [];
  const hoodTris: number[] = [];
  const upperSleeveTris: number[] = [];
  const forearmSleeveTris: number[] = [];
  const upperLegTris: number[] = [];
  const lowerLegTris: number[] = [];

  const bindSpanY = Math.max(0.5, globalMaxBindY - globalMinBindY);
  const useMultiComponentSplit = comps.size >= 4;

  if (useMultiComponentSplit) {
    // Classify every whole garment panel cleanly (zero waist-seam bleed!)
    // Component kinds: 'trouser' | 'sleeve' | 'wrist_cuff' | 'hood' | 'torso'
    type CompKind = 'trouser' | 'sleeve' | 'wrist_cuff' | 'hood' | 'torso';
    const compKind = new Map<number, CompKind>();
    let trouserMaxBindY = -Infinity;
    let trouserMinBindY = Infinity;

    for (const [r, st] of comps.entries()) {
      const legFrac = st.legVerts / Math.max(1, st.verts);
      const armFrac = st.armVerts / Math.max(1, st.verts);
      const foreFrac = st.foreOnlyVerts / Math.max(1, st.verts);

      if (legFrac >= 0.55) {
        compKind.set(r, 'trouser');
        if (st.maxBindY > trouserMaxBindY) trouserMaxBindY = st.maxBindY;
        if (st.minBindY < trouserMinBindY) trouserMinBindY = st.minBindY;
      } else if (armFrac >= 0.55) {
        compKind.set(r, foreFrac >= 0.8 ? 'wrist_cuff' : 'sleeve');
      } else if (st.neckVerts >= 5 && st.minBindY > globalMaxBindY - bindSpanY * 0.22) {
        compKind.set(r, 'hood');
      } else {
        compKind.set(r, 'torso');
      }
    }

    // Horizontal knee-cut threshold on trouser components (keeps ~44% upper-thigh/waist intact for athletic shorts!)
    const trouserSpanY = Math.max(0.2, trouserMaxBindY - trouserMinBindY);
    const gymShortsCutBindY = trouserMaxBindY - trouserSpanY * 0.44;

    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      const b = idxAttr.getX(i + 1);
      const c = idxAttr.getX(i + 2);
      const root = findRoot(a);
      const kind = compKind.get(root) ?? 'torso';

      if (kind === 'trouser') {
        const st = comps.get(root)!;
        const avgY = (vBindY[a] + vBindY[b] + vBindY[c]) / 3;
        // Ankle hems sit near trouserMinBindY; cut main leg panels cleanly horizontally at `gymShortsCutBindY`
        if (st.maxBindY < gymShortsCutBindY || avgY < gymShortsCutBindY) {
          lowerLegTris.push(a, b, c);
        } else {
          upperLegTris.push(a, b, c);
        }
      } else if (kind === 'wrist_cuff') {
        forearmSleeveTris.push(a, b, c);
      } else if (kind === 'sleeve') {
        // Perpendicular cut along T-pose arm length (~42% past shoulder -> crisp mid-bicep short sleeve!)
        const st = comps.get(root)!;
        const armSpanX = Math.max(0.15, st.maxAbsBindX - st.minAbsBindX);
        const shortSleeveCutX = st.minAbsBindX + armSpanX * 0.41;
        const avgAbsX = (Math.abs(vBindX[a]) + Math.abs(vBindX[b]) + Math.abs(vBindX[c])) / 3;
        if (avgAbsX > shortSleeveCutX) {
          forearmSleeveTris.push(a, b, c);
        } else {
          upperSleeveTris.push(a, b, c);
        }
      } else if (kind === 'hood') {
        hoodTris.push(a, b, c);
      } else {
        upperTorsoTris.push(a, b, c);
      }
    }
  } else {
    // Graceful fallback for single-component synthetic unit-test meshes
    const vClass = new Uint8Array(vCount);
    for (let v = 0; v < vCount; v++) {
      if (vLegW[v] > 0.35 || vWorldY[v] < 0.87) {
        vClass[v] = vLowerLegW[v] > 0.35 || vWorldY[v] < 0.52 ? 4 : 3;
      } else if (vForeW[v] > 0.32) {
        vClass[v] = 2;
      } else if (vUpperArmW[v] > 0.35) {
        vClass[v] = 1;
      } else {
        vClass[v] = 0;
      }
    }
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
      full: pack(
        [upperTorsoTris, hoodTris, upperSleeveTris, forearmSleeveTris],
        [upperLegTris, lowerLegTris]
      ),
      tshirt: pack([upperTorsoTris, upperSleeveTris], [upperLegTris, lowerLegTris]),
      hoodie_only_toilet: pack([upperTorsoTris, hoodTris, upperSleeveTris, forearmSleeveTris], []),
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
  const shortSleeveCuffs: THREE.Group[] = [];
  const slippers: THREE.Group[] = [];
  const slipperMats: THREE.MeshStandardMaterial[] = [];
  const bareFeet: THREE.Group[] = [];

  const gymShortTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.86,
    metalness: 0.02,
  });
  const shortSleeveCuffMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.78,
    metalness: 0.02,
  });
  const tshirtCollarMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.72,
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

  modelRoot.updateMatrixWorld(true);
  const rootWorldQuat = modelRoot.getWorldQuaternion(new THREE.Quaternion());
  const rootWorldPos = modelRoot.getWorldPosition(new THREE.Vector3());
  const rootWorldScale = modelRoot.getWorldScale(new THREE.Vector3());
  const scaleY = Math.max(0.1, rootWorldScale.y);

  // 1. Seamless Sculpted Bare Forearms (starts cleanly at elbow — zero rear-elbow ledge — & tapers into wrist!)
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
    const foreProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.041, -0.010),
      new THREE.Vector2(0.042, 0.004),
      new THREE.Vector2(0.043, len * 0.14),
      new THREE.Vector2(0.041, len * 0.36),
      new THREE.Vector2(0.035, len * 0.68),
      new THREE.Vector2(0.031, len * 0.94),
      new THREE.Vector2(0.030, len + 0.018),
    ];
    const forearmMesh = new THREE.Mesh(new THREE.LatheGeometry(foreProfile, 18), bareSkinMat);
    forearmMesh.castShadow = true;
    forearmMesh.receiveShadow = true;
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.041, 14, 12), bareSkinMat);
    elbowCap.position.y = 0.0;
    g.add(forearmMesh, elbowCap);
    fore.add(g);
    bareForearms.push(g);
  }

  // 2. Smooth Sculpted Bare Upper Arms (for Shorts-Only Gym Kit & Shower) + Fitted Short-Sleeve Hem Cuff (for Tees & Man Utd!)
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
    const upperProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.052, -0.014),
      new THREE.Vector2(0.053, len * 0.16),
      new THREE.Vector2(0.049, len * 0.45),
      new THREE.Vector2(0.044, len * 0.78),
      new THREE.Vector2(0.041, len - 0.002),
      new THREE.Vector2(0.041, len + 0.008),
    ];
    const upperMesh = new THREE.Mesh(new THREE.LatheGeometry(upperProfile, 18), bareSkinMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    // Recessed smooth deltoid cap merging invisibly inside the Spine2 shoulder yoke!
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 14), bareSkinMat);
    shoulder.scale.set(0.95, 1.05, 0.92);
    shoulder.position.y = -0.006;
    g.add(upperMesh, shoulder);
    arm.add(g);
    bareUpperArms.push(g);

    // Fitted short-sleeve hem cuff band & smooth lower bare bicep bridge for T-shirts / Man Utd shirt!
    const cuffG = new THREE.Group();
    cuffG.name = `GlbKandy_ShortSleeveCuff_${armKey}`;
    cuffG.quaternion.copy(q);
    cuffG.visible = false;
    const sleeveCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.051, 0.054, 0.042, 18),
      shortSleeveCuffMat
    );
    sleeveCuff.position.y = len * 0.61;
    sleeveCuff.castShadow = true;
    // Smooth bare lower bicep emerging flush from under the short sleeve into the elbow!
    const lowerBicep = new THREE.Mesh(
      new THREE.CylinderGeometry(0.041, 0.045, len * 0.46, 18),
      bareSkinMat
    );
    lowerBicep.position.y = len * 0.80;
    lowerBicep.castShadow = true;
    cuffG.add(sleeveCuff, lowerBicep);
    arm.add(cuffG);
    shortSleeveCuffs.push(cuffG);
  }

  // 3. Sculpted Athletic Bare Torso + Exact Bind-Pose Shoulder Yoke & Trapezius Bridge (zero mannequin shoulder gap!)
  let bareTorso: THREE.Group | null = null;
  const spine1 = bones.Spine1 ?? bones.Spine;
  if (spine1) {
    const tg = new THREE.Group();
    tg.name = 'GlbKandy_BareTorso';
    tg.visible = false;

    const torsoProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.02, -0.22),
      new THREE.Vector2(0.148, -0.20),
      new THREE.Vector2(0.145, -0.10),
      new THREE.Vector2(0.150, 0.02),
      new THREE.Vector2(0.166, 0.14),
      new THREE.Vector2(0.176, 0.24),
      new THREE.Vector2(0.172, 0.305),
      new THREE.Vector2(0.136, 0.352),
      new THREE.Vector2(0.072, 0.392),
      new THREE.Vector2(0.062, 0.435),
      new THREE.Vector2(0.01, 0.445),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 24), bareSkinMat);
    torsoMesh.scale.set(1.10, 1.0, 0.72);
    torsoMesh.position.set(0, 0.0, 0.004);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    tg.add(torsoMesh);
    spine1.add(tg);
    bareTorso = tg;
  }

  // Sculpted upper-chest shoulder yoke & trapezius on Spine2 anchored to exact bind-pose LeftArm / RightArm sockets!
  const spine2 = bones.Spine2 ?? bones.Spine1;
  if (spine2) {
    const leftArmW = bones.LeftArm?.getWorldPosition(new THREE.Vector3());
    const rightArmW = bones.RightArm?.getWorldPosition(new THREE.Vector3());
    const neckW = bones.Neck?.getWorldPosition(new THREE.Vector3());
    const leftLocal = leftArmW ? spine2.worldToLocal(leftArmW.clone()) : new THREE.Vector3(0.17, 0.15, 0);
    const rightLocal = rightArmW ? spine2.worldToLocal(rightArmW.clone()) : new THREE.Vector3(-0.17, 0.15, 0);
    const neckLocal = neckW ? spine2.worldToLocal(neckW.clone()) : new THREE.Vector3(0, 0.21, 0.005);
    const shoulderSpan = THREE.MathUtils.clamp(Math.abs(leftLocal.x - rightLocal.x), 0.22, 0.44);
    const shoulderY = THREE.MathUtils.clamp((leftLocal.y + rightLocal.y) * 0.5, 0.05, 0.24);
    const shoulderZ = THREE.MathUtils.clamp((leftLocal.z + rightLocal.z) * 0.5, -0.04, 0.04);

    const yokeG = new THREE.Group();
    yokeG.name = 'GlbKandy_BareShoulderYoke';
    yokeG.visible = false;
    // Broad horizontal capsule bridging left deltoid -> upper chest -> right deltoid with zero seam!
    const yokeBar = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.058, Math.max(0.08, shoulderSpan - 0.03), 10, 18),
      bareSkinMat
    );
    yokeBar.rotation.z = Math.PI / 2;
    yokeBar.scale.set(1.0, 1.0, 0.88);
    yokeBar.position.set(0, shoulderY - 0.012, shoulderZ + 0.004);
    yokeBar.castShadow = true;

    // Smooth upper-back & sloped trapezius blend connecting shoulders into base of Neck
    const traps = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, Math.max(0.13, shoulderSpan * 0.46), 0.085, 20),
      bareSkinMat
    );
    traps.scale.set(1.06, 1.0, 0.64);
    traps.position.set(0, Math.min(neckLocal.y - 0.015, shoulderY + 0.032), shoulderZ + 0.002);
    traps.castShadow = true;

    yokeG.add(yokeBar, traps);
    spine2.add(yokeG);
    bareUpperArms.push(yokeG);
  }

  // 3b. Clean Bare Upper Thighs for Shower Mode (behind Sims Privacy Blur) + Tailored Gym Shorts Trim!
  if (bones.Hips) {
    const wb = new THREE.Group();
    wb.name = 'GlbKandy_GymShortsWaistband';
    wb.visible = false;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.160, 0.164, 0.072, 22),
      gymShortTrimMat
    );
    band.scale.set(1.10, 1.0, 0.79);
    band.position.set(0, 0.052, 0.004);
    // Clean athletic white drawstring tie centered at front of gym shorts waistband
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const cordL = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.055, 6), cordMat);
    cordL.position.set(-0.014, 0.025, 0.128);
    cordL.rotation.z = 0.22;
    const cordR = cordL.clone();
    cordR.position.x = 0.014;
    cordR.rotation.z = -0.22;
    wb.add(band, cordL, cordR);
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

  // 4. Single-Piece Sculpted Athletic Bare Shins/Calves for Gym Shorts & Shower (zero knee seam!)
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
    const legProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.055, -0.048),
      new THREE.Vector2(0.053, 0.005),
      new THREE.Vector2(0.052, len * 0.12),
      new THREE.Vector2(0.056, len * 0.28),
      new THREE.Vector2(0.049, len * 0.50),
      new THREE.Vector2(0.041, len * 0.74),
      new THREE.Vector2(0.036, len * 0.96),
      new THREE.Vector2(0.036, len + 0.018),
    ];
    const calfMesh = new THREE.Mesh(new THREE.LatheGeometry(legProfile, 20), bareSkinMat);
    calfMesh.castShadow = true;
    calfMesh.receiveShadow = true;
    g.add(calfMesh);
    leg.add(g);
    bareGymShins.push(g);
  }

  // 5. Sleek Fitted Crew-Neck Collar Ring (exact live Neck base — zero back poke-through!) + Man Utd Crest & Sponsor Bar
  let tshirtCollar: THREE.Group | null = null;
  let manUtdDetails: THREE.Group | null = null;
  if (spine2) {
    const neckW = bones.Neck?.getWorldPosition(new THREE.Vector3());
    const neckLocal = neckW ? spine2.worldToLocal(neckW.clone()) : new THREE.Vector3(0, 0.21, 0.005);
    const collarY = THREE.MathUtils.clamp(neckLocal.y - 0.022, 0.165, 0.225);
    const collarZ = THREE.MathUtils.clamp(neckLocal.z + 0.014, -0.01, 0.035);

    const cg = new THREE.Group();
    cg.name = 'GlbKandy_TshirtCollar';
    cg.visible = false;
    const collarRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.010, 10, 24),
      tshirtCollarMat
    );
    collarRing.rotation.x = Math.PI / 2 + 0.10;
    collarRing.scale.set(1.08, 1.0, 1.0);
    collarRing.position.set(0, collarY, collarZ);
    cg.add(collarRing);
    spine2.add(cg);
    tshirtCollar = cg;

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
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.016, 0.012), whiteTrimMat);
    collarL.position.set(-0.030, 0.148, 0.114);
    collarL.rotation.z = -0.44;
    const collarR = collarL.clone();
    collarR.position.x = 0.030;
    collarR.rotation.z = 0.44;
    // Left-chest Man Utd shield crest!
    const crestOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.019, 0.008, 12),
      crestGoldMat
    );
    crestOuter.rotation.x = Math.PI / 2;
    crestOuter.position.set(0.070, 0.078, 0.128);
    const crestInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.013, 0.01, 10),
      crestRedMat
    );
    crestInner.rotation.x = Math.PI / 2;
    crestInner.position.set(0.070, 0.078, 0.130);
    // Clean white sponsor bar across mid-chest for instant football shirt silhouette!
    const sponsorBar = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.020, 0.008), whiteTrimMat);
    sponsorBar.position.set(0, 0.015, 0.138);
    mu.add(collarL, collarR, crestOuter, crestInner, sponsorBar);
    spine2.add(mu);
    manUtdDetails = mu;
  }

  // 6. True Floor-Flat Character-Space Shearling Slippers & Organic Sculpted Bare Feet
  // (Aligns DEAD-FLAT on the floor (+Y up, +Z forward) regardless of Avaturn's 55° pitched Foot bone axes!)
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

    // Organic sculpted floor-flat warm-skin bare foot (smooth curved instep & rounded toes — zero wooden-box edges!)
    const bf = new THREE.Group();
    bf.name = `GlbKandy_BareFoot_${footKey}`;
    bf.quaternion.copy(footToCharQuat);
    bf.visible = false;
    const isLeft = footKey === 'LeftFoot';
    const ankleJoin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.039, Math.max(0.048, ankleHeight * 0.72), 16),
      bareSkinMat
    );
    ankleJoin.position.set(0, -ankleHeight * 0.34, 0.002);
    // Smooth organic foot body (rounded capsule stretched from heel through instep to ball of foot!)
    const footBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.125, 10, 18), bareSkinMat);
    footBody.rotation.x = Math.PI / 2;
    footBody.scale.set(1.02, 1.0, 0.54);
    footBody.position.set(0, soleY + 0.020, 0.078);
    footBody.castShadow = true;
    // Gently sloped anatomical instep bridge from ankle bone down toward midfoot
    const instep = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), bareSkinMat);
    instep.scale.set(0.92, 0.64, 1.45);
    instep.position.set(0, soleY + 0.038, 0.036);
    instep.rotation.x = 0.36;
    // Soft rounded forefoot & slightly asymmetric big-toe contour
    const foreFoot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), bareSkinMat);
    foreFoot.scale.set(1.04, 0.42, 1.10);
    foreFoot.position.set(isLeft ? -0.003 : 0.003, soleY + 0.014, 0.158);
    foreFoot.castShadow = true;
    const bigToe = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), bareSkinMat);
    bigToe.scale.set(0.95, 0.72, 1.32);
    bigToe.position.set(isLeft ? -0.024 : 0.024, soleY + 0.011, 0.194);
    bf.add(ankleJoin, footBody, instep, foreFoot, bigToe);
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
    shortSleeveCuffs,
    shortSleeveCuffMat,
    tshirtCollar,
    tshirtCollarMat,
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
      for (const sc of attachments.shortSleeveCuffs) sc.visible = false;
      if (attachments.tshirtCollar) attachments.tshirtCollar.visible = false;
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
        // Soften hoodie drawstring/pocket relief on smooth T-shirts & football shirts while keeping full texture on hoodies!
        if (partitioned.topMat.normalScale) {
          partitioned.topMat.normalScale.setScalar(isShortSleeve ? 0.24 : 0.75);
        }
        if (partitioned.topMat.aoMap) {
          partitioned.topMat.aoMapIntensity = isShortSleeve ? 0.15 : 0.45;
        }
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
    const isShortSleeve = spec.topKind === 'tshirt' || spec.topKind === 'man_utd_shirt';
    const showBareForearms = isShortSleeve || spec.topKind === 'bare_chest';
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
    attachments.shortSleeveCuffMat.color.setHex(spec.topHex);
    for (const sc of attachments.shortSleeveCuffs) sc.visible = isShortSleeve;
    attachments.tshirtCollarMat.color.setHex(
      spec.topKind === 'man_utd_shirt' ? spec.topAccentHex : spec.topHex
    );
    if (attachments.tshirtCollar) attachments.tshirtCollar.visible = isShortSleeve;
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
