# V2.54 — Kandy Lunch & Dinner Meal Routines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native execution chosen by user) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Kandy's UK-time-windowed Lunch (1–3 PM, 50/50 ham or cheese sandwich + coffee at the round oak pedestal table) and Dinner (6–9 PM, oven-roasted chicken & vegetables eaten on the sofa with cutlery) to `MealAndKitchenModule`, with full 3D props, oven glow VFX, dual-rig animations, interruption/resume, dirty-sink wash-up, menus, SIM Studio, DVR Replay, and V2.54 release tagging.

**Architecture:** Extend `MEAL_RECIPES` in `src/sim/activities/MealAndKitchenModule.ts` with `ham_sandwich_lunch`, `cheese_sandwich_lunch`, and `roast_dinner`, plus `isLunchWindow()` and `isDinnerWindow()`. Add procedural 3D food/tray/plate/sandwich props in `src/render/models/breakfastAndSinkProps.ts` (0 PointLights), extend `DollhouseVfxController` with `KitchenMeal_OvenGlowVFX`, `DiningTable_LunchVFX`, and new dirty sink items, and wire `eat_lunch` + held lunch/dinner props across both `HumanoidGlbAdapter` and `CharacterRig`.

**Tech Stack:** TypeScript 5.7, Three.js 0.174, Vite 6, Vitest 3.2.

**Spec:** `docs/superpowers/specs/2026-12-15-v254-lunch-dinner-meals-design.md`

## Global Constraints
- Zero existing house furniture moved (`INITIAL_PLACEMENTS` untouched).
- Strict **4-PointLight GPU budget** (0 PointLights added in any food prop, oven glow, dining table VFX, or sink dish).
- Full **Dual-Rig Parity** (`HumanoidGlbAdapter.ts` GLB Kandy + `CharacterRig.ts` Classic Kandy).
- Zero console errors and zero uncaught page errors in live browser QA.
- Direct literal Node commands (`C:\Progra~1\nodejs\node.exe node_modules/...`) per `AGENTS.md`.
- Bump version cleanly to `V2.54` and create Git tag `v2.54`.

## Review Focus
1. **Oven glow & dining table props cleared on interruption/cancel/Replay scrub**: Pausing mid-oven-roast preserves `mealOvenState` through Rani/Ginger interruption, while canceling or finishing turns oven glow OFF and clears `mealDiningItems` cleanly (and DVR Replay scrubs them accurately).
2. **Lunch seating fallback when `sihoo_office_chair` is occupied**: If a pet or visitor sits in `sihoo_office_chair_1`, Kandy gracefully falls back to `striped_yellow_chair` → `navy_sofa`, and if forced onto `navy_sofa` holds `lunch_plate` cleanly in left hand rather than leaving it unreachable across the room.
3. **Zero overlap on Round Oak Pedestal Table (`pc_pedestal_desk_1`)**: Lunch plate `(-0.08, 0.742, 0.43)` and mug `(0.18, 0.742, 0.40)` remain inside `radius = 0.62m` and strictly clear of sage mat (`z ≤ 0.30`), keyboard, mouse, and `desk_mug` (`(0.45, 0.74, 0.12)`).
4. **Slow-tempo & UK clock boundaries**: `isLunchWindow` strictly accepts `ukHour 13..14` in `afternoon` (rejects `12`, `15`, and non-afternoon), `isDinnerWindow` strictly accepts `ukHour 18..20` in `evening` (rejects `17`, `21`, and non-evening), manual HUD `Afternoon`/`Evening` (`ukHour === undefined`) enables autonomous triggers, and slow `actionTempo = 0.5` completes both Lunch and Dinner without hard-timeout.
5. **Dirty Sink Wash-Up for all new dishes**: `lunch_plate`, `roast_tray`, and `dinner_plate` persist in `dirtySinkItems`, render in `KitchenSink_DirtyDishesVFX`, and route `roast_tray` to `low_cupboard` and `lunch_plate`/`dinner_plate` to `high_cupboard` during wash-up.

---

### Task 1: 3D Lunch, Dinner & Oven Props + SimConfig Extensions
**Files:**
- Modify: `src/render/models/breakfastAndSinkProps.ts`
- Modify: `src/config/simConfig.ts`
- Modify: `src/sim/activities/types.ts`
- Modify: `src/render/CharacterRig.ts` (type unions `CarriedPropKind`, `KandyRoutineAction`)
- Test: `tests/v254LunchAndDinner.test.ts`

**Interfaces:**
- Produces in `breakfastAndSinkProps.ts`: `buildHamPackMesh()`, `buildCheeseBlockMesh()`, `buildBreadLoafMesh()`, `buildLunchSandwichPlateMesh(filling: 'ham' | 'cheese', plated?: boolean)`, `buildSandwichHalfMesh(filling: 'ham' | 'cheese')`, `buildChickenVegTrayMesh(mode: 'raw' | 'cooked' | 'dirty')`, `buildDinnerPlateMesh(plated?: boolean, includeCutlery?: boolean)` — all returning `THREE.Group` with `0` PointLights.
- Produces in `simConfig.ts`: `routines.lunch` (`cooldownSec: 210`), `routines.dinner` (`cooldownSec: 210`), `durations.lunchEatSec` (`13.0`), `durations.dinnerCookSec` (`9.0`), `durations.dinnerEatSec` (`14.0`).
- Produces in `types.ts`: `MealKind` extended with `'ham_sandwich_lunch' | 'cheese_sandwich_lunch' | 'roast_dinner'`; `KitchenPropItem` & `DirtySinkItem` extended for lunch/dinner props; `KitchenMealVfxState` extended with `ovenState?: 'none' | 'cooking'`, `diningItems?: KitchenPropItem[]`, `diningPos?`, `diningRot?`.

- [ ] **Step 1:** Write failing RED test in `tests/v254LunchAndDinner.test.ts` validating all new 3D prop builders (mesh counts >= 2, 0 PointLights) and new `simConfig` defaults/migrations.
- [ ] **Step 2:** Run `vitest run tests/v254LunchAndDinner.test.ts` and verify RED failure.
- [ ] **Step 3:** Implement the 3D prop builders, `simConfig.ts` keys + merge/normalization, and extended types in `types.ts` & `CharacterRig.ts`.
- [ ] **Step 4:** Re-run `tests/v254LunchAndDinner.test.ts` and verify GREEN.

---

### Task 2: MealAndKitchenModule Lunch & Dinner Recipes, Windows, Interruptions & Sink Wash-Up
**Files:**
- Modify: `src/sim/activities/MealAndKitchenModule.ts`
- Modify: `src/sim/HouseholdActivityDirector.ts`
- Test: `tests/v254LunchAndDinner.test.ts`

**Interfaces:**
- Produces: `isLunchWindow(timeOfDay, ukHour?)`, `isDinnerWindow(timeOfDay, ukHour?)`, `triggerKandyLunch(forcedKind?, ...)`, `triggerKandyDinner(...)` on both `MealAndKitchenModule` and `HouseholdActivityDirector`.
- Adds `oven` & `dining_chair` to `MealStationTarget` and `mealOvenState` / `mealDiningItems` / `mealDiningPos` / `mealDiningRot` to `ActivityState` & `PausedMealState`.
- Routes `roast_tray` to `low_cupboard` and `lunch_plate` / `dinner_plate` to `high_cupboard` in sink wash-up.

- [ ] **Step 1:** Write failing RED tests in `tests/v254LunchAndDinner.test.ts` for:
  - UK clock window checks (`isLunchWindow`, `isDinnerWindow`) + manual Afternoon/Evening + deterministic 50/50 ham vs cheese selection.
  - Full `ham_sandwich_lunch` & `cheese_sandwich_lunch` step execution -> seated at `sihoo_office_chair_1` (`pc_pedestal_desk_1`) -> `lunch_plate` in `dirtySinkItems` -> clean lease release; plus occupied-chair fallback (`sihoo_office_chair` busy -> `striped_yellow_chair` / `navy_sofa`).
  - Full `roast_dinner` step execution -> `ovenState === 'cooking'` glow during roast -> `roast_tray` in sink -> `sit_center` on `navy_sofa` eating `dinner_plate` -> `dinner_plate` in sink -> wash-up puts `roast_tray` in low cupboard & `dinner_plate` in high cupboard.
  - Mid-Lunch Rani Door Service interruption + Mid-Dinner (during oven roast & during sofa eating) Ginger Intruder & Rani Door interruption -> resume -> clean sink drop-off, plus slow-tempo (`actionTempo = 0.5`) completion.
- [ ] **Step 2:** Run `vitest run tests/v254LunchAndDinner.test.ts` and verify RED failure.
- [ ] **Step 3:** Implement Lunch & Dinner recipes, window triggers, `dining_chair`/`oven` resolution, interruption parking (`dining` / `table` / `counter` + `ovenState` preservation), and `HouseholdActivityDirector` wrappers.
- [ ] **Step 4:** Re-run `tests/v254LunchAndDinner.test.ts` and verify GREEN.

---

### Task 3: Dual-Rig Poses (`eat_lunch` + Dinner `eat_meal`), Oven/Dining VFX & DVR Replay
**Files:**
- Modify: `src/render/vfx/DollhouseVfxController.ts`
- Modify: `src/render/HumanoidGlbAdapter.ts`
- Modify: `src/render/CharacterRig.ts`
- Modify: `src/app/ReplaySessionController.ts`
- Test: `tests/v254LunchAndDinner.test.ts`

**Interfaces:**
- `DollhouseVfxController.setKitchenMealVFX()` renders `KitchenMeal_OvenGlowVFX` (warm emissive oven window + vent steam, 0 PointLights), `DiningTable_LunchVFX` (`lunch_plate_ham`/`lunch_plate_cheese` at `(-0.08, 0.742, 0.43)` and `lunch_coffee_mug` at `(0.18, 0.742, 0.40)` strictly clear of mat & `desk_mug`), plus new Counter & Table items and new Dirty Sink dishes (`SinkDirty_lunch_plate`, `SinkDirty_roast_tray`, `SinkDirty_dinner_plate`).
- `HumanoidGlbAdapter` & `CharacterRig` support all new carried props (`ham_pack`, `cheese_block`, `bread_loaf`, `lunch_plate_ham`, `lunch_plate_cheese`, `lunch_and_coffee`, `chicken_and_veg`, `roast_tray_cooked`, `dinner_plate`), centered left-hand `dinner_plate` + right-hand Silver Fork during `eat_meal`, AND seated `eat_lunch` alternating right-hand sandwich bite (real-skeleton FK to center lips!) & steaming coffee mug sip!
- `ReplaySessionController` deep-clones `ovenState`, `diningItems`, `diningPos`, `diningRot` into `ReplayFrame`.

- [ ] **Step 1:** Write failing RED tests in `tests/v254LunchAndDinner.test.ts` verifying:
  - `DollhouseVfxController` oven glow, dining table lunch plate/mug placement + clearance from `desk_mug` and desk mat, dirty sink dishes, and `0` added PointLights.
  - Real-skeleton GLB + Classic FK for `eat_lunch` (sandwich bite & coffee sip reach center lips cleanly, right-hand props hide on action exit) and `eat_meal` with `dinner_plate` (centered level left-hand plate + right-hand fork scoop & bite).
  - 60s DVR Replay roundtrip preserving `ovenState` and `diningItems`.
- [ ] **Step 2:** Run `vitest run tests/v254LunchAndDinner.test.ts` and verify RED failure.
- [ ] **Step 3:** Implement VFX groups, dual-rig props/animations, and Replay cloning.
- [ ] **Step 4:** Re-run `tests/v254LunchAndDinner.test.ts` and verify GREEN.

---

### Task 4: Right-Click Menus, World Clicks, SIM Studio, Test Harness, Guide & V2.54 Version Bump
**Files:**
- Modify: `src/app/CharacterPillActions.ts`
- Modify: `src/app/WorldInteractionController.ts`
- Modify: `src/ui/SimStudioController.ts`
- Modify: `src/app/TestHarnessRunner.ts`
- Modify: `src/ui/guideData.ts` (and/or `guide.html` check)
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `Docs/PROJECT_BIBLE.md`
- Test: `tests/v254LunchAndDinner.test.ts`

- [ ] **Step 1:** Write failing RED tests in `tests/v254LunchAndDinner.test.ts` checking Kandy right-click menu entries (`Make Lunch`, `Make Dinner`), Test Harness scenario ids (`lunch_routine`, `dinner_routine`), and `APP_VERSION === 'V2.54'`.
- [ ] **Step 2:** Run `vitest run tests/v254LunchAndDinner.test.ts` and verify RED failure.
- [ ] **Step 3:** Wire right-click Kandy pill menu items, SIM Studio routine/duration controls, Test Harness scenarios, Guide cast/routine entries, and V2.54 version labels.
- [ ] **Step 4:** Run full verification (`tsc --noEmit`, `vitest run`, `vite build`).

---

### Task 5: Fresh Pro Whole-Change Code Review, Live Browser Visual QA, Commit & Tag `v2.54`
- [ ] **Step 1:** Dispatch fresh `research` subagent (`Model: "pro"`) to review the entire V2.54 diff against spec + Review Focus.
- [ ] **Step 2:** Fix any Critical, Important, or actionable Minor findings via RED → GREEN TDD.
- [ ] **Step 3:** Start local Vite dev server (`http://127.0.0.1:5200/`) and run live browser visual QA verifying Lunch at the round oak pedestal table, Dinner oven glow + sofa eating, right-click menu, guide page, and `0` console/page errors.
- [ ] **Step 4:** Re-run final sequential `tsc --noEmit`, `vitest run`, `vite build`.
- [ ] **Step 5:** Commit, tag `v2.54`, push `main` + `v2.54` to `origin`.
