import * as THREE from 'three';
import {
  FLOOR_HEIGHT,
  GRID_DEPTH,
  GRID_WIDTH,
  WALL_CUTAWAY_HEIGHT,
  WALL_HEIGHT,
  WALL_SEGMENTS,
  WALL_THICKNESS,
  TILE_SIZE,
  type WallSegmentDef,
} from '../config/houseLayout';

export type WallCutawayMode = 'auto' | 'down' | 'up';

interface AnimatedWallPart {
  def: WallSegmentDef;
  fullGroup: THREE.Group;
  cutawayGroup: THREE.Group;
  currentBlend: number; // 1 = full wall, 0 = cut away
}

function makeWallMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.02,
  });
}

function createWindowGlassMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xaedcf7,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.45,
  });
}

function createFrameMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
  });
}

function createDoorWoodMat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.65,
  });
}

/**
 * Creates a canvas texture plaque (e.g. "KANDY" front door plate or "KITCHEN DISCO" neon).
 */
function makeSignTexture(
  text: string,
  bgColor: string,
  fgColor: string,
  glow = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 140;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.font = 'bold 54px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = fgColor;
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = fgColor;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WallCutawaySystem {
  readonly floorGroups: [THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
  ];
  private wallParts: AnimatedWallPart[] = [];
  mode: WallCutawayMode = 'auto';

  private houseCenter = new THREE.Vector3(
    (GRID_WIDTH * TILE_SIZE) / 2,
    0,
    (GRID_DEPTH * TILE_SIZE) / 2
  );

  constructor() {
    this.floorGroups[0].name = 'Walls_Floor_0';
    this.floorGroups[1].name = 'Walls_Floor_1';
    for (const seg of WALL_SEGMENTS) {
      this.buildWallSegment(seg);
    }
    this.addWallDecorDetails();
  }

  private buildWallSegment(def: WallSegmentDef): void {
    const isHorizontal = def.z1 === def.z2;
    const totalTiles = isHorizontal
      ? Math.abs(def.x2 - def.x1)
      : Math.abs(def.z2 - def.z1);

    const baseY = def.floor * FLOOR_HEIGHT;
    const fullGroup = new THREE.Group();
    const cutawayGroup = new THREE.Group();
    const innerMat = makeWallMaterial(def.innerColor);
    const outerMat =
      def.outerColor !== def.innerColor ? makeWallMaterial(def.outerColor) : innerMat;
    // Two-sided interior partition walls (e.g. pastel green Kitchen side vs cream Living Room side!)
    const wallMat: THREE.Material | THREE.Material[] =
      !def.exterior && outerMat !== innerMat
        ? !isHorizontal
          ? [outerMat, innerMat, innerMat, innerMat, innerMat, innerMat] // +X outerColor, -X innerColor
          : [innerMat, innerMat, innerMat, innerMat, outerMat, innerMat] // +Z outerColor, -Z innerColor
        : innerMat;
    const frameMat = createFrameMat();
    const glassMat = createWindowGlassMat();

    // Sort openings along segment
    const openings = [...(def.openings ?? [])].sort((a, b) => a.start - b.start);

    const addBox = (
      target: THREE.Group,
      startTile: number,
      endTile: number,
      yBottom: number,
      yTop: number,
      mat: THREE.Material | THREE.Material[],
      thickness = WALL_THICKNESS
    ) => {
      const span = (endTile - startTile) * TILE_SIZE;
      const height = yTop - yBottom;
      if (span <= 0.001 || height <= 0.001) return;

      const geo = isHorizontal
        ? new THREE.BoxGeometry(span, height, thickness)
        : new THREE.BoxGeometry(thickness, height, span);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const midTile = (startTile + endTile) / 2;
      const wx = isHorizontal
        ? (Math.min(def.x1, def.x2) + midTile) * TILE_SIZE
        : def.x1 * TILE_SIZE;
      const wz = isHorizontal
        ? def.z1 * TILE_SIZE
        : (Math.min(def.z1, def.z2) + midTile) * TILE_SIZE;
      mesh.position.set(wx, baseY + yBottom + height / 2, wz);
      target.add(mesh);
    };

    let cursor = 0;
    for (const op of openings) {
      // Solid section before opening
      if (op.start > cursor) {
        addBox(fullGroup, cursor, op.start, 0, WALL_HEIGHT, wallMat);
        addBox(cutawayGroup, cursor, op.start, 0, WALL_CUTAWAY_HEIGHT, wallMat);
      }

      if (op.kind === 'window') {
        // Sill + Header + Window Glass + White Double-Casement Frame
        addBox(fullGroup, op.start, op.end, 0, 1.04, wallMat);
        addBox(fullGroup, op.start, op.end, 2.18, WALL_HEIGHT, wallMat);
        addBox(fullGroup, op.start, op.end, 1.04, 2.18, glassMat, 0.04);
        // Window frame sill, top bar, & center vertical mullion (authentic UK double casement!)
        addBox(fullGroup, op.start, op.end, 1.0, 1.07, frameMat, WALL_THICKNESS + 0.05);
        addBox(fullGroup, op.start, op.end, 2.15, 2.21, frameMat, WALL_THICKNESS + 0.04);
        const mid = (op.start + op.end) / 2;
        addBox(fullGroup, mid - 0.06, mid + 0.06, 1.04, 2.18, frameMat, WALL_THICKNESS + 0.02);
        // Cutaway stub stays solid below windows
        addBox(cutawayGroup, op.start, op.end, 0, WALL_CUTAWAY_HEIGHT, wallMat);
      } else if (op.kind === 'door') {
        // Header above door
        addBox(fullGroup, op.start, op.end, 2.18, WALL_HEIGHT, wallMat);
        // Door frame posts
        addBox(fullGroup, op.start, op.start + 0.14, 0, 2.18, frameMat, WALL_THICKNESS + 0.04);
        addBox(fullGroup, op.end - 0.14, op.end, 0, 2.18, frameMat, WALL_THICKNESS + 0.04);

        // Exterior doors render a stylish closed door leaf (plus Cat Flap or KANDY plaque!)
        if (def.exterior) {
          const doorColor = op.label === 'KANDY' ? 0x2f5a78 : 0x5d7a64;
          addBox(
            fullGroup,
            op.start + 0.14,
            op.end - 0.14,
            0.02,
            2.12,
            createDoorWoodMat(doorColor),
            0.07
          );
          // Low threshold curb in cutaway mode so front door position stays unmistakable
          addBox(
            cutawayGroup,
            op.start + 0.08,
            op.end - 0.08,
            0,
            0.08,
            createDoorWoodMat(doorColor),
            WALL_THICKNESS + 0.06
          );

          if (op.hasCatFlap) {
            const flapMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              roughness: 0.4,
            });
            const flapCenter = (op.start + op.end) / 2;
            addBox(
              fullGroup,
              flapCenter - 0.34,
              flapCenter + 0.34,
              0.12,
              0.44,
              flapMat,
              0.11
            );
          }

          if (op.label === 'KANDY') {
            const tex = makeSignTexture('KANDY', '#1d3557', '#f5b942', false);
            const plaque = new THREE.Mesh(
              new THREE.PlaneGeometry(0.62, 0.2),
              new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
            );
            const midOffset = (op.start + op.end) / 2;
            if (isHorizontal) {
              const midX = (Math.min(def.x1, def.x2) + midOffset) * TILE_SIZE;
              plaque.position.set(
                midX,
                baseY + 1.58,
                def.z1 * TILE_SIZE + (def.outwardNormal.z || 1) * 0.09
              );
            } else {
              const midZ = (Math.min(def.z1, def.z2) + midOffset) * TILE_SIZE;
              plaque.rotation.y = def.outwardNormal.x >= 0 ? Math.PI / 2 : -Math.PI / 2;
              plaque.position.set(
                def.x1 * TILE_SIZE + (def.outwardNormal.x || 1) * 0.09,
                baseY + 1.58,
                midZ
              );
            }
            fullGroup.add(plaque);
          }
        }
      } else if (op.kind === 'archway') {
        // Wide open archway between Kitchen & Living Room
        addBox(fullGroup, op.start, op.end, 2.28, WALL_HEIGHT, wallMat);
        addBox(fullGroup, op.start, op.start + 0.14, 0, 2.28, frameMat, WALL_THICKNESS + 0.03);
        addBox(fullGroup, op.end - 0.14, op.end, 0, 2.28, frameMat, WALL_THICKNESS + 0.03);
      }

      cursor = op.end;
    }

    if (cursor < totalTiles) {
      addBox(fullGroup, cursor, totalTiles, 0, WALL_HEIGHT, wallMat);
      addBox(cutawayGroup, cursor, totalTiles, 0, WALL_CUTAWAY_HEIGHT, wallMat);
    }

    // Skirting board strip along base of interior walls for polished dollhouse feel
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    if (openings.length === 0) {
      addBox(fullGroup, 0, totalTiles, 0, 0.11, skirtMat, WALL_THICKNESS + 0.025);
    }

    this.floorGroups[def.floor].add(fullGroup);
    this.floorGroups[def.floor].add(cutawayGroup);

    this.wallParts.push({
      def,
      fullGroup,
      cutawayGroup,
      currentBlend: 1,
    });
  }

  /**
   * Paints a crisp sports / golf living-room broadcast texture for the
   * wall-mounted TV tucked under the open staircase (matching Kandy's photo!).
   */
  private makeUnderStairTvTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 288;
    const ctx = canvas.getContext('2d')!;

    // Bright sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 155);
    sky.addColorStop(0, '#4f9be8');
    sky.addColorStop(1, '#cbe7ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 160);

    // Distant trees silhouette
    ctx.fillStyle = '#3d7c58';
    for (let x = 0; x < 512; x += 28) {
      const h = 42 + ((x * 13) % 36);
      ctx.beginPath();
      ctx.arc(x + 14, 152 - h * 0.45, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush sunlit green fairway
    const grass = ctx.createLinearGradient(0, 148, 0, 288);
    grass.addColorStop(0, '#8ad376');
    grass.addColorStop(1, '#4ea34d');
    ctx.fillStyle = grass;
    ctx.fillRect(0, 148, 512, 140);

    // Subtle putting green highlight
    ctx.fillStyle = '#a7e38f';
    ctx.beginPath();
    ctx.ellipse(240, 232, 150, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Broadcast scoreboard pill in top-right corner
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(346, 22, 146, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(346, 22, 6, 36);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px "Segoe UI", sans-serif';
    ctx.fillText('LIVE SPORT HD', 362, 45);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Adds iconic BiddyBoo north-wall details:
   * - Askew glowing "KITCHEN DISCO" neon sign in the Kitchen
   * - Live UK Wall Clock in the Kitchen
   * - Large Wall-Mounted Flat-Screen TV tucked right UNDER the open staircase!
   * - Marvel Trading Card Wall Display on the Living Room wall
   */
  private addWallDecorDetails(): void {
    const northKitchen = this.wallParts.find((w) => w.def.id === 'f0_north_kitchen');
    const westKitchen = this.wallParts.find((w) => w.def.id === 'f0_west_kitchen');
    const northLiving = this.wallParts.find((w) => w.def.id === 'f0_north_living');

    if (westKitchen) {
      // 1. Askew glowing "KITCHEN DISCO" neon sign mounted directly above the West Kitchen window (Z: 4..8 -> z=3.0m)!
      const discoGroup = new THREE.Group();
      discoGroup.position.set(0.105, 2.47, 3.0);
      discoGroup.rotation.y = Math.PI / 2; // faces +X cleanly into the Kitchen!

      const discoTex = makeSignTexture('KITCHEN DISCO', '#241332', '#ff5cc8', true);
      const discoMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.34, 0.05),
        new THREE.MeshStandardMaterial({
          map: discoTex,
          emissive: 0xff44b8,
          emissiveMap: discoTex,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        })
      );
      discoMesh.rotation.z = -0.05; // signature slightly askew tilt!
      discoGroup.add(discoMesh);
      westKitchen.fullGroup.add(discoGroup);
    }

    if (northKitchen) {
      // 2. Digital UK Wall Clock cleanly above the left oak wall cupboards
      const clockTex = makeSignTexture('UK 14:30', '#111827', '#38bdf8', true);
      const clockMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.21, 0.05),
        new THREE.MeshStandardMaterial({
          map: clockTex,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      );
      clockMesh.position.set(1.35, 2.42, 0.11);
      northKitchen.fullGroup.add(clockMesh);
    }

    if (northLiving) {
      // 3. Slim Wall-Mounted Flat-Screen TV mounted right UNDER the open staircase!
      // 5-tile staircase rises x=5.72m (y=0.48m) -> x=7.5m (y=3.0m).
      // Placing the TV at x=7.80m, y=0.98m keeps generous clearance beneath the sloped soffit!
      const tvGroup = new THREE.Group();
      tvGroup.position.set(7.8, 0.98, 0.11);
      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(1.56, 0.88, 0.045),
        new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.32, metalness: 0.2 })
      );
      bezel.castShadow = true;
      tvGroup.add(bezel);

      const tvTex = this.makeUnderStairTvTexture();
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.82),
        new THREE.MeshStandardMaterial({
          map: tvTex,
          emissiveMap: tvTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.42,
          roughness: 0.18,
        })
      );
      screen.position.z = 0.025;
      tvGroup.add(screen);
      northLiving.fullGroup.add(tvGroup);
    }
  }

  /**
   * Updates wall cutaway state every frame based on camera angle & selected mode.
   */
  update(camera: THREE.Camera): void {
    const camDir = new THREE.Vector3()
      .subVectors(camera.position, this.houseCenter)
      .setY(0)
      .normalize();

    for (const part of this.wallParts) {
      let showFull = true;
      if (this.mode === 'down') {
        showFull = false;
      } else if (this.mode === 'up') {
        showFull = true;
      } else {
        // Auto Sims cutaway:
        // Exterior walls facing toward the camera cut down so interior stays open.
        if (part.def.exterior) {
          const dot =
            part.def.outwardNormal.x * camDir.x + part.def.outwardNormal.z * camDir.z;
          showFull = dot <= 0.18;
        } else {
          // Keep interior partition walls cleanly semi-open only when looking nearly parallel
          showFull = true;
        }
      }

      part.fullGroup.visible = showFull;
      part.cutawayGroup.visible = !showFull;
    }
  }

  setFloorVisibility(showFloor0: boolean, showFloor1: boolean): void {
    this.floorGroups[0].visible = showFloor0;
    this.floorGroups[1].visible = showFloor1;
  }
}
