import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

export type BookGenre = 'comic_book' | 'it_manual' | 'sport_book';

let cachedOakGrainTex: THREE.CanvasTexture | null = null;
let cachedArcadeMarqueeTex: THREE.CanvasTexture | null = null;

function createOakGrainTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedOakGrainTex) return cachedOakGrainTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c48f54';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 3) {
    const dark = (y * 11 + 5) % 5 === 0;
    ctx.fillStyle = dark
      ? 'rgba(112, 68, 28, 0.17)'
      : y % 6 === 0
        ? 'rgba(245, 215, 168, 0.14)'
        : 'rgba(155, 104, 52, 0.08)';
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedOakGrainTex = markSharedTexture(tex);
  return cachedOakGrainTex;
}

function createArcadeMarqueeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedArcadeMarqueeTex) return cachedArcadeMarqueeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e3a8a');
  grad.addColorStop(1, '#312e81');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  // Retro neon accent stripes (printed graphic, no emissive light!)
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(14, 14, 484, 8);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 106, 484, 8);

  // Retro pixel stars
  ctx.fillStyle = '#fde047';
  for (const [sx, sy] of [
    [52, 62],
    [94, 42],
    [418, 42],
    [460, 62],
  ]) {
    ctx.fillRect(sx - 5, sy - 5, 10, 10);
  }

  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0b1120';
  ctx.fillText('ARCADE 2P', 259, 66);
  ctx.fillStyle = '#fde047';
  ctx.fillText('ARCADE 2P', 256, 63);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedArcadeMarqueeTex = markSharedTexture(tex);
  return cachedArcadeMarqueeTex;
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
  name?: string
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/**
 * Classic 2-Player Upright Retro Arcade Machine (`arcade_machine`, `2×1` tiles = `1.0m W × 0.5m D`, `1.80m H`).
 * Built with back flush near `-Z` (`-0.23m`) so `rotation: 90` places it flush against the Living Room East Wall
 * (`x = 24, z = 3..4`) facing West (`-X`) into the room!
 *
 * - Blank matte dark CRT screen (`Arcade_BlankCrtScreen`, `emissiveIntensity: 0`) reserved for future screen pass
 * - Angled 2P control deck with Red P1 joystick + 6 buttons and Blue P2 joystick + 6 buttons
 * - Printed retro marquee header & twin coin doors — strictly ZERO PointLights!
 */
export function buildArcadeMachineMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'LivingRoom_ArcadeMachine2P';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x182032,
    roughness: 0.62,
    metalness: 0.14,
  });
  const sideArtMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.56,
    metalness: 0.12,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.36,
    metalness: 0.25,
  });
  const cyanTrimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.38,
    metalness: 0.2,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x0f131b,
    roughness: 0.72,
    metalness: 0.08,
  });
  // Blank matte CRT screen (explicitly left dark/blank until future TV/Monitor/Arcade screen pass)
  const blankCrtMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.35,
    metalness: 0.12,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.18,
  });
  const coinMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262d3a,
    roughness: 0.42,
    metalness: 0.55,
  });
  const coinSlotRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.45,
    metalness: 0.15,
  });
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.75,
  });
  const p1RedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.1 });
  const p1YellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.1 });
  const p2BlueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.28, metalness: 0.1 });
  const p2GreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3, metalness: 0.1 });
  const whiteBtnMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.05 });

  const marqueeTex = createArcadeMarqueeTexture();
  const marqueeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(marqueeTex),
    roughness: 0.42,
    metalness: 0.08,
  });

  // 1. Main lower & upper cabinet body (width 0.90m, depth 0.42m, flush to back z = -0.22m)
  addBox(g, 0.88, 0.88, 0.40, bodyMat, 0, 0.44, -0.02); // Lower base pedestal
  addBox(g, 0.88, 0.78, 0.34, bodyMat, 0, 1.25, -0.05); // Upper screen housing
  addBox(g, 0.88, 0.20, 0.42, bodyMat, 0, 1.71, -0.01); // Top marquee hood overhang

  // Sculpted side cheeks + bright golden & cyan T-molding accents
  for (const sx of [-0.455, 0.455]) {
    addBox(g, 0.032, 1.80, 0.42, sideArtMat, sx, 0.90, -0.01);
    // Front edge golden T-molding
    addBox(g, 0.038, 1.78, 0.018, goldTrimMat, sx, 0.90, 0.20);
    // Side retro diagonal/vertical stripe accent
    addBox(g, 0.036, 0.95, 0.04, cyanTrimMat, sx, 1.12, 0.02);
  }

  // 2. Printed Retro Marquee Banner (matte graphic, zero PointLight!)
  const marquee = addBox(g, 0.84, 0.15, 0.02, marqueeMat, 0, 1.71, 0.205, 'Arcade_Marquee');
  marquee.rotation.x = 0.08;

  // Speaker grille bar tucked cleanly under marquee overhang
  addBox(g, 0.82, 0.06, 0.04, bezelMat, 0, 1.59, 0.13);
  for (let i = -5; i <= 5; i++) {
    addBox(g, 0.035, 0.018, 0.02, coinMetalMat, i * 0.065, 1.59, 0.152);
  }

  // 3. Recessed Monitor Bezel & Blank Matte Dark CRT Screen
  const monitorHousing = new THREE.Group();
  monitorHousing.position.set(0, 1.26, 0.11);
  monitorHousing.rotation.x = -0.18; // Classic gentle upward CRT tilt!
  addBox(monitorHousing, 0.82, 0.54, 0.05, bezelMat, 0, 0, 0);
  addBox(monitorHousing, 0.68, 0.43, 0.025, blankCrtMat, 0, 0.01, 0.022, 'Arcade_BlankCrtScreen');
  // Live 6 Hz animated CRT surface overlay (hidden until AnimatedScreenController attaches in runtime!)
  const liveCrtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.24,
    metalness: 0.06,
  });
  const liveCrtPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.41), liveCrtMat);
  liveCrtPlane.name = 'Arcade_LiveCrtScreen';
  liveCrtPlane.position.set(0, 0.01, 0.036);
  liveCrtPlane.visible = false;
  monitorHousing.add(liveCrtPlane);
  g.userData.arcadeScreenMesh = liveCrtPlane;
  // Subtle bezel lip strips
  addBox(monitorHousing, 0.72, 0.016, 0.032, cyanTrimMat, 0, -0.22, 0.022);
  addBox(monitorHousing, 0.72, 0.016, 0.032, goldTrimMat, 0, 0.24, 0.022);
  g.add(monitorHousing);

  // 4. Angled 2-Player Control Deck (sticks cleanly within tile edge z <= +0.24m)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 0.92, 0.13);
  deckGroup.rotation.x = 0.16;
  addBox(deckGroup, 0.88, 0.075, 0.23, deckMat, 0, 0, 0, 'Arcade_ControlDeck');
  addBox(deckGroup, 0.88, 0.024, 0.02, goldTrimMat, 0, 0.028, 0.115);

  // Helper to mount a joystick + 6-button arcade layout for Player 1 (-0.24) and Player 2 (+0.20)
  const mountPlayerControls = (
    offsetX: number,
    stickMat: THREE.Material,
    row1Mat: THREE.Material,
    row2Mat: THREE.Material
  ) => {
    // Dust washer + chrome shaft + glossy ball top
    const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 12), bezelMat);
    washer.position.set(offsetX - 0.09, 0.042, 0.01);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.055, 8), shaftMat);
    shaft.position.set(offsetX - 0.09, 0.068, 0.01);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), stickMat);
    ball.position.set(offsetX - 0.09, 0.10, 0.01);
    deckGroup.add(washer, shaft, ball);

    // 2×3 arcade action buttons
    for (let col = 0; col < 3; col++) {
      const bx = offsetX + 0.005 + col * 0.044;
      const topBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.014, 10), row1Mat);
      topBtn.position.set(bx, 0.044, -0.022);
      const botBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.014, 10), row2Mat);
      botBtn.position.set(bx, 0.044, 0.028);
      deckGroup.add(topBtn, botBtn);
    }

    // 1P / 2P White Start Button near top corner
    const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.013, 10), whiteBtnMat);
    startBtn.position.set(offsetX - 0.06, 0.044, -0.072);
    deckGroup.add(startBtn);
  };

  mountPlayerControls(-0.22, p1RedMat, p1RedMat, p1YellowMat);
  mountPlayerControls(0.22, p2BlueMat, p2BlueMat, p2GreenMat);
  g.add(deckGroup);

  // 5. Twin Coin Door Panel on Lower Front Kickplate
  addBox(g, 0.42, 0.34, 0.025, coinMetalMat, 0, 0.44, 0.19);
  for (const cx of [-0.095, 0.095]) {
    addBox(g, 0.13, 0.18, 0.016, bezelMat, cx, 0.45, 0.205);
    addBox(g, 0.048, 0.068, 0.012, coinSlotRedMat, cx, 0.49, 0.214); // 25p red insert button
    addBox(g, 0.056, 0.045, 0.012, bodyMat, cx, 0.39, 0.212); // Coin return chute
  }

  // Dark base kickplate feet
  addBox(g, 0.86, 0.06, 0.38, bezelMat, 0, 0.03, -0.02);

  return g;
}

/**
 * Tall White Painted Bookshelf with Natural Honey-Oak Shelves (`white_oak_bookshelf`, `1×1` tile = `0.5m × 0.5m`, `1.84m H`).
 * Built with back flush near `-Z` (`-0.23m`) so `rotation: 90` places it flush against the Living Room East Wall
 * at `(24, 5)` right beside the Arcade Machine and before `striped_yellow_chair_1`!
 *
 * Packed with colorful Comics (upper shelf), chunky IT Manuals (middle shelves), and Sport Books (bottom shelf)!
 */
export function buildWhiteOakBookshelfMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'LivingRoom_WhiteOakBookshelf';

  const oakTex = createOakGrainTexture();
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f4f1,
    roughness: 0.62,
    metalness: 0.02,
  });
  const whiteInnerMat = new THREE.MeshStandardMaterial({
    color: 0xeaeae5,
    roughness: 0.68,
    metalness: 0.02,
  });
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(oakTex),
    roughness: 0.54,
    metalness: 0.03,
  });

  // Outer satin-white frame (0.46m W × 0.34m D × 1.80m H, back flush to z = -0.23m)
  const depth = 0.34;
  const centerZ = -0.23 + depth / 2; // -0.06m -> extends -0.23m .. +0.11m (cleanly inside tile!)
  addBox(g, 0.44, 1.78, 0.022, whiteInnerMat, 0, 0.90, -0.219); // Back board
  addBox(g, 0.028, 1.78, depth, whiteMat, -0.216, 0.90, centerZ); // Left upright
  addBox(g, 0.028, 1.78, depth, whiteMat, 0.216, 0.90, centerZ); // Right upright
  addBox(g, 0.46, 0.08, depth - 0.01, whiteMat, 0, 0.04, centerZ); // Base plinth skirt

  // Overhanging natural honey-oak cornice top cap
  addBox(g, 0.49, 0.042, depth + 0.03, oakMat, 0, 1.81, centerZ + 0.01);

  // 4 Natural honey-oak interior shelves
  const shelfYs = [0.20, 0.58, 0.96, 1.34];
  for (const sy of shelfYs) {
    addBox(g, 0.41, 0.028, depth - 0.02, oakMat, 0, sy, centerZ);
  }

  // Helper to populate a shelf with vertical & leaning stylized books
  const populateShelf = (
    shelfTopY: number,
    books: ReadonlyArray<{ w: number; h: number; d: number; color: number; tilt?: number }>
  ) => {
    let cursorX = -0.188;
    for (const b of books) {
      if (cursorX + b.w > 0.192) break;
      const bMat = new THREE.MeshStandardMaterial({
        color: b.color,
        roughness: 0.52,
        metalness: 0.04,
      });
      const cx = cursorX + b.w / 2;
      const mesh = addBox(
        g,
        b.w - 0.003,
        b.h,
        b.d,
        bMat,
        cx,
        shelfTopY + b.h / 2,
        centerZ + 0.015
      );
      if (b.tilt) {
        mesh.rotation.z = b.tilt;
        mesh.position.x += 0.015;
      }
      cursorX += b.w;
    }
  };

  // Shelf 4 (Top, y=1.354): Vibrant Comics & Graphic Novels!
  populateShelf(1.354, [
    { w: 0.028, h: 0.27, d: 0.21, color: 0xef4444 },
    { w: 0.024, h: 0.26, d: 0.21, color: 0xfacc15 },
    { w: 0.032, h: 0.28, d: 0.22, color: 0x2563eb },
    { w: 0.024, h: 0.25, d: 0.20, color: 0x22c55e },
    { w: 0.030, h: 0.27, d: 0.21, color: 0x9333ea },
    { w: 0.026, h: 0.26, d: 0.21, color: 0xf97316 },
    { w: 0.028, h: 0.28, d: 0.22, color: 0xdc2626 },
    { w: 0.024, h: 0.24, d: 0.20, color: 0x06b6d4 },
    { w: 0.032, h: 0.27, d: 0.21, color: 0xeab308 },
    { w: 0.030, h: 0.26, d: 0.21, color: 0x3b82f6 },
    { w: 0.026, h: 0.25, d: 0.20, color: 0xec4899, tilt: -0.18 },
  ]);

  // Shelf 3 (Upper-Mid, y=0.974): Chunky IT Manuals & Code Reference Guides!
  populateShelf(0.974, [
    { w: 0.044, h: 0.29, d: 0.23, color: 0x0f766e },
    { w: 0.046, h: 0.30, d: 0.24, color: 0x1e3a8a },
    { w: 0.040, h: 0.27, d: 0.22, color: 0xd97706 },
    { w: 0.048, h: 0.30, d: 0.24, color: 0x334155 },
    { w: 0.042, h: 0.28, d: 0.23, color: 0x0284c7 },
    { w: 0.046, h: 0.29, d: 0.23, color: 0x475569 },
    { w: 0.044, h: 0.27, d: 0.22, color: 0x0d9488 },
    { w: 0.042, h: 0.28, d: 0.23, color: 0x1d4ed8 },
  ]);

  // Shelf 2 (Lower-Mid, y=0.594): More IT Manuals + Horizontal Comic Stack!
  populateShelf(0.594, [
    { w: 0.045, h: 0.28, d: 0.23, color: 0x1e293b },
    { w: 0.040, h: 0.26, d: 0.22, color: 0x0369a1 },
    { w: 0.044, h: 0.29, d: 0.23, color: 0xb45309 },
    { w: 0.042, h: 0.27, d: 0.22, color: 0x15803d },
    { w: 0.040, h: 0.28, d: 0.23, color: 0x4338ca },
  ]);
  // Flat stacked graphic novels on right half of Shelf 2
  const stackColors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x10b981];
  for (let i = 0; i < stackColors.length; i++) {
    const sMat = new THREE.MeshStandardMaterial({ color: stackColors[i], roughness: 0.55 });
    addBox(g, 0.14, 0.024, 0.20, sMat, 0.105, 0.606 + i * 0.025, centerZ + 0.015);
  }

  // Shelf 1 (Bottom, y=0.214): Sport Books & Football Annuals + Tiny Gold Trophy Bookend!
  populateShelf(0.214, [
    { w: 0.038, h: 0.29, d: 0.23, color: 0x15803d }, // Pitch-green football almanac
    { w: 0.036, h: 0.28, d: 0.22, color: 0x7c2d12 }, // Claret sport annual
    { w: 0.034, h: 0.27, d: 0.22, color: 0x38bdf8 }, // Sky-blue annual
    { w: 0.040, h: 0.30, d: 0.23, color: 0xb91c1c }, // Crimson football legends
    { w: 0.036, h: 0.28, d: 0.22, color: 0xf8fafc }, // White championship guide
    { w: 0.038, h: 0.29, d: 0.23, color: 0x166534 },
    { w: 0.036, h: 0.27, d: 0.22, color: 0x991b1b },
  ]);
  // Tiny brass sport trophy bookend on bottom right
  const trophyMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.72 });
  const trophyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.028, 10), oakMat);
  trophyBase.position.set(0.135, 0.228, centerZ + 0.02);
  const trophyCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.016, 0.075, 10), trophyMat);
  trophyCup.position.set(0.135, 0.278, centerZ + 0.02);
  g.add(trophyBase, trophyCup);

  return g;
}

/**
 * Stylized 3D open book (`comic_book`, `it_manual`, or `sport_book`) for both held character reading
 * AND parked-on-Coffee-Table VFX during reading interruptions!
 * Includes an articulated `Book_TurningPage` pivot child at the center spine for live page flips.
 */
export function buildOpenBookMesh(genre: BookGenre): THREE.Group {
  const g = new THREE.Group();
  g.name = `OpenBook_${genre}`;

  const palette =
    genre === 'comic_book'
      ? { cover: 0xdc2626, accent: 0xfacc15, inkA: 0x2563eb, inkB: 0xef4444 }
      : genre === 'it_manual'
        ? { cover: 0x0f766e, accent: 0x38bdf8, inkA: 0x0f172a, inkB: 0x0284c7 }
        : { cover: 0x15803d, accent: 0xf8fafc, inkA: 0x166534, inkB: 0xb91c1c };

  const coverMat = new THREE.MeshStandardMaterial({ color: palette.cover, roughness: 0.55 });
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xfdf8ee, roughness: 0.85 });
  const inkAMat = new THREE.MeshStandardMaterial({ color: palette.inkA, roughness: 0.75 });
  const inkBMat = new THREE.MeshStandardMaterial({ color: palette.inkB, roughness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.5 });

  // Center spine
  addBox(g, 0.022, 0.016, 0.185, coverMat, 0, 0.008, 0);

  // Left & Right open cover halves angled gently upward in a natural reading V
  const leftCover = new THREE.Group();
  leftCover.rotation.z = -0.18;
  addBox(leftCover, 0.13, 0.01, 0.185, coverMat, -0.068, 0.005, 0);
  addBox(leftCover, 0.122, 0.012, 0.174, pageMat, -0.064, 0.014, 0);
  // Stylized page content blocks (comic panels / code blocks / sport pitch!)
  addBox(leftCover, 0.044, 0.002, 0.055, inkAMat, -0.044, 0.021, -0.036);
  addBox(leftCover, 0.044, 0.002, 0.048, accentMat, -0.092, 0.021, -0.034);
  addBox(leftCover, 0.088, 0.002, 0.044, inkBMat, -0.066, 0.021, 0.038);
  g.add(leftCover);

  const rightCover = new THREE.Group();
  rightCover.rotation.z = 0.18;
  addBox(rightCover, 0.13, 0.01, 0.185, coverMat, 0.068, 0.005, 0);
  addBox(rightCover, 0.122, 0.012, 0.174, pageMat, 0.064, 0.014, 0);
  addBox(rightCover, 0.085, 0.002, 0.045, inkAMat, 0.066, 0.021, -0.038);
  addBox(rightCover, 0.085, 0.002, 0.045, inkBMat, 0.066, 0.021, 0.032);
  g.add(rightCover);

  // Articulated turning page pivot at center spine (x=0, y=0.022) — rotate Z from 0.18 to Math.PI - 0.18!
  const turnPivot = new THREE.Group();
  turnPivot.name = 'Book_TurningPage';
  turnPivot.position.set(0, 0.022, 0);
  turnPivot.rotation.z = 0.18;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.003, 0.17), pageMat);
  leaf.position.set(0.06, 0, 0);
  turnPivot.add(leaf);
  g.add(turnPivot);

  return g;
}
