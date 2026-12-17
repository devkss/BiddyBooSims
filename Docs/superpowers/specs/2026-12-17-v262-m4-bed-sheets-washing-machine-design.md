# Milestone 4 (`V2.62`) — Change Bed Sheets & Full Washing Machine Laundry Loop

## Goal
Ship two deeply satisfying, interlocking Sims-style household chores built seamlessly on top of M3's (`V2.61`) Bedroom 1 **Woven Washing Basket** (`washing_basket_1`) and **`WardrobeAndLaundryModule`**, plus two delightful user-approved **Fun Cast Cameos** (Queen Rani's Fresh-Sheet Inspection & Raja/Billie's Washing-Machine Hypnosis):

1. **Change Bed Sheets Behaviour (`double_bed_1` → `washing_basket_1` → Wardrobe → `double_bed_1`)**:
   - Kandy walks to Bedroom 1's Double Bed (`double_bed_1`), strips the old duvet & sheets (`strip_bed_sheets` — visibly revealing the bare cream fitted mattress while Kandy carries `'old_bed_sheets'`), drops them into the Bedroom 1 **Woven Washing Basket** (`toss_hamper`, appending a `'bed_sheets'` dirty item & updating the visible hamper mound!), walks to the Bedroom 1 Wardrobe to collect fresh crisp linens (`browse_wardrobe`, carrying `'fresh_linens'`), returns to `double_bed_1`, and billows & smooths fresh duvet + matching pillowcases (`make_bed_sheets`, `'bed_sheet_billow'` SFX) cycling cleanly through **5 real-life UK bedding palettes** (`plum`, `sage`, `navy_stripe`, `blush_rose`, `slate_grey`)!
   - **Fun Cast Cameo — Queen Rani's Fresh-Sheet Inspection**: When Kandy finishes making fresh sheets, if **Queen Rani** is free & indoors, she trots over to Bedroom 1 (`cat_bed_nap` on `double_bed_1`), hops onto the newly made duvet, and delivers a smug royal verdict (*"Hmm… acceptable thread count, Kandy. Naturally I claim the exact center immediately! 👑🛏️"*). Strictly non-blocking & interrupt-safe.

2. **Full Washing Machine Laundry Loop (`washing_basket_1` → `kitchen_sink_washer_1` → Async Wash/Spin → `oak_white_dresser_1`)**:
   - **Animated Front-Loading Kitchen Washing Machine (`fittedKitchen.ts`, `0` PointLights)**:
     - Hinged semi-transparent circular **porthole door** (`Washer_DoorPivot`, smoothly swinging open `-1.18 rad` for loading/unloading!).
     - Internal **spinning stainless drum + tumbled colorful clothes + frothy white soap suds ring** (`Washer_DrumSpin`, `Washer_Suds`) visibly rotating behind the glass during `'washing'` & high-RPM `'spin'`!
     - Emissive **Status LED** (`idle` dim / `washing` cyan / `spin` amber / `done` emerald green) + subtle spin-cycle drum vibration (`0` PointLights!).
   - **Two-Stage Async Chore**:
     - **Stage A (Load & Start)**: Triggered autonomously when `dirtyHamperItems.length >= 2` (or manually via **Washing Basket**, **Kitchen Sink & Washer**, **Oak & White Dresser**, or right-click **Kandy pill** — manual trigger gracefully grabs a quick hamper load even if empty!). Kandy walks to `washing_basket_1`, scoops the dirty clothes & sheets (`load_unload_washer`, emptying `dirtyHamperItems` & resetting hamper pile, carrying `'laundry_bundle'`), walks downstairs to `kitchen_sink_washer_1` (`run_washer` slot), swings open the porthole door, loads the drum, closes the door, and starts the cycle (`washerPhase = 'washing'`, `'washer_start'` SFX).
     - **Background Wash & Spin Cycle (~18s scaled by tempo)**: Kandy is **100% FREE** during the wash cycle! Meanwhile, **Fun Cast Cameo — Raja & Billie Washing-Machine Hypnosis**: if free downstairs/indoors, **Raja** or **Billie** trots right in front of the Kitchen Washing Machine porthole, sits transfixed watching the spinning suds & clothes with tilted head & cheeky remarks!
     - **Stage B (Decant & Put Away in Bedroom 1 Dresser)**: When the cycle completes (`washerPhase = 'done'`, cheerful `'washer_chime'` SFX!), Kandy walks back to `kitchen_sink_washer_1` when free (or immediately on manual click), opens the door, decants clean warm folded clothes & bed linens (`load_unload_washer`, carrying `'folded_clean_laundry'`, resetting washer to `'idle'`), walks upstairs to Bedroom 1's **White & Oak 7-Drawer Chest** (`oak_white_dresser_1`), and tucks everything neatly into the drawers (`put_away_dresser`)!

## Technical Architecture & Invariants
- **Strict 4-PointLight Budget**: `0` PointLights added across `bedroomSuite.ts`, `fittedKitchen.ts`, `DollhouseVfxController.ts`, or `CharacterRig.ts`.
- **Dual-Rig Parity (3D GLB + Classic) & Zero Phantom Mugs**:
  - New `KandyRoutineAction` poses in `src/render/poses/humanWardrobePoses.ts` (mirrored on Classic rig): `'strip_bed_sheets'`, `'make_bed_sheets'`, `'load_unload_washer'`, `'put_away_dresser'`.
  - New `CarriedPropKind` props (`'old_bed_sheets'`, `'fresh_linens'`, `'folded_clean_laundry'`) mounted cleanly on BOTH 3D GLB RightHandPropAnchor & Classic Kandy hands, AND strictly whitelisted in `CharacterRig.ts:setCarriedItem()` so `Prop_CoffeeMug` NEVER spawns!
  - New `CatRoutineAction` pose: `'watch_washer'` (mesmerized head-tilt crouch/sit watching the Kitchen washing machine porthole!).
- **Interruption & Build-Mode Safety**:
  - If Bed Sheet Change is preempted mid-routine while bed is stripped, `bedSheetsStripped` immediately restores (`false`) so the bed is NEVER left permanently naked!
  - If Loading Washer is preempted before reaching the machine, the scooped dirty items are cleanly restored back into `dirtyHamperItems` (zero lost laundry!) and washer door latches shut.
  - Background `washing`/`spin` timer keeps ticking cleanly even during casual routines; `cancelAll()` / `resetAllRoutines()` / `onResetLayout()` cleanly reset washer state (`'idle'`), bed sheet state (`'plum'`, unstripped), and cameos!
- **60s DVR Replay Parity**:
  - `ReplayVfxSnapshot` records & restores `bedSheetPalette`, `bedSheetsStripped`, `washerPhase`, `washerDoorOpen`, and `washerDrumAngle`!
- **UI & Tooling**:
  - `ObjectMenuRegistry` menus for `double_bed`, `washing_basket`, `kitchen_sink_washer_run`, and `oak_white_dresser`.
  - Right-click **Kandy pill** actions: `🛏️ Change Bed Sheets` & `🫧 Do Laundry (Washing Machine)`.
  - SIM Studio knobs (`bedSheetChange`, `washingMachine`), Test Harness scenarios (`bed_sheets_change`, `washing_machine_loop`), Guide (`guide.html`, `src/guideMain.ts`), `priorityRulesData.ts`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`, and `V2.62` version bump.
