import * as THREE from 'three';
import { markSharedTexture, texMapProps } from '../resourceManager';
import { WALL_THICKNESS } from '../../config/houseLayout';

let cachedFrostedGlassTex: THREE.CanvasTexture | null = null;

/**
 * Generates a realistic dimpled / stippled UK privacy frosted-glass texture
 * used in both the Front Door sunburst arch fanlight and Back Door upper window!
 */
function getStippledFrostedGlassTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedFrostedGlassTex) return cachedFrostedGlassTex;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Soft smoky-cool translucent daylight frosted base
  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#c8d6df');
  grad.addColorStop(0.5, '#dbe6ed');
  grad.addColorStop(1, '#b9c9d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Subtle organic cathedral/stippled glass pebbling
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 2 + rand() * 5.5;
    const bright = rand() > 0.48;
    ctx.fillStyle = bright
      ? `rgba(255, 255, 255, ${(0.08 + rand() * 0.14).toFixed(3)})`
      : `rgba(72, 92, 108, ${(0.07 + rand() * 0.12).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFrostedGlassTex = markSharedTexture(tex);
  return tex;
}

function createFrostedGlassMaterial(): THREE.MeshStandardMaterial {
  const tex = getStippledFrostedGlassTexture();
  return new THREE.MeshStandardMaterial({
    color: 0xd9e6ee,
    ...texMapProps(tex),
    roughness: 0.56,
    metalness: 0.08,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
}

/**
 * Builds Kandy's real-life English White UPVC Front Door (`1.0m` opening × `2.18m` tall)
 * matching Photos 2 & 3:
 * - Wide white architrave casing & low threshold sill
 * - True semi-circular cutout upper fanlight arch w/ translucent stippled FROSTED GLASS,
 *   4 radial white sunburst mullions (5 panes), stepped half-moon sunburst hub, & curved arch trim
 * - 4 raised Georgian moulded panels (2 upper + 2 lower) on both interior (+Z) & exterior (-Z) faces
 * - Polished brass/gold letterbox slot, brass lever handle & backplate, peephole/thumbturn, & 3 hinges
 * - Centered illustrated cross-stitch "KANDY" sign mounted directly above the door architrave on +Z!
 *
 * Local axes:
 * - X: [-0.50, +0.50] (left -> right when viewed from inside room)
 * - Y: [0, 2.75] (door opening 0..2.18, "KANDY" sign centered at y=2.45m!)
 * - +Z: inward into Living Room; -Z: outward toward garden stepping stones
 */
export function buildFrontDoorAssembly(kandySignTex: THREE.Texture | null): THREE.Group {
  const root = new THREE.Group();
  root.name = 'FrontDoor_WhiteArchedFrosted_And_KandySign';

  const frameWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f5f0, roughness: 0.48 });
  const leafCreamMat = new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.44 });
  const trimWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfaf9f5, roughness: 0.42 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc8a349,
    roughness: 0.22,
    metalness: 0.82,
  });
  const hingeMat = new THREE.MeshStandardMaterial({
    color: 0xb6bbc0,
    roughness: 0.34,
    metalness: 0.65,
  });
  const frostedMat = createFrostedGlassMaterial();

  const casingD = WALL_THICKNESS + 0.042;
  // White threshold sill + wide architrave casing header & jambs
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, casingD + 0.01), frameWhiteMat);
  sill.position.set(0, 0.02, 0);
  sill.receiveShadow = true;
  root.add(sill);

  const headArch = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.085, casingD + 0.012), frameWhiteMat);
  headArch.position.set(0, 2.185, 0);
  headArch.castShadow = true;
  root.add(headArch);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.085, 2.18, casingD), frameWhiteMat);
    jamb.position.set(sx * 0.485, 1.09, 0);
    jamb.castShadow = true;
    jamb.receiveShadow = true;
    root.add(jamb);
  }

  // Hinged door leaf pivot anchored at right hinge stile (x = +0.43m) so Kandy can swing the door open!
  const hingePivot = new THREE.Group();
  hingePivot.name = 'FrontDoor_HingePivot';
  hingePivot.position.set(0.43, 0, 0);
  root.add(hingePivot);

  const leafGroup = new THREE.Group();
  leafGroup.position.set(-0.43, 0, 0);
  hingePivot.add(leafGroup);
  root.userData.doorHingePivot = hingePivot;

  // Main door leaf with TRUE semi-circular fanlight arch cutout (`ExtrudeGeometry`)!
  const leafW = 0.86;
  const leafBot = 0.04;
  const leafTop = 2.13;
  const leafD = 0.062;
  const archCenterY = 1.49;
  const archR = 0.255;

  const leafShape = new THREE.Shape();
  leafShape.moveTo(-leafW / 2, leafBot);
  leafShape.lineTo(leafW / 2, leafBot);
  leafShape.lineTo(leafW / 2, leafTop);
  leafShape.lineTo(-leafW / 2, leafTop);
  leafShape.closePath();

  const archHole = new THREE.Path();
  archHole.moveTo(-archR, archCenterY);
  archHole.lineTo(archR, archCenterY);
  archHole.absarc(0, archCenterY, archR, 0, Math.PI, false);
  archHole.closePath();
  leafShape.holes.push(archHole);

  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: leafD,
    bevelEnabled: false,
    curveSegments: 28,
  });
  leafGeo.translate(0, 0, -leafD / 2);
  const leafMesh = new THREE.Mesh(leafGeo, leafCreamMat);
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  leafGroup.add(leafMesh);

  // Translucent stippled FROSTED GLASS semi-circle filling the arch cutout!
  const glassShape = new THREE.Shape();
  glassShape.moveTo(-archR - 0.005, archCenterY);
  glassShape.lineTo(archR + 0.005, archCenterY);
  glassShape.absarc(0, archCenterY, archR + 0.005, 0, Math.PI, false);
  glassShape.closePath();
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 0.016,
    bevelEnabled: false,
    curveSegments: 28,
  });
  glassGeo.translate(0, 0, -0.008);
  const glassMesh = new THREE.Mesh(glassGeo, frostedMat);
  leafGroup.add(glassMesh);

  // Build crisp 3D mouldings, sunburst spokes, 4 Georgian panels, brass letterbox & handle on BOTH faces!
  for (const side of [1, -1] as const) {
    const faceZ = side * (leafD / 2);

    // Outer white UPVC perimeter stile/rail frame bordering the recessed inner cream slab
    const stileW = 0.085;
    for (const sx of [-1, 1]) {
      const stile = new THREE.Mesh(
        new THREE.BoxGeometry(stileW, leafTop - leafBot, 0.014),
        trimWhiteMat
      );
      stile.position.set(sx * (leafW / 2 - stileW / 2), (leafTop + leafBot) / 2, faceZ + side * 0.005);
      leafGroup.add(stile);
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.095, 0.014), trimWhiteMat);
    topRail.position.set(0, leafTop - 0.0475, faceZ + side * 0.005);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.12, 0.014), trimWhiteMat);
    botRail.position.set(0, leafBot + 0.06, faceZ + side * 0.005);
    leafGroup.add(topRail, botRail);

    // Sculpted Semi-Circular White Arch Moulding Rim + Base Sill Bar + Stepped Sunburst Hub!
    const archRim = new THREE.Mesh(
      new THREE.TorusGeometry(archR + 0.018, 0.02, 10, 28, Math.PI),
      trimWhiteMat
    );
    archRim.position.set(0, archCenterY, faceZ + side * 0.008);
    leafGroup.add(archRim);

    const archOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(archR + 0.044, 0.01, 8, 28, Math.PI),
      frameWhiteMat
    );
    archOuterRing.position.set(0, archCenterY, faceZ + side * 0.006);
    leafGroup.add(archOuterRing);

    const archBaseBar = new THREE.Mesh(
      new THREE.BoxGeometry((archR + 0.05) * 2, 0.036, 0.024),
      trimWhiteMat
    );
    archBaseBar.position.set(0, archCenterY - 0.004, faceZ + side * 0.008);
    leafGroup.add(archBaseBar);

    // Semi-circular domed center sunburst hub at bottom-center of fanlight arch
    const hubShape = new THREE.Shape();
    hubShape.moveTo(-0.084, 0);
    hubShape.lineTo(0.084, 0);
    hubShape.absarc(0, 0, 0.084, 0, Math.PI, false);
    hubShape.closePath();
    const hubGeo = new THREE.ExtrudeGeometry(hubShape, {
      depth: 0.022,
      bevelEnabled: false,
      curveSegments: 20,
    });
    hubGeo.translate(0, 0, -0.011);
    const hub = new THREE.Mesh(hubGeo, trimWhiteMat);
    hub.position.set(0, archCenterY + 0.002, faceZ + side * 0.007);
    leafGroup.add(hub);

    // 4 Radial White Sunburst Mullions dividing the frosted arch into 5 classic fan panes!
    for (const deg of [36, 72, 108, 144]) {
      const rad = (deg * Math.PI) / 180;
      const spokeLen = archR - 0.05;
      const midR = 0.06 + spokeLen / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.018, spokeLen, 0.02), trimWhiteMat);
      spoke.position.set(Math.cos(rad) * midR, archCenterY + Math.sin(rad) * midR, side * 0.012);
      spoke.rotation.z = rad - Math.PI / 2;
      leafGroup.add(spoke);
    }

    // 4 Raised Rectangular Georgian Moulded Panels (2 upper + 2 lower!)
    const panelSpecs: ReadonlyArray<[number, number, number, number]> = [
      [-0.155, 1.12, 0.22, 0.42], // Upper-left
      [0.155, 1.12, 0.22, 0.42], // Upper-right
      [-0.155, 0.48, 0.22, 0.42], // Lower-left
      [0.155, 0.48, 0.22, 0.42], // Lower-right
    ];
    for (const [px, py, pw, ph] of panelSpecs) {
      const outerMold = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.014), trimWhiteMat);
      outerMold.position.set(px, py, faceZ + side * 0.007);
      const innerPanel = new THREE.Mesh(
        new THREE.BoxGeometry(pw - 0.044, ph - 0.044, 0.018),
        leafCreamMat
      );
      innerPanel.position.set(px, py, faceZ + side * 0.009);
      leafGroup.add(outerMold, innerPanel);
    }

    // Polished Brass Letterbox Slot centered between upper & lower Georgian panels!
    const letterbox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.062, 0.018), brassMat);
    letterbox.position.set(0, 0.8, faceZ + side * 0.012);
    letterbox.castShadow = true;
    leafGroup.add(letterbox);

    // Polished Brass Lever Handle & Backplate on left stile (x = -0.35m, y = 0.96m)!
    const hx = -0.355;
    const hy = 0.96;
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.012), brassMat);
    backplate.position.set(hx, hy, faceZ + side * 0.01);
    const leverSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 10), brassMat);
    leverSpindle.rotation.x = Math.PI / 2;
    leverSpindle.position.set(hx, hy + 0.01, faceZ + side * 0.03);
    const leverArm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.018, 0.014), brassMat);
    leverArm.position.set(hx + 0.052, hy + 0.01, faceZ + side * 0.052);
    leverArm.castShadow = true;
    leafGroup.add(backplate, leverSpindle, leverArm);

    // Tiny brass peephole & deadbolt knob centered below the arch
    const peephole = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 12), brassMat);
    peephole.rotation.x = Math.PI / 2;
    peephole.position.set(0, 1.4, faceZ + side * 0.01);
    const deadbolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 12), brassMat);
    deadbolt.rotation.x = Math.PI / 2;
    deadbolt.position.set(0, 1.32, faceZ + side * 0.01);
    leafGroup.add(peephole, deadbolt);
  }

  // 3 Slim metallic butt hinges on right jamb (interior side)
  for (const hy of [0.34, 1.08, 1.88]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.075, 10), hingeMat);
    hinge.position.set(0.435, hy, leafD / 2 + 0.008);
    root.add(hinge);
  }

  // Illustrated Cross-Stitch "KANDY" Sign Centered Directly ABOVE the Front Door Architrave (inside +Z)!
  const signW = 1.04;
  const signH = 0.358; // Exact 2.91:1 aspect ratio matching 1024x352 rectified cross-stitch sign!
  const signD = 0.018;
  const signCY = 2.415; // Sits cleanly above 2.227m architrave header & well below 2.75m ceiling!
  const wallInnerZ = WALL_THICKNESS / 2; // +0.07m interior plaster face!

  const signBack = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, signD), trimWhiteMat);
  signBack.position.set(0, signCY, wallInnerZ + signD / 2 + 0.002);
  signBack.castShadow = true;
  signBack.receiveShadow = true;
  root.add(signBack);

  const signFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(kandySignTex, true),
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
    roughness: 0.38,
    metalness: 0.04,
  });
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(signW - 0.008, signH - 0.008), signFaceMat);
  signPlane.position.set(0, signCY, wallInnerZ + signD + 0.0035);
  signPlane.receiveShadow = true;
  root.add(signPlane);

  return root;
}

/**
 * Builds Kandy's real-life Kitchen White UPVC Half-Glazed Back Door (`1.0m` opening × `2.18m` tall)
 * matching Photo 4:
 * - Wide white UPVC outer frame, architrave trim & low threshold
 * - Thick mitred white UPVC door leaf with TRUE upper rectangular window cutout
 * - Large translucent stippled FROSTED PRIVACY GLASS upper pane letting patio daylight glow through
 * - Recessed lower white UPVC solid panel w/ centered white Microchip Cat Flap (clear/smoked flap!)
 * - Brushed-silver UPVC lever handle & backplate on left stile (+ tiny silver key w/ red fob inside!)
 * - 3 crisp white barrel hinges on the right + white UK single-gang light switch beside the left jamb!
 *
 * Local axes:
 * - X: [-0.50, +0.50] (left -> right when viewed from inside Kitchen)
 * - Y: [0, 2.18]
 * - +Z: inward into Kitchen; -Z: outward onto Back Patio
 */
export function buildBackDoorAssembly(hasCatFlap: boolean): THREE.Group {
  const root = new THREE.Group();
  root.name = 'BackDoor_WhiteHalfFrosted_And_CatFlap';

  const upvcWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.42 });
  const panelInsetMat = new THREE.MeshStandardMaterial({ color: 0xf1f0eb, roughness: 0.48 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d5da,
    roughness: 0.24,
    metalness: 0.78,
  });
  const redFobMat = new THREE.MeshStandardMaterial({ color: 0xc8232c, roughness: 0.4 });
  const flapSmokedMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ad,
    roughness: 0.3,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65,
  });
  const frostedMat = createFrostedGlassMaterial();

  const casingD = WALL_THICKNESS + 0.042;
  // White threshold, header & wide jambs
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.045, casingD + 0.012), upvcWhiteMat);
  sill.position.set(0, 0.0225, 0);
  sill.receiveShadow = true;
  root.add(sill);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.085, casingD + 0.012), upvcWhiteMat);
  head.position.set(0, 2.18, 0);
  head.castShadow = true;
  root.add(head);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.085, 2.18, casingD), upvcWhiteMat);
    jamb.position.set(sx * 0.485, 1.09, 0);
    jamb.castShadow = true;
    jamb.receiveShadow = true;
    root.add(jamb);
  }

  // Hinged Back Door leaf pivot anchored at right hinge stile (x = +0.43m)
  const hingePivot = new THREE.Group();
  hingePivot.name = 'BackDoor_HingePivot';
  hingePivot.position.set(0.43, 0, 0);
  root.add(hingePivot);

  const leafGroup = new THREE.Group();
  leafGroup.position.set(-0.43, 0, 0);
  hingePivot.add(leafGroup);
  root.userData.doorHingePivot = hingePivot;

  // White UPVC Door Leaf with TRUE Large Upper Rectangular Glass Cutout (`ExtrudeGeometry`)!
  const leafW = 0.86;
  const leafBot = 0.045;
  const leafTop = 2.13;
  const leafD = 0.062;
  const glassX = 0.305; // 0.61m wide frosted window pane
  const glassBot = 0.91;
  const glassTop = 1.98;

  const leafShape = new THREE.Shape();
  leafShape.moveTo(-leafW / 2, leafBot);
  leafShape.lineTo(leafW / 2, leafBot);
  leafShape.lineTo(leafW / 2, leafTop);
  leafShape.lineTo(-leafW / 2, leafTop);
  leafShape.closePath();

  const winHole = new THREE.Path();
  winHole.moveTo(-glassX, glassBot);
  winHole.lineTo(glassX, glassBot);
  winHole.lineTo(glassX, glassTop);
  winHole.lineTo(-glassX, glassTop);
  winHole.closePath();
  leafShape.holes.push(winHole);

  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: leafD,
    bevelEnabled: false,
  });
  leafGeo.translate(0, 0, -leafD / 2);
  const leafMesh = new THREE.Mesh(leafGeo, upvcWhiteMat);
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  leafGroup.add(leafMesh);

  // Translucent Stippled FROSTED PRIVACY GLASS Pane filling the entire upper window opening!
  const glassMesh = new THREE.Mesh(
    new THREE.BoxGeometry(glassX * 2 + 0.008, glassTop - glassBot + 0.008, 0.016),
    frostedMat
  );
  glassMesh.position.set(0, (glassBot + glassTop) / 2, 0);
  leafGroup.add(glassMesh);

  // Crisp UPVC glazing beads, recessed lower solid panel, silver handles, & cat flap on BOTH faces!
  for (const side of [1, -1] as const) {
    const faceZ = side * (leafD / 2);

    // Subtle proud glazing bead framing the frosted glass pane
    const beadTop = new THREE.Mesh(new THREE.BoxGeometry(glassX * 2 + 0.04, 0.02, 0.012), upvcWhiteMat);
    beadTop.position.set(0, glassTop + 0.01, faceZ + side * 0.004);
    const beadBot = beadTop.clone();
    beadBot.position.y = glassBot - 0.01;
    const beadL = new THREE.Mesh(new THREE.BoxGeometry(0.02, glassTop - glassBot, 0.012), upvcWhiteMat);
    beadL.position.set(-glassX - 0.01, (glassBot + glassTop) / 2, faceZ + side * 0.004);
    const beadR = beadL.clone();
    beadR.position.x = glassX + 0.01;
    leafGroup.add(beadTop, beadBot, beadL, beadR);

    // Lower solid recessed UPVC infill panel (`y = 0.16 .. 0.77m`) framed by thick horizontal mid-rail!
    const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.61, 0.008), panelInsetMat);
    lowerPanel.position.set(0, 0.465, faceZ + side * 0.002);
    leafGroup.add(lowerPanel);
    const lowerTopBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.026, 0.014), upvcWhiteMat);
    lowerTopBar.position.set(0, 0.78, faceZ + side * 0.005);
    const lowerBotBar = lowerTopBar.clone();
    lowerBotBar.position.y = 0.155;
    leafGroup.add(lowerTopBar, lowerBotBar);

    // Brushed-Silver UPVC Lever Door Handle & Long Vertical Backplate on left stile!
    const hx = -0.365;
    const hy = 0.95;
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.23, 0.012), chromeMat);
    backplate.position.set(hx, hy, faceZ + side * 0.009);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.044, 10), chromeMat);
    spindle.rotation.x = Math.PI / 2;
    spindle.position.set(hx, hy + 0.015, faceZ + side * 0.028);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.017, 0.014), chromeMat);
    lever.position.set(hx + 0.052, hy + 0.015, faceZ + side * 0.048);
    lever.castShadow = true;
    leafGroup.add(backplate, spindle, lever);

    // Cute tiny silver key + red fob dangling from the inside keyhole (Photo 4 detail!)
    if (side === 1) {
      const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 6, 12), chromeMat);
      keyRing.position.set(hx, hy - 0.078, faceZ + 0.024);
      const redFob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), redFobMat);
      redFob.scale.set(0.9, 1.15, 0.65);
      redFob.position.set(hx - 0.008, hy - 0.105, faceZ + 0.026);
      leafGroup.add(keyRing, redFob);
    }

    // White Microchip Cat Flap outer bezel & lock dial on both faces of the lower panel!
    if (hasCatFlap) {
      const flapY = 0.27;
      const frameH = 0.23;
      const frameW = 0.22;
      const border = 0.032;
      // 4-sided hollow bezel frame so the hinged flap can visibly swing open!
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameW, border, 0.028), upvcWhiteMat);
      topBar.position.set(0, flapY + frameH / 2 - border / 2, faceZ + side * 0.014);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(frameW, border + 0.014, 0.028), upvcWhiteMat);
      botBar.position.set(0, flapY - frameH / 2 + (border + 0.014) / 2, faceZ + side * 0.014);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(border, frameH, 0.028), upvcWhiteMat);
      leftBar.position.set(-frameW / 2 + border / 2, flapY, faceZ + side * 0.014);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(border, frameH, 0.028), upvcWhiteMat);
      rightBar.position.set(frameW / 2 - border / 2, flapY, faceZ + side * 0.014);
      const lockDial = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.016, 0.034), chromeMat);
      lockDial.position.set(0, flapY - 0.09, faceZ + side * 0.016);
      leafGroup.add(topBar, botBar, leftBar, rightBar, lockDial);
    }
  }

  // Top-hinged swinging smoked-acrylic cat flap panel (rotates around X when Raja/Billie push through!)
  if (hasCatFlap) {
    const flapY = 0.27;
    const flapPivot = new THREE.Group();
    flapPivot.name = 'BackDoor_CatFlapPivot';
    flapPivot.position.set(0, flapY + 0.075, 0);
    const flapPane = new THREE.Mesh(
      new THREE.BoxGeometry(0.155, 0.148, leafD + 0.024),
      flapSmokedMat
    );
    flapPane.position.set(0, -0.074, 0);
    flapPane.castShadow = true;
    flapPivot.add(flapPane);
    leafGroup.add(flapPivot);
    root.userData.catFlapPivot = flapPivot;
  }

  // 3 Crisp white UPVC barrel hinges along right jamb (interior side)
  for (const hy of [0.32, 1.08, 1.88]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 10), upvcWhiteMat);
    hinge.position.set(0.435, hy, leafD / 2 + 0.008);
    root.add(hinge);
  }

  // White UK single-gang light switch on Kitchen wall left of Back Door frame (Photo 4 detail!)
  const wallInnerZ = WALL_THICKNESS / 2;
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.012), upvcWhiteMat);
  switchPlate.position.set(-0.66, 1.32, wallInnerZ + 0.007);
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.03, 0.016), upvcWhiteMat);
  rocker.position.set(-0.66, 1.32, wallInnerZ + 0.01);
  root.add(switchPlate, rocker);

  return root;
}
