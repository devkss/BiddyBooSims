import * as THREE from 'three';
import marvelCasesAtlasDataUrl from '../../assets/marvel_rack_cases_atlas.jpg?inline';
import { buildBakersRackMesh } from './bakersRack';

function stdMat(color: number, roughness = 0.62, metalness = 0.06): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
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
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  segs = 12
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeSphere(
  r: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

let cachedCasesTex: THREE.CanvasTexture | null = null;

function getMarvelCasesAtlasTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedCasesTex) return cachedCasesTex;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#3b3d44';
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
  img.src = marvelCasesAtlasDataUrl;

  cachedCasesTex = tex;
  return tex;
}

let cachedMarvelSignTex: THREE.CanvasTexture | null = null;
function getMarvelLogoSignTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedMarvelSignTex) return cachedMarvelSignTex;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Classic LEGO bright red brick backing
  ctx.fillStyle = '#c81d25';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal LEGO brick plate seams
  ctx.strokeStyle = 'rgba(90, 8, 12, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Iconic bold condensed white "MARVEL" block lettering
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 132px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(256, 134);
  ctx.scale(0.92, 1.48);
  ctx.fillText('MARVEL', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedMarvelSignTex = tex;
  return tex;
}

let cachedSpideyFaceTex: THREE.CanvasTexture | null = null;
function getSpideyBustTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedSpideyFaceTex) return cachedSpideyFaceTex;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#c9232b';
  ctx.fillRect(0, 0, 256, 256);

  // Radial black spider-web lines radiating from nose center
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 3;
  const cx = 128;
  const cy = 136;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 180, cy + Math.sin(a) * 180);
    ctx.stroke();
  }
  for (const r of [34, 68, 102, 136]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Iconic angled white Spider-Man eye lenses with thick black borders
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * 42, cy - 14);
    ctx.rotate(side * -0.28);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(0, 1, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSpideyFaceTex = tex;
  return tex;
}

/**
 * Recreates Kandy's signature Marvel Collector's Baker's Rack (`marvel_bakers_rack`, `2 x 1` tiles)
 * built directly on top of the classic empty wrought-iron 5-tier Baker's Rack:
 * - Bottom 2 rustic pine shelves remain empty (matching request)
 * - Shelf 3 (3rd from top): 6 stacked clear acrylic Marvel figurine display cases (3 wide x 2 high)
 *   featuring the actual rectified Marvel figurine showcase + 3D miniature painted hero silhouettes!
 * - Shelf 4 (2nd from top): LEGO red/white "MARVEL" brick sign topped with 9 LEGO Marvel minifigures,
 *   Fin Fang Foom green dragon, Stan Lee statue, floating crimson Scarlet Witch, & Nova/cosmic statue!
 * - Shelf 5 (Top shelf): Classic Thor statue, crouched Spider-Man statue, oversized Spider-Man bust,
 *   giant skull-base Thor diorama, horned crimson Daredevil bust, Baby Groot, & collector prints behind!
 */
export function buildMarvelBakersRackMesh(): THREE.Group {
  const group = buildBakersRackMesh();
  group.name = 'MarvelBakersRack_3D';

  const birchMat = stdMat(0xe2cca9, 0.62, 0.02);
  const darkPlinthMat = stdMat(0x202227, 0.52, 0.12);
  const rockGreyMat = stdMat(0x525760, 0.85, 0.04);
  const acrylicMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.14,
    depthWrite: false,
  });

  // Shared hero palette materials
  const redHeroMat = stdMat(0xc81d25, 0.42, 0.08);
  const crimsonMat = stdMat(0x8e1620, 0.48, 0.08);
  const blueHeroMat = stdMat(0x1f4e8c, 0.48, 0.08);
  const goldMat = stdMat(0xe5b83b, 0.28, 0.52);
  const silverMat = stdMat(0xd4dce6, 0.25, 0.62);
  const greenMat = stdMat(0x3a8a3e, 0.56, 0.05);
  const purpleMat = stdMat(0x7c3aed, 0.48, 0.12);
  const skinMat = stdMat(0xe5b592, 0.68, 0.02);
  const creamMat = stdMat(0xf1eadc, 0.72, 0.02);
  const tanMat = stdMat(0xb89364, 0.78, 0.02);
  const blackMat = stdMat(0x18181b, 0.45, 0.1);
  const woodBrownMat = stdMat(0x8c6239, 0.82, 0.02);

  // =========================================================================
  // SHELF 3 (3rd from top, y_surface = 0.912m .. 1.314m):
  // 6 Stacked Clear Acrylic Marvel Figurine Display Cases (3 wide x 2 high!)
  // =========================================================================
  const shelf3Y = 0.912;
  const caseW = 0.274;
  const caseH = 0.198;
  const caseD = 0.315;
  const caseZ = 0.034; // Centered neatly inside shifted Shelf 3 depth (-0.138..+0.202), clear of wall & tile bounds!

  const casesTex = getMarvelCasesAtlasTexture();
  const casesPhotoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: casesTex ?? undefined,
    emissive: 0xffffff,
    emissiveMap: casesTex ?? undefined,
    emissiveIntensity: 0.22,
    roughness: 0.48,
    metalness: 0.02,
  });

  // Miniature 3D hero figurine color palettes inside each of the 6 cases (front row parallax!)
  const caseMiniColors: number[][][] = [
    // Top row (row 0 -> atlas top half): Loki/Thor/Hercules | Doom/Thing/Apocalypse | Daredevil/Galactus/Thanos/Hulk
    [
      [0x3a8a3e, 0x1f4e8c, 0xe5b83b, 0xc81d25, 0xb89364],
      [0x7c3aed, 0x2d6a3e, 0xc81d25, 0xd97736, 0x2563eb],
      [0xc81d25, 0x3a8a3e, 0x9333ea, 0xe5b83b, 0x228b22],
    ],
    // Bottom row (row 1 -> atlas bottom half): Spidey/Goblin/Kingpin | Hulk/IronMan/Cap/Thor | Wolverine/Thing/SilverSurfer/Angel
    [
      [0xe5b83b, 0xc81d25, 0x1f4e8c, 0x3a8a3e, 0xf1eadc],
      [0x2e8b38, 0xc81d25, 0x1f4e8c, 0xe5b83b, 0x8e1620],
      [0xe5b83b, 0x1f4e8c, 0xd97736, 0xd4dce6, 0xf8fafc],
    ],
  ];

  for (let row = 0; row < 2; row++) {
    // row=0 is upper stacked case (y=1.110..1.308), row=1 is lower stacked case (y=0.912..1.110)
    const botY = row === 0 ? shelf3Y + caseH : shelf3Y;
    const midY = botY + caseH / 2;
    const v0 = row === 0 ? 0.5 : 0.0;
    const v1 = row === 0 ? 1.0 : 0.5;

    for (let col = 0; col < 3; col++) {
      const cx = (col - 1) * (caseW + 0.004);
      const u0 = col / 3;
      const u1 = (col + 1) / 3;

      // Pale birch-wood floor & lid decks matching user's exact acrylic cases!
      group.add(makeBox(caseW, 0.012, caseD, birchMat, cx, botY + 0.006, caseZ));
      group.add(makeBox(caseW, 0.012, caseD, birchMat, cx, botY + caseH - 0.006, caseZ));

      // Rectified real-photo Marvel figurine display plane tucked cleanly inside case depth
      const innerH = caseH - 0.024;
      const planeGeo = new THREE.PlaneGeometry(caseW - 0.012, innerH);
      const uv = planeGeo.attributes.uv;
      uv.setXY(0, u0, v1);
      uv.setXY(1, u1, v1);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u1, v0);
      uv.needsUpdate = true;

      const photoPlane = new THREE.Mesh(planeGeo, casesPhotoMat);
      photoPlane.position.set(cx, midY, caseZ - 0.02);
      group.add(photoPlane);

      // Row of 5 tiny 3D sculpted painted hero silhouettes standing in front inside the acrylic case!
      const colors = caseMiniColors[row][col];
      for (let m = 0; m < colors.length; m++) {
        const mx = cx + ((m - 2) / 4.4) * (caseW - 0.036);
        const mz = caseZ + 0.065 + (m % 2) * 0.026;
        const figH = 0.075 + ((m + col) % 3) * 0.014;
        const figMat = stdMat(colors[m], 0.45, 0.14);
        // Black collector base disc + body + head
        group.add(makeCyl(0.016, 0.018, 0.006, darkPlinthMat, mx, botY + 0.015, mz, 8));
        group.add(makeBox(0.022, figH * 0.72, 0.016, figMat, mx, botY + 0.018 + figH * 0.36, mz));
        group.add(makeSphere(0.011, figMat, mx, botY + 0.018 + figH * 0.84, mz));
      }

      // Clear translucent acrylic front & side enclosure panes
      const frontGlass = new THREE.Mesh(
        new THREE.BoxGeometry(caseW - 0.004, innerH, 0.004),
        acrylicMat
      );
      frontGlass.position.set(cx, midY, caseZ + caseD / 2 - 0.004);
      group.add(frontGlass);

      for (const sx of [-1, 1]) {
        const sideGlass = new THREE.Mesh(
          new THREE.BoxGeometry(0.004, innerH, caseD - 0.008),
          acrylicMat
        );
        sideGlass.position.set(cx + sx * (caseW / 2 - 0.004), midY, caseZ);
        group.add(sideGlass);
      }
    }
  }

  // =========================================================================
  // SHELF 4 (2nd from top, y_surface = 1.352m, z: -0.1385..+0.0665):
  // Fin Fang Foom | Stan Lee | LEGO "MARVEL" Sign + 9 Minifigs | Scarlet Witch | Nova
  // =========================================================================
  const shelf4Y = 1.352;
  const s4Z = -0.024;

  // Back-center framed "KANDY" print leaning cleanly in front of back iron grill rods
  group.add(makeBox(0.42, 0.25, 0.014, blackMat, 0.05, shelf4Y + 0.14, -0.126));
  group.add(makeBox(0.38, 0.21, 0.016, creamMat, 0.05, shelf4Y + 0.14, -0.122));

  // 1) Far Left (x = -0.35): Fin Fang Foom Emerald-Green Winged Dragon Statue!
  const dragonX = -0.345;
  group.add(makeCyl(0.044, 0.048, 0.016, darkPlinthMat, dragonX, shelf4Y + 0.008, s4Z + 0.02));
  group.add(makeBox(0.046, 0.085, 0.042, greenMat, dragonX, shelf4Y + 0.058, s4Z + 0.015));
  group.add(makeBox(0.048, 0.022, 0.044, purpleMat, dragonX, shelf4Y + 0.036, s4Z + 0.015)); // Purple shorts!
  group.add(makeSphere(0.026, greenMat, dragonX - 0.012, shelf4Y + 0.115, s4Z + 0.025, 0.9, 1.0, 1.3));
  for (const sw of [-1, 1]) {
    const wing = makeBox(0.068, 0.052, 0.008, greenMat, dragonX + sw * 0.046, shelf4Y + 0.105, s4Z - 0.005);
    wing.rotation.z = sw * 0.35;
    wing.rotation.y = -sw * 0.28;
    group.add(wing);
  }

  // 2) Left (x = -0.23): Iconic Stan Lee Collectible Statue on Comic Crate Base!
  const stanX = -0.23;
  group.add(makeBox(0.095, 0.036, 0.085, redHeroMat, stanX, shelf4Y + 0.018, s4Z + 0.01));
  group.add(makeBox(0.098, 0.01, 0.088, goldMat, stanX, shelf4Y + 0.038, s4Z + 0.01));
  // Stan's tan trousers, beige knit sweater, silver hair, glasses & pointing hand
  group.add(makeBox(0.022, 0.075, 0.022, tanMat, stanX - 0.015, shelf4Y + 0.08, s4Z + 0.01));
  group.add(makeBox(0.022, 0.075, 0.022, tanMat, stanX + 0.015, shelf4Y + 0.08, s4Z + 0.01));
  group.add(makeBox(0.054, 0.074, 0.032, creamMat, stanX, shelf4Y + 0.148, s4Z + 0.01));
  group.add(makeSphere(0.024, skinMat, stanX, shelf4Y + 0.205, s4Z + 0.012));
  group.add(makeBox(0.034, 0.014, 0.026, silverMat, stanX, shelf4Y + 0.224, s4Z + 0.008)); // White hair!
  group.add(makeBox(0.036, 0.01, 0.012, blackMat, stanX, shelf4Y + 0.206, s4Z + 0.032)); // Iconic glasses!

  // 3) Center (x = 0.0): Iconic LEGO Red & White "MARVEL" 3D Brick Sign + 9 LEGO Minifigures!
  const signW = 0.295;
  const signH = 0.118;
  const signD = 0.048;
  const signZ = s4Z + 0.035;
  const marvelSignTex = getMarvelLogoSignTexture();
  const signFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: marvelSignTex ?? undefined,
    emissive: 0xffffff,
    emissiveMap: marvelSignTex ?? undefined,
    emissiveIntensity: 0.14,
    roughness: 0.32,
    metalness: 0.04,
  });
  const signBox = new THREE.Mesh(
    new THREE.BoxGeometry(signW, signH, signD),
    [redHeroMat, redHeroMat, redHeroMat, redHeroMat, signFrontMat, redHeroMat]
  );
  signBox.position.set(0, shelf4Y + signH / 2 + 0.002, signZ);
  signBox.castShadow = true;
  signBox.receiveShadow = true;
  group.add(signBox);

  // Red LEGO top baseplate lip & 3D studs + 9 colorful LEGO Marvel Minifigures standing on top!
  const legoTopY = shelf4Y + signH + 0.006;
  group.add(makeBox(signW + 0.02, 0.008, signD + 0.012, redHeroMat, 0, legoTopY, signZ));
  const minifigColors = [
    [0x1f4e8c, 0xc81d25], // Captain America
    [0x18181b, 0xc81d25], // Black Widow
    [0x1f4e8c, 0xe5b83b], // Thor
    [0xc81d25, 0x1f4e8c], // Spider-Man
    [0xc81d25, 0xe5b83b], // Iron Man
    [0x3a8a3e, 0x7c3aed], // Hulk
    [0x166534, 0xe5b83b], // Loki
    [0x8e1620, 0x18181b], // Daredevil
    [0x8c6239, 0x3a8a3e], // Groot
  ];
  for (let i = 0; i < minifigColors.length; i++) {
    const mx = -signW * 0.44 + (i / (minifigColors.length - 1)) * (signW * 0.88);
    const [bodyCol, accentCol] = minifigColors[i];
    group.add(makeCyl(0.006, 0.006, 0.006, redHeroMat, mx, legoTopY + 0.006, signZ, 8));
    group.add(makeBox(0.02, 0.028, 0.014, stdMat(bodyCol, 0.35), mx, legoTopY + 0.022, signZ));
    group.add(makeBox(0.022, 0.014, 0.015, stdMat(accentCol, 0.35), mx, legoTopY + 0.036, signZ));
    group.add(makeCyl(0.008, 0.008, 0.014, skinMat, mx, legoTopY + 0.05, signZ, 8));
  }

  // 4) Right (x = +0.23): Scarlet Witch Floating Crimson Chaos-Magic Statue!
  const swX = 0.23;
  group.add(makeCyl(0.048, 0.058, 0.085, crimsonMat, swX, shelf4Y + 0.042, s4Z + 0.03, 10)); // Swirling ruby chaos base!
  group.add(makeBox(0.044, 0.11, 0.032, redHeroMat, swX, shelf4Y + 0.165, s4Z + 0.04));
  // Billowing crimson cloak rising dramatically up past front edge of top shelf!
  const swCape = makeBox(0.115, 0.14, 0.02, crimsonMat, swX, shelf4Y + 0.18, s4Z + 0.018);
  swCape.rotation.x = -0.12;
  group.add(swCape);
  group.add(makeSphere(0.022, skinMat, swX, shelf4Y + 0.242, s4Z + 0.04));
  group.add(makeBox(0.036, 0.022, 0.026, redHeroMat, swX, shelf4Y + 0.258, s4Z + 0.042)); // Scarlet tiara!

  // 5) Far Right (x = +0.35): Nova / Cosmic Blue & Gold Statue atop Tall Sculpted Rocky Outcrop!
  const novaX = 0.355;
  group.add(makeCyl(0.042, 0.06, 0.13, rockGreyMat, novaX, shelf4Y + 0.065, s4Z + 0.02, 8));
  group.add(makeBox(0.046, 0.105, 0.032, blueHeroMat, novaX, shelf4Y + 0.185, s4Z + 0.025));
  group.add(makeBox(0.052, 0.032, 0.036, goldMat, novaX, shelf4Y + 0.21, s4Z + 0.027)); // Gold chest harness!
  group.add(makeSphere(0.024, goldMat, novaX, shelf4Y + 0.26, s4Z + 0.025)); // Iconic gold helmet!

  // =========================================================================
  // SHELF 5 (TOP shelf, y_surface = 1.692m, z: -0.1385..+0.0665):
  // Thor Statue | Crouched Spider-Man | Large Spider-Man Bust | Giant Skull-Base Thor | Daredevil Bust + Baby Groot
  // =========================================================================
  const shelf5Y = 1.692;
  const s5Z = -0.024;

  // Background collectibles leaning cleanly against back wrought-iron top crest (well clear of wall!):
  // Framed "Kandy - My Hero" black frame on left + colorful "Marvel 80 Years" box in center!
  group.add(makeBox(0.22, 0.23, 0.016, blackMat, -0.24, shelf5Y + 0.115, -0.125));
  group.add(makeBox(0.18, 0.19, 0.018, creamMat, -0.24, shelf5Y + 0.115, -0.121));
  group.add(makeBox(0.18, 0.23, 0.022, stdMat(0x282b33, 0.5), -0.03, shelf5Y + 0.115, -0.123));
  group.add(makeBox(0.15, 0.06, 0.024, redHeroMat, -0.03, shelf5Y + 0.195, -0.121));

  // 1) Far Left (x = -0.35): Classic Thor Statue w/ Red Cape, Winged Helmet & Raised Mjolnir!
  const thorL = -0.35;
  group.add(makeCyl(0.042, 0.05, 0.042, rockGreyMat, thorL, shelf5Y + 0.021, s5Z + 0.015, 8));
  group.add(makeBox(0.052, 0.125, 0.036, blueHeroMat, thorL, shelf5Y + 0.105, s5Z + 0.015));
  group.add(makeBox(0.088, 0.145, 0.018, crimsonMat, thorL - 0.012, shelf5Y + 0.11, s5Z - 0.008)); // Sweeping red cape!
  group.add(makeSphere(0.024, skinMat, thorL, shelf5Y + 0.188, s5Z + 0.018));
  group.add(makeSphere(0.026, silverMat, thorL, shelf5Y + 0.204, s5Z + 0.014, 1.1, 0.75, 1.0)); // Winged helmet!
  // Raised Mjolnir hammer in right hand
  group.add(makeCyl(0.005, 0.005, 0.06, woodBrownMat, thorL - 0.045, shelf5Y + 0.19, s5Z + 0.025, 6));
  group.add(makeBox(0.032, 0.02, 0.02, silverMat, thorL - 0.048, shelf5Y + 0.225, s5Z + 0.025));

  // 2) Left (x = -0.22): Spider-Man Crouched Atop Sculpted Rock Pillar!
  const spideyL = -0.22;
  group.add(makeCyl(0.044, 0.052, 0.11, rockGreyMat, spideyL, shelf5Y + 0.055, s5Z + 0.02, 8));
  group.add(makeBox(0.054, 0.082, 0.044, blueHeroMat, spideyL, shelf5Y + 0.15, s5Z + 0.025));
  group.add(makeBox(0.056, 0.046, 0.046, redHeroMat, spideyL, shelf5Y + 0.176, s5Z + 0.028));
  group.add(makeSphere(0.026, redHeroMat, spideyL, shelf5Y + 0.224, s5Z + 0.032));

  // 3) Center (x = -0.04): Iconic Oversized Red & Blue Spider-Man Bust!
  const bustX = -0.04;
  const spideyTex = getSpideyBustTexture();
  const spideyFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: spideyTex ?? undefined,
    roughness: 0.34,
    metalness: 0.08,
  });
  // Broad muscular red-and-blue Spider-Man shoulders & chest with black spider emblem
  group.add(makeBox(0.145, 0.092, 0.075, redHeroMat, bustX, shelf5Y + 0.046, s5Z + 0.02));
  group.add(makeBox(0.034, 0.072, 0.078, blueHeroMat, bustX - 0.056, shelf5Y + 0.036, s5Z + 0.02));
  group.add(makeBox(0.034, 0.072, 0.078, blueHeroMat, bustX + 0.056, shelf5Y + 0.036, s5Z + 0.02));
  group.add(makeBox(0.026, 0.032, 0.008, blackMat, bustX, shelf5Y + 0.048, s5Z + 0.06)); // Spider chest emblem!
  group.add(makeCyl(0.024, 0.028, 0.03, redHeroMat, bustX, shelf5Y + 0.102, s5Z + 0.02));
  // Oversized glossy webbed Spider-Man head
  const spideyHead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 14), spideyFaceMat);
  spideyHead.scale.set(0.86, 1.12, 0.94);
  spideyHead.position.set(bustX, shelf5Y + 0.162, s5Z + 0.022);
  spideyHead.rotation.y = -Math.PI / 2; // Align UV center straight forward toward +Z!
  spideyHead.castShadow = true;
  group.add(spideyHead);

  // 4) Center-Right (x = +0.15): Giant Thor Diorama Statue on Wide Round Black Plinth & Skull Rock Base!
  const giantX = 0.15;
  group.add(makeCyl(0.095, 0.102, 0.044, darkPlinthMat, giantX, shelf5Y + 0.022, s5Z + 0.015, 16));
  group.add(makeSphere(0.078, rockGreyMat, giantX, shelf5Y + 0.088, s5Z + 0.012, 1.1, 0.85, 0.92)); // Sculpted skull rock!
  // Giant Thor standing triumphant atop skull base with billowing crimson cape!
  group.add(makeBox(0.078, 0.145, 0.048, blueHeroMat, giantX, shelf5Y + 0.21, s5Z + 0.018));
  group.add(makeBox(0.145, 0.165, 0.022, crimsonMat, giantX + 0.025, shelf5Y + 0.23, s5Z - 0.018)); // Sweeping cape!
  group.add(makeSphere(0.03, skinMat, giantX, shelf5Y + 0.305, s5Z + 0.022));
  group.add(makeSphere(0.032, silverMat, giantX, shelf5Y + 0.322, s5Z + 0.018, 1.12, 0.72, 1.0));

  // 5) Right (x = +0.32): Horned Crimson Daredevil Bust + Cute Baby Groot Peeking Behind!
  const ddX = 0.32;
  group.add(makeBox(0.135, 0.095, 0.072, crimsonMat, ddX, shelf5Y + 0.048, s5Z + 0.018));
  group.add(makeSphere(0.042, crimsonMat, ddX, shelf5Y + 0.135, s5Z + 0.02, 0.9, 1.08, 0.95));
  group.add(makeBox(0.036, 0.028, 0.018, skinMat, ddX, shelf5Y + 0.118, s5Z + 0.052)); // Daredevil jaw!
  for (const sh of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.026, 6), crimsonMat);
    horn.position.set(ddX + sh * 0.022, shelf5Y + 0.182, s5Z + 0.03);
    horn.rotation.z = -sh * 0.22;
    group.add(horn);
  }
  // Cute tiny Baby Groot standing atop a dark collector box peeking right behind Daredevil's top-right shoulder!
  const grootX = 0.378;
  const grootZ = s5Z - 0.056;
  group.add(makeBox(0.058, 0.154, 0.054, darkPlinthMat, grootX, shelf5Y + 0.077, grootZ));
  group.add(makeCyl(0.02, 0.016, 0.048, woodBrownMat, grootX, shelf5Y + 0.178, grootZ, 8));
  group.add(makeSphere(0.022, woodBrownMat, grootX, shelf5Y + 0.214, grootZ, 1.0, 1.15, 0.92));
  group.add(makeSphere(0.009, greenMat, grootX + 0.01, shelf5Y + 0.241, grootZ)); // Little sprout leaf!

  return group;
}
