# BiddyBooSims 3D — Master Project Bible (Living Edition — V2.67)

> [!NOTE]
> **Living Document Status (`V2.67`)**: Phases 0, 1, 2, Phase 4, the **Phase 3 Human Visitors Foundation**, ALL **4 Milestones of the Living House Expansion (`V2.50`–`V2.53`)**, **V2.54**–**V2.58**, ALL **7 Pre-Visitors Master Roadmap Milestones (`M1`–`M7`, `V2.59`–`V2.65`)**, **V2.66** (Kandy Facial Expressions, Natural Sitting, Topological Wardrobe Polish, Man Utd `#7 ROBSON` Back Print, Yellow Black-Seamed Gym Vest & Red Gym Slippers, and Video-Researched Gym Workouts), and **V2.67** (Closed Napping Eyes across all 3D GLB/Classic characters & pets, 15 FK-Calibrated Human Poses, Rig Inspector Prop Hygiene, Handheld Matte-Black TV Remote, Maggie Polish & Pet Wake-Stretch/Ear Twitches) — are **built and tested (`44` Vitest suites, `358` tests)**.
> **Phase 3 (Live Human Visitor Arrivals & Paired Visits)** is next — every shared household routine (`ObjectMenuRegistry`, Arcade, Books, TV/2P Gaming, Wardrobe, Laundry, Bathroom Hygiene, Over-Bath Shower, Gym & Lacy Parcel) is now verified visitor-ready (`species === 'human'`); see Section 3 for the locked-in visitor canon & rules, and see [BEHAVIORS_AND_SCENES.md](BEHAVIORS_AND_SCENES.md) or the interactive **`guide.html`** visual infographic for the complete trigger-by-trigger reference.

---

## 1. Project Vision & Implemented Architecture

### Origin & Evolution
- **Classic Edition (`sims2d.biddyboo.co.uk` — safely parked at `V1.24` in `biddyboo-sims-2d`)**: Started as a 2D Saturday-morning cartoon cutaway screensaver on `www.biddyboo.co.uk` and grew into a beloved living-house sim.
- **3D Dollhouse Edition (`BiddyBooSims`, currently `V2.67` at `sims3d.biddyboo.co.uk`)**: A clean-slate **Vite + TypeScript + Three.js (`0.174`)** 3D *Sims*-inspired living dollhouse focused tightly on Kandy's real-life 2-floor home, pets, and upcoming visitors — deploying statically to Cloudflare Workers (`cf.cmd deploy ./dist`) with a GitHub Pages mirror.

### Implemented Technical Pillars
1. **2-Floor L-Shaped 3D Cutaway Dollhouse (`12.5m × 7.0m`, `0.5m` Tile Grid)**:
   - Smooth orbit/pan/zoom perspective camera (`CameraRig`), Sims-style automatic wall cutaway (`Auto / Down / Up`), furniture back-view cutaway (`FurnitureCutawayController`), and **Downstairs / Upstairs / Full Cutaway** views.
   - Fixed **4-PointLight budget** (`2` room fills + `2` pooled dynamic VFX lights), **Meshopt + WebP-compressed GLBs** (~68% smaller), **InstancedMesh** garden flowers, zero-recompile ghost-material cutaway (`FurnitureCutawayController`), WebGL context-loss recovery (`WebGlContextGuard`), and code-split Admin/SIM Studio/Classic Rig bundles for crisp 60 FPS rendering on Desktop & Mobile Landscape.
2. **Full 3D Skinned GLB Cast + Hot-Swappable Hero Costumes + Classic Rig Fallback**:
   - **Kandy** uses a custom Avaturn GLB (`kandy_avaturn.glb`) retargeted with Mixamo locomotion + Meshy 10-clip daily-life mocap (`mixamo_anims.glb`, `kandy_mocap_pack.glb`), synthesized GPU facial morph targets (`mouthSmile`, `mouthOpen`, `effortGrimace`), natural upright sofa/chair sitting override, topological panel-clean 11-outfit `CharacterOutfitSystem` (including `#7 ROBSON` Man Utd back print and UV-seamed Yellow Gym Vest & Red Gym Slippers), plus sculpted 3D Thor armor (`kandy_thor.glb`) and held Mjölnir (`mjolnir_meshy.glb`).
   - **Queen Rani, Raja, Billie, Milo & Ginger** use custom Meshy rigged quadruped GLBs with embedded idle/walk/run/play/sit/eat/sleep clips, procedural overlay poses, sculpted Royal Tiara (`rani_tiara_meshy.glb`), slim celestial/police halos, and **lazy-loaded full Hero Costume GLBs** (`rani_goddess`, `raja_speedster`, `billie_commander`, `milo_superdog`).
   - One-click **✨ 3D Cast** toggle in the bottom HUD swaps cleanly between the 3D GLB cast and built-in articulated Classic procedural rigs at any time.
3. **True Sims Navigation, Build/Move Mode & Manual Action Queue**:
   - **Multi-Floor A\* Pathfinding + Smooth Steering** (`NavGrid`, `Pathfinder`, `Steering`, `CharacterBounds`, `Occupancy`) with continuous 2D wall/corner clearance, single-agent polite stair-yielding, widened `2.0m` upstairs landing, and flat-floor cat hop-overs / Kandy step-overs.
   - **Build / Move Mode** (`BuildModeTool` + searchable Catalog + `LayoutStorage` with declarative versioned migrations) updates the NavGrid live and persists edits across tabs via `localStorage`.
   - **Manual Action Queue** (`ManualActionQueue`): Any user-requested action queues next in FIFO order when a character is busy instead of being silently dropped.
4. **Modular Simulation & VFX Architecture (`Phase 4 / V2.31+`)**:
   - `HouseholdActivityDirector` coordinates 17 clean domain modules with shared atomic `ActivityState`:
     - `DoorAndIntruderModule` (Queen Rani Front/Back Door Service, Back Door Cat Flap garden trips with patio snoozing & lawn rolls, Ginger Intruder & Officer Billie Police Halo)
     - `KandyRoutinesModule` (Smoke Break, 50/50 Toilet Routine, Full Coffee Routine)
     - `MiloAndTidyModule` (Milo Night/Morning Blanket, Protective Toy Guard, Cat Surface Knock-Offs & Kandy Tidy-Up)
     - `PetPranksAndMirrorModule` (Milo 2× Teddy Routine, Raja Toilet-Paper Unravel Prank, Red Laser Pointer Frenzy, Queen Rani Magic Bathroom Mirror)
     - `BellyAndTugModule` (All-Pets Belly-Up Floor Rolls & Affection/Kandy Rubs, Milo's Rainbow Tug-of-War)
     - `BillieSecurityWalkModule` (Billie's room-by-room & garden perimeter Security Walk patrol with knocked-prop & Bathroom TP alerts)
     - `ArcadeAndReadingModule` (Living Room East Wall 1P/2P Retro Arcade Machine high-score cheer/moan & White/Oak Bookshelf Resumable Reading with Coffee Table book parking)
     - `MealAndKitchenModule` (Reusable Meal Engine — Kandy's 50/50 Cereal & Cooked Breakfast with Rani Door/Ginger pause-and-resume parking + persistent Kitchen Sink Dirty-Dish Stack & automatic next-visit Wash-Up)
     - `GardenLivingModule` + `OutdoorWorldGraph` (Unified fence-aware outdoor visibility graph, Kandy's Back-Door Garden Smoke watching pets from West Patio seats, and Raja+Milo Outdoor West Lawn Chase)
     - `PhoneAndVrModule` (Kandy's right-pocket Mobile Phone Doom-Scrolling seated or strolling + Baker's Rack Shelf 2 Meta Quest VR Headset Gameplay with live + DVR Replay prop suppression)
     - `RaniSwatMiloModule` (Daytime 8am–10pm Queen Rani scold/double-swat → Milo recoil & bolt → organic creased under-blanket cowering with popping Chihuahua eyes → conditional nearby Raja protect, Billie warn Rani, or Kandy single-knee comforting pats if Raja isn't there!)
     - `FeatherWandModule` (Cat Feather Stick Toy `cat_feather_wand` beside Milo's toys — ONLY Kandy in hand or Milo clamped in jaws may lift & wave it for the nearest cat; lockstep stalk → butt-wiggle → ballistic pounce & last-second whip-away; selective Queen Rani for Kandy, ALWAYS 65° regal disdain for Milo!)
     - `TvGamingAndQuirksModule` (Live Wall TV 5-channel watching, 1P/2P Sofa Console Gaming on the unified 6 Hz `AnimatedScreenController`, pet TV reactions, and 5 human micro-idle quirks including real off-face glasses polishing!)
     - `WardrobeAndLaundryModule` (11-outfit `CharacterOutfitSystem` across GLB & Classic rigs, Bedroom 1 Wardrobe spin-change + sparkle puff -> Washing Basket `washing_basket_1`, Bedroom 1 Change Bed Sheets cycling 5 UK duvet palettes + Queen Rani inspection cameo, and Full Kitchen Washing Machine Laundry Loop with hinged glass porthole, spinning sudsy drum, Raja/Billie hypnosis cameo & Bedroom 1 Dresser put-away — all synced to 60s DVR Replay!)
     - `BathroomHygieneModule` (Upstairs Oak Vanity Sink wash face & brush teeth + Over-Bath Hot Shower with 36-tile animated Sims Pixel Privacy Blur, falling water spray, rising steam, shower singing, fresh spin-change & hamper toss — Tier-1 uninterruptible privacy lock!)
     - `GymRoutineModule` (Bedroom 2 Spare Room Mat Circuit — video-researched Press-Ups & 6-phase Full Burpees — plus alternating supinating Dumbbell Curl-to-Press & ballistic hip-before-arms Russian Kettlebell Swings with phase-synced exertion/heavy-breathing facial expressions, Milo/Raja mat cameo, live rack prop hiding, and seamless auto-chaining into Post-Workout Hot Shower!)
     - `LacyParcelModule` (Lacy's SMS parcel errand via Front Door & extended South British pavement past the parked white BMW 335i E93, smooth off-street vanish/reappear, 0..3 stacked courier parcels at NE hallway corner `(24, 0)` with Build Mode fallback & Clear Stack simulation, plus Officer Billie's parcel security scan cameo!)
   - `PetBehaviorDirector` handles Billie's Bowl Guardian & Raja+Milo Best-Pals Tag Zoomies.
   - `SetSceneDirector` (`scenes/hammerScenes.ts`) orchestrates full-cast choreographed Set Scenes with smooth gather, camera lock (freeable with `Esc`), VFX, and staggered post-scene cooldown grace.
   - `AgentLeaseManager` (`LOCK_PRIORITY`) arbitrates exclusive script ownership across `HouseholdActivityDirector`, `PetBehaviorDirector`, and `SetSceneDirector`, preventing cross-routine lock-stealing, preserving mid-staircase climbs via `CharacterAgent.releaseScriptSafely()`, and yielding autonomous Tier 4 starts whenever Tier 3 `ManualActionQueue` has a queued player command.
   - `CAST_REGISTRY` (`src/config/castRegistry.ts`) + `ActorRegistry` (`src/sim/ActorRegistry.ts`) + parametric humanoid classic rigs (`ClassicCharacterBuilders`) + species-based `ChatDiscovery` (`src/sim/ChatDiscovery.ts`) + sparse visitor-aware `ReplayRecorder` / `ReplaySessionController` form the Phase 3 Visitors Foundation.
   - `ReplayRecorder` + `ReplaySessionController` provide a rolling **60-second 3D DVR scrubber** (`-5s`, pause, `1× / 0.5×`, clickable Conversation Log rewind) with sparse dynamic visitor hydration and full Tug-of-War rope, Police Halo light, and visual-only BMW E93 convertible roof pose parity.

---

## 2. The Main Cast (5 Household Stars + 1 Visiting Intruder — ALL LIVE IN 3D!)

Keep every character's exact visual identity, markings, accessories, scale, and real-life personality faithful in 3D:

### 👓 Kandy (Human — Pet Dad & Devoted Butler to Queen Rani)
- **Visual Identity**: Warm golden-tan skin (`#e09b6c`), warm friendly smile & synthesized exertion/breathing facial morphs, close-cropped salt-and-pepper hair & trimmed beard with silver streaks, bold black rectangular glasses, 11-outfit wardrobe (classic sand/beige hoodie & jeans, `#7 ROBSON` Man Utd matchday shirt, Yellow Black-Seamed Gym Vest & Red Gym Slippers, hoodies, T-shirts, joggers, chinos, cosy slippers & smart shoes; `1.80m` GLB).
- **Hero Costume**: **⚡ God of Thunder (Thor)** — sculpted Asgardian armor, billowing crimson cape, and lightning-charged Mjölnir (`kandy_thor.glb`).
- **Live Behaviors & Quirks**:
  - Retired & free; **Rani is openly his #1 favourite** — drops casual tasks and sprints to the Front or Back Door *once Rani is waiting at the door* (never runs down early while she's still on the stairs, and finishes bathroom privacy first!).
  - **50/50 Toilet Routine**: Sit-for-Poo (trousers bunched around ankles over skin-matched boxers, **2-second sit**, gentle knee-level wipe, trousers up, flush vortex, waits if Rani is on the sink, then soapy hand wash!) vs. Stand-and-Pee (3s golden arc, flush, hand wash). Auto-cleans Raja's shredded toilet paper mess first whenever walking into the Bathroom!
  - **Full Coffee Routine**: Fetches counter kettle → fills under running kitchen tap → brews mug → 12s leisurely sip in Kitchen or on Living Room Sofa/Armchair → returns mug.
  - **Relaxed Smoke Break (18s)**: Grabs cigarette from coffee table → sits → tilts head gently back looking up to blow expanding 3D smoke rings.
  - **Extra-Affectionate Belly Rubs**: Kneels beside any belly-up pet with warm smiles and 4 completely distinct styles (royal velvet pampering for Rani, bongo-belly drums for Raja, slow soothing scritches for Billie, goofy baby-talk tickles for Milo).
  - **House Care**: Tidies knocked tabletop/Baker's Rack props; squirts Milo gently with a water spray bottle (`"PSST!! NO MILO!! 💦"`) if he catches Milo humping his 2× Teddy Bear in the Living Room; sweeps up Raja's TP snowstorm; sweeps the red laser dot for Raja.

### 👑 Queen Rani (Female Cat — "Queen of the House")
- **Visual Identity**: Fluffy tortoiseshell cat (`0.46m` base / `0.552m` at `1.2×`) — chestnut-brown & charcoal patches, caramel right cheek, **signature creamy-blonde front-left paw tip**, pale sage-green eyes, wearing a **sculpted 24k golden Royal Tiara** (`rani_tiara_meshy.glb`) with movement-driven sparkles.
- **Hero Costume**: **🏛️ Goddess Rani of Olympus** — ivory & gold silk chiton, billowing shawl, golden sunburst laurel halo, scaling to `2.0×` divine stature (`rani_goddess.glb`).
- **Live Behaviors & Quirks**:
  - **Refuses the cat flap** — demands Kandy open the Front or Back Door every single time, and dramatically refuses to step outside in **rain or snow**.
  - **Outdoor Red Roses**: Blooms small red roses on the garden grass (while Raja & Billie grow yellow flowers and Milo grows striped candy sticks!).
  - **Enchanted Magic Bathroom Mirror**: Leaps onto the Bathroom sink, asks *"Mirror, mirror, who's the prettiest?"*, hears it reveal glowing neighbour **Lacy**, scoffs indignantly, and pees on the mirror while any Bathroom witnesses giggle!
  - **Belly-Up Royalty**: Rolls belly-up demanding reverent strokes from Kandy/pets — but when *any other pet* rolls belly-up nearby, Queen Rani **ignores or mocks them** and NEVER obliges!
  - **Rainbow Tug-of-War Special**: If she accepts Milo's rainbow rope invite, she drags **upside-down Milo across the Living Room floorboards** and struts off laughing!
  - **Secret Laser Swipe**: Pretends to scoff at Kandy's red laser dot until it crosses her paw for one sneaky dainty swipe.
  - **Planned Phase 3 Rule (Lacy Jealousy)**: Whenever neighbour Lacy arrives, Rani ALWAYS storms out even in rain/snow and returns only after Lacy leaves saying `"Has she gone!"`.

### 👼 Raja (Male Cat — "The Playful Joker", Angel)
- **Visual Identity**: Sleek athletic silver-brown spotted/mackerel tabby (`0.46m` base / `0.552m` at `1.2×`), creamy spotted belly, black tail tip, bright chartreuse eyes, terracotta nose, **subtle slim floating golden angel halo** (gentle spin & light tilt while running — never thickens!), **pink sleep blep**.
- **Hero Costume**: **⚡ Speedster Raja** — crimson lightning suit & golden ear-fins (`raja_speedster.glb`).
- **Live Behaviors & Quirks**:
  - **Best Pals Zoomies**: Energetic high-speed indoor tag & springy play leaps with Milo.
  - **Great Bathroom Toilet-Paper Unravel Prank**: Sneaks upstairs when Kandy isn't in the Bathroom, stands up to bat the loo roll into a 3D white tissue snowstorm, and pounces in the pile!
  - **Red Laser Pointer Frenzy**: Low butt-wiggle crouch-stalks & pounces chasing Kandy's red laser dot across the floor and coffee table.
  - **Surface Mischief**: Jumps onto Coffee Table, PC Desk, Kitchen Counter, and **Marvel Baker's Rack** (knocking off VR headset, VR controllers, & gamepads with `BAP!`).
  - **Belly Rubs & Rainbow Tug-of-War**: Loves belly-up bongo rubs, happily obliges other pets with playful paw pats, and plays 3 quick 50/50 Best-of-3 tug rounds with Milo!
  - **Cat Flap Explorer**: Freely dashes out the Back Door cat flap to chase birds & squirrels across the lawn.

### 👼 Billie (Male Cat — "Strong Silent Guardian", Angel)
- **Visual Identity**: Broad, stocky, jowly old black tomcat (`0.46m` base / `0.552m` at `1.2×`), warm espresso sunlight sheen, pale seafoam-mint eyes, **V-shaped battle notch in his left ear**, **subtle slim golden angel halo** that transforms into a **flashing red-and-blue spinning Police Halo** during intruder patrol!
- **Hero Costume**: **🛡️ Security Commander Billie** — tactical armor, glowing visor, cape, and dome Security Shield (`billie_commander.glb`).
- **Live Behaviors & Quirks**:
  - **Bowl Guardian**: Watches the kitchen cat bowls; if Milo sneaks food from a cat bowl, Billie marches over (`"HMPH."`) and sends him back to his own turquoise bowl!
  - **Officer Billie vs. Ginger Intruder**: Smells the visiting Ginger cat sneaking through the cat flap (even from another room!), activates Police Halo + siren while Kandy/Rani/Raja/Milo flee the Kitchen to quiver behind the sofa or front door, tells Ginger off, escorts him out the cat flap, and earns grateful praise from everyone!
  - **Belly Rubs & Tug-of-War**: Gruffly "allows" slow soothing belly scritches, obliges nearby pets with cosy big-brother head-nuzzles, plays 3 quick Best-of-3 tug games with Milo, knocks Baker's Rack VR/gamepads, and explores the garden via cat flap.

### 🎀 Milo (Male Dog — "Yappy Bow-Tie Chihuahua")
- **Visual Identity**: Blue-merle & sandy-tan Chihuahua scaled cleanly to **95% of the cats' height** (`0.437m` base / `0.524m` at `1.2×`), giant radar ears, white chest, **turquoise collar, turquoise/teal bow tie with pink knot & glossy green bell**.
- **Hero Costume**: **🦸 Super Milo** — royal-blue tunic, fluttering crimson cape, 2m indoor flight, and glowing crimson laser eyes (`milo_superdog.glb`).
- **Signature Belongings (Under-TV North Alcove)**:
  - **2× Brown Teddy Bear** (`milo_teddy_1`) — cheeky 5s Living Room center routine when Kandy isn't in the room (cats act disgusted; Kandy sprays Milo gently with water bottle if he walks in!).
  - **Sky-Blue Plaid Blanket** (`milo_blanket_1`) — snuggles *under* the blanket mound; carries it upstairs to Bedroom 1 at Night and brings it back downstairs in the Morning!
  - **Lime Ball** (`milo_ball_1`) & **NEW Rainbow Braided Tug Rope** (`milo_tug_rope_1`) sitting right beside the ball under the TV!
  - **Protective Toy Guard**: Fiercely guards his blanket, lime ball, teddy, and rainbow tug rope if Kandy or a cat pinches them — chases, barks furiously until they drop it startled, and returns it home!
- **Live Behaviors & Quirks**:
  - **Rainbow Tug-of-War**: Fetches his rainbow rope from under the TV → invites **Raja, Billie, and Rani in nearest-first order** → if all 3 refuse, puts it back beside his lime ball and **sulks**; with Billie/Raja plays **3 quick 50/50 Best-of-3 games** in center Living Room; with Rani gets **dragged upside-down along the floor** while she walks off laughing!
  - **Belly-Up Rolls**: Enthusiastic puppy tummy-tickle requests & happy kicking back leg; gives puppy kisses when obliging other pets.
  - **Cat Flap Explorer**: Chases squirrels (even catching & releasing them!) and blooms striped candy sticks on the grass.

### 🐱 Ginger Intruder (Visiting Neighbourhood Cat — LIVE!)
- **Visual Identity**: Cheeky orange mackerel tabby (`ginger_meshy.glb`, lazy-loaded on first raid).
- **Live Role**: Sneaks onto the Back Patio and pushes in through the Kitchen cat flap to raid the cat bowls until Officer Billie's Police Halo intercepts and marches him right back out! Also stars as the target of **Commander Billie's Set Scene**.

---

## 3. Planned Phase 3 Special Visitors (6 Human Guests + 4 Multi-Visitor Pairs)

*(Bio cards & dialogue packs already live in `src/data/bios/starterBios.ts` and `src/data/topicPacks/starterPacks.ts` — testable today in **Conversation Lab** `./lab.html`, ready for Phase 3 3D visitor entrances!)*

| Guest | Relationship & Age | Visual Look | Signature Personality, Rules & Boundaries |
| :--- | :--- | :--- | :--- |
| **⚒️ Max** | Kandy's 24yo Godson (Maggie's son); teaches English in Japan | Tall (1.03×), claret & sky-blue **West Ham shirt**, olive cargo shorts, white trainers | Japanese bow (`Konnichiwa!`); **Milo shadows him**; cats like him; West Ham vs. Man Utd gaming & Marvel movies (*Avengers: Doomsday!*). |
| **🪷 Suky** | Kandy's older Sister (turning 60!) | Colourful **pink & gold Indian sari** | **NOT animal-friendly** — startled jump if any pet nears; cleans/tidies; **white wine** on sofa reminiscing about Mum & Dad; **always tries to arrange Kandy's marriage**. |
| **🌷 Lacy** | Neighbour & Hope's pretty Mum | Lace-collar knit top, pleated burgundy skirt, leather boots | High-fives Kandy; **adored by Raja & Billie**; **makes Queen Rani storm out jealously EVEN IN RAIN OR SNOW** (returns only after Lacy leaves: `"Has she gone!"`); LEGO botanical flower & floor jigsaw puzzle. |
| **🕶️ Gavin** | Kandy's 59yo Best Mate | Striped shirt, jeans, **dark sunglasses that NEVER come off** | Music TV + Kitchen Disco lights; **loves music but CANNOT dance** (drinks frothy pint & watches Kandy/Rani/Billie dance while Milo & Raja hide); crawls hilariously drunk to the front door leaving Kandy tipsy for 30s. |
| **💐 Maggie** | Milo's 68yo Mum & Max's Mum; Kandy's dear friend | Blonde hair, **blue floral dress** | Warm hug; **Milo leaps into her arms for her whole visit**; kettle on; brags about her **new expensive Italian-quartz kitchen**; Milo barks at closed door for 10s after she leaves. |
| **🦋 Hope** | Kandy's 10yo Goddaughter (Lacy's daughter) | Child height (0.78×), ponytail, **butterfly sweater & jeans** | **CRITICAL CANON RULE: Calls him `"Kandy"` — NEVER `"Uncle Kandy"`!** Marvel trading card packs & VR Co-Op; smothered by Raja & Billie; too bouncy for Rani & Milo. |

### Planned Multi-Visitor Pairs & Overlapping Drop-Ins
1. **💐⚒️ Maggie + Max** (*Mum & Son Hangout*)
2. **🌷🦋 Lacy + Hope** (*Puzzles & Cards*)
3. **🕶️⚒️ Gavin + Max** (*Lads Disco & Match*)
4. **🪷💐 Suky + Maggie** (*Tea, Wine & Natter — 2-on-1 teasing Kandy!*)

---

## 4. Actual Built 2-Floor L-Shaped House Blueprint (6 Rooms + Gardens)

- **Footprint**: `25 × 14` tiles (`12.5m × 7.0m`, `FLOOR_HEIGHT = 3.0m`). Left wing (`X: 0..9, Z: 0..9`) = `5.0m × 5.0m`; Right wing (`X: 10..24, Z: 0..13`) = `7.5m × 7.0m`; Back-left recess (`X: 0..9, Z: 10..13`) = outdoor sunny **Back Patio** & **Garden Meadow**.

### Downstairs (Floor 0)
- **Kitchen (`kitchen`, Left Wing)**: Slate herringbone floor, honey-oak U-shaped fitted cabinets (sink + washer run, cooker + extractor run, right return counter with kettle & mugs), `KITCHEN DISCO` neon sign, live UK digital clock, **Back Door w/ working Cat Flap**, Cat Food & Water Bowls (`pet_bowls_1`), and Milo's Corner Bowls & Pee Mat (`milo_corner_1`).
- **Living Room (`living_room`, Right Wing)**: Warm oak strip floor, **Front Door ("KANDY")** with outdoor stepping stones & NE Sunglasses Cat Key Holders, **5-tile Working Staircase** with **Stair-Corner Marvel Comics & Cards Shrine**, large flat-screen wall TV above Milo's Under-TV Toy Alcove (**2× Brown Teddy Bear, Blue Plaid Blanket, Lime Ball, Rainbow Tug Rope**), Terracotta Pot & Dyson Fan, **Marvel Baker's Rack** (PC, printer, + knockable VR headset, VR controllers & gamepads), **Marvel Hero Dresser**, **Mjölnir Filing Cabinet** (Set Scene trigger!), **Photo Fridge-Freezer**, **Navy 3-Seater Sofa** (under Marvel wall gallery), **Navy Armchair**, **Wrought-Iron & Pine Coffee Table** (ashtray, cigarettes, mug), **Pedestal PC Desk & Sihoo Office Chair**, **2 Striped Yellow Chairs**, **Rainbow Wicker Drawer**, and the **SE Maker Alcove** (**Bambu Lab P2S 3D Printer + 6 individual stackable filament spools + 3-Tier Maker Shelves + SKÅDIS Pegboard**).

### Upstairs (Floor 1)
- **Bathroom (`bathroom`, Left Wing)**: Striped tile floor & ceramic wall tiles, **Bathroom Sink & Enchanted Magic Mirror**, **Bathtub w/ glass shower screen**, **Toilet** (with South-wall toilet roll holder for Raja's TP prank!), and **Bathroom Radiator / Towel Rail**.
- **Upstairs Landing (`landing`)**: Widened `2.0m` landing connecting stairs cleanly to Bathroom, Bedroom 1, and Bedroom 2 with zero stair-exit deadlocks.
- **Master Bedroom (`bedroom_1`, East)**: Carpeted master suite with **Plum Double Bed**, **White Open & Closed Alcove Wardrobes**, **Oak & White Dresser**, **Woven Washing Basket (`washing_basket_1` at `(17, 3)` with live dirty-laundry mound)**, and **Raja & Billie's Night Cat Beds** (plus open floor space for Milo's nighttime blanket!).
- **Bedroom 2 (`bedroom_2`, South-Center)**: Furnished spare guest bedroom & home gym featuring the **Oak Small Single Bed (`small_single_bed_1` at `(10, 6)`)**, non-blocking **Teal Pilates Exercise Mat (`pilates_mat_1` at `(13, 9)`)**, and **Dumbbells & Kettlebell Rack (`gym_weights_rack_1` at `(16, 10)`)**.

---

## 5. Phased Roadmap Progress

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 0** | 2-floor cutaway shell, A\* multi-floor nav, Build/Move Mode, starter rigs | ✅ **Complete** |
| **Phase 1** | Full 2-floor furnishing (49 default objects + 13 tabletop props), Catalog, persistent LayoutStorage migrations | ✅ **Complete** |
| **Phase 2** | Full 5-star 3D GLB Cast + Ginger Intruder, 5 Hero Costume GLBs, 5 Thor's Hammer Set Scenes, 36+ Household & Outdoor Routines | ✅ **Complete (`V2.37`)** |
| **Phase 4 (Core Polish & Pre-Visitors Living Household)** | UK Clock/Weather, Web Audio SoundEngine, 60s 3D DVR Instant Replay & Clickable Log, Manual Action Queue, Fixed 4-Light + Meshopt + Instanced Perf, Mobile/Tablet Landscape Side-Rails & PWA, `AgentLeaseManager` & Stair-Safe Teardowns, Admin Gate, Rig & Action Inspector, 11-Outfit Topological Wardrobe (`#7 ROBSON` Man Utd Shirt, Yellow Black-Seamed Gym Vest & Red Gym Slippers) & Laundry Loop, Bathroom Hygiene & Over-Bath Shower, Bedroom 2 Spare Room & Video-Researched Gym Routine (Press-Ups, Full Burpees, Ballistic Kettlebell, Supinating Dumbbell Curl-to-Press & Exertion Expressions), Natural Upright Sitting & Warm Smile Morphs, Collect Lacy's Package + Billie Parcel Scan, Final `species === 'human'` Visitor Audit, Priority Rules Guide & Live SIM Studio / Test Harness | ✅ **Complete (`V2.66`)** |
| **Phase 3** | Composable 3D Human Visitors (`Max, Suky, Lacy, Gavin, Maggie, Hope`), 4 Planned Multi-Visitor Pairs, Live Overlapping Drop-Ins & Kitchen Disco | 🔜 **Next Milestone** |
