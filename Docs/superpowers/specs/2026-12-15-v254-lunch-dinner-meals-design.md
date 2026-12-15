# V2.54 — Kandy Lunch & Dinner Meal Routines Design

**Date:** 2026-12-15
**Milestone:** V2.54 (Extends V2.52 Meal & Kitchen Engine)
**Status:** Approved by user ("Option 1, eating at oak pedestal table. Proceed when ready")

## 1. Intent & Why
Extend Kandy's daily kitchen life beyond Breakfast (8:00–11:00 AM) to cover **Lunch (1:00–3:00 PM)** and **Dinner (6:00–9:00 PM)** using the existing declarative `MealAndKitchenModule` engine, persistent dirty-sink wash-up loop, Rani/Ginger interruption parking & resume, and our newly calibrated Sims-4 seated eating kinematics.

## 2. Goals, Non-Goals & Anti-Goals
- **Goals**:
  - **Lunch (`ham_sandwich_lunch` / `cheese_sandwich_lunch`, 50/50 via `simRandom()`)**:
    - Auto window: **1:00 PM – 2:59 PM UK time** (`timeOfDay === 'afternoon' && ukHour >= 13 && ukHour < 15`) in live UK Auto mode, or whenever manual HUD `Afternoon` is active (`ukHour === undefined && timeOfDay === 'afternoon'`). Also always triggerable via right-click Kandy pill menu & Admin Test Harness.
    - Exact sequence: Fridge (50/50 ham pack or cheddar cheese block) → Kitchen Counter → Head-height Cupboard (bread loaf) → Counter (make sandwich on plate) → Head-height Cupboard (return bread) → Fridge (return ham/cheese) → Counter (brew coffee mug & pick up plate + mug) → **Round Oak Pedestal Table** (`pc_pedestal_desk_1`, seated in `sihoo_office_chair` with fallback to `striped_yellow_chair` → `navy_sofa`) to eat sandwich & sip coffee → Kitchen Sink (`lunch_plate` added to `dirtySinkItems`).
  - **Dinner (`roast_dinner`)**:
    - Auto window: **6:00 PM – 8:59 PM UK time** (`timeOfDay === 'evening' && ukHour >= 18 && ukHour < 21`) in live UK Auto mode, or whenever manual HUD `Evening` is active (`ukHour === undefined && timeOfDay === 'evening'`). Also always triggerable via right-click Kandy pill menu & Admin Test Harness.
    - Exact sequence: Fridge (raw chicken & vegetables) → Kitchen Counter (prep roasting tray) → **Built-in Double Oven** (bend down, slide tray in, warm emissive orange oven window glow + steam during `dinnerCookSec = 9.0s` roast timer) → Oven (pull golden roast tray out) → Head-height Cupboard (dinner plate) → Counter (plate roast chicken & veg) → Kitchen Sink (drop used `roast_tray` into `dirtySinkItems`) → Counter (pick up `dinner_plate` + cutlery) → **Sofa** (`sit_center` on `navy_sofa`, eating with centered left-hand plate & right-hand Silver Fork via `eat_meal`) → Kitchen Sink (`dinner_plate` added to `dirtySinkItems`).
  - Full **Rani Door Service** & **Ginger Intruder** mid-meal interruption parking (preserving `mealOvenState` + `mealDiningItems` + `mealCounterItems` + `mealTableItems`) and clean resume through sink drop-off.
  - Full **Dual-Rig Parity** (3D GLB Kandy + Classic Kandy), **60s DVR Replay** roundtrip, **SIM Studio** controls, **Test Harness** scenarios, and **Cast & Behaviors Guide** (`guide.html`) updates.
- **Non-Goals**:
  - Moving or replacing any existing house furniture (strict zero-move rule; Lunch reuses the round oak pedestal table & adjacent chairs).
  - Adding any new `PointLight` (strict 4-PointLight GPU budget; oven glow uses emissive mesh + additive plane/steam).
- **Anti-Goals**:
  - Lunch plate/mug clipping into the PC monitor, keyboard, sage desk mat, or existing `desk_mug` (`restLocal: (0.45, 0.74, 0.12)`).
  - Skipping wash-up cleanup: every dirty lunch plate, dinner plate, and roasting tray must render visibly in the Kitchen Sink and wash cleanly on Kandy's next Kitchen visit.

## 3. Approaches Considered
1. **Extend `MealAndKitchenModule.MEAL_RECIPES` + `DollhouseVfxController` (Chosen)**:
   - Reuses the battle-tested declarative step machine, lease management, interruption/resume logic, dirty-sink wash-up queue, and calibrated `eat_meal` / `sip_coffee` / `reach_high_cupboard` / `reach_low_cupboard` animations. Adds two new station targets (`oven`, `dining_chair`), one new seated eating action (`eat_lunch` alternating sandwich bite & coffee sip at the oak table), and oven/dining VFX layers.
   - *Trade-off*: Clean, DRY, low regression risk; keeps all meal interruption invariants unified in one module.
2. **Separate `LunchModule` and `DinnerModule` classes**:
   - Rejected: duplicates lease handling, Rani/Ginger pause/resume, dirty-sink integration, and Replay VFX plumbing across 3 classes, making preemption bugs likely.

## 4. Key Geometry & Placement Specs
- **Round Oak Pedestal Table (`pc_pedestal_desk_1`, `tableY = 0.74m`, `radius = 0.62m`)**:
  - Open wooden front edge (`z ∈ [+0.32, +0.56]`, strictly clear of sage desk mat `z ≤ 0.30` and `desk_mug` at `(0.45, 0.74, 0.12)`):
    - Lunch sandwich plate: local `(-0.08, 0.742, +0.43)` (rim ≤ `0.552m < 0.62m`).
    - Lunch coffee mug: local `(+0.18, 0.742, +0.40)` (rim ≤ `0.489m < 0.62m`, `0.26m` from plate, `0.39m` from `desk_mug`).
- **Built-in Double Oven (`kitchen_cooker_run`, `ovenX = -0.15`, `frontZ = 0.34`, lower oven glass centered at `y = 0.27`, size `0.63 × 0.38`)**:
  - Warm emissive amber-orange glass overlay at local `(-0.15, 0.27, 0.358)` + subtle rising heat steam wisps from oven vent (`y = 0.44..0.72`) — **0 PointLights**.
- **Sink Dirty Dishes (`KitchenSink_DirtyDishesVFX`)**:
  - Add `SinkDirty_lunch_plate`, `SinkDirty_roast_tray`, `SinkDirty_dinner_plate` nested inside the sink basin cleanly alongside existing breakfast dishes.
- **Version**: Bump `V2.53` → `V2.54` (`src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `Docs/PROJECT_BIBLE.md`), tag `v2.54`.
