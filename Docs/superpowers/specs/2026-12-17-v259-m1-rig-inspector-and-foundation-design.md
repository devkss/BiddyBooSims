# BiddyBooSims V2.59 (Milestone 1) — Admin Rig & Action Inspector + Animation & Architecture Foundation

## 1. Intent & Goals
Establish the inspection tooling, animation smoothness, micro-idle life, and clean modular seams that every upcoming pre-Visitors milestone (`V2.60`–`V2.65`) and **Phase 3 (Human Visitors)** will build on:
1. **In-Admin `🎬 Rig & Action Inspector`** (Admin Menu Card #6): Lets the user inspect ANY individual character (all 5 residents, Ginger, and all 6 Phase 3 visitors), test ANY locomotion state, routine action, scene pose, costume, carried prop, or look-at angle, toggle **3D GLB vs Classic**, toggle a live **Skeleton Bone Helper**, step single frames (`+16ms`), adjust playback speed (`0.1×`–`2×`), scrub timelines, and view live telemetry (active clip, elapsed, `actionBlend`, bounds, tris) — while cleanly pausing the main dollhouse loop and disposing its WebGL context on close.
2. **Modular Human Pose Library + Smooth `actionBlend`** (`src/render/poses/`): Extract the ~886-line `kandyAction` `if/else` chain out of `HumanoidGlbAdapter.ts` into clean domain pose evaluators (`humanBathroomPoses.ts`, `humanKitchenPoses.ts`, `humanLeisurePoses.ts`) wrapped with a smooth `actionBlend` (`0..1`, `~10/s` exponential damp, instant `1.0` on DVR Replay `instantSnap`) so all current and future actions blend cleanly without bone snapping.
3. **Layered Micro-Idle & Room Look-At System (`src/render/poses/layeredIdle.ts`)**: Subtle post-pose breathing, natural idle weight shifts, gentle room-aware head look-at toward nearby speaking/moving peers (humans & quadrupeds), and subtle pet idle ear/tail micro-life — automatically gating down to `0` during precision poses, naps, or Set Scene stunts. Also smooths Classic Kandy's head-return damping in `CharacterRig.ts`.
4. **Quick Win — Live PC Monitor, Seated PC Typing & Per-Object Menu Registry**:
   - Wire `pc_pedestal_desk_1`'s existing `DeskMonitorScreenHandle.update(dt)` live in `main.ts` (`6 Hz` throttled, `0` extra PointLights), switching cleanly between `'code_scroll'` (human using PC), `'pong_live'` (cat watching monitor), and `'screensaver'` (idle).
   - Add `pc_typing` action pose (both 3D GLB and Classic) when a human sits in `sihoo_office_chair_1` facing `pc_pedestal_desk_1`.
   - Introduce `src/app/menus/ObjectMenuRegistry.ts` so `WorldInteractionController` dispatches custom per-object world menus cleanly and exposes `pc_pedestal_desk` actions (Work/Code at PC + switch monitor screen mode).
5. **Vite Bundle Split (`vite.config.ts`)**: Add clean `manualChunks` (`vfx`, `audio`, `dialogue-data`, `sim-directors`) to reduce the `main` chunk well below Vite's `500 KB` warning without changing runtime behavior.

## 2. Constraints & Invariants
- **Zero existing furniture moved** (`45` default furnishings unchanged).
- **Strict 4-PointLight GPU budget** (0 new PointLights anywhere).
- **Dual-Rig Parity**: `pc_typing`, `LayeredIdleSystem`, and `RigInspectorController` work cleanly on both 3D GLB and Classic procedural rigs.
- **Zero WebGL context leaks**: `RigInspectorController` lazily initializes only when opened from Admin, pauses the live Dollhouse loop while open, and disposes its `THREE.WebGLRenderer`, geometries, materials, and controls completely on close.
- **DVR Replay Determinism**: `instantSnap` bypasses `actionBlend` damping so paused DVR scrubs jump straight to exact pose weights.

## 3. Verification Plan
- `tsc --noEmit` (0 errors)
- Full Vitest suite (`37` suites, including new `tests/v259RigInspectorAndFoundation.test.ts`)
- `vite build` (clean build, verifying reduced `main` chunk size)
- Fresh Pro whole-change reviewer (`Model: "pro"`) with all findings resolved
- Live browser QA (`Model: "flash"`) verifying Admin Menu Card #6 (`🎬 Rig & Action Inspector`), individual character + action/prop/Classic/GLB/skeleton switching, clean close/resume, live PC monitor animation, and `guide.html` (`V2.59`), with `0` console/page errors.
