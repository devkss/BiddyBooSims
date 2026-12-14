# BiddyBooSims V2.47 (Track 2: Assets & 60fps Rendering Perf) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shrink BiddyBooSims' cold-boot payload by ~70–80% (GLB Meshopt + micro-prop/pet decimation, WebP mirror portrait, lazy code-splitting, and moving unused reference photos out of `src/assets/`) while eliminating mid-orbit shader recompiles, lawn-flower draw-call explosions, micro-prop shadow overhead, and unguarded WebGL context loss.

**Architecture:** We add an offline, repeatable `@gltf-transform` + `meshoptimizer` pipeline (`scripts/optimize-glbs.mjs`) paired with Three.js' built-in `MeshoptDecoder` in `gltfAssetPool.ts`; merge and instance all 3 lawn-flower types inside `DollhouseVfxController`; upgrade `FurnitureCutawayController` to swap meshes onto pre-compiled translucent X-Ray ghost materials with a single merged `LineSegments` blueprint outline per piece; guard WebGL context loss via a standalone `WebGlContextGuard`; and split non-boot controllers (`AdminModalController`, `SimStudioController`, `TestHarnessRunner`, and `ClassicCharacterBuilders`) behind dynamic `import()`.

**Tech Stack:** TypeScript 5.7, Vite 6.2, Three.js `0.174.0` (`MeshoptDecoder`, `BufferGeometryUtils.mergeGeometries`), Vitest 3.0, Python 3.13 + Pillow 12 (offline PNG→WebP conversion), `@gltf-transform/{core,extensions,functions}` + `meshoptimizer` (dev-only offline GLB pipeline).

**Spec:** [v245_superpowers_full_review.md](file:///C:/Users/karnj/.gemini/antigravity/brain/622792ef-d901-4edf-87f5-4a3f971d7c4b/v245_superpowers_full_review.md) (Section 1 `R1–R4`, Section 2 `Alt 3 / Alt 5 / Alt 7`, Section 3 `Track 2 — V2.47`) + user direction to move the 6 unused `src/assets/` pose photos to `Docs/references/`.

## Global Constraints

- **No Git commits/tags/pushes:** Never run `git commit`, `git tag`, or `git push` (user manages Git manually via GitHub Desktop per `AGENTS.md`).
- **Desktop & gameplay parity:** Desktop layout, all 17 routines, all 5 Set Scenes, Build Mode, Replay, and all existing 166 tests must remain 100% functional (only updating the `FurnitureCutaway` test assertion where material-swap replaces shader-recompile by design).
- **Preserve reference photos:** Move (never delete) the 6 unused reference JPGs (`KandyPetFamily.jpg`, `Ginger_3D_Pose.jpg`, `Rani_3D_Pose.jpg`, `Milo_3d_Pose.jpg`, `Raja_3D_Pose.jpg`, `Billie_3D_Pose.jpg`) from `src/assets/` to `Docs/references/`.
- **Zero new runtime npm dependencies:** Runtime uses `three/examples/jsm/libs/meshopt_decoder.module.js` and `three/examples/jsm/utils/BufferGeometryUtils.js` already shipped in `three@^0.174.0`. Only offline GLB tooling (`@gltf-transform/*`, `meshoptimizer`) goes in `devDependencies`.
- **Protect Kandy Avaturn & canonical rig metadata:** Keep `kandy_avaturn.glb` and `kandy_thor.glb` mesh topology unsimplified (`quantize` + `meshopt` only) so Kandy's face, glasses, beard, and trousers-down mesh splits remain sharp; preserve all bone names, animation clip names, and `EXT_texture_webp` textures across all 15 GLBs.
- **Literal Node commands on Windows:** Use `C:\Progra~1\nodejs\node.exe node_modules/...` without `$env:PATH` or `;` chaining (per `AGENTS.md`).
- **Version labels:** Bump version to `V2.47` (`2.47.0` in `package.json`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, and `guide.html`.

## Review Focus

1. **GLB bone/clip integrity & `MeshoptDecoder` wiring:** Optimizing all 15 GLBs could break runtime loading or bone/clip lookup if `MeshoptDecoder` isn't attached to `sharedLoader` or if decimation strips/renames canonical bones or animations. *(Pinned by Task 2 tests.)*
2. **Instanced lawn flower FIFO eviction across mixed kinds:** Spawning >64 flowers across `'yellow_flower'`, `'red_rose'`, and `'candy_stick'` could leave stale matrices or wrong per-kind instance counts if FIFO eviction isn't synced cleanly to each `InstancedMesh.count`. *(Pinned by Task 3 tests.)*
3. **FurnitureCutaway multi-material meshes, zero shader recompiles, & Build Mode disposal:** Swapping materials on a mesh with `Material[]` or deleting/rebuilding furniture could leak ghost/outline GPU resources, corrupt restored materials, or silently bump `origMaterial.version`. *(Pinned by Task 4 tests.)*
4. **WebGL context loss `preventDefault()` & listener detach:** Missing `event.preventDefault()` on `webglcontextlost` stops browsers from ever restoring the context, and missing cleanup leaks listeners. *(Pinned by Task 5 tests.)*
5. **Lazy `ClassicCharacterBuilders` mid-session state sync:** Booting `CharacterRig` without a synchronous classic rig (browser code-split mode) and later switching to Classic Cast after setting costume/clip/Mjölnir must not throw pre-load and must apply active visual state once loaded. *(Pinned by Task 6 tests.)*

---

## File Map

- **Move:** `src/assets/{KandyPetFamily,Ginger_3D_Pose,Rani_3D_Pose,Milo_3d_Pose,Raja_3D_Pose,Billie_3D_Pose}.jpg` → `Docs/references/`
- **Create / Replace Asset:** `src/assets/lacy_mirror_face.webp` (replaces `src/assets/lacy_mirror_face.png`)
- **Create:** `scripts/optimize-glbs.mjs` — repeatable offline `@gltf-transform` + Meshopt + simplification pipeline for `public/assets/models/*.glb`
- **Create:** `src/app/WebGlContextGuard.ts` — `webglcontextlost` / `webglcontextrestored` lifecycle guard
- **Create:** `src/render/classic/classicMaterials.ts` — lightweight `stdMat` & `getSparkleTexture` split out from `ClassicCharacterBuilders.ts`
- **Create:** `tests/setupVitest.ts` — registers synchronous `buildClassicCharacter` hook for Vitest tests so all existing unit tests stay synchronous while browser builds code-split `ClassicCharacterBuilders`
- **Create:** `tests/v247AssetsAndPerf.test.ts` — full Track 2 regression suite
- **Modify:** `src/render/gltfAssetPool.ts`, `src/render/QuadrupedGlbAdapter.ts`, `src/render/models/marvelCollectorFurniture.ts`, `src/render/models/gardenLife.ts`, `src/render/vfx/DollhouseVfxController.ts`, `src/render/FurnitureCutaway.ts`, `src/render/CharacterRig.ts`, `src/render/classic/ClassicCharacterBuilders.ts`, `src/ui/AdminModalController.ts`, `src/main.ts`, `vitest.config.ts`, `package.json`, `src/config/version.ts`, `index.html`, `lab.html`, `guide.html`, `public/assets/models/README.md`, `tests/activities.test.ts`

---

### Task 1: Move Unused Reference Pose JPGs & Convert `lacy_mirror_face.png` to WebP

**Files:**
- Move: `src/assets/KandyPetFamily.jpg`, `src/assets/Ginger_3D_Pose.jpg`, `src/assets/Rani_3D_Pose.jpg`, `src/assets/Milo_3d_Pose.jpg`, `src/assets/Raja_3D_Pose.jpg`, `src/assets/Billie_3D_Pose.jpg` → `Docs/references/`
- Create: `src/assets/lacy_mirror_face.webp` (delete `src/assets/lacy_mirror_face.png`)
- Modify: `src/render/vfx/DollhouseVfxController.ts:1-5`
- Test: `tests/v247AssetsAndPerf.test.ts`

**Interfaces:**
- Consumes: none
- Produces: `src/assets/lacy_mirror_face.webp` imported by `DollhouseVfxController.ts`; 6 reference photos archived under `Docs/references/`.

- [ ] **Step 1: Write the failing asset hygiene test**

Create `tests/v247AssetsAndPerf.test.ts` with a test checking:
- All 6 reference JPG filenames exist in `Docs/references/` and do NOT exist in `src/assets/`.
- `src/assets/lacy_mirror_face.webp` exists with byte size `< 150 * 1024`, and `src/assets/lacy_mirror_face.png` does NOT exist.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: FAIL because the 6 JPGs are still in `src/assets/` and `lacy_mirror_face.webp` does not exist yet.

- [ ] **Step 3: Move the 6 reference JPGs and convert `lacy_mirror_face.png` → WebP**

1. Create `Docs/references/` and move the 6 unused pose JPGs into it via PowerShell `Move-Item`.
2. Convert `src/assets/lacy_mirror_face.png` to `src/assets/lacy_mirror_face.webp` using Python Pillow (`quality=86, method=6`, preserving RGBA alpha channel), verify visual clarity with `read_file`, then remove `src/assets/lacy_mirror_face.png`.
3. Update `src/render/vfx/DollhouseVfxController.ts:2` from `../../assets/lacy_mirror_face.png` to `../../assets/lacy_mirror_face.webp` (and update the comment at line 1114).

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: PASS (1/1).

---

### Task 2: Wire `MeshoptDecoder`, Disable Micro-Prop Shadows & Run Offline GLB Optimization Pipeline

**Files:**
- Modify: `package.json` (devDependencies: `@gltf-transform/core`, `@gltf-transform/extensions`, `@gltf-transform/functions`, `meshoptimizer`; script `"optimize:glbs"`)
- Create: `scripts/optimize-glbs.mjs`
- Modify: `src/render/gltfAssetPool.ts:1-25`
- Modify: `src/render/QuadrupedGlbAdapter.ts:130-159`
- Modify: `src/render/models/marvelCollectorFurniture.ts:31-60` and `:740-806`
- Optimize in-place: `public/assets/models/*.glb` (all 15 GLBs)
- Test: `tests/v247AssetsAndPerf.test.ts`

**Interfaces:**
- Consumes: `MeshoptDecoder` from `three/examples/jsm/libs/meshopt_decoder.module.js`
- Produces:
  - `getSharedGltfLoader(): GLTFLoader` pre-configured with `MeshoptDecoder`
  - `isMeshoptDecoderConfigured(loader?: GLTFLoader): boolean` exported from `src/render/gltfAssetPool.ts`
  - Repeatable CLI `scripts/optimize-glbs.mjs` (invoked via `node scripts/optimize-glbs.mjs`)

- [ ] **Step 1: Write failing tests (including Review Focus #1)**

Append to `tests/v247AssetsAndPerf.test.ts`:
- `wires MeshoptDecoder onto the shared GLTFLoader`: asserts `isMeshoptDecoderConfigured(getSharedGltfLoader()) === true`.
- `optimizes all 15 GLBs with EXT_meshopt_compression, micro-prop triangle caps, < 8.5 MB boot payload, and preserved bones/clips`: parses every `.glb` JSON chunk in `public/assets/models/` and asserts:
  - Every file includes `'EXT_meshopt_compression'` in `extensionsUsed`.
  - Boot 9 GLBs (`kandy_avaturn`, `mixamo_anims`, `kandy_mocap_pack`, `rani_meshy`, `raja_meshy`, `billie_meshy`, `milo_meshy`, `mjolnir_meshy`, `rani_tiara_meshy`) total `< 8.5 * 1024 * 1024` bytes.
  - `rani_tiara_meshy.glb` and `mjolnir_meshy.glb` each have `<= 2500` triangles.
  - `kandy_avaturn.glb` preserves its original `> 20000` triangles (unsimplified) and `mixamo_anims.glb` / `kandy_mocap_pack.glb` preserve `7` and `10` animation clips respectively.
  - Every quadruped GLB (`rani_meshy`, `raja_meshy`, `billie_meshy`, `milo_meshy`, `ginger_meshy`) preserves `>= 7` animation clips and canonical head/hips bone nodes.
- `disables castShadow on sculpted tiara & Mjölnir prop meshes`: verifies `buildMjolnirHandheldMesh()` procedural fallback meshes have `castShadow === false`, and via a mocked `loadGltfShared` / source inspection verifies tiara and Mjölnir GLB templates set `castShadow = false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: FAIL (`isMeshoptDecoderConfigured` missing, GLBs uncompressed at `21.67 MB`, micro-props at `18k` tris and casting shadows).

- [ ] **Step 3: Wire `MeshoptDecoder` and disable micro-prop `castShadow`**

1. In `src/render/gltfAssetPool.ts`: import `{ MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'`, call `sharedLoader.setMeshoptDecoder(MeshoptDecoder)`, and export `isMeshoptDecoderConfigured(loader: GLTFLoader = sharedLoader): boolean` checking `Boolean((loader as unknown as { meshoptDecoder?: unknown }).meshoptDecoder)`.
2. In `src/render/QuadrupedGlbAdapter.ts:137`: change `obj.castShadow = true` to `obj.castShadow = false` on the 3.7 cm sculpted tiara template.
3. In `src/render/models/marvelCollectorFurniture.ts:38` and `buildMjolnirHammerAssembly()`: set `castShadow = false` on the sculpted Mjölnir GLB template and procedural Mjölnir micro-meshes.

- [ ] **Step 4: Install dev-only `@gltf-transform` packages & author/run `scripts/optimize-glbs.mjs`**

1. Install devDependencies (single sandbox-bypassed npm command): `npm install --save-dev @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`.
2. Write `scripts/optimize-glbs.mjs`:
   - Registers `ALL_EXTENSIONS` + `MeshoptDecoder` / `MeshoptEncoder` + `MeshoptSimplifier`.
   - Defines per-file policy:
     - `rani_tiara_meshy.glb`, `mjolnir_meshy.glb`: if total tris `> 2200`, run `weld()` + `simplify({ simplifier: MeshoptSimplifier, ratio: 0.085, error: 0.015, lockBorder: true })` (target `~1.4k–2.0k` tris).
     - Quadrupeds (`rani_meshy`, `rani_goddess`, `raja_meshy`, `raja_speedster`, `billie_meshy`, `billie_commander`, `milo_meshy`, `milo_superdog`, `ginger_meshy`): if total tris `> 13500`, run `weld()` + `simplify({ simplifier: MeshoptSimplifier, ratio: 0.52, error: 0.0025, lockBorder: true })` (target `~10k–12k` tris, preserving skin weights & seams).
     - Humanoids (`kandy_avaturn.glb`, `kandy_thor.glb`) & animation packs (`mixamo_anims.glb`, `kandy_mocap_pack.glb`): NO mesh simplification (zero facial/jeans/rig geometry change).
     - All 15 files: `resample({ tolerance: 0.001 })` (for animation keyframe deduplication), `quantize()` (safe defaults: `quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12`), and `meshopt({ encoder: MeshoptEncoder, level: 'medium' })`.
   - Prints a crisp before/after byte & triangle summary table; writes atomically via temp file + rename.
3. Run `C:\Progra~1\nodejs\node.exe scripts/optimize-glbs.mjs` inside the sandbox and inspect the before/after savings table.

- [ ] **Step 5: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: PASS.

---

### Task 3: Instance Outdoor Lawn Flowers (`gardenLife.ts` + `DollhouseVfxController.ts`)

**Files:**
- Modify: `src/render/models/gardenLife.ts:40-222`
- Modify: `src/render/vfx/DollhouseVfxController.ts:58-65`, `:330-340`, `:1212-1246`, `:1791-1806`
- Test: `tests/v247AssetsAndPerf.test.ts`

**Interfaces:**
- Consumes: `mergeGeometries` from `three/examples/jsm/utils/BufferGeometryUtils.js`
- Produces:
  - `export interface InstancedGardenFlowerTemplates { yellowGeo: THREE.BufferGeometry; roseGeo: THREE.BufferGeometry; candyStickGeo: THREE.BufferGeometry; candyAccentGeo: THREE.BufferGeometry; vertexColorMat: THREE.MeshStandardMaterial; candyStripeMat: THREE.MeshStandardMaterial }` from `src/render/models/gardenLife.ts`
  - `export function buildInstancedGardenFlowerTemplates(): InstancedGardenFlowerTemplates` from `src/render/models/gardenLife.ts`
  - Existing `buildYellowGardenFlowerMesh`, `buildRedRoseFlowerMesh`, `buildGardenCandyStickMesh` preserved (with `castShadow = false`)

- [ ] **Step 1: Write failing tests (including Review Focus #2)**

Append to `tests/v247AssetsAndPerf.test.ts`:
- `instances up to 64 mixed lawn flowers into <= 4 InstancedMeshes with zero shadow casters and exact FIFO kind eviction`:
  - Creates a `DollhouseVfxController` (or `DollhouseScene`), spawns 75 flowers alternating `'yellow_flower'`, `'red_rose'`, `'candy_stick'`.
  - Inspects `Outdoor_GardenFlowers` child list: asserts `<= 4` `THREE.InstancedMesh` children, zero `castShadow === true` meshes, sum of visible flower counts (`yellow + rose + candyStick`) equals `64`, and each kind's `InstancedMesh.count` matches the exact count in the final 64 FIFO entries (21 yellow, 22 rose, 21 candy — exact match to the pattern!).
  - Ticks `update(0.1)` and `update(0.6)` to verify spring-pop scaling completes cleanly without throwing, then calls `clearGardenFlowers()` and asserts every `InstancedMesh.count === 0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: FAIL (`Outdoor_GardenFlowers` currently holds 64 `THREE.Group` children with ~700 individual meshes instead of `<= 4` `InstancedMesh`es).

- [ ] **Step 3: Implement merged vertex-colored templates and instanced flower pools**

1. In `src/render/models/gardenLife.ts`:
   - Set `castShadow = false` on the legacy `buildYellowGardenFlowerMesh`, `buildRedRoseFlowerMesh`, and `buildGardenCandyStickMesh` helpers (keeping `getCandyStripeTexture()` shared caching intact for `phase2Performance.test.ts`).
   - Add helper `bakeColoredPart(geo: THREE.BufferGeometry, hexColor: number, matrix: THREE.Matrix4): THREE.BufferGeometry` (converts to non-indexed, applies transform matrix, drops UV if merging into vertex-color mesh, writes linear RGB vertex `color` attribute via `new THREE.Color(hexColor)`).
   - Export `buildInstancedGardenFlowerTemplates()` merging yellow-flower parts into `yellowGeo`, red-rose parts into `roseGeo`, candy-cane striped shaft+hook (preserving UVs) into `candyStickGeo`, and candy-cane grass+endcap+teal-bow into `candyAccentGeo`, returning shared `markSharedGeometry`/`markSharedMaterial` resources.
2. In `src/render/vfx/DollhouseVfxController.ts`:
   - Replace `gardenFlowers: Array<{ mesh: THREE.Group; ... }>` with lightweight metadata `Array<{ kind: GardenFlowerKind; x: number; z: number; yaw: number; age: number }>` (max 64, FIFO shift) plus 4 pre-allocated `THREE.InstancedMesh`es (capacity `64`, `count = 0`, `castShadow = false`, `frustumCulled = false`, `instanceMatrix.setUsage(THREE.DynamicDrawUsage)`) added to `this.gardenFlowersGroup`.
   - Write `syncGardenFlowerInstances()` using reusable module-scope `_tmpFlowerDummy` (`THREE.Object3D`) so zero per-frame allocations occur; mark `dirty = true` on `spawnGardenFlower`, `clearGardenFlowers`, and during `update()` ONLY when at least one flower has `age < 0.55`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts tests/phase2Performance.test.ts tests/phase4Architecture.test.ts`
Expected: PASS across all 3 test files.

---

### Task 4: Zero-Recompile `FurnitureCutaway` & Single Merged `LineSegments` Outlines

**Files:**
- Modify: `src/render/FurnitureCutaway.ts:75-324`
- Modify: `tests/activities.test.ts:970-1005` (update shader-version assertion from "must increment `mat.version`" to "must NOT increment `mat.version`" while swapping onto translucent ghost material)
- Test: `tests/v247AssetsAndPerf.test.ts`

**Interfaces:**
- Consumes: `mergeGeometries` from `three/examples/jsm/utils/BufferGeometryUtils.js`
- Produces:
  - Preserves public `FurnitureCutawayController` API (`isFaded`, `pruneMissing`, `update`) and `FurnitureCutaway_BlueprintOutline` object name.
  - Zero mutations to original opaque materials' `transparent` or `needsUpdate` flags.

- [ ] **Step 1: Write failing tests (including Review Focus #3)**

Append to `tests/v247AssetsAndPerf.test.ts`:
- `merges multi-mesh solid furniture blueprint outlines into 1 LineSegments, performs zero original-material shader recompiles across repeated orbits, preserves multi-material arrays, and disposes ghost/outline resources on pruneMissing`:
  - Builds a solid furniture `Group` (`kitchen_cooker_1`) containing 4 child boxes: 3 with single `MeshStandardMaterial`s and 1 with a 2-element `MeshStandardMaterial[]` array.
  - Records initial `.version` on all 5 original materials.
  - Orbits camera from South → North (40 ticks), North → South (40 ticks), South → North (40 ticks), then `Walls: Up` (40 ticks).
  - Asserts:
    - Every original material's `.version` is **strictly equal** to its initial `.version` and `.transparent === false` throughout!
    - While faded (`isFaded === true`), each mesh's active `.material` is translucent (`transparent === true`, `opacity <= 0.12`) and `FurnitureCutaway_BlueprintOutline` contains **exactly 1 `THREE.LineSegments`** child.
    - When restored solid (`isFaded === false`), every mesh's `.material` is strictly restored (`===`) to its original material (or original `Material[]` array with identical element references!).
    - Calling `pruneMissing(new Set())` disposes the merged outline geometry, outline material, and ghost material (verified via `vi.spyOn(..., 'dispose')`).

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: FAIL (`cookerMat.version` increments and `FurnitureCutaway_BlueprintOutline` holds 4 separate `LineSegments`).

- [ ] **Step 3: Refactor `FurnitureCutaway.ts` & update `tests/activities.test.ts`**

1. In `src/render/FurnitureCutaway.ts`:
   - Track per-mesh `{ mesh, origMaterial: THREE.Material | THREE.Material[], origCastShadow }` and mesh count signature (`meshCount`) so async GLB upgrades rescan cleanly.
   - Give each `TrackedFurnitureEntry` one pre-configured translucent Crystal X-Ray `ghostMat: THREE.MeshStandardMaterial` (`color: 0xcbd5e1, roughness: 0.45, metalness: 0.05, transparent: true, opacity: 0.08, depthWrite: false`) — every entry shares the exact same WebGLProgram defines so Three.js compiles it **once** globally!
   - In `applyFadeToEntry`:
     - When `fade < 0.01`: restore `item.mesh.material = item.origMaterial` and `item.mesh.castShadow = item.origCastShadow`; hide `outlineGroup`. Never touch `origMaterial.transparent` or `origMaterial.needsUpdate`.
     - When `fade >= 0.01`: update `entry.ghostMat.opacity = 0.55 + (targetOpacity - 0.55) * fade`, assign `item.mesh.material = entry.ghostMat` (if `Array.isArray(item.origMaterial)`, still safely swap the mesh to `entry.ghostMat` — single uniform translucent glass look, restored to the exact `origMaterial` array when solid!), and update `castShadow` & `outlineGroup` opacity.
   - In `ensureBlueprintOutline`: collect all qualifying `EdgesGeometry(geo, 32)` segments, transform each into `entry.group` local space (`edgesGeo.applyMatrix4(localMat)`), merge them via `mergeGeometries(edgeGeos, false)` into **1 single `THREE.LineSegments`**, and dispose all intermediate `edgeGeos` immediately!
   - In `pruneMissing`: dispose `entry.ghostMat`, `entry.outlineMat`, and the merged `LineSegments` geometry before deleting the entry from `this.entries`.
2. Update `tests/activities.test.ts:970-1005` so the legacy `FurnitureCutaway` test asserts zero `cookerMat.version` increments and checks `cookerMesh.material` (swapped translucent ghost while faded, restored `=== cookerMat` on `Walls: Up`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts tests/activities.test.ts`
Expected: PASS.

---

### Task 5: WebGL Context Loss & Restoration Recovery (`WebGlContextGuard`)

**Files:**
- Create: `src/app/WebGlContextGuard.ts`
- Modify: `src/main.ts:100-115` and `:1614-1635`
- Test: `tests/v247AssetsAndPerf.test.ts`

**Interfaces:**
- Consumes: `EventTarget` (canvas element)
- Produces:
  - `export interface WebGlContextGuardCallbacks { onLost?: () => void; onRestored?: () => void }`
  - `export interface WebGlContextGuardHandle { isContextLost(): boolean; detach(): void }`
  - `export function attachWebGlContextGuard(canvas: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>, callbacks?: WebGlContextGuardCallbacks): WebGlContextGuardHandle`

- [ ] **Step 1: Write failing tests (including Review Focus #4)**

Append to `tests/v247AssetsAndPerf.test.ts`:
- `handles webglcontextlost with preventDefault(), pauses state, recovers on webglcontextrestored, and detaches cleanly`:
  - Uses a minimal event-target fake canvas, attaches guard, dispatches `webglcontextlost` with `preventDefault = vi.fn()`, asserts `preventDefault` called once, `guard.isContextLost() === true`, `onLost` called once.
  - Dispatches `webglcontextrestored`, asserts `guard.isContextLost() === false`, `onRestored` called once.
  - Calls `guard.detach()`, dispatches `webglcontextlost` again, asserts `onLost` call count stays `1` and `isContextLost()` remains `false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: FAIL (`src/app/WebGlContextGuard.ts` not found).

- [ ] **Step 3: Implement `WebGlContextGuard.ts` and wire into `src/main.ts`**

1. Implement `attachWebGlContextGuard` in `src/app/WebGlContextGuard.ts`.
2. In `src/main.ts`:
   - Right after `host.appendChild(renderer.domElement)`, call `const webglGuard = attachWebGlContextGuard(renderer.domElement, { onLost: () => hud?.showToast('⚠️ Graphics paused (WebGL context lost) — restoring automatically…'), onRestored: () => { renderer.shadowMap.needsUpdate = true; renderer.setSize(host.clientWidth, host.clientHeight); hud?.showToast('✅ 3D graphics restored!'); } })` (using safe late-bound toast wrapper since `hud` initializes below line 108).
   - Inside `animate()` right next to `if (mobileViewport.isPortraitBlocked) return;`, add `if (webglGuard.isContextLost()) return;`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: PASS.

---

### Task 6: Dynamic `import()` Code-Splitting (`AdminModal`, `SimStudio`, `TestHarness`, `ClassicCharacterBuilders`)

**Files:**
- Create: `src/render/classic/classicMaterials.ts`
- Modify: `src/render/classic/ClassicCharacterBuilders.ts:1-65` (re-export `stdMat`, `getSparkleTexture` from `./classicMaterials`)
- Modify: `src/render/CharacterRig.ts:1-40`, `:105-405`, `:515-575`, plus safe guards when `classicVisualMesh === null`
- Create: `tests/setupVitest.ts`
- Modify: `vitest.config.ts` (add `setupFiles: ['./tests/setupVitest.ts']`)
- Modify: `src/ui/AdminModalController.ts:9-16`, `:159-162` (add optional `skipAdminButtonBind?: boolean`)
- Modify: `src/main.ts:1-75`, `:1130-1160`, `:1540-1615` (lazy `import()` for `AdminModalController`, `SimStudioController`, `TestHarnessRunner`)
- Test: `tests/v247AssetsAndPerf.test.ts`

**Interfaces:**
- Consumes: `import('./classic/ClassicCharacterBuilders')`, `import('./ui/AdminModalController')`, `import('./ui/SimStudioController')`, `import('./app/TestHarnessRunner')`
- Produces:
  - `export function registerClassicCharacterBuilder(fn: ClassicCharacterBuilderFn | null): void` from `src/render/CharacterRig.ts`
  - `CharacterRig.prototype.ensureClassicRigLoaded(): Promise<void>`
  - `CharacterRig.prototype.hasClassicRigLoaded: boolean`

- [ ] **Step 1: Write failing tests (including Review Focus #5)**

Append to `tests/v247AssetsAndPerf.test.ts`:
- `supports lazy dynamic ClassicCharacterBuilders loading without crashing pre-load and syncs costume/clip/visibility on Classic toggle`:
  - Calls `registerClassicCharacterBuilder(null)` inside a `try/finally` that restores the sync builder afterwards.
  - Constructs `new CharacterRig('kandy', { deferGlbLoad: true })`.
  - Asserts `rig.hasClassicRigLoaded === false`.
  - Calls `rig.setCostume('thor')`, `rig.setMjolnirMode('raise')`, `rig.syncAndUpdate(0.05, { x: 8, y: 0, z: 4 }, 0, 'walking', 1.2)` — asserts zero throws!
  - Calls `rig.setGlbPilotEnabled(false)` and `await rig.ensureClassicRigLoaded()`.
  - Asserts `rig.hasClassicRigLoaded === true`, `rig.root.getObjectByName('k_torso')` is defined and visible, and Thor costume / `Mjolnir_Handheld` are synced to the active state!

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v247AssetsAndPerf.test.ts`
Expected: FAIL (`registerClassicCharacterBuilder` and `ensureClassicRigLoaded` do not exist yet).

- [ ] **Step 3: Split `classicMaterials.ts` and make `ClassicCharacterBuilders` lazy in `CharacterRig.ts`**

1. Create `src/render/classic/classicMaterials.ts` with `stdMat` and `getSparkleTexture`; re-export both from `src/render/classic/ClassicCharacterBuilders.ts`.
2. In `src/render/CharacterRig.ts`:
   - Import `stdMat`, `getSparkleTexture` from `./classic/classicMaterials` and `import type { BuiltClassicCharacter, ClassicRigRefs } from './classic/ClassicCharacterBuilders'` (type-only — zero runtime bundle inclusion!).
   - Keep module-level `let syncClassicBuilder: ((id: CharacterRigId) => BuiltClassicCharacter) | null = null;` with exported `registerClassicCharacterBuilder(fn)`.
   - In `constructor`: if `syncClassicBuilder` is registered (Vitest runs), mount classic rig synchronously via `mountClassicRig(syncClassicBuilder(characterId))`; otherwise leave `classicVisualMesh = null` and `mixer = null` cleanly (still calling `buildSmokingEffect()` / `buildPetEmotionEffects()`, guarding `kandyRightHand` null until classic rig mounts or GLB takes over).
   - Implement `ensureClassicRigLoaded(): Promise<void>` (deduplicated via `this.classicRigPromise`) using dynamic `import('./classic/ClassicCharacterBuilders')`, mounting `classicVisualMesh`, `mixer`, `actions`, and re-applying current `costume`, `mjolnirMode`, `isSmoking`, `scenePose`, `currentClip`, and `syncGlbPilotVisibility()`.
   - Trigger `void this.ensureClassicRigLoaded()` inside `setGlbPilotEnabled(false)` and in the `.catch(...)` handler of `ensureBaseGlbLoaded()` (so GLB failures automatically fall back to Classic Cast!).
   - Create `tests/setupVitest.ts` calling `registerClassicCharacterBuilder(buildClassicCharacter)` and wire `setupFiles: ['./tests/setupVitest.ts']` in `vitest.config.ts`.

- [ ] **Step 4: Lazily `import()` `AdminModalController`, `SimStudioController`, and `TestHarnessRunner` in `src/main.ts`**

1. In `src/ui/AdminModalController.ts`: add `skipAdminButtonBind?: boolean` to `AdminModalHandlers`, skipping line 160 (`this.adminBtn?.addEventListener(...)`) when `true`.
2. In `src/main.ts`:
   - Replace eager value imports of `AdminModalController`, `SimStudioController`, and `TestHarnessRunner` with `import type` only.
   - Implement `ensureSimStudioLoaded()` (deduplicated promise) dynamically importing `./app/TestHarnessRunner` and `./ui/SimStudioController` on first SIM Studio open.
   - Implement `ensureAdminModalLoaded()` (deduplicated promise) dynamically importing `./ui/AdminModalController` on first `#btn-admin` click or `requestBuildModeToggle()`, binding `#btn-admin` once in `main.ts` (`skipAdminButtonBind: true`) and syncing unlocked badge text safely using lightweight `isAdminSessionUnlocked()` from `./config/adminAuth`.

- [ ] **Step 5: Run tests & production build to verify code-split chunks**

Run:
- `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run`
- `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build`
Expected: All test files PASS, and `vite build` output shows separate lazy chunks for `ClassicCharacterBuilders`, `AdminModalController`, and `SimStudioController`/`TestHarnessRunner` with a measurably smaller `main-*.js` boot chunk.

---

### Task 7: Bump Version to `V2.47`, Update Models README & Run Full Verification Gate

**Files:**
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `public/assets/models/README.md`

**Interfaces:**
- Consumes: all prior tasks
- Produces: `APP_VERSION = 'V2.47'` across all entry points and updated GLB optimization docs.

- [ ] **Step 1: Update version labels & `public/assets/models/README.md`**

Update `V2.46` → `V2.47` (`2.46.0` → `2.47.0` in `package.json`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, and update `public/assets/models/README.md` with the V2.47 Meshopt + decimation inventory and `npm run optimize:glbs` workflow.

- [ ] **Step 2: Run full static, test, and build verification**

Run (fresh, sequential):
1. `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit` — Expected: exit `0`.
2. `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run` — Expected: exit `0`, 21/21 test files pass.
3. `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build` — Expected: exit `0`, record exact `main-*.js` size & lazy chunk sizes.

- [ ] **Step 3: Fresh Pro Superpowers Code Review + Live Browser Visual QA**

1. Dispatch a fresh `research` subagent (`Model: "pro"`) to perform a whole-change Superpowers code review against Track 2 spec and Review Focus #1–5; fix any Critical/Important findings via TDD and re-verify.
2. Run live browser visual QA on `http://127.0.0.1:5200/` (Desktop `1280×720` + Phone Landscape `844×390` + Tablet Landscape `1024×768`) verifying:
   - `V2.47` badge and zero console/page errors.
   - All 5 Meshopt-compressed 3D GLB characters + Rani's simplified Tiara + simplified Mjölnir render crisply with working skeletal animations.
   - Orbiting around the house smoothly triggers Crystal X-Ray furniture cutaway with crisp single-outline wireframes.
   - Clicking `✨ 3D Cast` lazily loads Classic Cast cleanly and switches back to 3D GLB Cast cleanly.
   - Clicking `🔐 Admin` lazily opens the Admin modal with zero double-bind or errors.
   - Verify all browser claims against `BROWSER_HOST_FACTS` and inspect the host-verified screenshot.
