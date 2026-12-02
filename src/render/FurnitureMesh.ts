import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FURNITURE_ASSET_MANIFEST } from '../config/assetManifest';
import { TILE_SIZE } from '../config/houseLayout';
import type { PlacedObject } from '../sim/WorldRegistry';
import { buildBakersRackMesh } from './models/bakersRack';
import {
  buildBambuP2SPrinterMesh,
  buildBambuSpoolMesh,
} from './models/bambuPrinter';
import {
  buildDysonFanMesh,
  buildTerracottaPotMesh,
} from './models/livingRoomAccents';
import {
  buildMarvelHeroDresserMesh,
  buildMjolnirFilingCabinetMesh,
  buildPhotoFridgeFreezerMesh,
} from './models/marvelCollectorFurniture';
import {
  buildAlcoveMakerShelvesMesh,
  buildMakerPegboardMesh,
} from './models/makerAlcove';
import { buildMarvelBakersRackMesh } from './models/marvelBakersRack';
import {
  buildBathroomBathShowerMesh,
  buildBathroomRadiatorMesh,
  buildBathroomSinkVanityMesh,
  buildBathroomToiletMesh,
} from './models/bathroomSuite';
import {
  buildBedroomTwinShelvesMesh,
  buildMasterDoubleBedMesh,
  buildWhiteClosedWardrobeMesh,
  buildWhiteOpenWardrobeMesh,
} from './models/bedroomSuite';
import {
  buildKitchenCookerRunMesh,
  buildKitchenRightReturnMesh,
  buildKitchenSinkWasherRunMesh,
} from './models/fittedKitchen';
import { buildOakWhiteDresserMesh } from './models/oakWhiteDresser';
import { buildWickerRainbowDrawerMesh } from './models/wickerRainbowDrawer';
import { buildWroughtIronCoffeeTableMesh } from './models/wroughtIronCoffeeTable';

const gltfLoader = new GLTFLoader();

function mat(color: number, roughness = 0.72, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x = 0,
  y = h / 2,
  z = 0,
  roughness = 0.72
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, roughness));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(
  rTop: number,
  rBot: number,
  h: number,
  color: number,
  x = 0,
  y = h / 2,
  z = 0,
  segs = 14
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat(color, 0.65));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Builds high-craft stylized cartoon dollhouse furniture meshes aligned precisely
 * around local origin (0, 0, 0) matching each SmartObjectDef's tile footprint.
 */
export function buildStylizedFurnitureMesh(
  defId: string,
  wTiles: number,
  hTiles: number,
  colorHex?: number
): THREE.Group {
  const g = new THREE.Group();
  const w = wTiles * TILE_SIZE;
  const d = hTiles * TILE_SIZE;

  switch (defId) {
    case 'coffee_table': {
      // Warm oak coffee table with legs, lower shelf, ceramic mug & TV remote!
      const top = box(w - 0.08, 0.07, d - 0.08, 0xc98c4b, 0, 0.41, 0, 0.6);
      const shelf = box(w - 0.22, 0.04, d - 0.22, 0xb07539, 0, 0.16, 0, 0.68);
      g.add(top, shelf);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          g.add(box(0.08, 0.4, 0.08, 0x8a5628, sx * (w / 2 - 0.12), 0.2, sz * (d / 2 - 0.12)));
        }
      }
      // Signature knockable coffee mug + TV remote
      g.add(cyl(0.055, 0.048, 0.1, 0xfef3c7, -0.32, 0.495, -0.1));
      g.add(box(0.18, 0.025, 0.06, 0x262b36, 0.28, 0.455, 0.08, 0.4));
      break;
    }

    case 'navy_sofa': {
      // Cosy plush navy sofa facing North (-Z), sized so back (+Z <= 0.415m) & sides (|x| <= 1.16m)
      // sit dead-flush against both the South wall skirting and adjacent white chimney breast!
      const navy = 0x2a456b;
      const navyLight = 0x375887;
      const sofaW = w - 0.18; // 2.32m -> ±1.16m cleanly clears adjacent chimney breast skirting!
      const sofaD = d - 0.13; // 0.87m
      const zOff = -0.022; // Shifts back edge from +0.46m to +0.413m (< +0.4175m South skirting!)
      g.add(box(sofaW, 0.34, sofaD, navy, 0, 0.22, zOff, 0.85)); // base
      g.add(box(sofaW - 0.06, 0.56, 0.24, navy, 0, 0.58, zOff + sofaD / 2 - 0.12, 0.85)); // backrest at +Z
      // Armrests
      g.add(box(0.22, 0.48, sofaD, navy, -sofaW / 2 + 0.11, 0.44, zOff, 0.85));
      g.add(box(0.22, 0.48, sofaD, navy, sofaW / 2 - 0.11, 0.44, zOff, 0.85));
      // 3 plush seat cushions
      const cushW = (sofaW - 0.48) / 3;
      for (let i = -1; i <= 1; i++) {
        g.add(box(cushW - 0.03, 0.14, sofaD - 0.28, navyLight, i * cushW, 0.42, zOff - 0.07, 0.9));
      }
      // Accent mustard & cream throw pillows
      const p1 = box(0.3, 0.28, 0.12, 0xf5b942, -sofaW / 2 + 0.42, 0.62, zOff + sofaD / 2 - 0.28, 0.9);
      p1.rotation.z = 0.16;
      const p2 = box(0.3, 0.28, 0.12, 0xf6ebd4, sofaW / 2 - 0.42, 0.62, zOff + sofaD / 2 - 0.28, 0.9);
      p2.rotation.z = -0.14;
      g.add(p1, p2);
      // Wooden stub feet
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          g.add(cyl(0.04, 0.03, 0.08, 0x5c3a1f, sx * (sofaW / 2 - 0.12), 0.04, zOff + sz * (sofaD / 2 - 0.11)));
        }
      }
      break;
    }

    case 'navy_armchair': {
      // Chunky navy armchair facing East (+X), matching sofa depth (0.87m) & offset cleanly clear of West wall skirting!
      const navy = 0x2a456b;
      const navyLight = 0x3b5d8f;
      const chairD = w - 0.13; // 0.87m front-to-back depth along X
      const chairW = d - 0.08; // 0.92m side-to-side width along Z
      const xOff = 0.022; // Shifts back edge to -0.413m (strictly clear of -0.4175m West skirting!)
      g.add(box(chairD, 0.34, chairW, navy, xOff, 0.22, 0, 0.85));
      g.add(box(0.22, 0.54, chairW - 0.02, navy, xOff - chairD / 2 + 0.11, 0.56, 0, 0.85)); // backrest at -X
      g.add(box(chairD - 0.02, 0.46, 0.18, navy, xOff, 0.43, -chairW / 2 + 0.09, 0.85));
      g.add(box(chairD - 0.02, 0.46, 0.18, navy, xOff, 0.43, chairW / 2 - 0.09, 0.85));
      g.add(box(chairD - 0.24, 0.14, chairW - 0.38, navyLight, xOff + 0.09, 0.42, 0, 0.9));
      break;
    }

    case 'tv_console': {
      // Media cabinet + large flat-screen TV with colourful show screen
      g.add(box(w - 0.1, 0.46, d - 0.35, 0x5e422b, 0, 0.27, -0.1, 0.68));
      g.add(box(w - 0.22, 0.18, d - 0.3, 0x7c5838, 0, 0.27, -0.06, 0.72));
      // TV pedestal + wide bezel
      g.add(box(0.45, 0.08, 0.22, 0x1e2430, 0, 0.54, -0.12, 0.35));
      g.add(box(1.56, 0.92, 0.08, 0x1a1f29, 0, 1.06, -0.16, 0.3));
      // Glowing lively TV screen
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.44, 0.8),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x1d4ed8,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        })
      );
      screen.position.set(0, 1.06, -0.11);
      g.add(screen);
      break;
    }

    case 'wicker_sideboard': {
      // Wicker sideboard with hideable baskets + 4-stage warm dimmer lamp!
      g.add(box(w - 0.12, 0.78, d - 0.1, 0xc99c63, 0, 0.39, 0, 0.85));
      // 3 woven wicker baskets peeking out on -X side
      for (let i = -1; i <= 1; i++) {
        g.add(box(0.42, 0.24, 0.38, 0xa8763e, -0.25, 0.24, i * 0.44, 0.92));
      }
      // Warm table dimmer lamp on top
      g.add(cyl(0.08, 0.11, 0.24, 0xd4a373, 0, 0.9, 0.32));
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 0.24, 16),
        new THREE.MeshStandardMaterial({
          color: 0xfff3d1,
          emissive: 0xffc86b,
          emissiveIntensity: 0.5,
          roughness: 0.6,
        })
      );
      shade.position.set(0, 1.12, 0.32);
      g.add(shade);
      break;
    }

    case 'pc_desk': {
      // Kandy's PC coding/gaming desk + monitor + office chair
      g.add(box(w - 0.08, 0.07, d - 0.25, 0x8f623c, 0, 0.72, 0.08, 0.65));
      g.add(box(0.08, 0.72, d - 0.32, 0x334155, -w / 2 + 0.1, 0.36, 0.08));
      g.add(box(0.08, 0.72, d - 0.32, 0x334155, w / 2 - 0.1, 0.36, 0.08));
      // Monitor & keyboard
      g.add(box(0.64, 0.4, 0.05, 0x1e293b, 0, 1.02, 0.22, 0.35));
      const monScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.32),
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.55,
        })
      );
      monScreen.position.set(0, 1.02, 0.19);
      monScreen.rotation.y = Math.PI;
      g.add(monScreen);
      g.add(box(0.36, 0.03, 0.14, 0x334155, 0, 0.77, -0.02));
      // Swivel office chair tucked in front
      g.add(cyl(0.04, 0.2, 0.4, 0x1e293b, 0, 0.2, -0.32));
      g.add(box(0.42, 0.08, 0.4, 0x334155, 0, 0.42, -0.32));
      g.add(box(0.4, 0.45, 0.08, 0x334155, 0, 0.65, -0.5));
      break;
    }

    case 'kitchen_counter': {
      // Cream cabinetry, butcher-block worktop, hob rings, sink, coffee machine & kettle!
      g.add(box(w - 0.06, 0.84, d - 0.14, 0xefe7da, 0, 0.42, -0.04, 0.78));
      g.add(box(w - 0.02, 0.07, d - 0.08, 0xc58d53, 0, 0.87, -0.02, 0.55));
      // Hob stovetop
      g.add(box(0.76, 0.03, 0.58, 0x1f2937, -0.75, 0.91, -0.05, 0.3));
      // Metallic sink basin
      g.add(box(0.68, 0.04, 0.52, 0x94a3b8, 0.72, 0.9, -0.05, 0.25));
      // Coffee maker & red kettle
      g.add(box(0.26, 0.34, 0.26, 0x262b36, 0.12, 1.08, -0.15, 0.4));
      g.add(cyl(0.09, 0.12, 0.22, 0xdc2626, -0.22, 1.02, -0.15));
      break;
    }

    case 'fridge': {
      // Chunky retro mint/silver fridge (cats can hop on top in Phase 2!)
      g.add(box(w - 0.12, 1.82, d - 0.14, 0xe2e8f0, 0, 0.91, 0, 0.35));
      g.add(box(0.05, 0.52, 0.06, 0x64748b, w / 2 - 0.04, 1.32, 0.22, 0.3));
      g.add(box(0.05, 0.44, 0.06, 0x64748b, w / 2 - 0.04, 0.56, 0.22, 0.3));
      // Colourful fridge magnets
      g.add(box(0.03, 0.08, 0.08, 0xf59e0b, w / 2 - 0.05, 1.5, -0.12));
      g.add(box(0.03, 0.08, 0.08, 0xef4444, w / 2 - 0.05, 1.36, -0.22));
      break;
    }

    case 'pedal_bin': {
      g.add(cyl(0.19, 0.17, 0.54, 0x94a3b8, 0, 0.27, 0));
      g.add(cyl(0.2, 0.2, 0.05, 0x334155, 0, 0.55, 0));
      break;
    }

    case 'pet_bowls': {
      // Royal mat + 2 ceramic bowls (gold trim for Queen Rani & cats!)
      g.add(box(w - 0.12, 0.03, d - 0.08, 0x60a5fa, 0, 0.015, 0, 0.9));
      g.add(cyl(0.14, 0.16, 0.09, 0xf5b942, -0.22, 0.06, 0));
      g.add(cyl(0.11, 0.11, 0.02, 0x7c3f1d, -0.22, 0.1, 0)); // food kibble
      g.add(cyl(0.14, 0.16, 0.09, 0x38bdf8, 0.22, 0.06, 0));
      g.add(cyl(0.11, 0.11, 0.02, 0xbae6fd, 0.22, 0.1, 0)); // water
      break;
    }

    case 'milo_corner': {
      // Milo's kitchen pee mat (left) + turquoise bone-emblem food bowl (right)!
      g.add(box(0.46, 0.02, d - 0.08, 0xe0f2fe, -0.22, 0.01, 0, 0.92));
      g.add(box(0.38, 0.022, d - 0.16, 0xf8fafc, -0.22, 0.014, 0, 0.95));
      g.add(cyl(0.14, 0.16, 0.085, 0x14b8a6, 0.24, 0.055, 0)); // turquoise bowl
      g.add(cyl(0.11, 0.11, 0.02, 0x78350f, 0.24, 0.095, 0)); // dog kibble
      g.add(box(0.08, 0.03, 0.03, 0xf8fafc, 0.37, 0.055, 0)); // bone emblem
      break;
    }

    case 'milo_blanket': {
      // Cosy sky-blue plaid blanket + lime-yellow ball + favourite brown teddy bear!
      g.add(box(w - 0.12, 0.045, d - 0.12, 0x7dd3fc, 0, 0.022, 0, 0.95));
      // Subtle plaid cross-stripes
      g.add(box(w - 0.12, 0.05, 0.09, 0x38bdf8, 0, 0.025, -0.18, 0.95));
      g.add(box(w - 0.12, 0.05, 0.09, 0x38bdf8, 0, 0.025, 0.18, 0.95));
      g.add(box(0.09, 0.05, d - 0.12, 0xbae6fd, -0.18, 0.025, 0, 0.95));
      g.add(box(0.09, 0.05, d - 0.12, 0xbae6fd, 0.18, 0.025, 0, 0.95));
      // Milo's lime-yellow tennis/rubber ball!
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 12, 12),
        mat(0xbef264, 0.45)
      );
      ball.position.set(0.28, 0.11, -0.24);
      ball.castShadow = true;
      g.add(ball);
      // Milo's scruffy brown teddy bear!
      const teddyBody = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        mat(0x8b5a2b, 0.92)
      );
      teddyBody.position.set(-0.26, 0.11, 0.2);
      teddyBody.scale.set(0.95, 0.78, 1.15);
      teddyBody.castShadow = true;
      const teddyHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 10),
        mat(0x9a6534, 0.92)
      );
      teddyHead.position.set(-0.26, 0.16, 0.29);
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mat(0x7c4d25, 0.92));
      earL.position.set(-0.31, 0.21, 0.29);
      const earR = earL.clone();
      earR.position.x = -0.21;
      g.add(teddyBody, teddyHead, earL, earR);
      break;
    }

    case 'kitchen_table': {
      g.add(box(w - 0.1, 0.07, d - 0.1, 0xd4a373, 0, 0.72, 0, 0.6));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          g.add(cyl(0.04, 0.035, 0.71, 0xf8fafc, sx * (w / 2 - 0.16), 0.355, sz * (d / 2 - 0.16)));
        }
      }
      // Fruit bowl centerpiece
      g.add(cyl(0.15, 0.09, 0.09, 0xfef08a, 0, 0.79, 0));
      break;
    }

    case 'double_bed': {
      g.add(buildMasterDoubleBedMesh(wTiles, hTiles));
      break;
    }

    case 'white_closed_wardrobe': {
      g.add(buildWhiteClosedWardrobeMesh(wTiles, hTiles));
      break;
    }

    case 'white_open_wardrobe': {
      g.add(buildWhiteOpenWardrobeMesh(wTiles, hTiles));
      break;
    }

    case 'bedroom_twin_shelves': {
      g.add(buildBedroomTwinShelvesMesh(wTiles, hTiles));
      break;
    }

    case 'bedside_table': {
      g.add(box(w - 0.2, 0.54, d - 0.2, 0x8f623c, 0, 0.27, 0, 0.7));
      g.add(cyl(0.08, 0.1, 0.2, 0xe2e8f0, 0, 0.64, 0));
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.2, 0.22, 16),
        new THREE.MeshStandardMaterial({
          color: 0xfff5d6,
          emissive: 0xffcc70,
          emissiveIntensity: 0.45,
        })
      );
      shade.position.set(0, 0.84, 0);
      g.add(shade);
      break;
    }

    case 'wardrobe': {
      g.add(box(w - 0.1, 1.98, d - 0.16, 0x9c6e46, 0, 0.99, 0, 0.72));
      // Double doors trim & brass handles
      g.add(box(0.03, 1.85, 0.04, 0x6b4728, 0, 0.98, -d / 2 + 0.07));
      g.add(cyl(0.02, 0.02, 0.16, 0xf5b942, -0.1, 1.0, -d / 2 + 0.06));
      g.add(cyl(0.02, 0.02, 0.16, 0xf5b942, 0.1, 1.0, -d / 2 + 0.06));
      break;
    }

    case 'royal_pet_bed': {
      // Plush velvet magenta/gold pet cushion worthy of Queen Rani!
      g.add(cyl(0.42, 0.46, 0.16, 0x9d174d, 0, 0.08, 0, 20));
      g.add(cyl(0.32, 0.34, 0.12, 0xfde68a, 0, 0.12, 0, 20));
      break;
    }

    case 'bathtub': {
      g.add(buildBathroomBathShowerMesh(wTiles, hTiles));
      break;
    }

    case 'bathroom_sink': {
      g.add(buildBathroomSinkVanityMesh(wTiles, hTiles));
      break;
    }

    case 'toilet': {
      g.add(buildBathroomToiletMesh(wTiles, hTiles));
      break;
    }

    case 'bathroom_radiator': {
      g.add(buildBathroomRadiatorMesh(wTiles, hTiles));
      break;
    }

    case 'bookcase': {
      // Warm oak bookcase filled with colourful novels & 1970s comic volumes!
      g.add(box(w - 0.08, 1.72, d - 0.1, 0x8f623c, 0, 0.86, -0.02, 0.72));
      const bookColors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x16a34a, 0x9333ea, 0xea580c];
      for (let shelf = 0; shelf < 4; shelf++) {
        const sy = 0.24 + shelf * 0.39;
        g.add(box(w - 0.14, 0.04, d - 0.06, 0x6f492a, 0, sy - 0.13, 0.02, 0.75));
        for (let b = 0; b < 7; b++) {
          const bx = -w / 2 + 0.18 + b * 0.185;
          const bh = 0.22 + ((shelf + b) % 3) * 0.03;
          g.add(
            box(
              0.12,
              bh,
              0.24,
              bookColors[(shelf * 3 + b) % bookColors.length],
              bx,
              sy - 0.11 + bh / 2,
              0.04,
              0.78
            )
          );
        }
      }
      break;
    }

    case 'cat_tree': {
      // Multi-tier sisal cat tower with cosy plush perch & hanging pom-pom!
      g.add(box(w - 0.12, 0.08, d - 0.12, 0xe7d8c5, 0, 0.04, 0, 0.92));
      g.add(cyl(0.08, 0.08, 0.65, 0xc9a371, -0.22, 0.36, -0.15)); // sisal post 1
      g.add(cyl(0.08, 0.08, 1.12, 0xc9a371, 0.16, 0.6, 0.12)); // sisal post 2
      // Mid platform
      g.add(box(0.54, 0.07, 0.46, 0xe7d8c5, -0.18, 0.7, -0.1, 0.92));
      // Top royal plush cat perch
      g.add(cyl(0.34, 0.36, 0.12, 0xf5e9d7, 0.08, 1.16, 0.06, 18));
      g.add(cyl(0.28, 0.28, 0.06, 0xf59e0b, 0.08, 1.2, 0.06, 18));
      break;
    }

    case 'litter_tray': {
      g.add(box(w - 0.16, 0.16, d - 0.1, 0x64748b, 0, 0.08, 0, 0.65));
      g.add(box(w - 0.26, 0.05, d - 0.2, 0xe2d5be, 0, 0.14, 0, 0.95));
      break;
    }

    case 'houseplant': {
      g.add(cyl(0.16, 0.12, 0.28, 0xc26d42, 0, 0.14, 0, 14)); // terracotta pot
      g.add(cyl(0.14, 0.14, 0.04, 0x4b3621, 0, 0.27, 0, 12)); // soil
      const leafMat = mat(0x2f855a, 0.65);
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), leafMat);
        leaf.scale.set(1.2, 0.28, 0.85);
        leaf.position.set(Math.cos(ang) * 0.14, 0.48 + (i % 2) * 0.12, Math.sin(ang) * 0.14);
        leaf.rotation.set(0.35, -ang, 0.25);
        leaf.castShadow = true;
        g.add(leaf);
      }
      break;
    }

    case 'ottoman': {
      g.add(cyl(0.42, 0.44, 0.36, 0x6d28d9, 0, 0.22, 0, 20));
      g.add(cyl(0.38, 0.42, 0.08, 0x7c3aed, 0, 0.41, 0, 20));
      for (const [fx, fz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
        g.add(cyl(0.03, 0.025, 0.06, 0x5c3a1f, fx, 0.03, fz));
      }
      break;
    }

    case 'floor_lamp': {
      g.add(cyl(0.15, 0.17, 0.05, 0x475569, 0, 0.025, 0, 16));
      g.add(cyl(0.025, 0.025, 1.48, 0x64748b, 0, 0.76, 0, 10));
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.23, 0.28, 16),
        new THREE.MeshStandardMaterial({
          color: 0xfff5d6,
          emissive: 0xfbbf24,
          emissiveIntensity: 0.55,
          roughness: 0.55,
        })
      );
      shade.position.set(0, 1.54, 0);
      g.add(shade);
      break;
    }

    case 'bakers_rack': {
      g.add(buildBakersRackMesh());
      break;
    }

    case 'marvel_bakers_rack': {
      g.add(buildMarvelBakersRackMesh());
      break;
    }

    case 'bambu_p2s_printer': {
      g.add(buildBambuP2SPrinterMesh());
      break;
    }

    case 'bambu_spool': {
      g.add(buildBambuSpoolMesh(colorHex));
      break;
    }

    case 'alcove_maker_shelves': {
      g.add(buildAlcoveMakerShelvesMesh());
      break;
    }

    case 'maker_pegboard': {
      g.add(buildMakerPegboardMesh());
      break;
    }

    case 'rustic_iron_coffee_table': {
      g.add(buildWroughtIronCoffeeTableMesh());
      break;
    }

    case 'terracotta_pot': {
      g.add(buildTerracottaPotMesh());
      break;
    }

    case 'dyson_fan': {
      g.add(buildDysonFanMesh());
      break;
    }

    case 'marvel_hero_dresser': {
      g.add(buildMarvelHeroDresserMesh());
      break;
    }

    case 'mjolnir_filing_cabinet': {
      g.add(buildMjolnirFilingCabinetMesh());
      break;
    }

    case 'photo_fridge_freezer': {
      g.add(buildPhotoFridgeFreezerMesh());
      break;
    }

    case 'rainbow_wicker_drawer': {
      g.add(buildWickerRainbowDrawerMesh());
      break;
    }

    case 'oak_white_dresser': {
      g.add(buildOakWhiteDresserMesh(wTiles, hTiles));
      break;
    }

    case 'kitchen_cooker_run': {
      g.add(buildKitchenCookerRunMesh(wTiles, hTiles));
      break;
    }

    case 'kitchen_sink_washer_run': {
      g.add(buildKitchenSinkWasherRunMesh(wTiles, hTiles));
      break;
    }

    case 'kitchen_right_return': {
      g.add(buildKitchenRightReturnMesh(wTiles, hTiles));
      break;
    }

    default: {
      g.add(box(w - 0.1, 0.6, d - 0.1, 0x94a3b8));
    }
  }

  return g;
}

/**
 * Creates a furniture container aligned to PlacedObject, automatically loading
 * an external `.glb` if configured in `FURNITURE_ASSET_MANIFEST`, otherwise
 * showing the built-in stylized cartoon mesh immediately.
 */
export function createFurnitureMeshGroup(placed: PlacedObject): THREE.Group {
  const root = new THREE.Group();
  root.name = `Furniture_${placed.instanceId}`;
  root.userData = { objectId: placed.instanceId };

  const fallback = buildStylizedFurnitureMesh(
    placed.def.defId,
    placed.def.footprint.w,
    placed.def.footprint.h,
    placed.colorHex
  );
  root.add(fallback);

  const manifest = FURNITURE_ASSET_MANIFEST[placed.def.defId];
  if (manifest?.glbUrl) {
    gltfLoader.load(
      manifest.glbUrl,
      (gltf) => {
        root.remove(fallback);
        const model = gltf.scene;
        const s = manifest.scale ?? 1;
        model.scale.setScalar(s);
        model.position.y = manifest.yOffset ?? 0;
        model.rotation.y = manifest.rotationOffsetY ?? 0;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        root.add(model);
      },
      undefined,
      () => {
        // Keep stylized procedural fallback seamlessly if .glb isn't present yet
      }
    );
  }

  // Tag every child mesh with objectId so raycasting resolves clicks cleanly
  root.traverse((obj) => {
    obj.userData.objectId = placed.instanceId;
  });

  return root;
}
