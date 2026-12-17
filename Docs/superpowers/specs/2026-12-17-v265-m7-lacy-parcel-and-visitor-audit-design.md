# V2.65 (Milestone 7) — Collect Lacy's Package & Pre-Visitors Human Generalization Design Spec

**Date**: 2026-12-17  
**Target Version**: `V2.65` (`2.65.0`, tag `v2.65`)  
**Milestone**: 7 of 7 (Final Pre-Visitors Master Roadmap Milestone)  
**Scope**: Neighbour Lacy's doorstep parcel collection flow (SMS text -> phone reply -> Front Door exit -> South pavement stroll -> smooth off-street vanish & return cradling 3D cardboard courier box -> stack up to 3 visible parcels indoors beside Front Door + Officer Billie Parcel Security Inspection cameo + Clear Stack pickup simulation), plus final `species === 'human'` generalization audit ahead of Phase 3 Human Visitors.

---

## 1. Visual & Environmental Design (Zero Extra PointLights)

### 1.1 Extended South British Pavement (`src/render/models/frontGardenStructure.ts` & `GardenEnvironment.ts`)
- Extend the East British footpath (`pavement`), granite kerb (`kerb`), and tarmac road (`road`) southward from `Z = +11.0m` to `Z = +15.6m` (length `19.4m`, centered at `z = 5.9m`, `X = 15.18..21.05m`), with street dashed center markings extending to `Z = 14.2m`.
- Update `isClearOfHouseAndPatio` in `src/render/GardenEnvironment.ts` (`z <= 15.8`) so zero instanced grass tufts poke through the extended pavement or tarmac.
- Strictly `0` PointLights added.

### 1.2 Sculpted 3D Courier Parcel & 3-Box Stack (`src/render/models/lacyParcel.ts`)
- `buildLacyParcelPropMesh()`: corrugated brown kraft cardboard box (`0.34m × 0.24m × 0.28m`) with tan packing tape seam, procedural canvas shipping label (`"LACY · NO. 33"` + barcode lines), and red `"FRAGILE"` sticker. Mounted identically on BOTH 3D GLB (`GlbKandy_LacyParcel`) and Classic (`ClassicKandy_LacyParcel`) rigs and whitelisted in `CharacterRig.setCarriedItem()` (zero fallback `Prop_CoffeeMug`).
- `buildLacyParcelStackMesh()` + wrapper-safe `updateLacyParcelStackMesh(root, count)`: 3-box hallway stack (`LacyParcelStack_Root`, `LacyParcel_Box1`..`3`) with natural slight box size/rotation variation, placed by default in the open NE hallway corner `(24, 0)` (`x = 12.24, y = 0, z = 0.26`) right beside the Front Door (`z = 1..2`) and Filing Cabinet (`(22..23, 0)`), with automatic Build Mode fallback to the nearest open walkable tile near `(23, 1)`.
- Managed by `DollhouseVfxController.setLacyParcelStackVFX(count, pos?)` (respecting Downstairs/Upstairs floor cutaway visibility and exposing `getLacyParcelStackTarget()` for direct 3D raycast clicks).

---

## 2. Dual-Rig Poses, Held Prop & Off-Street Visibility

- **`src/render/poses/humanParcelPoses.ts`**:
  - `carry_parcel`: Both upper arms angled forward-inward & forearms bent ~90° cradling `lacy_parcel` squarely at waist-chest height (`HumanoidGlbAdapter` keeps native `'walk'` leg locomotion active during walking so Kandy strides naturally down the pavement while holding the box steady!).
  - `place_parcel`: Smooth hip/spine forward bend lowering the cardboard box neatly onto the indoor stack before standing back up.
- Registered in `src/render/poses/index.ts`, `HUMAN_PRECISION_ACTIONS` (`layeredIdle.ts`), `ALL_KANDY_ACTIONS` / `ALL_CARRIED_PROPS` (`CharacterRig.ts`), and `RigInspectorController.ts`.
- **`CharacterAgent.offStreetHidden`**: boolean flag (`false` by default) mirrored in `ReplayAgentSnapshot` and applied to `rig.root.visible` in `src/main.ts`, enabling Kandy to smoothly step off-street at Lacy's doorstep (`Z = 14.2m`) and reappear cradling the parcel.

---

## 3. Simulation State Machine (`src/sim/activities/LacyParcelModule.ts`)

1. **Preconditions & Cap**:
   - Requires `actor.species === 'human'`, `lacyParcelCount < 3`, `s.doorPhase === 'idle'`, `s.gingerIntruderPhase === 'idle'`, actor indoors & not on stairs/inScriptOverride.
   - Autonomous daytime trigger (`morning` / `afternoon`, `routines.lacyParcel`, default `cooldownSec: 210`).
2. **Phase Sequence**:
   - `phone_pull_out` (`0.9s`): plays `'phone_text_chime'`, shows Lacy SMS bubble (`"Hey Kandy! Courier left a parcel on my doorstep — any chance you could grab it for me? 🌷📦"`), equips `'smartphone'`.
   - `phone_reply` (`1.8s`): `phone_doom_scroll` + Kandy reply bubble (`"On it, Lacy! Popping down the street to grab it now! 👍📱"`).
   - `phone_put_away` (`0.7s`): pockets smartphone (`carriedItem = 'none'`).
   - `to_front_door_out`: A* walk to inside Front Door `(24, 1)` (under `LOCK_PRIORITY.casual`).
   - `stepping_out`: upgrades lease to `LOCK_PRIORITY.door` (prevents Rani Door Service from colliding while Kandy is outside on the street!), opens Front Door, steps smoothly onto slate doorstep `(13.08, 1.0)`, marks `isOutdoors = true`, closes Front Door unless Rani is using it.
   - `walk_south_pavement`: obstacle-free waypoint glide across stepping stones `(14.48, 1.55)` -> open front gate `(15.72, 1.62)` -> South down pavement past BMW `(16.05, 7.6)` -> South street end `(16.05, 14.2)`.
   - `away_at_lacy` (`lacyParcelAwaySec = 2.4s`): sets `person.offStreetHidden = true` while picking up parcel from Lacy's doorstep -> reappears with `offStreetHidden = false`, `carriedItem = 'lacy_parcel'`, `kandyAction = 'carry_parcel'`, facing North.
   - `walk_north_pavement`: glides back North along `(16.05, 7.6)` -> `(15.72, 1.62)` -> `(14.48, 1.55)` -> doorstep `(13.08, 1.0)`.
   - `stepping_in`: opens Front Door, steps inside onto `(24, 1)` (`isOutdoors = false`), closes Front Door, downgrades lease back to `LOCK_PRIORITY.casual`.
   - `to_parcel_stack`: resolves open indoor drop tile (`(24, 0)` if open, else nearest walkable tile near `(23, 1)`), walks beside it.
   - `placing_parcel` (`1.25s`): plays `place_parcel`, increments `lacyParcelCount` (`Math.min(3, +1)`), updates 3D stack VFX, plays `'parcel_set_down'`, clears carried item, and invokes **Officer Billie Parcel Security Inspection** cameo if Billie is free on Floor 0!
3. **Officer Billie Parcel Inspection Cameo**:
   - Acquires `LOCK_PRIORITY.casual` on Billie -> Billie trots beside the newly stacked parcel -> sniffs & flashes Police Halo briefly (`2.6s`) -> announces `"Package scanned. Zero catnip contraband detected. Perimeter secure. 🛡️📦"` -> cleanly releases lease & resets `statusLabel = 'Chilling'`.
4. **Bulletproof Interruption & Clear Stack**:
   - `teardownLacyParcel()` ALWAYS restores `offStreetHidden = false`, `carriedItem = 'none'`, `kandyAction = 'none'`, safely relocates `person` indoors to `(24, 1)` / nearest walkable tile if interrupted outdoors, closes Front Door safely, and releases Billie's cameo without losing previously stacked parcels.
   - `clearLacyParcelStack(callbacks)` simulates Lacy/Hope picking up the stack (`lacyParcelCount = 0` + hides 3D stack + toast/bubble); `Reset Layout` also resets `lacyParcelCount = 0`.

---

## 4. Controls, Replay, Visitor Audit & Docs

- **Entrypoints**: Front Door click menu (for any `species === 'human'`), direct 3D click on the stacked parcels (`kind: 'lacy_parcels'`), Kandy right-click pill menu, SIM Studio Controls (`lacyParcel` + `lacyParcelAwaySec`), and Test Harness scenario `collect_lacy_package`.
- **Replay**: `ReplayVfxState.lacyParcelCount` + `ReplayAgentSnapshot.offStreetHidden`.
- **Pre-Visitors `species === 'human'` Audit**: Verify all shared human modules (`ArcadeAndReadingModule`, `TvGamingAndQuirksModule`, `WardrobeAndLaundryModule`, `BathroomHygieneModule`, `GymRoutineModule`, `LacyParcelModule`, `ObjectMenuRegistry`) accept any `species === 'human'` actor (`max`, `suky`, `lacey`, `gavin`, `maggie`, `hope`) cleanly with zero unintended `'kandy'` hardcodes.
- **Living Docs & Version Bump (`V2.65`)**: `version.ts`, `package.json`, `index.html`, `lab.html`, `anim-preview.html`, `guide.html` (`40` Living Household Routines), `guideMain.ts`, `priorityRulesData.ts` (`15` shared objects, `38` master matrix rows), `BEHAVIORS_AND_SCENES.md`, `PROJECT_BIBLE.md`.
