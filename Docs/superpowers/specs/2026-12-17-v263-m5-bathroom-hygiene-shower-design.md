# V2.63 (Milestone 5) — Upstairs Bathroom Hygiene: Wash Face, Brush Teeth & Over-Bath Shower

**Date:** 2026-12-17  
**Version Target:** `V2.63` (`2.63.0`)  
**Scope:** Milestone 5 of the approved Pre-Visitors Roadmap (`V2.59`–`V2.65`).

---

## 1. Goals & User Experience
1. **Wash Face & Brush Teeth (`bathroom_sink_1`)**:
   - Humans (`species === 'human'`, starting with Kandy) can wash their face, brush their teeth, or run a combined Morning/Evening Freshen-Up at the upstairs `Oak Vanity Sink & Lit Mirror`.
   - Reuses the existing `setBathroomTapVFX` water stream + splash + soap bubbles, introduces dedicated `wash_face` and `brush_teeth` poses (both 3D GLB and Classic), and adds a sculpted held 3D `toothbrush` prop (sky-blue handle, crisp white bristles, mint toothpaste foam) whitelisted in `CharacterRig.setCarriedItem()` (zero fallback coffee mug).
   - Preserves Queen Rani's **Enchanted Magic Mirror** on `bathroom_sink_1` 100% intact and respects sink/bathroom contention cleanly.
2. **Over-Bath Shower (`bathtub_1`)**:
   - Humans step cleanly inside `bathtub_1` (`y = FLOOR_HEIGHT + 0.22m`, rotated dynamically with `bathtub.rotation` so Build Mode rotations work!) directly beneath the existing `1.94m` chrome shower head and behind the curved clear glass screen.
   - Switches into `'shower_bare'` with the dense 36-tile animated **Sims Pixel Privacy Blur** (`privacyBlur = true`, locked user preference!), activates falling sparkling water spray + rising warm translucent steam puffs (`setShowerVFX`, strictly **0** new `THREE.PointLight`s!), plays synthesized shower spray audio, and performs the `take_shower` lathering/shower-singing pose with cheerful off-key British singing bubbles.
   - Steps back out onto the bathmat with a brisk Sims 360° spin-change + sparkle puff (`privacyBlur = false`), switching into a fresh contextual normal outfit (`pickContextualWardrobeOutfit`) and carrying worn clothes (`laundry_bundle`) to Bedroom 1's `washing_basket_1` (`toss_hamper`, graceful skip if basket deleted).
   - Supports an optional `postGym` flag so Milestone 6's Gym Routine can chain straight into a hot shower seamlessly.
3. **Bulletproof Privacy & Preemption Invariants**:
   - While actively inside the tub (`entering_tub` / `showering` / `exiting_tub`), acquires `LOCK_PRIORITY.toilet` so casual interruptions and Rani Door Service never barge in mid-shower (matching Toilet privacy!).
   - Any hard teardown (`cancelAll` for Build Mode/Reset Layout, `tidyForSetScene`, hard timeout) ALWAYS turns off `setShowerVFX(false)`, clears `privacyBlur = false`, restores the pre-shower normal outfit (never leaving anyone bare or blurred!), steps the actor safely back onto a walkable Bathroom floor tile (`y = FLOOR_HEIGHT`), clears `toothbrush` / `laundry_bundle`, and releases leases.
4. **Full System Integration**:
   - Menus on `bathroom_sink` & `bathtub` (`ObjectMenuRegistry` + `WorldInteractionController`), Kandy right-click pill actions (`CharacterPillActions`), SIM Studio controls (`bathroomSinkHygiene`, `showerRoutine`, `showerSec`), Test Harness scenarios (`bathroom_freshen_up`, `over_bath_shower`), 60s DVR Replay (`showerVfxActive`, `showerVfxPos`, `showerVfxRot`), Rig & Action Inspector parity (`3D GLB` + `Classic`), Guide (`35` routines) & Docs.

---

## 2. Performance & Invariants
- Fixed **4-`THREE.PointLight` GPU budget** (`0` PointLights added by Shower VFX or Toothbrush).
- All shower water streaks & steam puffs pre-allocated once inside `DollhouseVfxController` and toggled via `.visible` (zero per-frame allocations).
- Every new held prop (`toothbrush`) explicitly whitelisted in `CharacterRig.setCarriedItem()` (zero phantom coffee mug).
- Every new precision action (`wash_face`, `brush_teeth`, `take_shower`) registered in `HUMAN_PRECISION_ACTIONS` (`layeredIdle.ts`) so idle torso/head drift never fights sink/shower animation.
