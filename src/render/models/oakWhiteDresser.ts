import * as THREE from 'three';
import { TILE_SIZE } from '../../config/houseLayout';
import { markSharedTexture, texMapProps } from '../resourceManager';

let cachedOakTopTex: THREE.CanvasTexture | null = null;

function createOakTopTexture(): THREE.CanvasTexture {
  if (cachedOakTopTex) return cachedOakTopTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Warm natural honey-oak top plank matching uploaded 3-over-4 chest of drawers photo!
  ctx.fillStyle = '#c18c52';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle horizontal oak grain bands & warm tonal variation
  for (let y = 0; y < 128; y += 3) {
    const dark = (y * 13 + 7) % 5 === 0;
    ctx.fillStyle = dark
      ? 'rgba(110, 66, 26, 0.16)'
      : y % 6 === 0
        ? 'rgba(242, 210, 162, 0.14)'
        : 'rgba(154, 102, 50, 0.08)';
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedOakTopTex = markSharedTexture(tex);
  return cachedOakTopTex;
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
 * Photo-matched White Painted & Solid Honey-Oak Top 3-over-4 Wide Chest of Drawers
 * (`oak_white_dresser`, `3 x 1` tiles = `1.5m W x 0.5m D`, height `~0.84m`):
 * - Back flush against -Z wall at 0° rotation (rotates 90° cleanly against East Bedroom wall!)
 * - Chunky overhanging beveled honey-oak cornice top with stepped lip moulding
 * - Crisp satin off-white painted body with recessed side panels & sculpted arched plinth skirt
 * - 3 top small drawers (1 brushed-silver knob each) over 4 wide drawers (2 brushed-silver knobs each)
 *   all framed with subtle recessed beveled drawer borders!
 */
export function buildOakWhiteDresserMesh(wTiles: number, hTiles: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Bedroom_OakWhiteDresser';

  const hasDoc = typeof document !== 'undefined';
  const oakTex = hasDoc ? createOakTopTexture() : null;

  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...texMapProps(oakTex),
    roughness: 0.54,
    metalness: 0.03,
  });
  const oakEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xe6d2bc,
    ...texMapProps(oakTex),
    roughness: 0.58,
    metalness: 0.03,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf6f6f3,
    roughness: 0.44,
    metalness: 0.02,
  });
  const whiteRecessMat = new THREE.MeshStandardMaterial({
    color: 0xe9e9e5,
    roughness: 0.52,
    metalness: 0.02,
  });
  const whiteGrooveMat = new THREE.MeshStandardMaterial({
    color: 0xd4d5d1,
    roughness: 0.6,
  });
  const knobMat = new THREE.MeshStandardMaterial({
    color: 0xd7dee6,
    metalness: 0.46,
    roughness: 0.24,
  });

  const totalW = wTiles * TILE_SIZE; // 1.50m
  const totalD = hTiles * TILE_SIZE; // 0.50m
  const wallBackZ = -totalD / 2 + 0.075; // Flush against back (-Z) wall

  const bodyW = totalW - 0.14; // 1.36m crisp wide chest proportion
  const bodyD = Math.min(totalD - 0.14, 0.36); // 0.36m deep so overhanging oak top & knobs stay strictly inside the 0.50m tile!
  const bodyCenterZ = wallBackZ + bodyD / 2;
  const frontZ = wallBackZ + bodyD;
  const topH = 0.056;
  const bodyTopY = 0.77;
  const plinthH = 0.1;

  // 1. Chunky Overhanging Honey-Oak Cornice Top + Stepped Lip Moulding (Signature Photo Detail!)
  // Upper overhanging oak plank
  g.add(makeBox(bodyW + 0.08, 0.032, bodyD + 0.06, oakMat, 0, bodyTopY + topH - 0.016, bodyCenterZ + 0.015));
  // Lower stepped ogee oak frieze skirt directly beneath top plank
  g.add(makeBox(bodyW + 0.04, 0.034, bodyD + 0.03, oakEdgeMat, 0, bodyTopY + 0.012, bodyCenterZ + 0.008));

  // 2. Satin White Main Cabinet Body + Recessed Side Panels
  const carcassH = bodyTopY - plinthH;
  g.add(makeBox(bodyW, carcassH, bodyD, whiteMat, 0, plinthH + carcassH / 2, bodyCenterZ));
  // Recessed Shaker side panel details on both left (-X) and right (+X) ends
  for (const sx of [-1, 1]) {
    g.add(
      makeBox(
        0.012,
        carcassH - 0.12,
        bodyD - 0.11,
        whiteRecessMat,
        sx * (bodyW / 2 + 0.001),
        plinthH + carcassH / 2,
        bodyCenterZ
      )
    );
  }

  // 3. Sculpted Moulded White Plinth Base with Arched Front Kick-Plate Cutout & Bracket Feet!
  // Upper flared plinth moulding collar wrapping front & sides
  g.add(makeBox(bodyW + 0.044, 0.032, bodyD + 0.038, whiteMat, 0, plinthH - 0.014, bodyCenterZ + 0.012));
  // Side & rear plinth legs
  g.add(makeBox(bodyW + 0.036, plinthH - 0.02, 0.05, whiteMat, 0, (plinthH - 0.02) / 2, wallBackZ + 0.025));
  for (const sx of [-1, 1]) {
    // Sculpted left & right side plinth bracket feet extending forward
    g.add(makeBox(0.16, plinthH - 0.015, bodyD + 0.036, whiteMat, sx * (bodyW / 2 - 0.06), (plinthH - 0.015) / 2, bodyCenterZ + 0.01));
  }
  // Raised center front apron bar (creating the signature arched underside cutout from the photo!)
  g.add(makeBox(bodyW - 0.24, 0.044, 0.032, whiteMat, 0, plinthH - 0.04, frontZ + 0.012));

  // 4. 3-over-4 Beveled White Drawer Fronts + Brushed-Silver Round Knobs!
  const addDrawer = (cx: number, cy: number, dw: number, dh: number, knobCount: 1 | 2) => {
    // Crisp dark-grey hairline gap backing behind each drawer
    g.add(makeBox(dw + 0.01, dh + 0.01, 0.008, whiteGrooveMat, cx, cy, frontZ + 0.002));
    // Raised white outer drawer frame
    g.add(makeBox(dw, dh, 0.018, whiteMat, cx, cy, frontZ + 0.009));
    // Subtle recessed inner beveled picture-frame border & face
    g.add(makeBox(dw - 0.036, dh - 0.036, 0.008, whiteGrooveMat, cx, cy, frontZ + 0.016));
    g.add(makeBox(dw - 0.048, dh - 0.048, 0.01, whiteMat, cx, cy, frontZ + 0.017));

    // Brushed-pewter/silver round spherical knobs on slim neck stems
    const knobOffsets = knobCount === 1 ? [0] : [-dw * 0.24, dw * 0.24];
    for (const kx of knobOffsets) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.016, 10), knobMat);
      stem.rotation.x = Math.PI / 2;
      stem.position.set(cx + kx, cy, frontZ + 0.025);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 12), knobMat);
      knob.scale.set(1, 1, 0.78);
      knob.position.set(cx + kx, cy, frontZ + 0.035);
      knob.castShadow = true;
      g.add(stem, knob);
    }
  };

  const innerSpanW = bodyW - 0.1; // 1.26m drawer field width
  const gap = 0.026;
  const rowGap = 0.024;
  const rowTopY = 0.64; // Top row of 3 small drawers
  const rowMidY = 0.43; // Middle row of 2 wide drawers
  const rowBotY = 0.22; // Bottom row of 2 wide drawers
  const topRowH = 0.165;
  const wideRowH = 0.185 - rowGap * 0.1;

  // Top Row: 3 equal small drawers (1 central knob each)
  const smallW = (innerSpanW - gap * 2) / 3;
  for (let i = 0; i < 3; i++) {
    const cx = -innerSpanW / 2 + smallW / 2 + i * (smallW + gap);
    addDrawer(cx, rowTopY, smallW, topRowH, 1);
  }

  // Middle & Bottom Rows: 2 wide drawers each (2 knobs each)
  const wideW = (innerSpanW - gap) / 2;
  for (const ry of [rowMidY, rowBotY]) {
    for (let i = 0; i < 2; i++) {
      const cx = -innerSpanW / 2 + wideW / 2 + i * (wideW + gap);
      addDrawer(cx, ry, wideW, wideRowH, 2);
    }
  }

  return g;
}
