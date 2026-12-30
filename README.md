# BiddyBooSims (3D Dollhouse Edition — V2.67)

A living 3D *Sims*-inspired cutaway dollhouse built with **Vite + TypeScript + Three.js**, featuring a 2-floor L-shaped home (`12.5m × 7.0m`, 6 rooms + front/back gardens), live Build/Move Mode on a `0.5m` grid, multi-floor A\* pathfinding with smooth steering, a **full 3D GLB cast** (with hot-swappable Hero Costumes, synthesized facial expressions, 11-outfit wardrobe & Classic rig fallback), **5 choreographed Thor's Hammer Set Scenes**, **39 autonomous & click-triggered household routines**, a **60-second 3D DVR Instant Replay scrubber**, an in-Admin **🎬 Rig & Action Inspector**, a **Bio-Driven Conversation Generator + Lab**, and an interactive **Cast, Behaviors & Scenes Visual Guide**.

### Documentation & Companion Pages
- **Live Site (Cloudflare):** `https://sims3d.biddyboo.co.uk/` *(legacy `www.biddyboo.co.uk/BiddyBooSims/*` 301-redirects here)*
- **Local Dev Preview:** `./index.html` (`http://127.0.0.1:5200/` or `:5173` via `LocalServerSwitch.exe`)
- **Password-Protected 🔐 Admin Menu**: Top-right **🔐 Admin** button gates **1. 🛠️ Build / Move Mode**, **2. 📖 Cast & Guide**, **3. 💬 Conversation Lab**, **4. 🎛️ SIM Controls**, **5. 🧪 Test Harness**, and **6. 🎬 Rig & Action Inspector** (individual character pose, outfit, expression, prop & skeleton workbench directly inside the 3D Dollhouse!)
- **Visual Cast, Behaviors & Priority Rules Infographic**: `./guide.html` (accessed from **🔐 Admin → Cast & Guide**, featuring the **⚖️ Priority & Interruption Rules** matrix plus **📄 Print Preview** & **🖨️ Print / Save PDF** A4 export!)
- **Bio-Driven Conversation Lab**: `./lab.html` (accessed from **🔐 Admin → Conversation Lab**)
- **Master Project Bible**: [Docs/PROJECT_BIBLE.md](Docs/PROJECT_BIBLE.md)
- **Complete Behaviors & Scenes Reference**: [Docs/BEHAVIORS_AND_SCENES.md](Docs/BEHAVIORS_AND_SCENES.md)
- **3D GLB Models Inventory**: [public/assets/models/README.md](public/assets/models/README.md)
- **Visitor Bio & Topic Format**: [Docs/Bio Format.txt](Docs/Bio%20Format.txt)

---

## Highlights (V2.67)

- **V2.67 Biomechanical Pose & Sleep Realism, Handheld TV Remote, Maggie Polish & Pet Micro-Life**:
  - **Closed Napping Eyes for Every Character & Pet**: Added animated closed sleeping eyelids across all 3D GLB humans, 3D GLB pets (including `neck2`-anchored eyelids on Rani & Raja and lying-down Milo), and Classic rigs whenever napping (plus Kandy's `wash_face` cheek rub).
  - **Rig Inspector Prop Hygiene & 15 FK-Calibrated Human Poses**: Selecting a non-prop action in Rig Inspector now clears sticky carried props (e.g. gamepads) cleanly. Real-skeleton FK-calibrated `wash_face`, `brush_teeth` (bristle tip directly in open mouth), `kettlebell_swings` (wide athletic leg clearance), `groom_beard`, `scratch_head`, `scratch_bum`, `toilet_pee`, `clean_glasses`, `take_shower` (overhead scalp lather), `cough` (centered hand over mouth), `arcade_moan` (forehead facepalm), `wash_hands`/`wash_dishes` (tight palm-over-palm), `pull_trousers_down`/`up`, `burpees` (flush palms above floor), and `sofa_game_racing` (locked two-hand gamepad grip).
  - **Handheld Matte-Black TV Remote (`watch_tv`) & Pet Post-Nap Micro-Life**: Built zero-PointLight `buildTvRemoteMesh()` for both 3D GLB and Classic Kandy with channel-flip aiming beats; added automatic 1.9s front-paw downward-bow wake-up stretches + intermittent awake and soft nap dream ear twitches for all pets; plus Maggie's slimmer proportions, flat modest seated skirt/knees-together posture, and clean inner-calf textures.

- **V2.66 Character Realism, `#7 ROBSON` Kit, Yellow Gym Vest & Video-Researched Workouts**:
  - **Synthesized GPU Facial Morphs & Natural Sitting**: Added warm friendly resting smile (`mouthSmile`), heavy-breathing `mouthOpen`, and furrowed-brow `effortGrimace` morph targets on Avaturn GLB Kandy (mirrored with animated Classic brows & breathing mouth), plus a relaxed upright sitting posture override resting hands comfortably palms-down on thighs.
  - **Man Utd `#7 ROBSON` Matchday Shirt & Topological 11-Outfit Wardrobe**: Union-Find panel-level garment partitioning eliminates waist/crotch mesh bleed across all 11 outfits; adds arched **`ROBSON`** + large bold **`7`** back print on Kandy's red Man Utd shirt, hoodless fitted T-shirts, and a UV-seamed **Yellow Gym Vest (black collar, armhole, side & bottom hem seams) + Black Gym Shorts + sculpted Red Gym Slippers**.
  - **Video-Researched Bedroom 2 Home Gym Workouts**: Replaced supine floor moves with biomechanical **Press-Ups** (`press_ups`), **6-phase Full Burpees** (`burpees`), **Alternating Supinating Dumbbell Curl-to-Press** (`dumbbell_curls`), and **Ballistic Hip-Before-Arms Russian Kettlebell Swings** (`kettlebell_swings`) synced with realistic exertion & heavy-breathing facial expressions — all auto-chaining into an Over-Bath Hot Shower and fresh clothes!

- **Pre-Visitors Living House Complete (`V2.59`–`V2.65`)**:
  - **🎬 Rig & Action Inspector** (all 12 household + visitor rigs, 3D GLB / Classic swap, outfits, poses, props, scrubbing & SkeletonHelper), **Live 6 Hz Wall TV (5 channels) + 2P Sofa Console Gaming + Arcade + PC screens**, **5 Human Micro-Idle Quirks** (beard grooming, head scratch, real off-face glasses polishing, bum scratch, cough), **Bigger Wardrobe + Bedroom 1 Washing Basket + 5-Palette Bed Sheet Changes + Animated Front-Load Kitchen Washing Machine Laundry Loop**, **Upstairs Bathroom Hygiene (Wash Face, Brush Teeth & Over-Bath Hot Shower w/ 36-tile Sims Privacy Blur)**, **Bedroom 2 Spare Room & Home Gym**, and **Collect Lacy's Package via Extended South Pavement + 0..3 Hallway Parcel Stack + Officer Billie Security Scan**.

- **Interactive 2009 Alpine White BMW 335i E93 Convertible (`YC09 XUF`)**: Parked outside on the East UK Resident Permit street bay (strictly decorative & unreachable by characters/pets) with sculpted M-Sport bodywork, twin chrome kidney grilles, Corona Angel-Eye headlights, 19" gunmetal Style 225M alloys, twin 335i chrome exhausts, and detailed UK right-hand-drive 4-seat leather cabin — click the car anytime to smoothly animate its **3-piece retractable hardtop** down into the reverse-hinged boot and back up again with electro-hydraulic servo SFX!

- **Photo-Matched Victorian House Exterior, West Summer House Garden & East Front Street**:
  - **Clean Victorian Stock Brickwork All Around**: World-aligned yellow-buff Cambridgeshire stock brick with signature double-course red-terracotta horizontal string bands, red-terracotta window & door header lintels, dark slate exterior sills, and crisp `#34` house number plaque beside the Front Door.
  - **Photo-Matched West Back Garden & Summer House**: Extended Yorkstone flagstone patio terrace outside the Kitchen with grey slatted aluminum coffee table (lantern kettle + teal lidded bowl), grey cushioned outdoor patio sofa & rattan armchair; stepped Victorian brick North garden wall + timber fence draped with **warm Dusk/Night glowing festoon globe string lights** (emissive only, 0 extra `PointLight`s); South reddish-terracotta gravel border, bark-mulch flowerbed, spiky burgundy Cordyline palm & picket-top slatted fence; **putty-sage modern flat-roofed Summer House** with 3-bay French glass doors (warm cosy lamp-lit glow at Evening/Night!) + matching vertical-plank side shed door; and **outdoor cats & Milo freely roaming onto the new enclosed West Lawn**!
  - **Photo-Matched East Front Garden, Gravel Drive & British Street**: Enclosed light pea-gravel front garden, 5 dark charcoal riven slate stepping stones leading from the swung-open dark-stained wooden garden gate to the Front Door, charcoal-grey & warm brown British wheelie bins under the Georgian front window, low Victorian buff-brick boundary wall with red-terracotta coping, weathered street footpath (with inset iron utility cover) & tarmac road, plus the North pea-gravel side driveway & parked compact red hatchback car!
  - **Botanical Alpha-Cutout Foliage & Wildlife Feeders**: Upgraded 4-Season **Victoria Plum Tree** (plus tall background garden tree) and all 8 garden shrubs to crossed botanical leafy sprig cards (`InstancedMesh`, `alphaTest`) — Spring 5-petal white-pink blossoms & petals → Summer ripe purple plums → Autumn amber/crimson canopy & fallen leaves → Winter bare frosted boughs — alongside the Pitched-Roof Wooden Bird Table, Hanging Seed Bird Feeders, Shepherd's Crook Feeder Station, and Squirrel Nut Feeders!

- **Full 3D Cast (6 Characters + 5 Hero Costumes)**:
  - **👓 Kandy** (Avaturn humanoid + Mixamo & Meshy daily-life mocap + sculpted 3D **Thor** costume & Mjölnir)
  - **👑 Queen Rani** (fluffy tortie cat + golden Royal Tiara + **Goddess of Olympus** costume)
  - **👼 Raja** (spotted tabby angel cat + slim floating golden halo + **Speedster** costume)
  - **👼 Billie** (broad black angel tomcat + slim golden / red-blue **Police Halo** + **Security Commander** costume)
  - **🎀 Milo** (blue-merle Chihuahua at 95% cat height + turquoise bow tie + **Superdog** cape & laser eyes)
  - **🐱 Ginger Intruder** (visiting neighbourhood cat who sneaks in through the Back Door cat flap!)
- **5 Choreographed Thor's Hammer Set Scenes** (click Mjölnir on the Living Room filing cabinet or let them fire autonomously):
  1. ⚡ **Kandy — The Power of Thor** (crouch anticipation → skyward superhero flight → top hover hammer-spin → three-point knee slam)
  2. 🏛️ **Queen Rani — Goddess of Olympus** (bipedal hammer tap → 2.0× divine Goddess glow → court bows & paw kisses)
  3. ⚡ **Raja — Wall-Run Lightning Zoomies** (high-speed figure-of-8s across furniture & walls with lightning trails)
  4. 🛡️ **Billie — Security Commander Takedown** (dome shield Red Alert vs. Ginger Intruder)
  5. 🦸 **Milo — Super Milo 2m Flight & Lasers** (soars 2m aloft and accidentally toasts Queen Rani to a smoky crisp!)
- **15+ Living Household Routines**:
  - **Kandy**: 50/50 Toilet Routine (Sit-for-Poo w/ 2s sit, knee-level wipe, trousers-down, flush & sink wait vs. Stand-and-Pee), Full Coffee Routine (kettle → kitchen sink stream → brew → 5s sip → return mug), 10s Smoke Break with tilted-back smoke rings, Tabletop Tidy-Up, Bathroom TP Mess Auto-Clean (cleans Raja's mess first whenever entering Bathroom!), and Extra-Affectionate Per-Pet Belly Rubs.
  - **Queen Rani**: Royal Front/Back Door Service (refuses cat flap, weather turn-back in rain/snow, Kandy only sprints once she's waiting at the door), Enchanted Magic Bathroom Mirror (Lacy reveal → royal outrage → bathroom witness giggles), and mocking other pets who roll belly-up!
  - **Raja & Billie**: Independent Back Door Cat Flap garden excursions (chasing birds/squirrels, blooming garden flowers), Bathroom Toilet-Paper Unravel Prank (Raja), Red Laser Pointer Frenzy (Kandy + Raja + Rani's secret paw swipe), Baker's Rack & Tabletop `BAP!` knock-offs, Billie's Bowl Guardian, and Billie's Police-Halo Ginger Intruder Ejection (with Kitchen panic evacuation & post-chase praise!).
  - **Milo**: **Rainbow Braided Tug-of-War** (fetches rope beside his lime ball under TV → asks Raja/Billie/Rani nearest-first → 3 quick 50/50 Best-of-3 rounds in center Living Room, OR Queen Rani drags upside-down Milo across the floor laughing, OR Milo returns rope & sulks if all 3 refuse!), **2× Brown Teddy Bear** cheeky Living Room routine (with Kandy water-spray interruption!), Night/Morning Plaid Blanket carry upstairs, Protective Toy Guard, Best-Pals Tag Zoomies with Raja, and Cat Flap garden candy-stick blooms.
  - **All 4 Pets**: **Belly-Up Floor Rolls & Mutual Affection** (pets roll belly-up asking/demanding rubs; nearby Raja/Billie/Milo oblige in their own style; Queen Rani mocks & ignores; Kandy kneels for tailored extra-affectionate rubs).
- **Manual Action Queue & Smart Autonomy**: Clicking any action while a character is busy queues it next in FIFO order (never silently ignored), while **Autonomy ON/OFF** toggles self-directed roaming, banter, and routines without disabling manual clicks.
- **60-Second 3D DVR Instant Replay & Clickable Chat Log**: Pause, step `-5s`, scrub at `1× / 0.5×`, orbit freely during replay, or click any line in the last-60s Conversation Log to rewind directly to that moment!

---

## Quick Start

```bash
npm install
npm run dev
```

- **3D Dollhouse**: `http://localhost:5173/` (or `http://127.0.0.1:5200/` when run with `--port 5200`)
- **Cast, Behaviors & Scenes Infographic**: `http://localhost:5173/guide.html`
- **Conversation Lab**: `http://localhost:5173/lab.html`

## Scripts

- `npm run dev` — Start local Vite development server
- `npm test` — Run all Vitest test suites (`43` suites / `348` tests covering multi-floor A\*, stair traffic, Build/Move & layout migrations, mesh bounds, performance budgets, replay, dialogue canon validator, Admin auth, live `SimConfig` knobs & Test Harness scenarios, realistic 4-season garden clearance & draw budget, real-GLB pose/outfit kinematics, all 39 household routines, and Set Scenes)
- `npm run build` — Type-check (`tsc --noEmit`) and build static production bundle into `dist/`

## Controls & Shortcuts

- **Camera**: Left-drag orbit • Right-drag pan • Scroll zoom • **🎥 Reset View** button
- **Interact / Queue Command**: Select a character in the bottom dock, then click any floor tile, smart furniture piece, exterior door, rainbow tug rope, Mjölnir cabinet, or click **any pet directly** for Belly Rubs & Tug-of-War
- **Floors**: `1` Downstairs • `2` Upstairs • `3` Full Cutaway
- **Walls**: `Walls: Auto` (Sims camera-facing cutaway) • `Down` • `Up`
- **Admin Tools, SIM Studio & Build / Move Mode**: Click **🔐 Admin** (top-right) to unlock **Build / Move Mode**, **Cast & Guide** (`guide.html`), **Conversation Lab** (`lab.html`), and the live 2-tab **🎛️ SIM Controls / 🧪 Test Harness** drawer (live sliders for speeds/cooldowns/durations/probabilities, 10 interruption switches, 5 presets, 13 edge-case QA scenarios, cast teleporter, `+5s/+15s` fast-forward stepping, live cooldowns & event trace!). Once unlocked: `B` toggles Build Mode • Click furniture to pick up or choose from the searchable Catalog • `R` / Right-click to rotate `90°` • `Del` / `Backspace` remove • `Esc` cancel (or close Admin / SIM Studio)
- **60s Instant Replay**: `Space` Play/Pause • `[` Step back 5s • `]` Step forward 5s • `Esc` Return to Live (or unlock Set Scene camera)

## Deployment (GitHub Pages)

## Deploying to `sims3d.biddyboo.co.uk`
Hosted on **Cloudflare Workers Static Assets** (`biddyboo-sims-3d`, configured in `cloudflare.config.ts`):

```powershell
npm.cmd test
npm.cmd run build
cf.cmd deploy ./dist
```

Pushing to `main` also runs tests, builds `dist/` with relative asset paths (`base: './'`), and publishes `index.html`, `lab.html`, and `guide.html` via `.github/workflows/deploy-pages.yml` (legacy GitHub Pages mirror).
