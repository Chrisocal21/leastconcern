# Island: Parts Bin

**For:** Chris and Claude Code
**Date:** Dec 21, 2026
**Goes with:** `ISLAND_FRANKENSTEIN_HANDOFF.md`, which decides what gets built and when. This file only says where parts come from. Being listed here is not permission to install something.

**How it was checked:** the Forge opened each repo on Dec 21, 2026 and read its license, last update, and Three.js version. **Nothing here has been run inside the game yet.**

## Read first: the version pin

The game is on Three.js 0.178. The world parts below need at least 0.186, and two of them refuse 0.188. **Pin Three.js to 0.186.x.** Do not install the newest one.

## World: ground, rocks, plants, water, sky

| Part | Repo | License | Use it for |
|---|---|---|---|
| Sky, grass, trees, scatter, weather | [AskAlice/threejs-worldgen](https://github.com/AskAlice/threejs-worldgen) | Apache 2.0 | First choice for nature. Separate packages, built for this game's renderer. Young (0.1 to 0.3). |
| Rocks and cliffs | [maxliebscher/GeoloJS](https://github.com/maxliebscher/GeoloJS) | MIT | Rocks made from a seed, with 3 detail levels built in. Needs Three.js 0.185 to 0.187. Not on npm, so install from a fixed commit. |
| Shoreline and lake water | [LeanEntropy/cozywater](https://github.com/LeanEntropy/cozywater) | MIT | Waves, foam and wet sand on beaches, with low, medium and high settings. Needs 0.186 or newer. Look is stylized. |
| Bigger, realistic ocean | [reed-soul/SeedOcean](https://github.com/reed-soul/SeedOcean) | MIT | Backup if cozywater looks too soft. Probably costs more. |
| Tree maker | [dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree) | MIT | Backup for trees. Use it to make and export models only. Its own wind effect will not work on this renderer. |
| Piers, fences, bridges, benches | [maxliebscher/KonstruktJS](https://github.com/maxliebscher/KonstruktJS) | MIT | World dressing that fits itself to slopes. Needs 0.185.1 to 0.187. |

## World: free realistic models (CC0, no credit needed)

Copies of [Poly Haven](https://polyhaven.com) scans on GitHub:
- [nature](https://github.com/zuujis-cc0/polyhaven-models-nature): coast rocks, cliffs, boulders, ferns, dead trunks
- [nature-2](https://github.com/zuujis-cc0/polyhaven-models-nature-2): grass, flowers
- [nature-3](https://github.com/zuujis-cc0/polyhaven-models-nature-3): boulders, moss, roots
- [nature-5](https://github.com/zuujis-cc0/polyhaven-models-nature-5): mossy rocks, shrubs, tree stumps
- [architecture](https://github.com/zuujis-cc0/polyhaven-models-architecture): wooden pier, stone fire pit

Ground textures come from polyhaven.com directly.

**These are film-quality scans. Never drop one in as is.** Measured triangle counts:

| Model | Triangles | Verdict |
|---|---|---|
| fern_02 | 6,232 | Close. Simplify. |
| rock_07 | 14,844 | Simplify |
| grass_medium_01 | 24,730 | Simplify hard |
| tree_stump_01 | 41,046 | Simplify |
| boulder_01 | 66,122 | Simplify |
| shrub_01 | 156,012 | Simplify hard |
| coast_rocks_01 | 679,936 | Heavy work needed |
| fir_tree_01 | 6,982,937 | **Do not use** |
| pine_tree_01 | 17,182,252 | **Do not use** |

**Rule:** rocks, stumps, logs and ferns can come from here after simplifying. Living trees cannot. Make those with threejs-worldgen or ez-tree.

## Speed tools

| Part | Repo | License | Use it for |
|---|---|---|---|
| Model shrinker | [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | MIT | Every outside model goes through this: simplify, shrink textures, compress |
| Faster aiming and picking | [gkjohnson/three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | MIT | Only if measurements show a need. The game already uses Rapier for this. |
| Huge forest reference | [VictorZakharov/threejs-nanites](https://github.com/VictorZakharov/threejs-nanites) | MIT | Impressive million-tree demo. Needs WebGPU, so study it and do not build on it. |

**Do not use** `agargaro/instanced-mesh`. It is popular and gets suggested often, but it is written for the older renderer.

## Inventory and crafting

| Part | Repo | License | Use it for |
|---|---|---|---|
| Inventory slots and stations | [toastedlmk/voxelcraft](https://github.com/toastedlmk/voxelcraft), file `src/inventory.ts` | MIT | **Best find for this.** Real slots, stacking, splitting, swapping, tool wear, and recipes tagged by hand, workbench or furnace. Crafting checks everything fits before using up ingredients. One small file with tests. Take the rules, not the blocky look. |
| Tool tiers and gathering | [CptNope/survival-game](https://github.com/CptNope/survival-game), file `js/resources.js` | MIT | Swings per tool tier, ore only for good tools, plants that grow back |
| Hand crafting | Already in our game: `src/ui/backpack.ts` | MIT | Keep and improve |
| Icons | [game-icons/icons](https://github.com/game-icons/icons) | CC BY 3.0, some CC0 | Clean SVG icons for menus. **Credit required.** |

**Gap:** no licensed bench code does fuel and timers the way we want. The slot and station rules come from voxelcraft. We write the working-over-time part ourselves.

## Survival systems

| Part | Repo | License | Use it for |
|---|---|---|---|
| Seasons, farming, cooking, fishing, dog companion | [CptNope/survival-game](https://github.com/CptNope/survival-game) | MIT | A deep survival game to borrow rules from. It uses Babylon.js, so take logic and numbers, not visuals. |
| Animals finding their way | [isaac-mason/navcat](https://github.com/isaac-mason/navcat) | MIT | Pathfinding, for when animals and enemies need to go around bases |
| Rain, snow, wind | threejs-weathering, inside threejs-worldgen | Apache 2.0 | Weather |

## Sound

The game makes placeholder sounds in code and swaps in a real file when one is added with the right name (see `SOUNDS.md`). So this is easy to upgrade.

- [100 metal and wood sounds](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), listed as CC0
- [CC0 footsteps collection](https://opengameart.org/content/railgun-cc0-sfx-movement): wood, stone, leaves, gravel, mud, listed as CC0

Check the license on each download page before adding a file.

## Look, but do not copy

These have no license that allows reuse. Play them and learn from them. Do not paste code or art.

| Repo | Worth studying for |
|---|---|
| [itsMattShull/crafting-game](https://github.com/itsMattShull/crafting-game) (Regrowth) | **The best one to study.** Same stack as ours, with machines, inventory, base building, graphics settings and a speed test. [Playable here.](https://itsmattshull.github.io/crafting-game/) |
| [sthotakura/minecraft-in-browser](https://github.com/sthotakura/minecraft-in-browser) | Furnaces that keep working while closed |
| [J6x3000/Island-boy](https://github.com/J6x3000/Island-boy) | Island survival with ore, furnace, anvil and metal tools |
| [LaMelo16flow/zombie-survival](https://github.com/LaMelo16flow/zombie-survival) (Dead Ground) | Story, factions, camps. For the later phases. |

If Chris loves Regrowth, he can ask its author to add a license. That is one short message, and only Chris should send it.

## Saved for later (Phase 6 and up)

| Part | Repo | License |
|---|---|---|
| Shooter enemy AI | [Mugen87/dive](https://github.com/Mugen87/dive), [Mugen87/yuka](https://github.com/Mugen87/yuka) | MIT |
| Story and dialogue | [y-lohse/inkjs](https://github.com/y-lohse/inkjs) | MIT |
| Towns, ragdolls | `threejs-city`, `threejs-ragdoll` in threejs-worldgen | Apache 2.0 |

## Chris's own parts (from his other repos)

Added Dec 21. These are things Chris made. Take pieces only, never a whole game. Nothing comes in before its phase, and every piece goes through glTF-Transform and the speed check first.

| Source | What may come across | Phase |
|---|---|---|
| projectbaja | **Ideas and plain JS, not React.** Baja is React + react-three-fiber on Three.js 0.170, so `.jsx` files cannot drop in. Candidates to read first, in `viewer/bug_viewer/src`: `worlds/ChunkedInstances.jsx`, `worlds/drawDistance.js`, `worlds/FarStandIn.jsx` (cheap plants, Phase 1 step 2); `worlds/skyLook.js` and `DayNightSky.jsx` (sky, Phase 1); `worlds/dirtRoad.js`, `ruts.js`, `dust.js` (trails and dug-in dirt roads); `worlds/groundBlocks.js`, `groundCover.js`, `groundDetail.js` (ground blending); `worlds/birds.js`, `weather.js`. Desert look does not carry over. Later: truck and vehicle parts. | 1, 1B, 8 |
| zombiesiege | Small props, plants and city pieces if they fit. Not the game, enemies or weapons. | 1, 1B |
| salvageroad | Vehicle and container models | 8 |
| probablyfinestudios | Small props | 1 |

Inventory of what exists is in the Dec 21 asset scan. Files are not copied yet.

## Staged copies

A parked copy of the best candidates is in `assets-library/` (about 195 MB, 317 files, not loaded by the game). See its README for license warnings.
