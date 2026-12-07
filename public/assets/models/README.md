# BiddyBooSims — 3D `.glb` Assets Inventory (`V2.35`)

All character, hero costume, animation library, and signature hero prop `.glb` files live in this folder and are wired declaratively in [`src/config/assetManifest.ts`](../../../src/config/assetManifest.ts). Every model is compressed with **WebP textures** for fast startup, and hero costumes + visiting Ginger load **lazily on demand**.

## Shipped Models (15 `.glb` Files)

| File | Role | Load Strategy | Notes |
| :--- | :--- | :--- | :--- |
| `kandy_avaturn.glb` | **Kandy** (Everyday 3D Humanoid) | Eager (startup) | Custom Avaturn avatar (`1.80m`), jeans/hoodie split for toilet trousers-down |
| `mixamo_anims.glb` | Kandy Core Locomotion Mocap | Eager (with Kandy) | Retargeted Mixamo idle, walk, run, climb, sit |
| `kandy_mocap_pack.glb` | Kandy Daily-Life & Emote Mocap | Eager (with Kandy) | 10-clip Meshy daily-life pack (drink, wave, talk, bow, sleep, confused, etc.) |
| `kandy_thor.glb` | **Thor Kandy** (Hero Costume) | Lazy (Set Scene) | Sculpted 3D Asgardian armor & cape (`1.86m`) |
| `rani_meshy.glb` | **Queen Rani** (Everyday Tortie Cat) | Eager (startup) | Meshy quadruped rig (`0.46m` × `1.2`) + bone-mounted Tiara |
| `rani_goddess.glb` | **Goddess Rani of Olympus** | Lazy (Set Scene) | Full Greek Goddess silk chiton & laurel costume |
| `raja_meshy.glb` | **Raja** (Everyday Tabby Cat) | Eager (startup) | Meshy quadruped rig (`0.46m` × `1.2`) + slim golden angel halo |
| `raja_speedster.glb` | **Speedster Raja** | Lazy (Set Scene) | Crimson lightning speedster hero suit |
| `billie_meshy.glb` | **Billie** (Everyday Black Tomcat) | Eager (startup) | Meshy quadruped rig (`0.46m` × `1.2`) + golden / Police red-blue halo |
| `billie_commander.glb` | **Security Commander Billie** | Lazy (Set Scene) | Tactical armor, visor & cape |
| `milo_meshy.glb` | **Milo** (Everyday Blue-Merle Dog) | Eager (startup) | Meshy quadruped rig (`0.437m` × `1.2` = 95% cat height) |
| `milo_superdog.glb` | **Super Milo** | Lazy (Set Scene) | Royal-blue tunic & crimson superhero cape |
| `ginger_meshy.glb` | **Ginger Intruder Cat** | Lazy (on raid/scene) | Visiting neighbourhood tabby cat for Back Door cat flap raids |
| `mjolnir_meshy.glb` | **Thor's Hammer (Mjölnir)** | Shared prop pool | Displayed on Living Room filing cabinet & wielded by Kandy |
| `rani_tiara_meshy.glb` | **Queen Rani's Royal Tiara** | Shared prop pool | Bone-mounted on Rani's skull crown with sparkle sprites |

## Swapping or Upgrading Models
- Replace any `.glb` in this folder or update paths in `src/config/assetManifest.ts` — zero simulation or pathfinding changes required.
- Vite serves `public/assets/models/` fresh from disk via `servePublicModelsPlugin()` in `vite.config.ts` while ignoring binary files in chokidar to prevent Windows file locks.
- Clicking **✨ 3D Cast** in the bottom HUD switches instantaneously between these `.glb` models and the built-in articulated Classic procedural rigs.
