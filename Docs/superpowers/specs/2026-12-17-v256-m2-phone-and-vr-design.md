# V2.56 (Milestone 2) — Kandy Mobile Phone Doom-Scrolling & Meta Quest VR Gameplay

## Intent & Scope
Add two expressive, biomechanically researched Kandy Living Room / indoor behaviours (animations pre-approved by the user in the live 3D Animation Preview Studio at `/anim-preview.html`):
1. **Mobile Phone Doom-Scrolling (`phoneDoomScroll`)**:
   - Kandy keeps a sleek smartphone in his right trouser pocket.
   - Occasionally when sitting OR strolling around idle indoors (or via right-click Kandy pill menu / SIM Studio / Test Harness), Kandy pulls his phone from his right trouser pocket (`phone_pull_out`, `1.1s`), doom-scrolls (`phone_doom_scroll`, `14s`) reading AI news, Man Utd scores, England cricket & football updates, and new tech — remaining seated if sitting, or leisurely strolling across indoor tiles with a stabilized right hand & periodic look-ahead glances if standing — then slips it back into his pocket (`phone_put_away`, `1.0s`).
2. **Meta Quest VR Headset Gameplay (`vrGameplay`)**:
   - Occasionally during daytime/evening (or via right-click Kandy pill menu, clicking the Baker's Rack as Kandy, SIM Studio, or Test Harness), Kandy walks to `marvel_bakers_rack`, lifts the Meta Quest 3 headset & left/right Touch Plus controllers off Shelf 2 (suppressing the shelf props cleanly in `TabletopPropManager` & DVR Replay), carries them (`vr_gear`) to an open center Living Room floor tile, puts on the headset (`vr_put_on`, `2.4s`), plays a 3-move VR choreography (`vr_play`, `16s` — Beat-Slash, 3D Scan/Aim & Grab, Crouch-Duck/Dodge & Victory Fist-Pump, with nearby pet spectator comments!), takes off the headset (`vr_take_off`, `2.1s`), and returns all 3 VR items neatly onto Shelf 2.

## Approaches Considered
1. **Dedicated `PhoneAndVrModule` + `TabletopPropManager.setPropSuppressed` (Chosen)**:
   - Keeps `KandyRoutinesModule` and `ArcadeAndReadingModule` focused and small, mirrors the clean `ActivityState` + `AgentLeaseManager` (`LOCK_PRIORITY.casual`) pattern, and preserves DVR replay accuracy via optional `suppressed` flags on `ReplayPropSnapshot`.
2. **Adding phone & VR logic inside `KandyRoutinesModule` (Rejected)**:
   - Would bloat `KandyRoutinesModule` and mix bathroom/coffee/smoking with tech/prop-suppression state machines.

## Constraints & Invariants
- Zero PointLights added (strict 4-PointLight GPU budget).
- Zero furniture moved.
- Full dual-rig parity (3D GLB `kandy_avaturn.glb` + Classic procedural Kandy) and zero phantom `carrySocket` meshes.
- Preemption / Set Scene / Reset ALWAYS unsuppresses all 3 Baker's Rack VR props and clears Kandy's phone/VR carried state & lease cleanly.
- Version bumped cleanly to `V2.56` (`2.56.0`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`.
