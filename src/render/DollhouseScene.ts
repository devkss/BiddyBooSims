import * as THREE from 'three';
import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
  ROOM_ZONES,
  SLAB_THICKNESS,
  STAIRCASE,
  TILE_SIZE,
  type FloorIndex,
  type RoomZone,
} from '../config/houseLayout';
import { WallCutawaySystem, type WallCutawayMode } from './WallCutaway';

export type FloorViewMode = 'downstairs' | 'upstairs' | 'both';

function createFloorPatternTexture(zone: RoomZone): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const c1 = `#${zone.floorColor.toString(16).padStart(6, '0')}`;
  const c2 = `#${zone.floorAccentColor.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 256, 256);

  if (zone.floorPattern === 'check_tile' || zone.floorPattern === 'bath_tile') {
    const step = 64;
    ctx.fillStyle = c2;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        if (((x + y) / step) % 2 === 0) {
          ctx.fillRect(x, y, step, step);
        }
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else if (zone.floorPattern === 'wood') {
    const plankH = 32;
    for (let y = 0; y < 256; y += plankH) {
      ctx.fillStyle = (y / plankH) % 2 === 0 ? c1 : c2;
      ctx.fillRect(0, y, 256, plankH);
      ctx.strokeStyle = 'rgba(72,44,18,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  } else {
    // Soft bedroom woven carpet texture
    ctx.fillStyle = c2;
    for (let y = 0; y < 256; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < 256; x += 8) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(zone.w / 2, zone.h / 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class DollhouseScene {
  readonly scene = new THREE.Scene();
  readonly walls = new WallCutawaySystem();
  readonly floorContainers: [THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
  ];
  readonly floorPickPlanes: [THREE.Mesh, THREE.Mesh];

  private floorMode: FloorViewMode = 'both';
  private navDebugGroup = new THREE.Group();
  private buildGridOverlay: [THREE.GridHelper, THREE.GridHelper];
  private targetRing: THREE.Mesh;
  private targetRingTimer = 0;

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
  }

  private buildGardenGround(): void {
    const worldW = GRID_WIDTH * TILE_SIZE;
    const worldD = GRID_DEPTH * TILE_SIZE;

    // Lush stylized lawn base
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 17, 0.3, 40),
      new THREE.MeshStandardMaterial({ color: 0x7cb96b, roughness: 0.95 })
    );
    grass.position.set(worldW / 2, -0.26, worldD / 2);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Foundation plinth under the house
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(worldW + 0.5, 0.24, worldD + 0.5),
      new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.9 })
    );
    plinth.position.set(worldW / 2, -0.13, worldD / 2);
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    // Front garden stepping stones leading to "KANDY" Front Door (X: 18..20, Z: 14)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.45), stoneMat);
      stone.position.set(9.5, -0.07, worldD + 0.55 + i * 0.65);
      stone.receiveShadow = true;
      this.scene.add(stone);
    }

    // Back patio slab aligned right outside bottom-left Kitchen Back Door (West wall X: 0, Z: 11..13)
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 3.2),
      new THREE.MeshStandardMaterial({ color: 0xc9b9a3, roughness: 0.88 })
    );
    patio.position.set(-1.3, -0.08, 5.8);
    patio.receiveShadow = true;
    this.scene.add(patio);

    // Cute cartoon garden hedges & bushes flanking the dollhouse
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x4b8f4c, roughness: 0.9 });
    const bushSpots: Array<[number, number, number]> = [
      [-1.4, 0.4, 1.2],
      [-1.6, 0.35, 2.3],
      [worldW + 1.1, 0.42, 1.5],
      [worldW + 1.2, 0.36, 5.8],
      [2.2, 0.38, worldD + 1.1],
      [5.0, 0.42, worldD + 1.2],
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

    for (const zone of ROOM_ZONES) {
      const tex = createFloorPatternTexture(zone);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 });
      const yTop = zone.floor * FLOOR_HEIGHT;

      // On Floor 1 Bedroom (X: 10..24, Z: 0..14), split cleanly around the
      // stairwell opening (X: 10..16, Z: 0..2) so the cutout is physically open!
      if (zone.floor === 1 && zone.id === 'bedroom') {
        const subRects = [
          // Top landing & bedroom north strip east of stairwell: X 16..24, Z 0..2
          { x: st.x + st.w, z: 0, w: 24 - (st.x + st.w), h: 2 },
          // Main bedroom & landing expanse south of stairwell: X 10..24, Z 2..14
          { x: 10, z: 2, w: 14, h: 12 },
        ];
        for (const r of subRects) {
          this.addFloorSlabPiece(zone.floor, r.x, r.z, r.w, r.h, yTop, mat);
        }
      } else {
        this.addFloorSlabPiece(zone.floor, zone.x, zone.z, zone.w, zone.h, yTop, mat);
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

  private createBrownCarpetTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#8b7768';
    ctx.fillRect(0, 0, 128, 128);
    // Soft plush warm taupe-brown carpet pile stippling (matching real photo!)
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 4) {
        const shade = (x * 7 + y * 13) % 3;
        ctx.fillStyle =
          shade === 0
            ? 'rgba(176, 154, 138, 0.42)'
            : shade === 1
              ? 'rgba(104, 86, 74, 0.32)'
              : 'rgba(148, 128, 112, 0.25)';
        ctx.fillRect(x, y, 3, 3);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Builds Kandy's signature Left-to-Right (West -> East) open-underneath staircase:
   * - Plush brown carpeted steps & 2 angled bottom-left winder steps
   * - Crisp white painted square newel post with flat cap & lower side panel
   * - Three bold parallel white diagonal bars (outer stringer + middle rail + top handrail)
   * - Smooth sloped white soffit leaving the floor & wall TV space open underneath!
   */
  private buildStaircase(): void {
    const stairGroup = new THREE.Group();
    stairGroup.name = 'Working_Staircase';

    const st = STAIRCASE.footprint;
    const leftX = st.x * TILE_SIZE; // x = 5.0m (flush with Kitchen divider wall)
    const rightX = (st.x + st.w) * TILE_SIZE; // x = 8.0m (top of stairs)
    const width = st.h * TILE_SIZE; // 1.0m depth (z: 0.0 -> 1.0m)
    const centerZ = (st.z + st.h / 2) * TILE_SIZE; // z = 0.5m
    const frontZ = (st.z + st.h) * TILE_SIZE; // z = 1.0m (Living Room facing side)

    const carpetTex = this.createBrownCarpetTexture();
    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, // Full texture brightness so warm taupe-brown reads clearly!
      map: carpetTex,
      roughness: 0.92,
    });
    const carpetDarkMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfc6,
      map: carpetTex,
      roughness: 0.95,
    });
    const whitePaintMat = new THREE.MeshStandardMaterial({
      color: 0xf4f3ef,
      roughness: 0.52,
      metalness: 0.02,
    });

    // 1. Bottom-left 2 carpeted winder turn steps (wider 0.86m opening — newel post shifted right for extra room!)
    const winderW = 0.86;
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
      new THREE.BoxGeometry(0.74, 0.235, 0.28),
      carpetDarkMat
    );
    winderDiag.position.set(leftX + winderW * 0.56, 0.358, 0.64);
    winderDiag.rotation.y = 0.55;
    stairGroup.add(winderDiag);

    // Small crisp white side enclosure panel right under the newel post (just like photo!)
    const basePanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.72, 0.06),
      whitePaintMat
    );
    basePanel.position.set(leftX + winderW + 0.11, 0.36, frontZ - 0.04);
    basePanel.castShadow = true;
    basePanel.receiveShadow = true;
    stairGroup.add(basePanel);

    // 2. Main Open-Underneath Flight (10 brown-carpeted steps rising Left -> Right)
    const flightStartX = leftX + winderW; // x = 5.86m (shifted right for generous bottom stair room!)
    const flightRun = rightX - flightStartX; // 2.35m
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

  private createTileGridOverlay(floor: FloorIndex): THREE.GridHelper {
    // Build a custom rectangular 0.5m line grid matching 24 x 14 tiles exactly
    const w = GRID_WIDTH * TILE_SIZE;
    const d = GRID_DEPTH * TILE_SIZE;
    const helper = new THREE.GridHelper(w, GRID_WIDTH, 0x10b981, 0x34d399);
    // Replace geometry with exact rectangular 24x14 tile lines
    const pts: number[] = [];
    for (let x = 0; x <= GRID_WIDTH; x++) {
      pts.push(x * TILE_SIZE, 0, 0, x * TILE_SIZE, 0, d);
    }
    for (let z = 0; z <= GRID_DEPTH; z++) {
      pts.push(0, 0, z * TILE_SIZE, w, 0, z * TILE_SIZE);
    }
    helper.geometry.dispose();
    helper.geometry = new THREE.BufferGeometry();
    helper.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = helper.material as THREE.LineBasicMaterial;
    mat.color.setHex(0x10b981);
    mat.transparent = true;
    mat.opacity = 0.45;
    helper.position.set(0, floor * FLOOR_HEIGHT + 0.025, 0);
    helper.visible = false;
    return helper;
  }

  setBuildGridVisible(visible: boolean): void {
    this.buildGridOverlay[0].visible = visible;
    this.buildGridOverlay[1].visible = visible && this.floorMode !== 'downstairs';
  }

  setFloorMode(mode: FloorViewMode): void {
    this.floorMode = mode;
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
    this.walls.update(camera);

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
  }
}
