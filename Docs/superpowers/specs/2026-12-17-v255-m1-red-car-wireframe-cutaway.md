# V2.55 (Milestone 1) — Red Car Removal & Living Room Wireframe Cutaway

## Intent & Scope
Clean up the front driveway exterior by removing the parked red compact car completely (keeping the pea-gravel drive, rear fence, and interactive Alpine White 2009 BMW 335i E93 untouched), and extend `FurnitureCutawayController`'s Crystal X-Ray Blueprint wireframe cutaway to all requested Living Room wall-hugging units and their shelf items whenever their respective walls cut down due to camera view angle:
- **South wall (by 3D printer)**: `alcove_maker_shelves` (and all built-in shelf items) + `bambu_spool` stack beside `bambu_p2s_printer`.
- **East wall**: `maker_pegboard` (and hanging tools/baskets/cans), `white_oak_bookshelf` (and books), and `arcade_machine`.
- **North wall**: `marvel_bakers_rack` (and `bakers_rack`) **plus** all `on_surface` tabletop props resting on it (`TabletopPropManager` VR headset, VR controllers, PC tower, printer, gamepads — and any `on_surface` props on other faded surfaces like `kitchen_right_return`).

## Approaches Considered
1. **Extend `FurnitureCutawayController` with new back normals + synced `on_surface` tabletop prop cutaway (Chosen)**:
   - Reuses the zero-shader-recompile `ghostMat` + merged `LineSegments` blueprint wireframe already battle-tested in `FurnitureCutaway.ts`.
   - Adds an optional `tabletopProps?: readonly KnockablePropState[]` parameter to `update(...)` so `on_surface` props mirror their parent furniture's `currentFade` and immediately snap back to solid if knocked to the floor or when the wall comes back up.
   - Lowers the blueprint edge-outline size filter from `0.24m` to `0.11m` for dense shelf/pegboard/rack items so individual shelf objects show crisp wireframe lines without cluttering tiny 2cm pins/caps.
2. **Reparent `TabletopPropManager` meshes onto furniture groups (Rejected)**:
   - Breaks `TabletopPropManager`'s floor-relative fall arcs, Build Mode dragging, and DVR replay transforms.

## Constraints & Invariants
- Zero PointLights added (strict 4-PointLight GPU budget).
- Zero shader recompiles on original materials (`origMaterial.version` unchanged when orbiting).
- Zero existing furniture coordinates moved.
- `Walls: Up` restores every piece and tabletop prop to 100% solid.
- Existing `FurnitureCutawayController.update(...)` callers without `tabletopProps` remain 100% backwards-compatible.
- Update `tests/v238GardenAndSeasons.test.ts` (red car absent), `tests/activities.test.ts` (`marvel_bakers_rack` & `bakers_rack` now North-facing wireframe), and add dedicated `tests/v255RedCarAndWireframeCutaway.test.ts`.
- Bump version to `V2.55` (`2.55.0`) across `src/config/version.ts`, `package.json`, `index.html`, `lab.html`, `guide.html`, `Docs/PROJECT_BIBLE.md`, `Docs/BEHAVIORS_AND_SCENES.md`.
