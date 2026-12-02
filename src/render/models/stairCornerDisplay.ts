import * as THREE from 'three';
import { WALL_THICKNESS } from '../../config/houseLayout';

export interface StairCornerAtlases {
  comicsTex: THREE.Texture | null;
  cardsTex: THREE.Texture | null;
}

type UVRect = readonly [number, number, number, number]; // [u0, v0, u1, v1]

const COMICS_UVS: Record<string, UVRect> = {
  kraven_p1_coffin: [0.00928, 0.69092, 0.19775, 0.99072],
  kraven_p2_cgc98: [0.2085, 0.69092, 0.39307, 0.99072],
  kraven_p3_descent: [0.40381, 0.69092, 0.58838, 0.99072],
  kraven_p4_resurrection: [0.59912, 0.69092, 0.78955, 0.99072],
  kraven_p5_thunder: [0.80029, 0.69092, 0.99072, 0.99072],
  kraven_p6_conclusion: [0.00928, 0.39404, 0.19971, 0.68018],
  hulk_tin_sign: [0.21045, 0.35498, 0.42627, 0.68018],
  spidey_corner_box: [0.43701, 0.35498, 0.53955, 0.68018],
  moon_knight_slab: [0.55029, 0.40967, 0.75244, 0.68018],
  moon_girl_cgc98: [0.76318, 0.40967, 0.9751, 0.68018],
  marvel_stamps_frame: [0.00928, 0.10303, 0.4751, 0.34424],
};

const CARDS_UVS: Record<string, UVRect> = {
  wallA_upper_case: [0.00732, 0.56592, 0.49268, 0.99268],
  wallA_moongirl_case: [0.50342, 0.56592, 0.98877, 0.99268],
  wallA_devildino_case: [0.00732, 0.14795, 0.44971, 0.55518],
  wallB_upper_case: [0.46045, 0.14795, 0.71924, 0.55518],
  wallB_lower_case: [0.72998, 0.14795, 0.99268, 0.55518],
  wallB_top_9_covers: [0.00732, 0.00732, 0.74658, 0.13721],
};

function makeUVPlane(w: number, h: number, uv: UVRect): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h);
  const [u0, v0, u1, v1] = uv;
  const uvAttr = geo.attributes.uv;
  uvAttr.setXY(0, u0, v1); // Top-Left
  uvAttr.setXY(1, u1, v1); // Top-Right
  uvAttr.setXY(2, u0, v0); // Bottom-Left
  uvAttr.setXY(3, u1, v0); // Bottom-Right
  uvAttr.needsUpdate = true;
  return geo;
}

interface SharedMaterials {
  cabinetMat: THREE.MeshStandardMaterial;
  shelfEdgeMat: THREE.MeshStandardMaterial;
  ledBarMat: THREE.MeshStandardMaterial;
  canvasSideMat: THREE.MeshStandardMaterial;
  slabRimMat: THREE.MeshStandardMaterial;
  tinRimMat: THREE.MeshStandardMaterial;
  comicsMat: THREE.MeshStandardMaterial;
  comicsSlabMat: THREE.MeshStandardMaterial;
  comicsTinMat: THREE.MeshStandardMaterial;
  cardsMat: THREE.MeshStandardMaterial;
  goldMagnetMat: THREE.MeshStandardMaterial;
}

function createSharedMaterials(atlases: StairCornerAtlases): SharedMaterials {
  const comicsMap = atlases.comicsTex ?? undefined;
  const cardsMap = atlases.cardsTex ?? undefined;
  return {
    cabinetMat: new THREE.MeshStandardMaterial({
      color: 0x151619,
      roughness: 0.48,
      metalness: 0.08,
    }),
    shelfEdgeMat: new THREE.MeshStandardMaterial({
      color: 0x1f2126,
      roughness: 0.52,
      metalness: 0.06,
    }),
    ledBarMat: new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0xe6f2ff,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
    canvasSideMat: new THREE.MeshStandardMaterial({
      color: 0x26262a,
      roughness: 0.72,
    }),
    slabRimMat: new THREE.MeshStandardMaterial({
      color: 0xdce4ed,
      roughness: 0.16,
      metalness: 0.18,
    }),
    tinRimMat: new THREE.MeshStandardMaterial({
      color: 0x5c4738,
      roughness: 0.42,
      metalness: 0.48,
    }),
    comicsMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: comicsMap,
      emissive: 0xffffff,
      emissiveMap: comicsMap,
      emissiveIntensity: 0.16,
      roughness: 0.48,
      metalness: 0.03,
    }),
    comicsSlabMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: comicsMap,
      emissive: 0xffffff,
      emissiveMap: comicsMap,
      emissiveIntensity: 0.18,
      roughness: 0.16,
      metalness: 0.1,
    }),
    comicsTinMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: comicsMap,
      emissive: 0xffffff,
      emissiveMap: comicsMap,
      emissiveIntensity: 0.14,
      roughness: 0.34,
      metalness: 0.32,
    }),
    cardsMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cardsMap,
      emissive: 0xffffff,
      emissiveMap: cardsMap,
      emissiveIntensity: 0.24,
      roughness: 0.24,
      metalness: 0.14,
    }),
    goldMagnetMat: new THREE.MeshStandardMaterial({
      color: 0xe5c158,
      roughness: 0.22,
      metalness: 0.78,
    }),
  };
}

/**
 * Builds a recessed 3D matte-black 5-shelf collector's trading card shadowbox cabinet
 * with outer wood carcass, recessed high-res card interior plane, 4 protruding horizontal
 * wood shelf ledges, and optional glowing white under-shelf LED lightbars!
 */
function buildFiveShelfCardCabinet(
  mats: SharedMaterials,
  opts: {
    w: number;
    h: number;
    depth: number;
    uv: UVRect;
    ledMode: 'none' | 'top_only' | 'all_five';
  }
): THREE.Group {
  const group = new THREE.Group();
  const { w, h, depth, uv, ledMode } = opts;
  const frameT = 0.022;
  const backT = 0.012;
  const innerW = w - frameT * 2;
  const innerH = h - frameT * 2;

  // Solid matte-black back board sitting flush against wall (+Z outward)
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, backT), mats.cabinetMat);
  back.position.set(0, 0, backT / 2);
  back.castShadow = true;
  back.receiveShadow = true;
  group.add(back);

  // Outer perimeter wooden shadowbox frame (top, bottom, left, right rails)
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, frameT, depth), mats.cabinetMat);
  topRail.position.set(0, h / 2 - frameT / 2, depth / 2);
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(w, frameT, depth), mats.cabinetMat);
  botRail.position.set(0, -h / 2 + frameT / 2, depth / 2);
  const leftRail = new THREE.Mesh(
    new THREE.BoxGeometry(frameT, innerH, depth),
    mats.cabinetMat
  );
  leftRail.position.set(-w / 2 + frameT / 2, 0, depth / 2);
  const rightRail = new THREE.Mesh(
    new THREE.BoxGeometry(frameT, innerH, depth),
    mats.cabinetMat
  );
  rightRail.position.set(w / 2 - frameT / 2, 0, depth / 2);

  for (const rail of [topRail, botRail, leftRail, rightRail]) {
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }

  // Crisp perspective-rectified photo of all 5 shelves of real trading cards recessed inside cabinet!
  const cardPlane = new THREE.Mesh(makeUVPlane(innerW, innerH, uv), mats.cardsMat);
  cardPlane.position.set(0, 0, backT + 0.014);
  cardPlane.receiveShadow = true;
  group.add(cardPlane);

  // 4 horizontal 3D interior wood shelf ledges separating the 5 rows of cards
  const shelfLipD = depth - (backT + 0.014) - 0.004;
  const shelfCenterZ = backT + 0.014 + shelfLipD / 2;
  for (let i = 1; i <= 4; i++) {
    const sy = h / 2 - frameT - (innerH * i) / 5;
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(innerW, 0.012, shelfLipD),
      mats.shelfEdgeMat
    );
    shelf.position.set(0, sy, shelfCenterZ);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    group.add(shelf);
  }

  // Glowing white under-shelf LED lightbars (Moon Girl, Devil Dinosaur, & Wall B lower autos case!)
  if (ledMode !== 'none') {
    const barCount = ledMode === 'all_five' ? 5 : 1;
    const barW = innerW - 0.036;
    const barZ = depth - 0.014;
    for (let r = 0; r < barCount; r++) {
      const shelfTopY = h / 2 - frameT - (innerH * r) / 5;
      const barY = shelfTopY - (r === 0 ? 0.011 : 0.014);
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(barW, 0.012, 0.015), mats.ledBarMat);
      ledBar.position.set(0, barY, barZ);
      group.add(ledBar);
    }
  }

  return group;
}

/**
 * Adds a framed comic canvas, glossy CGC 9.8 acrylic slab, or vintage metal tin sign.
 */
function buildWallComicPiece(
  mats: SharedMaterials,
  opts: {
    w: number;
    h: number;
    uv: UVRect;
    style: 'canvas' | 'cgc_slab' | 'black_frame' | 'tin_sign';
  }
): THREE.Group {
  const group = new THREE.Group();
  const { w, h, uv, style } = opts;

  if (style === 'black_frame') {
    const border = 0.012;
    const depth = 0.022;
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(w + border * 2, h + border * 2, depth),
      mats.cabinetMat
    );
    backing.position.set(0, 0, depth / 2);
    backing.castShadow = true;
    backing.receiveShadow = true;
    group.add(backing);

    const art = new THREE.Mesh(makeUVPlane(w, h, uv), mats.comicsMat);
    art.position.set(0, 0, depth + 0.002);
    group.add(art);
    return group;
  }

  const depth = style === 'tin_sign' ? 0.01 : style === 'cgc_slab' ? 0.02 : 0.025;
  const bodyMat =
    style === 'cgc_slab'
      ? mats.slabRimMat
      : style === 'tin_sign'
        ? mats.tinRimMat
        : mats.canvasSideMat;
  const faceMat =
    style === 'cgc_slab'
      ? mats.comicsSlabMat
      : style === 'tin_sign'
        ? mats.comicsTinMat
        : mats.comicsMat;

  const backing = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), bodyMat);
  backing.position.set(0, 0, depth / 2);
  backing.castShadow = true;
  backing.receiveShadow = true;
  group.add(backing);

  const face = new THREE.Mesh(makeUVPlane(w, h, uv), faceMat);
  face.position.set(0, 0, depth + 0.0025);
  face.receiveShadow = true;
  group.add(face);

  return group;
}

/**
 * Sculpted 3D Moon Girl Funko Pop perched atop the Moon Girl rainbow card cabinet!
 * Features oversized yellow round goggles w/ cyan & pink lenses, braided puffs, and blue/yellow suit.
 */
function buildMoonGirlFunko(): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5533, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1614, roughness: 0.85 });
  const goggleFrameMat = new THREE.MeshStandardMaterial({ color: 0xf4c41c, roughness: 0.3 });
  const lensCyanMat = new THREE.MeshStandardMaterial({
    color: 0x2ec8e8,
    roughness: 0.15,
    metalness: 0.25,
  });
  const lensPinkMat = new THREE.MeshStandardMaterial({
    color: 0xe64878,
    roughness: 0.15,
    metalness: 0.25,
  });
  const suitBlueMat = new THREE.MeshStandardMaterial({ color: 0x2854b8, roughness: 0.55 });
  const suitYellowMat = new THREE.MeshStandardMaterial({ color: 0xf6c927, roughness: 0.48 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.25 });

  // Clear round Funko stand disc
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.006, 14), baseMat);
  stand.position.y = 0.003;
  g.add(stand);

  // Boots & legs
  for (const sx of [-0.011, 0.011]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.015), suitBlueMat);
    leg.position.set(sx, 0.018, 0);
    g.add(leg);
  }

  // Hero torso + yellow belt/accent + tiny arms
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.022), suitYellowMat);
  torso.position.set(0, 0.045, 0);
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.024), suitBlueMat);
  chestStripe.position.set(0, 0.049, 0);
  g.add(torso, chestStripe);

  for (const sx of [-0.022, 0.022]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.026, 0.012), skinMat);
    arm.position.set(sx, 0.046, 0.004);
    arm.rotation.z = sx < 0 ? 0.25 : -0.25;
    g.add(arm);
  }

  // Oversized stylized Funko head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.056, 0.054), skinMat);
  head.position.set(0, 0.092, 0);
  head.castShadow = true;
  g.add(head);

  // Twin dark Afro hair puffs on top/back sides!
  const puffL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), hairMat);
  puffL.position.set(-0.026, 0.122, -0.01);
  const puffR = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), hairMat);
  puffR.position.set(0.026, 0.122, -0.01);
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.018, 0.056), hairMat);
  hairTop.position.set(0, 0.118, -0.002);
  g.add(puffL, puffR, hairTop);

  // Iconic giant yellow round Moon Girl goggles with vibrant cyan & pink lenses!
  const goggleBand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.056), goggleFrameMat);
  goggleBand.position.set(0, 0.095, 0.002);
  g.add(goggleBand);

  for (const [sx, lensMat] of [
    [-0.016, lensCyanMat],
    [0.016, lensPinkMat],
  ] as const) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 16), goggleFrameMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, 0.095, 0.028);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 16), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx, 0.095, 0.029);
    g.add(rim, lens);
  }

  return g;
}

/**
 * Sculpted 3D Devil Dinosaur Funko Pop (bright crimson T-Rex with spiky black crest & white teeth!)
 * perched atop its matte-black riser shelf between the Moon Girl & Devil Dinosaur card cases!
 */
function buildDevilDinosaurFunko(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd92b24, roughness: 0.36 });
  const darkRedMat = new THREE.MeshStandardMaterial({ color: 0x9e1b16, roughness: 0.48 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.4 });
  const teethMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fb, roughness: 0.25 });

  // Chunky T-Rex hind legs + claws
  for (const sx of [-0.024, 0.024]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.032), redMat);
    leg.position.set(sx, 0.022, 0.002);
    leg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.042), darkRedMat);
    foot.position.set(sx, 0.006, 0.01);
    g.add(leg, foot);
  }

  // Body & curled dinosaur tail swinging out right/back
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.064, 0.052), redMat);
  body.position.set(0, 0.064, -0.004);
  body.castShadow = true;
  g.add(body);

  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.055), redMat);
  tail1.position.set(0.034, 0.052, -0.022);
  tail1.rotation.y = 0.55;
  tail1.rotation.z = 0.35;
  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 8), redMat);
  tailTip.position.set(0.062, 0.072, -0.022);
  tailTip.rotation.z = -0.6;
  g.add(tail1, tailTip);

  // Tiny T-Rex front arms
  for (const sx of [-0.034, 0.034]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.024), redMat);
    arm.position.set(sx, 0.072, 0.022);
    arm.rotation.x = 0.45;
    g.add(arm);
  }

  // Iconic giant boxy Funko T-Rex head + grinning white teeth + black horn crest!
  const headUpper = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.054, 0.088), redMat);
  headUpper.position.set(0, 0.132, 0.012);
  headUpper.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.022, 0.072), darkRedMat);
  jaw.position.set(0, 0.098, 0.016);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.018, 0.074), teethMat);
  teeth.position.set(0, 0.109, 0.019);
  g.add(headUpper, jaw, teeth);

  // Black T-Rex brow ridge + twin pointed devil horns + Funko eyes!
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.014, 0.055), blackMat);
  brow.position.set(0, 0.156, 0.004);
  g.add(brow);
  for (const sx of [-0.026, 0.026]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.034, 8), blackMat);
    horn.position.set(sx, 0.172, -0.008);
    horn.rotation.z = sx < 0 ? 0.2 : -0.2;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 8), blackMat);
    eye.position.set(sx * 1.18, 0.136, 0.044);
    g.add(horn, eye);
  }

  return g;
}

/**
 * Adorable Jellycat-style Smiling Potted Cactus Plushie perched on its corner bracket shelf!
 */
function buildSmilingCactusPlush(): THREE.Group {
  const g = new THREE.Group();
  const potPlushMat = new THREE.MeshStandardMaterial({ color: 0xc29368, roughness: 0.92 });
  const rimPlushMat = new THREE.MeshStandardMaterial({ color: 0xb18056, roughness: 0.92 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x7c5438, roughness: 0.9 });
  const cactusGreenMat = new THREE.MeshStandardMaterial({ color: 0x5c7c48, roughness: 0.88 });
  const cactusStripeMat = new THREE.MeshStandardMaterial({ color: 0xdad5b2, roughness: 0.88 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x1c1816, roughness: 0.6 });

  // Soft plush terracotta pot body + rolled top rim
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.031, 0.052, 16), potPlushMat);
  pot.position.y = 0.028;
  pot.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.04, 0.014, 16), rimPlushMat);
  rim.position.y = 0.056;
  g.add(pot, rim);

  // Cute dangling corduroy plush legs sticking out the bottom!
  for (const sx of [-0.032, 0.032]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.016, 4, 8), legMat);
    leg.rotation.z = sx < 0 ? 1.15 : -1.15;
    leg.position.set(sx, 0.014, 0.018);
    g.add(leg);
  }

  // Cute beaded eyes + little happy stitched smile on front of pot!
  for (const sx of [-0.011, 0.011]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 6), faceMat);
    eye.position.set(sx, 0.034, 0.035);
    g.add(eye);
  }
  const smile = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0025, 0.004), faceMat);
  smile.position.set(0, 0.025, 0.035);
  g.add(smile);

  // Three plump ribbed green & cream striped plush cactus pads sprouting from the pot!
  const pads: Array<[number, number, number, number, number]> = [
    [0, 0.095, 0, 0.028, 0.0],
    [-0.02, 0.088, 0.004, 0.022, 0.34],
    [0.02, 0.088, -0.004, 0.022, -0.34],
  ];
  for (const [px, py, pz, r, rz] of pads) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cactusGreenMat);
    pad.scale.set(0.75, 1.38, 0.48);
    pad.position.set(px, py, pz);
    pad.rotation.z = rz;
    pad.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(r * 0.82, 10, 8), cactusStripeMat);
    stripe.scale.set(0.32, 1.32, 0.56);
    stripe.position.set(px, py, pz + 0.002);
    stripe.rotation.z = rz;
    g.add(pad, stripe);
  }

  return g;
}

/**
 * Sculpted 3D Stan Lee in Director's Chair Funko Pop perched in the 90° stair corner!
 */
function buildStanLeeDirectorFunko(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xcab08a, roughness: 0.65 });
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0x202228, roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xefc6a2, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2a4576, roughness: 0.62 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0xb9a282, roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xf4c430,
    roughness: 0.16,
    metalness: 0.25,
  });

  // Folding wooden X-frame director's chair
  for (const sx of [-0.026, 0.026]) {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.056, 0.006), woodMat);
    legA.position.set(sx, 0.024, 0);
    legA.rotation.x = 0.45;
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.056, 0.006), woodMat);
    legB.position.set(sx, 0.024, 0);
    legB.rotation.x = -0.45;
    const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.068, 0.006), woodMat);
    backPost.position.set(sx, 0.072, -0.024);
    g.add(legA, legB, backPost);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.007, 0.048), canvasMat);
  seat.position.set(0, 0.046, 0);
  const backCanvas = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.028, 0.006), canvasMat);
  backCanvas.position.set(0, 0.088, -0.024);
  g.add(seat, backCanvas);

  // Seated Stan Lee legs, sweater torso & Funko head
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.042), pantsMat);
  legs.position.set(0, 0.056, 0.014);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.028), shirtMat);
  torso.position.set(0, 0.078, -0.002);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.052, 0.052), skinMat);
  head.position.set(0, 0.122, 0.002);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.02, 0.056), hairMat);
  hair.position.set(0, 0.146, 0);
  const stache = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.007, 0.008), hairMat);
  stache.position.set(0, 0.106, 0.028);
  g.add(legs, torso, head, hair, stache);

  // Iconic Stan Lee amber-yellow aviator sunglasses!
  for (const sx of [-0.015, 0.015]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.017, 0.008), glassMat);
    lens.position.set(sx, 0.122, 0.028);
    g.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.004, 0.008), canvasMat);
  bridge.position.set(0, 0.125, 0.029);
  g.add(bridge);

  return g;
}

/**
 * Builds Wall A of the iconic Stair Corner Marvel Shrine on `f0_kitchen_divider`
 * (Living Room West dividing wall, inner plaster x = 5.07m facing East +X, Z = 0.07..3.00m):
 * - All 6 parts of Kraven's Last Hunt (Parts 1, 2 [CGC 9.8], 3 on left; Parts 4, 5, 6 on right!)
 * - Vintage distressed metal Hulk & Avengers comic-collage tin sign above upper cabinet
 * - Vertical Spider-Man hanging corner-box plaque beside Kitchen doorway
 * - Upper 5-shelf matte-black display case (39 Marvel parallel/refractor cards)
 * - White UK twin-gang light switch + Moon Girl Funko + Devil Dinosaur Funko on riser +
 *   Moon Knight blue foil card + horizontal "MARVEL" 10-stamp collage frame
 * - Twin side-by-side LED-lit 5-shelf display cases (Moon Girl Rainbow + Devil Dinosaur Rainbow!)
 * - CGC 9.8 Moon Girl & Devil Dinosaur slab hanging cleanly below the Moon Girl case
 * - Smiling Potted Cactus Plushie & Stan Lee in Director's Chair perched on corner ledges!
 */
export function buildStairCornerDividerWall(atlases: StairCornerAtlases): THREE.Group {
  const mats = createSharedMaterials(atlases);
  const wallEastX = 10 * 0.5 + WALL_THICKNESS / 2; // 5.07m (+X Living Room face of f0_kitchen_divider)

  // Group placed at x = 5.07m, z = 1.54m with rotation.y = +Math.PI/2:
  // Local +Z faces East (+X into Living Room), Local +X runs North (-Z, Left->Right facing wall!),
  // so worldZ = 1.54 - localX!
  const originZ = 1.54;
  const toLocalX = (worldZ: number) => originZ - worldZ;

  const root = new THREE.Group();
  root.name = 'LivingRoom_StairCornerMarvelDividerWall';
  root.position.set(wallEastX, 0, originZ);
  root.rotation.y = Math.PI / 2;

  const caseDepth = 0.068;

  // 1. Twin Lower Side-by-Side LED-Lit 5-Shelf Card Display Cases (y = 0.50m .. 1.18m, clear above 0.48m winder2!)
  const lowerCaseW = 0.78;
  const lowerCaseH = 0.68;
  const lowerCaseCY = 0.84;

  // Lower-Right: Devil Dinosaur Rainbow (5 shelves + 5 glowing white LED lightbars)
  // Spans worldZ = 0.16..0.94m (center z = 0.55m -> clear of Wall B 0.14m depth!)
  const devilCase = buildFiveShelfCardCabinet(mats, {
    w: lowerCaseW,
    h: lowerCaseH,
    depth: caseDepth,
    uv: CARDS_UVS.wallA_devildino_case,
    ledMode: 'all_five',
  });
  devilCase.position.set(toLocalX(0.55), lowerCaseCY, 0.002);
  root.add(devilCase);

  // Lower-Left: Moon Girl Rainbow (5 shelves + 5 glowing white LED lightbars)
  // Spans worldZ = 0.98..1.76m (center z = 1.37m)
  const moonGirlCase = buildFiveShelfCardCabinet(mats, {
    w: lowerCaseW,
    h: lowerCaseH,
    depth: caseDepth,
    uv: CARDS_UVS.wallA_moongirl_case,
    ledMode: 'all_five',
  });
  moonGirlCase.position.set(toLocalX(1.37), lowerCaseCY, 0.002);
  root.add(moonGirlCase);

  // CGC 9.8 Moon Girl and Devil Dinosaur Slab hanging directly beneath left half of Moon Girl case!
  const moonGirlSlab = buildWallComicPiece(mats, {
    w: 0.24,
    h: 0.31,
    uv: COMICS_UVS.moon_girl_cgc98,
    style: 'cgc_slab',
  });
  moonGirlSlab.position.set(toLocalX(1.48), 0.315, 0.002);
  root.add(moonGirlSlab);

  // 2. Upper-Center 5-Shelf Hero Trading Card Display Case (39 cards, y = 1.48m .. 2.34m)
  const upperCaseW = 0.88;
  const upperCaseH = 0.86;
  const upperCase = buildFiveShelfCardCabinet(mats, {
    w: upperCaseW,
    h: upperCaseH,
    depth: caseDepth,
    uv: CARDS_UVS.wallA_upper_case,
    ledMode: 'none',
  });
  upperCase.position.set(toLocalX(1.08), 1.91, 0.002);
  root.add(upperCase);

  // 3. Vintage Distressed Metal Marvel Hulk & Avengers Tin Sign mounted cleanly above Upper Case!
  const hulkTin = buildWallComicPiece(mats, {
    w: 0.28,
    h: 0.38,
    uv: COMICS_UVS.hulk_tin_sign,
    style: 'tin_sign',
  });
  hulkTin.position.set(toLocalX(0.98), 2.545, 0.002);
  root.add(hulkTin);

  // 4. Far-Left Narrow Vertical Spider-Man Hanging Corner-Box Plaque (near Kitchen doorway)
  const spideyPlaque = buildWallComicPiece(mats, {
    w: 0.12,
    h: 0.34,
    uv: COMICS_UVS.spidey_corner_box,
    style: 'black_frame',
  });
  spideyPlaque.position.set(toLocalX(2.08), 2.25, 0.002);
  root.add(spideyPlaque);

  // 5. Left Kraven's Last Hunt Column (Parts 1, 2 [CGC 9.8], 3 — worldZ center ~1.76m)
  const kravenP1 = buildWallComicPiece(mats, {
    w: 0.31,
    h: 0.45,
    uv: COMICS_UVS.kraven_p1_coffin,
    style: 'canvas',
  });
  kravenP1.position.set(toLocalX(1.78), 2.24, 0.002);
  root.add(kravenP1);

  const kravenP2 = buildWallComicPiece(mats, {
    w: 0.27,
    h: 0.41,
    uv: COMICS_UVS.kraven_p2_cgc98,
    style: 'cgc_slab',
  });
  kravenP2.position.set(toLocalX(1.75), 1.77, 0.002);
  root.add(kravenP2);

  const kravenP3 = buildWallComicPiece(mats, {
    w: 0.25,
    h: 0.33,
    uv: COMICS_UVS.kraven_p3_descent,
    style: 'canvas',
  });
  kravenP3.position.set(toLocalX(1.73), 1.37, 0.002);
  root.add(kravenP3);

  // 6. Right Kraven's Last Hunt Column (Parts 4, 5, 6 — between Upper Case & North Stair Corner!)
  const kravenP4 = buildWallComicPiece(mats, {
    w: 0.31,
    h: 0.45,
    uv: COMICS_UVS.kraven_p4_resurrection,
    style: 'canvas',
  });
  kravenP4.position.set(toLocalX(0.38), 2.24, 0.002);
  root.add(kravenP4);

  const kravenP5 = buildWallComicPiece(mats, {
    w: 0.29,
    h: 0.39,
    uv: COMICS_UVS.kraven_p5_thunder,
    style: 'canvas',
  });
  kravenP5.position.set(toLocalX(0.38), 1.78, 0.002);
  root.add(kravenP5);

  const kravenP6 = buildWallComicPiece(mats, {
    w: 0.26,
    h: 0.34,
    uv: COMICS_UVS.kraven_p6_conclusion,
    style: 'canvas',
  });
  kravenP6.position.set(toLocalX(0.38), 1.38, 0.002);
  root.add(kravenP6);

  // 7. Middle Strip Collectibles, UK Twin Light Switch & Figurines (atop lower cases y = 1.18m!)
  const switchMat = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.35 });
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.012), switchMat);
  switchPlate.position.set(toLocalX(1.18), 1.35, 0.007);
  const rockerL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.016), switchMat);
  rockerL.position.set(toLocalX(1.195), 1.35, 0.01);
  const rockerR = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.016), switchMat);
  rockerR.position.set(toLocalX(1.165), 1.35, 0.01);
  const cordClip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.01), switchMat);
  cordClip.position.set(toLocalX(1.27), 1.35, 0.006);
  root.add(switchPlate, rockerL, rockerR, cordClip);

  // Moon Girl Funko Pop standing on top of the Moon Girl cabinet!
  const moonGirlFunko = buildMoonGirlFunko();
  moonGirlFunko.position.set(toLocalX(1.36), 1.182, 0.04);
  root.add(moonGirlFunko);

  // Matte-black riser platform + Devil Dinosaur Funko Pop straddling the center seam!
  const devilShelf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.01, 0.1), mats.cabinetMat);
  devilShelf.position.set(toLocalX(0.96), 1.185, 0.058);
  devilShelf.castShadow = true;
  root.add(devilShelf);

  const devilFunko = buildDevilDinosaurFunko();
  devilFunko.position.set(toLocalX(0.96), 1.19, 0.066);
  devilFunko.rotation.y = -0.18;
  root.add(devilFunko);

  // Moon Knight Blue Foil Card in Clear Slab leaning beside Devil Dinosaur!
  const moonKnightSlab = buildWallComicPiece(mats, {
    w: 0.16,
    h: 0.22,
    uv: COMICS_UVS.moon_knight_slab,
    style: 'cgc_slab',
  });
  moonKnightSlab.position.set(toLocalX(0.76), 1.292, 0.022);
  moonKnightSlab.rotation.x = -0.07;
  root.add(moonKnightSlab);

  // Horizontal "MARVEL" 2x5 Comic Stamps Collage Frame leaning right beside Moon Knight!
  const stampsFrame = buildWallComicPiece(mats, {
    w: 0.31,
    h: 0.16,
    uv: COMICS_UVS.marvel_stamps_frame,
    style: 'cgc_slab',
  });
  stampsFrame.position.set(toLocalX(0.5), 1.262, 0.022);
  stampsFrame.rotation.x = -0.08;
  root.add(stampsFrame);

  // 8. Corner Bracket Ledges inside the 90° Stair Corner: Smiling Cactus Plush + Stan Lee!
  // Lower corner ledge (y = 1.185m, z = 0.22m): Stan Lee in his Director's Chair!
  const stanLedge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.095), mats.cabinetMat);
  stanLedge.position.set(toLocalX(0.22), 1.185, 0.055);
  stanLedge.castShadow = true;
  root.add(stanLedge);

  const stanFunko = buildStanLeeDirectorFunko();
  stanFunko.position.set(toLocalX(0.22), 1.19, 0.058);
  stanFunko.rotation.y = -0.42;
  root.add(stanFunko);

  // Upper corner ledge (y = 1.56m, z = 0.20m): Adorable Jellycat-style Smiling Potted Cactus Plushie!
  const cactusLedge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.095), mats.cabinetMat);
  cactusLedge.position.set(toLocalX(0.2), 1.565, 0.056);
  cactusLedge.castShadow = true;
  root.add(cactusLedge);

  const cactusPlush = buildSmilingCactusPlush();
  cactusPlush.position.set(toLocalX(0.2), 1.57, 0.062);
  cactusPlush.rotation.y = -0.5;
  root.add(cactusPlush);

  return root;
}

/**
 * Builds Wall B of the iconic Stair Corner Marvel Shrine on `f0_north_living`
 * (North Living Room wall right above the bottom stair steps, z = 0.07m facing South +Z):
 * - Top Row of 9 individual 3D clear acrylic One-Touch Classic Comic Cover slabs (with gold magnets!)
 * - Upper 5-shelf matte-black display cabinet (Moon Knight/Thor/Black Cat, green Dazzler/Wolverine,
 *   purple Doc Ock/Kraven/Spidey, Marvel ICONS + graded 10, & holographic bottom row!)
 * - Slim matte-black horizontal soundbar / LED accent tube resting between the two cabinets
 * - Lower 5-shelf matte-black LED-lit cabinet (Autographed Marvel cards, red/black/blue graded 9 & 10
 *   slabs, gold refractors, Moon Knight & Black Cat — positioned strictly clear above Step 0 & left of Step 1!)
 */
export function buildStairCornerNorthWall(atlases: StairCornerAtlases): THREE.Group {
  const mats = createSharedMaterials(atlases);
  const wallFrontZ = WALL_THICKNESS / 2; // 0.07m (+Z inner face of f0_north_living)

  const root = new THREE.Group();
  root.name = 'LivingRoom_StairCornerMarvelNorthWall';

  const caseW = 0.69;
  const caseH = 0.84;
  const caseDepth = 0.068;

  // 1. Lower 5-Shelf Autographed & Graded 9/10 Slabs Cabinet (with top white LED strip!)
  //    x = 5.16..5.85m (center 5.505m -> 3.3cm clear left of Step 1 riser at 5.883m!)
  //    y = 0.76..1.60m (center 1.18m -> 2.8cm clear above Step 0 tread at 0.732m!)
  const lowerCase = buildFiveShelfCardCabinet(mats, {
    w: caseW,
    h: caseH,
    depth: caseDepth,
    uv: CARDS_UVS.wallB_lower_case,
    ledMode: 'top_only',
  });
  lowerCase.position.set(5.505, 1.18, wallFrontZ + 0.002);
  root.add(lowerCase);

  // Slim matte-black cylindrical LED accent / mini soundbar tube resting atop the lower cabinet (Photo #1!)
  const soundbar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.52, 16),
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.32, metalness: 0.35 })
  );
  soundbar.rotation.z = Math.PI / 2;
  soundbar.position.set(5.505, 1.618, wallFrontZ + 0.036);
  soundbar.castShadow = true;
  root.add(soundbar);

  // 2. Upper 5-Shelf Parallel, Green Refractor & ICONS Cabinet (aligned cleanly above!)
  //    x = 5.145..5.835m (center 5.49m, slightly tucked 1.5cm left toward corner just like Photo #1!)
  //    y = 1.655..2.495m (center 2.075m)
  const upperCase = buildFiveShelfCardCabinet(mats, {
    w: caseW,
    h: caseH,
    depth: caseDepth,
    uv: CARDS_UVS.wallB_upper_case,
    ledMode: 'none',
  });
  upperCase.position.set(5.49, 2.075, wallFrontZ + 0.002);
  root.add(upperCase);

  // 3. Top Row of 9 Individual 3D Clear One-Touch Classic Comic Cover Cards standing atop Upper Case!
  //    Each of the 9 cards gets its own 3D translucent acrylic slab + gold magnetic dot at top center!
  const [u0, v0, u1, v1] = CARDS_UVS.wallB_top_9_covers;
  const count = 9;
  const totalRowW = caseW - 0.01;
  const slotW = totalRowW / count;
  const slabW = slotW - 0.004;
  const slabH = 0.128;
  const slabD = 0.014;
  const startX = 5.49 - totalRowW / 2 + slotW / 2;
  const slabBaseY = 2.495;

  for (let i = 0; i < count; i++) {
    const su0 = u0 + ((u1 - u0) * i) / count;
    const su1 = u0 + ((u1 - u0) * (i + 1)) / count;
    const cx = startX + i * slotW;
    const cy = slabBaseY + slabH / 2;
    const cz = wallFrontZ + 0.034;

    const slabBody = new THREE.Mesh(
      new THREE.BoxGeometry(slabW, slabH, slabD),
      mats.slabRimMat
    );
    slabBody.position.set(cx, cy, cz);
    slabBody.castShadow = true;
    slabBody.receiveShadow = true;
    root.add(slabBody);

    const cardFace = new THREE.Mesh(
      makeUVPlane(slabW - 0.004, slabH - 0.004, [su0, v0, su1, v1]),
      mats.cardsMat
    );
    cardFace.position.set(cx, cy, cz + slabD / 2 + 0.0018);
    root.add(cardFace);

    // Signature tiny gold One-Touch magnetic closure button at top center!
    const magnet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.004, 10),
      mats.goldMagnetMat
    );
    magnet.rotation.x = Math.PI / 2;
    magnet.position.set(cx, slabBaseY + slabH - 0.011, cz + slabD / 2 + 0.003);
    root.add(magnet);
  }

  return root;
}
