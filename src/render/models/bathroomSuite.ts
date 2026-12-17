import * as THREE from 'three';
import { TILE_SIZE } from '../../config/houseLayout';
import { markSharedTexture, texMapProps } from '../resourceManager';

let cachedHoneyBeechTex: THREE.CanvasTexture | null = null;
let cachedBathroomMirrorTex: THREE.CanvasTexture | null = null;

function createHoneyBeechWoodTexture(): THREE.CanvasTexture {
  if (cachedHoneyBeechTex) return cachedHoneyBeechTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Warm golden honey-beech / light oak cabinet tone matching user's bathroom photos!
  ctx.fillStyle = '#c48a4c';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(116, 68, 24, 0.14)' : 'rgba(242, 206, 152, 0.16)';
    ctx.fillRect(i * 3.6, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedHoneyBeechTex = markSharedTexture(tex);
  return cachedHoneyBeechTex;
}

function createMirrorTexture(): THREE.CanvasTexture {
  if (cachedBathroomMirrorTex) return cachedBathroomMirrorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Soft glossy bathroom mirror sheen with subtle diagonal glass reflection bands
  const grad = ctx.createLinearGradient(0, 0, 256, 320);
  grad.addColorStop(0, '#dbe6ee');
  grad.addColorStop(0.28, '#c5d4df');
  grad.addColorStop(0.42, '#eef5fa');
  grad.addColorStop(0.55, '#bdcdd9');
  grad.addColorStop(0.82, '#d5e2eb');
  grad.addColorStop(1, '#aebfcd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  // Subtle reflected warm downlight pools at top of mirror
  const glow1 = ctx.createRadialGradient(84, 24, 4, 84, 24, 64);
  glow1.addColorStop(0, 'rgba(255, 250, 224, 0.55)');
  glow1.addColorStop(1, 'rgba(255, 250, 224, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, 256, 120);

  const glow2 = ctx.createRadialGradient(172, 24, 4, 172, 24, 64);
  glow2.addColorStop(0, 'rgba(255, 250, 224, 0.55)');
  glow2.addColorStop(1, 'rgba(255, 250, 224, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, 256, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBathroomMirrorTex = markSharedTexture(tex);
  return cachedBathroomMirrorTex;
}

function createBathroomMaterials() {
  const hasDoc = typeof document !== 'undefined';
  const woodTex = hasDoc ? createHoneyBeechWoodTexture() : null;
  const mirrorTex = hasDoc ? createMirrorTexture() : null;

  return {
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(woodTex),
      roughness: 0.56,
      metalness: 0.03,
    }),
    woodPanel: new THREE.MeshStandardMaterial({
      color: 0xf1dec8,
      ...texMapProps(woodTex),
      roughness: 0.62,
      metalness: 0.02,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0x9b6634,
      roughness: 0.68,
    }),
    porcelain: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.04,
    }),
    porcelainShade: new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.22,
      metalness: 0.03,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.48,
      roughness: 0.2,
    }),
    brushedChrome: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.4,
      roughness: 0.28,
    }),
    mirror: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(mirrorTex),
      metalness: 0.52,
      roughness: 0.08,
    }),
    spotlight: new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe49c,
      emissiveIntensity: 1.0,
      roughness: 0.18,
    }),
    glassScreen: new THREE.MeshStandardMaterial({
      color: 0xd9eef7,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    radiatorCream: new THREE.MeshStandardMaterial({
      color: 0xefe9da,
      roughness: 0.34,
      metalness: 0.12,
    }),
  };
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeCyl(
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  segs = 14
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Creates a smooth curved bow-front ceramic vanity countertop/apron geometry
 * (flat back & sides, graceful convex curved semi-recessed front overhang).
 */
function createBowFrontDeckGeometry(
  width: number,
  baseDepth: number,
  bowOut: number,
  thickness: number
): THREE.BufferGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, baseDepth);
  // Gentle projecting bow-front curve over the double cupboard doors
  shape.bezierCurveTo(
    hw * 0.65,
    baseDepth + bowOut,
    -hw * 0.65,
    baseDepth + bowOut,
    -hw,
    baseDepth
  );
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  // Rotate so shape X stays X, shape +Y becomes +Z (out from wall), extrude depth becomes +Y!
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Photo-matched Bathroom Sink Vanity Unit & Mirror (`bathroom_sink`, `3 x 2` tiles = `1.5m W x 1.0m D`):
 * - Warm honey-beech vanity cabinet: double Shaker doors on left (twin chrome handles) + 3 stacked drawers on right
 * - Glossy white bow-front overhanging ceramic basin + chrome crosshead mono mixer tap
 * - Tall frameless mirror + 3 stacked matching wood display shelves along the right edge
 * - Projecting honey-wood overhead light canopy/pelmet with twin recessed warm LED spotlights!
 */
export function buildBathroomSinkVanityMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bathroom_SinkVanityUnit';
  const mats = createBathroomMaterials();

  const totalW = wTiles * TILE_SIZE; // 1.5m
  const totalD = hTiles * TILE_SIZE; // 1.0m
  const wallBackZ = -totalD / 2 + 0.08; // Flush against North (-Z) bathroom wall

  const cabW = Math.min(totalW - 0.16, 1.18); // ~1.18m wide bespoke vanity
  const cabH = 0.78;
  const cabD = 0.44;
  const cabCenterZ = wallBackZ + cabD / 2;
  const cabFrontZ = wallBackZ + cabD;

  // 1. Honey-Wood Vanity Carcass & Recessed Plinth
  g.add(makeBox(cabW, cabH - 0.07, cabD - 0.02, mats.wood, 0, 0.07 + (cabH - 0.07) / 2, cabCenterZ));
  g.add(makeBox(cabW - 0.04, 0.07, cabD - 0.08, mats.woodDark, 0, 0.035, cabCenterZ - 0.02));
  // Subtle top fascia apron under basin
  g.add(makeBox(cabW + 0.01, 0.11, 0.022, mats.wood, 0, cabH - 0.06, cabFrontZ));

  // 2. Left Double Shaker Cupboard Doors (2/3 width on -X side) + Twin Vertical Chrome Handles
  const doorsTotalW = cabW * 0.65;
  const doorW = doorsTotalW / 2 - 0.012;
  const doorsStartX = -cabW / 2 + 0.015;
  const doorH = cabH - 0.2;
  const doorCenterY = 0.08 + doorH / 2;

  for (let i = 0; i < 2; i++) {
    const dx = doorsStartX + doorW / 2 + i * (doorW + 0.012);
    g.add(makeBox(doorW, doorH, 0.024, mats.wood, dx, doorCenterY, cabFrontZ));
    g.add(makeBox(doorW - 0.08, doorH - 0.1, 0.012, mats.woodPanel, dx, doorCenterY, cabFrontZ + 0.008));
    // Twin vertical brushed-chrome handles meeting near the center seam (exact Photo 1 detail!)
    const handleX = i === 0 ? dx + doorW / 2 - 0.045 : dx - doorW / 2 + 0.045;
    g.add(makeBox(0.015, 0.14, 0.028, mats.chrome, handleX, doorCenterY + 0.11, cabFrontZ + 0.022));
  }

  // 3. Right Stack of 3 Drawers (1/3 width on +X side) with Small Chrome Pulls (Photo 1!)
  const drawerW = cabW * 0.31;
  const drawerX = cabW / 2 - drawerW / 2 - 0.018;
  const drawerH = (doorH - 0.024) / 3;
  for (let r = 0; r < 3; r++) {
    const dy = 0.08 + drawerH / 2 + r * (drawerH + 0.012);
    g.add(makeBox(drawerW, drawerH, 0.024, mats.wood, drawerX, dy, cabFrontZ));
    g.add(makeBox(drawerW - 0.05, drawerH - 0.045, 0.01, mats.woodPanel, drawerX, dy, cabFrontZ + 0.008));
    g.add(makeBox(0.08, 0.014, 0.026, mats.chrome, drawerX, dy, cabFrontZ + 0.022));
  }

  // 4. Crisp Glossy White Curved Bow-Front Ceramic Basin & Chrome Crosshead Mixer Tap!
  const deckGeo = createBowFrontDeckGeometry(cabW + 0.06, cabD - 0.01, 0.2, 0.075);
  const deckMesh = new THREE.Mesh(deckGeo, mats.porcelain);
  deckMesh.position.set(0, cabH + 0.085, wallBackZ);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  g.add(deckMesh);

  // Sculpted white porcelain oval basin bowl + subtle recessed inner basin + chrome waste plug
  const outerBowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 22, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    mats.porcelain
  );
  outerBowl.scale.set(1.38, 0.58, 0.92);
  outerBowl.position.set(-0.04, cabH + 0.085, cabCenterZ + 0.13);
  outerBowl.castShadow = true;
  g.add(outerBowl);

  const innerBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.22, 0.03, 24),
    mats.porcelainShade
  );
  innerBowl.scale.set(1.12, 1, 0.72);
  innerBowl.position.set(-0.04, cabH + 0.082, cabCenterZ + 0.12);
  g.add(innerBowl);

  // Chrome plug drain
  g.add(makeCyl(0.026, 0.026, 0.012, mats.chrome, -0.04, cabH + 0.098, cabCenterZ + 0.1, 14));

  // Chrome Crosshead Mono Mixer Tap centered behind the basin (Photo 1!)
  const tapX = -0.04;
  const tapZ = wallBackZ + 0.15;
  g.add(makeCyl(0.024, 0.028, 0.14, mats.chrome, tapX, cabH + 0.155, tapZ, 12));
  const tapSpout = makeCyl(0.014, 0.016, 0.15, mats.chrome, tapX, cabH + 0.195, tapZ + 0.06, 10);
  tapSpout.rotation.x = Math.PI / 2 + 0.3;
  g.add(tapSpout);
  // Twin ornate chrome crosshead handles (left & right of tap body)
  for (const side of [-1, 1]) {
    g.add(makeBox(0.055, 0.014, 0.014, mats.chrome, tapX + side * 0.048, cabH + 0.21, tapZ));
    g.add(makeBox(0.014, 0.014, 0.055, mats.chrome, tapX + side * 0.068, cabH + 0.21, tapZ));
  }

  // 5. Tall Frameless Wall Mirror + 3 Matching Honey-Wood Side Shelves on Right + Overhead Light Pelmet!
  const mirrorBotY = cabH + 0.11; // ~0.89m
  const mirrorH = 1.16;
  const mirrorW = cabW - 0.22; // Mirror spans left ~80%, leaving room on right for the 3 stacked wood shelves!
  const mirrorX = -0.11;
  const mirrorCenterY = mirrorBotY + mirrorH / 2;

  // Mirror backing + reflective glass face flush against North wall
  g.add(makeBox(mirrorW + 0.02, mirrorH + 0.02, 0.022, mats.woodDark, mirrorX, mirrorCenterY, wallBackZ + 0.012));
  g.add(makeBox(mirrorW, mirrorH, 0.014, mats.mirror, mirrorX, mirrorCenterY, wallBackZ + 0.026));

  // 3 Stacked Honey-Wood Open Display Shelves on the RIGHT side of the mirror (exact Photo 1 & 2 detail!)
  const shelfW = 0.22;
  const shelfD = 0.14;
  const shelfX = mirrorX + mirrorW / 2 + shelfW / 2 + 0.01;
  // Subtle mirror/wood backing strip behind shelves
  g.add(makeBox(shelfW, mirrorH, 0.018, mats.mirror, shelfX, mirrorCenterY, wallBackZ + 0.018));
  for (const sy of [mirrorBotY + 0.22, mirrorBotY + 0.56, mirrorBotY + 0.9]) {
    g.add(makeBox(shelfW + 0.01, 0.026, shelfD, mats.wood, shelfX, sy, wallBackZ + shelfD / 2 + 0.01));
  }

  // Projecting Overhead Honey-Wood Canopy Pelmet with 2 Warm Recessed Downlights!
  const pelmetY = mirrorBotY + mirrorH + 0.045; // ~2.10m
  const pelmetW = cabW + 0.14;
  const pelmetD = 0.26;
  g.add(makeBox(pelmetW, 0.075, pelmetD, mats.wood, 0.0, pelmetY, wallBackZ + pelmetD / 2));
  g.add(makeBox(pelmetW + 0.02, 0.022, pelmetD + 0.02, mats.woodPanel, 0.0, pelmetY + 0.042, wallBackZ + pelmetD / 2 + 0.005));

  // Twin recessed circular chrome downlight bezels + glowing warm LEDs underneath pelmet!
  for (const lx of [-0.26, 0.16]) {
    g.add(makeCyl(0.044, 0.044, 0.012, mats.chrome, lx, pelmetY - 0.038, wallBackZ + pelmetD * 0.62, 16));
    g.add(makeCyl(0.032, 0.032, 0.015, mats.spotlight, lx, pelmetY - 0.04, wallBackZ + pelmetD * 0.62, 14));
  }

  return g;
}

/**
 * Creates a sleek curved-top shower glass pane geometry (straight right wall edge,
 * smooth sweeping rounded top-left corner matching Photo 1!).
 */
function createCurvedShowerGlassGeometry(width: number, height: number): THREE.BufferGeometry {
  const r = Math.min(width * 0.44, 0.34);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, height);
  shape.lineTo(r, height);
  shape.absarc(r, height - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(0, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 16,
  });
  return geo;
}

/**
 * Photo-matched Bath & Shower (`bathtub`, `4 x 2` tiles = `2.0m W x 1.0m D`):
 * - Matching honey-beech 3-panel Shaker wooden front bath panel & end skirts
 * - Crisp white acrylic tub with deep contoured inner basin & curved chrome back-rim grab handle
 * - Tall curved-top clear folding glass shower screen on the RIGHT (+X) shower end with chrome rails
 * - Chrome overhead shower head & wall mixer valve!
 */
export function buildBathroomBathShowerMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bathroom_BathAndShower';
  const mats = createBathroomMaterials();

  const totalW = wTiles * TILE_SIZE; // 2.0m
  const totalD = hTiles * TILE_SIZE; // 1.0m
  const tubW = totalW - 0.06; // 1.94m
  const tubD = Math.min(totalD - 0.14, 0.84); // 0.84m
  const wallBackZ = -totalD / 2 + 0.08;
  const tubCenterZ = wallBackZ + tubD / 2;
  const frontZ = wallBackZ + tubD;
  const panelH = 0.54;

  // 1. Matching Honey-Wood 3-Panel Shaker Bath Front Panel + Hollow Side Skirts (so tub interior stays pure white!)
  const skirtT = 0.04;
  // Front honey-wood bath panel (facing +Z into room)
  g.add(makeBox(tubW, panelH, skirtT, mats.wood, 0, panelH / 2, frontZ - skirtT / 2));
  // Back, Left & Right outer wood skirts enclosing the base cleanly without intruding into the tub cavity!
  g.add(makeBox(tubW, panelH, skirtT, mats.wood, 0, panelH / 2, wallBackZ + skirtT / 2));
  g.add(makeBox(skirtT, panelH, tubD, mats.wood, -tubW / 2 + skirtT / 2, panelH / 2, tubCenterZ));
  g.add(makeBox(skirtT, panelH, tubD, mats.wood, tubW / 2 - skirtT / 2, panelH / 2, tubCenterZ));

  // Bottom skirting trim along bath front
  g.add(makeBox(tubW + 0.01, 0.055, 0.026, mats.woodDark, 0, 0.028, frontZ + 0.008));
  // 3 distinct recessed Shaker frame bays along front panel (exact detail from Photo 1!)
  const bayCount = 3;
  const baySpan = (tubW - 0.18) / bayCount;
  for (let i = 0; i < bayCount; i++) {
    const bx = -tubW / 2 + 0.09 + baySpan * (i + 0.5);
    g.add(makeBox(baySpan - 0.08, panelH - 0.15, 0.016, mats.woodPanel, bx, panelH / 2 + 0.01, frontZ + 0.004));
    // Vertical Shaker dividing stiles
    if (i < bayCount - 1) {
      g.add(makeBox(0.055, panelH - 0.06, 0.024, mats.wood, bx + baySpan / 2, panelH / 2 + 0.01, frontZ + 0.006));
    }
  }

  // 2. Crisp Glossy White Acrylic Tub Rim + Deep Hollow White Interior Basin
  const rimY = panelH + 0.032; // ~0.57m
  const rimThick = 0.064;
  // Back, front, left, right sculpted rim ledges
  g.add(makeBox(tubW + 0.02, rimThick, 0.12, mats.porcelain, 0, rimY, wallBackZ + 0.06));
  g.add(makeBox(tubW + 0.02, rimThick, 0.12, mats.porcelain, 0, rimY, frontZ - 0.06));
  g.add(makeBox(0.16, rimThick, tubD, mats.porcelain, -tubW / 2 + 0.08, rimY, tubCenterZ));
  g.add(makeBox(0.2, rimThick, tubD, mats.porcelain, tubW / 2 - 0.1, rimY, tubCenterZ));

  // Deep white acrylic inner tub cavity (floor at y=0.20m + crisp white inner walls up to rim!)
  const cavityFloorY = 0.2;
  const cavityWallH = panelH - cavityFloorY + 0.02;
  const cavityWallCenterY = cavityFloorY + cavityWallH / 2;
  g.add(makeBox(tubW - 0.16, 0.04, tubD - 0.14, mats.porcelain, 0, cavityFloorY, tubCenterZ));
  g.add(makeBox(tubW - 0.16, cavityWallH, 0.035, mats.porcelain, 0, cavityWallCenterY, wallBackZ + 0.105));
  g.add(makeBox(tubW - 0.16, cavityWallH, 0.035, mats.porcelain, 0, cavityWallCenterY, frontZ - 0.105));
  // Sloped ergonomic white backrest at left (-X) end + straight shower end wall at right (+X)
  const backrest = makeBox(0.04, cavityWallH + 0.06, tubD - 0.18, mats.porcelain, -tubW / 2 + 0.2, cavityWallCenterY, tubCenterZ);
  backrest.rotation.z = 0.34;
  g.add(backrest);
  g.add(makeBox(0.04, cavityWallH, tubD - 0.18, mats.porcelain, tubW / 2 - 0.18, cavityWallCenterY, tubCenterZ));

  // Chrome waste plug & bath filler taps at right (+X) shower end
  g.add(makeCyl(0.03, 0.03, 0.012, mats.chrome, tubW / 2 - 0.32, cavityFloorY + 0.024, tubCenterZ, 12));
  for (const tz of [-0.14, 0.14]) {
    g.add(makeCyl(0.022, 0.026, 0.09, mats.chrome, tubW / 2 - 0.09, rimY + 0.07, tubCenterZ + tz, 10));
  }
  const bathSpout = makeCyl(0.018, 0.02, 0.14, mats.chrome, tubW / 2 - 0.16, rimY + 0.08, tubCenterZ, 10);
  bathSpout.rotation.z = Math.PI / 2;
  g.add(bathSpout);

  // Signature Curved Chrome Side Grab Handle mounted on the back tub ledge (exact Photo 1 detail!)
  const grabX = -0.14;
  const grabZ = wallBackZ + 0.07;
  g.add(makeBox(0.24, 0.016, 0.016, mats.chrome, grabX, rimY + 0.06, grabZ));
  for (const side of [-1, 1]) {
    g.add(makeCyl(0.012, 0.014, 0.045, mats.chrome, grabX + side * 0.11, rimY + 0.038, grabZ, 10));
  }

  // 3. Tall Curved-Top Clear Folding Glass Shower Screen on RIGHT (+X) End (Photo 1!)
  const screenW = 1.02; // Covers right ~52% of tub length
  const screenH = 1.44; // Rises cleanly from bath rim (~0.60m) to ~2.04m!
  const screenLeftX = tubW / 2 - screenW;
  const screenY = rimY + 0.032;
  const screenZ = frontZ - 0.045;

  const glassGeo = createCurvedShowerGlassGeometry(screenW, screenH);
  const glassMesh = new THREE.Mesh(glassGeo, mats.glassScreen);
  glassMesh.position.set(screenLeftX, screenY, screenZ);
  g.add(glassMesh);

  // Polished chrome right-wall hinge channel, central folding mullion bar, & bottom drip rail!
  g.add(makeBox(0.032, screenH, 0.032, mats.chrome, tubW / 2 - 0.016, screenY + screenH / 2, screenZ + 0.006));
  g.add(makeBox(0.024, screenH, 0.024, mats.brushedChrome, tubW / 2 - 0.34, screenY + screenH / 2, screenZ + 0.006));
  g.add(makeBox(screenW, 0.022, 0.024, mats.chrome, screenLeftX + screenW / 2, screenY + 0.011, screenZ + 0.006));

  // 4. Chrome Overhead Shower Head & Wall Riser on the Right (+X) Shower End
  // Sized cleanly at y = 2.16m so standing humans inside the tub cavity (crown ~2.02–2.07m) stand squarely underneath!
  const showerX = tubW / 2 - 0.06;
  const showerZ = tubCenterZ;
  g.add(makeCyl(0.015, 0.015, 1.14, mats.chrome, showerX, 1.61, showerZ, 12));
  // Shower control valve plate
  g.add(makeBox(0.035, 0.16, 0.14, mats.chrome, showerX, 1.26, showerZ));
  // Projecting chrome shower arm & round chrome shower head pointing down into tub
  const arm = makeCyl(0.012, 0.012, 0.24, mats.chrome, showerX - 0.12, 2.2, showerZ, 10);
  arm.rotation.z = Math.PI / 2 - 0.15;
  g.add(arm);
  g.add(makeCyl(0.085, 0.058, 0.04, mats.chrome, showerX - 0.22, 2.16, showerZ, 16));

  return g;
}

/**
 * Photo-matched Close-Coupled White Ceramic UK Toilet (`toilet`, `2 x 2` tiles = `1.0m W x 1.0m D`):
 * - Flush against -X wall (facing +X East, matching Photo 2 at 0° rotation, rotatable to any wall!)
 * - Rounded porcelain cistern with beveled cap & dual-flush chrome push button
 * - Smooth pedestal + curved oval white bowl + contoured seat & slightly chamfered lid!
 */
export function buildBathroomToiletMesh(wTiles: number, _hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bathroom_Toilet';
  const mats = createBathroomMaterials();

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const wallLeftX = -totalW / 2 + 0.08; // Flush against -X wall

  // 1. Close-Coupled White Ceramic Cistern Tank + Beveled Lid + Chrome Push Button
  const cisternD = 0.2;
  const cisternW = 0.42;
  const cisternX = wallLeftX + cisternD / 2 + 0.01;
  g.add(makeBox(cisternD, 0.42, cisternW, mats.porcelain, cisternX, 0.61, 0));
  // Softly overhanging porcelain cistern lid
  g.add(makeBox(cisternD + 0.025, 0.035, cisternW + 0.03, mats.porcelain, cisternX, 0.835, 0));
  // Chrome dual-flush circular push button centered on top of cistern
  g.add(makeCyl(0.026, 0.028, 0.018, mats.chrome, cisternX, 0.86, 0, 14));

  // 2. Sculpted Porcelain Base Pedestal & Trap Shroud
  g.add(makeBox(0.32, 0.36, 0.24, mats.porcelain, wallLeftX + 0.22, 0.18, 0));
  const ped = makeCyl(0.16, 0.14, 0.34, mats.porcelain, wallLeftX + 0.44, 0.17, 0, 18);
  ped.scale.set(1.22, 1, 0.88);
  g.add(ped);

  // 3. Smooth Contoured Oval Ceramic Toilet Bowl & Shaded Inner Basin
  const bowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 22, 16),
    mats.porcelain
  );
  bowl.scale.set(1.22, 0.65, 0.92);
  bowl.position.set(wallLeftX + 0.44, 0.32, 0);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  const rim = makeCyl(0.22, 0.21, 0.045, mats.porcelain, wallLeftX + 0.44, 0.415, 0, 22);
  rim.scale.set(1.18, 1, 0.9);
  g.add(rim);

  const innerBasin = makeCyl(0.15, 0.1, 0.04, mats.porcelainShade, wallLeftX + 0.45, 0.425, 0, 18);
  innerBasin.scale.set(1.15, 1, 0.82);
  g.add(innerBasin);

  // 4. White Contoured Toilet Seat Ring + Upright Open Lid (just like Photo 2!) + Chrome Hinges
  const seatRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.028, 10, 24),
    mats.porcelain
  );
  seatRing.rotation.x = Math.PI / 2;
  seatRing.scale.set(1.15, 0.88, 0.72);
  seatRing.position.set(wallLeftX + 0.45, 0.445, 0);
  seatRing.castShadow = true;
  g.add(seatRing);

  // Upright resting toilet lid leaning softly back against cistern (distinctive Photo 2 detail!)
  const lid = makeCyl(0.2, 0.2, 0.022, mats.porcelain, wallLeftX + 0.26, 0.64, 0, 22);
  lid.rotation.z = Math.PI / 2 - 0.14;
  lid.scale.set(1.08, 1, 0.88);
  g.add(lid);

  // Twin chrome seat hinge caps
  for (const hz of [-0.085, 0.085]) {
    g.add(makeCyl(0.014, 0.014, 0.024, mats.chrome, wallLeftX + 0.25, 0.445, hz, 10));
  }

  return g;
}

/**
 * Photo-matched Traditional Edwardian Chrome Towel-Warmer Column Radiator (`bathroom_radiator`, `2 x 1` tiles = `1.0m W x 0.5m D`):
 * - Flush against -Z wall at 0° rotation (rotate 180° to place on South slate-grey wall just like Photo 2!)
 * - Outer tubular polished chrome frame with spherical ball-joints, floor feet & circular wall rosettes
 * - 7 warm cream/ivory vertical cast-iron column fins nested inside the chrome frame
 * - Top projecting polished-chrome slatted towel-warming rack (4 horizontal bars)!
 */
export function buildBathroomRadiatorMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bathroom_ChromeTowelRadiator';
  const mats = createBathroomMaterials();

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const totalD = hTiles * TILE_SIZE; // 0.5m
  const wallBackZ = -totalD / 2 + 0.075; // Flush against -Z wall

  const frameW = Math.min(totalW - 0.14, 0.82); // 0.82m wide traditional towel radiator
  const frameH = 0.94;
  const frontZ = wallBackZ + 0.22; // Projects ~22cm cleanly from wall
  const postX = frameW / 2;
  const tubeR = 0.016;

  // 1. Twin Vertical Polished Chrome Frame Posts + Floor Collar Feet + Spherical Ball Joints
  for (const sx of [-1, 1]) {
    const px = sx * postX;
    // Main vertical chrome post
    g.add(makeCyl(tubeR, tubeR, frameH, mats.chrome, px, frameH / 2, frontZ, 14));
    // Floor circular base flange foot
    g.add(makeCyl(0.036, 0.04, 0.022, mats.chrome, px, 0.011, frontZ, 16));
    // Ornate spherical chrome ball-joints at top & bottom corners (exact Photo 2 detail!)
    for (const by of [0.14, frameH]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.027, 14, 12), mats.chrome);
      ball.position.set(px, by, frontZ);
      ball.castShadow = true;
      g.add(ball);
    }
    // Horizontal chrome wall-stay arms back to wall + round circular chrome wall rosettes!
    for (const wy of [0.14, frameH]) {
      const arm = makeCyl(0.013, 0.013, frontZ - wallBackZ, mats.chrome, px, wy, (frontZ + wallBackZ) / 2, 12);
      arm.rotation.x = Math.PI / 2;
      g.add(arm);
      const rosette = makeCyl(0.034, 0.036, 0.018, mats.chrome, px, wy, wallBackZ + 0.009, 16);
      rosette.rotation.x = Math.PI / 2;
      g.add(rosette);
    }
    // Traditional chrome bottom valve tap beside foot
    g.add(makeCyl(0.014, 0.014, 0.07, mats.brushedChrome, px - sx * 0.06, 0.08, frontZ - 0.04, 10));
    g.add(makeCyl(0.022, 0.022, 0.014, mats.chrome, px - sx * 0.06, 0.12, frontZ - 0.04, 10));
  }

  // Horizontal upper & lower chrome frame rails
  for (const ry of [0.14, frameH]) {
    const rail = makeCyl(tubeR * 0.9, tubeR * 0.9, frameW, mats.chrome, 0, ry, frontZ, 14);
    rail.rotation.z = Math.PI / 2;
    g.add(rail);
  }

  // 2. Top Projecting Chrome Slatted Towel-Warming Shelf Rack (4 parallel bars, Photo 2!)
  const rackD = 0.15;
  const rackFrontZ = frontZ + rackD;
  for (const sx of [-1, 1]) {
    const px = sx * postX;
    const arm = makeCyl(0.013, 0.013, rackD, mats.chrome, px, frameH, frontZ + rackD / 2, 12);
    arm.rotation.x = Math.PI / 2;
    g.add(arm);
    const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), mats.chrome);
    tipBall.position.set(px, frameH, rackFrontZ);
    g.add(tipBall);
  }
  for (let b = 0; b < 4; b++) {
    const bz = frontZ + 0.035 + (b / 3) * (rackD - 0.035);
    const bar = makeCyl(0.01, 0.01, frameW, mats.chrome, 0, frameH, bz, 12);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
  }

  // 3. Nested Warm Cream/Ivory Cast-Iron Column Radiator Core (7 rounded-top columns, Photo 2!)
  const cols = 7;
  const coreW = frameW - 0.16;
  const colSpacing = coreW / (cols - 1);
  const colH = 0.56;
  const colBaseY = 0.18;
  const colZ = (wallBackZ + frontZ) / 2 + 0.02;

  // Top & bottom connecting ivory cast-iron manifold pipes
  for (const my of [colBaseY + 0.05, colBaseY + colH - 0.05]) {
    const manifold = makeCyl(0.026, 0.026, coreW + 0.08, mats.radiatorCream, 0, my, colZ, 12);
    manifold.rotation.z = Math.PI / 2;
    g.add(manifold);
  }
  // 7 double-column cream cast-iron fins with rounded caps!
  for (let c = 0; c < cols; c++) {
    const cx = -coreW / 2 + c * colSpacing;
    for (const dz of [-0.032, 0.032]) {
      g.add(makeCyl(0.022, 0.022, colH - 0.04, mats.radiatorCream, cx, colBaseY + colH / 2, colZ + dz, 12));
      const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mats.radiatorCream);
      topCap.position.set(cx, colBaseY + colH - 0.02, colZ + dz);
      const botCap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mats.radiatorCream);
      botCap.position.set(cx, colBaseY + 0.02, colZ + dz);
      g.add(topCap, botCap);
    }
    // Fin web bridging front & back tube of each column
    g.add(makeBox(0.03, colH - 0.06, 0.064, mats.radiatorCream, cx, colBaseY + colH / 2, colZ));
  }

  return g;
}

/**
 * V2.63 Held Ergonomic Toothbrush (`toothbrush`):
 * Sky-blue sculpted handle, white rubberized thumb grip, crisp bristle head & fresh mint-green toothpaste dab!
 * Strictly 0 PointLights.
 */
export function buildToothbrushMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_Toothbrush';
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.34, metalness: 0.08 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const mintMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.42 });

  // Slim handle extending cleanly along +Z from palm grip (`0..0.165m`)
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.009, 0.165), handleMat);
  handle.position.set(0, 0, 0.068);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.011, 0.068), gripMat);
  grip.position.set(0, 0, 0.028);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.007, 0.032), handleMat);
  neck.position.set(0, 0.002, 0.158);
  const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.026), bristleMat);
  bristles.position.set(0, 0.011, 0.166);
  // Fresh minty toothpaste foam bead crowning the bristles
  const paste = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), mintMat);
  paste.scale.set(1.05, 0.75, 1.55);
  paste.position.set(0, 0.02, 0.167);

  g.add(handle, grip, neck, bristles, paste);
  return g;
}
