# V2.64 (M6) Design Spec: Bedroom 2 Spare Room Furnishings & Full Chained Gym Routine

**Status**: Approved Master Roadmap Milestone 6 (`V2.64`)
**Date**: 2026-12-17
**Builds On**: `V2.61` (`CharacterOutfitSystem` + `'gym_shorts'` kit + Bedroom 1 Washing Basket) and `V2.63` (`BathroomHygieneModule.triggerShowerRoutine({ actor, postGym: true })`).

---

## 1. Goals & User Requirements
1. Furnish **Bedroom 2 (Spare Room)** (`floor: 1`, `x: 10..16`, `z: 6..13`) with three crisp, stylized, zero-PointLight Build-Mode-compatible furnishings without blocking doorways or existing navigation invariants (`isOpenIdleTile(1, 13, 9)`):
   - **Small Single Bed (`small_single_bed`)**: `2 × 4` tiles (`1.0m × 2.0m`) at `(10, 6, rot: 0)` flush against North & West solid walls cleanly north of the West window (`z = 11..13`).
   - **Pilates Exercise Mat (`pilates_mat`)**: `2 × 4` tiles (`1.0m × 2.0m`), `nonBlockingFloorProp: true`, at `(13, 9, rot: 0)` centered cleanly in Bedroom 2 with full `0.5m` aisles on both sides.
   - **Dumbbells & Kettlebell Rack (`gym_weights_rack`)**: `2 × 1` tiles (rotated `1 × 2` at `(16, 10, rot: 90)`) flush against East divider wall `x = 17` facing West into Bedroom 2, holding toggleable twin hex dumbbells and a matte-black cast-iron kettlebell.
2. Add **Held Gym Props & Dual-Rig Poses** (3D GLB + Classic parity, whitelisted in `CharacterRig.setCarriedItem()`):
   - Props: `'dumbbells'` (twin Left + Right hand hex dumbbells) and `'kettlebell'` (cast-iron kettlebell gripped cleanly at centerline).
   - Poses (`src/render/poses/humanGymPoses.ts` + Classic mirror + `HUMAN_PRECISION_ACTIONS` + `RigInspector`): `'pilates_exercise'` (supine Pilates Hundred / Alternating Single-Leg Extensions + Glute Bridge), `'dumbbell_curls'` (alternating bicep curls + twin overhead shoulder presses), and `'kettlebell_swings'` (athletic Russian hip-hinge kettlebell swings).
3. Implement **Full Chained Gym Routine (`src/sim/activities/GymRoutineModule.ts`)** generalized for any `species === 'human'`:
   - Wardrobe spin-change into `'gym_shorts'` (shorts only, barefoot) -> Bedroom 2 Pilates mat flow (`pilates_exercise`) with **Fun Cast Cameo** (nearby free Milo or Raja trots onto the mat edge to "help"!) -> `gym_weights_rack` Dumbbell Curls (`dumbbell_curls`) -> Kettlebell Swings (`kettlebell_swings`) -> non-punitive sweaty finish remark -> **automatic chain into M5 Over-Bath Hot Shower (`postGym: true`)** -> fresh normal clothes + sweaty `'gym_shorts'` dropped into Bedroom 1 Washing Basket!
4. Maintain strict invariants: **4 `THREE.PointLight` GPU budget (`0` added)**, `100%` backward-compatible one-time additive `LayoutStorage` migrations, full 60s DVR Replay capture of rack prop visibility, `0` console/page errors, and full Superpowers verification (TDD + Pro Review + Live Browser Visual QA).

---

## 2. Geometry & NavGrid Safety Verification
- **Bedroom 2 bounds**: `floor: 1`, `x: 10..16`, `z: 6..13`. Doorway reserved tiles: `(15, 5), (16, 5), (15, 6), (16, 6)`.
- `small_single_bed_1` (`2 × 4` at `10, 6`, `rot: 0`): occupies `x: 10..11, z: 6..9`. Clear of doorway, clear of West window (`z: 11..13`), leaves `x = 12` open aisle; distance to `(13, 9)` center is `0.75m >= 0.42m`.
- `pilates_mat_1` (`2 × 4` at `13, 9`, `rot: 0`, `nonBlockingFloorProp: true`): covers `x: 13..14, z: 9..12` without stamping NavGrid occupancy, so `isWalkable(1, 13, 9)` and `isOpenIdleTile(1, 13, 9)` stay `true`!
- `gym_weights_rack_1` (`2 × 1` at `16, 10`, `rot: 90` -> `1 × 2`): occupies `(16, 10..11)` flush against East wall `x = 17`, approach tile `(15, 11)`, facing `+X` (`Math.PI / 2`), distance to `(13, 9)` center is `1.25m >= 0.42m`.
- Default counts: Floor 1 furnishings `11 -> 14`, total default furnishings `46 -> 49`.

---

## 3. State Machine & Contention Safety (`GymRoutineModule`)
- Lease: `spare_room_gym_routine` (`LOCK_PRIORITY.CASUAL_ROUTINE`), yielding cleanly to Tier 1/2/3 locks (Build Mode, Set Scenes, Ginger Intruder, Rani Door Service, Manual Queue).
- Arrival guards: every walking leg (`to_wardrobe`, `to_pilates_mat`, `to_weights_rack`) verifies floor and world distance on arrival with up to 2 walk retries (never cross-floor teleports!).
- Rack visual sync: `onGymRackStateChange(dumbbellsOnRack, kettlebellOnRack)` updates `SpareRoom_GymWeightsRack` via `root.getObjectByName(...)` (wrapper-safe!).
- Preemption / fallback safety: `teardownGymRoutine()` always restores rack dumbbells/kettlebell visibility, clears held props and `kandyAction`, releases any Pilates pet cameo cleanly via `releaseScriptSafely`, and resets phase to `'idle'`. If `bathtub` is absent when handing off to post-gym shower, actor cleanly walks to wardrobe and spin-changes back into fresh normal clothes.
