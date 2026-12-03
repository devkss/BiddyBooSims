import * as THREE from 'three';
import { markSharedTexture } from '../resourceManager';

let cachedLeatherColorTex: THREE.CanvasTexture | null = null;
let cachedLeatherBumpTex: THREE.CanvasTexture | null = null;

/**
 * Generates a realistic pebbled slate-navy top-grain leather color & bump texture pair
 * matching the user's real-life navy leather recliner armchair & matching sofa.
 */
function getPebbledNavyLeatherMaps(): {
  map: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') {
    return { map: null, bumpMap: null };
  }
  if (cachedLeatherColorTex && cachedLeatherBumpTex) {
    return { map: cachedLeatherColorTex, bumpMap: cachedLeatherBumpTex };
  }

  const S = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = S;
  colCanvas.height = S;
  const colCtx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = S;
  bumpCanvas.height = S;
  const bumpCtx = bumpCanvas.getContext('2d');

  if (!colCtx || !bumpCtx) {
    return { map: null, bumpMap: null };
  }

  // Rich luminous slate-navy pebbled leather base matching photo so sofa details pop even in wall shadow!
  colCtx.fillStyle = '#3b4f6e';
  colCtx.fillRect(0, 0, S, S);
  bumpCtx.fillStyle = '#707070';
  bumpCtx.fillRect(0, 0, S, S);

  // Deterministic pseudo-random pebbled leather grain micro-cells & subtle crease modulation
  let seed = 133791;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft broad leather grain mottling
  for (let i = 0; i < 65; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 14 + rand() * 28;
    const bright = rand() > 0.5;
    colCtx.fillStyle = bright ? 'rgba(92, 118, 158, 0.11)' : 'rgba(30, 42, 62, 0.1)';
    colCtx.beginPath();
    colCtx.arc(x, y, r, 0, Math.PI * 2);
    colCtx.fill();
  }

  // Fine pebbled top-grain texture cells (color + matching bump height!)
  for (let i = 0; i < 2400; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const rx = 1.4 + rand() * 2.1;
    const ry = 1.2 + rand() * 1.9;
    const tone = rand();

    colCtx.fillStyle =
      tone > 0.52 ? 'rgba(98, 124, 166, 0.24)' : 'rgba(34, 47, 69, 0.24)';
    colCtx.beginPath();
    colCtx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    colCtx.fill();

    const gVal = Math.round(92 + tone * 115);
    bumpCtx.fillStyle = `rgb(${gVal},${gVal},${gVal})`;
    bumpCtx.beginPath();
    bumpCtx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 2.2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 2.2);
  bumpMap.anisotropy = 4;

  cachedLeatherColorTex = markSharedTexture(map);
  cachedLeatherBumpTex = markSharedTexture(bumpMap);
  return { map, bumpMap };
}

/**
 * Helper to create a rounded 2D Shape centered on (0, 0) for plush beveled leather cushions.
 */
function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.9, hh * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/**
 * Creates a plush beveled leather pillow block centered at (0, 0, 0) with exact outer bounds
 * (w, h, d) including bevel expansion!
 */
function createPlushLeatherBlock(
  w: number,
  h: number,
  d: number,
  bevel: number,
  cornerRadius: number,
  mat: THREE.Material
): THREE.Mesh {
  const b = Math.min(bevel, w * 0.22, h * 0.22, d * 0.28);
  const innerW = Math.max(0.01, w - b * 2);
  const innerH = Math.max(0.01, h - b * 2);
  const innerD = Math.max(0.01, d - b * 2);

  const shape = roundedRectShape(innerW, innerH, Math.max(0.006, cornerRadius - b));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -innerD / 2);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

interface LeatherMaterials {
  leather: THREE.MeshStandardMaterial;
  leatherAccent: THREE.MeshStandardMaterial;
  seam: THREE.MeshStandardMaterial;
  stitch: THREE.MeshStandardMaterial;
  foot: THREE.MeshStandardMaterial;
}

function createLeatherMaterials(): LeatherMaterials {
  const { map, bumpMap } = getPebbledNavyLeatherMaps();
  const leather = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : 0x3b4f6e,
    ...(map ? { map } : {}),
    ...(bumpMap ? { bumpMap, bumpScale: 0.005 } : {}),
    roughness: 0.34, // Authentic supple satin sheen of pebbled top-grain leather!
    metalness: 0.07,
  });
  const leatherAccent = new THREE.MeshStandardMaterial({
    color: map ? 0xf5f8ff : 0x455b7d,
    ...(map ? { map } : {}),
    ...(bumpMap ? { bumpMap, bumpScale: 0.0045 } : {}),
    roughness: 0.32,
    metalness: 0.08,
  });
  const seam = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.04,
  });
  const stitch = new THREE.MeshStandardMaterial({
    color: 0x627a9e,
    roughness: 0.58,
    metalness: 0.05,
  });
  const foot = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.65,
    metalness: 0.12,
  });
  return { leather, leatherAccent, seam, stitch, foot };
}

/**
 * Builds one chunky squared-off step-down padded leather armrest matching the reference photo:
 * - Solid full-depth side pillar resting cleanly near the floor (`y = 0.022 .. 0.555m`)
 * - Rounded waterfall front fascia panel wrapping smoothly down the front edge
 * - Rear flat top-pad pillow separated by the characteristic horizontal recessed top seam!
 */
function buildReclinerArmrest(
  armW: number,
  zFront: number,
  zBack: number,
  mats: LeatherMaterials
): THREE.Group {
  const g = new THREE.Group();
  const totalD = zBack - zFront;
  const zMid = (zFront + zBack) / 2;

  // Main solid structural armrest block (`y = 0.024 .. 0.50m`)
  const mainBody = createPlushLeatherBlock(armW, 0.476, totalD - 0.01, 0.016, 0.032, mats.leather);
  mainBody.position.set(0, 0.024 + 0.476 / 2, zMid);
  g.add(mainBody);

  // Rear flat padded top-arm cushion (`back 66% of depth`, crisp topstitch border!)
  const rearPadD = totalD * 0.62;
  const rearPadZ = zBack - rearPadD / 2 - 0.012;
  const rearTopPad = createPlushLeatherBlock(
    armW - 0.004,
    0.095,
    rearPadD,
    0.018,
    0.03,
    mats.leatherAccent
  );
  rearTopPad.position.set(0, 0.518, rearPadZ);
  g.add(rearTopPad);

  // Forward waterfall rounded front arm bolster (`front 36% of depth`, wraps cleanly down front face!)
  const frontPadD = totalD * 0.36;
  const frontPadZ = zFront + frontPadD / 2;
  const frontTopWrap = createPlushLeatherBlock(
    armW - 0.002,
    0.535,
    frontPadD,
    0.024,
    0.044,
    mats.leather
  );
  frontTopWrap.position.set(0, 0.024 + 0.535 / 2, frontPadZ);
  g.add(frontTopWrap);

  // Signature recessed horizontal step-seam groove separating rear arm pad & front waterfall wrap
  const stepSeam = new THREE.Mesh(
    new THREE.BoxGeometry(armW - 0.014, 0.008, 0.01),
    mats.seam
  );
  stepSeam.position.set(0, 0.558, zFront + frontPadD + 0.003);
  g.add(stepSeam);

  // Subtle topstitch piping accents running down the inner/outer front fascia edges
  for (const sx of [-1, 1]) {
    const piping = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.46, 0.006),
      mats.stitch
    );
    piping.position.set(sx * (armW / 2 - 0.018), 0.285, zFront + 0.002);
    g.add(piping);
  }

  return g;
}

/**
 * Builds one complete plush leather recliner bay (facing `-Z`, back at `zBack`, front at `zFront`):
 * - Lower recessed kick-flap + dark under-shadow
 * - Chaise front footrest panel with 2 crisp vertical stitch channels (3-panel front!)
 * - Contoured bucket seat cushion with raised curved thigh bolster & cross-seat crease
 * - Plush lower lumbar backrest pillow
 * - Iconic high-back 3-channel tufted headrest pillow (3 plump vertical bolsters!)
 * - Clean tailored rear leather back panel
 */
function buildReclinerBay(
  bayW: number,
  zFront: number,
  zBack: number,
  mats: LeatherMaterials
): THREE.Group {
  const g = new THREE.Group();
  const depth = zBack - zFront;
  const zMid = (zFront + zBack) / 2;

  // 1. Structural lower seat frame / dark underside base (`y = 0.026 .. 0.34m`)
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(bayW - 0.016, 0.31, depth - 0.05),
    mats.seam
  );
  chassis.position.set(0, 0.185, zMid + 0.018);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  // 2. Recessed lower footrest kick-flap right near the floor (`y = 0.032 .. 0.105m`)
  const kickFlap = createPlushLeatherBlock(
    bayW - 0.018,
    0.072,
    0.055,
    0.012,
    0.018,
    mats.leather
  );
  kickFlap.position.set(0, 0.068, zFront + 0.044);
  g.add(kickFlap);

  // 3. Full-wrap chaise front footrest panel divided into 3 vertical stitched panels (`y = 0.112 .. 0.375m`)
  const sidePanelW = bayW * 0.255;
  const midPanelW = bayW * 0.455;
  const frontY = 0.244;
  const frontH = 0.258;
  const frontZ = zFront + 0.058;

  const frontLeft = createPlushLeatherBlock(sidePanelW, frontH, 0.095, 0.018, 0.028, mats.leather);
  frontLeft.position.set(-(midPanelW + sidePanelW) / 2 - 0.005, frontY, frontZ);
  const frontCenter = createPlushLeatherBlock(
    midPanelW,
    frontH,
    0.1,
    0.018,
    0.026,
    mats.leatherAccent
  );
  frontCenter.position.set(0, frontY, frontZ - 0.004);
  const frontRight = createPlushLeatherBlock(sidePanelW, frontH, 0.095, 0.018, 0.028, mats.leather);
  frontRight.position.set((midPanelW + sidePanelW) / 2 + 0.005, frontY, frontZ);
  g.add(frontLeft, frontCenter, frontRight);

  // Two crisp vertical stitched channel seams on the chaise front footrest
  for (const sx of [-1, 1]) {
    const chSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, frontH - 0.015, 0.012),
      mats.seam
    );
    chSeam.position.set(sx * (midPanelW / 2 + 0.002), frontY, zFront + 0.012);
    g.add(chSeam);
  }

  // 4. Plush Contoured Bucket Seat Cushion (`y = 0.345 .. 0.452m`)
  //    Rear contoured seat pan + plump curved front thigh bolster w/ horizontal stitch crease!
  const seatPanD = depth * 0.52;
  const seatPanZ = zBack - 0.18 - seatPanD / 2;
  const seatPan = createPlushLeatherBlock(
    bayW - 0.014,
    0.115,
    seatPanD,
    0.024,
    0.036,
    mats.leather
  );
  seatPan.position.set(0, 0.395, seatPanZ);
  seatPan.rotation.x = 0.05; // Subtle cosy ergonomic bucket tilt (front slightly higher than rear hip!)
  g.add(seatPan);

  // Front padded thigh roll (3-channel stitched front lip matching photo!)
  const thighD = depth * 0.28;
  const thighZ = zFront + thighD / 2 + 0.008;
  const thighLeft = createPlushLeatherBlock(
    sidePanelW,
    0.115,
    thighD,
    0.022,
    0.034,
    mats.leather
  );
  thighLeft.position.set(-(midPanelW + sidePanelW) / 2 - 0.005, 0.398, thighZ);
  const thighCenter = createPlushLeatherBlock(
    midPanelW,
    0.118,
    thighD + 0.006,
    0.022,
    0.032,
    mats.leatherAccent
  );
  thighCenter.position.set(0, 0.402, thighZ - 0.003);
  const thighRight = createPlushLeatherBlock(
    sidePanelW,
    0.115,
    thighD,
    0.022,
    0.034,
    mats.leather
  );
  thighRight.position.set((midPanelW + sidePanelW) / 2 + 0.005, 0.398, thighZ);
  g.add(thighLeft, thighCenter, thighRight);

  // 5. Tailored Rear Leather Back Shell (encloses rear cleanly strictly inside `zBack`!)
  const backShell = createPlushLeatherBlock(
    bayW - 0.012,
    0.87,
    0.085,
    0.014,
    0.024,
    mats.leather
  );
  backShell.position.set(0, 0.465, zBack - 0.044);
  g.add(backShell);

  // 6. Plush Lower Lumbar Backrest Pillow (`y = 0.435 .. 0.715m`, puffy & gently reclined!)
  const lumbar = createPlushLeatherBlock(
    bayW - 0.012,
    0.275,
    0.175,
    0.036,
    0.055,
    mats.leatherAccent
  );
  lumbar.position.set(0, 0.575, zBack - 0.145);
  lumbar.rotation.x = 0.17; // Natural reclining backrest angle!
  g.add(lumbar);

  // Crisp horizontal crease shadow separating lower lumbar & upper 3-channel headrest
  const backCrease = new THREE.Mesh(
    new THREE.BoxGeometry(bayW - 0.028, 0.012, 0.045),
    mats.seam
  );
  backCrease.position.set(0, 0.708, zBack - 0.195);
  g.add(backCrease);

  // 7. Signature High-Back 3-Channel Tufted Headrest Pillow (`y = 0.708 .. 0.955m`)!
  //    Matches the unmistakable 3 plump vertical panels & stitched channels in the photo!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.832, zBack - 0.118);
  headGroup.rotation.x = 0.08; // Gentle ergonomic head cradle!

  const headH = 0.246;
  const headD = 0.168;
  const headSideW = bayW * 0.275;
  const headMidW = bayW * 0.42;

  const headLeft = createPlushLeatherBlock(headSideW, headH, headD, 0.034, 0.052, mats.leather);
  headLeft.position.set(-(headMidW + headSideW) / 2 - 0.004, 0, 0.006);
  const headCenter = createPlushLeatherBlock(
    headMidW,
    headH + 0.006,
    headD + 0.012,
    0.036,
    0.052,
    mats.leatherAccent
  );
  headCenter.position.set(0, 0.002, 0);
  const headRight = createPlushLeatherBlock(headSideW, headH, headD, 0.034, 0.052, mats.leather);
  headRight.position.set((headMidW + headSideW) / 2 + 0.004, 0, 0.006);

  // Crisp vertical stitch-channel shadow lines between the 3 headrest pillows
  for (const sx of [-1, 1]) {
    const ch = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, headH - 0.025, 0.022),
      mats.seam
    );
    ch.position.set(sx * (headMidW / 2 + 0.002), 0, -headD / 2 + 0.004);
    headGroup.add(ch);
  }

  headGroup.add(headLeft, headCenter, headRight);
  g.add(headGroup);

  return g;
}

/**
 * Shared builder for both the 1-seater Leather Recliner Armchair and 3-seater Leather Recliner Sofa
 * in canonical orientation (facing `-Z`, back at `+Z <= +0.408m`).
 */
function buildLeatherReclinerSuiteUnit(
  seatCount: 1 | 3,
  totalWidth: number
): THREE.Group {
  const unit = new THREE.Group();
  const mats = createLeatherMaterials();

  // Back at +0.408m strictly clears both South wall skirting (+0.4175m) & West wall skirting (-0.4175m)!
  const zBack = 0.408;
  const zFront = -0.452; // Total depth = 0.86m!
  const armW = 0.185;
  const innerW = totalWidth - armW * 2;
  const bayGap = 0.008;
  const bayW = (innerW - bayGap * (seatCount - 1)) / seatCount;

  // Left & Right Chunky Step-Down Padded Armrests
  const leftArm = buildReclinerArmrest(armW, zFront, zBack, mats);
  leftArm.position.x = -totalWidth / 2 + armW / 2;
  const rightArm = buildReclinerArmrest(armW, zFront, zBack, mats);
  rightArm.position.x = totalWidth / 2 - armW / 2;
  unit.add(leftArm, rightArm);

  // 1 or 3 Matching Plush Recliner Bays
  for (let i = 0; i < seatCount; i++) {
    const bx = -innerW / 2 + bayW / 2 + i * (bayW + bayGap);
    const bay = buildReclinerBay(bayW, zFront, zBack, mats);
    bay.position.x = bx;
    unit.add(bay);
  }

  // Discreet low dark recliner glider feet grounded dead-flush at y = 0.000m
  const footOffsetsX =
    seatCount === 1
      ? [-totalWidth / 2 + 0.09, totalWidth / 2 - 0.09]
      : [-totalWidth / 2 + 0.1, 0, totalWidth / 2 - 0.1];
  for (const fx of footOffsetsX) {
    for (const fz of [zFront + 0.11, zBack - 0.1]) {
      const glide = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.034, 0.024, 10),
        mats.foot
      );
      glide.position.set(fx, 0.012, fz);
      glide.castShadow = true;
      unit.add(glide);
    }
  }

  return unit;
}

/**
 * 1. Navy Leather Recliner Armchair (`navy_armchair`, 2x2 tiles = 1.0m x 1.0m, facing East `+X`):
 *    Photo-matched plush pebbled navy leather recliner with wide step-down armrests,
 *    3-channel chaise footrest, puffy lumbar pillow, and tall 3-channel tufted headrest!
 */
export function buildNavyLeatherArmchairMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'NavyLeatherReclinerArmchair_Mesh';
  const unit = buildLeatherReclinerSuiteUnit(1, 0.91);
  // Rotate canonical -Z front to East (+X) so back sits cleanly at min.x >= -0.408m!
  unit.rotation.y = -Math.PI / 2;
  root.add(unit);
  return root;
}

/**
 * 2. Matching 3-Seater Navy Leather Recliner Sofa (`navy_sofa`, 5x2 tiles = 2.5m x 1.0m, facing North `-Z`):
 *    Same pebbled navy leather, chunky step-down armrests, and 3 full matching plush recliner bays
 *    sized strictly clear of both the South wall skirting (+0.4175m) and white chimney breast (+1.1675m)!
 */
export function buildNavyLeatherSofaMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'NavyLeatherReclinerSofa_Mesh';
  const unit = buildLeatherReclinerSuiteUnit(3, 2.31);
  root.add(unit);
  return root;
}
