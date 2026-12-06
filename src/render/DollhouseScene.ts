import * as THREE from 'three';
import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
  ROOM_ZONES,
  SLAB_THICKNESS,
  STAIRCASE,
  TILE_SIZE,
  isInsideHouse,
  type FloorIndex,
  type RoomZone,
} from '../config/houseLayout';
import { WallCutawaySystem, type WallCutawayMode } from './WallCutaway';
import { disposeObject3D } from './resourceManager';
import {
  createBrownCarpetTexture,
  createFloorPatternTexture,
} from './textures/DollhouseTextureFactory';
import {
  DollhouseVfxController,
  type GardenFlowerKind,
} from './vfx/DollhouseVfxController';

export type FloorViewMode = 'downstairs' | 'upstairs' | 'both';
export type { GardenFlowerKind };

export class DollhouseScene {
  readonly scene = new THREE.Scene();
  readonly walls = new WallCutawaySystem();
  readonly floorContainers: [THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
  ];
  readonly floorPickPlanes: [THREE.Mesh, THREE.Mesh];
  readonly vfx: DollhouseVfxController;

  private floorMode: FloorViewMode = 'both';
  private navDebugGroup = new THREE.Group();
  private buildGridOverlay: [THREE.LineSegments, THREE.LineSegments];
  private targetRing: THREE.Mesh;
  private targetRingTimer = 0;

  // Fixed always-visible 2-light VFX pool (intensity = 0 when idle -> ZERO WebGL NUM_POINT_LIGHTS shader recompiles!)
  private vfxLightPrimary!: THREE.PointLight;
  private vfxLightSecondary!: THREE.PointLight;

  constructor() {
    this.scene.background = new THREE.Color(0xcdeaff);
    this.scene.fog = new THREE.Fog(0xdaf0ff, 26, 52);

    this.setupLighting();
    this.buildGardenGround();

    this.floorContainers[0].name = 'Floor_0_Container';
    this.floorContainers[1].name = 'Floor_1_Container';
    this.scene.add(this.floorContainers[0], this.floorContainers[1]);

    this.buildFloorSlabs();
    this.buildStaircase();

    this.floorContainers[0].add(this.walls.floorGroups[0]);
    this.floorContainers[1].add(this.walls.floorGroups[1]);

    // Invisible raycast planes for clicking floors cleanly
    this.floorPickPlanes = [
      this.createFloorPickPlane(0),
      this.createFloorPickPlane(1),
    ];

    // Build/Move Mode crisp 0.5m grid overlays
    this.buildGridOverlay = [
      this.createTileGridOverlay(0),
      this.createTileGridOverlay(1),
    ];
    this.floorContainers[0].add(this.buildGridOverlay[0]);
    this.floorContainers[1].add(this.buildGridOverlay[1]);

    // Click-to-move Sims ring indicator
    const ringGeo = new THREE.RingGeometry(0.16, 0.25, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    this.targetRing = new THREE.Mesh(ringGeo, ringMat);
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    this.navDebugGroup.visible = false;
    this.scene.add(this.navDebugGroup);

    // Modular VFX controller managing all scene VFX, garden life & pooled VFX lights
    this.vfx = new DollhouseVfxController(
      this.scene,
      this.vfxLightPrimary,
      this.vfxLightSecondary
    );
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x84a57e, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4df, 1.35);
    sun.position.set(16, 22, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    const d = 13;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Gentle warm interior fill lights so both floors glow cosily
    const livingFill = new THREE.PointLight(0xffe7c2, 0.55, 11);
    livingFill.position.set(8.5, 2.4, 3.8);
    this.scene.add(livingFill);

    const bedroomFill = new THREE.PointLight(0xfff0d9, 0.5, 11);
    bedroomFill.position.set(8.2, 5.4, 3.5);
    this.scene.add(bedroomFill);

    // Fixed always-visible 2-light VFX pool (dialed to intensity=0 when unused -> zero GLSL recompilations!)
    this.vfxLightPrimary = new THREE.PointLight(0x7dd3fc, 0, 14, 1.35);
    this.vfxLightPrimary.name = 'PooledVfxLight_Primary';
    this.scene.add(this.vfxLightPrimary);

    this.vfxLightSecondary = new THREE.PointLight(0x2563eb, 0, 12, 1.4);
    this.vfxLightSecondary.name = 'PooledVfxLight_Secondary';
    this.scene.add(this.vfxLightSecondary);
  }

  private buildGardenGround(): void {
    const worldW = GRID_WIDTH * TILE_SIZE;
    const worldD = GRID_DEPTH * TILE_SIZE;

    // Lush stylized lawn base
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(16.5, 17.5, 0.3, 40),
      new THREE.MeshStandardMaterial({ color: 0x7cb96b, roughness: 0.95 })
    );
    grass.position.set(worldW / 2, -0.26, worldD / 2);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // True L-shaped foundation plinth under Left Wing (X:0..10, Z:0..10) + Right Wing (X:10..25, Z:0..14)
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.9 });
    const plinthLeft = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.24, 5.45), plinthMat);
    plinthLeft.position.set(2.55, -0.13, 2.5);
    plinthLeft.receiveShadow = true;
    const plinthRight = new THREE.Mesh(new THREE.BoxGeometry(7.95, 0.24, 7.45), plinthMat);
    plinthRight.position.set(8.75, -0.13, 3.5);
    plinthRight.receiveShadow = true;
    this.scene.add(plinthLeft, plinthRight);

    // Outdoor Back Patio tucked neatly into the L-shaped back recess (X: 0..10, Z: 10..14)
    // directly outside the South Kitchen Back Door (Z=10, X: 6..8)!
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(4.75, 0.08, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xc9b9a3, roughness: 0.88 })
    );
    patio.position.set(2.42, -0.08, 6.02);
    patio.receiveShadow = true;
    this.scene.add(patio);

    // East Front garden stepping stones leading out from the "KANDY" Front Door (X=25, Z: 1..3 -> z=1.0m)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 1.15), stoneMat);
      stone.position.set(worldW + 0.58 + i * 0.65, -0.07, 1.0);
      stone.receiveShadow = true;
      this.scene.add(stone);
    }

    // Cute cartoon garden hedges & bushes flanking the L-shaped dollhouse
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x4b8f4c, roughness: 0.9 });
    const bushSpots: Array<[number, number, number]> = [
      [-1.3, 0.4, 1.1],
      [-1.4, 0.35, 4.3],
      [worldW + 1.2, 0.42, 3.8],
      [worldW + 1.1, 0.36, 6.2],
      [1.2, 0.38, worldD + 1.05],
    ];
    for (const [bx, by, bz] of bushSpots) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), bushMat);
      bush.scale.set(1.15, 0.82, 1.0);
      bush.position.set(bx, by - 0.1, bz);
      bush.castShadow = true;
      bush.receiveShadow = true;
      this.scene.add(bush);
    }
  }

  private buildFloorSlabs(): void {
    const st = STAIRCASE.footprint;

    const makeZoneMat = (zone: RoomZone, wTiles?: number, hTiles?: number) => {
      const tex = createFloorPatternTexture(zone, wTiles, hTiles);
      const roughness =
        zone.floorPattern === 'slate_herringbone'
          ? 0.54
          : zone.floorPattern === 'oak_strip'
            ? 0.58
            : zone.floorPattern === 'bath_stripe'
              ? 0.46
              : zone.floorPattern === 'brown_carpet'
                ? 0.94
                : 0.82;
      return new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness,
        metalness:
          zone.floorPattern === 'slate_herringbone'
            ? 0.06
            : zone.floorPattern === 'bath_stripe'
              ? 0.04
              : zone.floorPattern === 'brown_carpet'
                ? 0.0
                : 0.02,
      });
    };

    for (const zone of ROOM_ZONES) {
      const yTop = zone.floor * FLOOR_HEIGHT;

      // On Floor 1 Landing (X: 10..17, Z: 0..4), carve cleanly around the
      // stairwell opening (X: 10..15, Z: 0..2) so the cutout is physically open!
      if (zone.floor === 1 && zone.id === 'landing') {
        const subRects = [
          // Wide 1.0m top landing strip east of stairwell: X 15..17, Z 0..2
          {
            x: st.x + st.w,
            z: zone.z,
            w: zone.x + zone.w - (st.x + st.w),
            h: st.h,
          },
          // South landing hallway connecting Bathroom, Top Landing & Bedroom 2: X 10..17, Z 2..4
          {
            x: zone.x,
            z: st.z + st.h,
            w: zone.w,
            h: zone.z + zone.h - (st.z + st.h),
          },
        ];
        for (const r of subRects) {
          this.addFloorSlabPiece(
            zone.floor,
            r.x,
            r.z,
            r.w,
            r.h,
            yTop,
            makeZoneMat(zone, r.w, r.h)
          );
        }
      } else {
        this.addFloorSlabPiece(
          zone.floor,
          zone.x,
          zone.z,
          zone.w,
          zone.h,
          yTop,
          makeZoneMat(zone)
        );
      }
    }
  }

  private addFloorSlabPiece(
    floor: FloorIndex,
    x: number,
    z: number,
    w: number,
    h: number,
    yTop: number,
    topMat: THREE.Material
  ): void {
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xc2b29e, roughness: 0.9 });
    const geo = new THREE.BoxGeometry(w * TILE_SIZE, SLAB_THICKNESS, h * TILE_SIZE);
    const mesh = new THREE.Mesh(geo, [
      sideMat,
      sideMat,
      topMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    mesh.position.set(
      (x + w / 2) * TILE_SIZE,
      yTop - SLAB_THICKNESS / 2,
      (z + h / 2) * TILE_SIZE
    );
    mesh.receiveShadow = true;
    mesh.castShadow = floor === 1;
    this.floorContainers[floor].add(mesh);
  }

  /**
   * Builds Kandy's signature Left-to-Right (West -> East) open-underneath staircase:
   * - Plush brown carpeted steps & 2 angled bottom-left winder steps (5 tiles = 2.5m run)
   * - Crisp white painted square newel post with flat cap & lower side panel
   * - Three bold parallel white diagonal bars (outer stringer + middle rail + top handrail)
   * - Smooth sloped white soffit leaving the floor & wall TV space open underneath!
   */
  private buildStaircase(): void {
    const stairGroup = new THREE.Group();
    stairGroup.name = 'Working_Staircase';

    const st = STAIRCASE.footprint;
    const leftX = st.x * TILE_SIZE; // x = 5.0m (flush with Kitchen divider wall)
    const rightX = (st.x + st.w) * TILE_SIZE; // x = 7.5m (meets wide 1.0m top landing)
    const width = st.h * TILE_SIZE; // 1.0m depth (z: 0.0 -> 1.0m)
    const centerZ = (st.z + st.h / 2) * TILE_SIZE; // z = 0.5m
    const frontZ = (st.z + st.h) * TILE_SIZE; // z = 1.0m (Living Room facing side)

    const carpetTex = createBrownCarpetTexture(2, 2);
    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, // Full texture brightness so warm taupe-brown reads clearly!
      map: carpetTex,
      roughness: 0.94,
    });
    const carpetDarkMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfc6,
      map: carpetTex,
      roughness: 0.96,
    });
    const whitePaintMat = new THREE.MeshStandardMaterial({
      color: 0xf4f3ef,
      roughness: 0.52,
      metalness: 0.02,
    });

    // 1. Bottom-left 2 carpeted winder turn steps (0.72m wide, matching climbWaypoints!)
    const winderW = 0.72;
    // Winder Step 1 (bottom entry pad facing South into Living Room)
    const winder1 = new THREE.Mesh(
      new THREE.BoxGeometry(winderW, 0.24, width + 0.06),
      carpetMat
    );
    winder1.position.set(leftX + winderW / 2, 0.12, centerZ + 0.03);
    winder1.castShadow = true;
    winder1.receiveShadow = true;
    stairGroup.add(winder1);

    // Winder Step 2 (upper corner angled turn step)
    const winder2 = new THREE.Mesh(
      new THREE.BoxGeometry(winderW, 0.24, width * 0.62),
      carpetMat
    );
    winder2.position.set(leftX + winderW / 2, 0.36, 0.33);
    winder2.castShadow = true;
    winder2.receiveShadow = true;
    stairGroup.add(winder2);

    // Angled diagonal winder nose strip for authentic curved-turn feel
    const winderDiag = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.235, 0.26),
      carpetDarkMat
    );
    winderDiag.position.set(leftX + winderW * 0.56, 0.358, 0.64);
    winderDiag.rotation.y = 0.55;
    stairGroup.add(winderDiag);

    // Small crisp white side enclosure panel right under the newel post (just like photo!)
    const basePanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.72, 0.06),
      whitePaintMat
    );
    basePanel.position.set(leftX + winderW + 0.09, 0.36, frontZ - 0.04);
    basePanel.castShadow = true;
    basePanel.receiveShadow = true;
    stairGroup.add(basePanel);

    // 2. Main Open-Underneath Flight (10 brown-carpeted steps rising Left -> Right)
    const flightStartX = leftX + winderW; // x = 5.72m
    const flightRun = rightX - flightStartX; // 1.78m
    const flightStartY = 0.48;
    const flightRise = FLOOR_HEIGHT - flightStartY; // 2.52m
    const mainSteps = STAIRCASE.stepCount - 2; // 10 steps
    const stepRun = flightRun / mainSteps;
    const stepRise = flightRise / mainSteps;

    for (let i = 0; i < mainSteps; i++) {
      const treadY = flightStartY + (i + 1) * stepRise;
      const xCenter = flightStartX + (i + 0.5) * stepRun;

      // Plush brown carpeted tread & riser step block (OPEN underneath — does not touch y=0!)
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(stepRun + 0.03, 0.065, width - 0.08),
        carpetMat
      );
      tread.position.set(xCenter, treadY - 0.03, centerZ);
      tread.castShadow = true;
      tread.receiveShadow = true;
      stairGroup.add(tread);

      const riser = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, stepRise + 0.03, width - 0.08),
        carpetDarkMat
      );
      riser.position.set(xCenter - stepRun / 2 + 0.02, treadY - stepRise / 2, centerZ);
      riser.castShadow = true;
      riser.receiveShadow = true;
      stairGroup.add(riser);
    }

    // 3. Smooth Sloped White Painted Underside Soffit (leaving floor & TV open beneath!)
    const slopeLen = Math.hypot(flightRun, flightRise);
    const slopeAngle = Math.atan2(flightRise, flightRun); // positive angle rising Left -> Right!
    const midFlightX = (flightStartX + rightX) / 2;
    const midFlightY = (flightStartY + FLOOR_HEIGHT) / 2;

    const soffit = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen + 0.16, 0.16, width - 0.06),
      whitePaintMat
    );
    soffit.position.set(midFlightX, midFlightY - 0.16, centerZ);
    soffit.rotation.z = slopeAngle;
    soffit.castShadow = true;
    soffit.receiveShadow = true;
    stairGroup.add(soffit);

    // 4. Crisp White Square Newel Post + Flat Cap at Bottom-Left of Flight
    const newelX = flightStartX - 0.02;
    const newelH = 1.66;
    const newel = new THREE.Mesh(
      new THREE.BoxGeometry(0.095, newelH, 0.095),
      whitePaintMat
    );
    newel.position.set(newelX, newelH / 2, frontZ - 0.045);
    newel.castShadow = true;
    newel.receiveShadow = true;
    stairGroup.add(newel);

    const newelCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.032, 0.14),
      whitePaintMat
    );
    newelCap.position.set(newelX, newelH + 0.016, frontZ - 0.045);
    newelCap.castShadow = true;
    stairGroup.add(newelCap);

    // 5. Iconic 3 Bold Parallel White Diagonal Bars — each trimmed cleanly FLUSH at the ceiling (y = 2.86m) just like the photo!
    const slopeTan = flightRise / flightRun;
    const ceilingY = FLOOR_HEIGHT - SLAB_THICKNESS; // 2.82m (underside of Floor 1 slab)
    const railSpecs = [
      { yStart: 0.56, yEnd: ceilingY + 0.08, height: 0.26, depth: 0.058 }, // Wide outer white stringer
      { yStart: 1.04, yEnd: ceilingY + 0.02, height: 0.12, depth: 0.048 }, // Middle parallel white rail
      { yStart: 1.48, yEnd: ceilingY + 0.02, height: 0.11, depth: 0.068 }, // Top white handrail
    ];
    for (const r of railSpecs) {
      const xStart = newelX;
      const xEnd = xStart + (r.yEnd - r.yStart) / slopeTan;
      const barLen = Math.hypot(xEnd - xStart, r.yEnd - r.yStart);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(barLen, r.height, r.depth),
        whitePaintMat
      );
      bar.position.set(
        (xStart + xEnd) / 2,
        (r.yStart + r.yEnd) / 2,
        frontZ - 0.045
      );
      bar.rotation.z = slopeAngle;
      bar.castShadow = true;
      bar.receiveShadow = true;
      stairGroup.add(bar);
    }

    // Add stairs to Floor 0 container (visible in Downstairs & Full Cutaway)
    this.floorContainers[0].add(stairGroup);

    // 6. Matching Crisp White Modern Upstairs Balustrade around Stairwell Opening (Floor 1)
    const balustrade = new THREE.Group();
    const totalLen = st.w * TILE_SIZE; // 3.0m
    // Top + mid horizontal white rails along south edge of cutout (matching downstairs modern bars!)
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.06, 0.08, 0.07),
      whitePaintMat
    );
    topRail.position.set(leftX + totalLen / 2, FLOOR_HEIGHT + 0.84, frontZ);
    topRail.castShadow = true;
    balustrade.add(topRail);

    const midRail = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.04, 0.08, 0.05),
      whitePaintMat
    );
    midRail.position.set(leftX + totalLen / 2, FLOOR_HEIGHT + 0.46, frontZ);
    balustrade.add(midRail);

    const baseCurb = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.06, 0.12, 0.06),
      whitePaintMat
    );
    baseCurb.position.set(leftX + totalLen / 2, FLOOR_HEIGHT + 0.06, frontZ);
    balustrade.add(baseCurb);

    // End square newel posts on Floor 1 landing
    for (const px of [leftX + 0.05, rightX]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.9, 0.09), whitePaintMat);
      post.position.set(px, FLOOR_HEIGHT + 0.45, frontZ);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.13), whitePaintMat);
      cap.position.set(px, FLOOR_HEIGHT + 0.915, frontZ);
      balustrade.add(post, cap);
    }
    this.floorContainers[1].add(balustrade);
  }

  private createFloorPickPlane(floor: FloorIndex): THREE.Mesh {
    const w = GRID_WIDTH * TILE_SIZE;
    const d = GRID_DEPTH * TILE_SIZE;
    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(w / 2, floor * FLOOR_HEIGHT + 0.01, d / 2);
    mesh.userData = { floorPickPlane: floor };
    this.scene.add(mesh);
    return mesh;
  }

  private createTileGridOverlay(floor: FloorIndex): THREE.LineSegments {
    // Build a crisp emerald L-shaped 0.5m line grid matching ONLY the indoor house tiles!
    const st = STAIRCASE.footprint;
    const isGridTile = (x: number, z: number): boolean => {
      if (!isInsideHouse(x, z)) return false;
      if (
        floor === 1 &&
        x >= st.x &&
        x < st.x + st.w &&
        z >= st.z &&
        z < st.z + st.h
      ) {
        return false; // Keep stairwell opening cutout free of floor grid lines
      }
      return true;
    };

    const pts: number[] = [];
    for (let z = 0; z < GRID_DEPTH; z++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (!isGridTile(x, z)) continue;
        const x0 = x * TILE_SIZE;
        const x1 = (x + 1) * TILE_SIZE;
        const z0 = z * TILE_SIZE;
        const z1 = (z + 1) * TILE_SIZE;
        pts.push(x0, 0, z0, x1, 0, z0);
        pts.push(x0, 0, z0, x0, 0, z1);
        if (!isGridTile(x + 1, z)) pts.push(x1, 0, z0, x1, 0, z1);
        if (!isGridTile(x, z + 1)) pts.push(x0, 0, z1, x1, 0, z1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
    });
    const grid = new THREE.LineSegments(geo, mat);
    grid.position.set(0, floor * FLOOR_HEIGHT + 0.025, 0);
    grid.visible = false;
    return grid;
  }

  setBuildGridVisible(visible: boolean): void {
    this.buildGridOverlay[0].visible = visible;
    this.buildGridOverlay[1].visible = visible && this.floorMode !== 'downstairs';
  }

  setFloorMode(mode: FloorViewMode): void {
    this.floorMode = mode;
    this.vfx.setFloorMode(mode);
    const showF0 = true; // Floor 0 remains visible beneath Floor 1 in Upstairs view (Sims style)
    const showF1 = mode !== 'downstairs';

    this.floorContainers[0].visible = showF0;
    this.floorContainers[1].visible = showF1;
    this.walls.setFloorVisibility(showF0, showF1);

    this.floorPickPlanes[0].visible = true;
    this.floorPickPlanes[1].visible = showF1;
  }

  getFloorMode(): FloorViewMode {
    return this.floorMode;
  }

  setWallMode(mode: WallCutawayMode): void {
    this.walls.mode = mode;
  }

  getWallMode(): WallCutawayMode {
    return this.walls.mode;
  }

  setDoorOpen(which: 'front' | 'back', open: boolean): void {
    this.walls.setDoorOpen(which, open);
  }

  setCatFlapOpen(dir: -1 | 0 | 1): void {
    this.walls.setCatFlapOpen(dir);
  }

  // ---------- Delegated VFX & Garden Life API (100% Backwards-Compatible Facade) ----------
  spawnGardenFlower(kind: GardenFlowerKind, x: number, z: number): void {
    this.vfx.spawnGardenFlower(kind, x, z);
  }

  clearGardenFlowers(): void {
    this.vfx.clearGardenFlowers();
  }

  setGardenBirdState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw = 0,
    flapping = false
  ): void {
    this.vfx.setGardenBirdState(active, pos, yaw, flapping);
  }

  setGardenSquirrelState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw = 0,
    bounding = false
  ): void {
    this.vfx.setGardenSquirrelState(active, pos, yaw, bounding);
  }

  setPoliceLightState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    blueHot?: boolean
  ): void {
    this.vfx.setPoliceLightState(active, pos, blueHot);
  }

  setThorLightning(active: boolean, origin?: { x: number; y: number; z: number }): void {
    this.vfx.setThorLightning(active, origin);
  }

  setOlympusVFX(
    active: boolean,
    center?: { x: number; y: number; z: number },
    throwers?: ReadonlyArray<{ x: number; y: number; z: number }>
  ): void {
    this.vfx.setOlympusVFX(active, center, throwers);
  }

  setRajaSpeedVFX(active: boolean, pos?: { x: number; y: number; z: number }): void {
    this.vfx.setRajaSpeedVFX(active, pos);
  }

  setBillieShieldVFX(
    active: boolean,
    center?: { x: number; y: number; z: number },
    redAlert = false,
    capturePos?: { x: number; y: number; z: number }
  ): void {
    this.vfx.setBillieShieldVFX(active, center, redAlert, capturePos);
  }

  setMiloLaserVFX(
    active: boolean,
    eyeL?: { x: number; y: number; z: number },
    eyeR?: { x: number; y: number; z: number },
    target?: { x: number; y: number; z: number }
  ): void {
    this.vfx.setMiloLaserVFX(active, eyeL, eyeR, target);
  }

  triggerThorSlamShockwave(pos: { x: number; y: number; z: number }): void {
    this.vfx.triggerThorSlamShockwave(pos);
  }

  triggerPawKissHeart(pos: { x: number; y: number; z: number }): void {
    this.vfx.triggerPawKissHeart(pos);
  }

  setRajaFlamesLevel(level: 0 | 1 | 2 | 3): void {
    this.vfx.setRajaFlamesLevel(level);
  }

  setBathroomTapVFX(
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.vfx.setBathroomTapVFX(active, sinkCenter, rotationDeg);
  }

  setKitchenTapVFX(
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.vfx.setKitchenTapVFX(active, sinkCenter, rotationDeg);
  }

  setToiletPeeVFX(
    active: boolean,
    toiletCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.vfx.setToiletPeeVFX(active, toiletCenter, rotationDeg);
  }

  triggerToiletFlushVFX(
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.vfx.triggerToiletFlushVFX(toiletCenter, rotationDeg);
  }

  triggerWaterSprayVFX(
    origin: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number }
  ): void {
    this.vfx.triggerWaterSprayVFX(origin, target);
  }

  setBathroomTPMessVFX(amount: number, fluttering = false): void {
    this.vfx.setBathroomTPMessVFX(amount, fluttering);
  }

  setRedLaserDotVFX(
    active: boolean,
    origin?: { x: number; y: number; z: number },
    dotPos?: { x: number; y: number; z: number }
  ): void {
    this.vfx.setRedLaserDotVFX(active, origin, dotPos);
  }

  setMagicMirrorVFX(
    glow: number,
    lacyOpacity: number,
    peeActive: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.vfx.setMagicMirrorVFX(glow, lacyOpacity, peeActive, sinkCenter, rotationDeg);
  }

  setMiloFlightVFX(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    center?: { x: number; y: number; z: number }
  ): void {
    this.vfx.setMiloFlightVFX(active, pos, center);
  }

  setTugRopeVFX(
    active: boolean,
    posA?: { x: number; y: number; z: number },
    posB?: { x: number; y: number; z: number }
  ): void {
    this.vfx.setTugRopeVFX(active, posA, posB);
  }

  showMoveMarker(worldPos: { x: number; y: number; z: number }): void {
    this.targetRing.position.set(worldPos.x, worldPos.y + 0.04, worldPos.z);
    this.targetRing.scale.setScalar(1);
    this.targetRing.visible = true;
    this.targetRingTimer = 1.1;
  }

  setNavDebugVisible(visible: boolean): void {
    this.navDebugGroup.visible = visible;
  }

  updateNavDebug(
    blockedTiles: Array<{ floor: FloorIndex; x: number; z: number }>,
    activePaths: Array<{ color: number; points: Array<{ x: number; y: number; z: number }> }>
  ): void {
    disposeObject3D(this.navDebugGroup);
    delete this.navDebugGroup.userData.disposed;
    while (this.navDebugGroup.children.length > 0) {
      const child = this.navDebugGroup.children[0];
      this.navDebugGroup.remove(child);
    }

    const tileGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.86, TILE_SIZE * 0.86);
    tileGeo.rotateX(-Math.PI / 2);
    const blockedMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });

    for (const t of blockedTiles) {
      if (t.floor === 1 && this.floorMode === 'downstairs') continue;
      const m = new THREE.Mesh(tileGeo, blockedMat);
      m.position.set(
        (t.x + 0.5) * TILE_SIZE,
        t.floor * FLOOR_HEIGHT + 0.03,
        (t.z + 0.5) * TILE_SIZE
      );
      this.navDebugGroup.add(m);
    }

    for (const path of activePaths) {
      if (path.points.length < 2) continue;
      const vecs = path.points.map((p) => new THREE.Vector3(p.x, p.y + 0.14, p.z));
      const geo = new THREE.BufferGeometry().setFromPoints(vecs);
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({ color: path.color, linewidth: 2 })
      );
      this.navDebugGroup.add(line);
    }
  }

  update(dt: number, camera: THREE.Camera): void {
    this.walls.update(camera, dt);

    if (this.targetRingTimer > 0) {
      this.targetRingTimer -= dt;
      const progress = 1 - Math.max(0, this.targetRingTimer / 1.1);
      this.targetRing.scale.setScalar(1 + progress * 0.55);
      (this.targetRing.material as THREE.MeshBasicMaterial).opacity =
        Math.max(0, (1 - progress) * 0.9);
      if (this.targetRingTimer <= 0) {
        this.targetRing.visible = false;
      }
    }

    this.vfx.update(dt);
  }
}
