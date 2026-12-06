import * as THREE from 'three';
import type { RoomZone } from '../../config/houseLayout';
import { markSharedTexture } from '../resourceManager';

const cachedBrownCarpetTex = new Map<string, THREE.CanvasTexture>();
let cachedBrownCarpetCanvas: HTMLCanvasElement | null = null;

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * Generates a 100% seamlessly tileable 45° diagonal 3:1 herringbone slate-grey
 * porcelain/ceramic floor tile texture matching Kandy's real kitchen floor.
 */
export function createSlateHerringboneTexture(zone: RoomZone): THREE.CanvasTexture {
  const SIZE = 512;
  const SPAN = 12; // Exact periodic domain: multiple of 6 in X and 2 in Y
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  // Crisp light-medium stone grout base visible between slate tiles
  ctx.fillStyle = '#9ca2a9';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Rotate herringbone pattern 90° left (counter-clockwise from top-down view)
  // while keeping square canvas tiling isotropic and un-stretched!
  ctx.save();
  ctx.translate(0, SIZE);
  ctx.rotate(-Math.PI / 2);

  const slatePalette = [
    '#666b72',
    '#70757c',
    '#5c6168',
    '#767b82',
    '#62676e',
    '#6b7078',
    '#585d64',
    '#72777e',
  ];

  const toPx = (u: number, v: number): [number, number] => [
    ((u - v) / SPAN) * SIZE,
    ((u + v) / SPAN) * SIZE,
  ];

  const grout = 0.025; // Clean crisp grout line inset in brick (u,v) space

  const drawBrick = (u0: number, v0: number, du: number, dv: number, isH: boolean) => {
    const xMin = u0 - (v0 + dv);
    const xMax = u0 + du - v0;
    const yMin = u0 + v0;
    const yMax = u0 + du + v0 + dv;
    if (xMax < -0.5 || xMin > SPAN + 0.5 || yMax < -0.5 || yMin > SPAN + 0.5) {
      return;
    }

    // Canonical wrapped key ensures bricks crossing canvas edges match identically
    const cx = (((u0 - v0) % SPAN) + SPAN) % SPAN;
    const cy = (((u0 + v0) % SPAN) + SPAN) % SPAN;
    const rand = seededRand((cx + 3) * 131 + (cy + 7) * 977 + (isH ? 17 : 53));

    const p0 = toPx(u0 + grout, v0 + grout);
    const p1 = toPx(u0 + du - grout, v0 + grout);
    const p2 = toPx(u0 + du - grout, v0 + dv - grout);
    const p3 = toPx(u0 + grout, v0 + dv - grout);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineTo(p3[0], p3[1]);
    ctx.closePath();

    // Base slate tone + subtle diagonal ceramic stone sheen
    const baseHex = slatePalette[Math.floor(rand() * slatePalette.length)];
    ctx.fillStyle = baseHex;
    ctx.fill();

    ctx.clip();

    const grad = ctx.createLinearGradient(p0[0], p0[1], p2[0], p2[1]);
    grad.addColorStop(0, 'rgba(255,255,255,0.065)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    grad.addColorStop(1, 'rgba(18,22,28,0.085)');
    ctx.fillStyle = grad;
    ctx.fillRect(
      Math.min(p0[0], p1[0], p2[0], p3[0]) - 2,
      Math.min(p0[1], p1[1], p2[1], p3[1]) - 2,
      SIZE,
      SIZE
    );

    // Subtle natural slate stone mineral mottling (in brick-local coordinates so wraps match)
    for (let i = 0; i < 14; i++) {
      const su = grout + rand() * (du - 2 * grout);
      const sv = grout + rand() * (dv - 2 * grout);
      const [mx, my] = toPx(u0 + su, v0 + sv);
      const r = 4 + rand() * 14;
      const light = rand() > 0.45;
      ctx.fillStyle = light
        ? `rgba(220, 226, 232, ${(0.03 + rand() * 0.045).toFixed(3)})`
        : `rgba(26, 30, 36, ${(0.035 + rand() * 0.05).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine ceramic micro-bevel along tile edges
    ctx.strokeStyle = 'rgba(34, 38, 44, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  };

  // Exact 3:1 herringbone lattice covering the 12x12 rotated periodic tile
  for (let m = -2; m <= 4; m++) {
    for (let k = -16; k <= 16; k++) {
      drawBrick(k + 6 * m, k, 3, 1, true);
      drawBrick(k + 6 * m, k + 1, 1, 3, false);
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // ~1.25m per 12x12 repeat => authentic ~15cm x 44cm herringbone tiles, crisp from overview!
  tex.repeat.set(zone.w / 2.5, zone.h / 2.5);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates narrow vertical (North-South / front-to-back) staggered warm honey-oak
 * hardwood strip floorboards with dark V-bevel seams matching Kandy's living room photo.
 */
export function createOakStripTexture(zone: RoomZone): THREE.CanvasTexture {
  const SIZE = 512;
  const COLS = 16;
  const colW = SIZE / COLS;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a88151';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Rotate narrow oak strip floorboards 90° left (counter-clockwise -> West-East planks)
  ctx.save();
  ctx.translate(0, SIZE);
  ctx.rotate(-Math.PI / 2);

  const oakPalette = [
    '#c6a374',
    '#bc9765',
    '#b58f5c',
    '#ad8553',
    '#a37b4a',
    '#987042',
    '#c19e6e',
    '#b18b59',
    '#a8804f',
    '#8e693f',
  ];

  const drawPlankSegment = (
    x: number,
    y: number,
    w: number,
    h: number,
    baseColor: string,
    plankSeed: number
  ) => {
    const rand = seededRand(plankSeed);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Base plank colour
    ctx.fillStyle = baseColor;
    ctx.fillRect(x, y, w, h);

    // Gentle longitudinal plank tonal modulation
    const vGrad = ctx.createLinearGradient(x, y, x, y + h);
    vGrad.addColorStop(0, 'rgba(65, 42, 20, 0.10)');
    vGrad.addColorStop(0.22, 'rgba(255, 240, 210, 0.05)');
    vGrad.addColorStop(0.78, 'rgba(255, 240, 210, 0.03)');
    vGrad.addColorStop(1, 'rgba(55, 36, 18, 0.11)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(x, y, w, h);

    // Subtle transverse crown across the narrow strip
    const hGrad = ctx.createLinearGradient(x, y, x + w, y);
    hGrad.addColorStop(0, 'rgba(55, 36, 18, 0.12)');
    hGrad.addColorStop(0.2, 'rgba(255, 245, 225, 0.06)');
    hGrad.addColorStop(0.82, 'rgba(255, 245, 225, 0.02)');
    hGrad.addColorStop(1, 'rgba(55, 36, 18, 0.14)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(x, y, w, h);

    // Fine natural vertical oak woodgrain lines
    const grainCount = 6 + Math.floor(rand() * 5);
    for (let g = 0; g < grainCount; g++) {
      const gx = x + 3 + rand() * (w - 6);
      const dark = rand() > 0.35;
      ctx.strokeStyle = dark
        ? `rgba(74, 48, 24, ${(0.08 + rand() * 0.11).toFixed(3)})`
        : `rgba(235, 210, 168, ${(0.07 + rand() * 0.09).toFixed(3)})`;
      ctx.lineWidth = 0.8 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      const wave = (rand() - 0.5) * 4.5;
      ctx.bezierCurveTo(
        gx + wave,
        y + h * 0.33,
        gx - wave * 0.8,
        y + h * 0.66,
        gx + wave * 0.3,
        y + h
      );
      ctx.stroke();
    }

    // Occasional subtle darker heartwood streak or tiny character mark
    if (rand() > 0.68) {
      const kx = x + 6 + rand() * (w - 12);
      const ky = y + 16 + rand() * Math.max(12, h - 32);
      ctx.fillStyle = 'rgba(72, 46, 22, 0.22)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 1.5 + rand() * 1.5, 6 + rand() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp horizontal butt-joint V-bevel at plank start & end
    ctx.fillStyle = 'rgba(58, 42, 26, 0.82)';
    ctx.fillRect(x, y, w, 1.6);
    ctx.fillStyle = 'rgba(230, 205, 165, 0.20)';
    ctx.fillRect(x, y + 1.6, w, 1.0);

    ctx.restore();
  };

  for (let col = 0; col < COLS; col++) {
    const x = col * colW;
    const colRand = seededRand(col * 919 + 37);
    const numPlanks = col % 3 === 0 ? 2 : 3;

    // Build plank lengths summing cleanly to SIZE (512px) for seamless vertical wrap
    const weights: number[] = [];
    let wSum = 0;
    for (let p = 0; p < numPlanks; p++) {
      const wt = 0.72 + colRand() * 0.58;
      weights.push(wt);
      wSum += wt;
    }
    const lengths: number[] = [];
    let used = 0;
    for (let p = 0; p < numPlanks; p++) {
      const len = p === numPlanks - 1 ? SIZE - used : Math.round((weights[p] / wSum) * SIZE);
      lengths.push(len);
      used += len;
    }

    // Stagger each column's starting Y so neighbouring butt joints never align
    let curY = (col * 197 + 41) % SIZE;
    for (let p = 0; p < numPlanks; p++) {
      const len = lengths[p];
      const baseColor = oakPalette[Math.floor(colRand() * oakPalette.length)];
      const plankSeed = col * 1009 + p * 271 + 11;

      drawPlankSegment(x, curY, colW, len, baseColor, plankSeed);
      if (curY + len > SIZE) {
        drawPlankSegment(x, curY - SIZE, colW, len, baseColor, plankSeed);
      }
      curY = (curY + len) % SIZE;
    }

    // Crisp dark vertical V-bevel groove along every long strip seam
    ctx.fillStyle = 'rgba(56, 40, 24, 0.80)';
    ctx.fillRect(x, 0, 1.8, SIZE);
    ctx.fillStyle = 'rgba(232, 208, 170, 0.16)';
    ctx.fillRect(x + 1.8, 0, 0.9, SIZE);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // ~1.75m per repeat => ~11cm wide narrow oak strips running left-to-right (West-East)!
  tex.repeat.set(zone.w / 3.5, zone.h / 3.5);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates Kandy's sleek Bathroom narrow staggered linear vinyl/tile floor
 * (ivory, warm greige, cool silver-slate & subtle dark-taupe pinstripes)
 * running West -> East (left-to-right across the Bathroom floor).
 */
export function createBathStripeTexture(wTiles: number, hTiles: number): THREE.CanvasTexture {
  const SIZE = 512;
  const STRIPS = 32; // ~4.7cm sleek narrow linear strips per 1.5m repeat
  const stripW = SIZE / STRIPS;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfc9be';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Rotate 90° left so strips run cleanly West -> East (left-to-right)!
  ctx.save();
  ctx.translate(0, SIZE);
  ctx.rotate(-Math.PI / 2);

  // Authentic tonal palette sampled from user's uploaded Bathroom floor photo:
  // warm creamy ivory, warm stone greige, cool metallic silver-slate, subtle dark taupe
  const palette = [
    '#ebe7de',
    '#e3ded4',
    '#dad5cb',
    '#ccc6bb',
    '#bfb8ac',
    '#afa89c',
    '#b8c0c7', // cool silver-slate highlight
    '#a2abb3', // cool slate mid
    '#8e97a0', // cool slate deep
    '#c6c3bb',
    '#e6e2d8',
    '#837e75', // subtle dark taupe accent
    '#d2cdc3',
    '#9aa2aa',
  ];

  const drawStripPiece = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    seed: number
  ) => {
    const rand = seededRand(seed);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);

    // Soft stone/mineral longitudinal mottling along each narrow strip
    const lGrad = ctx.createLinearGradient(x, y, x, y + h);
    lGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
    lGrad.addColorStop(0.5, 'rgba(30,36,44,0.03)');
    lGrad.addColorStop(1, 'rgba(255,255,255,0.04)');
    ctx.fillStyle = lGrad;
    ctx.fillRect(x, y, w, h);

    for (let g = 0; g < 3; g++) {
      const gx = x + 1.5 + rand() * Math.max(2, w - 3);
      ctx.strokeStyle =
        rand() > 0.45
          ? `rgba(255, 255, 255, ${(0.06 + rand() * 0.08).toFixed(3)})`
          : `rgba(60, 58, 54, ${(0.05 + rand() * 0.08).toFixed(3)})`;
      ctx.lineWidth = 0.8 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + (rand() - 0.5) * 1.4, y + h);
      ctx.stroke();
    }

    // Fine butt-joint line between staggered pieces inside a strip
    ctx.fillStyle = 'rgba(84, 80, 74, 0.32)';
    ctx.fillRect(x, y, w, 1.0);
    ctx.restore();
  };

  for (let col = 0; col < STRIPS; col++) {
    const x = col * stripW;
    const rand = seededRand(col * 733 + 19);
    const pieces = col % 2 === 0 ? 3 : 4;

    const weights: number[] = [];
    let wSum = 0;
    for (let p = 0; p < pieces; p++) {
      const wt = 0.55 + rand() * 0.9;
      weights.push(wt);
      wSum += wt;
    }
    const lengths: number[] = [];
    let used = 0;
    for (let p = 0; p < pieces; p++) {
      const len = p === pieces - 1 ? SIZE - used : Math.round((weights[p] / wSum) * SIZE);
      lengths.push(len);
      used += len;
    }

    let curY = (col * 163 + 29) % SIZE;
    for (let p = 0; p < pieces; p++) {
      const len = lengths[p];
      const baseColor = palette[Math.floor(rand() * palette.length)];
      const pieceSeed = col * 1237 + p * 313 + 7;
      drawStripPiece(x, curY, stripW, len, baseColor, pieceSeed);
      if (curY + len > SIZE) {
        drawStripPiece(x, curY - SIZE, stripW, len, baseColor, pieceSeed);
      }
      curY = (curY + len) % SIZE;
    }

    // Crisp subtle linear seam between adjacent narrow strips
    ctx.fillStyle = 'rgba(92, 88, 82, 0.28)';
    ctx.fillRect(x, 0, 1.0, SIZE);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(x + 1.0, 0, 0.6, SIZE);
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(wTiles / 3.0, hTiles / 3.0);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates seamless plush warm taupe-brown carpet texture shared identically
 * by the staircase, Landing, Bedroom 1, and Bedroom 2!
 */
export function createBrownCarpetTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const key = `${repeatX.toFixed(2)}x${repeatY.toFixed(2)}`;
  const cached = cachedBrownCarpetTex.get(key);
  if (cached) return cached;
  if (!cachedBrownCarpetCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#8b7768';
    ctx.fillRect(0, 0, 128, 128);
    // Soft plush warm taupe-brown carpet pile stippling (matching real stairs photo!)
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 4) {
        const shade = (x * 7 + y * 13) % 3;
        ctx.fillStyle =
          shade === 0
            ? 'rgba(176, 154, 138, 0.42)'
            : shade === 1
              ? 'rgba(104, 86, 74, 0.32)'
              : 'rgba(148, 128, 112, 0.25)';
        ctx.fillRect(x, y, 3, 3);
      }
    }
    cachedBrownCarpetCanvas = canvas;
  }
  const tex = new THREE.CanvasTexture(cachedBrownCarpetCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  cachedBrownCarpetTex.set(key, tex);
  return tex;
}

export function createFloorPatternTexture(
  zone: RoomZone,
  overrideW?: number,
  overrideH?: number
): THREE.CanvasTexture {
  const wTiles = overrideW ?? zone.w;
  const hTiles = overrideH ?? zone.h;

  if (zone.floorPattern === 'slate_herringbone') {
    return createSlateHerringboneTexture({ ...zone, w: wTiles, h: hTiles });
  }
  if (zone.floorPattern === 'oak_strip') {
    return createOakStripTexture({ ...zone, w: wTiles, h: hTiles });
  }
  if (zone.floorPattern === 'bath_stripe') {
    return createBathStripeTexture(wTiles, hTiles);
  }
  if (zone.floorPattern === 'brown_carpet') {
    return createBrownCarpetTexture(wTiles * 0.9, hTiles * 0.9);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const c1 = `#${zone.floorColor.toString(16).padStart(6, '0')}`;
  const c2 = `#${zone.floorAccentColor.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 256, 256);

  if (zone.floorPattern === 'check_tile' || zone.floorPattern === 'bath_tile') {
    const step = 64;
    ctx.fillStyle = c2;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        if (((x + y) / step) % 2 === 0) {
          ctx.fillRect(x, y, step, step);
        }
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else if (zone.floorPattern === 'wood') {
    const plankH = 32;
    for (let y = 0; y < 256; y += plankH) {
      ctx.fillStyle = (y / plankH) % 2 === 0 ? c1 : c2;
      ctx.fillRect(0, y, 256, plankH);
      ctx.strokeStyle = 'rgba(72,44,18,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  } else {
    // Soft bedroom woven carpet texture
    ctx.fillStyle = c2;
    for (let y = 0; y < 256; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < 256; x += 8) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(zone.w / 2, zone.h / 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
