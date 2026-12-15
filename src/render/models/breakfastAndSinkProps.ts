import * as THREE from 'three';

/**
 * Procedural 3D Kitchen Breakfast & Dirty Sink Props (V2.52 — Milestone 3):
 * - UK 2-pint blue-cap milk jug
 * - Retro golden cereal box
 * - Ceramic cereal bowl (+ golden flakes, milk pool & silver spoon)
 * - Cardboard 6-egg carton + British sausage tray
 * - Matte-black non-stick frying pan (empty, sizzling with 2 sausages & 2 sunny-side-up eggs, or dirty)
 * - White dinner plate (plated with sausages, fried eggs & silver knife/fork, or dirty/empty)
 * - Clean washed ceramic dish for cupboard put-away
 *
 * Strictly zero PointLights (preserves the fixed 4-PointLight GPU budget).
 */

function makePart(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** UK 2-pint translucent white plastic milk jug with blue screw cap, blue label band & molded handle. */
export function buildMilkJugMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_MilkJug';

  const jugMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34, metalness: 0.04 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });
  const labelWhite = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.55 });

  // Base jug body (~10cm W x 19cm H x 9cm D)
  g.add(makePart(new THREE.BoxGeometry(0.1, 0.14, 0.088), jugMat, 0, 0.07, 0));
  // Tapered upper shoulder + pouring neck
  g.add(makePart(new THREE.CylinderGeometry(0.022, 0.052, 0.055, 10), jugMat, -0.015, 0.165, 0));
  // Iconic UK whole-milk blue screw cap
  g.add(makePart(new THREE.CylinderGeometry(0.021, 0.021, 0.018, 12), blueMat, -0.015, 0.198, 0));
  // Side molded handle bar
  g.add(makePart(new THREE.BoxGeometry(0.018, 0.095, 0.022), jugMat, 0.056, 0.105, 0));
  g.add(makePart(new THREE.BoxGeometry(0.028, 0.018, 0.022), jugMat, 0.042, 0.145, 0));
  // Blue front & back milk label band
  g.add(makePart(new THREE.BoxGeometry(0.086, 0.052, 0.092), blueMat, 0, 0.072, 0));
  g.add(makePart(new THREE.BoxGeometry(0.064, 0.026, 0.094), labelWhite, 0, 0.074, 0));

  return g;
}

/** Cheerful golden-yellow retro cereal box with red sunburst emblem. */
export function buildCerealBoxMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_CerealBox';

  const boxMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.7 });
  const bowlTint = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });

  // Classic slim tall cardboard cereal box (18cm W x 25cm H x 6cm D)
  g.add(makePart(new THREE.BoxGeometry(0.18, 0.25, 0.062), boxMat, 0, 0.125, 0));
  // Red header banner front & back
  g.add(makePart(new THREE.BoxGeometry(0.155, 0.055, 0.066), redMat, 0, 0.19, 0));
  // Front cream stripe & stylized cereal bowl illustration medallion
  g.add(makePart(new THREE.BoxGeometry(0.14, 0.024, 0.066), creamMat, 0, 0.14, 0));
  g.add(makePart(new THREE.CylinderGeometry(0.042, 0.032, 0.008, 12), bowlTint, 0, 0.085, 0.031, Math.PI / 2));
  g.add(makePart(new THREE.CylinderGeometry(0.034, 0.034, 0.008, 12), creamMat, 0, 0.095, 0.032, Math.PI / 2));

  return g;
}

/** White ceramic cereal bowl with optional golden flakes, milk pool & silver spoon. */
export function buildCerealBowlMesh(filled = true, includeSpoon = true): THREE.Group {
  const g = new THREE.Group();
  g.name = filled ? 'Prop_CerealBowl_Filled' : 'Prop_CerealBowl_Dirty';

  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.06 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.3 });
  const milkMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.25 });
  const flakeMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72 });
  const spoonMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.2, metalness: 0.85 });

  // Bowl outer body + blue decorative trim rim
  g.add(makePart(new THREE.CylinderGeometry(0.095, 0.058, 0.068, 16), ceramicMat, 0, 0.034, 0));
  g.add(makePart(new THREE.TorusGeometry(0.093, 0.006, 8, 18), rimMat, 0, 0.066, 0, Math.PI / 2));

  if (filled) {
    // Milk pool + scattered golden cereal flakes
    g.add(makePart(new THREE.CylinderGeometry(0.084, 0.084, 0.01, 14), milkMat, 0, 0.052, 0));
    const flakeOffsets: Array<[number, number, number]> = [
      [-0.032, 0.06, -0.02],
      [0.024, 0.061, -0.025],
      [0.005, 0.062, 0.024],
      [-0.038, 0.06, 0.022],
      [0.04, 0.06, 0.01],
      [-0.004, 0.062, -0.038],
    ];
    for (const [fx, fy, fz] of flakeOffsets) {
      g.add(makePart(new THREE.BoxGeometry(0.024, 0.006, 0.02), flakeMat, fx, fy, fz, 0.2, fx * 20, 0.15));
    }
  } else {
    // Light residual milk smear inside used bowl
    const smearMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.45 });
    g.add(makePart(new THREE.CylinderGeometry(0.062, 0.05, 0.006, 12), smearMat, 0, 0.022, 0));
  }

  // Resting silver spoon leaning against rim (omitted when Kandy holds an active right-hand spoon!)
  if (includeSpoon) {
    g.add(makePart(new THREE.BoxGeometry(0.011, 0.004, 0.125), spoonMat, 0.042, 0.078, -0.012, -0.45, 0.35, 0));
    g.add(makePart(new THREE.SphereGeometry(0.014, 8, 8), spoonMat, 0.024, 0.052, 0.035));
  }

  return g;
}

/** Cardboard 6-egg carton alongside a tray of plump British pork sausages. */
export function buildEggsAndSausagesMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_EggsAndSausages';

  const cartonMat = new THREE.MeshStandardMaterial({ color: 0xc4a484, roughness: 0.85 });
  const eggMat = new THREE.MeshStandardMaterial({ color: 0xd6b08c, roughness: 0.45 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45 });
  const sausageMat = new THREE.MeshStandardMaterial({ color: 0xd97757, roughness: 0.52 });

  // Cardboard egg carton (left)
  g.add(makePart(new THREE.BoxGeometry(0.14, 0.046, 0.095), cartonMat, -0.085, 0.023, 0));
  for (let i = 0; i < 3; i++) {
    g.add(makePart(new THREE.SphereGeometry(0.019, 8, 8), eggMat, -0.12 + i * 0.036, 0.048, -0.02));
    g.add(makePart(new THREE.SphereGeometry(0.019, 8, 8), eggMat, -0.12 + i * 0.036, 0.048, 0.02));
  }

  // British sausage pack tray (right)
  g.add(makePart(new THREE.BoxGeometry(0.145, 0.018, 0.105), trayMat, 0.085, 0.009, 0));
  for (let s = 0; s < 4; s++) {
    g.add(
      makePart(
        new THREE.CapsuleGeometry(0.012, 0.072, 6, 8),
        sausageMat,
        0.045 + s * 0.026,
        0.026,
        0,
        Math.PI / 2,
        0,
        0
      )
    );
  }

  return g;
}

function addCookedFoodCluster(parent: THREE.Group, baseY: number): void {
  const sausageCookedMat = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.42 });
  const eggWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.25 });
  const eggYolkMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2 });

  // 2 browned British breakfast sausages
  parent.add(
    makePart(new THREE.CapsuleGeometry(0.014, 0.082, 6, 8), sausageCookedMat, -0.048, baseY + 0.014, -0.022, Math.PI / 2, 0.28, 0)
  );
  parent.add(
    makePart(new THREE.CapsuleGeometry(0.014, 0.082, 6, 8), sausageCookedMat, -0.02, baseY + 0.014, 0.024, Math.PI / 2, 0.12, 0)
  );
  // 2 sunny-side-up fried eggs (white albumen disc + glossy golden yolk dome)
  for (const [ex, ez] of [
    [0.046, -0.028],
    [0.038, 0.038],
  ] as const) {
    parent.add(makePart(new THREE.CylinderGeometry(0.038, 0.041, 0.007, 14), eggWhiteMat, ex, baseY + 0.004, ez));
    parent.add(makePart(new THREE.SphereGeometry(0.016, 10, 8), eggYolkMat, ex + 0.004, baseY + 0.012, ez));
  }
}

/** Matte-black non-stick frying pan (empty, sizzling with sausages+eggs, or dirty for sink). */
export function buildFryingPanMesh(mode: 'empty' | 'sizzling' | 'dirty' = 'empty'): THREE.Group {
  const g = new THREE.Group();
  g.name = `Prop_FryingPan_${mode}`;

  const panMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.75 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });

  // Pan body + subtle rim
  g.add(makePart(new THREE.CylinderGeometry(0.138, 0.118, 0.038, 18), panMat, 0, 0.019, 0));
  g.add(makePart(new THREE.TorusGeometry(0.136, 0.005, 8, 20), rimMat, 0, 0.038, 0, Math.PI / 2));
  // Long ergonomic riveted handle extending along +Z
  g.add(makePart(new THREE.BoxGeometry(0.026, 0.016, 0.165), handleMat, 0, 0.036, 0.205, -0.14, 0, 0));

  if (mode === 'sizzling') {
    addCookedFoodCluster(g, 0.026);
  } else if (mode === 'dirty') {
    const residueMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65, transparent: true, opacity: 0.72 });
    g.add(makePart(new THREE.CylinderGeometry(0.092, 0.092, 0.004, 12), residueMat, 0.01, 0.024, -0.01));
  }

  return g;
}

/** Crisp white ceramic dinner plate with cooked sausages & eggs + optional flanking silver knife & fork (or dirty). */
export function buildBreakfastPlateMesh(plated = true, includeCutlery = true): THREE.Group {
  const g = new THREE.Group();
  g.name = plated ? 'Prop_BreakfastPlate_Plated' : 'Prop_BreakfastPlate_Dirty';

  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.05 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.85 });

  // Classic ceramic dinner plate (~25cm diameter)
  g.add(makePart(new THREE.CylinderGeometry(0.128, 0.098, 0.016, 18), plateMat, 0, 0.008, 0));
  g.add(makePart(new THREE.TorusGeometry(0.124, 0.005, 8, 20), plateMat, 0, 0.015, 0, Math.PI / 2));

  if (plated) {
    addCookedFoodCluster(g, 0.016);
    if (includeCutlery) {
      // Flanking silver fork (left) and knife (right) when carried or placed on table
      g.add(makePart(new THREE.BoxGeometry(0.01, 0.004, 0.14), silverMat, -0.145, 0.012, 0.005));
      g.add(makePart(new THREE.BoxGeometry(0.012, 0.004, 0.15), silverMat, 0.145, 0.012, 0.005));
    }
  } else {
    // Used plate with crossed knife & fork resting inside for sink stack
    const crumbMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7, transparent: true, opacity: 0.55 });
    g.add(makePart(new THREE.CylinderGeometry(0.06, 0.06, 0.003, 10), crumbMat, -0.01, 0.017, 0.01));
    g.add(makePart(new THREE.BoxGeometry(0.01, 0.004, 0.135), silverMat, -0.02, 0.022, 0, 0, 0.45, 0));
    g.add(makePart(new THREE.BoxGeometry(0.011, 0.004, 0.14), silverMat, 0.025, 0.024, 0, 0, -0.35, 0));
  }

  return g;
}

/** Freshly washed, sparkling clean ceramic dish carried from Kitchen Sink back to the cupboards. */
export function buildCleanDishMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_CleanDish';

  const brightCeramic = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.12 });
  const rimAccent = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });

  g.add(makePart(new THREE.CylinderGeometry(0.115, 0.088, 0.018, 16), brightCeramic, 0, 0.009, 0));
  g.add(makePart(new THREE.TorusGeometry(0.112, 0.005, 8, 18), rimAccent, 0, 0.017, 0, Math.PI / 2));

  return g;
}

/** Silver handheld eating spoon aligned along +Z (grip at z=0, spoon bowl tip at z=+0.088m). */
export function buildEatingSpoonMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_EatingSpoon';

  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.88,
  });

  // Slim metallic handle extending from palm back (-0.045) to neck (+0.068)
  g.add(makePart(new THREE.BoxGeometry(0.009, 0.004, 0.118), silverMat, 0, 0, 0.012));
  // Rounded spoon bowl at tip (z = +0.088)
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), silverMat);
  bowl.scale.set(0.82, 0.34, 1.35);
  bowl.position.set(0, -0.002, 0.088);
  bowl.castShadow = true;
  g.add(bowl);

  return g;
}

/** Silver handheld 3-prong eating fork aligned along +Z (grip at z=0, tines tip at z=+0.088m). */
export function buildEatingForkMesh(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Prop_EatingFork';

  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.88,
  });

  // Handle + shoulder bar
  g.add(makePart(new THREE.BoxGeometry(0.009, 0.004, 0.114), silverMat, 0, 0, 0.01));
  g.add(makePart(new THREE.BoxGeometry(0.022, 0.004, 0.01), silverMat, 0, 0, 0.068));
  // 3 slim silver tines reaching z = +0.092
  for (const tx of [-0.0085, 0, 0.0085]) {
    g.add(makePart(new THREE.BoxGeometry(0.0032, 0.0032, 0.028), silverMat, tx, 0, 0.084));
  }

  return g;
}
