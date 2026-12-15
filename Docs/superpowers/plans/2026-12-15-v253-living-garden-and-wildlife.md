# Milestone 4 (`V2.53`) — Living Garden Expansion & Fence-Aware Wildlife Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native execution, per user preference) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a unified obstacle-aware outdoor navigation graph so birds and squirrels never walk through fences or walls, add ambient British feeder birds (Robin, Blue Tit, Blackbird) visiting existing feeders, enable all 4 pets to snooze on West Patio furniture and roll/play on the lawn, add Kandy's Back-Door Garden Smoke break watching animals play, and extend Raja + Milo's Best-Pals Chase outdoors onto the West Lawn.

**Architecture:** Extract all outdoor geometry bounds, patio seat anchors, feeder perch points, and a 24-node visibility Dijkstra waypoint solver into pure-math `src/sim/activities/OutdoorWorldGraph.ts`. Upgrade `OutdoorNavigationHelper.ts` (ground-aware squirrels/pets + fence-clearing aerial birds + `lawn_roll` & `patio_snooze`), add ambient feeder birds into `GardenEnvironment.ts` (`0` extra `PointLight`s), and isolate Kandy's Back-Door Garden Smoke + Raja/Milo's Outdoor Garden Chase inside a clean `src/sim/activities/GardenLivingModule.ts` coordinated by `HouseholdActivityDirector`.

**Tech Stack:** TypeScript 5.7, Three.js `0.174.0`, Vite 6, Vitest 3.2.

**Spec:** `Docs/superpowers/specs/2026-12-15-v250-v253-living-house-expansion-design.md` (Milestone 4 / `V2.53`)

## Global Constraints

- **Zero existing furniture moved** and zero changes to existing house footprint or `localStorage` furniture placement.
- **Strict 4-PointLight GPU budget**: zero new `PointLight`s anywhere in `GardenEnvironment`, `gardenLife.ts`, or `DollhouseVfxController`.
- **Dual-rig parity**: patio sitting/smoking (`isSmoking`), patio napping (`state = 'napping'`), and lawn rolling (`catAction/miloAction = 'belly_roll'`) work identically on both 3D GLB rigs (`HumanoidGlbAdapter`, `QuadrupedGlbAdapter`) and Classic procedural rigs (`CharacterRig`).
- **Queen Rani canon preserved**: Rani NEVER uses the cat flap (always demands Kandy open Front/Back Door), STILL refuses rain/snow, and still blooms red roses on grass poo.
- **Priority & lease safety**: every new outdoor routine acquires leases via `AgentLeaseManager`, respects `isAgentReservedForManual`, releases patio seat occupancy & doors cleanly in teardown, and keeps all existing 29 test suites (`245` tests) + 180s 4-director soak test 100% green.
- **Direct literal Node verification commands** run sequentially (`tsc --noEmit`, `vitest run`, `vite build`).

## Review Focus

1. **Back Door Shared Ownership Collision (Kandy Garden Smoke vs. Queen Rani Door Service)**: If Rani demands the Back Door while Kandy is stepping out/closing or sitting on the West Patio, Kandy must NEVER slam the door shut while Rani is mid-threshold, and if Kandy is already seated smoking on the patio when Rani wants out/in, Rani Door Service can cleanly preempt Kandy to return/handle the door without trapping either character outdoors or leaving the door stuck open. (Pinned in Task 4 test.)
2. **Patio Seat Occupancy Leak on Mid-Walk / Mid-Snooze Interruption**: If a pet or Kandy reserves `patio_sofa_west` / `patio_sofa_east` / `patio_rattan_chair` and is interrupted by Rain, Ginger Intruder, Set Scene, Manual Cancel, or `TestHarnessRunner.resetAllRoutines()`, `state.outdoorSeatOccupancy` MUST release that seat immediately so subsequent characters never see a phantom permanently-occupied cushion. (Pinned in Task 3 & Task 4 tests.)
3. **Prey Safe-Gap Deflection Pushing Squirrels/Birds Into Fences or Walls**: `enforcePreySafeGap` previously only checked `OUTDOOR_LIVING_OBSTACLE`; deflecting a chased squirrel southward in the West Lawn or eastward in the Front Yard could push it right into the `Z=6.28` South timber fence, `Z=0.42` North brick wall, `X=-9.55` Summer House, or `X=15.08` Front brick wall. `clampPointClearOfGroundObstacles` MUST keep deflected positions strictly inside open lawn bounds. (Pinned in Task 1 test.)
4. **Raja + Milo Outdoor Chase Mid-Flap Preemption / Rain Abort**: If rain starts or Ginger Intruder / a Set Scene preempts `garden_chase` while Raja is already outside on the West Lawn and Milo is still walking to the cat flap indoors, teardown MUST safely return only outdoor participants indoors (`isOutdoors = false`, `floor = 0`, `y = 0`, `speedMultiplier = 1.0`) and release BOTH leases with zero floor burial or stuck cat flap. (Pinned in Task 4 test.)
5. **Existing Outdoor Activity Timing Budgets (`tests/activities.test.ts`)**: `tests/activities.test.ts` expects Front Door Rani to finish her outdoor activity within 24s (`480` ticks) and Cat Flap Raja+Billie to finish within 40s (`800` ticks). Front Door Rani MUST exclude `patio_snooze`, and `lawn_roll` (~`6.5s`) + `patio_snooze` (~`10s` default) MUST complete briskly within existing test windows while remaining tuneable in `SIM_CONFIG`. (Pinned in Task 3 test & verified against full 29-suite Vitest run.)

---

### Task 1: Unified Outdoor Obstacle & Waypoint Graph + Fence-Aware Birds & Squirrels

**Files:**
- Create: `src/sim/activities/OutdoorWorldGraph.ts`
- Modify: `src/sim/activities/OutdoorNavigationHelper.ts`
- Modify: `src/sim/activities/types.ts`
- Modify: `src/config/simConfig.ts`
- Test: `tests/v253LivingGardenAndWildlife.test.ts`

**Interfaces:**
- Produces in `src/sim/activities/OutdoorWorldGraph.ts`:
  - `export interface OutdoorRect2D { id: string; minX: number; maxX: number; minZ: number; maxZ: number; kind: 'building' | 'wall_fence' | 'furniture' | 'fixture' | 'vehicle'; maxHeight: number; }`
  - `export type OutdoorNavMode = 'ground' | 'patio_seat' | 'air';`
  - `export type OutdoorSeatId = 'patio_sofa_west' | 'patio_sofa_east' | 'patio_rattan_chair';`
  - `export interface OutdoorPatioSeatSpec { id: OutdoorSeatId; label: string; anchorPos: { x: number; y: number; z: number }; approachPos: { x: number; y: number; z: number }; facingYaw: number; obstacleId: string; }`
  - `export interface FeederPerchSpec { id: string; feederName: string; perchPos: { x: number; y: number; z: number }; facingYaw: number; approachSkyPos: { x: number; y: number; z: number }; }`
  - `OUTDOOR_GROUND_OBSTACLES: ReadonlyArray<OutdoorRect2D>`
  - `OUTDOOR_PATIO_SEATS: ReadonlyArray<OutdoorPatioSeatSpec>`
  - `FEEDER_PERCH_SPOTS: ReadonlyArray<FeederPerchSpec>`
  - `pointInsideRect2D(x: number, z: number, rect: OutdoorRect2D, margin?: number): boolean`
  - `hasClearOutdoorLineOfSight(ax: number, az: number, bx: number, bz: number, mode?: OutdoorNavMode, ignoreObstacleId?: string): boolean`
  - `findOutdoorWaypointPath(from: { x: number; z: number }, to: { x: number; z: number }, mode?: OutdoorNavMode, ignoreObstacleId?: string): Array<{ x: number; z: number }>`
  - `computeNextOutdoorSteerPoint(ax: number, az: number, bx: number, bz: number, targetY: number, mode?: OutdoorNavMode, ignoreObstacleId?: string): { x: number; y: number; z: number }`
  - `clampPointClearOfGroundObstacles(pos: { x: number; y: number; z: number }, fallback: { x: number; z: number }): void`
  - `segmentCrossesAnyFenceOrWall(ax: number, az: number, bx: number, bz: number): boolean`
- Produces in `src/config/simConfig.ts`:
  - RoutineKeys `'gardenSmoke'` & `'gardenChase'` in `RoutineKey` + defaults in `DEFAULT_SIM_CONFIG.routines`
  - Duration keys `patioSnoozeSec: 10`, `lawnRollSec: 6.5` in `RoutineDurationConfig`

- [ ] **Step 1: Write failing tests in `tests/v253LivingGardenAndWildlife.test.ts` for Task 1**
  - Assert every ground obstacle rect matches photo-matched garden boundaries (North wall, South timber fence, Summer House, West Patio table/sofa/chair, Front brick walls, Wheelie Bins, Plum Tree, Feeders, BMW E93).
  - Assert `findOutdoorWaypointPath` from Back Patio `(3.5, 5.6)` to West Lawn `(-5.8, 3.1)` and Front Yard `(13.9, 3.2)` produces multi-waypoint paths with ZERO segments intersecting any `OUTDOOR_GROUND_OBSTACLES` rect.
  - Assert `clampPointClearOfGroundObstacles` never leaves a deflected squirrel inside the South fence, North wall, Summer House, or Front brick wall.
  - Assert running a full `chase_squirrel` and `chase_bird` via `OutdoorActivityHelper` produces ZERO squirrel ground segments crossing any fence/wall/furniture obstacle, and any bird movement crossing a fence rises cleanly over `y >= 1.35m` (`segmentCrossesAnyFenceOrWall` check).
  - Assert new `SIM_CONFIG` keys (`gardenSmoke`, `gardenChase`, `patioSnoozeSec`, `lawnRollSec`) exist and round-trip cleanly.
- [ ] **Step 2: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` to confirm RED failure**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v253LivingGardenAndWildlife.test.ts`
  - Expected: FAIL (`OutdoorWorldGraph` not found).
- [ ] **Step 3: Implement `OutdoorWorldGraph.ts`, register `simConfig.ts` keys, and upgrade `OutdoorNavigationHelper.ts` + `types.ts`**
  - Update `LAWN_SQUIRREL_ESCAPE` so escape points sit flush inside the garden hedges strictly clear of `west_south_fence_border` and `front_east_wall_south` / `front_south_wall`.
  - Upgrade `glideOutdoorAroundHouse` to steer via `computeNextOutdoorSteerPoint(..., mode, ignoreObstacleId)` with optional `mode: OutdoorNavMode = 'ground'`.
  - Upgrade `stepOutdoorActivityRun` so squirrels advance via `computeNextOutdoorSteerPoint(..., 'ground')` and `enforcePreySafeGap` calls `clampPointClearOfGroundObstacles`, while birds hop ground-aware on clear lawn and arc over `y >= 1.45m` whenever flying across a fence/wall!
- [ ] **Step 4: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` and `tests/activities.test.ts` to confirm GREEN**
- [ ] **Step 5: Commit Task 1** (`feat(v2.53): add unified OutdoorWorldGraph and fence-aware wildlife navigation`)

---

### Task 2: Ambient British Feeder Birds (`Robin`, `Blue Tit`, `Blackbird`) in `GardenEnvironment`

**Files:**
- Modify: `src/render/models/gardenLife.ts`
- Modify: `src/render/GardenEnvironment.ts`
- Test: `tests/v253LivingGardenAndWildlife.test.ts`

**Interfaces:**
- Consumes: `FEEDER_PERCH_SPOTS`, `segmentCrossesAnyFenceOrWall` from `OutdoorWorldGraph.ts`
- Produces in `src/render/models/gardenLife.ts`:
  - `export type GardenBirdSpecies = 'robin' | 'blue_tit' | 'blackbird';`
  - `export function buildGardenBirdMesh(species?: GardenBirdSpecies): THREE.Group` (default `'robin'`, `0` PointLights)
- Produces in `src/render/GardenEnvironment.ts`:
  - `GardenStats` extended with `feederBirdCount: number`, `feederBirdsFeeding: number`, `feederBirdSpecies: GardenBirdSpecies[]`
  - `getFeederBirdSnapshot(): ReadonlyArray<{ species: GardenBirdSpecies; phase: 'away' | 'flying_in' | 'feeding' | 'flying_out'; pos: { x: number; y: number; z: number }; feederName: string }>`

- [ ] **Step 1: Write failing Task 2 test in `tests/v253LivingGardenAndWildlife.test.ts`**
  - Assert `buildGardenBirdMesh('robin')`, `buildGardenBirdMesh('blue_tit')`, `buildGardenBirdMesh('blackbird')` produce distinct named groups with wing pivots (`BirdWingL`, `BirdWingR`) and `0` `PointLight`s.
  - Assert `DollhouseScene` with `GardenEnvironment` keeps total `PointLight` count strictly `4`, includes `Ambient_Feeder_Birds_Flock` with all 3 British species, steps daytime clear weather until multiple birds reach `'feeding'` perched on `FEEDER_PERCH_SPOTS`, verifies EVERY flight frame crossing a fence stays at `y >= 1.35m` (above fences!), and verifies `night` / `rain` shelters birds cleanly (`feederBirdsFeeding === 0`).
- [ ] **Step 2: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` to confirm RED failure**
- [ ] **Step 3: Implement multi-species `buildGardenBirdMesh` and ambient 4-bird feeder flock in `GardenEnvironment.ts`**
  - Stagger initial timers so at least 1–2 birds are visibly perched or arriving on the Bird Table, Plum-Tree Feeder, and Shepherd's Crook within the first few seconds of daytime!
  - Animate pecking head/body dip during `'feeding'` and rapid wing flaps during `'flying_in'` / `'flying_out'`.
- [ ] **Step 4: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` and `tests/v238GardenAndSeasons.test.ts` to confirm GREEN**
- [ ] **Step 5: Commit Task 2** (`feat(v2.53): add ambient Robin, Blue Tit, and Blackbird feeder flock`)

---

### Task 3: Expanded Outdoor Pet Living — Patio Furniture Snoozing, Lawn Belly-Rolls & Billie/Rani Lawn Play

**Files:**
- Modify: `src/sim/activities/types.ts`
- Modify: `src/sim/activities/OutdoorNavigationHelper.ts`
- Modify: `src/sim/activities/DoorAndIntruderModule.ts`
- Test: `tests/v253LivingGardenAndWildlife.test.ts`

**Interfaces:**
- Consumes: `OUTDOOR_PATIO_SEATS`, `OutdoorSeatId`, `computeNextOutdoorSteerPoint` from `OutdoorWorldGraph.ts`
- Produces in `src/sim/activities/types.ts`:
  - `OutdoorCatActivity = 'chase_bird' | 'chase_squirrel' | 'grass_poo' | 'lawn_roll' | 'patio_snooze'`
  - `OutdoorSubPhase` extended with `'to_lawn_roll' | 'lawn_rolling' | 'to_patio_seat' | 'patio_hopping_up' | 'patio_sitting' | 'patio_snoozing' | 'patio_hopping_down'`
  - `ActivityState.outdoorSeatOccupancy: Map<OutdoorSeatId, string>`
  - `ActivityState.outdoorSeatReservations` helpers (`reserveOutdoorSeat`, `releaseOutdoorSeatFor`) on `OutdoorActivityHelper`
- Produces in `src/sim/activities/OutdoorNavigationHelper.ts`:
  - `reserveOutdoorSeat(agentId: string, preferredSeatId?: OutdoorSeatId): OutdoorPatioSeatSpec | null`
  - `releaseOutdoorSeatFor(agentId: string): void`

- [ ] **Step 1: Write failing Task 3 tests in `tests/v253LivingGardenAndWildlife.test.ts`**
  - Test 3A: Raja, Billie, Milo (via Cat Flap) AND Queen Rani (strictly via Back Door Service — NEVER Cat Flap!) each perform `lawn_roll` on open West Lawn with `catAction`/`miloAction === 'belly_roll'` and zero fence clipping, then return cleanly indoors.
  - Test 3B: All 4 pets can perform `patio_snooze` on West Patio sofa / rattan chair (`y >= 0.34`, `state === 'sitting'` then `'napping'`); two simultaneous outdoor pets (e.g., Billie + Raja) receive DIFFERENT seats in `outdoorSeatOccupancy` (zero stacking!), and interrupting/canceling mid-snooze releases `outdoorSeatOccupancy` immediately and returns pets cleanly indoors.
  - Test 3C: Milo can also chase a garden bird (`chase_bird`) cleanly when requested or randomly selected outdoors, while keeping squirrel catch-and-release intact.
- [ ] **Step 2: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` to confirm RED failure**
- [ ] **Step 3: Implement `lawn_roll`, `patio_snooze`, seat occupancy helpers, Milo bird chase support, and 2-pet concurrent Cat Flap autonomy (`catFlapTrips.size < 2`)**
  - Ensure Front Door Rani (`door === 'front'`) NEVER picks `patio_snooze` (since West Patio is at the back) and `createOutdoorActivityRun` checks `reserveOutdoorSeat` before committing to `patio_snooze` (falling back to `lawn_roll` if all 3 seats are full).
  - Ensure `releaseOutdoorCrittersFor` (or teardown paths in `DoorAndIntruderModule`) ALWAYS calls `releaseOutdoorSeatFor(pet.id)` and resets `catAction`/`miloAction = 'none'`.
- [ ] **Step 4: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` and `tests/activities.test.ts` to confirm GREEN**
- [ ] **Step 5: Commit Task 3** (`feat(v2.53): add patio furniture snoozing, lawn belly-rolls, and expanded outdoor pet play`)

---

### Task 4: `GardenLivingModule` — Kandy Back-Door Garden Smoke & Outdoor Raja+Milo Garden Chase

**Files:**
- Create: `src/sim/activities/GardenLivingModule.ts`
- Modify: `src/sim/activities/types.ts`
- Modify: `src/sim/HouseholdActivityDirector.ts`
- Modify: `src/sim/activities/DoorAndIntruderModule.ts`
- Modify: `src/sim/activities/KandyRoutinesModule.ts`
- Modify: `src/sim/activities/ArcadeAndReadingModule.ts`
- Modify: `src/sim/activities/MealAndKitchenModule.ts`
- Modify: `src/sim/activities/PetPranksAndMirrorModule.ts`
- Test: `tests/v253LivingGardenAndWildlife.test.ts`

**Interfaces:**
- Consumes: `OutdoorWorldGraph.ts`, `OutdoorActivityHelper` seat occupancy, `DOOR_SPECS.back`, `CAT_FLAP_*`, `AgentLeaseManager`
- Produces in `src/sim/activities/GardenLivingModule.ts`:
  - `triggerKandyGardenSmoke(grid, registry, props, agents, allAgents, callbacks, weather?, timeOfDay?, preferredSeatId?): boolean`
  - `updateKandyGardenSmoke(dt, grid, registry, props, agents, allAgents, autonomyEnabled, timeOfDay, weather, callbacks): void`
  - `teardownKandyGardenSmoke(agents, callbacks, grid?, allAgents?): void`
  - `triggerOutdoorRajaMiloChase(grid, agents, allAgents, callbacks, weather?, timeOfDay?, allowNapping?): boolean`
  - `updateOutdoorRajaMiloChase(dt, grid, agents, allAgents, autonomyEnabled, timeOfDay, weather, callbacks): void`
  - `teardownOutdoorRajaMiloChase(agents, callbacks): void`
- Produces in `src/sim/HouseholdActivityDirector.ts`:
  - Public getters: `isKandyGardenSmoking`, `kandyGardenSmokePhase`, `isOutdoorGardenChaseActive`, `outdoorGardenChasePhase`, `occupiedOutdoorSeatCount`
  - Public triggers: `triggerKandyGardenSmoke(...)`, `triggerOutdoorRajaMiloChase(...)`
  - Wired into `update(...)`, `cancelAll(...)`, `cancelInterruptibleRoutinesForAgent(...)`, `tidyForSetScene(...)`, `applyPostSceneGrace(...)`, `zeroAllAutoCooldowns(...)`, `getCooldownSnapshot(...)`

- [ ] **Step 1: Write failing Task 4 tests in `tests/v253LivingGardenAndWildlife.test.ts`**
  - Test 4A (Kandy Back-Door Garden Smoke): grabs cigarettes → opens/steps out/closes Back Door → walks obstacle-free to reserved West Patio seat (`patio_rattan_chair` / `patio_sofa_*`) → sits (`state === 'sitting'`, `isSmoking === true`, `smoke_lighter` SFX) watching outdoor pets play with warm remark → finishes full `smokeSec` → returns via Back Door, closes door, `isOutdoors === false`, releases seat & lease! Also verifies rain mid-smoke aborts cleanly back indoors, and Kandy + snoozing pet never share the same patio seat!
  - Test 4B (Back Door Coexistence with Queen Rani): when Kandy is seated smoking on the West Patio and Rani triggers Door Service (or Ginger Intruder raids), teardown cleanly brings Kandy back / releases seat without sticking Back Door open or stranding either actor!
  - Test 4C (Outdoor Raja + Milo Garden Chase): both exit Kitchen cat flap staggered → chase with role-swaps, leaps, and score banter on the enclosed West Garden Lawn with ZERO fence/wall/furniture segment intersections → return cleanly through the cat flap and release leases! Also verifies mid-chase rain abort when Raja is outside and Milo is still heading to the flap safely returns both indoors with zero orphaned leases!
- [ ] **Step 2: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts` to confirm RED failure**
- [ ] **Step 3: Implement `GardenLivingModule.ts` and integrate across `HouseholdActivityDirector` and sibling modules**
  - Add cross-routine guards (`gardenSmokePhase !== 'idle'`, `gardenChasePhase !== 'idle'`) cleanly across `KandyRoutinesModule`, `ArcadeAndReadingModule`, `MealAndKitchenModule`, `PetPranksAndMirrorModule`, and `DoorAndIntruderModule` (`preemptKandyCasualForDoor`, `GingerIntruder` refugee check).
  - Never close Back Door on `GardenLivingModule` if `DoorAndIntruderModule` is actively holding Back Door open (`doorPhase` in `opening_out`/`rani_stepping_out`/`opening_in`/`rani_stepping_in` with `activeDoor === 'back'`).
- [ ] **Step 4: Run Vitest on `tests/v253LivingGardenAndWildlife.test.ts`, `tests/activities.test.ts`, and `tests/v249FourDirectorSoak.test.ts` to confirm GREEN**
- [ ] **Step 5: Commit Task 4** (`feat(v2.53): add Kandy Back-Door Garden Smoke and Outdoor Raja+Milo Garden Chase`)

---

### Task 5: UI Right-Click Pill Menus, 3D Patio & Door Clicks, SIM Studio, Replay Parity, Version Bump (`V2.53`) & Docs

**Files:**
- Modify: `src/render/models/westGardenStructure.ts` (name `West_Patio_Rattan_Armchair` + tag clickable `userData.westPatioSeat` on sofa & rattan chair!)
- Modify: `src/app/CharacterPillActions.ts`
- Modify: `src/app/WorldInteractionController.ts`
- Modify: `src/ui/SimStudioController.ts`
- Modify: `src/app/TestHarnessRunner.ts`
- Modify: `src/data/priorityRulesData.ts`
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`
- Modify: `src/guideMain.ts`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`
- Test: `tests/v253LivingGardenAndWildlife.test.ts`, `tests/v250ControllersDom.test.ts`

**Interfaces:**
- Consumes: `triggerKandyGardenSmoke`, `triggerOutdoorRajaMiloChase`, `triggerCatFlapTrip(..., 'lawn_roll' | 'patio_snooze')`, `triggerRaniDoorService(..., 'back', 'lawn_roll' | 'patio_snooze')`
- Produces:
  - Right-click pill actions for all 5 characters (`kandy:garden_smoke`, `rani:lawn_roll`, `rani:patio_snooze`, `raja:garden_chase`, `raja:lawn_roll`, `raja:patio_snooze`, `billie:lawn_roll`, `billie:patio_snooze`, `milo:garden_chase`, `milo:lawn_roll`, `milo:patio_snooze`)
  - 3D clickable West Patio Sofa & Rattan Chair menu + Kitchen Back Door Garden Smoke action
  - Version **`V2.53`** (`2.53.0`) across all 5 version files + `24` Living Household Routines on `guide.html`

- [ ] **Step 1: Add Task 5 tests to `tests/v253LivingGardenAndWildlife.test.ts`**
  - Verify all new right-click pill menu actions exist for Kandy, Rani, Raja, Billie, and Milo and execute/queue cleanly.
  - Verify `ReplayRecorder` round-trips Kandy sitting/smoking outdoors on the West Patio (`isSmoking`, `state === 'sitting'`, `position.y >= 0.34`, `backDoorOpen`) and pets snoozing/rolling outdoors (`state === 'napping'`, `catAction === 'belly_roll'`).
  - Verify `APP_VERSION === 'V2.53'` and `PRIORITY_RULES_MATRIX` contains rows for Garden Smoke & Outdoor Raja+Milo Chase.
- [ ] **Step 2: Wire UI menus, 3D patio furniture/door clicks, SIM Studio controls + Test Harness triggers, `V2.53` version labels, `guideMain.ts`, `PROJECT_BIBLE.md`, and `BEHAVIORS_AND_SCENES.md`**
- [ ] **Step 3: Run full sequential verification gate (`tsc --noEmit`, `vitest run` across all 30 suites, `vite build`)**
- [ ] **Step 4: Commit Task 5** (`feat(v2.53): wire garden menus, 3D patio clicks, SIM Studio, V2.53 version & docs`)
- [ ] **Step 5: Fresh Pro Whole-Branch Code Review (`v2.52..HEAD`), TDD Fix Pass, Live Browser Visual QA (`http://127.0.0.1:5200/` & `/guide.html`), Annotated Tag `v2.53` & Push to `origin`**
