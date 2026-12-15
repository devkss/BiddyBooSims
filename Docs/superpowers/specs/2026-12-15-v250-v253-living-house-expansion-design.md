# BiddyBooSims Living House Expansion (`V2.50`–`V2.53`) — Approved Master Design Spec

**Date**: 2026-12-15  
**Baseline**: `V2.49` (`69f84c6`, tag `v2.49` — 205 Vitest tests across 25 suites)  
**Approved Concept Sheets**:
- `biddyboosims_livingroom_concept_sheet_v2_1797345825346.jpg` (2-Player Retro Arcade Machine, White & Oak Bookshelf, Open Comic / IT Manual / Sport Book)
- `biddyboosims_breakfast_sink_birds_concept_sheet_3d_1797345835723.jpg` (Cereal & Cooked Breakfast sets, Dirty Kitchen Sink Dishes, Robin / Blue Tit / Blackbird)

---

## 1. Vision & Goals
Make the BiddyBooSims 3D dollhouse feel calmer, richer, and more lived-in across every floor and garden:
1. **Unhurried Daily Pace**: Cats snooze more often and longer, Milo naps on his blanket more regularly during the day, and Kandy savours longer smoke and coffee breaks instead of rushing between tasks.
2. **Direct Behaviour Queueing**: Right-clicking any bottom character pill (or long-pressing on touchscreens) reveals that character's signature behaviours and queues the selected action cleanly into `ManualActionQueue`.
3. **Billie's Security Walk**: Regular room-by-room and garden perimeter patrol with live inspection remarks (knocked tabletop items, Raja's torn bathroom toilet paper, or "sector clear").
4. **Living Room East Wall Expansion**: A 2-Player Retro Arcade Machine (blank matte CRT screen for now; 1P or 2P human play with high-score cheers/moans) and a White Bookshelf with Natural Oak Shelves (Comics, IT Manuals, Sport Books) placed in the existing 3-tile (`1.50m`) gap (`z = 3..5`, `x = 24`) between the Front Door and `striped_yellow_chair_1` — **moving zero existing furniture**.
5. **Resumable Reading & Kandy's Breakfast + Kitchen Sink Washing-Up**:
   - Human characters take a Comic, IT Manual, or Sport Book, sit on the sofa or armchair, flip pages periodically, and park the book on the Coffee Table if interrupted before returning to resume reading.
   - Kandy makes **50/50 Cereal or Cooked Breakfast** automatically during **8:00 AM–11:00 AM UK time** (or anytime via his right-click character pill menu), using the Fridge, Kitchen Counter, head-height & floor cupboards, Hob, Sofa/Coffee Table, and Kitchen Sink.
   - Rani's Door Service and Ginger Intruder **pause & resume** Breakfast cleanly (parking carried items on the nearest counter/table, handling the interruption, then picking up and resuming).
   - Used breakfast bowls, plates, frying pan, and cutlery remain visibly stacked in the Kitchen Sink until Kandy next enters the Kitchen and washes + puts them back in cupboards.
   - Architecture is intentionally reusable for future **Lunch** (ham/cheese sandwich + coffee) and **Dinner** (chicken & veg in oven) milestones.
6. **Living Garden & Object-Aware Wildlife**:
   - Unified Outdoor Obstacle & Waypoint Graph so birds and squirrels never walk through fences, walls, or patio furniture (birds fly over fences to feeders).
   - Extra ambient British feeder birds (Robin, Blue Tit, Blackbird) visiting existing garden feeders.
   - All 4 pets can sit/snooze on the existing West Patio sofa & rattan chair, roll on the lawn, and play with birds/squirrels; Raja & Milo can extend chase play outdoors; Billie & Rani can wander the garden (Rani still demands Kandy open the door and refuses rain).
   - Kandy can walk out the Back Door (opening/closing it) to sit on the West Patio seat and smoke while watching the animals play.

---

## 2. Global Constraints
- **Zero existing furniture moved**: East Wall additions fit strictly inside `x = 24, z = 3..4` (`1.0m` 2-Player Arcade) and `x = 24, z = 5` (`0.5m` White & Oak Bookshelf).
- **Blank arcade screen**: Leave the arcade CRT screen dark/matte blank until the future TV/Monitor/Arcade screen pass.
- **4-PointLight GPU budget**: Zero new `PointLight`s anywhere in house or garden; stay crisp at 60 FPS on Desktop and Mobile Landscape.
- **Dual-rig parity**: Any new carried prop or animation pose works cleanly on **both** 3D GLB rigs (`HumanoidGlbAdapter` / `QuadrupedGlbAdapter`) and Classic procedural rigs (`CharacterRig`).
- **Priority & lease safety**: Every new routine acquires leases via `AgentLeaseManager`, yields autonomous Tier 4 triggers to `isAgentReservedForManual`, uses `releaseScriptSafely()`, and passes the 180s deterministic 4-director soak test.
- **Single-source-of-truth & save safety**: Existing user `localStorage` layouts receive declarative migrations; `SIM_CONFIG` keeps all new durations/cooldowns tuneable in SIM Studio.

---

## 3. Approved 4-Milestone Delivery Roadmap

| Milestone | Version | Scope |
| :---: | :---: | :--- |
| **1** | **`V2.50`** | Calmer Pace (cats/Milo napping, longer Kandy smoke & coffee), Right-Click Character Pill Behaviour Menu (desktop right-click + mobile long-press), & Billie's Room + Garden Security Walk |
| **2** | **`V2.51`** | Living Room 2-Player Arcade Machine (1P/2P + high-score cheer/moan), White & Oak Bookshelf (Comics / IT Manuals / Sport Books), `LayoutStorage` migration, & Resumable Reading Routine |
| **3** | **`V2.52`** | Reusable Resumable Meal Engine, Kandy Breakfast (50/50 Cereal / Cooked, 8:00–11:00 AM UK auto + right-click trigger), Rani Door & Ginger Intruder pause/resume prop parking, & Kitchen Sink Dirty-Dish Stack + Wash-Up Routine |
| **4** | **`V2.53`** | Unified Outdoor Obstacle & Waypoint Graph (fence-aware birds & squirrels), Ambient British Feeder Birds (Robin, Blue Tit, Blackbird), West Patio Furniture Pet Snoozing, Kandy Back-Door Garden Smoke, Outdoor Raja+Milo Chase, & Billie/Rani Lawn Play/Rolls |
