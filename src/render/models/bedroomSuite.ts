import * as THREE from 'three';
import { TILE_SIZE } from '../../config/houseLayout';
import { markSharedTexture, texMapProps } from '../resourceManager';

let cachedWalnutHeadboardTex: THREE.CanvasTexture | null = null;
let cachedPlumDuvetTex: THREE.CanvasTexture | null = null;
let cachedNeutralDuvetTex: THREE.CanvasTexture | null = null;

export type BedSheetPaletteId = 'plum' | 'sage' | 'navy_stripe' | 'blush_rose' | 'slate_grey';

export interface BedSheetPaletteSpec {
  readonly id: BedSheetPaletteId;
  readonly label: string;
  readonly emoji: string;
  readonly duvetHex: number;
  readonly shadowHex: number;
  readonly pillowHex: number;
  readonly usePlumTexture?: boolean;
}

export const ALL_BED_SHEET_PALETTES: readonly BedSheetPaletteId[] = [
  'plum',
  'sage',
  'navy_stripe',
  'blush_rose',
  'slate_grey',
];

export const BED_SHEET_PALETTES: Record<BedSheetPaletteId, BedSheetPaletteSpec> = {
  plum: {
    id: 'plum',
    label: 'Plum Velvet & Slate',
    emoji: '🟣',
    duvetHex: 0xffffff,
    shadowHex: 0x3b1b3e,
    pillowHex: 0x7b95b5,
    usePlumTexture: true,
  },
  sage: {
    id: 'sage',
    label: 'Sage Botanical & Cream',
    emoji: '🌿',
    duvetHex: 0x7da382,
    shadowHex: 0x55755a,
    pillowHex: 0xf4efe6,
  },
  navy_stripe: {
    id: 'navy_stripe',
    label: 'Hotel Navy & Crisp White',
    emoji: '🌊',
    duvetHex: 0x2c4a7a,
    shadowHex: 0x1c3154,
    pillowHex: 0xf8fafc,
  },
  blush_rose: {
    id: 'blush_rose',
    label: 'Dusky Rose & Ivory',
    emoji: '🌸',
    duvetHex: 0xc27b8c,
    shadowHex: 0x915362,
    pillowHex: 0xfaf3eb,
  },
  slate_grey: {
    id: 'slate_grey',
    label: 'Charcoal Slate & Silver',
    emoji: '🩶',
    duvetHex: 0x5b6778,
    shadowHex: 0x3d4654,
    pillowHex: 0xdbe3ee,
  },
};

export function pickNextBedSheetPalette(current: BedSheetPaletteId): BedSheetPaletteId {
  const idx = ALL_BED_SHEET_PALETTES.indexOf(current);
  return ALL_BED_SHEET_PALETTES[(idx + 1) % ALL_BED_SHEET_PALETTES.length];
}

function createNeutralDuvetTexture(): THREE.CanvasTexture | null {
  if (cachedNeutralDuvetTex) return cachedNeutralDuvetTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ececec';
  ctx.fillRect(0, 0, 256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(0.5, 'rgba(180, 180, 180, 0.08)');
  grad.addColorStop(1, 'rgba(155, 155, 155, 0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const y = (i * 15 + 7) % 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.12)' : 'rgba(130, 130, 130, 0.1)';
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
  cachedNeutralDuvetTex = markSharedTexture(tex);
  return cachedNeutralDuvetTex;
}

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
  // Grouped inside `Bed_DuvetGroup` so V2.62 Bed Sheet Changing can strip to bare cream mattress & swap crisp linen palettes!
  const duvetGroup = new THREE.Group();
  duvetGroup.name = 'Bed_DuvetGroup';
  const duvetStartZ = wallBackZ + 0.56;
  const duvetEndZ = wallBackZ + bedD + 0.02;
  const duvetLen = Math.max(0.8, duvetEndZ - duvetStartZ);
  const duvetCenterZ = (duvetStartZ + duvetEndZ) / 2;
  // Main plush rounded duvet top quilt (top surface at y = 0.54m)
  duvetGroup.add(makeBox(bedW + 0.02, 0.16, duvetLen, mats.plumDuvet, 0, 0.46, duvetCenterZ));
  // Softly rolled duvet turn-down hem tucked neatly against the pillows
  const roll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, bedW + 0.01, 14),
    mats.plumDuvet
  );
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 0.475, duvetStartZ + 0.02);
  roll.castShadow = true;
  duvetGroup.add(roll);
  // Draped duvet side skirts hanging softly toward the floor on left, right, & foot of bed!
  for (const sx of [-1, 1]) {
    duvetGroup.add(makeBox(0.055, 0.36, duvetLen + 0.02, mats.plumDuvet, sx * (bedW / 2 + 0.015), 0.28, duvetCenterZ));
  }
  duvetGroup.add(makeBox(bedW + 0.08, 0.36, 0.06, mats.plumShadow, 0, 0.28, duvetEndZ + 0.01));
  g.add(duvetGroup);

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

  g.userData.bedDuvetGroup = duvetGroup;
  g.userData.bedDuvetMat = mats.plumDuvet;
  g.userData.bedDuvetShadowMat = mats.plumShadow;
  g.userData.bedPillowMat = mats.slateBluePillow;
  g.userData.bedDuvetRepeatY = Math.max(1, bedD / 2.0);
  g.userData.bedSheetPalette = 'plum' as BedSheetPaletteId;
  g.userData.bedSheetsStripped = false;

  return g;
}

/**
 * Updates `double_bed` duvet & pillowcase colors (or temporarily hides duvet while stripped for sheet changing!).
 * Strictly zero geometry rebuilds and zero PointLights.
 */
export function updateMasterDoubleBedSheetsMesh(
  root: THREE.Object3D,
  paletteId: BedSheetPaletteId,
  stripped = false
): void {
  const target = root.userData.bedDuvetGroup
    ? root
    : root.getObjectByName('Bedroom_MasterDoubleBed') ?? root;
  const duvetGroup = target.userData.bedDuvetGroup as THREE.Group | undefined;
  const duvetMat = target.userData.bedDuvetMat as THREE.MeshStandardMaterial | undefined;
  const shadowMat = target.userData.bedDuvetShadowMat as THREE.MeshStandardMaterial | undefined;
  const pillowMat = target.userData.bedPillowMat as THREE.MeshStandardMaterial | undefined;
  const spec = BED_SHEET_PALETTES[paletteId] ?? BED_SHEET_PALETTES.plum;
  if (duvetGroup) {
    duvetGroup.visible = !stripped;
  }
  if (duvetMat) {
    duvetMat.color.setHex(spec.duvetHex);
    if (typeof document !== 'undefined') {
      const targetTex = spec.usePlumTexture
        ? createPlumDuvetTexture()
        : createNeutralDuvetTexture();
      if (targetTex) {
        const repY = (target.userData.bedDuvetRepeatY as number | undefined) ?? 1.5;
        targetTex.repeat.set(1, repY);
        if (duvetMat.map !== targetTex) {
          duvetMat.map = targetTex;
          duvetMat.needsUpdate = true;
        }
      }
    }
  }
  if (shadowMat) {
    shadowMat.color.setHex(spec.shadowHex);
  }
  if (pillowMat) {
    // When stripped, bare white ticking pillow inserts peek briefly until fresh pillowcases go on!
    pillowMat.color.setHex(stripped ? 0xf8fafc : spec.pillowHex);
  }
  target.userData.bedSheetPalette = spec.id;
  target.userData.bedSheetsStripped = stripped;
  root.userData.bedSheetPalette = spec.id;
  root.userData.bedSheetsStripped = stripped;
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

/**
 * Woven Seagrass & Bamboo Bedroom 1 Washing Basket (`washing_basket`, `1 x 1` tile = `0.50m x 0.50m`):
 * - Fits cleanly inside 0.50m tile with skirting clearance (back at `-Z`, front toward room `+Z`).
 * - Woven wicker body with horizontal ribs, folded cream cotton inner liner, twin rope handles,
 *   partly propped bamboo slat lid, and a live `Hamper_DirtyPile` stack (`0..6` items) that visibly
 *   fills up as Kandy tosses worn outfits, gym kit, and stripped bed sheets inside!
 */
export function buildWashingBasketMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bedroom_WashingBasket';

  const wickerMat = new THREE.MeshStandardMaterial({
    color: 0xb99161,
    roughness: 0.88,
    metalness: 0.02,
  });
  const wickerBandMat = new THREE.MeshStandardMaterial({
    color: 0x9b7448,
    roughness: 0.9,
    metalness: 0.02,
  });
  const linerMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.85,
    metalness: 0.01,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0xd4b282,
    roughness: 0.65,
    metalness: 0.03,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xe3d5be,
    roughness: 0.92,
  });

  // Back wall flush within 0.50m footprint (back at z = -0.175, total depth 0.34m -> strictly clear of skirting!)
  const w = 0.4;
  const h = 0.54;
  const d = 0.33;
  const cz = -0.02;

  // Main woven hamper carcass + dark hollow interior recess
  g.add(makeBox(w, h, d, wickerMat, 0, h / 2 + 0.01, cz));
  // Horizontal woven wicker texture ribs along all 4 sides
  for (let i = 0; i < 5; i++) {
    const ry = 0.08 + i * 0.105;
    g.add(makeBox(w + 0.012, 0.016, d + 0.012, wickerBandMat, 0, ry, cz));
  }
  // Folded cream cotton liner collar draped neatly around the top rim
  g.add(makeBox(w + 0.018, 0.055, d + 0.018, linerMat, 0, h - 0.01, cz));
  g.add(makeBox(w - 0.05, 0.02, d - 0.05, new THREE.MeshStandardMaterial({ color: 0x6b5c4d, roughness: 0.95 }), 0, h - 0.01, cz));

  // Twin side braided rope handles
  for (const sx of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 14, Math.PI), ropeMat);
    handle.position.set(sx * (w / 2 + 0.01), h - 0.13, cz);
    handle.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    handle.rotation.x = Math.PI;
    g.add(handle);
  }

  // Hinged slatted bamboo lid resting lightly tilted back so dirty clothes peek cleanly inside when filled!
  const lidPivot = new THREE.Group();
  lidPivot.name = 'Hamper_LidPivot';
  lidPivot.position.set(0, h + 0.02, cz - d / 2 + 0.015);
  const lidSlab = makeBox(w + 0.02, 0.022, d + 0.015, lidMat, 0, 0.011, d / 2 - 0.008);
  const lidStrap = makeBox(0.06, 0.012, 0.028, ropeMat, 0, 0.024, d - 0.02);
  lidPivot.add(lidSlab, lidStrap);
  lidPivot.rotation.x = -0.18;
  g.add(lidPivot);

  // Dynamic live Dirty Laundry Pile (`Hamper_DirtyPile`) — 4 distinct colourful garment folds revealed as count increases!
  const pileGroup = new THREE.Group();
  pileGroup.name = 'Hamper_DirtyPile';
  const clothSpecs: Array<{ name: string; color: number; pos: [number, number, number]; scale: [number, number, number]; rot: [number, number, number] }> = [
    { name: 'Hamper_Cloth1', color: 0x3b638a, pos: [-0.06, h + 0.012, cz + 0.02], scale: [0.16, 0.065, 0.14], rot: [0.1, 0.25, 0.08] },
    { name: 'Hamper_Cloth2', color: 0xdc2626, pos: [0.065, h + 0.026, cz - 0.01], scale: [0.15, 0.06, 0.13], rot: [-0.08, -0.35, -0.12] },
    { name: 'Hamper_Cloth3', color: 0xe2e8f0, pos: [-0.01, h + 0.044, cz + 0.03], scale: [0.17, 0.06, 0.13], rot: [0.14, 0.12, -0.06] },
    { name: 'Hamper_Cloth4', color: 0x4c254f, pos: [0.02, h + 0.064, cz - 0.02], scale: [0.18, 0.065, 0.14], rot: [-0.12, 0.4, 0.1] },
  ];
  for (const spec of clothSpecs) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 10),
      new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.9 })
    );
    mesh.name = spec.name;
    mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    mesh.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
    mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    mesh.castShadow = true;
    mesh.visible = false;
    pileGroup.add(mesh);
  }
  g.add(pileGroup);

  return g;
}

/**
 * Updates the visible dirty-clothes fill level & lid prop angle on a live `washing_basket` mesh.
 */
export function updateWashingBasketFillMesh(root: THREE.Object3D, itemCount: number): void {
  const count = Math.max(0, Math.floor(itemCount));
  for (let i = 1; i <= 4; i++) {
    const cloth = root.getObjectByName(`Hamper_Cloth${i}`);
    if (cloth) cloth.visible = count >= i;
  }
  const lid = root.getObjectByName('Hamper_LidPivot');
  if (lid) {
    // Lid rests gently shut when empty and props progressively open as clothes mound up!
    lid.rotation.x = count === 0 ? 0 : -Math.min(0.62, 0.18 + count * 0.1);
  }
}

/**
 * Held bundle of worn/folded clothes carried in hand during Wardrobe Hamper Toss & Laundry runs (`laundry_bundle`).
 */
export function buildLaundryBundleMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_LaundryBundle';

  const layerColors = [0x3b638a, 0xd5ba94, 0x1e3a5f];
  for (let i = 0; i < layerColors.length; i++) {
    const layer = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 - i * 0.02, 0.055, 0.18 - i * 0.015),
      new THREE.MeshStandardMaterial({ color: layerColors[i], roughness: 0.9 })
    );
    layer.position.set((i - 1) * 0.012, i * 0.048, 0);
    layer.rotation.y = (i - 1) * 0.16;
    layer.castShadow = true;
    g.add(layer);
  }
  // Rumpled sleeve peeking out naturally on top
  const drape = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.9 })
  );
  drape.scale.set(1.35, 0.65, 1.0);
  drape.position.set(0.03, 0.135, 0.02);
  g.add(drape);
  return g;
}

/**
 * Held rumpled bundle of stripped bed sheets carried from Double Bed -> Washing Basket (`old_bed_sheets`).
 */
export function buildOldBedSheetsMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_OldBedSheets';
  const mainMat = new THREE.MeshStandardMaterial({ color: 0x5c2e60, roughness: 0.92 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x7a4280, roughness: 0.9 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf1eee9, roughness: 0.9 });
  // Softly gathered layered duvet & fitted-sheet bundle (zero blocky underside box!)
  const baseRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.28, 12), mainMat);
  baseRoll.rotation.z = Math.PI / 2;
  baseRoll.scale.set(1.0, 1.0, 0.88);
  baseRoll.position.set(0, 0.068, 0);
  baseRoll.castShadow = true;
  const topFold = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.07, 0.25, 12), sheetMat);
  topFold.rotation.set(0.14, 0.18, Math.PI / 2 - 0.08);
  topFold.position.set(0.01, 0.132, 0.015);
  topFold.castShadow = true;
  const puffLeft = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), accentMat);
  puffLeft.scale.set(1.15, 0.72, 0.92);
  puffLeft.position.set(-0.085, 0.095, 0.025);
  const puffRight = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), mainMat);
  puffRight.scale.set(1.1, 0.74, 0.95);
  puffRight.position.set(0.09, 0.085, -0.02);
  g.add(baseRoll, topFold, puffLeft, puffRight);
  return g;
}

/**
 * Crisp neatly folded fresh bed linens & pillowcases carried from Wardrobe -> Double Bed (`fresh_linens`).
 */
export function buildFreshLinensMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_FreshLinens';
  const specs: Array<{ color: number; h: number; y: number }> = [
    { color: 0x7da382, h: 0.068, y: 0.034 },
    { color: 0xf8fafc, h: 0.052, y: 0.094 },
    { color: 0x2c4a7a, h: 0.042, y: 0.142 },
  ];
  for (const s of specs) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, s.h, 0.22),
      new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.86 })
    );
    slab.position.set(0, s.y, 0);
    slab.castShadow = true;
    g.add(slab);
  }
  return g;
}

/**
 * Warm freshly laundered neatly folded clothes & linen stack carried from Washing Machine -> Bedroom 1 Dresser (`folded_clean_laundry`).
 */
export function buildFoldedCleanLaundryMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_FoldedCleanLaundry';
  const stack: Array<{ color: number; w: number; d: number; y: number }> = [
    { color: 0xf8fafc, w: 0.27, d: 0.21, y: 0.026 },
    { color: 0x1e3a5f, w: 0.25, d: 0.19, y: 0.074 },
    { color: 0xdc2626, w: 0.23, d: 0.18, y: 0.12 },
    { color: 0xd5ba94, w: 0.21, d: 0.16, y: 0.162 },
  ];
  for (const s of stack) {
    const fold = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, 0.046, s.d),
      new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.88 })
    );
    fold.position.set(0, s.y, 0);
    fold.castShadow = true;
    g.add(fold);
  }
  return g;
}
