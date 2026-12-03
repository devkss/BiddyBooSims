import * as THREE from 'three';
import familyMosaicWallUrl from '../../assets/family_mosaic_wall.jpg';
import kandyFrontDoorSignUrl from '../../assets/kandy_front_door_sign.jpg';
import marvelSofaWallAtlasUrl from '../../assets/marvel_sofa_wall_atlas.jpg';
import mumDadPortraitUrl from '../../assets/mum_dad_portrait.jpg';
import petGalleryAtlasUrl from '../../assets/pet_gallery_atlas.jpg';
import stairCornerCardsAtlasUrl from '../../assets/stair_corner_cards_atlas.jpg';
import stairCornerComicsAtlasUrl from '../../assets/stair_corner_comics_atlas.jpg';
import stairwellLeibovitzUrl from '../../assets/stairwell_leibovitz_poster.jpg';
import stairwellSepiaUrl from '../../assets/stairwell_sepia_canvas.jpg';
import {
  FLOOR_HEIGHT,
  LIVING_CHIMNEY_BREAST,
  TILE_SIZE,
  WALL_CUTAWAY_HEIGHT,
  WALL_HEIGHT,
  WALL_THICKNESS,
} from '../../config/houseLayout';
import { buildCatKeyHoldersAssembly } from '../models/catKeyHolders';
import {
  buildStairCornerDividerWall,
  buildStairCornerNorthWall,
} from '../models/stairCornerDisplay';
import {
  disableMicroPropShadows,
  loadSharedPhotoTexture,
  texMapProps,
} from '../resourceManager';

/** Loads the KANDY cross-stitch front-door sign texture as an external Vite asset. */
export function loadKandyFrontDoorSignTexture(): THREE.Texture | null {
  return loadSharedPhotoTexture(kandyFrontDoorSignUrl, {
    width: 1024,
    height: 512,
    fallbackColor: '#f4f3ee',
  });
}

function makeUvPlane(w: number, h: number, uv: readonly [number, number, number, number]): THREE.PlaneGeometry {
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

/**
 * Downstairs North Living Room Pet Photo Gallery (10 canvases + black-framed portrait),
 * NE white UK light switch, and Black & White Sunglasses Cat Key Holders & Hanging Keys.
 */
export function buildNorthLivingPetGallery(): THREE.Group {
  const galleryTex = loadSharedPhotoTexture(petGalleryAtlasUrl, {
    width: 1024,
    height: 1024,
    fallbackColor: '#e6dfd3',
  });
  const galleryGroup = new THREE.Group();
  galleryGroup.name = 'LivingRoom_FrontDoorPetGallery';
  const wallFrontZ = WALL_THICKNESS / 2; // +0.07m inner face facing South (+Z)

  const galleryPhotoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(galleryTex, true),
    emissive: 0xffffff,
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
    uv: [number, number, number, number];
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

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(backingW, backingH, depth),
      item.blackFrame ? blackFrameMat : canvasSideMat
    );
    backing.position.set(item.cx, cy, wallFrontZ + depth / 2 + 0.002);
    backing.castShadow = true;
    backing.receiveShadow = true;
    galleryGroup.add(backing);

    const photoPlane = new THREE.Mesh(makeUvPlane(item.w, item.h, item.uv), galleryPhotoMat);
    photoPlane.position.set(item.cx, cy, wallFrontZ + depth + 0.004);
    photoPlane.receiveShadow = true;
    galleryGroup.add(photoPlane);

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

  // White UK light switch beside the front door corner
  const switchMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.35 });
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.012), switchMat);
  switchPlate.position.set(12.16, 1.24, wallFrontZ + 0.006);
  const switchRocker = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.032, 0.016), switchMat);
  switchRocker.position.set(12.16, 1.24, wallFrontZ + 0.01);
  galleryGroup.add(switchPlate, switchRocker);

  // Pair of glossy Black & White Sunglasses Cat Key Holders & Hanging Keys beneath NE switch
  const catKeyHolders = buildCatKeyHoldersAssembly();
  catKeyHolders.position.set(12.16, 1.11, wallFrontZ);
  disableMicroPropShadows(catKeyHolders);
  galleryGroup.add(catKeyHolders);

  return galleryGroup;
}

/**
 * Builds both walls of the Downstairs Stair Corner Marvel Shrine using async Vite static atlases.
 */
export function buildStairCornerShrineWalls(): {
  dividerWall: THREE.Group;
  northWall: THREE.Group;
} {
  const atlases = {
    comicsTex: loadSharedPhotoTexture(stairCornerComicsAtlasUrl, {
      width: 1024,
      height: 1024,
      fallbackColor: '#202124',
    }),
    cardsTex: loadSharedPhotoTexture(stairCornerCardsAtlasUrl, {
      width: 1024,
      height: 1024,
      fallbackColor: '#151619',
    }),
  };
  const dividerWall = buildStairCornerDividerWall(atlases);
  const northWall = buildStairCornerNorthWall(atlases);
  disableMicroPropShadows(dividerWall);
  disableMicroPropShadows(northWall);
  return { dividerWall, northWall };
}

/**
 * Downstairs South Living Room Wall: Projecting white chimney breast + cutaway stub,
 * 31-Photo Family Mosaic mounted on chimney front face, and 17-Piece Marvel Comic Gallery!
 */
export function buildSouthLivingChimneyAndGalleries(wallZ1Tiles: number): {
  fullDecor: THREE.Group;
  cutawayStub: THREE.Mesh;
} {
  const fullDecor = new THREE.Group();
  fullDecor.name = 'LivingRoom_SouthWallDecor';

  const wallInnerZ = wallZ1Tiles * TILE_SIZE - WALL_THICKNESS / 2; // 6.93m (-Z face into Living Room)
  const cb = LIVING_CHIMNEY_BREAST;
  const chimneyXMin = cb.x * TILE_SIZE - WALL_THICKNESS / 2; // 9.43m
  const chimneyXMax = (cb.x + cb.w) * TILE_SIZE + WALL_THICKNESS / 2; // 11.07m
  const chimneyW = chimneyXMax - chimneyXMin; // 1.64m
  const chimneyCX = (chimneyXMin + chimneyXMax) / 2; // 10.25m
  const chimneyFrontZ = cb.z * TILE_SIZE - WALL_THICKNESS / 2; // 6.43m
  const chimneyBackZ = wallZ1Tiles * TILE_SIZE - 0.01; // 6.99m
  const chimneyD = chimneyBackZ - chimneyFrontZ; // 0.56m
  const chimneyCZ = (chimneyFrontZ + chimneyBackZ) / 2; // 6.71m

  const chimneyWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfdfdfc,
    roughness: 0.84,
    metalness: 0.02,
  });
  const chimneySkirtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
  });

  const chimneyGroup = new THREE.Group();
  chimneyGroup.name = 'LivingRoom_SouthWallChimneyBreast';

  const chimneyBody = new THREE.Mesh(
    new THREE.BoxGeometry(chimneyW, WALL_HEIGHT, chimneyD),
    chimneyWhiteMat
  );
  chimneyBody.position.set(chimneyCX, WALL_HEIGHT / 2, chimneyCZ);
  chimneyBody.castShadow = true;
  chimneyBody.receiveShadow = true;
  chimneyGroup.add(chimneyBody);

  const skirtFrontZ = chimneyFrontZ - 0.0125;
  const skirtBackZ = wallInnerZ - 0.005;
  const skirtD = skirtBackZ - skirtFrontZ;
  const chimneySkirt = new THREE.Mesh(
    new THREE.BoxGeometry(chimneyW + 0.025, 0.11, skirtD),
    chimneySkirtMat
  );
  chimneySkirt.position.set(chimneyCX, 0.055, (skirtFrontZ + skirtBackZ) / 2);
  chimneySkirt.castShadow = true;
  chimneySkirt.receiveShadow = true;
  chimneyGroup.add(chimneySkirt);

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

  fullDecor.add(chimneyGroup);

  const cutawayStub = new THREE.Mesh(
    new THREE.BoxGeometry(chimneyW, WALL_CUTAWAY_HEIGHT, chimneyD),
    chimneyWhiteMat
  );
  cutawayStub.position.set(chimneyCX, WALL_CUTAWAY_HEIGHT / 2, chimneyCZ);
  cutawayStub.castShadow = true;
  cutawayStub.receiveShadow = true;

  // 31-Photo Family Mosaic on chimney front face (`z = 6.43m`)
  const mosaicTex = loadSharedPhotoTexture(familyMosaicWallUrl, {
    width: 1024,
    height: 1024,
    fallbackColor: '#e6dfd3',
  });
  const mosaicW = 1.5;
  const mosaicH = 1.59;

  const mosaicGroup = new THREE.Group();
  mosaicGroup.name = 'LivingRoom_SouthWallFamilyMosaic';
  mosaicGroup.position.set(chimneyCX, 1.72, chimneyFrontZ);
  mosaicGroup.rotation.y = Math.PI;

  const mosaicPhotoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(mosaicTex, true),
    emissive: 0xffffff,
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
    // Row 3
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
    // Row 6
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

    const photoPlane = new THREE.Mesh(makeUvPlane(w, h, [u0, v0, u1, v1]), mosaicPhotoMat);
    photoPlane.position.set(cx, cy, depth + 0.004);
    photoPlane.receiveShadow = true;
    mosaicGroup.add(photoPlane);
  }
  fullDecor.add(mosaicGroup);

  // 17-Piece Marvel Thor & Daredevil Comic Wall above the Navy 3-Seater Sofa
  const marvelTex = loadSharedPhotoTexture(marvelSofaWallAtlasUrl, {
    width: 1024,
    height: 1024,
    fallbackColor: '#e6dfd3',
  });
  const marvelW = 3.22;
  const marvelH = 1.54;

  const marvelGroup = new THREE.Group();
  marvelGroup.name = 'LivingRoom_SouthWallMarvelComicGallery';
  marvelGroup.position.set(7.46, 1.66, wallInnerZ);
  marvelGroup.rotation.y = Math.PI;

  const marvelPhotoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(marvelTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.52,
    metalness: 0.02,
  });
  const marvelSlabPhotoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(marvelTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
    roughness: 0.18,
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
    { nx: 0.3234, ny: 0.3025, nw: 0.3545, nh: 0.4885, uv: [0.00977, 0.72852, 0.41211, 0.99023] },
    { nx: 0.5344, ny: 0.7733, nw: 0.2657, nh: 0.4309, uv: [0.43164, 0.77148, 0.71875, 0.99023] },
    { nx: 0.8382, ny: 0.7396, nw: 0.3104, nh: 0.5141, uv: [0.73828, 0.79492, 0.98828, 0.99023] },
    { nx: 0.1099, ny: 0.7528, nw: 0.2186, nh: 0.3043, uv: [0.00977, 0.53906, 0.26953, 0.70898] },
    { nx: 0.5827, ny: 0.2757, nw: 0.1341, nh: 0.4271, uv: [0.28906, 0.42383, 0.48047, 0.70898] },
    { nx: 0.3122, ny: 0.6851, nw: 0.0749, nh: 0.2379, uv: [0.5, 0.54297, 0.64062, 0.75195], slab: true },
    { nx: 0.6969, ny: 0.2852, nw: 0.0664, nh: 0.2289, uv: [0.66016, 0.54297, 0.80078, 0.75195], slab: true },
    { nx: 0.7811, ny: 0.363, nw: 0.0646, nh: 0.211, uv: [0.82031, 0.5293, 0.98438, 0.77539] },
    { nx: 0.8524, ny: 0.2581, nw: 0.0622, nh: 0.2136, uv: [0.00977, 0.28125, 0.16602, 0.51953] },
    { nx: 0.9312, ny: 0.3738, nw: 0.0628, nh: 0.1394, uv: [0.18555, 0.24219, 0.3418, 0.4043] },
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

    const photoPlane = new THREE.Mesh(
      makeUvPlane(w, h, p.uv),
      p.slab ? marvelSlabPhotoMat : marvelPhotoMat
    );
    photoPlane.position.set(cx, cy, depth + 0.004);
    photoPlane.receiveShadow = true;
    marvelGroup.add(photoPlane);
  }
  fullDecor.add(marvelGroup);

  return { fullDecor, cutawayStub };
}

/**
 * Upstairs Bathroom South-wall chrome toilet roll holder & plump loo roll.
 */
export function buildBathroomToiletRollHolder(wallZ1Tiles: number): THREE.Group {
  const holderGroup = new THREE.Group();
  const wallInnerZ = wallZ1Tiles * TILE_SIZE - WALL_THICKNESS / 2;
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

  disableMicroPropShadows(holderGroup);
  return holderGroup;
}

/**
 * Stairwell art prints mounted on the East stairwell face of the Bathroom divider wall
 * (framed Annie Leibovitz Keith Haring poster + borderless vintage sepia canvas).
 */
export function buildStairwellArtPrints(bathDividerX1Tiles: number): THREE.Group {
  const wallEastX = bathDividerX1Tiles * TILE_SIZE + WALL_THICKNESS / 2;
  const stairMidZ = 0.515;
  const sepiaTex = loadSharedPhotoTexture(stairwellSepiaUrl, {
    width: 512,
    height: 1024,
    fallbackColor: '#c7b8a3',
  });
  const leibovitzTex = loadSharedPhotoTexture(stairwellLeibovitzUrl, {
    width: 512,
    height: 1024,
    fallbackColor: '#242220',
  });

  const stairArtGroup = new THREE.Group();
  stairArtGroup.name = 'Stairwell_BackOfBathroomArtPrints';
  stairArtGroup.position.set(wallEastX, FLOOR_HEIGHT, stairMidZ);
  stairArtGroup.rotation.y = Math.PI / 2;

  const posterW = 0.62;
  const posterH = 0.8;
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
    ...texMapProps(leibovitzTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
    roughness: 0.28,
    metalness: 0.04,
  });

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

  const sepiaW = 0.56;
  const sepiaH = 0.81;
  const sepiaDepth = 0.028;
  const sepiaY = 1.88;

  const sepiaSideMat = new THREE.MeshStandardMaterial({ color: 0xb7a690, roughness: 0.8 });
  const sepiaFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(sepiaTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.62,
    metalness: 0.02,
  });

  const sepiaBox = new THREE.Mesh(new THREE.BoxGeometry(sepiaW, sepiaH, sepiaDepth), sepiaSideMat);
  sepiaBox.position.set(0, sepiaY, sepiaDepth / 2 + 0.002);
  sepiaBox.castShadow = true;
  sepiaBox.receiveShadow = true;
  stairArtGroup.add(sepiaBox);

  const sepiaPlane = new THREE.Mesh(new THREE.PlaneGeometry(sepiaW, sepiaH), sepiaFaceMat);
  sepiaPlane.position.set(0, sepiaY, sepiaDepth + 0.004);
  sepiaPlane.receiveShadow = true;
  stairArtGroup.add(sepiaPlane);

  return stairArtGroup;
}

/**
 * Master Bedroom South-wall floating shelves & Mum and Dad sepia canvas portrait.
 */
export function buildMasterBedroomSouthAlcove(wallZ1Tiles: number): THREE.Group {
  const wallInnerZ = wallZ1Tiles * TILE_SIZE - WALL_THICKNESS / 2;
  const alcoveCenterX = 10.5;
  const spanW = 2.0;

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

  const shelfD = 0.24;
  for (const sy of [1.38, 1.66]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.044, shelfD), shelfMat);
    shelf.position.set(alcoveCenterX, FLOOR_HEIGHT + sy, wallInnerZ - shelfD / 2);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    alcoveGroup.add(shelf);

    const underTrim = new THREE.Mesh(new THREE.BoxGeometry(spanW - 0.02, 0.055, 0.024), shelfLipMat);
    underTrim.position.set(alcoveCenterX, FLOOR_HEIGHT + sy - 0.045, wallInnerZ - 0.012);
    alcoveGroup.add(underTrim);
  }

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.08, 0.07, 0.09), shelfMat);
  cornice.position.set(alcoveCenterX, FLOOR_HEIGHT + 2.66, wallInnerZ - 0.045);
  alcoveGroup.add(cornice);

  const portraitW = 1.12;
  const portraitH = 0.8;
  const portraitD = 0.032;
  const portraitTex = loadSharedPhotoTexture(mumDadPortraitUrl, {
    width: 1024,
    height: 512,
    fallbackColor: '#c8beb4',
  });
  const canvasEdgeMat = new THREE.MeshStandardMaterial({ color: 0x8d7b71, roughness: 0.8 });
  const portraitFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(portraitTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    roughness: 0.58,
    metalness: 0.02,
  });

  const portraitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(portraitW, portraitH, portraitD),
    [canvasEdgeMat, canvasEdgeMat, canvasEdgeMat, canvasEdgeMat, canvasEdgeMat, portraitFaceMat]
  );
  portraitMesh.position.set(
    alcoveCenterX,
    FLOOR_HEIGHT + 1.682 + portraitH / 2,
    wallInnerZ - 0.05
  );
  portraitMesh.castShadow = true;
  portraitMesh.receiveShadow = true;
  alcoveGroup.add(portraitMesh);

  return alcoveGroup;
}
