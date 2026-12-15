import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { disposeObject3D, markSharedTexture } from '../resourceManager';

let cachedCandyStripeTex: THREE.CanvasTexture | null = null;
function getCandyStripeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedCandyStripeTex) return cachedCandyStripeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, 128, 256);
  // Bold diagonal peppermint cherry-red & candy-pink spiral stripes
  ctx.save();
  ctx.translate(64, 128);
  ctx.rotate(-Math.PI / 5);
  for (let y = -260; y <= 260; y += 36) {
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-160, y, 320, 14);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(-160, y + 17, 320, 5);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCandyStripeTex = markSharedTexture(tex);
  return cachedCandyStripeTex;
}

function stdMat(color: number, roughness = 0.65, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/**
 * Cute stylized 3D Small Yellow Buttercup/Daisy Flower that pops up on the green lawn
 * after Raja or Billie finishes their outdoor grass visit!
 * Root origin (0, 0, 0) sits flush on the grass surface.
 */
export function buildYellowGardenFlowerMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'GardenFlower_Yellow';

  const stemMat = stdMat(0x2e8b3c, 0.72);
  const leafMat = stdMat(0x3ca34b, 0.7);
  const petalMat = stdMat(0xfacc15, 0.45);
  const centerMat = stdMat(0xd97706, 0.55);

  // Slender green stem
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.16, 8), stemMat);
  stem.position.set(0, 0.08, 0);
  stem.castShadow = false;
  g.add(stem);

  // Two jaunty side leaves
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), leafMat);
    leaf.scale.set(1.5, 0.35, 0.75);
    leaf.position.set(sx * 0.032, 0.055 + (sx > 0 ? 0.018 : 0), 0);
    leaf.rotation.z = sx * 0.42;
    leaf.castShadow = false;
    g.add(leaf);
  }

  // Cheerful ring of 6 sunny yellow petals + warm amber button center
  const head = new THREE.Group();
  head.position.set(0, 0.165, 0);
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), centerMat);
  center.scale.set(1, 0.65, 1);
  head.add(center);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), petalMat);
    petal.scale.set(1.25, 0.38, 0.78);
    petal.position.set(Math.cos(a) * 0.034, 0.004, Math.sin(a) * 0.034);
    petal.rotation.y = -a;
    petal.rotation.z = 0.18;
    petal.castShadow = false;
    head.add(petal);
  }
  g.add(head);

  return g;
}

/**
 * Royal stylized 3D Small Red Rose that pops up on the green lawn exclusively
 * after Queen Rani finishes her outdoor grass visit!
 * Root origin (0, 0, 0) sits flush on the grass surface.
 */
export function buildRedRoseFlowerMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'GardenFlower_RedRose';

  const stemMat = stdMat(0x1f6f36, 0.72);
  const leafMat = stdMat(0x288443, 0.68);
  const outerRoseMat = stdMat(0xb91c1c, 0.48);
  const innerRoseMat = stdMat(0xe11d48, 0.42);
  const budMat = stdMat(0x9f1239, 0.38);

  // Regal emerald rose stem
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0115, 0.185, 8), stemMat);
  stem.position.set(0, 0.0925, 0);
  stem.castShadow = false;
  g.add(stem);

  // Twin pointed rose leaves
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), leafMat);
    leaf.scale.set(1.55, 0.3, 0.85);
    leaf.position.set(sx * 0.036, 0.068 + (sx > 0 ? 0.02 : 0), 0);
    leaf.rotation.z = sx * 0.46;
    leaf.castShadow = false;
    g.add(leaf);
  }

  // Rose blossom cup: emerald calyx + layered spiral crimson petals!
  const bloom = new THREE.Group();
  bloom.position.set(0, 0.19, 0);

  const calyx = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.03, 8), stemMat);
  calyx.rotation.x = Math.PI;
  calyx.position.set(0, -0.012, 0);
  bloom.add(calyx);

  // 5 outer curled crimson petals
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const outerPetal = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), outerRoseMat);
    outerPetal.scale.set(0.95, 1.15, 0.45);
    outerPetal.position.set(Math.cos(a) * 0.028, 0.014, Math.sin(a) * 0.028);
    outerPetal.rotation.y = -a + Math.PI / 2;
    outerPetal.rotation.x = 0.36;
    outerPetal.castShadow = false;
    bloom.add(outerPetal);
  }

  // 4 inner vibrant red petals + tightly furled ruby rosebud center
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const innerPetal = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), innerRoseMat);
    innerPetal.scale.set(0.85, 1.1, 0.42);
    innerPetal.position.set(Math.cos(a) * 0.015, 0.022, Math.sin(a) * 0.015);
    innerPetal.rotation.y = -a + Math.PI / 2;
    innerPetal.rotation.x = 0.2;
    bloom.add(innerPetal);
  }

  const centerBud = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), budMat);
  centerBud.position.set(0, 0.024, 0);
  bloom.add(centerBud);

  g.add(bloom);
  return g;
}

/**
 * Glossy stylized 3D Red-and-White Spiral-Striped Candy Stick that pops up on the green lawn
 * exclusively after Milo uses the cat flap for his outdoor grass visit!
 * Root origin (0, 0, 0) sits flush on the grass surface.
 */
export function buildGardenCandyStickMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'GardenFlower_CandyStick';

  const stripeTex = getCandyStripeTexture();

  const candyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(stripeTex ? { map: stripeTex } : { color: 0xf43f5e }),
    roughness: 0.18,
    metalness: 0.06,
  });
  const endCapMat = stdMat(0xe11d48, 0.22, 0.05);
  const tuftMat = stdMat(0x2e8b3c, 0.78);

  // Cute tiny grass sprout blades around the base
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.042, 5), tuftMat);
    blade.position.set(Math.cos(a) * 0.022, 0.018, Math.sin(a) * 0.022);
    blade.rotation.z = -Math.cos(a) * 0.42;
    blade.rotation.x = Math.sin(a) * 0.42;
    g.add(blade);
  }

  // Glossy upright candy stick shaft + classic curved candy-cane hook top!
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.019, 0.195, 14), candyMat);
  shaft.position.set(0, 0.098, 0);
  shaft.castShadow = false;
  shaft.receiveShadow = true;
  shaft.userData.isCandyStripe = true;
  g.add(shaft);

  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0175, 10, 18, Math.PI), candyMat);
  hook.position.set(0.036, 0.195, 0);
  hook.castShadow = false;
  hook.userData.isCandyStripe = true;
  g.add(hook);

  const hookTip = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 10, 8), endCapMat);
  hookTip.position.set(0.072, 0.195, 0);
  g.add(hookTip);

  // Cheerful tiny teal-turquoise bow ribbon tied near the middle (Milo's signature colour!)
  const bowMat = stdMat(0x14b8a6, 0.45, 0.05);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), bowMat);
  knot.position.set(0, 0.115, 0.018);
  g.add(knot);
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), bowMat);
    loop.scale.set(1.25, 0.72, 0.55);
    loop.position.set(sx * 0.022, 0.117, 0.02);
    loop.rotation.z = sx * 0.25;
    g.add(loop);
  }

  return g;
}

export interface InstancedGardenFlowerTemplates {
  yellowGeo: THREE.BufferGeometry;
  roseGeo: THREE.BufferGeometry;
  candyStickGeo: THREE.BufferGeometry;
  candyAccentGeo: THREE.BufferGeometry;
  vertexColorMat: THREE.MeshStandardMaterial;
  candyStripeMat: THREE.MeshStandardMaterial;
}

function mergeGroupToVertexColoredGeometry(
  group: THREE.Group,
  predicate?: (mesh: THREE.Mesh) => boolean
): THREE.BufferGeometry {
  group.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (predicate && !predicate(obj)) return;
    const raw = obj.geometry;
    if (!raw?.attributes?.position) return;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    // Strip UV / extra attributes so all primitives share identical position + normal + color layout
    for (const attrName of Object.keys(g.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal') {
        g.deleteAttribute(attrName);
      }
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const color =
      mat && 'color' in mat && (mat as THREE.MeshStandardMaterial).color instanceof THREE.Color
        ? (mat as THREE.MeshStandardMaterial).color
        : new THREE.Color(0xffffff);
    const vCount = g.attributes.position.count;
    const colors = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  });

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge instanced garden flower geometry');
  }
  return merged;
}

function mergeGroupToTexturedGeometry(
  group: THREE.Group,
  predicate: (mesh: THREE.Mesh) => boolean
): THREE.BufferGeometry {
  group.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !predicate(obj)) return;
    const raw = obj.geometry;
    if (!raw?.attributes?.position) return;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const attrName of Object.keys(g.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        g.deleteAttribute(attrName);
      }
    }
    parts.push(g);
  });
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge instanced candy-stick geometry');
  }
  return merged;
}

/**
 * Builds merged single-draw-call templates for all 3 outdoor lawn bloom varieties
 * (`yellow_flower`, `red_rose`, and striped `candy_stick`), reducing up to 64 lawn
 * blooms from ~700 individual meshes & ~500 shadow casters to 4 instanced draw calls.
 */
export function buildInstancedGardenFlowerTemplates(): InstancedGardenFlowerTemplates {
  const yellowGroup = buildYellowGardenFlowerMesh();
  const roseGroup = buildRedRoseFlowerMesh();
  const candyGroup = buildGardenCandyStickMesh();

  const yellowGeo = mergeGroupToVertexColoredGeometry(yellowGroup);
  const roseGeo = mergeGroupToVertexColoredGeometry(roseGroup);
  const candyStickGeo = mergeGroupToTexturedGeometry(
    candyGroup,
    (m) => Boolean(m.userData?.isCandyStripe)
  );
  const candyAccentGeo = mergeGroupToVertexColoredGeometry(
    candyGroup,
    (m) => !m.userData?.isCandyStripe
  );

  disposeObject3D(yellowGroup);
  disposeObject3D(roseGroup);
  disposeObject3D(candyGroup);

  const stripeTex = getCandyStripeTexture();
  const vertexColorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.04,
  });
  const candyStripeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(stripeTex ? { map: stripeTex } : { color: 0xf43f5e }),
    roughness: 0.18,
    metalness: 0.06,
  });

  return {
    yellowGeo,
    roseGeo,
    candyStickGeo,
    candyAccentGeo,
    vertexColorMat,
    candyStripeMat,
  };
}

export type GardenBirdSpecies = 'robin' | 'blue_tit' | 'blackbird';

const BIRD_SPECIES_PALETTE: Record<
  GardenBirdSpecies,
  {
    name: string;
    back: number;
    breast: number;
    belly: number;
    wing: number;
    head: number;
    cheek?: number;
    beak: number;
    eyeRing?: number;
    scale: number;
  }
> = {
  robin: {
    name: 'GardenBird_Robin',
    back: 0x7c5838,
    breast: 0xea580c,
    belly: 0xf5efe6,
    wing: 0x5c3e26,
    head: 0x7c5838,
    beak: 0xf59e0b,
    scale: 1.0,
  },
  blue_tit: {
    name: 'GardenBird_BlueTit',
    back: 0x65a30d,
    breast: 0xfacc15,
    belly: 0xfef08a,
    wing: 0x2563eb,
    head: 0x1d4ed8,
    cheek: 0xf8fafc,
    beak: 0x334155,
    scale: 0.88,
  },
  blackbird: {
    name: 'GardenBird_Blackbird',
    back: 0x181c22,
    breast: 0x1f242c,
    belly: 0x232830,
    wing: 0x111419,
    head: 0x14181e,
    beak: 0xf59e0b,
    eyeRing: 0xf59e0b,
    scale: 1.16,
  },
};

/**
 * Stylized 3D British Garden Bird (`robin`, `blue_tit`, or `blackbird`) with articulated
 * flapping wings (`BirdWingL` / `BirdWingR`) and 0 PointLights.
 */
export function buildGardenBirdMesh(species: GardenBirdSpecies = 'robin'): THREE.Group {
  const pal = BIRD_SPECIES_PALETTE[species];
  const g = new THREE.Group();
  g.name = pal.name;

  const backMat = stdMat(pal.back, 0.76);
  const breastMat = stdMat(pal.breast, 0.72);
  const bellyMat = stdMat(pal.belly, 0.82);
  const wingMat = stdMat(pal.wing, 0.74);
  const headMat = stdMat(pal.head, 0.72);
  const beakMat = stdMat(pal.beak, 0.42);
  const eyeMat = stdMat(0x111827, 0.15);

  // Plump garden bird body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), backMat);
  body.scale.set(0.85, 0.82, 1.25);
  body.position.set(0, 0.078, 0);
  body.castShadow = true;
  g.add(body);

  // Signature breast & pale lower tummy
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), breastMat);
  breast.scale.set(0.86, 0.84, 0.92);
  breast.position.set(0, 0.076, 0.036);
  g.add(breast);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), bellyMat);
  belly.scale.set(0.82, 0.6, 0.95);
  belly.position.set(0, 0.052, 0.008);
  g.add(belly);

  // Cute round head + optional Blue Tit white cheeks + pointed beak + beady dark eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), headMat);
  head.position.set(0, 0.125, 0.055);
  head.castShadow = true;
  g.add(head);

  if (pal.cheek !== undefined) {
    const cheekMat = stdMat(pal.cheek, 0.8);
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), cheekMat);
      cheek.scale.set(0.65, 0.72, 0.92);
      cheek.position.set(sx * 0.024, 0.118, 0.064);
      g.add(cheek);
    }
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.034, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.122, 0.098);
  g.add(beak);

  const ringMat = pal.eyeRing !== undefined ? stdMat(pal.eyeRing, 0.45) : null;
  for (const sx of [-1, 1]) {
    if (ringMat) {
      const ring = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 6, 6), ringMat);
      ring.position.set(sx * 0.023, 0.132, 0.078);
      g.add(ring);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 6, 6), eyeMat);
    eye.position.set(sx * 0.025, 0.132, 0.081);
    g.add(eye);
  }

  // Perky upturned tail feathers
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.01, 0.075), wingMat);
  tail.position.set(0, 0.094, -0.085);
  tail.rotation.x = 0.34;
  tail.castShadow = true;
  g.add(tail);

  // Articulated Left & Right Wing Pivots so the bird visibly flaps when flying or hopping!
  for (const side of [-1, 1] as const) {
    const wingPivot = new THREE.Group();
    wingPivot.name = side < 0 ? 'BirdWingL' : 'BirdWingR';
    wingPivot.position.set(side * 0.044, 0.092, 0.005);
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.012, 0.068), wingMat);
    wingBlade.position.set(side * 0.038, 0, -0.01);
    wingBlade.castShadow = true;
    wingPivot.add(wingBlade);
    g.add(wingPivot);
  }

  // Tiny slender legs
  for (const sx of [-0.018, 0.018]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.044, 6), beakMat);
    leg.position.set(sx, 0.022, 0.005);
    g.add(leg);
  }

  if (pal.scale !== 1.0) {
    g.scale.setScalar(pal.scale);
  }

  return g;
}

/**
 * Cheeky stylized 3D British Garden Squirrel with a big articulated S-curved fluffy tail
 * (`SquirrelTail`) and bounding paws (`SquirrelLegsFront` / `SquirrelLegsBack`) that cats
 * love chasing in rapid zig-zags across the garden lawn!
 */
export function buildGardenSquirrelMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'GardenSquirrel';

  const furMat = stdMat(0xb45309, 0.82); // Warm russet-chestnut squirrel coat
  const furLightMat = stdMat(0xd97706, 0.8); // Bright rufous tail highlight
  const bellyMat = stdMat(0xfef3c7, 0.88); // Soft creamy chest/tummy
  const darkMat = stdMat(0x1f2937, 0.2); // Shiny eyes & nose
  const acornMat = stdMat(0x78350f, 0.65);
  const acornCapMat = stdMat(0x451a03, 0.85);

  // Plump agile bounding body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), furMat);
  body.scale.set(0.84, 0.88, 1.38);
  body.position.set(0, 0.092, -0.01);
  body.castShadow = true;
  g.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), bellyMat);
  belly.scale.set(0.76, 0.72, 1.15);
  belly.position.set(0, 0.074, 0.018);
  g.add(belly);

  // Cute alert head + pointed tufted ears + twitchy dark nose + bright eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), furMat);
  head.scale.set(0.95, 0.92, 1.12);
  head.position.set(0, 0.148, 0.088);
  head.castShadow = true;
  g.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), bellyMat);
  snout.scale.set(0.95, 0.78, 1.15);
  snout.position.set(0, 0.138, 0.132);
  g.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), darkMat);
  nose.position.set(0, 0.144, 0.155);
  g.add(nose);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.036, 7), furMat);
    ear.position.set(sx * 0.028, 0.195, 0.076);
    ear.rotation.z = -sx * 0.16;
    ear.castShadow = true;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.02, 6), furLightMat);
    tuft.position.set(sx * 0.031, 0.214, 0.075);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), darkMat);
    eye.position.set(sx * 0.032, 0.158, 0.118);
    g.add(ear, tuft, eye);
  }

  // Front bounding paws + cheeky tiny acorn clutched close!
  const frontLegs = new THREE.Group();
  frontLegs.name = 'SquirrelLegsFront';
  frontLegs.position.set(0, 0.068, 0.065);
  for (const sx of [-0.028, 0.028]) {
    const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.036, 4, 6), furMat);
    paw.position.set(sx, -0.028, 0.008);
    paw.rotation.x = 0.25;
    paw.castShadow = true;
    frontLegs.add(paw);
  }
  const acorn = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), acornMat);
  acorn.scale.set(0.88, 1.1, 0.88);
  acorn.position.set(0, -0.008, 0.036);
  const acornCap = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), acornCapMat);
  acornCap.scale.set(1.0, 0.55, 1.0);
  acornCap.position.set(0, 0.004, 0.036);
  frontLegs.add(acorn, acornCap);
  g.add(frontLegs);

  // Springy hind legs for brisk squirrel bounds
  const backLegs = new THREE.Group();
  backLegs.name = 'SquirrelLegsBack';
  backLegs.position.set(0, 0.072, -0.068);
  for (const sx of [-0.038, 0.038]) {
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), furMat);
    haunch.scale.set(0.8, 1.15, 1.15);
    haunch.position.set(sx, -0.015, 0);
    haunch.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.056), furMat);
    foot.position.set(sx, -0.058, 0.018);
    backLegs.add(haunch, foot);
  }
  g.add(backLegs);

  // Signature giant articulated fluffy S-curved bushy tail!
  const tailPivot = new THREE.Group();
  tailPivot.name = 'SquirrelTail';
  tailPivot.position.set(0, 0.105, -0.098);

  const tailPuffs: Array<{ y: number; z: number; rx: number; ry: number; rz: number; light?: boolean }> = [
    { y: 0.035, z: -0.042, rx: 0.042, ry: 0.046, rz: 0.046 },
    { y: 0.105, z: -0.075, rx: 0.054, ry: 0.062, rz: 0.058 },
    { y: 0.185, z: -0.068, rx: 0.062, ry: 0.072, rz: 0.064, light: true },
    { y: 0.252, z: -0.022, rx: 0.056, ry: 0.058, rz: 0.062, light: true },
    { y: 0.275, z: 0.032, rx: 0.042, ry: 0.042, rz: 0.048, light: true },
  ];
  for (const p of tailPuffs) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 8),
      p.light ? furLightMat : furMat
    );
    puff.scale.set(p.rx, p.ry, p.rz);
    puff.position.set(0, p.y, p.z);
    puff.castShadow = true;
    tailPivot.add(puff);
  }
  // Fluffy cream-white tail tip accent
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), bellyMat);
  tip.position.set(0, 0.278, 0.056);
  tailPivot.add(tip);
  g.add(tailPivot);

  return g;
}
