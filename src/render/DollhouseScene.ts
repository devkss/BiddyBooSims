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

    // Back patio slab outside Kitchen Back Door (West wall X: 0, Z: 10..12)
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 3.4),
      new THREE.MeshStandardMaterial({ color: 0xc9b9a3, roughness: 0.88 })
    );
    patio.position.set(-1.3, -0.08, 5.2);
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

      // On Floor 1 Bedroom (X: 10..24, Z: 0..14), split into pieces around the
      // stairwell opening (X: 11..17, Z: 0..2) so the cutout is physically open!
      if (zone.floor === 1 && zone.id === 'bedroom') {
        const subRects = [
          // Top landing strip west of stairwell: X 10..11, Z 0..2
          { x: 10, z: 0, w: 1, h: 2 },
          // Strip east of stairwell: X 17..24, Z 0..2
          { x: st.x + st.w, z: 0, w: 24 - (st.x + st.w), h: 2 },
          // Main bedroom expanse south of stairwell: X 10..24, Z 2..14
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

  private buildStaircase(): void {
    const stairGroup = new THREE.Group();
    stairGroup.name = 'Working_Staircase';

    const st = STAIRCASE.footprint;
    const totalLen = st.w * TILE_SIZE; // 3.0m
    const width = st.h * TILE_SIZE; // 1.0m
    const steps = STAIRCASE.stepCount;
    const stepLen = totalLen / steps;
    const stepH = FLOOR_HEIGHT / steps;
    const startX = (st.x + st.w) * TILE_SIZE; // East bottom edge (x = 8.5m)
    const centerZ = (st.z + st.h / 2) * TILE_SIZE; // z = 0.5m

    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb47b47, roughness: 0.72 });
    const riserMat = new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x7c4d25, roughness: 0.65 });

    for (let i = 0; i < steps; i++) {
      const treadY = (i + 1) * stepH;
      const xCenter = startX - (i + 0.5) * stepLen;

      // Step riser body
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(stepLen + 0.01, treadY, width - 0.04),
        riserMat
      );
      body.position.set(xCenter, treadY / 2, centerZ);
      body.castShadow = true;
      body.receiveShadow = true;
      stairGroup.add(body);

      // Warm timber tread cap
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(stepLen + 0.03, 0.05, width),
        woodMat
      );
      tread.position.set(xCenter, treadY, centerZ);
      tread.castShadow = true;
      tread.receiveShadow = true;
      stairGroup.add(tread);
    }

    // Sloped handrail on the south side of the staircase
    const railLen = Math.hypot(totalLen, FLOOR_HEIGHT);
    const railAngle = Math.atan2(FLOOR_HEIGHT, totalLen);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.06, 0.06), railMat);
    rail.position.set(startX - totalLen / 2, FLOOR_HEIGHT / 2 + 0.78, centerZ + width / 2 - 0.04);
    rail.rotation.z = -railAngle;
    rail.castShadow = true;
    stairGroup.add(rail);

    // Baluster posts along south edge of stairs
    for (let p = 0; p <= 4; p++) {
      const t = p / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.82, 8), railMat);
      post.position.set(
        startX - t * totalLen,
        t * FLOOR_HEIGHT + 0.4,
        centerZ + width / 2 - 0.04
      );
      stairGroup.add(post);
    }

    // Add stairs to Floor 0 container (always visible in Downstairs & Full Cutaway)
    this.floorContainers[0].add(stairGroup);

    // Upstairs safety balustrade around the stairwell cutout (Floor 1)
    const balustrade = new THREE.Group();
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(totalLen + 0.06, 0.06, 0.07),
      railMat
    );
    topBar.position.set(startX - totalLen / 2, FLOOR_HEIGHT + 0.78, (st.z + st.h) * TILE_SIZE);
    balustrade.add(topBar);

    for (let i = 0; i <= 6; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 8), railMat);
      post.position.set(
        st.x * TILE_SIZE + (i / 6) * totalLen,
        FLOOR_HEIGHT + 0.39,
        (st.z + st.h) * TILE_SIZE
      );
      balustrade.add(post);
    }
    // East edge railing of stairwell opening
    const eastBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.06, width + 0.06),
      railMat
    );
    eastBar.position.set(startX, FLOOR_HEIGHT + 0.78, centerZ);
    balustrade.add(eastBar);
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
