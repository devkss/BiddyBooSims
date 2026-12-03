import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

function createWeatheredOakTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b7a996';
  ctx.fillRect(0, 0, 512, 192);

  // Horizontal weathered grey-oak driftwood grain streaks
  for (let i = 0; i < 48; i++) {
    const y = (i / 48) * 192;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(118, 106, 92, 0.22)'
        : i % 3 === 1
          ? 'rgba(218, 210, 198, 0.18)'
          : 'rgba(148, 132, 112, 0.16)';
    ctx.fillRect(0, y, 512, 2 + (i % 4));
  }

  // Subtle plank seams
  ctx.strokeStyle = 'rgba(92, 82, 70, 0.26)';
  ctx.lineWidth = 2;
  for (const py of [64, 128]) {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(512, py);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWickerWeaveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a47d47';
  ctx.fillRect(0, 0, 256, 192);

  // Authentic horizontal woven rattan strands + vertical rib shadows
  const rowH = 12;
  const colW = 16;
  for (let r = 0; r < 192 / rowH; r++) {
    const y = r * rowH;
    for (let c = 0; c < 256 / colW; c++) {
      const x = c * colW;
      const raised = (r + c) % 2 === 0;
      ctx.fillStyle = raised ? '#cfa86c' : '#b78e52';
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 3);
      ctx.fillStyle = raised ? 'rgba(255,244,214,0.28)' : 'rgba(72,46,16,0.22)';
      ctx.fillRect(x + 1, y + 1, colW - 2, 2);
    }
    ctx.fillStyle = 'rgba(56, 36, 14, 0.34)';
    ctx.fillRect(0, y + rowH - 2, 256, 2);
  }

  // Subtle vertical ribs
  for (let x = 0; x < 256; x += colW) {
    ctx.fillStyle = 'rgba(62, 40, 14, 0.22)';
    ctx.fillRect(x, 0, 2, 192);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMiniWeaveTexture(hexColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 64, 64);

  // Crisp subtle woven grid texture matching the 10 colourful mini-drawers
  for (let y = 0; y < 64; y += 8) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fillRect(0, y + 6, 64, 2);
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle =
        (x / 8 + y / 8) % 2 === 0 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(x + 1, y + 1, 6, 5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedOakTex: THREE.CanvasTexture | null = null;
let cachedWickerTex: THREE.CanvasTexture | null = null;

/**
 * Recreates Kandy's signature White Shaker Sideboard with Weathered Grey-Oak Top,
 * 3 White Upper Drawers, 4 Woven Rattan Baskets with Dark Leather Handles,
 * and the Iconic 2x5 Center Grid of 10 Colourful Woven Mini-Drawers!
 *
 * Fits cleanly inside a 3 x 1 tile footprint (1.5m W x 0.5m D), front facing +Z.
 */
export function buildWickerRainbowDrawerMesh(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'WickerRainbowDrawer_3D';

  // Inner cabinet sub-group shifted slightly forward so rear overhang & lower plinth flare
  // clear both the wall inner plaster (-0.18m) and skirting board (-0.1675m), while front
  // knobs remain strictly inside +0.25m tile bounds!
  const cabinet = new THREE.Group();
  cabinet.position.z = 0.032;
  group.add(cabinet);

  if (typeof document !== 'undefined') {
    if (!cachedOakTex) cachedOakTex = markSharedTexture(createWeatheredOakTexture());
    if (!cachedWickerTex) cachedWickerTex = markSharedTexture(createWickerWeaveTexture());
  }

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f6,
    roughness: 0.58,
    metalness: 0.02,
  });
  const whiteShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8eb,
    roughness: 0.64,
    metalness: 0.02,
  });
  const recessMat = new THREE.MeshStandardMaterial({
    color: 0x262423,
    roughness: 0.95,
  });
  const oakTopMat = new THREE.MeshStandardMaterial({
    color: 0xc9bcaa,
    ...texMapProps(cachedOakTex),
    roughness: 0.68,
    metalness: 0.03,
  });
  const oakEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xa69784,
    roughness: 0.72,
  });
  const wickerMat = new THREE.MeshStandardMaterial({
    color: 0xd8b98a,
    ...texMapProps(cachedWickerTex),
    roughness: 0.88,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3a2820,
    roughness: 0.55,
    metalness: 0.05,
  });
  const rivetMat = new THREE.MeshStandardMaterial({
    color: 0xb0b7c0,
    metalness: 0.75,
    roughness: 0.3,
  });

  const addPart = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    cabinet.add(m);
    return m;
  };

  // Core cabinet dimensions (matches Front/Side/Back aspect ratios & wall/skirting clearance!)
  const bodyW = 1.32;
  const bodyD = 0.36;
  const topY = 0.84;

  // ---------- 1. Overhanging Weathered Grey-Oak Tabletop ----------
  const oakMats = [oakEdgeMat, oakEdgeMat, oakTopMat, oakEdgeMat, oakEdgeMat, oakEdgeMat];
  addPart(bodyW + 0.07, 0.038, bodyD + 0.044, oakMats, 0, topY - 0.019, 0.005);
  // Subtle under-lip chamfer moulding
  addPart(bodyW + 0.035, 0.016, bodyD + 0.022, oakEdgeMat, 0, topY - 0.044, 0.002);

  // ---------- 2. White Shaker Carcass, Recessed Side Panels & Plinth Base ----------
  const plinthH = 0.085;
  const carcaseBottomY = plinthH;
  const carcaseTopY = topY - 0.05;
  const carcaseH = carcaseTopY - carcaseBottomY;
  const carcaseMidY = carcaseBottomY + carcaseH / 2;

  // Sculpted corner bracket feet + recessed bottom apron (Front & Back cutouts!)
  addPart(0.16, plinthH, bodyD + 0.022, whiteMat, -bodyW / 2 + 0.075, plinthH / 2, 0);
  addPart(0.16, plinthH, bodyD + 0.022, whiteMat, bodyW / 2 - 0.075, plinthH / 2, 0);
  // Front & back bottom plinth rail (slightly raised center arch clearance!)
  addPart(bodyW - 0.28, plinthH - 0.025, bodyD, whiteMat, 0, plinthH / 2 + 0.0125, 0);
  // Side lower plinth flare trim
  for (const side of [-1, 1] as const) {
    addPart(0.024, 0.048, bodyD + 0.026, whiteMat, side * (bodyW / 2 + 0.006), 0.042, 0);
  }

  // Main rear recessed white back panel (with subtle grey screw dots matching Back View!)
  addPart(bodyW - 0.08, carcaseH, 0.025, whiteShadeMat, 0, carcaseMidY, -bodyD / 2 + 0.025);
  // Outer back frame stiles
  addPart(0.055, carcaseH, 0.045, whiteMat, -bodyW / 2 + 0.0275, carcaseMidY, -bodyD / 2 + 0.0225);
  addPart(0.055, carcaseH, 0.045, whiteMat, bodyW / 2 - 0.0275, carcaseMidY, -bodyD / 2 + 0.0225);
  addPart(bodyW, 0.045, 0.045, whiteMat, 0, carcaseTopY - 0.0225, -bodyD / 2 + 0.0225);
  // Subtle screw fastener dots on back panel
  for (const sx of [-0.56, -0.22, 0.22, 0.56]) {
    for (const sy of [0.16, 0.74]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 8), rivetMat);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(sx, sy, -bodyD / 2 + 0.01);
      cabinet.add(screw);
    }
  }

  // Left & Right Shaker Side Panels (recessed inner panel + outer frame stiles, matching Side View!)
  for (const side of [-1, 1] as const) {
    const sx = side * (bodyW / 2 - 0.022);
    // Inner recessed side sheet
    addPart(0.026, carcaseH - 0.08, bodyD - 0.08, whiteShadeMat, sx - side * 0.006, carcaseMidY, 0);
    // Front & rear vertical shaker stiles
    addPart(0.044, carcaseH, 0.052, whiteMat, sx, carcaseMidY, bodyD / 2 - 0.026);
    addPart(0.044, carcaseH, 0.052, whiteMat, sx, carcaseMidY, -bodyD / 2 + 0.026);
    // Top & bottom horizontal shaker rails
    addPart(0.044, 0.05, bodyD, whiteMat, sx, carcaseTopY - 0.025, 0);
    addPart(0.044, 0.05, bodyD, whiteMat, sx, carcaseBottomY + 0.025, 0);
  }

  // Dark inner backing behind cubbies so seams & basket shadows read crisp
  addPart(bodyW - 0.09, carcaseH - 0.04, 0.03, recessMat, 0, carcaseMidY, -bodyD / 2 + 0.055);

  // Horizontal & Vertical Front Face Dividers
  const upperBarY = 0.61; // Separates top 3 white drawers from lower baskets + rainbow column
  const midBasketBarY = 0.35; // Separates upper & lower wicker baskets
  const colSplitX = 0.165; // Center column spans X: -0.165 .. +0.165 (width = 0.33m)

  // Horizontal full-width rails (top header, below white drawers, bottom shelf)
  addPart(bodyW - 0.04, 0.032, bodyD - 0.04, whiteMat, 0, carcaseTopY - 0.016, 0);
  addPart(bodyW - 0.04, 0.032, bodyD - 0.04, whiteMat, 0, upperBarY, 0);
  addPart(bodyW - 0.04, 0.032, bodyD - 0.04, whiteMat, 0, carcaseBottomY + 0.016, 0);

  // Two vertical interior partitions framing the center mini-drawer column
  for (const side of [-1, 1] as const) {
    addPart(0.032, carcaseH, bodyD - 0.04, whiteMat, side * colSplitX, carcaseMidY, 0);
    // Mid-height shelf dividing the 2 wicker baskets on Left & Right bays
    const bayCenterX = side * ((colSplitX + bodyW / 2 - 0.02) / 2);
    const bayW = bodyW / 2 - 0.02 - colSplitX;
    addPart(bayW, 0.028, bodyD - 0.05, whiteMat, bayCenterX, midBasketBarY, 0);
  }

  // ---------- 3. Top Row: 3 White Drawers with Round White Knobs ----------
  const drawerY = (carcaseTopY - 0.032 + upperBarY + 0.016) / 2;
  const drawerH = carcaseTopY - 0.032 - (upperBarY + 0.016) - 0.014;
  const drawerFrontZ = bodyD / 2 - 0.01;

  const sideBayCenter = (colSplitX + 0.016 + bodyW / 2 - 0.044) / 2;
  const sideBayW = bodyW / 2 - 0.044 - (colSplitX + 0.016) - 0.014;
  const centerDrawerW = colSplitX * 2 - 0.046;

  const topDrawers = [
    { x: -sideBayCenter, w: sideBayW },
    { x: 0, w: centerDrawerW },
    { x: sideBayCenter, w: sideBayW },
  ];

  for (const dr of topDrawers) {
    // Dark hairline reveal recess behind drawer face
    addPart(dr.w + 0.008, drawerH + 0.008, 0.018, recessMat, dr.x, drawerY, drawerFrontZ - 0.012);
    // Crisp white drawer front
    addPart(dr.w, drawerH, 0.024, whiteMat, dr.x, drawerY, drawerFrontZ);
    // Turned round white wooden knob
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.016, 10), whiteShadeMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.set(dr.x, drawerY, drawerFrontZ + 0.016);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), whiteMat);
    knob.position.set(dr.x, drawerY, drawerFrontZ + 0.027);
    knob.castShadow = true;
    cabinet.add(stem, knob);
  }

  // ---------- 4. Four Woven Rattan / Wicker Baskets with Leather Handles ----------
  const basketW = sideBayW - 0.012;
  const basketD = bodyD - 0.08;
  const basketZ = 0.015;
  const upperBasketY = (upperBarY - 0.016 + midBasketBarY + 0.014) / 2;
  const upperBasketH = upperBarY - 0.016 - (midBasketBarY + 0.014) - 0.022;
  const lowerBasketY = (midBasketBarY - 0.014 + carcaseBottomY + 0.032) / 2;
  const lowerBasketH = midBasketBarY - 0.014 - (carcaseBottomY + 0.032) - 0.022;

  for (const side of [-1, 1] as const) {
    const bx = side * sideBayCenter;
    for (const [by, bh] of [
      [upperBasketY, upperBasketH],
      [lowerBasketY, lowerBasketH],
    ]) {
      // Woven wicker basket box
      addPart(basketW, bh, basketD, wickerMat, bx, by, basketZ);

      // Dark brown leather strap handle near top center of basket face + 2 rivets!
      const handleY = by + bh * 0.28;
      const handleZ = basketZ + basketD / 2 + 0.008;
      addPart(0.14, 0.024, 0.014, leatherMat, bx, handleY, handleZ);
      for (const rx of [-0.055, 0.055]) {
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 8), rivetMat);
        rivet.rotation.x = Math.PI / 2;
        rivet.position.set(bx + rx, handleY, handleZ + 0.002);
        cabinet.add(rivet);
      }
    }
  }

  // ---------- 5. Iconic Center Column: 10 Colourful Woven Mini-Drawers (2 x 5) ----------
  // Exact Top-to-Bottom, Left-to-Right colors from the reference photo:
  const miniColors: Array<[string, string]> = [
    ['#edeff2', '#f3cf3a'], // Row 1: White | Sunny Yellow
    ['#e48aa2', '#ec7a37'], // Row 2: Soft Pink | Tangerine Orange
    ['#cf2f36', '#42a84b'], // Row 3: Crimson Red | Bright Green
    ['#3ea4d8', '#34579a'], // Row 4: Sky Blue | Royal Blue
    ['#8d857b', '#272628'], // Row 5: Warm Taupe/Grey | Charcoal Black
  ];

  const miniColTopY = upperBarY - 0.02;
  const miniColBotY = carcaseBottomY + 0.034;
  const miniColTotalH = miniColTopY - miniColBotY;
  const rowStep = miniColTotalH / 5;
  const miniH = rowStep - 0.01;
  const miniW = (centerDrawerW - 0.014) / 2;
  const miniFrontZ = bodyD / 2 - 0.022;

  for (let row = 0; row < 5; row++) {
    const my = miniColTopY - (row + 0.5) * rowStep;
    for (let col = 0; col < 2; col++) {
      const hex = miniColors[row][col];
      const mx = (col === 0 ? -1 : 1) * (miniW / 2 + 0.005);

      const tex = typeof document !== 'undefined' ? createMiniWeaveTexture(hex) : null;
      const miniMat = new THREE.MeshStandardMaterial({
        color: tex ? 0xffffff : hex,
        ...texMapProps(tex),
        roughness: 0.78,
      });
      const knobMat = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.45,
      });

      addPart(miniW, miniH, bodyD - 0.09, miniMat, mx, my, 0.01);

      // Matching coloured round mini-knob
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), knobMat);
      knob.position.set(mx, my, miniFrontZ + 0.022);
      knob.castShadow = true;
      cabinet.add(knob);
    }
  }

  return group;
}
