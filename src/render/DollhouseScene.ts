import * as THREE from 'three';
import lacyMirrorFaceUrl from '../assets/lacy_mirror_face.png';
import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
  ROOM_ZONES,
  SLAB_THICKNESS,
  STAIRCASE,
  TILE_SIZE,
  isInsideHouse,
  type FloorIndex,
  type RoomZone,
} from '../config/houseLayout';
import { WallCutawaySystem, type WallCutawayMode } from './WallCutaway';
import {
  buildGardenBirdMesh,
  buildGardenCandyStickMesh,
  buildGardenSquirrelMesh,
  buildRedRoseFlowerMesh,
  buildYellowGardenFlowerMesh,
} from './models/gardenLife';
import { disposeObject3D, markSharedTexture } from './resourceManager';

const _tmpBeamDir = new THREE.Vector3();
const _tmpBeamUp = new THREE.Vector3(0, 1, 0);
const _tmpLaserL = new THREE.Vector3();
const _tmpLaserR = new THREE.Vector3();
const _tmpLaserTgt = new THREE.Vector3();
const _tmpBeamOrigin = new THREE.Vector3();
const _tmpMirrorLightWorld = new THREE.Vector3();
const cachedBrownCarpetTex = new Map<string, THREE.CanvasTexture>();
let cachedBrownCarpetCanvas: HTMLCanvasElement | null = null;

export type FloorViewMode = 'downstairs' | 'upstairs' | 'both';
export type GardenFlowerKind = 'yellow_flower' | 'red_rose' | 'candy_stick';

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
function createSlateHerringboneTexture(zone: RoomZone): THREE.CanvasTexture {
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
function createOakStripTexture(zone: RoomZone): THREE.CanvasTexture {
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
function createBathStripeTexture(wTiles: number, hTiles: number): THREE.CanvasTexture {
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
function createBrownCarpetTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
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

function createFloorPatternTexture(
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

export class DollhouseScene {
  readonly scene = new THREE.Scene();
  readonly walls = new WallCutawaySystem();
  readonly floorContainers: [THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
  ];
  readonly floorPickPlanes: [THREE.Mesh, THREE.Mesh];

  private floorMode: FloorViewMode = 'both';
  private navDebugGroup = new THREE.Group();
  private buildGridOverlay: [THREE.LineSegments, THREE.LineSegments];
  private targetRing: THREE.Mesh;
  private targetRingTimer = 0;

  // Fixed always-visible 2-light VFX pool (intensity = 0 when idle -> ZERO WebGL NUM_POINT_LIGHTS shader recompiles!)
  private vfxLightPrimary!: THREE.PointLight;
  private vfxLightSecondary!: THREE.PointLight;
  private policeLightActive = false;
  private policeLightPos = new THREE.Vector3();
  private policeLightBlueHot = true;
  private policeLightElapsed = 0;

  // Thor's Hammer (Mjölnir) room-wide 3D lightning storm & thunder flash VFX!
  private thorLightningGroup = new THREE.Group();
  private thorOriginGlow: THREE.Mesh;
  private thorShockwaveRing: THREE.Mesh;
  private thorBolts: Array<{
    outer: THREE.Line;
    inner: THREE.Line;
    outerPositions: Float32Array;
    innerPositions: Float32Array;
  }> = [];
  private thorLightningActive = false;
  private thorOrigin = new THREE.Vector3(8.5, 2.0, 2.8);
  private thorBoltRefreshTimer = 0;
  private thorStormElapsed = 0;

  // Outdoor Garden Life VFX: bouncing yellow flowers / Rani's red roses + chasing garden robin & squirrel!
  private gardenFlowersGroup = new THREE.Group();
  private gardenFlowers: Array<{ mesh: THREE.Group; age: number; kind: GardenFlowerKind }> = [];
  private gardenBird: THREE.Group;
  private gardenBirdWingL: THREE.Object3D | null = null;
  private gardenBirdWingR: THREE.Object3D | null = null;
  private gardenBirdFlapping = false;
  private gardenBirdElapsed = 0;
  private gardenSquirrel: THREE.Group;
  private gardenSquirrelTail: THREE.Object3D | null = null;
  private gardenSquirrelLegsF: THREE.Object3D | null = null;
  private gardenSquirrelLegsB: THREE.Object3D | null = null;
  private gardenSquirrelBounding = false;
  private gardenSquirrelElapsed = 0;

  // Goddess Rani Olympus VFX: warm golden sunbeam pillar, glowing floor ring & tossed 3D flower petals!
  private olympusGroup = new THREE.Group();
  private olympusBeam: THREE.Mesh;
  private olympusFloorRing: THREE.Mesh;
  private olympusPetals: Array<{
    mesh: THREE.Mesh;
    phase: number;
    speed: number;
    throwerIdx: number;
    arcHeight: number;
    landOffsetX: number;
    landOffsetZ: number;
    spinX: number;
    spinY: number;
  }> = [];
  private olympusActive = false;
  private olympusCenter = new THREE.Vector3(8.75, 0, 2.75);
  private olympusThrowers: THREE.Vector3[] = [];
  private olympusElapsed = 0;

  // Raja Speedster VFX: electric gold + cyan 3D lightning ribbon trail & crackling speed sparks!
  private rajaSpeedGroup = new THREE.Group();
  private rajaTrailHistory: THREE.Vector3[] = [];
  private rajaTrailOuter: THREE.Line;
  private rajaTrailOuterPos: Float32Array;
  private rajaTrailInner: THREE.Line;
  private rajaTrailInnerPos: Float32Array;
  private rajaSpeedSparks: THREE.Mesh[] = [];
  private rajaSpeedActive = false;
  private rajaSpeedPos = new THREE.Vector3(8.75, 0.25, 2.75);
  private rajaSpeedElapsed = 0;

  // Billie Supreme Security Commander VFX: translucent cobalt-cyan dome + 360° rotating radar scan beam!
  private billieShieldGroup = new THREE.Group();
  private billieShieldDome: THREE.Mesh;
  private billieShieldWire: THREE.Mesh;
  private billieRadarSweep: THREE.Mesh;
  private billieRadarRing: THREE.Mesh;
  private billieShieldActive = false;
  private billieRedAlert = false;
  private billieCaptureActive = false;
  private billieShieldCenter = new THREE.Vector3(8.75, 0, 2.75);
  private billieCapturePos = new THREE.Vector3(8.75, 1.15, 2.75);
  private billieCaptureCage: THREE.Group;
  private billieTractorBeam: THREE.Mesh;
  private billieShieldElapsed = 0;

  // Super Milo 2m Aerial Flight VFX: sky-blue & gold stardust comet ribbon + ground launch halo!
  private miloFlightGroup = new THREE.Group();
  private miloFlightHistory: THREE.Vector3[] = [];
  private miloFlightLine: THREE.Line;
  private miloFlightLinePos: Float32Array;
  private miloFlightStars: THREE.Mesh[] = [];
  private miloLaunchRing: THREE.Mesh;
  private miloFlightActive = false;
  private miloFlightPos = new THREE.Vector3(8.75, 2.0, 2.75);
  private miloFlightCenter = new THREE.Vector3(8.75, 0, 2.75);
  private miloFlightElapsed = 0;

  // Super Milo Twin Heat-Vision Red Eye Lasers + Impact Flare!
  private miloLaserGroup = new THREE.Group();
  private miloLaserBeamL: THREE.Mesh;
  private miloLaserBeamR: THREE.Mesh;
  private miloLaserCoreL: THREE.Mesh;
  private miloLaserCoreR: THREE.Mesh;
  private miloLaserImpactFlare: THREE.Mesh;
  private miloLaserImpactPos = new THREE.Vector3();
  private miloLaserActive = false;
  private miloLaserElapsed = 0;

  // Kandy Superhero One-Knee Slam Shockwave Blast!
  private thorSlamGroup = new THREE.Group();
  private thorSlamRing: THREE.Mesh;
  private thorSlamShards: THREE.Mesh[] = [];
  private thorSlamTimer = 0;
  private thorSlamCenter = new THREE.Vector3(8.75, 0, 2.75);

  // Goddess Rani Royal Paw-Kiss Floating Hearts Burst!
  private pawKissGroup = new THREE.Group();
  private pawKissHearts: THREE.Mesh[] = [];
  private pawKissTimer = 0;
  private pawKissOrigin = new THREE.Vector3(8.75, 0.7, 2.75);

  // Raja Speedster Friction Flames STRICTLY on Living Room Pictures & Trading Card Displays (+ per-zone steam puffs on Reverse Run!)
  private rajaFlamesGroup = new THREE.Group();
  private rajaFlameClusters: Array<{
    group: THREE.Group;
    outer: THREE.Mesh;
    mid: THREE.Mesh;
    core: THREE.Mesh;
    ember: THREE.Mesh;
    steam: THREE.Mesh;
    stage: 1 | 2 | 3;
    lit: boolean;
    steamTimer: number;
    phase: number;
    basePos: THREE.Vector3;
  }> = [];
  private rajaFlamesLevel: 0 | 1 | 2 | 3 = 0;
  private rajaFlamesElapsed = 0;

  // Kandy Bathroom & Kitchen Water VFX (Bathroom Tap + Soap Bubbles, Kitchen Tap into Kettle, Toilet Pee Arc & Flush Swirl!)
  private bathTapGroup = new THREE.Group();
  private bathTapStream: THREE.Mesh | null = null;
  private bathTapSplash: THREE.Mesh | null = null;
  private bathSoapBubbles: THREE.Mesh[] = [];
  private bathTapActive = false;

  private kitchenTapGroup = new THREE.Group();
  private kitchenTapStream: THREE.Mesh | null = null;
  private kitchenTapSplash: THREE.Mesh | null = null;
  private kitchenTapActive = false;

  private peeStreamGroup = new THREE.Group();
  private peeStreamSplash: THREE.Mesh | null = null;
  private peeStreamActive = false;

  private toiletFlushGroup = new THREE.Group();
  private toiletFlushVortex: THREE.Mesh | null = null;
  private toiletFlushTimer = 0;
  private waterVfxElapsed = 0;

  // Kandy Water Spray Bottle Mist Droplets VFX (for gently squirting cheeky Milo!)
  private waterSprayGroup = new THREE.Group();
  private waterSprayDrops: Array<{
    mesh: THREE.Mesh;
    spreadX: number;
    spreadY: number;
    phaseOffset: number;
  }> = [];
  private waterSprayTimer = 0;
  private waterSprayOrigin = new THREE.Vector3();
  private waterSprayTarget = new THREE.Vector3();

  // Raja Bathroom Toilet Paper Unravel Ribbon + Fluttering Tissue Confetti VFX!
  private tpMessGroup = new THREE.Group();
  private tpCascadeStrip: THREE.Mesh | null = null;
  private tpFloorSheets: THREE.Mesh[] = [];
  private tpScraps: Array<{
    mesh: THREE.Mesh;
    restX: number;
    restZ: number;
    phase: number;
    rotY: number;
  }> = [];
  private tpMessAmount = 0;
  private tpMessFluttering = false;
  private tpMessElapsed = 0;

  // Raja Red Laser Pointer Dot + Faint Laser Beam VFX!
  private redLaserGroup = new THREE.Group();
  private redLaserDot: THREE.Mesh | null = null;
  private redLaserHalo: THREE.Mesh | null = null;
  private redLaserDotPos = new THREE.Vector3();
  private redLaserBeam: THREE.Line | null = null;
  private redLaserBeamPos = new Float32Array(6);
  private redLaserActive = false;
  private redLaserElapsed = 0;

  // Queen Rani Enchanted Magic Bathroom Mirror VFX (Glowing Aura + High-Detail Lacy Portrait + Mirror Pee Stream & Drips!)
  private magicMirrorGroup = new THREE.Group();
  private magicMirrorBackdrop: THREE.Mesh | null = null;
  private magicMirrorBorderBars: THREE.Mesh[] = [];
  private magicMirrorLacyPlane: THREE.Mesh | null = null;
  private magicMirrorLacyLoaded = false;
  private magicMirrorLacyHalo: THREE.Mesh | null = null;
  private magicMirrorSparkles: Array<{ mesh: THREE.Mesh; ang: number; radX: number; radY: number; speed: number }> = [];
  private magicMirrorPeeGroup = new THREE.Group();
  private magicMirrorPeeSplash: THREE.Mesh | null = null;
  private magicMirrorPeeDrips: Array<{ mesh: THREE.Mesh; x: number; startY: number; phase: number }> = [];
  private magicMirrorGlow = 0;
  private magicMirrorLacyOpacity = 0;
  private magicMirrorPeeActive = false;
  private magicMirrorDripTimer = 0;
  private magicMirrorElapsed = 0;

  constructor() {
    this.scene.background = new THREE.Color(0xcdeaff);
    this.scene.fog = new THREE.Fog(0xdaf0ff, 26, 52);

    this.setupLighting();
    this.buildGardenGround();

    this.floorContainers[0].name = 'Floor_0_Container';
    this.floorContainers[1].name = 'Floor_1_Container';
    this.scene.add(this.floorContainers[0], this.floorContainers[1]);

    this.buildFloorSlabs();
    this.buildStaircase();

    this.floorContainers[0].add(this.walls.floorGroups[0]);
    this.floorContainers[1].add(this.walls.floorGroups[1]);

    // Invisible raycast planes for clicking floors cleanly
    this.floorPickPlanes = [
      this.createFloorPickPlane(0),
      this.createFloorPickPlane(1),
    ];

    // Build/Move Mode crisp 0.5m grid overlays
    this.buildGridOverlay = [
      this.createTileGridOverlay(0),
      this.createTileGridOverlay(1),
    ];
    this.floorContainers[0].add(this.buildGridOverlay[0]);
    this.floorContainers[1].add(this.buildGridOverlay[1]);

    // Click-to-move Sims ring indicator
    const ringGeo = new THREE.RingGeometry(0.16, 0.25, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    this.targetRing = new THREE.Mesh(ringGeo, ringMat);
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    this.navDebugGroup.visible = false;
    this.scene.add(this.navDebugGroup);

    // Pre-allocate Thor Mjölnir lightning bolts & expanding shockwave ring (lit via pooled vfxLightPrimary)!
    this.thorLightningGroup.name = 'Thor_LightningStormVFX';
    this.thorLightningGroup.visible = false;

    this.thorOriginGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.thorLightningGroup.add(this.thorOriginGlow);

    const shockGeo = new THREE.RingGeometry(0.24, 0.42, 32);
    shockGeo.rotateX(-Math.PI / 2);
    this.thorShockwaveRing = new THREE.Mesh(
      shockGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.thorLightningGroup.add(this.thorShockwaveRing);

    const SEGMENTS = 10;
    const outerMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const innerMat = new THREE.LineBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
    });
    for (let b = 0; b < 12; b++) {
      const outerPositions = new Float32Array(SEGMENTS * 3);
      const innerPositions = new Float32Array(SEGMENTS * 3);
      const outerGeo = new THREE.BufferGeometry();
      outerGeo.setAttribute('position', new THREE.BufferAttribute(outerPositions, 3));
      const innerGeo = new THREE.BufferGeometry();
      innerGeo.setAttribute('position', new THREE.BufferAttribute(innerPositions, 3));
      const outer = new THREE.Line(outerGeo, outerMat);
      const inner = new THREE.Line(innerGeo, innerMat);
      outer.frustumCulled = false;
      inner.frustumCulled = false;
      this.thorLightningGroup.add(outer, inner);
      this.thorBolts.push({ outer, inner, outerPositions, innerPositions });
    }
    this.scene.add(this.thorLightningGroup);

    // Outdoor garden flowers (pop-up yellow flowers & Rani's red roses!) + garden robin
    this.gardenFlowersGroup.name = 'Outdoor_GardenFlowers';
    this.scene.add(this.gardenFlowersGroup);

    this.gardenBird = buildGardenBirdMesh();
    this.gardenBird.visible = false;
    this.gardenBirdWingL = this.gardenBird.getObjectByName('BirdWingL') ?? null;
    this.gardenBirdWingR = this.gardenBird.getObjectByName('BirdWingR') ?? null;
    this.scene.add(this.gardenBird);

    this.gardenSquirrel = buildGardenSquirrelMesh();
    this.gardenSquirrel.visible = false;
    this.gardenSquirrelTail = this.gardenSquirrel.getObjectByName('SquirrelTail') ?? null;
    this.gardenSquirrelLegsF = this.gardenSquirrel.getObjectByName('SquirrelLegsFront') ?? null;
    this.gardenSquirrelLegsB = this.gardenSquirrel.getObjectByName('SquirrelLegsBack') ?? null;
    this.scene.add(this.gardenSquirrel);

    // Pre-allocate Goddess Rani's Olympus Golden Sunbeam + 28 Tossed 3D Rose & Flower Petals!
    this.olympusGroup.name = 'Olympus_GoldenVFX';
    this.olympusGroup.visible = false;

    const beamGeo = new THREE.CylinderGeometry(0.45, 1.35, 3.6, 24, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.olympusBeam = new THREE.Mesh(beamGeo, beamMat);
    this.olympusBeam.position.set(0, 1.8, 0);
    this.olympusGroup.add(this.olympusBeam);

    const floorRingGeo = new THREE.RingGeometry(0.75, 1.12, 36);
    floorRingGeo.rotateX(-Math.PI / 2);
    const floorRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.olympusFloorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    this.olympusFloorRing.position.set(0, 0.04, 0);
    this.olympusGroup.add(this.olympusFloorRing);

    const petalPalette = [0xe11d48, 0xf43f5e, 0xfacc15, 0xfde047, 0xfff1f2, 0xfb7185];
    const petalGeo = new THREE.SphereGeometry(0.048, 8, 6);
    petalGeo.scale(1.25, 0.24, 0.85);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: petalPalette[i % petalPalette.length],
        emissive: petalPalette[i % petalPalette.length],
        emissiveIntensity: 0.28,
        roughness: 0.45,
      });
      const mesh = new THREE.Mesh(petalGeo, mat);
      mesh.castShadow = false;
      this.olympusGroup.add(mesh);
      const ang = (i / 28) * Math.PI * 2;
      const rad = 0.28 + ((i * 37) % 10) * 0.085;
      this.olympusPetals.push({
        mesh,
        phase: (i / 28) % 1,
        speed: 0.52 + (i % 5) * 0.065,
        throwerIdx: i % 4,
        arcHeight: 1.05 + (i % 4) * 0.28,
        landOffsetX: Math.cos(ang) * rad,
        landOffsetZ: Math.sin(ang) * rad,
        spinX: 3.2 + (i % 3) * 1.4,
        spinY: 4.1 + (i % 4) * 1.1,
      });
    }
    this.scene.add(this.olympusGroup);

    // Pre-allocate Raja Speedster 3D Lightning Ribbon Trail & Sparks!
    this.rajaSpeedGroup.name = 'Raja_SpeedsterVFX';
    this.rajaSpeedGroup.visible = false;
    const TRAIL_PTS = 32;
    this.rajaTrailOuterPos = new Float32Array(TRAIL_PTS * 3);
    this.rajaTrailInnerPos = new Float32Array(TRAIL_PTS * 3);
    const rajaOuterGeo = new THREE.BufferGeometry();
    rajaOuterGeo.setAttribute('position', new THREE.BufferAttribute(this.rajaTrailOuterPos, 3));
    const rajaInnerGeo = new THREE.BufferGeometry();
    rajaInnerGeo.setAttribute('position', new THREE.BufferAttribute(this.rajaTrailInnerPos, 3));
    this.rajaTrailOuter = new THREE.Line(
      rajaOuterGeo,
      new THREE.LineBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      })
    );
    this.rajaTrailInner = new THREE.Line(
      rajaInnerGeo,
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      })
    );
    this.rajaTrailOuter.frustumCulled = false;
    this.rajaTrailInner.frustumCulled = false;
    this.rajaSpeedGroup.add(this.rajaTrailOuter, this.rajaTrailInner);
    const sparkGeo = new THREE.OctahedronGeometry(0.048, 0);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xfef08a : 0x38bdf8,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.rajaSpeedGroup.add(m);
      this.rajaSpeedSparks.push(m);
    }
    this.scene.add(this.rajaSpeedGroup);

    // Pre-allocate Billie Supreme Security Commander Holographic Shield Dome & Radar Sweep!
    this.billieShieldGroup.name = 'Billie_SecurityDomeVFX';
    this.billieShieldGroup.visible = false;
    const domeGeo = new THREE.SphereGeometry(2.15, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.billieShieldDome = new THREE.Mesh(
      domeGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const wireGeo = new THREE.IcosahedronGeometry(2.18, 2);
    this.billieShieldWire = new THREE.Mesh(
      wireGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const radarSectorGeo = new THREE.CircleGeometry(2.85, 24, 0, Math.PI * 0.28);
    radarSectorGeo.rotateX(-Math.PI / 2);
    this.billieRadarSweep = new THREE.Mesh(
      radarSectorGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const radarRingGeo = new THREE.RingGeometry(0.45, 0.58, 36);
    radarRingGeo.rotateX(-Math.PI / 2);
    this.billieRadarRing = new THREE.Mesh(
      radarRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.billieShieldGroup.add(
      this.billieShieldDome,
      this.billieShieldWire,
      this.billieRadarSweep,
      this.billieRadarRing
    );

    // Commander Billie Holographic Containment Cage Sphere + Tractor Beam Ray for capturing Ginger Intruder!
    this.billieCaptureCage = new THREE.Group();
    this.billieCaptureCage.name = 'Billie_ContainmentCage';
    this.billieCaptureCage.visible = false;
    const cageShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const cageWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.51, 1),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const cageRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.53, 0.018, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cageRing.rotation.x = Math.PI / 2;
    this.billieCaptureCage.add(cageShell, cageWire, cageRing);
    this.billieShieldGroup.add(this.billieCaptureCage);

    const beamCyl = new THREE.CylinderGeometry(0.14, 0.04, 1.0, 12, 1, true);
    this.billieTractorBeam = new THREE.Mesh(
      beamCyl,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.billieTractorBeam.visible = false;
    this.billieShieldGroup.add(this.billieTractorBeam);

    this.scene.add(this.billieShieldGroup);

    // Pre-allocate Super Milo 2m Aerial Flight Stardust Comet Ribbon & Launch Halo!
    this.miloFlightGroup.name = 'Milo_SuperFlightVFX';
    this.miloFlightGroup.visible = false;
    const FLIGHT_PTS = 28;
    this.miloFlightLinePos = new Float32Array(FLIGHT_PTS * 3);
    const flightGeo = new THREE.BufferGeometry();
    flightGeo.setAttribute('position', new THREE.BufferAttribute(this.miloFlightLinePos, 3));
    this.miloFlightLine = new THREE.Line(
      flightGeo,
      new THREE.LineBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      })
    );
    this.miloFlightLine.frustumCulled = false;
    this.miloFlightGroup.add(this.miloFlightLine);
    const starGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        starGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0x93c5fd : 0xffffff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.miloFlightGroup.add(m);
      this.miloFlightStars.push(m);
    }
    const launchRingGeo = new THREE.RingGeometry(0.5, 0.72, 32);
    launchRingGeo.rotateX(-Math.PI / 2);
    this.miloLaunchRing = new THREE.Mesh(
      launchRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.miloFlightGroup.add(this.miloLaunchRing);
    this.scene.add(this.miloFlightGroup);

    // Pre-allocate Super Milo Twin Crimson Heat-Vision Eye Lasers + Impact Flare!
    this.miloLaserGroup.name = 'Milo_LaserEyesVFX';
    this.miloLaserGroup.visible = false;
    const laserOuterGeo = new THREE.CylinderGeometry(0.036, 0.052, 1.0, 10, 1, true);
    const laserCoreGeo = new THREE.CylinderGeometry(0.014, 0.02, 1.0, 8, 1, true);
    const laserOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff1e42,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const laserCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff1f2,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.miloLaserBeamL = new THREE.Mesh(laserOuterGeo, laserOuterMat);
    this.miloLaserBeamR = new THREE.Mesh(laserOuterGeo, laserOuterMat);
    this.miloLaserCoreL = new THREE.Mesh(laserCoreGeo, laserCoreMat);
    this.miloLaserCoreR = new THREE.Mesh(laserCoreGeo, laserCoreMat);
    this.miloLaserImpactFlare = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 1),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.miloLaserGroup.add(
      this.miloLaserBeamL,
      this.miloLaserBeamR,
      this.miloLaserCoreL,
      this.miloLaserCoreR,
      this.miloLaserImpactFlare
    );
    this.scene.add(this.miloLaserGroup);

    // Pre-allocate Kandy Superhero One-Knee Slam Shockwave Blast!
    this.thorSlamGroup.name = 'Thor_SlamBlastVFX';
    this.thorSlamGroup.visible = false;
    const slamRingGeo = new THREE.RingGeometry(0.28, 0.62, 36);
    slamRingGeo.rotateX(-Math.PI / 2);
    this.thorSlamRing = new THREE.Mesh(
      slamRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.thorSlamGroup.add(this.thorSlamRing);
    const shardGeo = new THREE.OctahedronGeometry(0.075, 0);
    for (let i = 0; i < 10; i++) {
      const sh = new THREE.Mesh(
        shardGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xe0f2fe : 0xfacc15,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.thorSlamGroup.add(sh);
      this.thorSlamShards.push(sh);
    }
    this.scene.add(this.thorSlamGroup);

    // Pre-allocate Goddess Rani Royal Paw-Kiss Floating Pink/Gold Hearts Burst!
    this.pawKissGroup.name = 'PawKiss_HeartVFX';
    this.pawKissGroup.visible = false;
    const heartGeo = new THREE.OctahedronGeometry(0.062, 0);
    heartGeo.scale(1.1, 1.0, 0.55);
    const heartColors = [0xf43f8e, 0xfb7185, 0xfacc15, 0xf472b6, 0xfff1f2, 0xe11d48];
    for (let i = 0; i < 6; i++) {
      const hm = new THREE.Mesh(
        heartGeo,
        new THREE.MeshBasicMaterial({
          color: heartColors[i % heartColors.length],
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.pawKissGroup.add(hm);
      this.pawKissHearts.push(hm);
    }
    this.scene.add(this.pawKissGroup);

    // Pre-allocate Raja's 9 Small Stylized 3D Friction Flames STRICTLY on Living Room Pictures & Trading Card Displays!
    // (No blank walls or furniture — ordered cleanly along Raja's forward path so reverse run extinguishes 3 -> 2 -> 1 -> 0!)
    this.rajaFlamesGroup.name = 'Raja_FrictionFlamesVFX';
    this.rajaFlamesGroup.visible = false;

    const flameSpecs: Array<{ pos: [number, number, number]; stage: 1 | 2 | 3 }> = [
      // Stage 1: West Wall Kraven Comic Pictures & 3 Marvel Trading Card Display Cases
      { pos: [5.16, 1.56, 1.76], stage: 1 },  // West Wall — Kraven's Last Hunt Framed Comic Pictures
      { pos: [5.18, 0.88, 1.37], stage: 1 },  // West Wall — Moon Girl 5-Shelf Trading Card Display
      { pos: [5.18, 1.92, 1.08], stage: 1 },  // West Wall — Upper 39-Card Marvel Trading Card Display
      { pos: [5.18, 0.88, 0.55], stage: 1 },  // West Wall — Devil Dinosaur 5-Shelf Trading Card Display
      // Stage 2: North Stair Corner 2 Trading Card Display Cases
      { pos: [5.5, 1.24, 0.16], stage: 2 },   // North Stair Corner — Lower Autographed Trading Card Display
      { pos: [5.49, 2.08, 0.16], stage: 2 },  // North Stair Corner — Upper Parallel & ICONS Trading Card Display
      // Stage 3: North-East Living Room Pet Portrait Gallery Pictures
      { pos: [10.49, 2.12, 0.14], stage: 3 }, // NE Gallery — Raja Close-Up Portrait Picture
      { pos: [10.97, 1.54, 0.14], stage: 3 }, // NE Gallery — Multi-Cat Photo Collage Picture
      { pos: [11.52, 2.08, 0.14], stage: 3 }, // NE Gallery — Queen Rani in Grass Portrait Picture
    ];

    const outerFlameGeo = new THREE.ConeGeometry(0.115, 0.34, 7);
    const midFlameGeo = new THREE.ConeGeometry(0.075, 0.24, 6);
    const coreFlameGeo = new THREE.ConeGeometry(0.042, 0.14, 5);
    const emberGeo = new THREE.OctahedronGeometry(0.028, 0);
    const steamGeo = new THREE.SphereGeometry(0.085, 8, 8);

    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const midFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    flameSpecs.forEach((spec, idx) => {
      const grp = new THREE.Group();
      grp.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);

      const outer = new THREE.Mesh(outerFlameGeo, outerFlameMat);
      outer.position.y = 0.16;
      const mid = new THREE.Mesh(midFlameGeo, midFlameMat);
      mid.position.set(0.015, 0.12, 0.01);
      const core = new THREE.Mesh(coreFlameGeo, coreFlameMat);
      core.position.y = 0.075;
      const ember = new THREE.Mesh(emberGeo, midFlameMat);
      ember.position.y = 0.32;
      const steam = new THREE.Mesh(
        steamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      steam.visible = false;

      grp.add(outer, mid, core, ember, steam);
      grp.visible = false;
      this.rajaFlamesGroup.add(grp);
      this.rajaFlameClusters.push({
        group: grp,
        outer,
        mid,
        core,
        ember,
        steam,
        stage: spec.stage,
        lit: false,
        steamTimer: 0,
        phase: idx * 0.93,
        basePos: new THREE.Vector3(spec.pos[0], spec.pos[1], spec.pos[2]),
      });
    });
    this.scene.add(this.rajaFlamesGroup);

    // Pre-allocate Kandy Bathroom & Kitchen 3D Water Streams, Soap Bubbles, Pee Stream & Toilet Flush Swirl!
    const waterStreamMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const splashRingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 1. Bathroom Sink Running Tap Stream + Rising Iridescent Soap Bubbles
    this.bathTapGroup.name = 'Bathroom_RunningTapVFX';
    this.bathTapGroup.visible = false;
    const bathStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0115, 0.125, 10),
      waterStreamMat
    );
    bathStream.position.set(-0.04, 0.92, -0.14);
    this.bathTapStream = bathStream;
    const bathSplash = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.036, 16), splashRingMat);
    bathSplash.rotation.x = -Math.PI / 2;
    bathSplash.position.set(-0.04, 0.875, -0.14);
    this.bathTapSplash = bathSplash;
    this.bathTapGroup.add(bathStream, bathSplash);

    const bubbleGeo = new THREE.SphereGeometry(0.018, 10, 8);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(
        bubbleGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xe0f2fe : 0xf5d0fe,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        })
      );
      b.position.set(-0.04, 0.93, -0.14);
      this.bathTapGroup.add(b);
      this.bathSoapBubbles.push(b);
    }
    this.scene.add(this.bathTapGroup);

    // 2. Kitchen Sink Swan-Neck Running Tap Stream Pouring Into Kettle!
    this.kitchenTapGroup.name = 'Kitchen_RunningTapVFX';
    this.kitchenTapGroup.visible = false;
    const kitStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.013, 0.24, 10),
      waterStreamMat
    );
    kitStream.position.set(-0.05, 1.03, 0.3);
    this.kitchenTapStream = kitStream;
    const kitSplash = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.042, 16), splashRingMat);
    kitSplash.rotation.x = -Math.PI / 2;
    kitSplash.position.set(-0.05, 0.92, 0.3);
    this.kitchenTapSplash = kitSplash;
    this.kitchenTapGroup.add(kitStream, kitSplash);
    this.scene.add(this.kitchenTapGroup);

    // 3. Standing Toilet 3-Second Arched Golden Stream Into Bowl!
    this.peeStreamGroup.name = 'Toilet_PeeStreamVFX';
    this.peeStreamGroup.visible = false;
    const peeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.47, 0.74, 0),
      new THREE.Vector3(0.32, 0.71, 0),
      new THREE.Vector3(0.16, 0.6, 0),
      new THREE.Vector3(0.03, 0.43, 0),
    ]);
    const peeTube = new THREE.Mesh(
      new THREE.TubeGeometry(peeCurve, 18, 0.0085, 8, false),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    const peeSplash = new THREE.Mesh(
      new THREE.RingGeometry(0.014, 0.048, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    peeSplash.rotation.x = -Math.PI / 2;
    peeSplash.position.set(0.03, 0.44, 0);
    this.peeStreamSplash = peeSplash;
    this.peeStreamGroup.add(peeTube, peeSplash);
    this.scene.add(this.peeStreamGroup);

    // 4. Toilet Flush Swirling Water Vortex Disc Inside Bowl!
    this.toiletFlushGroup.name = 'Toilet_FlushSwirlVFX';
    this.toiletFlushGroup.visible = false;
    const vortex = new THREE.Mesh(
      new THREE.RingGeometry(0.025, 0.13, 20),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    vortex.rotation.x = -Math.PI / 2;
    vortex.position.set(0.03, 0.442, 0);
    const innerSwirl = new THREE.Mesh(
      new THREE.RingGeometry(0.015, 0.068, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    innerSwirl.rotation.x = -Math.PI / 2;
    innerSwirl.position.set(0.03, 0.445, 0);
    this.toiletFlushVortex = vortex;
    this.toiletFlushGroup.add(vortex, innerSwirl);
    this.scene.add(this.toiletFlushGroup);

    // 5. Kandy Water Spray Bottle Sparkling Mist Droplets Cone (for gently correcting cheeky Milo!)
    this.waterSprayGroup.name = 'Kandy_WaterSprayVFX';
    this.waterSprayGroup.visible = false;
    const sprayDropGeo = new THREE.SphereGeometry(0.022, 8, 8);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        sprayDropGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xf0f9ff : 0x7dd3fc,
          transparent: true,
          opacity: 0.84,
          depthWrite: false,
        })
      );
      this.waterSprayGroup.add(m);
      const ang = (i / 16) * Math.PI * 2;
      const rad = 0.06 + (i % 4) * 0.048;
      this.waterSprayDrops.push({
        mesh: m,
        spreadX: Math.cos(ang) * rad,
        spreadY: Math.sin(ang) * rad * 0.85,
        phaseOffset: (i % 8) * 0.09,
      });
    }
    this.scene.add(this.waterSprayGroup);

    // 6. Raja Bathroom Toilet-Paper Unravel 3D Ribbon & Fluttering Tissue Scraps VFX!
    this.tpMessGroup.name = 'Raja_BathroomTPMessVFX';
    this.tpMessGroup.visible = false;
    const tpMat = new THREE.MeshStandardMaterial({
      color: 0xfbfbfa,
      roughness: 0.92,
      metalness: 0.01,
      side: THREE.DoubleSide,
    });
    // Vertical ribbon cascading down from the South-wall chrome toilet roll holder (0.72, FLOOR_HEIGHT+0.72, 4.91)
    const cascade = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.72, 0.008), tpMat);
    cascade.position.set(0.74, FLOOR_HEIGHT + 0.36, 4.86);
    cascade.rotation.x = -0.18;
    this.tpCascadeStrip = cascade;
    this.tpMessGroup.add(cascade);

    // 10 sequential wavy white floor sheets snaking across the Bathroom floor as Raja unravels!
    const ribbonPoints: Array<[number, number, number]> = [
      [0.82, 4.74, 0.25],
      [1.04, 4.64, 0.42],
      [1.26, 4.5, 0.52],
      [1.48, 4.34, 0.35],
      [1.68, 4.18, 0.15],
      [1.86, 4.02, -0.25],
      [2.02, 3.82, -0.58],
      [2.08, 3.58, -0.95],
      [1.94, 3.38, -1.45],
      [1.72, 3.28, -1.95],
    ];
    const sheetGeo = new THREE.BoxGeometry(0.125, 0.007, 0.27);
    for (let i = 0; i < ribbonPoints.length; i++) {
      const [rx, rz, ry] = ribbonPoints[i];
      const sh = new THREE.Mesh(sheetGeo, tpMat);
      sh.position.set(rx, FLOOR_HEIGHT + 0.012 + (i % 2) * 0.004, rz);
      sh.rotation.set((i % 2 === 0 ? 1 : -1) * 0.03, ry, 0);
      sh.visible = false;
      this.tpMessGroup.add(sh);
      this.tpFloorSheets.push(sh);
    }

    // 14 fluttering shredded white tissue confetti scraps!
    const scrapGeo = new THREE.BoxGeometry(0.088, 0.006, 0.072);
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rad = 0.24 + (i % 4) * 0.2;
      const restX = 1.48 + Math.cos(ang) * rad;
      const restZ = 4.05 + Math.sin(ang) * rad;
      const sc = new THREE.Mesh(scrapGeo, tpMat);
      sc.position.set(restX, FLOOR_HEIGHT + 0.014, restZ);
      sc.rotation.y = ang;
      this.tpMessGroup.add(sc);
      this.tpScraps.push({ mesh: sc, restX, restZ, phase: i * 0.67, rotY: ang });
    }
    this.scene.add(this.tpMessGroup);

    // 7. Raja Glowing Red Laser Pointer Dot + Additive Halo + Faint Red Aiming Beam VFX!
    this.redLaserGroup.name = 'Raja_RedLaserDotVFX';
    this.redLaserGroup.visible = false;
    const dotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff1e38 })
    );
    const haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.036, 0.095, 22),
      new THREE.MeshBasicMaterial({
        color: 0xff2244,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    haloMesh.rotation.x = -Math.PI / 2;
    const redLaserBeamGeo = new THREE.BufferGeometry();
    redLaserBeamGeo.setAttribute('position', new THREE.BufferAttribute(this.redLaserBeamPos, 3));
    const beamLine = new THREE.Line(
      redLaserBeamGeo,
      new THREE.LineBasicMaterial({
        color: 0xff2244,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
      })
    );
    beamLine.frustumCulled = false;
    this.redLaserDot = dotMesh;
    this.redLaserHalo = haloMesh;
    this.redLaserBeam = beamLine;
    this.redLaserGroup.add(dotMesh, haloMesh, beamLine);
    this.scene.add(this.redLaserGroup);

    // 8. Queen Rani Enchanted Magic Bathroom Mirror VFX (Violet/Gold Glow + High-Detail Lacy Face + Mirror Pee Stream!)
    this.magicMirrorGroup.name = 'Rani_MagicMirrorVFX';
    this.magicMirrorGroup.visible = false;

    const mirrorX = -0.11;
    const mirrorY = 1.47;
    const mirrorZ = -0.376; // 1.1cm proud of bathroom_sink mirror glass (-0.387) — zero z-fighting!

    // Enchanted shimmering mystic backdrop over the mirror glass
    const backdropMat = new THREE.MeshBasicMaterial({
      color: 0x3b1d6e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), backdropMat);
    backdrop.name = 'MagicMirror_GlowBackdrop';
    backdrop.position.set(mirrorX, mirrorY, mirrorZ);
    this.magicMirrorBackdrop = backdrop;
    this.magicMirrorGroup.add(backdrop);

    // Glowing enchanted gold-lavender mirror perimeter border bars
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xe9d5ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const borderSpecs: Array<[number, number, number, number]> = [
      [0.98, 0.032, mirrorX, mirrorY + 0.575], // Top
      [0.98, 0.032, mirrorX, mirrorY - 0.575], // Bottom
      [0.032, 1.18, mirrorX - 0.475, mirrorY], // Left
      [0.032, 1.18, mirrorX + 0.475, mirrorY], // Right
    ];
    for (const [bw, bh, bx, by] of borderSpecs) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), borderMat.clone());
      bar.position.set(bx, by, mirrorZ + 0.004);
      this.magicMirrorGroup.add(bar);
      this.magicMirrorBorderBars.push(bar);
    }

    // Soft golden radiant beauty halo directly behind Lacy's glowing face
    const lacyHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lacyHalo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), lacyHaloMat);
    lacyHalo.position.set(mirrorX, mirrorY + 0.02, mirrorZ + 0.005);
    this.magicMirrorLacyHalo = lacyHalo;
    this.magicMirrorGroup.add(lacyHalo);

    // Lazy-load 1.09 MB Lacey mirror portrait on first Magic Mirror activation (saves boot download & GPU texture!)
    const lacyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const lacyPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.06), lacyMat);
    lacyPlane.name = 'MagicMirror_LacyFace';
    lacyPlane.position.set(mirrorX, mirrorY, mirrorZ + 0.01);
    this.magicMirrorLacyPlane = lacyPlane;
    this.magicMirrorGroup.add(lacyPlane);

    // 14 twinkling fairy-tale beauty sparkles orbiting around the enchanted mirror & Lacy's face!
    const mSparkGeo = new THREE.OctahedronGeometry(0.026, 0);
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Mesh(
        mSparkGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? 0xfde047 : 0xe879f9,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set(mirrorX, mirrorY, mirrorZ + 0.025);
      this.magicMirrorGroup.add(sp);
      this.magicMirrorSparkles.push({
        mesh: sp,
        ang: (i / 14) * Math.PI * 2,
        radX: 0.32 + (i % 3) * 0.08,
        radY: 0.38 + (i % 4) * 0.075,
        speed: 1.05 + (i % 3) * 0.38,
      });
    }

    // Rani's outraged arched golden pee spray directly onto the mirror glass + sliding droplets!
    this.magicMirrorPeeGroup.name = 'Rani_MirrorPeeVFX';
    this.magicMirrorPeeGroup.visible = false;
    const mirrorPeeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 1.05, -0.02),
      new THREE.Vector3(-0.09, 1.15, -0.14),
      new THREE.Vector3(-0.1, 1.18, -0.26),
      new THREE.Vector3(mirrorX, 1.13, mirrorZ + 0.015),
    ]);
    const mirrorPeeTube = new THREE.Mesh(
      new THREE.TubeGeometry(mirrorPeeCurve, 16, 0.0085, 8, false),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      })
    );
    const mirrorPeeSplash = new THREE.Mesh(
      new THREE.RingGeometry(0.014, 0.052, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mirrorPeeSplash.position.set(mirrorX, 1.13, mirrorZ + 0.018);
    this.magicMirrorPeeSplash = mirrorPeeSplash;
    this.magicMirrorPeeGroup.add(mirrorPeeTube, mirrorPeeSplash);
    this.magicMirrorGroup.add(this.magicMirrorPeeGroup);

    // 4 glistening golden droplets sliding downward on the mirror glass!
    const dripGeo = new THREE.SphereGeometry(0.016, 8, 8);
    dripGeo.scale(0.85, 1.45, 0.5);
    for (let i = 0; i < 4; i++) {
      const dr = new THREE.Mesh(
        dripGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const dx = mirrorX + (i - 1.5) * 0.065;
      const startY = 1.14 - (i % 2) * 0.03;
      dr.position.set(dx, startY, mirrorZ + 0.019);
      dr.visible = false;
      this.magicMirrorGroup.add(dr);
      this.magicMirrorPeeDrips.push({ mesh: dr, x: dx, startY, phase: i * 0.25 });
    }

    this.scene.add(this.magicMirrorGroup);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x84a57e, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4df, 1.35);
    sun.position.set(16, 22, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    const d = 13;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Gentle warm interior fill lights so both floors glow cosily
    const livingFill = new THREE.PointLight(0xffe7c2, 0.55, 11);
    livingFill.position.set(8.5, 2.4, 3.8);
    this.scene.add(livingFill);

    const bedroomFill = new THREE.PointLight(0xfff0d9, 0.5, 11);
    bedroomFill.position.set(8.2, 5.4, 3.5);
    this.scene.add(bedroomFill);

    // Fixed always-visible 2-light VFX pool (dialed to intensity=0 when unused -> zero GLSL recompilations!)
    this.vfxLightPrimary = new THREE.PointLight(0x7dd3fc, 0, 14, 1.35);
    this.vfxLightPrimary.name = 'PooledVfxLight_Primary';
    this.scene.add(this.vfxLightPrimary);

    this.vfxLightSecondary = new THREE.PointLight(0x2563eb, 0, 12, 1.4);
    this.vfxLightSecondary.name = 'PooledVfxLight_Secondary';
    this.scene.add(this.vfxLightSecondary);
  }

  private buildGardenGround(): void {
    const worldW = GRID_WIDTH * TILE_SIZE;
    const worldD = GRID_DEPTH * TILE_SIZE;

    // Lush stylized lawn base
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(16.5, 17.5, 0.3, 40),
      new THREE.MeshStandardMaterial({ color: 0x7cb96b, roughness: 0.95 })
    );
    grass.position.set(worldW / 2, -0.26, worldD / 2);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // True L-shaped foundation plinth under Left Wing (X:0..10, Z:0..10) + Right Wing (X:10..25, Z:0..14)
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.9 });
    const plinthLeft = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.24, 5.45), plinthMat);
    plinthLeft.position.set(2.55, -0.13, 2.5);
    plinthLeft.receiveShadow = true;
    const plinthRight = new THREE.Mesh(new THREE.BoxGeometry(7.95, 0.24, 7.45), plinthMat);
    plinthRight.position.set(8.75, -0.13, 3.5);
    plinthRight.receiveShadow = true;
    this.scene.add(plinthLeft, plinthRight);

    // Outdoor Back Patio tucked neatly into the L-shaped back recess (X: 0..10, Z: 10..14)
    // directly outside the South Kitchen Back Door (Z=10, X: 6..8)!
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(4.75, 0.08, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xc9b9a3, roughness: 0.88 })
    );
    patio.position.set(2.42, -0.08, 6.02);
    patio.receiveShadow = true;
    this.scene.add(patio);

    // East Front garden stepping stones leading out from the "KANDY" Front Door (X=25, Z: 1..3 -> z=1.0m)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 1.15), stoneMat);
      stone.position.set(worldW + 0.58 + i * 0.65, -0.07, 1.0);
      stone.receiveShadow = true;
      this.scene.add(stone);
    }

    // Cute cartoon garden hedges & bushes flanking the L-shaped dollhouse
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x4b8f4c, roughness: 0.9 });
    const bushSpots: Array<[number, number, number]> = [
      [-1.3, 0.4, 1.1],
      [-1.4, 0.35, 4.3],
      [worldW + 1.2, 0.42, 3.8],
      [worldW + 1.1, 0.36, 6.2],
      [1.2, 0.38, worldD + 1.05],
    ];
    for (const [bx, by, bz] of bushSpots) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), bushMat);
      bush.scale.set(1.15, 0.82, 1.0);
      bush.position.set(bx, by - 0.1, bz);
      bush.castShadow = true;
      bush.receiveShadow = true;
      this.scene.add(bush);
    }
  }

  private buildFloorSlabs(): void {
    const st = STAIRCASE.footprint;

    const makeZoneMat = (zone: RoomZone, wTiles?: number, hTiles?: number) => {
      const tex = createFloorPatternTexture(zone, wTiles, hTiles);
      const roughness =
        zone.floorPattern === 'slate_herringbone'
          ? 0.54
          : zone.floorPattern === 'oak_strip'
            ? 0.58
            : zone.floorPattern === 'bath_stripe'
              ? 0.46
              : zone.floorPattern === 'brown_carpet'
                ? 0.94
                : 0.82;
      return new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness,
        metalness:
          zone.floorPattern === 'slate_herringbone'
            ? 0.06
            : zone.floorPattern === 'bath_stripe'
              ? 0.04
              : zone.floorPattern === 'brown_carpet'
                ? 0.0
                : 0.02,
      });
    };

    for (const zone of ROOM_ZONES) {
      const yTop = zone.floor * FLOOR_HEIGHT;

      // On Floor 1 Landing (X: 10..17, Z: 0..4), carve cleanly around the
      // stairwell opening (X: 10..15, Z: 0..2) so the cutout is physically open!
      if (zone.floor === 1 && zone.id === 'landing') {
        const subRects = [
          // Wide 1.0m top landing strip east of stairwell: X 15..17, Z 0..2
          {
            x: st.x + st.w,
            z: zone.z,
            w: zone.x + zone.w - (st.x + st.w),
            h: st.h,
          },
          // South landing hallway connecting Bathroom, Top Landing & Bedroom 2: X 10..17, Z 2..4
          {
            x: zone.x,
            z: st.z + st.h,
            w: zone.w,
            h: zone.z + zone.h - (st.z + st.h),
          },
        ];
        for (const r of subRects) {
          this.addFloorSlabPiece(
            zone.floor,
            r.x,
            r.z,
            r.w,
            r.h,
            yTop,
            makeZoneMat(zone, r.w, r.h)
          );
        }
      } else {
        this.addFloorSlabPiece(
          zone.floor,
          zone.x,
          zone.z,
          zone.w,
          zone.h,
          yTop,
          makeZoneMat(zone)
        );
      }
    }
  }

  private addFloorSlabPiece(
    floor: FloorIndex,
    x: number,
    z: number,
    w: number,
    h: number,
    yTop: number,
    topMat: THREE.Material
  ): void {
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xc2b29e, roughness: 0.9 });
    const geo = new THREE.BoxGeometry(w * TILE_SIZE, SLAB_THICKNESS, h * TILE_SIZE);
    const mesh = new THREE.Mesh(geo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    mesh.position.set(
      (x + w / 2) * TILE_SIZE,
      yTop - SLAB_THICKNESS / 2,
      (z + h / 2) * TILE_SIZE
    );
    mesh.receiveShadow = true;
    mesh.castShadow = floor === 1;
    this.floorContainers[floor].add(mesh);
  }

  /**
   * Builds Kandy's signature Left-to-Right (West -> East) open-underneath staircase:
   * - Plush brown carpeted steps & 2 angled bottom-left winder steps (5 tiles = 2.5m run)
   * - Crisp white painted square newel post with flat cap & lower side panel
   * - Three bold parallel white diagonal bars (outer stringer + middle rail + top handrail)
   * - Smooth sloped white soffit leaving the floor & wall TV space open underneath!
   */
  private buildStaircase(): void {
    const stairGroup = new THREE.Group();
    stairGroup.name = 'Working_Staircase';

    const st = STAIRCASE.footprint;
    const leftX = st.x * TILE_SIZE; // x = 5.0m (flush with Kitchen divider wall)
    const rightX = (st.x + st.w) * TILE_SIZE; // x = 7.5m (meets wide 1.0m top landing)
    const width = st.h * TILE_SIZE; // 1.0m depth (z: 0.0 -> 1.0m)
    const centerZ = (st.z + st.h / 2) * TILE_SIZE; // z = 0.5m
    const frontZ = (st.z + st.h) * TILE_SIZE; // z = 1.0m (Living Room facing side)

    const carpetTex = createBrownCarpetTexture(2, 2);
    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, // Full texture brightness so warm taupe-brown reads clearly!
      map: carpetTex,
      roughness: 0.94,
    });
    const carpetDarkMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfc6,
      map: carpetTex,
      roughness: 0.96,
    });
    const whitePaintMat = new THREE.MeshStandardMaterial({
      color: 0xf4f3ef,
      roughness: 0.52,
      metalness: 0.02,
    });

    // 1. Bottom-left 2 carpeted winder turn steps (0.72m wide, matching climbWaypoints!)
    const winderW = 0.72;
    // Winder Step 1 (bottom entry pad facing South into Living Room)
    const winder1 = new THREE.Mesh(
      new THREE.BoxGeometry(winderW, 0.24, width + 0.06),
      carpetMat
    );
    winder1.position.set(leftX + winderW / 2, 0.12, centerZ + 0.03);
    winder1.castShadow = true;
    winder1.receiveShadow = true;
    stairGroup.add(winder1);

    // Winder Step 2 (upper corner angled turn step)
    const winder2 = new THREE.Mesh(
      new THREE.BoxGeometry(winderW, 0.24, width * 0.62),
      carpetMat
    );
    winder2.position.set(leftX + winderW / 2, 0.36, 0.33);
    winder2.castShadow = true;
    winder2.receiveShadow = true;
    stairGroup.add(winder2);

    // Angled diagonal winder nose strip for authentic curved-turn feel
    const winderDiag = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.235, 0.26),
      carpetDarkMat
    );
    winderDiag.position.set(leftX + winderW * 0.56, 0.358, 0.64);
    winderDiag.rotation.y = 0.55;
    stairGroup.add(winderDiag);

    // Small crisp white side enclosure panel right under the newel post (just like photo!)
    const basePanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.72, 0.06),
      whitePaintMat
    );
    basePanel.position.set(leftX + winderW + 0.09, 0.36, frontZ - 0.04);
    basePanel.castShadow = true;
    basePanel.receiveShadow = true;
    stairGroup.add(basePanel);

    // 2. Main Open-Underneath Flight (10 brown-carpeted steps rising Left -> Right)
    const flightStartX = leftX + winderW; // x = 5.72m
    const flightRun = rightX - flightStartX; // 1.78m
    const flightStartY = 0.48;
    const flightRise = FLOOR_HEIGHT - flightStartY; // 2.52m
    const mainSteps = STAIRCASE.stepCount - 2; // 10 steps
    const stepRun = flightRun / mainSteps;
    const stepRise = flightRise / mainSteps;

    for (let i = 0; i < mainSteps; i++) {
      const treadY = flightStartY + (i + 1) * stepRise;
      const xCenter = flightStartX + (i + 0.5) * stepRun;

      // Plush brown carpeted tread & riser step block (OPEN underneath — does not touch y=0!)
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(stepRun + 0.03, 0.065, width - 0.08),
        carpetMat
      );
      tread.position.set(xCenter, treadY - 0.03, centerZ);
      tread.castShadow = true;
      tread.receiveShadow = true;
      stairGroup.add(tread);

      const riser = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, stepRise + 0.03, width - 0.08),
        carpetDarkMat
      );
      riser.position.set(xCenter - stepRun / 2 + 0.02, treadY - stepRise / 2, centerZ);
      riser.castShadow = true;
      riser.receiveShadow = true;
      stairGroup.add(riser);
    }

    // 3. Smooth Sloped White Painted Underside Soffit (leaving floor & TV open beneath!)
    const slopeLen = Math.hypot(flightRun, flightRise);
    const slopeAngle = Math.atan2(flightRise, flightRun); // positive angle rising Left -> Right!
    const midFlightX = (flightStartX + rightX) / 2;
    const midFlightY = (flightStartY + FLOOR_HEIGHT) / 2;

    const soffit = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen + 0.16, 0.16, width - 0.06),
      whitePaintMat
    );
    soffit.position.set(midFlightX, midFlightY - 0.16, centerZ);
    soffit.rotation.z = slopeAngle;
    soffit.castShadow = true;
    soffit.receiveShadow = true;
    stairGroup.add(soffit);

    // 4. Crisp White Square Newel Post + Flat Cap at Bottom-Left of Flight
    const newelX = flightStartX - 0.02;
    const newelH = 1.66;
    const newel = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, newelH, 0.095),
      whitePaintMat
    );
    newel.position.set(newelX, newelH / 2, frontZ - 0.045);
    newel.castShadow = true;
    newel.receiveShadow = true;
    stairGroup.add(newel);

    const newelCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.032, 0.14),
      whitePaintMat
    );
    newelCap.position.set(newelX, newelH + 0.016, frontZ - 0.045);
    newelCap.castShadow = true;
    stairGroup.add(newelCap);

    // 5. Iconic 3 Bold Parallel White Diagonal Bars — each trimmed cleanly FLUSH at the ceiling (y = 2.86m) just like the photo!
    const slopeTan = flightRise / flightRun;
    const ceilingY = FLOOR_HEIGHT - SLAB_THICKNESS; // 2.82m (underside of Floor 1 slab)
    const railSpecs = [
      { yStart: 0.56, yEnd: ceilingY + 0.08, height: 0.26, depth: 0.058 }, // Wide outer white stringer
      { yStart: 1.04, yEnd: ceilingY + 0.02, height: 0.12, depth: 0.048 }, // Middle parallel white rail
      { yStart: 1.48, yEnd: ceilingY + 0.02, height: 0.11, depth: 0.068 }, // Top white handrail
    ];
    for (const r of railSpecs) {
      const xStart = newelX;
      const xEnd = xStart + (r.yEnd - r.yStart) / slopeTan;
      const barLen = Math.hypot(xEnd - xStart, r.yEnd - r.yStart);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(barLen, r.height, r.depth),
        whitePaintMat
      );
      bar.position.set(
        (xStart + xEnd) / 2,
        (r.yStart + r.yEnd) / 2,
        frontZ - 0.045
      );
      bar.rotation.z = slopeAngle;
      bar.castShadow = true;
      bar.receiveShadow = true;
      stairGroup.add(bar);
    }

    // Add stairs to Floor 0 container (visible in Downstairs & Full Cutaway)
    this.floorContainers[0].add(stairGroup);

    // 6. Matching Crisp White Modern Upstairs Balustrade around Stairwell Opening (Floor 1)
    const balustrade = new THREE.Group();
    const totalLen = st.w * TILE_SIZE; // 3.0m
    // Top + mid horizontal white rails along south edge of cutout (matching downstairs modern bars!)
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.06, 0.08, 0.07),
      whitePaintMat
    );
    topRail.position.set(leftX + totalLen / 2, FLOOR_HEIGHT + 0.84, frontZ);
    topRail.castShadow = true;
    balustrade.add(topRail);

    const midRail = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.04, 0.08, 0.05),
      whitePaintMat
    );
    midRail.position.set(leftX + totalLen / 2, FLOOR_HEIGHT + 0.46, frontZ);
    balustrade.add(midRail);

    const baseCurb = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.06, 0.12, 0.06),
      whitePaintMat
    );
    baseCurb.position.set(leftX + totalLen / 2, FLOOR_HEIGHT + 0.06, frontZ);
    balustrade.add(baseCurb);

    // End square newel posts on Floor 1 landing
    for (const px of [leftX + 0.05, rightX]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.9, 0.09), whitePaintMat);
      post.position.set(px, FLOOR_HEIGHT + 0.45, frontZ);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.13), whitePaintMat);
      cap.position.set(px, FLOOR_HEIGHT + 0.915, frontZ);
      balustrade.add(post, cap);
    }
    this.floorContainers[1].add(balustrade);
  }

  private createFloorPickPlane(floor: FloorIndex): THREE.Mesh {
    const w = GRID_WIDTH * TILE_SIZE;
    const d = GRID_DEPTH * TILE_SIZE;
    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(w / 2, floor * FLOOR_HEIGHT + 0.01, d / 2);
    mesh.userData = { floorPickPlane: floor };
    this.scene.add(mesh);
    return mesh;
  }

  private createTileGridOverlay(floor: FloorIndex): THREE.LineSegments {
    // Build a crisp emerald L-shaped 0.5m line grid matching ONLY the indoor house tiles!
    const st = STAIRCASE.footprint;
    const isGridTile = (x: number, z: number): boolean => {
      if (!isInsideHouse(x, z)) return false;
      if (
        floor === 1 &&
        x >= st.x &&
        x < st.x + st.w &&
        z >= st.z &&
        z < st.z + st.h
      ) {
        return false; // Keep stairwell opening cutout free of floor grid lines
      }
      return true;
    };

    const pts: number[] = [];
    for (let z = 0; z < GRID_DEPTH; z++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (!isGridTile(x, z)) continue;
        const x0 = x * TILE_SIZE;
        const x1 = (x + 1) * TILE_SIZE;
        const z0 = z * TILE_SIZE;
        const z1 = (z + 1) * TILE_SIZE;
        pts.push(x0, 0, z0, x1, 0, z0);
        pts.push(x0, 0, z0, x0, 0, z1);
        if (!isGridTile(x + 1, z)) pts.push(x1, 0, z0, x1, 0, z1);
        if (!isGridTile(x, z + 1)) pts.push(x0, 0, z1, x1, 0, z1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
    });
    const grid = new THREE.LineSegments(geo, mat);
    grid.position.set(0, floor * FLOOR_HEIGHT + 0.025, 0);
    grid.visible = false;
    return grid;
  }

  setBuildGridVisible(visible: boolean): void {
    this.buildGridOverlay[0].visible = visible;
    this.buildGridOverlay[1].visible = visible && this.floorMode !== 'downstairs';
  }

  setFloorMode(mode: FloorViewMode): void {
    this.floorMode = mode;
    const showF0 = true; // Floor 0 remains visible beneath Floor 1 in Upstairs view (Sims style)
    const showF1 = mode !== 'downstairs';

    this.floorContainers[0].visible = showF0;
    this.floorContainers[1].visible = showF1;
    this.walls.setFloorVisibility(showF0, showF1);

    this.floorPickPlanes[0].visible = true;
    this.floorPickPlanes[1].visible = showF1;
  }

  getFloorMode(): FloorViewMode {
    return this.floorMode;
  }

  setWallMode(mode: WallCutawayMode): void {
    this.walls.mode = mode;
  }

  getWallMode(): WallCutawayMode {
    return this.walls.mode;
  }

  setDoorOpen(which: 'front' | 'back', open: boolean): void {
    this.walls.setDoorOpen(which, open);
  }

  setCatFlapOpen(dir: -1 | 0 | 1): void {
    this.walls.setCatFlapOpen(dir);
  }

  /**
   * Pops up a cute 3D yellow flower (Raja/Billie), small red rose (Queen Rani), or
   * red-and-white striped candy stick (Milo!) right on the green grass lawn (`y = -0.11m`)!
   */
  spawnGardenFlower(kind: GardenFlowerKind, x: number, z: number): void {
    const mesh =
      kind === 'red_rose'
        ? buildRedRoseFlowerMesh()
        : kind === 'candy_stick'
          ? buildGardenCandyStickMesh()
          : buildYellowGardenFlowerMesh();
    mesh.position.set(x, -0.11, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.01);
    this.gardenFlowersGroup.add(mesh);
    this.gardenFlowers.push({ mesh, age: 0, kind });

    // Generous meadow cap of 64 lawn flowers & roses so blooms noticeably accumulate over time!
    while (this.gardenFlowers.length > 64) {
      const oldest = this.gardenFlowers.shift();
      if (oldest) {
        this.gardenFlowersGroup.remove(oldest.mesh);
        disposeObject3D(oldest.mesh);
      }
    }
  }

  clearGardenFlowers(): void {
    for (const f of this.gardenFlowers) {
      this.gardenFlowersGroup.remove(f.mesh);
      disposeObject3D(f.mesh);
    }
    this.gardenFlowers = [];
  }

  /** Updates the 3D outdoor garden robin chased by cats across the green grass! */
  setGardenBirdState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw = 0,
    flapping = false
  ): void {
    this.gardenBird.visible = active;
    this.gardenBirdFlapping = flapping;
    if (active && pos) {
      this.gardenBird.position.set(pos.x, pos.y, pos.z);
      this.gardenBird.rotation.y = yaw;
    }
  }

  /** Updates the 3D cheeky outdoor garden squirrel chased by cats across the green grass! */
  setGardenSquirrelState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw = 0,
    bounding = false
  ): void {
    this.gardenSquirrel.visible = active;
    this.gardenSquirrelBounding = bounding;
    if (active && pos) {
      this.gardenSquirrel.position.set(pos.x, pos.y, pos.z);
      this.gardenSquirrel.rotation.y = yaw;
    }
  }

  /** Updates Officer Billie's pooled Police Halo red/blue strobe PointLight (zero shader recompiles!). */
  setPoliceLightState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    blueHot?: boolean
  ): void {
    this.policeLightActive = active;
    if (pos) {
      this.policeLightPos.set(pos.x, pos.y + 0.52, pos.z);
    }
    if (blueHot !== undefined) {
      this.policeLightBlueHot = blueHot;
    }
  }

  /**
   * Activates or stops the room-wide 3D electric lightning storm shooting from Mjölnir!
   */
  setThorLightning(active: boolean, origin?: { x: number; y: number; z: number }): void {
    if (origin) {
      this.thorOrigin.set(origin.x, origin.y, origin.z);
    }
    if (active && !this.thorLightningActive) {
      this.thorStormElapsed = 0;
      this.thorBoltRefreshTimer = 0;
      this.regenerateThorBolts();
    }
    this.thorLightningActive = active;
    this.thorLightningGroup.visible = active;
  }

  /**
   * Activates or stops Goddess Rani's golden Olympus sunbeam & continuous flower/rose petal shower
   * tossed in parabolic arcs from every bowing devotee toward center stage!
   */
  setOlympusVFX(
    active: boolean,
    center?: { x: number; y: number; z: number },
    throwers?: Array<{ x: number; y: number; z: number }>
  ): void {
    if (center) {
      this.olympusCenter.set(center.x, center.y, center.z);
    }
    if (throwers && throwers.length > 0) {
      this.olympusThrowers = throwers.map((p) => new THREE.Vector3(p.x, p.y + 0.55, p.z));
    }
    if (active && !this.olympusActive) {
      this.olympusElapsed = 0;
    }
    this.olympusActive = active;
    this.olympusGroup.visible = active;
  }

  /** Toggles Raja's electric gold & cyan Speedster Lightning Trail following his 3D wall/furniture run! */
  setRajaSpeedVFX(active: boolean, pos?: { x: number; y: number; z: number }): void {
    if (pos) {
      this.rajaSpeedPos.set(pos.x, pos.y + 0.22, pos.z);
    }
    if (active && !this.rajaSpeedActive) {
      this.rajaSpeedElapsed = 0;
      this.rajaTrailHistory = [];
      for (let i = 0; i < 32; i++) {
        this.rajaTrailHistory.push(this.rajaSpeedPos.clone());
      }
    }
    this.rajaSpeedActive = active;
    this.rajaSpeedGroup.visible = active;
  }

  /**
   * Toggles Billie's holographic Security Commander Shield Dome & 360° Radar Sweep!
   * Supports flashing RED ALERT mode and a glowing cyan Tractor-Beam Containment Cage
   * lifting the Ginger Intruder Cat right into mid-air!
   */
  setBillieShieldVFX(
    active: boolean,
    center?: { x: number; y: number; z: number },
    redAlert = false,
    capturePos?: { x: number; y: number; z: number }
  ): void {
    if (center) {
      this.billieShieldCenter.set(center.x, center.y, center.z);
    }
    if (active && !this.billieShieldActive) {
      this.billieShieldElapsed = 0;
    }
    this.billieShieldActive = active;
    this.billieRedAlert = active && redAlert;
    this.billieCaptureActive = active && Boolean(capturePos);
    if (capturePos) {
      this.billieCapturePos.set(capturePos.x, capturePos.y + 0.25, capturePos.z);
    }
    this.billieShieldGroup.visible = active;
    this.billieCaptureCage.visible = this.billieCaptureActive;
    this.billieTractorBeam.visible = this.billieCaptureActive;
  }

  /** Fires Super Milo's blazing twin crimson heat-vision laser beams straight from his two eyes onto Queen Rani! */
  setMiloLaserVFX(
    active: boolean,
    eyeL?: { x: number; y: number; z: number },
    eyeR?: { x: number; y: number; z: number },
    target?: { x: number; y: number; z: number }
  ): void {
    this.miloLaserActive = active;
    this.miloLaserGroup.visible = active;
    if (!active) {
      return;
    }
    if (eyeL && eyeR && target) {
      _tmpLaserL.set(eyeL.x, eyeL.y, eyeL.z);
      _tmpLaserR.set(eyeR.x, eyeR.y, eyeR.z);
      _tmpLaserTgt.set(target.x, target.y, target.z);
      this.orientBeamMesh(this.miloLaserBeamL, _tmpLaserL, _tmpLaserTgt);
      this.orientBeamMesh(this.miloLaserCoreL, _tmpLaserL, _tmpLaserTgt);
      this.orientBeamMesh(this.miloLaserBeamR, _tmpLaserR, _tmpLaserTgt);
      this.orientBeamMesh(this.miloLaserCoreR, _tmpLaserR, _tmpLaserTgt);
      this.miloLaserImpactFlare.position.copy(_tmpLaserTgt);
      this.miloLaserImpactPos.set(_tmpLaserTgt.x, _tmpLaserTgt.y + 0.35, _tmpLaserTgt.z);
    }
  }

  private orientBeamMesh(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    _tmpBeamDir.subVectors(to, from);
    const len = Math.max(0.05, _tmpBeamDir.length());
    mesh.position.copy(from).addScaledVector(_tmpBeamDir, 0.5);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(_tmpBeamUp, _tmpBeamDir.normalize());
  }

  /** Triggers an expanding superhero one-knee impact shockwave blast along the Living Room floor! */
  triggerThorSlamShockwave(pos: { x: number; y: number; z: number }): void {
    this.thorSlamCenter.set(pos.x, 0.05, pos.z);
    this.thorSlamTimer = 1.1;
    this.thorSlamGroup.visible = true;
  }

  /** Triggers a cute floating pink-gold 3D hearts burst when a subject kisses Goddess Rani's extended paw! */
  triggerPawKissHeart(pos: { x: number; y: number; z: number }): void {
    this.pawKissOrigin.set(pos.x, Math.max(0.55, pos.y + 0.55), pos.z);
    this.pawKissTimer = 1.15;
    this.pawKissGroup.visible = true;
  }

  /**
   * Controls Raja's small cartoon friction flames STRICTLY on Living Room Pictures & Trading Card Displays:
   * - `0`: all extinguished (triggers rising white steam puffs on any just-extinguished stage!)
   * - `1`: Stage 1 — West Wall Kraven Comic Pictures & 3 Trading Card Displays
   * - `2`: Stages 1..2 — adds North Stair Corner 2 Trading Card Displays
   * - `3`: Stages 1..3 — adds NE Living Room Pet Portrait Gallery Pictures (all 9!)
   * Stepping down (`3 -> 2 -> 1 -> 0`) during Raja's reverse run extinguishes each zone in reverse order with steam!
   */
  setRajaFlamesLevel(level: 0 | 1 | 2 | 3): void {
    if (level === this.rajaFlamesLevel) return;
    this.rajaFlamesLevel = level;
    let anyVisible = false;

    for (const c of this.rajaFlameClusters) {
      const shouldBeLit = c.stage <= level;
      if (shouldBeLit) {
        c.lit = true;
        c.steamTimer = 0;
        c.group.visible = true;
        c.outer.visible = true;
        c.mid.visible = true;
        c.core.visible = true;
        c.ember.visible = true;
        c.steam.visible = false;
        anyVisible = true;
      } else if (c.lit) {
        // Just extinguished by Raja's reverse speed-force pass — puff white steam right off this picture/display!
        c.lit = false;
        c.steamTimer = 1.1;
        c.outer.visible = false;
        c.mid.visible = false;
        c.core.visible = false;
        c.ember.visible = false;
        c.steam.visible = true;
        c.steam.position.set(0, 0.1, 0);
        c.steam.scale.setScalar(0.55);
        (c.steam.material as THREE.MeshBasicMaterial).opacity = 0.52;
        c.group.visible = true;
        anyVisible = true;
      } else if (c.steamTimer > 0) {
        anyVisible = true;
      } else {
        c.group.visible = false;
      }
    }

    this.rajaFlamesGroup.visible = anyVisible;
  }

  /** Updates Kandy's Bathroom Sink running tap + soap bubbles (respects Downstairs cutaway mode!) */
  setBathroomTapVFX(
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.bathTapActive = active;
    if (sinkCenter) {
      this.bathTapGroup.position.set(sinkCenter.x, sinkCenter.y, sinkCenter.z);
      this.bathTapGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.bathTapGroup.visible = active && this.floorMode !== 'downstairs';
  }

  /** Updates Kandy's Kitchen Sink swan-neck running tap pouring straight into his held kettle! */
  setKitchenTapVFX(
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.kitchenTapActive = active;
    if (sinkCenter) {
      this.kitchenTapGroup.position.set(sinkCenter.x, sinkCenter.y, sinkCenter.z);
      this.kitchenTapGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.kitchenTapGroup.visible = active && this.floorMode !== 'upstairs';
  }

  /** Toggles Kandy's 3-second arched golden stream into the upstairs toilet bowl! */
  setToiletPeeVFX(
    active: boolean,
    toiletCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.peeStreamActive = active;
    if (toiletCenter) {
      this.peeStreamGroup.position.set(toiletCenter.x, toiletCenter.y, toiletCenter.z);
      this.peeStreamGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.peeStreamGroup.visible = active && this.floorMode !== 'downstairs';
  }

  /** Triggers a 1.65s swirling water vortex inside the toilet bowl when Kandy flushes! */
  triggerToiletFlushVFX(
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.toiletFlushGroup.position.set(toiletCenter.x, toiletCenter.y, toiletCenter.z);
    this.toiletFlushGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    this.toiletFlushTimer = 1.65;
    this.toiletFlushGroup.visible = this.floorMode !== 'downstairs';
  }

  /** Triggers a crisp cone of sparkling water-bottle mist droplets from Kandy's bottle toward Milo! */
  triggerWaterSprayVFX(
    origin: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number }
  ): void {
    this.waterSprayOrigin.set(origin.x, origin.y, origin.z);
    this.waterSprayTarget.set(target.x, target.y, target.z);
    this.waterSprayTimer = 1.05;
    this.waterSprayGroup.visible = this.floorMode !== 'upstairs';
  }

  /** Controls Raja's Bathroom 3D toilet-paper unravel ribbon & fluttering tissue confetti (amount 0..1)! */
  setBathroomTPMessVFX(amount: number, fluttering = false): void {
    this.tpMessAmount = Math.max(0, Math.min(1, amount));
    this.tpMessFluttering = fluttering;
    this.tpMessGroup.visible = this.tpMessAmount > 0.01 && this.floorMode !== 'downstairs';
    if (this.tpCascadeStrip) {
      const cScale = Math.min(1, this.tpMessAmount * 3.5);
      this.tpCascadeStrip.visible = cScale > 0.02;
      this.tpCascadeStrip.scale.set(1, Math.max(0.05, cScale), 1);
      this.tpCascadeStrip.position.y = FLOOR_HEIGHT + 0.72 - 0.36 * cScale;
    }
    const visibleSheets = Math.round(this.tpMessAmount * this.tpFloorSheets.length);
    for (let i = 0; i < this.tpFloorSheets.length; i++) {
      this.tpFloorSheets[i].visible = i < visibleSheets;
      const sheetScale = i < visibleSheets ? Math.min(1, this.tpMessAmount * 1.4) : 0.01;
      this.tpFloorSheets[i].scale.setScalar(sheetScale);
    }
    const visibleScraps = Math.round(this.tpMessAmount * this.tpScraps.length);
    for (let i = 0; i < this.tpScraps.length; i++) {
      this.tpScraps[i].mesh.visible = i < visibleScraps;
    }
  }

  /** Updates Kandy's glowing Red Laser Pointer dot & faint aiming beam for Raja's laser frenzy! */
  setRedLaserDotVFX(
    active: boolean,
    origin?: { x: number; y: number; z: number },
    dotPos?: { x: number; y: number; z: number }
  ): void {
    this.redLaserActive = active;
    this.redLaserGroup.visible = active && this.floorMode !== 'upstairs';
    if (!active) {
      return;
    }
    if (dotPos && this.redLaserDot && this.redLaserHalo) {
      this.redLaserDot.position.set(dotPos.x, dotPos.y + 0.022, dotPos.z);
      this.redLaserHalo.position.set(dotPos.x, dotPos.y + 0.018, dotPos.z);
      this.redLaserDotPos.set(dotPos.x, dotPos.y + 0.14, dotPos.z);
    }
    if (origin && dotPos && this.redLaserBeam) {
      this.redLaserBeamPos[0] = origin.x;
      this.redLaserBeamPos[1] = origin.y;
      this.redLaserBeamPos[2] = origin.z;
      this.redLaserBeamPos[3] = dotPos.x;
      this.redLaserBeamPos[4] = dotPos.y + 0.022;
      this.redLaserBeamPos[5] = dotPos.z;
      (this.redLaserBeam.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /**
   * Controls Queen Rani's Enchanted Magic Bathroom Mirror VFX:
   * - `glow` (0..1): violet/gold fairy-tale mirror shimmer & orbiting sparkles
   * - `lacyOpacity` (0..1): high-detail glowing face of Lacy fading in & out inside the mirror
   * - `peeActive`: Queen Rani's arched golden spray onto the mirror glass + sliding droplets!
   */
  private ensureMagicMirrorPortraitLoaded(): void {
    if (this.magicMirrorLacyLoaded || !this.magicMirrorLacyPlane) return;
    if (typeof document === 'undefined' || !lacyMirrorFaceUrl) return;
    this.magicMirrorLacyLoaded = true;

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 774;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 640, 774);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    const mat = this.magicMirrorLacyPlane.material as THREE.MeshBasicMaterial;
    mat.map = tex;
    mat.needsUpdate = true;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, 640, 774);
      ctx.drawImage(img, 0, 0, 640, 774);
      tex.needsUpdate = true;
    };
    img.src = lacyMirrorFaceUrl;
  }

  setMagicMirrorVFX(
    glow: number,
    lacyOpacity: number,
    peeActive: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.magicMirrorGlow = Math.max(0, Math.min(1, glow));
    this.magicMirrorLacyOpacity = Math.max(0, Math.min(1, lacyOpacity));
    if (this.magicMirrorGlow > 0.01 || this.magicMirrorLacyOpacity > 0.01) {
      this.ensureMagicMirrorPortraitLoaded();
    }
    if (peeActive) {
      this.magicMirrorDripTimer = 2.6;
    }
    this.magicMirrorPeeActive = peeActive;
    if (sinkCenter) {
      this.magicMirrorGroup.position.set(sinkCenter.x, sinkCenter.y, sinkCenter.z);
      this.magicMirrorGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    const anyActive =
      this.magicMirrorGlow > 0.01 ||
      this.magicMirrorLacyOpacity > 0.01 ||
      this.magicMirrorPeeActive ||
      this.magicMirrorDripTimer > 0;
    this.magicMirrorGroup.visible = anyActive && this.floorMode !== 'downstairs';
    this.magicMirrorPeeGroup.visible = this.magicMirrorPeeActive && this.floorMode !== 'downstairs';
  }

  /** Toggles Super Milo's sky-blue & gold 2m Aerial Flight Stardust Comet Trail & Launch Halo! */
  setMiloFlightVFX(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    center?: { x: number; y: number; z: number }
  ): void {
    if (pos) {
      this.miloFlightPos.set(pos.x, pos.y + 0.16, pos.z);
    }
    if (center) {
      this.miloFlightCenter.set(center.x, center.y, center.z);
    }
    if (active && !this.miloFlightActive) {
      this.miloFlightElapsed = 0;
      this.miloFlightHistory = [];
      for (let i = 0; i < 28; i++) {
        this.miloFlightHistory.push(this.miloFlightPos.clone());
      }
    }
    this.miloFlightActive = active;
    this.miloFlightGroup.visible = active;
  }

  private regenerateThorBolts(): void {
    const ox = this.thorOrigin.x;
    const oy = this.thorOrigin.y;
    const oz = this.thorOrigin.z;

    // 10 bolts shooting all across the Living Room (walls, ceiling, sofa, desk, floor) + 2 sky bolts straight up!
    const roomTargets: Array<[number, number, number]> = [
      [5.4 + Math.random() * 1.2, 0.3 + Math.random() * 2.1, 0.4 + Math.random() * 5.8], // West living room / kitchen doorway
      [12.1, 0.5 + Math.random() * 2.0, 1.0 + Math.random() * 5.0], // East window & desk wall
      [6.0 + Math.random() * 5.8, 0.5 + Math.random() * 2.1, 0.35], // North Marvel wall
      [6.0 + Math.random() * 5.8, 0.4 + Math.random() * 1.9, 6.45], // South navy sofa & chimney
      [5.8 + Math.random() * 6.0, 0.12, 0.8 + Math.random() * 5.4], // Living room floor strike 1
      [6.2 + Math.random() * 5.6, 0.12, 1.0 + Math.random() * 5.0], // Living room floor strike 2
      [7.5 + Math.random() * 3.8, 2.75, 0.9 + Math.random() * 4.8], // Upper ceiling arc 1
      [6.0 + Math.random() * 5.2, 2.65, 1.2 + Math.random() * 4.6], // Upper ceiling arc 2
      [ox + (Math.random() - 0.5) * 3.6, 0.6 + Math.random() * 1.8, oz + (Math.random() - 0.5) * 3.6], // Mid-room crackle 1
      [ox + (Math.random() - 0.5) * 4.2, 0.5 + Math.random() * 2.0, oz + (Math.random() - 0.5) * 4.2], // Mid-room crackle 2
      [ox + (Math.random() - 0.5) * 0.9, oy + 4.4, oz + (Math.random() - 0.5) * 0.9], // Skyward thunderbolt pillar 1!
      [ox + (Math.random() - 0.5) * 1.3, oy + 4.8, oz + (Math.random() - 0.5) * 1.3], // Skyward thunderbolt pillar 2!
    ];

    for (let b = 0; b < this.thorBolts.length; b++) {
      const bolt = this.thorBolts[b];
      const [tx, ty, tz] = roomTargets[b % roomTargets.length];
      const count = bolt.outerPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1);
        const jitter = frac > 0 && frac < 1 ? Math.sin(frac * Math.PI) * 0.34 : 0;
        const px = THREE.MathUtils.lerp(ox, tx, frac) + (Math.random() - 0.5) * jitter;
        const py = Math.max(0.06, THREE.MathUtils.lerp(oy, ty, frac) + (Math.random() - 0.5) * jitter * 0.85);
        const pz = THREE.MathUtils.lerp(oz, tz, frac) + (Math.random() - 0.5) * jitter;

        const idx = i * 3;
        bolt.outerPositions[idx] = px;
        bolt.outerPositions[idx + 1] = py;
        bolt.outerPositions[idx + 2] = pz;

        // Slightly offset razor-bright white inner core along the same jagged lightning spine
        bolt.innerPositions[idx] = px + (Math.random() - 0.5) * 0.035;
        bolt.innerPositions[idx + 1] = py + (Math.random() - 0.5) * 0.035;
        bolt.innerPositions[idx + 2] = pz + (Math.random() - 0.5) * 0.035;
      }
      (bolt.outer.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (bolt.inner.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  showMoveMarker(worldPos: { x: number; y: number; z: number }): void {
    this.targetRing.position.set(worldPos.x, worldPos.y + 0.04, worldPos.z);
    this.targetRing.scale.setScalar(1);
    this.targetRing.visible = true;
    this.targetRingTimer = 1.1;
  }

  setNavDebugVisible(visible: boolean): void {
    this.navDebugGroup.visible = visible;
  }

  updateNavDebug(
    blockedTiles: Array<{ floor: FloorIndex; x: number; z: number }>,
    activePaths: Array<{ color: number; points: Array<{ x: number; y: number; z: number }> }>
  ): void {
    disposeObject3D(this.navDebugGroup);
    delete this.navDebugGroup.userData.disposed;
    while (this.navDebugGroup.children.length > 0) {
      const child = this.navDebugGroup.children[0];
      this.navDebugGroup.remove(child);
    }

    const tileGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.86, TILE_SIZE * 0.86);
    tileGeo.rotateX(-Math.PI / 2);
    const blockedMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });

    for (const t of blockedTiles) {
      if (t.floor === 1 && this.floorMode === 'downstairs') continue;
      const m = new THREE.Mesh(tileGeo, blockedMat);
      m.position.set(
        (t.x + 0.5) * TILE_SIZE,
        t.floor * FLOOR_HEIGHT + 0.03,
        (t.z + 0.5) * TILE_SIZE
      );
      this.navDebugGroup.add(m);
    }

    for (const path of activePaths) {
      if (path.points.length < 2) continue;
      const vecs = path.points.map((p) => new THREE.Vector3(p.x, p.y + 0.14, p.z));
      const geo = new THREE.BufferGeometry().setFromPoints(vecs);
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({ color: path.color, linewidth: 2 })
      );
      this.navDebugGroup.add(line);
    }
  }

  update(dt: number, camera: THREE.Camera): void {
    this.walls.update(camera, dt);

    if (this.targetRingTimer > 0) {
      this.targetRingTimer -= dt;
      const progress = 1 - Math.max(0, this.targetRingTimer / 1.1);
      this.targetRing.scale.setScalar(1 + progress * 0.55);
      (this.targetRing.material as THREE.MeshBasicMaterial).opacity =
        Math.max(0, (1 - progress) * 0.9);
      if (this.targetRingTimer <= 0) {
        this.targetRing.visible = false;
      }
    }

    // Track active VFX light emitters for this frame (allocated onto our 2-light pool at the end of update!)
    let primaryUsed = false;
    let secondaryUsed = false;
    const claimVfxLight = (
      preferSecondary: boolean,
      colorHex: number,
      intensity: number,
      distance: number,
      decay: number,
      x: number,
      y: number,
      z: number
    ): void => {
      if (intensity <= 0.001) return;
      let target: THREE.PointLight | null = null;
      if (preferSecondary) {
        if (!secondaryUsed) {
          secondaryUsed = true;
          target = this.vfxLightSecondary;
        } else if (!primaryUsed) {
          primaryUsed = true;
          target = this.vfxLightPrimary;
        }
      } else {
        if (!primaryUsed) {
          primaryUsed = true;
          target = this.vfxLightPrimary;
        } else if (!secondaryUsed) {
          secondaryUsed = true;
          target = this.vfxLightSecondary;
        }
      }
      if (!target) return;
      target.color.setHex(colorHex);
      target.intensity = intensity;
      target.distance = distance;
      target.decay = decay;
      target.position.set(x, y, z);
    };

    if (this.thorLightningActive) {
      this.thorStormElapsed += dt;
      this.thorBoltRefreshTimer -= dt;
      if (this.thorBoltRefreshTimer <= 0) {
        this.thorBoltRefreshTimer = 0.065;
        this.regenerateThorBolts();
      }
      this.thorOriginGlow.position.copy(this.thorOrigin);
      const initialBlast = Math.max(0, 1 - this.thorStormElapsed / 0.45);
      const flicker = 0.6 + Math.random() * 0.85;
      claimVfxLight(
        false,
        0x7dd3fc,
        10 * flicker + initialBlast * 20,
        14,
        1.35,
        this.thorOrigin.x,
        this.thorOrigin.y,
        this.thorOrigin.z
      );
      const glowScale = 0.9 + Math.random() * 0.65 + initialBlast * 1.4;
      this.thorOriginGlow.scale.setScalar(glowScale);

      // Pulsing electric shockwave ring radiating along the Living Room floor beneath Kandy!
      const wavePhase = (this.thorStormElapsed * 1.35) % 1;
      this.thorShockwaveRing.position.set(this.thorOrigin.x, 0.05, this.thorOrigin.z);
      this.thorShockwaveRing.scale.setScalar(0.8 + wavePhase * 8.2);
      (this.thorShockwaveRing.material as THREE.MeshBasicMaterial).opacity =
        Math.sin(wavePhase * Math.PI) * 0.55;
    }

    // Animate bouncy pop-up growth & gentle breeze sway for lawn flowers & Rani's red roses!
    for (const f of this.gardenFlowers) {
      if (f.age < 0.55) {
        f.age += dt;
        const t = Math.min(1, f.age / 0.45);
        // Overshoot spring pop: 0 -> 1.22 -> 1.0!
        const pop =
          t < 0.72
            ? (t / 0.72) * 1.22
            : 1.22 - ((t - 0.72) / 0.28) * 0.22;
        f.mesh.scale.setScalar(Math.max(0.01, pop));
      } else {
        f.mesh.scale.setScalar(1);
      }
    }

    // Flap garden robin wings rapidly while hopping/flying away!
    if (this.gardenBird.visible) {
      this.gardenBirdElapsed += dt;
      const flapAngle = this.gardenBirdFlapping
        ? Math.sin(this.gardenBirdElapsed * 38) * 0.95
        : Math.sin(this.gardenBirdElapsed * 5) * 0.08;
      if (this.gardenBirdWingL) this.gardenBirdWingL.rotation.z = flapAngle;
      if (this.gardenBirdWingR) this.gardenBirdWingR.rotation.z = -flapAngle;
    }

    // Animate garden squirrel's fluffy tail flicking & brisk bounding stride across the lawn!
    if (this.gardenSquirrel.visible) {
      this.gardenSquirrelElapsed += dt;
      const t = this.gardenSquirrelElapsed;
      if (this.gardenSquirrelTail) {
        this.gardenSquirrelTail.rotation.x = this.gardenSquirrelBounding
          ? Math.sin(t * 22) * 0.28 - 0.14
          : Math.sin(t * 14) * 0.22;
        this.gardenSquirrelTail.rotation.z = Math.cos(t * 16) * 0.16;
      }
      if (this.gardenSquirrelLegsF && this.gardenSquirrelLegsB) {
        const stride = this.gardenSquirrelBounding ? Math.sin(t * 26) * 0.65 : 0;
        this.gardenSquirrelLegsF.rotation.x = stride;
        this.gardenSquirrelLegsB.rotation.x = -stride;
      }
    }

    // Animate Goddess Rani's Olympus golden sunbeam, shimmering floor halo & tossed flower petals!
    if (this.olympusActive) {
      this.olympusElapsed += dt;
      const cx = this.olympusCenter.x;
      const cz = this.olympusCenter.z;
      this.olympusBeam.position.set(cx, 1.85, cz);
      this.olympusBeam.rotation.y = this.olympusElapsed * 0.45;
      (this.olympusBeam.material as THREE.MeshBasicMaterial).opacity =
        0.18 + Math.sin(this.olympusElapsed * 3.6) * 0.05;

      this.olympusFloorRing.position.set(cx, 0.045, cz);
      const ringPulse = 1 + Math.sin(this.olympusElapsed * 3.2) * 0.09;
      this.olympusFloorRing.scale.setScalar(ringPulse);

      claimVfxLight(
        false,
        0xfde68a,
        5.5 + Math.sin(this.olympusElapsed * 4.5) * 1.4,
        10,
        1.3,
        cx,
        2.35,
        cz
      );

      const throwerCount = this.olympusThrowers.length;
      for (let i = 0; i < this.olympusPetals.length; i++) {
        const p = this.olympusPetals[i];
        p.phase = (p.phase + dt * p.speed) % 1;
        const t = p.phase;
        const from =
          throwerCount > 0
            ? this.olympusThrowers[p.throwerIdx % throwerCount]
            : new THREE.Vector3(cx + Math.cos(i) * 1.6, 0.6, cz + Math.sin(i) * 1.6);
        const tx = cx + p.landOffsetX;
        const tz = cz + p.landOffsetZ;
        // Parabolic launch from devotee -> high flutter arc -> gently landing around Goddess Rani!
        const x = THREE.MathUtils.lerp(from.x, tx, t) + Math.sin(t * Math.PI * 3 + i) * 0.08;
        const z = THREE.MathUtils.lerp(from.z, tz, t) + Math.cos(t * Math.PI * 2.5 + i) * 0.08;
        const baseY = THREE.MathUtils.lerp(from.y, 0.05, t);
        const y = baseY + Math.sin(t * Math.PI) * p.arcHeight;
        p.mesh.position.set(x, Math.max(0.03, y), z);
        p.mesh.rotation.set(
          this.olympusElapsed * p.spinX + i,
          this.olympusElapsed * p.spinY,
          Math.sin(this.olympusElapsed * 5 + i) * 0.6
        );
        const s = t > 0.88 ? Math.max(0.15, (1 - t) / 0.12) : 1.0;
        p.mesh.scale.setScalar(s);
      }
    }

    // Animate Raja's Speedster golden-cyan lightning ribbon trail across walls & furniture!
    if (this.rajaSpeedActive && this.rajaTrailHistory.length > 0) {
      this.rajaSpeedElapsed += dt;
      this.rajaTrailHistory.unshift(this.rajaSpeedPos.clone());
      if (this.rajaTrailHistory.length > 32) this.rajaTrailHistory.pop();

      for (let i = 0; i < this.rajaTrailHistory.length; i++) {
        const pt = this.rajaTrailHistory[i];
        const frac = i / Math.max(1, this.rajaTrailHistory.length - 1);
        const jitter = frac > 0.05 ? Math.sin(frac * Math.PI) * 0.16 : 0;
        const jx = (Math.random() - 0.5) * jitter;
        const jy = (Math.random() - 0.5) * jitter;
        const jz = (Math.random() - 0.5) * jitter;
        const idx = i * 3;
        this.rajaTrailOuterPos[idx] = pt.x + jx;
        this.rajaTrailOuterPos[idx + 1] = Math.max(0.06, pt.y + jy);
        this.rajaTrailOuterPos[idx + 2] = pt.z + jz;
        this.rajaTrailInnerPos[idx] = pt.x - jx * 0.65;
        this.rajaTrailInnerPos[idx + 1] = Math.max(0.06, pt.y + 0.06 - jy * 0.65);
        this.rajaTrailInnerPos[idx + 2] = pt.z - jz * 0.65;
      }
      (this.rajaTrailOuter.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.rajaTrailInner.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      claimVfxLight(
        false,
        0xfacc15,
        4.8 + Math.random() * 2.4,
        7,
        1.4,
        this.rajaSpeedPos.x,
        this.rajaSpeedPos.y,
        this.rajaSpeedPos.z
      );

      for (let i = 0; i < this.rajaSpeedSparks.length; i++) {
        const sp = this.rajaSpeedSparks[i];
        const histIdx = Math.min(this.rajaTrailHistory.length - 1, Math.floor((i / 12) * 26) + 1);
        const base = this.rajaTrailHistory[histIdx];
        const swirl = this.rajaSpeedElapsed * 14 + i * 1.1;
        sp.position.set(
          base.x + Math.cos(swirl) * 0.18,
          Math.max(0.06, base.y + Math.sin(swirl * 1.3) * 0.15),
          base.z + Math.sin(swirl) * 0.18
        );
        sp.rotation.set(swirl, swirl * 1.4, 0);
        sp.scale.setScalar(Math.max(0.25, 1.15 - i * 0.07));
      }
    }

    // Animate Billie's Holographic Security Commander Dome, Red Alert Flash & Tractor-Beam Capture Cage!
    if (this.billieShieldActive) {
      this.billieShieldElapsed += dt;
      const cx = this.billieShieldCenter.x;
      const cz = this.billieShieldCenter.z;
      const openScale = Math.min(1, this.billieShieldElapsed / 0.45);
      const pulse = openScale * (1 + Math.sin(this.billieShieldElapsed * 4.0) * 0.025);

      const alertPulse = Math.sin(this.billieShieldElapsed * 14.0) > 0;
      const domeColor = this.billieRedAlert ? (alertPulse ? 0xef4444 : 0xf97316) : 0x0ea5e9;
      const wireColor = this.billieRedAlert ? (alertPulse ? 0xfca5a5 : 0xfb923c) : 0x38bdf8;
      (this.billieShieldDome.material as THREE.MeshBasicMaterial).color.setHex(domeColor);
      (this.billieShieldWire.material as THREE.MeshBasicMaterial).color.setHex(wireColor);
      (this.billieRadarSweep.material as THREE.MeshBasicMaterial).color.setHex(
        this.billieRedAlert ? 0xf97316 : 0x22d3ee
      );
      (this.billieRadarRing.material as THREE.MeshBasicMaterial).color.setHex(wireColor);

      this.billieShieldDome.position.set(cx, 0.02, cz);
      this.billieShieldDome.scale.setScalar(pulse);
      this.billieShieldWire.position.set(cx, 0.18, cz);
      this.billieShieldWire.scale.set(pulse, pulse * 0.62, pulse);
      this.billieShieldWire.rotation.y = this.billieShieldElapsed * (this.billieRedAlert ? 1.2 : 0.42);

      this.billieRadarSweep.position.set(cx, 0.055, cz);
      this.billieRadarSweep.rotation.y = -this.billieShieldElapsed * (this.billieRedAlert ? 4.4 : 2.15);

      const wave = (this.billieShieldElapsed * (this.billieRedAlert ? 1.35 : 0.72)) % 1;
      this.billieRadarRing.position.set(cx, 0.045, cz);
      this.billieRadarRing.scale.setScalar(0.6 + wave * 4.8);
      (this.billieRadarRing.material as THREE.MeshBasicMaterial).opacity =
        Math.sin(wave * Math.PI) * 0.62;

      claimVfxLight(
        false,
        domeColor,
        (this.billieRedAlert ? 6.5 : 4.6) + Math.sin(this.billieShieldElapsed * 5.2) * 1.4,
        9,
        1.35,
        cx,
        1.55,
        cz
      );

      if (this.billieCaptureActive) {
        this.billieCaptureCage.position.copy(this.billieCapturePos);
        this.billieCaptureCage.rotation.set(
          this.billieShieldElapsed * 1.4,
          this.billieShieldElapsed * 2.6,
          Math.sin(this.billieShieldElapsed * 3.0) * 0.35
        );
        const cScale = 1 + Math.sin(this.billieShieldElapsed * 8) * 0.05;
        this.billieCaptureCage.scale.setScalar(cScale);
        _tmpBeamOrigin.set(cx, 0.48, cz);
        this.orientBeamMesh(this.billieTractorBeam, _tmpBeamOrigin, this.billieCapturePos);
      }
    }

    // Animate Super Milo's blazing twin crimson heat-vision laser flare!
    if (this.miloLaserActive) {
      this.miloLaserElapsed += dt;
      const flareScale = 0.85 + Math.random() * 0.65;
      this.miloLaserImpactFlare.scale.setScalar(flareScale);
      this.miloLaserImpactFlare.rotation.set(
        this.miloLaserElapsed * 12,
        this.miloLaserElapsed * 15,
        0
      );
      claimVfxLight(
        false,
        0xff2a44,
        9.0 + Math.random() * 5.0,
        8,
        1.4,
        this.miloLaserImpactPos.x,
        this.miloLaserImpactPos.y,
        this.miloLaserImpactPos.z
      );
    }

    // Animate Kandy's Superhero One-Knee Slam expanding shockwave & sparks!
    if (this.thorSlamTimer > 0) {
      this.thorSlamTimer -= dt;
      const p = 1 - Math.max(0, this.thorSlamTimer / 1.1);
      this.thorSlamRing.position.copy(this.thorSlamCenter);
      this.thorSlamRing.scale.setScalar(0.8 + p * 6.8);
      (this.thorSlamRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.9);
      for (let i = 0; i < this.thorSlamShards.length; i++) {
        const ang = (i / this.thorSlamShards.length) * Math.PI * 2;
        const rad = 0.35 + p * 2.8;
        const y = 0.1 + Math.sin(p * Math.PI) * (0.65 + (i % 3) * 0.25);
        this.thorSlamShards[i].position.set(
          this.thorSlamCenter.x + Math.cos(ang) * rad,
          y,
          this.thorSlamCenter.z + Math.sin(ang) * rad
        );
        this.thorSlamShards[i].rotation.set(p * 8 + i, p * 10, 0);
        this.thorSlamShards[i].scale.setScalar(Math.max(0.05, 1 - p));
      }
      if (this.thorSlamTimer <= 0) {
        this.thorSlamGroup.visible = false;
      }
    }

    // Animate Goddess Rani's floating Paw-Kiss Hearts!
    if (this.pawKissTimer > 0) {
      this.pawKissTimer -= dt;
      const p = 1 - Math.max(0, this.pawKissTimer / 1.15);
      for (let i = 0; i < this.pawKissHearts.length; i++) {
        const ang = (i / this.pawKissHearts.length) * Math.PI * 2 + p * 2.0;
        const rad = 0.12 + p * 0.42;
        this.pawKissHearts[i].position.set(
          this.pawKissOrigin.x + Math.cos(ang) * rad,
          this.pawKissOrigin.y + p * (0.75 + (i % 3) * 0.18),
          this.pawKissOrigin.z + Math.sin(ang) * rad
        );
        this.pawKissHearts[i].rotation.y = p * 5 + i;
        const s = p < 0.25 ? p * 4 : Math.max(0.05, (1 - p) / 0.75);
        this.pawKissHearts[i].scale.setScalar(s);
      }
      if (this.pawKissTimer <= 0) {
        this.pawKissGroup.visible = false;
      }
    }

    // Animate Super Milo's 2m Aerial Flight Stardust Comet Ribbon & Launch Halo!
    if (this.miloFlightActive && this.miloFlightHistory.length > 0) {
      this.miloFlightElapsed += dt;
      this.miloFlightHistory.unshift(this.miloFlightPos.clone());
      if (this.miloFlightHistory.length > 28) this.miloFlightHistory.pop();

      for (let i = 0; i < this.miloFlightHistory.length; i++) {
        const pt = this.miloFlightHistory[i];
        const idx = i * 3;
        this.miloFlightLinePos[idx] = pt.x;
        this.miloFlightLinePos[idx + 1] = pt.y;
        this.miloFlightLinePos[idx + 2] = pt.z;
      }
      (this.miloFlightLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      claimVfxLight(
        this.miloLaserActive,
        0x93c5fd,
        5.2 + Math.sin(this.miloFlightElapsed * 6.5) * 1.1,
        8,
        1.3,
        this.miloFlightPos.x,
        this.miloFlightPos.y,
        this.miloFlightPos.z
      );

      this.miloLaunchRing.position.set(this.miloFlightCenter.x, 0.045, this.miloFlightCenter.z);
      const rScale = 1.0 + Math.sin(this.miloFlightElapsed * 3.8) * 0.14;
      this.miloLaunchRing.scale.setScalar(rScale);

      for (let i = 0; i < this.miloFlightStars.length; i++) {
        const st = this.miloFlightStars[i];
        const histIdx = Math.min(this.miloFlightHistory.length - 1, Math.floor((i / 18) * 25) + 1);
        const base = this.miloFlightHistory[histIdx];
        const ang = this.miloFlightElapsed * 5.5 + i * 0.85;
        st.position.set(
          base.x + Math.cos(ang) * 0.24,
          base.y + Math.sin(ang * 1.4) * 0.18,
          base.z + Math.sin(ang) * 0.24
        );
        st.rotation.set(ang, ang * 1.2, ang * 0.7);
        const twinkle = 0.45 + Math.abs(Math.sin(this.miloFlightElapsed * 8 + i)) * 0.65;
        st.scale.setScalar(twinkle * Math.max(0.25, 1.0 - i * 0.04));
      }
    }

    // Animate Raja's flickering small picture & trading-card flames + per-zone steam puffs on Reverse Run!
    if (this.rajaFlamesGroup.visible) {
      this.rajaFlamesElapsed += dt;
      if (this.rajaFlamesLevel > 0) {
        const baseGlow = this.rajaFlamesLevel === 3 ? 4.4 : this.rajaFlamesLevel === 2 ? 3.2 : 2.2;
        claimVfxLight(
          true,
          0xff7a18,
          baseGlow + Math.sin(this.rajaFlamesElapsed * 19.0) * 0.75,
          12,
          1.35,
          8.35,
          1.65,
          1.4
        );
      }

      let anyActive = false;
      for (const c of this.rajaFlameClusters) {
        if (c.lit) {
          anyActive = true;
          const t = this.rajaFlamesElapsed * 11.5 + c.phase;
          const swayX = Math.sin(t) * 0.16;
          const swayZ = Math.cos(t * 1.25) * 0.14;
          const flickerY = 0.82 + Math.sin(t * 1.8) * 0.28;
          c.outer.scale.set(0.92 + Math.cos(t * 1.4) * 0.12, flickerY, 0.92 + Math.sin(t * 1.3) * 0.12);
          c.outer.rotation.set(swayX, t * 0.7, swayZ);
          c.mid.scale.set(0.9 + Math.sin(t * 1.6) * 0.14, 0.85 + Math.cos(t * 2.1) * 0.3, 0.9);
          c.mid.rotation.set(-swayX * 0.8, -t * 0.9, swayZ * 0.9);
          c.core.scale.setScalar(0.85 + Math.abs(Math.sin(t * 2.4)) * 0.3);

          const emberPhase = (this.rajaFlamesElapsed * 1.45 + c.phase * 0.37) % 1;
          c.ember.position.set(
            Math.sin(t * 0.6) * 0.09,
            0.16 + emberPhase * 0.48,
            Math.cos(t * 0.5) * 0.09
          );
          c.ember.scale.setScalar(Math.max(0.15, (1 - emberPhase) * 1.1));
        } else if (c.steamTimer > 0) {
          c.steamTimer -= dt;
          if (c.steamTimer <= 0) {
            c.steamTimer = 0;
            c.steam.visible = false;
            c.group.visible = false;
          } else {
            anyActive = true;
            const p = 1 - Math.max(0, c.steamTimer / 1.1);
            c.steam.position.set(Math.sin(p * 4 + c.phase) * 0.05, 0.1 + p * 0.55, 0);
            c.steam.scale.setScalar(0.55 + p * 1.45);
            (c.steam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.52);
          }
        }
      }

      if (!anyActive) {
        this.rajaFlamesGroup.visible = false;
      }
    }

    // Animate Kandy's Bathroom/Kitchen Running Water Streams, Soap Bubbles, Pee Splash & Toilet Flush Swirl!
    if (
      this.bathTapActive ||
      this.kitchenTapActive ||
      this.peeStreamActive ||
      this.toiletFlushTimer > 0
    ) {
      this.waterVfxElapsed += dt;
      const t = this.waterVfxElapsed;

      if (this.bathTapActive) {
        this.bathTapGroup.visible = this.floorMode !== 'downstairs';
        if (this.bathTapStream) {
          this.bathTapStream.scale.set(0.92 + Math.sin(t * 28) * 0.14, 1, 0.92 + Math.cos(t * 24) * 0.14);
        }
        if (this.bathTapSplash) {
          const sp = 0.78 + Math.abs(Math.sin(t * 16)) * 0.45;
          this.bathTapSplash.scale.setScalar(sp);
        }
        for (let i = 0; i < this.bathSoapBubbles.length; i++) {
          const b = this.bathSoapBubbles[i];
          const p = (t * 0.85 + i / this.bathSoapBubbles.length) % 1;
          const ang = t * 2.2 + i * 1.15;
          b.position.set(
            -0.04 + Math.cos(ang) * (0.04 + p * 0.09),
            0.91 + p * 0.34,
            -0.14 + Math.sin(ang) * (0.04 + p * 0.08)
          );
          b.scale.setScalar(0.55 + Math.sin(p * Math.PI) * 0.75);
          (b.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.72;
        }
      }

      if (this.kitchenTapActive) {
        this.kitchenTapGroup.visible = this.floorMode !== 'upstairs';
        if (this.kitchenTapStream) {
          this.kitchenTapStream.scale.set(0.9 + Math.sin(t * 26) * 0.15, 1, 0.9 + Math.cos(t * 22) * 0.15);
        }
        if (this.kitchenTapSplash) {
          this.kitchenTapSplash.scale.setScalar(0.82 + Math.abs(Math.sin(t * 18)) * 0.42);
        }
      }

      if (this.peeStreamActive) {
        this.peeStreamGroup.visible = this.floorMode !== 'downstairs';
        if (this.peeStreamSplash) {
          this.peeStreamSplash.scale.setScalar(0.76 + Math.abs(Math.sin(t * 22)) * 0.48);
        }
      }

      if (this.toiletFlushTimer > 0) {
        this.toiletFlushTimer -= dt;
        const alive = this.toiletFlushTimer > 0;
        this.toiletFlushGroup.visible = alive && this.floorMode !== 'downstairs';
        if (alive && this.toiletFlushVortex) {
          const p = Math.max(0, this.toiletFlushTimer / 1.65);
          this.toiletFlushVortex.rotation.z += dt * 11.5;
          this.toiletFlushVortex.scale.setScalar(0.4 + p * 0.65);
          (this.toiletFlushVortex.material as THREE.MeshBasicMaterial).opacity = p * 0.78;
        }
      }
    }

    // Animate Kandy's Water Spray Bottle mist cone spraying gently toward Milo!
    if (this.waterSprayTimer > 0) {
      this.waterSprayTimer -= dt;
      const alive = this.waterSprayTimer > 0;
      this.waterSprayGroup.visible = alive && this.floorMode !== 'upstairs';
      if (alive) {
        const elapsed = 1.05 - this.waterSprayTimer;
        const dir = this.waterSprayTarget.clone().sub(this.waterSprayOrigin);
        const len = Math.max(0.25, dir.length());
        const fwd = dir.normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
        for (let i = 0; i < this.waterSprayDrops.length; i++) {
          const d = this.waterSprayDrops[i];
          const p = ((elapsed * 2.25 + d.phaseOffset) % 1);
          const pos = this.waterSprayOrigin
            .clone()
            .addScaledVector(fwd, p * len)
            .addScaledVector(right, d.spreadX * (0.2 + p * 1.45));
          pos.y += d.spreadY * (0.2 + p * 1.25) - p * p * 0.18;
          d.mesh.position.copy(pos);
          d.mesh.scale.setScalar(0.55 + Math.sin(p * Math.PI) * 0.95);
          (d.mesh.material as THREE.MeshBasicMaterial).opacity =
            Math.sin(p * Math.PI) * 0.85 * Math.min(1, this.waterSprayTimer / 0.25);
        }
      }
    }

    // Animate Raja's Bathroom Toilet-Paper fluttering tissue confetti & floor visibility!
    if (this.tpMessAmount > 0.01) {
      this.tpMessGroup.visible = this.floorMode !== 'downstairs';
      this.tpMessElapsed += dt;
      for (let i = 0; i < this.tpScraps.length; i++) {
        const sc = this.tpScraps[i];
        if (!sc.mesh.visible) continue;
        if (this.tpMessFluttering) {
          const fl = (this.tpMessElapsed * 1.35 + sc.phase) % 1;
          const airY = Math.sin(fl * Math.PI) * (0.34 + (i % 3) * 0.16);
          sc.mesh.position.set(
            sc.restX + Math.sin(this.tpMessElapsed * 4.5 + sc.phase) * 0.12,
            FLOOR_HEIGHT + 0.018 + airY,
            sc.restZ + Math.cos(this.tpMessElapsed * 4.0 + sc.phase) * 0.12
          );
          sc.mesh.rotation.set(
            Math.sin(this.tpMessElapsed * 8 + sc.phase) * 0.9,
            sc.rotY + this.tpMessElapsed * 3.5,
            Math.cos(this.tpMessElapsed * 7 + sc.phase) * 0.7
          );
        } else {
          sc.mesh.position.set(sc.restX, FLOOR_HEIGHT + 0.014, sc.restZ);
          sc.mesh.rotation.set(0, sc.rotY, 0);
        }
      }
    }

    // Pulse Raja's glowing Red Laser Pointer Dot halo & intensity!
    if (this.redLaserActive) {
      this.redLaserGroup.visible = this.floorMode !== 'upstairs';
      this.redLaserElapsed += dt;
      const pulse = 0.86 + Math.sin(this.redLaserElapsed * 22) * 0.22;
      if (this.redLaserHalo) {
        this.redLaserHalo.scale.setScalar(pulse);
      }
      if (this.redLaserDot) {
        this.redLaserDot.scale.setScalar(0.9 + Math.sin(this.redLaserElapsed * 18) * 0.16);
      }
    }

    // Animate Queen Rani's Enchanted Magic Bathroom Mirror (shimmering glow, Lacy face beauty radiance & pee drips!)
    if (
      this.magicMirrorGlow > 0.01 ||
      this.magicMirrorLacyOpacity > 0.01 ||
      this.magicMirrorPeeActive ||
      this.magicMirrorDripTimer > 0
    ) {
      this.magicMirrorElapsed += dt;
      const t = this.magicMirrorElapsed;
      if (!this.magicMirrorPeeActive && this.magicMirrorDripTimer > 0) {
        this.magicMirrorDripTimer = Math.max(0, this.magicMirrorDripTimer - dt);
      }
      const anyActive =
        this.magicMirrorGlow > 0.01 ||
        this.magicMirrorLacyOpacity > 0.01 ||
        this.magicMirrorPeeActive ||
        this.magicMirrorDripTimer > 0;
      this.magicMirrorGroup.visible = anyActive && this.floorMode !== 'downstairs';
      this.magicMirrorPeeGroup.visible = this.magicMirrorPeeActive && this.floorMode !== 'downstairs';

      const g = this.magicMirrorGlow;
      const l = this.magicMirrorLacyOpacity;

      if (this.magicMirrorBackdrop) {
        const bMat = this.magicMirrorBackdrop.material as THREE.MeshBasicMaterial;
        bMat.opacity = g * (0.42 + Math.sin(t * 4.2) * 0.08);
        bMat.color.setHex(l > 0.15 ? 0x4c1d95 : 0x3b1d6e);
      }
      for (let i = 0; i < this.magicMirrorBorderBars.length; i++) {
        const bm = this.magicMirrorBorderBars[i].material as THREE.MeshBasicMaterial;
        bm.opacity = g * (0.68 + Math.sin(t * 6.5 + i) * 0.24);
        bm.color.setHex(l > 0.15 ? 0xfde047 : 0xe9d5ff);
      }
      if (this.magicMirrorLacyPlane) {
        (this.magicMirrorLacyPlane.material as THREE.MeshBasicMaterial).opacity = l;
        const gentleFloat = 1.47 + Math.sin(t * 2.4) * 0.014;
        this.magicMirrorLacyPlane.position.y = gentleFloat;
      }
      if (this.magicMirrorLacyHalo) {
        (this.magicMirrorLacyHalo.material as THREE.MeshBasicMaterial).opacity =
          l * (0.38 + Math.sin(t * 5.0) * 0.12);
        this.magicMirrorLacyHalo.scale.setScalar(0.95 + Math.sin(t * 3.8) * 0.08);
      }
      if (g > 0.01) {
        this.magicMirrorGroup.updateWorldMatrix(true, false);
        _tmpMirrorLightWorld.set(-0.11, 1.47, 0.004);
        this.magicMirrorGroup.localToWorld(_tmpMirrorLightWorld);
        claimVfxLight(
          false,
          l > 0.15 ? 0xfde68a : 0xd8b4fe,
          g * (2.6 + l * 1.8 + Math.sin(t * 5.2) * 0.45),
          4.5,
          1.6,
          _tmpMirrorLightWorld.x,
          _tmpMirrorLightWorld.y,
          _tmpMirrorLightWorld.z
        );
      }
      for (let i = 0; i < this.magicMirrorSparkles.length; i++) {
        const sp = this.magicMirrorSparkles[i];
        const a = sp.ang + t * sp.speed;
        const sm = sp.mesh.material as THREE.MeshBasicMaterial;
        const vis = g > 0.02 || l > 0.02;
        sp.mesh.visible = vis;
        if (vis) {
          sp.mesh.position.set(
            -0.11 + Math.cos(a) * sp.radX,
            1.47 + Math.sin(a) * sp.radY,
            -0.35
          );
          sp.mesh.rotation.set(t * 2.5 + i, t * 3.1, 0);
          const tw = 0.55 + Math.abs(Math.sin(t * 7.0 + i * 1.3)) * 0.75;
          sp.mesh.scale.setScalar(tw * (0.7 + l * 0.55));
          sm.opacity = Math.max(g, l) * (0.55 + Math.abs(Math.sin(t * 6.0 + i)) * 0.45);
        }
      }
      if (this.magicMirrorPeeActive && this.magicMirrorPeeSplash) {
        this.magicMirrorPeeSplash.scale.setScalar(0.8 + Math.abs(Math.sin(t * 22)) * 0.45);
      }
      for (let i = 0; i < this.magicMirrorPeeDrips.length; i++) {
        const dr = this.magicMirrorPeeDrips[i];
        const showDrip = this.magicMirrorPeeActive || this.magicMirrorDripTimer > 0;
        dr.mesh.visible = showDrip;
        if (showDrip) {
          const p = (t * 0.75 + dr.phase) % 1;
          dr.mesh.position.set(dr.x, dr.startY - p * 0.28, -0.357);
          const fade = this.magicMirrorPeeActive ? 0.78 : Math.min(0.78, (this.magicMirrorDripTimer / 2.6) * 0.78);
          (dr.mesh.material as THREE.MeshBasicMaterial).opacity = fade * (1 - p * 0.4);
        }
      }
    }

    // Secondary/ambient VFX light emitters (Red Laser Dot + Officer Billie Police Halo Strobe)
    if (this.redLaserActive && this.redLaserGroup.visible) {
      claimVfxLight(
        false,
        0xff1122,
        2.2,
        2.4,
        1.8,
        this.redLaserDotPos.x,
        this.redLaserDotPos.y,
        this.redLaserDotPos.z
      );
    }
    if (this.policeLightActive) {
      this.policeLightElapsed += dt;
      const blueHot =
        this.policeLightElapsed > 0
          ? Math.sin(this.policeLightElapsed * 22.0) >= 0
          : this.policeLightBlueHot;
      claimVfxLight(
        true,
        blueHot ? 0x2563eb : 0xef4444,
        2.0 + Math.abs(Math.sin(this.policeLightElapsed * 22.0)) * 0.9,
        4.4,
        1.5,
        this.policeLightPos.x,
        this.policeLightPos.y,
        this.policeLightPos.z
      );
    }

    // Silence unused pooled lights cleanly without toggling `.visible` (prevents shader recompiles!)
    if (!primaryUsed) this.vfxLightPrimary.intensity = 0;
    if (!secondaryUsed) this.vfxLightSecondary.intensity = 0;
  }
}
