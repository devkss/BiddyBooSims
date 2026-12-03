import * as THREE from 'three';
import yellowStripedVelvetDataUrl from '../../assets/yellow_striped_velvet.jpg?inline';

let cachedMeshTex: THREE.CanvasTexture | null = null;
let cachedSihooLogoTex: THREE.CanvasTexture | null = null;
let cachedYellowVelvetTex: THREE.Texture | null = null;
let cachedYellowVelvetHorizTex: THREE.Texture | null = null;

function createTube(
  points: Array<[number, number, number]>,
  radius: number,
  material: THREE.Material,
  tubularSegments = 24,
  radialSegments = 8,
  closed = false
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, closed);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Generates a realistic breathable perforated black office-chair mesh texture
 * with alpha cutouts so the signature SIHOO rear A-frame spine shows right through!
 */
function getBreathableMeshTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedMeshTex) return cachedMeshTex;

  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, S, S);
  // Dark woven mesh fabric threads
  ctx.fillStyle = 'rgba(22, 23, 27, 0.94)';
  ctx.fillRect(0, 0, S, S);

  // Punch crisp diamond/hex micro-perforations through the mesh!
  ctx.globalCompositeOperation = 'destination-out';
  const step = 8;
  for (let row = 0; row < S / step; row++) {
    const offsetX = (row % 2) * (step / 2);
    for (let col = 0; col < S / step + 1; col++) {
      const cx = col * step + offsetX;
      const cy = row * step + step / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 2.3, 1.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMeshTex = tex;
  return tex;
}

/**
 * Generates the signature matte-black & orange "SIHOO" rear spine badge.
 */
function getSihooBadgeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSihooLogoTex) return cachedSihooLogoTex;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1b1d21';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#d97236';
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SIHOO', 64, 25);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSihooLogoTex = tex;
  return tex;
}

function getYellowStripedVelvetTexture(rotated90 = false): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  if (!rotated90 && cachedYellowVelvetTex) return cachedYellowVelvetTex;
  if (rotated90 && cachedYellowVelvetHorizTex) return cachedYellowVelvetHorizTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm mustard fallback while data URL decodes synchronously
  ctx.fillStyle = '#c59c44';
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;

  const img = new Image();
  img.onload = () => {
    ctx.save();
    if (rotated90) {
      ctx.translate(256, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(img, 0, 0, 256, 256);
    ctx.restore();
    tex.needsUpdate = true;
  };
  img.src = yellowStripedVelvetDataUrl;

  if (rotated90) {
    cachedYellowVelvetHorizTex = tex;
  } else {
    cachedYellowVelvetTex = tex;
  }
  return tex;
}

/**
 * 1. SIHOO Ergonomic Mesh Office Chair (`sihoo_office_chair`, 1x1 footprint = 0.5m x 0.5m, facing +Z):
 *    Matches Front, Side, and Back Views of the user's reference photo:
 *    - 5-star arched brushed-aluminum base w/ 5 twin-wheel black hooded casters & grey rim rings
 *    - Pneumatic black sleeve + chrome piston shaft + under-seat tilt box & height lever paddle
 *    - Thick contoured black waterfall seat cushion + sculpted T-shaped adjustable black armrests
 *    - Curved translucent breathable black mesh backrest framed by ergonomic perimeter contour
 *    - Iconic SIHOO rear A-frame/Y-spine exo-skeleton w/ orange "SIHOO" badge, suspended lumbar pad
 *      & rear lumbar adjustment knob
 *    - Curved swan-neck stalk & adjustable black breathable mesh headrest!
 */
export function buildSihooOfficeChairMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SihooOfficeChair_Mesh';

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.56,
    metalness: 0.08,
  });
  const frameBlackMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.44,
    metalness: 0.14,
  });
  const seatFabricMat = new THREE.MeshStandardMaterial({
    color: 0x191b1f,
    roughness: 0.86,
    metalness: 0.02,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    roughness: 0.28,
    metalness: 0.72,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9dfe5,
    roughness: 0.16,
    metalness: 0.88,
  });
  const rimGreyMat = new THREE.MeshStandardMaterial({
    color: 0xb2b7be,
    roughness: 0.38,
    metalness: 0.28,
  });

  const meshTex = getBreathableMeshTexture();
  const breathableMeshMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e22,
    map: meshTex ?? undefined,
    roughness: 0.72,
    metalness: 0.04,
    transparent: meshTex !== null,
    alphaTest: 0.14,
    side: THREE.DoubleSide,
  });

  // 1. 5-Star Brushed Aluminum Base & 5 Twin-Wheel Hooded Casters (fits strictly inside radius <= 0.242m!)
  const hubY = 0.125;
  const legRadius = 0.212;
  const centerHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.056, 16),
    aluminumMat
  );
  centerHub.position.set(0, hubY, 0);
  centerHub.castShadow = true;
  root.add(centerHub);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2; // i=0 points straight forward (+Z) matching Front & Side views!
    const sx = Math.sin(a);
    const sz = Math.cos(a);

    // Gracefully arched satin-aluminum base leg
    const leg = createTube(
      [
        [sx * 0.025, hubY + 0.008, sz * 0.025],
        [sx * 0.115, hubY - 0.006, sz * 0.115],
        [sx * legRadius, 0.068, sz * legRadius],
      ],
      0.014,
      aluminumMat,
      12,
      8
    );
    root.add(leg);

    // Caster socket + hooded twin wheels w/ signature light-grey side ring accents touching y = 0!
    const casterGroup = new THREE.Group();
    casterGroup.position.set(sx * legRadius, 0, sz * legRadius);
    casterGroup.rotation.y = a;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.028, 10), matteBlackMat);
    stem.position.set(0, 0.054, 0);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.024, 0.036), matteBlackMat);
    hood.position.set(0, 0.034, 0);
    casterGroup.add(stem, hood);

    for (const wx of [-0.013, 0.013]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.011, 14), matteBlackMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.021, 0);
      wheel.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.0125, 12), rimGreyMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.021, 0);
      casterGroup.add(wheel, rim);
    }
    root.add(casterGroup);
  }

  // 2. Pneumatic Gas-Lift Column (black outer cylinder + chrome piston shaft!) & Under-Seat Mechanism
  const gasLower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.026, 0.16, 14),
    matteBlackMat
  );
  gasLower.position.set(0, 0.18, 0);
  gasLower.castShadow = true;
  const gasChrome = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 12), chromeMat);
  gasChrome.position.set(0, 0.31, 0);
  const mechBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.052, 0.17), matteBlackMat);
  mechBox.position.set(0, 0.398, -0.01);
  mechBox.castShadow = true;
  const tiltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.055, 12), matteBlackMat);
  tiltKnob.position.set(0, 0.365, 0.065);
  tiltKnob.rotation.x = 0.28;
  // Side height-adjustment paddle lever sticking out to -X (matching Front & Back views!)
  const leverRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 8), matteBlackMat);
  leverRod.rotation.z = Math.PI / 2;
  leverRod.position.set(-0.11, 0.388, -0.02);
  const leverPad = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.022), matteBlackMat);
  leverPad.position.set(-0.175, 0.388, -0.02);
  root.add(gasLower, gasChrome, mechBox, tiltKnob, leverRod, leverPad);

  // 3. Thick Contoured Black Waterfall Seat Cushion (`y = 0.425 .. 0.505m`)
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.18, 0.012);
  seatShape.lineTo(0.16, 0.008);
  seatShape.quadraticCurveTo(0.215, 0.014, 0.212, 0.044);
  seatShape.quadraticCurveTo(0.205, 0.074, 0.135, 0.078);
  seatShape.lineTo(-0.145, 0.074);
  seatShape.quadraticCurveTo(-0.198, 0.068, -0.195, 0.036);
  seatShape.closePath();

  const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 16,
  });
  // Extrude was drawn in XY (X = front-to-back depth, Y = thickness), rotate so +X -> +Z!
  seatGeo.translate(0, 0, -0.18);
  seatGeo.rotateY(-Math.PI / 2);
  const seatMesh = new THREE.Mesh(seatGeo, seatFabricMat);
  seatMesh.position.set(0, 0.422, 0.005);
  seatMesh.castShadow = true;
  seatMesh.receiveShadow = true;
  root.add(seatMesh);

  // Molded dark under-seat shell
  const seatShell = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.024, 0.34), frameBlackMat);
  seatShell.position.set(0, 0.426, -0.005);
  root.add(seatShell);

  // 4. T-Shaped Sculpted Black Adjustable Armrests (`x = ±0.215m`, max |x| <= 0.244m!)
  for (const sx of [-1, 1]) {
    // Under-seat L-bracket arm support
    const bracket = createTube(
      [
        [sx * 0.1, 0.408, -0.02],
        [sx * 0.198, 0.412, -0.015],
        [sx * 0.214, 0.475, -0.005],
      ],
      0.014,
      frameBlackMat,
      10,
      8
    );
    root.add(bracket);

    // Adjustable vertical armrest post w/ slight ergonomic forward cant
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.185, 0.038), matteBlackMat);
    post.position.set(sx * 0.215, 0.562, 0.008);
    post.rotation.x = 0.12;
    post.castShadow = true;
    root.add(post);

    // Padded contoured horizontal armrest top pad
    const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, 0.205), frameBlackMat);
    armPad.position.set(sx * 0.216, 0.658, 0.018);
    armPad.castShadow = true;
    armPad.receiveShadow = true;
    const armCapFront = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.027, 0.024, 12),
      frameBlackMat
    );
    armCapFront.position.set(sx * 0.216, 0.658, 0.118);
    const armCapBack = armCapFront.clone();
    armCapBack.position.z = -0.082;
    root.add(armPad, armCapFront, armCapBack);
  }

  // 5. Iconic SIHOO Ergonomic Curved Mesh Backrest + A/Y-Frame Exo-Skeleton + Lumbar Pad!
  //    Backrest spans y = 0.50 .. 0.96m with authentic ergonomic lumbar S-curve in Z!
  const backBottomZ = -0.175;
  const backLumbarZ = -0.152;
  const backTopZ = -0.212;

  // Sculpted matte-black perimeter shield frame (wider at shoulders ±0.195m, tapered at waist ±0.165m!)
  const perimeterPts: Array<[number, number, number]> = [
    [-0.145, 0.505, backBottomZ],
    [-0.165, 0.65, backLumbarZ],
    [-0.198, 0.895, backTopZ + 0.008],
    [-0.17, 0.955, backTopZ],
    [0, 0.942, backTopZ - 0.008],
    [0.17, 0.955, backTopZ],
    [0.198, 0.895, backTopZ + 0.008],
    [0.165, 0.65, backLumbarZ],
    [0.145, 0.505, backBottomZ],
    [0, 0.495, backBottomZ - 0.01],
  ];
  const backFrame = createTube(perimeterPts, 0.016, frameBlackMat, 48, 10, true);
  root.add(backFrame);

  // Curved translucent breathable woven mesh surface stretched taut inside the backrest perimeter!
  const meshSegsX = 12;
  const meshSegsY = 14;
  const meshGeo = new THREE.PlaneGeometry(1, 1, meshSegsX, meshSegsY);
  const posAttr = meshGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const u = posAttr.getX(i); // -0.5 .. +0.5
    const v = posAttr.getY(i) + 0.5; // 0 (bottom) .. 1 (top)
    const halfW = 0.148 + v * 0.044 - Math.sin(v * Math.PI) * 0.008;
    const x = u * 2 * halfW;
    const y = 0.505 + v * 0.442;
    // Ergonomic S-curve lumbar bulge + gentle horizontal wrap around torso!
    const zSpine =
      backBottomZ * (1 - v) +
      backTopZ * v +
      Math.sin(v * Math.PI) * 0.036;
    const zWrap = (u * 2) * (u * 2) * 0.022;
    posAttr.setXYZ(i, x, y, zSpine + zWrap);
  }
  meshGeo.computeVertexNormals();
  const backMeshSurface = new THREE.Mesh(meshGeo, breathableMeshMat);
  backMeshSurface.castShadow = true;
  backMeshSurface.receiveShadow = true;
  root.add(backMeshSurface);

  // Iconic Curved Rear J-Spine connecting under-seat mechanism up the back (`Side View` & `Back View`!)
  const jSpine = createTube(
    [
      [0, 0.402, -0.05],
      [0, 0.415, -0.18],
      [0, 0.495, -0.215],
      [0, 0.62, -0.195],
    ],
    0.024,
    frameBlackMat,
    18,
    10
  );
  root.add(jSpine);

  // Signature SIHOO Open A-Frame / Y-Spine Rear Exo-Skeleton (clearly visible from Front & Back!)
  for (const sx of [-1, 1]) {
    const strut = createTube(
      [
        [sx * 0.02, 0.495, -0.205],
        [sx * 0.135, 0.64, -0.185],
        [sx * 0.09, 0.78, -0.202],
        [sx * 0.016, 0.935, backTopZ - 0.012],
      ],
      0.015,
      frameBlackMat,
      20,
      8
    );
    root.add(strut);
  }

  // Upper center vertical spine boss + tiny orange "SIHOO" logo badge on Back View!
  const spineBoss = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.14, 0.024), matteBlackMat);
  spineBoss.position.set(0, 0.87, backTopZ - 0.018);
  spineBoss.castShadow = true;
  root.add(spineBoss);

  const logoTex = getSihooBadgeTexture();
  if (logoTex) {
    const badge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.048, 0.018),
      new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.4 })
    );
    badge.rotation.y = Math.PI; // Faces straight backward (-Z) on Back View!
    badge.position.set(0, 0.918, backTopZ - 0.031);
    root.add(badge);
  }

  // Adjustable Sculpted Elliptical Black Lumbar Support Pad + Rear Adjustment Dial Knob!
  const lumbarPad = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 16, 12),
    matteBlackMat
  );
  lumbarPad.scale.set(1.45, 0.68, 0.34);
  lumbarPad.position.set(0, 0.645, backLumbarZ - 0.014);
  lumbarPad.castShadow = true;
  const lumbarKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.032, 14),
    frameBlackMat
  );
  lumbarKnob.rotation.x = Math.PI / 2;
  lumbarKnob.position.set(0, 0.645, backLumbarZ - 0.044);
  root.add(lumbarPad, lumbarKnob);

  // 6. Curved Swan-Neck Headrest Stalk & Wide Curved Breathable Mesh Headrest (`y = 1.04 .. 1.18m`)!
  const neckStalk = createTube(
    [
      [0, 0.92, backTopZ - 0.018],
      [0, 1.005, backTopZ - 0.024],
      [0, 1.065, backTopZ + 0.018],
    ],
    0.013,
    frameBlackMat,
    14,
    8
  );
  root.add(neckStalk);

  // Curved matte-black headrest frame + translucent mesh pillow
  const headCenterY = 1.118;
  const headZ = backTopZ + 0.042;
  const headPts: Array<[number, number, number]> = [
    [-0.1, headCenterY - 0.052, headZ - 0.008],
    [-0.122, headCenterY + 0.048, headZ - 0.012],
    [0, headCenterY + 0.042, headZ + 0.006],
    [0.122, headCenterY + 0.048, headZ - 0.012],
    [0.1, headCenterY - 0.052, headZ - 0.008],
    [0, headCenterY - 0.058, headZ + 0.006],
  ];
  const headFrame = createTube(headPts, 0.013, frameBlackMat, 32, 8, true);
  root.add(headFrame);

  const headMeshGeo = new THREE.PlaneGeometry(0.22, 0.098, 8, 6);
  const hPos = headMeshGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const hx = hPos.getX(i);
    const hy = hPos.getY(i);
    // Gentle pillow concavity matching Front & Side views
    const hz = -hx * hx * 0.9 + Math.cos((hy / 0.05) * 1.1) * 0.012;
    hPos.setXYZ(i, hx, hy, hz);
  }
  headMeshGeo.computeVertexNormals();
  const headMesh = new THREE.Mesh(headMeshGeo, breathableMeshMat);
  headMesh.position.set(0, headCenterY, headZ - 0.002);
  headMesh.rotation.x = -0.18;
  headMesh.castShadow = true;
  root.add(headMesh);

  return root;
}

/**
 * 2. Mustard-Yellow Striped Velvet Dining Chair (`striped_yellow_chair`, 1x1 footprint = 0.5m x 0.5m, facing +Z):
 *    Matches Front, Side, and Back Views of the user's reference photo:
 *    - Real vertical-striped mustard-gold / ochre / warm-taupe / cream velvet fabric swatch!
 *    - Deep rounded plush upholstered seat cushion (`y = 0.37 .. 0.47m`) w/ continuous front-to-back stripes
 *    - Tall gently reclined straight-backed upholstered backrest (`y = 0.46 .. 0.94m`) w/ single centered
 *      tufted fabric-covered ochre button & soft dimple on the front!
 *    - Four sleek tapered dark espresso/mahogany wooden legs (straight tapered front legs + gracefully
 *      swept-back curved rear legs matching the Side View!).
 */
export function buildStripedYellowChairMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'StripedYellowChair_Mesh';

  const velvetVertTex = getYellowStripedVelvetTexture(false);
  const velvetHorizTex = getYellowStripedVelvetTexture(true);

  const velvetVertMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(velvetVertTex ? { map: velvetVertTex } : {}),
    roughness: 0.86,
    metalness: 0.02,
  });
  const velvetHorizMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(velvetHorizTex ? { map: velvetHorizTex } : {}),
    roughness: 0.86,
    metalness: 0.02,
  });
  const buttonMat = new THREE.MeshStandardMaterial({
    color: 0xb99242,
    roughness: 0.78,
    metalness: 0.03,
  });
  const dimpleMat = new THREE.MeshStandardMaterial({
    color: 0x6f5320,
    roughness: 0.92,
  });
  const underFabricMat = new THREE.MeshStandardMaterial({ color: 0x26221e, roughness: 0.95 });
  const espressoWoodMat = new THREE.MeshStandardMaterial({
    color: 0x362217, // Rich dark espresso mahogany legs matching Photo 2!
    roughness: 0.48,
    metalness: 0.04,
  });

  // 1. Plush Rounded Striped-Velvet Seat Cushion (`w = 0.42m, d = 0.40m, y = 0.375 .. 0.472m`)
  //    BoxGeometry face order: [+X (side), -X (side), +Y (top), -Y (under), +Z (front), -Z (back)]
  //    On +Y (top), texture V runs along Z so vertical stripes run cleanly Front <-> Back!
  //    On +Z (front apron), vertical stripes continue seamlessly straight down the front!
  //    On ±X (left/right sides), horizontal rotated texture shows clean lengthwise stripes matching Side View!
  const seatW = 0.42;
  const seatH = 0.088;
  const seatD = 0.345;
  const seatY = 0.375 + seatH / 2;
  const seatZ = 0.068; // z = -0.1045 .. +0.2405m (clears rear wall skirting -0.1675m & stays <= +0.25m!)

  const seatBody = new THREE.Mesh(
    new THREE.BoxGeometry(seatW, seatH, seatD),
    [
      velvetHorizMat, // +X side (horizontal stripes matching Side View!)
      velvetHorizMat, // -X side
      velvetVertMat, // +Y top (stripes running front-to-back!)
      underFabricMat, // -Y underside
      velvetVertMat, // +Z front apron (vertical stripes!)
      velvetVertMat, // -Z back
    ]
  );
  seatBody.position.set(0, seatY, seatZ);
  seatBody.castShadow = true;
  seatBody.receiveShadow = true;
  root.add(seatBody);

  // Softly crowned upper plush seat pad & rounded waterfall front roll
  const seatCrown = new THREE.Mesh(
    new THREE.BoxGeometry(seatW - 0.024, 0.022, seatD - 0.024),
    [velvetHorizMat, velvetHorizMat, velvetVertMat, underFabricMat, velvetVertMat, velvetVertMat]
  );
  seatCrown.position.set(0, seatY + seatH / 2 + 0.006, seatZ);
  seatCrown.receiveShadow = true;
  root.add(seatCrown);

  const frontRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, seatW - 0.008, 12),
    velvetHorizMat
  );
  frontRoll.rotation.z = Math.PI / 2;
  frontRoll.position.set(0, seatY + 0.024, seatZ + seatD / 2 - 0.014);
  frontRoll.castShadow = true;
  root.add(frontRoll);

  // 2. Tall Gently Reclined Plush Striped-Velvet Backrest (`y = 0.45 .. 0.93m`, tilted -9.5° back!)
  //    Positioned so top crest clears rear wall skirting (-0.1675m) cleanly when placed flush against a wall!
  const backW = 0.388;
  const backH = 0.47;
  const backD = 0.058;

  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0.455, -0.056);
  backPivot.rotation.x = -0.165; // Graceful ~9.5° dining chair recline matching Side View!

  const backMain = new THREE.Mesh(
    new THREE.BoxGeometry(backW, backH, backD),
    [
      velvetVertMat,
      velvetVertMat,
      velvetVertMat,
      velvetVertMat,
      velvetVertMat,
      velvetVertMat,
    ]
  );
  backMain.position.set(0, backH / 2, 0);
  backMain.castShadow = true;
  backMain.receiveShadow = true;
  backPivot.add(backMain);

  // Soft rounded upholstered top crest roll
  const topCrest = new THREE.Mesh(
    new THREE.CylinderGeometry(backD / 2, backD / 2, backW - 0.006, 14),
    velvetHorizMat
  );
  topCrest.rotation.z = Math.PI / 2;
  topCrest.position.set(0, backH, 0);
  topCrest.castShadow = true;
  backPivot.add(topCrest);

  // Signature Single Centered Tufted Button & Recessed Dimple on Front of Backrest (Photo 2 Front View!)
  const btnY = backH * 0.56;
  const dimple = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.015, 0.008, 16), dimpleMat);
  dimple.rotation.x = Math.PI / 2;
  dimple.position.set(0, btnY, backD / 2 + 0.001);
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 10), buttonMat);
  button.scale.set(1.0, 1.0, 0.55);
  button.position.set(0, btnY, backD / 2 + 0.004);
  button.castShadow = true;
  backPivot.add(dimple, button);

  root.add(backPivot);

  // 3. Four Sleek Tapered Dark Espresso Wooden Legs (`y = 0 .. 0.38m`)
  //    2 Straight tapered square front legs + 2 continuous smooth swept-back curved rear legs!
  const buildCurvedTaperedLegGeo = (): THREE.BufferGeometry => {
    const segs = 12;
    const positions: number[] = [];
    const slice = (i: number) => {
      const t = i / segs;
      const y = 0.38 * (1 - t);
      const zc = -0.092 - t * t * 0.06;
      const h = (0.032 * (1 - t * 0.34)) / 2;
      return {
        fl: [-h, y, zc + h] as [number, number, number],
        fr: [h, y, zc + h] as [number, number, number],
        br: [h, y, zc - h] as [number, number, number],
        bl: [-h, y, zc - h] as [number, number, number],
      };
    };
    const pushQuad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number]
    ) => {
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    };

    for (let i = 0; i < segs; i++) {
      const top = slice(i);
      const bot = slice(i + 1);
      // Outward-facing CCW quads on all 4 crisp square leg faces
      pushQuad(bot.fl, bot.fr, top.fr, top.fl); // Front (+Z)
      pushQuad(bot.fr, bot.br, top.br, top.fr); // Right (+X)
      pushQuad(bot.br, bot.bl, top.bl, top.br); // Back (-Z)
      pushQuad(bot.bl, bot.fl, top.fl, top.bl); // Left (-X)
    }
    const topCap = slice(0);
    pushQuad(topCap.fl, topCap.fr, topCap.br, topCap.bl);
    const botCap = slice(segs);
    pushQuad(botCap.bl, botCap.br, botCap.fr, botCap.fl);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const rearLegGeo = buildCurvedTaperedLegGeo();

  for (const sx of [-1, 1]) {
    const legX = sx * 0.175;

    // Straight tapered square front leg (`CylinderGeometry` w/ 4 radial segments rotated 45°!)
    const frontLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.015, 0.38, 4),
      espressoWoodMat
    );
    frontLeg.rotation.y = Math.PI / 4;
    frontLeg.position.set(legX, 0.19, 0.212);
    frontLeg.castShadow = true;
    frontLeg.receiveShadow = true;
    root.add(frontLeg);

    // Continuous smooth swept-back curved espresso rear leg matching Side View (`z = -0.092 -> -0.152m`)!
    const rearLeg = new THREE.Mesh(rearLegGeo, espressoWoodMat);
    rearLeg.position.x = legX;
    rearLeg.castShadow = true;
    rearLeg.receiveShadow = true;
    root.add(rearLeg);
  }

  return root;
}
