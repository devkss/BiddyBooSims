import * as THREE from 'three';
import { GRID_DEPTH, GRID_WIDTH, TILE_SIZE } from '../config/houseLayout';
import type { SeasonKind } from '../config/season';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { BmwE93Convertible, ConvertibleRoofTarget } from './models/bmwE93Convertible';
import { buildFrontGardenStructure } from './models/frontGardenStructure';
import { buildGardenBirdMesh, type GardenBirdSpecies } from './models/gardenLife';
import { buildWestGardenStructure } from './models/westGardenStructure';
import { FEEDER_PERCH_SPOTS, type FeederPerchSpec } from '../sim/activities/OutdoorWorldGraph';
import {
  createBlossomClusterTexture,
  createGardenMulchTexture,
  createLeafClusterTexture,
  createPlumBarkTexture,
  createRealisticLawnTexture,
  createSeedMixTexture,
  createWeatheredCedarTexture,
  createYorkstonePatioTexture,
} from './textures/GardenTextureFactory';

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export const GARDEN_LANDMARKS = {
  plumTree: { x: -10.25, z: 6.45 },
  summerHouse: { x: -10.45, z: 3.12 },
  backgroundTree: { x: -12.65, z: 2.05 },
  birdTable: { x: -1.75, z: 8.55 },
  shepherdFeeder: { x: 11.45, z: 9.75 },
  eastSquirrelFeeder: { x: 14.15, z: 8.75 },
  bushes: [
    { x: -4.15, z: 5.88, scale: 0.78 }, // West garden flowerbed (near patio)
    { x: -5.95, z: 5.88, scale: 0.86 }, // West garden flowerbed (mid)
    { x: -7.65, z: 5.88, scale: 0.82 }, // West garden flowerbed (near Summer House)
    { x: 1.15, z: 8.05, scale: 1.02 }, // Back-garden squirrel escape bush
    { x: 6.2, z: 10.65, scale: 1.12 }, // South lawn border shrub
    { x: -4.85, z: 9.85, scale: 1.14 }, // South-West garden corner shrub
    { x: 13.95, z: 5.95, scale: 0.82 }, // Sunny Front-garden corner shrub (squirrel escape!)
    { x: 12.65, z: 8.55, scale: 0.98 }, // South-East corner shrub outside low brick wall
  ] as ReadonlyArray<{ x: number; z: number; scale: number }>,
};

const GRASS_Y = -0.11;

export interface GardenStats {
  season: SeasonKind;
  weather: WeatherKind;
  timeOfDay: TimeOfDay;
  grassTuftCount: number;
  bushCount: number;
  plumCanopyVisible: boolean;
  plumBlossomsVisible: boolean;
  plumFruitVisible: boolean;
  autumnGroundLeavesVisible: boolean;
  snowCapsVisible: boolean;
  festoonLightsGlowing: boolean;
  summerHouseLit: boolean;
  bmwRoofTarget: ConvertibleRoofTarget;
  bmwRoofProgress: number;
  feederBirdCount: number;
  feederBirdsFeeding: number;
  feederBirdSpecies: GardenBirdSpecies[];
}

export type AmbientFeederBirdPhase = 'away' | 'flying_in' | 'feeding' | 'flying_out';

export interface AmbientFeederBirdSnapshot {
  species: GardenBirdSpecies;
  phase: AmbientFeederBirdPhase;
  pos: { x: number; y: number; z: number };
  feederName: string;
}

interface AmbientFeederBirdActor {
  species: GardenBirdSpecies;
  mesh: THREE.Group;
  wingL: THREE.Object3D | null;
  wingR: THREE.Object3D | null;
  phase: AmbientFeederBirdPhase;
  perchIdx: number;
  timer: number;
  flightT: number;
  flightDur: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  peckSeed: number;
}

/**
 * Builds a low-triangle (8-triangle) crossed botanical sprig card geometry with spherical
 * upward-biased normals so alpha-cutout leaf clusters shade softly like real foliage canopies!
 */
function createBotanicalCardClusterGeometry(radius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const planes: Array<{ rotY: number; tiltX: number; yOff: number; scale: number }> = [
    { rotY: 0, tiltX: 0.22, yOff: 0, scale: 1.0 },
    { rotY: Math.PI / 3, tiltX: -0.2, yOff: 0.02, scale: 0.98 },
    { rotY: (Math.PI * 2) / 3, tiltX: 0.18, yOff: -0.02, scale: 0.96 },
    { rotY: 0.4, tiltX: Math.PI / 2 - 0.16, yOff: 0.06, scale: 0.92 }, // Crown top card for isometric view!
  ];

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const euler = new THREE.Euler();

  let vertBase = 0;
  for (const p of planes) {
    const r = radius * p.scale;
    euler.set(p.tiltX, p.rotY, 0, 'YXZ');
    const corners: Array<[number, number, number, number]> = [
      [-r, -r, 0, 0],
      [r, -r, 1, 0],
      [r, r, 1, 1],
      [-r, r, 0, 1],
    ];
    for (const [cx, cy, u, uvV] of corners) {
      v.set(cx, cy, 0).applyEuler(euler);
      v.y += p.yOff * radius;
      positions.push(v.x, v.y, v.z);

      // Soft spherical upward-biased normal (eliminates flat cross-plane creases!)
      n.set(v.x * 0.55, 0.72 * radius + v.y * 0.48, v.z * 0.55).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(u, uvV);
    }
    indices.push(
      vertBase,
      vertBase + 1,
      vertBase + 2,
      vertBase,
      vertBase + 2,
      vertBase + 3
    );
    vertBase += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * High-realism, low-draw-call British garden surrounding the L-shaped 3D dollhouse:
 * - Procedural mowed lawn texture + single InstancedMesh of 420 3D grass blade tufts
 * - Yorkstone flagstone Back Patio with curb border & textured sandstone Front stepping stones
 * - 8 realistic multi-layered woody garden shrubs (shared InstancedMeshes with seasonal berries/buds)
 * - Hero 4-Season British Victoria Plum Tree (Spring blossoms, Summer purple plums, Autumn amber/crimson
 *   canopy + fallen leaves, Winter bare gnarled boughs + frosty snow caps)
 * - Authentic wildlife feeders: Pitched-Roof Wooden Bird Table, Plum-Tree Hanging Seed Feeder,
 *   Wrought-Iron Shepherd's Crook Feeder Station, Trunk-Mounted Squirrel Nut Box & East Squirrel Feeder Post
 */
export class GardenEnvironment {
  readonly root = new THREE.Group();
  readonly bmwCar: BmwE93Convertible;
  readonly westPatioSeatTargets: THREE.Object3D[] = [];

  private currentSeason: SeasonKind = 'summer';
  private currentWeather: WeatherKind = 'clear';
  private currentTimeOfDay: TimeOfDay = 'afternoon';
  private animTime = 0;

  // Lawn & grass tufts
  private lawnMat!: THREE.MeshStandardMaterial;
  private grassTuftsMesh!: THREE.InstancedMesh;
  private grassTuftCount = 0;

  // Multi-layered bushes (botanical leaf sprig InstancedMesh)
  private bushFoliageMesh!: THREE.InstancedMesh;
  private bushFoliageMeta: Array<{ shade: number }> = [];
  private bushAccentMesh!: THREE.InstancedMesh;
  private bushSnowMesh!: THREE.InstancedMesh;

  // 4-Season Victoria Plum Tree + Background Garden Tree
  private plumCanopyPivot = new THREE.Group();
  private plumCanopyMesh!: THREE.InstancedMesh;
  private plumCanopySeeds: number[] = [];
  private bgTreeCanopyMesh!: THREE.InstancedMesh;
  private bgTreeSeeds: number[] = [];
  private plumBlossomsMesh!: THREE.InstancedMesh;
  private plumFruitMesh!: THREE.InstancedMesh;
  private plumSpringPetalsMesh!: THREE.InstancedMesh;
  private plumAutumnGroundMesh!: THREE.InstancedMesh;
  private plumBranchSnowGroup = new THREE.Group();

  // Gently swaying hanging bird feeders + roof snow caps + Dusk/Night emissive materials
  private treeBirdFeederPivot = new THREE.Group();
  private crookFeederSwingers: THREE.Object3D[] = [];
  private feederSnowCaps: THREE.Object3D[] = [];
  private festoonBulbMat!: THREE.MeshStandardMaterial;
  private summerHouseGlassMat!: THREE.MeshStandardMaterial;
  private summerHouseInteriorMat!: THREE.MeshStandardMaterial;

  // Ambient British feeder bird flock (Robin, Blue Tit, Blackbird) visiting existing feeders (0 PointLights!)
  private feederBirdsGroup = new THREE.Group();
  private feederBirds: AmbientFeederBirdActor[] = [];
  private feederBirdSeq = 0;

  constructor(parentScene: THREE.Scene, initialSeason: SeasonKind = 'summer') {
    this.root.name = 'Realistic_British_Garden';
    this.currentSeason = initialSeason;

    this.buildLawnAndPatio();
    const westGarden = buildWestGardenStructure();
    this.festoonBulbMat = westGarden.festoonBulbMat;
    this.summerHouseGlassMat = westGarden.summerHouseGlassMat;
    this.summerHouseInteriorMat = westGarden.summerHouseInteriorMat;
    this.feederSnowCaps.push(...westGarden.snowCaps);
    this.westPatioSeatTargets.push(...westGarden.patioSeatTargets);
    this.root.add(westGarden.group);

    const frontGarden = buildFrontGardenStructure();
    this.bmwCar = frontGarden.bmwCar;
    this.feederSnowCaps.push(...frontGarden.snowCaps);
    this.root.add(frontGarden.group);

    this.buildInstancedGrassTufts();
    this.buildRealisticBushes();
    this.buildSeasonalPlumTree();
    this.buildBackgroundGardenTree();
    this.buildBirdTable();
    this.buildShepherdCrookFeeder();
    this.buildEastSquirrelFeederPost();
    this.buildAmbientFeederBirds();

    this.setEnvironment(initialSeason, 'clear', 'afternoon');
    parentScene.add(this.root);
  }

  // ==================== 1. REALISTIC LAWN, YORKSTONE PATIO & STEPPING STONES ====================

  private buildLawnAndPatio(): void {
    const worldW = GRID_WIDTH * TILE_SIZE; // 12.5m
    const worldD = GRID_DEPTH * TILE_SIZE; // 7.0m

    // Seamless textured British lawn disk with earthy vertical rim
    const lawnTex = createRealisticLawnTexture(this.currentSeason, false);
    this.lawnMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lawnTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const soilEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x4d3a2b,
      roughness: 0.98,
    });

    const lawnMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(22.5, 23.8, 0.3, 56),
      [soilEdgeMat, this.lawnMat, soilEdgeMat]
    );
    lawnMesh.name = 'Garden_Lawn_Surface';
    lawnMesh.position.set(worldW / 2 - 2.0, -0.26, worldD / 2);
    lawnMesh.receiveShadow = true;
    this.root.add(lawnMesh);

    // True L-shaped stone foundation plinth under Left Wing + Right Wing
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x8f97a0, roughness: 0.9 });
    const plinthLeft = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.24, 5.45), plinthMat);
    plinthLeft.position.set(2.55, -0.13, 2.5);
    plinthLeft.receiveShadow = true;
    const plinthRight = new THREE.Mesh(new THREE.BoxGeometry(7.95, 0.24, 7.45), plinthMat);
    plinthRight.position.set(8.75, -0.13, 3.5);
    plinthRight.receiveShadow = true;
    this.root.add(plinthLeft, plinthRight);

    // Yorkstone flagstone Back Patio tucked neatly into the L-shaped back recess (X: 0..5, Z: 5..7)
    const yorkTex = createYorkstonePatioTexture();
    const patioMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: yorkTex,
      roughness: 0.86,
      metalness: 0.02,
    });
    const patio = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.085, 1.92), patioMat);
    patio.name = 'Yorkstone_Back_Patio';
    patio.position.set(2.42, -0.08, 6.02);
    patio.receiveShadow = true;
    this.root.add(patio);

    // Subtle sandstone patio edging kerb along South edge (West edge flows directly into West Patio Terrace!)
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xb7aa96, roughness: 0.9 });
    const southKerb = new THREE.Mesh(new THREE.BoxGeometry(4.92, 0.1, 0.09), kerbMat);
    southKerb.position.set(2.42, -0.075, 7.0);
    southKerb.receiveShadow = true;
    this.root.add(southKerb);
  }

  // ==================== 2. SINGLE INSTANCEDMESH 3D GRASS BLADE TUFTS ====================

  private buildInstancedGrassTufts(): void {
    const rand = seededRand(12345);
    const worldW = GRID_WIDTH * TILE_SIZE;
    const worldD = GRID_DEPTH * TILE_SIZE;

    // Crossed 3-blade tuft merged cleanly into one tiny 18-triangle BufferGeometry
    const tuftGeo = this.createGrassTuftGeometry();
    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });

    const placements: Array<{ x: number; z: number; scale: number; yaw: number; shade: number }> = [];

    const isClearOfHouseAndPatio = (x: number, z: number): boolean => {
      // House left wing + plinth
      if (x >= -0.35 && x <= 5.4 && z >= -0.35 && z <= 5.35) return false;
      // House right wing + plinth
      if (x >= 4.7 && x <= 12.85 && z >= -0.35 && z <= 7.35) return false;
      // Recessed Back patio slab + Extended West Patio terrace
      if (x >= -0.08 && x <= 4.92 && z >= 4.98 && z <= 7.08) return false;
      if (x >= -2.75 && x <= 0.15 && z >= 0.35 && z <= 6.55) return false;
      // West Garden Summer House footprint + red gravel / flowerbed strip + North wall
      if (x >= -11.6 && x <= -9.1 && z >= 0.85 && z <= 5.4) return false;
      if (x >= -9.6 && x <= -2.55 && z >= 5.15 && z <= 6.42) return false;
      if (x >= -9.6 && x <= 0.15 && z >= 0.2 && z <= 0.88) return false;
      // East Front Pea-Gravel Yard, Pavement & Road (extended South to Z=15.8m for Lacy's parcel walk!)
      if (x >= 12.4 && x <= 20.4 && z >= -3.4 && z <= 7.1) return false;
      if (x >= 15.0 && x <= 21.2 && z >= -4.0 && z <= 15.8) return false;
      // North Side Pea-Gravel Driveway
      if (x >= 4.35 && x <= 15.3 && z >= -2.75 && z <= 0.15) return false;
      // Inside circular lawn rim
      const distCenter = Math.hypot(x - (worldW / 2 - 2.0), z - worldD / 2);
      return distCenter <= 20.8;
    };

    // 1. Curated lush 3D grass tufts right inside the enclosed West Garden Lawn (X: -2.9..-9.0, Z: 1.0..5.05)
    for (let i = 0; i < 120; i++) {
      const x = -2.9 - rand() * 6.05;
      const z = 1.0 + rand() * 4.05;
      placements.push({
        x,
        z,
        scale: 0.62 + rand() * 0.56,
        yaw: rand() * Math.PI * 2,
        shade: rand(),
      });
    }

    // 2. Organic perimeter tufts across South lawn, West orchard corner & outer garden
    for (let attempt = 0; attempt < 1100 && placements.length < 480; attempt++) {
      const angle = rand() * Math.PI * 2;
      const r = 3.2 + Math.pow(rand(), 0.72) * 16.5;
      const x = worldW / 2 - 2.0 + Math.cos(angle) * r;
      const z = worldD / 2 + Math.sin(angle) * r;
      if (!isClearOfHouseAndPatio(x, z)) continue;

      const dTree = Math.hypot(x - GARDEN_LANDMARKS.plumTree.x, z - GARDEN_LANDMARKS.plumTree.z);
      if (dTree < 0.9) continue;

      placements.push({
        x,
        z,
        scale: 0.65 + rand() * 0.76,
        yaw: rand() * Math.PI * 2,
        shade: rand(),
      });
    }

    this.grassTuftCount = placements.length;
    this.grassTuftsMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, placements.length);
    this.grassTuftsMesh.name = 'Garden_Instanced_Grass_Tufts';
    this.grassTuftsMesh.receiveShadow = true;
    this.grassTuftsMesh.castShadow = false; // Zero shadow-pass cost for grass blades!

    const dummy = new THREE.Object3D();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, GRASS_Y - 0.005, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale * (0.85 + p.shade * 0.35), p.scale);
      dummy.updateMatrix();
      this.grassTuftsMesh.setMatrixAt(i, dummy.matrix);
    }
    this.grassTuftsMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.grassTuftsMesh);
  }

  private createGrassTuftGeometry(): THREE.BufferGeometry {
    // 3 thin tapered triangular blades splayed gently outward (9 vertices = 3 triangles per tuft!)
    const positions: number[] = [];
    const normals: number[] = [];
    const blades = [
      { ang: 0, lean: 0.045, h: 0.135, w: 0.022 },
      { ang: (Math.PI * 2) / 3 + 0.2, lean: 0.055, h: 0.115, w: 0.02 },
      { ang: (Math.PI * 4) / 3 - 0.15, lean: 0.05, h: 0.125, w: 0.021 },
    ];
    for (const b of blades) {
      const ca = Math.cos(b.ang);
      const sa = Math.sin(b.ang);
      const px = -sa * b.w;
      const pz = ca * b.w;
      const tipX = ca * b.lean;
      const tipZ = sa * b.lean;
      positions.push(
        -px, 0, -pz,
        px, 0, pz,
        tipX, b.h, tipZ
      );
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geo;
  }

  // ==================== 3. REALISTIC MULTI-LAYERED WOODY LEAFY BUSHES ====================

  private buildRealisticBushes(): void {
    const rand = seededRand(4242);
    const mulchMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createGardenMulchTexture(),
      roughness: 0.98,
    });
    const twigMat = new THREE.MeshStandardMaterial({
      color: 0x4b3526,
      roughness: 0.95,
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createLeafClusterTexture(),
      alphaTest: 0.42,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xf1f7ff,
      roughness: 0.85,
    });

    const mulchGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.03, 14);
    const twigGeo = new THREE.CylinderGeometry(0.016, 0.032, 0.55, 5);
    const leafClusterGeo = createBotanicalCardClusterGeometry(0.32);
    const accentGeo = new THREE.SphereGeometry(0.034, 6, 5);
    const snowCapGeo = new THREE.SphereGeometry(0.24, 8, 6);

    const twigMatrices: THREE.Matrix4[] = [];
    const foliageMatrices: THREE.Matrix4[] = [];
    const accentMatrices: THREE.Matrix4[] = [];
    const snowMatrices: THREE.Matrix4[] = [];
    this.bushFoliageMeta = [];

    const dummy = new THREE.Object3D();

    for (const spot of GARDEN_LANDMARKS.bushes) {
      // Soft mulch soil bed under each garden shrub
      const bed = new THREE.Mesh(mulchGeo, mulchMat);
      bed.position.set(spot.x, GRASS_Y + 0.01, spot.z);
      bed.scale.set(spot.scale * 1.05, 1, spot.scale * 0.95);
      bed.receiveShadow = true;
      this.root.add(bed);

      // 6 dark woody inner branches radiating upward from base
      for (let t = 0; t < 6; t++) {
        const a = (t / 6) * Math.PI * 2 + rand() * 0.4;
        const tilt = 0.25 + rand() * 0.42;
        dummy.position.set(
          spot.x + Math.cos(a) * 0.12 * spot.scale,
          GRASS_Y + 0.22 * spot.scale,
          spot.z + Math.sin(a) * 0.12 * spot.scale
        );
        dummy.rotation.set(Math.sin(a) * tilt, rand() * Math.PI, -Math.cos(a) * tilt);
        dummy.scale.set(spot.scale, spot.scale * (0.85 + rand() * 0.35), spot.scale);
        dummy.updateMatrix();
        twigMatrices.push(dummy.matrix.clone());
      }

      // 15 organic asymmetric foliage clusters per bush (layered base, mid-crown & sunlit top!)
      for (let f = 0; f < 15; f++) {
        const layer = f < 6 ? 0 : f < 12 ? 1 : 2;
        const ang = (f / (layer === 0 ? 6 : layer === 1 ? 6 : 3)) * Math.PI * 2 + rand() * 0.7;
        const rad =
          layer === 0
            ? (0.3 + rand() * 0.2) * spot.scale
            : layer === 1
              ? (0.2 + rand() * 0.18) * spot.scale
              : (0.05 + rand() * 0.12) * spot.scale;
        const fy =
          GRASS_Y +
          (layer === 0 ? 0.26 : layer === 1 ? 0.48 : 0.66) * spot.scale +
          (rand() - 0.5) * 0.08;
        const lx = spot.x + Math.cos(ang) * rad;
        const lz = spot.z + Math.sin(ang) * rad;
        const s = (0.78 + rand() * 0.46) * spot.scale;
        dummy.position.set(lx, fy, lz);
        dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
        dummy.scale.set(s * 1.12, s * 0.86, s);
        dummy.updateMatrix();
        foliageMatrices.push(dummy.matrix.clone());
        this.bushFoliageMeta.push({ shade: layer * 0.3 + rand() * 0.4 });

        // Scatter seasonal buds/berries along outer tips
        if (layer >= 1 && rand() > 0.35) {
          dummy.position.set(
            lx + Math.cos(ang) * 0.16 * spot.scale,
            fy + 0.08 * spot.scale,
            lz + Math.sin(ang) * 0.16 * spot.scale
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.85 + rand() * 0.55);
          dummy.updateMatrix();
          accentMatrices.push(dummy.matrix.clone());
        }
      }

      // 3 gentle snow-dust pillows over upper bush crown (shown only in snow weather!)
      for (let sc = 0; sc < 3; sc++) {
        const a = (sc / 3) * Math.PI * 2 + 0.3;
        dummy.position.set(
          spot.x + Math.cos(a) * 0.18 * spot.scale,
          GRASS_Y + (0.64 + sc * 0.04) * spot.scale,
          spot.z + Math.sin(a) * 0.18 * spot.scale
        );
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(1.25 * spot.scale, 0.32 * spot.scale, 1.05 * spot.scale);
        dummy.updateMatrix();
        snowMatrices.push(dummy.matrix.clone());
      }
    }

    const twigsMesh = new THREE.InstancedMesh(twigGeo, twigMat, twigMatrices.length);
    twigsMesh.name = 'Garden_Bushes_Twigs';
    twigMatrices.forEach((m, i) => twigsMesh.setMatrixAt(i, m));
    twigsMesh.instanceMatrix.needsUpdate = true;

    this.bushFoliageMesh = new THREE.InstancedMesh(leafClusterGeo, foliageMat, foliageMatrices.length);
    this.bushFoliageMesh.name = 'Garden_Bushes_Foliage';
    this.bushFoliageMesh.castShadow = true;
    this.bushFoliageMesh.receiveShadow = true;
    foliageMatrices.forEach((m, i) => this.bushFoliageMesh.setMatrixAt(i, m));
    this.bushFoliageMesh.instanceMatrix.needsUpdate = true;

    this.bushAccentMesh = new THREE.InstancedMesh(accentGeo, accentMat, accentMatrices.length);
    this.bushAccentMesh.name = 'Garden_Bushes_Seasonal_Accents';
    accentMatrices.forEach((m, i) => this.bushAccentMesh.setMatrixAt(i, m));
    this.bushAccentMesh.instanceMatrix.needsUpdate = true;

    this.bushSnowMesh = new THREE.InstancedMesh(snowCapGeo, snowMat, snowMatrices.length);
    this.bushSnowMesh.name = 'Garden_Bushes_Snow';
    snowMatrices.forEach((m, i) => this.bushSnowMesh.setMatrixAt(i, m));
    this.bushSnowMesh.instanceMatrix.needsUpdate = true;
    this.bushSnowMesh.visible = false;

    this.root.add(twigsMesh, this.bushFoliageMesh, this.bushAccentMesh, this.bushSnowMesh);
  }

  // ==================== 4. HERO 4-SEASON BRITISH VICTORIA PLUM TREE ====================

  private buildSeasonalPlumTree(): void {
    const rand = seededRand(7777);
    const { x: tx, z: tz } = GARDEN_LANDMARKS.plumTree;

    const treeGroup = new THREE.Group();
    treeGroup.name = 'Seasonal_Victoria_Plum_Tree';
    treeGroup.position.set(tx, GRASS_Y, tz);
    this.root.add(treeGroup);

    // 1. Bark-mulch circular soil ring + rustic stone edging blocks around tree base
    const mulchMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createGardenMulchTexture(),
      roughness: 0.98,
    });
    const mulchRing = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, 0.04, 20), mulchMat);
    mulchRing.position.y = 0.015;
    mulchRing.receiveShadow = true;
    treeGroup.add(mulchRing);

    const cobbleMat = new THREE.MeshStandardMaterial({ color: 0x9b9488, roughness: 0.92 });
    const cobbleGeo = new THREE.BoxGeometry(0.24, 0.09, 0.14);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const stone = new THREE.Mesh(cobbleGeo, cobbleMat);
      stone.position.set(Math.cos(a) * 0.94, 0.04, Math.sin(a) * 0.94);
      stone.rotation.y = -a + Math.PI / 2;
      stone.receiveShadow = true;
      treeGroup.add(stone);
    }

    // 2. Gnarled Plum Bark Material + Tapered Curved Trunk, Root Flare & Spreading Boughs
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createPlumBarkTexture(),
      roughness: 0.92,
    });

    // Root buttress flares gripping the soil
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + 0.25;
      const rootMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.13, 0.52, 6), barkMat);
      rootMesh.position.set(Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2);
      rootMesh.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
      rootMesh.castShadow = true;
      rootMesh.receiveShadow = true;
      treeGroup.add(rootMesh);
    }

    // Lower & upper gnarled trunk segments (slight natural orchard lean)
    const lowerTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.35, 10), barkMat);
    lowerTrunk.position.set(0, 0.65, 0);
    lowerTrunk.rotation.z = -0.04;
    lowerTrunk.castShadow = true;
    lowerTrunk.receiveShadow = true;
    treeGroup.add(lowerTrunk);

    const upperTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.165, 1.05, 9), barkMat);
    upperTrunk.position.set(0.06, 1.72, -0.02);
    upperTrunk.rotation.z = 0.06;
    upperTrunk.castShadow = true;
    upperTrunk.receiveShadow = true;
    treeGroup.add(upperTrunk);

    // Trunk-mounted wooden Squirrel Peanut Feeder facing camera (South-East) at y=0.92m!
    const trunkSquirrelFeeder = this.createWoodenSquirrelFeederBox(false);
    trunkSquirrelFeeder.name = 'Plum_Tree_Squirrel_Feeder';
    trunkSquirrelFeeder.position.set(0.22, 0.94, 0.2);
    trunkSquirrelFeeder.rotation.y = Math.PI * 0.28;
    treeGroup.add(trunkSquirrelFeeder);

    // 3. Canopy Pivot (all boughs, foliage, blossoms, plums & branch snow gently sway together!)
    this.plumCanopyPivot.position.set(0.04, 2.08, -0.02);
    treeGroup.add(this.plumCanopyPivot);

    const snowRidgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.85,
    });

    interface BoughSpec {
      dir: THREE.Vector3;
      len: number;
      rBase: number;
      rTip: number;
      startY: number;
    }

    const boughs: BoughSpec[] = [
      // Prominent East-facing lower bough that holds the Hanging Bird Feeder!
      { dir: new THREE.Vector3(1.18, 0.36, -0.14), len: 1.48, rBase: 0.088, rTip: 0.036, startY: -0.12 },
      { dir: new THREE.Vector3(-0.98, 0.72, 0.42), len: 1.42, rBase: 0.085, rTip: 0.032, startY: 0.0 },
      { dir: new THREE.Vector3(0.42, 0.88, 0.95), len: 1.38, rBase: 0.082, rTip: 0.03, startY: 0.05 },
      { dir: new THREE.Vector3(-0.46, 0.92, -0.88), len: 1.42, rBase: 0.082, rTip: 0.03, startY: 0.04 },
      { dir: new THREE.Vector3(0.18, 1.15, -0.12), len: 1.25, rBase: 0.075, rTip: 0.025, startY: 0.12 },
      { dir: new THREE.Vector3(-0.85, 0.65, -0.58), len: 1.22, rBase: 0.07, rTip: 0.026, startY: -0.04 },
    ];

    const crownCenters: THREE.Vector3[] = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (const b of boughs) {
      const normDir = b.dir.clone().normalize();
      const start = new THREE.Vector3(0, b.startY, 0);
      const end = start.clone().addScaledVector(normDir, b.len);
      const mid = start.clone().add(end).multiplyScalar(0.5);

      const boughMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(b.rTip, b.rBase, b.len, 7),
        barkMat
      );
      boughMesh.position.copy(mid);
      boughMesh.quaternion.setFromUnitVectors(up, normDir);
      boughMesh.castShadow = true;
      this.plumCanopyPivot.add(boughMesh);

      // Winter/snow frost strip along top of each main bough
      const snowStrip = new THREE.Mesh(
        new THREE.CylinderGeometry(b.rTip * 0.72, b.rBase * 0.72, b.len * 0.84, 6),
        snowRidgeMat
      );
      snowStrip.position.copy(mid).add(new THREE.Vector3(0, b.rBase * 0.58, 0));
      snowStrip.quaternion.copy(boughMesh.quaternion);
      this.plumBranchSnowGroup.add(snowStrip);

      crownCenters.push(end.clone());
      crownCenters.push(mid.clone().add(new THREE.Vector3(0, 0.25, 0)));

      // Two forked secondary branches + winter twigs off each bough
      for (let sub = 0; sub < 2; sub++) {
        const forkStart = start.clone().lerp(end, 0.55 + sub * 0.28);
        const sideAng = (sub === 0 ? 1 : -1) * (0.55 + rand() * 0.35);
        const subDir = normDir
          .clone()
          .applyAxisAngle(up, sideAng)
          .add(new THREE.Vector3(0, 0.35 + rand() * 0.2, 0))
          .normalize();
        const subLen = 0.65 + rand() * 0.38;
        const subEnd = forkStart.clone().addScaledVector(subDir, subLen);
        const subMid = forkStart.clone().add(subEnd).multiplyScalar(0.5);

        const twig = new THREE.Mesh(
          new THREE.CylinderGeometry(0.011, 0.032, subLen, 5),
          barkMat
        );
        twig.position.copy(subMid);
        twig.quaternion.setFromUnitVectors(up, subDir);
        twig.castShadow = true;
        this.plumCanopyPivot.add(twig);
        crownCenters.push(subEnd.clone());
      }
    }

    this.plumBranchSnowGroup.name = 'PlumBranchSnowGroup';
    this.plumBranchSnowGroup.visible = false;
    this.plumCanopyPivot.add(this.plumBranchSnowGroup);

    // 4. Hanging Seed Bird Feeder suspended right from the East-facing lower bough!
    const eastBoughDir = boughs[0].dir.clone().normalize();
    const hookPt = new THREE.Vector3(0, boughs[0].startY, 0).addScaledVector(eastBoughDir, 1.15);
    this.treeBirdFeederPivot.name = 'Plum_Tree_Hanging_Bird_Feeder';
    this.treeBirdFeederPivot.position.copy(hookPt);
    this.treeBirdFeederPivot.add(this.createHangingSeedBirdFeeder());
    this.plumCanopyPivot.add(this.treeBirdFeederPivot);

    // 5. Instanced Botanical Leafy Crown Clusters (alpha-cutout leafy sprigs -> 1 draw call!)
    const leafClusterGeo = createBotanicalCardClusterGeometry(0.56);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createLeafClusterTexture(),
      alphaTest: 0.42,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });

    const leafMatrices: THREE.Matrix4[] = [];
    this.plumCanopySeeds = [];
    const dummy = new THREE.Object3D();

    for (const c of crownCenters) {
      for (let k = 0; k < 7; k++) {
        const ox = (rand() - 0.5) * 0.92;
        const oy = (rand() - 0.34) * 0.62;
        const oz = (rand() - 0.5) * 0.92;
        const s = 0.78 + rand() * 0.56;
        dummy.position.set(c.x + ox, c.y + oy, c.z + oz);
        dummy.rotation.set(
          (rand() - 0.5) * 0.55,
          rand() * Math.PI * 2,
          (rand() - 0.5) * 0.55
        );
        dummy.scale.set(s * 1.08, s * 0.92, s * 1.08);
        dummy.updateMatrix();
        leafMatrices.push(dummy.matrix.clone());
        this.plumCanopySeeds.push(rand());
      }
    }

    this.plumCanopyMesh = new THREE.InstancedMesh(leafClusterGeo, leafMat, leafMatrices.length);
    this.plumCanopyMesh.name = 'Plum_Tree_Canopy';
    this.plumCanopyMesh.castShadow = true;
    this.plumCanopyMesh.receiveShadow = true;
    leafMatrices.forEach((m, i) => this.plumCanopyMesh.setMatrixAt(i, m));
    this.plumCanopyMesh.instanceMatrix.needsUpdate = true;
    this.plumCanopyPivot.add(this.plumCanopyMesh);

    // 6. Spring Plum Blossoms (delicate 5-petal white & blush-pink botanical blossom sprays!)
    const blossomGeo = createBotanicalCardClusterGeometry(0.24);
    const blossomMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createBlossomClusterTexture(),
      alphaTest: 0.38,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const blossomCount = 86;
    this.plumBlossomsMesh = new THREE.InstancedMesh(blossomGeo, blossomMat, blossomCount);
    this.plumBlossomsMesh.name = 'Plum_Tree_Spring_Blossoms';
    const blushA = new THREE.Color(0xfff9fc);
    const blushB = new THREE.Color(0xffdce9);
    const blushC = new THREE.Color(0xfce7f3);
    for (let i = 0; i < blossomCount; i++) {
      const c = crownCenters[i % crownCenters.length];
      dummy.position.set(
        c.x + (rand() - 0.5) * 1.08,
        c.y + (rand() - 0.3) * 0.72,
        c.z + (rand() - 0.5) * 1.08
      );
      dummy.rotation.set((rand() - 0.5) * 0.6, rand() * Math.PI * 2, (rand() - 0.5) * 0.6);
      const s = 0.78 + rand() * 0.62;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.plumBlossomsMesh.setMatrixAt(i, dummy.matrix);
      this.plumBlossomsMesh.setColorAt(i, i % 3 === 0 ? blushA : i % 3 === 1 ? blushB : blushC);
    }
    this.plumBlossomsMesh.instanceMatrix.needsUpdate = true;
    if (this.plumBlossomsMesh.instanceColor) this.plumBlossomsMesh.instanceColor.needsUpdate = true;
    this.plumCanopyPivot.add(this.plumBlossomsMesh);

    // 7. Summer Ripe Victoria Plums (44 glossy royal-purple & rosy-plum fruits hanging under boughs!)
    const plumGeo = new THREE.SphereGeometry(0.064, 8, 7);
    const plumMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.05,
    });
    const plumCount = 44;
    this.plumFruitMesh = new THREE.InstancedMesh(plumGeo, plumMat, plumCount);
    this.plumFruitMesh.name = 'Plum_Tree_Summer_Plums';
    const plumColors = [
      new THREE.Color(0x6b215e), // Rich Victoria plum purple
      new THREE.Color(0x88295a), // Sun-ripened rosy plum
      new THREE.Color(0x581c52), // Deep dusky purple
      new THREE.Color(0xa03860), // Blush Victoria plum red
    ];
    for (let i = 0; i < plumCount; i++) {
      const c = crownCenters[i % crownCenters.length];
      dummy.position.set(
        c.x + (rand() - 0.5) * 0.78,
        c.y - 0.16 - rand() * 0.26, // Hang visibly beneath the foliage crown!
        c.z + (rand() - 0.5) * 0.78
      );
      dummy.rotation.set(0, rand() * Math.PI, 0);
      const s = 0.85 + rand() * 0.36;
      dummy.scale.set(s * 0.92, s * 1.16, s * 0.92); // Oval Victoria plum silhouette!
      dummy.updateMatrix();
      this.plumFruitMesh.setMatrixAt(i, dummy.matrix);
      this.plumFruitMesh.setColorAt(i, plumColors[i % plumColors.length]);
    }
    this.plumFruitMesh.instanceMatrix.needsUpdate = true;
    if (this.plumFruitMesh.instanceColor) this.plumFruitMesh.instanceColor.needsUpdate = true;
    this.plumCanopyPivot.add(this.plumFruitMesh);

    // 8. Fallen Spring Blossom Petals on grass/mulch around base (36 petals)
    const petalGeo = new THREE.CircleGeometry(0.048, 5);
    petalGeo.rotateX(-Math.PI / 2);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    this.plumSpringPetalsMesh = new THREE.InstancedMesh(petalGeo, petalMat, 36);
    this.plumSpringPetalsMesh.name = 'Plum_Tree_Fallen_Petals';
    for (let i = 0; i < 36; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.35 + rand() * 1.75;
      dummy.position.set(Math.cos(a) * r, 0.038, Math.sin(a) * r);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.75 + rand() * 0.65);
      dummy.updateMatrix();
      this.plumSpringPetalsMesh.setMatrixAt(i, dummy.matrix);
      this.plumSpringPetalsMesh.setColorAt(i, i % 2 === 0 ? blushA : blushB);
    }
    this.plumSpringPetalsMesh.instanceMatrix.needsUpdate = true;
    if (this.plumSpringPetalsMesh.instanceColor) {
      this.plumSpringPetalsMesh.instanceColor.needsUpdate = true;
    }
    treeGroup.add(this.plumSpringPetalsMesh);

    // 9. Fallen Autumn Leaves scattered around tree roots & nearby grass (64 crisp leaves)
    const leafGroundGeo = new THREE.CircleGeometry(0.068, 5);
    leafGroundGeo.rotateX(-Math.PI / 2);
    const leafGroundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const autumnGroundColors = [
      new THREE.Color(0xd97706),
      new THREE.Color(0xb45309),
      new THREE.Color(0xeab308),
      new THREE.Color(0x9a3412),
      new THREE.Color(0xc2410c),
    ];
    this.plumAutumnGroundMesh = new THREE.InstancedMesh(leafGroundGeo, leafGroundMat, 64);
    this.plumAutumnGroundMesh.name = 'Plum_Tree_Fallen_Autumn_Leaves';
    for (let i = 0; i < 64; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.32 + rand() * 2.15;
      dummy.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const s = 0.72 + rand() * 0.68;
      dummy.scale.set(s * 1.25, 1, s * 0.75);
      dummy.updateMatrix();
      this.plumAutumnGroundMesh.setMatrixAt(i, dummy.matrix);
      this.plumAutumnGroundMesh.setColorAt(i, autumnGroundColors[i % autumnGroundColors.length]);
    }
    this.plumAutumnGroundMesh.instanceMatrix.needsUpdate = true;
    if (this.plumAutumnGroundMesh.instanceColor) {
      this.plumAutumnGroundMesh.instanceColor.needsUpdate = true;
    }
    treeGroup.add(this.plumAutumnGroundMesh);
  }

  /**
   * Tall stately neighbouring garden tree behind the Summer House (matching both the 2D art
   * overhanging canopy and the lush backyard trees behind the Summer House in Photo 2!).
   * Uses the exact same botanical alpha-cutout leaf cards & seasonal palette.
   */
  private buildBackgroundGardenTree(): void {
    const rand = seededRand(8899);
    const { x: tx, z: tz } = GARDEN_LANDMARKS.backgroundTree;
    const g = new THREE.Group();
    g.name = 'Background_SummerHouse_Tree';
    g.position.set(tx, GRASS_Y, tz);

    const barkMat = new THREE.MeshStandardMaterial({
      color: 0xb99a80,
      map: createPlumBarkTexture(),
      roughness: 0.92,
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 2.95, 8), barkMat);
    trunk.position.y = 1.48;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const boughDirs = [
      new THREE.Vector3(0.7, 0.85, 0.35),
      new THREE.Vector3(-0.6, 0.9, 0.4),
      new THREE.Vector3(0.45, 0.95, -0.55),
      new THREE.Vector3(-0.4, 0.85, -0.55),
      new THREE.Vector3(0.1, 1.0, 0.1),
    ];
    const up = new THREE.Vector3(0, 1, 0);
    const tips: THREE.Vector3[] = [];
    for (const d of boughDirs) {
      const dir = d.clone().normalize();
      const len = 1.45 + rand() * 0.45;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.11, len, 6), barkMat);
      const start = new THREE.Vector3(0, 2.65, 0);
      const end = start.clone().addScaledVector(dir, len);
      limb.position.copy(start).add(end).multiplyScalar(0.5);
      limb.quaternion.setFromUnitVectors(up, dir);
      limb.castShadow = true;
      g.add(limb);
      tips.push(end);

      // Add 3 graceful secondary twigs per bough so bare Winter silhouette looks organic & lacy!
      for (let t = 0; t < 3; t++) {
        const subDir = dir
          .clone()
          .add(new THREE.Vector3((rand() - 0.5) * 0.85, 0.28 + rand() * 0.35, (rand() - 0.5) * 0.85))
          .normalize();
        const subLen = 0.72 + rand() * 0.48;
        const subStart = start.clone().lerp(end, 0.65 + rand() * 0.3);
        const subEnd = subStart.clone().addScaledVector(subDir, subLen);
        const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.036, subLen, 5), barkMat);
        twig.position.copy(subStart).add(subEnd).multiplyScalar(0.5);
        twig.quaternion.setFromUnitVectors(up, subDir);
        g.add(twig);
        tips.push(subEnd);
      }
    }

    const leafGeo = createBotanicalCardClusterGeometry(0.72);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createLeafClusterTexture(),
      alphaTest: 0.42,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    const mats: THREE.Matrix4[] = [];
    this.bgTreeSeeds = [];
    const dummy = new THREE.Object3D();
    for (const tip of tips) {
      for (let k = 0; k < 4; k++) {
        dummy.position.set(
          tip.x + (rand() - 0.5) * 1.1,
          tip.y + (rand() - 0.28) * 0.85,
          tip.z + (rand() - 0.5) * 1.1
        );
        dummy.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
        const s = 0.85 + rand() * 0.62;
        dummy.scale.set(s * 1.12, s * 0.92, s * 1.12);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
        this.bgTreeSeeds.push(rand());
      }
    }
    this.bgTreeCanopyMesh = new THREE.InstancedMesh(leafGeo, leafMat, mats.length);
    this.bgTreeCanopyMesh.name = 'Background_Tree_Canopy';
    this.bgTreeCanopyMesh.castShadow = true;
    this.bgTreeCanopyMesh.receiveShadow = true;
    mats.forEach((m, i) => this.bgTreeCanopyMesh.setMatrixAt(i, m));
    this.bgTreeCanopyMesh.instanceMatrix.needsUpdate = true;
    g.add(this.bgTreeCanopyMesh);

    this.root.add(g);
  }

  // ==================== 5. TRADITIONAL BRITISH PITCHED-ROOF WOODEN BIRD TABLE ====================

  private buildBirdTable(): void {
    const { x, z } = GARDEN_LANDMARKS.birdTable;
    const g = new THREE.Group();
    g.name = 'Garden_Wooden_Bird_Table';
    g.position.set(x, GRASS_Y, z);
    g.rotation.y = 0.35;

    const cedarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createWeatheredCedarTexture(),
      roughness: 0.86,
    });
    const roofSlateMat = new THREE.MeshStandardMaterial({ color: 0x525d69, roughness: 0.82 });
    const seedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createSeedMixTexture(),
      roughness: 0.92,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.84 });

    // Cross-footed sturdy timber base
    const footA = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.085), cedarMat);
    footA.position.y = 0.028;
    footA.castShadow = true;
    footA.receiveShadow = true;
    const footB = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.68), cedarMat);
    footB.position.y = 0.028;
    footB.castShadow = true;
    footB.receiveShadow = true;
    g.add(footA, footB);

    // Central wooden pedestal post + 4 angled base braces
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.18, 0.085), cedarMat);
    post.position.y = 0.62;
    post.castShadow = true;
    g.add(post);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.045), cedarMat);
      brace.position.set(Math.cos(a) * 0.14, 0.17, Math.sin(a) * 0.14);
      brace.rotation.set(Math.sin(a) * 0.68, 0, -Math.cos(a) * 0.68);
      brace.castShadow = true;
      g.add(brace);
    }

    // Raised wooden feeding tray + low perimeter rim
    const trayY = 1.22;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.036, 0.56), cedarMat);
    tray.position.y = trayY;
    tray.castShadow = true;
    tray.receiveShadow = true;
    g.add(tray);

    const rimH = 0.042;
    for (const [rx, rz, rw, rd] of [
      [0, -0.27, 0.58, 0.028],
      [0, 0.27, 0.58, 0.028],
      [-0.27, 0, 0.028, 0.54],
      [0.27, 0, 0.028, 0.54],
    ]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rd), cedarMat);
      rim.position.set(rx, trayY + 0.025, rz);
      g.add(rim);
    }

    // Scattered birdseed mound, tiny blue ceramic water saucer & half red apple on table!
    const seedPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.026, 10), seedMat);
    seedPatch.position.set(-0.07, trayY + 0.025, 0.04);
    g.add(seedPatch);

    const waterDish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.068, 0.022, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.28 })
    );
    waterDish.position.set(0.14, trayY + 0.026, -0.09);
    g.add(waterDish);

    const appleHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    appleHalf.position.set(0.11, trayY + 0.025, 0.13);
    g.add(appleHalf);

    // 4 corner roof pillars
    for (const [px, pz] of [
      [-0.22, -0.22],
      [0.22, -0.22],
      [-0.22, 0.22],
      [0.22, 0.22],
    ]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.34, 0.032), cedarMat);
      col.position.set(px, trayY + 0.18, pz);
      col.castShadow = true;
      g.add(col);
    }

    // Pitched apex roof (2 slanted slate-wood roof planes + cedar ridge beam + snow cap!)
    const roofBaseY = trayY + 0.42;
    for (const side of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.68), roofSlateMat);
      slope.position.set(side * 0.185, roofBaseY, 0);
      slope.rotation.z = -side * 0.54;
      slope.castShadow = true;
      slope.receiveShadow = true;
      g.add(slope);

      const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.028, 0.66), snowMat);
      snowSlab.position.set(side * 0.185, roofBaseY + 0.024, 0);
      snowSlab.rotation.z = -side * 0.54;
      snowSlab.visible = false;
      this.feederSnowCaps.push(snowSlab);
      g.add(snowSlab);
    }
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.7), cedarMat);
    ridge.position.set(0, roofBaseY + 0.115, 0);
    g.add(ridge);

    this.root.add(g);
  }

  // ==================== 6. HANGING TUBE SEED BIRD FEEDER & SHEPHERD'S CROOK STATION ====================

  private createHangingSeedBirdFeeder(accentHex = 0x1f5c3a): THREE.Group {
    const g = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.42,
      metalness: 0.45,
    });
    const chainMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f36,
      roughness: 0.45,
      metalness: 0.7,
    });
    const seedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createSeedMixTexture(),
      roughness: 0.85,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe2f3ff,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      metalness: 0.08,
    });

    // Thin metal hanging rod down from branch hook
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 5), chainMat);
    wire.position.y = -0.17;
    g.add(wire);

    // Rain-guard domed green metal hood
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.09, 12), metalMat);
    hood.position.y = -0.35;
    hood.castShadow = true;
    g.add(hood);

    // Inner seed column + outer clear polycarbonate tube
    const seedCore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.31, 10), seedMat);
    seedCore.position.y = -0.54;
    g.add(seedCore);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.34, 12), glassMat);
    tube.position.y = -0.54;
    g.add(tube);

    // Base seed catch dish + 2 crossed feeding perch bars
    const baseDish = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.032, 12), metalMat);
    baseDish.position.y = -0.72;
    baseDish.castShadow = true;
    g.add(baseDish);

    const perchGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.24, 5);
    perchGeo.rotateZ(Math.PI / 2);
    const p1 = new THREE.Mesh(perchGeo, chainMat);
    p1.position.y = -0.62;
    const p2 = new THREE.Mesh(perchGeo, chainMat);
    p2.position.y = -0.49;
    p2.rotation.y = Math.PI / 2;
    g.add(p1, p2);

    return g;
  }

  private buildShepherdCrookFeeder(): void {
    const { x, z } = GARDEN_LANDMARKS.shepherdFeeder;
    const g = new THREE.Group();
    g.name = 'Garden_Shepherd_Crook_Bird_Feeder';
    g.position.set(x, GRASS_Y, z);
    g.rotation.y = -0.5;

    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x22272e,
      roughness: 0.48,
      metalness: 0.72,
    });

    // Main slim wrought-iron pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.85, 8), ironMat);
    pole.position.y = 0.925;
    pole.castShadow = true;
    g.add(pole);

    // Decorative finial top
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), ironMat);
    finial.position.y = 1.88;
    g.add(finial);

    // Twin arched hanging arms (Left: Seed Tube Feeder, Right: Suet Fat-Ball Cage!)
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.024, 0.024), ironMat);
      arm.position.set(side * 0.21, 1.72, 0);
      arm.rotation.z = side * 0.14;
      g.add(arm);
    }

    const seedFeeder = this.createHangingSeedBirdFeeder(0x2d6a4f);
    seedFeeder.position.set(-0.38, 1.75, 0);
    this.crookFeederSwingers.push(seedFeeder);
    g.add(seedFeeder);

    // Suet Fat-Ball Ring Cage on right arm
    const suetGroup = new THREE.Group();
    suetGroup.position.set(0.38, 1.75, 0);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.28, 5), ironMat);
    wire.position.y = -0.14;
    const cage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.24, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x334155, wireframe: true })
    );
    cage.position.y = -0.38;
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xd4b47c, roughness: 0.9 });
    for (const by of [-0.31, -0.43]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), ballMat);
      ball.position.y = by;
      suetGroup.add(ball);
    }
    suetGroup.add(wire, cage);
    this.crookFeederSwingers.push(suetGroup);
    g.add(suetGroup);

    this.root.add(g);
  }

  // ==================== 7. WOODEN FLIP-TOP SQUIRREL FEEDERS (TREE & EAST POST) ====================

  private createWoodenSquirrelFeederBox(includeCornCob: boolean): THREE.Group {
    const g = new THREE.Group();
    const cedarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createWeatheredCedarTexture(),
      roughness: 0.85,
    });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.72 });
    const nutMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createSeedMixTexture(),
      roughness: 0.88,
    });
    const acrylicMat = new THREE.MeshStandardMaterial({
      color: 0xeef8ff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.14,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.84 });

    // Back mounting board + side cheeks
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.025), cedarMat);
    back.castShadow = true;
    g.add(back);

    for (const sx of [-0.105, 0.105]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.16), cedarMat);
      side.position.set(sx, -0.02, 0.08);
      side.castShadow = true;
      g.add(side);
    }

    // Golden peanuts/hazelnuts packed inside hopper + clear acrylic front window
    const nuts = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.12), nutMat);
    nuts.position.set(0, -0.04, 0.075);
    g.add(nuts);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.012), acrylicMat);
    glass.position.set(0, -0.02, 0.155);
    g.add(glass);

    // Extending wooden squirrel sitting perch ledge at the bottom front!
    const perch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.28), cedarMat);
    perch.position.set(0, -0.14, 0.14);
    perch.castShadow = true;
    perch.receiveShadow = true;
    g.add(perch);

    // Sloped hinged flip-top lid squirrels lift with their noses!
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.028, 0.22), lidMat);
    lid.position.set(0, 0.12, 0.095);
    lid.rotation.x = 0.24;
    lid.castShadow = true;
    g.add(lid);

    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.21), snowMat);
    snowCap.position.set(0, 0.142, 0.095);
    snowCap.rotation.x = 0.24;
    snowCap.visible = false;
    this.feederSnowCaps.push(snowCap);
    g.add(snowCap);

    // Optional bright yellow dried corn-cob mounted on the front perch spike!
    if (includeCornCob) {
      const cob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.032, 0.13, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 })
      );
      cob.position.set(0.08, -0.06, 0.22);
      cob.rotation.z = -0.25;
      cob.castShadow = true;
      g.add(cob);
    }

    return g;
  }

  private buildEastSquirrelFeederPost(): void {
    const { x, z } = GARDEN_LANDMARKS.eastSquirrelFeeder;
    const g = new THREE.Group();
    g.name = 'East_Garden_Squirrel_Feeder_Post';
    g.position.set(x, GRASS_Y, z);
    g.rotation.y = -Math.PI * 0.68; // Facing South-West toward Front Garden & camera

    const cedarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createWeatheredCedarTexture(),
      roughness: 0.88,
    });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), cedarMat);
    post.position.y = 0.575;
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);

    const box = this.createWoodenSquirrelFeederBox(true);
    box.position.set(0, 0.96, 0.06);
    g.add(box);

    this.root.add(g);
  }

  // ==================== 7b. AMBIENT BRITISH FEEDER BIRDS (ROBIN, BLUE TIT & BLACKBIRD) ====================

  private buildAmbientFeederBirds(): void {
    this.feederBirdsGroup.name = 'Ambient_Feeder_Birds_Flock';
    const speciesRoster: GardenBirdSpecies[] = ['robin', 'blue_tit', 'blackbird', 'blue_tit'];

    speciesRoster.forEach((species, idx) => {
      const mesh = buildGardenBirdMesh(species);
      const wingL = mesh.getObjectByName('BirdWingL') ?? null;
      const wingR = mesh.getObjectByName('BirdWingR') ?? null;
      const perchIdx = idx % FEEDER_PERCH_SPOTS.length;
      const perch = FEEDER_PERCH_SPOTS[perchIdx];

      // Stagger arrivals so 1 bird is immediately feeding and 3 more arrive over the opening seconds
      const startFeeding = idx === 0;
      const startFlyingIn = idx === 1;
      const actor: AmbientFeederBirdActor = {
        species,
        mesh,
        wingL,
        wingR,
        phase: startFeeding ? 'feeding' : startFlyingIn ? 'flying_in' : 'away',
        perchIdx,
        timer: startFeeding ? 8.5 : startFlyingIn ? 0 : 1.6 + (idx - 2) * 2.4,
        flightT: 0,
        flightDur: 2.35 + (idx % 2) * 0.45,
        startPos: new THREE.Vector3(
          perch.approachSkyPos.x,
          perch.approachSkyPos.y,
          perch.approachSkyPos.z
        ),
        endPos: new THREE.Vector3(perch.perchPos.x, perch.perchPos.y, perch.perchPos.z),
        peckSeed: idx * 1.9 + 0.5,
      };

      if (startFeeding) {
        mesh.position.copy(actor.endPos);
        mesh.rotation.set(0, perch.facingYaw, 0);
        mesh.visible = true;
      } else if (startFlyingIn) {
        mesh.position.copy(actor.startPos);
        mesh.visible = true;
      } else {
        mesh.position.copy(actor.startPos);
        mesh.visible = false;
      }

      this.feederBirds.push(actor);
      this.feederBirdsGroup.add(mesh);
    });

    this.root.add(this.feederBirdsGroup);
  }

  private pickFreeFeederPerch(excludeActor: AmbientFeederBirdActor): number {
    const used = new Set<number>();
    for (const b of this.feederBirds) {
      if (b !== excludeActor && b.phase !== 'away') {
        used.add(b.perchIdx);
      }
    }
    for (let attempt = 0; attempt < FEEDER_PERCH_SPOTS.length; attempt++) {
      const idx = (this.feederBirdSeq++ + attempt) % FEEDER_PERCH_SPOTS.length;
      if (!used.has(idx)) return idx;
    }
    return this.feederBirdSeq++ % FEEDER_PERCH_SPOTS.length;
  }

  private updateAmbientFeederBirds(dt: number): void {
    const sheltered = this.currentTimeOfDay === 'night' || this.currentWeather !== 'clear';

    for (const b of this.feederBirds) {
      const perch: FeederPerchSpec = FEEDER_PERCH_SPOTS[b.perchIdx];

      if (sheltered) {
        if (b.phase === 'feeding' || b.phase === 'flying_in') {
          b.phase = 'flying_out';
          b.flightT = 0;
          b.flightDur = 1.6;
          b.startPos.copy(b.mesh.position);
          b.endPos.set(
            perch.approachSkyPos.x,
            Math.max(2.6, perch.approachSkyPos.y + 0.6),
            perch.approachSkyPos.z
          );
        }
      }

      if (b.phase === 'away') {
        b.mesh.visible = false;
        if (sheltered) continue;
        b.timer -= dt;
        if (b.timer <= 0) {
          b.perchIdx = this.pickFreeFeederPerch(b);
          const nextPerch = FEEDER_PERCH_SPOTS[b.perchIdx];
          b.startPos.set(
            nextPerch.approachSkyPos.x,
            nextPerch.approachSkyPos.y,
            nextPerch.approachSkyPos.z
          );
          b.endPos.set(nextPerch.perchPos.x, nextPerch.perchPos.y, nextPerch.perchPos.z);
          b.flightT = 0;
          b.flightDur = 2.2 + (b.peckSeed % 0.9);
          b.phase = 'flying_in';
          b.mesh.position.copy(b.startPos);
          b.mesh.visible = true;
        }
        continue;
      }

      if (b.phase === 'flying_in' || b.phase === 'flying_out') {
        b.flightT = Math.min(1, b.flightT + dt / Math.max(0.5, b.flightDur));
        const t = b.flightT;
        const smooth = t * t * (3 - 2 * t);
        const nx = THREE.MathUtils.lerp(b.startPos.x, b.endPos.x, smooth);
        const nz = THREE.MathUtils.lerp(b.startPos.z, b.endPos.z, smooth);
        // Raised parabolic aerial arc strictly clears all garden walls, fences & bushes (y >= 1.5m until final perch descent!)
        const linearY = THREE.MathUtils.lerp(b.startPos.y, b.endPos.y, smooth);
        const arcLift = Math.sin(t * Math.PI) * 1.35;
        const ny = linearY + arcLift;

        const dx = nx - b.mesh.position.x;
        const dz = nz - b.mesh.position.z;
        b.mesh.position.set(nx, ny, nz);
        if (Math.hypot(dx, dz) > 0.001) {
          b.mesh.rotation.y = Math.atan2(dx, dz);
        }
        b.mesh.rotation.x = b.phase === 'flying_in' ? 0.14 : -0.18;
        b.mesh.visible = true;

        // Crisp wing flapping in flight
        const flap = Math.sin(this.animTime * 28 + b.peckSeed) * 0.72;
        if (b.wingL) b.wingL.rotation.z = flap;
        if (b.wingR) b.wingR.rotation.z = -flap;

        if (t >= 1) {
          if (b.phase === 'flying_in') {
            b.phase = 'feeding';
            b.timer = 7.5 + ((b.peckSeed * 3.1) % 6.5);
            b.mesh.position.copy(b.endPos);
            b.mesh.rotation.set(0, perch.facingYaw, 0);
            if (b.wingL) b.wingL.rotation.z = 0;
            if (b.wingR) b.wingR.rotation.z = 0;
          } else {
            b.phase = 'away';
            b.timer = 4.5 + ((b.peckSeed * 2.7) % 6.0);
            b.mesh.visible = false;
          }
        }
        continue;
      }

      // Perched & pecking happily on feeder!
      b.timer -= dt;
      b.mesh.visible = true;
      const peckWave = Math.sin(this.animTime * 4.4 + b.peckSeed);
      const isPecking = peckWave > 0.45;
      const peckPitch = isPecking ? (peckWave - 0.45) * 0.95 : 0;
      const lookYaw = Math.sin(this.animTime * 1.1 + b.peckSeed) * 0.42;
      b.mesh.position.set(
        perch.perchPos.x,
        perch.perchPos.y + (isPecking ? -0.008 : 0),
        perch.perchPos.z
      );
      b.mesh.rotation.set(peckPitch, perch.facingYaw + lookYaw, 0);
      const wingTwitch = Math.sin(this.animTime * 3.2 + b.peckSeed) > 0.92 ? 0.16 : 0;
      if (b.wingL) b.wingL.rotation.z = wingTwitch;
      if (b.wingR) b.wingR.rotation.z = -wingTwitch;

      if (b.timer <= 0) {
        b.phase = 'flying_out';
        b.flightT = 0;
        b.flightDur = 2.0;
        b.startPos.copy(b.mesh.position);
        b.endPos.set(
          perch.approachSkyPos.x,
          perch.approachSkyPos.y + 0.4,
          perch.approachSkyPos.z
        );
      }
    }
  }

  getFeederBirdSnapshot(): ReadonlyArray<AmbientFeederBirdSnapshot> {
    return this.feederBirds.map((b) => ({
      species: b.species,
      phase: b.phase,
      pos: { x: b.mesh.position.x, y: b.mesh.position.y, z: b.mesh.position.z },
      feederName: FEEDER_PERCH_SPOTS[b.perchIdx].feederName,
    }));
  }

  // ==================== 8. SEASONAL & WEATHER APPEARANCE ENGINE ====================

  setEnvironment(
    season: SeasonKind,
    weather: WeatherKind,
    timeOfDay: TimeOfDay = this.currentTimeOfDay
  ): void {
    this.currentSeason = season;
    this.currentWeather = weather;
    this.currentTimeOfDay = timeOfDay;
    const snowing = weather === 'snow';
    const isCosyGlow = timeOfDay === 'evening' || timeOfDay === 'night';

    // 1. Update realistic lawn texture & 3D grass tuft tints
    this.lawnMat.map = createRealisticLawnTexture(season, snowing);
    this.lawnMat.needsUpdate = true;

    const grassPalette: Record<SeasonKind, [number, number]> = {
      spring: [0x65ab47, 0x82c45e],
      summer: [0x518d3a, 0x6ba84d],
      autumn: [0x6f843f, 0x9b8644],
      winter: [0x5c7550, 0x7a9072],
    };
    const [gLo, gHi] = grassPalette[season];
    const colA = new THREE.Color(gLo);
    const colB = new THREE.Color(gHi);
    const snowTint = new THREE.Color(0xdbeafe);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < this.grassTuftCount; i++) {
      tmpCol.copy(colA).lerp(colB, (i * 0.37) % 1);
      if (snowing) tmpCol.lerp(snowTint, 0.45);
      this.grassTuftsMesh.setColorAt(i, tmpCol);
    }
    if (this.grassTuftsMesh.instanceColor) this.grassTuftsMesh.instanceColor.needsUpdate = true;

    // 2. Update realistic multi-layered bushes (foliage palette + seasonal buds/berries + snow)
    const bushPalette: Record<SeasonKind, [number, number]> = {
      spring: [0x4c9344, 0x76bf58],
      summer: [0x3d823b, 0x62ab50],
      autumn: [0x61823b, 0xb57533],
      winter: [0x3b6343, 0x57805e],
    };
    const [bLo, bHi] = bushPalette[season];
    const bColA = new THREE.Color(bLo);
    const bColB = new THREE.Color(bHi);
    for (let i = 0; i < this.bushFoliageMeta.length; i++) {
      tmpCol.copy(bColA).lerp(bColB, Math.min(1, this.bushFoliageMeta[i].shade));
      if (snowing) tmpCol.lerp(snowTint, 0.25);
      this.bushFoliageMesh.setColorAt(i, tmpCol);
    }
    if (this.bushFoliageMesh.instanceColor) this.bushFoliageMesh.instanceColor.needsUpdate = true;

    // Bush accents: white/pink spring buds, hidden in summer, red holly/hawthorn berries in autumn & winter!
    this.bushAccentMesh.visible = season !== 'summer';
    const accentColor =
      season === 'spring'
        ? new THREE.Color(0xfce7f3)
        : new THREE.Color(0xdc2626);
    for (let i = 0; i < this.bushAccentMesh.count; i++) {
      this.bushAccentMesh.setColorAt(i, accentColor);
    }
    if (this.bushAccentMesh.instanceColor) this.bushAccentMesh.instanceColor.needsUpdate = true;
    this.bushSnowMesh.visible = snowing;

    // 3. Update 4-Season Victoria Plum Tree & Background Garden Tree!
    if (season === 'winter') {
      // Graceful bare orchard branches in Winter!
      this.plumCanopyMesh.visible = false;
      this.bgTreeCanopyMesh.visible = false;
      this.plumBlossomsMesh.visible = false;
      this.plumFruitMesh.visible = false;
      this.plumSpringPetalsMesh.visible = false;
      this.plumAutumnGroundMesh.visible = false;
      this.plumBranchSnowGroup.visible = true; // Subtle winter frost/snow ridge along winter boughs
      (this.plumBranchSnowGroup.children as THREE.Mesh[]).forEach((m) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        const nextTransparent = !snowing;
        const prevTransparent = mat.transparent;
        mat.opacity = snowing ? 1.0 : 0.45;
        mat.transparent = nextTransparent;
        if (nextTransparent !== prevTransparent) {
          mat.needsUpdate = true;
        }
      });
    } else {
      this.plumCanopyMesh.visible = true;
      this.bgTreeCanopyMesh.visible = true;
      this.plumBlossomsMesh.visible = season === 'spring';
      this.plumSpringPetalsMesh.visible = season === 'spring';
      this.plumFruitMesh.visible = season === 'summer';
      this.plumAutumnGroundMesh.visible = season === 'autumn';
      this.plumBranchSnowGroup.visible = snowing;
      if (snowing) {
        (this.plumBranchSnowGroup.children as THREE.Mesh[]).forEach((m) => {
          const mat = m.material as THREE.MeshStandardMaterial;
          const prevTransparent = mat.transparent;
          mat.opacity = 1.0;
          mat.transparent = false;
          if (prevTransparent) {
            mat.needsUpdate = true;
          }
        });
      }

      const springColors = [0x6db54c, 0x86cc5e, 0x5aa041, 0x98db70];
      const summerColors = [0x438a40, 0x54a04c, 0x65b255, 0x387837];
      const autumnColors = [0xe08212, 0xc25b0c, 0xf2bf18, 0xc72822, 0xd14b14];
      const chosen =
        season === 'spring'
          ? springColors
          : season === 'summer'
            ? summerColors
            : autumnColors;

      for (let i = 0; i < this.plumCanopySeeds.length; i++) {
        const idx = Math.floor(this.plumCanopySeeds[i] * chosen.length) % chosen.length;
        tmpCol.setHex(chosen[idx]);
        if (snowing) tmpCol.lerp(snowTint, 0.35);
        this.plumCanopyMesh.setColorAt(i, tmpCol);
      }
      if (this.plumCanopyMesh.instanceColor) this.plumCanopyMesh.instanceColor.needsUpdate = true;

      for (let i = 0; i < this.bgTreeSeeds.length; i++) {
        const idx = Math.floor(this.bgTreeSeeds[i] * chosen.length) % chosen.length;
        tmpCol.setHex(chosen[idx]).multiplyScalar(0.92);
        if (snowing) tmpCol.lerp(snowTint, 0.35);
        this.bgTreeCanopyMesh.setColorAt(i, tmpCol);
      }
      if (this.bgTreeCanopyMesh.instanceColor) this.bgTreeCanopyMesh.instanceColor.needsUpdate = true;
    }

    // 4. Snow caps on Bird Table, Squirrel Feeders, Summer House roof, brick walls & wheelie bins
    for (const cap of this.feederSnowCaps) {
      cap.visible = snowing;
    }

    // 5. Warm Dusk & Night glow for North Wall Festoon Globe Lights & Summer House French doors (0 extra PointLights!)
    this.festoonBulbMat.emissiveIntensity =
      timeOfDay === 'night' ? 2.1 : timeOfDay === 'evening' ? 1.25 : 0.05;
    this.festoonBulbMat.color.setHex(isCosyGlow ? 0xfff3c4 : 0xf4f4ef);

    this.summerHouseInteriorMat.emissiveIntensity =
      timeOfDay === 'night' ? 1.05 : timeOfDay === 'evening' ? 0.55 : 0.04;
    this.summerHouseGlassMat.emissiveIntensity =
      timeOfDay === 'night' ? 0.42 : timeOfDay === 'evening' ? 0.22 : 0.02;
    this.summerHouseGlassMat.opacity = isCosyGlow ? 0.36 : 0.46;

    // 6. Sync parked 2009 BMW 335i E93 convertible lights & roof snow cap
    this.bmwCar.setEnvironment(snowing, timeOfDay);
  }

  /** Ultra-lightweight gentle breeze sway on Plum Tree canopy & hanging bird feeders + BMW roof animation. */
  update(dt: number): void {
    this.animTime += dt;
    const breezeAmp = this.currentWeather === 'rain' ? 0.022 : 0.011;
    this.plumCanopyPivot.rotation.z = Math.sin(this.animTime * 0.85) * breezeAmp;
    this.plumCanopyPivot.rotation.x = Math.cos(this.animTime * 0.62) * (breezeAmp * 0.6);

    const feederSway = Math.sin(this.animTime * 1.45) * (breezeAmp * 2.4);
    this.treeBirdFeederPivot.rotation.z = feederSway;
    for (let i = 0; i < this.crookFeederSwingers.length; i++) {
      this.crookFeederSwingers[i].rotation.z = Math.sin(this.animTime * 1.55 + i * 1.3) * (breezeAmp * 2.2);
    }

    this.bmwCar.update(dt);
    this.updateAmbientFeederBirds(dt);
  }

  getGardenStats(): GardenStats {
    const roofState = this.bmwCar.getRoofState();
    let feederBirdsFeeding = 0;
    for (const b of this.feederBirds) {
      if (b.phase === 'feeding') feederBirdsFeeding++;
    }
    return {
      season: this.currentSeason,
      weather: this.currentWeather,
      timeOfDay: this.currentTimeOfDay,
      grassTuftCount: this.grassTuftCount,
      bushCount: GARDEN_LANDMARKS.bushes.length,
      plumCanopyVisible: this.plumCanopyMesh.visible,
      plumBlossomsVisible: this.plumBlossomsMesh.visible,
      plumFruitVisible: this.plumFruitMesh.visible,
      autumnGroundLeavesVisible: this.plumAutumnGroundMesh.visible,
      snowCapsVisible: this.feederSnowCaps.some((c) => c.visible),
      festoonLightsGlowing: this.festoonBulbMat.emissiveIntensity >= 0.5,
      summerHouseLit: this.summerHouseInteriorMat.emissiveIntensity >= 0.35,
      bmwRoofTarget: roofState.target,
      bmwRoofProgress: roofState.progress,
      feederBirdCount: this.feederBirds.length,
      feederBirdsFeeding,
      feederBirdSpecies: this.feederBirds.map((b) => b.species),
    };
  }
}
