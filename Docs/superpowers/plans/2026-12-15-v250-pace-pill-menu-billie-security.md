# Milestone 1 (`V2.50`) — Calmer Pace, Right-Click Character Pill Menu & Billie's Security Walk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (user-selected Native inline execution) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Calm down household movement/napping/break pacing, add a right-click (and mobile long-press) behaviour menu on the bottom character pills that queues commands into `ManualActionQueue`, and add Billie's regular room-by-room & garden Security Walk with live knocked-prop and bathroom TP callouts.

**Architecture:** Tune canonical pacing defaults in `simConfig.ts` (with clean v2 default-preset migration) and `CharacterAgent.ts` (longer cat/Milo naps + calmer pauses); add a focused `BillieSecurityWalkModule.ts` inside `src/sim/activities/` orchestrated by `HouseholdActivityDirector` under `AgentLeaseManager`; and add a data-driven `CharacterPillMenu.ts` builder wired into `HudController` (`contextmenu` + mobile long-press + click-off dismiss) and `WorldInteractionController` (`ManualActionQueue` submission).

**Tech Stack:** TypeScript 5.7, Three.js 0.174, Vite 6, Vitest 3 (`node` + `happy-dom`), `AgentLeaseManager`, `ManualActionQueue`.

**Spec:** `docs/superpowers/specs/2026-12-15-v250-v253-living-house-expansion-design.md`

## Global Constraints
- Zero new `PointLight`s; zero bundle regressions (`ClassicCharacterBuilders`, `AdminModalController`, `SimStudioController`, `TestHarnessRunner` stay code-split).
- Preserve all existing priority tiers (`LOCK_PRIORITY`, Tier 1 uninterruptible locks, Tier 3 manual queue non-starvation via `isAgentReservedForManual`).
- Desktop left-click on bottom character pills stays 100% identical (selects active character); right-click opens the behaviour menu and clicking anywhere outside or pressing `Escape` closes it.
- All new defaults remain live-tuneable in Admin SIM Studio (`simConfig.ts`).
- Sequential verification gates: `tsc --noEmit` → `vitest run` → `vite build` → fresh Pro whole-branch review → fresh Vite live browser QA → annotated tag `v2.50` & push to `origin`.

## Review Focus
1. **Stale `localStorage` SIM Config (`version: 1`)**: Returning users with `activePreset: 'default'` saved under old `10s` smoke / `5s` coffee must auto-upgrade to `V2.50` calm defaults (`18s` / `12s`), whereas users with `activePreset: 'custom'` must keep their custom values intact (pinned in Task 1 tests).
2. **Hard Timeouts on Longer Kandy Breaks**: Extending `smokeSec` (`18s`) and `coffeeSipSec` (`12s`) must scale `smokeHardTimeout` and `coffeeHardTimeout` dynamically so Kandy never aborts mid-smoke or mid-coffee even when `actionTempo` is lowered (pinned in Task 1 tests).
3. **Billie Security Walk Interruption Safety**: If Ginger Intruder invades or a Set Scene starts while Billie is mid-patrol (including mid-stairs or outdoors on the patio/lawn!), `teardownSecurityWalk` must cleanly release Billie's lease via `releaseScriptSafely()`, turn off `isSecurityMode`, and ground/return Billie safely with zero wall/floor glitches (pinned in Task 2 tests).
4. **Rain/Night & Blocked-Room Resilience during Security Walk**: During rain or night, Billie skips the outdoor garden perimeter leg gracefully and completes the indoor patrol without getting stuck at the Back Door (pinned in Task 2 tests).
5. **Pill Menu Dismissal, Duplicate Prevention & Replay/Build Guards**: Right-clicking a pill during Replay Mode or Build Mode shows a helpful toast instead of mutating paused state; clicking outside `#object-menu` closes it cleanly; touch long-press (`450ms`) opens the menu without firing a spurious tap-select afterward (pinned in Task 3 `happy-dom` tests).

---

### Task 1: Calmer Household Pace (`simConfig`, `CharacterAgent`, `KandyRoutinesModule`)

**Files:**
- Modify: `src/config/simConfig.ts`
- Modify: `src/sim/CharacterAgent.ts`
- Modify: `src/sim/activities/KandyRoutinesModule.ts`
- Modify: `tests/activities.test.ts` (update pinned 10s smoke / 5s coffee assertions to match new canonical defaults)
- Create: `tests/v250PaceMenuBillie.test.ts`

**Interfaces:**
- Produces:
  - `RoutineKey` gains `'billieSecurityWalk'` (`cooldownSec: 68`)
  - `createDefaultSimConfig()`: `version: 2`, `durations.smokeSec: 18.0`, `durations.coffeeSipSec: 12.0`, `routines.billieSecurityWalk: { enabled: true, cooldownSec: 68 }`
  - `sanitizeSimConfig(raw)`: upgrades `version < 2 && activePreset === 'default'` to v2 calm defaults while preserving `activePreset === 'custom'` overrides.
  - `CharacterAgent` calmer pacing helpers:
    - `nextIdlePauseDuration()`: `high` `2.2..4.6s`, `normal` `4.5..8.5s`, `chill` `6.5..11.5s`
    - `nextActivityDuration(isNap = false)`: standard `high` `5.2..9.0s`, `normal` `8.5..14.5s`, `chill` `11.0..18.5s`; when `isNap === true`, cats get `1.85×` (~`20..34s` chill / `10..17s` high) and Milo on `milo_blanket` gets `2.0×` (~`11..18s` daytime, `2.6×` night).
    - `pickAutonomousGoal`: raises `useObjectChance` (`high: 0.62`, `normal: 0.68`, `chill: 0.78`), adds daytime cat nap preference (`0.42` chance to pick an unoccupied `nap` slot when available), and adds Milo daytime `milo_blanket` nap preference (`0.34` chance when `milo_blanket` nap slot is free).

- [ ] **Step 1: Write failing Task 1 tests in `tests/v250PaceMenuBillie.test.ts`**
  - Assert `createDefaultSimConfig().durations.smokeSec === 18`, `coffeeSipSec === 12`, `routines.billieSecurityWalk.enabled === true`.
  - Assert `sanitizeSimConfig({ version: 1, activePreset: 'default', durations: { smokeSec: 10, coffeeSipSec: 5 } })` upgrades to `smokeSec === 18, coffeeSipSec === 12`, while `sanitizeSimConfig({ version: 1, activePreset: 'custom', durations: { smokeSec: 9, coffeeSipSec: 6 } })` preserves `smokeSec === 9, coffeeSipSec === 6`.
  - Assert `KandyRoutinesModule` smoke break lasts `~18s` (`350..370` ticks at `0.05s`) and coffee sipping lasts `~12s` (`11.8..12.3s`) without premature hard-timeout abort (even at `actionTempo: 0.75`).
  - Assert seeded cat (`rani`/`billie`/`raja`) and Milo daytime autonomy selects naps significantly more often and stays napping longer than previous frenetic pacing.

- [ ] **Step 2: Run test to verify RED**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v250PaceMenuBillie.test.ts`
  - Expected: FAIL (`smokeSec` is `10`, `coffeeSipSec` is `5`, `billieSecurityWalk` undefined).

- [ ] **Step 3: Implement calm pace updates in `simConfig.ts`, `CharacterAgent.ts`, `KandyRoutinesModule.ts`, and update pinned default assertions in `tests/activities.test.ts`**
  - Scale `smokeHardTimeout = Math.max(28, smokeDur + 16)` in `KandyRoutinesModule.ts` (`to_cigs`, `to_seat`, `smoking`).
  - Scale `coffeeHardTimeout = Math.max(36, sipDur + 28)` in `KandyRoutinesModule.ts` (`triggerKandyCoffeeRoutine` and `drinking` entry).
  - Add `billieSecurityWalk` to `simConfig.ts` (`SIM_PRESETS` + `SIM_STUDIO` slider metadata if listed in `SimStudioController.ts`).

- [ ] **Step 4: Run tests and type-check to verify GREEN**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v250PaceMenuBillie.test.ts tests/activities.test.ts tests/v237SimStudioAndHarness.test.ts`
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`
  - Expected: PASS, 0 TS errors.

- [ ] **Step 5: Commit Task 1**
  - Commit message: `feat(sim): calm household pacing, longer cat/Milo naps, and extended Kandy breaks`

---

### Task 2: Billie's Regular Security Walk (Indoor Rooms & Garden Perimeter)

**Files:**
- Create: `src/sim/activities/BillieSecurityWalkModule.ts`
- Modify: `src/sim/activities/types.ts` (add `BillieSecurityWalkPhase` + state fields + cooldown on `ActivityState` + `ActivityHost` hook if needed)
- Modify: `src/sim/HouseholdActivityDirector.ts` (wire `BillieSecurityWalkModule` into `update`, `cancelAll`, `tidyForSetScene`, `cancelInterruptibleRoutinesForAgent`, `triggerBillieSecurityWalk`, `isBillieSecurityWalkActive`, `billieSecurityWalkPhase`)
- Modify: `src/data/priorityRulesData.ts` (add Billie Security Walk entry to Billie's card + Master Matrix)
- Test: `tests/v250PaceMenuBillie.test.ts`

**Interfaces:**
- Consumes: `AgentLeaseManager` (`LOCK_PRIORITY.casual`, `ownerId: 'billie_security_walk'`), `TabletopPropManager.getKnocked()` + `getParentObject(...)`, `ActivityState.rajaTpMessAmount`, `glideOutdoorAroundHouse` / `CAT_FLAP_*` from `OutdoorNavigationHelper.ts`, `isAgentReservedForManual`.
- Produces:
  - `HouseholdActivityDirector.triggerBillieSecurityWalk(grid, registry, props, agents, allAgents, callbacks, weather?, timeOfDay?): boolean`
  - `HouseholdActivityDirector.isBillieSecurityWalkActive: boolean`
  - `HouseholdActivityDirector.billieSecurityWalkPhase: BillieSecurityWalkPhase`
  - `BillieSecurityWalkModule.teardownSecurityWalk(agents, callbacks, grid?): void`

**Patrol Checkpoints & Inspection Logic:**
- Indoor legs (always run): `Kitchen (5,5)` → `Living Room (17,5)` → `Upstairs Landing / Bedroom 1 (19,3)` → `Bathroom (3,4)` → return downstairs.
- Outdoor leg (appended when `weather === 'clear' && timeOfDay !== 'night'`): step out Back Door cat flap (`setCatFlapOpen(-1)`), patrol `Back Patio / West Lawn (-4.2, 3.2)` → `South-East / Front Verge (13.4, 2.2)` via `glideOutdoorAroundHouse` → return smoothly through Back Door cat flap (`setCatFlapOpen(1)`), back inside Kitchen.
- At each indoor room checkpoint (`1.6s` scan pause):
  1. Check `props.getKnocked()` mapped to room via `getRoomAtTile`: if any prop is knocked in that room, remark gruffly naming it (`"HMPH! Something's been knocked off in the Living Room... Raja!! 🛡️"`).
  2. In `'bathroom'`, if `state.rajaTpMessAmount > 0.05`, remark (`"SECURITY ALERT: Bathroom loo roll shredded everywhere! Suspect: Raja! 🧻🛡️"`).
  3. Otherwise emit crisp clear report (`"Kitchen clear — bowls secure. 🛡️"`, `"Living Room clear. All quiet on patrol. 🛡️"`, `"Upstairs bedroom clear. 🛡️"`, `"Bathroom clear — loo roll intact. 🛡️"`).
- Outdoor leg emits garden perimeter report (`"Garden perimeter clear — no ginger trespassers! 🛡️"`).
- Preemption: `onPreempt` calls `teardownSecurityWalk`, which closes cat flap if needed, grounds Billie safely indoors if preempted mid-patrol, resets `isSecurityMode = false`, and releases lease via `releaseScriptSafely()`.

- [ ] **Step 1: Write failing Task 2 tests in `tests/v250PaceMenuBillie.test.ts`**
  - Test A (Clear house + clear daytime weather): Billie patrols indoor rooms AND exits via cat flap onto garden perimeter, emits `"clear"` / `"secure"` remarks, returns indoors cleanly, releases lease (`!leases.hasLease(billie)`).
  - Test B (Knocked prop in Living Room + Raja TP mess in Bathroom): Billie specifically remarks on the knocked Living Room item AND the shredded Bathroom loo roll during her walk.
  - Test C (Rain / Night): Billie skips the outdoor garden leg cleanly and finishes indoor patrol without opening the cat flap.
  - Test D (Preemption mid-patrol by Ginger Intruder or Set Scene): `teardownSecurityWalk` releases Billie safely with zero floor burial or stuck `isOutdoors` / `inScriptOverride`.

- [ ] **Step 2: Run test to verify RED**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v250PaceMenuBillie.test.ts`
  - Expected: FAIL (`triggerBillieSecurityWalk is not a function`).

- [ ] **Step 3: Implement `BillieSecurityWalkModule.ts`, wire into `types.ts`, `HouseholdActivityDirector.ts`, and `priorityRulesData.ts`**

- [ ] **Step 4: Run tests & `tsc --noEmit` to verify GREEN**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v250PaceMenuBillie.test.ts tests/v248LeasesReplayStorage.test.ts tests/v249FourDirectorSoak.test.ts`
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`
  - Expected: PASS, 0 TS errors.

- [ ] **Step 5: Commit Task 2**
  - Commit message: `feat(sim): add Billie room-by-room and garden Security Walk patrol`

---

### Task 3: Right-Click Character Pill Behaviour Menu (Desktop + Mobile Long-Press)

**Files:**
- Create: `src/app/CharacterPillActions.ts` (pure, testable per-character behaviour catalog builder mapping each cast member's actions cleanly to `ManualActionQueue` submissions!)
- Modify: `src/ui/HudController.ts` (add `onCharacterPillContextMenu?: (agentId, x, y) => void`, bind `contextmenu` + `450ms` touch long-press on `[data-select-agent]` pills, add global outside-click dismissal for `#object-menu`!)
- Modify: `src/app/WorldInteractionController.ts` (expose `openCharacterPillMenu(agentId, screenX, screenY)` reusing `submitManualAction` + `hud.showActionMenu`)
- Modify: `src/main.ts` (wire `onCharacterPillContextMenu` between `HudController` and `WorldInteractionController`)
- Modify: `index.html` (add subtle tooltip hint `Right-click for behaviours` on character pills)
- Create/Extend: `tests/v250ControllersDom.test.ts` (`// @vitest-environment happy-dom`)

**Interfaces:**
- Produces:
  - `CharacterPillActionItem = { id: string; label: string; onClick: () => void; disabled?: boolean }`
  - `buildCharacterPillActions(agentId: HouseholdCharacterId, deps: CharacterPillActionDeps): { title: string; actions: CharacterPillActionItem[] }`
  - `HudHandlers.onCharacterPillContextMenu?: (agentId: HouseholdCharacterId, screenX: number, screenY: number) => void`
  - `WorldInteractionController.openCharacterPillMenu(agentId: HouseholdCharacterId, screenX: number, screenY: number): void`

**Behaviour List Per Pill (all queued cleanly via `ManualActionQueue`):**
- **👓 Kandy**: ☕ Make Coffee, 🚬 Smoke Break, 🚽 Use Bathroom (50/50), 🐾 Give Pet Belly Rubs, 💬 Spark Household Chat, 🛋️ Relax on Sofa
- **👑 Queen Rani**: 🚪 Front Door Service, 🚪 Back Door Service, 🪞 Consult Magic Mirror, 🐾 Belly-Up Floor Roll, 🛏️ Snooze on Double Bed
- **👼 Raja**: 🔴 Red Laser Pointer Frenzy, 🧻 Bathroom Toilet-Paper Prank, 🚪 Cat Flap Garden Trip, 🐾 Belly-Up Floor Roll, ⚡ Best-Pals Zoomies with Milo
- **👼 Billie**: 🛡️ Security Walk (Rooms & Garden), 🚪 Cat Flap Garden Trip, 🚨 Ginger Intruder Patrol, 🐾 Belly-Up Floor Roll, 🛏️ Snooze in Cat Bed
- **🎀 Milo**: 🌈 Rainbow Tug-of-War, 😈 Mr. Teddy Living Room Routine, 🎀 Nap Under Plaid Blanket, 🚪 Cat Flap Garden Trip, 🐾 Belly-Up Floor Roll, ⚡ Best-Pals Zoomies with Raja

- [ ] **Step 1: Write failing Task 3 `happy-dom` tests in `tests/v250ControllersDom.test.ts`**
  - Verify right-clicking (`contextmenu`) a `[data-select-agent="billie"]` pill prevents default browser menu, opens `#object-menu` with Billie's behaviours including `🛡️ Security Walk`, and clicking an option hides the menu and submits the action into `ManualActionQueue`!
  - Verify clicking anywhere outside `#object-menu` (e.g. on `document.body` or another HUD element) closes `#object-menu` cleanly!
  - Verify right-clicking during Replay Mode or Build Mode does NOT open the behaviour menu and shows a helpful toast instead.
  - Verify touch long-press (`450ms` `pointerdown` without moving) on a pill opens the menu cleanly and suppresses the follow-up `click`.
  - Verify `buildCharacterPillActions` returns valid non-empty menus for all 5 residents (`kandy`, `rani`, `raja`, `billie`, `milo`).

- [ ] **Step 2: Run test to verify RED**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v250ControllersDom.test.ts`
  - Expected: FAIL (`Cannot find module '../src/app/CharacterPillActions'`).

- [ ] **Step 3: Implement `CharacterPillActions.ts`, `HudController.ts` contextmenu + long-press + outside-click dismiss, `WorldInteractionController.openCharacterPillMenu`, and `main.ts` + `index.html` wiring**

- [ ] **Step 4: Run tests & `tsc --noEmit` to verify GREEN**
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v250ControllersDom.test.ts tests/v249ControllersDom.test.ts`
  - Run: `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`
  - Expected: PASS, 0 TS errors.

- [ ] **Step 5: Commit Task 3**
  - Commit message: `feat(ui): add right-click and long-press behaviour menu on bottom character pills`

---

### Task 4: Version Bump (`V2.50`), Docs/Guide Sync, Full Verification, Fresh Pro Code Review, Live Browser QA & Tag `v2.50`

**Files:**
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`
- Modify: `src/ui/SimStudioController.ts` (surface `billieSecurityWalk` routine control cleanly in SIM Controls tab)

- [ ] **Step 1: Bump `V2.49` → `V2.50` (`2.50.0`) and sync Guide & Docs (calmer pace, Billie's Security Walk, right-click pill menus)**
- [ ] **Step 2: Run full sequential verification**
  - `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit`
  - `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run`
  - `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build`
  - Commit release bump.
- [ ] **Step 3: Dispatch ONE fresh Pro whole-branch code reviewer (`v2.49..HEAD`)**
  - Fix any Critical/Important findings via strict RED → GREEN TDD + re-verify sequentially.
- [ ] **Step 4: Restart Vite dev server & run Live Browser QA (`http://127.0.0.1:5200/`)**
  - Verify `V2.50` badge, right-click Billie's bottom character pill to open the behaviour menu, click **🛡️ Security Walk** to launch Billie's patrol live, test clicking off the menu to close, check `guide.html` `V2.50`, confirm 0 console/page errors, inspect host-verified screenshot.
- [ ] **Step 5: Tag `v2.50` and push `main` + `v2.50` to `origin`**
  - `git tag -a v2.50 -m "V2.50 — Milestone 1: Calmer Pace, Right-Click Pill Behaviour Menu & Billie Security Walk"`
  - `git push origin main v2.50`
