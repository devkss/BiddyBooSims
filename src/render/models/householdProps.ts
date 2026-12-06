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

  // Flat cosy draped fleece blanket resting on the floor (clears -0.1675m wall skirting cleanly!)
  const flatLayer = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.026, 0.36), plaidMat);
  flatLayer.position.set(0, 0.013, 0.032);
  flatLayer.castShadow = true;
  flatLayer.receiveShadow = true;
  g.add(flatLayer);

  // Softly folded corner flap for tactile realism
  const foldFlap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.15), plaidMat);
  foldFlap.position.set(-0.08, 0.03, -0.045);
  foldFlap.rotation.y = 0.24;
  foldFlap.castShadow = true;
  g.add(foldFlap);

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

  return g;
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
