import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

function stdMat(color: number, roughness = 0.62, metalness = 0.06): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeCyl(
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material | THREE.Material[],
  x: number,
  y: number,
  z: number,
  segs = 16
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

let cachedCornFlakesTex: THREE.CanvasTexture | null = null;
let cachedDummiesTex: THREE.CanvasTexture | null = null;
let cachedBambuBoxTex: THREE.CanvasTexture | null = null;
let cachedPegboardTex: THREE.CanvasTexture | null = null;
let cachedWireMeshTex: THREE.CanvasTexture | null = null;
let cachedRyobiTex: THREE.CanvasTexture | null = null;
let cachedUkStripTex: THREE.CanvasTexture | null = null;

function getCornFlakesTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedCornFlakesTex) return cachedCornFlakesTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#efe9dc';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#c8bfb0';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 240);

  // Retro crimson Kellogg's script header
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'italic bold 36px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText("Kellogg's", 128, 62);

  // Bold classic dark navy CORN FLAKES block text
  ctx.fillStyle = '#1f2937';
  ctx.font = '900 44px Impact, "Arial Black", sans-serif';
  ctx.fillText('CORN', 128, 122);
  ctx.fillText('FLAKES', 128, 172);

  // Little red seal badge at bottom
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.arc(128, 214, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('ORIGINAL', 128, 218);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCornFlakesTex = markSharedTexture(tex);
  return tex;
}

function getDummiesBookTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedDummiesTex) return cachedDummiesTex;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#facc15'; // Iconic For Dummies yellow!
  ctx.fillRect(0, 0, 512, 128);

  // Black central banner for "Electronics"
  ctx.fillStyle = '#18181b';
  ctx.fillRect(68, 12, 198, 104);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Electronics', 167, 68);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('ALL-IN-ONE', 167, 96);

  // "FOR DUMMIES" dark text on right yellow section
  ctx.fillStyle = '#18181b';
  ctx.font = '900 32px Impact, sans-serif';
  ctx.fillText('FOR DUMMIES', 385, 76);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDummiesTex = markSharedTexture(tex);
  return tex;
}

function getBambuBoxLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBambuBoxTex) return cachedBambuBoxTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c7853'; // Kraft corrugated Bambu filament cardboard box!
  ctx.fillRect(0, 0, 256, 96);

  // Subtle top/bottom box fold shadow
  ctx.fillStyle = 'rgba(42, 26, 12, 0.22)';
  ctx.fillRect(0, 0, 256, 5);
  ctx.fillRect(0, 91, 256, 5);

  // Crisp white Bambu Lab PLA spec sticker label with coloured swatch dot!
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(46, 26, 164, 44);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(54, 34, 6, 16);
  ctx.fillRect(63, 34, 6, 16);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('Bambu PLA', 78, 46);
  ctx.fillStyle = '#64748b';
  ctx.font = '11px monospace';
  ctx.fillText('1.75mm • 1kg', 78, 62);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(192, 48, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBambuBoxTex = markSharedTexture(tex);
  return tex;
}

function getPegboardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedPegboardTex) return cachedPegboardTex;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f3f4f6'; // Crisp matte IKEA SKÅDIS white!
  ctx.fillRect(0, 0, 512, 512);

  // Authentic staggered rows of vertical pill-shaped SKÅDIS slots
  ctx.fillStyle = '#64748b';
  const cols = 16;
  const rows = 15;
  const dx = 512 / (cols + 1);
  const dy = 512 / (rows + 1);
  for (let r = 0; r < rows; r++) {
    const stagger = r % 2 === 1 ? dx * 0.5 : 0;
    for (let col = 0; col < cols; col++) {
      const x = dx + col * dx + stagger;
      if (x > 492) continue;
      const y = dy + r * dy;
      ctx.beginPath();
      ctx.roundRect(x - 3.2, y - 8, 6.4, 16, 3.2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedPegboardTex = markSharedTexture(tex);
  return tex;
}

function getWireMeshTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedWireMeshTex) return cachedWireMeshTex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 128, 128);

  // Fine white metal mesh grid holes
  ctx.fillStyle = '#64748b';
  for (let y = 4; y < 128; y += 8) {
    for (let x = 4; x < 128; x += 8) {
      ctx.fillRect(x, y, 4, 4);
    }
  }
  // Crisp white top rim
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedWireMeshTex = markSharedTexture(tex);
  return tex;
}

function getRyobiTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedRyobiTex) return cachedRyobiTex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a3e635'; // Iconic neon-lime RYOBI green!
  ctx.fillRect(0, 0, 128, 192);

  // Clear central bit tray with dark steel drill bits
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(14, 24, 100, 144);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(24 + i * 22, 34, 10, 48);
    ctx.fillRect(24 + i * 22, 106, 10, 52);
  }
  // Iconic yellow-green RYOBI middle strap
  ctx.fillStyle = '#bef264';
  ctx.fillRect(8, 80, 112, 26);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 20px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RYOBI', 64, 100);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRyobiTex = markSharedTexture(tex);
  return tex;
}

function getUkPowerStripTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedUkStripTex) return cachedUkStripTex;

  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 96, 256);

  // 4 classic UK 3-pin G-type sockets + glowing blue power LED!
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(76, 24, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 4; i++) {
    const sy = 44 + i * 50;
    ctx.fillRect(45, sy, 6, 12); // Earth pin
    ctx.fillRect(26, sy + 18, 12, 6); // Neutral
    ctx.fillRect(58, sy + 18, 12, 6); // Live
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedUkStripTex = markSharedTexture(tex);
  return tex;
}

/**
 * Recreates Kandy's 3-Tier White Twin-Slot Maker Alcove Shelves (`alcove_maker_shelves`,
 * `3 x 1` tiles = `1.5m` nominal, exact `1.34m` clear alcove fit between East wall & white
 * chimney breast!) mounted ABOVE the Bambu Lab P2S + AMS 2 and 6-spool stack:
 * - Twin vertical white wall-mounted twin-slot tracks + 6 shelf brackets + UK 4-gang power strip
 * - Shelf 1 (`y = 1.02m`): Copic marker caddies, blue battery box, pink/teal notebooks, multimeter,
 *   white cube speaker, 4 ribbed yellow/orange 3D-printed canisters, & Bambu accessory box
 * - Shelf 2 (`y = 1.38m`): Yellow ELEGOO boxes, mechanical keyboard, lime cloth, woven basket,
 *   chunky yellow `"Electronics For Dummies"` book, rustic dark wood chest, & red/black cases
 * - Shelf 3 (`y = 1.74m .. 2.66m`): Marvel comics, burgundy plaque & red poinsettia, vintage
 *   `"Kellogg's CORN FLAKES"` tin, retro tins, white 3D-printed `"E"` organizer, slate table lamp,
 *   & twin towering stacks of Bambu Lab cardboard filament boxes!
 *
 * Wall-mounted (`y >= 0.62m`), back flush at `z = -0.175m`, front strictly inside `+0.25m`.
 */
export function buildAlcoveMakerShelvesMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'AlcoveMakerShelves_3D';

  const shelfW = 1.34; // Fits wall-to-wall inside exact 1.36m SE alcove (`11.07..12.43m`) with 1cm margin each side!
  const wallBackZ = -0.175; // 5mm cleanly in front of -0.180m inner plaster face!
  const shelfD = 0.34;
  const shelfCZ = wallBackZ + shelfD / 2; // -0.005m (front at +0.165m <= +0.250m!)

  const whiteShelfMat = stdMat(0xf4f3ef, 0.56, 0.03);
  const trackMat = stdMat(0xe5e7eb, 0.42, 0.22);
  const darkMat = stdMat(0x1f242c, 0.52, 0.14);
  const redMat = stdMat(0xc81e2b, 0.52, 0.06);
  const burgundyMat = stdMat(0x6e1720, 0.62, 0.05);
  const blueMat = stdMat(0x1d4ed8, 0.48, 0.06);
  const tealMat = stdMat(0x2dd4bf, 0.45, 0.05);
  const yellowMat = stdMat(0xfacc15, 0.48, 0.04);
  const limeMat = stdMat(0x84cc16, 0.85, 0.02);
  const wickerMat = stdMat(0xc49c68, 0.88, 0.02);
  const woodChestMat = stdMat(0x5b422e, 0.78, 0.04);
  const slateLampMat = stdMat(0x4b5563, 0.45, 0.25);
  const cardboardMat = stdMat(0x9c7853, 0.86, 0.01);

  // ---------- 1. Twin Vertical White Slotted Wall Uprights & 4-Gang UK Power Strip ----------
  const trackXs = [-0.34, 0.34];
  for (const tx of trackXs) {
    g.add(makeBox(0.028, 1.56, 0.014, trackMat, tx, 1.48, wallBackZ + 0.007));
  }

  // White 4-gang UK power strip with glowing blue LED & black plug mounted below Shelf 1 (Photo 1 right!)
  const ukStripTex = markSharedTexture(getUkPowerStripTexture());
  const stripFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(ukStripTex),
    emissive: 0x38bdf8,
    emissiveIntensity: 0.06,
    roughness: 0.35,
  });
  const powerStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, 0.25, 0.026),
    [whiteShelfMat, whiteShelfMat, whiteShelfMat, whiteShelfMat, stripFrontMat, whiteShelfMat]
  );
  powerStrip.position.set(0.54, 0.84, wallBackZ + 0.015);
  g.add(powerStrip);
  // Black UK plug inserted in top socket
  g.add(makeBox(0.044, 0.044, 0.036, darkMat, 0.54, 0.92, wallBackZ + 0.04));

  // ---------- 2. Three Crisp Matte-White Shelves + Angled Metal Twin-Slot Brackets ----------
  const shelfYs = [1.02, 1.38, 1.74];
  for (const sy of shelfYs) {
    g.add(makeBox(shelfW, 0.026, shelfD, whiteShelfMat, 0, sy, shelfCZ));
    for (const tx of trackXs) {
      g.add(makeBox(0.018, 0.022, shelfD - 0.04, trackMat, tx, sy - 0.024, wallBackZ + (shelfD - 0.04) / 2 + 0.01));
      g.add(makeBox(0.018, 0.09, 0.022, trackMat, tx, sy - 0.055, wallBackZ + 0.022));
    }
  }

  // =========================================================================
  // SHELF 1 (Bottom Shelf, surface y = 1.033m — strictly clear above 0.67m Bambu AMS 2!):
  // Marker caddies | Blue battery grid | Notebooks & Multimeter | White Cube | 4 Ribbed Canisters
  // =========================================================================
  const s1Y = shelfYs[0] + 0.013;

  // 1) Twin white Copic/acrylic marker caddies with bright teal handle + 24 colourful marker caps!
  g.add(makeBox(0.24, 0.145, 0.17, whiteShelfMat, -0.5, s1Y + 0.072, shelfCZ + 0.03));
  g.add(makeBox(0.16, 0.014, 0.18, tealMat, -0.45, s1Y + 0.148, shelfCZ + 0.03)); // Iconic teal handle rim!
  const markerColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xa855f7, 0xf97316, 0xec4899, 0x18181b];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      const col = markerColors[(r * 3 + c) % markerColors.length];
      g.add(
        makeCyl(
          0.0085,
          0.0085,
          0.042,
          stdMat(col, 0.42),
          -0.595 + c * 0.027,
          s1Y + 0.166,
          shelfCZ - 0.025 + r * 0.048,
          8
        )
      );
    }
  }

  // 2) Royal-blue 3D-printed AA/AAA battery organizer box + metallic battery tops + black UK plug
  g.add(makeBox(0.145, 0.078, 0.115, blueMat, -0.26, s1Y + 0.039, shelfCZ + 0.05));
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 5; c++) {
      g.add(
        makeCyl(
          0.008,
          0.008,
          0.026,
          stdMat(c % 2 === 0 ? 0x22c55e : 0xfacc15, 0.35, 0.4),
          -0.31 + c * 0.024,
          s1Y + 0.088,
          shelfCZ + 0.028 + r * 0.04,
          8
        )
      );
    }
  }
  g.add(makeBox(0.055, 0.055, 0.05, darkMat, -0.14, s1Y + 0.0275, shelfCZ + 0.075)); // Black UK adapter

  // 3) Stack of pink/teal/yellow notebooks + yellow digital multimeter behind
  g.add(makeBox(0.18, 0.018, 0.15, stdMat(0xf472b6, 0.72), 0.0, s1Y + 0.009, shelfCZ + 0.04));
  g.add(makeBox(0.17, 0.016, 0.14, stdMat(0x5eead4, 0.72), 0.005, s1Y + 0.026, shelfCZ + 0.04));
  g.add(makeBox(0.11, 0.042, 0.075, yellowMat, 0.06, s1Y + 0.021, shelfCZ - 0.06));
  g.add(makeBox(0.07, 0.046, 0.05, darkMat, 0.06, s1Y + 0.023, shelfCZ - 0.06));

  // 4) Crisp white cube smart speaker / hub
  g.add(makeBox(0.095, 0.095, 0.095, whiteShelfMat, 0.22, s1Y + 0.0475, shelfCZ - 0.02));

  // 5) Row of 4 ribbed colourful 3D-printed cylindrical canisters (yellow, yellow, orange, olive!) + Bambu parts box behind
  const canColors = [0xeab308, 0xca8a04, 0xd9480f, 0x84a92d];
  for (let i = 0; i < canColors.length; i++) {
    const cx = 0.33 + i * 0.062;
    g.add(makeCyl(0.026, 0.026, 0.075, stdMat(canColors[i], 0.55), cx, s1Y + 0.0375, shelfCZ + 0.01, 14));
    g.add(makeCyl(0.027, 0.027, 0.012, darkMat, cx, s1Y + 0.078, shelfCZ + 0.01, 14));
  }
  // Tall grey cylinder bottle on far right edge + yellow/brown Bambu kit box behind canisters
  g.add(makeCyl(0.02, 0.02, 0.165, stdMat(0x64748b, 0.45), 0.61, s1Y + 0.0825, shelfCZ + 0.04, 12));
  g.add(makeBox(0.18, 0.062, 0.11, yellowMat, 0.48, s1Y + 0.12, shelfCZ - 0.08));

  // =========================================================================
  // SHELF 2 (Middle Shelf, surface y = 1.393m):
  // ELEGOO boxes & white keyboard | Lime cloth & woven basket | "Electronics For Dummies" | Wood chest | Red/Black cases
  // =========================================================================
  const s2Y = shelfYs[1] + 0.013;

  // 1) Bright yellow ELEGOO boxes + white mechanical keyboard on far left
  g.add(makeBox(0.24, 0.048, 0.19, yellowMat, -0.52, s2Y + 0.024, shelfCZ + 0.02));
  g.add(makeBox(0.19, 0.13, 0.11, yellowMat, -0.53, s2Y + 0.11, shelfCZ - 0.07));
  g.add(makeBox(0.22, 0.024, 0.11, whiteShelfMat, -0.52, s2Y + 0.06, shelfCZ + 0.04)); // Mechanical keyboard!
  g.add(makeBox(0.19, 0.012, 0.085, stdMat(0x94a3b8, 0.55), -0.52, s2Y + 0.074, shelfCZ + 0.04));

  // 2) Folded lime-green microfibre cloth + woven tan seagrass basket behind
  g.add(makeBox(0.19, 0.068, 0.115, limeMat, -0.26, s2Y + 0.034, shelfCZ + 0.07));
  g.add(makeBox(0.26, 0.145, 0.17, wickerMat, -0.22, s2Y + 0.0725, shelfCZ - 0.06));

  // 3) Iconic chunky yellow & black "Electronics ALL-IN-ONE FOR DUMMIES" textbook (Photo 1 center!)
  const dummiesTex = markSharedTexture(getDummiesBookTexture());
  const dummiesSpineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(dummiesTex),
    roughness: 0.48,
  });
  const dummiesBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.072, 0.22),
    [whiteShelfMat, whiteShelfMat, yellowMat, yellowMat, dummiesSpineMat, yellowMat]
  );
  dummiesBook.position.set(0.08, s2Y + 0.036, shelfCZ + 0.045);
  dummiesBook.castShadow = true;
  dummiesBook.receiveShadow = true;
  g.add(dummiesBook);

  // 4) Rustic dark-wood treasure chest behind book + black & red hard-shell zip cases on far right
  g.add(makeBox(0.26, 0.135, 0.13, woodChestMat, 0.16, s2Y + 0.0675, shelfCZ - 0.085));
  g.add(makeBox(0.095, 0.15, 0.16, darkMat, 0.43, s2Y + 0.075, shelfCZ - 0.01));
  g.add(makeBox(0.085, 0.14, 0.16, redMat, 0.55, s2Y + 0.07, shelfCZ - 0.01));

  // =========================================================================
  // SHELF 3 (Top Shelf, surface y = 1.753m .. 2.66m):
  // Marvel comics & Red Poinsettia | Kellogg's CORN FLAKES tin | White 3D-printed "E" | Slate Lamp | Twin Bambu Box Towers!
  // =========================================================================
  const s3Y = shelfYs[2] + 0.013;

  // 1) Tall Marvel hardcover graphic novels + tilted burgundy book + festive crimson red poinsettia behind!
  const comicColors = [0x1e3a8a, 0xb91c1c, 0x18181b, 0x1e40af, 0x991b1b];
  for (let i = 0; i < comicColors.length; i++) {
    g.add(makeBox(0.028, 0.3, 0.21, stdMat(comicColors[i], 0.55), -0.62 + i * 0.031, s3Y + 0.15, shelfCZ - 0.03));
  }
  const burgundyBook = makeBox(0.18, 0.24, 0.022, burgundyMat, -0.5, s3Y + 0.37, shelfCZ - 0.06);
  burgundyBook.rotation.z = 0.16;
  g.add(burgundyBook);

  // Festive crimson red poinsettia leaves perched atop the back-left corner (clear of back wall!)
  g.add(makeCyl(0.052, 0.04, 0.11, darkMat, -0.35, s3Y + 0.28, shelfCZ - 0.04, 10));
  for (let p = 0; p < 7; p++) {
    const ang = (p / 7) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), p % 2 === 0 ? redMat : burgundyMat);
    petal.scale.set(1.2, 0.32, 0.68);
    petal.position.set(
      -0.35 + Math.cos(ang) * 0.052,
      s3Y + 0.37 + (p % 2) * 0.032,
      shelfCZ - 0.03 + Math.sin(ang) * 0.038
    );
    petal.rotation.set(0.3, -ang, 0.25);
    g.add(petal);
  }

  // 2) Iconic Vintage Cream & Red "Kellogg's CORN FLAKES" Metal Storage Tin!
  const cfTex = markSharedTexture(getCornFlakesTexture());
  const cfFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(cfTex),
    roughness: 0.36,
    metalness: 0.18,
  });
  const cfTin = new THREE.Mesh(
    new THREE.BoxGeometry(0.175, 0.215, 0.13),
    [whiteShelfMat, whiteShelfMat, whiteShelfMat, whiteShelfMat, cfFrontMat, whiteShelfMat]
  );
  cfTin.position.set(-0.39, s3Y + 0.1075, shelfCZ + 0.045);
  cfTin.castShadow = true;
  cfTin.receiveShadow = true;
  g.add(cfTin);

  // Small vintage tins beside Corn Flakes (gold oval tin + retro brown tin + black lightning tin!)
  g.add(makeBox(0.092, 0.068, 0.042, stdMat(0xd4af37, 0.35, 0.5), -0.28, s3Y + 0.034, shelfCZ + 0.11));
  g.add(makeBox(0.088, 0.105, 0.075, stdMat(0x8c5638, 0.55), -0.17, s3Y + 0.0525, shelfCZ + 0.05));
  g.add(makeBox(0.13, 0.115, 0.085, darkMat, -0.18, s3Y + 0.16, shelfCZ + 0.03));

  // 3) Signature White 3D-Printed Geometric "E" Shelf Organizer standing proud in center!
  const eX = 0.02;
  const eZ = shelfCZ + 0.045;
  g.add(makeBox(0.026, 0.225, 0.125, whiteShelfMat, eX - 0.085, s3Y + 0.1125, eZ)); // Left vertical spine
  g.add(makeBox(0.195, 0.024, 0.125, whiteShelfMat, eX, s3Y + 0.012, eZ)); // Bottom bar
  g.add(makeBox(0.195, 0.024, 0.125, whiteShelfMat, eX, s3Y + 0.213, eZ)); // Top bar
  g.add(makeBox(0.14, 0.024, 0.125, whiteShelfMat, eX + 0.02, s3Y + 0.115, eZ)); // Middle E arm
  g.add(makeBox(0.022, 0.225, 0.125, whiteShelfMat, eX + 0.015, s3Y + 0.1125, eZ)); // Center divider

  // 4) Twin Towering Stacks of Brown Corrugated Bambu Lab Filament Boxes rising nearly to ceiling!
  const bambuBoxTex = markSharedTexture(getBambuBoxLabelTexture());
  const bambuFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(bambuBoxTex),
    roughness: 0.82,
  });
  const boxMats = [cardboardMat, cardboardMat, cardboardMat, cardboardMat, bambuFrontMat, cardboardMat];
  const boxW = 0.225;
  const boxH = 0.095;
  const boxD = 0.21;
  for (const [colIdx, bx] of [
    [0, 0.28],
    [1, 0.525],
  ] as const) {
    const stackCount = colIdx === 0 ? 8 : 9;
    for (let k = 0; k < stackCount; k++) {
      const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH - 0.004, boxD), boxMats);
      boxMesh.position.set(bx, s3Y + boxH / 2 + k * boxH, shelfCZ - 0.055);
      boxMesh.castShadow = true;
      boxMesh.receiveShadow = true;
      g.add(boxMesh);
    }
  }

  // 5) Sleek Matte Slate-Grey Cordless Table Lamp standing in front of the Bambu box columns!
  const lampX = 0.33;
  const lampZ = shelfCZ + 0.085;
  g.add(makeCyl(0.042, 0.046, 0.014, slateLampMat, lampX, s3Y + 0.007, lampZ, 14));
  g.add(makeCyl(0.009, 0.009, 0.29, slateLampMat, lampX, s3Y + 0.155, lampZ, 10));
  g.add(makeCyl(0.044, 0.062, 0.125, slateLampMat, lampX, s3Y + 0.34, lampZ, 16));

  return g;
}

/**
 * Recreates Kandy's Dual-Panel White IKEA SKÅDIS Pegboard Wall Organizer (`maker_pegboard`,
 * `2 x 1` tiles = `1.0m W x 0.5m D`, wall-mounted `y = 0.78m .. 2.26m`) mounted on the
 * Living Room East wall right beside the South-East 3D-printing alcove (Photo 2!):
 * - Upper & lower white perforated SKÅDIS pegboard panels
 * - Top shelf w/ 6 tall aerosol/cleaner cans (blue cleaners, white Eye Pro, bright yellow Clipper can)
 * - Scissors, white wire mesh baskets, lime-green RYOBI bit case, blue sticky note, duct tape rolls
 * - Spaghetti/filament jar, clear storage cups, wireless mouse, TWO hanging black headphones
 * - Navy-blue thermos bottle, black & red tool box, twin white pen cups w/ pens, & roll dispenser!
 *
 * Wall-mounted (`y >= 0.78m`), back flush at `z = -0.175m`, front strictly inside `+0.25m`.
 */
export function buildMakerPegboardMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'MakerPegboard_3D';

  const wallBackZ = -0.175; // Flush 5mm in front of -0.180m inner plaster face!
  const boardW = 0.84;
  const boardH = 0.67;
  const boardD = 0.016;
  const boardZ = wallBackZ + boardD / 2 + 0.008; // Slight realistic 8mm wall standoff spacers!
  const faceZ = boardZ + boardD / 2;

  const whiteMat = stdMat(0xf4f5f6, 0.48, 0.04);
  const darkMat = stdMat(0x1b1f25, 0.46, 0.16);
  const silverMat = stdMat(0xb8c0ca, 0.3, 0.62);
  const blueCanMat = stdMat(0x1d5ca8, 0.38, 0.25);
  const yellowCanMat = stdMat(0xeab308, 0.38, 0.2);
  const redMat = stdMat(0xdc2626, 0.48, 0.08);
  const navyThermosMat = stdMat(0x1e3a5f, 0.32, 0.35);
  const stickyBlueMat = stdMat(0x38bdf8, 0.78, 0.02);
  const clearCupMat = new THREE.MeshStandardMaterial({
    color: 0xe2eef8,
    transparent: true,
    opacity: 0.42,
    roughness: 0.14,
    metalness: 0.1,
  });

  const pegTex = markSharedTexture(getPegboardTexture());
  const pegFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(pegTex),
    roughness: 0.52,
    metalness: 0.02,
  });
  const pegMats = [whiteMat, whiteMat, whiteMat, whiteMat, pegFrontMat, whiteMat];

  const meshTex = markSharedTexture(getWireMeshTexture());
  const wireBasketMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(meshTex),
    roughness: 0.45,
    metalness: 0.24,
  });

  // ---------- 1. Two Stacked White Perforated IKEA SKÅDIS Pegboards ----------
  const lowerCenterY = 1.12; // y = 0.785 .. 1.455m
  const upperCenterY = 1.81; // y = 1.475 .. 2.145m
  for (const py of [lowerCenterY, upperCenterY]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, boardD), pegMats);
    board.position.set(0, py, boardZ);
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);
  }

  // =========================================================================
  // UPPER PEGBOARD (`y = 1.475 .. 2.145m`) — Left to Right matching Photo 2!
  // =========================================================================
  // 1) Top-Right White Shelf + Row of 6 Tall Spray/Cleaner Cans (Eye Pro, Blue Cleaners, Tall Yellow Clipper!)
  const topShelfY = 2.02;
  g.add(makeBox(0.44, 0.02, 0.115, whiteMat, 0.16, topShelfY, faceZ + 0.058));
  const cans: Array<{ x: number; h: number; r: number; mat: THREE.Material }> = [
    { x: -0.02, h: 0.19, r: 0.024, mat: blueCanMat },
    { x: 0.045, h: 0.22, r: 0.024, mat: whiteMat }, // EYE PRO bottle
    { x: 0.105, h: 0.21, r: 0.025, mat: stdMat(0xeef2f6, 0.4) },
    { x: 0.175, h: 0.255, r: 0.027, mat: yellowCanMat }, // Tall yellow CLIPPER can!
    { x: 0.24, h: 0.195, r: 0.023, mat: blueCanMat },
    { x: 0.305, h: 0.225, r: 0.027, mat: silverMat },
  ];
  for (const can of cans) {
    g.add(makeCyl(can.r, can.r, can.h, can.mat, can.x, topShelfY + 0.01 + can.h / 2, faceZ + 0.056, 12));
  }

  // 2) Upper-Left Scissors hanging on peg + Large White Wire Mesh Basket!
  g.add(makeBox(0.014, 0.14, 0.008, silverMat, -0.37, 1.9, faceZ + 0.012));
  g.add(makeCyl(0.022, 0.022, 0.01, darkMat, -0.388, 1.97, faceZ + 0.012, 10));
  g.add(makeCyl(0.022, 0.022, 0.01, darkMat, -0.352, 1.97, faceZ + 0.012, 10));

  g.add(makeBox(0.28, 0.21, 0.115, wireBasketMat, -0.17, 1.88, faceZ + 0.058));
  g.add(makeBox(0.18, 0.11, 0.07, yellowCanMat, -0.17, 1.85, faceZ + 0.052)); // Contents inside mesh basket!

  // 3) Lime-Green Tilted RYOBI Drill-Bit Case hanging on mid-left!
  const ryobiTex = markSharedTexture(getRyobiTexture());
  const ryobiFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(ryobiTex),
    roughness: 0.42,
  });
  const ryobiBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.155, 0.032),
    [stdMat(0xa3e635, 0.5), stdMat(0xa3e635, 0.5), stdMat(0xa3e635, 0.5), stdMat(0xa3e635, 0.5), ryobiFrontMat, stdMat(0xa3e635, 0.5)]
  );
  ryobiBox.position.set(-0.37, 1.69, faceZ + 0.026);
  ryobiBox.rotation.z = -0.22;
  ryobiBox.castShadow = true;
  g.add(ryobiBox);

  // 4) Blue Sticky Note + Lower-Left Tape Shelf (Silver Duct Tape Rolls & Red/Black Tape!)
  g.add(makeBox(0.11, 0.095, 0.004, stickyBlueMat, -0.13, 1.66, faceZ + 0.005));
  const tapeShelfY = 1.54;
  g.add(makeBox(0.41, 0.018, 0.11, whiteMat, -0.15, tapeShelfY, faceZ + 0.055));
  g.add(makeCyl(0.052, 0.052, 0.052, silverMat, -0.26, tapeShelfY + 0.035, faceZ + 0.055, 16)); // Duct tape 1
  g.add(makeCyl(0.044, 0.044, 0.048, silverMat, -0.26, tapeShelfY + 0.085, faceZ + 0.055, 16)); // Duct tape 2
  g.add(makeCyl(0.046, 0.046, 0.032, redMat, -0.12, tapeShelfY + 0.025, faceZ + 0.055, 14));
  g.add(makeCyl(0.038, 0.038, 0.028, darkMat, -0.12, tapeShelfY + 0.055, faceZ + 0.055, 14));

  // 5) Upper-Center/Right: Clear Red-Lid Jar, Clear Acrylic Cups, Mid Shelf w/ Mouse, & Hanging Headphones!
  const midRightShelfY = 1.72;
  g.add(makeBox(0.32, 0.02, 0.11, whiteMat, 0.2, midRightShelfY, faceZ + 0.055));
  // Tall jar full of bright yellow/orange zip-ties & red label
  g.add(makeCyl(0.038, 0.038, 0.165, yellowCanMat, 0.075, midRightShelfY + 0.092, faceZ + 0.055, 14));
  g.add(makeCyl(0.04, 0.04, 0.028, redMat, 0.075, midRightShelfY + 0.175, faceZ + 0.055, 14));
  // Clear acrylic storage cups + black mouse on shelf
  g.add(makeBox(0.082, 0.085, 0.075, clearCupMat, 0.18, 1.9, faceZ + 0.042));
  g.add(makeBox(0.082, 0.085, 0.075, clearCupMat, 0.28, 1.84, faceZ + 0.042));
  g.add(makeBox(0.085, 0.034, 0.06, darkMat, 0.25, midRightShelfY + 0.027, faceZ + 0.058)); // Black wireless mouse
  // Hanging black over-ear headphones on upper-right hook!
  const hpTop = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.011, 8, 20, Math.PI * 1.45), darkMat);
  hpTop.position.set(0.39, 1.88, faceZ + 0.035);
  hpTop.rotation.z = -0.7;
  g.add(hpTop);
  // Center white wire mesh pocket below mid-right shelf
  g.add(makeBox(0.135, 0.125, 0.09, wireBasketMat, 0.19, 1.61, faceZ + 0.045));

  // =========================================================================
  // LOWER PEGBOARD (`y = 0.785 .. 1.455m`) — Left to Right matching Photo 2!
  // =========================================================================
  // 1) Hanging Matte-Black Over-Ear Headphones (Lower-Left!)
  const hpX = -0.3;
  const hpY = 1.24;
  const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.012, 8, 20, Math.PI), darkMat);
  hpBand.position.set(hpX, hpY, faceZ + 0.035);
  g.add(hpBand);
  for (const sx of [-1, 1]) {
    const cup = makeCyl(0.042, 0.042, 0.032, darkMat, hpX + sx * 0.075, hpY - 0.045, faceZ + 0.038, 14);
    cup.rotation.x = Math.PI / 2;
    g.add(cup);
  }
  // Red coiled headphone cord behind
  const redCord = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.005, 6, 16), redMat);
  redCord.position.set(hpX - 0.02, hpY + 0.01, faceZ + 0.018);
  g.add(redCord);

  // 2) Mid-Lower White Shelf holding Earbuds, Black/Red Precision Tool Box & Tall Navy-Blue Thermos!
  const lowerShelfY = 1.36;
  g.add(makeBox(0.4, 0.018, 0.11, whiteMat, 0.15, lowerShelfY, faceZ + 0.055));
  g.add(makeBox(0.058, 0.042, 0.048, whiteMat, -0.01, lowerShelfY + 0.03, faceZ + 0.055)); // White earbuds case
  g.add(makeBox(0.185, 0.048, 0.09, darkMat, 0.14, lowerShelfY + 0.034, faceZ + 0.055)); // Precision tool box
  g.add(makeBox(0.045, 0.022, 0.094, redMat, 0.14, lowerShelfY + 0.034, faceZ + 0.055)); // Red clasp!
  g.add(makeCyl(0.035, 0.035, 0.215, navyThermosMat, 0.3, lowerShelfY + 0.118, faceZ + 0.055, 16)); // Tall navy thermos!

  // 3) Large Lower-Right White Wire Mesh Basket + Smaller Mesh Pocket w/ Orange/Green Highlighters
  g.add(makeBox(0.255, 0.21, 0.115, wireBasketMat, 0.22, 1.18, faceZ + 0.058));
  g.add(makeBox(0.115, 0.135, 0.085, wireBasketMat, -0.02, 1.07, faceZ + 0.044));
  g.add(makeCyl(0.01, 0.01, 0.14, stdMat(0xf97316, 0.4), -0.04, 1.14, faceZ + 0.048, 8));
  g.add(makeCyl(0.01, 0.01, 0.13, stdMat(0x84cc16, 0.4), -0.01, 1.14, faceZ + 0.048, 8));

  // 4) Bottom-Left Twin White Pen Cups bristling with colourful pens & markers!
  for (const cupX of [-0.31, -0.21]) {
    g.add(makeBox(0.088, 0.125, 0.082, whiteMat, cupX, 0.9, faceZ + 0.042));
    for (let p = 0; p < 4; p++) {
      const pCol = [0x18181b, 0x2563eb, 0xdc2626, 0xfacc15][p];
      const pen = makeCyl(0.0055, 0.0055, 0.11, stdMat(pCol, 0.4), cupX - 0.024 + p * 0.016, 0.985, faceZ + 0.042, 6);
      pen.rotation.z = (p - 1.5) * 0.1;
      g.add(pen);
    }
  }

  // 5) Bottom-Right White Roll Dispenser (Paper/Label Roll) + Bottom Tray w/ Black Stapler!
  g.add(makeBox(0.22, 0.02, 0.085, whiteMat, 0.2, 0.96, faceZ + 0.044));
  const roll = makeCyl(0.044, 0.044, 0.125, whiteMat, 0.21, 0.96, faceZ + 0.068, 16);
  roll.rotation.z = Math.PI / 2;
  g.add(roll);
  g.add(makeBox(0.32, 0.026, 0.11, whiteMat, 0.12, 0.85, faceZ + 0.055));
  g.add(makeBox(0.14, 0.052, 0.055, darkMat, 0.06, 0.885, faceZ + 0.058)); // Black stapler!

  return g;
}
