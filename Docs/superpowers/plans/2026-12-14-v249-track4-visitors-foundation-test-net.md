# BiddyBooSims V2.49 — Track 4 (Phase 3 Visitors Foundation & Automated Test Net) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate every 5-resident/Kandy-only hardcoding trap ahead of Phase 3 Human Visitors (`ActorRegistry`, `castRegistry.ts` with all 6 canon visitors, parametric humanoid `CharacterRig` + Classic builder, sparse `ReplayFrame.agents`, visitor-safe `SleepBubbleController`, species-based 2- and 3-way group chat discovery) and lock in a bulletproof regression net (`src/sim/rng.ts`, `happy-dom` DOM/controller tests, and a deterministic 180s 4-director soak test).

**Architecture:** Introduce a single declarative `src/config/castRegistry.ts` (`RigDescriptor`) + runtime `src/sim/ActorRegistry.ts` shared across spawning (`main.ts`), rendering (`CharacterRig`, `ClassicCharacterBuilders`), documentation (`priorityRulesData.ts`), Replay (`ReplayRecorder`, `ReplaySessionController`), sleep bubbles (`sleepDreams.ts`, `SleepBubbleController`), and room-local chat discovery (`src/sim/ChatDiscovery.ts`). Keep 100% backwards compatibility for all existing 5 household stars, Ginger Intruder, and desktop/mobile UX while enabling any Phase 3 human visitor (`max`, `suky`, `lacy`, `gavin`, `maggie`, `hope`) to be instantiated, rendered, napped, chatted with (2- or 3-way), and scrubbed in 60s Instant Replay with zero crashes or hardcoded ID branches.

**Tech Stack:** TypeScript 5.7, Three.js `0.174.0`, Vite 6, Vitest 3.0, `happy-dom` (devDependency for controller DOM tests).

**Spec:** [v245_superpowers_full_review.md](file:///C:/Users/karnj/.gemini/antigravity/brain/622792ef-d901-4edf-87f5-4a3f971d7c4b/v245_superpowers_full_review.md) (Track 4: `V2.49` — Alt 6, Alt 7, T4) & [Docs/PROJECT_BIBLE.md](file:///c:/KandyCode/Antigravity/BiddyBooSims/Docs/PROJECT_BIBLE.md) (Section 3 canon visitors).

## Global Constraints
- Zero regressions on Desktop or Mobile/Tablet Landscape layouts, existing 5 household stars + Ginger Intruder, or all `192` existing Vitest tests.
- Strict canon fidelity for all 6 Phase 3 visitors (`max`, `suky`, `lacy` displayed as `"Lacey"`, `gavin`, `maggie`, `hope` at child height `0.78×` = `1.40m`, Suky white wine, Hope calls him `"Kandy"`).
- Keep `ClassicCharacterBuilders` code-split behind dynamic `import()` in production (`vite build` must preserve `ClassicCharacterBuilders-*.js` chunk).
- Direct literal Node commands for `tsc`, `vitest`, `vite build`, and dev server (`AGENTS.md`); commit cleanly per task and tag **`v2.49`** on completion.
- Default live simulation remains non-deterministic (`Math.random`) unless a test or harness explicitly installs a seeded PRNG via `src/sim/rng.ts`.

## Review Focus
1. **Dynamic visitor lifecycle in Replay & Sleep**: Scrubbing a Replay buffer where a visitor (`max`, `suky`, `hope`, etc.) appears at `t=20s` and departs at `t=40s` must never crash `ReplayRecorder.sampleAt()`, `ReplaySessionController.applyRigReplaySnapshot()`, or `SleepBubbleController.update()` when a visitor naps or disappears.
2. **Parametric Humanoid `CharacterRig` parity**: Refactoring `characterId === 'kandy'` to descriptor-driven `isHumanoid` / `capabilities` must preserve ALL Kandy-specific rigs (hoodie, trousers-down boxers, toilet paper, kettle, mug, spray bottle, laser pointer, Thor armor + Mjölnir, smoking rings) while giving all 6 visitors their exact heights (`1.40m` Hope → `1.85m` Max), outfits, eyewear, and `k_hips`/`k_torso` animation clips.
3. **Species-based Chat Discovery & 3-Way Human Groups**: `allPets` MUST check `species !== 'human'` (so 2 visiting humans chatting is never `'pet_moment'`), 3 co-located humans within `4.8m` must generate 3-way candidate groups, and reversed speaker pairs must remain canon-safe.
4. **DOM Controller Leaks & Real Event Handling**: `happy-dom` tests for `MobileViewportController` and `WorldInteractionController` must exercise real DOM elements, `window` `pointerup`/`pointercancel`/`blur` resets, and side-rail attach/detach roundtrips without leaking global listeners.
5. **180s Seeded 4-Director Soak Determinism & Invariants**: Running the 180s soak test (`Activity + Pet + SetScene + ManualActionQueue`) twice with the same seed must produce identical final states, finish in `< 4s`, and assert zero `NaN` coords, zero orphaned `inScriptOverride` without a lease, zero vanished protected toys, and zero floor burial.

---

### Task 1: Unified `castRegistry.ts`, `ActorRegistry.ts`, & Seeded PRNG (`src/sim/rng.ts`)
**Files:**
- Create: `src/config/castRegistry.ts`, `src/sim/ActorRegistry.ts`, `src/sim/rng.ts`
- Modify: `src/data/priorityRulesData.ts`, `src/main.ts`
- Test: `tests/v249VisitorsFoundation.test.ts`

**Interfaces:**
- Produces: `CastMemberId`, `HumanVisitorId`, `CastArchetype`, `HumanoidClassicPalette`, `RigDescriptor`, `CAST_REGISTRY`, `CORE_RESIDENT_IDS`, `HUMAN_VISITOR_IDS`, `getCastDescriptor(id)`
- Produces: `ActorRegistry` (`register`, `unregister`, `get`, `getAgent`, `getRig`, `has`, `getActive`, `getActiveAgents`, `getByRole`, `getBySpecies`, `getResidents`, `getVisitors`, `clear`)
- Produces: `createSeededRng(seed)`, `simRandom()`, `setSimRng(fn | null)`, `withSeededRng(seed, fn)`

- [ ] **Step 1:** Write RED tests in `tests/v249VisitorsFoundation.test.ts` verifying all 12 `CAST_REGISTRY` descriptors (live speeds, canon heights `1.40m` Hope / `1.85m` Max / `0.437m` Milo, `Lacey` display name), `ActorRegistry` dynamic visitor add/remove/query, and `withSeededRng` determinism + cleanup.
- [ ] **Step 2:** Run `vitest run tests/v249VisitorsFoundation.test.ts` — verify RED.
- [ ] **Step 3:** Implement `src/config/castRegistry.ts`, `src/sim/ActorRegistry.ts`, `src/sim/rng.ts`, wire `priorityRulesData.ts` speeds to `CAST_REGISTRY`, and wire `main.ts` core 5 residents + Ginger through `ActorRegistry`.
- [ ] **Step 4:** Verify GREEN (`vitest` + `tsc --noEmit`) and commit.

### Task 2: Parametric Humanoid Classic Builder & Data-Driven `CharacterRig`
**Files:**
- Modify: `src/render/CharacterRig.ts`, `src/render/classic/ClassicCharacterBuilders.ts`
- Test: `tests/v249VisitorsFoundation.test.ts`

**Interfaces:**
- Consumes: `getCastDescriptor`, `CastMemberId`, `RigDescriptor`, `HumanoidClassicPalette`
- Produces: `CharacterRigId = CastMemberId`; `CharacterRig` supports constructing & animating all 6 Phase 3 visitors (`max`, `suky`, `lacy`, `gavin`, `maggie`, `hope`) with descriptor-driven `targetHeight`, `headSocketY`, `carrySocket`, `isHumanoid`, and `capabilities`.

- [ ] **Step 1:** Write RED tests verifying `new CharacterRig(id)` for all 6 visitors builds a valid humanoid mesh scaled to each visitor's canon height (`hope` noticeably shorter ~`1.40m`, `max` taller ~`1.85m`, `gavin` has dark sunglasses, `suky` has sari drape, zero errors on `syncAndUpdate`), while Kandy's bespoke rig & Thor/smoking/toilet controls remain intact.
- [ ] **Step 2:** Verify RED.
- [ ] **Step 3:** Refactor `CharacterRig.ts` hardcoded `characterId === 'kandy'` branches to `isHumanoid` / `capabilities` / `descriptor` and implement `buildParametricHumanoidProcedural(descriptor)` in `ClassicCharacterBuilders.ts`.
- [ ] **Step 4:** Verify GREEN (`vitest run tests/v249VisitorsFoundation.test.ts tests/v233Amendments.test.ts tests/humanoidAdapter.test.ts tests/meshBounds.test.ts` + `tsc`) and commit.

### Task 3: Sparse `ReplayFrame.agents`, Visitor-Safe `SleepBubbleController`, & Species-Based `ChatDiscovery.ts`
**Files:**
- Create: `src/sim/ChatDiscovery.ts`
- Modify: `src/sim/ReplayRecorder.ts`, `src/app/ReplaySessionController.ts`, `src/dialogue/sleepDreams.ts`, `src/app/SleepBubbleController.ts`, `src/main.ts`
- Test: `tests/v249VisitorsFoundation.test.ts`

**Interfaces:**
- Consumes: `ActorRegistry`, `CharacterAgent`, `DialogueRoom`
- Produces: `ReplayFrame.agents: Record<string, ReplayAgentSnapshot>`, `pickSleepBubbleChoice(characterId: string, ...)`, `discoverChatCandidates(indoorFree, maxDist?)`, `classifyChatActivity(speakers, room)`

- [ ] **Step 1:** Write RED tests covering: (a) sparse `ReplayRecorder.sampleAt` with a visitor present in frame B but absent in frame A (and vice versa), (b) `SleepBubbleController` + `pickSleepBubbleChoice` for napping visitors (`max`, `hope`, unknown ID) with zero crashes, (c) `discoverChatCandidates` + `classifyChatActivity` returning `'hanging_out'` (never `'pet_moment'`) for 2 visiting humans and discovering 3-way human groups (`['kandy', 'max', 'gavin']`) when co-located within `4.8m`.
- [ ] **Step 2:** Verify RED.
- [ ] **Step 3:** Implement `src/sim/ChatDiscovery.ts`, update `ReplayRecorder.ts`, `ReplaySessionController.ts`, `sleepDreams.ts`, `SleepBubbleController.ts`, and wire `main.ts`.
- [ ] **Step 4:** Verify GREEN (`vitest` + `tsc`) and commit.

### Task 4: `happy-dom` Controller Tests (`MobileViewportController`, `WorldInteractionController`, `ReplaySessionController`)
**Files:**
- Modify: `package.json` (`happy-dom` devDependency)
- Create: `tests/v249ControllersDom.test.ts` (`// @vitest-environment happy-dom`)

- [ ] **Step 1:** Install `happy-dom` devDependency cleanly.
- [ ] **Step 2:** Write comprehensive `happy-dom` DOM & event tests exercising real `MobileViewportController` class/rail transitions & iPad soft-keyboard protection, real `WorldInteractionController` `window` `pointerup`/`pointercancel`/`blur` pointer tracking & depth-sorted hit arbitration, and real `ReplaySessionController` + `ReplayBarController` sparse visitor playback & slider scrubbing.
- [ ] **Step 3:** Run `vitest run tests/v249ControllersDom.test.ts` — verify GREEN + zero global listener leaks, then commit.

### Task 5: 180-Second Deterministic Seeded 4-Director Soak Test
**Files:**
- Create: `tests/v249FourDirectorSoak.test.ts`

- [ ] **Step 1:** Implement a 180-second deterministic seeded 4-director soak test (`HouseholdActivityDirector` + `PetBehaviorDirector` + `SetSceneDirector` + `ManualActionQueue` + `AgentLeaseManager` under `withSeededRng(20260249, ...)`) asserting all invariants on every tick (zero `NaN`, zero orphaned `inScriptOverride` without a lease, zero vanished Milo protected toys, zero floor burial, bounded queue lifetimes, and exact cross-run seed determinism).
- [ ] **Step 2:** Run `vitest run tests/v249FourDirectorSoak.test.ts` — fix any invariant violation revealed by the soak via strict RED→GREEN, verify fast `< 4s` green pass, and commit.

### Task 6: Version Bump (`V2.49`), Guide/Bible Sync, Full Verification, Fresh Pro Review, Live Browser QA, & Tag `v2.49`
**Files:**
- Modify: `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`

- [ ] **Step 1:** Bump build version to `V2.49` (`2.49.0`) and update `Docs/PROJECT_BIBLE.md` + `Docs/BEHAVIORS_AND_SCENES.md` with Track 4 Phase 3 Foundation milestones.
- [ ] **Step 2:** Run sequential `tsc --noEmit`, full `vitest run`, `vite build` (verify `ClassicCharacterBuilders` stays code-split!), commit.
- [ ] **Step 3:** Dispatch fresh Pro whole-branch code reviewer across `46f8ce2..HEAD`; fix any Critical/Important findings in ONE TDD pass, commit, and re-verify full triad.
- [ ] **Step 4:** Restart Vite dev server (`http://127.0.0.1:5200/`), run live browser QA (`Model: "flash"`), inspect host-verified screenshot via `read_file`.
- [ ] **Step 5:** Create annotated Git tag **`v2.49`**, test non-interactive push, and deliver final completion report with Rulings & Deferred Minors.
