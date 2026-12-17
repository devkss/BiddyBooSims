# BiddyBooSims — Complete Cast, Behaviors & Set Scenes Reference (`V2.58`)

> [!TIP]
> Prefer a visual interactive poster with the full **⚖️ Priority & Interruption Rules** matrix and A4 PDF export? Open **`guide.html`** from the top-right **🔐 Admin → Cast & Guide** menu!

---

## 1. Household Cast & Relationship Map

```mermaid
flowchart LR
    Kandy["👓 Kandy\nPet Dad & Thor"]
    Rani["👑 Queen Rani\nTortie Queen & Goddess"]
    Raja["👼 Raja\nAngel Tabby & Speedster"]
    Billie["👼 Billie\nAngel Guard & Commander"]
    Milo["🎀 Milo\nMerle Chihuahua & Superdog"]
    Ginger["🐱 Ginger Intruder\nCat-Flap Raider"]

    Kandy -- "Devoted Door Butler & VIP Rubs" --> Rani
    Kandy -- "Bongo Rubs & Laser Pointer" --> Raja
    Kandy -- "Soothing Scritches" --> Billie
    Kandy -- "Baby-Talk Tickles & Water Spray" --> Milo
    Raja <-- "Best Pals Zoomies & Tug-of-War" --> Milo
    Billie -- "Bowl Guardian & Tug-of-War" --> Milo
    Billie -- "Police Halo Ejection!" --> Ginger
    Rani -. "Mocks Belly Rolls & Drags Upside-Down" .-> Milo
    Rani -. "Mocks Belly Rolls" .-> Raja
    Rani -. "Mocks Belly Rolls" .-> Billie
```

| Character | Species & Height (`1.2×` pets) | Signature Accessories & Markings | Hero Costume (`Set Scene`) |
| :--- | :--- | :--- | :--- |
| **👓 Kandy** | Human (`1.80m`) | Salt-and-pepper hair & beard, black glasses, beige hoodie, jeans | ⚡ **Thor** (`1.86m`, armor, crimson cape, Mjölnir) |
| **👑 Queen Rani** | Tortie Cat (`0.552m`) | Chestnut/charcoal coat, caramel cheek, creamy front-left paw, **24k Royal Tiara** | 🏛️ **Goddess of Olympus** (`2.0×` scale, silk chiton, laurel halo) |
| **👼 Raja** | Tabby Cat (`0.552m`) | Silver-brown spots/stripes, pink sleep blep, **slim golden angel halo** | ⚡ **Speedster Raja** (crimson lightning suit & ear-fins) |
| **👼 Billie** | Black Tomcat (`0.552m`) | Stocky black coat, left-ear V-notch, **slim golden / red-blue Police Halo** | 🛡️ **Security Commander** (armor, visor, cape, Security Dome) |
| **🎀 Milo** | Blue-Merle Chihuahua (`0.524m` — 95% cat height) | Radar ears, white chest, **turquoise bow tie & green bell** | 🦸 **Super Milo** (tunic, red cape, 2m flight, laser eyes) |
| **🐱 Ginger** | Visiting Tabby Cat (`0.552m`) | Cheeky orange mackerel tabby | *(Intruder villain in Billie's raid & Commander scene!)* |

---

## 2. All 5 Choreographed Thor's Hammer Set Scenes

Click **Mjölnir** on the Living Room Filing Cabinet (`mjolnir_filing_cabinet_1`) to pick any scene on demand, or let them trigger autonomously during daytime! All 5 scenes gather the cast into wide Living Room spectator spots, lock the cinematic camera (press **`Esc`** or **🎥 Free Camera** anytime to orbit freely!), and apply staggered post-scene cooldown grace when finished.

| # | Scene | Lead & Costume | Key Choreography & VFX Highlights |
| :---: | :--- | :--- | :--- |
| **1** | **⚡ The Power of Thor** | **Kandy** → *Thor* (`kandy_thor.glb`) | Lifts Mjölnir, recites the inscription, transforms in a lightning storm, **coils into an anticipation crouch**, rockets up in **superhero flight pose**, hovers at the top **whipping Mjölnir in a blazing spin**, then crashes down in a **three-point superhero one-knee slam**! |
| **2** | **🏛️ Goddess Rani of Olympus** | **Queen Rani** → *Greek Goddess* (`rani_goddess.glb`) | Stands bipedally to tap Mjölnir (leaving it untouched), erupts into golden Olympus rays & scales to **2.0× divine Goddess stature** while Kandy & the pets bow, toss flowers, and kneel to kiss her extended royal paw! |
| **3** | **⚡ Raja's Lightning Zoomies** | **Raja** → *Speedster* (`raja_speedster.glb`) | Transforms into a crimson speedster and blazes smooth high-speed **figure-of-8s across the Living Room furniture and walls** with golden lightning arcs and flame trails! |
| **4** | **🛡️ Commander Billie vs. Ginger Intruder** | **Billie** → *Security Commander* (`billie_commander.glb`) | Sounds **RED ALERT**, raises a glowing translucent **Security Dome** around the Living Room, intercepts the sneaking Ginger Intruder, and marches him right out while everyone salutes! |
| **5** | **🦸 Super Milo Takes Flight!** | **Milo** → *Super Milo* (`milo_superdog.glb`) | Soars **2 meters into the air** banking around the Living Room while everyone looks up in awe — then fires crimson **laser eyes** that accidentally toast Queen Rani to a smoky, crooked-tiara crisp! |

---

## 3. Complete Household & Outdoor Behaviors Matrix (30 Routines)

### Kandy Routines (`KandyRoutinesModule`)
| Behavior | Trigger (Manual & Auto) | Key Rules & Visual Details |
| :--- | :--- | :--- |
| **🚽 50/50 Toilet Routine** | Right-click Kandy pill → **Use Bathroom**, select Kandy → click Upstairs **Toilet** (`Random` / `Sit for Poo` / `Stand & Pee`), or autonomous | **Uninterruptible** (Rani's door demand waits!). Auto-cleans Raja's Bathroom TP mess first if present! **Sit-for-Poo**: trousers down around ankles over skin-matched boxers → **2.0s sit** → gentle slight forward lean wiping at **knee level** → trousers up → flush vortex → waits politely if Rani is on the Bathroom sink → soapy hand wash. **Stand-and-Pee**: 3s golden arched stream → flush → wash hands. |
| **☕ Full Coffee Routine** | Right-click Kandy pill → **Make Coffee**, select Kandy → click **Kitchen Right Counter** (`Random` / `Kitchen` / `Living Room`), or autonomous | Picks up electric kettle → fills under running kitchen tap stream → brews steaming mug → carries mug to Kitchen OR Living Room Sofa/Armchair → **12s** relaxed sipping cycle → returns mug. |
| **🚬 Relaxed Smoke Break (18s)** | Right-click Kandy pill → **Smoke Break**, select Kandy → click **Coffee Table** (`Grab Smoke`), or autonomous | Picks up cigarette from coffee table pack, sits down for **18 seconds**, raises cigarette to mouth, **tilts head gently back looking up** to blow expanding 3D translucent smoke rings. |
| **🧹 Tabletop & Rack Tidy-Up** | Autonomous whenever a cat knocks props off tables/shelves | Walks over to knocked mugs, ashtrays, VR headsets, VR controllers, or gamepads and tidies them neatly back into place. |
| **🕹️ 2-Player Retro Arcade Machine** | Click East Wall **Arcade Machine** (`1P` or `2P`), right-click Kandy pill → **Play Arcade Machine**, or autonomous (`ArcadeAndReadingModule`) | Plays solo or 2-player side-by-side at the East Wall upright cabinet (blank matte CRT screen for now); celebrates New High Scores with arms-up cheers or groans on Game Over! |
| **📚 White & Oak Bookshelf (Resumable Reading)** | Click **White & Oak Bookshelf** (`Comic Book` / `IT Manual` / `Sport Book`), right-click Kandy pill → **Read a Book**, or autonomous (`ArcadeAndReadingModule`) | Grabs a Comic, IT Manual, or Sport Book, sits on the sofa/chair flipping pages periodically, and returns it to the shelf. If interrupted (Rani's door call, Toilet, Set Scene), parks the open book visibly on the Coffee Table and automatically picks it back up to finish reading afterward! |
| **🍳 50/50 Cereal or Cooked Breakfast** | Auto **8:00–11:00 AM UK time** (`210s`), right-click Kandy pill (**50/50 / Cereal / Cooked**), or click Kitchen Counter / Hob / Sink (`MealAndKitchenModule`) | **Cereal**: Fridge milk → Counter → head-height cupboard cereal & bowl → pour cereal & return box → pour milk & spoon → carry **both** milk & bowl back to Fridge → eat on Sofa → drop bowl in Sink. **Cooked**: Fridge eggs & sausages → Counter → floor cupboard frying pan → Hob sizzle → wall cupboard plate → plate up & drop pan in Sink → take plate + cutlery to Coffee Table → eat on Sofa → drop plate in Sink. **Rani Door** parks carried items on nearest Counter/Table & auto-resumes; **Ginger Intruder** parks on Counter, hides behind sofa, then resumes after Ginger leaves! |
| **🥪 50/50 Ham or Cheese Sandwich & Coffee Lunch** | Auto **1:00–2:59 PM UK time** (`210s`) or manual `Afternoon`, right-click Kandy pill (**50/50 / Ham / Cheese**), or click Fridge / Kitchen Counter (`MealAndKitchenModule`) | Fridge (50/50 ham pack or mature cheddar block) → Counter → head-height cupboard bread loaf → assemble triangular sandwich on plate → return bread & filling → brew steaming lunch coffee → dual-hand carry sandwich plate & coffee mug to the **Round Oak Pedestal Table** (seated in Sihoo chair, fallback yellow chair → sofa) for alternating sandwich bites & coffee sips (`eat_lunch`) → clear lunch plate to Kitchen Sink. Interruption-safe parking & auto-resume! |
| **🍗 Oven Roast Chicken & Veg Dinner** | Auto **6:00–8:59 PM UK time** (`210s`) or manual `Evening`, right-click Kandy pill (**Make Roast Chicken & Veg Dinner**), or click Fridge / Built-in Oven (`MealAndKitchenModule`) | Fridge (raw chicken & vegetables) → Counter (season roasting tray) → Built-in Double Oven (`oven_roast_wait` with warm emissive orange oven window glow + rising vent steam, `9s`) → take sizzling golden roast out → head-height cupboard dinner plate → plate up on Counter → drop dirty roasting tray in Sink → carry dinner plate + fork to **Navy Sofa** (`sit_center` centered eating) → clear dinner plate to Sink. Ginger raids during roasting preserve the warm oven glow & auto-resume cleanly! |
| **🫧 Kitchen Sink Dirty-Dish Stack & Wash-Up** | Automatic whenever Kandy enters the Kitchen with dirty dishes in the Sink, or right-click Kandy pill / click Kitchen Sink (`MealAndKitchenModule`) | Used cereal bowls, frying pans, breakfast/lunch/dinner plates, and roasting trays accumulate visibly inside the stainless Kitchen Sink until Kandy's next Kitchen visit, when he runs the tap with soapy suds (`7.5s`), scrubs clean, and returns bowls/plates to head-height cupboards and pans/roasting trays to floor cupboards! |
| **📱 Mobile Phone Doom-Scrolling** | Right-click Kandy pill → **Doom-Scroll Mobile Phone**, SIM Studio, or autonomous indoors (`PhoneAndVrModule`) | Keeps his smartphone in his right trouser pocket; pulls it out (`1.1s`), scrolls (`14s`) reading latest **AI news**, **Man Utd** scores, **England cricket & football** updates, and **new tech** — staying seated if sitting or leisurely strolling indoors with periodic look-ahead glances if standing — then slips it back into his pocket (`1.0s`)! |
| **🥽 Meta Quest VR Headset Gameplay** | Click **Marvel Baker's Rack** as Kandy → **Play Meta Quest VR Headset**, right-click Kandy pill, or autonomous daytime (`PhoneAndVrModule`) | Walks to the North Baker's Rack, lifts the **Meta Quest 3 headset & both Touch Plus controllers** off Shelf 2 (suppressing the shelf props cleanly in live view & 60s DVR Replay), clears center Living Room floor space, slips on the headset (`2.4s`, hiding glasses), plays 3-move VR (`16s` — Beat-Saber slashes, 3D grab-aiming, crouch-ducks & victory fist-pump while nearby pets react!), takes off (`2.1s`), and neatly replaces all 3 items back on Shelf 2! |

### Exterior Doors, Garden & Intruder (`DoorAndIntruderModule`, `GardenLivingModule`, `OutdoorWorldGraph`)
| Behavior | Trigger (Manual & Auto) | Key Rules & Visual Details |
| :--- | :--- | :--- |
| **👑 Queen Rani Royal Door Service** | Click **Front Door** or **Back Door** (or click Rani while waiting outside), right-click Rani pill (**Back Door / Lawn Roll / Patio Snooze**), or autonomous | Rani **refuses the cat flap** and waits strictly at the door. **Kandy only sprints to the door once Rani has actually arrived and is waiting**. In **Rain/Snow**, Rani peers out and dramatically turns back! Outside, Rani chases fence-aware birds/squirrels, rolls on the sunlit lawn, snoozes on West Patio cushions (Back Door), or blooms **small red roses**, then waits outside until Kandy opens the door! |
| **🚪 Back Door Cat Flap Garden Trips & Patio Snoozing** | Select Raja, Billie, or Milo → click **Back Door** or **West Patio Sofa/Chair**, right-click pet pill (**Cat Flap / Roll on Lawn / Snooze on Patio**), or autonomous (up to 2 pets outdoors concurrently!) | Freely push through the swinging Kitchen cat flap onto the patio & green lawn to chase fence-aware robins & squirrels (Raja catches/releases robins; Milo catches/releases squirrels & chases birds too!), roll belly-up on the warm grass, curl up snoozing on distinct West Patio sofa/chair cushions (`outdoorSeatOccupancy` prevents stacking!), or bloom **yellow flowers** (Raja/Billie) / **striped candy sticks** (Milo). Meanwhile ambient **Robins, Blue Tits & Blackbirds** fly high over fences to perch & feed on all 3 garden bird feeders! |
| **🌿🚬 Kandy Back-Door Garden Smoke** | Right-click Kandy pill → **Smoke in the Garden**, click **West Patio Sofa/Chair** or **Kitchen Back Door** as Kandy, or autonomous in clear daytime (`GardenLivingModule`) | Grabs cigarettes from Coffee Table → opens & closes Kitchen Back Door safely (never slams on Rani!) → walks obstacle-free via `OutdoorWorldGraph` to a reserved West Patio chair/sofa cushion → smokes for **18s** watching any outdoor pets playing on the patio & lawn → stands up, releases cushion, and walks back inside closing the Back Door (immediately heads inside if rain/snow starts!). |
| **🌿⚡ Raja + Milo Outdoor Garden Chase** | Right-click Raja or Milo pill → **Outdoor Garden Chase**, or autonomous in clear daytime (`GardenLivingModule`) | Raja and Milo push out the Kitchen cat flap staggered and erupt into high-speed Best-Pals tag zoomies across the enclosed **West Garden Lawn** (steered strictly clear of fences, brick walls, patio furniture & Summer House via `OutdoorWorldGraph`), with play leaps, role-swapping overtakes & score banter before racing back inside! |
| **🚨 Ginger Intruder & Officer Billie** | Right-click Billie pill → **Ginger Intruder Patrol**, click **Kitchen Cat Bowls** → *Trigger Ginger Intruder Raid*, or autonomous | Ginger sneaks in through the Back Door cat flap to raid the bowls. Kitchen residents flee in panic behind the sofa / front door. **Billie** smells him (even from another room!), activates his **flashing red-blue Police Halo + siren**, tells Ginger off, escorts him out the cat flap, and gets thanked by everyone! |
| **🛡️ Billie's Room & Garden Security Walk** | Right-click Billie pill → **Security Walk (Rooms & Garden)**, or autonomous (`BillieSecurityWalkModule`) | Billie checks Kitchen, Living Room, Bedroom 1 & Bathroom — calling out any knocked tabletop props or Raja's shredded bathroom loo roll (briefly engaging Police Halo) — then loops out the Back Door cat flap to patrol the West Lawn & Front Garden in clear daytime weather (skips outdoors cleanly during rain or night). |

### Pet Pranks, Play & Affection (`PetPranksAndMirrorModule`, `MiloAndTidyModule`, `BellyAndTugModule`, `RaniSwatMiloModule`, `FeatherWandModule`, `PetBehaviorDirector`)
| Behavior | Trigger (Manual & Auto) | Key Rules & Visual Details |
| :--- | :--- | :--- |
| **🪶 Cat Feather Stick Tease & Last-Second Whip-Away** | Click **Cat Feather Stick Toy** (`cat_feather_wand_1`) beside Milo's toys, right-click **Kandy** or **Milo** pill, SIM Studio, or autonomous daytime (`FeatherWandModule`) | **ONLY Kandy** (right hand) or **Milo** (clamped squarely in his jaws!) can pick up the beechwood feather wand and wave its world-gravity-draped elastic string & 5 colorful feathers in front of the nearest free indoor cat (`raja`, `billie`, `rani`). Cats stalk low, drop into a gyro-stabilized butt-wiggle, and launch a ballistic pounce swiping empty air as Kandy/Milo **always whips it cleanly out of reach at the last instant**! **Queen Rani** stays selective (`45%` chance to indulge Kandy) and **ALWAYS refuses Milo with a chin-up 65° disdainful snub** (`feather_disdain`)! |
| **👑🐾 Queen Rani Swats Milo, Under-Blanket Cowering & Household Rescue** | Autonomous **8:00 AM – 10:00 PM ONLY** (never night!), right-click **Queen Rani** or **Milo** pill, or SIM Studio (`RaniSwatMiloModule`) | When lively Milo gets too rowdy indoors during the day, Queen Rani stalks over, scolds him, and fires a coiled double-swat (`scold_swat`)! Startled Milo recoils (`swat_recoil`), bolts (`1.48×`) to `milo_blanket`, and hides beneath the **organic creased asymmetrical plaid fleece tent** (`blanket_cower`) with popping darting eyes, twitching Chihuahua bat-ears & trembling paws (*"I was only playing!! Has she gone?!"*). Nearby **Raja** rushes over to stand sentinel & reassure Milo (`protect_milo`), nearby **Billie** marches up to warn Rani to leave little Milo alone (`warn_rani`), and nearby **Kandy** kneels beside the blanket with gentle soothing pats (`comfort_milo`) **whenever Raja isn't already there**! |
| **🐾 Belly-Up Floor Rolls & Kandy Rubs** | Click **any pet directly** → *Roll Belly-Up* or *Have Kandy Give Extra-Affectionate Rubs*, or autonomous | All 4 pets (`Rani, Raja, Billie, Milo`) roll onto their back on the floor with character-specific requests. **Queen Rani ignores/mocks other pets** and never obliges. Nearby **Raja, Billie, or Milo** walk over to nuzzle/pat while the roller kicks happily (`belly_roll_bliss`). **Kandy** kneels beside the pet with warm smiles and 4 completely distinct extra-affectionate styles! |
| **🌈 Milo's Rainbow Tug-of-War** | Click **Rainbow Tug Rope** under TV or click **Milo** → *Play Rainbow Tug-of-War*, or autonomous | Milo fetches his braided rainbow rope beside his lime ball under the TV and invites **Raja, Billie, and Rani in strict nearest-first order**. If one refuses he tries the next; if **all 3 refuse**, he returns it under the TV and **sulks**. With **Billie or Raja**: moves to **Living Room center** for **3 quick 50/50 Best-of-3 rounds** with a live taut stretched rainbow rope between their mouths! With **Queen Rani**: she drags **upside-down Milo** across the Living Room floorboards and struts off laughing! Milo always returns the rope under the TV when finished. |
| **🧸 Milo's 2× Brown Teddy Routine** | Select Milo → click **Brown Teddy Bear**, or autonomous *(NEVER if Kandy is in Living Room!)* | Carries his 2×-sized brown teddy to Living Room center for a 5s cheeky hump while nearby cats act disgusted. If Kandy walks in mid-routine, Kandy squirts Milo gently with a **3D water spray bottle** and Milo apologises & takes Teddy home; otherwise Milo finishes with a proud celebratory prance! |
| **🧻 Raja's Bathroom TP Unravel Prank** | Select Raja → click Upstairs **Toilet**, or autonomous *(when Kandy isn't in Bathroom)* | Raja stands on hind legs batting the loo roll into a 3D white paper snowstorm and pounces in the pile. Kandy does **not** rush upstairs for it — instead, the next time Kandy walks into the Bathroom (randomly or for his toilet routine), he sweeps up Raja's mess **first** before carrying on! |
| **🔴 Red Laser Pointer Frenzy** | Select Kandy or Raja → click **Coffee Table**, or autonomous | Kandy sweeps a glowing 3D red laser beam & dot across the Living Room floor & Coffee Table; Raja drops into butt-wiggle crouch-stalks and turbo pounces, Milo gets confused, and Queen Rani scoffs — until the dot crosses her paw for one sneaky swipe! |
| **🪞 Queen Rani's Magic Bathroom Mirror** | Select Queen Rani → click **Bathroom Sink**, or autonomous | Rani jumps onto the sink, asks the enchanted mirror who's prettiest, sees glowing neighbour **Lacey** appear in the glass, scoffs indignantly, and pees on the mirror while Bathroom witnesses giggle! |
| **🛏️ Milo Night/Morning Plaid Blanket** | Automatic at **Night** / **Morning** (toggle via `🕒 Time` HUD button) | At Night, Milo picks up his blue plaid blanket from under the TV, carries it upstairs to Bedroom 1, and snuggles inside the blanket mound; in the Morning he carries it back downstairs to the Living Room! |
| **🛡️ Milo Protective Toy Guard** | Select Kandy or any cat → click Milo's **Blanket / Ball / Teddy / Rainbow Rope** to pinch, or autonomous | If anyone lifts Milo's toys, Milo sprints over barking angrily until the startled thief drops it, then Milo carries it proudly back home under the TV! |
| **🥣 Billie Bowl Guardian & Tag Zoomies** | Autonomous (`PetBehaviorDirector`) | Billie catches Milo sneaking from the cat bowls and sends him back to his own turquoise bowl; Raja & Milo regularly erupt into high-speed indoor tag zoomies with springy leaps! |
| **🐾 Cat Surface `BAP!` Knock-Offs** | Autonomous / click Coffee Table, PC Desk, Counter, or Baker's Rack as Raja/Billie | Raja & Billie leap up onto surfaces and bat mugs, ashtrays, VR headsets, VR controllers, and gamepads onto the floor (`BAP!`) — Queen Rani never bats the Baker's Rack! |

---

## 4. Autonomy Toggle & Manual Action Queue

- **✨ Autonomy ON (default)**: Characters live at a relaxed, cozy pace — cats snooze often and longer (indoors or on the West Patio sofa/chair!), Milo regularly naps under his plaid blanket, Kandy takes leisurely 18s indoor or West Patio garden smoke breaks, 12s coffee breaks, makes 50/50 breakfast (8–11 AM), lunch (1–3 PM), and oven roast dinner (6–9 PM) with next-visit sink washing, plays the arcade, reads books from the East Wall shelf, doom-scrolls his mobile phone, and plays Meta Quest VR in the Living Room — with all 30 household/outdoor routines (including Queen Rani's daytime swat & Milo's under-blanket cowering + household rescue, and Kandy/Milo teasing cats with the Cat Feather Stick Toy) plus Hammer Set Scenes and ambient British feeder birds running organically.
- **✨ Autonomy OFF**: Pauses all self-directed roaming, random chats, and autonomous triggers — turning the house into a peaceful manual sandbox where characters only act when *you* click them!
- **🖱️ Right-Click Character Pill Behaviour Menu**: Right-click any character pill at the bottom (or long-press `450ms` on mobile/tablet) to open that character's curated behaviour menu — pick an action to launch or queue it cleanly, or click anywhere off the menu to dismiss!
- **⏳ Manual Action Queue (`ManualActionQueue`)**: Whether Autonomy is ON or OFF, clicking any action while a character is busy (e.g., on the stairs, in a scene, or finishing the toilet) **queues it next in FIFO order** with a toast notification instead of ignoring your click!

---

## 5. Priority Hierarchy & Shared-Object Interruption Rules

Every behavior obeys a strict 6-tier priority ladder (expanded in interactive filterable + printable form inside **`guide.html` → `⚖️ Priority & Rules`**):

| Tier | Category | Behaviors & Rule |
| :---: | :--- | :--- |
| **Tier 0** | **Physical & Edit Locks** | Build/Move Mode pause, mid-staircase climbs, & active jump arcs — never aborted mid-air or mid-stair. |
| **Tier 1** | **Uninterruptible Core** | Kandy Toilet Routine (`start 58s / repeat 62–96s`), Officer Billie & Kitchen Refugees during Ginger Raid (`start 32s / repeat 58–80s`), Queen Rani Door Service (`start 26s / repeat 42–48s`), & Outdoor Cat Flap trips (`start 28s / repeat 44–64s`). |
| **Tier 2** | **Full-Cast Set Scenes** | All 5 Thor's Hammer Set Scenes (`auto 95s / repeat 115–160s`). Wait for Tier 1 locks, tear down Tier 4–5 routines cleanly, and apply `3.5s–11.6s` post-scene grace. |
| **Tier 3** | **Player Manual Queue** | FIFO per-character queue for every user click. Preempts Autonomy and waits cleanly for Tier 1–2 locks. |
| **Tier 4** | **Household Routines** | Breakfast (`8–11 AM UK / 210s`), Lunch (`1–3 PM UK / 210s`), Dinner (`6–9 PM UK / 210s`), Kitchen Sink Wash-Up (`on Kitchen entry / 18s`), Coffee (`46s / 50–82s`), Smoke (`38s / 55–80s`), Garden Smoke (`62s / 78–118s`), Arcade (`64s / 64–78s`), Resumable Reading (`72s / 72–88s`), Mobile Phone Doom-Scrolling (`58s / 95s`), Meta Quest VR Gameplay (`92s / 145s`), Queen Rani Swats Milo & Rescue (`8am–10pm ONLY / 78s / 84s`), Cat Feather Stick Toy (`Kandy/Milo ONLY / 36s / 72s`), Tidy (`10s`), Teddy (`54s / 58–90s`), TP Prank (`66s / 72–100s`), Laser (`56s / 64–92s`), Magic Mirror (`62s / 78–106s`), Belly Rolls (`34s / 44–72s`), Tug-of-War (`48s / 48–90s`), Billie Security Walk (`68s / 62–86s`), Outdoor Garden Chase (`58s / 64–96s`), Night/Morning Blanket, Toy/Bowl Guard, & Zoomies (`10s / 22s+`). |
| **Tier 5** | **Ambient & Banter** | Autonomous roaming, furniture slots, and bio-driven chats (`18–28s`). Immediately yields to Tiers 1–4. |

### Key Shared-Object & Cross-Behavior Guards
- **Bathroom Sink**: If Queen Rani is performing her Magic Mirror routine on the sink, Kandy waits politely after flushing before washing his hands.
- **Bathroom Toilet & Loo Roll**: Raja only starts the TP prank when Kandy isn't in the Bathroom; Kandy never sprints upstairs just for TP — instead he auto-cleans any TP mess first (`2.2s`) next time he enters the Bathroom.
- **Front & Back Doors**: Kandy only dispatches to open the door *after* Queen Rani physically arrives and waits (`pendingRaniDoorOut` queues cleanly if Kandy is on the Toilet).
- **Milo's 2× Teddy Bear & Under-TV Toy Alcove**: Milo only starts the cheeky Teddy routine when Kandy isn't in the Living Room; if Kandy enters mid-routine, Kandy interrupts with a water spray (`1.9s`). Anyone lifting Milo's Blanket, Ball, Teddy, or Rainbow Tug Rope triggers Milo's Protective Toy Guard.
- **Kitchen Cat Bowls & Cat Flap**: Milo sneaking from the cat bowls triggers Billie's Bowl Guardian; Ginger raiding through the cat flap evacuates everyone from the Kitchen until Officer Billie escorts him back out.
