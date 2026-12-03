import * as THREE from 'three';
import { markSharedTexture } from '../resourceManager';

export type MonitorScreenMode = 'pong_still' | 'pong_live' | 'code_scroll' | 'screensaver';

/**
 * Future-ready controller attached to the desk monitor mesh (`userData.monitorScreen`)
 * so live simulation loops can seamlessly switch between the default Retro Pong picture,
 * animated Pong, scrolling code clips, screensavers, or custom frame drawers at a lightweight
 * low resolution (256x128) and throttled FPS (default 12 fps) to keep GPU/simulation cost minimal!
 */
export interface DeskMonitorScreenHandle {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  readonly mesh: THREE.Mesh;
  /** Maximum redraw/GPU-upload rate in frames per second (default 12 fps) */
  targetFps: number;
  mode: MonitorScreenMode;
  setMode(mode: MonitorScreenMode): void;
  update(dt: number): boolean;
  drawCustomFrame(drawer: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): void;
}

let cachedButcherBlockTex: THREE.CanvasTexture | null = null;
let cachedKeyboardTex: THREE.CanvasTexture | null = null;

/**
 * Draws a crisp retro 7-segment LED pixel digit (matching the blocky Pong score font in the photo).
 */
function drawRetroDigit(
  ctx: CanvasRenderingContext2D,
  digit: number,
  x: number,
  y: number,
  w: number,
  h: number,
  thick: number
): void {
  // Segments: [top, topLeft, topRight, mid, botLeft, botRight, bot]
  const map: Record<number, [number, number, number, number, number, number, number]> = {
    0: [1, 1, 1, 0, 1, 1, 1],
    1: [0, 0, 1, 0, 0, 1, 0],
    2: [1, 0, 1, 1, 1, 0, 1],
    3: [1, 0, 1, 1, 0, 1, 1],
    4: [0, 1, 1, 1, 0, 1, 0],
    5: [1, 1, 0, 1, 0, 1, 1],
    6: [1, 1, 0, 1, 1, 1, 1],
    7: [1, 0, 1, 0, 0, 1, 0],
    8: [1, 1, 1, 1, 1, 1, 1],
    9: [1, 1, 1, 1, 0, 1, 1],
  };
  const segs = map[digit] ?? map[0];
  const halfH = h / 2;
  const g = 1.5; // crisp pixel gap between brick segments

  if (segs[0]) ctx.fillRect(x, y, w, thick);
  if (segs[1]) ctx.fillRect(x, y, thick, halfH - g);
  if (segs[2]) ctx.fillRect(x + w - thick, y, thick, halfH - g);
  if (segs[3]) ctx.fillRect(x, y + halfH - thick / 2, w, thick);
  if (segs[4]) ctx.fillRect(x, y + halfH + g, thick, halfH - g);
  if (segs[5]) ctx.fillRect(x + w - thick, y + halfH + g, thick, halfH - g);
  if (segs[6]) ctx.fillRect(x, y + h - thick, w, thick);
}

/**
 * Renders the default Retro Pong frame matching the user's photo (`4 | 10`, top bar, dashed net,
 * left & right white paddles, and white pixel ball in the right court half).
 */
function renderPongFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ballX = w * 0.59,
  ballY = h * 0.51,
  leftPaddleY = h * 0.52,
  rightPaddleY = h * 0.53,
  leftScore = 4,
  rightScore = 10
): void {
  // Deep matte LCD black with subtle screen depth
  ctx.fillStyle = '#111317';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.5, w * 0.65);
  grad.addColorStop(0, 'rgba(34, 38, 46, 0.24)');
  grad.addColorStop(1, 'rgba(8, 9, 12, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#ebedf0';

  // Top court horizontal boundary bar (centered wide bar matching photo!)
  const topBarW = w * 0.64;
  ctx.fillRect((w - topBarW) / 2, 10, topBarW, 7);

  // Dashed vertical center court net line
  const dashCount = 12;
  const dashW = 5;
  const dashH = 12;
  const topStart = 17;
  const stepY = (h - topStart - 6) / dashCount;
  for (let i = 0; i < dashCount; i++) {
    ctx.fillRect(w / 2 - dashW / 2, topStart + i * stepY + 4, dashW, dashH);
  }

  // Retro blocky scoreboard: "4" (left) and "10" (right)
  const digitW = 24;
  const digitH = 44;
  const thick = 6;
  const scoreY = 26;
  drawRetroDigit(ctx, leftScore % 10, w * 0.5 - 66, scoreY, digitW, digitH, thick);
  if (rightScore >= 10) {
    drawRetroDigit(ctx, Math.floor(rightScore / 10) % 10, w * 0.5 + 32, scoreY, digitW * 0.72, digitH, thick);
    drawRetroDigit(ctx, rightScore % 10, w * 0.5 + 62, scoreY, digitW, digitH, thick);
  } else {
    drawRetroDigit(ctx, rightScore, w * 0.5 + 42, scoreY, digitW, digitH, thick);
  }

  // Left & Right white vertical paddles
  const paddleW = 7;
  const paddleH = 38;
  ctx.fillRect(20, leftPaddleY - paddleH / 2, paddleW, paddleH);
  ctx.fillRect(w - 20 - paddleW, rightPaddleY - paddleH / 2, paddleW, paddleH);

  // Square pixel ball
  const ballSize = 6;
  ctx.fillRect(ballX - ballSize / 2, ballY - ballSize / 2, ballSize, ballSize);
}

const SAMPLE_CODE_LINES = [
  'import { WorldRegistry } from "./WorldRegistry";',
  'const desk = world.get("pc_pedestal_desk_1");',
  'export function tickSimulation(dt: number) {',
  '  for (const pet of householdPets) {',
  '    pet.updateNeeds(dt * 0.5);',
  '    if (pet.wantsTreats) kandy.smile();',
  '  }',
  '  monitor.renderClipFrame(dt);',
  '  return { fps: 60, catsHappy: true };',
  '}',
  '// BiddyBooSims AI engine online',
  'const rani = { title: "Queen", tiara: true };',
];

function renderScrollingCodeFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number
): void {
  ctx.fillStyle = '#0f141d';
  ctx.fillRect(0, 0, w, h);

  // Top editor tab bar
  ctx.fillStyle = '#18202c';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 21, 96, 3);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.fillText('biddyboo.ts', 22, 16);

  // Scrolling syntax-highlighted lines
  ctx.font = '13px Consolas, monospace';
  const lineH = 22;
  const scrollPx = (elapsed * 26) % (SAMPLE_CODE_LINES.length * lineH);
  const colors = ['#93c5fd', '#86efac', '#fde68a', '#f9a8d4', '#e2e8f0'];

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 26, w, h - 26);
  ctx.clip();
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < SAMPLE_CODE_LINES.length; i++) {
      const y = 44 + (i + pass * SAMPLE_CODE_LINES.length) * lineH - scrollPx;
      if (y < 20 || y > h + 20) continue;
      ctx.fillStyle = '#475569';
      ctx.fillText(String(i + 1).padStart(2, ' '), 14, y);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillText(SAMPLE_CODE_LINES[i], 44, y);
    }
  }
  ctx.restore();
}

function renderScreensaverFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsed: number
): void {
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, w, h);

  // Gentle glowing starfield / floating synthwave orbs screensaver
  for (let i = 0; i < 22; i++) {
    const px = ((i * 73.1 + elapsed * (18 + (i % 5) * 7)) % (w + 40)) - 20;
    const py = 24 + ((i * 47.3 + Math.sin(elapsed * 1.2 + i) * 18) % (h - 48));
    const r = 2 + (i % 4) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#f59e0b' : '#a78bfa';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Creates a lightweight low-res (256x128) CanvasTexture & throttled DeskMonitorScreenHandle.
 * Uses virtual 512x256 drawing coordinates scaled cleanly onto the 256x128 surface and throttles
 * animated uploads to `targetFps` (12 fps default) so live clips never impact simulation FPS!
 */
function createMonitorScreenController(screenMesh: THREE.Mesh): DeskMonitorScreenHandle | null {
  if (typeof document === 'undefined') return null;

  const CANVAS_W = 256;
  const CANVAS_H = 128;
  const VIRTUAL_W = 512;
  const VIRTUAL_H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const drawScaled = (fn: (c: CanvasRenderingContext2D, vw: number, vh: number) => void) => {
    ctx.save();
    ctx.setTransform(CANVAS_W / VIRTUAL_W, 0, 0, CANVAS_H / VIRTUAL_H, 0, 0);
    fn(ctx, VIRTUAL_W, VIRTUAL_H);
    ctx.restore();
  };

  drawScaled((c, w, h) => renderPongFrame(c, w, h));

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  let elapsed = 0;
  let frameAccum = 0;
  let targetFps = 12;
  let currentMode: MonitorScreenMode = 'pong_still';

  const handle: DeskMonitorScreenHandle = {
    canvas,
    ctx,
    texture,
    mesh: screenMesh,
    get targetFps() {
      return targetFps;
    },
    set targetFps(fps: number) {
      targetFps = Math.max(1, Math.min(30, fps));
    },
    get mode() {
      return currentMode;
    },
    set mode(next: MonitorScreenMode) {
      handle.setMode(next);
    },
    setMode(next: MonitorScreenMode) {
      currentMode = next;
      elapsed = 0;
      frameAccum = 0;
      if (next === 'pong_still' || next === 'pong_live') {
        drawScaled((c, w, h) => renderPongFrame(c, w, h));
      } else if (next === 'code_scroll') {
        drawScaled((c, w, h) => renderScrollingCodeFrame(c, w, h, 0));
      } else if (next === 'screensaver') {
        drawScaled((c, w, h) => renderScreensaverFrame(c, w, h, 0));
      }
      texture.needsUpdate = true;
    },
    update(dt: number): boolean {
      if (currentMode === 'pong_still') return false;
      const safeDt = Math.max(0, dt);
      elapsed += safeDt;
      frameAccum += safeDt;
      const minStep = 1 / targetFps;
      if (frameAccum < minStep) return false;
      frameAccum = frameAccum % minStep;

      if (currentMode === 'pong_live') {
        const phase = (elapsed * 0.55) % 2;
        const tri = phase < 1 ? phase : 2 - phase;
        const bx = 38 + tri * (VIRTUAL_W - 76);
        const by = 40 + Math.abs(Math.sin(elapsed * 1.9)) * (VIRTUAL_H - 72);
        const lPad = Math.max(36, Math.min(VIRTUAL_H - 28, by * 0.85 + VIRTUAL_H * 0.08));
        const rPad = Math.max(36, Math.min(VIRTUAL_H - 28, by * 0.92 + VIRTUAL_H * 0.04));
        drawScaled((c, w, h) => renderPongFrame(c, w, h, bx, by, lPad, rPad, 4, 10));
        texture.needsUpdate = true;
        return true;
      } else if (currentMode === 'code_scroll') {
        drawScaled((c, w, h) => renderScrollingCodeFrame(c, w, h, elapsed));
        texture.needsUpdate = true;
        return true;
      } else if (currentMode === 'screensaver') {
        drawScaled((c, w, h) => renderScreensaverFrame(c, w, h, elapsed));
        texture.needsUpdate = true;
        return true;
      }
      return false;
    },
    drawCustomFrame(drawer) {
      drawScaled(drawer);
      texture.needsUpdate = true;
    },
  };

  return handle;
}

/**
 * Warm golden-honey butcher-block oak tabletop texture with subtle staggered wood staves
 * and the two characteristic drop-leaf panel seams seen in the reference photo.
 */
function getButcherBlockWoodTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedButcherBlockTex) return cachedButcherBlockTex;

  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base warm honey oak
  ctx.fillStyle = '#d7a967';
  ctx.fillRect(0, 0, S, S);

  // Staggered butcher-block oak strips running front-to-back
  const stripW = 16;
  const palette = ['#d8aa68', '#cfa05c', '#dfb474', '#cca05e', '#d5a664', '#c59452'];
  for (let col = 0; col < S / stripW; col++) {
    const x = col * stripW;
    let y = -((col * 47) % 110);
    let idx = col;
    while (y < S) {
      const segH = 95 + ((idx * 37) % 85);
      ctx.fillStyle = palette[(col + idx) % palette.length];
      ctx.fillRect(x, y, stripW - 1, segH);

      // Subtle wood grain fibers inside each stave
      ctx.strokeStyle = 'rgba(130, 82, 32, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        const gx = x + 3 + g * 4;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + ((g % 2) * 2 - 1), y + segH);
        ctx.stroke();
      }
      // Subtle butt joint line
      ctx.fillStyle = 'rgba(120, 74, 28, 0.18)';
      ctx.fillRect(x, y + segH - 1, stripW, 1);

      y += segH;
      idx++;
    }
    // Crisp longitudinal stave join line
    ctx.fillStyle = 'rgba(115, 70, 26, 0.16)';
    ctx.fillRect(x + stripW - 1, 0, 1, S);
  }

  // Two signature drop-leaf hinge seam lines flanking the center panel (matching photo!)
  ctx.fillStyle = 'rgba(72, 42, 16, 0.52)';
  ctx.fillRect(S * 0.34, 0, 2.5, S);
  ctx.fillRect(S * 0.66, 0, 2.5, S);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedButcherBlockTex = markSharedTexture(tex);
  return tex;
}

/**
 * Full-size black keyboard keycap-grid CanvasTexture (function row, QWERTY block, arrows & numpad).
 */
function getKeyboardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedKeyboardTex) return cachedKeyboardTex;

  const W = 256;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, W, H);

  const drawKey = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#383d46';
    ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 3));
  };

  // Function row
  for (let i = 0; i < 15; i++) drawKey(6 + i * 11, 8, 9, 8);
  // Main alpha rows
  for (let r = 0; r < 4; r++) {
    const ry = 22 + r * 14;
    for (let c = 0; c < 13; c++) drawKey(6 + c * 12, ry, 10, 11);
  }
  // Bottom row + spacebar
  drawKey(6, 78, 16, 11);
  drawKey(24, 78, 14, 11);
  drawKey(40, 78, 72, 11);
  drawKey(114, 78, 16, 11);
  drawKey(132, 78, 28, 11);

  // Navigation & arrow cluster
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) drawKey(168 + c * 10, 22 + r * 14, 8, 11);
  }
  drawKey(178, 64, 8, 11);
  for (let c = 0; c < 3; c++) drawKey(168 + c * 10, 78, 8, 11);

  // Numpad
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) drawKey(204 + c * 11, 22 + r * 14, 9, 11);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedKeyboardTex = markSharedTexture(tex);
  return tex;
}

/**
 * Builds one continuous, razor-smooth curved white farmhouse cabriole/saber pedestal foot
 * sweeping outward along +X from the central pedestal column (r = 0.055m, y = 0.28m)
 * down to a resting toe flush on the floor (y = 0.000m, r = 0.43m)!
 */
function buildCurvedPedestalFootGeo(): THREE.BufferGeometry {
  const segs = 16;
  const positions: number[] = [];

  const slice = (i: number) => {
    const t = i / segs;
    // Graceful S-curve arch from central pedestal down to floor toe
    const r = 0.05 + t * 0.38;
    const yBottom = Math.max(0, 0.19 * Math.pow(1 - t, 1.48) - 0.015 * Math.sin(t * Math.PI));
    const archThick = 0.088 * (1 - t * 0.66); // Deeper near pedestal, sleek near foot toe
    const yTop = yBottom + archThick;
    const halfW = 0.032 * (1 - t * 0.34);

    return {
      tl: [r, yTop, -halfW] as [number, number, number],
      tr: [r, yTop, halfW] as [number, number, number],
      br: [r, yBottom, halfW] as [number, number, number],
      bl: [r, yBottom, -halfW] as [number, number, number],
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
    const s0 = slice(i);
    const s1 = slice(i + 1);
    pushQuad(s0.tr, s1.tr, s1.tl, s0.tl); // Top (+Y)
    pushQuad(s0.bl, s1.bl, s1.br, s0.br); // Bottom (-Y)
    pushQuad(s0.br, s1.br, s1.tr, s0.tr); // +Z side
    pushQuad(s0.tl, s1.tl, s1.bl, s0.bl); // -Z side
  }
  const endCap = slice(segs);
  pushQuad(endCap.br, endCap.bl, endCap.tl, endCap.tr); // Outer toe (+X)
  const startCap = slice(0);
  pushQuad(startCap.bl, startCap.br, startCap.tr, startCap.tl); // Inner hub (-X)

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the photo-matched Round Butcher-Block Pedestal PC Desk & Ultrawide Monitor (`pc_pedestal_desk`):
 * - Footprint: `3 x 3` tiles (`1.50m x 1.50m`), front facing `+Z` (keyboard/chair side), monitor back `-Z`.
 * - Diameter: `1.24m` (`radius = 0.62m`) so it nestles cleanly under the East Georgian window clearing both
 *   the skirting board & window sill!
 * - Includes:
 *   1. Round honey butcher-block drop-leaf wood tabletop + white painted apron ring
 *   2. Turned white farmhouse pedestal column + 4 smooth curved saber feet grounded flush at `y = 0`
 *   3. White monitor riser organizer (2 knobbed drawers, center cubby w/ stacked books/cards, cyan under-mat)
 *   4. Matte-black ultrawide monitor on curved wing stand with dedicated swappable CanvasTexture screen
 *      (showing the exact Retro Pong `4 | 10` picture by default + `DeskMonitorScreenHandle` ready for
 *      future screensaver / scrolling code / animated clips!)
 *   5. Cute miniature Minion, yellow rubber duck, & 4 collectible figurines along the riser shelf
 *   6. Sage-green desk mat, full-size black keyboard, and wireless mouse on the front half!
 */
export function buildPcPedestalDeskMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'PcPedestalDesk_Mesh';

  const woodTex = getButcherBlockWoodTexture();
  const keyboardTex = getKeyboardTexture();

  const woodTopMat = new THREE.MeshStandardMaterial({
    ...(woodTex ? { color: 0xffffff, map: woodTex } : { color: 0xd7a967 }),
    roughness: 0.44,
    metalness: 0.04,
  });
  const woodEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xc99652,
    roughness: 0.48,
    metalness: 0.04,
  });
  const whitePaintMat = new THREE.MeshStandardMaterial({
    color: 0xf2f1ec,
    roughness: 0.42,
    metalness: 0.03,
  });
  const riserWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf7f7f5,
    roughness: 0.46,
    metalness: 0.02,
  });
  const darkGrooveMat = new THREE.MeshStandardMaterial({
    color: 0xbec0c4,
    roughness: 0.85,
  });
  const cubbyBackMat = new THREE.MeshStandardMaterial({
    color: 0x3b3f46,
    roughness: 0.9,
  });
  const monitorBlackMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d21,
    roughness: 0.42,
    metalness: 0.18,
  });
  const standMetalMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.34,
    metalness: 0.48,
  });
  const sageDeskMat = new THREE.MeshStandardMaterial({
    color: 0x71835f, // Photo-matched sage/olive desk mat
    roughness: 0.86,
    metalness: 0.01,
  });
  const cyanFolderMat = new THREE.MeshStandardMaterial({
    color: 0x2597c7, // Bright cyan-blue folder/mat tucked under riser
    roughness: 0.56,
    metalness: 0.04,
  });
  const keyboardTopMat = new THREE.MeshStandardMaterial({
    ...(keyboardTex ? { color: 0xffffff, map: keyboardTex } : { color: 0x1d2026 }),
    roughness: 0.58,
    metalness: 0.08,
  });

  // =========================================================================
  // 1. ROUND HONEY BUTCHER-BLOCK DROP-LEAF TABLETOP & WHITE APRON (`y = 0.67..0.74m`)
  // =========================================================================
  const tableY = 0.74;
  const topThick = 0.028;
  const tableR = 0.62;

  const tabletop = new THREE.Mesh(
    new THREE.CylinderGeometry(tableR, tableR - 0.005, topThick, 40),
    [woodEdgeMat, woodTopMat, woodEdgeMat]
  );
  tabletop.position.set(0, tableY - topThick / 2, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  root.add(tabletop);

  // White painted circular under-table skirt / apron ring
  const apron = new THREE.Mesh(
    new THREE.CylinderGeometry(tableR - 0.038, tableR - 0.044, 0.046, 36),
    whitePaintMat
  );
  apron.position.set(0, tableY - topThick - 0.023, 0);
  apron.castShadow = true;
  apron.receiveShadow = true;
  root.add(apron);

  // =========================================================================
  // 2. TURNED WHITE FARMHOUSE PEDESTAL COLUMN & 4 CURVED SABER FEET (`y = 0..0.69m`)
  // =========================================================================
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.095),
    new THREE.Vector2(0.046, 0.098),
    new THREE.Vector2(0.068, 0.125),
    new THREE.Vector2(0.072, 0.295), // Lower chunky base block where 4 saber feet join
    new THREE.Vector2(0.056, 0.325), // Turned cove collar
    new THREE.Vector2(0.078, 0.35),
    new THREE.Vector2(0.096, 0.435), // Classic farmhouse bulbous baluster swell
    new THREE.Vector2(0.088, 0.505),
    new THREE.Vector2(0.064, 0.545),
    new THREE.Vector2(0.084, 0.57), // Upper decorative ring moulding
    new THREE.Vector2(0.076, 0.605),
    new THREE.Vector2(0.115, 0.655), // Flared under-table capital
    new THREE.Vector2(0.14, 0.685),
    new THREE.Vector2(0.0, 0.685),
  ];
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 24), whitePaintMat);
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  root.add(pedestal);

  const footGeo = buildCurvedPedestalFootGeo();
  for (let i = 0; i < 4; i++) {
    const foot = new THREE.Mesh(footGeo, whitePaintMat);
    foot.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
    foot.castShadow = true;
    foot.receiveShadow = true;
    root.add(foot);
  }

  // =========================================================================
  // 3. BRIGHT CYAN UNDER-RISER MAT & WHITE MONITOR RISER ORGANIZER (`z = -0.22m`)
  // =========================================================================
  const riserW = 0.72;
  const riserD = 0.21;
  const riserH = 0.115;
  const riserZ = -0.215;
  const riserTopY = tableY + riserH; // 0.855m

  // Cyan-blue flat pad/folder tucked under the middle of the riser (matching photo!)
  const cyanMat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.011, 0.19), cyanFolderMat);
  cyanMat.position.set(0, tableY + 0.0055, riserZ + 0.045);
  cyanMat.castShadow = true;
  cyanMat.receiveShadow = true;
  root.add(cyanMat);

  // Riser left & right thick side end-legs
  const legThick = 0.022;
  for (const sx of [-1, 1]) {
    const sideLeg = new THREE.Mesh(
      new THREE.BoxGeometry(legThick, riserH, riserD),
      riserWhiteMat
    );
    sideLeg.position.set(sx * (riserW / 2 - legThick / 2), tableY + riserH / 2, riserZ);
    sideLeg.castShadow = true;
    sideLeg.receiveShadow = true;
    root.add(sideLeg);
  }

  // Riser top plank & lower compartment floor (leaves neat 2.6cm gap above desk for cyan folder)
  const topPlank = new THREE.Mesh(
    new THREE.BoxGeometry(riserW, 0.018, riserD),
    riserWhiteMat
  );
  topPlank.position.set(0, riserTopY - 0.009, riserZ);
  topPlank.castShadow = true;
  topPlank.receiveShadow = true;
  root.add(topPlank);

  const bottomPlank = new THREE.Mesh(
    new THREE.BoxGeometry(riserW - legThick * 2, 0.014, riserD - 0.006),
    riserWhiteMat
  );
  bottomPlank.position.set(0, tableY + 0.032, riserZ);
  bottomPlank.receiveShadow = true;
  root.add(bottomPlank);

  // Rear backing board of riser
  const riserBack = new THREE.Mesh(
    new THREE.BoxGeometry(riserW - legThick * 2, riserH - 0.032, 0.012),
    riserWhiteMat
  );
  riserBack.position.set(0, tableY + 0.032 + (riserH - 0.032) / 2, riserZ - riserD / 2 + 0.006);
  root.add(riserBack);

  // Left & Right White Drawers with recessed shadow reveal & round white knobs
  const drawerW = 0.205;
  const drawerH = 0.062;
  const drawerY = tableY + 0.039 + drawerH / 2;
  for (const sx of [-1, 1]) {
    const dx = sx * (riserW / 2 - legThick - drawerW / 2 - 0.004);
    const groove = new THREE.Mesh(
      new THREE.BoxGeometry(drawerW + 0.006, drawerH + 0.006, 0.008),
      darkGrooveMat
    );
    groove.position.set(dx, drawerY, riserZ + riserD / 2 - 0.01);
    root.add(groove);

    const drawerFace = new THREE.Mesh(
      new THREE.BoxGeometry(drawerW, drawerH, 0.014),
      riserWhiteMat
    );
    drawerFace.position.set(dx, drawerY, riserZ + riserD / 2 - 0.005);
    drawerFace.castShadow = true;
    root.add(drawerFace);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), riserWhiteMat);
    knob.position.set(dx, drawerY, riserZ + riserD / 2 + 0.006);
    knob.castShadow = true;
    root.add(knob);
  }

  // Center open cubby dark interior & neatly stacked colourful cards/notebooks
  const cubbyBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.245, drawerH + 0.004, 0.008),
    cubbyBackMat
  );
  cubbyBack.position.set(0, drawerY, riserZ - 0.055);
  root.add(cubbyBack);

  const cubbyStacks: Array<{ x: number; y: number; w: number; h: number; d: number; col: number }> = [
    { x: -0.06, y: 0.006, w: 0.095, h: 0.012, d: 0.12, col: 0xd8b4fe }, // Lavender booklet
    { x: -0.055, y: 0.017, w: 0.088, h: 0.01, d: 0.115, col: 0x60a5fa }, // Blue card stack
    { x: -0.052, y: 0.027, w: 0.08, h: 0.009, d: 0.105, col: 0xfca5a5 }, // Soft pink note
    { x: 0.058, y: 0.007, w: 0.095, h: 0.014, d: 0.12, col: 0xe7dcc8 }, // Cream notebook
    { x: 0.058, y: 0.02, w: 0.092, h: 0.012, d: 0.115, col: 0x6b7c63 }, // Olive booklet
    { x: 0.056, y: 0.032, w: 0.086, h: 0.011, d: 0.108, col: 0xfef3c7 }, // Pale yellow notebook
  ];
  for (const st of cubbyStacks) {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(st.w, st.h, st.d),
      new THREE.MeshStandardMaterial({ color: st.col, roughness: 0.78 })
    );
    book.position.set(st.x, tableY + 0.039 + st.y, riserZ + 0.01);
    root.add(book);
  }

  // =========================================================================
  // 4. ULTRAWIDE MATTE-BLACK MONITOR & FUTURE-READY SWAPPABLE CANVAS SCREEN
  // =========================================================================
  // Circular base hub + sweeping curved black metallic V-wing feet
  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.054, 0.012, 18),
    standMetalMat
  );
  baseDisc.position.set(0, riserTopY + 0.006, riserZ - 0.008);
  baseDisc.castShadow = true;
  root.add(baseDisc);

  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.009, 0.018), standMetalMat);
    wing.position.set(sx * 0.092, riserTopY + 0.005, riserZ + 0.006);
    wing.rotation.y = sx * 0.18;
    wing.castShadow = true;
    root.add(wing);
  }

  // Sturdy monitor neck stem
  const neckStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, 0.21, 12),
    standMetalMat
  );
  neckStem.position.set(0, riserTopY + 0.11, riserZ - 0.028);
  neckStem.castShadow = true;
  root.add(neckStem);

  // Sleek ultrawide monitor body (`w = 0.70m, h = 0.37m`)
  const monW = 0.7;
  const monH = 0.37;
  const monD = 0.026;
  const monCenterY = riserTopY + 0.245; // Bottom bezel at 0.915m, top bezel at 1.285m!
  const monZ = riserZ - 0.01;

  const monBody = new THREE.Mesh(new THREE.BoxGeometry(monW, monH, monD), monitorBlackMat);
  monBody.position.set(0, monCenterY, monZ);
  monBody.castShadow = true;
  monBody.receiveShadow = true;
  root.add(monBody);

  // Subtle sculpted rear VESA housing bump on the back of the monitor
  const rearBump = new THREE.Mesh(
    new THREE.BoxGeometry(monW * 0.62, monH * 0.58, 0.014),
    monitorBlackMat
  );
  rearBump.position.set(0, monCenterY - 0.01, monZ - monD / 2 - 0.006);
  rearBump.castShadow = true;
  root.add(rearBump);

  // Dedicated backlit Canvas Screen Plane (facing +Z front, future-ready for animated clips!)
  const screenW = monW - 0.024;
  const screenH = monH - 0.032;
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.34,
    roughness: 0.22,
    metalness: 0.08,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
  screenMesh.name = 'MonitorScreen_Canvas';
  screenMesh.position.set(0, monCenterY + 0.004, monZ + monD / 2 + 0.0015);

  const screenController = createMonitorScreenController(screenMesh);
  if (screenController) {
    screenMat.map = screenController.texture;
    screenMat.emissiveMap = screenController.texture;
    screenMat.needsUpdate = true;
    screenMesh.userData.monitorScreen = screenController;
    root.userData.monitorScreen = screenController;
  } else {
    // Node/Vitest headless fallback (dark monitor screen without undefined map warnings)
    screenMat.color.setHex(0x14171d);
    screenMat.emissive.setHex(0x14171d);
  }
  root.add(screenMesh);

  // =========================================================================
  // 5. MINIATURE COLLECTIBLES ALONG THE WHITE RISER SHELF (MATCHING PHOTO!)
  // =========================================================================
  // 5a. Adorable Minion figurine on far-left end of riser (`x = -0.302m`)
  const minion = new THREE.Group();
  minion.position.set(-0.302, riserTopY, riserZ + 0.036);
  const minionYellow = new THREE.MeshStandardMaterial({ color: 0xf4c828, roughness: 0.45 });
  const denimBlue = new THREE.MeshStandardMaterial({ color: 0x2c5fa3, roughness: 0.72 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.25, metalness: 0.75 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.3 });

  const mBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.032, 6, 12), minionYellow);
  mBody.position.y = 0.044;
  mBody.castShadow = true;
  const mOveralls = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0225, 0.024, 12), denimBlue);
  mOveralls.position.y = 0.025;
  const mStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0235, 0.008, 12), monitorBlackMat);
  mStrap.position.y = 0.056;
  minion.add(mBody, mOveralls, mStrap);

  // Twin Minion silver goggles + eyes
  for (const gx of [-0.0085, 0.0085]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0075, 0.0022, 8, 14), silverMat);
    rim.position.set(gx, 0.056, 0.021);
    const sclera = new THREE.Mesh(new THREE.CircleGeometry(0.0068, 10), eyeWhite);
    sclera.position.set(gx, 0.056, 0.022);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0028, 8), monitorBlackMat);
    pupil.position.set(gx, 0.056, 0.023);
    minion.add(rim, sclera, pupil);
  }
  // Tiny black boots
  for (const bx of [-0.009, 0.009]) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.008, 0.016), monitorBlackMat);
    boot.position.set(bx, 0.004, 0.003);
    minion.add(boot);
  }
  root.add(minion);

  // 5b. Tiny yellow rubber duck just left of monitor pedestal (`x = -0.072m`)
  const duck = new THREE.Group();
  duck.position.set(-0.072, riserTopY, riserZ + 0.042);
  duck.rotation.y = -0.35;
  const duckYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.36 });
  const duckBeakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), duckYellow);
  duckBody.scale.set(1.25, 0.85, 0.95);
  duckBody.position.set(0, 0.011, 0);
  const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), duckYellow);
  duckHead.position.set(-0.009, 0.023, 0);
  const duckBeak = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.009, 8), duckBeakMat);
  duckBeak.rotation.z = Math.PI / 2;
  duckBeak.position.set(-0.02, 0.022, 0);
  duck.add(duckBody, duckHead, duckBeak);
  root.add(duck);

  // 5c. Row of 4 miniature collectibles right of monitor stem (3 white minis + 1 black/white figure)
  const miniWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.42 });
  const miniDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.48 });
  const miniPositions = [0.042, 0.074, 0.106, 0.138];
  miniPositions.forEach((mx, idx) => {
    const isDark = idx === 3;
    const figMat = isDark ? miniDarkMat : miniWhiteMat;
    const fig = new THREE.Group();
    fig.position.set(mx, riserTopY, riserZ + 0.044);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0095, 0.022, 8), figMat);
    torso.position.y = 0.011;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), figMat);
    head.position.y = 0.027;
    fig.add(torso, head);
    if (isDark) {
      // Subtle white checkered chest detail matching the rightmost mini figure in the photo
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), miniWhiteMat);
      chest.position.set(0, 0.014, 0.004);
      fig.add(chest);
    }
    root.add(fig);
  });

  // =========================================================================
  // 6. SAGE-GREEN DESK MAT, FULL-SIZE BLACK KEYBOARD & WIRELESS MOUSE (`+Z` FRONT)
  // =========================================================================
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.004, 0.295), sageDeskMat);
  matMesh.position.set(0, tableY + 0.002, 0.155);
  matMesh.receiveShadow = true;
  root.add(matMesh);

  // Full-size black keyboard tilted gently toward user
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.035, tableY + 0.012, 0.135);
  kbGroup.rotation.x = 0.06;
  const kbBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.014, 0.132),
    [monitorBlackMat, monitorBlackMat, keyboardTopMat, monitorBlackMat, monitorBlackMat, monitorBlackMat]
  );
  kbBody.castShadow = true;
  kbBody.receiveShadow = true;
  kbGroup.add(kbBody);
  root.add(kbGroup);

  // Sleek ergonomic dark-charcoal wireless mouse on right side of sage mat
  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.24, tableY + 0.004, 0.145);
  const mouseShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    standMetalMat
  );
  mouseShell.scale.set(0.86, 0.72, 1.48);
  mouseShell.castShadow = true;
  const scrollWheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.007, 10),
    monitorBlackMat
  );
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.02, -0.018);
  mouseGroup.add(mouseShell, scrollWheel);
  root.add(mouseGroup);

  return root;
}
