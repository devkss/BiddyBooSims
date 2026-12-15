import * as THREE from 'three';
import {
  createFenceTimberTexture,
  createGardenMulchTexture,
  createGardenWallBrickTexture,
  createRedGravelTexture,
  createSageCladdingTexture,
  createTerracottaBrickTexture,
  createWeatheredCedarTexture,
  createYorkstonePatioTexture,
} from '../textures/GardenTextureFactory';

const GRASS_Y = -0.11;

export interface WestGardenBuildResult {
  group: THREE.Group;
  festoonBulbMat: THREE.MeshStandardMaterial;
  summerHouseGlassMat: THREE.MeshStandardMaterial;
  summerHouseInteriorMat: THREE.MeshStandardMaterial;
  snowCaps: THREE.Object3D[];
  patioSeatTargets: THREE.Object3D[];
}

/**
 * Photo-matched West Back Garden extending directly West from the Kitchen Back Patio:
 * - Extended Yorkstone flagstone patio terrace with grey slatted aluminum coffee table
 *   (lantern kettle + blue bowl), cushioned grey outdoor patio sofa & rattan armchair
 * - North boundary: stepped Victorian buff-brick wall with red-terracotta coping, low retaining
 *   plinth, warm slatted timber fence & draped warm-glowing festoon globe string lights
 * - South boundary: reddish-terracotta gravel border, dark mulch flowerbed, spiky burgundy
 *   Cordyline palm, ornamental tuft grasses, wooden garden chest & camera-friendly timber fence
 * - Far-West focal landmark: putty-sage modern flat-roofed Summer House with 3-bay French
 *   glass doors + matching vertical-plank side shed door (warm cosy glow at Evening/Night!)
 *
 * Strictly uses ZERO extra PointLights (emissive glow only) to preserve the 4-PointLight budget.
 */
export function buildWestGardenStructure(): WestGardenBuildResult {
  const group = new THREE.Group();
  group.name = 'West_Back_Garden_Ensemble';
  const snowCaps: THREE.Object3D[] = [];

  const brickWallTex = createGardenWallBrickTexture();
  const brickWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: brickWallTex,
    roughness: 0.88,
  });
  const terracottaTex = createTerracottaBrickTexture();
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: terracottaTex,
    roughness: 0.84,
  });
  const fenceTex = createFenceTimberTexture();
  const fenceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fenceTex,
    roughness: 0.9,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x765c42,
    roughness: 0.92,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xb7b1a6,
    roughness: 0.94,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.65,
    metalness: 0.02,
  });

  // 1. Extended Yorkstone West Patio Terrace (X: -2.62 .. 0.06, Z: 0.50 .. 6.50)
  // Joins seamlessly onto the recessed Kitchen Back Patio (X: 0..5, Z: 5..7)
  const patioTex = createYorkstonePatioTexture().clone();
  patioTex.needsUpdate = true;
  patioTex.wrapS = THREE.RepeatWrapping;
  patioTex.wrapT = THREE.RepeatWrapping;
  patioTex.repeat.set(1.35, 2.75);
  const patioMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: patioTex,
    roughness: 0.86,
  });
  const westPatio = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.12, 6.0), patioMat);
  westPatio.name = 'West_Yorkstone_Patio';
  westPatio.position.set(-1.28, -0.115, 3.5);
  westPatio.receiveShadow = true;
  group.add(westPatio);

  // Subtle sandstone patio edging curb bordering the West lawn
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb8aa94, roughness: 0.88 });
  const westCurb = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 4.78), curbMat);
  westCurb.position.set(-2.62, -0.11, 2.95);
  westCurb.receiveShadow = true;
  group.add(westCurb);

  // 2. West Patio Outdoor Furniture (matching Photo 2!)
  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = 'West_Patio_Furniture';

  const aluGreyMat = new THREE.MeshStandardMaterial({
    color: 0x6f767e,
    roughness: 0.48,
    metalness: 0.35,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0xaeb3b9,
    roughness: 0.92,
  });
  const cushionLightMat = new THREE.MeshStandardMaterial({
    color: 0xc2c6cb,
    roughness: 0.92,
  });

  // 2a. Grey Slatted Aluminum Low Coffee Table (x = -1.78, z = 3.55)
  const tableGroup = new THREE.Group();
  tableGroup.name = 'West_Patio_Coffee_Table';
  tableGroup.position.set(-1.78, -0.055, 3.55);

  const tableW = 0.62;
  const tableL = 1.18;
  const tableH = 0.42;
  // Slatted tabletop (5 crisp lengthwise slats)
  for (let i = 0; i < 5; i++) {
    const sx = -tableW * 0.4 + (i / 4) * (tableW * 0.8);
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.025, tableL), aluGreyMat);
    slat.position.set(sx, tableH, 0);
    slat.castShadow = true;
    slat.receiveShadow = true;
    tableGroup.add(slat);
  }
  // Rim frame & 4 square aluminum legs
  const frameBarA = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.045, 0.04), aluGreyMat);
  frameBarA.position.set(0, tableH - 0.022, tableL / 2 - 0.02);
  const frameBarB = frameBarA.clone();
  frameBarB.position.z = -tableL / 2 + 0.02;
  tableGroup.add(frameBarA, frameBarB);

  for (const [lx, lz] of [
    [-tableW / 2 + 0.04, -tableL / 2 + 0.04],
    [tableW / 2 - 0.04, -tableL / 2 + 0.04],
    [-tableW / 2 + 0.04, tableL / 2 - 0.04],
    [tableW / 2 - 0.04, tableL / 2 - 0.04],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, tableH, 0.045), aluGreyMat);
    leg.position.set(lx, tableH / 2, lz);
    leg.castShadow = true;
    tableGroup.add(leg);
  }

  // Little slate-blue patio lantern / kettle + teal-blue lidded ceramic pot on tabletop (Photo 2!)
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0x5c7382,
    roughness: 0.42,
    metalness: 0.25,
  });
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.088, 0.17, 10), lanternMat);
  lantern.position.set(-0.08, tableH + 0.095, 0.36);
  lantern.castShadow = true;
  const lanternHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.008, 6, 12, Math.PI),
    aluGreyMat
  );
  lanternHandle.position.set(-0.08, tableH + 0.175, 0.36);
  tableGroup.add(lantern, lanternHandle);

  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0x4b879e,
    roughness: 0.32,
    metalness: 0.08,
  });
  const blueBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.065, 12), bowlMat);
  blueBowl.position.set(0.08, tableH + 0.045, -0.34);
  blueBowl.castShadow = true;
  const bowlKnob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), bowlMat);
  bowlKnob.position.set(0.08, tableH + 0.086, -0.34);
  tableGroup.add(blueBowl, bowlKnob);

  furnitureGroup.add(tableGroup);

  // 2b. Grey Aluminum Outdoor 2-Seater Patio Sofa (against North brick wall: x = -1.42, z = 1.15)
  const sofaGroup = new THREE.Group();
  sofaGroup.name = 'West_Patio_Lounge_Sofa';
  sofaGroup.position.set(-1.42, -0.055, 1.15);

  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.72), aluGreyMat);
  sofaBase.position.set(0, 0.28, 0);
  sofaBase.castShadow = true;
  sofaBase.receiveShadow = true;
  sofaGroup.add(sofaBase);

  for (const [lx, lz] of [
    [-0.84, -0.32],
    [0.84, -0.32],
    [-0.84, 0.32],
    [0.84, 0.32],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.32, 0.048), aluGreyMat);
    leg.position.set(lx, 0.16, lz);
    leg.castShadow = true;
    sofaGroup.add(leg);
  }
  // Backrest rail & armrests
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.44, 0.045), aluGreyMat);
  backFrame.position.set(0, 0.54, -0.33);
  backFrame.castShadow = true;
  sofaGroup.add(backFrame);
  for (const ax of [-0.86, 0.86]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.72), aluGreyMat);
    arm.position.set(ax, 0.44, 0);
    arm.castShadow = true;
    sofaGroup.add(arm);
  }
  // Plush seat & backrest grey cushions (West cushion -> patio_sofa_west, East cushion -> patio_sofa_east)
  for (const cx of [-0.42, 0.42]) {
    const cushionSeatId = cx < 0 ? 'patio_sofa_west' : 'patio_sofa_east';
    const seatCush = new THREE.Mesh(new THREE.BoxGeometry(0.81, 0.11, 0.66), cushionMat);
    seatCush.position.set(cx, 0.37, 0.02);
    seatCush.castShadow = true;
    seatCush.receiveShadow = true;
    seatCush.userData.westPatioSeat = cushionSeatId;
    const backCush = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.15), cushionLightMat);
    backCush.position.set(cx, 0.57, -0.22);
    backCush.rotation.x = -0.14;
    backCush.castShadow = true;
    backCush.userData.westPatioSeat = cushionSeatId;
    sofaGroup.add(seatCush, backCush);
  }
  furnitureGroup.add(sofaGroup);

  // 2c. Woven Rattan Patio Armchair facing West toward the coffee table & garden (x = -0.58, z = 3.55)
  const rattanMat = new THREE.MeshStandardMaterial({ color: 0x77685a, roughness: 0.86 });
  const chairGroup = new THREE.Group();
  chairGroup.name = 'West_Patio_Rattan_Armchair';
  chairGroup.position.set(-0.58, -0.055, 3.55);
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.62), rattanMat);
  chairSeat.position.set(0, 0.16, 0);
  chairSeat.castShadow = true;
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.48, 0.62), rattanMat);
  chairBack.position.set(0.24, 0.52, 0);
  chairBack.castShadow = true;
  for (const az of [-0.28, 0.28]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.07), rattanMat);
    arm.position.set(0, 0.41, az);
    arm.castShadow = true;
    chairGroup.add(arm);
  }
  const chairCush = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.5), cushionLightMat);
  chairCush.position.set(-0.02, 0.36, 0);
  chairCush.castShadow = true;
  chairGroup.add(chairSeat, chairBack, chairCush);
  furnitureGroup.add(chairGroup);

  sofaGroup.traverse((obj) => {
    if (!obj.userData.westPatioSeat) {
      obj.userData.westPatioSeat = obj.position.x > 0 ? 'patio_sofa_east' : 'patio_sofa_west';
    }
  });
  chairGroup.traverse((obj) => {
    obj.userData.westPatioSeat = 'patio_rattan_chair';
  });
  const patioSeatTargets: THREE.Object3D[] = [sofaGroup, chairGroup];

  group.add(furnitureGroup);

  // 3. North Stepped Victorian Brick Wall + Concrete Plinth + Timber Fence + Festoon Lights (Z = 0.42)
  const northBoundary = new THREE.Group();
  northBoundary.name = 'West_North_Brick_Wall_And_Fence';

  const wallSegments: Array<{ x1: number; x2: number; h: number }> = [
    { x1: 0.0, x2: -3.25, h: 1.88 },
    { x1: -3.25, x2: -5.65, h: 1.46 },
  ];
  for (const seg of wallSegments) {
    const len = Math.abs(seg.x2 - seg.x1);
    const midX = (seg.x1 + seg.x2) / 2;
    const brickMesh = new THREE.Mesh(new THREE.BoxGeometry(len, seg.h, 0.22), brickWallMat);
    brickMesh.position.set(midX, GRASS_Y + seg.h / 2, 0.42);
    brickMesh.castShadow = true;
    brickMesh.receiveShadow = true;
    northBoundary.add(brickMesh);

    // Red-terracotta brick-on-edge coping cap
    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.11, 0.26), copingMat);
    coping.position.set(midX, GRASS_Y + seg.h + 0.055, 0.42);
    coping.castShadow = true;
    coping.receiveShadow = true;
    northBoundary.add(coping);

    // Winter snow strip on top of wall coping
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.22), snowMat);
    snowCap.position.set(midX, GRASS_Y + seg.h + 0.125, 0.42);
    snowCap.visible = false;
    northBoundary.add(snowCap);
    snowCaps.push(snowCap);
  }

  // Low concrete retaining plinth along North edge of West lawn (matching Photo 2!)
  const retainPlinth = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.36, 0.28), concreteMat);
  retainPlinth.position.set(-6.05, GRASS_Y + 0.18, 0.62);
  retainPlinth.receiveShadow = true;
  retainPlinth.castShadow = true;
  northBoundary.add(retainPlinth);

  // Warm vertical-slatted timber fence continuing West from brick wall to Summer House (X: -5.65 .. -9.55)
  const northFenceLen = 3.9;
  const northFence = new THREE.Mesh(new THREE.BoxGeometry(northFenceLen, 1.38, 0.08), fenceMat);
  northFence.position.set(-7.6, GRASS_Y + 0.88, 0.46);
  northFence.castShadow = true;
  northFence.receiveShadow = true;
  northBoundary.add(northFence);
  for (const px of [-5.68, -6.95, -8.25, -9.52]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.56, 0.12), postMat);
    post.position.set(px, GRASS_Y + 0.88, 0.46);
    post.castShadow = true;
    northBoundary.add(post);
  }
  group.add(northBoundary);

  // 3b. Draped Warm Festoon / Globe String Lights along North brick wall & fence (0 extra PointLights!)
  const festoonGroup = new THREE.Group();
  festoonGroup.name = 'Festoon_Garden_Lights';
  const festoonBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e8,
    emissive: 0xffc857,
    emissiveIntensity: 0.05,
    roughness: 0.28,
    metalness: 0.04,
  });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.85 });

  const anchors: Array<{ x: number; y: number }> = [
    { x: -0.25, y: 1.62 },
    { x: -1.85, y: 1.58 },
    { x: -3.3, y: 1.32 },
    { x: -5.6, y: 1.28 },
    { x: -7.55, y: 1.32 },
    { x: -9.35, y: 1.36 },
  ];
  const bulbPositions: THREE.Vector3[] = [];
  const wirePts: THREE.Vector3[] = [];
  for (let s = 0; s < anchors.length - 1; s++) {
    const a = anchors[s];
    const b = anchors[s + 1];
    const samples = 10;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const x = THREE.MathUtils.lerp(a.x, b.x, t);
      const sag = Math.sin(t * Math.PI) * 0.22;
      const y = THREE.MathUtils.lerp(a.y, b.y, t) - sag;
      const z = 0.59;
      if (i > 0 || s === 0) wirePts.push(new THREE.Vector3(x, y, z));
    }
    // 3 bulbs evenly spaced along each swag
    for (const frac of [0.22, 0.5, 0.78]) {
      const x = THREE.MathUtils.lerp(a.x, b.x, frac);
      const sag = Math.sin(frac * Math.PI) * 0.22;
      const y = THREE.MathUtils.lerp(a.y, b.y, frac) - sag;
      bulbPositions.push(new THREE.Vector3(x, y - 0.045, 0.59));
    }
  }
  const wireCurve = new THREE.CatmullRomCurve3(wirePts);
  const wireMesh = new THREE.Mesh(
    new THREE.TubeGeometry(wireCurve, 54, 0.008, 5, false),
    wireMat
  );
  festoonGroup.add(wireMesh);

  const bulbGeo = new THREE.SphereGeometry(0.042, 8, 7);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, festoonBulbMat, bulbPositions.length);
  bulbInst.name = 'Festoon_Globe_Bulbs';
  const socketGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.036, 6);
  const socketInst = new THREE.InstancedMesh(socketGeo, wireMat, bulbPositions.length);
  const dummy = new THREE.Object3D();
  bulbPositions.forEach((p, idx) => {
    dummy.position.copy(p);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, p.y + 0.04, p.z);
    dummy.updateMatrix();
    socketInst.setMatrixAt(idx, dummy.matrix);
  });
  bulbInst.instanceMatrix.needsUpdate = true;
  socketInst.instanceMatrix.needsUpdate = true;
  festoonGroup.add(bulbInst, socketInst);
  group.add(festoonGroup);

  // 4. South Garden Border: Red Gravel Strip + Mulch Flowerbed + Cordyline Palm + Timber Fence (Photo 2!)
  const southBorder = new THREE.Group();
  southBorder.name = 'West_South_Flowerbed_And_Fence';

  // Reddish-terracotta gravel border strip along lawn edge (X: -2.62 .. -9.35, Z: 5.24 .. 5.66)
  const redGravelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createRedGravelTexture(),
    roughness: 0.95,
  });
  const redGravelStrip = new THREE.Mesh(new THREE.BoxGeometry(6.75, 0.03, 0.44), redGravelMat);
  redGravelStrip.position.set(-5.98, GRASS_Y + 0.015, 5.46);
  redGravelStrip.receiveShadow = true;
  southBorder.add(redGravelStrip);

  // Dark garden bark-mulch flowerbed beside the fence (X: -2.62 .. -9.35, Z: 5.66 .. 6.24)
  const mulchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createGardenMulchTexture(),
    roughness: 0.97,
  });
  const flowerBed = new THREE.Mesh(new THREE.BoxGeometry(6.75, 0.05, 0.6), mulchMat);
  flowerBed.position.set(-5.98, GRASS_Y + 0.025, 5.96);
  flowerBed.receiveShadow = true;
  southBorder.add(flowerBed);

  // Signature Spiky Burgundy/Purple Cordyline Palm right at the patio corner (x = -2.96, z = 5.78)
  const cordylineGroup = new THREE.Group();
  cordylineGroup.name = 'West_Garden_Cordyline_Palm';
  cordylineGroup.position.set(-2.96, GRASS_Y + 0.05, 5.78);
  const cordyMat = new THREE.MeshStandardMaterial({
    color: 0x5c2d3a,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const cordyHighlightMat = new THREE.MeshStandardMaterial({
    color: 0x7a3d4e,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const bladeGeo = new THREE.ConeGeometry(0.055, 0.72, 4);
  bladeGeo.translate(0, 0.36, 0);
  for (let i = 0; i < 24; i++) {
    const ring = i < 10 ? 0 : 1;
    const angle = (i / (ring === 0 ? 10 : 14)) * Math.PI * 2 + ring * 0.3;
    const tilt = ring === 0 ? 0.42 : 0.96;
    const blade = new THREE.Mesh(bladeGeo, i % 3 === 0 ? cordyHighlightMat : cordyMat);
    blade.rotation.order = 'YXZ';
    blade.rotation.y = angle;
    blade.rotation.x = tilt;
    const sc = ring === 0 ? 0.85 : 1.05;
    blade.scale.set(sc * 0.9, sc, sc * 0.28);
    blade.castShadow = true;
    cordylineGroup.add(blade);
  }
  southBorder.add(cordylineGroup);

  // Ornamental grass clump right beside the Cordyline (Photo 2!)
  const grassTuftMat = new THREE.MeshStandardMaterial({ color: 0x5e7c44, roughness: 0.85 });
  const grassBladeGeo = new THREE.ConeGeometry(0.025, 0.44, 3);
  grassBladeGeo.translate(0, 0.22, 0);
  for (const gx of [-3.55, -5.05, -6.95]) {
    const clump = new THREE.Group();
    clump.position.set(gx, GRASS_Y + 0.04, 5.76);
    for (let b = 0; b < 14; b++) {
      const blade = new THREE.Mesh(grassBladeGeo, grassTuftMat);
      blade.rotation.order = 'YXZ';
      blade.rotation.y = (b / 14) * Math.PI * 2;
      blade.rotation.x = 0.35 + (b % 3) * 0.28;
      clump.add(blade);
    }
    southBorder.add(clump);
  }

  // Neat wooden garden storage box tucked right near the Summer House corner (Photo 2!)
  const cedarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createWeatheredCedarTexture(),
    roughness: 0.88,
  });
  const storageChest = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.56), cedarMat);
  storageChest.position.set(-8.65, GRASS_Y + 0.32, 5.65);
  storageChest.castShadow = true;
  storageChest.receiveShadow = true;
  southBorder.add(storageChest);

  // Camera-friendly weathered vertical slatted South timber fence with picket-trellis top (X: -2.65 .. -9.50, Z = 6.28)
  const southFenceLen = 6.85;
  const southFenceLower = new THREE.Mesh(new THREE.BoxGeometry(southFenceLen, 0.78, 0.07), fenceMat);
  southFenceLower.position.set(-6.08, GRASS_Y + 0.4, 6.28);
  southFenceLower.castShadow = true;
  southFenceLower.receiveShadow = true;
  southBorder.add(southFenceLower);

  // Top horizontal rail + open vertical picket slats along top (matching Photo 2's lattice-top fence!)
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(southFenceLen, 0.05, 0.08), postMat);
  topRail.position.set(-6.08, GRASS_Y + 1.02, 6.28);
  southBorder.add(topRail);
  for (let px = -2.85; px >= -9.35; px -= 0.26) {
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.035), fenceMat);
    picket.position.set(px, GRASS_Y + 0.89, 6.28);
    southBorder.add(picket);
  }
  for (const px of [-2.68, -4.38, -6.08, -7.78, -9.48]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.14, 0.11), postMat);
    post.position.set(px, GRASS_Y + 0.57, 6.28);
    post.castShadow = true;
    southBorder.add(post);
  }
  group.add(southBorder);

  // 5. Sage-Green Modern Flat-Roofed Garden Summer House (Far-West End: X: -9.55 .. -11.35, Z: 1.05 .. 5.20)
  const summerHouse = new THREE.Group();
  summerHouse.name = 'West_Garden_Summer_House';
  const shX = -10.45;
  const shZ = 3.12;
  const shDepth = 1.82; // Along X (-9.54 .. -11.36)
  const shWidth = 4.18; // Along Z (1.03 .. 5.21)
  const shHeight = 2.38;
  summerHouse.position.set(shX, GRASS_Y, shZ);

  const sageCladMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createSageCladdingTexture(),
    roughness: 0.82,
  });
  const sageTrimMat = new THREE.MeshStandardMaterial({
    color: 0x99a894,
    roughness: 0.78,
  });
  const oakFrameMat = new THREE.MeshStandardMaterial({
    color: 0xb68a5c,
    roughness: 0.68,
  });
  const roofDarkMat = new THREE.MeshStandardMaterial({
    color: 0x454d48,
    roughness: 0.88,
  });
  const silverHandleMat = new THREE.MeshStandardMaterial({
    color: 0xd4dae0,
    roughness: 0.25,
    metalness: 0.82,
  });

  // Low flagstone foundation base & front threshold step
  const baseSlab = new THREE.Mesh(
    new THREE.BoxGeometry(shDepth + 0.42, 0.08, shWidth + 0.2),
    curbMat
  );
  baseSlab.position.set(0.16, 0.04, 0);
  baseSlab.receiveShadow = true;
  summerHouse.add(baseSlab);

  // Main Summer House timber shell
  const bodyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(shDepth, shHeight, shWidth),
    sageCladMat
  );
  bodyMesh.position.set(0, 0.08 + shHeight / 2, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  summerHouse.add(bodyMesh);

  // Crisp overhanging modern flat roof fascia + felt cap + seasonal Winter snow layer
  const roofOverhang = new THREE.Mesh(
    new THREE.BoxGeometry(shDepth + 0.36, 0.14, shWidth + 0.24),
    sageTrimMat
  );
  roofOverhang.position.set(0.1, 0.08 + shHeight + 0.06, 0);
  roofOverhang.castShadow = true;
  roofOverhang.receiveShadow = true;
  summerHouse.add(roofOverhang);

  const roofTopFelt = new THREE.Mesh(
    new THREE.BoxGeometry(shDepth + 0.28, 0.04, shWidth + 0.16),
    roofDarkMat
  );
  roofTopFelt.position.set(0.1, 0.08 + shHeight + 0.14, 0);
  roofTopFelt.receiveShadow = true;
  summerHouse.add(roofTopFelt);

  const shRoofSnow = new THREE.Mesh(
    new THREE.BoxGeometry(shDepth + 0.24, 0.065, shWidth + 0.14),
    snowMat
  );
  shRoofSnow.position.set(0.1, 0.08 + shHeight + 0.18, 0);
  shRoofSnow.visible = false;
  summerHouse.add(shRoofSnow);
  snowCaps.push(shRoofSnow);

  // East-facing front facade (+X = shDepth/2 = +0.91):
  const frontX = shDepth / 2 + 0.012;

  // Cosy backlit interior backing behind the French glass doors (glows warmly at Evening/Night!)
  const summerHouseInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x3b352c,
    emissive: 0xffbc58,
    emissiveIntensity: 0.04,
    roughness: 0.9,
  });
  const summerHouseGlassMat = new THREE.MeshStandardMaterial({
    color: 0x8fb4c8,
    emissive: 0xffc66e,
    emissiveIntensity: 0.02,
    roughness: 0.16,
    metalness: 0.18,
    transparent: true,
    opacity: 0.44,
  });

  // Left/South 3-Bay Tall French Glass Doors & Sidelights (local Z: -0.68 .. +1.84 -> width 2.52m!)
  const frenchCenterZ = 0.58;
  const frenchW = 2.48;
  const frenchH = 1.98;
  const frenchBaseY = 0.16;

  // Warm interior recessed wall panel
  const interiorBack = new THREE.Mesh(
    new THREE.PlaneGeometry(frenchW - 0.1, frenchH - 0.1),
    summerHouseInteriorMat
  );
  interiorBack.rotation.y = Math.PI / 2;
  interiorBack.position.set(frontX + 0.004, frenchBaseY + frenchH / 2, frenchCenterZ);
  summerHouse.add(interiorBack);

  // Subtle silhouette of cosy sofa & lamp inside Summer House window!
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(frenchW - 0.12, frenchH - 0.12),
    summerHouseGlassMat
  );
  glassPane.rotation.y = Math.PI / 2;
  glassPane.position.set(frontX + 0.022, frenchBaseY + frenchH / 2, frenchCenterZ);
  summerHouse.add(glassPane);

  // Outer warm-oak / pale-sage French door surround frame + 4 vertical stiles (3 tall bays!)
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, frenchW + 0.08), oakFrameMat);
  topFrame.position.set(frontX + 0.02, frenchBaseY + frenchH, frenchCenterZ);
  const botFrame = topFrame.clone();
  botFrame.position.y = frenchBaseY;
  summerHouse.add(topFrame, botFrame);

  for (const frac of [0, 1 / 3, 2 / 3, 1]) {
    const pz = frenchCenterZ - frenchW / 2 + frac * frenchW;
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.06, frenchH + 0.06, 0.075), oakFrameMat);
    stile.position.set(frontX + 0.022, frenchBaseY + frenchH / 2, pz);
    summerHouse.add(stile);
  }
  // Subtle lower door kick-panels & chrome handles on the French doors
  const kickBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, frenchW), oakFrameMat);
  kickBar.position.set(frontX + 0.022, frenchBaseY + 0.14, frenchCenterZ);
  summerHouse.add(kickBar);

  for (const hz of [frenchCenterZ - 0.08, frenchCenterZ + 0.08]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.022), silverHandleMat);
    handle.position.set(frontX + 0.052, frenchBaseY + 0.96, hz);
    summerHouse.add(handle);
  }

  // Right/North Matching Sage-Green Vertical-Plank Side Shed Door (local Z: -1.86 .. -0.92)
  const shedCenterZ = -1.39;
  const shedDoorW = 0.92;
  const shedDoorH = 1.96;
  const shedDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, shedDoorH, shedDoorW),
    sageCladMat
  );
  shedDoor.position.set(frontX + 0.018, frenchBaseY + shedDoorH / 2, shedCenterZ);
  shedDoor.castShadow = true;
  summerHouse.add(shedDoor);

  // Door border frame + silver handle & hinges
  const shedTrimTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.06, shedDoorW + 0.08),
    sageTrimMat
  );
  shedTrimTop.position.set(frontX + 0.022, frenchBaseY + shedDoorH + 0.02, shedCenterZ);
  summerHouse.add(shedTrimTop);
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, shedDoorH + 0.04, 0.055),
      sageTrimMat
    );
    jamb.position.set(
      frontX + 0.022,
      frenchBaseY + shedDoorH / 2,
      shedCenterZ + side * (shedDoorW / 2 + 0.02)
    );
    summerHouse.add(jamb);
  }
  const shedHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.024), silverHandleMat);
  shedHandle.position.set(frontX + 0.055, frenchBaseY + 0.96, shedCenterZ + 0.34);
  summerHouse.add(shedHandle);

  // Charming detail from Photo 2: slender wooden garden broom leaning against the North-East corner!
  const broomStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 1.38, 6),
    new THREE.MeshStandardMaterial({ color: 0xbc8c5b, roughness: 0.85 })
  );
  broomStick.position.set(frontX + 0.14, 0.72, -1.96);
  broomStick.rotation.z = -0.18;
  const broomHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.1, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xa64b3b, roughness: 0.88 })
  );
  broomHead.position.set(frontX + 0.27, 0.12, -1.96);
  summerHouse.add(broomStick, broomHead);

  group.add(summerHouse);

  return {
    group,
    festoonBulbMat,
    summerHouseGlassMat,
    summerHouseInteriorMat,
    snowCaps,
    patioSeatTargets,
  };
}
