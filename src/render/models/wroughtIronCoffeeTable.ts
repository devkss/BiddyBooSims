import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';

function createTube(
  points: Array<[number, number, number]>,
  radius: number,
  material: THREE.Material,
  tubularSegments = 24,
  radialSegments = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

let cachedRusticPineTex: THREE.CanvasTexture | null = null;

/**
 * Generates a warm weathered knotty-pine plank texture shared by the matching
 * Wrought-Iron & Pine Coffee Table and both Baker's Racks!
 */
export function getRusticPineTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedRusticPineTex) return cachedRusticPineTex;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base warm aged rustic honey-brown pine tone
  ctx.fillStyle = '#9b7b58';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal plank tonal bands (3 wide rustic planks!)
  const plankBands = ['#a48460', '#967653', '#9e7e5a'];
  for (let p = 0; p < 3; p++) {
    ctx.fillStyle = plankBands[p];
    ctx.fillRect(0, p * 86, 512, 85);
  }

  // Natural flowing pine woodgrain streaks
  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * 256;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(72, 48, 26, 0.16)'
        : i % 3 === 1
          ? 'rgba(206, 178, 140, 0.14)'
          : 'rgba(92, 66, 40, 0.12)';
    ctx.fillRect(0, y, 512, 2 + (i % 4));
  }

  // Crisp rustic plank joint seams
  ctx.strokeStyle = 'rgba(56, 38, 22, 0.42)';
  ctx.lineWidth = 2;
  for (const sy of [86, 172]) {
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(512, sy);
    ctx.stroke();
  }

  // Authentic dark pine wood knots scattered organically across the planks
  const knots: Array<[number, number, number, number]> = [
    [92, 44, 14, 7],
    [248, 62, 10, 5],
    [396, 36, 12, 6],
    [164, 128, 16, 7],
    [340, 146, 11, 5],
    [76, 212, 13, 6],
    [284, 222, 15, 7],
    [438, 198, 10, 5],
  ];
  for (const [kx, ky, rx, ry] of knots) {
    ctx.fillStyle = 'rgba(52, 33, 18, 0.58)';
    ctx.beginPath();
    ctx.ellipse(kx, ky, rx, ry, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 46, 24, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(kx, ky, rx + 5, ry + 3, 0.08, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedRusticPineTex = markSharedTexture(tex);
  return tex;
}

/**
 * Recreates Kandy's Antique Wrought-Iron & Rustic Knotty-Pine Coffee Table matching both
 * the Front View and Side View reference photos:
 * - Warm weathered knotty-pine overhanging tabletop with softly profiled bevel edge
 * - Stepped slightly narrower lower rustic pine shelf
 * - Antique pewter/dark wrought-iron frame with upper apron + slim secondary horizontal stretcher bar
 * - Four graceful S-curved cabriole corner legs paired with inner curved accent ribs
 * - Distinctive round oxidized bronze/copper floor pad discs under all 4 flared feet!
 *
 * Fits cleanly inside a 3 x 2 tile footprint (1.5m W x 1.0m D), centered around (0, 0, 0).
 */
export function buildWroughtIronCoffeeTableMesh(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'WroughtIronCoffeeTable_3D';

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3e3b36, // Antique dark pewter / wrought iron matching Baker's Rack!
    metalness: 0.62,
    roughness: 0.44,
  });
  const padBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x8f5d3c, // Warm patinated rust-bronze floor pad discs visible under all 4 feet!
    metalness: 0.38,
    roughness: 0.62,
  });
  const padRimMat = new THREE.MeshStandardMaterial({
    color: 0xb7a695,
    metalness: 0.22,
    roughness: 0.7,
  });

  const pineTex = getRusticPineTexture();
  const pineTopMat = new THREE.MeshStandardMaterial({
    color: pineTex ? 0xffffff : 0x9b7b58,
    ...texMapProps(pineTex),
    roughness: 0.68,
    metalness: 0.03,
  });
  const pineEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x7e6042,
    roughness: 0.74,
    metalness: 0.03,
  });
  const plankMats = [
    pineEdgeMat,
    pineEdgeMat,
    pineTopMat,
    pineEdgeMat,
    pineEdgeMat,
    pineEdgeMat,
  ];

  const addRod = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    radius = 0.0085
  ) => {
    const p1 = new THREE.Vector3(x1, y1, z1);
    const p2 = new THREE.Vector3(x2, y2, z2);
    const len = p1.distanceTo(p2);
    if (len < 0.001) return;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, 8),
      ironMat
    );
    cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      p2.clone().sub(p1).normalize()
    );
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);
  };

  // Core dimensions (exact Front/Side aspect ratios, comfortably inside 1.5m x 1.0m!)
  const topW = 1.24;
  const topD = 0.72;
  const topY = 0.455;
  const topH = 0.034;

  const shelfW = 1.01;
  const shelfD = 0.49;
  const shelfY = 0.132;
  const shelfH = 0.03;

  // ---------- 1. Beveled Overhanging Rustic Knotty-Pine Tabletop ----------
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(topW, topH, topD), plankMats);
  tabletop.position.set(0, topY - topH / 2, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  group.add(tabletop);

  // Softly stepped under-bevel moulding lip matching the rounded bullnose tabletop edge
  const underBevel = new THREE.Mesh(
    new THREE.BoxGeometry(topW - 0.032, 0.012, topD - 0.032),
    pineEdgeMat
  );
  underBevel.position.set(0, topY - topH - 0.006, 0);
  underBevel.castShadow = true;
  group.add(underBevel);

  // ---------- 2. Lower Rustic Knotty-Pine Storage Shelf ----------
  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(shelfW, shelfH, shelfD), plankMats);
  lowerShelf.position.set(0, shelfY + shelfH / 2, 0);
  lowerShelf.castShadow = true;
  lowerShelf.receiveShadow = true;
  group.add(lowerShelf);

  // ---------- 3. Upper Apron, Double Horizontal Iron Rail & Lower Shelf Perimeter ----------
  const upperX = topW / 2 - 0.062; // 0.558m
  const upperZ = topD / 2 - 0.062; // 0.298m
  const apronY = topY - topH - 0.016; // 0.405m
  const midRailY = apronY - 0.042; // 0.363m (signature slim lower stretcher bar!)

  const shelfFrameX = shelfW / 2 + 0.004; // 0.509m
  const shelfFrameZ = shelfD / 2 + 0.004; // 0.249m
  const shelfFrameY = shelfY - 0.004; // 0.128m

  // Top apron rectangle directly beneath tabletop
  addRod(-upperX, apronY, upperZ, upperX, apronY, upperZ, 0.01);
  addRod(-upperX, apronY, -upperZ, upperX, apronY, -upperZ, 0.01);
  addRod(-upperX, apronY, -upperZ, -upperX, apronY, upperZ, 0.01);
  addRod(upperX, apronY, -upperZ, upperX, apronY, upperZ, 0.01);

  // Secondary thin horizontal rail ~4cm below apron (prominent in both Front & Side views!)
  const railX = upperX + 0.018;
  const railZ = upperZ + 0.016;
  addRod(-railX, midRailY, railZ, railX, midRailY, railZ, 0.0075);
  addRod(-railX, midRailY, -railZ, railX, midRailY, -railZ, 0.0075);
  addRod(-railX, midRailY, -railZ, -railX, midRailY, railZ, 0.0075);
  addRod(railX, midRailY, -railZ, railX, midRailY, railZ, 0.0075);

  // Lower iron support frame directly under the lower rustic pine shelf
  addRod(-shelfFrameX, shelfFrameY, shelfFrameZ, shelfFrameX, shelfFrameY, shelfFrameZ, 0.0095);
  addRod(-shelfFrameX, shelfFrameY, -shelfFrameZ, shelfFrameX, shelfFrameY, -shelfFrameZ, 0.0095);
  addRod(-shelfFrameX, shelfFrameY, -shelfFrameZ, -shelfFrameX, shelfFrameY, shelfFrameZ, 0.0095);
  addRod(shelfFrameX, shelfFrameY, -shelfFrameZ, shelfFrameX, shelfFrameY, shelfFrameZ, 0.0095);

  // ---------- 4. Four Graceful S-Curved Flared Cabriole Legs, Twin Ribs & Round Floor Pad Discs ----------
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      // Main sweeping S-curved corner cabriole leg (bows outward in upper half, tucks to shelf, flares at foot!)
      const footX = sx * (upperX + 0.025); // ±0.583m
      const footZ = sz * (upperZ + 0.024); // ±0.322m

      group.add(
        createTube(
          [
            [sx * upperX, apronY + 0.006, sz * upperZ],
            [sx * (upperX + 0.036), 0.315, sz * (upperZ + 0.028)],
            [sx * (shelfFrameX + 0.026), 0.215, sz * (shelfFrameZ + 0.022)],
            [sx * shelfFrameX, shelfFrameY, sz * shelfFrameZ],
            [sx * (shelfFrameX + 0.008), 0.068, sz * (shelfFrameZ + 0.008)],
            [sx * (footX - 0.018), 0.024, sz * (footZ - 0.015)],
            [footX, 0.014, footZ],
          ],
          0.0105,
          ironMat,
          28
        )
      );

      // Paired inner curved wrought-iron accent rib sweeping from upper apron down to lower shelf (Front & Side signature!)
      group.add(
        createTube(
          [
            [sx * (upperX - 0.062), apronY, sz * upperZ],
            [sx * (upperX - 0.042), 0.32, sz * (upperZ + 0.01)],
            [sx * (shelfFrameX - 0.016), 0.21, sz * (shelfFrameZ + 0.008)],
            [sx * shelfFrameX, shelfFrameY, sz * shelfFrameZ],
          ],
          0.0072,
          ironMat,
          18
        )
      );

      // Side-face paired curved accent rib matching the Side View twin-bar leg silhouette!
      group.add(
        createTube(
          [
            [sx * upperX, apronY, sz * (upperZ - 0.056)],
            [sx * (upperX + 0.01), 0.32, sz * (upperZ - 0.038)],
            [sx * (shelfFrameX + 0.008), 0.21, sz * (shelfFrameZ - 0.014)],
            [sx * shelfFrameX, shelfFrameY, sz * shelfFrameZ],
          ],
          0.0072,
          ironMat,
          18
        )
      );

      // Distinctive round patinated rust-bronze floor pad disc resting directly beneath each flared foot!
      const padOuter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.048, 0.008, 18),
        padRimMat
      );
      padOuter.position.set(footX, 0.004, footZ);
      padOuter.receiveShadow = true;
      group.add(padOuter);

      const padInner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.04, 0.012, 18),
        padBronzeMat
      );
      padInner.position.set(footX, 0.007, footZ);
      padInner.castShadow = true;
      padInner.receiveShadow = true;
      group.add(padInner);
    }
  }

  return group;
}
