import * as THREE from 'three';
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
  buildRedRoseFlowerMesh,
  buildYellowGardenFlowerMesh,
} from './models/gardenLife';
import { disposeObject3D } from './resourceManager';

export type FloorViewMode = 'downstairs' | 'upstairs' | 'both';
export type GardenFlowerKind = 'yellow_flower' | 'red_rose';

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
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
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

  // Thor's Hammer (Mjölnir) room-wide 3D lightning storm & thunder flash VFX!
  private thorLightningGroup = new THREE.Group();
  private thorLight: THREE.PointLight;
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

  // Outdoor Garden Life VFX: bouncing yellow flowers / Rani's red roses + chasing garden robin!
  private gardenFlowersGroup = new THREE.Group();
  private gardenFlowers: Array<{ mesh: THREE.Group; age: number; kind: GardenFlowerKind }> = [];
  private gardenBird: THREE.Group;
  private gardenBirdWingL: THREE.Object3D | null = null;
  private gardenBirdWingR: THREE.Object3D | null = null;
  private gardenBirdFlapping = false;
  private gardenBirdElapsed = 0;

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

    // Pre-allocate Thor Mjölnir lightning bolts, thunder point light & expanding shockwave ring!
    this.thorLightningGroup.name = 'Thor_LightningStormVFX';
    this.thorLightningGroup.visible = false;

    this.thorLight = new THREE.PointLight(0x7dd3fc, 0, 14, 1.35);
    this.thorLightningGroup.add(this.thorLight);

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
      [6.8, 0.42, worldD + 1.15],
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

  setDoorOpen(which: 'front' | 'back', open: boolean): void {
    this.walls.setDoorOpen(which, open);
  }

  setCatFlapOpen(dir: -1 | 0 | 1): void {
    this.walls.setCatFlapOpen(dir);
  }

  /**
   * Pops up a cute 3D yellow flower (Raja/Billie) or small red rose (Queen Rani!)
   * right on the green grass lawn (`y = -0.11m`) with a bouncy spring-growth animation!
   */
  spawnGardenFlower(kind: GardenFlowerKind, x: number, z: number): void {
    const mesh =
      kind === 'red_rose' ? buildRedRoseFlowerMesh() : buildYellowGardenFlowerMesh();
    mesh.position.set(x, -0.11, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.01);
    this.gardenFlowersGroup.add(mesh);
    this.gardenFlowers.push({ mesh, age: 0, kind });

    // Cap lawn souvenirs cleanly at 18 blooms so GPU memory stays completely flat
    while (this.gardenFlowers.length > 18) {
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
    if (!active) {
      this.thorLight.intensity = 0;
    }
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

    if (this.thorLightningActive) {
      this.thorStormElapsed += dt;
      this.thorBoltRefreshTimer -= dt;
      if (this.thorBoltRefreshTimer <= 0) {
        this.thorBoltRefreshTimer = 0.065;
        this.regenerateThorBolts();
      }
      this.thorLight.position.copy(this.thorOrigin);
      this.thorOriginGlow.position.copy(this.thorOrigin);
      const initialBlast = Math.max(0, 1 - this.thorStormElapsed / 0.45);
      const flicker = 0.6 + Math.random() * 0.85;
      this.thorLight.intensity = 10 * flicker + initialBlast * 20;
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
  }
}
