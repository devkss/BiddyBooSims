import * as THREE from 'three';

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

function createWoodPlankTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b57e46';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle horizontal warm rustic pine woodgrain streaks
  for (let i = 0; i < 28; i++) {
    const y = (i / 28) * 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(122, 74, 30, 0.14)' : 'rgba(222, 174, 114, 0.12)';
    ctx.fillRect(0, y, 256, 3 + (i % 3));
  }
  // Faint plank seam line
  ctx.strokeStyle = 'rgba(92, 54, 22, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedWoodTex: THREE.CanvasTexture | null = null;

/**
 * Recreates the classic antique wrought-iron & warm rustic pine 5-tier Baker's Rack
 * with stepped narrower upper shelves, flared scrolled front feet, ball finials,
 * 8-rod back grill with double center bars, side wire guard rails, side hanging
 * wire hanger, and ornate teardrop-and-volute top scrollwork arch crest.
 *
 * Fits cleanly inside a 2 x 1 tile footprint (1.0m W x 0.5m D), front facing +Z.
 */
export function buildBakersRackMesh(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BakersRack_3D';

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x4a4640, // Antique pewter / dark wrought iron
    metalness: 0.62,
    roughness: 0.42,
  });

  if (!cachedWoodTex && typeof document !== 'undefined') {
    cachedWoodTex = createWoodPlankTexture();
  }
  const woodTopMat = new THREE.MeshStandardMaterial({
    color: 0xc28a50,
    map: cachedWoodTex ?? undefined,
    roughness: 0.66,
    metalness: 0.04,
  });
  const woodEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x996634,
    roughness: 0.74,
    metalness: 0.04,
  });

  const halfW = 0.43; // 0.86m frame width (fits inside 1.0m tile width with flared feet)
  // Keep entire rear frame, feet & wire hanger strictly in front of wall plaster (-0.18m)
  // AND white skirting board (-0.1675m), while keeping front scrolled feet inside +0.25m!
  const zBack = -0.142;
  const zFrontLow = 0.205;
  const zFrontHigh = 0.068; // Upper 2 shelves step inward to ~half depth

  const rMain = 0.011;
  const rRail = 0.0075;
  const rScroll = 0.0068;

  const addRod = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    radius = rRail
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

  const addFinial = (x: number, y: number, z: number, r = 0.018) => {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), ironMat);
    sphere.position.set(x, y, z);
    sphere.castShadow = true;
    group.add(sphere);
  };

  // ---------- 1. Left & Right Vertical Wrought-Iron Side Frames ----------
  for (const side of [-1, 1] as const) {
    const x = side * halfW;

    // Tall rear post (floor -> top finial)
    addRod(x, 0.015, zBack, x, 1.84, zBack, rMain);
    addFinial(x, 1.855, zBack, 0.018);
    // Small flared rear foot cap (flares cleanly sideways, staying clear of skirting board!)
    group.add(
      createTube(
        [
          [x, 0.08, zBack],
          [x, 0.03, zBack],
          [x + side * 0.03, 0.012, zBack - 0.004],
        ],
        rMain * 0.92,
        ironMat,
        10
      )
    );
    addFinial(x + side * 0.032, 0.012, zBack - 0.004, 0.013);

    // Lower front post with graceful outward + forward scrolled foot & mid finial
    addRod(x, 0.09, zFrontLow, x, 1.07, zFrontLow, rMain);
    addFinial(x, 1.085, zFrontLow, 0.018);
    group.add(
      createTube(
        [
          [x, 0.12, zFrontLow],
          [x, 0.045, zFrontLow + 0.005],
          [x + side * 0.025, 0.02, zFrontLow + 0.017],
          [x + side * 0.055, 0.014, zFrontLow + 0.026],
        ],
        rMain * 0.95,
        ironMat,
        14
      )
    );
    addFinial(x + side * 0.056, 0.014, zFrontLow + 0.026, 0.015);

    // Signature curved S-transition stepping backward from lower front post -> upper narrow front post -> top arch into rear post!
    group.add(
      createTube(
        [
          [x, 1.01, zFrontLow],
          [x, 1.015, zFrontLow - 0.06],
          [x, 1.05, zFrontHigh + 0.04],
          [x, 1.12, zFrontHigh],
          [x, 1.66, zFrontHigh],
          [x, 1.73, zFrontHigh - 0.02],
          [x, 1.76, (zFrontHigh + zBack) / 2],
          [x, 1.74, zBack + 0.02],
          [x, 1.72, zBack],
        ],
        rMain * 0.92,
        ironMat,
        32
      )
    );

    // Side wire guard rails for lower 3 shelves + upper shelf 4
    const lowerSideGuardYs = [0.22, 0.62, 0.96, 1.0];
    for (const gy of lowerSideGuardYs) {
      addRod(x, gy, zBack, x, gy, zFrontLow, rRail * 0.85);
    }
    // Curved side rail brace below Shelf 2 & Shelf 3 matching reference profile
    addRod(x, 0.54, zBack, x, 0.54, zFrontLow, rRail * 0.85);
    addRod(x, 1.39, zBack, x, 1.39, zFrontHigh, rRail * 0.85);
    addRod(x, 1.44, zBack, x, 1.44, zFrontHigh, rRail * 0.85);
  }

  // ---------- 2. Five Rustic Warm-Pine Shelves & Under-Frame Rails ----------
  const shelfDefs: Array<{ y: number; depth: number; zCenter: number; zFront: number }> = [
    { y: 0.14, depth: 0.34, zCenter: 0.032, zFront: zFrontLow },
    { y: 0.50, depth: 0.34, zCenter: 0.032, zFront: zFrontLow },
    { y: 0.88, depth: 0.34, zCenter: 0.032, zFront: zFrontLow },
    { y: 1.32, depth: 0.205, zCenter: -0.036, zFront: zFrontHigh },
    { y: 1.66, depth: 0.205, zCenter: -0.036, zFront: zFrontHigh },
  ];

  const plankMats = [
    woodEdgeMat,
    woodEdgeMat,
    woodTopMat,
    woodEdgeMat,
    woodEdgeMat,
    woodEdgeMat,
  ];

  for (const shelf of shelfDefs) {
    // Wooden plank
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2 - 0.015, 0.032, shelf.depth),
      plankMats
    );
    plank.position.set(0, shelf.y + 0.016, shelf.zCenter);
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);

    // Iron frame perimeter directly under each plank
    addRod(-halfW, shelf.y, shelf.zFront, halfW, shelf.y, shelf.zFront, rRail);
    addRod(-halfW, shelf.y, zBack, halfW, shelf.y, zBack, rRail);
    addRod(-halfW, shelf.y, zBack, -halfW, shelf.y, shelf.zFront, rRail);
    addRod(halfW, shelf.y, zBack, halfW, shelf.y, shelf.zFront, rRail);
  }

  // ---------- 3. Back Vertical Iron Grill Rods (8 Rods with Double Center Pair) ----------
  const backRodXs = [-0.33, -0.22, -0.11, -0.024, 0.024, 0.11, 0.22, 0.33];
  for (const rx of backRodXs) {
    addRod(rx, 0.14, zBack, rx, 1.66, zBack, rRail * 0.82);
  }

  // ---------- 4. Ornate Wrought-Iron Top Scrollwork Arch Crest ----------
  // Main sweeping arched top crest rail peaking in the center
  group.add(
    createTube(
      [
        [-halfW, 1.79, zBack],
        [-0.3, 1.81, zBack],
        [-0.14, 1.865, zBack],
        [0, 1.9, zBack],
        [0.14, 1.865, zBack],
        [0.3, 1.81, zBack],
        [halfW, 1.79, zBack],
      ],
      rScroll * 1.15,
      ironMat,
      36
    )
  );

  // Central teardrop / heart-petal finial loop
  group.add(
    createTube(
      [
        [0, 1.66, zBack],
        [-0.048, 1.76, zBack],
        [-0.042, 1.865, zBack],
        [0, 1.898, zBack],
        [0.042, 1.865, zBack],
        [0.048, 1.76, zBack],
        [0, 1.66, zBack],
      ],
      rScroll,
      ironMat,
      32
    )
  );

  // Symmetric left & right sweeping S-volute scrolls & end curls
  for (const side of [-1, 1] as const) {
    // Flowing upper-to-lower S-scroll wave into an inner curl beside the center teardrop
    group.add(
      createTube(
        [
          [side * 0.405, 1.755, zBack],
          [side * 0.385, 1.78, zBack],
          [side * 0.31, 1.755, zBack],
          [side * 0.18, 1.785, zBack],
          [side * 0.095, 1.755, zBack],
          [side * 0.085, 1.685, zBack],
          [side * 0.125, 1.672, zBack],
          [side * 0.145, 1.71, zBack],
          [side * 0.122, 1.73, zBack],
        ],
        rScroll,
        ironMat,
        30
      )
    );

    // Small decorative corner spiral under each outer arch edge
    group.add(
      createTube(
        [
          [side * halfW, 1.74, zBack],
          [side * 0.405, 1.745, zBack],
          [side * 0.388, 1.765, zBack],
          [side * 0.402, 1.778, zBack],
        ],
        rScroll * 0.85,
        ironMat,
        14
      )
    );
  }

  // ---------- 5. Cute Side Hanging Wire Hanger (Visible on Right Side in Reference!) ----------
  const hx = halfW + 0.018;
  group.add(
    createTube(
      [
        [hx, 1.75, -0.036],
        [hx, 1.68, -0.036],
        [hx + 0.025, 1.59, 0.066],
        [hx + 0.025, 1.585, -0.138],
        [hx, 1.68, -0.036],
      ],
      0.0045,
      ironMat,
      20
    )
  );

  return group;
}
