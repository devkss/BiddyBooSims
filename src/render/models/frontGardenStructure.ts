import * as THREE from 'three';
import { BmwE93Convertible } from './bmwE93Convertible';
import {
  createCharcoalSlateTexture,
  createFenceTimberTexture,
  createGardenWallBrickTexture,
  createPavementTexture,
  createPeaGravelTexture,
  createTerracottaBrickTexture,
} from '../textures/GardenTextureFactory';

const GRASS_Y = -0.11;

export interface FrontGardenBuildResult {
  group: THREE.Group;
  bmwCar: BmwE93Convertible;
  snowCaps: THREE.Object3D[];
}

/**
 * Photo-matched East Front Garden, North Side Gravel Driveway & British Street (matching Photo 1!):
 * - Enclosed light beige/cream pea-gravel front garden (X: 12.50 .. 15.10, Z: 0.05 .. 6.85)
 * - 5 dark charcoal riven slate rectangular stepping stones leading from the wooden front gate
 *   straight up to the Front Door threshold + slate doorstep
 * - Pair of authentic British Wheelie Bins (charcoal-grey & warm brown garden waste) tucked
 *   neatly against the front brick wall under the Georgian Living Room window
 * - Low Victorian yellow-buff brick boundary wall with red-terracotta brick-on-edge coping,
 *   square brick gate piers & dark-stained vertical-slatted wooden front gate swung invitingly open
 * - Weathered British street footpath/pavement with granite kerb, inset utility cover & tarmac road
 * - Matching pea-gravel North side driveway with brown rear timber fence & parked compact red car!
 *
 * Strictly adds ZERO PointLights.
 */
export function buildFrontGardenStructure(): FrontGardenBuildResult {
  const group = new THREE.Group();
  group.name = 'East_Front_Garden_Ensemble';
  const snowCaps: THREE.Object3D[] = [];

  const brickWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createGardenWallBrickTexture(),
    roughness: 0.88,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createTerracottaBrickTexture(),
    roughness: 0.84,
  });
  const gravelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createPeaGravelTexture(),
    roughness: 0.96,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createCharcoalSlateTexture(),
    roughness: 0.72,
    metalness: 0.05,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.65,
    metalness: 0.02,
  });

  // 1. Enclosed Light Pea-Gravel Front Garden Surface (X: 12.50 .. 15.14, Z: 0.02 .. 6.88)
  const frontGravel = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.05, 6.9), gravelMat);
  frontGravel.name = 'Front_Pea_Gravel_Yard';
  frontGravel.position.set(13.84, GRASS_Y + 0.022, 3.45);
  frontGravel.receiveShadow = true;
  group.add(frontGravel);

  // 2. Dark Charcoal Slate Stepping Stones (from open wooden front gate -> Front Door threshold!)
  const stonesGroup = new THREE.Group();
  stonesGroup.name = 'Front_Slate_Stepping_Stones';
  const stoneSpecs = [
    { x: 13.02, z: 1.0, w: 0.44, d: 0.68, rot: 0.04 },
    { x: 13.48, z: 1.15, w: 0.42, d: 0.68, rot: -0.14 },
    { x: 13.94, z: 1.32, w: 0.42, d: 0.68, rot: -0.16 },
    { x: 14.38, z: 1.48, w: 0.42, d: 0.68, rot: -0.15 },
    { x: 14.84, z: 1.62, w: 0.44, d: 0.7, rot: -0.06 },
  ];
  for (const s of stoneSpecs) {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.042, s.d), slateMat);
    stone.position.set(s.x, GRASS_Y + 0.056, s.z);
    stone.rotation.y = s.rot;
    stone.receiveShadow = true;
    stone.castShadow = true;
    stonesGroup.add(stone);
  }
  // Raised dark-brick/slate doorstep right outside Front Door
  const doorstep = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.04), slateMat);
  doorstep.position.set(12.66, GRASS_Y + 0.06, 1.0);
  doorstep.receiveShadow = true;
  stonesGroup.add(doorstep);
  group.add(stonesGroup);

  // 3. Pair of Authentic British Wheelie Bins (Charcoal-Grey + Warm Brown, matching Photo 1!)
  const binsGroup = new THREE.Group();
  binsGroup.name = 'Front_Garden_Wheelie_Bins';

  const makeWheelieBin = (bodyHex: number, lidHex: number, x: number, z: number, yaw: number) => {
    const bin = new THREE.Group();
    bin.position.set(x, GRASS_Y + 0.045, z);
    bin.rotation.y = yaw;
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.56 });
    const lidMat = new THREE.MeshStandardMaterial({ color: lidHex, roughness: 0.5 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.82 });

    // Tapered upright bin body (~0.52m x 0.92m x 0.48m)
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.88, 4), bodyMat);
    body.rotation.y = Math.PI / 4;
    body.scale.set(1.06, 1.0, 0.94);
    body.position.y = 0.48;
    body.castShadow = true;
    body.receiveShadow = true;
    bin.add(body);

    // Moulded top collar rim
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.06, 0.44), bodyMat);
    rim.position.y = 0.91;
    rim.castShadow = true;
    bin.add(rim);

    // Slight sloped hinged lid + rear handle bar
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.06, 0.46), lidMat);
    lid.position.set(0.01, 0.96, 0);
    lid.rotation.z = -0.05;
    lid.castShadow = true;
    bin.add(lid);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6), wheelMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(-0.24, 0.96, 0);
    bin.add(handle);

    // Twin rear black rubber wheels
    for (const wz of [-0.19, 0.19]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 10), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(-0.18, 0.085, wz);
      bin.add(wheel);
    }

    // Winter snow dusting on bin lid
    const binSnow = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.035, 0.41), snowMat);
    binSnow.position.set(0.01, 1.0, 0);
    binSnow.visible = false;
    bin.add(binSnow);
    snowCaps.push(binSnow);

    return bin;
  };

  // Tucked cleanly against East front wall (X=12.5) south of Front Door (Z=1.0)
  binsGroup.add(makeWheelieBin(0x3a4046, 0x31363c, 12.88, 2.18, 0.06)); // Charcoal-grey general waste bin
  binsGroup.add(makeWheelieBin(0x7c5b44, 0x6f503b, 12.91, 2.78, -0.05)); // Warm brown garden waste bin
  group.add(binsGroup);

  // 4. Low Victorian Buff-Brick Front Garden Boundary Wall + Terracotta Coping + Gate Piers
  const wallGroup = new THREE.Group();
  wallGroup.name = 'Front_Garden_Brick_Wall';
  const wallH = 0.88;
  const wallT = 0.22;

  const addLowBrickSection = (cx: number, cz: number, sx: number, sz: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, wallH, sz), brickWallMat);
    mesh.position.set(cx, GRASS_Y + wallH / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wallGroup.add(mesh);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.03, 0.1, sz + 0.03), copingMat);
    cap.position.set(cx, GRASS_Y + wallH + 0.05, cz);
    cap.castShadow = true;
    cap.receiveShadow = true;
    wallGroup.add(cap);

    const snow = new THREE.Mesh(new THREE.BoxGeometry(sx - 0.02, 0.04, sz - 0.02), snowMat);
    snow.position.set(cx, GRASS_Y + wallH + 0.115, cz);
    snow.visible = false;
    wallGroup.add(snow);
    snowCaps.push(snow);
  };

  // North return wall separating front garden from gravel side drive (Z = 0.06, X: 12.55 .. 15.10)
  addLowBrickSection(13.84, 0.06, 2.58, wallT);
  // Short East pier stub North of gate (X = 15.08, Z: 0.06 .. 0.78)
  addLowBrickSection(15.08, 0.42, wallT, 0.72);
  // East street-facing wall South of gate opening (X = 15.08, Z: 2.38 .. 6.88)
  addLowBrickSection(15.08, 4.63, wallT, 4.5);
  // South return wall enclosing front garden (Z = 6.86, X: 12.55 .. 15.10)
  addLowBrickSection(13.84, 6.86, 2.58, wallT);

  // Square Victorian brick piers flanking the open front gate (Z = 0.78 and Z = 2.38)
  for (const pz of [0.78, 2.38]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.32, wallH + 0.12, 0.32), brickWallMat);
    pier.position.set(15.08, GRASS_Y + (wallH + 0.12) / 2, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    const pierCap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.36), copingMat);
    pierCap.position.set(15.08, GRASS_Y + wallH + 0.17, pz);
    pierCap.castShadow = true;
    wallGroup.add(pier, pierCap);
  }
  group.add(wallGroup);

  // 5. Dark-Stained Wooden Slatted Front Gate (swung invitingly open inward ~62 deg, matching Photo 1!)
  const gatePivot = new THREE.Group();
  gatePivot.name = 'Front_Garden_Wooden_Gate';
  gatePivot.position.set(15.0, GRASS_Y + 0.05, 2.24);
  gatePivot.rotation.y = 1.08; // Swung inward cleanly so gate entrance Z: 0.85..2.22 stays wide open!

  const gateWoodMat = new THREE.MeshStandardMaterial({ color: 0x4e3927, roughness: 0.86 });
  const gateDarkMat = new THREE.MeshStandardMaterial({ color: 0x35261a, roughness: 0.9 });
  const gateW = 1.12;
  const gateH = 0.86;

  // Hinge timber post
  const hingePost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.98, 0.11), gateDarkMat);
  hingePost.position.set(0, 0.49, 0.04);
  hingePost.castShadow = true;
  gatePivot.add(hingePost);

  // Solid lower vertical slats + upper open vertical bars (distinctive Photo 1 gate style!)
  const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, gateW), gateWoodMat);
  lowerPanel.position.set(0, 0.3, -gateW / 2);
  lowerPanel.castShadow = true;
  gatePivot.add(lowerPanel);

  // Top & mid horizontal rails
  const topGateRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, gateW + 0.02), gateWoodMat);
  topGateRail.position.set(0, gateH, -gateW / 2);
  const midGateRail = topGateRail.clone();
  midGateRail.position.y = 0.58;
  gatePivot.add(topGateRail, midGateRail);

  // Side stiles + 5 vertical picket bars in the open upper section
  for (let i = 0; i <= 6; i++) {
    const gz = -(i / 6) * gateW;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, i === 0 || i === 6 ? gateH : 0.28, i === 0 || i === 6 ? 0.07 : 0.045),
      gateWoodMat
    );
    bar.position.set(0, i === 0 || i === 6 ? gateH / 2 + 0.02 : 0.72, gz);
    bar.castShadow = true;
    gatePivot.add(bar);
  }
  group.add(gatePivot);

  // 6. Weathered British Street Pavement / Footpath, Granite Kerb & Tarmac Street Edge (X: 15.18 .. 19.8)
  const streetGroup = new THREE.Group();
  streetGroup.name = 'East_British_Street_And_Pavement';

  const pavementMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createPavementTexture(),
    roughness: 0.94,
  });
  const pavement = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.07, 14.8), pavementMat);
  pavement.position.set(16.14, GRASS_Y + 0.032, 3.6);
  pavement.receiveShadow = true;
  streetGroup.add(pavement);

  // Granite kerbstone edging between pavement and tarmac road
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xa09d95, roughness: 0.9 });
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.085, 14.8), kerbMat);
  kerb.position.set(17.12, GRASS_Y + 0.038, 3.6);
  kerb.receiveShadow = true;
  streetGroup.add(kerb);

  // Inset dark utility/inspection cover on the footpath right outside the gate (Photo 1!)
  const ironCoverMat = new THREE.MeshStandardMaterial({
    color: 0x45494e,
    roughness: 0.68,
    metalness: 0.45,
  });
  const manholePatch = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.012, 0.82),
    new THREE.MeshStandardMaterial({ color: 0x5c5d5c, roughness: 0.92 })
  );
  manholePatch.position.set(16.02, GRASS_Y + 0.072, 2.45);
  const manholeLid = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.32), ironCoverMat);
  manholeLid.position.set(16.02, GRASS_Y + 0.076, 2.45);
  streetGroup.add(manholePatch, manholeLid);

  // Dark tarmac street strip with UK Resident Permit parking bay lines & crisp center markings
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.95 });
  const road = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.03, 14.8), tarmacMat);
  road.position.set(19.12, GRASS_Y + 0.012, 3.6);
  road.receiveShadow = true;
  streetGroup.add(road);

  const roadLineMat = new THREE.MeshStandardMaterial({ color: 0xe6e7e9, roughness: 0.8 });
  // UK Permit Holders parking bay dashed box lines right outside the house (Photo 1 & 2!)
  for (let bz = 1.05; bz <= 5.95; bz += 0.92) {
    const bayDash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.008, 0.56), roadLineMat);
    bayDash.position.set(19.28, GRASS_Y + 0.03, bz);
    streetGroup.add(bayDash);
  }
  for (const endZ of [0.68, 6.28]) {
    for (const bx of [17.65, 18.42, 19.05]) {
      const endDash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.09), roadLineMat);
      endDash.position.set(bx, GRASS_Y + 0.03, endZ);
      streetGroup.add(endDash);
    }
  }
  // Dashed street center line further out in the lane
  for (let lz = -2.4; lz <= 9.6; lz += 2.2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 1.05), roadLineMat);
    dash.position.set(20.42, GRASS_Y + 0.031, lz);
    streetGroup.add(dash);
  }

  // Interactive 2009 Alpine White BMW 335i E93 M-Sport Convertible parked right in the street bay!
  // Facing North (-Z) toward the wooden gate & gravel drive, passenger side flush to kerb (Photo 1!)
  const bmwCar = new BmwE93Convertible();
  bmwCar.root.position.set(18.24, GRASS_Y + 0.028, 3.48);
  bmwCar.root.rotation.y = Math.PI;
  streetGroup.add(bmwCar.root);

  group.add(streetGroup);

  // 7. North Side Pea-Gravel Driveway + Timber Rear Fence + Parked Red Compact Car (Photo 1 right!)
  const driveGroup = new THREE.Group();
  driveGroup.name = 'North_Side_Gravel_Driveway';

  const driveGravel = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.045, 2.58), gravelMat);
  driveGravel.position.set(9.85, GRASS_Y + 0.02, -1.32);
  driveGravel.receiveShadow = true;
  driveGroup.add(driveGravel);

  // Warm brown wooden rear driveway gate/fence at X = 4.48 (Photo 1 background behind red car!)
  const driveFenceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createFenceTimberTexture(),
    roughness: 0.9,
  });
  const driveFence = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.82, 2.58), driveFenceMat);
  driveFence.position.set(4.48, GRASS_Y + 0.91, -1.32);
  driveFence.castShadow = true;
  driveFence.receiveShadow = true;
  driveGroup.add(driveFence);

  // Compact metallic cherry-red hatchback parked cleanly on the North gravel drive (x = 9.0, z = -1.38)
  const carGroup = new THREE.Group();
  carGroup.name = 'Parked_Red_Driveway_Car';
  carGroup.position.set(9.05, GRASS_Y + 0.045, -1.38);

  const redPaintMat = new THREE.MeshStandardMaterial({
    color: 0xb81d2c,
    roughness: 0.28,
    metalness: 0.42,
  });
  const carGlassMat = new THREE.MeshStandardMaterial({
    color: 0x26323d,
    roughness: 0.14,
    metalness: 0.35,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.88 });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.65,
  });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });

  // Lower body + bonnet + hatchback cabin
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.56, 1.56), redPaintMat);
  lowerBody.position.set(0, 0.52, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  carGroup.add(lowerBody);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.5, 1.38), redPaintMat);
  cabin.position.set(-0.26, 1.02, 0);
  cabin.castShadow = true;
  carGroup.add(cabin);

  // Windshield, rear glass & side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 1.3), carGlassMat);
  windshield.position.set(0.68, 0.99, 0);
  windshield.rotation.z = -0.58;
  carGroup.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 1.41), carGlassMat);
  sideWindows.position.set(-0.26, 1.02, 0);
  carGroup.add(sideWindows);

  // Grille, headlights & taillights (facing East +X toward street!)
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.72), tireMat);
  grille.position.set(1.67, 0.44, 0);
  carGroup.add(grille);
  for (const lz of [-0.54, 0.54]) {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.26), lampMat);
    headlight.position.set(1.66, 0.58, lz);
    const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.26), tailMat);
    taillight.position.set(-1.66, 0.62, lz);
    carGroup.add(headlight, taillight);
  }
  // White UK front license plate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.44), lampMat);
  plate.position.set(1.69, 0.36, 0);
  carGroup.add(plate);

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.215, 10);
  hubGeo.rotateX(Math.PI / 2);
  for (const [wx, wz] of [
    [1.04, -0.74],
    [1.04, 0.74],
    [-1.04, -0.74],
    [-1.04, 0.74],
  ]) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.28, wz);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(wx, 0.28, wz);
    carGroup.add(tire, hub);
  }

  // Winter snow cap on car roof & bonnet
  const carRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.05, 1.28), snowMat);
  carRoofSnow.position.set(-0.26, 1.29, 0);
  carRoofSnow.visible = false;
  carGroup.add(carRoofSnow);
  snowCaps.push(carRoofSnow);

  driveGroup.add(carGroup);
  group.add(driveGroup);

  return { group, bmwCar, snowCaps };
}
