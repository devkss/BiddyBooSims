# Milestone 2 (`V2.51`) — Living Room 2-Player Arcade Machine, White & Oak Bookshelf & Resumable Reading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (user-selected Native inline execution) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 2-Player Retro Arcade Machine (blank matte CRT screen; 1P/2P human play with high-score cheers & moans) and a tall White & Natural Oak Bookshelf (stocked with Comics, IT Manuals, and Sport Books) cleanly along the Living Room East Wall (`x = 24, z = 3..5`, zero existing furniture moved), plus full 3D dual-rig animations, Coffee Table parked-book VFX, and resumable reading when interrupted.

**Architecture:** Build modular procedural 3D meshes in `src/render/models/arcadeAndBookshelf.ts`, register `arcade_machine` (`2×1`, `rotation: 90` at `x=24, z=3`) and `white_oak_bookshelf` (`1×1`, `rotation: 90` at `x=24, z=5`) in `livingRoomObjects.ts`, `initialPlacements.ts`, `FurnitureMesh.ts`, and `LayoutStorage.ts` (additive migrations); add `ArcadeAndReadingModule.ts` inside `src/sim/activities/` orchestrated by `HouseholdActivityDirector` under `AgentLeaseManager` with durable `pausedReading` resume state; mount open 3D books + arcade/reading animations on both `HumanoidGlbAdapter` and `CharacterRig`; and wire 3D click menus, Kandy's right-click character pill menu, SIM Studio controls, and `TestHarnessRunner`.

**Tech Stack:** TypeScript 5.7, Three.js 0.174, Vite 6, Vitest 3 (`node` + `happy-dom`), `AgentLeaseManager`, `ManualActionQueue`, `DollhouseVfxController`.

**Spec:** `Docs/superpowers/specs/2026-12-15-v250-v253-living-house-expansion-design.md`

## Global Constraints
- **Zero existing furniture moved**: `arcade_machine_1` sits at `(floor: 0, x: 24, z: 3, rotation: 90)` occupying `(24, 3..4)`, and `white_oak_bookshelf_1` sits at `(floor: 0, x: 24, z: 5, rotation: 90)` occupying `(24, 5)` — strictly between the Front Door (`z = 1..2`) and `striped_yellow_chair_1` (`z = 6`).
- **Blank matte CRT screen** on the arcade machine (no emissive screen graphics yet; reserved for future TV/Monitor/Arcade screen pass).
- **Fixed 4-PointLight GPU budget**: Zero new `PointLight`s in either mesh or VFX.
- **Dual-rig parity**: Held books (`comic_book`, `it_manual`, `sport_book`) and poses (`play_arcade`, `arcade_cheer`, `arcade_moan`, `read_book` with periodic page flip) work cleanly on both `HumanoidGlbAdapter` and `CharacterRig`.
- **Save & soak safety**: `LayoutStorage` additive migrations cleanly inject both items for existing `localStorage` users with zero tile overlap; 180s deterministic 4-director soak test stays green with zero NaN, zero floor burial, and zero orphaned leases.

## Review Focus
1. **East Wall Zero-Collision Placement & Migration**: Verify `arcade_machine_1` (`24, 3..4`) and `white_oak_bookshelf_1` (`24, 5`) have zero tile collisions with Front Door (`z = 1..2`), `striped_yellow_chair_1` (`24, 6`), `mjolnir_filing_cabinet_1` (`22..23, 0`), and all approach tiles `(23, 3..5)` are open walkable tiles on fresh loads AND migrated legacy layouts (pinned in Task 1 tests).
2. **1-Player & 2-Player Arcade Slot Coordination**: Support both solo 1P Kandy AND 2P side-by-side human play (`play_arcade_p1` + `play_arcade_p2`) with high-score cheer vs. game-over moan outcomes, dynamic speed/tempo timeout scaling, and safe teardown releasing BOTH players' leases cleanly (pinned in Task 2 tests).
3. **Resumable Reading & Coffee Table Parked Book Lifecycle**: When Kandy is interrupted mid-reading (e.g. Queen Rani Door Service, Ginger Intruder raid, or Toilet/Set Scene), he parks his open book visibly on `rustic_iron_coffee_table` (`setParkedBookVFX`), saves `pausedReading`, handles the interruption, then automatically walks back to the table, picks the book up, sits down, and finishes reading the remaining duration before returning the book to the bookshelf. Manual player commands (`cancelInterruptibleRoutinesForAgent`) or `cancelAll` clear `pausedReading` & parked VFX cleanly so the player is never hijacked back to reading (pinned in Task 3 tests).
4. **Dual-Rig & Replay Visual Integrity**: Both 3D GLB (`HumanoidGlbAdapter`) and Classic (`CharacterRig`) rigs support all 3 book genres and all 4 new `KandyRoutineAction` poses without NaN or throwing; parked Coffee Table book hides cleanly on `cancelAll` / Build Mode / replay transitions (pinned in Task 4 tests).
5. **Menu, Queue & SIM Studio Parity**: Clicking Arcade Machine or Bookshelf in 3D, right-clicking Kandy's character pill, and clicking SIM Studio's `▶` buttons for `arcadeGame` and `readingBook` all respect Replay/Build guards and `ManualActionQueue` preconditions with zero silent drops (pinned in Task 4 tests).

---

### Task 1: East Wall 3D Furniture Models, Catalog Entries, Initial Placements & Layout Migrations

**Files:**
- Create: `src/render/models/arcadeAndBookshelf.ts` (`buildArcadeMachineMesh`, `buildWhiteOakBookshelfMesh`, `buildOpenBookMesh`)
- Modify: `src/config/catalog/livingRoomObjects.ts` (`arcade_machine`, `white_oak_bookshelf`)
- Modify: `src/config/catalog/initialPlacements.ts` (`arcade_machine_1` at `24,3 rot 90`; `white_oak_bookshelf_1` at `24,5 rot 90`)
- Modify: `src/sim/LayoutStorage.ts` (`v2.51_arcade_machine`, `v2.51_white_oak_bookshelf` additive migrations)
- Modify: `src/render/FurnitureMesh.ts` (dispatch `arcade_machine` & `white_oak_bookshelf`)
- Modify: `src/ui/HudController.ts` (add `arcade_machine` & `white_oak_bookshelf` to `featuredOrder`)
- Create: `tests/v251ArcadeBookshelfReading.test.ts`

- [ ] **Step 1: Write failing Task 1 tests in `tests/v251ArcadeBookshelfReading.test.ts`**
  - Verify `OBJECT_CATALOG.arcade_machine` (`2×1`, 2 human slots `play_arcade_p1` & `play_arcade_p2`) and `OBJECT_CATALOG.white_oak_bookshelf` (`1×1`, 3 book slots) exist.
  - Verify default `WorldRegistry` places `arcade_machine_1` at `(0, 24, 3, rot 90)` occupying `(24,3)` & `(24,4)` and `white_oak_bookshelf_1` at `(0, 24, 5, rot 90)` occupying `(24,5)` with ZERO existing furniture moved (`striped_yellow_chair_1` still at `24,6`) and walkable approach tiles `(23,3)`, `(23,4)`, `(23,5)`.
  - Verify `LayoutStorage` migration injects both items cleanly onto a legacy saved layout without overlapping existing furniture.
  - Verify `buildStylizedFurnitureMesh('arcade_machine', 2, 1)` and `buildStylizedFurnitureMesh('white_oak_bookshelf', 1, 1)` build valid non-empty 3D groups with **0 `PointLight`s** and a blank matte CRT screen mesh (`emissiveIntensity === 0`).
- [ ] **Step 2: Run test to verify RED**
- [ ] **Step 3: Implement `arcadeAndBookshelf.ts`, catalog, placements, `LayoutStorage`, `FurnitureMesh`, `HudController`**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 1**

---

### Task 2: 2-Player Arcade Machine Routine & Config/SFX (`ArcadeAndReadingModule` Part 1)

**Files:**
- Modify: `src/config/simConfig.ts` (add `'arcadeGame'` & `'readingBook'` to `RoutineKey`, `arcadePlaySec: 14`, `readingSec: 22` to `RoutineDurationConfig`, bump to `version: 3` or keep clean v2 defaults for new keys via `readNum`/`readRoutine`)
- Modify: `src/audio/SoundEngine.ts` (add procedural `'arcade_beep'`, `'arcade_cheer'`, `'arcade_moan'`, `'book_page_flip'`)
- Modify: `src/render/CharacterRig.ts` (extend `CarriedPropKind` with `'comic_book' | 'it_manual' | 'sport_book'`, extend `KandyRoutineAction` with `'play_arcade' | 'arcade_cheer' | 'arcade_moan' | 'read_book'`)
- Create: `src/sim/activities/ArcadeAndReadingModule.ts` (Arcade state machine supporting 1P solo & 2P co-op/vs + high-score cheer/moan finale)
- Modify: `src/sim/activities/types.ts` (add `BookGenre`, `ArcadeGamePhase`, `ReadingBookPhase`, `PausedReadingState`, `setParkedBookVFX` callback, state fields, `ActivityHost` hooks)
- Modify: `src/sim/HouseholdActivityDirector.ts` (wire `ArcadeAndReadingModule` into `update`, `cancelAll`, `tidyForSetScene`, `cancelInterruptibleRoutinesForAgent`, triggers & getters)
- Test: `tests/v251ArcadeBookshelfReading.test.ts`

- [ ] **Step 1: Write failing Task 2 tests**
  - Test 2A: Solo 1P Kandy arcade session walks to `arcade_machine`, plays (`kandyAction === 'play_arcade'`), hits deterministic high-score cheer (`arcade_cheer` + celebratory bubble + `arcade_cheer` SFX) AND game-over moan (`arcade_moan` + groan bubble + `arcade_moan` SFX), then finishes cleanly and releases lease.
  - Test 2B: 2-Player arcade session with Kandy + a 2nd human (`max` from `CAST_REGISTRY`) puts both players side-by-side at `play_arcade_p1` & `play_arcade_p2`, runs synchronized gameplay & finale reactions, and releases BOTH leases cleanly (including mid-game preemption).
- [ ] **Step 2: Verify RED**
- [ ] **Step 3: Implement `simConfig`, `SoundEngine`, `ArcadeAndReadingModule` (Arcade), `types.ts`, `HouseholdActivityDirector.ts`**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 2**

---

### Task 3: Resumable Reading Routine & Coffee Table Parked Book Interruption Flow (`ArcadeAndReadingModule` Part 2)

**Files:**
- Modify: `src/sim/activities/ArcadeAndReadingModule.ts` (full reading flow: pick genre at bookshelf → sit on sofa/chair → read with periodic page flips every ~3.8s → return book to bookshelf; PLUS pause-on-interruption parking book visibly on Coffee Table & auto-resuming once interruption clears!)
- Modify: `src/sim/activities/DoorAndIntruderModule.ts` (when Rani Door Service or Ginger Intruder preempts Kandy's reading lease, pause-and-park book cleanly via `onPreempt` instead of discarding it!)
- Modify: `src/sim/activities/KandyRoutinesModule.ts` (when Kandy Toilet preempts reading, pause-and-park cleanly!)
- Modify: `src/sim/HouseholdActivityDirector.ts` (distinguish organic interruption pause vs. manual override / `cancelAll` full clear; pass `setParkedBookVFX` cleanly)
- Test: `tests/v251ArcadeBookshelfReading.test.ts`

- [ ] **Step 1: Write failing Task 3 tests**
  - Test 3A: Full reading cycle for all 3 genres (`comic_book`, `it_manual`, `sport_book`): walks to bookshelf, picks up book (`carriedItem === genre`), sits on sofa/chair, reads (`kandyAction === 'read_book'`), triggers multiple `book_page_flip` SFX events, returns book to bookshelf, finishes cleanly with lease released.
  - Test 3B (Interruption & Resume — Rani Door Service): Kandy starts reading a Comic Book on the sofa → Queen Rani triggers Front Door Service → Kandy parks the Comic Book visibly on the Coffee Table (`setParkedBookVFX('comic_book', ...)`) and opens the door for Rani → once Rani finishes and Kandy is free, Kandy walks back to the Coffee Table, picks up his Comic Book (`setParkedBookVFX(null)`), sits back down, resumes reading the remaining time, and returns the book to the bookshelf!
  - Test 3C (Manual Override & `cancelAll`): `cancelAll` or explicit manual override (`cancelInterruptibleRoutinesForAgent('kandy')`) clears `pausedReading` and hides the parked Coffee Table book cleanly without looping Kandy back to reading.
- [ ] **Step 2: Verify RED**
- [ ] **Step 3: Implement Resumable Reading in `ArcadeAndReadingModule.ts` & wire interruption hooks**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 3**

---

### Task 4: Dual-Rig 3D Held Books & Animations, Coffee Table Parked Book VFX, 3D Click & Pill Menus, SIM Studio & Harness

**Files:**
- Modify: `src/render/HumanoidGlbAdapter.ts` (mount 3D held open books with animated turning page + `'play_arcade'`, `'arcade_cheer'`, `'arcade_moan'`, `'read_book'` poses!)
- Modify: `src/render/CharacterRig.ts` (Classic rig parity for all 3 held books & all 4 poses + `HumanoidGlbAdapter` passthrough)
- Modify: `src/render/vfx/DollhouseVfxController.ts` & `src/render/DollhouseScene.ts` (add `setParkedBookVFX` for Coffee Table open book!)
- Modify: `src/app/WorldInteractionController.ts` (3D click menus for `arcade_machine` & `white_oak_bookshelf`, routed through `ManualActionQueue`)
- Modify: `src/app/CharacterPillActions.ts` (add `🕹️ Play Arcade Machine` & `📚 Read a Book` to Kandy's right-click character pill menu)
- Modify: `src/ui/SimStudioController.ts` & `src/app/TestHarnessRunner.ts` (add `arcadeGame` & `readingBook` routine controls, `arcadePlaySec` & `readingSec` duration sliders, and `triggerRoutineNow` cases)
- Modify: `src/main.ts` (wire `setParkedBookVFX` in `activityCallbacks`)
- Modify: `src/data/priorityRulesData.ts` (add Arcade & Resumable Reading rules + Master Matrix rows)
- Test: `tests/v251ArcadeBookshelfReading.test.ts` + `tests/v250ControllersDom.test.ts` + `tests/v236AdminAndRules.test.ts`

- [ ] **Step 1: Write failing Task 4 tests (rig parity, Coffee Table parked book VFX, Kandy pill menu items, SIM Studio `▶` triggers)**
- [ ] **Step 2: Verify RED**
- [ ] **Step 3: Implement dual-rig books/animations, VFX, menus, SIM Studio, Harness, and rules data**
- [ ] **Step 4: Verify GREEN (`vitest` + `tsc --noEmit`) and commit Task 4**

---

### Task 5: Version Bump (`V2.51`), Docs/Guide Sync, Full Verification, Fresh Pro Code Review, Live Browser QA & Tag `v2.51`

- [ ] **Step 1**: Bump `V2.50` → `V2.51` (`2.51.0`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `src/guideMain.ts`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md` (`20` living routines, `44` furnishings).
- [ ] **Step 2**: Run sequential `tsc --noEmit` → full `vitest run` → `vite build`, commit release bump.
- [ ] **Step 3**: Dispatch ONE fresh Pro whole-branch code reviewer (`v2.50..HEAD`), fix any Critical/Important findings via strict TDD, re-verify sequentially.
- [ ] **Step 4**: Restart fresh Vite dev server on `http://127.0.0.1:5200/` and run Live Browser Visual & Functional QA verifying the new East Wall Arcade Machine & White/Oak Bookshelf in 3D, blank matte CRT screen, right-clicking Kandy's pill to launch Arcade & Reading, `guide.html` `V2.51`, 0 console/page errors, and inspect host-verified screenshots via `read_file`.
- [ ] **Step 5**: Tag `v2.51` and `git push origin main v2.51`.
