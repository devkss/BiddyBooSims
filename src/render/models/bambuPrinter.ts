import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

/**
 * Exact vertical height (meters) of one individual stackable Bambu Lab 1kg filament spool.
 * Six stacked spools = 0.408m, matching the reference photo's exact proportion beside the P2S!
 */
export const BAMBU_SPOOL_HEIGHT = 0.068;

/**
 * Iconic 6-colour Bambu Lab filament spool stack (Bottom -> Top matching reference photo!):
 * White -> Orange -> Green -> Yellow -> Blue -> Red
 */
export const BAMBU_SPOOL_STACK_COLORS: ReadonlyArray<{
  key: string;
  label: string;
  hex: number;
}> = [
  { key: 'white', label: 'White', hex: 0xf4f5f7 },
  { key: 'orange', label: 'Orange', hex: 0xf97316 },
  { key: 'green', label: 'Green', hex: 0x22a847 },
  { key: 'yellow', label: 'Yellow', hex: 0xf2cb1d },
  { key: 'blue', label: 'Blue', hex: 0x1d63c6 },
  { key: 'red', label: 'Red', hex: 0xdc2626 },
];

const filamentTexCache = new Map<number, THREE.CanvasTexture>();
let cachedTouchscreenTex: THREE.CanvasTexture | null = null;
let cachedBrandingTex: THREE.CanvasTexture | null = null;
let cachedAmsBadgeTex: THREE.CanvasTexture | null = null;
let cachedSpoolTopTex: THREE.CanvasTexture | null = null;

function stdMat(color: number, roughness = 0.55, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material | THREE.Material[],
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
  mat: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number,
  segs = 24
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Generates a realistic coiled 1.75mm PLA/PETG filament strand wrap texture for any colour.
 */
function getFilamentWrapTexture(colorHex: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = filamentTexCache.get(colorHex);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const hex = `#${colorHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 128);

  const isVeryDark = colorHex === 0x1b1e23;
  const isVeryLight = colorHex === 0xf4f5f7;

  // Fine parallel wound filament strand ridges
  const strands = 26;
  const step = 128 / strands;
  for (let i = 0; i < strands; i++) {
    const y = i * step;
    ctx.fillStyle = isVeryDark
      ? 'rgba(255, 255, 255, 0.14)'
      : isVeryLight
        ? 'rgba(255, 255, 255, 0.35)'
        : 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(0, y, 256, step * 0.38);

    ctx.fillStyle = isVeryDark
      ? 'rgba(0, 0, 0, 0.45)'
      : isVeryLight
        ? 'rgba(130, 142, 158, 0.24)'
        : 'rgba(0, 0, 0, 0.20)';
    ctx.fillRect(0, y + step * 0.66, 256, step * 0.34);
  }

  // Subtle vertical sheen band
  const sheen = ctx.createLinearGradient(0, 0, 256, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.06)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.7, 'rgba(0,0,0,0.05)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  filamentTexCache.set(colorHex, markSharedTexture(tex));
  return tex;
}

function getTouchscreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedTouchscreenTex) return cachedTouchscreenTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#12161c';
  ctx.fillRect(0, 0, 256, 160);

  // Subtle top status strip
  ctx.fillStyle = '#1e2530';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(10, 8, 10, 10);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px "Segoe UI", sans-serif';
  ctx.fillText('Bambu P2S • AMS 2', 26, 17);

  // Live green progress ring on left
  ctx.strokeStyle = '#273240';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(62, 96, 36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(62, 96, 36, -Math.PI / 2, Math.PI * 0.95);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 19px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('74%', 62, 103);

  // Temperature readouts & 4 AMS colour dots on right
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px "Segoe UI", sans-serif';
  ctx.fillText('NOZZLE', 120, 58);
  ctx.fillStyle = '#f97316';
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillText('220°C', 180, 58);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px "Segoe UI", sans-serif';
  ctx.fillText('BED', 120, 84);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillText('60°C', 180, 84);

  // 4 AMS 2 active bay swatches (White, Black, Red, Yellow)
  const bayCols = ['#f4f5f7', '#18181b', '#dc2626', '#f2cb1d'];
  for (let i = 0; i < bayCols.length; i++) {
    ctx.fillStyle = bayCols[i];
    ctx.fillRect(120 + i * 28, 108, 22, 24);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(120 + i * 28, 108, 22, 24);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedTouchscreenTex = markSharedTexture(tex);
  return tex;
}

function getBrandingTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBrandingTex) return cachedBrandingTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2f353b';
  ctx.fillRect(0, 0, 256, 64);

  // Geometric Bambu Lab two-pillar icon
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(14, 14, 10, 36);
  ctx.fillRect(28, 14, 10, 36);
  ctx.fillStyle = '#2f353b';
  ctx.beginPath();
  ctx.moveTo(14, 30);
  ctx.lineTo(38, 22);
  ctx.lineTo(38, 28);
  ctx.lineTo(14, 36);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 24px "Segoe UI", sans-serif';
  ctx.fillText('Bambu Lab', 48, 34);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 18px "Segoe UI", sans-serif';
  ctx.fillText('P2S', 48, 54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBrandingTex = markSharedTexture(tex);
  return tex;
}

function getAmsBadgeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedAmsBadgeTex) return cachedAmsBadgeTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b3036';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(18, 24, 24, 16);
  ctx.fillStyle = '#2b3036';
  ctx.fillRect(22, 28, 16, 8);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.fillText('AMS 2', 52, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedAmsBadgeTex = markSharedTexture(tex);
  return tex;
}

function getSpoolTopFlangeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSpoolTopTex) return cachedSpoolTopTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle Bambu Lab reusable spool recessed spokes & outer rim rings
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 48, 0, Math.PI * 2);
  ctx.stroke();

  // Signature Bambu Lab filament-level window slots & dark locking label arc
  ctx.fillStyle = '#334155';
  ctx.fillRect(172, 118, 36, 20);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(178, 123, 24, 10);

  // Dark hollow center arbor bore
  ctx.fillStyle = '#252a30';
  ctx.beginPath();
  ctx.arc(128, 128, 38, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSpoolTopTex = markSharedTexture(tex);
  return tex;
}

/**
 * Recreates Kandy's Bambu Lab P2S 3D Printer topped with the smoked-glass AMS 2 unit
 * loaded with 4 vivid Bambu filament reels (White, Black, Red, Yellow), matching
 * the Front, Side, and Back views in the reference sheet!
 *
 * Fits cleanly inside a 1 x 1 tile footprint (0.5m x 0.5m), front facing +Z,
 * with strict corner wall & skirting-board clearance on ALL 4 sides (|x| <= 0.165m,
 * z in [-0.155, +0.232]) so it sits flush in the SE corner with zero clipping!
 */
export function buildBambuP2SPrinterMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'BambuP2SPrinter_3D';

  // Shift cabinet slightly forward (+Z) so rear PTFE tubes/chassis sit strictly clear of
  // both the -0.18m wall plaster AND -0.1675m white skirting board, while staying <= +0.25m!
  const printer = new THREE.Group();
  printer.position.z = 0.028;
  root.add(printer);

  const chassisMat = stdMat(0x2f353b, 0.52, 0.24);
  const darkMetalMat = stdMat(0x1b1f24, 0.62, 0.25);
  const trimMat = stdMat(0x3f4750, 0.45, 0.28);
  const silverMat = stdMat(0xcfd6de, 0.26, 0.68);
  const rubberMat = stdMat(0x16181c, 0.88, 0.04);
  const peiBedMat = stdMat(0x464b52, 0.68, 0.18);
  const ptfeMat = stdMat(0xdce2e8, 0.38, 0.08);

  const smokedGlassMat = new THREE.MeshStandardMaterial({
    color: 0x262d35,
    transparent: true,
    opacity: 0.42,
    roughness: 0.1,
    metalness: 0.22,
    depthWrite: false,
  });
  const topGlassMat = new THREE.MeshStandardMaterial({
    color: 0x5c7275,
    transparent: true,
    opacity: 0.52,
    roughness: 0.1,
    metalness: 0.18,
  });
  const amsBaseSmokedMat = new THREE.MeshStandardMaterial({
    color: 0x272c32,
    transparent: true,
    opacity: 0.86,
    roughness: 0.22,
    metalness: 0.15,
  });
  const amsLidAcrylicMat = new THREE.MeshStandardMaterial({
    color: 0xbac4ce,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.12,
    depthWrite: false,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xeaf6ff,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const bodyW = 0.324; // Strictly <= 0.335m (including side accent) so |x| <= 0.165m clears side skirting (-0.1675m)!
  const bodyD = 0.33;
  const footH = 0.014;
  const bodyH = 0.426; // Top of chassis at y = 0.440m
  const bodyTopY = footH + bodyH;

  // ---------- 1. Rubber Feet & Open-Front P2S Chassis Shell ----------
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      printer.add(
        makeCyl(0.018, 0.02, footH, rubberMat, sx * (bodyW / 2 - 0.032), footH / 2, sz * (bodyD / 2 - 0.032), 12)
      );
    }
  }

  // Bottom floor plate, rear wall, left & right walls, and top header fascia (leaving hollow print chamber!)
  const wallT = 0.026;
  printer.add(makeBox(bodyW, 0.034, bodyD, chassisMat, 0, footH + 0.017, 0));
  printer.add(makeBox(bodyW, bodyH, 0.032, chassisMat, 0, footH + bodyH / 2, -bodyD / 2 + 0.016));
  for (const sx of [-1, 1]) {
    printer.add(makeBox(wallT, bodyH, bodyD, chassisMat, sx * (bodyW / 2 - wallT / 2), footH + bodyH / 2, 0));
    // Side view smoked-dark recessed side panel accent matching Side View!
    printer.add(
      makeBox(0.004, bodyH - 0.095, bodyD - 0.085, darkMetalMat, sx * (bodyW / 2 + 0.001), footH + bodyH / 2 - 0.015, 0.005)
    );
  }
  // Upper front header beam (houses angled touchscreen + "Bambu Lab P2S" logo)
  printer.add(makeBox(bodyW, 0.072, 0.032, chassisMat, 0, bodyTopY - 0.036, bodyD / 2 - 0.016));
  // Subtle glowing interior chamber LED bar right under the front header
  printer.add(makeBox(bodyW - 0.07, 0.008, 0.012, ledStripMat, 0, bodyTopY - 0.074, bodyD / 2 - 0.04));

  // ---------- 2. Realistic 3D Interior Chamber (PEI Heated Bed, Z-Rods & CoreXY Toolhead!) ----------
  // Inner dark chamber backplate
  printer.add(makeBox(bodyW - 0.056, bodyH - 0.06, 0.01, darkMetalMat, 0, footH + bodyH / 2, -bodyD / 2 + 0.036));
  // Heated PEI magnetic build plate
  printer.add(makeBox(0.22, 0.012, 0.21, peiBedMat, 0, 0.145, -0.008));
  printer.add(makeBox(0.19, 0.018, 0.17, darkMetalMat, 0, 0.13, -0.015));
  // Small bright green test benchy / calibration print sitting on the build plate!
  printer.add(makeBox(0.044, 0.024, 0.028, stdMat(0x22c55e, 0.42), 0.01, 0.163, 0.005));
  printer.add(makeBox(0.024, 0.022, 0.022, stdMat(0x22c55e, 0.42), 0.006, 0.184, 0.005));

  // Twin chrome vertical Z-leadscrew rods + horizontal CoreXY carbon gantry rail
  for (const sx of [-0.115, 0.115]) {
    printer.add(makeCyl(0.0045, 0.0045, bodyH - 0.09, silverMat, sx, footH + bodyH / 2 - 0.01, -0.09, 8));
  }
  printer.add(makeBox(bodyW - 0.06, 0.014, 0.016, trimMat, 0, 0.335, -0.01));

  // Iconic Bambu Lab P2S print toolhead hovering cleanly over the build plate
  const headX = 0.012;
  const headY = 0.305;
  const headZ = 0.005;
  printer.add(makeBox(0.056, 0.068, 0.052, trimMat, headX, headY, headZ));
  printer.add(makeBox(0.036, 0.012, 0.004, ledStripMat, headX, headY + 0.012, headZ + 0.027)); // Glowing front toolhead status bar
  printer.add(makeCyl(0.004, 0.002, 0.016, silverMat, headX, headY - 0.042, headZ, 8)); // Nozzle tip

  // ---------- 3. Smoked Front Glass Door, Silver Handle, Angled Touchscreen & Branding ----------
  const doorW = bodyW - 0.054;
  const doorH = bodyH - 0.108;
  const doorY = footH + 0.034 + doorH / 2;
  const doorZ = bodyD / 2 - 0.006;

  // Slim charcoal door border frame + translucent smoked front glass pane
  printer.add(makeBox(doorW, 0.012, 0.01, darkMetalMat, 0, doorY + doorH / 2 - 0.006, doorZ));
  printer.add(makeBox(doorW, 0.012, 0.01, darkMetalMat, 0, doorY - doorH / 2 + 0.006, doorZ));
  printer.add(makeBox(0.012, doorH, 0.01, darkMetalMat, -doorW / 2 + 0.006, doorY, doorZ));
  printer.add(makeBox(0.012, doorH, 0.01, darkMetalMat, doorW / 2 - 0.006, doorY, doorZ));

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.02, doorH - 0.02, 0.004), smokedGlassMat);
  frontGlass.position.set(0, doorY, doorZ);
  printer.add(frontGlass);

  // Signature horizontal matte-silver door handle on right edge (matching Front View!)
  printer.add(makeBox(0.036, 0.015, 0.014, silverMat, doorW / 2 - 0.024, doorY + 0.012, doorZ + 0.008));

  // Angled top-left touchscreen bezel + live glowing screen (matching Front & Side Views!)
  const screenGroup = new THREE.Group();
  screenGroup.position.set(-0.072, bodyTopY - 0.03, bodyD / 2 + 0.012);
  screenGroup.rotation.x = -0.26;
  screenGroup.add(makeBox(0.098, 0.062, 0.014, darkMetalMat, 0, 0, 0));
  const screenTex = markSharedTexture(getTouchscreenTexture());
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(screenTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.42,
    roughness: 0.16,
  });
  const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.052), screenMat);
  screenFace.position.z = 0.008;
  screenGroup.add(screenFace);
  printer.add(screenGroup);

  // Crisp top-right "Bambu Lab P2S" logo decal
  const brandTex = getBrandingTexture();
  if (brandTex) {
    const brandPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.108, 0.028),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: brandTex,
        roughness: 0.5,
      })
    );
    brandPlane.position.set(0.072, bodyTopY - 0.034, bodyD / 2 + 0.002);
    printer.add(brandPlane);
  }

  // Tempered smoked-green top glass cover plate (sits cleanly beneath AMS 2!)
  const topGlass = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.008, 0.008, bodyD - 0.008), topGlassMat);
  topGlass.position.set(0, bodyTopY + 0.004, 0);
  printer.add(topGlass);

  // ---------- 4. Rear Panel Details (Back View: Poop Chute, Power Inlet & PTFE Tubes!) ----------
  const backZ = -bodyD / 2;
  // Horizontal rear service seam + poop chute opening + power socket
  printer.add(makeBox(bodyW - 0.03, 0.006, 0.006, darkMetalMat, 0, 0.255, backZ - 0.002));
  printer.add(makeBox(0.052, 0.018, 0.01, darkMetalMat, -0.015, 0.255, backZ - 0.004)); // Upper center handle slot
  printer.add(makeBox(0.028, 0.034, 0.008, darkMetalMat, -0.105, 0.048, backZ - 0.003)); // IEC power inlet
  printer.add(makeBox(0.032, 0.024, 0.008, darkMetalMat, 0.112, 0.228, backZ - 0.003)); // Filament purge chute
  // Vertical rear cable channel
  printer.add(makeCyl(0.006, 0.006, 0.22, rubberMat, -0.055, 0.155, backZ - 0.008, 8));

  // ---------- 5. Bambu Lab AMS 2 Unit On Top w/ 4 Reels (White, Black, Red, Yellow!) ----------
  const amsY = bodyTopY + 0.012; // 0.452m
  const amsW = 0.308;
  const amsD = 0.236;
  const amsBaseH = 0.095;
  const amsZ = -0.01; // Centered slightly back on the top glass lid just like Side View!

  // 4 rubber feet under AMS 2
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      printer.add(
        makeCyl(0.012, 0.012, 0.008, rubberMat, sx * (amsW / 2 - 0.025), amsY - 0.002, amsZ + sz * (amsD / 2 - 0.025), 8)
      );
    }
  }

  // Smoked translucent charcoal AMS 2 lower enclosure walls (hollow inside so spools sit deep!)
  const amsWallT = 0.012;
  printer.add(makeBox(amsW, 0.018, amsD, darkMetalMat, 0, amsY + 0.009, amsZ));
  printer.add(makeBox(amsW, amsBaseH, amsWallT, amsBaseSmokedMat, 0, amsY + amsBaseH / 2, amsZ + amsD / 2 - amsWallT / 2));
  printer.add(makeBox(amsW, amsBaseH, amsWallT, amsBaseSmokedMat, 0, amsY + amsBaseH / 2, amsZ - amsD / 2 + amsWallT / 2));
  for (const sx of [-1, 1]) {
    printer.add(
      makeBox(amsWallT, amsBaseH, amsD, amsBaseSmokedMat, sx * (amsW / 2 - amsWallT / 2), amsY + amsBaseH / 2, amsZ)
    );
  }

  // 4 Iconic Front AMS Feeder Buttons & Light-Grey Rollers + "AMS 2" Logo Badge (Front View!)
  const amsReelColors = [
    0xf4f5f7, // Bay 1: White
    0x1b1e23, // Bay 2: Black
    0xdc2626, // Bay 3: Red
    0xf2cb1d, // Bay 4: Yellow
  ];
  const flangeMat = stdMat(0xd6dae0, 0.45, 0.08);
  const baySpacing = 0.068;
  const reelRadius = 0.088;
  const reelWidth = 0.052;
  const reelCenterY = amsY + 0.118; // Top of spools sits at y = 0.658m cleanly inside dome!

  for (let i = 0; i < amsReelColors.length; i++) {
    const rx = (i - 1.5) * baySpacing;
    const colHex = amsReelColors[i];

    // Sleek grey front feeder module + funnel button visible through front smoked tray
    printer.add(makeBox(0.026, 0.052, 0.018, silverMat, rx, amsY + 0.044, amsZ + amsD / 2 - 0.018));
    printer.add(makeBox(0.016, 0.012, 0.01, darkMetalMat, rx, amsY + 0.068, amsZ + amsD / 2 - 0.012));

    // Internal bay divider wall between spools
    if (i < amsReelColors.length - 1) {
      printer.add(makeBox(0.005, 0.09, amsD - 0.032, darkMetalMat, rx + baySpacing / 2, amsY + 0.055, amsZ));
    }

    // Upright Bambu Filament Spool standing inside AMS 2 bay (rotated around Z so axle runs along X!)
    const wrapTex = markSharedTexture(getFilamentWrapTexture(colHex));
    const filMat = new THREE.MeshStandardMaterial({
      color: wrapTex ? 0xffffff : colHex,
      ...texMapProps(wrapTex),
      roughness: colHex === 0x1b1e23 ? 0.42 : 0.48,
      metalness: 0.06,
    });

    // Left & right light-grey Bambu flanges
    for (const side of [-1, 1]) {
      const fl = makeCyl(reelRadius, reelRadius, 0.006, flangeMat, rx + side * (reelWidth / 2 - 0.003), reelCenterY, amsZ, 22);
      fl.rotation.z = Math.PI / 2;
      printer.add(fl);
    }
    // Wound coloured filament cylinder between flanges
    const coil = makeCyl(reelRadius - 0.007, reelRadius - 0.007, reelWidth - 0.012, filMat, rx, reelCenterY, amsZ, 22);
    coil.rotation.z = Math.PI / 2;
    printer.add(coil);
    // Dark arbor center hub
    const hub = makeCyl(0.028, 0.028, reelWidth + 0.002, darkMetalMat, rx, reelCenterY, amsZ, 14);
    hub.rotation.z = Math.PI / 2;
    printer.add(hub);
  }

  // Crisp "AMS 2" front logo strip right above right-hand feeders
  const amsTex = getAmsBadgeTexture();
  if (amsTex) {
    const amsBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.088, 0.022),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: amsTex, roughness: 0.35 })
    );
    amsBadge.position.set(0.072, amsY + 0.076, amsZ + amsD / 2 + 0.001);
    printer.add(amsBadge);
  }

  // Signature curved smoked-acrylic AMS 2 upper dome cover (matches exact Side View curved dome!)
  const domeRadius = amsD / 2 - 0.002; // 0.116m
  const domeGeo = new THREE.CylinderGeometry(
    domeRadius,
    domeRadius,
    amsW,
    24,
    1,
    false,
    0,
    Math.PI
  );
  // Rotate +90° around Z so the half-cylinder arches cleanly upward over +Y along the X axis!
  domeGeo.rotateZ(Math.PI / 2);
  const domeMesh = new THREE.Mesh(domeGeo, amsLidAcrylicMat);
  domeMesh.position.set(0, amsY + amsBaseH, amsZ);
  printer.add(domeMesh);

  // Dark slim perimeter rim & twin front lid latches around the AMS 2 lid seam (hollow center for spools!)
  const seamY = amsY + amsBaseH;
  printer.add(makeBox(amsW + 0.006, 0.01, 0.012, trimMat, 0, seamY, amsZ + amsD / 2 - 0.004));
  printer.add(makeBox(amsW + 0.006, 0.01, 0.012, trimMat, 0, seamY, amsZ - amsD / 2 + 0.004));
  for (const sx of [-1, 1]) {
    printer.add(makeBox(0.012, 0.01, amsD + 0.004, trimMat, sx * (amsW / 2 - 0.004), seamY, amsZ));
  }
  for (const lx of [-0.075, 0.075]) {
    printer.add(makeBox(0.024, 0.016, 0.012, darkMetalMat, lx, seamY, amsZ + amsD / 2 + 0.004));
  }

  // Curved light-grey PTFE filament feed tube connecting rear of AMS 2 down into P2S back buffer!
  const ptfeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.045, amsY + 0.055, amsZ - amsD / 2 - 0.006),
    new THREE.Vector3(-0.068, amsY + 0.02, backZ - 0.014),
    new THREE.Vector3(-0.052, 0.35, backZ - 0.014),
    new THREE.Vector3(-0.02, 0.31, backZ - 0.004),
  ]);
  const ptfeTube = new THREE.Mesh(new THREE.TubeGeometry(ptfeCurve, 18, 0.004, 6, false), ptfeMat);
  printer.add(ptfeTube);

  const busCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.032, amsY + 0.045, amsZ - amsD / 2 - 0.006),
    new THREE.Vector3(0.055, amsY - 0.01, backZ - 0.012),
    new THREE.Vector3(0.02, 0.32, backZ - 0.005),
  ]);
  const busCable = new THREE.Mesh(new THREE.TubeGeometry(busCurve, 14, 0.0038, 6, false), rubberMat);
  printer.add(busCable);

  return root;
}

/**
 * Builds ONE single individual Bambu Lab reusable 1kg filament spool (height = 0.068m,
 * diameter = 0.21m), designed to sit either directly on the floor or cleanly stacked
 * on top of other individual spools so future guests can pick up the top spool!
 */
export function buildBambuSpoolMesh(colorHex = 0xdc2626): THREE.Group {
  const root = new THREE.Group();
  root.name = `BambuSpool_${colorHex.toString(16).padStart(6, '0')}`;

  // Slightly offset +Z (0.025m) to align smoothly with the P2S printer beside it
  // while keeping |x| <= 0.105m & z in [-0.080, +0.130] (strictly clear of walls & skirting!).
  const spool = new THREE.Group();
  spool.position.z = 0.025;
  root.add(spool);

  const outerR = 0.105; // 21cm diameter matching authentic 200mm Bambu Lab reusable spool!
  const filR = 0.095;
  const arborR = 0.034;
  const flangeH = 0.0075;
  const filH = BAMBU_SPOOL_HEIGHT - flangeH * 2; // 0.053m rich coiled filament band!

  const flangeSideMat = stdMat(0xd5d9df, 0.44, 0.06);
  const topTex = markSharedTexture(getSpoolTopFlangeTexture());
  const flangeTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(topTex),
    roughness: 0.42,
    metalness: 0.05,
  });
  const darkCoreMat = stdMat(0x23272e, 0.72, 0.08);

  const wrapTex = markSharedTexture(getFilamentWrapTexture(colorHex));
  const filamentMat = new THREE.MeshStandardMaterial({
    color: wrapTex ? 0xffffff : colorHex,
    ...texMapProps(wrapTex),
    roughness: colorHex === 0x1b1e23 ? 0.38 : 0.46,
    metalness: 0.05,
  });

  // Bottom crisp light-grey Bambu flange
  spool.add(makeCyl(outerR, outerR, flangeH, flangeSideMat, 0, flangeH / 2, 0, 28));

  // Vividly coiled coloured filament cylinder between flanges
  spool.add(
    makeCyl(filR, filR, filH, filamentMat, 0, flangeH + filH / 2, 0, 28)
  );

  // Top light-grey Bambu flange with authentic RFID label & dark hollow arbor bore texture!
  const topFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR, outerR, flangeH, 28),
    [flangeSideMat, flangeTopMat, flangeSideMat]
  );
  topFlange.position.set(0, BAMBU_SPOOL_HEIGHT - flangeH / 2, 0);
  topFlange.castShadow = true;
  topFlange.receiveShadow = true;
  spool.add(topFlange);

  // Slight raised dark inner arbor hub ring for crisp 3D depth on the top face
  spool.add(makeCyl(arborR, arborR, 0.002, darkCoreMat, 0, BAMBU_SPOOL_HEIGHT + 0.0002, 0, 18));

  return root;
}
