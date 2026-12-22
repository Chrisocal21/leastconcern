# Least Concern: Handoff for Claude Code

**From:** The Forge
**Date:** Dec 21, 2026
**Title:** Least Concern (chosen Dec 21, 2026, trademark check still to do). Use `least-concern` for the repo name. "Island Survival" is the original author's name, so replace it in the title screen and page title during Phase 0. Keep it in the license and credits. These files keep their ISLAND_ names.

## The goal

Take Island Survival (MIT), a browser first-person survival game, and make it a great survival game first. Only then add the resort, guns, a truck, raiders and a story.

**Phases 0 to 5 are pure survival. No resort, vehicles, guns, camps or story content before its own phase, not even as parked models or test props.**

| Phase | What |
|---|---|
| 0 | Drop the world into ours |
| 1 | World assets |
| 2 | Inventory |
| 3 | Harvesting |
| 4 | Hand and bench crafting |
| 5 | Survival depth, then the big check |
| 6 | The resort becomes home |
| 7 to 10 | Rifle, truck, raiders, people and story |

Start with `LEAST_CONCERN_CLAUDE_GUIDE.md`. It lists every file and what wins when they disagree. Parts, licenses and version limits are in `ISLAND_PARTS_BIN.md`.

The target feel, one job per game:

| Part | Feels like |
|---|---|
| Shooting, camps, roaming enemies | Deadside |
| Driving | GTA |
| Base building | Satisfactory-style snapping |
| Crafting by hand, anywhere | Sons of the Forest |
| Harvesting, and crafting at benches | Conan Exiles |

These are references for how it plays. Do not copy names, art, icons, sounds or menus from any of them.

**The first test that matters:** a week of in-game survival that Chris wants to keep playing, with no guns or cars. The later test is to drive to a camp, clear it, take it over and build there.

## What the Forge checked, and what it did not

- Read from source at commit `70ea884` (Dec 19, 2026): the file names, functions and numbers below.
- Chris has played the original game on his gaming PC and his gaming/coding laptop. It runs solid on both.
- **Not checked:** the Forge has not run the game or any of the parts. Salvage Road and Zombie Siege code has not been seen either. If the code disagrees with this file, the code wins. Tell Chris.

## Working with Chris

- Solo developer, new to coding, relies on you for implementation. Short, plain replies. One step at a time, one question at a time.
- No emojis. Put every commit message in a copy-paste box.
- Stop at the end of each phase, summarize in under 10 lines, and wait for his go.
- Never remove or break an existing feature without saying so first.
- Run locally on port 3000: `pnpm dev --port 3000`.

## The base

Repo: https://github.com/alexandrosang21/island-survival

- TypeScript, Vite, Three.js 0.178, Rapier 0.14, pnpm. About 8,000 lines. No React.
- Uses `WebGPURenderer`, which falls back to WebGL2. **This matters:** effects written for the classic `WebGLRenderer` (`ShaderMaterial`, `onBeforeCompile`, the pmndrs postprocessing library) will not work here.
- Game logic and physics run at a fixed 30 steps a second. Drawing runs at screen rate.
- Every change to saved data goes through `ActionBus` in `src/core/actions.ts`. Saved data lives in `src/core/GameState.ts`. Never put meshes or physics objects in it.
- Already works: gathering, crafting, multi-story snap building, chests, beds, bow, melee, shield, animals, night enemies, base raids every fifth night, quests, XP, three save slots.
- `PLAN.md` and `LORE.md` are in Greek.

## The performance rule (applies to every phase)

The game runs solid on both of Chris's machines today. **Nothing we add gets to change that.** The laptop is the judge, not the gaming PC.

How it works:
1. Phase 0 records a baseline on both machines.
2. Add one thing at a time, each in its own commit.
3. Re-measure the same spots on the laptop.
4. If it fails the limit, make the asset lighter or take it back out. Do not move on and "fix it later".

**The limit:** in the worst of the 5 test spots, the laptop holds at least 60 fps, and still holds it with render resolution raised by 25%. That extra is the safety margin. Also report every drop from the Phase 0 baseline, even when it passes, so Chris can say no to something that feels worse to him.

**Do not trust the fps number alone.** Browsers cap fps at the monitor's refresh rate, so a game can look perfect while it is about to fall over. Raise the render resolution until fps drops, and record where that happens. That is the real headroom.

## Phase 0: Drop the world into ours

No new features and no art. The original game, in Chris's own repo, measured.

Put all the project markdown files in the repo's `docs` folder. Copy the guide to the root as `CLAUDE.md`. Move the original author's `CLAUDE.md`, `PLAN.md` and `LORE.md` to `docs/original`.

1. Copy the code into a new repo of Chris's. Read `package.json` before installing.
2. **Keep the original `LICENSE` file and copyright line.** That is the one condition of using it.
3. Start `CREDITS.md` at the root: base game, author, link, MIT. Every part added later gets a line.
4. Remove `wrangler.jsonc` and the deploy script. They point at the original author's own website. Ours goes to Vercel later.
5. Run it on port 3000.
6. Build a repeatable speed test: a key that moves the camera through 5 fixed spots and logs frame time, draw calls and triangles for each. Include the beach, thick forest, the highest point looking across the island, a built base, and a raid night. The game already shows fps, frame time, draw calls and triangles on screen, so reuse those numbers.
7. Run it on both machines and save the results in `docs/PERFORMANCE.md`, with the browser, graphics chip used, and resolution. On the laptop, check whether the browser is using the integrated graphics or the gaming graphics.

**Done when:** the game runs from Chris's repo on both machines and the baseline is written down.

## Phase 1: World assets

Goal: the island looks semi-realistic instead of placeholder, and still passes the performance rule. **World only:** ground, rocks, plants, water, sky and building materials.

Do these in order, one commit each, measuring after every one:

1. **Upgrade Three.js alone** to 0.186.x and pin it. Fix what breaks. Newer versions lock out some of our parts.
2. **Make plants cheap to draw first, using the old art.** Split them into map tiles, skip tiles the camera cannot see, and draw a light version far away. See the trap below. This may buy back speed for everything after it.
3. **Ground.** Real sand, grass, dirt and rock textures, blended by height and slope.
4. **Rocks.** They are the easiest real models. This proves the whole pipeline.
5. **Bushes, ferns, stumps and fallen logs.**
6. **Trees.** Pines and olives, each with a close and a far version.
7. **Water and beach.**
8. **Sky and light.** Golden evening, clear day and dark but readable night. The gray overcast mood waits for weather in Phase 5.
9. **Building pieces.** Same shapes and sizes, better wood.
10. **Grass, last and optional.** It costs the most speed. Leave it out if it does not pass.

Every object that can be gathered must keep gathering, collision and save IDs working.

### How models get in

- Every outside model goes through glTF-Transform first: simplify, shrink textures, compress
- `src/core/assets.ts` already has a GLB loader that nothing uses yet. It fetches a decoder from Google's servers. Host that file ourselves.
- Loading must not freeze the game
- Keep the simple collision boxes. Never use the detailed model for physics.

**Starting budgets** (the Forge's estimates, adjust them from real measurements):

| Asset | Triangles | Texture |
|---|---|---|
| Rock, up close | up to 1,500 | one shared sheet |
| Bush, fern, stump | up to 1,000 | one shared sheet |
| Tree, up close | up to 3,000 | one shared sheet per tree type |
| Tree, far away | up to 200 | shared |
| Building piece | up to 1,000 | one 1024 px sheet for all pieces |

Rules that keep it fast:
- Same thing many times means one shared, instanced mesh. Never one object per copy.
- Few materials. Many small materials cost more than many triangles.
- Compress textures (KTX2)
- Only big, near things cast shadows

### Traps

- **Plants are all drawn all the time.** There are about 1,100 trees, 320 rocks and 380 bushes. Each type is one batch covering the whole island, so everything is processed every frame, even behind you. It is only fast because the placeholders are tiny.
- **Free scanned trees are far too heavy.** One Poly Haven pine measured 17 million triangles. Use made-from-code trees instead. The parts bin has the measured list.
- Popular helpers built for `WebGLRenderer` will not work here, including `agargaro/instanced-mesh`.
- The npm listing for threejs-worldgen names React as a peer dependency, but plain Three.js demos exist. Confirm React is not needed before installing.

Add a Low / Medium / High graphics setting by the end of this phase.

**Done when:** Chris likes how the island looks and the laptop still passes.

## Phase 2: Inventory

How it works today: 24 slots, but each item type gets exactly one slot with a carry cap. You can never have two stacks of wood, and tools do not wear out. The hotbar is only a filtered view of the bag.

Change to:
- Real slots: several stacks of the same thing, and move, split, merge and swap
- Hotbar slots the player sets, instead of automatic ones
- Tools with wear, and repair
- Wearing armor in real equipment slots, instead of just carrying it
- Chests use the same rules and the same screen
- Clear feedback when the bag is full, and drop the rest on the ground. Never lose items silently.

Borrow the rules from `src/inventory.ts` in toastedlmk/voxelcraft (MIT). Keep changes going through `ActionBus`.

Traps:
- Old saves must still load. This changes the save format, so raise `SAVE_VERSION` and write a migration in `src/save/persistence.ts`.
- The backpack cloth shows one pile per item type. Keep that look by adding up the stacks. **The cloth stays the main screen.** It is the best thing in this game.
- Write tests for the rules before touching the screens. Losing items is the worst bug a survival game can have.

**Done when:** Chris can sort a full bag and a chest without fighting it, and an old save still loads.

## Phase 3: Harvesting (Conan style)

How it works today: a tree takes 4 hits, a rock 3, and everything drops at the end. Every tool acts the same, and only trees need one (the axe). See `HARVEST_RULES` in `src/survival/items.ts` and `harvest()` in `src/player/interaction.ts`.

Change to:
- Every hit gives some resources, not only the last one
- The tool matters: axe for wood, pick for stone and ore, knife for hide
- Better tools give more per hit. Build the tier system now with stone tools only. Iron and steel tools arrive with the benches in Phase 4.
- Add iron ore and coal, found in the highlands, so there is a reason to travel
- Hits feel good: chips fly, the tree shakes, then it falls over

Traps:
- **Trees and rocks never grow back today. Only bushes do.** Heavier harvesting would strip the island bare. Add slow regrowth, and never regrow anything inside or against a player's building or on the road.
- When the bag is full, use the Phase 2 rule: drop it on the ground

Borrow the swings-per-tool numbers from `js/resources.js` in CptNope/survival-game (MIT).

**Done when:** chopping and mining feel good on their own, the right tool clearly beats the wrong one, and the forest recovers.

## Phase 4: Hand and bench crafting

**The rule that keeps the two crafting styles from fighting:**
- **By hand, on the backpack cloth:** small survival things. Rope, bandages, torch, stone tools, bow, arrows.
- **At a bench in your base:** big things. Metal tools, armor, better building pieces.

### 4A. Hand crafting (Sons of the Forest style)

The cloth, the 3D items, the center circle, the gear to click and the ghost hints for missing items are already in `src/ui/backpack.ts` and `src/survival/crafting.ts`. Keep all of it.

Improve:
- When the items in the middle could become several things, show every option
- Click a known recipe to fill the middle automatically
- Craft several at once
- Smoother item movement and better sounds

### 4B. Benches (Conan style)

Three to start: **workbench, furnace, tanning rack.** A gun bench waits for Phase 7.
- Built like any other base piece, with their own storage. The chest is the pattern to follow.
- They work over time while the player does other things, and keep working state in the save
- Fuel goes in the furnace, ore becomes metal
- The tanning rack turns hide into leather for armor
- Must handle: closing the game while working, the bench being destroyed in a raid, and a full output slot

Station rules and safe crafting checks come from toastedlmk/voxelcraft (MIT). No licensed repo does fuel and timers the way we want, so we write that part. Tag every recipe with where it is made.

**Done when:** Chris can mine ore, smelt it, and make an iron axe that chops better than his stone one.

## Phase 5: Survival depth, then the big check

Add in this order, and stop when it already feels like enough:
1. **Real sounds** for chopping, mining, footsteps, fire and forest. Biggest gain for the least work.
2. **Weather** that matters: rain fills containers, puts out open fires and makes you cold
3. **Warmth**, with clothing and fire as the answer
4. **Food:** a cook pot, a small garden, fishing
5. **Building upgrades:** wood to stone to metal, plus a few new pieces
6. **Animals** that find their way around bases instead of through them

Borrow rules and numbers from CptNope/survival-game (MIT). It uses Babylon.js, so take logic only.

### The big check

Chris plays one full in-game week on the laptop. Two questions:
- Do I want to keep playing, with no guns and no cars?
- Does it still pass the performance rule?

**If either answer is no, fix that before Phase 6.** A shooter on top of a dull survival game is still dull.

## Phase 6: The resort becomes home

One damaged lodge, one cabin and one shed on the hillside above the starting beach. The player repairs them and moves in.

- **Build it out of the game's own building pieces**, already placed and damaged when a new game starts. The game can already repair, damage and save those pieces, so most of this works for free.
- Give those pieces a stone-and-timber look so the resort reads as older than what the player builds
- Player pieces must snap onto resort pieces
- Level the ground under it in `heightAt()`, and keep plants off the site
- Chests, beds and benches work inside
- Raid nights can damage it, but the player can always repair it. It can never be lost for good.
- Old saves: only new games get the resort. Do not drop buildings into an existing world.

No people yet. It is empty and quiet, and that is the point.

**Done when:** Chris has fixed the lodge, slept in it, and thinks of it as home.

## Phase 7: One rifle

One semi-auto rifle, and a gun bench that makes ammo. Port the model, sounds and feel from Zombie Siege if they fit. Ask Chris for the folder path. Keep the gun under about 15,000 triangles.

Where it plugs in:
- `src/survival/items.ts`: add the rifle and ammo to `ItemId` and `ITEM_DEFS`, and the rifle to `isWeapon`
- `src/player/interaction.ts` (around line 116): the bow's fire branch, which is the pattern to follow
- `src/player/viewmodel.ts` and `src/ui/itemMeshes.ts`: the gun in hand and in the backpack
- `src/i18n/en.json` and `el.json`: item names, or the type check may fail
- `src/enemies/hollows.ts` and `animals.ts`: existing `damage()` functions

Traps:
- **Do not reuse the arrow code for bullets.** Arrows test one point per step. A bullet would skip straight past enemies. Cast a ray instead, and make sure walls and terrain stop it.
- Holding left mouse is not tracked, only single clicks. Fine for semi-auto. Full auto needs a `leftHeld` flag in `src/core/input.ts`.
- Right mouse is the shield. Aim-down-sights should take over only while a gun is equipped.
- `R` already rotates pieces and sleeps by a fire. Reload may share it only while a gun is equipped and nothing is being placed.

**Done when:** recoil, sound, muzzle flash, hit feedback, reload and ammo all work, and Chris says it feels good.

## Phase 8: The truck

Bring over the El Cajon and its driving from Salvage Road. Put it in parked first and measure. It may be the heaviest model in the game: aim for about 40,000 triangles up close and 5,000 far away. Copy the pieces in and leave the Salvage Road repo untouched.

- Compare Rapier versions first. This game uses 0.14.
- **Check the physics step rate.** This game runs 30 steps a second. If Salvage Road runs 60, the same suspension numbers will feel wrong or unstable. Report before changing the game's step rate, because everything else relies on it.
- `E` enters and exits. While driving, turn off walking, shooting and building, and use the chase camera.
- Save the truck's position. Add new fields so old saves still load (`withDefaults` in `src/save/persistence.ts`).
- The island is 600 m across, hilly and full of trees. Carve one simple dirt road loop into `heightAt()` in `src/world/terrain.ts`. The visible ground, the physics and the plants all read that function, so they stay in sync. Keep plants off the road.

**Done when:** Chris can walk up, get in, drive the loop, get out, and find the truck where he left it after reloading.

## Phase 9: Raiders (Deadside style)

### 9A. One camp

- One hand-placed camp on the road: 4 to 6 armed enemies, cover, a loot crate, and ground the player can claim and build on
- Clearing it opens the crate and shows a clear "camp taken" moment
- If the player does not claim it, enemies return after a few in-game days, never while the player is close or watching
- Once one is fun, turn it into a template and place 3 more, from easy to hard

### 9B. Scouts on foot

These are the walkers Chris asked for: raiders on foot, alone or in pairs, roaming between camps.

- They follow the road and trails, and stop at places along the way
- They hear gunshots and the truck, and come to look
- They carry loot worth the fight
- Only think in full detail near the player. Far away, just move them along their route.
- Start with a hard cap of about 10 active enemies in total and measure from there

### How they fight

- Patrol, notice, search, take cover, shoot, reload. They must miss sometimes, and miss more at range.
- They must not see or shoot through walls, hills or trees
- Study https://github.com/Mugen87/dive (MIT): a Three.js shooter with working enemy AI. It uses https://github.com/Mugen87/yuka (MIT), last updated in 2023. Read for approach. Dive is on a very old Three.js, so do not copy its rendering code.

### Fifth-night raids

The base game already attacks the player's base every fifth night using the night enemies. Leave that alone until this phase. Then raiders take over the fifth night, coming from three or four fixed spots. The night enemies keep the other nights.

Never show a raider boat arriving, landing or parked. See the story file.

## Phase 10: People and story

- Everything here comes from `LEAST_CONCERN_STORY.md`. Build only what is marked APPROVED.
- Three survivors at the resort who talk and react. No needs, jobs or happiness systems for them.
- First story beat: a raider's newspaper, then a short talk with a raider who survived. No interrogation system.
- Story arrives through things the player finds, short notes, and people talking
- The current quests are only counters ("chop 10 trees"). Add story missions beside them: ordered steps such as go here, clear this, pick this up, build that.
- For branching conversations, use https://github.com/y-lohse/inkjs (MIT). Story text stays in its own files so Chris can edit it without touching code.
- Chris and the Forge write the story. Do not invent lore. The original author's lore gets replaced, including the Hollow Ones.

## Parked, not now

Bigger island, a full town (`threejs-city`), more vehicles, traders, weapon attachments, survivors who work for you, a skill system, AI knowledge modules, travel to other regions, co-op. Co-op is the expensive one: do not start it, but keep all state changes going through `ActionBus` so it stays possible.

## License rules

- MIT: copy freely, keep the notice.
- Apache 2.0: same, keep any NOTICE file, and mark files we changed.
- No license file means do not copy, even if the repo is public. That includes Dead Ground (`LaMelo16flow/zombie-survival`).
- Models and sounds have their own licenses, separate from the code around them. Check each one.

## Report back to the Forge

After each phase, give Chris a short summary to paste: what works, what changed, what broke, frame rate, and the next question.
