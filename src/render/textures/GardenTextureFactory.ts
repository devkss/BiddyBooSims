import * as THREE from 'three';
import type { SeasonKind } from '../../config/season';
import { markSharedTexture } from '../resourceManager';

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

const lawnTexCache = new Map<string, THREE.CanvasTexture>();
let yorkstoneTexCache: THREE.CanvasTexture | null = null;
let barkTexCache: THREE.CanvasTexture | null = null;
let cedarTexCache: THREE.CanvasTexture | null = null;
let seedMixTexCache: THREE.CanvasTexture | null = null;
let mulchTexCache: THREE.CanvasTexture | null = null;
let houseBrickTexCache: THREE.CanvasTexture | null = null;
let gardenWallBrickTexCache: THREE.CanvasTexture | null = null;
let terracottaBrickTexCache: THREE.CanvasTexture | null = null;
let peaGravelTexCache: THREE.CanvasTexture | null = null;
let charcoalSlateTexCache: THREE.CanvasTexture | null = null;
let redGravelTexCache: THREE.CanvasTexture | null = null;
let pavementTexCache: THREE.CanvasTexture | null = null;
let sageCladdingTexCache: THREE.CanvasTexture | null = null;
let fenceTimberTexCache: THREE.CanvasTexture | null = null;
let leafClusterTexCache: THREE.CanvasTexture | null = null;
let blossomClusterTexCache: THREE.CanvasTexture | null = null;

/**
 * Generates a crisp, seamlessly tileable British garden lawn texture with subtle mowing bands,
 * organic multi-tone grass blades, clover specks, soil micro-mottling, and optional frost/snow dusting.
 * Cached per `(season, snowing)` key so switching seasons incurs zero texture leaks or stutters.
 */
export function createRealisticLawnTexture(
  season: SeasonKind,
  snowing: boolean
): THREE.CanvasTexture {
  const cacheKey = `${season}:${snowing ? 'snow' : 'clear'}`;
  const cached = lawnTexCache.get(cacheKey);
  if (cached) return cached;

  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(
    season === 'spring' ? 101 : season === 'summer' ? 202 : season === 'autumn' ? 303 : 404
  );

  // Seasonal British turf base tones
  const palettes: Record<
    SeasonKind,
    { base: string; stripeA: string; stripeB: string; blades: string[]; accent: string }
  > = {
    spring: {
      base: '#5c9c45',
      stripeA: 'rgba(130, 198, 92, 0.16)',
      stripeB: 'rgba(54, 102, 40, 0.14)',
      blades: ['#6db351', '#4d8a39', '#82c45e', '#3f762f', '#92cf6c'],
      accent: 'rgba(255, 252, 232, 0.45)', // Tiny spring daisies / clover buds
    },
    summer: {
      base: '#538e3d',
      stripeA: 'rgba(116, 178, 78, 0.18)',
      stripeB: 'rgba(42, 84, 32, 0.16)',
      blades: ['#5f9e46', '#467d33', '#71b052', '#3a6b29', '#7d9e48'],
      accent: 'rgba(246, 240, 195, 0.3)',
    },
    autumn: {
      base: '#688542',
      stripeA: 'rgba(148, 152, 74, 0.15)',
      stripeB: 'rgba(72, 88, 42, 0.16)',
      blades: ['#769148', '#5c7538', '#8c9c4c', '#9b7b3e', '#516932'],
      accent: 'rgba(186, 118, 52, 0.36)', // Subtle fallen dry leaf bits
    },
    winter: {
      base: '#5a784c',
      stripeA: 'rgba(136, 158, 128, 0.14)',
      stripeB: 'rgba(54, 72, 48, 0.16)',
      blades: ['#668557', '#4e6943', '#758f68', '#5c7352', '#899e7e'],
      accent: 'rgba(220, 236, 248, 0.28)', // Crisp winter frost flecks
    },
  };

  const pal = palettes[season];
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Subtle mowed British lawn stripes (periodic across 512px -> 100% seamless!)
  const stripeW = SIZE / 4;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.stripeA : pal.stripeB;
    ctx.fillRect(i * stripeW, 0, stripeW, SIZE);
  }

  // Organic soil & lush-patch mottling (wrapped across tile edges for seamless tiling)
  for (let i = 0; i < 140; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const r = 10 + rand() * 34;
    const dark = rand() > 0.48;
    const fill = dark
      ? `rgba(38, 58, 26, ${(0.045 + rand() * 0.05).toFixed(3)})`
      : `rgba(154, 198, 96, ${(0.04 + rand() * 0.045).toFixed(3)})`;
    ctx.fillStyle = fill;
    for (const ox of [-SIZE, 0, SIZE]) {
      for (const oy of [-SIZE, 0, SIZE]) {
        if (x + ox + r < 0 || x + ox - r > SIZE || y + oy + r < 0 || y + oy - r > SIZE) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine layered grass blade strokes (~3,200 crisp micro-blades)
  ctx.lineCap = 'round';
  for (let i = 0; i < 3200; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const len = 3 + rand() * 8;
    const ang = -Math.PI / 2 + (rand() - 0.5) * 1.45;
    ctx.strokeStyle = pal.blades[Math.floor(rand() * pal.blades.length)];
    ctx.lineWidth = 0.8 + rand() * 1.25;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Tiny seasonal ground flecks (daisies / clover / autumn bits / winter frost)
  ctx.fillStyle = pal.accent;
  for (let i = 0; i < 110; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const r = 1.1 + rand() * 2.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft snow / heavy frost dusting across grass when Weather is Snow
  if (snowing) {
    ctx.fillStyle = 'rgba(234, 244, 255, 0.52)';
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 130; i++) {
      const x = rand() * SIZE;
      const y = rand() * SIZE;
      const r = 12 + rand() * 34;
      ctx.fillStyle = `rgba(248, 252, 255, ${(0.18 + rand() * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  lawnTexCache.set(cacheKey, tex);
  return tex;
}

/**
 * Generates a realistic British Yorkstone / buff sandstone paving slab texture
 * with staggered flagstone courses, mortar joints & natural mineral speckle.
 */
export function createYorkstonePatioTexture(): THREE.CanvasTexture {
  if (yorkstoneTexCache) return yorkstoneTexCache;
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(771);

  // Warm sand-grey mortar base
  ctx.fillStyle = '#8b8378';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const slabColors = ['#cfc1ab', '#c4b59d', '#d6c8b2', '#beb098', '#cbbba3', '#d1c4ae'];
  const rows = 4;
  const rowH = SIZE / rows;
  const mortar = 5;

  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 3 : 4;
    const colW = SIZE / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.4;
    for (let c = -1; c <= cols; c++) {
      const x0 = c * colW + offset + mortar * 0.5;
      const y0 = r * rowH + mortar * 0.5;
      const w = colW - mortar;
      const h = rowH - mortar;
      const col = slabColors[Math.floor(rand() * slabColors.length)];
      ctx.fillStyle = col;
      ctx.fillRect(x0, y0, w, h);

      // Subtle warm sunlight gradient across each flagstone
      const grad = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
      grad.addColorStop(0, 'rgba(255,252,244,0.14)');
      grad.addColorStop(1, 'rgba(72,62,48,0.12)');
      ctx.fillStyle = grad;
      ctx.fillRect(x0, y0, w, h);

      // Natural sandstone grain speckles
      for (let s = 0; s < 48; s++) {
        const sx = x0 + rand() * w;
        const sy = y0 + rand() * h;
        const sr = 1 + rand() * 3.5;
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(92, 82, 68, 0.09)' : 'rgba(248, 242, 230, 0.1)';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  yorkstoneTexCache = tex;
  return tex;
}

/**
 * Generates realistic gnarled plum-tree bark texture (deep warm brown with horizontal lenticels & fissures).
 */
export function createPlumBarkTexture(): THREE.CanvasTexture {
  if (barkTexCache) return barkTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(882);

  ctx.fillStyle = '#4a3528';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Vertical bark ridges & dark furrows
  for (let i = 0; i < 180; i++) {
    const x = rand() * SIZE;
    const w = 2 + rand() * 6;
    ctx.fillStyle =
      rand() > 0.45 ? 'rgba(32, 20, 14, 0.28)' : 'rgba(104, 76, 56, 0.24)';
    ctx.fillRect(x, 0, w, SIZE);
  }

  // Characteristic cherry/plum horizontal lenticel bands
  for (let i = 0; i < 95; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const w = 8 + rand() * 22;
    ctx.fillStyle = 'rgba(138, 102, 78, 0.34)';
    ctx.fillRect(x, y, w, 1.5 + rand() * 1.5);
  }

  // Subtle green garden lichen/moss flecks
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = 'rgba(104, 126, 78, 0.22)';
    ctx.beginPath();
    ctx.arc(rand() * SIZE, rand() * SIZE, 3 + rand() * 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  barkTexCache = tex;
  return tex;
}

/**
 * Generates warm weathered cedar timber texture for the Bird Table & Squirrel Feeders.
 */
export function createWeatheredCedarTexture(): THREE.CanvasTexture {
  if (cedarTexCache) return cedarTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(993);

  ctx.fillStyle = '#9c6b43';
  ctx.fillRect(0, 0, SIZE, SIZE);

  for (let i = 0; i < 140; i++) {
    const y = rand() * SIZE;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(68, 42, 22, 0.16)' : 'rgba(186, 138, 92, 0.15)';
    ctx.fillRect(0, y, SIZE, 1 + rand() * 3);
  }

  // Plank seams
  ctx.fillStyle = 'rgba(48, 28, 14, 0.32)';
  for (let p = 1; p < 4; p++) {
    ctx.fillRect(0, (p * SIZE) / 4, SIZE, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  cedarTexCache = tex;
  return tex;
}

/**
 * Generates rich birdseed / peanut hopper mix texture for transparent feeders.
 */
export function createSeedMixTexture(): THREE.CanvasTexture {
  if (seedMixTexCache) return seedMixTexCache;
  const SIZE = 128;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(515);

  ctx.fillStyle = '#a87d45';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const seedColors = ['#e3c278', '#c69952', '#3d3733', '#d6b066', '#8f6234', '#f2dca0'];
  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = seedColors[Math.floor(rand() * seedColors.length)];
    ctx.beginPath();
    ctx.arc(rand() * SIZE, rand() * SIZE, 1.4 + rand() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  seedMixTexCache = tex;
  return tex;
}

/**
 * Generates dark rich garden bark-mulch soil texture for the Plum Tree ring & bush flowerbeds.
 */
export function createGardenMulchTexture(): THREE.CanvasTexture {
  if (mulchTexCache) return mulchTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(616);

  ctx.fillStyle = '#473325';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const chips = ['#5c4230', '#38251a', '#6b4d37', '#2d1e15', '#78583f'];
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = chips[Math.floor(rand() * chips.length)];
    ctx.fillRect(rand() * SIZE, rand() * SIZE, 3 + rand() * 9, 2 + rand() * 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  mulchTexCache = tex;
  return tex;
}

/**
 * Clean Victorian yellow-buff Cambridgeshire stock brickwork with signature double-course
 * red-terracotta horizontal string bands (matching user's real house photo all around!).
 * Designed for world-scale UV projection: W=512px -> 2.0m horizontal repeat, H=704px -> 2.75m (WALL_HEIGHT).
 */
export function createVictorianHouseBrickTexture(): THREE.CanvasTexture {
  if (houseBrickTexCache) return houseBrickTexCache;
  const W = 512;
  const H = 704; // Exact aspect match for 2.0m wide x 2.75m tall storey!
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(1884);

  // Clean pale warm lime mortar background
  ctx.fillStyle = '#ddd6c6';
  ctx.fillRect(0, 0, W, H);

  const buffShades = [
    '#cbb68d',
    '#c2ab82',
    '#d3c098',
    '#b8a179',
    '#c8b38a',
    '#bfa87e',
    '#cfc09e',
    '#ae9b7a',
  ];
  const terracottaShades = ['#b95b42', '#c4664d', '#ad5038', '#bf6047', '#a64c35'];

  // 34 courses across 2.75m (~8.1cm per brick course = authentic UK Victorian brickwork!)
  const courses = 34;
  const courseH = H / courses;
  const mortar = 2.4;
  // Standard UK brick width ~22cm -> ~9 bricks per 2.0m span
  const bricksPerRow = 9;
  const brickW = W / bricksPerRow;

  // Canvas Y=0 is top (y=2.75m); Canvas Y=H is bottom (y=0.0m).
  // Signature double terracotta horizontal string courses:
  // - Lower band right under windowsill level (~y=0.98..1.14m -> courses 20 & 21 from top)
  // - Upper band right above window/door header (~y=2.18..2.34m -> courses 5 & 6 from top)
  const terracottaRows = new Set([5, 6, 20, 21]);

  for (let r = 0; r < courses; r++) {
    const isRedBand = terracottaRows.has(r);
    const offset = r % 2 === 0 ? 0 : brickW * 0.5;
    const y0 = r * courseH + mortar * 0.5;
    const bh = courseH - mortar;

    for (let c = -1; c <= bricksPerRow; c++) {
      // Flemish-style subtle alternating header/stretcher feel while keeping seamless wrapping
      const x0 = c * brickW + offset + mortar * 0.5;
      const bw = brickW - mortar;
      const shadePool = isRedBand ? terracottaShades : buffShades;
      const baseHex = shadePool[Math.floor(rand() * shadePool.length)];
      ctx.fillStyle = baseHex;
      ctx.fillRect(x0, y0, bw, bh);

      // Subtle clean sunlit kiln gradient per brick
      const grad = ctx.createLinearGradient(x0, y0, x0, y0 + bh);
      grad.addColorStop(0, 'rgba(255, 250, 238, 0.14)');
      grad.addColorStop(1, 'rgba(54, 42, 30, 0.12)');
      ctx.fillStyle = grad;
      ctx.fillRect(x0, y0, bw, bh);

      // Clean mineral brick grain flecks
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(65, 50, 35, 0.08)' : 'rgba(252, 246, 234, 0.08)';
        ctx.fillRect(x0 + rand() * bw, y0 + rand() * bh, 2 + rand() * 4, 1.5 + rand() * 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  houseBrickTexCache = tex;
  return tex;
}

/**
 * Clean warm yellow-buff Victorian garden boundary wall brick texture with a crisp mid-height
 * red-terracotta accent course (for the Front Garden low brick wall & North stepped garden wall).
 */
export function createGardenWallBrickTexture(): THREE.CanvasTexture {
  if (gardenWallBrickTexCache) return gardenWallBrickTexCache;
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(1902);

  ctx.fillStyle = '#ddd5c4';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const buffShades = ['#ceb78f', '#c4ad84', '#d6c29c', '#baa279', '#cab48c', '#c1ab82'];
  const redShades = ['#ba5d43', '#c6684e', '#ae523a'];

  const courses = 18;
  const courseH = SIZE / courses;
  const bricksPerRow = 8;
  const brickW = SIZE / bricksPerRow;
  const mortar = 2.6;

  for (let r = 0; r < courses; r++) {
    const isStripe = r === 5 || r === 12;
    const offset = r % 2 === 0 ? 0 : brickW * 0.5;
    const y0 = r * courseH + mortar * 0.5;
    const bh = courseH - mortar;
    for (let c = -1; c <= bricksPerRow; c++) {
      const x0 = c * brickW + offset + mortar * 0.5;
      const bw = brickW - mortar;
      const pool = isStripe ? redShades : buffShades;
      ctx.fillStyle = pool[Math.floor(rand() * pool.length)];
      ctx.fillRect(x0, y0, bw, bh);

      ctx.fillStyle = 'rgba(255, 250, 238, 0.1)';
      ctx.fillRect(x0, y0, bw, bh * 0.35);
      ctx.fillStyle = 'rgba(55, 42, 28, 0.09)';
      ctx.fillRect(x0, y0 + bh * 0.72, bw, bh * 0.28);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  gardenWallBrickTexCache = tex;
  return tex;
}

/**
 * Clean red-terracotta brick-on-edge coping & segmental arch lintel texture.
 */
export function createTerracottaBrickTexture(): THREE.CanvasTexture {
  if (terracottaBrickTexCache) return terracottaBrickTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(1911);

  ctx.fillStyle = '#d8d0c0';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const reds = ['#bc5e45', '#c86a50', '#b1533b', '#c2644a', '#a94d36'];
  const cols = 10;
  const w = SIZE / cols;
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = reds[Math.floor(rand() * reds.length)];
    ctx.fillRect(c * w + 1.5, 2, w - 3, SIZE - 4);
    ctx.fillStyle = 'rgba(255, 245, 235, 0.12)';
    ctx.fillRect(c * w + 1.5, 2, w - 3, SIZE * 0.25);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  terracottaBrickTexCache = tex;
  return tex;
}

/**
 * Realistic British light beige/cream pea-gravel texture for the Front Garden & side driveway.
 */
export function createPeaGravelTexture(): THREE.CanvasTexture {
  if (peaGravelTexCache) return peaGravelTexCache;
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2104);

  ctx.fillStyle = '#c5ba9f';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const pebbles = [
    '#dfd6c2',
    '#cfc4ab',
    '#b8ac92',
    '#a69a82',
    '#e7dfd0',
    '#9a8e78',
    '#c7b897',
    '#877c6a',
  ];
  for (let i = 0; i < 4200; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const rx = 2.2 + rand() * 3.8;
    const ry = 1.8 + rand() * 3.0;
    const ang = rand() * Math.PI;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = pebbles[Math.floor(rand() * pebbles.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.22, -ry * 0.22, rx * 0.4, ry * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  peaGravelTexCache = tex;
  return tex;
}

/**
 * Rich charcoal-grey natural riven slate texture for the Front Garden stepping stones.
 */
export function createCharcoalSlateTexture(): THREE.CanvasTexture {
  if (charcoalSlateTexCache) return charcoalSlateTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2219);

  ctx.fillStyle = '#4c5259';
  ctx.fillRect(0, 0, SIZE, SIZE);

  for (let i = 0; i < 160; i++) {
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(98, 106, 116, 0.14)' : 'rgba(34, 38, 44, 0.16)';
    ctx.fillRect(rand() * SIZE, rand() * SIZE, 18 + rand() * 52, 5 + rand() * 14);
  }
  // Subtle crisp slate edge bevel
  ctx.strokeStyle = 'rgba(28, 32, 36, 0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, SIZE - 6, SIZE - 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  charcoalSlateTexCache = tex;
  return tex;
}

/**
 * Reddish-terracotta gravel border texture matching the left-hand West garden bed in Photo 2.
 */
export function createRedGravelTexture(): THREE.CanvasTexture {
  if (redGravelTexCache) return redGravelTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2308);

  ctx.fillStyle = '#7e483c';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const stones = ['#945849', '#6e3c32', '#a36455', '#5d322a', '#8c5345', '#76463b'];
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = stones[Math.floor(rand() * stones.length)];
    ctx.beginPath();
    ctx.arc(rand() * SIZE, rand() * SIZE, 1.5 + rand() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  redGravelTexCache = tex;
  return tex;
}

/**
 * Weathered British concrete/tarmac street footpath texture.
 */
export function createPavementTexture(): THREE.CanvasTexture {
  if (pavementTexCache) return pavementTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2412);

  ctx.fillStyle = '#8b8a85';
  ctx.fillRect(0, 0, SIZE, SIZE);

  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(175, 174, 168, 0.16)' : 'rgba(62, 62, 58, 0.16)';
    ctx.fillRect(rand() * SIZE, rand() * SIZE, 2 + rand() * 4, 2 + rand() * 4);
  }
  // Subtle paving slab joint lines
  ctx.fillStyle = 'rgba(55, 55, 52, 0.25)';
  ctx.fillRect(0, SIZE / 2, SIZE, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  pavementTexCache = tex;
  return tex;
}

/**
 * Soft putty-sage vertical tongue-and-groove timber cladding for the West Garden Summer House.
 */
export function createSageCladdingTexture(): THREE.CanvasTexture {
  if (sageCladdingTexCache) return sageCladdingTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2505);

  ctx.fillStyle = '#a4b29f';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const planks = 12;
  const pw = SIZE / planks;
  const tones = ['#a6b4a1', '#9eae99', '#adbba8', '#9aa995', '#a3b19e'];
  for (let p = 0; p < planks; p++) {
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    ctx.fillRect(p * pw + 1, 0, pw - 2, SIZE);
    // Tongue-and-groove vertical shadow seam
    ctx.fillStyle = 'rgba(42, 54, 42, 0.34)';
    ctx.fillRect(p * pw, 0, 2, SIZE);
    ctx.fillStyle = 'rgba(235, 245, 232, 0.18)';
    ctx.fillRect(p * pw + 2, 0, 1.5, SIZE);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  sageCladdingTexCache = tex;
  return tex;
}

/**
 * Warm natural vertical slatted British wooden garden fence texture.
 */
export function createFenceTimberTexture(): THREE.CanvasTexture {
  if (fenceTimberTexCache) return fenceTimberTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(2617);

  ctx.fillStyle = '#927557';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const slats = 10;
  const sw = SIZE / slats;
  const slatTones = ['#9a7c5d', '#8c6f52', '#a18466', '#83674c', '#957859'];
  for (let s = 0; s < slats; s++) {
    ctx.fillStyle = slatTones[Math.floor(rand() * slatTones.length)];
    ctx.fillRect(s * sw + 1.5, 0, sw - 3, SIZE);
    ctx.fillStyle = 'rgba(44, 30, 18, 0.38)';
    ctx.fillRect(s * sw, 0, 2.2, SIZE);
    // Subtle vertical wood grain
    for (let g = 0; g < 8; g++) {
      ctx.fillStyle = 'rgba(58, 40, 24, 0.11)';
      ctx.fillRect(s * sw + 2 + rand() * (sw - 4), 0, 1.2, SIZE);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  fenceTimberTexCache = tex;
  return tex;
}

/**
 * High-realism botanical alpha-cutout leafy branch sprig texture (256x256 RGBA).
 * Painted in luminous neutral-white/soft-sage luminance so InstancedMesh per-instance colors
 * cleanly drive Spring fresh green, Summer deep emerald, and Autumn amber/crimson foliage!
 */
export function createLeafClusterTexture(): THREE.CanvasTexture {
  if (leafClusterTexCache) return leafClusterTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(3109);

  ctx.clearRect(0, 0, SIZE, SIZE);

  // Thin central woody twig stem
  ctx.strokeStyle = 'rgba(92, 68, 48, 0.85)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(SIZE * 0.5, SIZE * 0.9);
  ctx.quadraticCurveTo(SIZE * 0.48, SIZE * 0.52, SIZE * 0.52, SIZE * 0.16);
  ctx.stroke();

  // 22 overlapping botanical oval-pointed plum/shrub leaves radiating naturally
  const leafAngles = [
    -2.55, -2.15, -1.78, -1.35, -0.95, -0.58, -0.22, 0.16, 0.54, 0.92, 1.34,
    1.76, 2.18, 2.58, -1.95, -1.12, -0.38, 0.35, 1.15, 1.98, -0.75, 0.72,
  ];
  for (let i = 0; i < leafAngles.length; i++) {
    const ang = leafAngles[i] + (rand() - 0.5) * 0.25;
    const dist = (i < 14 ? 32 : 12) + rand() * (i < 14 ? 54 : 34);
    const cx = SIZE * 0.5 + Math.cos(ang) * dist;
    const cy = SIZE * 0.5 + Math.sin(ang) * dist * 0.92;
    const len = 30 + rand() * 24;
    const wid = len * (0.44 + rand() * 0.14);

    // Bright neutral luminance shades so THREE.Color instance tints stay vivid and natural!
    const lum = Math.round(196 + rand() * 54);
    const lumG = Math.min(255, lum + 8);
    const lumB = Math.max(170, lum - 10);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang + (rand() - 0.5) * 0.45);

    const grad = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
    grad.addColorStop(0, `rgb(${Math.round(lum * 0.78)}, ${Math.round(lumG * 0.82)}, ${Math.round(lumB * 0.75)})`);
    grad.addColorStop(0.55, `rgb(${lum}, ${lumG}, ${lumB})`);
    grad.addColorStop(1, `rgb(${Math.min(255, lum + 18)}, ${Math.min(255, lumG + 18)}, ${Math.min(255, lumB + 12)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-len * 0.52, 0);
    ctx.quadraticCurveTo(-len * 0.08, -wid, len * 0.54, 0);
    ctx.quadraticCurveTo(-len * 0.08, wid, -len * 0.52, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle crisp leaf edge & central midrib vein
    ctx.strokeStyle = 'rgba(72, 92, 58, 0.26)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 255, 238, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, 0);
    ctx.lineTo(len * 0.38, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  leafClusterTexCache = tex;
  return tex;
}

/**
 * Delicate 5-petal white & blush-pink Spring plum blossom cluster alpha-cutout texture (128x128 RGBA).
 */
export function createBlossomClusterTexture(): THREE.CanvasTexture {
  if (blossomClusterTexCache) return blossomClusterTexCache;
  const SIZE = 128;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(3211);

  ctx.clearRect(0, 0, SIZE, SIZE);

  const blooms = [
    { x: 64, y: 60, r: 22 },
    { x: 34, y: 42, r: 17 },
    { x: 92, y: 46, r: 16 },
    { x: 42, y: 88, r: 16 },
    { x: 86, y: 84, r: 17 },
  ];

  for (const b of blooms) {
    const blush = rand() > 0.42;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + rand() * 0.25;
      const px = b.x + Math.cos(a) * b.r * 0.56;
      const py = b.y + Math.sin(a) * b.r * 0.56;
      ctx.fillStyle = blush ? '#ffe8ef' : '#fffafc';
      ctx.beginPath();
      ctx.arc(px, py, b.r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
    // Warm rosy center + golden pollen dots
    ctx.fillStyle = '#f2a7be';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  blossomClusterTexCache = tex;
  return tex;
}
