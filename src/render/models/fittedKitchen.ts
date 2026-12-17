import * as THREE from 'three';
import { TILE_SIZE } from '../../config/houseLayout';
import { markSharedTexture, texMapProps } from '../resourceManager';
import { buildKettleMesh, buildTeapotMesh } from './householdProps';

let cachedGraniteTex: THREE.CanvasTexture | null = null;
let cachedOakDoorTex: THREE.CanvasTexture | null = null;
let cachedBrushedSilverTex: THREE.CanvasTexture | null = null;
const cachedKitchenTileTex = new Map<string, THREE.CanvasTexture>();

function createGraniteWorktopTexture(): THREE.CanvasTexture {
  if (cachedGraniteTex) return cachedGraniteTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark charcoal granite-effect base (matches Kandy's real kitchen photos!)
  ctx.fillStyle = '#2d3135';
  ctx.fillRect(0, 0, 256, 256);

  // Fine mineral quartz & grey-white speckles
  for (let i = 0; i < 950; i++) {
    const x = (i * 73 + (i % 17) * 11) % 256;
    const y = (i * 137 + (i % 23) * 7) % 256;
    const size = i % 9 === 0 ? 3 : i % 3 === 0 ? 2 : 1;
    const tone = i % 5;
    ctx.fillStyle =
      tone === 0
        ? 'rgba(225, 228, 232, 0.36)'
        : tone === 1
          ? 'rgba(148, 154, 160, 0.32)'
          : tone === 2
            ? 'rgba(182, 174, 160, 0.22)'
            : 'rgba(22, 24, 28, 0.42)';
    ctx.fillRect(x, y, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGraniteTex = markSharedTexture(tex);
  return cachedGraniteTex;
}

function createKitchenTileTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const key = `${repeatX}x${repeatY}`;
  const existing = cachedKitchenTileTex.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Subtle grey grout background
  ctx.fillStyle = '#c8cbc7';
  ctx.fillRect(0, 0, 256, 128);

  // Crisp square white tiles with scattered muted pastel sage-green accent tiles (Photos 1 & 2!)
  const tilePx = 32;
  const cols = 256 / tilePx;
  const rows = 128 / tilePx;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hash = (r * 17 + c * 31 + r * c * 7) % 11;
      ctx.fillStyle =
        hash === 2 || hash === 7
          ? '#d2ded4' // soft sage accent tile
          : hash === 5
            ? '#eaece8'
            : '#f5f5f1'; // crisp warm-white ceramic tile
      ctx.fillRect(c * tilePx + 1.5, r * tilePx + 1.5, tilePx - 3, tilePx - 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  cachedKitchenTileTex.set(key, tex);
  return tex;
}

function createOakDoorTexture(): THREE.CanvasTexture {
  if (cachedOakDoorTex) return cachedOakDoorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b47843'; // Warm honey-medium oak matching Kandy's real kitchen cupboards!
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 54, 22, 0.16)' : 'rgba(218, 168, 114, 0.16)';
    ctx.fillRect(i * 4, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedOakDoorTex = markSharedTexture(tex);
  return cachedOakDoorTex;
}

function createBrushedSilverTexture(): THREE.CanvasTexture {
  if (cachedBrushedSilverTex) return cachedBrushedSilverTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#eef2f6');
  grad.addColorStop(0.45, '#d5dde6');
  grad.addColorStop(0.75, '#e5ebf1');
  grad.addColorStop(1, '#c8d2dc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Fine horizontal brushed stainless-steel micro-grain lines
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle =
      y % 4 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(100, 116, 139, 0.12)';
    ctx.fillRect(0, y, 128, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBrushedSilverTex = markSharedTexture(tex);
  return cachedBrushedSilverTex;
}

/**
 * Creates a wall-flush truncated rectangular pyramid canopy skirt
 * (flat vertical back at z=0, tapering cleanly inward from front & sides up to the chimney stack).
 */
function createHoodPyramidGeometry(
  botW: number,
  botD: number,
  topW: number,
  topD: number,
  height: number
): THREE.BufferGeometry {
  const bw = botW / 2;
  const tw = topW / 2;
  const y0 = 0;
  const y1 = height;

  const bl: [number, number, number] = [-bw, y0, 0];
  const br: [number, number, number] = [bw, y0, 0];
  const fr: [number, number, number] = [bw, y0, botD];
  const fl: [number, number, number] = [-bw, y0, botD];

  const tbl: [number, number, number] = [-tw, y1, 0];
  const tbr: [number, number, number] = [tw, y1, 0];
  const tfr: [number, number, number] = [tw, y1, topD];
  const tfl: [number, number, number] = [-tw, y1, topD];

  const verts = [
    // Front sloped face (+Z, +Y)
    ...fl, ...fr, ...tfr,
    ...fl, ...tfr, ...tfl,
    // Right sloped face (+X, +Y)
    ...fr, ...br, ...tbr,
    ...fr, ...tbr, ...tfr,
    // Left sloped face (-X, +Y)
    ...bl, ...fl, ...tfl,
    ...bl, ...tfl, ...tbl,
    // Back flush wall face (-Z)
    ...br, ...bl, ...tbl,
    ...br, ...tbl, ...tbr,
    // Top cap (+Y)
    ...tfl, ...tfr, ...tbr,
    ...tfl, ...tbr, ...tbl,
    // Bottom cap (-Y)
    ...fl, ...bl, ...br,
    ...fl, ...br, ...fr,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const uvs: number[] = [];
  for (let i = 0; i < verts.length; i += 3) {
    uvs.push((verts[i] + bw) / Math.max(botW, 0.01), verts[i + 1] / Math.max(height, 0.01));
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createMaterials() {
  const hasDoc = typeof document !== 'undefined';
  const graniteTex = hasDoc ? createGraniteWorktopTexture() : null;
  const oakTex = hasDoc ? createOakDoorTexture() : null;
  const silverTex = hasDoc ? createBrushedSilverTexture() : null;

  return {
    worktop: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(graniteTex),
      roughness: 0.36,
      metalness: 0.08,
    }),
    oak: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(oakTex),
      roughness: 0.62,
      metalness: 0.03,
    }),
    oakPanel: new THREE.MeshStandardMaterial({
      color: 0xebd9c6,
      ...texMapProps(oakTex),
      roughness: 0.66,
      metalness: 0.03,
    }),
    plinth: new THREE.MeshStandardMaterial({ color: 0x5c3a1f, roughness: 0.8 }),
    steel: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.72,
      roughness: 0.28,
    }),
    silverHood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...texMapProps(silverTex),
      metalness: 0.44,
      roughness: 0.25,
    }),
    silverHoodFilter: new THREE.MeshStandardMaterial({
      color: 0xb0bac5,
      metalness: 0.38,
      roughness: 0.48,
    }),
    hoodLed: new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffeeb0,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    }),
    greenLed: new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.9,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.16,
    }),
    blackGlass: new THREE.MeshStandardMaterial({
      color: 0x11151b,
      roughness: 0.14,
      metalness: 0.28,
    }),
    whiteAppliance: new THREE.MeshStandardMaterial({
      color: 0xf4f5f7,
      roughness: 0.36,
      metalness: 0.06,
    }),
    socketWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    switchRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
    blueLed: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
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

/**
 * Adds a medium-oak Shaker base unit (top drawer + recessed-panel cupboard door + steel bar handles)
 * facing +Z.
 */
function addOakBaseUnitZ(
  parent: THREE.Group,
  mats: ReturnType<typeof createMaterials>,
  xCenter: number,
  width: number,
  depth: number,
  zCenter: number
): void {
  const frontZ = zCenter + depth / 2;
  // Carcass & recessed kickboard
  parent.add(makeBox(width - 0.01, 0.76, depth - 0.04, mats.oak, xCenter, 0.48, zCenter - 0.01));
  parent.add(makeBox(width - 0.02, 0.1, depth - 0.1, mats.plinth, xCenter, 0.05, zCenter - 0.04));

  // Top oak drawer + horizontal steel handle
  parent.add(makeBox(width - 0.03, 0.15, 0.024, mats.oak, xCenter, 0.77, frontZ));
  parent.add(makeBox(width * 0.44, 0.018, 0.032, mats.steel, xCenter, 0.77, frontZ + 0.02));

  // Lower Shaker door frame + recessed oak inner panel + vertical/horizontal handle
  parent.add(makeBox(width - 0.03, 0.54, 0.024, mats.oak, xCenter, 0.4, frontZ));
  parent.add(makeBox(width - 0.14, 0.42, 0.012, mats.oakPanel, xCenter, 0.4, frontZ + 0.008));
  parent.add(makeBox(0.018, 0.22, 0.032, mats.steel, xCenter + width * 0.34, 0.5, frontZ + 0.02));
}

/**
 * Back-wall Fitted Kitchen Run (`X: 2..9, Z: 0..1`, `8 x 2` tiles = `4.0m W x 1.0m D`):
 * - Continuous dark charcoal speckled granite worktop
 * - Center stainless steel built-in double oven + 4-ring black glass ceramic hob
 * - Warm medium-oak Shaker cupboards & drawers with brushed steel bar handles
 * - Matching oak upper wall cupboards + white/sage ceramic tile backsplash + raised hob splashback + UK sockets!
 */
export function buildKitchenCookerRunMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'FittedKitchen_CookerRun';
  const mats = createMaterials();

  const totalW = wTiles * TILE_SIZE; // 4.0m
  const totalD = hTiles * TILE_SIZE; // 1.0m
  const wallBackZ = -totalD / 2 + 0.08; // flush against North wall inner surface
  const counterDepth = 0.76;
  const counterCenterZ = wallBackZ + counterDepth / 2;
  const frontZ = wallBackZ + counterDepth;

  // 1. Continuous Dark Speckled Granite Worktop (runs full 4.0m to join West corner run seamlessly!)
  g.add(makeBox(totalW, 0.046, counterDepth + 0.03, mats.worktop, 0, 0.883, counterCenterZ + 0.015));

  // 2. Center Built-In Stainless Double Oven & 4-Ring Glass Ceramic Hob (Photo 1!)
  const ovenX = -0.15;
  const ovenW = 0.68;
  // Hob glass plate + stainless side trim + 4 cooking rings + 4 right-side control knobs
  g.add(makeBox(ovenW + 0.04, 0.016, 0.58, mats.steel, ovenX, 0.912, counterCenterZ));
  g.add(makeBox(ovenW - 0.02, 0.02, 0.54, mats.blackGlass, ovenX - 0.02, 0.914, counterCenterZ));
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4 });
  for (const [rx, rz, r] of [
    [-0.17, -0.12, 0.1],
    [0.06, -0.12, 0.08],
    [-0.17, 0.12, 0.08],
    [0.06, 0.12, 0.105],
  ]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.012, r, 20), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ovenX + rx, 0.926, counterCenterZ + rz);
    g.add(ring);
  }
  for (let k = 0; k < 4; k++) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 10), mats.blackGlass);
    knob.position.set(ovenX + 0.26, 0.93, counterCenterZ - 0.14 + k * 0.09);
    g.add(knob);
  }

  // Stainless steel double oven front body
  g.add(makeBox(ovenW, 0.85, counterDepth - 0.04, mats.steel, ovenX, 0.435, counterCenterZ - 0.01));
  // Digital clock panel + 2 chrome rotary dials at top fascia
  g.add(makeBox(0.2, 0.055, 0.025, mats.blackGlass, ovenX, 0.805, frontZ - 0.008));
  g.add(makeBox(0.06, 0.022, 0.028, mats.blueLed, ovenX, 0.805, frontZ - 0.005));
  for (const side of [-1, 1]) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 12), mats.chrome);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(ovenX + side * 0.2, 0.805, frontZ + 0.004);
    g.add(dial);
  }
  // Upper grill/oven black glass door + curved stainless bar handle
  g.add(makeBox(ovenW - 0.05, 0.25, 0.026, mats.blackGlass, ovenX, 0.62, frontZ - 0.004));
  g.add(makeBox(ovenW - 0.14, 0.022, 0.045, mats.chrome, ovenX, 0.71, frontZ + 0.024));
  // Lower main oven black glass door + stainless bar handle
  g.add(makeBox(ovenW - 0.05, 0.38, 0.026, mats.blackGlass, ovenX, 0.27, frontZ - 0.004));
  g.add(makeBox(ovenW - 0.14, 0.022, 0.045, mats.chrome, ovenX, 0.42, frontZ + 0.024));

  // 3. Flanking Warm Medium-Oak Shaker Base Cupboards & Drawers (Left & Right of Double Oven)
  // Left of oven: x from -2.0 to -0.49 (width 1.51m -> 2 neat cupboards!)
  addOakBaseUnitZ(g, mats, -1.62, 0.74, counterDepth - 0.03, counterCenterZ);
  addOakBaseUnitZ(g, mats, -0.87, 0.74, counterDepth - 0.03, counterCenterZ);
  // Right of oven: x from +0.19 to +2.0 (width 1.81m -> 2 generous oak cupboards!)
  addOakBaseUnitZ(g, mats, 0.64, 0.88, counterDepth - 0.03, counterCenterZ);
  addOakBaseUnitZ(g, mats, 1.54, 0.9, counterDepth - 0.03, counterCenterZ);

  // 4. Matching Medium-Oak Shaker Upper Wall Cupboards on BOTH Left & Right of the Hob Splashback!
  const wallCabY = 1.82;
  const wallCabD = 0.34;
  const wallCabZ = wallBackZ + wallCabD / 2;
  // Left wall cupboards (Red Circle #1 — spanning from NW corner right up to the raised hob tiles!)
  for (const [cx, cw, handleSide] of [
    [-1.7, 0.58, 1],
    [-1.1, 0.58, -1],
  ] as const) {
    g.add(makeBox(cw, 0.72, wallCabD, mats.oak, cx, wallCabY, wallCabZ));
    g.add(makeBox(cw - 0.14, 0.56, 0.015, mats.oakPanel, cx, wallCabY, wallCabZ + wallCabD / 2 + 0.002));
    g.add(makeBox(0.018, 0.24, 0.03, mats.steel, cx + handleSide * 0.2, wallCabY - 0.12, wallCabZ + wallCabD / 2 + 0.018));
    g.add(makeBox(cw + 0.02, 0.03, wallCabD + 0.03, mats.oak, cx, wallCabY - 0.37, wallCabZ + 0.015));
  }
  // Right wall cupboards (Blue Circle — flanking right side of hob into NE corner!)
  for (const [cx, cw, handleSide] of [
    [0.95, 0.6, -1],
    [1.58, 0.62, -1],
  ] as const) {
    g.add(makeBox(cw, 0.72, wallCabD, mats.oak, cx, wallCabY, wallCabZ));
    g.add(makeBox(cw - 0.14, 0.56, 0.015, mats.oakPanel, cx, wallCabY, wallCabZ + wallCabD / 2 + 0.002));
    g.add(makeBox(0.018, 0.24, 0.03, mats.steel, cx + handleSide * 0.21, wallCabY - 0.12, wallCabZ + wallCabD / 2 + 0.018));
    g.add(makeBox(cw + 0.02, 0.03, wallCabD + 0.03, mats.oak, cx, wallCabY - 0.37, wallCabZ + 0.015));
  }

  // 5. Crisp White & Pale-Sage Ceramic Tile Backsplash + Raised Square Hob Splashback (Photo 1!)
  const tileMatMain = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(5, 1.15) : null),
    roughness: 0.25,
  });
  const tileMatHood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(1.0, 0.6) : null),
    roughness: 0.25,
  });
  // Main horizontal tile run above worktop
  g.add(makeBox(totalW, 0.54, 0.025, tileMatMain, 0, 1.175, wallBackZ + 0.012));
  // Signature raised square tile panel directly behind the cooker!
  g.add(makeBox(0.84, 0.32, 0.026, tileMatHood, ovenX, 1.6, wallBackZ + 0.012));

  // Authentic UK double wall plug sockets & red cooker isolator switch on the backsplash!
  for (const sx of [-1.05, 1.05]) {
    g.add(makeBox(0.16, 0.09, 0.02, mats.socketWhite, sx, 1.05, wallBackZ + 0.028));
  }
  g.add(makeBox(0.18, 0.09, 0.02, mats.socketWhite, 0.42, 1.16, wallBackZ + 0.028));
  g.add(makeBox(0.035, 0.045, 0.025, mats.switchRed, 0.44, 1.16, wallBackZ + 0.031));

  // 6. Brushed-Silver Stainless-Steel Chimney Cooker Extractor Hood directly above the Hob!
  const hoodW = 0.84;
  const hoodD = 0.52;
  const hoodBaseY = 1.72; // Crowns the raised square hob tile splashback cleanly!
  const hoodRimH = 0.07;
  const hoodSkirtH = 0.21;
  const chimneyW = 0.31;
  const chimneyD = 0.27;

  // Slim horizontal brushed-silver canopy lip
  g.add(
    makeBox(hoodW, hoodRimH, hoodD, mats.silverHood, ovenX, hoodBaseY + hoodRimH / 2, wallBackZ + hoodD / 2)
  );
  // Sloped pyramid stainless-steel hood skirt (flat vertical back flush against North wall)
  const skirtMesh = new THREE.Mesh(
    createHoodPyramidGeometry(hoodW - 0.01, hoodD - 0.01, chimneyW, chimneyD, hoodSkirtH),
    mats.silverHood
  );
  skirtMesh.position.set(ovenX, hoodBaseY + hoodRimH, wallBackZ);
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  g.add(skirtMesh);

  // Two-piece telescopic vertical brushed-silver chimney flue rising cleanly to top of wall
  const chimneyStartY = hoodBaseY + hoodRimH + hoodSkirtH; // 2.00m
  g.add(makeBox(chimneyW, 0.36, chimneyD, mats.silverHood, ovenX, chimneyStartY + 0.18, wallBackZ + chimneyD / 2));
  g.add(
    makeBox(
      chimneyW - 0.014,
      0.35,
      chimneyD - 0.012,
      mats.silverHood,
      ovenX,
      chimneyStartY + 0.36 + 0.175,
      wallBackZ + (chimneyD - 0.012) / 2
    )
  );
  // Crisp thin telescopic collar seam & upper side vent detail
  g.add(makeBox(chimneyW + 0.008, 0.012, chimneyD + 0.008, mats.silverHoodFilter, ovenX, chimneyStartY + 0.36, wallBackZ + chimneyD / 2));

  // Front canopy control buttons (5 metallic push buttons + tiny green power LED)
  const fasciaZ = wallBackZ + hoodD + 0.004;
  for (let b = 0; b < 5; b++) {
    g.add(
      makeBox(0.022, 0.018, 0.012, mats.chrome, ovenX + 0.14 + b * 0.036, hoodBaseY + 0.034, fasciaZ)
    );
  }
  g.add(makeBox(0.014, 0.01, 0.012, mats.greenLed, ovenX + 0.105, hoodBaseY + 0.034, fasciaZ));

  // Underside recessed aluminium grease filter panels + twin warm LED hob downlights
  for (const fx of [-0.18, 0.18]) {
    g.add(makeBox(0.32, 0.008, 0.34, mats.silverHoodFilter, ovenX + fx, hoodBaseY - 0.002, wallBackZ + 0.28));
  }
  for (const lx of [-0.24, 0.24]) {
    g.add(makeBox(0.08, 0.008, 0.045, mats.hoodLed, ovenX + lx, hoodBaseY - 0.003, wallBackZ + 0.08));
  }

  return g;
}

export type WasherVisualPhase = 'idle' | 'washing' | 'spin' | 'done';

export interface WasherVisualState {
  phase: WasherVisualPhase;
  doorOpen: boolean;
  drumAngle: number;
  hasClothes: boolean;
}

/**
 * Updates the articulated front-loading Kitchen Washing Machine on `kitchen_sink_washer_1`
 * (hinged porthole door pivot, spinning inner drum + tumbled clothes + frothy white soap suds,
 * glowing status LED & subtle spin vibration — strictly 0 PointLights!).
 */
export function updateWashingMachineMesh(
  root: THREE.Object3D,
  state: WasherVisualState,
  elapsed: number,
  instantSnap = false
): void {
  const target = root.userData.washerDoorPivot
    ? root
    : root.getObjectByName('FittedKitchen_SinkWasherRun') ?? root;
  const doorPivot = target.userData.washerDoorPivot as THREE.Group | undefined;
  const drumSpin = target.userData.washerDrumSpin as THREE.Group | undefined;
  const clothesGroup = target.userData.washerClothesGroup as THREE.Group | undefined;
  const sudsRing = target.userData.washerSudsRing as THREE.Mesh | undefined;
  const statusLedMat = target.userData.washerStatusLedMat as THREE.MeshStandardMaterial | undefined;
  const chassisGroup = target.userData.washerChassisGroup as THREE.Group | undefined;

  if (doorPivot) {
    const targetOpen = state.doorOpen ? -1.16 : 0;
    if (instantSnap) {
      doorPivot.rotation.y = targetOpen;
    } else {
      doorPivot.rotation.y += (targetOpen - doorPivot.rotation.y) * 0.25;
      if (Math.abs(targetOpen - doorPivot.rotation.y) < 0.01) {
        doorPivot.rotation.y = targetOpen;
      }
    }
  }
  if (drumSpin) {
    drumSpin.rotation.x = state.drumAngle;
  }
  if (clothesGroup) {
    clothesGroup.visible = state.hasClothes || state.phase !== 'idle';
  }
  if (sudsRing) {
    const showSuds = state.phase === 'washing' || state.phase === 'spin';
    sudsRing.visible = showSuds;
    if (showSuds) {
      const pulse = 0.94 + Math.sin(elapsed * 7.5) * 0.06;
      sudsRing.scale.set(1, pulse, pulse);
    }
  }
  if (statusLedMat) {
    if (state.phase === 'washing') {
      statusLedMat.color.setHex(0x38bdf8);
      statusLedMat.emissive.setHex(0x0ea5e9);
      statusLedMat.emissiveIntensity = 0.95;
    } else if (state.phase === 'spin') {
      statusLedMat.color.setHex(0xfbbf24);
      statusLedMat.emissive.setHex(0xf59e0b);
      statusLedMat.emissiveIntensity = 0.75 + Math.abs(Math.sin(elapsed * 9)) * 0.5;
    } else if (state.phase === 'done') {
      statusLedMat.color.setHex(0x4ade80);
      statusLedMat.emissive.setHex(0x22c55e);
      statusLedMat.emissiveIntensity = 1.0;
    } else {
      statusLedMat.color.setHex(0x475569);
      statusLedMat.emissive.setHex(0x000000);
      statusLedMat.emissiveIntensity = 0;
    }
  }
  if (chassisGroup) {
    // Gentle tactile spin vibration (zero Z-fighting, purely subtle!)
    const vib = state.phase === 'spin' ? 0.005 : state.phase === 'washing' ? 0.0018 : 0;
    chassisGroup.position.z = vib > 0 ? Math.sin(elapsed * 42) * vib : 0;
  }
}

/**
 * Corner + West Wall Fitted Kitchen Run (`X: 0..1, Z: 0..9`, `2 x 10` tiles = `1.0m W x 5.0m D`):
 * - Seamless NW corner dark speckled granite worktop connecting directly to the back-wall cooker run
 * - Stainless steel 1.5-bowl sink + ribbed drainer + tall chrome mixer tap centered right under the West window!
 * - White front-loading Samsung-style washing machine tucked under the worktop heading toward the bottom-left back door
 * - Warm medium-oak Shaker cupboard under sink + narrow oak end-cubby next to washer
 * - Continuous white & pale-sage ceramic tile backsplash wrapping around the corner & window!
 */
export function buildKitchenSinkWasherRunMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'FittedKitchen_SinkWasherRun';
  const mats = createMaterials();

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const totalD = hTiles * TILE_SIZE; // 5.0m (Z world: 0.0 -> 5.0m; center z = 2.5m)
  const wallLeftX = -totalW / 2 + 0.08; // flush against West wall inner surface
  const counterDepth = 0.76;
  const counterCenterX = wallLeftX + counterDepth / 2;
  const frontX = wallLeftX + counterDepth;

  // 1. Continuous Dark Speckled Granite Worktop along West wall + NW corner bridge to Cooker run!
  g.add(makeBox(counterDepth + 0.03, 0.046, totalD - 0.14, mats.worktop, counterCenterX + 0.015, 0.883, 0.0));
  // NW Corner extension piece meeting `kitchen_cooker_run` flush at X = +0.50m (world x = 1.0m)
  g.add(makeBox(0.24, 0.046, 0.80, mats.worktop, 0.4, 0.883, -totalD / 2 + 0.48));

  // 2. NW Corner Oak Base Cabinets (Z local: -2.42 -> -0.34)
  g.add(makeBox(counterDepth - 0.02, 0.86, 2.08, mats.oak, counterCenterX, 0.43, -1.38));
  g.add(makeBox(0.24, 0.86, 0.74, mats.oak, 0.4, 0.43, -totalD / 2 + 0.45));
  // Shaker door + drawer detailing on the accessible NW base run (zLocal: -1.52 -> -0.40)
  g.add(makeBox(0.024, 0.15, 1.04, mats.oak, frontX, 0.77, -0.96));
  g.add(makeBox(0.032, 0.018, 0.36, mats.steel, frontX + 0.02, 0.77, -0.96));
  g.add(makeBox(0.024, 0.54, 1.04, mats.oak, frontX, 0.4, -0.96));
  g.add(makeBox(0.012, 0.42, 0.88, mats.oakPanel, frontX + 0.008, 0.4, -0.96));
  g.add(makeBox(0.032, 0.22, 0.018, mats.steel, frontX + 0.02, 0.5, -0.58));

  // 3. Under-Window Oak Shaker Base Cupboard & Stainless 1.5-Bowl Sink + Drainer + Mixer Tap!
  // New West Kitchen Window spans world Z: 2.0m .. 4.0m (Z tiles 4..8) -> local Z: -0.5m .. +1.5m (center +0.50m)!
  const sinkZ = 0.42;
  // Base oak cupboard beneath sink (facing +X into Kitchen)
  g.add(makeBox(counterDepth - 0.04, 0.76, 1.48, mats.oak, counterCenterX - 0.01, 0.48, sinkZ));
  g.add(makeBox(counterDepth - 0.1, 0.1, 1.44, mats.plinth, counterCenterX - 0.04, 0.05, sinkZ));
  // Drawer + Shaker cupboard front panels facing +X
  g.add(makeBox(0.024, 0.15, 1.42, mats.oak, frontX, 0.77, sinkZ));
  g.add(makeBox(0.032, 0.018, 0.46, mats.steel, frontX + 0.02, 0.77, sinkZ));
  g.add(makeBox(0.024, 0.54, 0.68, mats.oak, frontX, 0.4, sinkZ - 0.36));
  g.add(makeBox(0.012, 0.42, 0.54, mats.oakPanel, frontX + 0.008, 0.4, sinkZ - 0.36));
  g.add(makeBox(0.024, 0.54, 0.68, mats.oak, frontX, 0.4, sinkZ + 0.36));
  g.add(makeBox(0.012, 0.42, 0.54, mats.oakPanel, frontX + 0.008, 0.4, sinkZ + 0.36));
  g.add(makeBox(0.032, 0.22, 0.018, mats.steel, frontX + 0.02, 0.5, sinkZ - 0.08));
  g.add(makeBox(0.032, 0.22, 0.018, mats.steel, frontX + 0.02, 0.5, sinkZ + 0.08));

  // Stainless steel 1.5-bowl sink + ribbed drainer inset right under the window (Photo 2!)
  g.add(makeBox(0.54, 0.02, 1.18, mats.steel, counterCenterX + 0.02, 0.912, sinkZ));
  // Main bowl (North side) + half bowl (center) recessed dark metallic basins
  const basinMat = new THREE.MeshStandardMaterial({ color: 0x7b8694, metalness: 0.7, roughness: 0.28 });
  g.add(makeBox(0.42, 0.026, 0.42, basinMat, counterCenterX + 0.04, 0.914, sinkZ - 0.32));
  g.add(makeBox(0.32, 0.026, 0.18, basinMat, counterCenterX + 0.04, 0.914, sinkZ + 0.02));
  // Drainer ribs (South side, toward washing machine — exact layout of Photo 2!)
  for (let r = 0; r < 6; r++) {
    g.add(makeBox(0.018, 0.008, 0.36, mats.chrome, counterCenterX - 0.12 + r * 0.055, 0.924, sinkZ + 0.36));
  }
  // Tall curved chrome swan-neck mixer tap centered behind the bowls!
  const tapStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.28, 12), mats.chrome);
  tapStem.position.set(counterCenterX - 0.2, 1.05, sinkZ - 0.12);
  const tapSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.2, 10), mats.chrome);
  tapSpout.rotation.z = Math.PI / 2 - 0.22;
  tapSpout.position.set(counterCenterX - 0.11, 1.18, sinkZ - 0.12);
  g.add(tapStem, tapSpout);

  // 4. White Front-Loading Washing Machine tucked under worktop beside Sink (Photo 2!)
  // Upgraded in V2.62 with hinged semi-transparent porthole door, spinning stainless drum + tumbled clothes + frothy suds + Status LED (0 PointLights!)
  const washerZ = 1.56;
  const washerW = 0.7; // Z-span (+1.21 .. +1.91)
  const washerD = 0.68; // X-depth
  const washerChassis = new THREE.Group();
  washerChassis.name = 'Washer_ChassisGroup';
  // White appliance cabinet
  washerChassis.add(makeBox(washerD, 0.84, washerW, mats.whiteAppliance, counterCenterX, 0.42, washerZ));
  // Top detergent drawer seam + silver central program dial + sleek LED readout strip + Status LED
  washerChassis.add(makeBox(0.02, 0.14, 0.2, mats.socketWhite, frontX - 0.03, 0.74, washerZ + 0.2));
  const progDial = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.035, 16), mats.chrome);
  progDial.rotation.z = Math.PI / 2;
  progDial.position.set(frontX - 0.01, 0.74, washerZ);
  washerChassis.add(progDial);
  washerChassis.add(makeBox(0.02, 0.055, 0.18, mats.blackGlass, frontX - 0.03, 0.74, washerZ - 0.2));
  const statusLedMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.065), statusLedMat);
  statusLed.name = 'Washer_StatusLed';
  statusLed.position.set(frontX - 0.024, 0.74, washerZ - 0.2);
  washerChassis.add(statusLed);

  // Recessed dark stainless inner drum cavity behind the porthole
  const drumRecess = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.185, 0.032, 22),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.68, roughness: 0.34 })
  );
  drumRecess.rotation.z = Math.PI / 2;
  drumRecess.position.set(frontX - 0.028, 0.37, washerZ);
  washerChassis.add(drumRecess);

  // Spinning inner drum assembly (`Washer_DrumSpin`) holding paddles, colorful tumbling clothes & white soap suds!
  const drumSpin = new THREE.Group();
  drumSpin.name = 'Washer_DrumSpin';
  drumSpin.position.set(frontX - 0.018, 0.37, washerZ);
  const paddleMat = mats.chrome;
  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2;
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.09), paddleMat);
    paddle.position.set(0, Math.sin(a) * 0.125, Math.cos(a) * 0.125);
    paddle.rotation.x = -a;
    drumSpin.add(paddle);
  }
  const clothesGroup = new THREE.Group();
  clothesGroup.name = 'Washer_ClothesGroup';
  clothesGroup.visible = false;
  const tumbleSpecs: Array<{ color: number; y: number; z: number; r: number }> = [
    { color: 0xdc2626, y: 0.055, z: 0.04, r: 0.058 },
    { color: 0x1e3a5f, y: -0.05, z: -0.045, r: 0.062 },
    { color: 0xf8fafc, y: 0.035, z: -0.06, r: 0.052 },
    { color: 0x7da382, y: -0.055, z: 0.055, r: 0.054 },
  ];
  for (const ts of tumbleSpecs) {
    const lump = new THREE.Mesh(
      new THREE.SphereGeometry(ts.r, 10, 8),
      new THREE.MeshStandardMaterial({ color: ts.color, roughness: 0.9 })
    );
    lump.scale.set(0.45, 1.0, 1.05);
    lump.position.set(0.002, ts.y, ts.z);
    clothesGroup.add(lump);
  }
  drumSpin.add(clothesGroup);

  const sudsRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.032, 8, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      transparent: true,
      opacity: 0.78,
    })
  );
  sudsRing.name = 'Washer_SudsRing';
  sudsRing.rotation.y = Math.PI / 2;
  sudsRing.position.set(0.01, -0.02, 0);
  sudsRing.visible = false;
  drumSpin.add(sudsRing);
  washerChassis.add(drumSpin);

  // Hinged circular porthole door pivot (hinged cleanly on South-left rim so it swings open into the Kitchen!)
  const doorPivot = new THREE.Group();
  doorPivot.name = 'Washer_DoorPivot';
  doorPivot.position.set(frontX - 0.008, 0.37, washerZ + 0.235);
  const doorRing = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.038, 12, 24), mats.blackGlass);
  doorRing.rotation.y = Math.PI / 2;
  doorRing.position.set(0.01, 0, -0.235);
  doorRing.castShadow = true;
  const drumGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.178, 0.178, 0.014, 22),
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.3,
      roughness: 0.08,
      transparent: true,
      opacity: 0.36,
    })
  );
  drumGlass.rotation.z = Math.PI / 2;
  drumGlass.position.set(0.014, 0, -0.235);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.09, 0.028), mats.chrome);
  doorHandle.position.set(0.028, 0.02, -0.44);
  doorPivot.add(doorRing, drumGlass, doorHandle);
  washerChassis.add(doorPivot);
  g.add(washerChassis);

  g.userData.washerDoorPivot = doorPivot;
  g.userData.washerDrumSpin = drumSpin;
  g.userData.washerClothesGroup = clothesGroup;
  g.userData.washerSudsRing = sudsRing;
  g.userData.washerStatusLedMat = statusLedMat;
  g.userData.washerChassisGroup = washerChassis;

  // 5. Oak End-Slot Cubby & Counter Finish between Washing Machine and South Kitchen Wall
  const endCupZ = 2.18;
  g.add(makeBox(counterDepth - 0.04, 0.85, 0.5, mats.oak, counterCenterX - 0.01, 0.425, endCupZ));
  g.add(makeBox(0.06, 0.78, 0.2, mats.plinth, frontX - 0.04, 0.42, 2.04));
  g.add(makeBox(0.024, 0.68, 0.26, mats.oak, frontX, 0.44, 2.28));
  g.add(makeBox(0.012, 0.52, 0.18, mats.oakPanel, frontX + 0.008, 0.44, 2.28));

  // 6. White & Pale-Sage Ceramic Tile Backsplash wrapping the NW Corner & framing the West Window (Z: 4..8)!
  const tileMatWestNorth = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(2.6, 1.15) : null),
    roughness: 0.25,
  });
  const tileMatWestSouth = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(1.3, 1.15) : null),
    roughness: 0.25,
  });
  const tileMatSill = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(2.6, 0.3) : null),
    roughness: 0.25,
  });
  const tileMatCornerNorth = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(1.3, 1.15) : null),
    roughness: 0.25,
  });

  // North corner wall tiles (connects seamlessly to kitchen_cooker_run backsplash!)
  g.add(makeBox(totalW, 0.54, 0.025, tileMatCornerNorth, 0, 1.175, -totalD / 2 + 0.092));
  // NW corner upper oak wall cupboard completing Red Circle #1 all the way into the NW corner!
  const nwCabY = 1.82;
  const nwCabD = 0.34;
  const nwCabZ = -totalD / 2 + 0.08 + nwCabD / 2;
  g.add(makeBox(0.84, 0.72, nwCabD, mats.oak, 0.06, nwCabY, nwCabZ));
  g.add(makeBox(0.68, 0.56, 0.015, mats.oakPanel, 0.06, nwCabY, nwCabZ + nwCabD / 2 + 0.002));
  g.add(makeBox(0.018, 0.24, 0.03, mats.steel, 0.34, nwCabY - 0.12, nwCabZ + nwCabD / 2 + 0.018));
  g.add(makeBox(0.86, 0.03, nwCabD + 0.03, mats.oak, 0.06, nwCabY - 0.37, nwCabZ + 0.015));

  // West wall tiles North of window (zLocal: -2.42 -> -0.50)
  g.add(makeBox(0.025, 0.54, 1.92, tileMatWestNorth, wallLeftX + 0.012, 1.175, -1.46));
  // Low tile strip cleanly below window sill (zLocal: -0.50 -> +1.50, y: 0.90 -> 1.03)
  g.add(makeBox(0.025, 0.14, 2.02, tileMatSill, wallLeftX + 0.012, 0.97, 0.5));
  // West wall tiles South of window above washing machine (zLocal: +1.50 -> +2.44)
  g.add(makeBox(0.025, 0.54, 0.94, tileMatWestSouth, wallLeftX + 0.012, 1.175, 1.97));

  return g;
}

/**
 * East Kitchen Return Run (`X: 8..9, Z: 2..4`, `2 x 3` tiles = `1.0m W x 1.5m D`):
 * - Extends the dark speckled granite worktop & oak Shaker base cupboards seamlessly
 *   around the North-East kitchen corner along the dividing wall up to the archway (Yellow Line!)
 * - Adds matching medium-oak Shaker upper wall cupboards along the dividing wall (Red Circle #2!)
 * - Continues the white & pale-sage ceramic backsplash tiles right up to the archway frame!
 */
export function buildKitchenRightReturnMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'FittedKitchen_RightReturn';
  const mats = createMaterials();

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const totalD = hTiles * TILE_SIZE; // 1.5m (world Z: 1.0 -> 2.5m; center z = 1.75m)
  const wallRightX = totalW / 2 - 0.08; // flush against Kitchen dividing wall (X = 10)
  const counterDepth = 0.76;
  const counterCenterX = wallRightX - counterDepth / 2;
  const frontX = wallRightX - counterDepth;

  // 1. Continuous Dark Speckled Granite Worktop bridging seamlessly from North wall counter (zLocal: -0.92 -> +0.72)
  g.add(makeBox(counterDepth + 0.03, 0.046, totalD + 0.18, mats.worktop, counterCenterX - 0.015, 0.883, -0.09));

  // 2. Two Warm Honey-Oak Shaker Base Cupboards + Top Drawers facing West (-X) into Kitchen
  for (const cz of [-0.36, 0.36]) {
    g.add(makeBox(counterDepth - 0.04, 0.76, 0.7, mats.oak, counterCenterX + 0.01, 0.48, cz));
    g.add(makeBox(counterDepth - 0.1, 0.1, 0.68, mats.plinth, counterCenterX + 0.04, 0.05, cz));
    // Top drawer + steel bar handle
    g.add(makeBox(0.024, 0.15, 0.66, mats.oak, frontX, 0.77, cz));
    g.add(makeBox(0.032, 0.018, 0.3, mats.steel, frontX - 0.02, 0.77, cz));
    // Lower Shaker door + recessed inner panel + vertical bar handle
    g.add(makeBox(0.024, 0.54, 0.66, mats.oak, frontX, 0.4, cz));
    g.add(makeBox(0.012, 0.42, 0.52, mats.oakPanel, frontX - 0.008, 0.4, cz));
    g.add(makeBox(0.032, 0.22, 0.018, mats.steel, frontX - 0.02, 0.5, cz + 0.22));
  }
  // Clean oak end-cheek finishing the counter flush beside the archway frame
  g.add(makeBox(counterDepth - 0.02, 0.86, 0.03, mats.oak, counterCenterX, 0.43, totalD / 2 - 0.02));

  // 3. Matching Honey-Oak Shaker Upper Wall Cupboards on Dividing Wall (Red Circle #2!)
  const wallCabY = 1.82;
  const wallCabD = 0.34;
  const wallCabX = wallRightX - wallCabD / 2;
  for (const cz of [-0.34, 0.32]) {
    g.add(makeBox(wallCabD, 0.72, 0.62, mats.oak, wallCabX, wallCabY, cz));
    g.add(makeBox(0.015, 0.56, 0.48, mats.oakPanel, wallCabX - wallCabD / 2 - 0.002, wallCabY, cz));
    g.add(makeBox(0.03, 0.24, 0.018, mats.steel, wallCabX - wallCabD / 2 - 0.018, wallCabY - 0.12, cz + 0.2));
    g.add(makeBox(wallCabD + 0.03, 0.03, 0.64, mats.oak, wallCabX - 0.015, wallCabY - 0.37, cz));
  }

  // 4. White & Pale-Sage Ceramic Backsplash Tiles continuing cleanly along dividing wall up to archway!
  const tileMatReturn = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(typeof document !== 'undefined' ? createKitchenTileTexture(2.1, 1.15) : null),
    roughness: 0.25,
  });
  g.add(makeBox(0.025, 0.54, totalD + 0.14, tileMatReturn, wallRightX - 0.012, 1.175, -0.07));

  // 5. Brew Station on the Granite Worktop (y = 0.906m): Electric Kettle + Maggie's Duck-Egg Teapot!
  const kettle = buildKettleMesh();
  kettle.position.set(wallRightX - 0.2, 0.906, -0.44);
  kettle.rotation.y = -Math.PI / 2;
  g.add(kettle);

  const teapot = buildTeapotMesh();
  teapot.position.set(wallRightX - 0.22, 0.906, -0.1);
  teapot.rotation.y = Math.PI * 0.72;
  g.add(teapot);

  return g;
}
