import * as THREE from 'three';

function createTube(
  points: Array<[number, number, number]>,
  radius: number,
  material: THREE.Material,
  tubularSegments = 18,
  radialSegments = 8,
  closed = false
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed),
    material
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds one glossy moulded plastic sunglasses-wearing cat key hook (origin at wall mount center of head,
 * wall plaster at z = 0, extending outward along +Z South into the Living Room).
 */
function buildCatKeyHook(variant: 'black' | 'white'): { group: THREE.Group; hookSeatY: number; hookSeatZ: number } {
  const g = new THREE.Group();
  const isBlack = variant === 'black';

  const catMat = new THREE.MeshStandardMaterial({
    color: isBlack ? 0x16171a : 0xf6f5f0,
    roughness: isBlack ? 0.22 : 0.28,
    metalness: isBlack ? 0.14 : 0.04,
  });
  const sunglassesMat = new THREE.MeshStandardMaterial({
    color: 0x0e0f12,
    roughness: 0.16,
    metalness: 0.25,
  });
  const adhesivePadMat = new THREE.MeshStandardMaterial({
    color: 0xf4f3ee,
    roughness: 0.65,
    transparent: true,
    opacity: 0.72,
  });
  const eyeAmberMat = new THREE.MeshStandardMaterial({
    color: 0xc98b3a,
    roughness: 0.35,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.3,
  });
  const nosePinkMat = new THREE.MeshStandardMaterial({
    color: 0xe68fa3,
    roughness: 0.45,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: isBlack ? 0xebedf0 : 0x25262b,
    roughness: 0.5,
  });

  // Subtle translucent wall adhesive mount tab flush on wall plaster (`z = 0.0015m`)
  const mountPad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.088, 0.003), adhesivePadMat);
  mountPad.position.set(0, -0.022, 0.0015);
  g.add(mountPad);

  // 1. Plump Glossy Rounded Cat Head (`w ≈ 0.064m, h ≈ 0.050m, d ≈ 0.036m`)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), catMat);
  head.scale.set(1.04, 0.84, 0.62);
  head.position.set(0, 0, 0.02);
  head.castShadow = true;
  head.receiveShadow = true;
  g.add(head);

  // Twin pointed cat ears atop left & right crown
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.022, 10), catMat);
    ear.scale.set(1.0, 1.0, 0.62);
    ear.position.set(sx * 0.02, 0.025, 0.017);
    ear.rotation.z = -sx * 0.24;
    ear.castShadow = true;
    g.add(ear);
  }

  // Cute amber eyes peeking playfully right above the sunglasses top rim (photo detail!)
  for (const sx of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.CircleGeometry(0.0052, 10), eyeWhiteMat);
    sclera.position.set(sx * 0.0125, 0.0075, 0.0385);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0038, 10), eyeAmberMat);
    iris.position.set(sx * 0.0125, 0.0072, 0.0392);
    g.add(sclera, iris);
  }

  // 2. Oversized Cool Black Wayfarer Sunglasses (lenses, brow bar, bridge & side temples!)
  const browBar = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.0042, 0.0055), sunglassesMat);
  browBar.position.set(0, 0.0045, 0.0415);
  browBar.castShadow = true;
  g.add(browBar);

  for (const sx of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0145, 0.005), sunglassesMat);
    lens.position.set(sx * 0.0145, -0.001, 0.0415);
    lens.rotation.z = sx * 0.05;
    lens.castShadow = true;
    g.add(lens);

    // Side temple arms wrapping back along the cat cheeks
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.004, 0.022), sunglassesMat);
    arm.position.set(sx * 0.0315, 0.0042, 0.0315);
    g.add(arm);
  }

  // Tiny pink nose, inverted-Y cat mouth & delicate cheek whiskers underneath sunglasses bridge!
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 8), nosePinkMat);
  nose.position.set(0, -0.0085, 0.0395);
  g.add(nose);

  for (const sx of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.0015, 0.002), mouthMat);
    lip.position.set(sx * 0.0026, -0.0125, 0.0388);
    lip.rotation.z = sx * 0.45;
    g.add(lip);

    if (!isBlack) {
      // Crisp tiny dark whiskers visible on the white cat's cheeks
      const whisk = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.0012, 0.0015), mouthMat);
      whisk.position.set(sx * 0.016, -0.0115, 0.0365);
      whisk.rotation.z = sx * 0.42;
      g.add(whisk);
    }
  }

  // 3. Chubby Seated Cat Body + Rounded Side Paws (`y = -0.038m`)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), catMat);
  body.scale.set(1.06, 0.92, 0.62);
  body.position.set(0, -0.038, 0.016);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  for (const sx of [-1, 1]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), catMat);
    paw.scale.set(0.85, 1.15, 0.72);
    paw.position.set(sx * 0.022, -0.044, 0.02);
    paw.castShadow = true;
    g.add(paw);
  }

  // White cat's signature dapper little BLACK NECKTIE on chest!
  if (!isBlack) {
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.0046, 0.004), sunglassesMat);
    knot.position.set(0, -0.029, 0.0308);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.015, 4), sunglassesMat);
    blade.scale.set(1.0, 1.0, 0.45);
    blade.rotation.y = Math.PI / 4;
    blade.position.set(0, -0.038, 0.0312);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.006, 4), sunglassesMat);
    tip.scale.set(1.0, 1.0, 0.45);
    tip.rotation.z = Math.PI;
    tip.rotation.y = Math.PI / 4;
    tip.position.set(0, -0.0485, 0.0312);
    g.add(knot, blade, tip);
  }

  // 4. Curved Glossy J-Shaped Tail Hook curving down & forward from underneath the cat!
  const hook = createTube(
    [
      [0, -0.046, 0.014],
      [0, -0.072, 0.015],
      [0, -0.088, 0.024],
      [0, -0.089, 0.035],
      [0, -0.078, 0.04],
    ],
    0.0046,
    catMat,
    18,
    8
  );
  const hookTip = new THREE.Mesh(new THREE.SphereGeometry(0.0056, 10, 8), catMat);
  hookTip.position.set(0, -0.077, 0.0405);
  hookTip.castShadow = true;
  g.add(hook, hookTip);

  return { group: g, hookSeatY: -0.086, hookSeatZ: 0.03 };
}

/**
 * Builds one metallic house key (flat bow head + grooved notched blade) hanging vertically along -Y.
 */
function buildHouseKey(mat: THREE.Material, length = 0.056): THREE.Group {
  const k = new THREE.Group();
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.0024, 8), mat);
  bow.rotation.x = Math.PI / 2;
  bow.position.set(0, -0.011, 0);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.0058, length - 0.018, 0.002), mat);
  blade.position.set(0, -0.018 - (length - 0.018) / 2, 0);
  // Subtle key bitting teeth along one blade edge
  for (let i = 0; i < 4; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.0026, 0.0038, 0.002), mat);
    tooth.position.set(0.0036, -0.028 - i * 0.007, 0);
    k.add(tooth);
  }
  k.add(bow, blade);
  return k;
}

/**
 * Builds the adorable standing Meerkat figurine keychain hanging from the Black Cat's keyring!
 */
function buildMeerkatKeychain(): THREE.Group {
  const m = new THREE.Group();

  const furTanMat = new THREE.MeshStandardMaterial({ color: 0x9e7f5a, roughness: 0.78 });
  const bellyCreamMat = new THREE.MeshStandardMaterial({ color: 0xc9b492, roughness: 0.82 });
  const darkPatchMat = new THREE.MeshStandardMaterial({ color: 0x2d2219, roughness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.22, metalness: 0.85 });

  // Mini keychain connector ring atop head
  const link = new THREE.Mesh(new THREE.TorusGeometry(0.004, 0.0009, 6, 12), chromeMat);
  link.position.set(0, -0.004, 0);
  m.add(link);

  // Alert rounded meerkat head (`y = -0.016m`)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), furTanMat);
  head.scale.set(0.95, 0.9, 1.05);
  head.position.set(0, -0.016, 0);
  head.castShadow = true;

  // Pointed snout & tiny dark nose tip
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.009, 8), bellyCreamMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.0175, 0.01);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), darkPatchMat);
  noseTip.position.set(0, -0.0172, 0.0145);

  // Iconic dark meerkat eye patches + tiny side ears
  for (const sx of [-1, 1]) {
    const eyePatch = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 8, 8), darkPatchMat);
    eyePatch.position.set(sx * 0.0046, -0.0145, 0.0078);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.003, 8, 6), darkPatchMat);
    ear.scale.set(0.7, 0.9, 0.5);
    ear.position.set(sx * 0.0085, -0.014, -0.001);
    m.add(eyePatch, ear);
  }

  // Upright slender curious torso + pale cream belly
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 6, 10), furTanMat);
  torso.scale.set(0.96, 1.0, 0.88);
  torso.position.set(0, -0.042, -0.001);
  torso.castShadow = true;

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.018, 4, 8), bellyCreamMat);
  belly.position.set(0, -0.042, 0.0045);

  // Folded little front paws on chest + hind legs & feet
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0025, 0.01, 4, 6), furTanMat);
    arm.position.set(sx * 0.0065, -0.036, 0.0065);
    arm.rotation.z = -sx * 0.45;
    arm.rotation.x = 0.25;

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.0045, 0.014), furTanMat);
    foot.position.set(sx * 0.0055, -0.062, 0.004);
    m.add(arm, foot);
  }

  // Curved tan tail tucked behind for balance
  const tail = createTube(
    [
      [0, -0.056, -0.006],
      [0.005, -0.063, -0.01],
      [0.014, -0.064, -0.005],
    ],
    0.0022,
    darkPatchMat,
    10,
    6
  );

  m.add(head, snout, noseTip, torso, belly, tail);
  return m;
}

/**
 * Builds the photo-matched pair of Sunglasses Cat Key Holders & Hanging Keys mounted
 * directly underneath the North-East Living Room light switch (`x = 12.16m, y = 1.24m`):
 * - Left: Glossy Black Cat in sunglasses holding silver keyring, looped tan leather strap w/ silver rivet,
 *   silver & brass house keys, and standing Meerkat figurine keychain!
 * - Right: Glossy White Cat in sunglasses & tiny black necktie holding silver keyring, dark espresso-brown
 *   leather key fob tag, and peeking silver key!
 */
export function buildCatKeyHoldersAssembly(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'LivingRoom_NE_CatKeyHolders';

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.2,
    metalness: 0.88,
  });
  const brassKeyMat = new THREE.MeshStandardMaterial({
    color: 0xc29b57,
    roughness: 0.34,
    metalness: 0.78,
  });
  const tanLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x8f5f3a, // Warm saddle-tan looped leather wrist strap matching photo!
    roughness: 0.76,
    metalness: 0.04,
  });
  const darkFobLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x382920, // Dark espresso-brown pebbled leather key fob tag matching photo!
    roughness: 0.82,
    metalness: 0.04,
  });

  // =========================================================================
  // 1. LEFT HOOK — BLACK CAT IN SUNGLASSES + TAN STRAP + KEYS + MEERKAT
  // =========================================================================
  const blackHook = buildCatKeyHook('black');
  blackHook.group.position.set(-0.056, 0, 0);
  root.add(blackHook.group);

  const leftBundle = new THREE.Group();
  leftBundle.position.set(-0.056, blackHook.hookSeatY - 0.014, blackHook.hookSeatZ);

  // Silver split keyring hanging cleanly on Black Cat's hook
  const leftRing = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0022, 10, 22), chromeMat);
  leftRing.castShadow = true;
  leftBundle.add(leftRing);

  // Saddle-tan looped leather wrist strap hanging gracefully down on the left side of the ring!
  const strapLoop = createTube(
    [
      [-0.011, -0.012, 0.002],
      [-0.014, -0.058, 0.005],
      [-0.018, -0.105, 0.002],
      [-0.007, -0.128, -0.001],
      [0.004, -0.104, -0.004],
      [-0.001, -0.055, -0.002],
      [-0.005, -0.014, -0.001],
    ],
    0.0046,
    tanLeatherMat,
    24,
    8,
    true
  );
  strapLoop.scale.set(1.0, 1.0, 0.55); // Flat leather strap profile!
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.006, 10), chromeMat);
  rivet.rotation.x = Math.PI / 2;
  rivet.position.set(-0.009, -0.025, 0.004);
  leftBundle.add(strapLoop, rivet);

  // Metallic silver & brass house keys fanning behind/beside the meerkat
  const key1 = buildHouseKey(chromeMat, 0.056);
  key1.position.set(-0.001, -0.013, -0.003);
  key1.rotation.z = -0.08;
  const key2 = buildHouseKey(brassKeyMat, 0.058);
  key2.position.set(0.008, -0.013, -0.004);
  key2.rotation.z = 0.24;
  const key3 = buildHouseKey(chromeMat, 0.052);
  key3.position.set(0.003, -0.014, -0.006);
  key3.rotation.z = 0.1;
  leftBundle.add(key1, key2, key3);

  // Standing Meerkat figurine keychain hanging prominently in front!
  const meerkat = buildMeerkatKeychain();
  meerkat.position.set(0.009, -0.032, 0.005);
  meerkat.rotation.y = 0.22;
  leftBundle.add(meerkat);

  root.add(leftBundle);

  // =========================================================================
  // 2. RIGHT HOOK — WHITE CAT IN SUNGLASSES & BLACK TIE + DARK LEATHER FOB
  // =========================================================================
  const whiteHook = buildCatKeyHook('white');
  whiteHook.group.position.set(0.056, 0, 0);
  root.add(whiteHook.group);

  const rightBundle = new THREE.Group();
  rightBundle.position.set(0.056, whiteHook.hookSeatY - 0.013, whiteHook.hookSeatZ);

  // Silver split keyring hanging cleanly on White Cat's hook
  const rightRing = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0021, 10, 22), chromeMat);
  rightRing.castShadow = true;
  rightBundle.add(rightRing);

  // Thick dark espresso-brown leather key fob tag hanging slightly tilted left just like photo!
  const fobGroup = new THREE.Group();
  fobGroup.position.set(-0.005, -0.044, 0.003);
  fobGroup.rotation.z = -0.07;

  const fobBody = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.062, 0.0085), darkFobLeatherMat);
  fobBody.castShadow = true;
  fobBody.receiveShadow = true;
  // Softly rounded top & bottom leather fob ends
  const fobTop = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.0085, 10), darkFobLeatherMat);
  fobTop.rotation.x = Math.PI / 2;
  fobTop.position.y = 0.031;
  const fobBot = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.0085, 10), darkFobLeatherMat);
  fobBot.rotation.x = Math.PI / 2;
  fobBot.position.y = -0.031;
  fobGroup.add(fobBody, fobTop, fobBot);
  rightBundle.add(fobGroup);

  // Glint of silver key tucked neatly behind the dark leather fob
  const rightKey = buildHouseKey(chromeMat, 0.054);
  rightKey.position.set(0.004, -0.013, -0.004);
  rightKey.rotation.z = 0.06;
  rightBundle.add(rightKey);

  root.add(rightBundle);

  return root;
}
