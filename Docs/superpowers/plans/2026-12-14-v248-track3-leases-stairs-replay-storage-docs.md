# BiddyBooSims V2.48 (Track 3: AgentLeaseManager, Stair-Safe Teardowns, Replay & Storage Parity, Guide Sync) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate routine lock-stealing and mid-staircase teardown corruption permanently via an owner-scoped `AgentLeaseManager` and `CharacterAgent.releaseScriptSafely()`, close all Replay VFX & pause-buffer gaps, harden `LayoutStorage` migrations against real `WorldRegistry` rules, fix reversed-speaker dialogue slot swaps, and sync the Cast & Behaviors Guide + Project Bible to live `V2.48` canon.

**Architecture:** A single shared `AgentLeaseManager` tracks per-agent ownership `{ ownerId, priority, onPreempt }` across `HouseholdActivityDirector` (all 5 activity modules), `PetBehaviorDirector`, and `SetSceneDirector` (with a default local instance when a director is constructed standalone in unit tests). Releasing a lease is a strict no-op unless `ownerId` matches, higher-priority preemption invokes `onPreempt()` cleanly, and `CharacterAgent.releaseScriptSafely()` preserves active stair climbing (`onStairs === true`) on teardown. Replay captures & interpolates Tug Rope VFX, Police Strobe light, and BMW convertible roof progress while honoring pause states cleanly; `LayoutStorage` validates migration candidates against a scratch `NavGrid` + `WorldRegistry`; and `ConversationGenerator` aligns `A`/`B`/`C` bindings to `thread.participants` order.

**Tech Stack:** TypeScript 5.7, Three.js `0.174.0`, Vite 6.2, Vitest 3.0.

**Spec:** [v245_superpowers_full_review.md](file:///C:/Users/karnj/.gemini/antigravity/brain/622792ef-d901-4edf-87f5-4a3f971d7c4b/v245_superpowers_full_review.md) (Section 1 `S2, S4, T2, T3, T5`, Section 2 `Alt 1`, Section 3 `Track 3 — V2.48`).

## Global Constraints

- **Git commits & version tag:** Commit each verified green task cleanly (`git commit`) and tag `v2.48` (pushing once Track 3 passes final Pro review and live browser QA).
- **Desktop, Mobile & existing test parity:** All 21 existing test files (`176` tests) must stay green with zero regressions to Desktop, Mobile Landscape, Build Mode, or Set Scenes.
- **Standalone director compatibility:** `HouseholdActivityDirector`, `PetBehaviorDirector`, and `SetSceneDirector` must each accept an optional `leases?: AgentLeaseManager` parameter defaulting to `new AgentLeaseManager()`, so existing unit tests constructing one director in isolation keep working untouched.
- **Canon spelling & lore:** Neighbour display name is **`"Lacey"`** in UI/dialogue/docs (internal bio id remains `'lacy'`); Suky drinks **white wine** (never red wine) per `src/data/bios/starterBios.ts:646,764`.
- **Literal Node commands on Windows:** Use `C:\Progra~1\nodejs\node.exe node_modules/...` without `$env:PATH` or `;` chaining.
- **Version labels:** Bump version to `V2.48` (`2.48.0` in `package.json`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, and `guide.html`.

## Review Focus

1. **Cross-director preemption restoring transient world props & VFX without recursion:** When `AgentLeaseManager.tryAcquire` preempts a lower-priority routine (e.g., Ginger Raid preempting Billie mid-Tug-of-War or Set Scene preempting Milo carrying his blanket), `onPreempt` must restore transient items (`milo_tug_rope`, `milo_blanket`) to `WorldRegistry`, clear live VFX (`setTugRopeVFX(false)`), and release only its own lease without re-entering `tryAcquire`. *(Pinned by Task 2 tests.)*
2. **Staircase preservation vs freeform mid-air grounding:** `releaseScriptSafely()` must preserve `climbing_up`/`climbing_down` and stair waypoints whenever `onStairs === true`, while still grounding an agent mid-air in `inFreeformMotion` (Super Milo flight, Rani mirror jump) when `onStairs === false`. *(Pinned by Task 1 & Task 2 tests.)*
3. **Replay exit restoring live BMW convertible roof & Tug Rope state:** Scrubbing Replay across a BMW roof animation or Tug-of-War match and returning to Live must smoothly restore live BMW roof progress/target, Tug Rope, and Police Strobe without leaving the BMW roof frozen at a scrubbed angle. *(Pinned by Task 3 tests.)*
4. **Wall-mounted shelf migration above floor furniture + stacked Bambu spools:** `LayoutStorage` scratch `WorldRegistry` validation must allow `alcove_maker_shelves` above `bambu_p2s_printer` AND keep stacked `bambu_filament_spool` levels intact while keeping floor items off stairs, chimney, and walls. *(Pinned by Task 4 tests.)*
5. **Reversed 2-speaker & 3-speaker `ConversationGen` threads:** Passing `['max', 'kandy']` or reversed 3-speaker arrays to `ConversationGenerator.generate()` must keep every `A`/`B`/`C` beat speaker and `{{A.fact}}`/`{{B.fact}}` slot bound to `thread.participants` order without throwing when an optional 3rd speaker is absent. *(Pinned by Task 5 tests.)*

---

## File Map

- **Create:** `src/sim/AgentLeaseManager.ts` — priority-arbitrated per-agent lease manager (`LOCK_PRIORITY`, `AgentLease`, `AgentLeaseManager`)
- **Create:** `tests/v248LeasesReplayStorage.test.ts` — Track 3 regression test suite covering Tasks 1–5 and Review Focus #1–5
- **Modify:** `src/sim/CharacterAgent.ts` — add `releaseScriptSafely()` stair-preserving teardown helper
- **Modify:** `src/sim/activities/types.ts`, `src/sim/HouseholdActivityDirector.ts`, `src/sim/activities/MiloAndTidyModule.ts`, `src/sim/activities/DoorAndIntruderModule.ts`, `src/sim/activities/KandyRoutinesModule.ts`, `src/sim/activities/PetPranksAndMirrorModule.ts`, `src/sim/activities/BellyAndTugModule.ts`, `src/sim/PetBehaviorDirector.ts`, `src/sim/SetSceneDirector.ts` — migrate to shared `AgentLeaseManager` + stair-safe teardowns
- **Modify:** `src/sim/ReplayRecorder.ts`, `src/render/models/bmwE93Convertible.ts`, `src/render/GardenEnvironment.ts`, `src/render/DollhouseScene.ts`, `src/app/ReplaySessionController.ts`, `src/main.ts` — Replay VFX parity (Tug Rope, Police Strobe, BMW roof) + pause-drift & soft-pause buffer fixes
- **Modify:** `src/sim/LayoutStorage.ts` — wall-mounted overlap fix + scratch `NavGrid`/`WorldRegistry` migration validation
- **Modify:** `src/dialogue/ConversationGen.ts` — align `realizeTopicThread` `bioA`/`bioB`/`bioC` to `thread.participants`
- **Modify:** `src/data/priorityRulesData.ts`, `src/guideMain.ts`, `guide.html`, `Docs/PROJECT_BIBLE.md` — live speeds, `"Lacey"` canon spelling, Suky white-wine canon, live SIM Studio / BMW / Mobile Landscape / Lease updates
- **Modify:** `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html` — bump version to `V2.48`

---

### Task 1: `AgentLeaseManager` Core & `CharacterAgent.releaseScriptSafely()`

**Files:**
- Create: `src/sim/AgentLeaseManager.ts`
- Modify: `src/sim/CharacterAgent.ts:200-235`
- Test: `tests/v248LeasesReplayStorage.test.ts`

**Interfaces:**
- Consumes: `CharacterAgent` from `./CharacterAgent`
- Produces:
  - `export const LOCK_PRIORITY = { idle: 0, casual: 10, social: 20, guard: 30, door: 40, emergency: 50, toilet: 60, scene: 70 } as const;`
  - `export type LockPriority = (typeof LOCK_PRIORITY)[keyof typeof LOCK_PRIORITY];`
  - `export interface AgentLeaseRequest { ownerId: string; priority: LockPriority; allowPreempt?: boolean; onPreempt?: () => void; }`
  - `export interface AgentReleaseOptions { clearOverride?: boolean; stopWalk?: boolean; resetStateToIdle?: boolean; }`
  - `export class AgentLeaseManager` with `tryAcquire(agent, req): boolean`, `release(agent, ownerId, opts?): boolean`, `isOwnedBy(agent, ownerId): boolean`, `getOwner(agent): string | null`, `hasLease(agent): boolean`, `clear(): void`
  - `CharacterAgent.prototype.releaseScriptSafely(opts?: { stopWalk?: boolean; resetStateToIdle?: boolean }): void`

- [ ] **Step 1: Write failing tests for `AgentLeaseManager` and `releaseScriptSafely()`**

Create `tests/v248LeasesReplayStorage.test.ts` covering:
- `tryAcquire` grants lease on unleased agent and sets `agent.inScriptOverride = true`; re-acquiring with the same `ownerId` succeeds idempotently.
- `release(agent, 'wrong_owner')` returns `false` and leaves `agent.inScriptOverride === true`, `agent.carriedItem` intact, and lease owner unchanged.
- `tryAcquire` with `allowPreempt: false` (default) rejects a competing owner even with higher priority; with `allowPreempt: true` and `priority > current.priority`, invokes `current.onPreempt()` once, transfers ownership, and blocks equal-or-lower priority preemption.
- `CharacterAgent.releaseScriptSafely()` preserves `state === 'climbing_up'`, `onStairs === true`, and remaining stair waypoints when the agent is mid-staircase (`y ≈ 1.5m`), while stopping grounded walkers (`state === 'idle'`, `speed === 0`) and clearing `inScriptOverride`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts`
Expected: FAIL (`Cannot find module '../src/sim/AgentLeaseManager'`).

- [ ] **Step 3: Implement `src/sim/AgentLeaseManager.ts` and `CharacterAgent.releaseScriptSafely()`**

1. Implement `AgentLeaseManager` in `src/sim/AgentLeaseManager.ts` with a `Map<string, ActiveLease>` keyed by `agent.id` (tracking `{ ownerId, priority, onPreempt }`). Guard against re-entrant `onPreempt()` calling `release(agent, oldOwnerId)` cleanly by deleting the old lease entry BEFORE calling `old.onPreempt?.()` (so `onPreempt` can tear down routine state without recursively re-releasing the new owner!).
2. Implement `releaseScriptSafely(opts = {})` on `CharacterAgent` right below `clearScriptOverride()`:
   - Capture `const wasOnStairs = this.onStairs;`
   - Call `this.clearScriptOverride();`
   - If `!wasOnStairs`: if `opts.stopWalk !== false`, call `this.stopWalking(opts.resetStateToIdle !== false)`; if `opts.resetStateToIdle !== false`, set `this.state = 'idle'` and `this.speed = 0`.
   - If `wasOnStairs`: leave `this.path`, `this.waypointIndex`, `this.state` (`climbing_up`/`climbing_down`), and `this.position` untouched so the agent climbs off the stairs safely!

- [ ] **Step 4: Run test to verify it passes**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts`
Expected: PASS.

---

### Task 2: Migrate Activity Modules, `PetBehaviorDirector` & `SetSceneDirector` to Shared `AgentLeaseManager` + Fix All 5 Staircase Teardowns

**Files:**
- Modify: `src/sim/activities/types.ts` (add `leases: AgentLeaseManager` to `ActivityState` / `createInitialActivityState(leases?)`)
- Modify: `src/sim/HouseholdActivityDirector.ts` (accept optional `leases?: AgentLeaseManager`, pass into `createInitialActivityState`, expose `readonly leases: AgentLeaseManager`)
- Modify: `src/sim/activities/MiloAndTidyModule.ts` (`milo_guard`, `milo_blanket`, `cat_knockoff`, `kandy_tidy` leases + safe `teardownMiloGuard`)
- Modify: `src/sim/activities/DoorAndIntruderModule.ts` (`door_service`, `cat_flap`, `ginger_raid` leases + clean preemption + stair-safe `finishCatFlapTrip`/`teardownDoorService`/`teardownGingerIntruder`)
- Modify: `src/sim/activities/KandyRoutinesModule.ts` (`kandy_toilet`, `kandy_coffee`, `kandy_smoke` leases + stair-safe `teardownKandyToilet`)
- Modify: `src/sim/activities/PetPranksAndMirrorModule.ts` (`raja_tp`, `milo_teddy`, `red_laser`, `rani_mirror` leases + stair-safe `teardownRaniMagicMirror`)
- Modify: `src/sim/activities/BellyAndTugModule.ts` (`belly_roll`, `tug_of_war` leases + `onPreempt` restoring rainbow rope + stair-safe `teardownBellyRoll`/`teardownMiloTugOfWar`)
- Modify: `src/sim/PetBehaviorDirector.ts` (accept optional `leases?: AgentLeaseManager`, replace `bowlGuardOwnsMilo` with `'bowl_guard'` and `'play_chase'` leases + `onPreempt`)
- Modify: `src/sim/SetSceneDirector.ts` (accept optional `leases?: AgentLeaseManager`, acquire `'set_scene'` at `LOCK_PRIORITY.scene`, guard line 1747 with `!a.onStairs` + `releaseScriptSafely()`)
- Modify: `src/main.ts` (create one `const leaseManager = new AgentLeaseManager()` and pass it into `HouseholdActivityDirector`, `PetBehaviorDirector`, and `SetSceneDirector`)
- Test: `tests/v248LeasesReplayStorage.test.ts`

**Interfaces:**
- Consumes: `AgentLeaseManager`, `LOCK_PRIORITY` from `src/sim/AgentLeaseManager.ts`; `CharacterAgent.releaseScriptSafely()`
- Produces:
  - `new HouseholdActivityDirector(leases?: AgentLeaseManager)`
  - `new PetBehaviorDirector(leases?: AgentLeaseManager)`
  - `new SetSceneDirector(leases?: AgentLeaseManager)`

- [ ] **Step 1: Write failing tests reproducing all `S2` lock-stealing bugs, all 5 `S4` mid-staircase teardowns, and Review Focus #1–2**

Append to `tests/v248LeasesReplayStorage.test.ts`:
- `teardownMiloGuard during thief_approaching NEVER clears Milo's carriedItem or Tug-of-War lease`: starts Milo in `'tug_of_war'` carrying `'milo_tug_rope'`, puts Milo Guard in `thief_approaching` (Raja approaching Milo's ball), calls `teardownMiloGuard`, asserts Milo still holds `'milo_tug_rope'`, `milo.inScriptOverride === true`, and `leases.isOwnedBy(milo, 'tug_of_war') === true`.
- `Door Service rani_waiting_return NEVER hijacks Kandy when Kandy is owned by Coffee/Smoke/Toilet`: sets Rani waiting outside front door while Kandy stands at `front_door` tile leased by `'kandy_coffee'`, ticks `updateDoorService`, asserts Kandy stays owned by `'kandy_coffee'` and door does NOT open prematurely.
- `Ginger Intruder Raid cleanly preempts Billie mid-Tug-of-War via AgentLeaseManager onPreempt, restoring rainbow rope & releasing Milo`: starts Milo + Billie Tug-of-War (rope lifted from `WorldRegistry`, `setTugRopeVFX(true)`), triggers Ginger Raid into `eating_bowls -> billie_sniffing`, asserts `milo_tug_rope` is restored to `WorldRegistry`, `setTugRopeVFX(false)` called, Milo released cleanly, and Billie now owns `'ginger_raid'`.
- `Mid-staircase teardowns across all 5 sites (SetSceneDirector, KandyToilet, RaniMagicMirror, BellyRoll, CatFlap) preserve onStairs === true and stair path without teleporting or mid-air idling`: puts agent mid-staircase (`state = 'climbing_up'`, `position.y = 1.5`, active stair waypoints) and runs each teardown, asserting `agent.onStairs === true`, `Math.abs(agent.position.y - 1.5) < 0.01`, and `agent.path.length > 0`; simultaneously verifies a grounded `inFreeformMotion` agent (`onStairs === false`, `position.y = 2.0`) IS safely grounded by `SetSceneDirector` and `RaniMagicMirror` teardown!

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts`
Expected: FAIL on all 4 tests (Milo Guard strips Milo's rope, Door Service hijacks Kandy, Ginger Raid hijacks Billie without restoring Tug Rope, and mid-staircase teardowns corrupt `state` / teleport agents).

- [ ] **Step 3: Wire shared `AgentLeaseManager` across directors & modules and apply stair-safe teardowns**

1. Add `leases: AgentLeaseManager` to `ActivityState` (default `new AgentLeaseManager()`) and constructor parameter on `HouseholdActivityDirector`, `PetBehaviorDirector`, and `SetSceneDirector`. Pass a single shared `leaseManager` to all three in `src/main.ts`.
2. In `MiloAndTidyModule.ts`: acquire `'milo_guard'` on `thief` in `thief_approaching` and on `milo` ONLY when Milo enters `milo_barking` / chasing / returning; in `teardownMiloGuard`, release `thief` and `milo` strictly via `leases.release(agent, 'milo_guard')` and only clear `agents.milo.carriedItem = 'none'` when `leases.isOwnedBy(agents.milo, 'milo_guard')`!
3. In `DoorAndIntruderModule.ts`:
   - Door Service acquires `'rani'` and `'kandy'` via `leases.tryAcquire(..., { ownerId: 'door_service', priority: LOCK_PRIORITY.door, allowPreempt: false })` (never hijacking Kandy if already leased by Coffee/Smoke/Toilet/Guard — in `rani_waiting_return` check `leases.isOwnedBy(kandy, 'door_service') || !leases.hasLease(kandy)` before triggering `opening_in`!). Release via `leases.release(..., 'door_service')`.
   - Cat Flap acquires `'cat_flap'` at `LOCK_PRIORITY.door`; `finishCatFlapTrip` checks `!cat.onStairs` before resetting `cat.state = 'idle'` and releases via `leases.release(cat, 'cat_flap')` (stair-safe!).
   - Ginger Raid acquires `billie` and kitchen refugees via `leases.tryAcquire(..., { ownerId: 'ginger_raid', priority: LOCK_PRIORITY.emergency, allowPreempt: true })` so Billie's active Tug-of-War / Belly Roll / Bowl Guard cleanly tears down via `onPreempt` first! Release via `leases.release(..., 'ginger_raid')`.
4. In `BellyAndTugModule.ts`, `KandyRoutinesModule.ts`, and `PetPranksAndMirrorModule.ts`:
   - Acquire per-routine leases (`'belly_roll'`, `'tug_of_war'`, `'kandy_toilet'`, `'kandy_coffee'`, `'kandy_smoke'`, `'raja_tp'`, `'milo_teddy'`, `'red_laser'`, `'rani_mirror'`) with `onPreempt` invoking that routine's teardown cleanly.
   - Guard mid-staircase checks in `teardownKandyToilet`, `teardownRaniMagicMirror` (`!rani.onStairs && (...)`), and `teardownBellyRoll` via `leases.release(agent, ownerId)` / `releaseScriptSafely()`.
5. In `PetBehaviorDirector.ts`: replace `bowlGuardOwnsMilo` boolean with `'bowl_guard'` (`LOCK_PRIORITY.guard`, `allowPreempt: false`, `onPreempt: () => this.teardownBowlGuard(...)`) and `'play_chase'` (`LOCK_PRIORITY.social`, `allowPreempt: false`, `onPreempt: () => this.teardownPlayChase(...)`).
6. In `SetSceneDirector.ts`: acquire `'set_scene'` (`LOCK_PRIORITY.scene`, `allowPreempt: true`), fix line 1747 (`!a.onStairs && (a.inFreeformMotion || Math.abs(a.position.y - expectedFloorY) > 0.15)`), and release participants via `leases.release(a, 'set_scene')` (which preserves `onStairs === true`).

- [ ] **Step 4: Run tests to verify all pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts tests/activities.test.ts tests/setScenes.test.ts tests/v244MiloTugLaserCatFlap.test.ts tests/v233Amendments.test.ts`
Expected: PASS across all 5 test files.

---

### Task 3: Replay Parity (Tug Rope, Police Strobe, BMW Convertible Roof & Pause Sync)

**Files:**
- Modify: `src/sim/ReplayRecorder.ts:70-115` and `:370-395`
- Modify: `src/render/models/bmwE93Convertible.ts:1045-1115` (add `setRoofProgressImmediate(progress: number)`)
- Modify: `src/render/GardenEnvironment.ts` & `src/render/DollhouseScene.ts` (forward `setBmwRoofProgressImmediate` & `getBmwRoofProgress`)
- Modify: `src/app/ReplaySessionController.ts:145-175`, `:220-235`, `:340-425`, `:490-515`
- Modify: `src/main.ts:300-355`, `:500-507`, `:1725-1735`, `:1880-1885`
- Test: `tests/v248LeasesReplayStorage.test.ts`

**Interfaces:**
- Consumes: `ReplayVfxSnapshot` in `src/sim/ReplayRecorder.ts`
- Produces:
  - Extended `ReplayVfxSnapshot` fields: `tugRopeActive?: boolean; tugRopePosA?: Vec3; tugRopePosB?: Vec3; policeLightActive?: boolean; policeLightPos?: Vec3; bmwRoofProgress?: number;`
  - `BmwE93Convertible.prototype.setRoofProgressImmediate(progress: number): void`
  - `DollhouseScene.prototype.setBmwRoofProgressImmediate(progress: number): void` & `getBmwRoofProgress(): number`

- [ ] **Step 1: Write failing tests (including Review Focus #3)**

Append to `tests/v248LeasesReplayStorage.test.ts`:
- `ReplayRecorder interpolates Tug Rope endpoints, Police Strobe position, and BMW convertible roof progress smoothly`: records two frames at `t=0` and `t=1` with `tugRopeActive: true`, `tugRopePosA/B`, `policeLightActive: true`, `policeLightPos`, `bmwRoofProgress: 0 -> 1`, samples at `t=0.5`, asserts midpoint positions and `bmwRoofProgress ≈ 0.5`.
- `Paused Replay tick passes dt = 0 to dollhouse.update (zero VFX drift), restores Tug Rope / Police Strobe / BMW roof on scrub, and restores live BMW roof state on exitReplayMode`: instantiates `ReplaySessionController` with lightweight spy `dollhouse`, enters paused replay, runs `renderReplayTick(0.05)`, asserts `dollhouse.update` received `0` (not `0.008`), asserts `dollhouse.setTugRopeVFX`, `dollhouse.setPoliceLightState`, and `dollhouse.setBmwRoofProgressImmediate` were called with the scrubbed frame's values, then calls `exitReplayMode()` and asserts live BMW roof progress/target and live VFX are restored cleanly.
- `main.ts skips recordLiveFrame while SIM Studio global pause is active`: verifies source guard `!buildTool.active && !simCfg.global.paused` around `replaySession?.recordLiveFrame(dt)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts`
Expected: FAIL (`bmwRoofProgress` missing from `sampleAt`, `dollhouse.update` called with `0.008`, `setBmwRoofProgressImmediate` not defined).

- [ ] **Step 3: Implement Replay VFX parity & pause fixes**

1. In `src/sim/ReplayRecorder.ts`: add `tugRopeActive`, `tugRopePosA`, `tugRopePosB`, `policeLightActive`, `policeLightPos`, `bmwRoofProgress` to `ReplayVfxSnapshot` and interpolate them in `sampleAt()`.
2. In `src/render/models/bmwE93Convertible.ts`, `GardenEnvironment.ts`, and `DollhouseScene.ts`: expose `setRoofProgressImmediate(p)` (clamps `[0,1]`, updates `roofProgress`, calls `applyRoofPose(this.roofProgress)` without altering live `roofTarget` if `preserveTarget` or restoring `liveTarget` on Replay exit) and `getBmwRoofProgress()`.
3. In `src/app/ReplaySessionController.ts`:
   - Pass `this.playingReplay ? dt * this.playbackRate : 0` to `dollhouse.update(...)` at line 229.
   - In `applyVisualVfxSnapshot(vfx)`: apply `dollhouse.setTugRopeVFX(Boolean(vfx.tugRopeActive), vfx.tugRopePosA, vfx.tugRopePosB)`, `dollhouse.setPoliceLightState(Boolean(vfx.policeLightActive), vfx.policeLightPos)`, and `if (vfx.bmwRoofProgress !== undefined) dollhouse.setBmwRoofProgressImmediate(vfx.bmwRoofProgress)`.
   - In `captureCurrentReplayFrame`: clone `tugRopePosA`, `tugRopePosB`, `policeLightPos` and capture `bmwRoofProgress: dollhouse.getBmwRoofProgress()`.
   - On `exitReplayMode()`: restore `liveVfxState` (including live `bmwRoofProgress` / `setTugRopeVFX` / `setPoliceLightState`) cleanly!
4. In `src/main.ts`:
   - Update `liveVfxState` inside `setTugRopeVFX` callback, `setPoliceLightState` sync, and `liveVfxState.bmwRoofProgress = dollhouse.getBmwRoofProgress()`.
   - Guard line 1881: `if (!buildTool.active && !simCfg.global.paused) { replaySession?.recordLiveFrame(dt); }`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts tests/replay.test.ts tests/phase3UxReplayDialogue.test.ts`
Expected: PASS.

---

### Task 4: `LayoutStorage` Scratch `NavGrid` + `WorldRegistry` Migration Validation

**Files:**
- Modify: `src/sim/LayoutStorage.ts:490-555`
- Test: `tests/v248LeasesReplayStorage.test.ts`

**Interfaces:**
- Consumes: `NavGrid` from `./NavGrid`; `WorldRegistry.prototype.validateObjectPlacement` from `./WorldRegistry`
- Produces: Hardened `loadLayoutPlacements` migration collision resolution matching 100% of live `WorldRegistry` rules.

- [ ] **Step 1: Write failing tests (including Review Focus #4)**

Append to `tests/v248LeasesReplayStorage.test.ts`:
- `LayoutStorage migration allows wallMounted alcove_maker_shelves above bambu_p2s_printer without kicking it, preserves stacked spools, and never shifts colliding floor furniture onto stairs, chimney, or across room walls`:
  - Seeds a mock `Storage` with a pre-migration layout containing `bambu_p2s_printer` directly at the alcove tile `(floor 0, x: 10, z: 3)` plus a user furniture item occupying the default tile of a migrated floor item (e.g. `milo_tug_rope`) AND stacked `bambu_filament_spool` items at `(stackLevel: 0, 1)`.
  - Calls `loadLayoutPlacements(mockStorage)` and loads the result into a real `new WorldRegistry(new NavGrid(), false, loaded)`.
  - Asserts `alcove_maker_shelves` remains at its canonical tile above `bambu_p2s_printer`, stacked spools retain their tile & stack levels, EVERY returned placement is actually accepted by `WorldRegistry` (zero silent drops!), and no migrated floor item lands on stair tiles, chimney tiles, or slices across walls!

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts`
Expected: FAIL (`alcove_maker_shelves` gets falsely kicked off `(10, 3)` by `placementsOverlap` ignoring `wallMounted`, or a migrated floor item shifts onto an invalid tile!).

- [ ] **Step 3: Upgrade `placementsOverlap` and `resolveMigrationCollision` in `src/sim/LayoutStorage.ts`**

1. In `placementsOverlap(a, b)`: if `Boolean(defA.wallMounted) !== Boolean(defB.wallMounted)` return `false` (wall-mounted shelves/pegboards coexist cleanly above floor furniture!).
2. In `resolveMigrationCollision(candidate, allPlacements)`:
   - Look up `def = OBJECT_CATALOG[candidate.defId]`; if `!def` return.
   - Build scratch `const scratchGrid = new NavGrid(); const scratchWorld = new WorldRegistry(scratchGrid, false, others);`.
   - Test `scratchWorld.validateObjectPlacement(def, candidate.floor, x, z, candidate.rotation, candidate.instanceId).valid` first at `(candidate.x, candidate.z)`, then across expanding square rings `radius = 1..12`!
   - This enforces stairs, chimney breast, interior wall-slicing, wall-mounted separation, stackable limits, and room bounds with zero duplicate geometry logic!

- [ ] **Step 4: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts tests/layoutStorage.test.ts`
Expected: PASS.

---

### Task 5: Fix `ConversationGen` `{{A}}`/`{{B}}` Speaker-Order Swap & Sync Guide / Priority Rules / Project Bible

**Files:**
- Modify: `src/dialogue/ConversationGen.ts:176-205`
- Modify: `src/data/priorityRulesData.ts:150-290` and `:575-605`
- Modify: `src/guideMain.ts:490-600`
- Modify: `guide.html:235-250`
- Modify: `Docs/PROJECT_BIBLE.md:1-20`, `:55-70`, `:105-125`
- Test: `tests/v248LeasesReplayStorage.test.ts`

**Interfaces:**
- Consumes: `TopicThreadDef.participants` in `ConversationGen.ts`
- Produces: Order-invariant `ConversationGenerator.generate()` slot binding + canon-accurate docs/guide data.

- [ ] **Step 1: Write failing tests (including Review Focus #5)**

Append to `tests/v248LeasesReplayStorage.test.ts`:
- `ConversationGenerator aligns A/B/C speakers and {{A}}/{{B}} slots to thread.participants regardless of reversed speakerIds order`: generates a topic-pack thread with `['kandy', 'max']` and with `['max', 'kandy']` (and a 3-speaker thread in reversed order if present, or a custom registered 3-speaker pack with `A`/`B`/`C` beats and `{{A.catchphrase}}`/`{{B.catchphrase}}`), asserting beat 0 speaker is ALWAYS `thread.participants[0]`, beat 1 is `thread.participants[1]`, and `{{A}}`/`{{B}}` resolve to `participants[0]`/`participants[1]`!
- `priorityRulesData, guideMain, guide.html, and PROJECT_BIBLE match live speeds, Lacey spelling, Suky white-wine canon, and live SIM Studio status`: asserts `priorityRulesData` lists live speeds (`1.32`, `2.05`, `1.15`, `2.15`), zero UI strings spell Lacey as `"Lacy"`, `guide.html` no longer labels SIM Studio as `"upcoming"`, and `Docs/PROJECT_BIBLE.md` specifies `white wine` (not `red wine`) for Suky.

- [ ] **Step 2: Run test to verify it fails**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts`
Expected: FAIL (reversed speaker order swaps `A`/`B`, speeds show `1.65`/`1.55`/`1.40`/`1.35`, `"Lacy"` appears in guide/rules/bible, and `PROJECT_BIBLE.md` says `"red wine"`).

- [ ] **Step 3: Fix `ConversationGen.ts` and sync `priorityRulesData.ts`, `guideMain.ts`, `guide.html`, and `Docs/PROJECT_BIBLE.md`**

1. In `src/dialogue/ConversationGen.ts:180-184` (`realizeTopicThread`): resolve `orderedIds = thread.participants.length === speakerIds.length && thread.participants.every((id) => this.registry.get(id)) ? thread.participants : speakerIds;` and bind `bioA = this.registry.get(orderedIds[0])!`, `bioB = this.registry.get(orderedIds[1])!`, `bioC = orderedIds[2] ? this.registry.get(orderedIds[2]) : undefined`.
2. In `src/data/priorityRulesData.ts`: update subtitles to live `main.ts` speeds (Rani `1.32 m/s`, Raja `2.05 m/s`, Billie `1.15 m/s`, Milo `2.15 m/s`), unify `"Lacy"` → `"Lacey"`, replace `"Future SIM Knobs"` with `"Live SIM Knobs"`, and note `AgentLeaseManager` priority-lease arbitration.
3. In `src/guideMain.ts` & `guide.html`: unify `"Lacy"` → `"Lacey"` (preserving internal id `'lacy'`), update `guide.html:241` to note SIM Controls & Test Harness are **live** in the Admin Menu, and mention the parked 2009 BMW 335i E93 convertible & Mobile Landscape Edition.
4. In `Docs/PROJECT_BIBLE.md`: update status header to `V2.48`, fix Suky's canon to **white wine** (never red wine), unify `"Lacy"` → `"Lacey"` in prose/table (noting internal ID `'lacy'`), and note `V2.38–V2.48` highlights.

- [ ] **Step 4: Run tests to verify they pass**

Run: `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run tests/v248LeasesReplayStorage.test.ts tests/dialogue.test.ts tests/v236AdminAndRules.test.ts`
Expected: PASS.

---

### Task 6: Version Bump (`V2.48`), Full Verification, Fresh Pro Code Review & Live Browser QA

**Files:**
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`

**Interfaces:**
- Consumes: all prior tasks
- Produces: `APP_VERSION = 'V2.48'` across all entry points.

- [ ] **Step 1: Bump version labels to `V2.48` (`2.48.0`)**

Update `V2.47` → `V2.48` (`2.47.0` → `2.48.0` in `package.json`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, and `guide.html`.

- [ ] **Step 2: Run full fresh verification commands**

Run sequentially:
1. `C:\Progra~1\nodejs\node.exe node_modules/typescript/bin/tsc --noEmit` — Expected: exit `0`.
2. `C:\Progra~1\nodejs\node.exe node_modules/vitest/vitest.mjs run` — Expected: exit `0`, 22/22 test files pass.
3. `C:\Progra~1\nodejs\node.exe node_modules/vite/bin/vite.js build` — Expected: exit `0`.

- [ ] **Step 3: Fresh Pro Superpowers Whole-Change Code Review + Live Browser QA**

1. Dispatch a fresh `research` subagent (`Model: "pro"`) using `code-reviewer.md` against the Track 3 plan, spec, Review Focus #1–5, and ledger; fix any Critical/Important findings via ONE TDD pass and re-run `tsc`, `vitest run`, and `vite build`.
2. Run live browser QA on `http://127.0.0.1:5200/` (Desktop `1280×720` + Phone Landscape `844×390`) and `http://127.0.0.1:5200/guide.html` verifying `V2.48` badges, zero console/page errors, live Tug-of-War/BMW Replay scrubbing + paused zero-drift, and updated Guide (`Lacey`, live speeds `2.05`/`2.15`, live SIM Studio). Verify against `BROWSER_HOST_FACTS` and inspect the host-verified screenshot.
