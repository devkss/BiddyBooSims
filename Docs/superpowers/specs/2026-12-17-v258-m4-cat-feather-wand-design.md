# V2.58 (Milestone 4) — Cat Feather Stick Toy Design Spec

**Date:** 2026-12-17  
**Version:** `V2.58` (`2.58.0`, tag `v2.58`)  
**Status:** Animations & 3D Prop Approved in Live Preview Studio (`/anim-preview.html`)

---

## 1. Goal & Scope
Add a **Cat Feather Stick Toy** (`cat_feather_wand` / `cat_feather_wand_1`) beside Milo's under-TV toys in the Living Room:
- **Strict Holder Exclusivity:** **ONLY Kandy or Milo** can pick up and wave the feather stick toy. Cats (`rani`, `raja`, `billie`) can never pick it up.
- **Dual-Holder Ergonomics & 3D Prop Physics:**
  - **Standalone Floor Prop (`buildCatFeatherWandMesh`):** Beechwood dowel + teal soft foam grip + crimson trim collar + silver eyelet + curved white elastic cord + gold brass jingle bell + 5-feather plume (`0` `THREE.PointLight`s, strictly within `1×1` tile).
  - **Held Articulated Wand (`buildHeldCatFeatherWandMesh`):** Mounted in **Kandy's right hand** (`GlbKandy_HeldFeatherWand` / `ClassicKandy_HeldFeatherWand`) and clamped squarely inside **Milo's mouth/jaws** (`jaw_04` true-jaw alignment on 3D GLB Milo + `quadHead` snout on Classic Milo) with world-gravity-aligned 3-segment elastic string & feather flutter physics (`animateHeldCatFeatherWand`).
- **Nearest-Cat Play & Last-Second Whip-Away (`evaluateFeatherPlayCycle`, 3.6s lockstep loop):**
  - Holder carries the wand to the **nearest awake, free indoor cat** (`raja`, `billie`, `rani` sorted by distance).
  - Cat stalks low (`0..1.45s`) → drops into a gyro-stabilized hip butt-wiggle (`1.45..2.20s`) → launches a ballistic hind-leg pounce swiping empty air (`2.20..2.85s`) as Kandy/Milo **always whips the feather cleanly away at the last instant!** → lands baffled (`2.85..3.60s`).
- **Queen Rani Selective / Regal Disdain Rule:**
  - **Milo → Queen Rani:** Rani **ALWAYS refuses with icy regal disdain** (`feather_disdain`: brief unimpressed sniff → chin-up 65° cold-shoulder head turn away + annoyed tail-tip flick). Milo then moves on to the next nearest cat (or puts the wand back home if no cat is free).
  - **Kandy → Queen Rani:** Rani is **selective** (`simConfig.probabilities.featherRaniAcceptKandy`, default `0.45`): sometimes indulging Kandy in dignified royal pounces (`feather_pounce`), otherwise refusing regally (`feather_disdain`) so Kandy moves on to the next nearest cat.

---

## 2. Placement & Zero-Conflict Floor Navigation (`nonBlockingFloorProp`)
- All existing under-TV items stay completely untouched (`milo_teddy_1` at `12,0`, `milo_blanket_1` at `13,0`, `milo_ball_1` at `14,0`, `milo_tug_rope_1` at `15,0`).
- `cat_feather_wand` declares `nonBlockingFloorProp: true` on `SmartObjectDef` (`src/config/catalog/types.ts` + `src/sim/WorldRegistry.ts`):
  - Placed at **`(floor: 0, x: 15, z: 1, rotation: 0)`** right next to `milo_tug_rope_1` & `milo_ball_1`.
  - Does NOT block `NavGrid` tile `(15, 1)`, preserving `milo_tug_rope_1`'s `(15, 1)` approach tile and seamless floor navigation while preventing overlapping floor furniture or duplicate non-blocking floor props in Build Mode!
  - Its own `interactionSlots` has `approachOffset: { x: 0, z: 1 }` (`15, 2`), `allowedSpecies: ['human', 'dog']` (never `'cat'`).
  - Declarative migration `v2.58_living_cat_feather_wand` in `src/sim/LayoutStorage.ts` auto-grants `cat_feather_wand_1` once to returning localStorage layouts.

---

## 3. Activity Architecture (`src/sim/activities/FeatherWandModule.ts`)
- Registered on `HouseholdActivityDirector` with `LOCK_PRIORITY.casual` (`ownerId: 'feather_wand'`).
- **Phases:** `'idle' | 'to_wand' | 'approaching_cat' | 'rani_disdain' | 'teasing_pounce' | 'returning_wand'`.
- **Single-Wand Ownership & Guaranteed Restore:**
  - Picking up the wand uses `callbacks.runTransientWorldMutation(() => registry.removeObject(wandId))` and sets `holder.carriedItem = 'feather_wand'`.
  - `teardownFeatherWand(agents, registry, callbacks, grid)` unconditionally restores `cat_feather_wand` to `WorldRegistry` (falling back to nearest walkable tile if home tile became occupied), clears `carriedItem`, resets `kandyAction`/`miloAction`/`catAction`, releases leases, and grounds indoor non-stair agents safely.
  - Preempted cleanly by `cancelAll`, `cancelInterruptibleRoutinesForAgent`, `tidyForSetScene`, Ginger Intruder evacuation, Queen Rani Royal Door Service, and manual clicks.
  - `hasToyInWorldOrActiveRoutine` includes `'cat_feather_wand'` so queued actions wait instead of dropping mid-carry.
- **SIM Config, UI & Docs:**
  - `simConfig.ts`: `routines.featherWand` (`enabled: true, cooldownSec: 72`), `durations.featherPlaySec` (`10.8`), `probabilities.featherRaniAcceptKandy` (`0.45`).
  - Right-click pill menus: Kandy (`🪶 Tease Cat w/ Feather Stick`), Milo (`🪶 Wave Feather Stick for Cat`); world clicks on `cat_feather_wand_1` route Kandy/Milo to play and gently bounce cats with a fun bubble.
  - Test Harness: `kandy_feather_wand_play` & `milo_feather_wand_play` scenarios.
  - Priority Rules Matrix (`9 -> 10` shared objects, `30 -> 31` master rows), Cast & Behaviors Guide (`29 -> 30` Living Household Routines), `Docs/BEHAVIORS_AND_SCENES.md`, `Docs/PROJECT_BIBLE.md`.
