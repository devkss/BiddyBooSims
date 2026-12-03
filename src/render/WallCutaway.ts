import * as THREE from 'three';
import familyMosaicWallDataUrl from '../assets/family_mosaic_wall.jpg?inline';
import marvelSofaWallAtlasDataUrl from '../assets/marvel_sofa_wall_atlas.jpg?inline';
import mumDadPortraitDataUrl from '../assets/mum_dad_portrait.jpg?inline';
import petGalleryAtlasDataUrl from '../assets/pet_gallery_atlas.jpg?inline';
import stairwellLeibovitzDataUrl from '../assets/stairwell_leibovitz_poster.jpg?inline';
import stairwellSepiaDataUrl from '../assets/stairwell_sepia_canvas.jpg?inline';
import stairCornerComicsAtlasDataUrl from '../assets/stair_corner_comics_atlas.jpg?inline';
import stairCornerCardsAtlasDataUrl from '../assets/stair_corner_cards_atlas.jpg?inline';
import kandyFrontDoorSignDataUrl from '../assets/kandy_front_door_sign.jpg?inline';
import {
  buildBackDoorAssembly,
  buildFrontDoorAssembly,
} from './models/exteriorDoors';
import { buildCatKeyHoldersAssembly } from './models/catKeyHolders';
import {
  buildStairCornerDividerWall,
  buildStairCornerNorthWall,
} from './models/stairCornerDisplay';
import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
  LIVING_CHIMNEY_BREAST,
  WALL_CUTAWAY_HEIGHT,
  WALL_HEIGHT,
  WALL_SEGMENTS,
  WALL_THICKNESS,
  TILE_SIZE,
  type WallSegmentDef,
} from '../config/houseLayout';

export type WallCutawayMode = 'auto' | 'down' | 'up';

interface AnimatedWallPart {
  def: WallSegmentDef;
  fullGroup: THREE.Group;
  cutawayGroup: THREE.Group;
  currentBlend: number; // 1 = full wall, 0 = cut away
}

function makeWallMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.02,
  });
}

function createWindowGlassMat(frosted = false): THREE.MeshStandardMaterial {
  if (frosted) {
    return new THREE.MeshStandardMaterial({
      color: 0xdfedf3,
      roughness: 0.72,
      metalness: 0.04,
      transparent: true,
      opacity: 0.76,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: 0xaedcf7,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
  });
}

/**
 * Creates a seamless 2.0m x 2.75m (WALL_HEIGHT) ceramic Bathroom wall tile texture
 * matching user's real bathroom photos:
 * - Warm creamy off-white square ceramic wall tiles (~18cm) with crisp light-grey grout
 * - Organically scattered muted slate blue-grey accent square tiles (~14%)
 * - Continuous dappled blue-grey & cream mini-mosaic horizontal border strip at waist height (y = 0.88..0.96m)!
 * - Crisp white skirting board base along y = 0..0.11m
 */
function createBathWallTileMaterial(): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return makeWallMaterial(0xf1ede3);
  }
  const W = 512; // Represents 2.0m horizontal span (repeats seamlessly via RepeatWrapping!)
  const H = 704; // Represents WALL_HEIGHT (2.75m) exact vertical span
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Grout background
  ctx.fillStyle = '#c8c5bc';
  ctx.fillRect(0, 0, W, H);

  const cols = 11; // 2.0m / 11 ≈ 18.2cm square tiles
  const rows = 15; // 2.75m / 15 ≈ 18.3cm square tiles
  const tileW = W / cols;
  const tileH = H / rows;
  const grout = 2.2;

  const creamShades = ['#f2eee4', '#ede8dd', '#f5f1e8', '#ebe6da', '#f0ece2'];
  const accentShades = ['#96a8b2', '#899ca7', '#a2b2bb', '#90a2ac'];

  // Deterministic pseudo-random pattern with organic scattered blue-grey square accents
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const h = ((r * 73 + c * 151 + r * c * 29 + 17) >>> 0) % 100;
      const isAccent = h < 14;
      const color = isAccent
        ? accentShades[h % accentShades.length]
        : creamShades[h % creamShades.length];

      const x0 = c * tileW + grout / 2;
      const y0 = r * tileH + grout / 2;
      const tw = tileW - grout;
      const th = tileH - grout;

      ctx.fillStyle = color;
      ctx.fillRect(x0, y0, tw, th);

      // Subtle glossy ceramic glaze top-left highlight & bottom-right micro-bevel
      const grad = ctx.createLinearGradient(x0, y0, x0 + tw, y0 + th);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
      grad.addColorStop(1, 'rgba(35, 42, 48, 0.06)');
      ctx.fillStyle = grad;
      ctx.fillRect(x0, y0, tw, th);
    }
  }

  // Signature Horizontal Dappled Blue-Grey & Cream Mini-Mosaic Border Strip at y = 0.88m .. 0.96m!
  // (Canvas Y = 0 is top y=2.75m; Canvas Y = H is floor y=0.0m)
  const bandTopY = H * (1 - 0.96 / WALL_HEIGHT);
  const bandBotY = H * (1 - 0.88 / WALL_HEIGHT);
  const bandH = bandBotY - bandTopY;

  ctx.fillStyle = '#adb4b8';
  ctx.fillRect(0, bandTopY - 1.5, W, bandH + 3);

  const microCols = 64;
  const microRows = 2;
  const mw = W / microCols;
  const mh = bandH / microRows;
  const mosaicPalette = [
    '#5e7888',
    '#748d9b',
    '#8fa4b0',
    '#b5c3ca',
    '#d8dfe2',
    '#ece9e0',
    '#67808f',
    '#9db0ba',
  ];
  for (let mr = 0; mr < microRows; mr++) {
    for (let mc = 0; mc < microCols; mc++) {
      const idx = (mc * 19 + mr * 37 + (mc % 5) * 7) % mosaicPalette.length;
      ctx.fillStyle = mosaicPalette[idx];
      ctx.fillRect(mc * mw + 0.8, bandTopY + mr * mh + 0.8, mw - 1.6, mh - 1.6);
    }
  }

  // Crisp White Base Skirting Strip along floor edge (y = 0 .. 0.11m)
  const skirtH = H * (0.11 / WALL_HEIGHT);
  ctx.fillStyle = '#f8f8f5';
  ctx.fillRect(0, H - skirtH, W, skirtH);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, H - skirtH, W, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;

  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: 0.34, // Glossy ceramic glaze sheen!
    metalness: 0.04,
  });
}

function createFrameMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
  });
}

/**
 * Creates a canvas texture plaque (e.g. "KANDY" front door plate or "KITCHEN DISCO" neon).
 */
function makeSignTexture(
  text: string,
  bgColor: string,
  fgColor: string,
  glow = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 140;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.font = 'bold 54px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = fgColor;
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = fgColor;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WallCutawaySystem {
  readonly floorGroups: [THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
  ];
  private wallParts: AnimatedWallPart[] = [];
  private bathWallTileMat: THREE.MeshStandardMaterial;
  private kandyFrontDoorSignTex: THREE.Texture | null = null;
  mode: WallCutawayMode = 'auto';

  private houseCenter = new THREE.Vector3(
    (GRID_WIDTH * TILE_SIZE) / 2,
    0,
    (GRID_DEPTH * TILE_SIZE) / 2
  );

  constructor() {
    this.floorGroups[0].name = 'Walls_Floor_0';
    this.floorGroups[1].name = 'Walls_Floor_1';
    this.bathWallTileMat = createBathWallTileMaterial();
    this.kandyFrontDoorSignTex = this.loadInlinedPhotoTexture(
      kandyFrontDoorSignDataUrl,
      1024,
      512,
      '#f4f3ee'
    );
    for (const seg of WALL_SEGMENTS) {
      this.buildWallSegment(seg);
    }
    this.addWallDecorDetails();
  }

  private buildWallSegment(def: WallSegmentDef): void {
    const isHorizontal = def.z1 === def.z2;
    const totalTiles = isHorizontal
      ? Math.abs(def.x2 - def.x1)
      : Math.abs(def.z2 - def.z1);

    const baseY = def.floor * FLOOR_HEIGHT;
    const fullGroup = new THREE.Group();
    const cutawayGroup = new THREE.Group();
    const innerMat = makeWallMaterial(def.innerColor);
    const outerMat =
      def.outerColor !== def.innerColor ? makeWallMaterial(def.outerColor) : innerMat;
    const bathTileMat = def.innerPattern === 'bath_wall_tiles' ? this.bathWallTileMat : null;

    // Select crisp per-face materials:
    // - Bathroom tiled walls get world-aligned glossy ceramic tiles strictly on the Bathroom-facing inner side!
    // - Painted two-sided walls (Kitchen green vs Living cream, Slate South bath wall vs exterior render) match both sides!
    let wallMat: THREE.Material | THREE.Material[];
    if (bathTileMat) {
      if (isHorizontal) {
        // Horizontal wall (e.g. f1_north_bath: outwardNormal z=-1 -> interior Bathroom face is +Z index 4!)
        const northIsOuter = def.outwardNormal.z < 0;
        const posZMat = northIsOuter ? bathTileMat : outerMat;
        const negZMat = northIsOuter ? outerMat : bathTileMat;
        wallMat = [innerMat, innerMat, innerMat, innerMat, posZMat, negZMat];
      } else {
        // Vertical wall:
        // - f1_west_bath (outwardNormal x=-1): interior Bathroom face is +X (index 0), exterior is -X (index 1)
        // - f1_bath_divider (outwardNormal x=+1): interior Bathroom face is -X (index 1), Landing/Bed2 is +X (index 0)
        const westIsOuter = def.outwardNormal.x < 0;
        const posXMat = westIsOuter ? bathTileMat : outerMat;
        const negXMat = westIsOuter ? outerMat : bathTileMat;
        wallMat = [posXMat, negXMat, innerMat, innerMat, innerMat, innerMat];
      }
    } else if (def.exterior && outerMat !== innerMat) {
      if (isHorizontal) {
        const posZMat = def.outwardNormal.z > 0 ? outerMat : innerMat;
        const negZMat = def.outwardNormal.z < 0 ? outerMat : innerMat;
        wallMat = [innerMat, innerMat, innerMat, innerMat, posZMat, negZMat];
      } else {
        const posXMat = def.outwardNormal.x > 0 ? outerMat : innerMat;
        const negXMat = def.outwardNormal.x < 0 ? outerMat : innerMat;
        wallMat = [posXMat, negXMat, innerMat, innerMat, innerMat, innerMat];
      }
    } else if (!def.exterior && outerMat !== innerMat) {
      wallMat = !isHorizontal
        ? [outerMat, innerMat, innerMat, innerMat, innerMat, innerMat] // +X outerColor, -X innerColor
        : [innerMat, innerMat, innerMat, innerMat, outerMat, innerMat]; // +Z outerColor, -Z innerColor
    } else {
      wallMat = innerMat;
    }

    const frameMat = createFrameMat();
    const glassMat = createWindowGlassMat(false);
    const frostedGlassMat = createWindowGlassMat(true);

    // Sort openings along segment
    const openings = [...(def.openings ?? [])].sort((a, b) => a.start - b.start);

    const addBox = (
      target: THREE.Group,
      startTile: number,
      endTile: number,
      yBottom: number,
      yTop: number,
      mat: THREE.Material | THREE.Material[],
      thickness = WALL_THICKNESS,
      applyWorldWallUV = false
    ) => {
      const span = (endTile - startTile) * TILE_SIZE;
      const height = yTop - yBottom;
      if (span <= 0.001 || height <= 0.001) return;

      const geo = isHorizontal
        ? new THREE.BoxGeometry(span, height, thickness)
        : new THREE.BoxGeometry(thickness, height, span);

      // World-scale UV projection guarantees square tiles & exact horizontal mosaic band
      // alignment across windows, doorways, corners, and cutaway stubs!
      if (applyWorldWallUV) {
        const posAttr = geo.attributes.position;
        const uvAttr = geo.attributes.uv;
        const midM = ((startTile + endTile) / 2) * TILE_SIZE;
        const midY = (yBottom + yTop) / 2;
        const TILE_REPEAT_W = 2.0; // Matches W=512px -> 2.0m horizontal repeat
        for (let i = 0; i < posAttr.count; i++) {
          const horizLocal = isHorizontal ? posAttr.getX(i) : posAttr.getZ(i);
          const vertLocal = posAttr.getY(i);
          uvAttr.setXY(
            i,
            (midM + horizLocal) / TILE_REPEAT_W,
            (midY + vertLocal) / WALL_HEIGHT
          );
        }
        uvAttr.needsUpdate = true;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const midTile = (startTile + endTile) / 2;
      const wx = isHorizontal
        ? (Math.min(def.x1, def.x2) + midTile) * TILE_SIZE
        : def.x1 * TILE_SIZE;
      const wz = isHorizontal
        ? def.z1 * TILE_SIZE
        : (Math.min(def.z1, def.z2) + midTile) * TILE_SIZE;
      mesh.position.set(wx, baseY + yBottom + height / 2, wz);
      target.add(mesh);
    };

    const useWallUV = bathTileMat !== null;
    let cursor = 0;
    for (const op of openings) {
      // Solid section before opening
      if (op.start > cursor) {
        addBox(fullGroup, cursor, op.start, 0, WALL_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);
        addBox(cutawayGroup, cursor, op.start, 0, WALL_CUTAWAY_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);
      }

      if (op.kind === 'window') {
        // Sill + Header + Window Glass (frosted privacy glass in Bathroom!) + White Casement Frame
        addBox(fullGroup, op.start, op.end, 0, 1.04, wallMat, WALL_THICKNESS, useWallUV);
        addBox(fullGroup, op.start, op.end, 2.18, WALL_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);
        addBox(
          fullGroup,
          op.start,
          op.end,
          1.04,
          2.18,
          op.frosted ? frostedGlassMat : glassMat,
          0.04
        );
        // Outer white frame: sill, top header, & left/right vertical jambs
        addBox(fullGroup, op.start, op.end, 1.0, 1.07, frameMat, WALL_THICKNESS + 0.05);
        addBox(fullGroup, op.start, op.end, 2.15, 2.21, frameMat, WALL_THICKNESS + 0.04);
        addBox(fullGroup, op.start, op.start + 0.09, 1.04, 2.18, frameMat, WALL_THICKNESS + 0.03);
        addBox(fullGroup, op.end - 0.09, op.end, 1.04, 2.18, frameMat, WALL_THICKNESS + 0.03);

        const layout = op.paneLayout ?? 'double_vertical';
        const mid = (op.start + op.end) / 2;
        if (layout === 'double_vertical') {
          // Classic 50/50 UK double casement vertical center mullion
          addBox(fullGroup, mid - 0.06, mid + 0.06, 1.04, 2.18, frameMat, WALL_THICKNESS + 0.02);
        } else if (layout === 'top_third') {
          // Horizontal transom bar splitting top 1/3 fanlight pane above bottom 2/3 pane!
          // Glass opening is y = 1.04 .. 2.18 (H = 1.14m) -> 2/3 mark = 1.04 + 0.76 = 1.80m!
          addBox(fullGroup, op.start + 0.06, op.end - 0.06, 1.77, 1.83, frameMat, WALL_THICKNESS + 0.03);
        } else if (layout === 'georgian_grid') {
          // Classic UK UPVC Georgian 6-over-6 casement window matching user's photo:
          // - Prominent horizontal transom bar with centered white casement handle splitting
          //   upper opening sash (y = 1.70..2.15) & lower fixed sash (y = 1.07..1.63)
          // - 2 slim vertical white Georgian bars (3 equal columns) + 1 slim horizontal Georgian bar
          //   in BOTH upper and lower sashes (3x2 = 6 panes above + 3x2 = 6 panes below)!
          const clearStart = op.start + 0.09;
          const clearEnd = op.end - 0.09;
          const clearSpan = clearEnd - clearStart;
          const barHalfTile = 0.026; // ~2.6cm crisp white Georgian astragal width
          const barDepth = 0.058; // Proud of 0.04m glass on both inside & outside faces

          // Main horizontal transom + inner upper-sash rail + centered white casement handle
          addBox(fullGroup, op.start + 0.06, op.end - 0.06, 1.63, 1.705, frameMat, WALL_THICKNESS + 0.035);
          // Subtle inner sash rebate along left, right & top of upper opening sash
          addBox(fullGroup, clearStart, clearStart + 0.045, 1.70, 2.15, frameMat, WALL_THICKNESS + 0.015);
          addBox(fullGroup, clearEnd - 0.045, clearEnd, 1.70, 2.15, frameMat, WALL_THICKNESS + 0.015);
          addBox(fullGroup, clearStart, clearEnd, 2.115, 2.15, frameMat, WALL_THICKNESS + 0.015);
          // Centered white casement latch handle right on the transom sash rail
          addBox(fullGroup, mid - 0.14, mid + 0.14, 1.665, 1.695, frameMat, WALL_THICKNESS + 0.08);

          // 2 slim vertical Georgian glazing bars at 1/3 and 2/3 across clear width (both halves!)
          for (const frac of [1 / 3, 2 / 3]) {
            const vx = clearStart + clearSpan * frac;
            addBox(fullGroup, vx - barHalfTile, vx + barHalfTile, 1.07, 1.63, frameMat, barDepth);
            addBox(fullGroup, vx - barHalfTile, vx + barHalfTile, 1.705, 2.12, frameMat, barDepth);
          }

          // 2 slim horizontal Georgian glazing bars (mid-lower sash y=1.35m & mid-upper sash y=1.91m)
          addBox(fullGroup, clearStart, clearEnd, 1.337, 1.363, frameMat, barDepth);
          addBox(fullGroup, clearStart + 0.04, clearEnd - 0.04, 1.899, 1.925, frameMat, barDepth);
        } else if (layout === 'single') {
          // Clean single-pane window (no center mullion) with tiny white casement handle on bottom rail!
          addBox(fullGroup, mid - 0.12, mid + 0.12, 1.07, 1.105, frameMat, WALL_THICKNESS + 0.07);
        }

        // Optional slatted Venetian blinds covering the top quarter of the window (white or custom color, keeping frame white)!
        if (op.blindsTopQuarter) {
          const span = (op.end - op.start) * TILE_SIZE - 0.08;
          const midTile = (op.start + op.end) / 2;
          const blindHex = op.blindsColor ?? 0xfafaf8;
          const isTintedBlind = blindHex !== 0xfafaf8;
          const blindMat = new THREE.MeshStandardMaterial({
            color: blindHex,
            roughness: isTintedBlind ? 0.52 : 0.42,
            metalness: 0.02,
          });
          const cordMat = new THREE.MeshStandardMaterial({
            color: isTintedBlind ? 0x4b2f1c : 0xe2e5e9,
            roughness: 0.7,
          });
          const inwardOffset = 0.052; // Mount cleanly inside the room recess (opposite outwardNormal)
          const bx = isHorizontal
            ? (Math.min(def.x1, def.x2) + midTile) * TILE_SIZE
            : def.x1 * TILE_SIZE - (def.outwardNormal.x || 0) * inwardOffset;
          const bz = isHorizontal
            ? def.z1 * TILE_SIZE - (def.outwardNormal.z || 0) * inwardOffset
            : (Math.min(def.z1, def.z2) + midTile) * TILE_SIZE;

          const blindsGroup = new THREE.Group();
          blindsGroup.position.set(bx, baseY, bz);
          if (!isHorizontal) {
            // Orient local +Z strictly inward toward the room interior!
            blindsGroup.rotation.y = def.outwardNormal.x > 0 ? -Math.PI / 2 : Math.PI / 2;
          } else if (def.outwardNormal.z > 0) {
            blindsGroup.rotation.y = Math.PI;
          }

          // Slatted Venetian blinds covering the configured fraction of the 1.14m glass opening
          // (defaults to 0.25 = top quarter; e.g. 0.20 = 1/5 of the way down for Living Room East window!)
          const dropFrac = Math.max(0.1, Math.min(0.95, op.blindsDropFraction ?? 0.25));
          const dropH = 1.14 * dropFrac;
          const botY = 2.18 - dropH;

          const headrail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.042, 0.048), blindMat);
          headrail.position.set(0, 2.155, 0);
          headrail.castShadow = true;
          blindsGroup.add(headrail);

          // Crisp tilted horizontal Venetian slats cascading evenly from headrail down to bottom rail
          const slatSpan = Math.max(0.04, 2.12 - (botY + 0.02));
          const slatCount = Math.max(3, Math.round(slatSpan / 0.032) + 1);
          const slatStep = slatCount > 1 ? slatSpan / (slatCount - 1) : 0;
          for (let s = 0; s < slatCount; s++) {
            const sy = 2.12 - s * slatStep;
            const slat = new THREE.Mesh(new THREE.BoxGeometry(span - 0.01, 0.008, 0.036), blindMat);
            slat.position.set(0, sy, 0);
            slat.rotation.x = 0.26; // Subtle crisp Venetian slat tilt
            slat.castShadow = true;
            blindsGroup.add(slat);
          }

          // Weighted bottom blind bar at exact drop fraction (e.g. y = 1.952m for 1/5, y = 1.895m for 1/4)
          const botRail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.022, 0.04), blindMat);
          botRail.position.set(0, botY, 0);
          botRail.castShadow = true;
          blindsGroup.add(botRail);

          // Twin vertical ladder cords + slim tilt wand dangling cleanly down one side
          const cordLen = Math.max(0.08, 2.155 - botY);
          const cordMidY = (2.155 + botY) / 2;
          for (const cx of [-span * 0.34, span * 0.34]) {
            const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, cordLen, 6), cordMat);
            cord.position.set(cx, cordMidY, 0);
            blindsGroup.add(cord);
          }
          const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.42, 8), blindMat);
          wand.position.set(span * 0.44, 1.94, 0.015);
          blindsGroup.add(wand);

          fullGroup.add(blindsGroup);
        }

        // Cutaway stub stays solid below windows
        addBox(cutawayGroup, op.start, op.end, 0, WALL_CUTAWAY_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);
      } else if (op.kind === 'door') {
        // Header above door
        addBox(fullGroup, op.start, op.end, 2.18, WALL_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);

        if (def.exterior) {
          // Photo-matched 3D White UPVC Exterior Doors with real frosted glass cutouts!
          // - Front Door (`label === 'KANDY'`): 4-panel moulded door w/ semi-circular sunburst frosted glass arch,
          //   brass letterbox & handle, plus the illustrated cross-stitch "KANDY" sign centered above!
          // - Back Door (Kitchen South): half-glazed stippled frosted glass UPVC door w/ white microchip cat flap,
          //   silver handle + red-fob key, and adjacent Kitchen light switch!
          const midOffset = (op.start + op.end) / 2;
          const doorAssembly =
            op.label === 'KANDY'
              ? buildFrontDoorAssembly(this.kandyFrontDoorSignTex)
              : buildBackDoorAssembly(Boolean(op.hasCatFlap));

          if (isHorizontal) {
            const wx = (Math.min(def.x1, def.x2) + midOffset) * TILE_SIZE;
            const wz = def.z1 * TILE_SIZE;
            doorAssembly.position.set(wx, baseY, wz);
            doorAssembly.rotation.y = def.outwardNormal.z > 0 ? Math.PI : 0;
          } else {
            const wx = def.x1 * TILE_SIZE;
            const wz = (Math.min(def.z1, def.z2) + midOffset) * TILE_SIZE;
            doorAssembly.position.set(wx, baseY, wz);
            doorAssembly.rotation.y = def.outwardNormal.x > 0 ? -Math.PI / 2 : Math.PI / 2;
          }
          fullGroup.add(doorAssembly);

          // Crisp white low threshold curb in cutaway mode so door openings stay unmistakable
          addBox(
            cutawayGroup,
            op.start + 0.08,
            op.end - 0.08,
            0,
            0.08,
            frameMat,
            WALL_THICKNESS + 0.06
          );
        } else {
          // Open white interior doorframe posts (Bathroom, Bedroom 1, Bedroom 2)
          addBox(fullGroup, op.start, op.start + 0.14, 0, 2.18, frameMat, WALL_THICKNESS + 0.04);
          addBox(fullGroup, op.end - 0.14, op.end, 0, 2.18, frameMat, WALL_THICKNESS + 0.04);
        }
      } else if (op.kind === 'archway') {
        // Wide open archway between Kitchen & Living Room
        addBox(fullGroup, op.start, op.end, 2.28, WALL_HEIGHT, wallMat);
        addBox(fullGroup, op.start, op.start + 0.14, 0, 2.28, frameMat, WALL_THICKNESS + 0.03);
        addBox(fullGroup, op.end - 0.14, op.end, 0, 2.28, frameMat, WALL_THICKNESS + 0.03);
      }

      cursor = op.end;
    }

    if (cursor < totalTiles) {
      addBox(fullGroup, cursor, totalTiles, 0, WALL_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);
      addBox(cutawayGroup, cursor, totalTiles, 0, WALL_CUTAWAY_HEIGHT, wallMat, WALL_THICKNESS, useWallUV);
    }

    // Skirting board strip along base of interior walls for polished dollhouse feel
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    if (openings.length === 0) {
      addBox(fullGroup, 0, totalTiles, 0, 0.11, skirtMat, WALL_THICKNESS + 0.025);
    }

    this.floorGroups[def.floor].add(fullGroup);
    this.floorGroups[def.floor].add(cutawayGroup);

    this.wallParts.push({
      def,
      fullGroup,
      cutawayGroup,
      currentBlend: 1,
    });
  }

  /**
   * Paints a crisp sports / golf living-room broadcast texture for the
   * wall-mounted TV tucked under the open staircase (matching Kandy's photo!).
   */
  private makeUnderStairTvTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 288;
    const ctx = canvas.getContext('2d')!;

    // Bright sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 155);
    sky.addColorStop(0, '#4f9be8');
    sky.addColorStop(1, '#cbe7ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 160);

    // Distant trees silhouette
    ctx.fillStyle = '#3d7c58';
    for (let x = 0; x < 512; x += 28) {
      const h = 42 + ((x * 13) % 36);
      ctx.beginPath();
      ctx.arc(x + 14, 152 - h * 0.45, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush sunlit green fairway
    const grass = ctx.createLinearGradient(0, 148, 0, 288);
    grass.addColorStop(0, '#8ad376');
    grass.addColorStop(1, '#4ea34d');
    ctx.fillStyle = grass;
    ctx.fillRect(0, 148, 512, 140);

    // Subtle putting green highlight
    ctx.fillStyle = '#a7e38f';
    ctx.beginPath();
    ctx.ellipse(240, 232, 150, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Broadcast scoreboard pill in top-right corner
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(346, 22, 146, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(346, 22, 6, 36);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px "Segoe UI", sans-serif';
    ctx.fillText('LIVE SPORT HD', 362, 45);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Loads an inlined Vite `?inline` JPEG data URI into a power-of-two CanvasTexture with
   * smooth anisotropic filtering (guaranteed zero 404/black-square across localhost, GitHub
   * Pages subpaths, WebGL1/WebGL2 GPUs, and offline builds!).
   */
  private loadInlinedPhotoTexture(
    dataUrl: string,
    potWidth: number,
    potHeight: number,
    placeholderHex = '#c8beb4'
  ): THREE.Texture | null {
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = potWidth;
    canvas.height = potHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = placeholderHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      tex.needsUpdate = true;
    };
    img.src = dataUrl;

    return tex;
  }

  /**
   * Loads the actual rectified photo portrait of Mum and Dad for Bedroom 1's South wall.
   */
  private loadMumDadPortraitTexture(): THREE.Texture | null {
    return this.loadInlinedPhotoTexture(mumDadPortraitDataUrl, 1024, 512, '#c8beb4');
  }

  /**
   * Loads the 1024x1024 power-of-two rectified atlas of all 10 cat gallery photos for the
   * Downstairs Living Room North wall right beside the front door!
   */
  private loadPetGalleryAtlasTexture(): THREE.Texture | null {
    return this.loadInlinedPhotoTexture(petGalleryAtlasDataUrl, 1024, 1024, '#e6dfd3');
  }

  /**
   * Loads the 1024x1024 power-of-two rectified 31-photo family mosaic texture for the
   * Downstairs Living Room South wall (strictly East of the Navy Sofa!).
   */
  private loadFamilyMosaicTexture(): THREE.Texture | null {
    return this.loadInlinedPhotoTexture(familyMosaicWallDataUrl, 1024, 1024, '#e6dfd3');
  }

  /**
   * Loads the 1024x1024 power-of-two rectified 17-piece Marvel Thor & Daredevil comic
   * gallery atlas for the Downstairs Living Room South wall directly above the Navy Sofa!
   */
  private loadMarvelSofaWallTexture(): THREE.Texture | null {
    return this.loadInlinedPhotoTexture(marvelSofaWallAtlasDataUrl, 1024, 1024, '#e6dfd3');
  }

  /**
   * Loads the two rectified exhibition/fine-art prints for the back of the Bathroom wall
   * directly above the stairs (`f1_bath_divider`, +X stairwell face!).
   */
  private loadStairwellArtTextures(): {
    sepia: THREE.Texture | null;
    leibovitz: THREE.Texture | null;
  } {
    return {
      sepia: this.loadInlinedPhotoTexture(stairwellSepiaDataUrl, 512, 1024, '#c7b8a3'),
      leibovitz: this.loadInlinedPhotoTexture(stairwellLeibovitzDataUrl, 512, 1024, '#242220'),
    };
  }

  /**
   * Loads the two 1024x1024 rectified texture atlases for Kandy's Stair Corner Marvel Shrine
   * (Kraven's Last Hunt 6-part covers, CGC 9.8 slabs, Hulk tin sign, & all 5 card display cabinets!).
   */
  private loadStairCornerAtlasTextures(): {
    comicsTex: THREE.Texture | null;
    cardsTex: THREE.Texture | null;
  } {
    return {
      comicsTex: this.loadInlinedPhotoTexture(stairCornerComicsAtlasDataUrl, 1024, 1024, '#202124'),
      cardsTex: this.loadInlinedPhotoTexture(stairCornerCardsAtlasDataUrl, 1024, 1024, '#151619'),
    };
  }

  /**
   * Adds iconic BiddyBoo north-wall details:
   * - Askew glowing "KITCHEN DISCO" neon sign in the Kitchen
   * - Live UK Wall Clock in the Kitchen
   * - Large Wall-Mounted Flat-Screen TV tucked right UNDER the open staircase!
   * - Marvel Trading Card & Kraven's Last Hunt Corner Shrine by the stairs!
   */
  private addWallDecorDetails(): void {
    const northKitchen = this.wallParts.find((w) => w.def.id === 'f0_north_kitchen');
    const westKitchen = this.wallParts.find((w) => w.def.id === 'f0_west_kitchen');
    const kitchenDivider = this.wallParts.find((w) => w.def.id === 'f0_kitchen_divider');
    const northLiving = this.wallParts.find((w) => w.def.id === 'f0_north_living');
    const southLiving = this.wallParts.find((w) => w.def.id === 'f0_south_living');
    const southBath = this.wallParts.find((w) => w.def.id === 'f1_south_bath');
    const bathDivider = this.wallParts.find((w) => w.def.id === 'f1_bath_divider');
    const southBeds = this.wallParts.find((w) => w.def.id === 'f1_south_beds');

    if (westKitchen) {
      // 1. Glowing "KITCHEN DISCO" neon sign centered horizontally & vertically directly above the Kitchen window!
      const winOp = westKitchen.def.openings?.find((op) => op.kind === 'window');
      const winMidZ = winOp
        ? (Math.min(westKitchen.def.z1, westKitchen.def.z2) + (winOp.start + winOp.end) / 2) *
          TILE_SIZE
        : 3.0;
      const headerMidY = (2.21 + WALL_HEIGHT) / 2; // 2.48m — exact vertical center above window frame!

      const discoGroup = new THREE.Group();
      discoGroup.position.set(WALL_THICKNESS / 2 + 0.026, headerMidY, winMidZ);
      discoGroup.rotation.y = Math.PI / 2; // faces +X cleanly into the Kitchen!

      const discoTex = makeSignTexture('KITCHEN DISCO', '#241332', '#ff5cc8', true);
      const discoMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.3, 0.045),
        new THREE.MeshStandardMaterial({
          map: discoTex,
          emissive: 0xff44b8,
          emissiveMap: discoTex,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        })
      );
      discoGroup.add(discoMesh);
      westKitchen.fullGroup.add(discoGroup);
    }

    if (northKitchen) {
      // 2. Digital UK Wall Clock cleanly above the left oak wall cupboards
      const clockTex = makeSignTexture('UK 14:30', '#111827', '#38bdf8', true);
      const clockMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.21, 0.05),
        new THREE.MeshStandardMaterial({
          map: clockTex,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      );
      clockMesh.position.set(1.35, 2.42, 0.11);
      northKitchen.fullGroup.add(clockMesh);
    }

    if (northLiving) {
      // 3. Slim Wall-Mounted Flat-Screen TV mounted right UNDER the open staircase!
      // 5-tile staircase rises x=5.72m (y=0.48m) -> x=7.5m (y=3.0m).
      // Placing the TV at x=7.80m, y=0.98m keeps generous clearance beneath the sloped soffit!
      const tvGroup = new THREE.Group();
      tvGroup.position.set(7.8, 0.98, 0.11);
      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(1.56, 0.88, 0.045),
        new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.32, metalness: 0.2 })
      );
      bezel.castShadow = true;
      tvGroup.add(bezel);

      const tvTex = this.makeUnderStairTvTexture();
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.82),
        new THREE.MeshStandardMaterial({
          map: tvTex,
          emissiveMap: tvTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.42,
          roughness: 0.18,
        })
      );
      screen.position.z = 0.025;
      tvGroup.add(screen);
      northLiving.fullGroup.add(tvGroup);

      // 3b. Downstairs Pet Photo Gallery Wall on North Living Room wall right beside the East Front Door!
      //     Recreates all 10 individual real cat canvases & black-framed portrait from the user's photo!
      const galleryTex = this.loadPetGalleryAtlasTexture();
      const galleryGroup = new THREE.Group();
      galleryGroup.name = 'LivingRoom_FrontDoorPetGallery';
      const wallFrontZ = WALL_THICKNESS / 2; // +0.07m inner face facing South (+Z)

      const galleryPhotoMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: galleryTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: galleryTex ?? undefined,
        emissiveIntensity: 0.14,
        roughness: 0.56,
        metalness: 0.02,
      });
      const canvasSideMat = new THREE.MeshStandardMaterial({
        color: 0xd9d3c9,
        roughness: 0.78,
      });
      const blackFrameMat = new THREE.MeshStandardMaterial({
        color: 0x1a1a1d,
        roughness: 0.42,
        metalness: 0.08,
      });

      const galleryPrints: ReadonlyArray<{
        id: string;
        cx: number;
        cy: number;
        w: number;
        h: number;
        uv: [number, number, number, number]; // [u0, v0, u1, v1]
        blackFrame?: boolean;
        hasTopCatFigurine?: boolean;
      }> = [
        // Top Row: Large Raja close-up, Small vertical black-framed cat portrait, Large Rani in grass
        {
          id: 'raja_closeup',
          cx: 10.49,
          cy: 2.16,
          w: 0.66,
          h: 0.62,
          uv: [0.01172, 0.67969, 0.32031, 0.98828],
        },
        {
          id: 'small_framed_cat',
          cx: 11.01,
          cy: 1.98,
          w: 0.21,
          h: 0.28,
          uv: [0.54297, 0.38281, 0.73828, 0.65625],
          blackFrame: true,
        },
        {
          id: 'rani_grass',
          cx: 11.52,
          cy: 2.11,
          w: 0.6,
          h: 0.58,
          uv: [0.34375, 0.67969, 0.65234, 0.98828],
        },
        // Middle Row: Small Billie (w/ tiny black cat ornament on top!), Wide multi-photo collage, Sleeping tabby right
        {
          id: 'billie_left',
          cx: 10.22,
          cy: 1.54,
          w: 0.34,
          h: 0.29,
          uv: [0.76172, 0.44922, 0.98828, 0.65625],
          hasTopCatFigurine: true,
        },
        {
          id: 'cat_collage',
          cx: 10.97,
          cy: 1.5,
          w: 0.9,
          h: 0.54,
          uv: [0.01172, 0.33984, 0.51953, 0.65625],
        },
        {
          id: 'cat_sleep_right',
          cx: 11.71,
          cy: 1.5,
          w: 0.3,
          h: 0.3,
          uv: [0.61328, 0.13672, 0.78906, 0.3125],
        },
        // Bottom Row: Sunset cat left, Trellis fence silhouettes center, Kandy & cats + Billie right stack
        {
          id: 'sunset_cat_left',
          cx: 10.34,
          cy: 0.99,
          w: 0.44,
          h: 0.27,
          uv: [0.01172, 0.13086, 0.28906, 0.3125],
        },
        {
          id: 'fence_silhouettes',
          cx: 10.95,
          cy: 0.91,
          w: 0.56,
          h: 0.52,
          uv: [0.67578, 0.67969, 0.98438, 0.98828],
        },
        {
          id: 'kandy_cats_right',
          cx: 11.55,
          cy: 1.01,
          w: 0.42,
          h: 0.26,
          uv: [0.3125, 0.13086, 0.58984, 0.3125],
        },
        {
          id: 'billie_bottom_right',
          cx: 11.54,
          cy: 0.69,
          w: 0.29,
          h: 0.27,
          uv: [0.8125, 0.13672, 0.98828, 0.3125],
        },
      ];

      for (const item of galleryPrints) {
        const cy = item.cy + 0.22; // Elevated cleanly above the Marvel Hero Chest & Mjölnir Filing Cabinet!
        const depth = item.blackFrame ? 0.024 : 0.028;
        const backingW = item.blackFrame ? item.w + 0.036 : item.w;
        const backingH = item.blackFrame ? item.h + 0.036 : item.h;

        // Raised 3D canvas stretcher box (or sleek matte-black picture frame!)
        const backing = new THREE.Mesh(
          new THREE.BoxGeometry(backingW, backingH, depth),
          item.blackFrame ? blackFrameMat : canvasSideMat
        );
        backing.position.set(item.cx, cy, wallFrontZ + depth / 2 + 0.002);
        backing.castShadow = true;
        backing.receiveShadow = true;
        galleryGroup.add(backing);

        // Crisp rectified photograph plane mapped cleanly to its atlas UV rect (facing +Z South!)
        const planeGeo = new THREE.PlaneGeometry(item.w, item.h);
        const [u0, v0, u1, v1] = item.uv;
        const uvAttr = planeGeo.attributes.uv;
        uvAttr.setXY(0, u0, v1); // Top-Left (-X, +Y)
        uvAttr.setXY(1, u1, v1); // Top-Right (+X, +Y)
        uvAttr.setXY(2, u0, v0); // Bottom-Left (-X, -Y)
        uvAttr.setXY(3, u1, v0); // Bottom-Right (+X, -Y)
        uvAttr.needsUpdate = true;

        const photoPlane = new THREE.Mesh(planeGeo, galleryPhotoMat);
        photoPlane.position.set(item.cx, cy, wallFrontZ + depth + 0.004);
        photoPlane.receiveShadow = true;
        galleryGroup.add(photoPlane);

        // Cute tiny black cat figurine sitting atop Billie's middle-left canvas (real photo detail!)
        if (item.hasTopCatFigurine) {
          const figY = cy + item.h / 2;
          const figZ = wallFrontZ + depth * 0.6;
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.024), blackFrameMat);
          body.position.set(item.cx, figY + 0.018, figZ);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), blackFrameMat);
          head.position.set(item.cx, figY + 0.044, figZ);
          galleryGroup.add(body, head);
        }
      }

      // Subtle white UK light switch beside the front door corner (matching real photo!)
      const switchMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.35 });
      const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.012), switchMat);
      switchPlate.position.set(12.16, 1.24, wallFrontZ + 0.006);
      const switchRocker = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.032, 0.016), switchMat);
      switchRocker.position.set(12.16, 1.24, wallFrontZ + 0.01);
      galleryGroup.add(switchPlate, switchRocker);

      // Pair of glossy Black & White Sunglasses Cat Key Holders w/ hanging keys, tan leather strap,
      // standing Meerkat keychain, and dark brown leather fob directly beneath the NE light switch!
      const catKeyHolders = buildCatKeyHoldersAssembly();
      catKeyHolders.position.set(12.16, 1.11, wallFrontZ);
      galleryGroup.add(catKeyHolders);

      northLiving.fullGroup.add(galleryGroup);
    }

    if (kitchenDivider && northLiving) {
      // 3b-ii. Detailed 3D Stair Corner Marvel Shrine spanning BOTH corner walls by the stairs!
      //        Wall A (`f0_kitchen_divider`): Kraven's Last Hunt 1-6, CGC 9.8 slabs, Hulk tin sign,
      //          3 card cabinets (Upper 39-card + LED-lit Moon Girl & Devil Dinosaur rainbows!),
      //          Moon Girl / Devil Dinosaur / Stan Lee / Smiling Cactus 3D figurines, & twin light switch!
      //        Wall B (`f0_north_living` above bottom stairs): 2 stacked 5-shelf card cabinets
      //          (autos/graded slabs + parallel/ICONS), soundbar, & 9 individual 3D top One-Touch slabs!
      const stairCornerAtlases = this.loadStairCornerAtlasTextures();
      kitchenDivider.fullGroup.add(buildStairCornerDividerWall(stairCornerAtlases));
      northLiving.fullGroup.add(buildStairCornerNorthWall(stairCornerAtlases));
    }

    if (southLiving) {
      // 3c. Downstairs Living Room South Wall — Projecting White Chimney Breast (`X: 19..21, Z: 13`)
      //     with the 31-Photo Family Mosaic shifted 1.0m right (West, x = 10.25m) and mounted directly
      //     on its front face (`z = 6.43m`), cleanly ABOVE the Wicker & Rainbow Drawer Unit (`x: 19, z: 12`)!
      const wallInnerZ = southLiving.def.z1 * TILE_SIZE - WALL_THICKNESS / 2; // 6.93m (-Z face into Living Room)
      const cb = LIVING_CHIMNEY_BREAST;
      const chimneyXMin = cb.x * TILE_SIZE - WALL_THICKNESS / 2; // 9.43m
      const chimneyXMax = (cb.x + cb.w) * TILE_SIZE + WALL_THICKNESS / 2; // 11.07m
      const chimneyW = chimneyXMax - chimneyXMin; // 1.64m
      const chimneyCX = (chimneyXMin + chimneyXMax) / 2; // 10.25m
      const chimneyFrontZ = cb.z * TILE_SIZE - WALL_THICKNESS / 2; // 6.43m (exact wall-thickness projection!)
      const chimneyBackZ = southLiving.def.z1 * TILE_SIZE - 0.01; // 6.99m (merges seamlessly inside South wall!)
      const chimneyD = chimneyBackZ - chimneyFrontZ; // 0.56m
      const chimneyCZ = (chimneyFrontZ + chimneyBackZ) / 2; // 6.71m

      const chimneyWhiteMat = new THREE.MeshStandardMaterial({
        color: 0xfdfdfc, // Crisp bright white chimney breast contrasting gently with warm cream South wall!
        roughness: 0.84,
        metalness: 0.02,
      });
      const chimneySkirtMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.48,
      });

      const chimneyGroup = new THREE.Group();
      chimneyGroup.name = 'LivingRoom_SouthWallChimneyBreast';

      // Full-height white chimney breast body (y = 0 .. WALL_HEIGHT)
      const chimneyBody = new THREE.Mesh(
        new THREE.BoxGeometry(chimneyW, WALL_HEIGHT, chimneyD),
        chimneyWhiteMat
      );
      chimneyBody.position.set(chimneyCX, WALL_HEIGHT / 2, chimneyCZ);
      chimneyBody.castShadow = true;
      chimneyBody.receiveShadow = true;
      chimneyGroup.add(chimneyBody);

      // Crisp white skirting board wrapping around all 3 exposed faces (meets South wall skirting cleanly!)
      const skirtFrontZ = chimneyFrontZ - 0.0125; // 6.4175m
      const skirtBackZ = wallInnerZ - 0.005; // 6.925m
      const skirtD = skirtBackZ - skirtFrontZ;
      const chimneySkirt = new THREE.Mesh(
        new THREE.BoxGeometry(chimneyW + 0.025, 0.11, skirtD),
        chimneySkirtMat
      );
      chimneySkirt.position.set(chimneyCX, 0.055, (skirtFrontZ + skirtBackZ) / 2);
      chimneySkirt.castShadow = true;
      chimneySkirt.receiveShadow = true;
      chimneyGroup.add(chimneySkirt);

      // Classic stepped UK plaster ceiling coving/cornice wrapping around all 3 exposed top edges (Photo 2!)
      const covingBackZ = wallInnerZ + 0.002;
      const covingLowerFrontZ = chimneyFrontZ - 0.012;
      const covingLower = new THREE.Mesh(
        new THREE.BoxGeometry(chimneyW + 0.024, 0.036, covingBackZ - covingLowerFrontZ),
        chimneySkirtMat
      );
      covingLower.position.set(chimneyCX, WALL_HEIGHT - 0.058, (covingLowerFrontZ + covingBackZ) / 2);
      covingLower.castShadow = true;
      covingLower.receiveShadow = true;
      chimneyGroup.add(covingLower);

      const covingUpperFrontZ = chimneyFrontZ - 0.024;
      const covingUpper = new THREE.Mesh(
        new THREE.BoxGeometry(chimneyW + 0.048, 0.042, covingBackZ - covingUpperFrontZ),
        chimneySkirtMat
      );
      covingUpper.position.set(chimneyCX, WALL_HEIGHT - 0.021, (covingUpperFrontZ + covingBackZ) / 2);
      covingUpper.castShadow = true;
      covingUpper.receiveShadow = true;
      chimneyGroup.add(covingUpper);

      southLiving.fullGroup.add(chimneyGroup);

      // Matching white cutaway stub so Walls: Down / Auto cuts chimney breast in lockstep with South wall!
      const chimneyCutStub = new THREE.Mesh(
        new THREE.BoxGeometry(chimneyW, WALL_CUTAWAY_HEIGHT, chimneyD),
        chimneyWhiteMat
      );
      chimneyCutStub.position.set(chimneyCX, WALL_CUTAWAY_HEIGHT / 2, chimneyCZ);
      chimneyCutStub.castShadow = true;
      chimneyCutStub.receiveShadow = true;
      southLiving.cutawayGroup.add(chimneyCutStub);

      // 31-Photo Family Mosaic mounted directly on the front face of the White Chimney Breast (`z = 6.43m`),
      // centered at x = 10.25m (shifted 1.0m right/West) with crisp 7cm white chimney margins left & right!
      const mosaicTex = this.loadFamilyMosaicTexture();
      const mosaicW = 1.5; // Exact 769:815 aspect ratio fitting cleanly inside 1.64m chimney breast!
      const mosaicH = 1.59;

      const mosaicGroup = new THREE.Group();
      mosaicGroup.name = 'LivingRoom_SouthWallFamilyMosaic';
      mosaicGroup.position.set(chimneyCX, 1.72, chimneyFrontZ);
      mosaicGroup.rotation.y = Math.PI; // Faces straight North (-Z) into Living Room, Left->Right un-mirrored!

      const mosaicPhotoMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mosaicTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: mosaicTex ?? undefined,
        emissiveIntensity: 0.14,
        roughness: 0.56,
        metalness: 0.02,
      });
      const mosaicSideMat = new THREE.MeshStandardMaterial({
        color: 0xd9d3c9,
        roughness: 0.78,
      });
      const mosaicBlackFrameMat = new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.42,
        metalness: 0.08,
      });

      // Exact normalized [u0, v0, u1, v1, blackFrame] rectangles for all 31 individual canvases!
      const familyTiles: ReadonlyArray<[number, number, number, number, boolean]> = [
        // Row 1 (Top)
        [0.16385, 0.80491, 0.31469, 0.94847, false],
        [0.3446, 0.84172, 0.49805, 0.98405, false],
        [0.50065, 0.8454, 0.6567, 0.98896, false],
        [0.71131, 0.82454, 0.87256, 0.97178, false],
        // Row 2
        [0.09883, 0.65767, 0.16255, 0.75583, false],
        [0.16515, 0.66012, 0.31469, 0.80245, false],
        [0.3173, 0.69325, 0.47074, 0.83804, false],
        [0.47334, 0.69939, 0.71131, 0.84417, false],
        [0.71391, 0.67485, 0.87386, 0.82209, false],
        [0.87516, 0.67485, 0.94798, 0.81595, true],
        [0.95059, 0.6773, 0.9987, 0.77301, false],
        // Row 3 (Center focal row w/ cream wall breathing around Nana & Grandad portraits!)
        [0.0117, 0.5092, 0.16125, 0.65276, false],
        [0.16385, 0.51166, 0.3173, 0.65767, false],
        [0.35241, 0.51288, 0.50975, 0.66135, false],
        [0.51495, 0.51779, 0.6723, 0.66626, false],
        [0.70871, 0.51902, 0.87386, 0.67239, false],
        [0.87646, 0.52147, 0.9987, 0.67239, false],
        // Row 4
        [0.0078, 0.36074, 0.15475, 0.50675, false],
        [0.15735, 0.35951, 0.31209, 0.5092, false],
        [0.31469, 0.33129, 0.55007, 0.48221, false],
        [0.55267, 0.33252, 0.71521, 0.48589, false],
        [0.71782, 0.36442, 0.88166, 0.51656, false],
        // Row 5
        [0.0052, 0.20859, 0.15215, 0.35828, false],
        [0.15475, 0.20491, 0.31079, 0.35706, false],
        [0.35111, 0.17546, 0.50845, 0.32883, false],
        [0.51105, 0.17546, 0.6749, 0.33006, false],
        [0.71912, 0.20491, 0.89077, 0.36196, false],
        [0.89337, 0.20368, 0.9987, 0.36074, false],
        // Row 6 (Bottom centered trio)
        [0.17295, 0.01718, 0.41222, 0.17791, false],
        [0.41482, 0.0135, 0.57867, 0.17301, false],
        [0.58127, 0.01227, 0.74902, 0.17301, false],
      ];

      for (const [u0, v0, u1, v1, blackFrame] of familyTiles) {
        const w = (u1 - u0) * mosaicW;
        const h = (v1 - v0) * mosaicH;
        const cx = ((u0 + u1) / 2 - 0.5) * mosaicW;
        const cy = ((v0 + v1) / 2 - 0.5) * mosaicH;
        const depth = blackFrame ? 0.022 : 0.025;

        const backing = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, depth),
          blackFrame ? mosaicBlackFrameMat : mosaicSideMat
        );
        backing.position.set(cx, cy, depth / 2 + 0.002);
        backing.castShadow = true;
        backing.receiveShadow = true;
        mosaicGroup.add(backing);

        const planeGeo = new THREE.PlaneGeometry(w, h);
        const uvAttr = planeGeo.attributes.uv;
        uvAttr.setXY(0, u0, v1); // Top-Left
        uvAttr.setXY(1, u1, v1); // Top-Right
        uvAttr.setXY(2, u0, v0); // Bottom-Left
        uvAttr.setXY(3, u1, v0); // Bottom-Right
        uvAttr.needsUpdate = true;

        const photoPlane = new THREE.Mesh(planeGeo, mosaicPhotoMat);
        photoPlane.position.set(cx, cy, depth + 0.004);
        photoPlane.receiveShadow = true;
        mosaicGroup.add(photoPlane);
      }

      southLiving.fullGroup.add(mosaicGroup);

      // 3d. Downstairs Living Room South Wall — 17-Piece Marvel Thor & Daredevil Comic Wall!
      //     Shifted 1.0m right (West) to x = 7.46m (spanning x = 5.85..9.07m on recessed wall z = 6.93m),
      //     tucked cleanly into the West alcove right beside the projecting white chimney breast (x = 9.43m)!
      const marvelTex = this.loadMarvelSofaWallTexture();
      const marvelW = 3.22; // Exact 828:391 wall aspect ratio matching real Marvel display!
      const marvelH = 1.54;

      const marvelGroup = new THREE.Group();
      marvelGroup.name = 'LivingRoom_SouthWallMarvelComicGallery';
      marvelGroup.position.set(7.46, 1.66, wallInnerZ);
      marvelGroup.rotation.y = Math.PI; // Faces straight North (-Z) into Living Room, Left->Right un-mirrored!

      const marvelPhotoMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: marvelTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: marvelTex ?? undefined,
        emissiveIntensity: 0.14,
        roughness: 0.52,
        metalness: 0.02,
      });
      const marvelSlabPhotoMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: marvelTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: marvelTex ?? undefined,
        emissiveIntensity: 0.16,
        roughness: 0.18, // Glossy clear CGC acrylic encapsulation sheen!
        metalness: 0.08,
      });
      const marvelSlabRimMat = new THREE.MeshStandardMaterial({
        color: 0xdbe3eb,
        roughness: 0.16,
        metalness: 0.2,
      });

      const marvelPieces: ReadonlyArray<{
        nx: number;
        ny: number;
        nw: number;
        nh: number;
        uv: [number, number, number, number];
        slab?: boolean;
      }> = [
        // Hero canvases: Thor vs Gorr, 5-Panel Daredevil Commandments, Black "I Don't Scare"
        { nx: 0.3234, ny: 0.3025, nw: 0.3545, nh: 0.4885, uv: [0.00977, 0.72852, 0.41211, 0.99023] },
        { nx: 0.5344, ny: 0.7733, nw: 0.2657, nh: 0.4309, uv: [0.43164, 0.77148, 0.71875, 0.99023] },
        { nx: 0.8382, ny: 0.7396, nw: 0.3104, nh: 0.5141, uv: [0.73828, 0.79492, 0.98828, 0.99023] },
        // KRA-KOOOMM! Thor lightning storm & Daredevil #181 Elektra/Bullseye cover
        { nx: 0.1099, ny: 0.7528, nw: 0.2186, nh: 0.3043, uv: [0.00977, 0.53906, 0.26953, 0.70898] },
        { nx: 0.5827, ny: 0.2757, nw: 0.1341, nh: 0.4271, uv: [0.28906, 0.42383, 0.48047, 0.70898] },
        // CGC 9.8 Thor & CGC 9.2 Daredevil #163 graded acrylic slabs!
        { nx: 0.3122, ny: 0.6851, nw: 0.0749, nh: 0.2379, uv: [0.5, 0.54297, 0.64062, 0.75195], slab: true },
        { nx: 0.6969, ny: 0.2852, nw: 0.0664, nh: 0.2289, uv: [0.66016, 0.54297, 0.80078, 0.75195], slab: true },
        // Vibrant right-side comic strip canvases + Daredevil red logo + mini prints
        { nx: 0.7811, ny: 0.363, nw: 0.0646, nh: 0.211, uv: [0.82031, 0.5293, 0.98438, 0.77539] },
        { nx: 0.8524, ny: 0.2581, nw: 0.0622, nh: 0.2136, uv: [0.00977, 0.28125, 0.16602, 0.51953] },
        { nx: 0.9312, ny: 0.3738, nw: 0.0628, nh: 0.1394, uv: [0.18555, 0.24219, 0.3418, 0.4043] },
        // Left-side Thor prints + logos + bottom Daredevil cards
        { nx: 0.1024, ny: 0.483, nw: 0.0767, nh: 0.2263, uv: [0.36133, 0.19531, 0.50977, 0.4043] },
        { nx: 0.0559, ny: 0.2416, nw: 0.0767, nh: 0.2276, uv: [0.5293, 0.3125, 0.67773, 0.52148] },
        { nx: 0.0879, ny: 0.0335, nw: 0.0743, nh: 0.1304, uv: [0.69727, 0.39062, 0.84766, 0.52148] },
        { nx: 0.776, ny: 0.0998, nw: 0.0435, nh: 0.1355, uv: [0.86719, 0.33398, 0.98438, 0.50977] },
        { nx: 0.3143, ny: 0.8631, nw: 0.0912, nh: 0.0818, uv: [0.00977, 0.13086, 0.2207, 0.22266] },
        { nx: 0.7763, ny: 0.2219, nw: 0.0634, nh: 0.0473, uv: [0.24023, 0.10547, 0.43164, 0.17578] },
        { nx: 0.7095, ny: 0.0824, nw: 0.0314, nh: 0.1228, uv: [0.45117, 0.01172, 0.54102, 0.17578] },
      ];

      for (const p of marvelPieces) {
        const w = p.nw * marvelW;
        const h = p.nh * marvelH;
        const cx = (p.nx - 0.5) * marvelW;
        const cy = (p.ny - 0.5) * marvelH;
        const depth = p.slab ? 0.02 : 0.028;

        const backing = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, depth),
          p.slab ? marvelSlabRimMat : mosaicSideMat
        );
        backing.position.set(cx, cy, depth / 2 + 0.002);
        backing.castShadow = true;
        backing.receiveShadow = true;
        marvelGroup.add(backing);

        const planeGeo = new THREE.PlaneGeometry(w, h);
        const [u0, v0, u1, v1] = p.uv;
        const uvAttr = planeGeo.attributes.uv;
        uvAttr.setXY(0, u0, v1);
        uvAttr.setXY(1, u1, v1);
        uvAttr.setXY(2, u0, v0);
        uvAttr.setXY(3, u1, v0);
        uvAttr.needsUpdate = true;

        const photoPlane = new THREE.Mesh(
          planeGeo,
          p.slab ? marvelSlabPhotoMat : marvelPhotoMat
        );
        photoPlane.position.set(cx, cy, depth + 0.004);
        photoPlane.receiveShadow = true;
        marvelGroup.add(photoPlane);
      }

      southLiving.fullGroup.add(marvelGroup);
    }

    if (southBath) {
      // 4. Chrome Wall-Mounted Toilet Roll Holder + White Loo Roll on Bathroom South Wall beside the Toilet (Photo 2!)
      const holderGroup = new THREE.Group();
      const wallInnerZ = southBath.def.z1 * TILE_SIZE - WALL_THICKNESS / 2; // 4.93m (-Z face inside Bathroom)
      holderGroup.position.set(0.72, FLOOR_HEIGHT + 0.72, wallInnerZ);

      const chromeMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        metalness: 0.48,
        roughness: 0.2,
      });
      const paperMat = new THREE.MeshStandardMaterial({
        color: 0xfbfbfa,
        roughness: 0.86,
      });
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xb99d7a,
        roughness: 0.9,
      });

      // Round chrome wall rosette + projecting arm + horizontal spindle
      const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.016, 16), chromeMat);
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(0.08, 0.015, -0.008);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 10), chromeMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0.08, 0.015, -0.052);
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.155, 10), chromeMat);
      spindle.rotation.z = Math.PI / 2;
      spindle.position.set(0.005, 0.015, -0.095);
      holderGroup.add(rosette, arm, spindle);

      // Plump cylindrical white toilet paper roll + cardboard inner core + hanging loose sheet flap!
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.115, 20), paperMat);
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 0.015, -0.095);
      roll.castShadow = true;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.118, 14), tubeMat);
      core.rotation.z = Math.PI / 2;
      core.position.set(0, 0.015, -0.095);
      const sheetFlap = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.125, 0.006), paperMat);
      sheetFlap.position.set(0, -0.055, -0.15);
      sheetFlap.rotation.x = 0.08;
      sheetFlap.castShadow = true;
      holderGroup.add(roll, core, sheetFlap);

      southBath.fullGroup.add(holderGroup);
    }

    if (bathDivider) {
      // 4b. Stairwell Gallery Prints on the BACK (+X East face) of the Bathroom wall directly above the stairs!
      //     Wall segment Z = 0..2 (z = 0.07m..0.96m, center z = 0.515m), x = 5.0 + 0.07 = 5.07m facing East (+X)!
      const wallEastX = bathDivider.def.x1 * TILE_SIZE + WALL_THICKNESS / 2; // 5.07m (+X stairwell face)
      const stairMidZ = 0.515;
      const { sepia: sepiaTex, leibovitz: leibovitzTex } = this.loadStairwellArtTextures();

      const stairArtGroup = new THREE.Group();
      stairArtGroup.name = 'Stairwell_BackOfBathroomArtPrints';
      stairArtGroup.position.set(wallEastX, FLOOR_HEIGHT, stairMidZ);
      // Rotate +90° around Y so local +Z faces East (+X) over the stairs and text reads cleanly Left->Right!
      stairArtGroup.rotation.y = Math.PI / 2;

      // 1) Lower Print: Framed "ANNIE LEIBOVITZ — Keith Haring (ICA Boston 1992)" Exhibition Poster!
      const posterW = 0.62;
      const posterH = 0.8; // Exact 0.778:1 aspect ratio matching rectified poster!
      const frameBorder = 0.028;
      const frameDepth = 0.026;
      const posterY = 0.88;

      const blackFrameMat = new THREE.MeshStandardMaterial({
        color: 0x161618,
        roughness: 0.34,
        metalness: 0.14,
      });
      const posterMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: leibovitzTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: leibovitzTex ?? undefined,
        emissiveIntensity: 0.16,
        roughness: 0.28, // Subtle glossy exhibition glass reflection!
        metalness: 0.04,
      });

      // Solid black gallery frame backing + 4 crisp proud mitered frame rails surrounding recessed poster
      const outerW = posterW + frameBorder * 2;
      const outerH = posterH + frameBorder * 2;
      const frameBack = new THREE.Mesh(
        new THREE.BoxGeometry(outerW, outerH, frameDepth * 0.65),
        blackFrameMat
      );
      frameBack.position.set(0, posterY, frameDepth * 0.325 + 0.002);
      frameBack.castShadow = true;
      frameBack.receiveShadow = true;
      stairArtGroup.add(frameBack);

      const railTop = new THREE.Mesh(new THREE.BoxGeometry(outerW, frameBorder, frameDepth), blackFrameMat);
      railTop.position.set(0, posterY + posterH / 2 + frameBorder / 2, frameDepth / 2 + 0.002);
      const railBot = railTop.clone();
      railBot.position.y = posterY - posterH / 2 - frameBorder / 2;
      const railLeft = new THREE.Mesh(new THREE.BoxGeometry(frameBorder, posterH, frameDepth), blackFrameMat);
      railLeft.position.set(-posterW / 2 - frameBorder / 2, posterY, frameDepth / 2 + 0.002);
      const railRight = railLeft.clone();
      railRight.position.x = posterW / 2 + frameBorder / 2;
      for (const rail of [railTop, railBot, railLeft, railRight]) {
        rail.castShadow = true;
        rail.receiveShadow = true;
        stairArtGroup.add(rail);
      }

      const posterPlane = new THREE.Mesh(new THREE.PlaneGeometry(posterW, posterH), posterMat);
      posterPlane.position.set(0, posterY, frameDepth * 0.68 + 0.003);
      posterPlane.receiveShadow = true;
      stairArtGroup.add(posterPlane);

      // 2) Upper Print: Borderless Gallery-Wrapped Vintage Sepia Canvas Print!
      const sepiaW = 0.56;
      const sepiaH = 0.81; // Exact 0.694:1 aspect ratio matching rectified canvas!
      const sepiaDepth = 0.028;
      const sepiaY = 1.88;

      const sepiaSideMat = new THREE.MeshStandardMaterial({
        color: 0xb7a690,
        roughness: 0.8,
      });
      const sepiaFaceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sepiaTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: sepiaTex ?? undefined,
        emissiveIntensity: 0.14,
        roughness: 0.62,
        metalness: 0.02,
      });

      const sepiaBox = new THREE.Mesh(
        new THREE.BoxGeometry(sepiaW, sepiaH, sepiaDepth),
        sepiaSideMat
      );
      sepiaBox.position.set(0, sepiaY, sepiaDepth / 2 + 0.002);
      sepiaBox.castShadow = true;
      sepiaBox.receiveShadow = true;
      stairArtGroup.add(sepiaBox);

      const sepiaPlane = new THREE.Mesh(new THREE.PlaneGeometry(sepiaW, sepiaH), sepiaFaceMat);
      sepiaPlane.position.set(0, sepiaY, sepiaDepth + 0.004);
      sepiaPlane.receiveShadow = true;
      stairArtGroup.add(sepiaPlane);

      bathDivider.fullGroup.add(stairArtGroup);
    }

    if (southBeds) {
      // 5. Master Bedroom South Wall Alcove: 2 Cream-White Floating Shelves spanning cleanly
      //    between the West & East Alcove Wardrobes (x = 9.50..11.50m, width = 2.0m) +
      //    Recreated Warm Sepia Canvas Portrait of Mum & Dad resting atop the upper shelf!
      const wallInnerZ = southBeds.def.z1 * TILE_SIZE - WALL_THICKNESS / 2; // 6.93m (-Z face inside Bedroom 1)
      const alcoveCenterX = 10.5; // Exact center of Bedroom 1 (X: 17..25 => x = 8.5..12.5m)
      const spanW = 2.0; // Exact 2.0m gap between West wardrobe (8.5..9.5m) & East wardrobe (11.5..12.5m)

      const shelfMat = new THREE.MeshStandardMaterial({
        color: 0xf1eee6,
        roughness: 0.48,
        metalness: 0.02,
      });
      const shelfLipMat = new THREE.MeshStandardMaterial({
        color: 0xe3dfd5,
        roughness: 0.58,
      });

      const alcoveGroup = new THREE.Group();
      alcoveGroup.name = 'Bedroom1_SouthAlcoveShelvesAndPortrait';

      // Two horizontal matte cream-white floating shelves above the headboard (y = 1.38m & 1.66m)
      const shelfD = 0.24;
      for (const sy of [1.38, 1.66]) {
        const shelf = new THREE.Mesh(
          new THREE.BoxGeometry(spanW, 0.044, shelfD),
          shelfMat
        );
        shelf.position.set(alcoveCenterX, FLOOR_HEIGHT + sy, wallInnerZ - shelfD / 2);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        alcoveGroup.add(shelf);

        const underTrim = new THREE.Mesh(
          new THREE.BoxGeometry(spanW - 0.02, 0.055, 0.024),
          shelfLipMat
        );
        underTrim.position.set(alcoveCenterX, FLOOR_HEIGHT + sy - 0.045, wallInnerZ - 0.012);
        alcoveGroup.add(underTrim);
      }

      // Subtle architectural alcove cornice crown across the top of the bed recess (matching photo!)
      const cornice = new THREE.Mesh(
        new THREE.BoxGeometry(spanW + 0.08, 0.07, 0.09),
        shelfMat
      );
      cornice.position.set(alcoveCenterX, FLOOR_HEIGHT + 2.66, wallInnerZ - 0.045);
      alcoveGroup.add(cornice);

      // Actual High-Res Canvas Portrait of Mum and Dad resting directly atop the upper shelf!
      const portraitW = 1.12;
      const portraitH = 0.8; // Exact 1.40:1 aspect ratio matching 640x456 rectified portrait!
      const portraitD = 0.032;
      const portraitTex = this.loadMumDadPortraitTexture();
      const canvasEdgeMat = new THREE.MeshStandardMaterial({
        color: 0x8d7b71,
        roughness: 0.8,
      });
      const portraitFaceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: portraitTex ?? undefined,
        emissive: 0xffffff,
        emissiveMap: portraitTex ?? undefined,
        emissiveIntensity: 0.14,
        roughness: 0.58,
        metalness: 0.02,
      });
      // BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z] -> face -Z (index 5) faces North into Bedroom 1!
      const portraitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(portraitW, portraitH, portraitD),
        [
          canvasEdgeMat,
          canvasEdgeMat,
          canvasEdgeMat,
          canvasEdgeMat,
          canvasEdgeMat,
          portraitFaceMat,
        ]
      );
      portraitMesh.position.set(
        alcoveCenterX,
        FLOOR_HEIGHT + 1.682 + portraitH / 2,
        wallInnerZ - 0.05
      );
      portraitMesh.castShadow = true;
      portraitMesh.receiveShadow = true;
      alcoveGroup.add(portraitMesh);

      southBeds.fullGroup.add(alcoveGroup);
    }
  }

  /**
   * Updates wall cutaway state every frame based on camera angle & selected mode.
   */
  update(camera: THREE.Camera): void {
    const camDir = new THREE.Vector3()
      .subVectors(camera.position, this.houseCenter)
      .setY(0)
      .normalize();

    for (const part of this.wallParts) {
      let showFull = true;
      if (this.mode === 'down') {
        showFull = false;
      } else if (this.mode === 'up') {
        showFull = true;
      } else {
        // Auto Sims cutaway:
        // Exterior walls facing toward the camera cut down so interior stays open.
        if (part.def.exterior) {
          const dot =
            part.def.outwardNormal.x * camDir.x + part.def.outwardNormal.z * camDir.z;
          showFull = dot <= 0.18;
        } else {
          // Keep interior partition walls cleanly semi-open only when looking nearly parallel
          showFull = true;
        }
      }

      part.fullGroup.visible = showFull;
      part.cutawayGroup.visible = !showFull;
    }
  }

  setFloorVisibility(showFloor0: boolean, showFloor1: boolean): void {
    this.floorGroups[0].visible = showFloor0;
    this.floorGroups[1].visible = showFloor1;
  }
}
