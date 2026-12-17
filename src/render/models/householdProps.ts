import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

let cachedPlaidTex: THREE.CanvasTexture | null = null;
let cachedCigPackTex: THREE.CanvasTexture | null = null;

function stdMat(color: number, roughness = 0.62, metalness = 0.06): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function getMiloPlaidTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedPlaidTex) return cachedPlaidTex;

  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Cosy sky-blue, cream, and navy tartan plaid fleece for Milo!
  ctx.fillStyle = '#7dd3fc';
  ctx.fillRect(0, 0, S, S);

  // Broad navy & cream plaid bands
  ctx.fillStyle = 'rgba(30, 58, 138, 0.28)';
  for (let i = 0; i < S; i += 64) {
    ctx.fillRect(i, 0, 22, S);
    ctx.fillRect(0, i, S, 22);
  }
  ctx.fillStyle = 'rgba(248, 250, 252, 0.45)';
  for (let i = 32; i < S; i += 64) {
    ctx.fillRect(i, 0, 10, S);
    ctx.fillRect(0, i, S, 10);
  }
  // Thin teal accent pinstripes
  ctx.fillStyle = 'rgba(13, 148, 136, 0.45)';
  for (let i = 10; i < S; i += 64) {
    ctx.fillRect(i, 0, 3, S);
    ctx.fillRect(0, i, S, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedPlaidTex = markSharedTexture(tex);
  return tex;
}

function getCigarettePackTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedCigPackTex) return cachedCigPackTex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Classic UK olive/gold-foil flip-top cigarette box
  ctx.fillStyle = '#474c3e';
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(8, 36, 112, 5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(10, 116, 108, 62);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('20', 64, 92);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('KING SIZE', 64, 152);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCigPackTex = markSharedTexture(tex);
  return tex;
}

/**
 * Kitchen Cat Feeding Station (`pet_bowls`, `2 x 1` tiles = `1.0m x 0.5m`):
 * 3 individual ceramic cat food bowls (Rani gold-rim, Raja amber, Billie slate-blue)
 * PLUS 1 shared larger ceramic water bowl on a neat wipeable slate mat!
 * Strictly clears wall skirting (`min.z >= -0.1675m`, `max.z <= 0.24m`).
 */
export function buildCatBowlsStationMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Kitchen_CatFoodAndWaterBowls';

  const matBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.016, 0.34),
    stdMat(0x64748b, 0.88, 0.02)
  );
  matBase.position.set(0, 0.008, 0.025);
  matBase.receiveShadow = true;
  g.add(matBase);

  const kibbleMat = stdMat(0x7c3f1d, 0.9, 0.02);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.88,
  });

  // 3 separate cat food bowls (Rani gold, Raja warm amber, Billie slate)
  const foodSpecs: ReadonlyArray<{ x: number; rimColor: number }> = [
    { x: -0.31, rimColor: 0xf5b942 }, // Queen Rani's gold-trimmed bowl
    { x: -0.11, rimColor: 0xd97706 }, // Raja's amber bowl
    { x: 0.09, rimColor: 0x475569 }, // Billie's slate bowl
  ];
  for (const spec of foodSpecs) {
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.084, 0.056, 16),
      stdMat(spec.rimColor, 0.32, 0.15)
    );
    outer.position.set(spec.x, 0.044, 0.025);
    outer.castShadow = true;
    outer.receiveShadow = true;
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.016, 14),
      kibbleMat
    );
    inner.position.set(spec.x, 0.068, 0.025);
    g.add(outer, inner);
  }

  // Shared larger cat ceramic water bowl on right!
  const waterOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.11, 0.066, 18),
    stdMat(0x38bdf8, 0.25, 0.12)
  );
  waterOuter.position.set(0.3, 0.049, 0.025);
  waterOuter.castShadow = true;
  waterOuter.receiveShadow = true;
  const waterSurface = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.012, 16),
    waterMat
  );
  waterSurface.position.set(0.3, 0.078, 0.025);
  g.add(waterOuter, waterSurface);

  return g;
}

/**
 * Kitchen Milo Dog Feeding Station (`milo_corner`, `2 x 1` tiles = `1.0m x 0.5m`):
 * Separate from the cats' bowls — features Milo's signature Turquoise Bone-Emblem Food Bowl
 * AND matching Water Bowl on a pale-sky waterproof mat!
 * Strictly clears wall & corner skirting (`min.z >= -0.1675m`, `|x| <= 0.415m`).
 */
export function buildMiloBowlsStationMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Kitchen_MiloFoodAndWaterBowls';

  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.016, 0.34),
    stdMat(0xe0f2fe, 0.88, 0.02)
  );
  mat.position.set(0, 0.008, 0.025);
  mat.receiveShadow = true;
  g.add(mat);

  const innerTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.018, 0.28),
    stdMat(0xf8fafc, 0.92, 0.01)
  );
  innerTrim.position.set(0, 0.009, 0.025);
  innerTrim.receiveShadow = true;
  g.add(innerTrim);

  // Turquoise dog food bowl with bone emblem
  const foodBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.096, 0.112, 0.068, 18),
    stdMat(0x14b8a6, 0.28, 0.1)
  );
  foodBowl.position.set(-0.17, 0.05, 0.025);
  foodBowl.castShadow = true;
  foodBowl.receiveShadow = true;
  const kibble = new THREE.Mesh(
    new THREE.CylinderGeometry(0.078, 0.078, 0.016, 14),
    stdMat(0x78350f, 0.9, 0.02)
  );
  kibble.position.set(-0.17, 0.079, 0.025);
  const boneBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.02, 0.016),
    stdMat(0xf8fafc, 0.4, 0.04)
  );
  boneBadge.position.set(-0.17, 0.048, 0.132);
  g.add(foodBowl, kibble, boneBadge);

  // Matching turquoise dog water bowl
  const waterBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.096, 0.112, 0.068, 18),
    stdMat(0x0d9488, 0.28, 0.1)
  );
  waterBowl.position.set(0.17, 0.05, 0.025);
  waterBowl.castShadow = true;
  waterBowl.receiveShadow = true;
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.012, 16),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9,
    })
  );
  water.position.set(0.17, 0.08, 0.025);
  g.add(waterBowl, water);

  return g;
}

/**
 * Plush Bolstered Donut Cat Bed (`raja_cat_bed` / `billie_cat_bed`, `1 x 1` tile = `0.5m x 0.5m`)
 * for Raja & Billie's nighttime sleeps in Bedroom 1!
 * Strictly clears wall skirting (`min.z >= -0.1675m`, `|x| <= 0.21m`).
 */
export function buildCatBedMesh(style: 'raja' | 'billie'): THREE.Group {
  const g = new THREE.Group();
  g.name = style === 'raja' ? 'CatBed_Raja' : 'CatBed_Billie';

  const outerHex = style === 'raja' ? 0xc26d38 : 0x334155;
  const cushionHex = style === 'raja' ? 0xf6e3ba : 0xdbe4ee;
  const badgeHex = style === 'raja' ? 0xf59e0b : 0x64748b;

  const baseZ = 0.032; // Clears -0.1675m skirting cleanly!
  // Soft circular base pad
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.195, 0.055, 22),
    stdMat(outerHex, 0.92, 0.02)
  );
  base.position.set(0, 0.0275, baseZ);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Cozy Sherpa fleece inner sleeping cushion
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.15, 0.045, 20),
    stdMat(cushionHex, 0.96, 0.01)
  );
  cushion.position.set(0, 0.058, baseZ);
  cushion.receiveShadow = true;
  g.add(cushion);

  // Plush rolled outer bolster rim (leaving a subtle cosy front dip)
  const bolster = new THREE.Mesh(
    new THREE.TorusGeometry(0.162, 0.038, 12, 26),
    stdMat(outerHex, 0.94, 0.02)
  );
  bolster.rotation.x = Math.PI / 2;
  bolster.position.set(0, 0.078, baseZ);
  bolster.castShadow = true;
  bolster.receiveShadow = true;
  g.add(bolster);

  // Little front woven name tag
  const tag = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.026, 0.01),
    stdMat(badgeHex, 0.72, 0.05)
  );
  tag.position.set(0, 0.055, baseZ + 0.196);
  g.add(tag);

  return g;
}

/**
 * Milo's Standalone Movable & Pickupable Plaid Blanket (`milo_blanket`, `1 x 1` tile).
 * Includes a hidden `'MiloUnderBlanketMound'` sub-group that toggles visible whenever
 * Milo curls up & snoozes underneath it (daytime OR upstairs in Bedroom 1 at night)!
 */
/**
 * Procedurally sculpts a single continuous, creased, asymmetrical draped plaid fleece blanket
 * pulled up over a shivering Chihuahua — complete with non-harmonic radial drapery pleats,
 * diagonal cloth sag wrinkles, irregular scalloped floor hem folds, subtle vertex-AO fold shading,
 * and a slightly crooked organic front cowl opening (strictly within 1x1 tile & skirting bounds!).
 */
function createCreasedCowerBlanketGeometry(): THREE.BufferGeometry {
  const segU = 68; // Circumferential smoothness around the draped throw
  const segV = 24; // Profile rings from crown (v=0) down to gathered floor hem (v=1)
  const cols = segU + 1;
  const rows = segV + 1;

  const positions = new Float32Array(rows * cols * 3);
  const colors = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  // Asymmetric center slightly offset back-left where Milo's hunched shoulders tent the fleece
  const cx = -0.012;
  const cz = -0.016;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    // Start slightly past r=0 to avoid degenerate pole triangles while closing the crown cleanly
    const vEff = Math.max(0.012, v);

    for (let iu = 0; iu <= segU; iu++) {
      const uFrac = iu / segU;
      // theta = 0 faces +Z (front), +PI/2 = +X, PI = -Z, 3PI/2 = -X
      const theta = uFrac * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Asymmetric front cowl arch centered slightly off-axis (+0.06 rad) with generous room on +X so
      // BOTH Chihuahua bat-ears stay 100% inside the opening while left & right drapes pool flush onto y = 0!
      const signedFront = Math.atan2(sinT, cosT) - 0.06;
      const sideScale = signedFront >= 0 ? 1.04 : 0.92;
      const frontNorm = Math.abs(signedFront) / sideScale;
      const frontArch = 1 - smoothstep(0.26, 0.88, frontNorm);

      // 5 non-harmonic angular drapery folds (zero left/right mirror symmetry!)
      const pleat1 = Math.sin(theta * 5 + 0.65);
      const pleat2 = Math.sin(theta * 8 - 1.42);
      const pleat3 = Math.sin(theta * 3 + 2.15);
      const pleat4 = Math.sin(theta * 11 + 0.35);
      const pleat5 = Math.sin(theta * 2 - 0.88);

      // Combine into rich draped pleats (deepest along flanks & pooled skirt; softer over front brow)
      const sideQuiet = 1 - frontArch * 0.58;
      const pleatWave =
        (pleat1 * 0.015 +
          pleat2 * 0.009 +
          pleat3 * 0.016 +
          pleat4 * 0.0045 +
          pleat5 * 0.0115) *
        sideQuiet;

      // Irregular organic blanket corners: casually bunched back-right tail & pooled front-left corner on the floor!
      const backRightLobe =
        Math.exp(-Math.pow(Math.atan2(Math.sin(theta - 2.35), Math.cos(theta - 2.35)) / 0.58, 2)) * 0.032;
      const frontLeftLobe =
        Math.exp(-Math.pow(Math.atan2(Math.sin(theta + 1.12), Math.cos(theta + 1.12)) / 0.48, 2)) * 0.028;
      const frontRightLobe =
        Math.exp(-Math.pow(Math.atan2(Math.sin(theta - 1.05), Math.cos(theta - 1.05)) / 0.46, 2)) * 0.022;
      const backLeftTuck =
        -Math.exp(-Math.pow(Math.atan2(Math.sin(theta + 2.55), Math.cos(theta + 2.55)) / 0.65, 2)) * 0.016;

      // Base body footprint: flares cleanly outward near the floor into a soft pooled fleece hem!
      const ellipseR = 0.162 + 0.014 * Math.cos(theta * 2 + 0.45) - 0.01 * Math.max(0, -cosT);
      const poolFlare =
        smoothstep(0.66, 1.0, vEff) *
        (0.048 + backRightLobe + frontLeftLobe + frontRightLobe + backLeftTuck) *
        (1 - frontArch * 0.92);
      const drapeRadius =
        ellipseR * Math.sin(vEff * Math.PI * 0.52) +
        poolFlare +
        pleatWave * Math.pow(vEff, 1.2);

      // Subtle diagonal cloth compression creases across the flanks
      const crossWrinkle =
        Math.sin(vEff * 13.5 + theta * 2.0 + 0.7) * 0.0044 * Math.sin(vEff * Math.PI) * sideQuiet;
      const r = Math.max(0.002, drapeRadius + crossWrinkle);

      // Natural slumped dog-under-blanket height profile (higher hunched shoulders back-left, gently sloping forward!)
      const hunchBoost =
        Math.exp(-Math.pow((sinT + 0.25) / 0.9, 2)) *
        Math.exp(-Math.pow((cosT + 0.35) / 0.85, 2)) *
        0.018 *
        (1 - vEff * 0.75);
      const baseHeight = 0.184 + hunchBoost + Math.sin(theta + 1.1) * 0.006 * (1 - vEff);
      // Grounded S-curve drape: settles softly down to y=0.003 at v=1 everywhere outside the front cowl arch!
      const drapeProfile = Math.pow(Math.max(0, Math.cos(vEff * Math.PI * 0.5)), 0.82);

      // Soft floor-hugging ruffled hem waves (max +10mm ripple along pooled hem, resting flush at y=0.002..0.012!)
      const hemRipple =
        Math.max(0, pleat1 * 0.45 + pleat2 * 0.35 + 0.28) *
        0.01 *
        Math.sin(vEff * Math.PI) *
        (1 - frontArch);

      // Front cowl lift: raises ONLY the central front arch over Milo's brow/ears (~0.124m), slightly crooked!
      const crookedBias = 0.011 * Math.sin(signedFront * 2.1 + 0.35);
      const cowlRimY = 0.124 + crookedBias + pleat2 * 0.0045;
      const cowlLift = frontArch * Math.pow(vEff, 1.28) * cowlRimY;
      // Soft rolled hood edge curl at the very brow rim
      const lipCurlR = frontArch * smoothstep(0.76, 1.0, vEff) * 0.016;
      const lipCurlY = frontArch * smoothstep(0.84, 1.0, vEff) * 0.007;

      let x = cx + (r + lipCurlR) * sinT;
      let z = cz + (r + lipCurlR) * cosT;
      let y = Math.max(
        0.002,
        baseHeight * drapeProfile + hemRipple + cowlLift + lipCurlY + crossWrinkle * 0.55 * (1 - smoothstep(0.85, 1.0, vEff))
      );

      // Pull front hood edge slightly forward over Milo's brow so his face sits snug inside the cave!
      if (frontArch > 0.01) {
        z += frontArch * Math.pow(vEff, 1.2) * 0.015;
      }

      // Strictly clamp every vertex inside 1x1 tile & wall skirting envelope (cowerGroup z=+0.025)!
      x = Math.max(-0.215, Math.min(0.215, x));
      z = Math.max(-0.175, Math.min(0.195, z));
      y = Math.max(0.002, Math.min(0.215, y));

      const idx3 = (iv * cols + iu) * 3;
      positions[idx3] = x;
      positions[idx3 + 1] = y;
      positions[idx3 + 2] = z;

      // Soft vertex-color Ambient Occlusion tucked inside deep drapery fold valleys!
      const foldValley = Math.max(0, Math.min(1, 0.5 - pleatWave * 22.0));
      const wrinkleShade = Math.max(0, -crossWrinkle * 26.0);
      const ao = Math.max(0.74, 1.0 - foldValley * 0.2 * Math.pow(vEff, 0.9) - wrinkleShade * 0.08);
      colors[idx3] = ao * 0.98;
      colors[idx3 + 1] = ao * 0.99;
      colors[idx3 + 2] = Math.min(1.0, ao * 1.02);

      // Continuous fabric-drape UVs so the sky-blue plaid weave follows every crease without pole pinching!
      const idx2 = (iv * cols + iu) * 2;
      const uvScale = 2.05;
      uvs[idx2] = 0.5 + (x * Math.cos(0.18) - z * Math.sin(0.18)) * uvScale;
      uvs[idx2 + 1] = 0.5 + (x * Math.sin(0.18) + z * Math.cos(0.18)) * uvScale;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      // Verified outward-pointing winding (T_v x T_theta points outward!)
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a continuous, organically scalloped, softly creased bottom fleece fold lying flat on
 * the oak floor directly underneath huddled Milo & connecting seamlessly beneath the draped side
 * skirts — zero detached tubes, zero boxy slab, and a plush ruffled front edge for Milo's paws!
 */
function createOrganicBlanketFloorFoldGeometry(): THREE.BufferGeometry {
  const segU = 56;
  const segR = 10;
  const cols = segU + 1;
  const rows = segR + 1;

  const positions = new Float32Array(rows * cols * 3);
  const colors = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let ir = 0; ir <= segR; ir++) {
    const rFrac = Math.max(0.015, ir / segR); // 0..1 center -> irregular organic perimeter
    for (let iu = 0; iu <= segU; iu++) {
      const theta = (iu / segU) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Irregular scalloped perimeter that tucks cleanly under the side drapes & juts slightly forward under paws!
      const scallop =
        Math.sin(theta * 3 + 1.2) * 0.014 +
        Math.sin(theta * 5 - 0.8) * 0.009 +
        Math.sin(theta * 7 + 2.4) * 0.005;
      const frontExtend = Math.max(0, cosT) * 0.028;
      const maxR = 0.168 + frontExtend + scallop;
      const r = maxR * rFrac;

      const x = Math.max(-0.208, Math.min(0.208, -0.006 + r * sinT));
      const z = Math.max(-0.165, Math.min(0.195, 0.008 + r * cosT));

      // Gentle soft fleece thickness (~11mm inner cushion tapering smoothly to 2mm floor-hugging hem + subtle wrinkles!)
      const edgeTaper = Math.cos(rFrac * Math.PI * 0.5);
      const softCrease =
        Math.sin(x * 34.0 + z * 22.0) * 0.0028 * Math.sin(rFrac * Math.PI) +
        Math.cos(theta * 6 - 0.5) * 0.0022 * rFrac * (1 - rFrac * 0.65);
      // Slight soft rolled plush lip right along the front edge under Milo's tiny paws!
      const frontLipBump =
        Math.max(0, cosT) * Math.exp(-Math.pow((rFrac - 0.78) / 0.18, 2)) * 0.0065;
      const y = Math.max(0.002, 0.0025 + edgeTaper * 0.0095 + frontLipBump + softCrease);

      const idx3 = (ir * cols + iu) * 3;
      positions[idx3] = x;
      positions[idx3 + 1] = y;
      positions[idx3 + 2] = z;

      // Subtle cozy interior shadow under Milo's body brightening naturally toward the sunlit front rim!
      const interiorShade = 0.72 + 0.28 * Math.pow(rFrac, 0.75) * (0.75 + 0.25 * Math.max(0, cosT));
      colors[idx3] = interiorShade * 0.97;
      colors[idx3 + 1] = interiorShade * 0.99;
      colors[idx3 + 2] = Math.min(1, interiorShade * 1.02);

      const idx2 = (ir * cols + iu) * 2;
      uvs[idx2] = 0.5 + (x * Math.cos(-0.14) - z * Math.sin(-0.14)) * 2.08;
      uvs[idx2 + 1] = 0.5 + (x * Math.sin(-0.14) + z * Math.cos(-0.14)) * 2.08;
    }
  }

  for (let ir = 0; ir < segR; ir++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = ir * cols + iu;
      const b = a + 1;
      const c = (ir + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export type MiloBlanketVisualMode = 'flat' | 'nap_mound' | 'cower';

/**
 * Cleanly switches Milo's blanket between its folded flat floor pad (`'flat'`),
 * its cozy sleeping mound (`'nap_mound'`), and its crumpled organic cowering tent (`'cower'`,
 * which hides the rigid flat slab so the draped wavy plaid hem rests straight on the oak floor!).
 */
export function setMiloBlanketMode(
  blanketRoot: THREE.Object3D | null | undefined,
  mode: MiloBlanketVisualMode
): void {
  if (!blanketRoot) return;
  const flatBase = blanketRoot.getObjectByName('MiloBlanketFlatBase');
  const sleepMound = blanketRoot.getObjectByName('MiloUnderBlanketMound');
  const cowerGroup = blanketRoot.getObjectByName('MiloCowerBlanketGroup');
  if (flatBase) flatBase.visible = mode !== 'cower';
  if (sleepMound) sleepMound.visible = mode === 'nap_mound';
  if (cowerGroup) cowerGroup.visible = mode === 'cower';
}

/**
 * Milo's Standalone Movable & Pickupable Plaid Blanket (`milo_blanket`, `1 x 1` tile).
 * Includes a hidden `'MiloUnderBlanketMound'` sub-group for cozy snoozing AND a hidden
 * `'MiloCowerBlanketGroup'` organic creased cloth tent with Chihuahua Milo peeking out!
 */
export function buildMiloBlanketMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'MiloBlanket_Standalone';

  const plaidTex = getMiloPlaidTexture();
  const plaidMat = new THREE.MeshStandardMaterial({
    color: plaidTex ? 0xffffff : 0x7dd3fc,
    ...texMapProps(plaidTex),
    roughness: 0.94,
    metalness: 0.01,
  });

  // Flat cosy folded fleece pad (hidden automatically during 'cower' mode so the blanket drapes organically onto the floor!)
  const flatBase = new THREE.Group();
  flatBase.name = 'MiloBlanketFlatBase';
  const flatLayer = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.026, 0.36), plaidMat);
  flatLayer.position.set(0, 0.013, 0.032);
  flatLayer.castShadow = true;
  flatLayer.receiveShadow = true;
  flatBase.add(flatLayer);

  const foldFlap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.15), plaidMat);
  foldFlap.position.set(-0.08, 0.03, -0.045);
  foldFlap.rotation.y = 0.24;
  foldFlap.castShadow = true;
  flatBase.add(foldFlap);
  g.add(flatBase);

  // Cozy blanket tent/mound toggled visible when Milo burrows underneath to snooze!
  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    plaidMat
  );
  mound.name = 'MiloUnderBlanketMound';
  mound.scale.set(1.15, 0.92, 1.02);
  mound.position.set(0, 0.018, 0.032);
  mound.castShadow = true;
  mound.receiveShadow = true;
  mound.visible = false;
  g.add(mound);

  // V2.57 Cowering-Under-Blanket Assembly: one continuous creased & asymmetric draped sky-blue plaid
  // fleece throw pooled organically on the oak floor + unmistakably Chihuahua Milo (apple head,
  // merle charcoal patch, big splayed blush-pink Chihuahua bat-ears, worried tan eyebrow pips,
  // popping darting eyes, plush dog muzzle & tiny tan paws gripping the crumpled front rim)!
  const cowerGroup = new THREE.Group();
  cowerGroup.name = 'MiloCowerBlanketGroup';
  cowerGroup.position.set(0, 0, 0.025);
  cowerGroup.visible = false;

  const tentPivot = new THREE.Group();
  tentPivot.name = 'MiloCowerTentPivot';
  cowerGroup.add(tentPivot);

  const plaidCreasedMat = new THREE.MeshStandardMaterial({
    color: plaidTex ? 0xffffff : 0x7dd3fc,
    ...texMapProps(plaidTex),
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // Main continuous creased & rumpled plaid fleece blanket draped asymmetrically over huddled Milo!
  const blanketShell = new THREE.Mesh(createCreasedCowerBlanketGeometry(), plaidCreasedMat);
  blanketShell.name = 'MiloCowerCreasedShell';
  blanketShell.castShadow = true;
  blanketShell.receiveShadow = true;
  tentPivot.add(blanketShell);

  // Continuous softly creased bottom fleece fold resting flush on the oak floor under huddled Milo
  // (merges seamlessly beneath the draped side skirts — zero detached tubes & zero bare-floor gap!)
  const floorFold = new THREE.Mesh(createOrganicBlanketFloorFoldGeometry(), plaidCreasedMat);
  floorFold.name = 'MiloCowerFloorFold';
  floorFold.receiveShadow = true;
  tentPivot.add(floorFold);

  // ---- UNMISTAKABLY CHIHUAHUA MILO HUDDLED INSIDE ----
  const merleCoatMat = stdMat(0x8893a2, 0.88, 0.02);
  const charcoalMerleMat = stdMat(0x363d49, 0.9, 0.02);
  const tanMarkMat = stdMat(0xd5a474, 0.86, 0.02);
  const muzzleCreamMat = stdMat(0xe2c39e, 0.85, 0.02);
  const innerEarPinkMat = stdMat(0xe8a4a8, 0.82, 0.02);
  const wetNoseMat = stdMat(0x111318, 0.14, 0.18);
  const mouthLineMat = stdMat(0x232026, 0.78, 0.04);

  // Milo's actual cozy hunched blue-merle shoulders & warm tan chest resting right on the bottom fleece fold
  // (replaces the old floating black sphere so looking inside the cave shows real cozy dog shoulders!)
  const huddledBody = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), charcoalMerleMat);
  huddledBody.scale.set(1.12, 0.72, 1.18);
  huddledBody.position.set(-0.004, 0.052, 0.042);
  const chestBib = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), tanMarkMat);
  chestBib.scale.set(1.06, 0.76, 0.92);
  chestBib.position.set(0, 0.042, 0.088);
  tentPivot.add(huddledBody, chestBib);

  const peekFace = new THREE.Group();
  peekFace.name = 'MiloCowerPeekFace';
  peekFace.position.set(0, 0.066, 0.106);
  tentPivot.add(peekFace);
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: 0.34,
    roughness: 0.14,
    metalness: 0.02,
  });
  const irisMat = stdMat(0x140f0c, 0.12, 0.22);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Classic rounded Chihuahua apple-dome head (tucked cleanly beneath the crooked draped fleece brow!)
  const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 12), merleCoatMat);
  headDome.scale.set(1.06, 0.96, 1.02);
  headDome.position.set(0, 0.002, 0);
  headDome.castShadow = true;
  peekFace.add(headDome);

  // Signature asymmetric dark charcoal blue-merle patch across Milo's left brow/temple + smaller right speckle
  const merlePatchL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), charcoalMerleMat);
  merlePatchL.scale.set(1.05, 0.88, 0.72);
  merlePatchL.position.set(-0.022, 0.014, 0.018);
  const merlePatchR = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), charcoalMerleMat);
  merlePatchR.scale.set(1.1, 0.85, 0.65);
  merlePatchR.position.set(0.028, 0.002, 0.016);
  peekFace.add(merlePatchL, merlePatchR);

  // Soft warm tan Chihuahua cheek markings + worried slanted eyebrow pips!
  for (const sx of [-1, 1] as const) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), tanMarkMat);
    cheek.scale.set(1.02, 0.85, 0.82);
    cheek.position.set(sx * 0.027, -0.011, 0.024);
    peekFace.add(cheek);

    const browPip = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 10, 8), tanMarkMat);
    browPip.scale.set(1.35, 0.62, 0.68);
    browPip.position.set(sx * 0.018, 0.024, 0.036);
    // Worried inner-high Chihuahua brow slant!
    browPip.rotation.set(0, 0, -sx * 0.34);
    peekFace.add(browPip);
  }

  // Real short rounded Chihuahua dog muzzle (broad plush puppy jowls + chin + broad black dog nose — ZERO hedgehog point!)
  const muzzleBridge = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), muzzleCreamMat);
  muzzleBridge.scale.set(1.18, 0.78, 0.94);
  muzzleBridge.position.set(0, -0.015, 0.033);
  peekFace.add(muzzleBridge);

  for (const sx of [-1, 1] as const) {
    const jowl = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 10, 8), muzzleCreamMat);
    jowl.scale.set(1.12, 0.88, 0.95);
    jowl.position.set(sx * 0.012, -0.021, 0.042);
    peekFace.add(jowl);
  }

  const dogChin = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 8), tanMarkMat);
  dogChin.scale.set(1.15, 0.72, 0.88);
  dogChin.position.set(0, -0.031, 0.037);
  const mouthShadow = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), mouthLineMat);
  mouthShadow.scale.set(1.4, 0.42, 0.6);
  mouthShadow.position.set(0, -0.026, 0.045);
  peekFace.add(dogChin, mouthShadow);

  const dogNose = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 12, 8), wetNoseMat);
  dogNose.scale.set(1.28, 0.82, 0.84);
  dogNose.position.set(0, -0.011, 0.053);
  peekFace.add(dogNose);

  // ICONIC BIG SPLAYED CHIHUAHUA BAT-EARS (blush-pink inner ear leather!) angled slightly forward into
  // the open front arch so neither ear tip ever clips or pokes through the draped plaid side walls!
  for (const [earName, sx, asym] of [
    ['MiloCowerEarL', -1, 0.04],
    ['MiloCowerEarR', 1, -0.04],
  ] as const) {
    const earPivot = new THREE.Group();
    earPivot.name = earName;
    earPivot.position.set(sx * 0.029, 0.016, 0.015);
    earPivot.rotation.set(-0.08, -sx * 0.3, -sx * (0.82 + asym));

    const outerEar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0054, 0.023, 0.056, 10),
      sx < 0 ? charcoalMerleMat : merleCoatMat
    );
    outerEar.scale.set(1.06, 1.0, 0.26);
    outerEar.position.set(0, 0.028, 0);
    outerEar.castShadow = true;

    const earTipRound = new THREE.Mesh(
      new THREE.SphereGeometry(0.0062, 8, 6),
      sx < 0 ? charcoalMerleMat : merleCoatMat
    );
    earTipRound.scale.set(1.0, 1.0, 0.32);
    earTipRound.position.set(0, 0.055, 0);

    const innerEar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0036, 0.0165, 0.044, 10),
      innerEarPinkMat
    );
    innerEar.scale.set(1.0, 1.0, 0.16);
    innerEar.position.set(0, 0.025, 0.0044);

    earPivot.add(outerEar, earTipRound, innerEar);
    peekFace.add(earPivot);
  }

  // Twin oversized popping Chihuahua eyes with glossy dark irises, darting gaze & bright catchlights!
  for (const [name, sx] of [
    ['MiloCowerEyeL', -1],
    ['MiloCowerEyeR', 1],
  ] as const) {
    const eyePivot = new THREE.Group();
    eyePivot.name = name;
    eyePivot.position.set(sx * 0.023, 0.005, 0.034);

    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.0178, 14, 10), scleraMat);
    eyeball.scale.set(1.04, 1.12, 0.92);
    eyePivot.add(eyeball);

    const pupilGroup = new THREE.Group();
    pupilGroup.name = `${name}_Pupil`;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0098, 10, 8), irisMat);
    pupil.scale.set(1, 1.04, 0.65);
    pupil.position.set(0, 0, 0.0135);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 6, 6), glintMat);
    glint.position.set(0.0038, 0.0048, 0.0185);
    pupilGroup.add(pupil, glint);
    eyePivot.add(pupilGroup);

    peekFace.add(eyePivot);
  }

  // TWO TINY TAN CHIHUAHUA FRONT PAWS resting cleanly ON TOP of the soft plaid bottom fold (zero clipping!)
  for (const [pawName, px, pz, pyaw] of [
    ['MiloCowerPawL', -0.044, 0.144, 0.18],
    ['MiloCowerPawR', 0.048, 0.138, -0.22],
  ] as const) {
    const pawGroup = new THREE.Group();
    pawGroup.name = pawName;
    pawGroup.position.set(px, 0.024, pz);
    pawGroup.rotation.set(0.14, pyaw, 0);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.054, 8), tanMarkMat);
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, 0.003, -0.026);
    const shoulderBlend = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 8, 6), tanMarkMat);
    shoulderBlend.position.set(0, 0.004, -0.052);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 10, 8), muzzleCreamMat);
    pad.scale.set(1.12, 0.72, 1.18);
    pad.castShadow = true;
    pawGroup.add(wrist, shoulderBlend, pad);

    // 3 tiny sculpted Chihuahua toes resting squarely on the soft front fleece fold
    for (const tx of [-0.008, 0, 0.008]) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 6), muzzleCreamMat);
      toe.scale.set(0.95, 0.78, 1.25);
      toe.position.set(tx, -0.001, 0.012 - Math.abs(tx) * 0.25);
      pawGroup.add(toe);
    }

    tentPivot.add(pawGroup);
  }

  g.add(cowerGroup);

  return g;
}

/**
 * Animates Milo's cowering-under-blanket tent (`MiloCowerBlanketGroup`) with authentic
 * Chihuahua high-frequency trembling, rapid shallow breathing, nervous splayed ear twitches,
 * hesitant peeking over his clutching front paws, and wide popping eyes darting left & right!
 * When `comforted` is true (Raja protecting or Kandy patting), trembling calms & ears perk gently!
 */
export function animateMiloCowerBlanket(
  blanketRoot: THREE.Object3D | null | undefined,
  elapsed: number,
  comforted = false
): void {
  if (!blanketRoot) return;
  const cowerGroup = blanketRoot.getObjectByName('MiloCowerBlanketGroup');
  if (!cowerGroup || !cowerGroup.visible) return;

  const tentPivot = cowerGroup.getObjectByName('MiloCowerTentPivot');
  const peekFace = cowerGroup.getObjectByName('MiloCowerPeekFace');
  const earL = cowerGroup.getObjectByName('MiloCowerEarL');
  const earR = cowerGroup.getObjectByName('MiloCowerEarR');
  const pawL = cowerGroup.getObjectByName('MiloCowerPawL');
  const pawR = cowerGroup.getObjectByName('MiloCowerPawR');
  const eyeL = cowerGroup.getObjectByName('MiloCowerEyeL');
  const eyeR = cowerGroup.getObjectByName('MiloCowerEyeR');
  const pupilL = cowerGroup.getObjectByName('MiloCowerEyeL_Pupil');
  const pupilR = cowerGroup.getObjectByName('MiloCowerEyeR_Pupil');

  const calm = comforted ? 0.32 : 1.0;

  // 1. High-frequency low-amplitude Chihuahua shiver + rapid shallow breathing flutter!
  const shiverX = (Math.sin(elapsed * 37.0) * 0.0068 + Math.sin(elapsed * 53.0) * 0.0026) * calm;
  const shiverZ = Math.cos(elapsed * 43.0) * 0.0034 * calm;
  const shiverRoll = Math.sin(elapsed * 31.0) * 0.038 * calm;
  const breath = Math.sin(elapsed * (comforted ? 4.0 : 11.5));

  if (tentPivot) {
    tentPivot.position.set(shiverX, 0, shiverZ);
    tentPivot.rotation.set(Math.sin(elapsed * 23.0) * 0.015 * calm, 0, shiverRoll);
    tentPivot.scale.set(
      1.0 + breath * 0.025 * (comforted ? 0.6 : 1.0),
      1.0 + Math.abs(breath) * 0.04 * (comforted ? 0.52 : 1.0),
      1.0 + breath * 0.022 * (comforted ? 0.6 : 1.0)
    );
  }

  // 2. Hesitant stop-and-go peeking from beneath the crooked draped fleece cowl!
  const peekCycle = elapsed % 3.6;
  let peekAmt = 1.0;
  if (peekCycle < 0.45) {
    peekAmt = 0.35 + (peekCycle / 0.45) * 0.65;
  } else if (peekCycle < 2.65) {
    peekAmt = 1.0;
  } else if (peekCycle < 3.05) {
    peekAmt = 1.0 - ((peekCycle - 2.65) / 0.4) * 0.65;
  } else {
    peekAmt = 0.35;
  }
  if (comforted) {
    peekAmt = 0.9 + Math.sin(elapsed * 2.2) * 0.08;
  }

  if (peekFace) {
    peekFace.position.set(
      -0.006,
      0.056 + peekAmt * 0.014,
      0.092 + peekAmt * 0.026
    );
    peekFace.rotation.set(
      -0.06 * peekAmt,
      Math.sin(elapsed * (comforted ? 1.8 : 4.2)) * (comforted ? 0.13 : 0.19),
      shiverRoll * 0.32
    );
  }

  // Nervous splayed Chihuahua ear twitches (angled gently forward inside front arch; perk up when comforted!)
  const earPerk = comforted ? 0.2 : 0.0;
  const twitchL = Math.sin(elapsed * 19.0) * 0.055 * calm;
  const twitchR = Math.cos(elapsed * 22.5) * 0.055 * calm;
  if (earL) {
    earL.rotation.set(-0.08, 0.3, 0.86 - earPerk + twitchL);
  }
  if (earR) {
    earR.rotation.set(-0.08, -0.3, -0.78 + earPerk + twitchR);
  }

  // Tiny paws clutch gently on the soft front fleece fold as he ducks & shivers
  if (pawL) {
    pawL.rotation.x = 0.12 + (1 - peekAmt) * 0.14 + Math.sin(elapsed * 28) * 0.035 * calm;
  }
  if (pawR) {
    pawR.rotation.x = 0.12 + (1 - peekAmt) * 0.14 + Math.cos(elapsed * 28) * 0.035 * calm;
  }

  // 3. Oversized popping eyes: dart rapidly left <-> right ("Has she gone?!") + nervous quick blink!
  const blinkCycle = elapsed % (comforted ? 2.6 : 1.75);
  const blinkScaleY =
    blinkCycle < 0.09 ? 0.14 + Math.abs((blinkCycle - 0.045) / 0.045) * 0.86 : 1.0;
  const popScale = comforted ? 1.02 : 1.13 + Math.abs(Math.sin(elapsed * 8.5)) * 0.07;
  const rawScan = Math.sin(elapsed * (comforted ? 1.6 : 3.4));
  const dartX = Math.tanh(rawScan * 2.6) * (comforted ? 0.004 : 0.0072);
  const dartY = Math.sin(elapsed * 2.1) * 0.002 + (comforted ? 0.0018 : 0);

  for (const eye of [eyeL, eyeR]) {
    if (eye) {
      eye.scale.set(popScale, popScale * blinkScaleY, popScale);
    }
  }
  for (const pupil of [pupilL, pupilR]) {
    if (pupil) {
      pupil.position.set(dartX, dartY, 0);
    }
  }
}

/**
 * Milo's Standalone Movable & Pickupable Lime-Yellow Ball (`milo_ball`, `1 x 1` tile).
 */
export function buildMiloBallMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'MiloBall_Standalone';

  const r = 0.062;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(r, 16, 14),
    stdMat(0xbef264, 0.56, 0.02)
  );
  ball.position.set(0, r, 0);
  ball.castShadow = true;
  ball.receiveShadow = true;
  g.add(ball);

  // Crisp white tennis-ball seam ring (tilted cleanly around equator so AABB stays >= 0)
  const seam = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.96, 0.005, 6, 20),
    stdMat(0xf8fafc, 0.6, 0.02)
  );
  seam.position.set(0, r, 0);
  seam.rotation.x = Math.PI / 2;
  seam.rotation.y = 0.28;
  g.add(seam);

  return g;
}

/**
 * Milo's Standalone Movable & Pickupable Brown Teddy Bear (`milo_teddy`, `1 x 1` tile).
 */
export function buildMiloTeddyMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'MiloTeddy_Standalone';

  // Twice as large (2.0x) plush bear, cleanly centered to clear wall skirting & tile bounds!
  const inner = new THREE.Group();
  inner.scale.setScalar(2.0);
  inner.position.set(0, 0, 0.025);
  g.add(inner);

  const furMat = stdMat(0x8b5a2b, 0.94, 0.01);
  const snoutMat = stdMat(0xc49562, 0.9, 0.01);
  const buttonMat = stdMat(0x18181b, 0.3, 0.1);
  const ribbonMat = stdMat(0xdc2626, 0.6, 0.04);

  // Seated plush torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), furMat);
  torso.scale.set(0.95, 1.05, 0.9);
  torso.position.set(0, 0.076, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  inner.add(torso);

  // Round head + ears + snout + button eyes/nose
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), furMat);
  head.position.set(0, 0.168, 0.01);
  head.castShadow = true;
  inner.add(head);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), furMat);
    ear.position.set(sx * 0.044, 0.214, 0.005);
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), furMat);
    arm.scale.set(0.8, 1.25, 0.8);
    arm.position.set(sx * 0.064, 0.1, 0.025);
    const leg = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), furMat);
    leg.scale.set(0.85, 0.72, 1.3);
    leg.position.set(sx * 0.045, 0.026, 0.058);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), buttonMat);
    eye.position.set(sx * 0.02, 0.178, 0.06);
    inner.add(ear, arm, leg, eye);
  }

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), snoutMat);
  snout.scale.set(1.05, 0.82, 0.9);
  snout.position.set(0, 0.156, 0.058);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), buttonMat);
  nose.position.set(0, 0.164, 0.075);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.018), ribbonMat);
  bow.position.set(0, 0.124, 0.052);
  inner.add(snout, nose, bow);

  return g;
}

/**
 * Milo's Standalone Movable & Pickupable Rainbow Braided Tug Rope Toy (`milo_tug_rope`, `1 x 1` tile).
 * Vibrant 6-colour twisted cotton rope with chunky braided end knots & colorful splayed tassels!
 * Strictly clears wall skirting (`min.z >= -0.1675m`, `|x| <= 0.21m`, `min.y >= 0`).
 */
export function buildMiloTugRopeMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'MiloTugRope_Standalone';

  const rainbowHex = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7];
  const rainbowMats = rainbowHex.map((c) => stdMat(c, 0.88, 0.02));
  const baseZ = 0.022;
  const ropeY = 0.028;

  // Braided rainbow central shaft: 12 overlapping twisted cylindrical segments with slight spiral weave!
  const segCount = 12;
  const span = 0.25;
  for (let i = 0; i < segCount; i++) {
    const t = i / (segCount - 1);
    const x = -span / 2 + t * span;
    const mat = rainbowMats[i % rainbowMats.length];
    const twistY = Math.sin(t * Math.PI * 4) * 0.004;
    const twistZ = Math.cos(t * Math.PI * 4) * 0.008;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.032, 10), mat);
    seg.rotation.z = Math.PI / 2;
    seg.rotation.y = Math.sin(t * Math.PI * 4) * 0.22;
    seg.position.set(x, ropeY + twistY, baseZ + twistZ);
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
  }

  // Two chunky braided rainbow end knots + splayed colorful tassel strands!
  for (const side of [-1, 1] as const) {
    const knotX = side * (span / 2 + 0.018);
    const knotMatA = side < 0 ? rainbowMats[0] : rainbowMats[4];
    const knotMatB = side < 0 ? rainbowMats[1] : rainbowMats[5];

    const knotCore = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), knotMatA);
    knotCore.scale.set(0.95, 0.92, 1.05);
    knotCore.position.set(knotX, ropeY + 0.002, baseZ);
    knotCore.castShadow = true;
    g.add(knotCore);

    const knotWrap = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0085, 8, 16), knotMatB);
    knotWrap.position.set(knotX, ropeY + 0.002, baseZ);
    knotWrap.rotation.y = Math.PI / 2;
    knotWrap.castShadow = true;
    g.add(knotWrap);

    // 4 playful colorful cotton tassels fanning outward from each knot
    for (let f = 0; f < 4; f++) {
      const spread = (f - 1.5) * 0.26;
      const tasselMat = rainbowMats[(side < 0 ? f : f + 2) % rainbowMats.length];
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.052, 6), tasselMat);
      tassel.rotation.z = Math.PI / 2 + side * (0.14 + (f % 2) * 0.14);
      tassel.rotation.y = spread;
      tassel.position.set(
        knotX + side * 0.036,
        ropeY - 0.005 + (f % 2) * 0.008,
        baseZ + Math.sin(spread) * 0.026
      );
      g.add(tassel);
    }
  }

  return g;
}

/**
 * Sleek Stainless-Steel & Matte-Black UK Electric Kettle (Kitchen Counter).
 */
export function buildKettleMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_ElectricKettle';

  const steelMat = stdMat(0xd4dce6, 0.24, 0.72);
  const blackMat = stdMat(0x1f242b, 0.52, 0.12);
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });

  // Circular power base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.082, 0.022, 16), blackMat);
  base.position.y = 0.011;
  g.add(base);

  // Tapered stainless jug body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.074, 0.175, 18), steelMat);
  body.position.y = 0.109;
  body.castShadow = true;
  g.add(body);

  // Black lid & top button
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.06, 0.018, 16), blackMat);
  lid.position.y = 0.205;
  g.add(lid);

  // Pouring spout (+X) & ergonomic C-handle (-X)
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 8), steelMat);
  spout.rotation.z = -Math.PI * 0.36;
  spout.position.set(0.068, 0.165, 0);
  g.add(spout);

  const handleVert = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.115, 0.022), blackMat);
  handleVert.position.set(-0.088, 0.125, 0);
  const handleTop = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.022), blackMat);
  handleTop.position.set(-0.072, 0.176, 0);
  const handleBot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.016, 0.022), blackMat);
  handleBot.position.set(-0.076, 0.074, 0);
  g.add(handleVert, handleTop, handleBot);

  // Subtle blue boil indicator LED at base
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), ledMat);
  led.name = 'KettleBoilLED';
  led.position.set(0, 0.036, 0.075);
  g.add(led);

  return g;
}

/**
 * Classic Cozy British Glazed Stoneware Teapot on the Kitchen Counter (ready for Maggie's tea!).
 */
export function buildTeapotMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_MaggieTeapot';

  const ceramicMat = stdMat(0x5fa8a3, 0.24, 0.08); // Duck-egg ceramic glaze!
  const creamTrimMat = stdMat(0xf5efe6, 0.3, 0.05);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.076, 18, 14), ceramicMat);
  body.scale.set(1.06, 0.88, 1.06);
  body.position.y = 0.068;
  body.castShadow = true;
  g.add(body);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.016, 14), creamTrimMat);
  lid.position.y = 0.135;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), ceramicMat);
  knob.position.y = 0.153;
  g.add(lid, knob);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.02, 0.078, 10), ceramicMat);
  spout.rotation.z = -Math.PI * 0.28;
  spout.position.set(0.084, 0.085, 0);
  g.add(spout);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.04, 0.01, 8, 16, Math.PI * 1.25),
    ceramicMat
  );
  handle.rotation.z = Math.PI * 0.42;
  handle.position.set(-0.078, 0.08, 0);
  g.add(handle);

  return g;
}

/**
 * Knockable Ceramic Coffee / Tea Mug (used on Kitchen Counter, Coffee Table & Monitor Desk!).
 */
export function buildCoffeeMugMesh(colorHex = 0xf1f5f9): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_CoffeeMug';

  const mugMat = stdMat(colorHex, 0.26, 0.06);
  const brewMat = stdMat(0x4b2c16, 0.2, 0.05);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.038, 0.092, 16), mugMat);
  cup.position.y = 0.046;
  cup.castShadow = true;
  g.add(cup);

  const coffeeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 14), brewMat);
  coffeeTop.position.y = 0.086;
  g.add(coffeeTop);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.024, 0.0065, 8, 14, Math.PI * 1.2),
    mugMat
  );
  handle.rotation.z = -Math.PI * 0.55;
  handle.position.set(0.041, 0.048, 0);
  g.add(handle);

  return g;
}

/**
 * Knockable Heavy Smoked-Glass / Charcoal Ceramic Ashtray (Living Room Coffee Table).
 */
export function buildAshtrayMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_Ashtray';

  const rimMat = stdMat(0x2a2f36, 0.22, 0.25);
  const ashMat = stdMat(0x94a3b8, 0.92, 0.02);

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.026, 18), rimMat);
  dish.position.y = 0.013;
  dish.castShadow = true;
  g.add(dish);

  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.04, 0.01, 14), ashMat);
  well.position.y = 0.023;
  g.add(well);

  // 4 subtle rim cigarette rest notches
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.016), stdMat(0x111827, 0.4, 0.1));
    notch.position.set(Math.cos(a) * 0.049, 0.026, Math.sin(a) * 0.049);
    notch.rotation.y = -a;
    g.add(notch);
  }

  return g;
}

/**
 * Knockable Flip-Top Packet of Cigarettes (Living Room Coffee Table).
 */
export function buildCigarettePackMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_CigarettePack';

  const packTex = getCigarettePackTexture();
  const faceMat = new THREE.MeshStandardMaterial({
    color: packTex ? 0xffffff : 0x474c3e,
    ...texMapProps(packTex),
    roughness: 0.55,
    metalness: 0.05,
  });
  const sideMat = stdMat(0x3f4437, 0.58, 0.05);
  const foilMat = stdMat(0xd4af37, 0.3, 0.65);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.024, 0.088),
    [sideMat, sideMat, faceMat, sideMat, foilMat, sideMat]
  );
  pack.position.y = 0.012;
  pack.castShadow = true;
  g.add(pack);

  return g;
}

/**
 * Shared lush 5-plume colorful cat-teaser feather cluster + gold jingle bell (0 PointLights!).
 * Extends downward along `-Y` from the attachment knot at `(0, 0, 0)`.
 */
function buildFeatherPlumeCluster(scale = 1.0): THREE.Group {
  const cluster = new THREE.Group();
  cluster.name = 'WandFeatherPlume';
  cluster.scale.setScalar(scale);

  const bellMat = stdMat(0xf59e0b, 0.22, 0.82);
  const wrapMat = stdMat(0x14b8a6, 0.72, 0.05);
  const quillMat = stdMat(0xf8fafc, 0.55, 0.05);

  // Shiny little brass cat-toy jingle bell + collar wrap right above the feathers!
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 10, 8), bellMat);
  bell.position.set(0, -0.01, 0);
  bell.castShadow = true;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.016, 8), wrapMat);
  collar.position.set(0, -0.025, 0);
  cluster.add(bell, collar);

  // 5 layered curved colourful feather vanes fanning organically outward (turquoise, coral, gold, violet, sky-white!)
  const featherSpecs: ReadonlyArray<{
    color: number;
    len: number;
    width: number;
    yaw: number;
    splay: number;
    curve: number;
  }> = [
    { color: 0x06b6d4, len: 0.118, width: 0.022, yaw: 0.0, splay: 0.08, curve: 0.08 },
    { color: 0xf43f5e, len: 0.105, width: 0.02, yaw: 1.25, splay: 0.34, curve: 0.14 },
    { color: 0xfacc15, len: 0.098, width: 0.019, yaw: 2.5, splay: 0.38, curve: 0.12 },
    { color: 0xa855f7, len: 0.106, width: 0.02, yaw: 3.75, splay: 0.32, curve: 0.15 },
    { color: 0xf8fafc, len: 0.088, width: 0.017, yaw: 5.05, splay: 0.44, curve: 0.1 },
  ];

  for (let i = 0; i < featherSpecs.length; i++) {
    const spec = featherSpecs[i];
    const vanePivot = new THREE.Group();
    vanePivot.name = `WandFeatherVane_${i}`;
    vanePivot.position.set(0, -0.03, 0);
    vanePivot.rotation.set(spec.splay, spec.yaw, spec.curve);

    const vaneMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.62,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });

    // Tapered soft oval feather vane + slender white central quill
    const quill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0012, 0.0022, spec.len * 0.92, 6),
      quillMat
    );
    quill.position.set(0, -spec.len * 0.46, 0);

    const vane = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), vaneMat);
    vane.scale.set(spec.width * 1.15, spec.len, 0.0045);
    vane.position.set(0, -spec.len * 0.56, 0.002);
    vane.castShadow = true;

    // Fluffy upper down tuft near quill base
    const fluff = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), vaneMat);
    fluff.scale.set(1.1, 1.4, 0.7);
    fluff.position.set(0, -0.016, 0);

    vanePivot.add(quill, vane, fluff);
    cluster.add(vanePivot);
  }

  return cluster;
}

/**
 * V2.58 Standalone Cat Feather Stick Toy (`cat_feather_wand`, `1 x 1` tile) resting casually
 * beside Milo's under-TV toys: beechwood dowel rod with teal soft foam grip, silver eyelet,
 * naturally curved white elastic cord lying across the oak boards, brass bell & 5-feather plume!
 * Strictly inside 1x1 tile bounds (`x ∈ [-0.21, 0.21]`, `z ∈ [-0.15, 0.21]`, `min.y >= 0.002`, `0` PointLights).
 */
export function buildCatFeatherWandMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CatFeatherWand_Standalone';

  const woodMat = stdMat(0xd6ae78, 0.68, 0.04);
  const gripMat = stdMat(0x14b8a6, 0.82, 0.03);
  const collarMat = stdMat(0xf43f5e, 0.55, 0.08);
  const metalMat = stdMat(0xdbe4ee, 0.25, 0.84);
  const cordMat = stdMat(0xf1f5f9, 0.88, 0.02);

  // Diagonal beechwood wand stick resting cleanly flat on the floor (z offset +0.02m clears skirting!)
  const stickGroup = new THREE.Group();
  stickGroup.position.set(-0.02, 0.011, 0.01);
  stickGroup.rotation.y = 0.42;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, 0.105, 10), gripMat);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(-0.125, 0, 0);
  grip.castShadow = true;

  const gripRing = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), collarMat);
  gripRing.rotation.z = Math.PI / 2;
  gripRing.position.set(-0.07, 0, 0);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0072, 0.275, 10), woodMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(0.068, 0, 0);
  shaft.castShadow = true;

  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0018, 6, 12), metalMat);
  eyelet.position.set(0.208, 0, 0);
  stickGroup.add(grip, gripRing, shaft, eyelet);
  g.add(stickGroup);

  // Softly curved S-shaped white elastic cord trailing from wand tip across the floorboards to the feather plume
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.168, 0.011, -0.072),
    new THREE.Vector3(0.185, 0.009, 0.015),
    new THREE.Vector3(0.095, 0.011, 0.095),
    new THREE.Vector3(-0.025, 0.024, 0.092),
  ]);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 18, 0.0024, 6, false), cordMat);
  cord.castShadow = true;
  g.add(cord);

  // Plush 5-feather teaser cluster resting casually on the floor at the end of the cord!
  const restingPlume = buildFeatherPlumeCluster(0.92);
  restingPlume.position.set(-0.025, 0.034, 0.092);
  // Lay feathers horizontally with a gentle upward fluff above the floorboards so min.y >= +0.002m!
  restingPlume.rotation.set(0.05, 0.45, -Math.PI * 0.58);
  g.add(restingPlume);

  return g;
}

/**
 * V2.58 Held / Articulated Cat Feather Wand for BOTH Kandy (handheld) and Milo (held in mouth!).
 * Origin `(0, 0, 0)` is the grip/jaw hold point; the stick extends along `+Z`, and a 3-segment
 * flexible whip string (`WandStringSeg1 -> WandStringSeg2 -> WandStringSeg3 -> WandFeatherPlume`)
 * dangles downward along `-Y` for realistic secondary-motion wave & last-second snatch-away physics!
 */
export function buildHeldCatFeatherWandMesh(holder: 'kandy' | 'milo'): THREE.Group {
  const g = new THREE.Group();
  g.name = holder === 'kandy' ? 'HeldCatFeatherWand_Kandy' : 'HeldCatFeatherWand_Milo';

  const isKandy = holder === 'kandy';
  const rodLen = isKandy ? 0.56 : 0.42;
  const segLen = isKandy ? 0.105 : 0.072;

  const woodMat = stdMat(0xd6ae78, 0.65, 0.04);
  const gripMat = stdMat(0x14b8a6, 0.8, 0.03);
  const accentMat = stdMat(0xf43f5e, 0.55, 0.08);
  const metalMat = stdMat(0xdbe4ee, 0.24, 0.85);
  const cordMat = stdMat(0xf8fafc, 0.86, 0.02);

  const wandPivot = new THREE.Group();
  wandPivot.name = 'WandRodPivot';
  g.add(wandPivot);

  // Soft foam grip centered cleanly at origin (hand palm / Chihuahua jaws!)
  const gripLen = isKandy ? 0.12 : 0.085;
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(isKandy ? 0.01 : 0.0085, isKandy ? 0.011 : 0.009, gripLen, 10),
    gripMat
  );
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, gripLen * 0.25);
  grip.castShadow = true;

  const trim = new THREE.Mesh(
    new THREE.CylinderGeometry(isKandy ? 0.0115 : 0.0095, isKandy ? 0.0115 : 0.0095, 0.012, 10),
    accentMat
  );
  trim.rotation.x = Math.PI / 2;
  trim.position.set(0, 0, gripLen * 0.72);

  // Slender flexible beechwood wand shaft extending forward along +Z
  const shaftLen = rodLen - gripLen * 0.72;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0038, isKandy ? 0.0072 : 0.0062, shaftLen, 8),
    woodMat
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, gripLen * 0.72 + shaftLen * 0.5);
  shaft.castShadow = true;

  const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0018, 6, 10), metalMat);
  eyelet.rotation.y = Math.PI / 2;
  eyelet.position.set(0, 0, rodLen);

  wandPivot.add(grip, trim, shaft, eyelet);

  // 3-segment articulated flexible elastic string chain hanging from the wand tip (`-Y`)!
  const seg1 = new THREE.Group();
  seg1.name = 'WandStringSeg1';
  seg1.position.set(0, 0, rodLen);
  const cord1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, segLen, 6), cordMat);
  cord1.position.set(0, -segLen * 0.5, 0);
  seg1.add(cord1);
  wandPivot.add(seg1);

  const seg2 = new THREE.Group();
  seg2.name = 'WandStringSeg2';
  seg2.position.set(0, -segLen, 0);
  const cord2 = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, segLen, 6), cordMat);
  cord2.position.set(0, -segLen * 0.5, 0);
  seg2.add(cord2);
  seg1.add(seg2);

  const seg3 = new THREE.Group();
  seg3.name = 'WandStringSeg3';
  seg3.position.set(0, -segLen, 0);
  const cord3 = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, segLen, 6), cordMat);
  cord3.position.set(0, -segLen * 0.5, 0);
  seg3.add(cord3);
  seg2.add(seg3);

  // Colorful 5-feather plume + shiny gold bell mounted at the tip of the flexible whip string!
  const plume = buildFeatherPlumeCluster(isKandy ? 1.05 : 0.92);
  plume.position.set(0, -segLen, 0);
  seg3.add(plume);

  return g;
}

/**
 * Shared 3.6-second Cat Feather Stick play cycle phase resolver (used in lockstep across
 * Kandy's wand flicks, Milo's mouth wave, the flexible string/feather physics, and the cat's
 * stalk -> butt-wiggle -> ballistic pounce -> last-second snatch-away loop!).
 */
export function evaluateFeatherPlayCycle(elapsed: number): {
  cycleT: number;
  /** Smooth lateral tease sweep `-1..+1` (side-to-side flutter in front of cat). */
  teaseSweep: number;
  /** `0..1` intensity of low trembling bait during cat butt-wiggle (`1.45..2.20s`). */
  baitAmt: number;
  /** `0..1` explosive last-second snatch-away peak (`2.20..2.85s`) as cat pounces! */
  whipAwayAmt: number;
} {
  const cycleT = ((elapsed % 3.6) + 3.6) % 3.6;
  const smooth = (u: number) => {
    const c = Math.max(0, Math.min(1, u));
    return c * c * (3 - 2 * c);
  };

  let teaseSweep = 0;
  let baitAmt = 0;
  let whipAwayAmt = 0;

  if (cycleT < 1.45) {
    // Fluid playful figure-8 / side-to-side teasing sweep
    teaseSweep = Math.sin(cycleT * 4.9);
  } else if (cycleT < 2.2) {
    // Tantalizing low-flutter bait while cat crouches & butt-wiggles!
    const u = (cycleT - 1.45) / 0.75;
    baitAmt = Math.sin(u * Math.PI);
    teaseSweep = Math.sin(cycleT * 18.0) * 0.16;
  } else if (cycleT < 2.85) {
    // LAST-SECOND WHIP-AWAY right as the cat launches its pounce!
    const u = (cycleT - 2.2) / 0.65;
    whipAwayAmt = u < 0.28 ? smooth(u / 0.28) : 1 - smooth((u - 0.28) / 0.72) * 0.25;
    teaseSweep = whipAwayAmt * 0.72;
  } else {
    // Smooth cheeky lower-back into next tease wave!
    const u = (cycleT - 2.85) / 0.75;
    whipAwayAmt = 0.75 * (1 - smooth(u));
    teaseSweep = Math.sin(u * Math.PI * 0.5) * 0.25;
  }

  return { cycleT, teaseSweep, baitAmt, whipAwayAmt };
}

const _tmpWandParentQ = new THREE.Quaternion();
const _tmpWandGravityQ = new THREE.Quaternion();
const _tmpWandSwingQ = new THREE.Quaternion();
const _tmpWandSwingEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpWandFwd = new THREE.Vector3();
const _tmpWandUp = new THREE.Vector3(0, 1, 0);

/**
 * Zero-allocation live secondary-motion physics for a held Cat Feather Wand's 3-segment elastic
 * string & fluttering 5-feather plume (gravity-aligned world `-Y` drape + S-curve trailing whip!).
 */
export function animateHeldCatFeatherWand(
  wandRoot: THREE.Object3D | null | undefined,
  elapsed: number,
  activeTease = true,
  holder: 'kandy' | 'milo' = 'kandy'
): void {
  if (!wandRoot || !wandRoot.visible) return;
  const seg1 = wandRoot.getObjectByName('WandStringSeg1');
  const seg2 = wandRoot.getObjectByName('WandStringSeg2');
  const seg3 = wandRoot.getObjectByName('WandStringSeg3');
  const plume = wandRoot.getObjectByName('WandFeatherPlume');
  if (!seg1 || !seg2 || !seg3 || !plume) return;

  // Counter-rotate seg1 onto a strictly world-gravity vertical (-Y down) frame aligned to the wand's XZ heading
  // so the elastic string ALWAYS hangs naturally downward under gravity instead of sticking out rigidly with wand pitch!
  const rodPivot = seg1.parent;
  if (rodPivot) {
    wandRoot.updateWorldMatrix(true, false);
    rodPivot.getWorldQuaternion(_tmpWandParentQ);
    _tmpWandFwd.set(0, 0, 1).applyQuaternion(_tmpWandParentQ);
    const wandWorldYaw = Math.atan2(_tmpWandFwd.x, _tmpWandFwd.z);
    _tmpWandGravityQ.setFromAxisAngle(_tmpWandUp, wandWorldYaw);
    seg1.quaternion.copy(_tmpWandParentQ).invert().multiply(_tmpWandGravityQ);
  } else {
    seg1.quaternion.identity();
  }

  if (!activeTease) {
    // Gentle walking carry sway (soft gravity pendulum trail behind walking Kandy or Milo!)
    const sway = Math.sin(elapsed * 5.2);
    _tmpWandSwingEuler.set(0.14 + Math.abs(sway) * 0.06, 0, sway * 0.14, 'XYZ');
    _tmpWandSwingQ.setFromEuler(_tmpWandSwingEuler);
    seg1.quaternion.multiply(_tmpWandSwingQ);
    seg2.rotation.set(0.08, 0, Math.sin(elapsed * 5.2 - 0.45) * 0.16);
    seg3.rotation.set(0.06, 0, Math.sin(elapsed * 5.2 - 0.9) * 0.18);
    plume.rotation.set(0.06, elapsed * 1.4, Math.sin(elapsed * 6.5) * 0.14);
    return;
  }

  const { teaseSweep, baitAmt, whipAwayAmt } = evaluateFeatherPlayCycle(elapsed);
  const amp = holder === 'milo' ? 1.05 : 0.95;

  // Delayed S-curve secondary motion down the 3 string segments (lagging softly behind side wave & trailing on whip-away!)
  const lag1 = Math.sin(elapsed * 4.9 - 0.42) * (1 - baitAmt * 0.78) + Math.sin(elapsed * 19.0) * 0.1 * baitAmt;
  const lag2 = Math.sin(elapsed * 4.9 - 0.88) * (1 - baitAmt * 0.78) + Math.sin(elapsed * 19.0 - 0.5) * 0.14 * baitAmt;
  const lag3 = Math.sin(elapsed * 4.9 - 1.35) * (1 - baitAmt * 0.78) + Math.sin(elapsed * 19.0 - 1.0) * 0.18 * baitAmt;

  // On whip-away, the trailing cord & feather sweep smoothly backward/upward in a graceful elastic arc!
  const whipTrailX = whipAwayAmt * 0.42;
  const whipTrailZ = -whipAwayAmt * 0.28;

  _tmpWandSwingEuler.set(
    0.08 + Math.abs(teaseSweep) * 0.1 + whipTrailX,
    0,
    -lag1 * 0.3 * amp + whipTrailZ * 0.65,
    'XYZ'
  );
  _tmpWandSwingQ.setFromEuler(_tmpWandSwingEuler);
  seg1.quaternion.multiply(_tmpWandSwingQ);

  seg2.rotation.set(
    0.06 + whipTrailX * 0.45,
    0,
    -lag2 * 0.34 * amp + whipTrailZ * 0.75
  );
  seg3.rotation.set(
    0.05 + whipTrailX * 0.35,
    0,
    -lag3 * 0.38 * amp + whipTrailZ * 0.85
  );

  // Shimmering feather flutter spin & rapid tip bounce so the bird-like lure looks genuinely irresistible!
  plume.rotation.set(
    0.1 + whipAwayAmt * 0.34 + Math.sin(elapsed * 14.0) * 0.1,
    elapsed * (2.4 + whipAwayAmt * 4.2),
    Math.sin(elapsed * 16.5) * (0.18 + baitAmt * 0.22)
  );
}
