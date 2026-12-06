import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import kandyFridgeFrontUrl from '../../assets/kandy_fridge_front.jpg';
import marvelDresserDioramaUrl from '../../assets/marvel_dresser_diorama_atlas.jpg';
import { PROP_ASSET_MANIFEST } from '../../config/assetManifest';
import {
  loadSharedPhotoTexture,
  markSharedObject3D,
  markSharedTexture,
  texMapProps,
} from '../resourceManager';

type UVRect = readonly [number, number, number, number];

const FRIDGE_UVS: Record<'upper_door' | 'lower_door', UVRect> = {
  upper_door: [0.01855, 0.62256, 0.98145, 0.99072],
  lower_door: [0.01855, 0.01123, 0.98145, 0.60986],
};

const DIORAMA_UVS: Record<'spidey_right_backdrop' | 'spidey_center_backdrop', UVRect> = {
  spidey_right_backdrop: [0.50293, 0.51074, 0.98145, 0.98145],
  spidey_center_backdrop: [0.01855, 0.01855, 0.48926, 0.48926],
};

let cachedThorCoverTex: THREE.CanvasTexture | null = null;
let cachedOakTopTex: THREE.CanvasTexture | null = null;
let cachedMjolnirHeadTex: THREE.CanvasTexture | null = null;
let sculptedMjolnirPromise: Promise<THREE.Group> | null = null;

function loadSculptedMjolnirTemplate(): Promise<THREE.Group> | null {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  if (!sculptedMjolnirPromise) {
    const loader = new GLTFLoader();
    sculptedMjolnirPromise = new Promise<THREE.Group>((resolve, reject) => {
      loader.load(
        PROP_ASSET_MANIFEST.mjolnir,
        (gltf: GLTF) => {
          const tpl = gltf.scene;
          tpl.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.metalness = 0.56;
                  m.roughness = 0.36;
                  if (m.map) {
                    m.emissiveMap = m.map;
                    m.emissive.setHex(0xdbeafe);
                    m.emissiveIntensity = 0.3;
                  }
                  m.needsUpdate = true;
                }
              }
            }
          });
          markSharedObject3D(tpl);
          resolve(tpl);
        },
        undefined,
        reject
      );
    });
  }
  return sculptedMjolnirPromise;
}

function getFridgeFrontTexture(): THREE.Texture | null {
  return loadSharedPhotoTexture(kandyFridgeFrontUrl, {
    width: 512,
    height: 1024,
    fallbackColor: '#8d9092',
    anisotropy: 8,
  });
}

function getDioramaAtlasTexture(): THREE.Texture | null {
  return loadSharedPhotoTexture(marvelDresserDioramaUrl, {
    width: 512,
    height: 512,
    fallbackColor: '#e6e2da',
    anisotropy: 8,
  });
}

function getWeatheredOakTopTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedOakTopTex) return cachedOakTopTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#9f876c';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 42; i++) {
    const y = (i * 19 + 7) % 128;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(66, 50, 34, 0.22)' : 'rgba(202, 182, 154, 0.2)';
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + ((i % 5) - 2) * 3, 170, y - ((i % 4) - 1.5) * 3, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedOakTopTex = markSharedTexture(tex);
  return tex;
}

function getThorComicBackdropTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedThorCoverTex) return cachedThorCoverTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Classic crisp white-border "THE MIGHTY THOR" vintage comic masthead backdrop!
  ctx.fillStyle = '#f2f0ec';
  ctx.fillRect(0, 0, 256, 320);

  // Comic corner box (top-left blue & gold box)
  ctx.fillStyle = '#254a8a';
  ctx.fillRect(10, 12, 42, 68);
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(14, 16, 34, 22);
  ctx.fillStyle = '#e53e3e';
  ctx.fillRect(18, 42, 26, 32);

  // Bold red vintage "THE MIGHTY THOR" masthead
  ctx.fillStyle = '#c83434';
  ctx.font = 'bold 20px Impact, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE MIGHTY', 148, 36);
  ctx.font = 'bold 62px Impact, "Segoe UI", sans-serif';
  ctx.fillText('THOR', 148, 94);

  // Subtle retro comic splash artwork behind Thor statue
  const bgGrad = ctx.createLinearGradient(0, 108, 0, 308);
  bgGrad.addColorStop(0, '#c7d9ec');
  bgGrad.addColorStop(0.6, '#e5d4a8');
  bgGrad.addColorStop(1, '#8c7560');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(14, 108, 228, 198);

  // Lightning streaks & comic action lines
  ctx.strokeStyle = '#f9e368';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(42, 118);
  ctx.lineTo(88, 178);
  ctx.lineTo(66, 196);
  ctx.lineTo(118, 268);
  ctx.stroke();

  ctx.strokeStyle = '#24262b';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 108, 228, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedThorCoverTex = markSharedTexture(tex);
  return tex;
}

function getMjolnirEngravedMetalTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedMjolnirHeadTex) return cachedMjolnirHeadTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Brushed forged Uru silver-pewter metallic base
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#c6cbd0');
  grad.addColorStop(0.48, '#a6adb4');
  grad.addColorStop(1, '#8d949b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle metallic brushed weathering scratches
  for (let i = 0; i < 60; i++) {
    const y = (i * 23 + 5) % 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(30,36,42,0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + ((i % 3) - 1) * 4);
    ctx.stroke();
  }

  // Signature engraved Asgardian / Celtic knot border framing the hammer face!
  ctx.strokeStyle = 'rgba(42, 46, 52, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(30, 30, 196, 196);

  // Knotwork hatch notches along the border band
  ctx.strokeStyle = 'rgba(36, 40, 46, 0.62)';
  ctx.lineWidth = 2;
  for (let p = 24; p < 232; p += 16) {
    ctx.beginPath();
    ctx.moveTo(p, 18);
    ctx.lineTo(p + 8, 30);
    ctx.moveTo(p, 226);
    ctx.lineTo(p + 8, 238);
    ctx.moveTo(18, p);
    ctx.lineTo(30, p + 8);
    ctx.moveTo(226, p);
    ctx.lineTo(238, p + 8);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMjolnirHeadTex = markSharedTexture(tex);
  return tex;
}

function makeUVPlane(w: number, h: number, uv: UVRect): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h);
  const [u0, v0, u1, v1] = uv;
  const uvAttr = geo.attributes.uv;
  uvAttr.setXY(0, u0, v1);
  uvAttr.setXY(1, u1, v1);
  uvAttr.setXY(2, u0, v0);
  uvAttr.setXY(3, u1, v0);
  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * 1. Marvel Hero 4-Drawer Shaker Chest (`marvel_hero_dresser`, 2x1 footprint = 1.0m x 0.5m):
 *    - Crisp off-white 4-drawer Shaker chest w/ recessed panels, brushed-brass bar pulls,
 *      recessed plinth toe-kick, and weathered knotty-oak wood top!
 *    - Full 3D Marvel Collector Diorama on top matching Kandy's reference photo:
 *      - Left: "THE MIGHTY THOR" backdrop, sculpted Thor w/ red cape & Mjolnir, Carnage/Spidey
 *        on jagged rock plinth, and round collector coaster in front!
 *      - Right: Iconic Venom vs. Spider-Man rooftop cornice & diagonal drainpipe diorama +
 *        standing Spider-Man comic backdrop panels!
 *    - Sits cleanly forward of North wall skirting & Pet Gallery canvases (`min.z >= -0.145m`).
 */
export function buildMarvelHeroDresserMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'MarvelHeroDresser_Mesh';

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xedece6, roughness: 0.56, metalness: 0.02 });
  const recessMat = new THREE.MeshStandardMaterial({ color: 0xe4e2db, roughness: 0.62 });
  const seamMat = new THREE.MeshStandardMaterial({ color: 0xbcb9b0, roughness: 0.8 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb79b65, roughness: 0.28, metalness: 0.72 });
  const oakTex = getWeatheredOakTopTexture();
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(oakTex),
    roughness: 0.66,
    metalness: 0.03,
  });

  // Shift cabinet forward cleanly past wall skirting (-0.1675m) & Pet Gallery (0.102m => -0.148m)
  const bodyW = 0.88;
  const bodyH = 0.72;
  const bodyD = 0.35;
  const zCenter = 0.042; // spans z = -0.133 .. +0.217m!

  // Recessed toe-kick plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.03, 0.06, bodyD - 0.04), whiteMat);
  plinth.position.set(0, 0.03, zCenter - 0.01);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  // Main Shaker carcass
  const carcassH = bodyH - 0.06;
  const carcass = new THREE.Mesh(new THREE.BoxGeometry(bodyW, carcassH, bodyD), whiteMat);
  carcass.position.set(0, 0.06 + carcassH / 2, zCenter);
  carcass.castShadow = true;
  carcass.receiveShadow = true;
  root.add(carcass);

  // Warm weathered knotty-oak plank tabletop overhanging cleanly on front & sides!
  const topW = 0.92;
  const topH = 0.032;
  const topD = 0.375;
  const topY = bodyH + topH / 2; // top surface at y = 0.752m!
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(topW, topH, topD), oakMat);
  tabletop.position.set(0, topY, zCenter + 0.008);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  root.add(tabletop);

  // 4 Stacked Shaker Recessed-Panel Drawers + Sleek Brushed-Brass Bar Handles!
  const drawerW = bodyW - 0.024;
  const drawerH = (carcassH - 0.025) / 4;
  const frontZ = zCenter + bodyD / 2;

  for (let i = 0; i < 4; i++) {
    const dy = 0.072 + (i + 0.5) * drawerH;

    // Dark hairline reveal border
    const backing = new THREE.Mesh(new THREE.BoxGeometry(drawerW + 0.006, drawerH - 0.004, 0.006), seamMat);
    backing.position.set(0, dy, frontZ + 0.002);
    root.add(backing);

    // Recessed center panel
    const innerPanel = new THREE.Mesh(new THREE.BoxGeometry(drawerW - 0.012, drawerH - 0.014, 0.008), recessMat);
    innerPanel.position.set(0, dy, frontZ + 0.006);
    root.add(innerPanel);

    // 4 proud Shaker stile/rail moldings framing each drawer face
    const railH = 0.022;
    const stileW = 0.026;
    const moldD = 0.014;
    const topM = new THREE.Mesh(new THREE.BoxGeometry(drawerW, railH, moldD), whiteMat);
    topM.position.set(0, dy + drawerH / 2 - railH / 2 - 0.004, frontZ + 0.009);
    const botM = new THREE.Mesh(new THREE.BoxGeometry(drawerW, railH, moldD), whiteMat);
    botM.position.set(0, dy - drawerH / 2 + railH / 2 + 0.004, frontZ + 0.009);
    const leftM = new THREE.Mesh(new THREE.BoxGeometry(stileW, drawerH - 0.01, moldD), whiteMat);
    leftM.position.set(-drawerW / 2 + stileW / 2, dy, frontZ + 0.009);
    const rightM = new THREE.Mesh(new THREE.BoxGeometry(stileW, drawerH - 0.01, moldD), whiteMat);
    rightM.position.set(drawerW / 2 - stileW / 2, dy, frontZ + 0.009);
    root.add(topM, botM, leftM, rightM);

    // Sleek horizontal brushed-brass bar handle + twin standoff posts
    const barW = 0.31;
    const handleZ = frontZ + 0.027;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, barW, 10), brassMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, dy, handleZ);
    bar.castShadow = true;
    root.add(bar);

    for (const sx of [-barW * 0.42, barW * 0.42]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.018, 8), brassMat);
      post.rotation.x = Math.PI / 2;
      post.position.set(sx, dy, frontZ + 0.018);
      root.add(post);
    }
  }

  // =========================================================================
  // MARVEL COLLECTOR DIORAMA ON TOP (`yBase = 0.752m`)
  // =========================================================================
  const yBase = bodyH + topH;
  const dioramaGroup = new THREE.Group();
  dioramaGroup.position.set(0, yBase, zCenter);

  const dioramaTex = getDioramaAtlasTexture();
  const dioramaCardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(dioramaTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const thorCoverTex = getThorComicBackdropTexture();
  const thorCoverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(thorCoverTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.5,
  });
  const cardBackMat = new THREE.MeshStandardMaterial({ color: 0xdad5cc, roughness: 0.75 });

  // A. "THE MIGHTY THOR" Classic Comic Backdrop standing back-left
  const thorCard = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.27, 0.01),
    [cardBackMat, cardBackMat, cardBackMat, cardBackMat, thorCoverMat, cardBackMat]
  );
  thorCard.position.set(-0.27, 0.135, -0.095);
  thorCard.castShadow = true;
  dioramaGroup.add(thorCard);

  // B. Far-Left Jagged Grey Rock Plinth + Carnage / Red Symbiote Figure!
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.88 });
  const carnageRedMat = new THREE.MeshStandardMaterial({ color: 0xa61d24, roughness: 0.42 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.38 });

  const leftRock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.12), rockMat);
  leftRock.position.set(-0.35, 0.022, 0.04);
  leftRock.castShadow = true;
  const rockSpike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 5), rockMat);
  rockSpike.position.set(-0.4, 0.06, 0.05);
  const carnageTorso = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.075, 0.024), carnageRedMat);
  carnageTorso.position.set(-0.35, 0.11, 0.04);
  carnageTorso.rotation.z = -0.15;
  const carnageHead = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), carnageRedMat);
  carnageHead.position.set(-0.34, 0.162, 0.045);
  const carnageLegs = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.026), blackMat);
  carnageLegs.position.set(-0.36, 0.06, 0.04);
  dioramaGroup.add(leftRock, rockSpike, carnageTorso, carnageHead, carnageLegs);

  // C. 3D Sculpted THOR Statue (Blonde Hair, Flowing Crimson Cape, Navy Armor, Mjölnir!)
  const thorSkinMat = new THREE.MeshStandardMaterial({ color: 0xf0c7a0, roughness: 0.6 });
  const thorHairMat = new THREE.MeshStandardMaterial({ color: 0xe6c15a, roughness: 0.68 });
  const thorCapeMat = new THREE.MeshStandardMaterial({ color: 0xc91e28, roughness: 0.58, side: THREE.DoubleSide });
  const thorArmorMat = new THREE.MeshStandardMaterial({ color: 0x1f355c, roughness: 0.45, metalness: 0.25 });
  const thorBlueMat = new THREE.MeshStandardMaterial({ color: 0x2a76b8, roughness: 0.55 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd6, roughness: 0.26, metalness: 0.72 });

  const thorPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.09, 8), rockMat);
  thorPlinth.position.set(-0.23, 0.045, 0.01);
  thorPlinth.castShadow = true;
  const thorLegs = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.034), thorBlueMat);
  thorLegs.position.set(-0.22, 0.12, 0.015);
  thorLegs.rotation.z = -0.18;
  const thorTorso = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.072, 0.036), thorArmorMat);
  thorTorso.position.set(-0.23, 0.185, 0.012);
  thorTorso.castShadow = true;
  const thorHead = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), thorSkinMat);
  thorHead.position.set(-0.225, 0.236, 0.015);
  const thorHair = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 8), thorHairMat);
  thorHair.scale.set(1.15, 0.85, 1.05);
  thorHair.position.set(-0.225, 0.244, 0.008);
  // Dramatic sweeping crimson cape billowing out behind Thor to the right!
  const thorCape = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.125, 0.014), thorCapeMat);
  thorCape.position.set(-0.145, 0.175, -0.02);
  thorCape.rotation.z = -0.32;
  thorCape.rotation.y = 0.22;
  thorCape.castShadow = true;
  // Tiny silver Mjölnir in Thor's right hand
  const miniHammer = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.018), silverMat);
  miniHammer.position.set(-0.275, 0.18, 0.035);
  dioramaGroup.add(thorPlinth, thorLegs, thorTorso, thorHead, thorHair, thorCape, miniHammer);

  // Round collector coaster / pedestal disc resting in front of Thor (photo detail!)
  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.07, 0.018, 18),
    new THREE.MeshStandardMaterial({ color: 0x8a3a32, roughness: 0.48 })
  );
  coaster.position.set(-0.17, 0.009, 0.11);
  const coasterTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.064, 0.004, 18),
    new THREE.MeshStandardMaterial({ color: 0xe6d4a8, roughness: 0.55 })
  );
  coasterTop.position.set(-0.17, 0.02, 0.11);
  dioramaGroup.add(coaster, coasterTop);

  // D. ICONIC VENOM vs. SPIDER-MAN ROOFTOP DIORAMA (Center-Right!)
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbda98e, roughness: 0.82 });
  const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x8f7d67, roughness: 0.86 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x727880, roughness: 0.52, metalness: 0.35 });

  // Architectural stone building corner column + stepped top cornice ledge (right side!)
  const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.36, 0.09), stoneMat);
  colBase.position.set(0.35, 0.18, -0.03);
  colBase.castShadow = true;
  const midTrim = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.026, 0.105), stoneDarkMat);
  midTrim.position.set(0.34, 0.29, -0.03);
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.03, 0.115), stoneMat);
  topCornice.position.set(0.32, 0.37, -0.03);
  topCornice.castShadow = true;
  dioramaGroup.add(colBase, midTrim, topCornice);

  // Diagonal ribbed steel drainpipe rising from diorama base up to the stone column!
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.3, 12), pipeMat);
  pipe.position.set(0.19, 0.195, -0.02);
  pipe.rotation.z = -1.02;
  pipe.castShadow = true;
  dioramaGroup.add(pipe);
  for (const t of [-0.08, 0.0, 0.08]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 12), stoneDarkMat);
    collar.position.set(0.19 + t * 0.85, 0.195 + t * 0.52, -0.02);
    collar.rotation.z = -1.02;
    dioramaGroup.add(collar);
  }

  // Standing Real Comic Backdrops along center & right base!
  const spideyCenter = new THREE.Mesh(
    makeUVPlane(0.19, 0.175, DIORAMA_UVS.spidey_center_backdrop),
    dioramaCardMat
  );
  spideyCenter.position.set(0.01, 0.09, 0.055);
  spideyCenter.rotation.y = 0.08;
  dioramaGroup.add(spideyCenter);

  const spideyRight = new THREE.Mesh(
    makeUVPlane(0.18, 0.185, DIORAMA_UVS.spidey_right_backdrop),
    dioramaCardMat
  );
  spideyRight.position.set(0.28, 0.095, 0.065);
  spideyRight.rotation.y = -0.06;
  dioramaGroup.add(spideyRight);

  // 3D Sculpted VENOM Symbiote leaping dramatically up the diagonal pipe toward Spider-Man!
  const venomGroup = new THREE.Group();
  venomGroup.position.set(0.12, 0.3, -0.01);
  const venomBlackMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.26, metalness: 0.15 });
  const whiteEmblemMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.3 });
  const tongueRedMat = new THREE.MeshStandardMaterial({ color: 0xc92232, roughness: 0.35 });

  const vTorso = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.084, 0.048), venomBlackMat);
  vTorso.rotation.z = -0.35;
  vTorso.castShadow = true;
  const vSpider = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.036, 0.051), whiteEmblemMat);
  vSpider.rotation.z = -0.35;
  const vHead = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), venomBlackMat);
  vHead.position.set(0.032, 0.055, 0.008);
  const vMouth = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.024), tongueRedMat);
  vMouth.position.set(0.048, 0.049, 0.012);
  // Lunging arm reaching straight UP-RIGHT toward Spider-Man!
  const vArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.085, 4, 8), venomBlackMat);
  vArmR.position.set(0.075, 0.042, 0.004);
  vArmR.rotation.z = -1.25;
  const vArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.06, 4, 8), venomBlackMat);
  vArmL.position.set(-0.035, 0.025, 0.01);
  vArmL.rotation.z = 0.7;
  // Muscular bent legs pushing off the drainpipe!
  const vLegL = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.085, 4, 8), venomBlackMat);
  vLegL.position.set(-0.058, -0.058, 0.004);
  vLegL.rotation.z = -0.68;
  const vLegR = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.075, 4, 8), venomBlackMat);
  vLegR.position.set(0.025, -0.048, 0.006);
  vLegR.rotation.z = 0.45;
  venomGroup.add(vTorso, vSpider, vHead, vMouth, vArmR, vArmL, vLegL, vLegR);
  dioramaGroup.add(venomGroup);

  // 3D Sculpted SPIDER-MAN perched dynamically high atop the stone roof cornice ledge!
  const spideyGroup = new THREE.Group();
  spideyGroup.position.set(0.285, 0.445, -0.02);
  const spideyRedMat = new THREE.MeshStandardMaterial({ color: 0xcf1f26, roughness: 0.42 });
  const spideyBlueMat = new THREE.MeshStandardMaterial({ color: 0x1b4696, roughness: 0.48 });

  const sTorso = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.026), spideyRedMat);
  sTorso.rotation.z = 0.35;
  sTorso.castShadow = true;
  const sWaist = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.025), spideyBlueMat);
  sWaist.position.set(0.012, -0.036, 0);
  const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), spideyRedMat);
  sHead.position.set(-0.018, 0.042, 0.004);
  // Signature raised arm stretching high into the air (matching photo silhouette!)
  const sArmUp = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.072, 4, 8), spideyRedMat);
  sArmUp.position.set(-0.05, 0.075, 0.002);
  sArmUp.rotation.z = 0.62;
  const sArmDown = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.052, 4, 8), spideyRedMat);
  sArmDown.position.set(-0.042, -0.005, 0.006);
  sArmDown.rotation.z = 1.05;
  // Bent Spider-Man legs bracing on top of the stone cornice!
  const sLegL = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.055, 4, 8), spideyBlueMat);
  sLegL.position.set(-0.022, -0.058, 0.004);
  sLegL.rotation.z = -0.58;
  const sLegR = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.055, 4, 8), spideyBlueMat);
  sLegR.position.set(0.036, -0.042, 0.002);
  sLegR.rotation.z = 0.28;
  spideyGroup.add(sTorso, sWaist, sHead, sArmUp, sArmDown, sLegL, sLegR);
  dioramaGroup.add(spideyGroup);

  root.add(dioramaGroup);
  return root;
}

/**
 * 2. Vintage Cream 4-Drawer Filing Cabinet w/ Thor's Hammer (Mjölnir) in Cracked Stone Crater
 *    (`mjolnir_filing_cabinet`, 1x1 footprint = 0.5m x 0.5m):
 *    - Putty-cream 4-drawer steel filing cabinet with recessed 3-scallop finger-pull cup handles,
 *      drawer-2 chrome keyhole with dangling silver key, and drawer-4 lock cylinder!
 *    - Chunky beveled brushed-steel Mjölnir hammer head w/ engraved Asgardian border embedded at
 *      an angle into a cracked dark-stone crater base, brown leather-wrapped handle w/ spiral wrap
 *      rings, silver pommel cap, and curved leather wrist strap!
 *    - Stays cleanly clear of wall skirting & inside its 1x1 tile (`min.z >= -0.145m`).
 */
export function buildMjolnirFilingCabinetMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'MjolnirFilingCabinet_Mesh';

  const creamSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd5d2c6,
    roughness: 0.42,
    metalness: 0.14,
  });
  const creamInnerMat = new THREE.MeshStandardMaterial({
    color: 0xc2bfb2,
    roughness: 0.52,
    metalness: 0.1,
  });
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x76746c, roughness: 0.78 });
  const darkRecessMat = new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.2, metalness: 0.82 });

  const cabW = 0.36;
  const cabH = 0.56;
  const cabD = 0.35;
  const xOff = -0.045; // Hugs nicely beside adjacent white chest on left, leaving right tile margin for Mjölnir handle!
  const zCenter = 0.042; // z = -0.133 .. +0.217m (strictly clear of -0.1675m skirting & +0.25m front edge!)

  // Main steel outer shell
  const shell = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), creamSteelMat);
  shell.position.set(xOff, cabH / 2, zCenter);
  shell.castShadow = true;
  shell.receiveShadow = true;
  root.add(shell);

  // Subtle recessed dark bezel around drawer stack
  const frontZ = zCenter + cabD / 2;
  const faceW = cabW - 0.026;
  const faceH = cabH - 0.032;
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(faceW + 0.008, faceH + 0.008, 0.006), seamMat);
  bezel.position.set(xOff, cabH / 2, frontZ + 0.001);
  root.add(bezel);

  // 4 Steel Drawers w/ Signature Recessed Scalloped Finger-Pull Handles + Key & Locks!
  const drawerH = (faceH - 0.012) / 4;
  for (let i = 0; i < 4; i++) {
    // i=0 bottom, i=3 top
    const dy = 0.018 + (i + 0.5) * drawerH;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(faceW, drawerH - 0.005, 0.01), creamSteelMat);
    panel.position.set(xOff, dy, frontZ + 0.005);
    panel.castShadow = true;
    panel.receiveShadow = true;
    root.add(panel);

    // Recessed rectangular metal cup pull frame + dark inner pocket + 3 scalloped finger ridges!
    const pullW = 0.115;
    const pullH = 0.042;
    const pullOuter = new THREE.Mesh(new THREE.BoxGeometry(pullW, pullH, 0.012), creamInnerMat);
    pullOuter.position.set(xOff, dy - 0.006, frontZ + 0.01);
    const pullPocket = new THREE.Mesh(new THREE.BoxGeometry(pullW - 0.02, pullH - 0.018, 0.008), darkRecessMat);
    pullPocket.position.set(xOff, dy - 0.006, frontZ + 0.013);
    root.add(pullOuter, pullPocket);
    for (const sc of [-0.024, 0, 0.024]) {
      const scallop = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 10), creamSteelMat);
      scallop.rotation.x = Math.PI / 2;
      scallop.position.set(xOff + sc, dy + 0.004, frontZ + 0.014);
      root.add(scallop);
    }

    // Drawer 2 from top (i=2): Chrome lock cylinder + dangling metal key!
    if (i === 2) {
      const lockX = xOff + faceW * 0.38;
      const lockY = dy + drawerH * 0.24;
      const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 12), chromeMat);
      lock.rotation.x = Math.PI / 2;
      lock.position.set(lockX, lockY, frontZ + 0.012);
      const keyBow = new THREE.Mesh(new THREE.TorusGeometry(0.007, 0.0022, 6, 12), chromeMat);
      keyBow.position.set(lockX + 0.002, lockY - 0.014, frontZ + 0.018);
      const keyBlade = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.024, 0.002), chromeMat);
      keyBlade.position.set(lockX + 0.002, lockY - 0.03, frontZ + 0.018);
      root.add(lock, keyBow, keyBlade);
    }
    // Bottom drawer (i=0): Second chrome lock cylinder on top-right!
    if (i === 0) {
      const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.009, 12), chromeMat);
      lock.rotation.x = Math.PI / 2;
      lock.position.set(xOff + faceW * 0.38, dy + drawerH * 0.26, frontZ + 0.011);
      root.add(lock);
    }
  }

  // =========================================================================
  // THOR'S HAMMER (MJÖLNIR) EMBEDDED IN CRACKED STONE CRATER ON TOP!
  // =========================================================================
  const mjolnirRoot = new THREE.Group();
  mjolnirRoot.position.set(xOff - 0.01, cabH, zCenter + 0.01);

  const stoneBaseMat = new THREE.MeshStandardMaterial({ color: 0x676561, roughness: 0.92 });
  const stoneCrackMat = new THREE.MeshStandardMaterial({ color: 0x2a2927, roughness: 0.96 });
  const stoneLightMat = new THREE.MeshStandardMaterial({ color: 0x86837c, roughness: 0.88 });

  // Cracked rugged stone impact crater pedestal
  const craterDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.128, 0.044, 14), stoneBaseMat);
  craterDisk.position.set(0, 0.022, 0);
  craterDisk.castShadow = true;
  craterDisk.receiveShadow = true;
  mjolnirRoot.add(craterDisk);

  // Sculpted perimeter stone chunks & dark radial impact fissures around the crater!
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.25;
    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.026 + (k % 3) * 0.007, 0),
      k % 2 === 0 ? stoneLightMat : stoneBaseMat
    );
    chunk.scale.set(1.3, 0.65, 1.1);
    chunk.position.set(Math.cos(a) * 0.088, 0.034, Math.sin(a) * 0.075);
    chunk.rotation.y = a;
    chunk.castShadow = true;
    mjolnirRoot.add(chunk);

    const fissure = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.008), stoneCrackMat);
    fissure.position.set(Math.cos(a + 0.35) * 0.075, 0.041, Math.sin(a + 0.35) * 0.068);
    fissure.rotation.y = -(a + 0.35);
    mjolnirRoot.add(fissure);
  }

  // Tilted Mjölnir Assembly embedded deeply into the stone crater:
  // Handle (+Y) points diagonally UP-RIGHT (~36° above horizontal) while the chunky
  // hammer head (long axis X) sits TRUE 90° perpendicular to the handle (T-shaped!),
  // plunging its lower-right beveled strike face straight into the cracked crater!
  const hammerPivot = buildMjolnirHammerAssembly();
  hammerPivot.name = 'MjolnirDisplayHammer';
  hammerPivot.position.set(-0.025, 0.112, 0);
  hammerPivot.rotation.z = -0.94;

  mjolnirRoot.add(hammerPivot);
  root.add(mjolnirRoot);
  return root;
}

/**
 * Shared sculptural Mjölnir hammer assembly (engraved Uru head + beveled strike faces
 * + leather-wrapped handle + silver pommel + oval wrist strap).
 * Origin (0, 0, 0) sits at the center of the Uru head, with the handle extending along +Y.
 */
function buildMjolnirHammerAssembly(): THREE.Group {
  const hammerPivot = new THREE.Group();
  const proceduralFallback = new THREE.Group();
  proceduralFallback.name = 'MjolnirProceduralFallback';
  hammerPivot.add(proceduralFallback);

  const uruTex = getMjolnirEngravedMetalTexture();
  const uruSideMat = new THREE.MeshStandardMaterial({
    color: 0xc5cbd2,
    roughness: 0.28,
    metalness: 0.62,
  });
  const uruEndCapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(uruTex),
    roughness: 0.36,
    metalness: 0.64,
  });
  const uruTrimMat = new THREE.MeshStandardMaterial({
    color: 0x9aa1aa,
    roughness: 0.32,
    metalness: 0.68,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5c3726, roughness: 0.78 });
  const leatherWrapMat = new THREE.MeshStandardMaterial({ color: 0xc8b9aa, roughness: 0.72 });

  // Chunky T-shaped Mjölnir head: LONG axis along X (90° perpendicular to handle along +Y)!
  const headLen = 0.172;
  const headThick = 0.106;
  const headDepth = 0.106;
  const headCore = new THREE.Mesh(
    new THREE.BoxGeometry(headLen, headThick, headDepth),
    uruSideMat
  );
  headCore.castShadow = true;
  headCore.receiveShadow = true;
  proceduralFallback.add(headCore);

  // Subtle recessed dark-silver side contour trim along the top/handle-side edge of the head (Photo 2!)
  const headCenterBand = new THREE.Mesh(
    new THREE.BoxGeometry(headLen * 0.72, headThick + 0.004, headDepth + 0.004),
    uruTrimMat
  );
  proceduralFallback.add(headCenterBand);

  // Signature tapered beveled strike-face ends at -X and +X (perpendicular to the handle!)
  for (const sx of [-1, 1]) {
    const endCap = new THREE.Mesh(
      new THREE.CylinderGeometry(headThick * 0.54, headThick * 0.705, 0.024, 4),
      uruEndCapMat
    );
    endCap.rotation.x = Math.PI / 4;
    endCap.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    endCap.position.set(sx * (headLen / 2 + 0.012), 0, 0);
    endCap.castShadow = true;
    endCap.receiveShadow = true;
    proceduralFallback.add(endCap);
  }

  // Cylindrical steel collar exiting perpendicularly at 90° from the midpoint of the +Y broad face!
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.025, 0.02, 14),
    uruTrimMat
  );
  collar.position.set(0, headThick / 2 + 0.01, 0);
  proceduralFallback.add(collar);

  // Brown leather-wrapped cylindrical handle extending straight out along +Y (90° to head)!
  const handleLen = 0.205;
  const handleBaseY = headThick / 2 + 0.018;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0165, handleLen, 14), leatherMat);
  handle.position.set(0, handleBaseY + handleLen / 2, 0);
  handle.castShadow = true;
  proceduralFallback.add(handle);

  // Crisp spiral silver/cream leather grip wrap bands along the handle!
  for (let w = 0; w < 8; w++) {
    const wy = handleBaseY + 0.018 + w * 0.024;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0168, 0.0022, 6, 14), leatherWrapMat);
    band.rotation.x = Math.PI / 2 + 0.2;
    band.position.set(0, wy, 0);
    proceduralFallback.add(band);
  }

  // Gleaming forged silver pommel cap at tip of handle
  const pommelY = handleBaseY + handleLen + 0.012;
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.017, 0.025, 12), uruSideMat);
  pommel.position.set(0, pommelY, 0);
  pommel.castShadow = true;
  proceduralFallback.add(pommel);

  // Closed elongated oval brown leather wrist loop hanging neatly beneath the pommel (Photo 2!)
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0044, 8, 24), leatherMat);
  strap.scale.set(0.72, 1.48, 0.9);
  strap.position.set(0.036, pommelY - 0.044, 0);
  strap.rotation.z = -0.32;
  strap.castShadow = true;
  proceduralFallback.add(strap);

  // Seamlessly upgrade to the real Meshy-sculpted Nordic Uru Mjölnir GLB when loaded in the browser!
  const glbPromise = loadSculptedMjolnirTemplate();
  if (glbPromise) {
    void glbPromise
      .then((tpl) => {
        if (hammerPivot.userData?.disposed) return;
        const sculpted = tpl.clone(true);
        sculpted.name = 'MjolnirSculptedGlb';
        // Raw GLB has Uru head at (-0.036, +0.34, 0) and handle along -Y;
        // scale 0.43 + rotZ(PI) centers the Uru head at (0, 0, 0) with handle extending along +Y!
        const s = 0.43;
        sculpted.scale.setScalar(s);
        sculpted.rotation.z = Math.PI;
        sculpted.position.set(-0.036 * s, 0.34 * s, 0);

        // Preserve furniture raycasting objectId if mounted on the Living Room filing cabinet!
        let inheritedObjectId: string | undefined;
        let cur: THREE.Object3D | null = hammerPivot;
        while (cur && !inheritedObjectId) {
          inheritedObjectId = cur.userData?.objectId as string | undefined;
          cur = cur.parent;
        }
        if (inheritedObjectId) {
          sculpted.traverse((child) => {
            child.userData.objectId = inheritedObjectId;
          });
        }

        hammerPivot.add(sculpted);
        proceduralFallback.visible = false;
      })
      .catch(() => {
        // Keep high-craft procedural Mjölnir fallback if GLB unavailable
      });
  }

  return hammerPivot;
}

/**
 * Handheld Mjölnir oriented for Kandy's right hand grip:
 * origin sits at mid-handle grip, hammer head extends along -Y (so raising arm straight up
 * thrusts the engraved Uru hammer head high above Kandy's hand into the sky!).
 * Includes an emissive electric-blue lightning aura sub-mesh `'MjolnirElectricAura'`.
 */
export function buildMjolnirHandheldMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Mjolnir_Handheld';

  const hammer = buildMjolnirHammerAssembly();
  // Flip handle along +Y -> head along -Y, centered so grip midpoint sits at local (0, 0, 0)
  // In assembly, head is at y=0 and handle midpoint is at y = 0.053 + 0.018 + 0.1025 = +0.1735
  // When Kandy's arm hangs down (-Y along forearm), hand is at forearm y=-0.23.
  // Placing head at -Y (y = -0.22) means when arm points DOWN, head points forward/down;
  // when arm raises STRAIGHT UP (-PI around X), forearm -Y points STRAIGHT UP (+Y world),
  // thrusting Mjölnir's chunky Uru head heroically skyward!
  hammer.position.set(0, -0.21, 0);
  hammer.scale.setScalar(1.18);
  g.add(hammer);

  // Glowing electric-blue lightning aura wrapping the hammer head (illuminates during Thor storm!)
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const aura = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.165, 0.165), auraMat);
  aura.name = 'MjolnirElectricAura';
  aura.position.set(0, -0.21, 0);
  g.add(aura);

  // World-position marker right at the center of Mjölnir's Uru head for lightning bolt origin
  const headSocket = new THREE.Object3D();
  headSocket.name = 'MjolnirHeadSocket';
  headSocket.position.set(0, -0.21, 0);
  g.add(headSocket);

  return g;
}

/**
 * 3. Kandy's Siemens Stainless Fridge-Freezer Covered in Real Photos, Cards & Magnets
 *    (`photo_fridge_freezer`, 2x2 footprint = 1.0m x 1.0m):
 *    - Brushed stainless-steel 2-door Siemens freestanding fridge-freezer (`0.66m W x 0.62m D x 1.82m H`)
 *    - Actual perspective-rectified photo texture (`kandy_fridge_front.jpg`) across both doors
 *      showing "SIEMENS", "-20 04" green LED temp display, "Welcome to Japan, Kandy!", Spider-Man
 *      drawings, purple Spider-Man birthday card, black cat card, Polaroid, & solar system magnets!
 *    - Real 3D brushed-silver vertical door handles, glowing green LED temp accent, proud 3D
 *      overhanging memory cards & glossy black magnets, plus authentic rear black condenser panel
 *      and recessed lower compressor bay w/ motor & power cord!
 *    - Tucked cleanly inside 2x2 tile bounds (`min.z >= -0.415m`, `|x| <= 0.36m`) clearing all skirting!
 */
export function buildPhotoFridgeFreezerMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'PhotoFridgeFreezer_Mesh';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x9da1a4,
    roughness: 0.34,
    metalness: 0.44,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x6f7377,
    roughness: 0.42,
    metalness: 0.4,
  });
  const sealMat = new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.8 });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd0d4,
    roughness: 0.24,
    metalness: 0.68,
  });
  const rearBlackMat = new THREE.MeshStandardMaterial({ color: 0x2b2724, roughness: 0.88 });
  const rearBayMat = new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.48, metalness: 0.35 });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.42, metalness: 0.3 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xd0cec8, roughness: 0.72 });

  const fridgeTex = getFridgeFrontTexture();
  const frontPhotoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(fridgeTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.44,
    metalness: 0.08,
  });

  const bodyW = 0.66;
  const bodyD = 0.56;
  const doorD = 0.055;
  const totalH = 1.82;
  const zBack = -0.392; // Strictly clear of -0.4175m 2x2 wall skirting even with rear condenser & tray!
  const bodyCZ = zBack + bodyD / 2; // -0.112m
  const doorFaceZ = zBack + bodyD + doorD; // +0.223m

  // 4 black adjustable leveling feet
  for (const sx of [-bodyW * 0.42, bodyW * 0.42]) {
    for (const sz of [zBack + 0.06, zBack + bodyD - 0.04]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.026, 10), sealMat);
      foot.position.set(sx, 0.013, sz);
      root.add(foot);
    }
  }

  // Main brushed stainless-steel carcass
  const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, totalH - 0.026, bodyD), steelMat);
  body.position.set(0, 0.026 + (totalH - 0.026) / 2, bodyCZ);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // Horizontal dark magnetic rubber door gasket separating Freezer (top) & Fridge (bottom)
  const splitY = 1.13;
  const gasket = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.012, 0.022, doorD * 0.8), sealMat);
  gasket.position.set(0, splitY, zBack + bodyD + doorD * 0.4);
  root.add(gasket);

  // Lower Fridge Door (`y = 0.04 .. 1.12m`, height = 1.08m)
  const lowerH = 1.08;
  const lowerCY = 0.04 + lowerH / 2;
  const lowerDoor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.008, lowerH, doorD), steelMat);
  lowerDoor.position.set(0, lowerCY, zBack + bodyD + doorD / 2);
  lowerDoor.castShadow = true;
  lowerDoor.receiveShadow = true;
  root.add(lowerDoor);

  const lowerPhoto = new THREE.Mesh(
    makeUVPlane(bodyW - 0.014, lowerH - 0.012, FRIDGE_UVS.lower_door),
    frontPhotoMat
  );
  lowerPhoto.position.set(0, lowerCY, doorFaceZ + 0.003);
  lowerPhoto.receiveShadow = true;
  root.add(lowerPhoto);

  // Upper Freezer Door (`y = 1.142 .. 1.812m`, height = 0.67m)
  const upperH = 0.67;
  const upperCY = 1.142 + upperH / 2;
  const upperDoor = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.008, upperH, doorD), steelMat);
  upperDoor.position.set(0, upperCY, zBack + bodyD + doorD / 2);
  upperDoor.castShadow = true;
  upperDoor.receiveShadow = true;
  root.add(upperDoor);

  const upperPhoto = new THREE.Mesh(
    makeUVPlane(bodyW - 0.014, upperH - 0.012, FRIDGE_UVS.upper_door),
    frontPhotoMat
  );
  upperPhoto.position.set(0, upperCY, doorFaceZ + 0.003);
  upperPhoto.receiveShadow = true;
  root.add(upperPhoto);

  // Subtle glowing green Siemens digital temp display sheen over `-20 | 04` (transparent so real digits show!)
  const ledStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.028, 0.003),
    new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x84cc16,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.22,
      roughness: 0.2,
    })
  );
  ledStrip.position.set(-0.015, 1.786, doorFaceZ + 0.005);
  root.add(ledStrip);

  // Twin Left-Side Vertical Brushed-Stainless Door Handles (matching Front & Side Views of Photo 2!)
  const addVerticalHandle = (yCenter: number, spanH: number) => {
    const hx = -bodyW / 2 + 0.022;
    const hz = doorFaceZ + 0.038;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.02, spanH, 0.018), handleMat);
    grip.position.set(hx, yCenter, hz);
    grip.castShadow = true;
    root.add(grip);
    for (const sy of [-spanH / 2 + 0.018, spanH / 2 - 0.018]) {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.038), steelDarkMat);
      mount.position.set(hx, yCenter + sy, doorFaceZ + 0.019);
      root.add(mount);
    }
  };
  addVerticalHandle(1.26, 0.21); // Upper freezer handle near bottom-left of freezer door
  addVerticalHandle(0.99, 0.23); // Lower fridge handle near top-left of fridge door

  // Subtle overhanging right-edge card accents peeking just past the right door edge (matching Photo 2 silhouette!)
  const rightPeekTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.16, 0.004),
    new THREE.MeshStandardMaterial({ color: 0xddd2a8, roughness: 0.72 })
  );
  rightPeekTop.position.set(bodyW / 2 + 0.018, 1.24, doorFaceZ + 0.001);
  rightPeekTop.rotation.z = 0.24;
  const rightPeekBot = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.095, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.62 })
  );
  rightPeekBot.position.set(bodyW / 2 + 0.012, 0.11, doorFaceZ + 0.001);
  rightPeekBot.rotation.z = -0.14;
  root.add(rightPeekTop, rightPeekBot);

  // Authentic Back View (matching Photo 2 Back View: dark insulated backing + compressor bay + power cord!)
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.04, totalH - 0.34, 0.014), rearBlackMat);
  rearPanel.position.set(0, 0.32 + (totalH - 0.34) / 2, zBack - 0.004);
  root.add(rearPanel);

  // Lower metallic compressor recess housing black motor & coiled power cord
  const bay = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.06, 0.24, 0.016), rearBayMat);
  bay.position.set(0, 0.16, zBack - 0.002);
  const compressor = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.13, 14), motorMat);
  compressor.position.set(0.02, 0.12, zBack + 0.062);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.02), cordMat);
  tray.position.set(0.02, 0.22, zBack - 0.005);
  root.add(bay, compressor, tray);

  return root;
}
