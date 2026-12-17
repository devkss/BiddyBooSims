import * as THREE from 'three';
import { TILE_SIZE } from '../../config/houseLayout';

function stdMat(
  color: number,
  roughness = 0.72,
  metalness = 0.04
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Single hex rubber-coated cast-iron dumbbell (`0.26m` long) pivoted cleanly at the center of the
 * knurled chrome handle so each human hand (GLB & Classic) grips the grip bar naturally.
 * Strictly 0 PointLights!
 */
export function buildDumbbellsPropMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_HexDumbbell';

  const chromeMat = stdMat(0xd4dce6, 0.24, 0.78);
  const rubberMat = stdMat(0x1f242c, 0.62, 0.14);
  const collarMat = stdMat(0xdc2626, 0.42, 0.12);

  // Knurled chrome grip bar oriented along local X (so gripped hand wraps naturally across the bar)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.22, 12), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.castShadow = true;
  g.add(bar);

  // Twin matte-black hexagonal rubber end weights + red accent collars
  const hexGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.052, 6);
  const collarGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.012, 10);
  for (const sx of [-1, 1]) {
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(sx * 0.068, 0, 0);
    g.add(collar);

    const head = new THREE.Mesh(hexGeo, rubberMat);
    head.rotation.z = Math.PI / 2;
    head.position.set(sx * 0.102, 0, 0);
    head.castShadow = true;
    head.receiveShadow = true;
    g.add(head);
  }

  return g;
}

/**
 * Cast-iron 16kg Kettlebell pivoted cleanly at the top grip bar (`y = 0`) so the arched U-handle
 * sits inside the character's gripped fingers while the rounded iron bell hangs below (`y = -0.155m`).
 * Strictly 0 PointLights!
 */
export function buildKettlebellPropMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_CastIronKettlebell';

  const ironMat = stdMat(0x1b2028, 0.56, 0.36);
  const handleMat = stdMat(0x272d38, 0.44, 0.42);
  const stripeMat = stdMat(0xdc2626, 0.45, 0.12);

  // Top straight handle grip right along local X at y = 0
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.135, 12), handleMat);
  grip.rotation.z = Math.PI / 2;
  grip.castShadow = true;
  g.add(grip);

  // Twin side handle horns curving cleanly down into the iron bell
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.095, 10), handleMat);
    horn.position.set(sx * 0.062, -0.044, 0);
    horn.rotation.z = sx * 0.18;
    horn.castShadow = true;
    g.add(horn);
  }

  // Red 16kg competition weight collar stripe around the handle neck
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.016, 16), stripeMat);
  stripe.position.set(0, -0.092, 0);
  g.add(stripe);

  // Heavy cast-iron rounded bell body with flattened stable base
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), ironMat);
  bell.scale.set(1.0, 0.94, 0.96);
  bell.position.set(0, -0.162, 0);
  bell.castShadow = true;
  bell.receiveShadow = true;
  g.add(bell);

  const flatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.064, 0.022, 14), ironMat);
  flatBase.position.set(0, -0.232, 0);
  g.add(flatBase);

  return g;
}

/**
 * V2.64 Bedroom 2 Small Single Bed (`small_single_bed`, `2 × 4` tiles = `1.0m W × 2.0m L`):
 * - Headboard at `-Z` (tucked cleanly in NW corner of Bedroom 2 north of the West window!)
 * - Warm natural oak slatted frame with open under-bed clearance for pets
 * - Crisp ivory mattress, folded cream top sheet, sage-teal quilted duvet & plump guest pillows
 * - Strictly 0 PointLights!
 */
export function buildSmallSingleBedMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SpareRoom_SmallSingleBed';

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const totalD = hTiles * TILE_SIZE; // 2.0m

  const oakMat = stdMat(0xb68652, 0.56, 0.04);
  const oakDarkMat = stdMat(0x8c6236, 0.62, 0.04);
  const mattressMat = stdMat(0xf5f2eb, 0.88, 0.0);
  const duvetMat = stdMat(0x52807a, 0.88, 0.0);
  const duvetFoldMat = stdMat(0xeef2f1, 0.86, 0.0);
  const pillowMat = stdMat(0xf8f6f0, 0.85, 0.0);
  const cushionMat = stdMat(0xd4a259, 0.86, 0.0);

  const frameW = totalW - 0.1; // 0.90m
  const frameD = totalD - 0.14; // 1.86m
  const headZ = -totalD / 2 + 0.09;
  const footZ = totalD / 2 - 0.09;

  // 4 solid oak corner legs (0.20m clearance underneath for pets!)
  const legW = 0.055;
  for (const sx of [-1, 1]) {
    g.add(makeBox(legW, 0.92, legW, oakDarkMat, sx * (frameW / 2 - 0.025), 0.46, headZ));
    g.add(makeBox(legW, 0.48, legW, oakDarkMat, sx * (frameW / 2 - 0.025), 0.24, footZ));
  }

  // Slatted oak headboard (-Z) & neat low footboard (+Z)
  g.add(makeBox(frameW, 0.065, 0.045, oakMat, 0, 0.88, headZ));
  g.add(makeBox(frameW, 0.05, 0.04, oakMat, 0, 0.42, headZ));
  for (let i = -2; i <= 2; i++) {
    g.add(makeBox(0.065, 0.46, 0.026, oakMat, i * 0.145, 0.65, headZ));
  }
  g.add(makeBox(frameW, 0.16, 0.04, oakMat, 0, 0.34, footZ));

  // Side rails & slatted base platform
  for (const sx of [-1, 1]) {
    g.add(makeBox(0.036, 0.12, frameD - 0.04, oakMat, sx * (frameW / 2 - 0.02), 0.25, 0));
  }
  g.add(makeBox(frameW - 0.06, 0.03, frameD - 0.08, oakDarkMat, 0, 0.21, 0));

  // Comfortable single mattress
  const matW = frameW - 0.06;
  const matD = frameD - 0.09;
  g.add(makeBox(matW, 0.16, matD, mattressMat, 0, 0.31, 0.01));

  // Crisp folded cream sheet cuff near head
  g.add(makeBox(matW + 0.02, 0.055, 0.22, duvetFoldMat, 0, 0.41, -0.35));

  // Plush sage-teal guest duvet covering lower 72% of mattress with soft side drapes
  const duvetD = matD * 0.72;
  const duvetZ = footZ - 0.03 - duvetD / 2;
  g.add(makeBox(matW + 0.03, 0.075, duvetD, duvetMat, 0, 0.415, duvetZ));
  for (const sx of [-1, 1]) {
    g.add(makeBox(0.03, 0.16, duvetD - 0.02, duvetMat, sx * (matW / 2 + 0.01), 0.36, duvetZ));
  }
  g.add(makeBox(matW + 0.03, 0.14, 0.03, duvetMat, 0, 0.36, footZ - 0.04));

  // Plump ivory pillow + warm ochre throw cushion
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.32), pillowMat);
  pillow.position.set(0, 0.445, headZ + 0.23);
  pillow.rotation.x = 0.12;
  pillow.castShadow = true;
  pillow.receiveShadow = true;
  g.add(pillow);

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.16), cushionMat);
  cushion.position.set(0, 0.46, headZ + 0.4);
  cushion.rotation.x = 0.32;
  cushion.castShadow = true;
  g.add(cushion);

  return g;
}

/**
 * V2.64 Bedroom 2 Rolled-Out Pilates Exercise Mat (`pilates_mat`, `2 × 4` tiles = `1.0m W × 2.0m L`):
 * - `nonBlockingFloorProp: true` so it lies flat on Bedroom 2 carpet without blocking NavGrid or open idle checks!
 * - Ribbed matte teal/sage surface with crisp dark-teal stitched trim, subtle centerline alignment markers,
 *   and a soft cylindrical foam head bolster resting across the `-Z` North head end.
 * - Strictly 0 PointLights!
 */
export function buildPilatesMatMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SpareRoom_PilatesMat';

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const totalD = hTiles * TILE_SIZE; // 2.0m

  const matW = Math.min(0.78, totalW - 0.16);
  const matD = Math.min(1.86, totalD - 0.12);

  const baseMat = stdMat(0x297b7a, 0.86, 0.02);
  const trimMat = stdMat(0x1b5757, 0.88, 0.02);
  const stripeMat = stdMat(0x4ea3a1, 0.82, 0.02);
  const bolsterMat = stdMat(0xdce6e5, 0.84, 0.02);

  // Dark teal outer cushion edge
  const trim = makeBox(matW + 0.024, 0.014, matD + 0.024, trimMat, 0, 0.008, 0);
  trim.castShadow = false;
  g.add(trim);

  // Main ribbed Pilates mat surface
  const body = makeBox(matW, 0.018, matD, baseMat, 0, 0.011, 0);
  body.castShadow = false;
  g.add(body);

  // Subtle alignment centerline & cross markers (classic Pilates / yoga mat look!)
  const centerLine = makeBox(0.012, 0.002, matD - 0.24, stripeMat, 0, 0.021, 0.04);
  centerLine.castShadow = false;
  g.add(centerLine);
  for (const mz of [-0.46, 0.46]) {
    const cross = makeBox(matW - 0.14, 0.002, 0.012, stripeMat, 0, 0.021, mz);
    cross.castShadow = false;
    g.add(cross);
  }

  // Soft cylindrical Pilates head bolster resting at the North (-Z) end
  const bolster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.046, 0.42, 14),
    bolsterMat
  );
  bolster.rotation.z = Math.PI / 2;
  bolster.position.set(0, 0.058, -matD / 2 + 0.14);
  bolster.castShadow = true;
  bolster.receiveShadow = true;
  g.add(bolster);

  return g;
}

/**
 * V2.64 Bedroom 2 Dumbbells & Kettlebell Rack (`gym_weights_rack`, `2 × 1` tiles = `1.0m W × 0.5m D`):
 * - Back against `-Z` (flush against Bedroom 2 East wall when rotated `90°`, facing West into room!)
 * - Matte-black powder-coated steel 2-tier home gym stand
 * - Named toggleable prop groups:
 *   - `RackProp_Dumbbells` (twin hex rubber dumbbells on top tier)
 *   - `RackProp_Kettlebell` (16kg cast-iron kettlebell on lower tier)
 * - Folded white cotton gym towel & insulated sports bottle on bottom shelf
 * - Strictly 0 PointLights!
 */
export function buildGymWeightsRackMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SpareRoom_GymWeightsRack';

  const totalW = wTiles * TILE_SIZE; // 1.0m
  const totalD = hTiles * TILE_SIZE; // 0.5m
  const rackW = Math.min(0.84, totalW - 0.14);
  const rackD = Math.min(0.36, totalD - 0.1);
  const backShiftZ = -(totalD - rackD) / 2 + 0.03;

  const steelMat = stdMat(0x20252f, 0.44, 0.52);
  const rubberFootMat = stdMat(0x14171d, 0.82, 0.05);
  const trayMat = stdMat(0x2d3442, 0.48, 0.45);
  const towelMat = stdMat(0xf4f6f8, 0.9, 0.0);
  const bottleMat = stdMat(0x0ea5e9, 0.28, 0.35);
  const capMat = stdMat(0x1e293b, 0.4, 0.2);

  // Steel A-frame uprights, base skids & rubber feet
  for (const sx of [-1, 1]) {
    const ux = sx * (rackW / 2 - 0.03);
    g.add(makeBox(0.042, 0.03, rackD, rubberFootMat, ux, 0.015, backShiftZ));
    g.add(makeBox(0.036, 0.72, 0.042, steelMat, ux, 0.37, backShiftZ - rackD / 2 + 0.04));
    g.add(makeBox(0.032, 0.56, 0.036, steelMat, ux, 0.29, backShiftZ + rackD / 2 - 0.05));
    // Side tie bars
    g.add(makeBox(0.03, 0.03, rackD - 0.06, steelMat, ux, 0.2, backShiftZ));
    g.add(makeBox(0.03, 0.03, rackD - 0.08, steelMat, ux, 0.56, backShiftZ));
  }

  // Two angled steel cradle trays (lower tray y=0.20, upper tray y=0.58)
  const lowerTray = makeBox(rackW - 0.04, 0.024, rackD - 0.05, trayMat, 0, 0.205, backShiftZ);
  const upperTray = makeBox(rackW - 0.04, 0.024, rackD - 0.1, trayMat, 0, 0.585, backShiftZ - 0.02);
  upperTray.rotation.x = 0.12;
  g.add(lowerTray, upperTray);

  // Front stop lips so dumbbells & kettlebell sit snug on the rack
  g.add(makeBox(rackW - 0.04, 0.036, 0.018, steelMat, 0, 0.222, backShiftZ + rackD / 2 - 0.03));
  g.add(makeBox(rackW - 0.04, 0.036, 0.018, steelMat, 0, 0.585, backShiftZ + rackD / 2 - 0.07));

  // Toggleable Rack Dumbbells (top tray)
  const dumbbellsGroup = new THREE.Group();
  dumbbellsGroup.name = 'RackProp_Dumbbells';
  for (const dx of [-0.2, 0.2]) {
    const db = buildDumbbellsPropMesh();
    db.position.set(dx, 0.652, backShiftZ - 0.015);
    dumbbellsGroup.add(db);
  }
  g.add(dumbbellsGroup);

  // Toggleable Rack Kettlebell (lower tray left side)
  const kettlebellGroup = new THREE.Group();
  kettlebellGroup.name = 'RackProp_Kettlebell';
  const kb = buildKettlebellPropMesh();
  // Pivot is at top handle bar; bell flat base is at local y = -0.243 -> place handle at y = 0.22 + 0.243 = 0.463
  kb.position.set(-0.18, 0.463, backShiftZ + 0.01);
  kettlebellGroup.add(kb);
  g.add(kettlebellGroup);

  // Folded crisp white gym towel & blue sports water bottle (lower tray right side)
  g.add(makeBox(0.22, 0.055, 0.16, towelMat, 0.14, 0.245, backShiftZ + 0.01));
  g.add(makeBox(0.21, 0.012, 0.15, stdMat(0xdbe2ea, 0.88, 0), 0.14, 0.245, backShiftZ + 0.01));
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.19, 12), bottleMat);
  bottle.position.set(0.32, 0.315, backShiftZ + 0.02);
  bottle.castShadow = true;
  const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.035, 10), capMat);
  bottleCap.position.set(0.32, 0.425, backShiftZ + 0.02);
  g.add(bottle, bottleCap);

  return g;
}

/**
 * Wrapper-safe updater toggling the displayed dumbbells & kettlebell on `SpareRoom_GymWeightsRack`
 * (works whether given the inner group or the outer `createFurnitureMeshGroup(placed)` wrapper!).
 */
export function updateGymWeightsRackMesh(
  root: THREE.Object3D,
  dumbbellsOnRack: boolean,
  kettlebellOnRack: boolean
): void {
  const db = root.getObjectByName('RackProp_Dumbbells');
  if (db) db.visible = dumbbellsOnRack;
  const kb = root.getObjectByName('RackProp_Kettlebell');
  if (kb) kb.visible = kettlebellOnRack;
}
