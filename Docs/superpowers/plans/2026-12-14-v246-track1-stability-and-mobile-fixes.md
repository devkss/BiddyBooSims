# Track 1 (V2.46) — Stability & Mobile Quick-Wins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate the highest-impact live stability, touch/iOS/PWA, raycast occlusion, and GPU-disposal bugs identified in the V2.45 Superpowers review without altering Desktop layout or core gameplay mechanics.

**Architecture:** Seven independent, TDD-verified vertical fixes across `ManualActionQueue` + `WorldInteractionController` + `PetBehaviorDirector`, `SoundEngine` + `main.ts`, PWA raster icons + `manifest.json`/`index.html`, `MobileViewportController` + `HudController` + `main.css`, and `resourceManager` / `HumanoidGlbAdapter` / `GardenEnvironment` / `FurnitureMesh`, followed by fixing the vacuous `'kandy_torso'` test and bumping to `V2.46`.

**Tech Stack:** TypeScript 5.7, Three.js 0.174, Vite 6.2, Vitest 3.2 (Node headless), Python/Pillow (or PNG encoder) for static raster PWA icons.

**Spec:** [v245_superpowers_full_review.md](file:///C:/Users/karnj/.gemini/antigravity/brain/622792ef-d901-4edf-87f5-4a3f971d7c4b/v245_superpowers_full_review.md) — Track 1 (`V2.46`).

## Global Constraints

- **Desktop 100% unchanged:** Zero visual or behavioral regressions on desktop mouse viewports (`classifyViewportLayout` always returns `'desktop'` when `!isCoarseTouchPrimary`).
- **No Git write commands (`AGENTS.md`):** Never run `git commit`, `git tag`, or `git push`; version bump updates `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, and `guide.html`.
- **Literal Node commands (`AGENTS.md`):** Always run `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run`, `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`, and `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build`.
- **Strict TDD (`test-driven-development`):** Write the failing test first, verify it fails for the expected reason, write minimal code to pass, then verify the full suite passes.

## Review Focus

1. **Napping pet manual command deadlock:** Clicking Belly Roll, Tug-of-War, or Mr. Teddy on a napping pet must wake the pet cleanly and start the routine (never freezing `activityTimer` for 120s at 60Hz) — pinned in Task 1.
2. **Off-canvas pointer release lockout:** Starting a pointer/touch drag on the 3D canvas and releasing outside the canvas/window must clear `activePointers` so subsequent taps still work — pinned in Task 2.
3. **3D raycast occlusion (BMW / doors behind interior):** Looking East from the West garden through the Living Room and clicking a pet or sofa with the BMW E93 directly behind it must select the closer interior pet/furniture, never the farther BMW — pinned in Task 2.
4. **iOS Safari `'interrupted'` audio state:** Transitioning `AudioContext.state` from `'running'` to `'interrupted'` (simulating iOS app switch / phone call) must still call `resume()` on next `unlock()` / `play()` — pinned in Task 3.
5. **iPad soft keyboard layout stability:** Shrinking `visualViewport.height` to `380px` on a `1024×768` touch iPad must remain `'tablet-landscape'` instead of morphing into `'phone-landscape'` — pinned in Task 5.

---

### Task 1: Tri-State `ManualActionQueue`, Napping-Pet Wake-on-Click & Autonomy-OFF Zoomies Teardown

**Files:**
- Modify: `src/app/ManualActionQueue.ts:1-160`
- Modify: `src/sim/activities/BellyAndTugModule.ts:152-200, 562-590`
- Modify: `src/sim/activities/PetPranksAndMirrorModule.ts:80-115`
- Modify: `src/sim/HouseholdActivityDirector.ts:755-842`
- Modify: `src/app/WorldInteractionController.ts:222-265, 630-905, 1150-1245`
- Modify: `src/main.ts:930-938`
- Test: `tests/v246StabilityAndMobile.test.ts` (create)

**Interfaces:**
- Produces:
  - `export type ManualActionReadiness = 'ready' | 'wait' | 'drop';` in `src/app/ManualActionQueue.ts`
  - `QueuedManualAction.evaluate?: () => ManualActionReadiness` (optional alongside backwards-compatible `canRunNow?: () => boolean`) and `onDropped?: () => void`
  - `SubmitManualActionResult['status']`: `'executed' | 'queued' | 'duplicate' | 'dropped'`
  - `triggerPetBellyRoll(..., allowNapping?: boolean)`, `triggerMiloTugRope(..., options?: MiloTugOptions)` with `MiloTugOptions.allowNapping?: boolean`, `triggerMiloTeddyRoutine(..., allowNapping?: boolean)`

- [ ] **Step 1: Write failing tests in `tests/v246StabilityAndMobile.test.ts`**

Create `tests/v246StabilityAndMobile.test.ts` covering:
1. `ManualActionQueue` drops immediately (returns `'dropped'` / evicts from queue) when `evaluate()` returns `'drop'`, and drops after 1 failed `execute()` when `evaluate()` returned `'ready'` — never leaving a poisoned item retrying at 60Hz.
2. Calling `triggerPetBellyRoll('milo', ..., undefined, true)`, `triggerMiloTugRope(..., { allowNapping: true })`, and `triggerMiloTeddyRoutine(..., true)` while Milo is `state === 'napping'` wakes Milo cleanly (`vacateActiveSlot` + starts routine, returning `true`).
3. Calling `petDirector.cancelPlayChase(raja, milo)` when Autonomy is toggled OFF mid-Play-Chase immediately clears `isPlayChaseActive`, `raja.inScriptOverride`, `milo.inScriptOverride`, and restores `speedMultiplier === 1.0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: FAIL (tri-state `'dropped'` not supported; napping triggers return `false`).

- [ ] **Step 3: Implement tri-state `ManualActionQueue`, `allowNapping` manual triggers, & Autonomy-OFF zoomies teardown**

1. In `src/app/ManualActionQueue.ts`:
   - Add `ManualActionReadiness = 'ready' | 'wait' | 'drop'`, optional `evaluate?: () => ManualActionReadiness`, optional `onDropped?: () => void`, and `'dropped'` to `SubmitManualActionResult['status']`.
   - Helper `resolveReadiness(action)` returns `action.evaluate ? action.evaluate() : action.canRunNow?.() ? 'ready' : 'wait'`.
   - In `submit()`: if `!hasConflictAhead`, evaluate readiness — on `'drop'`, invoke `action.onDropped?.()` and return `{ status: 'dropped', channelPending: 0 }`; on `'ready'`, run `action.execute()` — if `true` return `'executed'`, if `false` invoke `action.onDropped?.()` and return `'dropped'` (never poison the queue!).
   - In `update(dt)`: for the unblocked head of each channel, evaluate readiness — on `'drop'`, splice & call `onDropped?.()`; on `'ready'`, splice immediately and call `execute()` (if `true`, mark channel/agents blocked and call `onStarted?.(true)`; if `false`, call `onDropped?.()` without re-queuing).
2. In `src/sim/activities/types.ts`, `BellyAndTugModule.ts`, `PetPranksAndMirrorModule.ts`, and `HouseholdActivityDirector.ts`:
   - Add optional `allowNapping = false` to `triggerPetBellyRoll`, `MiloTugOptions` (`triggerMiloTugRope`), and `triggerMiloTeddyRoutine` (vacating active slot before starting when waking from nap). Autonomous triggers keep `allowNapping = false`.
3. In `src/app/WorldInteractionController.ts`:
   - Pass `allowNapping: true` for manual Belly Roll, Tug-of-War, and Mr. Teddy actions.
   - Add `evaluate()` returning `'drop'` for stale `"Let Queen Rani in"` (`!activityDirector.isRaniWaitingOutside`), missing `milo_tug_rope` / `milo_teddy`, and unreachable floor tiles (`!navGrid.isWalkable(tile.floor, tile.x, tile.z)`), showing a clean toast on `onDropped`.
4. In `src/main.ts` (`onToggleAutonomy`): when `!autonomyEnabled`, call `petDirector.cancelPlayChase(rajaAgent, miloAgent)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: PASS.

---

### Task 2: Window Pointer-Release Cleanup & Depth-Sorted 3D Raycasting

**Files:**
- Modify: `src/app/WorldInteractionController.ts:155-215, 510-770, 850-905`
- Test: `tests/v246StabilityAndMobile.test.ts`

**Interfaces:**
- Produces:
  - `export interface RankedRaycastHit<T> { kind: 'rani_outside' | 'bmw' | 'door' | 'pet' | 'furniture'; distance: number; payload: T; }`
  - `export function pickNearestRaycastHit(candidates: ReadonlyArray<RankedRaycastHit<unknown>>): RankedRaycastHit<unknown> | null`
  - `export class PointerGestureTracker` (pure helper tracking `activePointers`, `hadMultiTouch`, `downPointerId`, `downPointerType`, `downX`, `downY`, `onPointerDown`, `onPointerUp`, `onPointerCancel`, `resetAll` — tested directly and used by `WorldInteractionController`).

- [ ] **Step 1: Write failing tests in `tests/v246StabilityAndMobile.test.ts`**

Add tests asserting:
1. `pickNearestRaycastHit` selects closer `'pet'` (distance `8.2`) or `'furniture'` (distance `9.1`) over farther `'bmw'` (distance `16.4`) or `'door'` (distance `11.5`), and still selects `'bmw'` when BMW is the closest/only hit.
2. `PointerGestureTracker` resets cleanly when `pointerup` / `pointercancel` arrives via window or `resetAll()` (window blur), so a prior off-canvas release never poisons future single-finger taps (`tap` succeeds with `<= 14px` slop on touch and `<= 6px` on mouse, while genuine 2-finger pinch suppresses tap).

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: FAIL (`pickNearestRaycastHit` / `PointerGestureTracker` not exported).

- [ ] **Step 3: Implement `PointerGestureTracker`, `window` pointer cleanup, and depth-sorted raycasting in `WorldInteractionController.ts`**

1. Export `PointerGestureTracker` and `pickNearestRaycastHit` from `src/app/WorldInteractionController.ts`.
2. In `bindEvents()`: attach `pointerup` and `pointercancel` cleanup on `window` (invoking tap logic only when `e.target === renderer.domElement`), and call `this.gestureTracker.resetAll()` on `window` `blur`.
3. Update `raycastClickedRani`, `raycastBmwConvertible`, `raycastExteriorDoor`, `raycastClickedPet`, and `raycastFurnitureHit` to return hit `distance` alongside their payload.
4. In `handlePointerUp()` (Live Mode): gather all non-null candidate hits (`rani_outside`, `bmw`, `door`, `pet`, `furniture`), call `pickNearestRaycastHit(candidates)`, and dispatch strictly to the closest hit (falling through to `raycastFloor()` only if no 3D interactive target was hit).

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: PASS.

---

### Task 3: iOS Safari `'interrupted'` AudioContext Recovery

**Files:**
- Modify: `src/audio/SoundEngine.ts:104-114, 178-195, 283-355`
- Modify: `src/main.ts:333-348`
- Test: `tests/v246StabilityAndMobile.test.ts`

**Interfaces:**
- Produces: `SoundEngine.unlock()` and `SoundEngine.play()` resume any `ctx.state !== 'running' && ctx.state !== 'closed'` (covering both `'suspended'` and Apple's `'interrupted'`).

- [ ] **Step 1: Write failing test in `tests/v246StabilityAndMobile.test.ts`**

Stub a mock `AudioContext` whose `state` starts `'running'`, flips to `'interrupted'`, and resolves `resume()` back to `'running'`. Assert:
- `engine.isUnlocked` is `false` while `state === 'interrupted'`.
- Calling `engine.unlock()` invokes `ctx.resume()` and restores `isUnlocked === true`.
- Calling `engine.play('meow_rani')` while `state === 'interrupted'` invokes `ctx.resume()` without scheduling oscillators onto the interrupted context.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: FAIL (`resume()` not called when `ctx.state === 'interrupted'`).

- [ ] **Step 3: Implement `'interrupted'` recovery in `SoundEngine.ts` and persistent re-unlock in `main.ts`**

1. In `src/audio/SoundEngine.ts`:
   - In `unlock()`, `play()`, and `startPoliceSirenAudio()`, replace `ctx.state === 'suspended'` with `ctx.state !== 'running' && ctx.state !== 'closed'`.
2. In `src/main.ts`:
   - Keep lightweight passive `pointerdown`, `touchend`, `keydown`, and `document` `visibilitychange` listeners that early-return `if (soundEngine.isUnlocked) return;` and call `soundEngine.unlock()` whenever the context becomes `'suspended'` or `'interrupted'` (zero cost while running, automatic recovery after iOS app switching / phone calls!).

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: PASS.

---

### Task 4: Raster PNG PWA & iOS Home Screen Icons + Viewport Accessibility

**Files:**
- Create: `public/icon-180.png`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`
- Modify: `public/manifest.json:1-20`
- Modify: `index.html:4-18`
- Test: `tests/v246StabilityAndMobile.test.ts`

**Interfaces:**
- Produces: Valid PNG icons matching BiddyBooSims dark-slate/gold dollhouse icon (`180×180` for iOS `apple-touch-icon`, `192×192` & `512×512` `purpose: "any"`, and `512×512` full-bleed safe-zone `purpose: "maskable"` for Android adaptive masks).

- [ ] **Step 1: Write failing test in `tests/v246StabilityAndMobile.test.ts`**

Assert:
- `public/manifest.json` includes PNG icon entries for `192x192` (`purpose: "any"`), `512x512` (`purpose: "any"`), and `512x512` (`purpose: "maskable"`), and never combines `"any maskable"` on the same entry.
- `index.html` points `apple-touch-icon` to `./icon-180.png` (not `.svg`) and does NOT contain `user-scalable=no` or `maximum-scale=1.0` while keeping `viewport-fit=cover`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: FAIL (`manifest.json` lacks PNG entries; `index.html` points `apple-touch-icon` to `icon.svg` and has `user-scalable=no`).

- [ ] **Step 3: Generate crisp raster PNG icons and update `manifest.json` & `index.html`**

1. Run a one-off Python script (stored in scratch dir, never left in workspace) using Pillow (`PIL.Image`, `PIL.ImageDraw`) to draw the BiddyBooSims dollhouse badge at `1024×1024` supersampled and Lanczos-downsample to `public/icon-180.png`, `public/icon-192.png`, `public/icon-512.png`, plus a full-bleed centered-80%-safe-zone `public/icon-maskable-512.png`.
2. Update `public/manifest.json` with the 3 PNG entries + SVG fallback (`purpose: "any"`).
3. Update `index.html`:
   - `content="width=device-width, initial-scale=1.0, viewport-fit=cover"`
   - `<link rel="apple-touch-icon" sizes="180x180" href="./icon-180.png" />`

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: PASS.

---

### Task 5: iPad Keyboard Layout Stability, Dynamic Notched-iPhone Menu Clamping & Touch Ergonomics

**Files:**
- Modify: `src/ui/MobileViewportController.ts:9-60, 265-295`
- Modify: `src/ui/HudController.ts:415-445`
- Modify: `src/styles/main.css` (touch `.replay-slider`, 16px touch inputs, mobile modal height guard)
- Test: `tests/v246StabilityAndMobile.test.ts`

**Interfaces:**
- Produces:
  - `ViewportDetectionInput.screenShortSide?: number` in `src/ui/MobileViewportController.ts` — when provided on landscape touch devices, Phone vs. Tablet classification uses `Math.max(height, screenShortSide)` so transient soft-keyboard height drops on tablets do NOT flip `'tablet-landscape'` to `'phone-landscape'`.
  - `export function computeSafeMenuPads(...)` in `src/ui/MobileViewportController.ts` computing dynamic `padLeft`/`padRight`/`padTop`/`padBottom` from measured rail & replay-bar bounding rects.

- [ ] **Step 1: Write failing tests in `tests/v246StabilityAndMobile.test.ts`**

Assert:
1. `classifyViewportLayout({ width: 1024, height: 380, screenShortSide: 768, isCoarseTouchPrimary: true })` returns `'tablet-landscape'` (not `'phone-landscape'`), while an actual phone (`width: 844, height: 390, screenShortSide: 390, isCoarseTouchPrimary: true`) returns `'phone-landscape'`.
2. `computeSafeMenuPads` with a notched-iPhone left rail ending at `x=96`, right rail starting at `x=748`, top bar bottom `y=40`, and open replay bar top `y=346` on an `844×390` viewport returns `padLeft >= 102`, `padRight >= 102`, `padTop >= 46`, `padBottom >= 50`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: FAIL (`screenShortSide` ignored; `computeSafeMenuPads` not exported).

- [ ] **Step 3: Implement iPad keyboard protection, dynamic menu pads & touch CSS ergonomics**

1. In `src/ui/MobileViewportController.ts`:
   - Add `screenShortSide?: number` to `ViewportDetectionInput`; in `classifyViewportLayout`, compute `const effectiveShortSide = input.screenShortSide && input.screenShortSide > 0 ? Math.max(h, Math.min(input.screenShortSide, w)) : h;` and use `effectiveShortSide <= 540` for `'phone-landscape'` vs `'tablet-landscape'`.
   - In `refreshLayout`, pass `screenShortSide: Math.min(window.innerWidth, window.innerHeight)` when no keyboard is shrinking visualViewport (or `Math.min(window.screen.width, window.screen.height)` scaled sensibly via `Math.min(window.innerWidth, window.innerHeight)` vs `visualViewport.height` — specifically `window.innerHeight` on iOS/iPadOS stays at full `768px` while `visualViewport.height` shrinks to `380px`!).
   - Export `computeSafeMenuPads(...)` and use it in `HudController.positionObjectMenu()` measuring `.cast-dock`, `#mobile-right-rail`, `.hud-top`, and visible `#replay-bar`.
2. In `src/styles/main.css`:
   - Add `touch-action: none` and `::-moz-range-thumb` on `.replay-slider`, and enlarge `.replay-slider` thumb (`20×20px`) on `html.mobile-touch`.
   - Set `font-size: 16px` on `.admin-pass-input`, `.catalog-search`, `.studio-search` under `html.mobile-touch` (prevents iOS Safari auto-zoom on focus).
   - Add compact `max-height: calc(100dvh - 20px); overflow-y: auto` safety on `.admin-lock-card`, `.sim-studio-drawer`, and `.catalog-drawer` under `html.mobile-phone-landscape`.

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: PASS.

---

### Task 6: GPU Disposal & Rendering Quick-Fixes (`resourceManager`, `HumanoidGlbAdapter`, `GardenEnvironment`, `FurnitureMesh`)

**Files:**
- Modify: `src/render/resourceManager.ts:107-206`
- Modify: `src/render/HumanoidGlbAdapter.ts:647-655`
- Modify: `src/render/GardenEnvironment.ts:1380-1406`
- Modify: `src/render/FurnitureMesh.ts:1-20, 595-631`
- Test: `tests/v246StabilityAndMobile.test.ts`

**Interfaces:**
- Produces:
  - `disposeObject3D` cleanly disposes `THREE.Sprite` (`SpriteMaterial` + `.map`), calls `node.dispose()` on `THREE.InstancedMesh`, and disposes/marks all extended PBR texture slots (`envMap`, `lightMap`, `displacementMap`, `clearcoatMap`, `clearcoatRoughnessMap`, `clearcoatNormalMap`, `sheenColorMap`, `sheenRoughnessMap`, `specularMap`, `transmissionMap`, `thicknessMap`).
  - `GardenEnvironment.setEnvironment` properly sets `mat.needsUpdate = true` when toggling `transparent` on winter branch snow and restores `opacity = 1.0`, `transparent = false` when entering snowy non-winter seasons.

- [ ] **Step 1: Write failing tests in `tests/v246StabilityAndMobile.test.ts`**

Add tests asserting:
1. `disposeObject3D` disposes a `THREE.Sprite`'s `SpriteMaterial` and unshared `CanvasTexture`/`Texture`, calls `dispose()` on a `THREE.InstancedMesh` (spied via `vi.spyOn(instanced, 'dispose')`), and disposes a `MeshPhysicalMaterial`'s unshared `clearcoatMap` & `envMap`.
2. `GardenEnvironment.setEnvironment('winter', 'clear')` -> `setEnvironment('spring', 'snow')` properly resets branch snow material `transparent === false` and `opacity === 1.0` (instead of staying stuck translucent `0.45` from dry winter!).

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: FAIL (`Sprite` / `InstancedMesh.dispose()` / `clearcoatMap` not disposed; `GardenEnvironment` branch snow stays stuck at `opacity: 0.45, transparent: true`).

- [ ] **Step 3: Implement the 4 rendering/disposal fixes**

1. `src/render/resourceManager.ts`:
   - Expand `MATERIAL_TEXTURE_SLOTS` with `envMap`, `lightMap`, `displacementMap`, `clearcoatMap`, `clearcoatRoughnessMap`, `clearcoatNormalMap`, `sheenColorMap`, `sheenRoughnessMap`, `specularMap`, `transmissionMap`, `thicknessMap`.
   - Include `node instanceof THREE.Sprite` in both `markSharedObject3D` and `disposeObject3D`.
   - Inside `disposeObject3D`, when `node instanceof THREE.InstancedMesh`, call `node.dispose()`.
2. `src/render/HumanoidGlbAdapter.ts:650-652`:
   - Copy `const sourceBones = [...sourceHelper.bones];` and call `sourceHelper.dispose();` immediately before continuing.
3. `src/render/GardenEnvironment.ts:1389-1402`:
   - Replace `snowing || true` with `true` (explicit winter frost comment), check `const prevTransparent = mat.transparent;`, set `transparent` & `opacity`, and set `if (mat.transparent !== prevTransparent) mat.needsUpdate = true;`.
   - In the non-winter branch when `snowing === true`, restore `mat.opacity = 1.0`, `mat.transparent = false`, and `mat.needsUpdate = true` if changed.
4. `src/render/FurnitureMesh.ts:599-628`:
   - Guard `if (root.userData.disposed) return;` inside the async load callback, clone via `loadGltfShared` (so cached scenes aren't reparented), run `disableMicroPropShadows(model)`, and tag `obj.userData.objectId = placed.instanceId` on the loaded model!

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v246StabilityAndMobile.test.ts`
Expected: PASS.

---

### Task 7: Fix Vacuous `'kandy_torso'` Test, Bump Version to `V2.46`, Full Suite & Live 3D/Mobile QA

**Files:**
- Modify: `tests/v233Amendments.test.ts:189-192`
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`

- [ ] **Step 1: Fix vacuous `'kandy_torso'` test**

In `tests/v233Amendments.test.ts:189-192`: change `'kandy_torso'` to `'k_torso'`, add `expect(torso).toBeDefined();`, and assert `expect(torso!.rotation.x).toBeLessThanOrEqual(0.24);` unconditionally. Run `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v233Amendments.test.ts` to verify `'k_torso'` exists and passes!

- [ ] **Step 2: Bump app version to `V2.46`**

Update `V2.45` → `V2.46` (`2.45.0` → `2.46.0`) in `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, and `guide.html`.

- [ ] **Step 3: Run full verification suite**

1. `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit` — expect exit 0.
2. `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run` — expect 20/20 test files, 100% pass.
3. `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build` — expect clean production bundle.

- [ ] **Step 4: Live Visual QA in Browser**

Start local preview server (`C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5200`, `BypassSandbox: true`, `IsDaemon: true`) and run a `browser` subagent (`Model: "flash"`) checking:
- `http://127.0.0.1:5200/` (`1280×720` Desktop): `V2.46`, zero console errors, Desktop 100% untouched, `manifest.json` + `icon-180.png`/`icon-192.png`/`icon-512.png`/`icon-maskable-512.png` all return HTTP 200.
- `http://127.0.0.1:5200/?mobile=1` (`844×390` Phone Landscape & `1024×768` Tablet Landscape): crisp side-rails, menu clamping, replay slider touch style, zero console errors.
