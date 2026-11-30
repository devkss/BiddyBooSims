# BiddyBoo 3D — Master Project Bible & Handoff Document

> [!IMPORTANT]
> **Handoff Prompt for Your New Antigravity Chat**:
> Drop this file into your new repository (e.g., `docs/PROJECT_BIBLE.md`), open the new folder in Antigravity, start a **New Conversation**, and say:
> *"Read `docs/PROJECT_BIBLE.md` thoroughly. Let's use `/plan` to design our 3D Sims vertical slice (2-floor cutaway room, moveable furniture with A\* pathfinding/collision, and smoothly animated 3D Kandy + 1 pet) before writing code."*

---

## 1. Project Vision & Agreed Technical Direction

### Origin & Evolution
- **Classic Edition (`www.biddyboo.co.uk` — safely parked at `V1.24` in its own repo `BiddyBooCoUK`)**: Started as a 2D Saturday-morning cartoon cutaway homepage screensaver with lightweight interactions and grew organically into a beloved living-house sim.
- **New Objective (`BiddyBoo 3D`)**: A **clean-slate restart** in a **separate GitHub repository** aiming for a genuine ***The Sims 2/3/4*-like simulation** starring the exact same real-life cast, pets, and visitors — focused tightly on a cosy **2-floor house** (NOT a sprawling open-world town).

### Locked-In Architectural Decisions
1. **Visual Style — Stylized Cartoon 3D Dollhouse (`Three.js` + `Vite`)**:
   - Warm, vibrant, chunky cartoon 3D (*The Sims* / *Animal Crossing* / *Two Point Hospital* vibe) with smooth orthographic or low-FOV perspective dollhouse camera (zoom, pan, orbit/rotate, Sims-style cutaway walls, and **Downstairs / Upstairs / Full Cutaway** floor toggles).
   - Deploys as static files (`dist/`) so it still hosts 100% free on GitHub Pages.
2. **Fluid 60 FPS Skeletal Animations & 3D Assets**:
   - Use **free `.glb` stylized cartoon furniture & prop packs** (e.g., Kenney Furniture Kit, Quaternius, Poly Pizza — recoloured/styled to match Kandy's home) so every item is an independent 3D object.
   - Use **Mixamo** (free humanoid skeletal animations: walk, idle, sit, stand, sleep, dance, wave, talk, cook, exercise, pick up, shower, etc.) with `THREE.AnimationMixer` pose cross-fading so movement feels smooth and fluid — never blocky or rigid.
   - Optionally generate/polish hero 3D character models (Kandy, visitors, pets) via **Blender / Meshy / Tripo3D** (starting with clean rigged stylized 3D characters for the vertical slice, designed so upgraded `.glb` models swap in cleanly without rewriting simulation logic).
3. **True Sims Simulation Core**:
   - **Moveable Furniture & Objects (Build/Move Mode)**: Drag, rotate (90° snaps), place, or rearrange furniture & pet items on a clean tile grid (`0.5m` tiles).
   - **Real Collision Detection & Pathfinding**: Grid / NavMesh + **A\* pathfinding + local steering**. Characters and pets walk smoothly *around* and *behind* furniture (like the coffee table or sofa) and NEVER walk through solid objects; moving furniture updates the navigation grid immediately.
   - **2 Floors Connected by a Working Staircase**:
     - **Downstairs**: Kitchen + Living Room + Front Door ("KANDY") + Kitchen Back Door (with Cat Flap) + Patio/Garden & Front Street view outside.
     - **Upstairs**: **Bedroom** (bed, wardrobe for outfit swaps, bedside lamp, pet napping spots) + **Bathroom** (toilet, shower, bathtub, sink/mirror).
   - **Smart Objects & Needs AI**: Classic *Sims* architecture where every furniture piece/item advertises interactions + need effects (Hunger, Bladder, Hygiene, Energy, Fun, Social) + container/hide capabilities, so adding new items automatically teaches the cast how to use them.

---

## 2. The Main Cast (5 Household Stars)

Keep every character's exact visual identity, markings, accessories, and real-life personality faithful in 3D!

### 👓 Kandy (Human — Pet Dad & Devoted Butler to Queen Rani)
- **Visual Identity**: Warm golden-tan skin (`#e09b6c`), close-cropped salt-and-pepper hair & neatly trimmed dark beard with silver-grey streaks (`#353232` / `#9aa0a6`), bold black rectangular glasses (`#1d1816`).
- **Default Outfit**: Signature warm sand/beige pullover hoodie (`#d5ba94`), medium blue jeans (`#4f7da6`), dark casual trainers (`#363b47`).
- **Wardrobe Presets Planned**: `default` (beige hoodie), `gym` (teal workout gear + sneakers for living-room exercise), `smart` (evening shirt), `pyjamas` (cosy check PJs for upstairs bedroom/morning).
- **Personality & Quirks**:
  - Retired & free (loves joking about having no alarm clock!).
  - **Rani is openly his #1 favourite** — drops whatever he is doing to open the Front or Back Door whenever Rani meows to go out or come back in.
  - Loves Marvel (Trading Card Wall Display + Marvel Card Vault), Man Utd football fan (20 league titles!), coffee, cooking, PC coding/gaming, watching TV, playing ball with Milo & Raja, gentle pets for Billie, exercising.
  - Cleans up Milo's floor poops with a **green poo bag** into the **kitchen pedal bin**; rushes over with a **water spray bottle** (`"PSST!! NO MILO!! 💦"`) if Milo humps his brown teddy bear.
  - Gets tipsy & staggers/wanders for ~30s after Gavin's Kitchen Disco night.

### 👑 Rani (Female Cat — "Queen of the House")
- **Visual Identity**: Fluffy tortoiseshell ("tortie") cat — roasted chestnut-brown base (`#8c4c24`) with warm charcoal-espresso dark patches (`#423631`), warm caramel-apricot right cheek (`#cfa06c`), **signature creamy-blonde front-left paw tip (`#edd0a4`)**, fluffy tail, piercing pale sage-green eyes (`#a4ca94`), wearing a **golden royal tiara**.
- **Personality & Quirks**:
  - Aloof, regal queen. **Refuses the cat flap** — demands Kandy open the Front or Back Door for her every time!
  - **British Weather Turn-Back**: If it's raining or snowing when Kandy opens the door, Rani peers out, freezes, and dramatically refuses to get her paws wet (`"Rain?! No chance, Kandy! 👑🌧️"`).
  - **Lacy Jealousy Rule (THE ONE EXCEPTION)**: Whenever pretty neighbour **Lacy** arrives, Rani **ALWAYS storms out of the house — EVEN in rain or snow** — without needing Kandy to open the door, making it clear why she's leaving. She only returns once Lacy has actually left, remarking **`"Has she gone!"`** before carrying on.
  - Accepts quiet, respectful hellos from Billie; swats playful brother Raja away (`BAP!`); terrifies little Milo under the sofa with a loud **`MEOW!!!`**.
  - Masterminds the **Cats' Kitchen Conspiracy** against Kandy.

### 👼 Raja (Male Cat — "The Playful Joker", Angel)
- **Visual Identity**: Sleek, athletic silver-brown spotted/mackerel tabby (`#958b7e`) with crisp dark stripes/spots (`#292421`), creamy spotted belly (`#ddd3c4`), solid black tail tip, tall pointed ears, bright chartreuse yellow-green eyes (`#c8df5c`), terracotta-pink nose, **floating golden angel halo** (beloved angel cat!). **Sleeps with a tiny pink tongue blep (`#ee7c91`)!**
- **Personality & Quirks**:
  - High-energy mischief maker — zoomies, knocks mugs/pens/remotes/trophies off tables & counters (`BAP!`), dramatic cartoon spook-jumps, bird-chattering at windows (`ek-ek-ek`), uses the kitchen cat flap.
  - Best playmate to Milo; tries to play with sister Rani and gets swatted; smothers Hope & Lacy with love; hides on top of the fridge from Gavin's loud disco.

### 👼 Billie (Male Cat — "Strong Silent Guardian", Angel)
- **Visual Identity**: Broad, stocky, jowly old black tomcat (`#2a2629` with subtle warm espresso sunlight sheen `#493c37`), wise pale seafoam-mint green eyes (`#9dcab1`), **signature V-shaped battle notch in his left ear**, **floating golden angel halo** (beloved angel cat!).
- **Personality & Quirks**:
  - Old gruff stray with a heart of gold — strong, silent, stoic (`"HMPH."`).
  - Walks over to give Rani a quiet affectionate hello (`mrow ♥`) before strolling off to chill peacefully on counters, stairs, or armchair (watching Cat TV).
  - **Bowl Guardian**: Watches the cat bowls — if Milo sneaks food from a cat bowl instead of Milo's own bowl, Billie marches over and silently warns him off!
  - Adores Hope & Lacy; surprisingly groovy dancer on his hind legs during Gavin's Kitchen Disco; uses the kitchen cat flap.

### 🎀 Milo (Male Dog — "Yappy Bow-Tie Chihuahua")
- **Visual Identity**: Small, nimble blue-merle & tan Chihuahua (`#9097a2` coat with `#3f4550` dark merle dapples, warm sandy-tan cheeks/eyebrows/legs `#d4ab7c`, crisp white chest), huge radar Chihuahua ears, glossy dark espresso eyes, wearing a **turquoise collar, jaunty turquoise/teal bow tie with pink knot accent, and tiny glossy green bell**.
- **Signature Belongings**:
  - Cosy **sky-blue plaid blanket** (snuggles *under* it for naps — movable in 3D!).
  - **Own turquoise bone-emblem food bowl** beside his **kitchen pee mat** (when hungry: 50/50 chance of using his own bowl vs sneaking a cat bowl where Billie warns him off).
  - **Lime-yellow tennis/rubber ball** (fiercely guards it `"MY BALL!"` and plays fetch with Kandy).
  - **Favourite scruffy brown teddy bear** (carries it around proudly — and occasionally humps it until Kandy sprays him with the water bottle, sending Milo whimpering away!).
- **Personality & Quirks**:
  - Energetic yappy sidekick who does his signature **2-leg waving party trick (`TA-DA!`)**.
  - **Pee Mat & Open-Floor Poop**: Cocks his leg on his kitchen pee mat; occasionally does a steaming poop in wide-open living-room floor space (never on cat bowls!), yelps to fetch Kandy, and the poop stays until Kandy bags it in a green poo bag and drops it in the kitchen bin.
  - **Milo Bodyguard**: When all 3 cats gather in the kitchen plotting against Kandy, Milo sprints to Kandy's side promising to protect him (`"Don't worry Kandy!! I'll protect you!! 🛡️🐶"`).
  - **Mum Maggie's Baby Boy**: Sprints and leaps into Maggie's arms for her entire visit, then barks faithfully at the front door for 10 seconds when she leaves.
  - **Max's Shadow**: Ecstatically follows Max around during Max's entire visit (and MUST cleanly release & resume roaming the instant Max leaves!).
  - Terrified of Queen Rani (bolts under the sofa); hides under the sofa during Gavin's loud disco; keeps away from bouncy Hope; politely keeps distance from Lacy.

---

## 3. Special Visitors (6 Guests + 4 Planned Multi-Visitor Pairs)

### Individual Guests
| Guest | Relationship & Age | Visual Look | Signature Personality, Rules & Boundaries |
| :--- | :--- | :--- | :--- |
| **⚒️ Max** | Kandy's 24yo Godson (Maggie's son); teaches English in Japan | Tall (1.03×), claret & sky-blue **West Ham shirt**, knee-length olive cargo shorts, white trainers | Welcomed with a **Japanese bow (`Konnichiwa!`)**; **Milo shadows him**; all 3 cats like him; plays **Football video games** on TV (West Ham vs Kandy's Man Utd!) and watches **Marvel movies** (hyped for *Avengers: Doomsday!*). |
| **🪷 Suky** | Kandy's older Sister (turning 60!) | Elegant **colourful pink & gold Indian sari** | **NOT animal-friendly** — jumps startled (`EEK!! Watch my sari!! 😱`) whenever ANY pet comes near! Loves cleaning/tidying knocked objects with a feather duster; drinks red wine on the sofa reminiscing lovingly about their late Mum & Dad; **always tries to arrange a marriage for Kandy** (`"Still single, Kandy?!"`). |
| **🌷 Lacy** | Neighbour & Hope's pretty Mum | Stylish lace-collar knit top, pleated burgundy skirt & knee-high leather boots | High-fives Kandy; **adored by Raja & Billie**; Milo politely keeps distance; **makes Queen Rani storm out jealously EVEN IN RAIN OR SNOW** (Rani returns only after Lacy leaves saying `"Has she gone!"`). Builds a **LEGO botanical flower** on the sofa to take home & does a **floor jigsaw puzzle**, teasing Kandy about his lucky retired life while she has work tomorrow! |
| **🕶️ Gavin** | Kandy's 59yo Best Mate | Slim build, striped short-sleeve shirt, jeans, **dark sunglasses that NEVER come off** | Turns on **Music TV** for his whole visit + **Kitchen Disco** lights & tunes. **Loves music but CANNOT dance** — proclaims he's no dancer (`"Two left feet mate — I'll drink & watch!"`) while sipping a frothy pint & smoking, watching Kandy, Rani & Billie dance (while Milo & Raja hide from the noise). Leaves by **crawling hilariously drunk to the front door**, leaving Kandy wandering tipsy for 30s! |
| **💐 Maggie** | Milo's 68yo Mum & Max's Mum; Kandy's dear friend | Blonde hair, **blue floral dress** | Warm hug at front door; **Milo leaps straight into her arms for her whole visit**; pops the kettle on for tea; kicks her feet up on the sofa/coffee table excitedly bragging about her **new expensive kitchen** (Italian quartz worktops, black taps, soft-close cupboards, boiling tap!); drops Milo at exit → Milo barks at closed door for 10s. |
| **🦋 Hope** | Kandy's 10yo Goddaughter (Lacy's daughter) | Child height (0.78×), ponytail, **butterfly sweater & jeans** | **CRITICAL BOUNDARY: Calls him simply `"Kandy"` — NEVER `"Uncle Kandy"`!** Jumps up and down excitedly at door; rips **Marvel Trading Card packs** & plays glowing cyan **VR Co-Op** with Kandy; smothered with love by Raja & Billie; too bouncy for Rani & Milo (who keep away). |

### Planned Multi-Visitor Pairs & Overlapping Drop-Ins (Up to 2 Guests Simultaneously)
1. **💐⚒️ Maggie + Max** (*Mum & Son Hangout*): Kitchen cuppa, sofa football gaming (Maggie cheering with Milo in arms), Marvel movie night.
2. **🌷🦋 Lacy + Hope** (*Puzzles & Cards*): Floor jigsaw puzzle, LEGO flower build, Marvel trading cards, Raja & Billie cuddle pile (Rani still stays out because of Lacy!).
3. **🕶️⚒️ Gavin + Max** (*Lads Disco & Match*): Football gaming with Gavin heckling over a pint → Lads Kitchen Disco (Max dancing Tokyo club moves with Kandy & cats while Gavin watches with shades & pint!).
4. **🪷💐 Suky + Maggie** (*Tea, Wine & Natter*): Kitchen cuppa → Suky & Maggie teaming up 2-on-1 on Kandy on the sofa (marriage teasing + new kitchen bragging!).
- **Live Overlapping Drop-Ins**: While one member of a pair is visiting solo, their partner can ring the doorbell mid-visit to drop in and seamlessly upgrade the visit into a 2-guest group scene!

### Future Visitor Extensibility
- Architecture should also support **non-human visitors** (`species: 'cat' | 'dog'` visiting pets!) cleanly using the same visitor director & composable pipeline.

---

## 4. House Layout Blueprint (2-Floor 3D Cutaway Dollhouse)

### Downstairs
- **Kitchen (Left)**:
  - **Back Door** with working **Cat Flap** (Raja & Billie use cat flap; Rani refuses it and demands Kandy open the door!).
  - **Fridge** (interactive container: put/take drinks, milk, chicken, fish, eggs; cats can jump on top!).
  - **Oven / Hob** (interactive container: cook chicken/fish/etc.), **Sink** (washing up), **Coffee Machine & Kettle**, **Flip-Top Pedal Bin** (Kandy disposes poo bags; cats can hide & peek inside!).
  - **Wall Digital Clock** (live UK time + weather/season sync) & askew glowing **`KITCHEN DISCO`** neon sign.
  - **Pet Corner**: 2 Cat Food Bowls, 1 Water Bowl, Litter Tray, **Milo's Pee Mat**, and **Milo's own Turquoise Food Bowl**.
- **Living Room (Right)**:
  - **Navy Sofa + Navy Armchair + Moveable Coffee Table** (with knockable mug & remote).
  - **Large Wall Flat-Screen TV** (7 animated/themed channels: Action Film, Football Game, Marvel Superheroes, Cat TV, Music TV, News, Wildlife Documentary).
  - **Marvel Trading Card Wall Display** (next to Action Figure Shelf; interactive link/preview for Marvel Card Vault).
  - **Bookcase** (remove & put back books!).
  - **Wicker Sideboard / Drawers by Front Door** (with **baskets cats can hide & peek out of**, knockable mini trophy, and **4-stage dimmer lamp**: Off → Low → Med → High → Off, auto-syncing to dusk/night).
  - **PC Desk & Office Chair** (Kandy works/codes; cats nap on chair/desk or walk on keyboard).
  - **"KANDY" Front Door** (doorbell, visitor entrances/exits, Rani door service).
  - **Milo's Floor Gear**: Moveable plaid blanket, lime ball, brown teddy bear; future **Cat Tree** & floating **Balloons**.
  - **Staircase** connecting cleanly to Upstairs!

### Upstairs *(Brand New in 3D Sims Edition!)*
- **Master Bedroom**:
  - **Double Bed** (Kandy sleeps under duvet, pets hop up to nap beside him!).
  - **Wardrobe / Closet** (Kandy changes clothes between Casual Hoodie, Gym Gear, Smart Evening, Pyjamas).
  - Bedside table + lamp, rug, window overlooking the street/garden.
- **Bathroom**:
  - **Toilet** (Bladder need — with tasteful Sims-style cartoon censor/privacy handling or closed-door/blur!).
  - **Walk-in Shower & Bathtub** (Hygiene need — rising cartoon steam particles & water splash SFX!).
  - **Sink & Mirror** (wash hands, brush teeth).

### Environment & Interactive Controls
- **Live UK Clock & Day/Night Sky + British Weather** (Auto UK / Clear / Rain / Snow) affecting outdoor lighting, lamp auto-on at dusk, and Rani's weather turn-back.
- **Interactive Player Buttons**: **Guests** (Solo + Planned Pairs), **Build/Move Mode**, **Floor View Toggle** (Downstairs / Upstairs / Both), **Drop Yarn / Treat / Catnip** (catnip roll + 10s dazed!), **Tidy**, **Sound Toggle** (procedural Web Audio SFX + gentle 4s golden glow hint on first load).

---

## 5. Key Software Architecture Patterns to Carry Forward

1. **Composable Visitor Pipeline (`Entrance → Activity 1..N → Exit`)**:
   - Every visit is data-driven (`visitorProfiles`, `groupVisits`, `visitScenes`) so activities can be shuffled, skipped, reused across guests, and played solo or as 2-guest pairs without giant hardcoded monoliths.
2. **Truly Varied Conversations (Topic Packs + Conversation Lab)**:
   - User will supply real-life conversation topics & banter for individual visitors and pairs.
   - Build a **Topic-Driven Conversation Generator** (and a quick **Conversation Lab** preview page) supporting multiple cohesive multi-beat script threads per topic + context tags (weather, time of day, pet nearby, room) + anti-repeat ShuffleBag — keeping bubbles crisp (~6–10 words per beat) and collision-free.
3. **Unified World Object & Smart-Object Registry**:
   - Every furniture/prop registers its grid footprint, interaction slots (exact stand/sit/approach tiles), need rewards, container rules (`fridge`, `oven`, `bookcase`, `bin`, `baskets`), hide/peek slots, and movable flag.
4. **Decoupled Pet Affinities & Bulletproof Teardown**:
   - Pets react to visitors via declarative `petAffinity` traits (`adore`, `friendly`, `avoid_bouncy`, `polite_space`, `jealous_leave`, `disco_fan`, `disco_hide`) rather than hardcoded visitor IDs.
   - **Critical lesson learned from V2.0**: Any temporary pet override (`shadow-follow`, `cuddle`, `disco`, `held_by_visitor`) MUST guard every async walk/arrive callback against stale visit state and unconditionally release `inSocialScript` + waypoints + posture + speech on visit teardown so no pet can ever get stuck after a visitor leaves!
5. **Anti-Repeat Randomization & Varied Openings**:
   - Use `ShuffleBag` + `LinePicker` + time-of-day weighted opening snapshots on every reload so the house never feels like Groundhog Day.

---

## 6. Recommended Phased Rollout for the New 3D Repo

1. **Phase 0 — Project Scaffold & Vertical Slice Prototype** *(Prove the Sims feel first!)*:
   - `Vite + Three.js` static web project.
   - Clean 2-floor cutaway house shell (Downstairs + Upstairs + staircase + floor toggle + orbit/zoom/pan camera + Sims wall-cutaway).
   - Grid collision map + **A\* pathfinding + smooth steering** + **Build/Move Mode** (drag/rotate coffee table & furniture live).
   - Smoothly animated rigged 3D **Kandy** (Mixamo walk/idle/sit/climb blend) + **1 pet** walking cleanly *around* and *behind* moved furniture and climbing stairs!
2. **Phase 1 — Full 2-Floor Furnishing & Sims Needs / Smart Objects**:
   - Furnish Kitchen, Living Room, Upstairs Bedroom & Bathroom using stylized `.glb` packs; wire Hunger/Bladder/Hygiene/Energy/Fun/Social needs, interactive fridge/oven/toilet/shower/bed/TV/dimmer lamp/bookcase/bin.
3. **Phase 2 — Full Household Cast & Signature Pet AI**:
   - Add all 4 stylized 3D pets (**Rani, Raja, Billie, Milo**) with authentic markings/accessories, cat flap vs Rani royal door service, Milo's blanket/ball/teddy/pee mat/poop, catnip, hide-and-peek, and Cats' Kitchen Conspiracy.
4. **Phase 3 — Composable Multi-Visitor System & Varied Conversation Lab**:
   - Add all 6 visitors + 4 Planned Pairs + live overlapping drop-ins + user-supplied Topic Packs & Conversation Generator preview.
5. **Phase 4 — Polish, UK Clock/Weather, Procedural Web Audio & Deployment**:
   - Day/night 3D lighting, rain/snow particles, dynamic speech overlay, mobile/desktop responsive UI, and GitHub Pages deploy!
