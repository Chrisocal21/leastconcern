# Least Concern: Free Parts List (outdoors edition)

**For:** Chris, Claude Code, Codex, and anyone helping later
**Date:** Dec 25, 2026
**Why it exists:** the game is now centered on hunting, fishing, hiking and scuba diving. This list is the free stuff we can pull in for that. The older `ISLAND_PARTS_BIN.md` still covers ground, trees, rocks, crafting and speed tools, so those are not repeated here.

**Being on this list is not permission to install.** Check the license on the real page first, then add the part to `CREDITS.md` if it needs credit.

## How to read the license tags

| Tag | What it means for us |
|---|---|
| CC0 | Free forever. No credit needed. Best kind. |
| MIT / Apache / BSD | Free code. Keep their license note in `CREDITS.md`. |
| CC BY | Free, but we must credit the maker in `CREDITS.md`. |
| CC BY-NC | Only while the game stays free and makes no money. Avoid if we might ever sell anything. |
| Check | I could not confirm the license. Open the page and look before using. |
| Look only | No license. Learn from it, never copy. |

**Renderer warning:** the game runs on the new WebGPU renderer (Three.js r186). Old effect code written in GLSL (the older shader language) will not drop in. Ideas carry over; the code usually needs rewriting.

---

## 1. Fishing

| Part | Where | License | Use it for |
|---|---|---|---|
| Animated low-poly fish | [Quaternius fish pack](https://quaternius.itch.io/lowpoly-animated-fish) | Check (Quaternius is usually CC0) | Swimming fish with tail animation. Best placeholder upgrade before Meshy. |
| Quaternius fish on Pixabay | [Pixabay fish models](https://pixabay.com/3d-models/search/fish/) | CC0 (listed as Quaternius_CC0) | Goldfish, red snapper, blue fish and more |
| Basic low-poly fish | [OpenGameArt: Basic fish](https://opengameart.org/node/12681) | CC0 | Simple extra species |
| Real scanned fish | [Smithsonian 3D Open Access](https://3d.si.edu) | CC0 on many items | Real fish and shells. Too detailed as is: shrink with glTF-Transform first. |
| Fishing line physics | Rapier (already in the game) | Apache 2.0 | Rope joints can make a line that sags and pulls. No new install. |
| Fishing rules to borrow | [CptNope/survival-game](https://github.com/CptNope/survival-game) | MIT | Already in the parts bin. Has fishing logic and numbers. |

## 2. Scuba diving and underwater

| Part | Where | License | Use it for |
|---|---|---|---|
| Fish schools (flocking) | [Mugen87/yuka](https://github.com/Mugen87/yuka) | MIT | Steering and flocking. One library covers fish schools AND animal movement. Top pick. |
| Fish schooling demo | [tunneln/foids](https://github.com/tunneln/foids) | Check | Three.js fish schooling to learn from |
| Flocking package | [str4y-cat/three-boids](https://github.com/str4y-cat/three-boids) | Check | Small ready-made flocking |
| Light ripples on the sea floor (caustics) | [martinRenou/threejs-caustics](https://github.com/martinRenou/threejs-caustics) | Check | Study the idea. GLSL, so it needs rewriting. |
| Caustics helper | [pmndrs/drei-vanilla](https://github.com/pmndrs/drei-vanilla) | MIT | Has a Caustics helper. Older renderer, so study only. |
| Coral, shells, sea life scans | [Smithsonian 3D Open Access](https://3d.si.edu) | CC0 on many items | Reef dressing after shrinking |
| Kelp, seaweed, rocks | [Quaternius](https://quaternius.com) nature packs | CC0 | Simple underwater plants |
| Boats and buoys | [Kenney Watercraft Kit](https://kenney.nl/assets/watercraft-kit) | CC0 | Dive boat, buoys, dock pieces |

Underwater fog, blue tint, bubbles and a breath meter we build ourselves. They are small and fit our renderer best that way.

## 3. Hunting

| Part | Where | License | Use it for |
|---|---|---|---|
| Animated animals (deer, stag, fox, wolf, dogs) | [Quaternius Ultimate Animated Animals](https://quaternius.com) | CC0 | Walk, run, idle and death built in. Also has dog breeds: a ready placeholder for the dog companion. |
| Farm animals (pig, cow, sheep, horse) | [Quaternius on OpenGameArt](https://opengameart.org/content/5-low-poly-animals) | CC0 | Wild boar stand-in, resort livestock |
| Low-poly deer, rigged | [OpenGameArt: deer](https://opengameart.org/content/deer-low-poly-rigged) | CC0 | Second deer option |
| Rabbit | [OpenGameArt: rabbit](https://opengameart.org/content/rabbit-0) | CC0 | Small game. FBX file, so it needs converting to GLB. |
| Animal pathfinding | [isaac-mason/navcat](https://github.com/isaac-mason/navcat) | MIT | Already in the parts bin. Animals walk around rocks and bases. |
| Animal brains (flee, wander, herd) | [Mugen87/yuka](https://github.com/Mugen87/yuka) | MIT | Same library as the fish schools |
| Bird calls and animal sounds | [xeno-canto](https://xeno-canto.org) | Mostly CC BY-NC | Real recordings. Only while the game is free; credit each one. |

## 4. Hiking

| Part | Where | License | Use it for |
|---|---|---|---|
| Real mountain shapes | [USGS elevation data](https://www.usgs.gov/3d-elevation-program) | Public domain | Real height maps to shape hills and trails |
| Camping and trail props | [Kenney Survival Kit](https://kenney.nl/assets/survival-kit) | CC0 | Tents, signs, packs, lanterns |
| Nature props | [Kenney Nature Kit](https://kenney.nl/assets/nature-kit) | CC0 | Logs, stumps, paths, bridges |
| Stylized props and camp gear | [KayKit by Kay Lousberg](https://kaylousberg.com) | CC0 | Extra props in one matching style |
| Piers, fences, bridges on slopes | [KonstruktJS](https://github.com/maxliebscher/KonstruktJS) | MIT | Already in the parts bin. Trail bridges and lookouts. |

## 5. Models, textures and skies (all activities)

| Part | Where | License | Use it for |
|---|---|---|---|
| Free model search | [Poly Pizza](https://poly.pizza) | Mixed: CC0 and CC BY | Fast search of thousands of low-poly models. Check each one. |
| Scanned models, textures, skies | [Poly Haven](https://polyhaven.com) | CC0 | Already in the parts bin. Shrink before use. |
| Ground and material textures | [ambientCG](https://ambientcg.com) | CC0 | Sand, mud, wet rock, wood, cloth |
| Kenney everything | [kenney.nl](https://kenney.nl) | CC0 | Thousands of models, icons, sounds and UI pieces |
| Icons | [game-icons.net](https://game-icons.net) | CC BY 3.0 | Fish, hook, deer, tent and compass icons. Credit needed. |

## 6. Sound and music

| Part | Where | License | Use it for |
|---|---|---|---|
| Sound library | [Freesound](https://freesound.org) | Mixed: filter to CC0 | Reel clicks, splashes, bubbles, footsteps in snow and mud |
| Game sound packs | [Kenney audio](https://kenney.nl/assets/category:Audio) | CC0 | UI clicks, impacts |
| Free pro sound bundles | [Sonniss GDC bundles](https://sonniss.com/gameaudiogdc) | Royalty free, check terms | Big pro libraries: nature, water, animals. Use in the game, never share the raw files. |
| Open game sounds | [OpenGameArt](https://opengameart.org) | Mixed | Already in the parts bin for metal and wood |
| Music | [Incompetech, Kevin MacLeod](https://incompetech.com) | CC BY | Calm background music. Credit needed. |

Avoid the BBC Sound Effects library. Its license is personal and education only.

## 7. Helpful code for later

| Part | Where | License | Use it for |
|---|---|---|---|
| Story and dialogue | [inkjs](https://github.com/y-lohse/inkjs) | MIT | Already in the parts bin. Dad scenes, talking to people. |
| Debug sliders | [Tweakpane](https://github.com/cocopon/tweakpane) | MIT | Tune fish speed, rain, bite timers live while testing |
| Model shrinker | [glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | MIT | Already used. Every outside model goes through it. |

---

## Top 5 picks for the new direction

1. **Yuka** (MIT): fish schools and animal brains in one library.
2. **Quaternius animals and fish** (CC0): placeholders good enough to ship, including dogs.
3. **Kenney Survival and Watercraft kits** (CC0): camp gear, boats, docks.
4. **Freesound, filtered to CC0**: water, reel and nature sounds.
5. **Smithsonian 3D** (CC0 items): real fish and coral once shrunk.

## Not checked yet

Nothing on this list has been run inside the game. Licenses marked Check were not confirmed. Before anything goes in: open the page, read the license, shrink the model, run the speed test, and add a line to `CREDITS.md`.
