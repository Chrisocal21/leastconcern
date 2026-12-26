# Least Concern — Asset audit / zero-Meshy batch 1
Date: 2026-12-25. Audit base: 7d48e929fe37b3b5a9c0e1bc8da58f1402e36e76. Local work-in-progress was inspected read-only and not overwritten.

## Already present
- Models: deer, rabbit, wolf, boar, chicken and raider A. Flashlight and held-tool GLBs, cooking rig, campfire, tent, bedroll, chest, garden/crops, workbench, electronics bench, radio, drying rack, crafting blanket and cog, multiple materials, meats, stew, coconut bowl, waterskin, batteries, medkit and supply case are in game/public/assets/models.
- Building pieces are procedural, with 3m grid / 2.6m walls and established colliders, snapping and save support. Do not replace those just to make GLBs.
- Fishing already defines ten species and catch logic; fish display models are explicitly placeholders in game/src/player/fishing.ts.
- The progress tracker header is stale; do not tick gameplay tasks before Chris play-checks.
- Resort arrival pavilion exists. Resort implementation, additional characters and island biome decisions remain staged; do not advance phases.

## Priorities
1. Existing item IDs with placeholder artwork: circuit_board, copper_wire, scrap_metal, berry_seeds, fish_raw, fish_cooked, dried_fish. Check approved Meshy asset inventory first to avoid duplicates (especially berries).
2. Existing procedural stations: fish_trap, forge. Replace visuals only after fitting existing colliders.
3. Five initial fish models selected from existing SPECIES (not new catch logic); remaining five after feedback.
4. Separate manufactured and handcrafted variants only where existing item definitions actually support them; currently water uses container state IDs and stew composes coconut bowl + stew in propModels.ts. Do not invent items or balance.
5. Bench expansion art after measuring the actual live workbench, keeping attachment positions separate. No changes to recipes, placement or saves until approved.

## New circuit board
Original procedural prop, not a Meshy rerun.
- assets-library/leastconcern/lc-circuit-board.glb
- Preview PNG is rendered from actual geometry/UVs, not concept art.
- Source: procedural/build_circuit_board.py (Python 3, Pillow, NumPy).
- Verified GLB parses using trimesh; 816 triangles, 1 mesh/material, embedded 512x512 base color texture. X/Y/Z extents: 0.14 x 0.0122 x 0.10 m. Base y=0, centered horizontally.
- Stylized-realistic at inventory distance; mounting-hole details are texture-only. No logos/text. No game runtime validation yet.
- Proposed Claude integration, after Chris approves art: copy GLB to game/public/assets/models/props/lc-circuit-board.glb; map existing circuit_board in ITEM_PROPS of game/src/ui/propModels.ts (perModel: 1, max: 3, spread: ~0.12). Preserve itemMeshes fallback. Verify blanket/inventory and FPS, then update tracker/log and credits per CLAUDE.md. Keep original game code untouched in this art branch.
