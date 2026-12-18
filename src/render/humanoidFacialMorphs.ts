import * as THREE from 'three';

/**
 * Synthesizes smooth, anatomically targeted GPU facial blendshapes (`mouthSmile`, `mouthOpen`,
 * & `effortGrimace`) directly onto an Avaturn humanoid body `SkinnedMesh` when the GLB ships
 * without native ARKit morph targets (such as `kandy_avaturn.glb`).
 *
 * Strictly uses `geometry.morphTargetsRelative = true` with zero extra draw calls, zero PointLights,
 * and Gaussian-weighted vertex displacements anchored to the mesh's own head crown (`maxY`) so
 * glasses, hair, and body meshes stay 100% clip-free.
 */
export function synthesizeAvaturnFacialMorphs(mesh: THREE.SkinnedMesh): boolean {
  const geom = mesh.geometry;
  if (!geom) return false;
  if (mesh.morphTargetDictionary && Object.keys(mesh.morphTargetDictionary).length > 0) {
    return false;
  }

  const pos = geom.getAttribute('position');
  if (!pos || pos.count < 500) return false;

  let minY = Infinity;
  let maxY = -Infinity;
  let maxHeadZ = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const height = maxY - minY;
  if (height < 1.0) return false;

  // Measure nose-tip front Z inside the head band so Z-gating adapts proportionally
  const headMinY = maxY - height * 0.16;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y >= headMinY) {
      const z = pos.getZ(i);
      if (z > maxHeadZ) maxHeadZ = z;
    }
  }
  if (maxHeadZ < 0.04) return false;

  // Exact anatomical landmarks derived from `kandy_avaturn.glb` normalized to mesh height (~1.935)
  const scale = height / 1.9347;
  const lipY = maxY - 0.199 * scale;
  const lowerLipY = maxY - 0.207 * scale;
  const cheekY = maxY - 0.165 * scale;
  const browY = maxY - 0.111 * scale;
  const frontGateZ = maxHeadZ - 0.054 * scale;

  const smileDeltas = new Float32Array(pos.count * 3);
  const openDeltas = new Float32Array(pos.count * 3);
  const effortDeltas = new Float32Array(pos.count * 3);

  let affectedSmileVerts = 0;
  let affectedOpenVerts = 0;
  let affectedEffortVerts = 0;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (y < maxY - 0.29 * scale || z < frontGateZ) continue;
    const zRamp = THREE.MathUtils.clamp((z - frontGateZ) / (0.014 * scale), 0, 1);
    const ax = Math.abs(x);
    const sx = x >= 0 ? 1 : -1;

    // ---- 1. WARM DUCHENNE SMILE + RELAXED FRIENDLY BROW (`mouthSmile`) ----
    let sdx = 0;
    let sdy = 0;
    let sdz = 0;

    // (a) Mouth corners lift cleanly upward, slightly outward & back along cheek curve
    const cornerDx = (ax - 0.028 * scale) / (0.016 * scale);
    const cornerDy = (y - lipY) / (0.013 * scale);
    const wCorner = Math.exp(-0.5 * (cornerDx * cornerDx + cornerDy * cornerDy)) * zRamp;
    if (wCorner > 0.002) {
      sdx += sx * 0.0046 * scale * wCorner;
      sdy += 0.0135 * scale * wCorner;
      sdz -= 0.0032 * scale * wCorner;
    }

    // (b) Very subtle center-lip anchor so the mouth forms a genuine warm `‿` smile arc without pulling the moustache down
    const midDx = ax / (0.012 * scale);
    const midDy = (y - (lipY - 0.003 * scale)) / (0.009 * scale);
    const wMid = Math.exp(-0.5 * (midDx * midDx + midDy * midDy)) * zRamp;
    if (wMid > 0.002) {
      sdy -= 0.0010 * scale * wMid;
      sdz -= 0.0008 * scale * wMid;
    }

    // (c) Duchenne cheek-apple lift & gentle fullness
    const cheekDx = (ax - 0.042 * scale) / (0.019 * scale);
    const cheekDy = (y - cheekY) / (0.019 * scale);
    const wCheek = Math.exp(-0.5 * (cheekDx * cheekDx + cheekDy * cheekDy)) * zRamp;
    if (wCheek > 0.002) {
      sdy += 0.0046 * scale * wCheek;
      sdz += 0.0034 * scale * wCheek;
    }

    // (d) Un-furrow stern `\ /` eyebrows into a warm, friendly horizontal arch `⌒ ⌒`:
    // lift inner brow ridge (`|x| ≈ 0.013`) cleanly UP while smoothly relaxing outer brow tips (`|x| ≈ 0.045`) DOWN!
    if (y >= browY - 0.006 * scale) {
      const browBottomFade = THREE.MathUtils.clamp(
        (y - (browY - 0.006 * scale)) / (0.008 * scale),
        0,
        1
      );
      const innerDx = (ax - 0.013 * scale) / (0.014 * scale);
      const innerDy = (y - (browY + 0.004 * scale)) / (0.012 * scale);
      const wInner =
        Math.exp(-0.5 * (innerDx * innerDx + innerDy * innerDy)) * zRamp * browBottomFade;
      if (wInner > 0.002) {
        sdy += 0.0105 * scale * wInner;
      }

      const outerDx = (ax - 0.045 * scale) / (0.018 * scale);
      const outerDy = (y - (browY + 0.006 * scale)) / (0.013 * scale);
      const wOuter =
        Math.exp(-0.5 * (outerDx * outerDx + outerDy * outerDy)) * zRamp * browBottomFade;
      if (wOuter > 0.002) {
        sdy -= 0.0065 * scale * wOuter;
      }
    }

    if (sdx !== 0 || sdy !== 0 || sdz !== 0) {
      smileDeltas[i * 3] = sdx;
      smileDeltas[i * 3 + 1] = sdy;
      smileDeltas[i * 3 + 2] = sdz;
      affectedSmileVerts++;
    }

    // ---- 2. EXPRESSIVE JAW / LOWER-LIP DROP (`mouthOpen` — talking, shock, & heavy gym panting!) ----
    if (y <= lipY + 0.004 * scale) {
      const openDx = ax / (0.025 * scale);
      const openDy = (y - (lowerLipY - 0.005 * scale)) / (0.020 * scale);
      const upperLipFade = THREE.MathUtils.clamp(
        (lipY + 0.004 * scale - y) / (0.008 * scale),
        0,
        1
      );
      const wOpen =
        Math.exp(-0.5 * (openDx * openDx + openDy * openDy)) * zRamp * upperLipFade;
      if (wOpen > 0.002) {
        openDeltas[i * 3 + 1] = -0.0155 * scale * wOpen;
        openDeltas[i * 3 + 2] = -0.0036 * scale * wOpen;
        affectedOpenVerts++;
      }
    }

    // ---- 3. EXERCISE EXERTION & GRIT (`effortGrimace`: determined furrowed brows + focused squint + tense jaw!) ----
    let edx = 0;
    let edy = 0;
    let edz = 0;
    // (a) Furrowed determined inner eyebrows pulling inward & down (`\ /` grit of focus!)
    if (y >= browY - 0.008 * scale) {
      const browGate = THREE.MathUtils.clamp((y - (browY - 0.008 * scale)) / (0.008 * scale), 0, 1);
      const furDx = (ax - 0.014 * scale) / (0.016 * scale);
      const furDy = (y - (browY + 0.003 * scale)) / (0.013 * scale);
      const wFur = Math.exp(-0.5 * (furDx * furDx + furDy * furDy)) * zRamp * browGate;
      if (wFur > 0.002) {
        edx -= sx * 0.0034 * scale * wFur;
        edy -= 0.0088 * scale * wFur;
        edz += 0.0022 * scale * wFur;
      }
    }
    // (b) Subtle upper-cheek / lower-lid athletic squint tension
    const squintDx = (ax - 0.036 * scale) / (0.018 * scale);
    const squintDy = (y - (cheekY + 0.014 * scale)) / (0.014 * scale);
    const wSquint = Math.exp(-0.5 * (squintDx * squintDx + squintDy * squintDy)) * zRamp;
    if (wSquint > 0.002) {
      edy += 0.0034 * scale * wSquint;
      edz += 0.0018 * scale * wSquint;
    }
    // (c) Clenched / strained horizontal mouth grit (pulling corners outward & slightly tense)
    const gritDx = (ax - 0.029 * scale) / (0.017 * scale);
    const gritDy = (y - lipY) / (0.012 * scale);
    const wGrit = Math.exp(-0.5 * (gritDx * gritDx + gritDy * gritDy)) * zRamp;
    if (wGrit > 0.002) {
      edx += sx * 0.0056 * scale * wGrit;
      edy -= 0.0026 * scale * wGrit;
      edz -= 0.0016 * scale * wGrit;
    }
    if (edx !== 0 || edy !== 0 || edz !== 0) {
      effortDeltas[i * 3] = edx;
      effortDeltas[i * 3 + 1] = edy;
      effortDeltas[i * 3 + 2] = edz;
      affectedEffortVerts++;
    }
  }

  if (affectedSmileVerts < 20 || affectedOpenVerts < 10 || affectedEffortVerts < 15) return false;

  const smileAttr = new THREE.Float32BufferAttribute(smileDeltas, 3);
  smileAttr.name = 'mouthSmile';
  const openAttr = new THREE.Float32BufferAttribute(openDeltas, 3);
  openAttr.name = 'mouthOpen';
  const effortAttr = new THREE.Float32BufferAttribute(effortDeltas, 3);
  effortAttr.name = 'effortGrimace';

  geom.morphTargetsRelative = true;
  geom.morphAttributes.position = [smileAttr, openAttr, effortAttr];
  mesh.updateMorphTargets();
  mesh.morphTargetDictionary = { mouthSmile: 0, mouthOpen: 1, effortGrimace: 2 };
  mesh.morphTargetInfluences = [0, 0, 0];

  // Ensure WebGL compiles USE_MORPHTARGETS on the skinned material
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of mats) {
    if (m) m.needsUpdate = true;
  }

  return true;
}
