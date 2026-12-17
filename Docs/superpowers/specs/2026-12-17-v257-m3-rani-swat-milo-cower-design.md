# BiddyBooSims V2.57 — Milestone 3: Queen Rani Swats Milo, Under-Blanket Cowering & Household Rescue

**Date:** 2026-12-17  
**Version Target:** `V2.57` (`2.57.0`, Git tag `v2.57`)  
**Status:** Animations & Organic Creased Blanket Approved by User — Wiring & Shipping  

---

## 1. User-Approved Requirements
1. **8:00 AM – 10:00 PM Daytime Window:** Autonomous triggers run strictly between 8:00 AM and 10:00 PM (`isRaniSwatWindow(timeOfDay, ukHour)` — blocked at `night`, `< 8`, or `>= 22`). Manual right-click pill / SIM Studio triggers remain runnable on demand for testing/play.
2. **Queen Rani Tells Off & Swats Milo:** When Milo is awake and active indoors, Queen Rani stalks over, scolds him for being too loud/active, and delivers her approved coiled double-swat (`scold_swat`).
3. **Milo Recoil, Bolt & Under-Blanket Cowering:** Milo startles (`swat_recoil`), bolts at `1.45×` speed to his sky-blue plaid blanket (`milo_blanket`), and hides beneath the approved **organic creased asymmetrical fleece blanket** (`setMiloBlanketMode('cower')`, full rig tucked/hidden, `MiloCowerBlanketGroup` animated via `animateMiloCowerBlanket`) with big blue-merle Chihuahua bat-ears, popping darting eyes, trembling paws, and *"I was only playing!!"* / *"Has she gone?!"* bubbles.
4. **Conditional Nearby Household Rescuers:**
   - **Raja nearby:** Walks beside Milo's blanket, stands sentinel & dips reassuringly (`protect_milo`), calms Milo's trembling (`comforted = true`), and reassures him.
   - **Billie nearby:** Marches to Queen Rani (`warn_rani`), sternly warns her to leave little Milo alone and let him play; Rani gives a huffy royal retort.
   - **Kandy nearby AND Raja is NOT there protecting Milo:** Walks beside Milo's blanket, kneels on one knee (`comfort_milo`) patting the blanket crown with encouraging words, and calms Milo's trembling (`comforted = true`).
5. **Dual-Rig, DVR Replay & Preemption Hygiene:**
   - Dedicated `src/sim/activities/RaniSwatMiloModule.ts` using `AgentLeaseManager` (`LOCK_PRIORITY.casual`) with independent single-rescuer preemption callbacks (`rani_swat_milo_raja`, `rani_swat_milo_billie`, `rani_swat_milo_kandy`) so higher-priority calls (Rani Door, Toilet, Ginger Raid, Set Scene, Manual Click, Build Mode) cleanly release without stranding any character or leaving Milo hidden under the blanket.
   - Frame-accurate 60s DVR Instant Replay (`miloCoweringUnderBlanket`, `miloCowerComforted`, `miloCowerElapsed`, `miloActionElapsed`, `catActionElapsed`).
   - Right-click pill triggers on Queen Rani & Milo pills, SIM Studio routine control + `miloCowerSec` duration slider, Test Harness scenario (`rani_swat_milo_rescue`), Priority Rules Matrix (`29 -> 30` rows), Guide (`28 -> 29` behaviors), and Docs updated to `V2.57`.
