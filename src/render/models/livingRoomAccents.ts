import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

let cachedPotTex: THREE.CanvasTexture | null = null;
let cachedDysonPerfTex: THREE.CanvasTexture | null = null;
let cachedDysonPanelTex: THREE.CanvasTexture | null = null;

/**
 * Generates a weathered rustic terracotta/stoneware texture with the signature
 * carved zig-zag chevron & hatched-triangle geometric band around the upper shoulder!
 */
function getCarvedTerracottaTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedPotTex) return cachedPotTex;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base aged earthy terracotta-brown stoneware gradient
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, '#8d6c52');
  grad.addColorStop(0.22, '#826148');
  grad.addColorStop(0.65, '#73523a');
  grad.addColorStop(1.0, '#624530');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Natural weathered clay mineral mottling & pale chalky stoneware aging patches
  for (let i = 0; i < 160; i++) {
    const x = (i * 97 + 19) % W;
    const y = (i * 53 + 11) % H;
    const r = 8 + ((i * 13) % 24);
    const light = i % 3 === 0;
    ctx.fillStyle = light
      ? 'rgba(196, 174, 148, 0.08)'
      : 'rgba(46, 30, 18, 0.09)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r * 0.75, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Carved horizontal incised border lines framing the upper geometric shoulder band
  // (Lathe V: 0 = bottom -> 1 = top; Canvas Y: 0 = top -> H = bottom, so upper shoulder is Y = 42..106)
  const bandTop = 44;
  const bandBot = 104;

  const drawGroove = (y: number) => {
    ctx.strokeStyle = 'rgba(38, 24, 14, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 152, 122, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 2.5);
    ctx.lineTo(W, y + 2.5);
    ctx.stroke();
  };
  drawGroove(bandTop);
  drawGroove(bandTop + 7);
  drawGroove(bandBot - 7);
  drawGroove(bandBot);

  // Repeating carved zig-zag triangles with alternating diagonal parallel hatching!
  const triCount = 12;
  const triW = W / triCount;
  const innerTop = bandTop + 10;
  const innerBot = bandBot - 10;

  for (let t = 0; t < triCount; t++) {
    const x0 = t * triW;
    const xm = x0 + triW * 0.5;
    const x1 = x0 + triW;

    // Deep V-carved chevron outline
    ctx.strokeStyle = 'rgba(36, 22, 12, 0.8)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x0, innerBot);
    ctx.lineTo(xm, innerTop);
    ctx.lineTo(x1, innerBot);
    ctx.stroke();

    // Warm clay bevel highlight alongside each chevron ridge
    ctx.strokeStyle = 'rgba(196, 166, 134, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0 + 2, innerBot);
    ctx.lineTo(xm + 2, innerTop);
    ctx.lineTo(x1 + 2, innerBot);
    ctx.stroke();

    // Parallel carved hatching lines inside upward-pointing triangle
    ctx.strokeStyle = 'rgba(42, 26, 15, 0.65)';
    ctx.lineWidth = 1.8;
    for (let k = 1; k <= 4; k++) {
      const f = k / 5;
      ctx.beginPath();
      ctx.moveTo(x0 + triW * 0.5 * f, innerBot);
      ctx.lineTo(xm, innerTop + (innerBot - innerTop) * f);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x1 - triW * 0.5 * f, innerBot);
      ctx.lineTo(xm, innerTop + (innerBot - innerTop) * f);
      ctx.stroke();
    }

    // Parallel vertical/angled grooves in inverted upper V trough
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const gx = x0 + triW * 0.5 * f;
      const gyBot = innerTop + (innerBot - innerTop) * (1 - f) - 2;
      ctx.beginPath();
      ctx.moveTo(gx, innerTop);
      ctx.lineTo(gx - 3, gyBot);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  cachedPotTex = markSharedTexture(tex);
  return tex;
}

/**
 * Generates the signature brushed-silver 360° micro-perforated HEPA air-intake texture
 * for the Dyson Pure Hot+Cool purifier base drum.
 */
function getDysonPerforatedTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedDysonPerfTex) return cachedDysonPerfTex;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Brushed metallic silver aluminum background
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0.0, '#c2c7ce');
  grad.addColorStop(0.25, '#dfe3e8');
  grad.addColorStop(0.5, '#bcc1c9');
  grad.addColorStop(0.75, '#e2e6eb');
  grad.addColorStop(1.0, '#c2c7ce');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Dense staggered rows of dark circular HEPA micro-perforations across the middle 74%
  ctx.fillStyle = '#3c4048';
  const cols = 48;
  const rows = 18;
  const dx = W / cols;
  const yStart = 30;
  const yEnd = H - 30;
  const dy = (yEnd - yStart) / (rows - 1);
  for (let r = 0; r < rows; r++) {
    const stagger = r % 2 === 1 ? dx * 0.5 : 0;
    const y = yStart + r * dy;
    for (let c = 0; c < cols; c++) {
      const x = (c * dx + stagger) % W;
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle horizontal brushed top & bottom bevel seams
  ctx.fillStyle = 'rgba(55, 62, 72, 0.35)';
  ctx.fillRect(0, 12, W, 3);
  ctx.fillRect(0, H - 15, W, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  cachedDysonPerfTex = markSharedTexture(tex);
  return tex;
}

/**
 * Generates the signature matte-white lower skirt texture with the sky-blue Dyson
 * status/power button decal & subtle "dyson" wordmark on the front face!
 */
function getDysonBasePanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedDysonPanelTex) return cachedDysonPanelTex;

  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#eceef0';
  ctx.fillRect(0, 0, W, H);

  // Subtle top silver lip border & lower wear line
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillStyle = '#d4d8dd';
  ctx.fillRect(0, H - 8, W, 8);

  // Front center (u = 0.5 -> x = 256): "dyson" wordmark + iconic sky-blue status sticker!
  ctx.fillStyle = '#525866';
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('dyson', 256, 36);

  // Signature pale sky-blue rounded front display badge + white power button + tiny dark LCD
  ctx.fillStyle = '#6db8e6';
  ctx.beginPath();
  ctx.roundRect(204, 48, 104, 52, 8);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(236, 56, 26, 36, 5);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(249, 74, 6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(268, 56, 28, 36, 4);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('21', 282, 78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDysonPanelTex = markSharedTexture(tex);
  return tex;
}

/**
 * Recreates Kandy's Carved Rustic Terracotta / Stoneware Planter Pot with Matching Saucer
 * (`terracotta_pot`, `1 x 1` tile = `0.5m x 0.5m`, height `0.33m`, rim diameter `0.34m`):
 * - Hollow thick-walled stoneware planter with rolled rim & dark earthen interior
 * - Seamless 360° carved zig-zag chevron & hatched-triangle geometric band around shoulder
 * - Matching flared weathered terracotta saucer tray underneath!
 *
 * Fits strictly inside wall & skirting-board clearance (`z >= -0.145m`, `|x| <= 0.165m`)
 * and sits comfortably beneath the wall-mounted under-stair TV (`y = 0.54m`)!
 */
export function buildTerracottaPotMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'CarvedTerracottaPot_3D';

  // Shift slightly forward (+Z) so outer rim clears both the -0.18m wall & -0.1675m skirting board!
  const pot = new THREE.Group();
  pot.position.z = 0.025;
  root.add(pot);

  const potTex = markSharedTexture(getCarvedTerracottaTexture());
  const outerClayMat = new THREE.MeshStandardMaterial({
    color: potTex ? 0xffffff : 0x7c5c43,
    ...texMapProps(potTex),
    roughness: 0.88,
    metalness: 0.02,
  });
  const saucerClayMat = new THREE.MeshStandardMaterial({
    color: 0x7a5b42,
    roughness: 0.9,
    metalness: 0.02,
  });
  const innerClayMat = new THREE.MeshStandardMaterial({
    color: 0x4b3626,
    roughness: 0.94,
    metalness: 0.01,
  });

  // ---------- 1. Matching Flared Terracotta Saucer Dish (`y = 0 .. 0.045m`) ----------
  const saucerProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.118, 0.0),
    new THREE.Vector2(0.132, 0.01),
    new THREE.Vector2(0.146, 0.038),
    new THREE.Vector2(0.142, 0.044),
    new THREE.Vector2(0.134, 0.042),
    new THREE.Vector2(0.12, 0.016),
    new THREE.Vector2(0.0, 0.016),
  ];
  const saucerGeo = new THREE.LatheGeometry(saucerProfile, 32);
  const saucerMesh = new THREE.Mesh(saucerGeo, saucerClayMat);
  saucerMesh.castShadow = true;
  saucerMesh.receiveShadow = true;
  pot.add(saucerMesh);

  // ---------- 2. Outer Tapered Carved Stoneware Planter Body (`y = 0.018 .. 0.33m`) ----------
  // Outer radius kept <= 0.165m so |x| <= 0.165m & z >= -0.140m clears skirting boards in any corner!
  const outerProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.106, 0.018),
    new THREE.Vector2(0.114, 0.055),
    new THREE.Vector2(0.132, 0.14),
    new THREE.Vector2(0.146, 0.225), // Carved geometric zig-zag shoulder band!
    new THREE.Vector2(0.15, 0.292),
    new THREE.Vector2(0.164, 0.312), // Rolled flared stoneware lip!
    new THREE.Vector2(0.162, 0.328),
    new THREE.Vector2(0.146, 0.33),
  ];
  const outerGeo = new THREE.LatheGeometry(outerProfile, 36);
  const outerMesh = new THREE.Mesh(outerGeo, outerClayMat);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;
  pot.add(outerMesh);

  // ---------- 3. Recessed Hollow Dark Interior Wall & Bottom (`y = 0.04 .. 0.33m`) ----------
  const innerProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.146, 0.33),
    new THREE.Vector2(0.134, 0.312),
    new THREE.Vector2(0.124, 0.22),
    new THREE.Vector2(0.095, 0.045),
    new THREE.Vector2(0.0, 0.045),
  ];
  const innerGeo = new THREE.LatheGeometry(innerProfile, 28);
  const innerMesh = new THREE.Mesh(innerGeo, innerClayMat);
  innerMesh.receiveShadow = true;
  pot.add(innerMesh);

  return root;
}

/**
 * Recreates Kandy's Dyson Pure Hot+Cool Bladeless Purifier Tower Fan (`dyson_fan`,
 * `1 x 1` tile = `0.5m x 0.5m`, height `0.52m`, base diameter `0.204m`, front facing +Z):
 * - Matte white lower base skirt with front sky-blue status/power LCD decal & "dyson" mark
 * - Brushed-silver 360° micro-perforated HEPA filter intake drum + sculpted tapered collar
 * - Authentic hollow oval bladeless Air Multiplier loop (matte white body, brushed silver
 *   front face, & subtle dark recessed inner air-slit matching both Front & Side views!)
 *
 * Fits cleanly below the under-stair TV (`0.52m < 0.54m`) and strictly inside skirting bounds!
 */
export function buildDysonFanMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'DysonPurifierFan_3D';

  const fan = new THREE.Group();
  fan.position.z = 0.025;
  root.add(fan);

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f3f5,
    roughness: 0.34,
    metalness: 0.04,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xd0d5dc,
    roughness: 0.26,
    metalness: 0.68,
  });
  const darkSlotMat = new THREE.MeshStandardMaterial({
    color: 0x262a30,
    roughness: 0.62,
    metalness: 0.22,
  });

  const panelTex = markSharedTexture(getDysonBasePanelTexture());
  const baseSideMat = new THREE.MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0xeceef0,
    ...texMapProps(panelTex),
    roughness: 0.36,
    metalness: 0.06,
  });

  const perfTex = markSharedTexture(getDysonPerforatedTexture());
  const drumSideMat = new THREE.MeshStandardMaterial({
    color: perfTex ? 0xffffff : 0xc8cdd4,
    ...texMapProps(perfTex),
    roughness: 0.32,
    metalness: 0.55,
  });

  const baseR = 0.102; // 20.4cm diameter (matching real Dyson Pure Hot+Cool footprint!)

  // ---------- 1. Matte White Lower Base Skirt w/ Sky-Blue Front LCD Badge (`y = 0 .. 0.066m`) ----------
  const baseSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR, baseR, 0.066, 28),
    [baseSideMat, whiteMat, darkSlotMat]
  );
  // Three.js cylinder UV u=0.5 faces -Z; rotateY(Math.PI) points the sky-blue display straight +Z!
  baseSkirt.rotation.y = Math.PI;
  baseSkirt.position.y = 0.033;
  baseSkirt.castShadow = true;
  baseSkirt.receiveShadow = true;
  fan.add(baseSkirt);

  // Subtle curved silver bevel ring dividing white skirt & perforated silver drum
  const bevelRing = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR + 0.001, baseR + 0.001, 0.012, 28),
    silverMat
  );
  bevelRing.position.y = 0.068;
  bevelRing.castShadow = true;
  fan.add(bevelRing);

  // ---------- 2. Brushed-Silver 360° Perforated HEPA Filter Drum (`y = 0.072 .. 0.198m`) ----------
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR, baseR, 0.126, 32),
    [drumSideMat, silverMat, silverMat]
  );
  drum.position.y = 0.135;
  drum.castShadow = true;
  drum.receiveShadow = true;
  fan.add(drum);

  // ---------- 3. Sculpted Tapered Silver Neck Collar (`y = 0.198 .. 0.244m`) ----------
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, baseR, 0.046, 28),
    silverMat
  );
  collar.position.y = 0.221;
  collar.castShadow = true;
  collar.receiveShadow = true;
  fan.add(collar);

  // ---------- 4. Iconic Hollow Oval Bladeless Air Multiplier Loop (`y = 0.230 .. 0.518m`) ----------
  const makeStadiumLoop = (
    outerW: number,
    outerH: number,
    innerW: number,
    innerH: number,
    depth: number,
    bevel = 0.005
  ): THREE.ExtrudeGeometry => {
    const outerR = outerW / 2;
    const outerStraight = outerH - outerW;
    const shape = new THREE.Shape();
    shape.absarc(0, outerStraight / 2, outerR, 0, Math.PI, false);
    shape.absarc(0, -outerStraight / 2, outerR, Math.PI, Math.PI * 2, false);
    shape.closePath();

    const innerR = innerW / 2;
    const innerStraight = innerH - innerW;
    const hole = new THREE.Path();
    hole.absarc(0, innerStraight / 2, innerR, 0, Math.PI, false);
    hole.absarc(0, -innerStraight / 2, innerR, Math.PI, Math.PI * 2, false);
    hole.closePath();
    shape.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 20,
    });
    geo.translate(0, 0, -depth / 2);
    return geo;
  };

  const loopCenterY = 0.372; // Bottom at ~0.228m nested in silver collar, top at 0.516m (< 0.54m TV!)
  const loopDepth = 0.072;

  // Main matte-white sculptural outer loop body (matching Side View crisp white casing!)
  const whiteLoopGeo = makeStadiumLoop(0.144, 0.284, 0.088, 0.224, loopDepth, 0.006);
  const whiteLoop = new THREE.Mesh(whiteLoopGeo, whiteMat);
  whiteLoop.position.set(0, loopCenterY, -0.004);
  whiteLoop.castShadow = true;
  whiteLoop.receiveShadow = true;
  fan.add(whiteLoop);

  // Gleaming brushed-silver front face plate (matching Front View silver oval loop face!)
  const silverFaceGeo = makeStadiumLoop(0.142, 0.282, 0.084, 0.22, 0.008, 0.003);
  const silverFace = new THREE.Mesh(silverFaceGeo, silverMat);
  silverFace.position.set(0, loopCenterY, loopDepth / 2 + 0.002);
  silverFace.castShadow = true;
  fan.add(silverFace);

  // Subtle recessed dark inner airflow channel ring inside the hollow oval
  const innerSlitGeo = makeStadiumLoop(0.089, 0.225, 0.082, 0.218, loopDepth * 0.72, 0);
  const innerSlit = new THREE.Mesh(innerSlitGeo, darkSlotMat);
  innerSlit.position.set(0, loopCenterY, 0.002);
  fan.add(innerSlit);

  return root;
}
