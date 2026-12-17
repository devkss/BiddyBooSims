import * as THREE from 'three';

/**
 * Default world-space indoor parcel stack spot tucked cleanly into the open NE Living Room
 * corner `(24, 0)` right beside the Front Door (`z = 1..2`) and Filing Cabinet (`x = 22..23, z = 0`).
 */
export const LACY_PARCEL_STACK_DEFAULT_POS = {
  x: 12.1,
  y: 0,
  z: 0.34,
} as const;

let cachedShippingLabelTex: THREE.CanvasTexture | null = null;

function getShippingLabelTexture(): THREE.CanvasTexture | null {
  if (cachedShippingLabelTex) return cachedShippingLabelTex;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#fafaf8';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 148);

  // Header courier band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(10, 10, 236, 30);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('UK EXPRESS · TRACKED', 18, 31);

  // Recipient block
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('LACEY · NO. 33', 18, 76);
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('HOLD AT NO. 31 (KANDY)', 18, 98);

  // Crisp barcode bars along bottom
  ctx.fillStyle = '#0f172a';
  let bx = 18;
  const widths = [4, 2, 6, 2, 3, 5, 2, 4, 2, 6, 3, 2, 5, 4, 2, 3, 6, 2, 4, 3, 5, 2, 4, 2, 3];
  for (let i = 0; i < widths.length && bx < 236; i++) {
    if (i % 2 === 0) ctx.fillRect(bx, 112, widths[i], 32);
    bx += widths[i] + 3;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedShippingLabelTex = tex;
  return tex;
}

/**
 * Builds a single realistic brown corrugated kraft cardboard courier parcel box with tan
 * packing tape seam, crisp `"LACY · NO. 33"` shipping label, and red `"FRAGILE"` corner sticker.
 * Strictly 0 PointLights. Origin sits at the center of the box (ideal for held two-hand cradling).
 */
export function buildLacyParcelBox(
  w = 0.34,
  h = 0.24,
  d = 0.28,
  kraftHex = 0xb98b56
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'LacyParcel_Box';

  const kraftMat = new THREE.MeshStandardMaterial({
    color: kraftHex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0xd9be8a,
    roughness: 0.56,
    metalness: 0.04,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x7c5730,
    roughness: 0.94,
  });
  const labelTex = getShippingLabelTexture();
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: labelTex ?? undefined,
    roughness: 0.72,
  });
  const fragileMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.58,
  });

  // Main corrugated carton
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), kraftMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Subtle folded top flap seam line
  const flapSeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.004, 0.006), seamMat);
  flapSeam.position.y = h / 2 + 0.001;
  g.add(flapSeam);

  // Central brown/tan packing tape strip wrapping cleanly over top & down left/right ends
  const tapeTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.006, 0.005, 0.056), tapeMat);
  tapeTop.position.y = h / 2 + 0.002;
  const tapeL = new THREE.Mesh(new THREE.BoxGeometry(0.005, h * 0.42, 0.056), tapeMat);
  tapeL.position.set(-w / 2 - 0.002, h * 0.29, 0);
  const tapeR = tapeL.clone();
  tapeR.position.x = w / 2 + 0.002;
  g.add(tapeTop, tapeL, tapeR);

  // White courier shipping label (`LACY · NO. 33`) on top face + duplicate on front side face
  const topLabel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.48, d * 0.36), labelMat);
  topLabel.rotation.x = -Math.PI / 2;
  topLabel.position.set(-w * 0.12, h / 2 + 0.005, d * 0.22);
  g.add(topLabel);

  const frontLabel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.46, h * 0.46), labelMat);
  frontLabel.position.set(w * 0.14, 0.01, d / 2 + 0.003);
  g.add(frontLabel);

  // Bright red "FRAGILE / HANDLE WITH CARE" corner tape sticker
  const fragileTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.26, 0.005, 0.036), fragileMat);
  fragileTop.position.set(w * 0.26, h / 2 + 0.004, -d * 0.28);
  const fragileSide = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, 0.032, 0.005), fragileMat);
  fragileSide.position.set(-w * 0.24, h * 0.26, d / 2 + 0.003);
  g.add(fragileTop, fragileSide);

  return g;
}

/**
 * Held cardboard courier box prop carried by Kandy / humans (`carriedItem === 'lacy_parcel'`).
 * Strictly 0 PointLights.
 */
export function buildLacyParcelPropMesh(): THREE.Group {
  const prop = buildLacyParcelBox(0.34, 0.24, 0.28, 0xb98b56);
  prop.name = 'HeldProp_LacyParcel';
  return prop;
}

/**
 * Dynamic 0..3 indoor hallway parcel stack group (`LacyParcelStack_Root`, `LacyParcel_Box1..3`).
 * Stacked naturally with slightly varied UK parcel dimensions & organic rotation offsets.
 * Strictly 0 PointLights.
 */
export function buildLacyParcelStackMesh(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'LacyParcelStack_Root';
  root.userData.interactiveLacyParcels = true;

  // Bottom parcel (widest sturdy box — rests flat at y = 0)
  const box1 = buildLacyParcelBox(0.38, 0.25, 0.32, 0xb68650);
  box1.name = 'LacyParcel_Box1';
  box1.position.set(0, 0.125, 0);
  box1.rotation.y = 0.08;
  box1.visible = false;
  root.add(box1);

  // Second parcel (medium parcel stacked slightly angled atop Box 1)
  const box2 = buildLacyParcelBox(0.33, 0.22, 0.27, 0xc39660);
  box2.name = 'LacyParcel_Box2';
  box2.position.set(-0.012, 0.25 + 0.11, 0.01);
  box2.rotation.y = -0.18;
  box2.visible = false;
  root.add(box2);

  // Third parcel (compact top courier parcel stacked atop Box 2)
  const box3 = buildLacyParcelBox(0.27, 0.19, 0.23, 0xa97b49);
  box3.name = 'LacyParcel_Box3';
  box3.position.set(0.014, 0.47 + 0.095, -0.008);
  box3.rotation.y = 0.24;
  box3.visible = false;
  root.add(box3);

  return root;
}

/**
 * Wrapper-safe updater toggling 0..3 stacked parcels inside `LacyParcelStack_Root`.
 */
export function updateLacyParcelStackMesh(root: THREE.Object3D, count: number): void {
  const clamped = Math.max(0, Math.min(3, Math.round(count)));
  const b1 = root.getObjectByName('LacyParcel_Box1');
  const b2 = root.getObjectByName('LacyParcel_Box2');
  const b3 = root.getObjectByName('LacyParcel_Box3');
  if (b1) b1.visible = clamped >= 1;
  if (b2) b2.visible = clamped >= 2;
  if (b3) b3.visible = clamped >= 3;
}
