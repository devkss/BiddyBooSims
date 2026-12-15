# Milestone 3 (`V2.52`) — Kandy's 50/50 Cereal & Cooked Breakfast, Resumable Interruptions & Kitchen Sink Wash-Up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (user-selected Native inline execution) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a reusable, resumable **Meal & Kitchen Engine** powering Kandy's **50/50 Cereal or Cooked Breakfast** (autonomous 8:00 AM–11:00 AM UK time or on-demand anytime via Kandy's right-click pill menu / 3D kitchen clicks), clean **pause-and-resume** prop parking on Queen Rani Door Service & Ginger Intruder raids (nearest counter or Coffee Table), and a persistent **Kitchen Sink Dirty-Dish Stack** that Kandy automatically washes up and puts back into cupboards on his next Kitchen visit.

**Architecture:**
- Create procedural 3D kitchen prop & dish meshes in `src/render/models/breakfastAndSinkProps.ts` (`0` `PointLight`s): UK blue-cap milk jug, cereal box, cereal bowl + spoon, egg carton + sausage pack, matte-black frying pan (empty & sizzling sausages+eggs), breakfast plate + knife & fork, clean dish, and soapy sink suds bubbles.
- Create `src/sim/activities/MealAndKitchenModule.ts` inside `src/sim/activities/` orchestrated by `HouseholdActivityDirector` under `AgentLeaseManager`:
  - Declarative step runner & `PausedMealState` checkpoint architecture (reusable for future **Lunch** sandwich+coffee and **Dinner** chicken+veg oven milestones!).
  - **Cereal Breakfast** (`50%`): Fridge (`milk_jug`) → Kitchen Counter (place milk) → Head-height Cupboard (`cereal_box` + bowl) → Pour cereal into bowl → Return `cereal_box` to same cupboard → Pour milk & add spoon → Carry **both** milk & bowl+spoon (`milk_and_bowl`) to Fridge (put milk back) → Sit on Navy Sofa eating cereal → Put dirty bowl+spoon into Kitchen Sink.
  - **Cooked Breakfast** (`50%`): Fridge (`eggs_and_sausages`) → Kitchen Counter (place eggs/sausages) → Floor-level Cupboard (`frying_pan`) → Place pan on Hob → Add sausages & eggs and cook (sizzle SFX + steam) → Head-height Cupboard (take dinner plate to counter) → Plate cooked sausages & eggs and drop frying pan in Kitchen Sink → Take plated breakfast with knife & fork to Coffee Table then sit on Navy Sofa eating → Put dirty plate & cutlery into Kitchen Sink.
  - **Resumable Interruption Parking**:
    - Queen Rani Door Service (`preemptKandyCasualForDoor`) parks any carried breakfast items on the **nearest** surface (Kitchen Counter or Coffee Table — skipping Coffee Table if deleted in Build Mode!), opens/closes the door for Rani, then Kandy returns, picks up parked items, and resumes the exact breakfast checkpoint step!
    - Ginger Intruder (`evacuateKitchenResidents`) parks any carried kitchen items on the **Kitchen Counter**, lets Kandy flee & hide behind the sofa like normal, and automatically resumes Breakfast once Ginger has been ejected!
    - Toilet / Set Scenes also pause cleanly via `pauseMealForInterruption`, while explicit manual non-scene overrides & `cancelAll` tear down cleanly (`clearPaused = true`).
  - **Persistent Kitchen Sink Dirty-Dish Stack & Wash-Up Routine**:
    - Finished breakfast bowls, frying pans, and plates + cutlery stay visibly stacked inside `kitchen_sink_washer_run` (`KitchenSink_DirtyDishesVFX`) until Kandy next enters the Kitchen (or is manually commanded), when he turns on the Kitchen Tap (`setKitchenTapVFX`), scrubs with animated soap bubbles (`wash_dishes` + `dish_wash` SFX), and puts clean bowls/plates back in head-height cupboards and pans back in floor-level cupboards!
- Extend `HumanoidGlbAdapter` (3D GLB) and `CharacterRig` (Classic rig) with dual-rig carried breakfast props (including dual-hand `milk_and_bowl`!) and 5 new poses (`reach_high_cupboard`, `reach_low_cupboard`, `cook_hob`, `eat_meal`, `wash_dishes`).
- Extend `DollhouseVfxController`, `DollhouseScene`, `ReplayRecorder`, `ReplaySessionController`, and `src/main.ts` so Counter prep props, Hob sizzling pan + steam, Coffee Table breakfast plate/bowl, and Dirty Kitchen Sink stack + suds all render with `0` `PointLight`s and scrub faithfully in 60s DVR Replay!
- Wire UK 8–11 AM time helper (`getUkHour`), right-click Kandy pill menu (`🍳 Make Breakfast (50/50)`, `🥣 Make Cereal Breakfast`, `🍳 Make Cooked Breakfast`, `🫧 Wash Sink Dishes`), 3D clicks on Kitchen Sink / Cooker / Fridge, SIM Studio controls (`breakfast`, `sinkWashUp`), `TestHarnessRunner`, `priorityRulesData.ts`, `guideMain.ts`, `guide.html`, and Docs.

**Tech Stack:** TypeScript 5.7, Three.js 0.174, Vite 6, Vitest 3 (`node` + `happy-dom`), `AgentLeaseManager`, `ManualActionQueue`, `DollhouseVfxController`, `ReplayRecorder`.

**Spec:** `Docs/superpowers/specs/2026-12-15-v250-v253-living-house-expansion-design.md`

## Global Constraints
- **Fixed 4-PointLight GPU budget**: Zero new `PointLight`s in any breakfast prop, cooking steam, or dirty sink suds VFX.
- **Zero existing furniture moved**: Uses Kandy's real existing `photo_fridge_freezer_1`, `kitchen_cooker_1` (hob + head-height & floor cupboards), `kitchen_right_return_1` (prep counter), `kitchen_sink_washer_1` (1.5-bowl sink), `rustic_iron_coffee_table_1`, and `navy_sofa_1`!
- **Dual-rig parity**: Every carried prop (`milk_jug`, `cereal_box`, `cereal_bowl`, `milk_and_bowl`, `eggs_and_sausages`, `frying_pan`, `breakfast_plate`, `clean_dish`) and every action pose (`reach_high_cupboard`, `reach_low_cupboard`, `cook_hob`, `eat_meal`, `wash_dishes`) works cleanly on BOTH `HumanoidGlbAdapter` and `CharacterRig` (never spawning phantom mugs in `carrySocket`!).
- **Deterministic PRNG & Replay parity**: Use `simRandom()` everywhere in `MealAndKitchenModule`; snapshot Kitchen prep / Hob / Coffee Table meal / Dirty Sink VFX cleanly in `ReplayRecorder` + `ReplaySessionController`.
- **Save, Build Mode & soak safety**: Deleting Coffee Table in Build Mode never spawns floating mid-air plates/bowls; slow-speed/slow-tempo timeouts scale dynamically; 180s deterministic 4-director soak test stays green with zero NaN, zero floor burial, and zero orphaned leases.

## Review Focus
1. **Exact Cereal & Cooked Breakfast Step Order + UK 8–11 AM Window**: Verify every requested step in exact user order, 50/50 choice via `simRandom()`, UK 8:00–10:59 AM auto window (`isBreakfastWindow`), and manual override anytime (pinned in Task 2 tests).
2. **Rani Door Service & Ginger Intruder Pause/Resume Parking**: Verify Rani Door Service parks carried items on nearest counter/table and resumes exact step after letting Rani in/out; verify Ginger Intruder parks items on kitchen counter, Kandy hides behind sofa, and resumes breakfast after Ginger leaves (pinned in Task 3 tests).
3. **Persistent Dirty Kitchen Sink Stack & Next-Visit Wash-Up**: Verify Cereal puts `cereal_bowl` in sink, Cooked puts `frying_pan` (mid-routine after plating!) + `breakfast_plate` (after eating) in sink, dirty dishes persist visually until Kandy enters the Kitchen, washes them under running tap + suds, and puts bowls/plates into head-height cupboards and pans into floor cupboards (pinned in Task 3 tests).
4. **Dual-Rig Carry/Pose Parity, Zero Phantom Mugs, & 60s DVR Replay VFX**: Verify all 8 carried prop kinds (including dual-hand `milk_and_bowl`) and 5 action poses render cleanly across GLB & Classic rigs with `carrySocket.children.length === 0`, `0` added `PointLight`s, and full `ReplayRecorder` roundtrip (pinned in Task 1 & Task 4 tests).
5. **Menus, Queue Yielding, SIM Studio & Soak**: Verify Kandy's right-click pill menu, 3D Kitchen Sink/Cooker clicks, explicit manual command preemption (`isAgentInMealOrWash` / `clearPausedMeal`), SIM Studio sliders/triggers, and `v249FourDirectorSoak` (pinned in Task 4 & Task 5 tests).

---

### Task 1: 3D Breakfast & Dirty Sink Props, Config Keys & Kitchen SFX

**Files:**
- Create: `src/render/models/breakfastAndSinkProps.ts` (`buildMilkJugMesh`, `buildCerealBoxMesh`, `buildCerealBowlMesh`, `buildEggsAndSausagesMesh`, `buildFryingPanMesh`, `buildBreakfastPlateMesh`, `buildCleanDishMesh`)
- Modify: `src/config/simConfig.ts` (add `'breakfast'` & `'sinkWashUp'` to `RoutineKey`, `breakfastCookSec: 6.5`, `breakfastEatSec: 12`, `sinkWashSec: 7.5` to `RoutineDurationConfig`)
- Modify: `src/audio/SoundEngine.ts` (add procedural `'cereal_pour'`, `'liquid_pour'`, `'pan_sizzle'`, `'cutlery_clink'`, `'dish_wash'`)
- Modify: `src/render/CharacterRig.ts` (extend `CarriedPropKind` with 8 kitchen prop kinds & `KandyRoutineAction` with 5 kitchen/meal actions)
- Create: `tests/v252BreakfastAndSink.test.ts`

- [ ] **Step 1: Write failing Task 1 tests in `tests/v252BreakfastAndSink.test.ts`**
  - Verify all 7 procedural 3D kitchen prop builders produce valid non-empty `THREE.Group` meshes with **0 `PointLight`s**.
  - Verify `createDefaultSimConfig()` includes `routines.breakfast` (`enabled: true`, `cooldownSec: 210`), `routines.sinkWashUp` (`enabled: true`, `cooldownSec: 18`), and `durations.breakfastCookSec`, `breakfastEatSec`, `sinkWashSec`.
  - Verify `SoundEngine` accepts all 5 new SFX IDs cleanly without throwing in headless Node.
- [ ] **Step 2: Run test to verify RED**
- [ ] **Step 3: Implement `breakfastAndSinkProps.ts`, `simConfig.ts`, `SoundEngine.ts`, and `CharacterRig.ts` type extensions**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 1**

---

### Task 2: Reusable Meal Engine & 50/50 Cereal / Cooked Breakfast (`MealAndKitchenModule` Part 1)

**Files:**
- Create: `src/sim/activities/MealAndKitchenModule.ts` (declarative step runner, `isBreakfastWindow`, Cereal Breakfast full 7-stage sequence, Cooked Breakfast full 8-stage sequence, `simRandom()` 50/50 picker, dynamic speed/tempo timeouts, atomic lease teardown)
- Modify: `src/sim/activities/types.ts` (add `MealKind`, `MealPhase`, `SinkWashPhase`, `KitchenPropItem`, `DirtySinkItem`, `KitchenMealVfxState`, `PausedMealState`, `setKitchenMealVFX` & `setDirtySinkVFX` callbacks, state fields, `ActivityHost` hooks)
- Modify: `src/sim/HouseholdActivityDirector.ts` (wire `MealAndKitchenModule` into `update(dt, ..., ukHour?)`, `cancelAll`, `tidyForSetScene`, `cancelInterruptibleRoutinesForAgent`, triggers & getters)
- Test: `tests/v252BreakfastAndSink.test.ts`

- [ ] **Step 1: Write failing Task 2 tests in `tests/v252BreakfastAndSink.test.ts`**
  - Verify `isBreakfastWindow('morning', 8)` and `isBreakfastWindow('morning', 10)` are `true`, `isBreakfastWindow('morning', 7)` and `isBreakfastWindow('morning', 11)` are `false`, and manual Morning override (`isBreakfastWindow('morning', undefined)`) is `true`.
  - Verify **Cereal Breakfast** runs every exact stage in order (Fridge milk → Counter milk → High cupboard cereal+bowl → Pour cereal + return box → Pour milk + spoon → Carry `milk_and_bowl` to Fridge → Sit on Sofa eating cereal → Drop `cereal_bowl` in Kitchen Sink), plays `cereal_pour`/`liquid_pour`/`cutlery_clink`, leaves `dirtySinkItems` containing `'cereal_bowl'`, and releases Kandy's lease cleanly with `activeSlot === null` and `y === 0`.
  - Verify **Cooked Breakfast** runs every exact stage in order (Fridge eggs & sausages → Counter → Low cupboard frying pan → Hob cook with sizzle SFX → High cupboard plate → Plate up & put `'frying_pan'` in Sink → Take plated breakfast to Coffee Table then sit on Sofa eating → Put `'breakfast_plate'` in Sink), leaves `dirtySinkItems` containing both `'frying_pan'` and `'breakfast_plate'`, and releases lease cleanly.
  - Verify 50/50 autonomous selection uses `simRandom()` deterministically.
- [ ] **Step 2: Run tests to verify RED**
- [ ] **Step 3: Implement `MealAndKitchenModule.ts` Part 1 + `types.ts` + `HouseholdActivityDirector.ts` wiring**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 2**

---

### Task 3: Resumable Breakfast Interruptions (Rani Door & Ginger Intruder) & Dirty Sink Wash-Up (`MealAndKitchenModule` Part 2)

**Files:**
- Modify: `src/sim/activities/MealAndKitchenModule.ts` (`pauseMealForInterruption`, `tryResumePausedMeal`, `triggerSinkWashUp`, `updateSinkWashUp`, Build Mode missing-table/counter guards, `clearPausedMeal`)
- Modify: `src/sim/activities/DoorAndIntruderModule.ts` (preempt & pause active meal on Rani Door Service -> `'nearest'` surface, and on Ginger Intruder kitchen evacuation -> `'counter'` surface; preempt sink wash-up cleanly keeping dirty items in sink!)
- Modify: `src/sim/activities/KandyRoutinesModule.ts` (pause active meal on Kandy Toilet; preempt sink wash-up cleanly keeping dirty items in sink!)
- Test: `tests/v252BreakfastAndSink.test.ts`

- [ ] **Step 1: Write failing Task 3 tests in `tests/v252BreakfastAndSink.test.ts`**
  - Verify **Rani Door Service interruption** mid-breakfast (while carrying/eating): Kandy parks items visibly on nearest Counter or Coffee Table, vacates sofa cleanly (`activeSlot === null`, `y === 0`), opens/closes door for Queen Rani, then picks items back up and completes Breakfast all the way to the Sink!
  - Verify **Ginger Intruder interruption** while Kandy is in the Kitchen making breakfast: Kandy parks items on Kitchen Counter, flees & hides in Living Room behind sofa while Officer Billie ejects Ginger, then automatically returns to Kitchen, picks up items, and finishes Breakfast!
  - Verify **Missing Coffee Table in Build Mode** falls back cleanly to Counter or drops without floating mid-air props; explicit manual override (`cancelInterruptibleRoutinesForAgent`) clears paused meal & parked VFX cleanly.
  - Verify **Dirty Kitchen Sink Wash-Up**: when `dirtySinkItems` contains `'cereal_bowl'`, `'frying_pan'`, and `'breakfast_plate'`, Kandy entering the Kitchen automatically triggers Wash-Up → walks to Sink → turns Kitchen Tap ON + animated suds (`dish_wash` SFX) → carries clean dishes to head-height & floor cupboards → empties `dirtySinkItems` and releases lease cleanly! Also verify interruption mid-wash turns tap OFF and leaves unwashed items intact in the sink.
- [ ] **Step 2: Run tests to verify RED**
- [ ] **Step 3: Implement `pauseMealForInterruption`, `tryResumePausedMeal`, `updateSinkWashUp`, and Door/Ginger/Toilet hooks**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 3**

---

### Task 4: Dual-Rig Kitchen Props & Animations, Kitchen/Table/Sink VFX + DVR Replay, 3D & Pill Menus & SIM Studio

**Files:**
- Modify: `src/render/HumanoidGlbAdapter.ts` (mount all 8 carried kitchen props including dual-hand `milk_and_bowl` on left+right hands, plus 5 upper-body procedural poses `reach_high_cupboard`, `reach_low_cupboard`, `cook_hob`, `eat_meal`, `wash_dishes`)
- Modify: `src/render/CharacterRig.ts` (matching Classic rig held props on right + left forearms with zero phantom mugs in `carrySocket` + 5 upper-body poses)
- Modify: `src/render/vfx/DollhouseVfxController.ts` (`KitchenMeal_PrepVFX` counter items + sizzling hob pan & steam + Coffee Table breakfast plate/bowl; `KitchenSink_DirtyDishesVFX` persistent dirty bowl/pan/plate + animated washing suds bubbles — all `0` `PointLight`s!)
- Modify: `src/render/DollhouseScene.ts` (`setKitchenMealVFX`, `setDirtySinkVFX`)
- Modify: `src/sim/ReplayRecorder.ts`, `src/app/ReplaySessionController.ts`, `src/main.ts` (wire `getUkHour()`, `setKitchenMealVFX`, `setDirtySinkVFX`, and full 60s DVR Replay snapshot/restore!)
- Modify: `src/app/CharacterPillActions.ts` (add `🍳 Make Breakfast (50/50)`, `🥣 Make Cereal Breakfast`, `🍳 Make Cooked Breakfast`, and `🫧 Wash Sink Dishes` to Kandy's right-click pill menu!)
- Modify: `src/app/WorldInteractionController.ts` (add Breakfast & Wash-Up actions on Kitchen Cooker / Fridge / Sink 3D menus; yield interruptible meal/wash & clear `pausedMeal` on explicit non-scene manual actions!)
- Modify: `src/ui/SimStudioController.ts`, `src/app/TestHarnessRunner.ts`, `src/data/priorityRulesData.ts` (add `breakfast` & `sinkWashUp` controls, durations, test scenarios, and Master Matrix rows)
- Test: `tests/v252BreakfastAndSink.test.ts`, `tests/v250ControllersDom.test.ts`, `tests/v237SimStudioAndHarness.test.ts`, `tests/v236AdminAndRules.test.ts`, `tests/v248LeasesReplayStorage.test.ts`, `tests/v249ControllersDom.test.ts`

- [ ] **Step 1: Write failing Task 4 tests** (VFX zero-PointLight & dirty dish/suds toggles, Classic rig zero-phantom-mug carrySocket check for all 8 props, Replay snapshot roundtrip for `kitchenMealVfx` & `dirtySinkItems`, Kandy right-click pill menu Breakfast/Wash actions, SIM Studio & Priority Rules counts)
- [ ] **Step 2: Run tests to verify RED**
- [ ] **Step 3: Implement Dual-Rig props/poses, VFX + Replay, 3D & Pill menus, SIM Studio, Harness, and Priority Rules**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 4**

---

### Task 5: Version Bump (`V2.52`), Guide & Docs Sync, Full Sequential Verification, Pro Whole-Branch Code Review, Live Browser Visual QA, Tag (`v2.52`) & Push

**Files:**
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `src/guideMain.ts`
- Modify: `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`
- Modify: `src/sim/CharacterAgent.ts` (verify scripted kitchen slots stay cleanly guarded if needed)

- [ ] **Step 1: Bump version to `V2.52` (`2.52.0`) and sync `guide.html` (`22` living routines, Kitchen Breakfast & Dirty Sink cards), `guideMain.ts`, `PROJECT_BIBLE.md`, `BEHAVIORS_AND_SCENES.md`**
- [ ] **Step 2: Run full sequential verification (`tsc --noEmit` → `vitest run` → `vite build`) and commit Task 5**
- [ ] **Step 3: Dispatch ONE fresh Pro whole-branch code reviewer (`v2.51..HEAD`), fix all Critical & Important findings via strict TDD, re-run sequential verification, and commit**
- [ ] **Step 4: Restart fresh Vite dev server on `http://127.0.0.1:5200/` and run live `browser` subagent visual QA (verify `V2.52` badge, right-click Kandy → Breakfast live in Kitchen/Hob/Sofa/Sink, dirty sink dish stack, Wash-Up suds, `guide.html` `22` routines, `0` console/page errors, inspect host-verified screenshot via `read_file`)**
- [ ] **Step 5: Tag annotated `v2.52`, push `main` + `v2.52` to `origin`, and report results with Rulings & Deferred Minors**
