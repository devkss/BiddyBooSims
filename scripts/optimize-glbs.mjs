import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, resample, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.resolve(__dirname, '..', 'public', 'assets', 'models');

const MICRO_PROPS = new Set(['rani_tiara_meshy.glb', 'mjolnir_meshy.glb']);
const QUADRUPEDS = new Set([
  'rani_meshy.glb',
  'rani_goddess.glb',
  'raja_meshy.glb',
  'raja_speedster.glb',
  'billie_meshy.glb',
  'billie_commander.glb',
  'milo_meshy.glb',
  'milo_superdog.glb',
  'ginger_meshy.glb',
]);

function countDocTriangles(doc) {
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      const idx = p.getIndices();
      if (idx) {
        tris += Math.floor(idx.getCount() / 3);
      } else {
        const pos = p.getAttribute('POSITION');
        if (pos) tris += Math.floor(pos.getCount() / 3);
      }
    }
  }
  return tris;
}

async function main() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });

  const files = fs
    .readdirSync(MODELS_DIR)
    .filter((f) => f.endsWith('.glb'))
    .sort();

  let totalBefore = 0;
  let totalAfter = 0;

  for (const fn of files) {
    const filePath = path.join(MODELS_DIR, fn);
    const beforeBytes = fs.statSync(filePath).size;
    totalBefore += beforeBytes;

    const doc = await io.read(filePath);
    const alreadyMeshopt = doc
      .getRoot()
      .listExtensionsUsed()
      .some((ext) => ext.extensionName === 'EXT_meshopt_compression');
    if (alreadyMeshopt && !process.argv.includes('--force')) {
      const tris = countDocTriangles(doc);
      totalAfter += beforeBytes;
      console.log(
        `${fn.padEnd(24)} ${(beforeBytes / 1024).toFixed(1).padStart(7)} KB (already meshopt, skipped) | tris=${tris}`
      );
      continue;
    }

    const beforeTris = countDocTriangles(doc);
    const beforeMeshCount = doc.getRoot().listMeshes().length;
    const beforeSkins = doc.getRoot().listSkins().length;
    const beforeTextures = doc.getRoot().listTextures().length;
    const animCount = doc.getRoot().listAnimations().length;

    const transforms = [];
    if (MICRO_PROPS.has(fn) && beforeTris > 2200) {
      transforms.push(
        weld(),
        simplify({
          simplifier: MeshoptSimplifier,
          ratio: 0.085,
          error: 0.08,
          lockBorder: false,
        })
      );
    } else if (QUADRUPEDS.has(fn) && beforeTris > 13500) {
      transforms.push(
        weld(),
        simplify({
          simplifier: MeshoptSimplifier,
          ratio: 0.52,
          error: 0.003,
          lockBorder: true,
        })
      );
    }

    if (animCount > 0) {
      transforms.push(resample({ tolerance: 0.001 }));
    }

    transforms.push(
      meshopt({
        encoder: MeshoptEncoder,
        level: 'medium',
        quantizationVolume: beforeMeshCount > 1 ? 'scene' : 'mesh',
        // Meshless animation-only packs (mixamo_anims, kandy_mocap_pack) carry a standalone Skin
        // whose joints tell Three.js GLTFLoader to instantiate THREE.Bone nodes; skip quantize cleanup
        // on meshless files so their Skin is never pruned!
        cleanup: beforeMeshCount > 0,
      })
    );

    await doc.transform(...transforms);

    const afterTris = countDocTriangles(doc);
    const afterSkins = doc.getRoot().listSkins().length;
    const afterTextures = doc.getRoot().listTextures().length;
    if (afterSkins !== beforeSkins) {
      throw new Error(`${fn}: skin count changed (${beforeSkins} -> ${afterSkins})`);
    }
    if (afterTextures !== beforeTextures) {
      throw new Error(`${fn}: texture count changed (${beforeTextures} -> ${afterTextures})`);
    }

    // Write true single-file binary GLB via writeBinary() & verify round-trip decode before replacing!
    const glbBytes = await io.writeBinary(doc);
    await io.readBinary(glbBytes);

    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, glbBytes);
    fs.renameSync(tmpPath, filePath);

    const afterBytes = glbBytes.byteLength;
    totalAfter += afterBytes;
    const pct = ((1 - afterBytes / beforeBytes) * 100).toFixed(1);
    console.log(
      `${fn.padEnd(24)} ${(beforeBytes / 1024).toFixed(1).padStart(7)} KB -> ${(afterBytes / 1024)
        .toFixed(1)
        .padStart(7)} KB (-${pct}%) | tris ${String(beforeTris).padStart(6)} -> ${String(afterTris).padStart(6)} | skins=${afterSkins} tex=${afterTextures} anims=${animCount}`
    );
  }

  const totalPct = ((1 - totalAfter / totalBefore) * 100).toFixed(1);
  console.log(
    `\nTOTAL: ${(totalBefore / 1024 / 1024).toFixed(2)} MB -> ${(totalAfter / 1024 / 1024).toFixed(2)} MB (-${totalPct}%)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
