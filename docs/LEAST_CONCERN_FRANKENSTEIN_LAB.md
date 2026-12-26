# Least Concern: Frankenstein Lab

**For:** Chris, Claude Code and the Forge
**Started:** Dec 25, 2026
**Checked against:** the live game at commit `4690c37`

## The idea

A free game, stitched together from other people's free code, just for the fun of it. No money, ever. Every borrowed part gets credited, and the credits are part of the joke.

This is a living file. We keep adding to it.

## Chris's rule (Dec 25)

**Keep our game exactly how it is.** We borrow a part only when it makes one certain thing better.

- Never replace something just to replace it. If ours works, it stays.
- A borrowed part adds to what we have, or upgrades one weak spot. It does not rebuild a working system.
- The obvious ones go first. The rest we talk through together, one at a time.

## Which list is which

| File | What it holds |
|---|---|
| `ISLAND_PARTS_BIN.md` | Ground, trees, rocks, crafting, speed tools |
| `LEAST_CONCERN_FREE_PARTS_LIST.md` | Models, sounds and textures for hunting, fishing, hiking and scuba |
| **This file** | Working code to transplant: graphics, physics, sound, animal brains, game rules |

Being listed here is not permission to install. Chris picks a part by its ID, for example "do H1".

---

## Obvious first, in this order (all six built Dec 25, waiting for Chris to play-check)

These add to the game or fix one weak spot. None of them changes how a working part plays, and none needs new story.

1. **G1:** speed inspector. For development only, so players never see it. It shows what each frame costs, so every part after it can be measured.
2. **S1:** sound with direction, so you can hear where the deer is. Our current sounds stay exactly as they are.
3. **S2:** footsteps by ground type. This upgrades our one grass step sound.
4. **H1:** animals that see and hear. This upgrades the fixed flee distance. It uses our existing crouch key (C or Left Ctrl) and existing rain. It changes how prey act, so Chris plays it before it counts.
5. **G3:** Low, Medium, High and Auto graphics. Our shadows and resolution settings stay, and the presets just set them. This ticks the open tracker task.
6. **Y2:** automatic tests. Players never see them.

**Chris, any time:** run F9 on the laptop. The last laptop test was Dec 22, before the new trees, grass, rocks, trails, rain and fishing.

One part at a time. One commit each.

## Together later

These change how something feels, need Chris's call on story or looks, or start something new. We talk each one through before touching it.

- **P1:** the physics upgrade. It builds fine, but walking may feel different. Chris does the play-check.
- **H2:** bow draw. This changes how our bow fires. (Built Dec 25 on Chris's "your rec", waiting for his play-check.)
- **H3, H4, H5:** hunting jobs, a legendary animal, the dog. These need Chris's yes and story text.
- **D1 to D5:** scuba. Diving does not exist yet, so it needs its own plan first.
- **K1 to K3:** places to find, a map, seasons. What stands at the trail ends is Chris's call.
- **G2, G4 to G8:** looks and speed extras. Each one is measured first, and goes on the High setting only.
- **Y1:** Xbox controller

---

## What our game is missing today

Read from the live code, not guessed.

- ~~Prey runs at a fixed distance~~ Fixed Dec 25 by H1: animals see and hear, and C crouches.
- ~~Sound has volume but no direction~~ Fixed Dec 25 by S1.
- ~~One footstep sound~~ Fixed Dec 25 by S2: six grounds.
- ~~The bow fires on a click~~ Fixed Dec 25 by H2: hold to pull.
- ~~Graphics settings are shadows on or off, plus resolution~~ Fixed Dec 25 by G3: Auto, Low, Medium, High.
- **No screen effects,** and one shadow map for everything
- **Physics is Rapier 0.14.** The newest is 0.21.
- **Trails lead to the lake, summit and harbour.** The lake now has fishing (Dec 25). The summit and harbour have nothing yet.
- **No map screen, no controller support.** Automatic tests were added Dec 25 by Y2.

---

## The golden rule: take the brains, leave the paint

Every donor **game** below draws with a different renderer than ours. Their graphics code will not work here. Take the rules, numbers and logic.

**The one exception is Three.js itself.** Its own examples use our exact version (0.186) and our renderer (WebGPU), so graphics code from there fits.

---

## Status words

| Status | Meaning |
|---|---|
| FOUND | License checked and code read. Not run. |
| BUILD OK | Compiles in a scratch copy of our real game. Not played. |
| IN GAME | Working in the game, and Chris has seen it |
| DROPPED | Tried or rejected. Keep the line and say why. |

---

## Parts

### G: Graphics and speed

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| G1 | Speed inspector | Three.js: `three/addons/inspector/Inspector.js` | Shows what each frame spends its time on. Built for finding stutters. Nothing to install. | Development only. Do not ship it. Turn on with `?inspect` at the end of the dev address (`game/src/dev/inspector.ts`). | BUILD OK |
| G2 | FSR upscaling | Three.js: `FSR1Node.js`, example `webgpu_upscaling_fsr1` | Draws the game smaller, then sharpens it up. More fps for a small loss in looks. | Compare it with our plain 0.75 resolution setting first | FOUND |
| G3 | Automatic quality | The Wilds: `js/quality.js` | Low, Medium and High, plus an Auto that steps down when fps drops. Lowers resolution first, then shadows. | One small file with no imports. Also ticks the open "Low, medium and high graphics" task. Now in `game/src/core/quality.ts` (presets and the Auto rule) and the Graphics choice in Settings. The presets set our existing Shadows and Resolution settings. | BUILD OK |
| G4 | Fewer draw calls for plants | Ocean Drive: `src/renderer/batched-cull.js` | Skips each hidden plant without needing many small tiles. Our tiles pushed draw calls from about 200 to 340. | Relies on the insides of Three.js 0.186, so an upgrade can break it. Test on one plant type first. | FOUND |
| G5 | Contact shadows | Three.js: `GTAONode.js`, example `webgpu_postprocessing_ao` | Soft dark corners where things touch the ground | Costs speed. High setting only. | FOUND |
| G6 | Sharper sun shadows | Three.js: `CSMShadowNode.js`, example `webgpu_shadowmap_csm` | Crisp shadows up close that still reach far away | Draws shadows several times. Measure it. | FOUND |
| G7 | God rays | Three.js: `GodraysNode.js`, example `webgpu_postprocessing_godrays` | Sunbeams at golden hour, and underwater | High setting only | FOUND |
| G8 | Nanite-style detail | npm: `three-virtual-geometry` 0.1.3 (MIT) | The graphics card picks how much detail to draw. Could allow much heavier rocks. | Very young. Still objects only. Side test only. | FOUND |

### P: Physics

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| P1 | Rapier 0.14 to 0.21 | npm: `@dimforge/rapier3d-compat` (Apache 2.0) | Faster physics, with room for bigger bases | Walking may feel a little different. See the play-check below. | **BUILD OK** |

**What was tested for P1:**
- Our real game compiled and built with 0.21 and **no code changes**
- On an island-sized test world, one physics step went from about 1.8 ms to 0.7 ms, roughly 2.5 times faster. That ran on a cloud computer, not the laptop.
- The "simd" version was no better, so use the plain one

This is headroom, not a big fps jump.

**Play-check for P1:** walk up hills, jump, climb stairs, bump into walls, go through doors, build a floor and stand on it, swim, use the raft, load an old save.

### S: Sound

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| S1 | Sound with direction | Ocean Drive: `src/audio/spatial.js` | Places a sound in the world, and makes far sounds duller. Uses what browsers already have, so no library. | Needs a new `playAt(sound, position)` next to our `play()`. Menu and pickup sounds stay as they are. Now in `game/src/core/audio.ts`. Used by animal and raider deaths, the Hollow fading, and the nightfall wolf howl. | BUILD OK |
| S2 | Footsteps by ground type | Leonida: `src/systems/audio/footstepDriver.ts`. Ocean Drive: `src/audio/footsteps.js` | Sand, grass, rock and wood each sound different | Leonida asks its city what the ground is. We ask our terrain. Now in `game/src/player/footsteps.ts` and `game/src/core/footstepSynth.ts`. Six grounds: grass, dirt (trails), sand, rock, wood, shallow water. | BUILD OK |

### H: Hunting and animals

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| H1 | Seeing and hearing | Popelyshche: `js/entities.js`, functions `makeNoise` and `senseTick` | Sneaking halves how far you are seen. Sprinting is loud. Rain hides you. Animals remember where you were. | Written for zombies, so prey needs longer ranges. Crouch did not exist after all (C only moved you down in cheat flying), so it was added: hold C. Rain already existed. Now in `game/src/enemies/senses.ts` (the ranges) and `game/src/enemies/animals.ts` (look and listen 4 times a second, alert, flee from where it last saw you). | BUILD OK |
| H2 | Bow draw | The Wilds: `js/archery.js` | Hold to draw for up to 0.8 s. A quick shot flies weakly. Also has a hit check that stops arrows skipping past small animals. | Now in `game/src/player/interaction.ts` (the pull), `archery.ts` (path hit check) and `drawPower` in `survival/items.ts`. A full pull is exactly the old click shot. Chris plays it before it counts. | BUILD OK |
| H3 | Hunting jobs | The Wilds: `js/bounties.js` | A notice board that asks for an animal and pays for it | Idea only. Needs Chris's yes and story text. | FOUND |
| H4 | One legendary animal | The Wilds: `js/legends.js` | One great beast with a lair, and a reward for tracking it down | Idea only. Take the rules, not their creatures or names. | FOUND |
| H5 | The dog | The Wilds: `js/companion.js` | Follows, guards, gets knocked down and gets back up | Chris said maybe. Free dog model is in the free parts list. | FOUND |

**Starting numbers from H1:** walking is heard at 3.2 m, sprinting at 7.5 m, sneaking not at all. Full rain cuts sight by 20%.

### D: Scuba diving

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| D1 | Fish schools | Yuka (already in the free parts list). For huge schools, Three.js example `webgpu_compute_birds` | Fish that swim as a group. The Three.js one moves 8,192 at once on the graphics card. | The Three.js one needs WebGPU and has no backup. Start with Yuka. | FOUND |
| D2 | Light ripples on the sea floor | Three.js example `webgpu_backdrop_water` | Moving light patterns on the floor, plus water you can see through | Use this instead of `threejs-caustics` in the free parts list, which needs a rewrite | FOUND |
| D3 | Murky water | Three.js example `webgpu_custom_fog_scattering` | Far things blur as well as fade | Costs speed. Try our own simple blue fog first. | FOUND |
| D4 | Sunbeams from above | Same as G7 | The classic diving look | High setting only | FOUND |
| D5 | Real ripples | Three.js example `webgpu_compute_water` | Rings spread when the bobber lands or you surface | Needs WebGPU, no backup. Fishing already has a simple ripple ring that works, so this is a looks upgrade only. | FOUND |

### K: Hiking and exploring

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| K1 | Places worth finding | The Wilds: `js/pois.js` | Walk within 14 m and it is discovered. A lookout tower reveals what is around it. | Good fit for our empty trail ends. What stands there is Chris's call. | FOUND |
| K2 | A map that fills in | The Wilds: `js/map.js` | Places you have not visited stay blank | Drawn for a much bigger world | FOUND |
| K3 | Seasons | The Wilds: `js/seasons.js` | Spring, summer, autumn and winter change crops, weather and cold | Chris said maybe. Their year is 12 days. | FOUND |

### Y: Under the hood

| ID | Part | Where | What it does for us | Watch out | Status |
|---|---|---|---|---|---|
| Y1 | Xbox controller | The Wilds: `js/gamepad.js` | Sticks, triggers and menu steering | One file with no imports. The backpack cloth needs its own plan. | FOUND |
| Y2 | Automatic tests | npm: `vitest` (MIT) | Checks that items are never lost or doubled. Do this before the inventory rebuild. | Not part of the shipped game. Now in `game/tests/` (run `pnpm test` in `game/`), set up in `game/vitest.config.ts`. | BUILD OK |

### L: Later shelf

Chris put these off. They wait here so we do not search again.

| ID | Part | Where |
|---|---|---|
| L1 | Reload and ammo rules | Dead Signal: `src/weapons/WeaponState.ts` |
| L2 | Bullets with different hits on wood, sand and metal | Leonida: `src/systems/weapons/Hitscan.ts` |
| L3 | Getting in and out of a truck | Leonida: `src/systems/vehicles/PlayerControl.ts` |
| L4 | Driving that sinks in sand and stalls in water | Ocean Drive: `src/vehicles/sim.js` |
| L5 | Smarter pathfinding | navcat (in the parts bin). Our own `trails.ts` already has a path search we could reuse. |
| L6 | Machines that keep working and save | Estrato: `src/server/machines/MachineSim.ts` |

---

## How to transplant a part

1. Chris picks the ID
2. Open the donor repo at the commit listed below and check the license again
3. Copy the smallest useful piece. Rewrite it in TypeScript to fit our code.
4. Put a comment at the top: where it came from, who made it, which license
5. Save the donor's license text in `game/licenses/`
6. Add a line to `CREDITS.md`
7. Run F9 on the laptop before and after. Fail the limit, take it back out.
8. Chris plays it
9. Change the status here and add a line to the log

---

## License rules for a free game

Being free opens a few doors. **It does not open all of them.** Plain-language guide, not legal advice.

| License | Can we use it? |
|---|---|
| CC0 | Yes. No credit needed, but we credit anyway. |
| MIT, BSD, Apache 2.0 | Yes. Keep the license text and the author's name. |
| CC BY | Yes, with credit |
| CC BY-NC, PolyForm Noncommercial | Yes, **because we make no money.** Mark the credit line "FREE ONLY". Ads, sales and maybe donations are off the table while it is in the game. |
| GPL, AGPL | Ask Chris first. We would likely have to publish our whole game's code under the same license. Never mix with FREE ONLY parts. |
| No license at all | **No.** A free game does not change this. Study it, or ask the author. |
| Anyone's characters, brands or ripped game files | Never |

**Message for asking an author.** Only Chris sends it:

> Hi! I'm making a free, non-commercial browser survival game stitched together from open source parts, with full credits. I'd love to use a piece of your project. Would you be open to adding a license like MIT, or giving me permission in writing?

---

## Donor repos

| Name | Repo | Commit | License | Copyright line |
|---|---|---|---|---|
| Three.js | https://github.com/mrdoob/three.js (tag r186) | `9b4a2ac` | MIT | 2010-2026 three.js authors |
| The Wilds | https://github.com/CptNope/Survival-Game | `81469dc` | MIT | 2025 Survival Game |
| Popelyshche | https://github.com/maksimsonik07-max/popelyshche | `53cb243` | MIT | 2026 maksimsonik07-max |
| Ocean Drive | https://github.com/StarKnightt/ocean-drive | `bc9b260` | MIT | 2026 Prasenjit (StarKnightt) |
| Leonida | https://github.com/bridge-mind/leonida | `c09af18` | MIT | 2026 BridgeMind |
| Dead Signal | https://github.com/bridge-mind/claude-opus-5.5-zombies-game | `9805c3e` | MIT | 2026 BridgeMind |
| Estrato | https://github.com/EijunnN/estrato | `5cd494a` | MIT | 2026 EijunnN |

- **Leonida is a GTA fan project.** Take systems only. Never its names, places or characters.
- **Ocean Drive's people are Mixamo characters** with their own terms. Do not take them.

## Do not take from these

| Repo | Why |
|---|---|
| Tanner253/fps (DOGTAG) | No license |
| obecerra3/OpenWorldJS | No license |
| brunosimon/infinite-world | No license |
| stickyfingies/grove | No license |
| AlexSergey/opensa | No license, and it runs Rockstar's game |
| tomo0613/offroadJS_v2 | GPL. Ideas only. |

---

## Adding a new part

Copy this row into the right table and take the next number:

```
| X0 | Part name | Repo: exact file | What it does for us | What could go wrong | FOUND |
```

Rules:
- Name the exact file, not just the repo
- Check the license on the real page. Never guess.
- Add new repos to the donor table with the commit
- Never delete a row. Mark it DROPPED and say why.

---

## Lab log

| Date | What happened |
|---|---|
| Dec 25, 2026 | File started. 26 active parts and 6 on the later shelf. P1 builds with our real game. Nothing transplanted yet. |
| Dec 25, 2026 | Checked by Claude Code against the live game. Added Chris's rule (keep the game, borrow only to improve). Sorted the parts into "obvious first" and "together later". Fixed three facts: the lake has fishing, the crouch key already exists, and rain already exists. |
| Dec 25, 2026 | G1 speed inspector added, dev build only. Open the dev game with `?inspect`, press Escape, click the fps bar at the top right. Costs about 2 fps while on (43.5 off, 41.3 on, busy machine). Checked the player build: none of it is included. Waiting for Chris to see it. |
| Dec 25, 2026 | S1 sound with direction added: `playAt` places a sound in the world. Four sounds use it: animal deaths, raider deaths, the Hollow fading, and the nightfall howl (from the nearest wolf, or far off if none is out). Test with ear meters: a howl 15 m right was 2.3 times louder in the right ear, 15 m left 2.4 times louder in the left; 60 m away was much quieter. No fps change with 20 sounds playing (busy machine, 25 to 38 fps between runs). All other sounds unchanged. Waiting for Chris to hear it. |
| Dec 25, 2026 | S2 footsteps by ground added. Six grounds: grass, dirt on worn trails, sand, rock (also big rocks and the lobby's stone floor), wood (jetty, built floors, logs, crates) and a splash when wading in the sea or lake. Swimming and mid-air make no steps (before, swimming played grass steps). Step timing unchanged: 7 steps in 3 s of walking, as before. Test put the player on each ground: all seven spots named correctly. The ground check costs 0.014 ms twice a second; making the 18 step sounds takes about 75 ms while loading. Steps are a little louder on average than the old grass step. Found on the way: the game counts you as "floating" on the jetty end over deep water (not changed, see open questions). Waiting for Chris to hear it. |
| Dec 25, 2026 | H1 seeing and hearing added. Correction to the earlier check: there was no crouch key, so hold C to crouch was added (half speed, no sprint, eyes 0.45 m lower, softer slower steps). Left Ctrl was left out because Ctrl+W closes the browser tab. Animals now notice you by sight and sound instead of a fixed distance. A deer facing you sees you walking at 24 m (before: 13 m in every direction), standing still at 16 m, crouched and still at 8 m. It cannot see behind itself: it hears you walking at 10 m, stops, turns, and runs if it then sees you (about 0.7 s later). Crouch-walking behind it, it only notices you at 2 m. Sprinting is heard at 18 m. Rain, night and a grazing head all shorten sight. A missed arrow landing near an animal makes it look up; hitting or killing one makes others nearby scatter. Wolves: same 26 m as before when you walk, 13 m crouched. Boars unchanged. Test results all matched the numbers above. Costs nothing measurable (animal update 0.46 ms with or without the senses, 29 animals). Waiting for Chris to play it. |
| Dec 25, 2026 | G3 graphics presets added: Settings has a new Graphics choice of Auto, Low, Medium, High (and Custom if you change Shadows or Resolution by hand). Low = no shadows, 75% resolution. Medium = shadows, 75% resolution. High = shadows, full resolution, the same look as before, and the default, so nothing changes until a player picks. Auto checks fps every 2 s of play: under 30 twice it lowers resolution (down to 60%); if that did not help it turns shadows off; under 20 it acts at once. 50 or more four times in a row and it sharpens back. It remembers where it settled. Found and fixed on the way: the old Shadows checkbox froze the game for about 13 s every time it was clicked (it rebuilt every material). Now shadows fade out and the shadow map stops being drawn, no rebuild: longest frame 40 to 61 ms when switching. Fps on the busy test machine was too noisy to rank the presets (High 34, Medium 43, Low 38 in one run). Waiting for Chris to try it on the laptop. |
| Dec 25, 2026 | Y2 automatic tests added (vitest, dev only, not in the player build). `pnpm test` in `game/` runs 51 checks in under a second, on the real game rules with no browser: the bag, chests (2,000 random stores and takes, totals checked after every one), crafting, building and taking down, fish traps, gardens, dying, the recipe and item lists, animal senses, and graphics Auto on pretend machines. Found two real holes, left as marked known-failing tests until Chris decides: crafting a second stone axe (stack of 1) uses up the stick, sharp stone and rope and gives nothing; crafting rope with a full rope stack (20) uses up the fiber. Any craft whose result does not fit does the same. Also found and fixed in G3 Auto: on a machine where shadows cost a lot, Auto turned shadows off and on every 30 s or so, forever (48 times in 10 minutes). Each return of shadows now waits 4 times longer than the last (3 times in 10 minutes, then about every 14 minutes). Windows note: the config pins the folder's drive letter, because vitest broke when VS Code opened the folder as lowercase c:. |
| Dec 25, 2026 | Crafting hole fixed (Chris said yes). A craft whose result will not fit in the bag is now refused, the ingredients stay, and the backpack says "No room in your bag for this." A full bag still crafts when an ingredient is used up and frees its slot. The two known-failing tests are now normal tests, plus 3 new ones: 54 checks, all pass. Pickups when full still throw away the extra (open question). |
| Dec 25, 2026 | H2 bow draw added (Chris: "your rec", with slower walking). Hold the left button to pull (0.8 s to full), let go to shoot. A full pull is the old click shot (speed 30, damage 26); a quick tap flies at about 40% speed and 30% damage. Right-click lowers the bow and keeps the arrow; the arrow is used only on release. While pulling: walk at 55% speed (measured 4.2 to 2.1 m/s), no sprint, the bow comes back toward the eye with less sway, the view zooms 6 degrees (off with Reduce HUD motion), and a soft string sound plays. Prompt now reads "hold click, pull, let go, shoot" (English and Greek). Also: arrows check hits along their whole path. The rules tick 30 times a second, so an arrow moves 1 m per tick and a shot near the edge of a rabbit could slip past; a new test proves the old check missed and the new one hits. 60 automatic checks pass. Browser test: all of the above measured, fps unchanged. |
