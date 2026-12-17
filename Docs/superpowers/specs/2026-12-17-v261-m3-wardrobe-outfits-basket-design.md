# V2.61 (Milestone 3) Design Spec — Bigger Wardrobe (`CharacterOutfitSystem`), Bedroom 1 Washing Basket & Brisk Sims Spin-Change

**Date**: 2026-12-17  
**Target Version**: `V2.61` (Tag `v2.61`)  
**Dependencies**: Builds on `V2.59` (Rig Inspector, Modular Pose Library, `ObjectMenuRegistry`) & `V2.60` (Quirks & Live Screens). Prepares foundation for `V2.62` (Bed Sheets & Washing Machine), `V2.63` (Bathroom Shower + Privacy Blur), and `V2.64` (Spare Room Gym Shorts-Only Routine).

---

## 1. Goals & Locked User Decisions
1. **Bigger Wardrobe (`CharacterOutfitSystem`, `src/config/outfits.ts`)**:
   - Supports T-shirts, Man Utd matchday shirt, additional hoodies, black & navy jogging pants, stone chinos, gym shorts-only kit, cosy slippers, smart casual shoes, trainers, and barefoot across **both 3D GLB (`HumanoidGlbAdapter`) and Classic (`CharacterRig`)** rigs.
   - Zero external Blender exports and zero extra GLB downloads: uses 5-region bind-pose triangle partitioning + luminance-normalized garment shading + bone-attached bare limbs/slippers/feet/Man Utd crest on `kandy_avaturn.glb`.
   - Exposes reusable animated 3D Sims **Privacy Blur** (`privacyBlur`) for M5 Shower & Rig Inspector preview.
2. **Bedroom 1 Washing Basket (`washing_basket_1`)**:
   - **Locked User Placement (Pick C)**: `floor: 1, x: 17, z: 3, rotation: 270` — flush against Bedroom 1's West divider wall just inside the Bedroom 1 door (`z = 0..1`), with open approach at `(18, 3)`.
   - Woven wicker hamper with cotton liner, rope handles, bamboo lid, and dynamic dirty-laundry fill mound (`0..6` items) synced to live sim + 60s DVR Instant Replay.
   - Additive `v2.61_bedroom_washing_basket` migration in `layoutStorage.ts` preserves existing saved layouts.
3. **Clothes-Changing Behaviour (`WardrobeAndLaundryModule.ts`)**:
   - **Locked User Style**: Brisk Sims 360° spin-change with soft sparkling puff VFX (`0` PointLights) swapping outfits mid-spin, followed by carrying the worn clothes bundle (`laundry_bundle`) to the Bedroom 1 Washing Basket and tossing it in!
   - Works for `species === 'human'` (Kandy + Phase 3 visitors), supports direct outfit selection via Wardrobe click menu, right-click Kandy pill, autonomous daily outfit changes, and SIM Studio / Test Harness.
4. **Admin Rig Inspector & DVR Replay Parity**:
   - Add `Outfit` selector (all 10 outfits + `shower_bare`) and `Privacy Blur` toggle to `RigInspectorController`.
   - Record `outfit`, `privacyBlur`, and `hamperFillCount` in `ReplayRecorder` / `ReplaySessionController`.
5. **Strict Invariants**:
   - Fixed **4-PointLight** budget (0 added PointLights).
   - Dual-rig (3D GLB + Classic) parity for every outfit, pose, prop, and privacy blur.
   - Zero existing furniture moved; 100% green `tsc --noEmit`, Vitest, `vite build`, and live browser QA.
