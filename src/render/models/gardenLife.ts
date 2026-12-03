import * as THREE from 'three';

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
  stem.castShadow = true;
  g.add(stem);

  // Two jaunty side leaves
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), leafMat);
    leaf.scale.set(1.5, 0.35, 0.75);
    leaf.position.set(sx * 0.032, 0.055 + (sx > 0 ? 0.018 : 0), 0);
    leaf.rotation.z = sx * 0.42;
    leaf.castShadow = true;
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
    petal.castShadow = true;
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
  stem.castShadow = true;
  g.add(stem);

  // Twin pointed rose leaves
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), leafMat);
    leaf.scale.set(1.55, 0.3, 0.85);
    leaf.position.set(sx * 0.036, 0.068 + (sx > 0 ? 0.02 : 0), 0);
    leaf.rotation.z = sx * 0.46;
    leaf.castShadow = true;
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
    outerPetal.castShadow = true;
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
 * Adorable stylized 3D British Garden Robin with articulated flapping wings
 * (`BirdWingL` / `BirdWingR`) that cats love chasing across the lawn!
 */
export function buildGardenBirdMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'GardenBird_Robin';

  const backMat = stdMat(0x7c5838, 0.78);
  const breastMat = stdMat(0xea580c, 0.72);
  const bellyMat = stdMat(0xf5efe6, 0.82);
  const wingMat = stdMat(0x5c3e26, 0.76);
  const beakMat = stdMat(0xf59e0b, 0.45);
  const eyeMat = stdMat(0x111827, 0.15);

  // Plump robin body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), backMat);
  body.scale.set(0.85, 0.82, 1.25);
  body.position.set(0, 0.078, 0);
  body.castShadow = true;
  g.add(body);

  // Iconic warm orange-red robin breast & pale lower tummy
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), breastMat);
  breast.scale.set(0.86, 0.84, 0.92);
  breast.position.set(0, 0.076, 0.036);
  g.add(breast);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), bellyMat);
  belly.scale.set(0.82, 0.6, 0.95);
  belly.position.set(0, 0.052, 0.008);
  g.add(belly);

  // Cute round head + pointed beak + beady dark eyes
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), backMat);
  head.position.set(0, 0.125, 0.055);
  head.castShadow = true;
  g.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.032, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.122, 0.098);
  g.add(beak);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 6, 6), eyeMat);
    eye.position.set(sx * 0.024, 0.132, 0.08);
    g.add(eye);
  }

  // Perky upturned tail feathers
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.01, 0.075), wingMat);
  tail.position.set(0, 0.094, -0.085);
  tail.rotation.x = 0.34;
  tail.castShadow = true;
  g.add(tail);

  // Articulated Left & Right Wing Pivots so the bird visibly flaps when hopping or flying away!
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

  return g;
}
