# Least Concern: Project Log

## Session 1: Dec 21, 2026

**Status:** Planning. No code yet.

### What we decided

- Started as an open world shooter in Unity. Became a browser survival game.
- Built on Island Survival, an MIT-licensed game. Chris played it and it runs solid on his gaming PC and his laptop.
- Survival first. Guns, truck and camps come later.
- Two crafting styles, one job each: small things by hand, big things at a bench
- The name is Least Concern
- One island with an old resort as home. No escape. Raiders come from outside.
- The look is semi-realistic, with one island in three moods
- Finished art gets made while working in VS Code, not before

### What we learned

- Trees and rocks never grow back in the base game. Heavier harvesting needs regrowth.
- Every plant on the island is drawn every frame. That has to be fixed before better trees go in.
- One free realistic pine tree measured 17 million triangles. Free scanned trees are out.
- The newest Three.js locks out some of our parts, so the version is pinned
- Two promising games had no license, so they are for study only

### What changed

- Raiders with boats clashed with "nobody can leave." The Forge proposed a wildlife reserve with AI-run boats. Chris rejected it.
- The AI is now a goldfish: no memory, means no harm, does not know what it did
- New story and world file from Chris and ChatGPT. It settles the title, the raiders, the first news from outside, and leaving (expansions only). The player never sees a raider boat.
- Less than a year is too short for the worn resort and changed animals. Fixes are proposed in the story file.
- The new file adds co-op, helper characters, skills and AI modules. The Forge parked them until the survival game is fun.
- The resort became its own phase, so later phases moved down by one
- Walkers are now raider scouts on foot, because the human enemies are raiders

### Not checked yet

The Forge has not run the game or any of the parts.

### Next

1. Chris decides solo first or co-op from the start
2. Open VS Code and do Phase 0

## Session 2: Dec 21, 2026

**Status:** Phase 0 started. Not finished: no speed test or baseline yet.

### What changed

- Layout: `game/` is the Island Survival code (commit 70ea884, git history removed). `site/` is the landing page. Docs, `CLAUDE.md` and `CREDITS.md` are at the root.
- Game: LICENSE kept, `wrangler.jsonc` and the deploy script removed, title changed to Least Concern, runs on port 3000. Original `CLAUDE.md`, `PLAN.md` and `LORE.md` moved to `docs/original`.
- Landing page: made generic with no art. The first AI hero image was too clean and did not look like the game, so it is parked in `docs/art-reference`. Real screenshots from the game will replace it.
- Landing runs on port 3001 so it does not clash with the game.

### Not done

- The game is not yet checked in a browser. Saves still use the `island-survival:` storage keys.
- `Dockerfile` and `.dockerignore` from the original are still there. Remove if unused.
- Speed test and `docs/PERFORMANCE.md`.

### Next

1. Chris plays the game on port 3000
2. Speed test, then baseline on both machines

### Added later in session 2

- Chris does not want whole repos pulled in. Zombie Siege, Salvage Road and the others are parts sources only.
- New work added to the plan: Phase 1B (make the island ours) and Phase 1C (HUD and menus). Order is an open question. Later phase numbers did not change.

### Phase 0 closed, Dec 22, 2026

- Speed test built (F9, `game/src/dev/benchmark.ts`). Baseline saved in `PERFORMANCE.md` for both machines. Both pass.
- Finding: the whole island (about 355k triangles) is drawn every frame in every spot. Plant culling is the first Phase 1 task.
- Finding: 1% lows dip to 40 to 60 fps on both machines. Cause not found yet. Laptop Night run (100%) to be repeated.
- `assets-library/` staged (parked, not loaded). Keep the GitHub repo private until its licenses are settled.
- Next: Phase 1, step 1 (upgrade Three.js to 0.186.x alone), then plant culling.

## Dec 22, 2026, Session 2 (later): look, fixes, Phase 1 step 1

- **Title screen and HUD restyled** to the cold dusk look (Chris picked option C). New intro, subtitle ("Nobody is coming.") and death text, from approved story only.
- **Bug fixed: New game reloaded the old save.** The exit-save wrote the old game back as the active save. Added a skip flag in main.ts.
- **Safety net:** a player found under the terrain is put back on the surface (controller.ts).
- **Harvest sounds** replaced with a soft click placeholder. Swing whoosh is off.
- **Faster E:** 0.1 s wait for harvest and pickup, with a 0.35 s press buffer. Combat unchanged.
- **Bottom-left HUD** tidied so it no longer overlaps the hotbar.
- **Phase 1 step 1 done:** Three.js 0.186.1 pinned. No speed change (see PERFORMANCE.md).
- **Wishes recorded in open questions:** bed spawn point, Sons of the Forest style building.
- **Next:** plant culling (only draw plants near the player).

## Dec 22, 2026, Session 2 (later): first real tool model

- **Stone axe swapped** for Kenney's Survival Kit axe (CC0, free). Files in `game/public/assets/models/kenney-survival/`. Credited in `CREDITS.md` and `game/public/assets/CREDITS.md`.
- **How it works:** `preloadItemModels()` loads it once at startup (itemMeshes.ts). If loading fails, the old box axe comes back. The held axe has its own pose in viewmodel.ts. The backpack lays it flat.
- **Checked:** held axe in real Chrome, 142 fps, no errors. Not checked by eye: the axe on the backpack cloth (needs mouse lock).
- **Not swapped:** club, bow, knife, torch. The Kenney pack has none of these.
- **Next:** Chris checks the axe in his browser. Then pick a source for the other four tools.

## Dec 22, 2026, Session 2 (later still): the other tools

- **Knife, torch and bow swapped** for Quaternius models (CC0, free, from poly.pizza). Files in `game/public/assets/models/quaternius/`. Credited in both credits files.
- **Club:** no free plain wooden club exists, so it is a better code-made club (tapered log, knots, fiber wraps). Before this the club was invisible in the hand.
- **How it works:** each model has a spec in itemMeshes.ts (length, grip point, recolor to our palette, flame for the torch). Each item has its own hand pose in viewmodel.ts.
- **Fixed:** model colors failed to apply in the dev server because of the "multiple Three.js" warning. Now uses `isMesh` checks instead of `instanceof`.
- **Fixed:** the torch's own light turned the held torch white. The held torch now uses unlit colors.
- **Checked:** all five items in the hand in real Chrome, 116 to 136 fps, no errors. All five on the backpack cloth in a test page.
- **Not swapped:** arrow, shield. Still code-made.
- **Next:** Chris checks the tools in his browser. Then back to plant culling.

## Dec 22, 2026, Session 2 (later): plant culling and ground (waiting on laptop F9)

- **Plant culling (Phase 1 step 2):** trees, rocks and bushes split into 80 m tiles in `vegetation.ts`. Tiles outside the view are skipped by Three.js, and tiles past 430 m (solid fog) are hidden. In the test browser: 356k to 261k triangles in one view, 213 to 365 draw calls. **Not yet measured on the laptop.**
- **Ground textures (step 3, first pass):** sand, grass, forest dirt and rock from Poly Haven (CC0), blended per vertex by height and slope with a node material in `terrain.ts`. Files in `game/public/assets/textures/ground/`. Credited in `CREDITS.md`. **Not yet measured on the laptop.**
- **Fix:** added `game/vite.config.ts` so only one copy of Three.js loads in dev. It was causing "builder.addContext is not a function" with node materials.
- Baja ground textures were not used: desert look, and Unity license would force the repo private.
- **Tick plant culling and Ground in the tracker once F9 numbers are fine.**

## Dec 22, 2026, Session 3: world look, mod menu, HUD v2

- **World (Phase 1 steps 3 to 8):** patchy ground (sand, dirt, grass), rebuilt rocks and bushes, real Quaternius trees for the nearest 10 per kind within 28 m (simple trees beyond), gradient sky dome, sun and moon glow, drifting clouds, more stars, sea floor under the island, foam and wet sand at the shore, and a waist-deep wading limit so players cannot walk out to sea.
- **Speed:** laptop F9 after real trees: all five spots above 60 fps. The sky, clouds, sea floor and HUD changes are **not yet measured on the laptop**.
- **Mod menu (backtick key):** god mode, fly, run 3x, set time, freeze clock, teleport, give items and kits, low-stats test. Dev only. Never saved. Code in `game/src/dev/`.
- **HUD v2 (Phase 1C):** vitals panel (Food and Water labels, ghost damage segment, warning chips above the bars), icon hotbar with 23 hand-drawn line icons, one compact top bar with day and time plus a 90 degree compass cone, `[E]` key-chip prompts, bottom-right equipment panel, grouped pickups on the right, HUD size, opacity and reduced-motion settings, F4 speed readout. Small sprint FOV kick.
- **Fixed:** stale death string in `en.json`, duplicate "Holding" toast.
- **Docs added:** `docs/SOUNDTRACK_BRIEF.md` for ChatGPT.
- **Not pushed.** The repo is public and `assets-library/` holds Unity-derived textures. Make it private first.
- **Next:** Chris runs F9, then the crafting menu and recipe book (Phase 1C and 2), then building pieces.

## Dec 22, 2026, Session 4: knowledge system, recipe book, tarp, wood

- **Design:** `docs/KNOWLEDGE_SYSTEM.md`. One list of recipes, structures and (later) skills. Decided by Chris: nobody starts knowing recipes, the tarp is a silent combo game, advanced items need repaired resort workspaces, found books are carried to a resort library and shelved by hand.
- **Built:** knowledge list and save field, "Learned: X" on first successful craft, recipe book on K with a clickable tab (crafting and building sections), tarp hints switched off, notebook and help no longer list recipes, woven canvas tarp, styled tooltip, plank-grain wood on building pieces.
- **Not built (needs approval):** found manuals, NPC teaching, the library room, workspaces.
- **Open:** which workspaces exist, which NPC roles teach what, can every skill be learned by anyone.
- **Not pushed.** Repo still public. Make it private first.
- **Next:** Chris runs F9. Then pause-screen Knowledge tab, more crafting recipes (pickaxe and others), Phase 1B.

## Dec 22, 2026: Quaternius item models shipped

- Pushed the knife, torch, bow, license and game asset credits to main (`9ff1953`). Verified all three in hand and on the tarp, including torch flame and bow arrow count. TypeScript passed; headless F9 averaged 110.2 fps with placeholders and 109.8 fps with the new models. Both runs completed with the same WebGPU `depthTexture` shadow error. No pose changes needed.

## Dec 22, 2026, Session 4 (later): clouds, pickaxe, spear

- Clouds redrawn: lumpy tops, flat shaded bases, three shapes (big, small, thin streak). Same 14 sprites, no extra cost.
- New tarp recipes: stone pickaxe (2 sticks, 2 stones, 1 rope) and wooden spear (2 sticks, 1 stone, 2 fiber). Both are learned by crafting and held like other weapons.
- Pickaxe: held, it breaks rocks in half the hits and gives double stone. Damage 16. Spear: damage 24.
- Found: cooking, boiling water, and the water container already existed, so no water bottle was added.
- Next: play a full night and see what is missing (wolves, Hollow Ones, fire, sleep all exist).

## Dec 22, 2026, Session 4 (later still): recipes Stage 1, Vercel fix

- Vercel was failing because it built from the repo root. Added a root vercel.json that builds from the game folder with pinned pnpm 11.10.0. Latest deployment is Ready. Vercel Authentication is still on (Chris can turn it off for testers).
- Waterskin now made from hide and fiber, not log and rope.
- Items and recipes list written (docs/ITEMS_AND_RECIPES.md). Rule: loot first, craft when it runs out.
- Stage 1 built: clay, resin, bone, clay pot (fired in campfire), boiling in a pot, stew, resin bandage, fish hook, bone needle.
- Next: playtest a night; resort loot comes with Phase 6.

- Tool realism pass: new sharp stone item; knife, axe, pickaxe, spear, club and shield recipes changed (see ITEMS_AND_RECIPES section 11). Story: resort has guns, ammo grows after each attack (approved, not built).

## Dec 24, 2026: HUD mockups, golden-hour lighting

- HUD mockups saved in docs/art-reference/hud/. Chris picked the round stat rings plus thin compass plus 8-slot hotbar layout. The first three tropical mockups were off-vision and moved to off-vision-tropical/. Note: the mockup's thermometer ring has no matching stat in the game (the real fourth stat is Energy).
- Sky and lighting (Phase 1, "Sky and time of day", first pass): added a golden hour from about 15:00 to sunset and after sunrise. Warm sun color, warm horizon haze, a warm glow in the sky on the sun's side, warmer sky and ground fill light, honey-tinted clouds. Noon and night unchanged. Code: game/src/core/daynight.ts. Mod menu Time now has a Golden button (16:33).
- Before and after shots: docs/art-reference/golden-hour/.
- Speed: only a few color blends per frame and one extra dot product in the sky shader. Not yet measured on the laptop.
- Next: Chris checks it in game, runs F9. Then water and beach, then bushes, ferns and dry grass.

## Dec 24, 2026 (later): HUD v3 built in the game

- Chris compared the game to the AI mockup and said it looked far different. Explained that the mockup is concept art; the HUD part can be matched, the painted world cannot (yet). Chris chose to build the HUD.
- HUD v3 (look only, no new systems): four ring meters top left (health, food, water, energy) with stat-colored rings, white icons, the number as a small badge only when low or critical. Condition chips sit to the right of the rings. Day, time and level on one line under them. The intention line moved under that, as small capitals with an amber diamond. The compass is now a thin line of ticks with no box. Hotbar has thinner frames and clearer slot numbers. The dev fps line moved to bottom left.
- This also fixes the old overlap between the vitals panel and the hotbar on narrow windows (vitals are no longer at the bottom).
- Code: game/src/ui/hud.ts (template, ring update), "HUD v3" block at the end of game/src/ui/styles.css. Preview: docs/art-reference/hud/ingame-v3-preview.png.
- Left out: the thermometer ring (no temperature stat) and the bottom-left diamonds (no matching screens). See open questions.
- Speed: rings only change when a number changes. Not yet measured on the laptop.
- Next: Chris plays with it, then title, pause and settings menus.
- Chris asked that all rings start full. New game now starts food and water at 100 (were 90 and 85, from the original). Respawn after death still uses 60/55/55/70. Game/src/core/GameState.ts.

## Dec 24, 2026 (evening): ground colour pass

- Chris asked for slight changes to the land so it looks more like the mockup. Shape left as is, so the jetty, resort and story spots still sit right. Reshaping stays in Phase 1B.
- Ground in game/src/world/terrain.ts: mostly golden dry grass, olive-green patches (and greener around the lake), grey stone on steep slopes, in scattered outcrops and on the high peak. Small light and dark variation so big fields are not flat.
- Found: the file named rock.jpg is really a green mossy grass. It is now used as the green layer. The grey stone is made from the sand texture in grey, so no new files.
- Golden grass mixes two textures at different sizes so the repeat is harder to see.
- Shots: docs/art-reference/land/.
- Speed: one extra texture read per ground pixel. Ground build cost at load is about the same. Not yet measured on the laptop.
- Next: Chris walks it and runs F9. Then water and beach, then bushes, ferns and dry grass.

## Dec 24, 2026 (evening, later): ground shape, step 1 of 3

- Chris asked for better ground shape, ground texture and plants, step by step. This is step 1: shape.
- heightAt() in game/src/world/terrain.ts now adds soft rolling hills and low rounded knolls, inland only. Beaches and low ground near the sea are left alone. Checked: 0 shoreline points moved, spawn point identical, biggest inland change about 4 m.
- The knolls sit where the grey stone outcrops are coloured (shared outcropAt rule), so stone patches now sit on small rises.
- Tried first: ridged noise and flat-topped knolls. They looked artificial (sharp creases, plateaus) and were dropped.
- Relief map, old shape next to new: docs/art-reference/land/shape-relief-before-after.png.
- Breaks: old saves store building heights, so a base built inland may float or sink a little. New games are fine.
- Speed: two extra noise calls per height lookup. Not yet measured on the laptop.
- Next: step 2, ground texture. Then step 3, plants.

## Dec 24, 2026 (night): island reshape, coves, lake, shore rocks

- Chris asked for a lifelike island that is not a circle, with coves, shore rocks, and room for the resort and a fishing village with docks.
- Coast in game/src/world/terrain.ts: the edge now wanders in and out instead of a round outline. Six coves cut in: a wide resort bay where the jetty and landing already are, a deep sheltered harbour on the far side (north-west) kept free for the approved cannery and fishing village, and four small coves.
- Only space is reserved. The resort and village buildings are Phase 6 and were not built.
- Lake: the old deep pit is gone. Now a wider shallow bowl (radius 26 to 32) with a gentle, uneven grassy bank and stone at the waterline. No sand ring.
- Rocky shore: some stretches of coast are now grey stone, with 340 boulders in small clusters at the waterline (game/src/world/vegetation.ts). Scenery only, not mineable. The resort bay is kept clear.
- Tried first: wedge-shaped coves. They looked cut with a knife and were replaced with rounded bays.
- Fixed along the way: the start point landed on the new lake bank, so spawn now skips spots near the lake.
- Images: docs/art-reference/land/island-reshape-relief-before-after.png, island-reshape-coves.png, island-reshape-shore-rocks.png.
- Breaks: old saves. Buildings, the player position and removed trees/rocks may not line up with the new ground. New games are fine.
- Speed: a height lookup costs about 2 microseconds on this PC. Not yet measured on the laptop.
- Next: step 2, ground texture. Then step 3, plants.

## Dec 24, 2026 (night, later): ground texture, step 2 of 3

- Chris asked for step 2: better ground texture. Changes in game/src/world/terrain.ts (ground material and colours).
- Less repeat: each ground texture is also drawn at a second size and angle, and the two swap in large patches.
- Natural edges: where grass, sand, stone and earth meet, the texture detail decides which shows (height blending), so edges are ragged instead of smeared.
- Bare earth: worn brown patches with ragged outlines in the dry grass, inland only. Made from the sand texture, no new files.
- Colour variety: greener and browner blotches every few metres in the grass, and stronger light and dark changes.
- Sharper ground far away (texture anisotropy 4 to 16).
- Fixed: the sea floor shares the ground material and needed the new data too (game/src/world/water.ts).
- Not done: dirt paths. The open questions say to ask before placing trails.
- Image: docs/art-reference/land/ground-texture-before-after.png (before left, after right).
- Speed: the ground now reads 7 textures per pixel instead of 4. Fine on this PC. Not yet measured on the laptop. If it is slow there, the second texture size is the first thing to cut.
- Next: step 3, plants.

## Dec 24, 2026 (night, last): plants, step 3 of 3

- Chris asked for step 3: plants. All made in code from pictures already in the project. No new downloads, so nothing new for CREDITS.md.
- Bushes (game/src/world/vegetation.ts): the chunky green lumps are now a small core wrapped in 30 leaf cards using the Quaternius leaf picture. Same spots, same ids, foraging unchanged.
- New file game/src/world/groundCover.ts, scenery only (no colliders, nothing saved):
  - Grass tufts in clumps, coloured from the ground under them, so they are golden on dry grass and green on green grass.
  - Sparse pale dune grass on the upper beach.
  - Ferns near trees, using the Quaternius pine frond picture as the leaf.
  - Reeds in the shallows and wet bank of the lake.
  - Everything sways a little in the wind. Grass is drawn only within about 50 m and sinks into the ground at the edge, so it does not pop in.
- Fixed along the way: blades looked dark because the back of each blade was lit as if it faced the ground. Both sides now light the same.
- The terrain can now say what ground is at a spot (groundAt), used to colour and place plants.
- Plants are cleared around the landing like trees are. Player-built floors can still have grass poking through (see open questions).
- Dev only: window.__vegetation added for testing.
- Images: docs/art-reference/land/plants-before-after.png and plants-closeups.png.
- Speed: 12.8 ms to 14.1 ms per frame at the lake view on this PC. Not yet measured on the laptop. If it is slow, lower GRASS_CLUMP_TRIES or the grass fade distance in groundCover.ts first.
- Next: Chris to pick the next pass (stumps and logs, water and beach, or dirt paths).

## Dec 25, 2026: props matched to the ground

- Chris said trees, rocks and shrubs looked "super off" next to the realistic ground. Cause: far trees (beyond 28 m) were flat-shaded cones and blobs, rocks were faceted, and bush and fern greens were bright cartoon colours.
- Far trees (game/src/world/vegetation.ts): pines and olives are now a bark trunk plus leaf cards using the Quaternius bark and leaf pictures. Same spots, same chopping.
- Near trees: use the same bark and leaf pictures as the far ones, so the swap at 28 m is hard to see. Leaf lighting fixed so crowns are not black from below, and near trees no longer shade themselves.
- Pictures are toned down once when they load (less saturated, warmer) instead of in the shader. New helper gradedTexture in game/src/world/groundCover.ts.
- Rocks: smooth round shapes, warmer and darker stone, moss on the tops, dark earth at the foot.
- Bushes and ferns: greens toned down to olive to match the dry ground.
- Broke and fixed: the first try toned the pictures in the shader. Bark and leaves then had different shader setups on one tree mesh, and the WebGPU shadow pass rebuilt them twice every frame. That gave GPU errors and very slow frames. Rule now: every material on one mesh must be built the same way.
- No new downloads, so nothing new for CREDITS.md.
- Image: docs/art-reference/land/props-before-after.png (before left, after right).
- Speed: no GPU errors. Not measured on the laptop; this PC was too busy for a fair number.
- Next: Chris to pick the next pass (stumps and logs, water and beach, or dirt paths).

## Dec 25, 2026: rocks upgrade

- Chris said rocks needed an upgrade. Every rock was the same smooth dark potato shape sitting on top of the ground.
- Shapes (game/src/world/vegetation.ts): four boulder shapes, each a rounded lump cut by 10 to 13 flat slices so it looks broken, not melted. A third of each rock sits below the ground. Shore rocks use the same shapes.
- Shape is picked by place in the list, not by chance, so saves and rock IDs do not change.
- Texture: the old rock picture had almost no contrast, so it looked like plastic. Swapped for Poly Haven "Rock Boulder Dry" (CC0), added to CREDITS.md. Wrapped from three sides at two sizes, with a bump effect for cracks, moss on tops, dark earth at the foot.
- Speed: rocks now have about four times the triangles (about 1,280 each). No GPU errors on this PC. Laptop still to check.
- Image: docs/art-reference/land/rocks-before-after.png (Chris's screenshot left, new right).
- Next: tidy the top-right How-to box.

## Dec 25, 2026: How-to box, trees, trails, stumps and logs

- How-to box: cleaner card that fits the HUD style (committed earlier today).
- Trees (game/src/world/trees.ts): pines and olives are now built in code from photo bark and photo leaf cards (CC0, see CREDITS.md). Pines have 12 to 14 layers of drooping boughs and a small tuft at the top; olives have twisted trunks and leaf clusters.
- Broke and fixed: the game crashed at sunrise after a night. The sun's shadow was switched off at night, which threw away the shadow picture while far objects still used it. Fix in game/src/core/daynight.ts: the sun keeps its shadow on (it is dark anyway).
- Trails (new game/src/world/trails.ts): dirt footpaths found by a path-finder that avoids steep slopes, trees and rocks. Three trails: landing to the lake, lake to the summit, lake down to the harbour cove. Grass and bushes are cleared off them (they leave the map, so saves are not affected). Plain timber marker posts with a faded red band stand beside them; two bands at the ends and the lake junction.
- Stumps and logs (new game/src/world/deadwood.ts): 140 old stumps with roots and broken tops, 70 fallen logs (two shapes, one snapped) lying along the slope, near the trees and kept off the trails. They block movement. Scenery only for now.
- New behaviour: a chopped tree now leaves a fresh stump with a pale cut top. It goes away if the tree grows back.
- New picture: end_grain.jpg (the cut rings) drawn in code for this game. Added to CREDITS.md.
- Speed: trails and dead wood take about 0.2 s to build at load. About 56 fps in the test browser. Laptop still to check.
- Not built (not approved): anything at the trail ends. The harbour end is just shore for now; the fishing village and resort buildings wait for approval or Phase 6.
- Image: docs/art-reference/land/trails-and-deadwood.png.
- Next: Chris to look at the trails in game and pick the next pass (water and beach, or more trails once the trail ends are decided).

## Dec 25, 2026: Stone sickle and tool rebuild

- Stone sickle: the item itself (recipe 1 stick, 2 sharp stones, 2 fiber; more fiber, berries and herbs from bushes; damage 12) went in with commit 87959fc. This pass gives it a real model: one curved flint blade on a lashed wooden handle.
- Tools (new game/src/ui/toolKit.ts): all 17 tools and weapons are now built in code from one shared kit: knapped flint heads with flake scars, grey weathered wood grain, twisted cord lashing, resin, forged iron with rust, leather grips, bark and cut rings on the club. Same models in the hand and on the backpack cloth.
- Removed: the old Kenney axe and Quaternius knife, torch and bow models are no longer loaded (files kept, see CREDITS.md). Old cartoon tool shapes in game/src/ui/itemMeshes.ts removed.
- Fixed: several tools were held edge-on (thin); poses reset so the flat side faces you. The torch kept losing its wood texture at night; fixed in game/src/player/viewmodel.ts.
- Speed: tools are a few hundred triangles each, only one held at a time. No change seen in the test browser.
- Image: docs/art-reference/tools/ (sickle in hand, all tools on the cloth).
- Next: Chris to try the tools in game. Then water and beach.

## Dec 25, 2026: Cinematic title screen and story intro

- Title screen (game/src/ui/menus.ts, game/src/ui/styles.css): black letterbox bars, faint film grain, big serif "LEAST / CONCERN" on the left, "Nobody is coming." in amber under a thin line, and the island left clear on the right. Menu items slide in one by one; hover or arrow keys show an amber line and light the item. "Probably Fine Studios" in the bottom corner. The HUD is hidden behind it now (it used to show through).
- Story intro: one line at a time instead of all four at once. Each sentence fades in out of a blur. Click, Space or Enter shows the next line; a click while a line is still appearing finishes it. Four small marks show progress. Esc jumps to the last line. The last click starts play and the screen fades into the game.
- Text: the four approved intro lines are unchanged. New small labels: "skip to the end" and the studio name (game/src/i18n/en.json).
- Broke and fixed: the first fade-out into the game was instant because a CSS animation overrode it. Fixed. A second test then showed the game's first frames freeze for a moment while it starts up, which used up the whole fade before you could see it. Now the intro stays dark until the game has drawn a few frames, then fades over 1.5 s, and is only removed once the fade has finished (backup timer 3 s). Checked frame by frame in the test browser: it holds dark, then fades smoothly from full to clear.
- Not changed: pause and settings menus, the death screen.
- Speed: menus only, nothing added to the game world.
- Image: docs/art-reference/menus/.
- Next: Chris to look at it. Then the pause and settings menus in the same style.

## Dec 25, 2026: Intro story and the player's father

- Chris chose the player's father as the family member who came on vacation and died during the island's isolation. The cause of his death remains undecided.
- Expanded the four intro slides to explain the vacation, lost contact, sickness on the island, personal loss and the need to make a home. The wider catastrophe and its cause remain unknown to the player. The existing click-through and skip controls are unchanged.
- Replaced the old shipwreck intro in Greek with a translation of the new story; a Greek speaker should review it.
- No gameplay or world changes; this is text only. No new performance cost expected. The game build and translation check passed; all four English and Greek slides were checked in a browser, including clicking through into play. The existing translation report still lists missing Greek keys elsewhere.
- Open: the intro says boats stopped during isolation, while Chapter One has the player wait for a supply boat on day 3. Decide how the timing fits. Next: Chris can review the wording in game.

## Dec 25, 2026: Crafting tarp, cogwheel and item models

- Backpack cloth (game/src/ui/backpack.ts, new game/src/ui/propModels.ts): the flat cloth is now Chris's Meshy tarp, with folds, stitched edges and grommets. Items rest on its real surface. The crafting circle is a flat ring on top of the tarp.
- Cogwheel: the iron cog from Meshy replaces the old gear. It lies flat and spins in place while a recipe matches. Clicking it still crafts.
- Item piles: logs, sticks, bones, cloth, leather, fiber, rope and sharp stone use the new models. One model stands for a few items, so six logs show as two crossed bundles like a woodpile.
- Crafting circle: items in the centre are spaced so they never touch, and the cog moves forward when the circle is crowded.
- Fixed: a quick double move could leave an item in the wrong spot (game/src/ui/backpack.ts). Shared models are no longer thrown away when the cloth closes (game/src/core/three-utils.ts).
- Files: the "2" Meshy files are the same models at real size, so those were used. Textures were shrunk to 512-1024 px (tarp 2048); 33 MB of originals became 1.6 MB.
- Not done: no berry pile model exists yet, so berries keep the old shapes. Tinder has a model but no item. Hide still has no shape on the cloth (it was missing before this change too). The game has no dropped items or world pickups to use the models on yet.
- Spec conflict: the spec asked for a 1.4 m tarp; it is stretched to the existing 2.6 x 1.9 m cloth so the layout still fits.
- Speed: the open cloth is about 39-43k triangles. Crafting, spinning, close and reopen all checked in the test browser; no new errors. Laptop FPS not measured yet.
- Next: Chris to try it with Tab in game. Bow, crafted bow and sport arrow files are in the library but not added yet.

## Dec 25, 2026: Loading screen after the story

- Problem: after the last story line the screen froze. Measured on a desktop graphics card: about 8 s with no new frames. The first view from the player's eyes had to build GPU programs for hundreds of pieces (ground, plants, rocks, props) that the title camera never sees up close.
- Warm-up (game/src/main.ts): one second after the title appears, the game quietly builds those programs in the background, looking all four ways from where the player stands. It takes about 35 s and barely touches the title (3 small hitches in 45 s).
- Loading screen (game/src/ui/menus.ts, game/src/ui/styles.css): after the last click, the last line stays, dimmed, and a slim amber bar with "Building the island..." takes the place of "click to continue". The bar appears first, then the camera drops to the player, so it covers any freeze. The game fades in only once five smooth frames come in a row, never longer than 12 s.
- Result: fade-in after the last click went from 8.6 s to 2.9 s when the story was read normally, and 4.2 s when skipped fast.
- Not changed: Continue from the title still goes straight to play with no loading screen (it benefits from the warm-up if you wait on the title a while).
- Next: Chris to try it on the laptop.

## Dec 25, 2026: New Meshy models, set 1 of 3 (backpack items and boar)

- Chris added about 41 new Meshy models (two files each; the "2" file is the real-size one). They go in three sets: backpack items and the boar, then buildings, then tools in the hand.
- Backpack cloth (game/src/ui/propModels.ts): raw meat, cooked meat, jerky, cloth bandage, medical kit, batteries, the waterskin (a gourd flask, used for empty, water and boiled) and stew (the stew model sat inside the coconut bowl) now use the new models. Bulky items sit side by side instead of in a heap.
- Wild boar (game/src/enemies/animalModels.ts): the animated Meshy boar replaces the built boar. Same skeleton as the wolf. Checked in game: it grazes, walks and faces the way it moves.
- Dev only: window.__animals hook added in game/src/main.ts for testing.
- Speed: each item is 400-1,600 triangles at 512 px; the boar is 8,500 triangles (like the other animals). Open cloth with these items: about 28k triangles.
- Not used yet (no matching thing in the game): tent, supply drop, flashlight, carrot, potato and both growing plants, cast iron pan, BBQ grill, hook and pot, white bowl, metal bottle, medical bandage pack, recurve bow, trident spear, modern fishing rod, second arrow type.
- Next: set 2, buildings (workbench, electronics bench, drying rack, garden plot, chest, bed, campfire, radio).

## Dec 25, 2026: New Meshy models, set 2 of 3 (buildings)

- New loader for placed pieces (game/src/building/pieceModels.ts). Workbench, electronics bench, drying rack, garden plot, chest, bed (now a bedroll on the ground) and campfire use the new models. The flames and fire light stay as they were.
- The radio model is a hand-held set, so it stands at real size on the old radio table next to the antenna mast.
- A save builds its pieces before the model files arrive, so standing pieces swap to the model when it loads. The placing preview does the same. Tested by holding the files back: all eight swapped, no errors.
- Colliders resized to the new models (game/src/building/pieces.ts). The chest is 15% bigger than the file, the drying rack 15% smaller (it is 2.15 m wide at real size), the campfire 25% bigger.
- Garden plot crops now stand on the plot's soil (0.3 m) instead of inside it.
- Kits on the backpack cloth show the new models too.
- Speed: each model is 1,200-2,200 triangles with one 1024 px texture (about 200 KB a file, down from about 5 MB).
- Still built from boxes (no model yet): forge, fish trap, barricade, and the walls, floors and roofs.
- Next: set 3, tools in the hand (torch, bow, arrows, wooden spear, fishing rod).

## Dec 25, 2026: New Meshy models, set 3 of 3 (tools in the hand)

- Chris's rule: things you craft look hand-made, things you find look factory-made.
- Nothing in the game can be found yet (every bow, arrow, spear, rod and torch is crafted), so all four use the hand-made models: torch, crafted bow, wooden spear, crafted fishing rod (game/src/ui/toolKit.ts). They show in the hand and on the backpack cloth.
- The models were stood upright and scaled to match the old hand tools (the real-size files are 2-3 times bigger than the hand tools are drawn). The torch keeps its flame and light.
- Arrows stay as they are: both arrow models are factory-made, and there is no hand-made arrow model yet.
- Tested in the browser: all four load, the bow still shoots (10 arrows to 9), no new errors.
- Speed: 900-2,000 triangles each, 90-200 KB a file (down from 0.8-5.6 MB).
- Waiting for something to find (loot crates or raider drops): recurve bow, sport and turkey-killer arrows, trident spear, modern fishing rod, flashlight.
- Known, not new: the torch sits half off the backpack cloth's top-left edge (it did before too). The hand-held fishing rod no longer shows a short dangling line.

## Dec 25, 2026: Hollow Ones off, night guard added

- All remaining Meshy originals committed to assets-library (not used by the game yet).
- Hollow Ones switched off (game/src/enemies/hollows.ts, HOLLOWS_ENABLED). The story file lists them under "Do not use". The code stays, because its stalking may become the Stillback later. Their quest ("Bring down a Hollow One") no longer counts.
- New: the night guard (game/src/npc/nightGuard.ts), approved by Chris today. On ordinary nights he walks the three guest trails with a flashlight, looks around at trail ends, and takes a new trail at the lake junction. Within 16 m he stops, shines his light at the player for 3 seconds, then walks on, away from the player. He stays home on raid nights and leaves by day once the player is 45 m away.
- He borrows the raider's body (tinted cooler) until he has his own model. He has no collider, so the player can walk through him, and he cannot be hit.
- The flashlight is a real spotlight plus a faint visible cone and a lens glow. The light is in the scene from the start at zero brightness, so the light count never changes (no shader rebuilds).
- Tested in the browser: he spawns at night, notices and walks away, and is gone by day. Frame rate in the test browser was about the same at night with him (26 fps) as by day (28 fps). Laptop check still needed.
- Next: which new models go in the crafting table build menu, then the pause menu redesign.

## Dec 25, 2026: Two new workbench kits (tent and cooking fire)

- Chris picked my plan: new models go in as workbench kits that reuse jobs the game already has, so there is nothing new to balance.
- Tent kit (3 cloth, 4 sticks, 2 rope; Carpentry 2, at a workbench). Place it like furniture. Sleep near it at night and set your respawn point on it, the same as the bedroll. Solid, so you cannot walk inside.
- Cooking fire kit (3 sticks, 3 stones, 2 iron ingots; Cooking 2, at a workbench). A campfire with an iron tripod, a pot on the hook and a grate on the stones. It does everything a campfire does: cooks, gives light and warmth, keeps wolves back, unlocks fire recipes, counts for the fire quest and story beat. It also boils water and cooks stew without a clay pot. Pulling it down gives the kit back (a plain campfire gives nothing back).
- Both models are hand-made looking (canvas and poles, black iron), so they fit Chris's rule that crafted things look crafted.
- The tripod model's top was 15 cm off its own center, so it is shifted to stand over the fire. The flames are lower under the pot.
- Tested in the browser: both place and show, boiling works with no clay pot, demolishing returns the kit, no new errors. Frame rate the same with both out (43 fps) as before (41 fps).
- Not used yet: the carrot and potato (later, as garden crops), pan, bowl, bottle, bandage pack, supply drops, flashlight and guns (later, as items or found loot).
- Next: the pause menu redesign.

## Dec 25, 2026: Pause menu redesign

- The pause menu now has the title screen's look: the same serif heading, ember accent line, letter-spaced menu with the sliding ember dash, film grain and dark left-side fade over the blurred game.
- Under PAUSED: day, time and level.
- Menu: Resume, Save and load, Controls, Settings, Mods (Coming soon), Main menu. Each submenu opens in a panel on the right; a second click or Esc closes it. Arrow keys move through the menu.
- Save and load: one row per slot with Save, Load and Delete, and New game set apart in red.
- Controls: the old long list is now four small groups (Moving, Doing, Menus, Developer) with key caps.
- Settings opens in the same right-hand panel from the pause menu. From the title screen it still opens in the middle. It got the same heading and ember sliders in both places.
- Mods shows a short "on the way" note. Nothing behind it yet.
- Nothing removed: every old button and control line is still there, just moved.
- Tested in the browser: every submenu opens and closes, Esc and the settings Close button work, saving into a slot works, switching to Greek with settings open keeps everything in place. No new errors. Build passes.
- Next: Chris's new list (holiday Hollow Ones, story scenes, ideas from other repos).

## Dec 25, 2026: Holiday Hollow night

- Chris sorted the idea list. YES, building now in order: holiday Hollow night, loot crates, carrots and potatoes, rain, a bigger level-up moment.
- New game/src/events/holidays.ts reads the player's own calendar: Oct 31 is Halloween, Nov 1 and 2 are the Day of the Dead. Any later spooky event joins the same list.
- On those nights the switched-off Hollow Ones wake up. At nightfall a warning shows ("Halloween night. Stay near the fire.") with a whisper, and the first one appears about 20 seconds later. They still fear firelight and fade at dawn. On ordinary nights there are none.
- The creature code is shared, not copied, so a fix helps both uses. The story-scene version gets built once Chris approves the scene text.
- Story file note added: the Hollow Ones are allowed as a yearly event, not as story.
- Test it on any day by adding ?holiday=halloween to the game's web address (or ?holiday=dayOfTheDead).
- Tested in the browser: forced Halloween shows the warning and one Hollow One; a normal night shows none.

## Dec 25, 2026: Loot crates (supply cases) and the first found gear

- New: ten orange supply cases around the island (game/src/world/lootCrates.ts): two by the resort lobby, one by the landing, one at the end of each trail, and four out in the wild. Same spots every game on the same island.
- E opens one. It gives 2 or 3 things: mostly salvage (cloth, rope, nails, scrap metal, batteries, copper wire, bandages, iron ingots, now and then a circuit board or medkit), and rarely found gear. An opened case is empty for 4 days, then fills again. Saved per case.
- First found gear, factory-made per Chris's rule: the recurve bow (35% more damage than the hand-made bow, only one can be found) and sport arrows (black shaft, steel tip, a little more damage, used before the hand-made arrows). Either bow shoots either arrow. A found piece of gear also shows a "Found:" message.
- Tested in the browser: all ten cases placed on dry flat ground, opening one gave nails, bandages and scrap metal, the prompt then says "Empty supply case · refills in 4 days", the recurve shows in the hand and fires sport arrows first. No new errors. Build passes.
- Known: the recurve, like the torch, sits half off the top-left edge of the backpack cloth (an old slot layout problem). An opened case looks the same as a full one; only the prompt tells.
- Still waiting for loot: turkey-killer arrows, trident spear, modern fishing rod, flashlight (the flashlight needs a held light, which is new work).

## Dec 25, 2026: Carrots and potatoes

- New items: carrot (eat raw, a little food and water), potato (eat raw for very little, or bake it) and baked potato (good food, counts as a hot meal). Baked potato: one potato at a fire, Cooking 1.
- First ones come from supply cases (seed stock from the resort kitchen). Plant one in a garden plot to grow more: a carrot gives 3, a potato gives 4, plus the farming bonus, after the usual 2 days.
- Growing plots show the real plant models, four per plot, small while young and full-size when ready.
- Tested in the browser: planting, the young and ready looks, harvesting (1 planted carrot gave 3) and baking all work. No new errors. Build passes.

## Dec 25, 2026: Rain

- New game/src/world/weather.ts. About 3 days in 10 bring a shower of roughly 2 to 4 minutes. Day 1 is always dry. Same island, same weather, so a reload brings the same shower back.
- In rain: the sky goes flat grey, fog closes in, the sun weakens, stars and the sun disc hide, and a soft rain sound plays (quieter under a roof). Drops fall around the player.
- Standing in the open and away from a fire makes you Wet (a new status chip). Wet drains energy slowly instead of letting it recover. A roof overhead or a fire keeps you dry, and no drops fall right around you under a roof.
- Test it on any day by adding ?weather=rain (or ?weather=clear) to the game's web address.
- Tested in the browser: rain shows, the Wet chip turns on, energy fell about 1 point every 5 seconds in the open; under a roof the chip turned off and energy recovered. About 42 fps in rain (same as before). Build passes.
- Known: trees do not count as shelter. Rain does not fill water or change crops yet.

## Dec 25, 2026: Bigger level-up moment

- New game/src/ui/levelBanner.ts. Leveling up now shows a gold banner near the top of the screen with a soft rising chime, instead of the small toast line.
- Player level: "Level up / Level 3 / Your hits land harder. Sprinting tires you less." (the real perks: +5% hit damage and less sprint tiredness per level).
- Skill level (cooking, carpentry...): a smaller "Skill up / Cooking 2" banner that says how many new recipes just opened in the book.
- If several level-ups happen at once they queue and play one after another. The banner waits while a menu is open.
- Sound is a placeholder chime (level_up); a real recording in public/assets/audio/level_up.ogg replaces it automatically.
- Tested in the browser: player level 2 and Cooking 2 in one moment showed both banners in turn, each about 4 seconds. About 45 fps. Build passes.

## Dec 25, 2026: New direction, outdoors

- Chris: the game is now centered on hunting, fishing, hiking and scuba diving, plus more from free repos. The game will be free.
- New docs/LEAST_CONCERN_FREE_PARTS_LIST.md lists free models, sounds and code for these activities, with license tags. Nothing in it is installed yet.
- Meshy AI is out of tokens this month. Fish and other new models are simple placeholders made in code until Codex or Meshy replaces them.
- Conflict noted: the handoff's later phases (rifle, truck, raiders) were built around survival against raiders. Chris's new direction comes first.

## Dec 25, 2026: Fishing with a bobber, bites and 10 kinds of fish

- New game/src/player/fishing.ts. Hold the rod at the lake or the sea and press E: a red and white bobber flies out on a line from the rod tip.
- Wait: the bobber bobs and twitches with small fake nibbles. Pressing E too soon spooks the fish ("Too soon. The fish spooked.").
- Bite: the bobber is pulled under with a splash ring and sound, and the prompt says "E — Strike!". About 1 second to react (a little longer with fishing level), or it gets away.
- Catch: the fish is held up in front of you for a moment, and a banner shows its kind and weight, with "New!" for a first catch or your best weight. A chime plays only for a new kind.
- 10 kinds: lake has bluegill, rainbow trout, largemouth bass, catfish (mostly at night) and northern pike (rare); sea has mackerel, red snapper, flounder, sea bass and yellowfin tuna (rare). Fishing level makes rare and bigger fish more likely.
- Bigger fish give more raw fish (1 to 4), so every fish recipe works as before. The fish log (count and best weight per kind) saves with the game.
- Fish models are simple placeholder shapes made in code, until Codex or Meshy makes real ones.
- Fixed: very quick key taps could be missed between game updates. The game now remembers a tap for a quarter second. This mattered for the strike, and helps every E press on slower computers.
- Tested in the browser: 3 lake catches and 4 sea catches, all strikes landed, early press spooks, raw fish added. No frame rate cost with a line out (same run: 59 fps idle vs 57 fps line out; the computer was busy with other apps, so numbers moved between runs). Build passes.
- Not yet: a screen to browse the fish log, real fish models, real sounds.

## Dec 25, 2026: Fish log page in the journal

- Chris asked for a fish log of what you caught and what you used.
- The journal (J) now has pages. Left and right arrow keys turn between Story and Fish log. The story page is unchanged.
- The fish log shows how many fish you caught and how many of the 10 kinds you found. Every kind is listed under Lake or Sea, with times caught and best weight. Kinds you have not caught show as "Not caught yet". Rare kinds are marked.
- Latest catches: the last 12, newest first, each with weight, day, day or night, lake or sea, and what you used (rod and bait). There is only one rod and no bait yet, so it says "Fishing rod, no bait" for now. The record is ready for more rods and baits later.
- Saves with the game. Older saves start with an empty catch list.
- Tested in the browser: 3 lake catches, the page shows all three with gear, arrows turn pages both ways. Build passes.
- Next: baits or rods that change which fish bite would fill in the "used" part.

## Dec 25, 2026: Borrowed parts from the Frankenstein lab file

Chris's rule for this file: keep the game exactly as it is, borrow only to make certain things better, obvious things first. Each part was one commit, with its source credited in CREDITS.md. Details for each part are in the log at the bottom of docs/LEAST_CONCERN_FRANKENSTEIN_LAB.md.

- **G1 speed inspector (dev only):** open the dev game with `?inspect`, press Escape and click the fps bar. Not in the player build.
- **S1 sound with direction:** animal deaths, raider deaths, the Hollow fading and the nightfall howl now come from where they happen.
- **S2 footsteps by ground:** grass, dirt on trails, sand, rock, wood, and a splash in water. Swimming no longer plays grass steps.
- **H1 seeing and hearing:** animals notice you by sight and sound, not a fixed distance. Hold C to crouch. A deer facing you sees you walking at 24 m, crouched and still at 8 m, and cannot see behind itself.
- **G3 graphics presets:** Settings has Auto, Low, Medium and High. High is the default and looks as before. Fixed on the way: the Shadows box froze the game for about 13 s when clicked.
- **Stand-in models from ChatGPT:** circuit board, copper wire, scrap metal, berry seeds and fish trap, made by script on the art/procedural-salvage-kit branch, until Meshy tokens are back.
- **Y2 automatic tests:** `pnpm test` in game/ runs the real game rules with no browser. 60 checks now, under 1 second.
- **Crafting fix (Chris said yes):** a craft whose result will not fit is refused, the ingredients stay, and the backpack says "No room in your bag for this." Before, a second stone axe ate the stick, stone and rope and gave nothing.
- **H2 bow draw (Chris: "your rec"):** hold the left button to pull (0.8 s), let go to shoot. A full pull is the old click shot; a tap flies short and weak. Right-click lowers the bow and keeps the arrow. Pulling slows walking to about half, stops sprinting, steadies the bow and zooms a little. Arrows now check hits along their whole path, so a shot near the edge of a rabbit no longer slips past.

**What broke and was fixed:** graphics Auto turned shadows off and on every 30 s on slow machines (found by the tests, fixed). Vitest broke when VS Code opened the folder as lowercase c: (fixed in the config).

**Correction:** I first told Chris arrows could fly through a rabbit at low frame rates. Wrong: the rules run 30 times a second on every machine, so only edge shots could slip past, on any machine.

**Still open:** picking things up when full throws away the extra. Laptop F9 test not run since Dec 22.

**Next:** Chris plays G1 to H2 before any of them count. Then Y1 Xbox controller (my pick), or another "together later" part.

## Dec 26, 2026: Laptop speed test fails, first fix

- Chris ran F9 on the laptop: 16 fps at 100%, 12 to 21 at 125%. The limit is 60 at 125%. On Dec 22 it was about 100. Full table in docs/PERFORMANCE.md.
- Cause, measured on the dev PC: the processor spends most of each frame handing about 540 draw calls to the graphics chip. Rocks, bushes and trees were cut into small tiles, each its own draw call. Resolution barely matters.
- Fix 1: plant tiles 240 m instead of 80 m (120 m for trees). Draw calls about halved (536 to 275). Dev PC fps at 100% up about 25% (43 to 54 at the beach), 125% the same or a little better. Same look.
- Not enough for the laptop. Next: draw the sun's shadow less often, find a 2 ms game-rules cost, fewer far-tree triangles. Laptop F9 again after each step.
- Dev only: the browser tests can now read draw calls, the renderer and the game loop (`__perf`, `__renderer`, `__loop`, `__interaction`, `__archery`, `__camera`). Not in the player build.

## Dec 26, 2026 (later): Laptop speed, Fix 2, clouds removed

- Laptop F9 after Fix 1 (bigger plant tiles): 36 to 46 fps at 100%, 27 to 35 at 125%. Was 12 to 21. Still fails the 60 limit. Gaming PC: 99 to 141 at 125%, passes.
- Fix 2 (sun shadow every other frame): no gain, worse 1% lows, dropped. Kept: no shadow drawing at night (Night 46 to 50 fps).
- Clouds removed at Chris's request ("fake clouds"). The sky is now the gradient dome, sun, moon, glows and stars.
- Found: the test machine here has the laptop's chip, so its runs track the laptop.
- Next: the laptop is now limited by pixel work on the graphics chip. Measure which per-pixel cost is biggest, then fix that.
- Measured it: plants (most of all far trees) cost the most per pixel. Fix 3: plants, ground and rocks lit with plain diffuse lighting (Lambert) instead of the full physical model. Same look. F9 here: 38 to 54 fps at 125%, 47 to 67 at 100%. Needs Chris's laptop F9.
- Broke and fixed during testing (not shipped): bark with different settings from the leaves made the shadow pass rebuild every frame, 1 fps.
- Laptop F9 after Fix 3: 44 to 52 fps at 125%, about 60 at 100%. Still under the limit, close.
- HUD: always-on fps counter after the level bar, for friends testing.
- First-visit graphics guess (game/src/core/hardware.ts): reads the graphics chip name and starts new players on Auto at 100%, 85% or 70% resolution. Few cores or little memory move it down a step; phones start low. Auto then adjusts while playing. 24 new automatic tests with real chip names (83 in all).
- F9 now always measures High and puts the player's own graphics back after, and Auto pauses during it. The report names the graphics setting and the first guess.
- Next: Chris sends the game to a friend. Ask for their F9 file and where it felt choppy. Then: stutters, edge smoothing at 125%, the Forest.

## Dec 26, 2026 (evening): Quieter game, more animals

- Chris: the game should be calm to listen to until the raiders. The made-in-code footsteps and bush rustle are now silent (game/src/core/audio.ts, FILE_ONLY_ONESHOTS). Waves, rain, fire, wolves and every other sound stay. A real recording in public/assets/audio/ (step_grass.ogg and so on) turns each one back on by itself.
- Chris could barely find animals. Limits raised: rabbits 10 to 14, deer 8 to 12, boar 6 to 9, chickens 6 to 9. Wolves stay at 3. Top-ups every 30 s instead of 45.
- Speed (this machine, 125%): spread out as normal, no change. All 42 crowded into view at once: about 2 to 5 fps slower, which real play will not reach.
- Next: Chris checks that it is quiet and that animals are easier to find.

### Dec 26, 2026 — Resort visitor map

M raises a folding guest brochure and pauses play while it is open. The map prints the current island's terrain, trails, lake fishing spot, summit lookout, old harbour, boat landing and arrival lobby. Press M again to stow it.
- Later, Chris: supply cases were too loud and every action had its own sound. Now every hands-on action (cases, chests, chopping, mining, crafting, building, doors, eating, drinking, bandages, lighting fires, the backpack, fishing) makes the same soft pickup click. Level-up, morning and tree-fall sounds are off. Danger sounds (getting hurt, raiders, Hollows, the shield, wolf howl, an animal dying) stay for now.
- Real nature loops, both CC0 from OpenGameArt and credited in CREDITS.md: birds and wind by day (Spring Spring), crickets at night (Wolfgang_). Kept soft. Waves stay silent until there is a recording. All of it is a stand-in until Chris looks into sound.
- Nature loops quieter (day 0.6 to 0.3, night 0.7 to 0.35).
- Waves crashing (game/src/world/surf.ts): four real CC0 wave recordings (jasinski, OpenGameArt). Every 3.5 to 7 s one plays from the nearest open sea, so it comes from the beach side and fades inland. Moving waves to see come later.
- New game opening (Chris, Dec 26): you start sitting on the sand facing the sea (player/controller.ts sitDown/standUp). After 6 quiet seconds (SIT_QUIET in ui/tutorial.ts) the how-to box says Get up [Space]. Getting up takes about 1.5 s. Then Open the map [M], then the move hint. Saved games load standing as before. Checked in a test browser: sit, hint, rise, map hint, map opens, move hint.
- Backpack tarp tidied (Chris: crowded, hard to grab). Invisible grid of cells, each kind in its own area: materials along the far side, tools and weapons on the left, kits on the right, food and medicine on the player's side. The crafting circle and cog in the middle work exactly as before. Each pile gets a whole cell; big piles shrink to fit it, tiny ones grow a little. Hover: the pile lifts and grows, a soft light tile shows under it, and the cursor turns to a hand. A crafted thing pops up in the circle, then flies to its own cell.
- Arrows: one craft makes 10 (was 3). Arrow carry limit 30 to 60 so a craft is not blocked for lack of room.

## Dec 26, 2026 (night): Three new places, birds, a bigger map

- Built from a brief Chris pasted in. Every place is worked out from the island itself (game/src/world/landmarks.ts), so the M map pins always sit on the real spot. Every save has the same island today, so they match every save.
- North Cove: a sandy bank in the north cove with a weathered fishing sign. Casting from it reaches the sea. Test: walked in from 30 m inland, 12 casts all landed in the sea, caught mackerel, sea bass, red snapper and flounder.
- Highland Rock Shelter: the cave mouth nearest a trail gets a flat rock roof over it. A marker post on the trail points to the open front of the shelter, with the distance (about 40 m). Test: walked from the marker to 4 m from the opening.
- Lake Fork: a signpost where the landing trail meets the lake, with arrows to Summit Lookout, Old Harbour, Boat Landing and Lakeside fishing. On this island the summit and harbour trails share one path west and only part about 20 m below the summit, so a second post stands there. Test: walked every arrow; each one led onto the right trail.
- Lakeside fishing has its own sign and spot on the bank, about 33 m round from the fork. Test cast landed in the lake.
- Old Harbour: a faded sign at the end of the trail reads "Fishing boats once landed tuna here for the village cannery." No cannery or village buildings yet.
- Signs: looking at one shows its words as the prompt.
- Birds (game/src/world/birds.ts), placeholder shapes, not huntable, not saved. Three gulls circle over Old Harbour, visible from the trail on the way in. A heron stands in the lake shallows in a small patch cleared of reeds. Walk within 15 m and it flies off over the trees; once you are 45 m away for 12 s it flies back and lands. Test: flew at 14 m, back 30 s after leaving.
- M map: map 75%, directory 25%, eight stops with one short line each, the heron and gulls drawing at the top of the directory. The how-to box hides while the map is open.
- Speed (this machine, 125%): no difference I could measure at the harbour trail, Lake Fork or the forest (readings swing about 10 fps between runs either way).
- Next: Chris walks to the three places and checks them against the map.

## Dec 26, 2026 — Coastal resort design reference (documentation only)

- Chris approved the original Pacific Northwest coastal resort visual direction ("100%"). Real-world ranch name and identity are reference/attribution only, not in-world branding. New original PNG and modeling handoff in `docs/`.
- Source-based architecture research and 81 public photo links added. Third-party source photo copies are not committed or treated as licensed game assets.
- No actual floor plans, measured game blockout, GLBs, placement, gameplay, code, or CREDITS changes. No phase or progress percentage changed.
- Next when Phase 6 permits: confirm the fictional resort name, exact site/scale and layout with Chris; produce a consistent site plan and modular 3D blockout before detail modeling.

## Dec 26, 2026 (late night): Meshy list, and the beach gives you a start

- Chris: stop adding, the game must play from start to "end" first (survive by hunting, cooking, drinking water you made). Saved as a rule.
- New: docs/LEAST_CONCERN_MESHY_LIST.md, the list of models for the chat that makes Meshy models. It saves them to assets-library/leastconcern/meshy-incoming/ and Claude puts them in the game. Hunting and scuba gear are on it as the last group, added to the game only when Chris says.
- Found while checking the loop: your first safe drink needed two animal kills (hides for the waterskin) and a clay pot from a step nobody would guess. Everything at the fire is instant and the fire never needs wood.
- Step 1 of 3, built: things wash up on the beach (game/src/world/beachFinds.ts). Plastic bottles (the same item as the waterskin, now called "Water bottle") and old tin cans (new item, boils water at a fire like a clay pot, and is kept). Two lie on the sand by where you wake up, 15 more round the shore. A picked-up spot has something new after 3 days. Nothing new is saved: the day it was emptied goes in the same list as the supply cases. Placeholder shapes, one draw call each, and only drawn within 70 m.
- Test: both by the wake-up spot picked up, boiled water at a fire with only the can, both back after 3 days. Speed: 95 fps with the finds, 94.5 without (first version cost 6 fps, fixed by merging each into one piece).
- Seen in the test browser: the first look at a new fire stalls the game about 3 s there (shader compile). Worth checking on the laptop.
- Next: step 2, the campfire gets its own slots (wood that burns down, food and water that cook over time; a fire goes out without wood, a new one comes with some). Then step 3, Chris plays it through.

## Dec 26, 2026 (night): fires burn wood and cook over time

- Chris: cooking and boiling should be more than instant; the fire should have its own inventory, wood to burn and food cooking in stacks. Went with Claude's suggestion: a fire goes out when the wood runs out, a new fire comes with some wood, more wood lights it again.
- Changed (said before building): E at a fire no longer cooks or boils at once. It opens the fire panel (game/src/ui/firePanel.ts). Rules in game/src/survival/fire.ts, saved per fire in world.fires.
- The panel: wood left (as game time), a pot place (a tin can or clay pot; the cooking fire has its own), 3 cooking stacks that all cook at once, one piece at a time, and a ready side to take from. Stew is a button there when you have the pot, cooked meat, 2 berries and boiled water.
- Times: a stick burns about 48 game minutes, a log 3 hours, a new fire has 3 hours, the most a fire holds is 12 hours (a night). Meat 36 game minutes a piece, fish 24, potato 30, water 30 (needs the pot), a raw clay pot 72.
- A fire that is out: no flames, no light, no warmth, wolves and Hollow Ones stop keeping away, you cannot sleep by it, and recipes that need a fire do not work there. The fire burns on while you sleep. A line shows when your fire goes out near you. Taking a fire down gives back the food and pot on it.
- Baked potato moved from an instant recipe to the fire. Old saves: every fire starts with a new fire's wood.
- Fixed on the way: E did not always close the chest panel (the game step that reads keys threw the press away first). E and Esc now close the chest and fire panels every time.
- Checks: 10 new rule tests (93 in all), types, build. Test browser: put meat, water and potatoes on, water waited for the pot, took cooked meat, boiled water and stew out, let the fire burn out at night (went dark, no sleep), relit with sticks. Speed: same as before the change (the first 2 s after placing a new fire stall in the test browser before and after, from building the fire's look).
- Next: step 3, Chris plays from waking up to the end of the written goals.

## Dec 26, 2026 (evening): a few more rocks and shrubs, real fish, staged models

- Chris: a bit more small rocks and shrubs, not a lot (speed). Added 60 small rocks (0.4-0.8 size, you walk past them and can still mine them) and 70 shrubs (game/src/world/vegetation.ts). They use their own random stream and new ids after the old ones, so old saves still name the same rocks and bushes (317 to 377 rocks, 379 to 449 bushes).
- Chris added new Meshy models and asked to put in what we can, the rest hidden in the code until used.
- In the game now: bluegill, flounder and northern pike. A caught one is held up with its real model (game/src/player/fishModels.ts); the other seven kinds keep their built shapes. The files load on the first cast, not at start.
- Hidden (game/src/world/stagedModels.ts, nothing loads it): dock platform, covered cabana, two dockside cabins (resort, Phase 6) and the fisherman (a person; characters are on the far-later list). The four fisherman files were merged into one with all five moves (Idle, Walking, Running, Talk_with_Hands_Open, Listening_Gesture). Game copies are in game/public/assets/models/staged/.
- All new game copies have textures shrunk to 1024 px JPEG: fish 175-225 KB, buildings 225-420 KB, fisherman 2 MB (mostly his moves).
- Not touched: arms, handgun, heavy gun and hunting rifles (held back, guns are far later).
- Checks: types, 93 tests, build. Test browser: all three fish show in the hand; speed about the same with and without the extra rocks and shrubs (the test browser's numbers jump around; the laptop is the judge).
- Next: Chris checks speed on the laptop, then step 3 (play from waking up to the end of the goals).

## Dec 26, 2026 (evening, later): the landing gets the real dock, cabin and fisherman

- Chris: the fisherman should be in the game, just chilling, and the dock should replace the old one; replace the old buildings at the landing. The landing's box jetty and box shed were its only buildings.
- Changed (Chris asked): the box jetty is now the Meshy dock, in 5 m pieces at 3 m wide (was 2.4 m), its deck at the same height. Posts are carried down to the sea floor where the water is deep. The box shed is now the grey dockside cabin (4.1 x 4.6 m, was 4.2 x 3.4), doorway facing the dock, on a grey stone plinth so it never floats on a slope. The table (where the radio goes) and the crate are inside, against the back wall. The bollards at the jetty end are gone.
- The landing stands in exactly the same spot for every seed (the site search still uses the old shed size). Waiting for the boat at the end of the dock works the same.
- The fisherman stands on the dock near the side, looking out over the water, playing his calm "Listening_Gesture" move (his "Idle" turns and shifts his feet, which looked like walking). You cannot walk through him. He moves only within 70 m and is hidden past 140 m. No talking or story yet (open question).
- Box shapes stand in until each model loads, or if it fails; the colliders match the models from the start.
- Files moved from game/public/assets/models/staged/ to game/public/assets/models/landing/. Still hidden: the covered cabana and the green cabin.
- Checks: types, 93 tests, build. Test browser: dock, cabin outside and inside, fisherman up close and from the beach; standing on the dock end keeps you on the deck. Speed at the landing: 34.5 fps with the fisherman, 33.5 without (no cost).
- Next: Chris looks at the landing and checks speed on the laptop, then step 3.

## Dec 26, 2026 (night): the landing gets its other buildings, and the fisherman gets a day

- Chris: do what needs doing with the new model files and put them in the game; then, all the fisherman's moves should be in the game so he walks around and is active, maybe fishing at the end of the dock.
- The green cabin and the open cabana now stand at the landing beside the grey cabin (game/src/world/landing.ts). Each goes on the most level dry ground close by, clear of the dock, the trail start and each other, found by rule from the terrain. The landing sits in a small dip, so fixed spots each side were too steep; on this island the cabana is about 7 m to the right and the green cabin further along the beach. The green cabin's door is part of its wall, so it is solid; the cabana has colliders on its four posts. Trees and bushes are cleared round both, and loot crates keep out of all three buildings. This was planned as resort building (Phase 6); built on Chris's word. game/src/world/stagedModels.ts is gone (nothing left staged); the files moved to game/public/assets/models/landing/.
- The fisherman (new game/src/world/fisherman.ts) now has a day: he fishes at the end of the dock (a propped rod with its line in the water, and a bucket), facing the sea, for 45-90 seconds; then walks to the grey cabin's door or down to the beach, stays a little, and goes back. About one trip in four he jogs. He walks the dock on one side, clear of the spot where you wait for the boat. When you walk up he turns and talks with his hands (no words; no story is approved), once per visit. If you stand in his way he stops, greets you, then waits. He is a moving solid (you cannot walk through him). All five of his moves are used.
- Found: the grey cabin's doorway is about 1.6 m above the sand (it stands on a slope, on its stone base), so nobody can walk in. The old shed was the same. The fisherman stops at the door for now; open question for Chris.
- The map text says "Dock and cabins" in place of "Jetty and shed".
- The 19 Meshy originals for the fish, dock, cabins, cabana and fisherman were committed to assets-library/leastconcern/, like the 918 before them. The five gun and arms originals are still not committed (open question).
- Checks: types, 93 tests, build. Test browser: both new buildings in place, he walks to the door and to the beach and back with smooth heights (down the ramp, never off its side), fishes facing the sea, turns and talks when you walk up, stops for you in his way. Speed at the landing 43-50 fps in the test browser (the laptop is the judge).
- Next: Chris looks at the landing on the laptop; answers on the doorway and the guns; then step 3.

## Dec 26, 2026 (night, later): the landing becomes a dock village

- Chris: the cabin should be at the same height as the dock, with the other cabins right up against it side by side on the land side; an expanded dock for a farmers-market style area with tables and places to cook and sell fish; cabins for living, cabanas over some of the dock; all docks connected. The fisherman has a house decorated with fisherman things, and a little fishing office at the end of the dock where he fishes and chills when he is not walking about or cooking.
- game/src/world/landing.ts rebuilt. Every deck top and cabin floor is now 1.7 m (the old jetty was 1.25). A 3 m boardwalk runs along the beach from bank to bank; the landing sits in a sandy dip, so both its ends meet the ground. Against its land side, side by side 0.25 m apart: a green cabin, the grey cabin (radio table and crate inside), the fisherman's house (a second grey cabin) and another green cabin, each on a stone base down to the sand. The main dock runs out from the boardwalk to a wide end deck with the fishing office (the green cabin at 65%, door shut) and a cabana over his spot. Beside the dock, joined to it and to the boardwalk, the market deck: a fish stall (bench of bluegill, flounder and pike) and a cooking corner (stone fire box with glowing coals, grate, pot, prep bench) under two cabanas, a table with benches and a drying rack of fish by the water, a fish trap and rope. Ramps go down to the beach either side. All the models were already in the game (dock, cabins, cabana, pieces, props, fish); nothing new to download.
- The fisherman's house: outside, a fish trap, rope, a life ring, a net under the window, rods by the door; inside, a bedroll, a tackle bench with a fish and a small trap, a trophy pike on the back wall, a chest, rods in the corner. You can walk in.
- The fisherman's day: he fishes by his office (45-90 s), then walks or jogs to cook at the fire box, stand behind the stall facing the boardwalk, or go home to his bench, and back. Talking and stopping for you are unchanged.
- The landing stays in the same place (same site search, same trail start, same resort spot). The waiting spot for the boat is on the end deck. The dock is longer by about 1.3 m on this island so it clears the market. Trees and bushes are cleared from all decks and cabins; loot keeps off them.
- The grey cabin doorway question is closed: you walk straight in from the boardwalk.
- Checks: types, 93 tests, build. Test browser: walked from the sand up the left ramp, along the boardwalk, into the grey cabin to the radio table, out, down and up the right ramp, off the left end onto the bank, and round behind the cabins to the trail. All three of his trips run and he comes back to fish. Speed: the test browser was unsteady this time (the old landing measured the same 29 fps in the same spots, and later readings ran 14-116 fps all over the island), so no fair number; the laptop is the judge.
- Next: Chris walks the village on the laptop and checks speed there; then step 3.
