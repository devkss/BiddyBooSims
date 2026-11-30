# BiddyBooSims — Custom 3D `.glb` Model Drop-In Folder

Drop optional stylized `.glb` assets here and wire their paths in `src/config/assetManifest.ts`:

- `characters/` — Mixamo / Blender / Meshy rigged `.glb` characters (`kandy.glb`, `rani.glb`, etc.)
- `furniture/` — Kenney Furniture Kit / Quaternius `.glb` props (`sofa.glb`, `coffee_table.glb`, etc.)

When no `.glb` is configured (or if a file is not yet present), BiddyBooSims automatically renders its built-in articulated cartoon 3D rigs and stylized dollhouse furniture with zero broken assets.
