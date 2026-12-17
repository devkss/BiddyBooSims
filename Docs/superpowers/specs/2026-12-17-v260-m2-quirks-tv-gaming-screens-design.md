# V2.60 (Milestone 2) — Human Micro-Idle Quirks, Unified 6 Hz Screen System, Live TV Channels & 2P-Ready Sofa Video Gaming

## Scope
1. **Unified 6 Hz `AnimatedScreenController` (`src/render/screens/AnimatedScreenController.ts`, 0 PointLights)**:
   - Drives Living Room Wall TV (`LivingRoomTV_Screen`, `256×144`), Living Room 2P Arcade Machine CRT (`Arcade_BlankCrtScreen`, `192×128`), and Pedestal PC Desk Monitor (`pc_pedestal_desk_1`, `256×128`) at a throttled 6 Hz canvas cadence (pauses cleanly when SIM Studio is soft-paused).
   - **Wall TV Modes**: `off`, `sports`, `news`, `films`, `tv_series`, `comedy`, `game_racing`, `game_fps`, `game_poker` (with live `2P` HUD badge support for Phase 3 visitors).
   - **Arcade CRT Modes**: `attract`, `playing`, `highscore`, `gameover`.
2. **5 Authentic Human Micro-Idle Quirks (`src/render/poses/humanQuirkAndGamingPoses.ts`)**:
   - `groom_beard` (works standing, seated, PC, or idle — thoughtful chin/beard strokes).
   - `scratch_head` (brisk crown/temple scratch with puzzled tilt).
   - `clean_glasses` (physically hides GLB `avaturn_glasses_*` / Classic `kandyClassicGlassesGroup` on face, shows held 3D glasses prop in left hand, wipes lenses with right hand, inspects shine, replaces smoothly on nose!).
   - `scratch_bum` (cheeky left/right guilty look → discreet behind-hip scratch → innocent snap back!).
   - `cough` (inhale → two rhythmic elbow/fist cough jolts + procedural audio cough).
3. **Sofa Video Gaming & Watching TV (`src/sim/activities/TvGamingAndQuirksModule.ts`)**:
   - Handheld `gamepad_p1` (white/cyan) & `gamepad_p2` (midnight/amber) props reusing `buildGameControllerMesh`.
   - Dedicated seated poses (`sofa_game_racing` leaning into corners, `sofa_game_fps` forward gamer-lean + trigger jitters, `sofa_game_poker` relaxed bluff & ALL-IN lean, `watch_tv` lounging + remote click / cheer / chuckle) across BOTH GLB & Classic rigs.
   - 2-player sofa seat architecture (`sit_center`/`sit_left` + adjacent `sit_right`) ready for Phase 3 visitors (`Max`, `Gavin`, etc.).
   - Fun cast cameos: nearby pets (Raja/Billie/Milo) watch moving Sports/Racing TV screens; Queen Rani delivers royal critiques of noisy FPS / football shouting.
4. **Controls, Menus, Replay & SimConfig**:
   - Direct 3D click on `LivingRoomTV_Screen` + `navy_sofa` menu in `ObjectMenuRegistry` + Kandy pill right-click actions.
   - `ReplayVfxSnapshot` captures `tvScreenMode` and `arcadeScreenMode` for faithful 60s DVR scrubbing.
   - `SimConfig` adds `tvWatch`, `sofaGaming`, `humanQuirks` routine knobs + `tvWatchSec` / `sofaGamingSec` durations.
