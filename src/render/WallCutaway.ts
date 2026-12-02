import * as THREE from 'three';
import mumDadPortraitDataUrl from '../assets/mum_dad_portrait.jpg?inline';
import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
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

function createDoorWoodMat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.65,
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

          // Top quarter of 1.14m glass opening = 0.285m -> y = 1.895m .. 2.18m!
          const headrail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.042, 0.048), blindMat);
          headrail.position.set(0, 2.155, 0);
          headrail.castShadow = true;
          blindsGroup.add(headrail);

          // 7 crisp tilted white horizontal Venetian slats cascading across the top quarter
          const slatCount = 7;
          for (let s = 0; s < slatCount; s++) {
            const sy = 2.12 - s * 0.032;
            const slat = new THREE.Mesh(new THREE.BoxGeometry(span - 0.01, 0.008, 0.036), blindMat);
            slat.position.set(0, sy, 0);
            slat.rotation.x = 0.26; // Subtle crisp Venetian slat tilt
            slat.castShadow = true;
            blindsGroup.add(slat);
          }

          // Weighted white bottom blind bar at exact 1/4 drop (y = 1.895m)
          const botRail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.022, 0.04), blindMat);
          botRail.position.set(0, 1.895, 0);
          botRail.castShadow = true;
          blindsGroup.add(botRail);

          // Twin vertical ladder cords + slim white tilt wand dangling cleanly down one side
          for (const cx of [-span * 0.34, span * 0.34]) {
            const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.26, 6), cordMat);
            cord.position.set(cx, 2.025, 0);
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
        // Door frame posts
        addBox(fullGroup, op.start, op.start + 0.14, 0, 2.18, frameMat, WALL_THICKNESS + 0.04);
        addBox(fullGroup, op.end - 0.14, op.end, 0, 2.18, frameMat, WALL_THICKNESS + 0.04);

        // Exterior doors render a stylish closed door leaf (plus Cat Flap or KANDY plaque!)
        if (def.exterior) {
          const doorColor = op.label === 'KANDY' ? 0x2f5a78 : 0x5d7a64;
          addBox(
            fullGroup,
            op.start + 0.14,
            op.end - 0.14,
            0.02,
            2.12,
            createDoorWoodMat(doorColor),
            0.07
          );
          // Low threshold curb in cutaway mode so front door position stays unmistakable
          addBox(
            cutawayGroup,
            op.start + 0.08,
            op.end - 0.08,
            0,
            0.08,
            createDoorWoodMat(doorColor),
            WALL_THICKNESS + 0.06
          );

          if (op.hasCatFlap) {
            const flapMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              roughness: 0.4,
            });
            const flapCenter = (op.start + op.end) / 2;
            addBox(
              fullGroup,
              flapCenter - 0.34,
              flapCenter + 0.34,
              0.12,
              0.44,
              flapMat,
              0.11
            );
          }

          if (op.label === 'KANDY') {
            const tex = makeSignTexture('KANDY', '#1d3557', '#f5b942', false);
            const plaque = new THREE.Mesh(
              new THREE.PlaneGeometry(0.62, 0.2),
              new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
            );
            const midOffset = (op.start + op.end) / 2;
            if (isHorizontal) {
              const midX = (Math.min(def.x1, def.x2) + midOffset) * TILE_SIZE;
              plaque.position.set(
                midX,
                baseY + 1.58,
                def.z1 * TILE_SIZE + (def.outwardNormal.z || 1) * 0.09
              );
            } else {
              const midZ = (Math.min(def.z1, def.z2) + midOffset) * TILE_SIZE;
              plaque.rotation.y = def.outwardNormal.x >= 0 ? Math.PI / 2 : -Math.PI / 2;
              plaque.position.set(
                def.x1 * TILE_SIZE + (def.outwardNormal.x || 1) * 0.09,
                baseY + 1.58,
                midZ
              );
            }
            fullGroup.add(plaque);
          }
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
   * Loads the actual rectified photo portrait of Mum and Dad (bundled inline via Vite `?inline`
   * data URI so it NEVER fails with 404/black square on localhost, GitHub Pages subpaths, or
   * offline builds!) into a power-of-two CanvasTexture with smooth anisotropic filtering.
   */
  private loadMumDadPortraitTexture(): THREE.Texture | null {
    if (typeof document === 'undefined') return null;

    // Power-of-two 1024x512 canvas guarantees 100% WebGL1 & WebGL2 mipmap compatibility
    // on every GPU while mapping cleanly onto the 1.12m x 0.80m (1.40:1) canvas frame!
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Warm sepia gallery-canvas placeholder while the inlined data URL decodes (~1ms)
    ctx.fillStyle = '#c8beb4';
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
    img.src = mumDadPortraitDataUrl;

    return tex;
  }

  /**
   * Adds iconic BiddyBoo north-wall details:
   * - Askew glowing "KITCHEN DISCO" neon sign in the Kitchen
   * - Live UK Wall Clock in the Kitchen
   * - Large Wall-Mounted Flat-Screen TV tucked right UNDER the open staircase!
   * - Marvel Trading Card Wall Display on the Living Room wall
   */
  private addWallDecorDetails(): void {
    const northKitchen = this.wallParts.find((w) => w.def.id === 'f0_north_kitchen');
    const westKitchen = this.wallParts.find((w) => w.def.id === 'f0_west_kitchen');
    const northLiving = this.wallParts.find((w) => w.def.id === 'f0_north_living');
    const southBath = this.wallParts.find((w) => w.def.id === 'f1_south_bath');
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
