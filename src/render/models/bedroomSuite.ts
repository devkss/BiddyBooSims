import * as THREE from 'three';
import { TILE_SIZE } from '../../config/houseLayout';
import { markSharedTexture, texMapProps } from '../resourceManager';

let cachedWalnutHeadboardTex: THREE.CanvasTexture | null = null;
let cachedPlumDuvetTex: THREE.CanvasTexture | null = null;

function createWalnutHeadboardTexture(): THREE.CanvasTexture {
  if (cachedWalnutHeadboardTex) return cachedWalnutHeadboardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7e4921';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(56, 28, 10, 0.2)' : 'rgba(176, 114, 58, 0.14)';
    ctx.fillRect(i * 4, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWalnutHeadboardTex = markSharedTexture(tex);
  return cachedWalnutHeadboardTex;
}

function createPlumDuvetTexture(): THREE.CanvasTexture {
  if (cachedPlumDuvetTex) return cachedPlumDuvetTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich deep aubergine / plum purple duvet matching user's bedroom photo!
  ctx.fillStyle = '#4c254f';
  ctx.fillRect(0, 0, 256, 256);

  // Soft woven cotton drape shading & gentle organic duvet creases
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(130, 74, 134, 0.18)');
  grad.addColorStop(0.45, 'rgba(38, 14, 42, 0.08)');
  grad.addColorStop(0.75, 'rgba(122, 68, 126, 0.14)');
  grad.addColorStop(1, 'rgba(28, 10, 32, 0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 18; i++) {
    const y = (i * 15 + 7) % 256;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(165, 112, 168, 0.06)' : 'rgba(24, 8, 28, 0.09)';
    ctx.lineWidth = 4 + (i % 4) * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + 6, 170, y - 6, 256, y + 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPlumDuvetTex = markSharedTexture(tex);
  return cachedPlumDuvetTex;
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

function createBedroomMaterials() {
  const hasDoc = typeof document !== 'undefined';
  const walnutTex = hasDoc ? createWalnutHeadboardTexture() : null;
  const duvetTex = hasDoc ? createPlumDuvetTexture() : null;

  return {
    walnut: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(walnutTex),
      roughness: 0.52,
      metalness: 0.04,
    }),
    leather: new THREE.MeshStandardMaterial({
      color: 0x2c2726,
      roughness: 0.56,
      metalness: 0.08,
    }),
    leatherStitch: new THREE.MeshStandardMaterial({
      color: 0x1c1918,
      roughness: 0.72,
    }),
    plumDuvet: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(duvetTex),
      roughness: 0.9,
      metalness: 0.0,
    }),
    plumShadow: new THREE.MeshStandardMaterial({
      color: 0x3b1b3e,
      roughness: 0.92,
    }),
    slateBluePillow: new THREE.MeshStandardMaterial({
      color: 0x7b95b5,
      roughness: 0.88,
    }),
    sheetCream: new THREE.MeshStandardMaterial({
      color: 0xf4f2ee,
      roughness: 0.86,
    }),
    wardrobeCream: new THREE.MeshStandardMaterial({
      color: 0xf1eee6,
      roughness: 0.48,
      metalness: 0.02,
    }),
    wardrobeInterior: new THREE.MeshStandardMaterial({
      color: 0xe4e0d6,
      roughness: 0.62,
    }),
    wardrobeSeam: new THREE.MeshStandardMaterial({
      color: 0xc9c4b8,
      roughness: 0.7,
    }),
    knobSilver: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.5,
      roughness: 0.22,
    }),
  };
}

/**
 * Photo-matched Master Bedroom Double Bed (`double_bed`, `4 x 7` tiles = `2.0m W x 3.5m D`):
 * - Headboard at -Z (flush against South wall when rotated 180°!)
 * - Elongated 2/3 longer (`~3.16m` mattress/duvet) so Kandy fits head-on-pillow to feet with generous room
 * - Warm walnut wooden headboard surround with 4-panel dark charcoal stitched faux-leather inset
 * - Two plump soft slate-blue pillows side-by-side
 * - Deep aubergine / plum purple duvet draping warmly over the full mattress!
 */
export function buildMasterDoubleBedMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bedroom_MasterDoubleBed';
  const mats = createBedroomMaterials();

  const totalW = wTiles * TILE_SIZE; // 2.0m
  const totalD = hTiles * TILE_SIZE; // 3.5m (4 x 7 tiles)
  const wallBackZ = -totalD / 2 + 0.09; // Headboard flush against back wall

  const bedW = totalW - 0.34; // 1.66m authentic UK king/double bed width with breathing space beside wardrobes!
  const bedD = Math.max(1.86, totalD - 0.34); // 3.16m elongated bed (~5/3 of original 1.86m)
  const bedCenterZ = wallBackZ + bedD / 2;

  if (mats.plumDuvet.map) {
    mats.plumDuvet.map.repeat.set(1, Math.max(1, bedD / 2.0));
  }

  // 1. Warm Walnut Solid-Wood Headboard Frame + 4-Panel Dark Charcoal Leather Cushion Inset (Photo!)
  const hbW = bedW + 0.04;
  const hbH = 1.08;
  const hbZ = wallBackZ + 0.04;
  // Outer walnut wood headboard slab + slightly flared top cap
  g.add(makeBox(hbW, hbH, 0.075, mats.walnut, 0, hbH / 2 + 0.04, hbZ));
  g.add(makeBox(hbW + 0.04, 0.045, 0.095, mats.walnut, 0, hbH + 0.04, hbZ));
  // Dark charcoal padded faux-leather 4-panel stitched inset across upper headboard (y = 0.54..1.02m)
  const leatherW = hbW - 0.2;
  const leatherH = 0.48;
  const leatherY = 0.78;
  g.add(makeBox(leatherW, leatherH, 0.032, mats.leather, 0, leatherY, hbZ + 0.038));
  // 3 crisp vertical stitch seams splitting the leather into 4 upholstered panels (exact photo detail!)
  for (let i = -1; i <= 1; i++) {
    g.add(makeBox(0.012, leatherH - 0.02, 0.038, mats.leatherStitch, (i * leatherW) / 4, leatherY, hbZ + 0.04));
  }

  // 2. Bed Base & Crisp Mattress Core
  g.add(makeBox(bedW - 0.04, 0.26, bedD - 0.08, mats.walnut, 0, 0.13, bedCenterZ + 0.02));
  g.add(makeBox(bedW - 0.06, 0.2, bedD - 0.12, mats.sheetCream, 0, 0.36, bedCenterZ + 0.02));

  // 3. Rich Deep Plum / Aubergine Duvet draping from front edge of pillows to foot of bed (Photo!)
  const duvetStartZ = wallBackZ + 0.56;
  const duvetEndZ = wallBackZ + bedD + 0.02;
  const duvetLen = Math.max(0.8, duvetEndZ - duvetStartZ);
  const duvetCenterZ = (duvetStartZ + duvetEndZ) / 2;
  // Main plush rounded duvet top quilt (top surface at y = 0.54m)
  g.add(makeBox(bedW + 0.02, 0.16, duvetLen, mats.plumDuvet, 0, 0.46, duvetCenterZ));
  // Softly rolled duvet turn-down hem tucked neatly against the pillows
  const roll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, bedW + 0.01, 14),
    mats.plumDuvet
  );
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 0.475, duvetStartZ + 0.02);
  roll.castShadow = true;
  g.add(roll);
  // Draped plum duvet side skirts hanging softly toward the floor on left, right, & foot of bed!
  for (const sx of [-1, 1]) {
    g.add(makeBox(0.055, 0.36, duvetLen + 0.02, mats.plumDuvet, sx * (bedW / 2 + 0.015), 0.28, duvetCenterZ));
  }
  g.add(makeBox(bedW + 0.08, 0.36, 0.06, mats.plumShadow, 0, 0.28, duvetEndZ + 0.01));

  // 4. Two Plump Soft Slate-Blue Pillows side-by-side against the dark leather headboard (Photo!)
  // Centered at wallBackZ + 0.37m (0.46m from back wall edge) with crown at y = 0.61m so Kandy's head cradles cleanly on top!
  const pillowZ = wallBackZ + 0.37;
  for (const px of [-bedW * 0.24, bedW * 0.24]) {
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(bedW * 0.44, 0.13, 0.44),
      mats.slateBluePillow
    );
    pillow.position.set(px, 0.515, pillowZ);
    pillow.rotation.x = 0.1;
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    g.add(pillow);

    // Soft pillow bolster bulge for rounded plump silhouette
    const bulge = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 10),
      mats.slateBluePillow
    );
    bulge.scale.set(1.42, 0.28, 0.88);
    bulge.position.set(px, 0.545, pillowZ);
    bulge.rotation.x = 0.1;
    g.add(bulge);
  }

  return g;
}

function addWardrobeTopAndBottom(
  g: THREE.Group,
  mats: ReturnType<typeof createBedroomMaterials>,
  w: number,
  d: number,
  centerZ: number,
  frontZ: number
): void {
  const totalH = 2.48;
  const drawerSectionTopY = 0.78;
  const topCupBotY = 1.92;
  const topCupH = totalH - topCupBotY; // 0.56m

  // Recessed kickboard plinth
  g.add(makeBox(w - 0.02, 0.06, d - 0.04, mats.wardrobeInterior, 0, 0.03, centerZ - 0.01));

  // Bottom 3 stacked wide white drawers (y = 0.06..0.78m) matching BOTH alcove wardrobes in photo!
  g.add(makeBox(w, drawerSectionTopY - 0.06, d, mats.wardrobeCream, 0, 0.06 + (drawerSectionTopY - 0.06) / 2, centerZ));
  const drawerH = (drawerSectionTopY - 0.08) / 3;
  for (let i = 0; i < 3; i++) {
    const dy = 0.07 + drawerH / 2 + i * drawerH;
    g.add(makeBox(w - 0.04, drawerH - 0.018, 0.022, mats.wardrobeCream, 0, dy, frontZ + 0.008));
    // Subtle dark recessed shadow groove between drawers (exact handleless horizontal line look from photo!)
    g.add(makeBox(w - 0.04, 0.01, 0.014, mats.wardrobeSeam, 0, dy + drawerH / 2 - 0.006, frontZ + 0.004));
  }

  // Top double cupboard doors (y = 1.92..2.48m) with twin brushed-silver round knobs!
  g.add(makeBox(w, topCupH, d, mats.wardrobeCream, 0, topCupBotY + topCupH / 2, centerZ));
  const doorW = (w - 0.05) / 2;
  for (const sx of [-1, 1]) {
    const dx = sx * (doorW / 2 + 0.008);
    g.add(makeBox(doorW, topCupH - 0.03, 0.022, mats.wardrobeCream, dx, topCupBotY + topCupH / 2, frontZ + 0.008));
    // Round silver knob near lower inner corner (exact photo detail!)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), mats.knobSilver);
    knob.scale.set(1, 1, 0.72);
    knob.position.set(sx * 0.055, topCupBotY + 0.09, frontZ + 0.028);
    knob.castShadow = true;
    g.add(knob);
  }
  // Crisp center vertical seam between top cupboard doors
  g.add(makeBox(0.01, topCupH - 0.03, 0.014, mats.wardrobeSeam, 0, topCupBotY + topCupH / 2, frontZ + 0.012));
}

/**
 * Photo-matched Tall White Fitted Alcove Wardrobe — Closed Double Doors (`white_closed_wardrobe`, `2 x 1` tiles = `1.0m W x 0.5m D`):
 * - Matches the LEFT wardrobe in the photo (East alcove beside the window!)
 * - Top double cupboard doors + middle full double hanging doors (round silver knobs) + 3 bottom drawers!
 */
export function buildWhiteClosedWardrobeMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bedroom_WhiteClosedWardrobe';
  const mats = createBedroomMaterials();

  const w = wTiles * TILE_SIZE - 0.02; // 0.98m flush alcove fit
  const totalD = hTiles * TILE_SIZE; // 0.50m
  const wallBackZ = -totalD / 2 + 0.075;
  const d = 0.38; // Keeps front doors & silver knobs strictly inside the 0.50m tile footprint!
  const centerZ = wallBackZ + d / 2;
  const frontZ = wallBackZ + d;

  addWardrobeTopAndBottom(g, mats, w, d, centerZ, frontZ);

  // Middle closed double wardrobe compartment (y = 0.78..1.92m -> H = 1.14m)
  const midBotY = 0.78;
  const midH = 1.14;
  const midCenterY = midBotY + midH / 2;
  g.add(makeBox(w, midH, d, mats.wardrobeCream, 0, midCenterY, centerZ));

  // Twin vertical hanging doors + inner frame trim + twin central round brushed-silver knobs!
  const doorW = (w - 0.05) / 2;
  for (const sx of [-1, 1]) {
    const dx = sx * (doorW / 2 + 0.008);
    g.add(makeBox(doorW, midH - 0.03, 0.022, mats.wardrobeCream, dx, midCenterY, frontZ + 0.008));
    // Subtle inset Shaker framing shadow
    g.add(makeBox(doorW - 0.09, midH - 0.13, 0.008, mats.wardrobeInterior, dx, midCenterY, frontZ + 0.016));
    g.add(makeBox(doorW - 0.11, midH - 0.15, 0.01, mats.wardrobeCream, dx, midCenterY, frontZ + 0.018));

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), mats.knobSilver);
    knob.scale.set(1, 1, 0.72);
    knob.position.set(sx * 0.055, midCenterY - 0.02, frontZ + 0.032);
    knob.castShadow = true;
    g.add(knob);
  }
  g.add(makeBox(0.01, midH - 0.02, 0.015, mats.wardrobeSeam, 0, midCenterY, frontZ + 0.012));

  return g;
}

/**
 * Photo-matched Tall White Fitted Alcove Wardrobe — Open Display Shelves (`white_open_wardrobe`, `2 x 1` tiles = `1.0m W x 0.5m D`):
 * - Matches the RIGHT wardrobe in the photo (West alcove!)
 * - Top double cupboard doors (round silver knobs) + recessed middle bay with 3 open display shelves + 3 bottom drawers!
 */
export function buildWhiteOpenWardrobeMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bedroom_WhiteOpenWardrobe';
  const mats = createBedroomMaterials();

  const w = wTiles * TILE_SIZE - 0.02; // 0.98m flush alcove fit
  const totalD = hTiles * TILE_SIZE; // 0.50m
  const wallBackZ = -totalD / 2 + 0.075;
  const d = 0.38; // Keeps front doors & silver knobs strictly inside the 0.50m tile footprint!
  const centerZ = wallBackZ + d / 2;
  const frontZ = wallBackZ + d;

  addWardrobeTopAndBottom(g, mats, w, d, centerZ, frontZ);

  // Middle hollow open-shelving bay (y = 0.78..1.92m -> H = 1.14m)
  const midBotY = 0.78;
  const midH = 1.14;
  const midCenterY = midBotY + midH / 2;
  const wallT = 0.04;

  // Back panel + left/right side gable walls enclosing the recessed open shelving bay
  g.add(makeBox(w, midH, wallT, mats.wardrobeInterior, 0, midCenterY, wallBackZ + wallT / 2));
  for (const sx of [-1, 1]) {
    g.add(makeBox(wallT, midH, d, mats.wardrobeCream, sx * (w / 2 - wallT / 2), midCenterY, centerZ));
  }
  // 3 crisp open cream-white display shelves evenly spaced inside the bay (exact photo detail!)
  const shelfW = w - wallT * 2 + 0.01;
  const shelfD = d - wallT;
  const shelfCenterZ = wallBackZ + wallT + shelfD / 2;
  for (const sy of [midBotY + 0.02, midBotY + 0.39, midBotY + 0.76]) {
    g.add(makeBox(shelfW, 0.032, shelfD, mats.wardrobeCream, 0, sy, shelfCenterZ));
  }

  return g;
}

/**
 * Standalone placeable Twin Floating White Wall Shelves (`bedroom_twin_shelves`, `4 x 1` tiles = `2.0m W x 0.5m D`)
 * matching the 2 cream-white shelves spanning above the bed between the alcove wardrobes!
 */
export function buildBedroomTwinShelvesMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bedroom_TwinFloatingShelves';
  const mats = createBedroomMaterials();

  const spanW = wTiles * TILE_SIZE - 0.04; // 1.96m
  const totalD = hTiles * TILE_SIZE; // 0.50m
  const wallBackZ = -totalD / 2 + 0.075;
  const shelfD = 0.24;
  const shelfCenterZ = wallBackZ + shelfD / 2;

  // Two crisp matte cream-white floating shelves at y = 1.38m and y = 1.66m with slim wall backing strips
  for (const sy of [1.38, 1.66]) {
    g.add(makeBox(spanW, 0.042, shelfD, mats.wardrobeCream, 0, sy, shelfCenterZ));
    g.add(makeBox(spanW - 0.04, 0.06, 0.025, mats.wardrobeInterior, 0, sy - 0.045, wallBackZ + 0.012));
  }

  return g;
}
