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
    const wallMat = makeWallMaterial(def.innerColor);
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
      mat: THREE.Material,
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
        // Sill + Header + Window Glass + White Frame
        addBox(fullGroup, op.start, op.end, 0, 0.92, wallMat);
        addBox(fullGroup, op.start, op.end, 2.15, WALL_HEIGHT, wallMat);
        addBox(fullGroup, op.start, op.end, 0.92, 2.15, glassMat, 0.04);
        // Window frame sill & top bar
        addBox(fullGroup, op.start, op.end, 0.89, 0.96, frameMat, WALL_THICKNESS + 0.05);
        addBox(fullGroup, op.start, op.end, 2.12, 2.18, frameMat, WALL_THICKNESS + 0.04);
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
            const midX = (Math.min(def.x1, def.x2) + (op.start + op.end) / 2) * TILE_SIZE;
            plaque.position.set(midX, baseY + 1.58, def.z1 * TILE_SIZE + 0.09);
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
   * Adds iconic BiddyBoo north-wall details:
   * - Askew glowing "KITCHEN DISCO" neon sign in the Kitchen
   * - Live UK Wall Clock placeholder in the Kitchen
   * - Marvel Trading Card Wall Display frame in the Living Room
   */
  private addWallDecorDetails(): void {
    const northF0 = this.wallParts.find((w) => w.def.id === 'f0_north');
    if (!northF0) return;

    // 1. Askew glowing "KITCHEN DISCO" neon sign (PROJECT_BIBLE.md Section 4)
    const discoTex = makeSignTexture('KITCHEN DISCO', '#241332', '#ff5cc8', true);
    const discoMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.42, 0.05),
      new THREE.MeshStandardMaterial({
        map: discoTex,
        emissive: 0xff44b8,
        emissiveMap: discoTex,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      })
    );
    discoMesh.position.set(3.8, 2.15, 0.11);
    discoMesh.rotation.z = -0.06; // signature slightly askew tilt!
    northF0.fullGroup.add(discoMesh);

    // 2. Digital UK Wall Clock above kitchen counter
    const clockTex = makeSignTexture('UK 14:30', '#111827', '#38bdf8', true);
    const clockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.24, 0.05),
      new THREE.MeshStandardMaterial({
        map: clockTex,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    clockMesh.position.set(1.15, 2.12, 0.11);
    northF0.fullGroup.add(clockMesh);

    // 3. Marvel Trading Card Wall Display next to Living Room TV
    const marvelTex = makeSignTexture('MARVEL CARDS', '#991b1b', '#fef08a', false);
    const marvelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.64, 0.05),
      new THREE.MeshStandardMaterial({
        map: marvelTex,
        roughness: 0.45,
      })
    );
    marvelMesh.position.set(9.15, 2.02, 0.11);
    northF0.fullGroup.add(marvelMesh);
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
