import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

function stdMat(
  color: number,
  roughness = 0.45,
  metalness = 0.08
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function emissiveMat(
  color: number,
  emissive: number,
  emissiveIntensity = 1.15,
  roughness = 0.25
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness,
    metalness: 0.1,
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  segs = 14,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Meta Quest 3-inspired standalone VR Headset (`bakers_rack_vr_headset`):
 * - Sleek matte-white rounded visor with signature 3 glossy dark pill camera/depth pods on front (+Z)
 * - Soft matte-charcoal facial interface foam cushion
 * - Articulated side arms + rear fabric strap cup + top comfort strap
 * - Tiny glowing cyan/emerald power LED on right temple
 * Origin y = 0 sits cleanly on shelf surface (`~0.19m W x 0.115m H x 0.20m D`).
 */
export function buildMetaQuestHeadsetMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_MetaQuestHeadset';

  const whiteShell = stdMat(0xf4f6f9, 0.34, 0.04);
  const lightGrey = stdMat(0xd5dbe3, 0.52, 0.04);
  const darkGloss = stdMat(0x11141a, 0.14, 0.35);
  const foamMat = stdMat(0x232730, 0.92, 0.02);
  const strapMat = stdMat(0xe2e7ee, 0.84, 0.02);
  const lensGlass = emissiveMat(0x1d3557, 0x38bdf8, 0.28, 0.08);
  const ledMat = emissiveMat(0x34d399, 0x34d399, 1.4, 0.2);

  const visorY = 0.052;
  const visorZ = 0.042;
  const visorH = 0.086;
  const visorD = 0.064;

  // Rounded front visor shell (center slab + curved cylindrical left/right caps)
  addBox(g, 0.128, visorH, visorD, whiteShell, 0, visorY, visorZ);
  addCyl(g, visorD * 0.5, visorD * 0.5, visorH, whiteShell, -0.064, visorY, visorZ, 16);
  addCyl(g, visorD * 0.5, visorD * 0.5, visorH, whiteShell, 0.064, visorY, visorZ, 16);

  // Subtle recessed front faceplate trim panel
  addBox(g, 0.148, 0.068, 0.008, whiteShell, 0, visorY, visorZ + visorD * 0.5 + 0.001);

  // Signature 3 Meta Quest 3 vertical pill-shaped dark camera/depth sensor modules!
  for (const px of [-0.046, 0, 0.046]) {
    const podZ = visorZ + visorD * 0.5 + 0.0065;
    addBox(g, 0.017, 0.03, 0.007, darkGloss, px, visorY, podZ);
    addCyl(g, 0.0085, 0.0085, 0.007, darkGloss, px, visorY + 0.015, podZ, 12, Math.PI / 2);
    addCyl(g, 0.0085, 0.0085, 0.007, darkGloss, px, visorY - 0.015, podZ, 12, Math.PI / 2);
    // Tiny upper & lower glossy camera lenses inside each pill
    addCyl(g, 0.0046, 0.0046, 0.004, lensGlass, px, visorY + 0.009, podZ + 0.003, 10, Math.PI / 2);
    addCyl(g, 0.0042, 0.0042, 0.004, lensGlass, px, visorY - 0.009, podZ + 0.003, 10, Math.PI / 2);
  }

  // Soft black facial interface foam cushion backing the visor
  addBox(g, 0.156, 0.082, 0.03, foamMat, 0, visorY, visorZ - visorD * 0.5 - 0.012);
  // Subtle nose bridge recess detail on underside of cushion
  addBox(g, 0.028, 0.02, 0.034, darkGloss, 0, 0.015, visorZ - visorD * 0.5 - 0.012);

  // Left & Right rigid articulated speaker side-arms sweeping neatly back
  for (const side of [-1, 1] as const) {
    const sx = side * 0.095;
    addBox(g, 0.012, 0.024, 0.092, whiteShell, sx, visorY + 0.002, visorZ - 0.042);
    addCyl(g, 0.011, 0.011, 0.014, lightGrey, sx, visorY + 0.002, visorZ - 0.002, 12, 0, 0, Math.PI / 2);
    // Elastic fabric strap continuing back into the rear head cradle
    addBox(
      g,
      0.008,
      0.022,
      0.072,
      strapMat,
      side * 0.082,
      visorY + 0.004,
      visorZ - 0.114,
      0,
      side * 0.36,
      0
    );
  }

  // Rear curved comfort strap band + overhead Y-split top strap
  addBox(g, 0.128, 0.028, 0.014, strapMat, 0, visorY + 0.008, visorZ - 0.145);
  addBox(g, 0.024, 0.01, 0.146, strapMat, 0, visorY + 0.048, visorZ - 0.068, 0.12, 0, 0);
  // Front top strap anchor loop
  addBox(g, 0.026, 0.012, 0.024, lightGrey, 0, visorY + 0.044, visorZ + 0.002);

  // Subtle glowing green/teal status LED on right side arm
  addBox(g, 0.004, 0.006, 0.006, ledMat, 0.102, visorY + 0.006, visorZ - 0.014);

  return g;
}

/**
 * Meta Quest Touch Plus-style VR Hand Controller (`left` or `right`):
 * - Ergonomic angled white pistol-grip handle resting cleanly on shelf
 * - Matte-black angled circular top thumb-plate with miniature thumbstick & A/B (or X/Y) buttons
 * - Curved black index trigger + inner grip trigger + soft grey wrist lanyard loop
 * Origin y = 0 sits cleanly on shelf surface (`~0.085m W x 0.095m H x 0.125m D`).
 */
export function buildMetaQuestControllerMesh(hand: 'left' | 'right'): THREE.Group {
  const g = new THREE.Group();
  g.name = hand === 'left' ? 'Prop_VRControllerLeft' : 'Prop_VRControllerRight';
  const dir = hand === 'left' ? -1 : 1;

  const whiteMat = stdMat(0xf4f6f9, 0.34, 0.04);
  const darkPlateMat = stdMat(0x141820, 0.24, 0.16);
  const gripButtonMat = stdMat(0x2d333f, 0.45, 0.12);
  const buttonCapMat = stdMat(0xcbd5e1, 0.35, 0.08);
  const lanyardMat = stdMat(0xb8c1cc, 0.85, 0.02);

  // Slight natural outward splay on shelf, lifted cleanly so grip base & lanyard sit flush >= y = 0
  const root = new THREE.Group();
  root.position.y = 0.008;
  root.rotation.y = dir * 0.24;
  g.add(root);

  // Sculpted white ergonomic handle leaning smoothly forward
  addCyl(root, 0.016, 0.019, 0.092, whiteMat, 0, 0.044, -0.01, 14, 0.38, 0, dir * -0.1);
  // Bottom rounded grip cap resting flat at y ~ 0.008
  const baseCap = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), whiteMat);
  baseCap.position.set(dir * -0.004, 0.018, -0.024);
  baseCap.scale.set(1, 0.72, 1);
  baseCap.castShadow = true;
  root.add(baseCap);

  // Matte-black angled circular Touch Plus thumb-plate at top of handle
  const headGroup = new THREE.Group();
  headGroup.position.set(dir * 0.005, 0.076, 0.014);
  headGroup.rotation.set(0.32, 0, dir * -0.14);
  root.add(headGroup);

  // White under-collar + sleek black circular tracking face disc
  addCyl(headGroup, 0.032, 0.026, 0.016, whiteMat, 0, -0.006, 0, 18);
  addCyl(headGroup, 0.031, 0.032, 0.008, darkPlateMat, 0, 0.005, 0, 18);

  // Miniature concave thumbstick
  addCyl(headGroup, 0.0036, 0.004, 0.01, gripButtonMat, dir * -0.008, 0.013, 0.004, 10);
  addCyl(headGroup, 0.0085, 0.0075, 0.004, gripButtonMat, dir * -0.008, 0.018, 0.004, 12);

  // Pair of crisp X/Y or A/B buttons + tiny menu button
  addCyl(headGroup, 0.0044, 0.0044, 0.004, buttonCapMat, dir * 0.011, 0.01, 0.009, 10);
  addCyl(headGroup, 0.0044, 0.0044, 0.004, buttonCapMat, dir * 0.015, 0.01, -0.004, 10);
  addCyl(headGroup, 0.003, 0.003, 0.003, buttonCapMat, dir * -0.006, 0.01, -0.013, 8);

  // Front black index trigger + inner grip trigger
  addBox(root, 0.016, 0.022, 0.012, gripButtonMat, dir * 0.002, 0.056, 0.024, 0.35, 0, 0);
  addBox(root, 0.009, 0.026, 0.014, gripButtonMat, dir * -0.016, 0.044, -0.002, 0.32, 0, 0);

  // Soft wrist lanyard loop curling neatly behind the grip base
  const lanyard = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0032, 8, 16), lanyardMat);
  lanyard.rotation.x = Math.PI / 2 - 0.18;
  lanyard.position.set(dir * -0.006, 0.009, -0.046);
  root.add(lanyard);

  return g;
}

/**
 * Compact Tempered-Glass RGB Gaming PC Tower (`bakers_rack_pc`):
 * - Matte-black steel chassis (`0.148m W x 0.275m H x 0.236m D`) sized cleanly for bottom Baker's Rack shelf
 * - 3 glowing RGB intake fan rings on the front mesh face (+Z)
 * - Smoked glass right side window (+X) revealing motherboard, GPU glow bar, & CPU cooler ring
 * Origin y = 0 sits cleanly on shelf surface.
 */
export function buildGamingPcTowerMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_GamingPCTower';

  const caseMat = stdMat(0x181c24, 0.44, 0.28);
  const frontMeshMat = stdMat(0x101319, 0.65, 0.2);
  const trimMat = stdMat(0x334155, 0.35, 0.45);
  const feetMat = stdMat(0x0f172a, 0.72, 0.15);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    metalness: 0.25,
    depthWrite: false,
  });

  const cyanRgb = emissiveMat(0x38bdf8, 0x22d3ee, 1.45, 0.2);
  const purpleRgb = emissiveMat(0xc084fc, 0xa855f7, 1.35, 0.2);
  const tealRgb = emissiveMat(0x34d399, 0x10b981, 1.35, 0.2);

  const W = 0.146;
  const H = 0.264;
  const D = 0.232;
  const footH = 0.011;

  // 4 little chassis feet
  for (const fx of [-W * 0.38, W * 0.38]) {
    for (const fz of [-D * 0.38, D * 0.38]) {
      addCyl(g, 0.011, 0.012, footH, feetMat, fx, footH * 0.5, fz, 10);
    }
  }

  // Main matte-black steel case body
  addBox(g, W, H, D, caseMat, 0, footH + H * 0.5, 0);

  // Front perforated bezel frame (+Z)
  addBox(g, W - 0.014, H - 0.018, 0.01, frontMeshMat, 0, footH + H * 0.5, D * 0.5 + 0.003);

  // 3 signature glowing vertical RGB front intake fan rings!
  const fanSpecs: Array<{ y: number; mat: THREE.Material }> = [
    { y: footH + H * 0.74, mat: cyanRgb },
    { y: footH + H * 0.5, mat: purpleRgb },
    { y: footH + H * 0.26, mat: tealRgb },
  ];
  for (const f of fanSpecs) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0042, 8, 20), f.mat);
    ring.position.set(0, f.y, D * 0.5 + 0.0085);
    g.add(ring);
    addCyl(g, 0.008, 0.008, 0.006, trimMat, 0, f.y, D * 0.5 + 0.008, 10, Math.PI / 2);
  }

  // Right-side (+X) smoked tempered glass showcase + interior GPU & CPU RGB glow strips!
  addBox(g, 0.005, H - 0.032, D - 0.032, glassMat, W * 0.5 + 0.002, footH + H * 0.5, 0);
  // Glowing horizontal GPU edge strip & CPU cooler ring visible right behind the glass
  addBox(g, 0.006, 0.012, D * 0.56, cyanRgb, W * 0.5 - 0.004, footH + H * 0.42, 0.01);
  const cpuRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0035, 8, 16), purpleRgb);
  cpuRing.rotation.y = Math.PI / 2;
  cpuRing.position.set(W * 0.5 - 0.004, footH + H * 0.68, -0.018);
  g.add(cpuRing);

  // Top I/O button bar + glowing cyan power LED
  addBox(g, 0.068, 0.006, 0.018, trimMat, 0.022, footH + H + 0.003, D * 0.36);
  addCyl(g, 0.0055, 0.0055, 0.007, cyanRgb, 0.044, footH + H + 0.004, D * 0.36, 10);

  return g;
}

/**
 * Compact Home All-in-One Inkjet/Laser Printer (`bakers_rack_printer`):
 * - Clean matte-charcoal lower chassis + crisp off-white scanner lid (`0.255m W x 0.21m H x 0.21m D`)
 * - Slanted rear paper feeder tray stocked with bright-white A4 paper
 * - Front recessed output bay with a freshly printed document peeking out
 * - Angled front mini status screen + glowing green Ready LED
 * Origin y = 0 sits cleanly on shelf surface.
 */
export function buildHomePrinterMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_HomePrinter';

  const bodyDark = stdMat(0x262b33, 0.48, 0.12);
  const lidWhite = stdMat(0xf1f5f9, 0.36, 0.05);
  const trayDark = stdMat(0x16191f, 0.58, 0.1);
  const paperMat = stdMat(0xffffff, 0.88, 0.01);
  const inkLineMat = stdMat(0x64748b, 0.8, 0.02);
  const readyLed = emissiveMat(0x22c55e, 0x22c55e, 1.5, 0.2);
  const lcdMat = emissiveMat(0x0ea5e9, 0x38bdf8, 0.85, 0.2);

  const W = 0.252;
  const H = 0.124;
  const D = 0.195;

  // Lower charcoal chassis
  addBox(g, W, H * 0.72, D, bodyDark, 0, H * 0.36, 0);
  // Crisp off-white upper flatbed scanner housing & beveled lid
  addBox(g, W + 0.004, H * 0.28, D - 0.006, lidWhite, 0, H * 0.86, -0.002);
  addBox(g, W - 0.014, 0.012, D - 0.02, lidWhite, 0, H + 0.006, -0.004);

  // Slanted rear paper input feeder tray + white A4 paper stack
  addBox(g, 0.148, 0.088, 0.012, trayDark, -0.01, H + 0.036, -D * 0.42, -0.34, 0, 0);
  addBox(g, 0.128, 0.078, 0.014, paperMat, -0.01, H + 0.038, -D * 0.38, -0.34, 0, 0);

  // Recessed front output bay + output paper lip (+Z)
  addBox(g, 0.156, 0.038, 0.016, trayDark, -0.018, 0.044, D * 0.5 - 0.004);
  addBox(g, 0.148, 0.008, 0.048, trayDark, -0.018, 0.022, D * 0.5 + 0.02, 0.08, 0, 0);
  // Freshly printed white page peeking out of the front bay!
  addBox(g, 0.124, 0.004, 0.052, paperMat, -0.018, 0.029, D * 0.5 + 0.016, 0.08, 0, 0);
  addBox(g, 0.084, 0.002, 0.006, inkLineMat, -0.024, 0.032, D * 0.5 + 0.022, 0.08, 0, 0);
  addBox(g, 0.068, 0.002, 0.006, inkLineMat, -0.032, 0.031, D * 0.5 + 0.032, 0.08, 0, 0);

  // Front-right angled gloss control bezel + glowing cyan mini LCD + emerald Ready LED
  addBox(g, 0.064, 0.032, 0.014, trayDark, 0.088, 0.086, D * 0.5 + 0.004, -0.36, 0, 0);
  addBox(g, 0.032, 0.014, 0.004, lcdMat, 0.082, 0.088, D * 0.5 + 0.011, -0.36, 0, 0);
  addCyl(g, 0.004, 0.004, 0.005, readyLed, 0.11, 0.088, D * 0.5 + 0.011, 10, Math.PI / 2);

  return g;
}

/**
 * Ergonomic Wireless Console Game Controller (`white` P1 or `midnight` P2):
 * - DualSense / Xbox-inspired sculpted twin-horn shell (`~0.136m W x 0.046m H x 0.092m D`)
 * - Twin dark concave analog thumbsticks, left cross D-pad, 4 glowing color face buttons
 * - Illuminated center touchpad lightbar (cyan for P1 white, amber-gold for P2 midnight!)
 * - Curved L1/R1 shoulder bumpers
 * Origin y = 0 sits cleanly on shelf surface.
 */
export function buildGameControllerMesh(variant: 'white' | 'midnight' = 'white'): THREE.Group {
  const g = new THREE.Group();
  g.name = variant === 'white' ? 'Prop_GameControllerWhite' : 'Prop_GameControllerMidnight';

  const shellMat =
    variant === 'white' ? stdMat(0xf4f6f9, 0.34, 0.05) : stdMat(0x1e293b, 0.36, 0.14);
  const centerBridgeMat =
    variant === 'white' ? stdMat(0x181c24, 0.42, 0.1) : stdMat(0x0f172a, 0.42, 0.12);
  const stickMat = stdMat(0x111827, 0.55, 0.08);
  const lightbarMat =
    variant === 'white'
      ? emissiveMat(0x38bdf8, 0x0ea5e9, 1.35, 0.2)
      : emissiveMat(0xfbbf24, 0xf59e0b, 1.35, 0.2);

  // Main angled gamepad deck resting ergonomically on its grips (flush >= y = 0)
  const pad = new THREE.Group();
  pad.position.set(0, 0.028, 0);
  pad.rotation.x = 0.2;
  g.add(pad);

  // Center bridge + sleek center touchpad plate
  addBox(pad, 0.084, 0.022, 0.054, shellMat, 0, 0, -0.004);
  addBox(pad, 0.042, 0.006, 0.026, centerBridgeMat, 0, 0.011, -0.011);
  // Glowing player lightbar trim along top edge of touchpad
  addBox(pad, 0.044, 0.004, 0.005, lightbarMat, 0, 0.013, -0.024);

  // Left & right rounded shoulder domes + sculpted ergonomic grip horns
  for (const side of [-1, 1] as const) {
    addCyl(pad, 0.026, 0.027, 0.022, shellMat, side * 0.042, 0, -0.004, 14);
    addCyl(
      pad,
      0.013,
      0.017,
      0.056,
      shellMat,
      side * 0.05,
      -0.006,
      0.024,
      12,
      Math.PI / 2 - 0.16,
      0,
      side * 0.28
    );
    // Dark inner grip accent sleeve
    addBox(pad, 0.026, 0.012, 0.014, centerBridgeMat, side * 0.036, 0.005, -0.031);
  }

  // Twin concave analog thumbsticks
  for (const sx of [-0.018, 0.018]) {
    addCyl(pad, 0.0045, 0.005, 0.011, stickMat, sx, 0.014, 0.01, 10);
    addCyl(pad, 0.0095, 0.0085, 0.0045, stickMat, sx, 0.02, 0.01, 12);
  }

  // Left cross D-pad
  addBox(pad, 0.02, 0.005, 0.0065, stickMat, -0.042, 0.013, -0.004);
  addBox(pad, 0.0065, 0.005, 0.02, stickMat, -0.042, 0.013, -0.004);

  // Right 4 colorful face buttons (triangle/circle/cross/square diamond!)
  const btnSpecs: Array<[number, number, number]> = [
    [0.042, -0.013, 0x34d399], // Top (emerald)
    [0.051, -0.004, 0xf43f5e], // Right (rose)
    [0.042, 0.005, 0x38bdf8], // Bottom (sky)
    [0.033, -0.004, 0xc084fc], // Left (violet)
  ];
  for (const [bx, bz, hex] of btnSpecs) {
    addCyl(pad, 0.0038, 0.0038, 0.0045, emissiveMat(hex, hex, 0.65, 0.3), bx, 0.013, bz, 10);
  }

  return g;
}

let cachedSmartphoneScreenTex: THREE.CanvasTexture | null = null;

function getSmartphoneScreenTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSmartphoneScreenTex) return cachedSmartphoneScreenTex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Dark-mode modern news/sports feed screen
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 256);

  // Top status bar + app header pill
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 128, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(10, 12, 34, 12);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(49, 12, 34, 12);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(88, 12, 30, 12);

  // Featured AI / Sports card 1 (crimson Man Utd / sports ticker accent)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(8, 44, 112, 62);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(14, 50, 38, 28);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(58, 52, 54, 7);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(58, 64, 46, 5);
  ctx.fillRect(58, 73, 38, 5);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(14, 86, 72, 10);

  // Card 2 (AI / Tech blue highlight)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(8, 116, 112, 62);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(14, 122, 100, 24);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(14, 152, 86, 6);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(14, 163, 68, 5);

  // Card 3 (England Cricket / green pitch highlight)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(8, 188, 112, 56);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(14, 194, 42, 24);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(62, 196, 50, 7);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(62, 208, 42, 5);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 226, 98, 9);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSmartphoneScreenTex = markSharedTexture(tex);
  return cachedSmartphoneScreenTex;
}

/**
 * Modern Flagship Smartphone held by Kandy while doom-scrolling AI news, Man Utd & England scores (`0` PointLights!).
 * Origin is palm center `(0, 0, 0)`, upright `+Y` top edge, glowing feed screen facing `+Z`, triple camera module on `-Z`.
 */
export function buildSmartphoneMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_Smartphone';

  const bodyMat = stdMat(0x1f242e, 0.32, 0.72);
  const bezelMat = stdMat(0x0b0f17, 0.18, 0.25);
  const lensRingMat = stdMat(0x475569, 0.25, 0.82);
  const lensGlassMat = emissiveMat(0x0f172a, 0x38bdf8, 0.18, 0.08);
  const screenTex = getSmartphoneScreenTexture();
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(screenTex),
    emissive: 0xdbeafe,
    ...(screenTex ? { emissiveMap: screenTex } : {}),
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.05,
  });

  // Slim metallic phone body (7.4cm W x 15.2cm H x 0.9cm D)
  addBox(g, 0.074, 0.152, 0.009, bodyMat, 0, 0, 0);
  // Front glass bezel + softly illuminated live scrolling feed screen (+Z face!)
  addBox(g, 0.07, 0.146, 0.002, bezelMat, 0, 0, 0.0046);
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.136), screenMat);
  screenMesh.name = 'Smartphone_Screen';
  screenMesh.position.set(0, 0, 0.0059);
  g.add(screenMesh);

  // Rear triple-lens camera island (-Z face, visible from front when Kandy scrolls!)
  addBox(g, 0.032, 0.036, 0.004, bezelMat, -0.015, 0.048, -0.006);
  for (const [lx, ly] of [
    [-0.022, 0.057],
    [-0.022, 0.039],
    [-0.007, 0.048],
  ] as const) {
    addCyl(g, 0.0055, 0.0055, 0.003, lensRingMat, lx, ly, -0.0082, 10, Math.PI / 2);
    addCyl(g, 0.0036, 0.0036, 0.0032, lensGlassMat, lx, ly, -0.0085, 8, Math.PI / 2);
  }

  return g;
}

/**
 * Handheld Rectangular Eyeglasses prop held by Kandy (or any bespectacled human)
 * while wiping lenses during the `clean_glasses` micro-idle quirk (`0` PointLights!).
 * Origin sits cleanly at the left temple / hinge pinch point so LeftHand grips the frame naturally.
 */
export function buildHandheldGlassesMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_HandheldGlasses';
  const frameMat = stdMat(0x181512, 0.26, 0.28);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.14,
  });
  for (const side of [-1, 1] as const) {
    addBox(g, 0.054, 0.006, 0.007, frameMat, side * 0.034, 0.017, 0);
    addBox(g, 0.054, 0.006, 0.007, frameMat, side * 0.034, -0.017, 0);
    addBox(g, 0.006, 0.038, 0.007, frameMat, side * 0.06, 0, 0);
    addBox(g, 0.006, 0.038, 0.007, frameMat, side * 0.009, 0, 0);
    addBox(g, 0.046, 0.028, 0.003, lensMat, side * 0.034, 0, -0.001);
    // Partially folded temple arms
    addBox(g, 0.005, 0.005, 0.088, frameMat, side * 0.062, 0.006, -0.044);
  }
  addBox(g, 0.018, 0.006, 0.007, frameMat, 0, 0.005, 0);
  return g;
}

/**
 * Slim Matte-Black Smart TV Remote Control held by Kandy (or visitors) while watching TV (`0` PointLights!).
 * Origin sits cleanly inside the right palm `(0, 0, 0)` with the IR emitter nose extending along `+Z` (`~17cm` long)
 * and top tactile buttons facing `+Y` so aiming toward the Living Room TV reads unmistakably!
 */
export function buildTvRemoteMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_TvRemote';

  const bodyMat = stdMat(0x14171f, 0.42, 0.18);
  const faceMat = stdMat(0x1e2430, 0.52, 0.1);
  const powerRedMat = emissiveMat(0xef4444, 0xdc2626, 0.32, 0.35);
  const ringMat = stdMat(0x64748b, 0.34, 0.55);
  const btnMat = stdMat(0x3b4252, 0.55, 0.12);
  const accentBlueMat = stdMat(0x38bdf8, 0.4, 0.18);
  const accentGreenMat = stdMat(0x22c55e, 0.4, 0.18);
  const irTipMat = stdMat(0x3b0d14, 0.15, 0.25);

  // Ergonomic chamfered matte-black handset (`4.4cm W x 1.5cm H x 17.4cm L`, nose pointing +Z!)
  addBox(g, 0.044, 0.014, 0.172, bodyMat, 0, 0, 0.052);
  addBox(g, 0.038, 0.003, 0.162, faceMat, 0, 0.0075, 0.052);
  // Glossy dark-ruby IR blaster lens at nose (+Z)
  addCyl(g, 0.0045, 0.0045, 0.004, irTipMat, 0, 0.001, 0.139, 10, Math.PI / 2);

  // Red Power button at top-left near front nose
  addCyl(g, 0.0042, 0.0042, 0.003, powerRedMat, 0.011, 0.0098, 0.12, 10);
  // Subtle source/mute key opposite power
  addCyl(g, 0.0032, 0.0032, 0.003, btnMat, -0.011, 0.0098, 0.12, 10);

  // Tactile silver D-pad navigation ring + center OK button
  const dpadRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0024, 8, 18), ringMat);
  dpadRing.rotation.x = Math.PI / 2;
  dpadRing.position.set(0, 0.0096, 0.088);
  g.add(dpadRing);
  addCyl(g, 0.0048, 0.0048, 0.0032, btnMat, 0, 0.0098, 0.088, 12);

  // Volume & Channel rocker paddles flanking center
  addBox(g, 0.008, 0.0032, 0.024, btnMat, 0.012, 0.0096, 0.056);
  addBox(g, 0.008, 0.0032, 0.024, btnMat, -0.012, 0.0096, 0.056);
  // Colourful streaming shortcut buttons (Netflix-red, Sports-blue, Prime-green)
  addBox(g, 0.009, 0.0028, 0.006, powerRedMat, 0.011, 0.0096, 0.032);
  addBox(g, 0.009, 0.0028, 0.006, accentBlueMat, 0, 0.0096, 0.032);
  addBox(g, 0.009, 0.0028, 0.006, accentGreenMat, -0.011, 0.0096, 0.032);

  // 3x3 numeric keypad grid toward grip base
  for (let row = 0; row < 3; row++) {
    for (let col = -1; col <= 1; col++) {
      addBox(g, 0.0072, 0.0026, 0.0065, btnMat, col * 0.011, 0.0094, 0.016 - row * 0.013);
    }
  }

  return g;
}
