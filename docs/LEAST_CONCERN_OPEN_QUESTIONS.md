# Least Concern: Open Questions

**Updated:** Dec 21, 2026

## Answer first

1. **Solo first, or co-op from the start?** Forge says solo first. The base game is single-player, and co-op means rebuilding how saves, enemies and building work. Needed before Phase 2.

2. **Where do Phase 1B (our island) and 1C (HUD) go?** Forge lean: after Phase 1 world assets, since the look of the world sets the look of the HUD. Chris can move 1C earlier if the HUD is the thing bothering him most.
3. **Which parts from Chris's other repos are wanted?** Project Baja world features and anything done on Zombie Siege, Salvage Road and the others. Parts only, never whole games. Chris to point at them.

## Can wait

| Question | Forge's lean | Needed by |
|---|---|---|
| How is the resort so worn after less than a year? | It was already old and half closed, then a storm hit | Phase 6 |
| Why have animals changed so fast? | The sickness reached them too | Phase 5 |
| What stops a raft or a long swim? | No rafts. Cold and energy turn you back. | Phase 5 |
| Where are the raiders' boats? | Dropped off in the dark, then the boat leaves | Phase 9 |
| Is the Stillback the night enemy? | Yes | Phase 5 |
| Where does the resort sit? | On the gentle hillside above the starting beach | Phase 6 |
| How big is the resort? | One lodge, one cabin, one shed | Phase 6 |
| Do the three survivors work for the story? | Yes, keep it to three | Phase 10 |
| Why is the resort empty until the survivors show up? | They hid in the hills until the lights came back on | Phase 10 |
| How did the player's father die? | Open; his identity was decided by Chris on Dec 25, 2026 | Phase 10 |
| What is the AI called? | Nothing at first. People call it "the system." | Phase 10 |
| Free, paid, or both? | Decide after the Phase 5 check | Before launch |
| Is the name clear to use? | Do a real trademark check before spending money | Before launch |

## Can only be answered by testing

- How much room does the laptop really have?
- Does Zombie Siege's gun fit this game?
- Does the El Cajon still drive well at this game's physics speed?
- Is the El Cajon model too heavy?

## Closed

| Question | Answer | Date |
|---|---|---|
| Unity or browser? | Browser | Dec 21, 2026 |
| Build from scratch? | No. Built on Island Survival (MIT). | Dec 21, 2026 |
| Shooter first or survival first? | Survival first | Dec 21, 2026 |
| Name? | Least Concern | Dec 21, 2026 |
| Look? | Semi-realistic, one island in three moods | Dec 21, 2026 |
| Can the player escape? | Not in the first game. Expansions can add travel. | Dec 21, 2026 |
| Where is home? | The old resort | Dec 21, 2026 |
| Who are the human enemies? | Raiders from outside | Dec 21, 2026 |
| Is the island a wildlife reserve for people? | No. Rejected. | Dec 21, 2026 |
| Does the AI know what it did? | No. Its memory broke right before it acted. | Dec 21, 2026 |
| What does the title mean? | The islanders are the least concern of a much bigger disaster | Dec 21, 2026 |
| Why not steal a raider boat? | The player never sees one | Dec 21, 2026 |
| What is the ending? | No hard ending. The resort becomes a real home and the first news arrives. | Dec 21, 2026 |
| Who was the player's family member? | Their father, who was on vacation with them at the resort. | Dec 25, 2026 |

## Added Dec 22, 2026 (Chris's wishes, not approved to build yet)

| Question | Status | Needed by |
|---|---|---|
| Bed as spawn point: once the player has set up, they can place a bed and respawn there instead of the beach. | Wish, from Chris | Phase 2 or later (check the build phase) |
| Building style: Sons of the Forest style (place a blueprint, add logs, it builds up piece by piece). Keep this in mind when choosing the Phase 1 building pieces and the later build system. | Wish, from Chris | Before Phase 1 step 9 (building pieces) |
| Where do the club, bow, knife and torch models come from? | Answered Dec 22: Quaternius (CC0) for knife, torch, bow. Club is code-made. | Done |
| The club is still code-made. Make a real one in Meshy (check Meshy's terms for his plan)? | Open | Any time |
| The Quaternius knife is a combat-knife shape (serrated), recolored stone gray. Keep it or find a flint knife? | Open | Any time |
| The Quaternius bow is a fancy recurve, not a rough survival bow. Keep it? | Open | Any time |
| Arrow and shield are still code-made boxes. Replace them too? | Open | Any time |
| The Kenney axe head is dark steel, but the item is a "stone axe". Recolor it gray stone, rename it, or keep it? | Open | Any time |

## Map wishes from Chris (Dec 22, 2026), wishes only, not approved to build
- Trails carved into the island (paths between places).
- A small dock on the coast.
- A small airstrip.
Open: where each goes, and whether the dock and airstrip fit the approved story. Ask before building. Trails could be done in the ground shader (a path texture) without new models.

## Coast fix list (Dec 22, 2026), for Phase 1B, circle back later
- A flat dark grey angular shape sits on the water near the shore (the ground mesh edge showing through the sea). Needs fixing.
- The sand is now too bright orange. Tone it down.
- The sea itself looks flat and plain.
- Plus the dock and airstrip wishes above.

## Revisit later (Dec 22, 2026)
- Bushes are chunky green lumps up close. Chris said it works for now. Improve later (leaf cards or a real model). Done Dec 24: leaf cards.

## Fishing (Dec 22, 2026), wish only
Chris plans fishing later. The island now has a wading limit (waist-deep water) so players cannot walk out to sea. Fishing needs a spot to cast from (shore or the dock wish). Not approved to build yet.

## HUD rings (Dec 24, 2026)
The picked HUD mockup shows five rings including a thermometer. The game has no temperature stat. Use Energy as the fifth ring, or drop to four? Also: show exact numbers on the rings, or only when low?
Built Dec 24 with a default: four rings (health, food, water, energy), number only when low. Chris to confirm. Also open: the mockup's bottom-left diamonds (fire, backpack, map) have no matching screens yet, so they were left out. The intention line still fades after a few seconds; should it stay on screen like the mockup?

- **Old saves after the Dec 24 ground reshape:** buildings in saves made before the reshape may float or sink a little inland. Options: ignore (dev saves only), or snap saved buildings to the new ground on load. Waiting for Chris.
- **Old saves after the Dec 24 island reshape (coast, coves, lake):** bigger change than the hills. Saved buildings, player spot and removed trees or rocks may be in the wrong place. Simplest: start a new game. Waiting for Chris.
- **Shore boulders:** scenery only for now. Should they be mineable for stone?
- **Harbour mouth (north-west cove):** is it wide enough for boats later, once the fishing village is approved to build?
- **Dirt paths (Dec 24):** ground texture step 2 is done without paths. Where should worn trails go (for example beach to lake, landing to the high ground)? Answered Dec 25: trails built from the landing to the lake, summit and harbour cove.
- **Trail ends (Dec 25):** the trails lead to the lake, the summit and the harbour cove, but nothing is there yet. What goes at each end (a lookout, a fishing spot, the village)? Buildings wait for approval or Phase 6.
- **Trail names and signs (Dec 25):** posts are plain with a faded red band, no words. Should trails have names or signposts? Needs approved story text.
- **Stumps and logs (Dec 25):** scenery only. Should old logs and stumps give wood when chopped? Should chopped-tree stumps ever rot away?
- **Trails and dead wood speed (Dec 25):** about 0.2 s more load time and a few more draw calls. Check on the laptop.
- **Old tool models (Dec 25):** the Kenney axe and Quaternius knife, torch and bow files are no longer used. Delete them from the repo, or keep them for later?
- **Sickle balance (Dec 25):** the sickle gives more fiber and berries from bushes and a 0.7 herb chance, damage 12. Too generous? Try it in game.
- **Intro extras (Dec 25):** should the intro have music or a sound per line, and a title card at the end before play? Should the pause and settings menus get the same cinematic look next?
- **Greek intro (Dec 25):** translated the new intro and subtitle instead of showing the original shipwreck story. Translation should be reviewed by a Greek speaker.
- **Supply boat timing (Dec 25):** the intro says boats stopped coming during the isolation, but Chapter One has the player wait for a supply boat on day 3. Decide how that scheduled boat fits the earlier stoppage.
- **Grass through floors (Dec 24):** new grass tufts can poke through player-built floors and foundations. Hide grass under buildings when they are placed, or leave it? Waiting for Chris.
- **Plant density (Dec 24):** grass is patchy clumps, not a full lawn, to stay fast. More or less? Check on the laptop first.
- **Tree leaf density (Dec 25):** far pines are a little thin and see-through at a distance. Add more leaf cards (costs speed) or leave it? Check on the laptop first.
- **Rock detail (Dec 25):** rocks now have about four times the triangles. If the laptop slows down near rocky areas, lower the rock detail in vegetation.ts first.
- **Found items (Dec 25):** Chris decided crafted things look hand-made and found things look factory-made. Nothing can be found yet. When loot crates or raider drops come, which factory models go where? Ready: recurve bow, sport and turkey-killer arrows, trident spear, modern fishing rod, flashlight. They need their own item names so the game can tell them apart from the crafted ones.
- **Night guard (Dec 25):** his name, his story, and how he joins the group in Phase 10. He needs his own model (a resort security guard, rigged with the same clips as the raider: Idle and Walking at least). Should he be solid (a collider) instead of walk-through?
- **Pause menu (Dec 25):** built with the title-screen look. New words in it ("Save and load", "Mods", "Coming soon", the control group names) are English only for now; Greek needs a translation. Should the Developer controls group be hidden in the public build?
- **Holiday Hollow Ones (Dec 25), Chris's idea, after the pause menu:** copy the Hollow Ones night into two. One copy runs every year on Halloween and Day of the Dead, and during any spooky event added later. Conflict to note: the story file lists the Hollow Ones under "Do not use"; Chris's word now wins, but the story file should be updated. Questions: exact dates (Oct 31 only, or Oct 31 to Nov 2), and the player's real clock or the in-game day?
- **Story scenes from Hollow parts (Dec 25), Chris's idea, not built:** the second copy is a toolkit for slightly creepy story moments ("hair standing up, not freaked out"). First idea: the player sees their dad again around day 100. Needs approved story text: what the player sees, where, how long, and whether it is real, a dream or a fever.
- **Chris's sort, Dec 25.** YES, build now: holiday Hollow night (real calendar), loot crates with factory-made gear, carrots and potatoes, rain, a bigger level-up moment. MAYBE: dog companion, seeing dad around day 100, fishing, seasons, real mods (later). FAR LATER: guns, co-op, talking to characters, smarter pathfinding.
- **Story idea, Chris, Dec 25 (not built, story file not changed yet):** the dog was your father's. The trip becomes a hunting and fishing island resort instead of a plain vacation resort, which also explains the bows, rods and guns. This changes the intro's first line and the story file. Needs Chris's final wording before the intro text changes.
- **Supply cases (Dec 25):** 10 cases, refill every 4 days, recurve bow about 1 in 20 rolls. More or fewer cases? Should an opened case look different (lid open, darker)? Should the flashlight be the next found item (needs a held light)?
- **Backpack cloth top-left slot (Dec 25):** the torch and the recurve bow both hang half off the cloth's top-left edge. Fix the slot layout?
- **Rain (Dec 25):** 3 days in 10, showers of 2 to 4 minutes, wet drains a little energy. More or less rain? Should trees give a little shelter? Should rain later fill water containers or help crops grow?
- **Level-up banner (Dec 25):** gold banner and chime for levels and skills. Should max level (10) get its own special line? Want a real recorded chime instead of the placeholder?
- **Fishing (Dec 25):** the fish log is now a journal page (done). Should different baits or rods change which fish bite? Should bigger fish fight back (a reeling meter) instead of one strike?
- **Jetty end over deep water (Dec 25), found while testing footsteps, not changed:** the game counts you as "floating" when deep water is under you, even when you stand on the jetty. So on the far end of the jetty you walk at swimming speed and cannot sprint. Fix it so standing on the jetty is always walking?
- **Footstep sounds (Dec 25):** six grounds now, made in code. A little louder on average than the old grass step. Too loud, too quiet, or any ground that sounds wrong? Real recordings can replace any of them later (drop in `step_sand.ogg` and so on).
- **Seeing and hearing (Dec 25):** animals now notice you by sight and sound, and C crouches. Is hunting too hard or too easy now? A deer facing you sees you walking at 24 m (it was 13 m). Want a small sneak meter on screen that shows how visible you are, like big hunting games have?
- **Crouch in Greek (Dec 25):** the controls list in the pause menu shows "C (hold) Crouch" in English only. The Greek list is also missing K, F4 and the backtick rows. Translate when the Greek pass happens.
- **Graphics presets (Dec 25, answered Dec 26):** new players now start on Auto, at a level guessed from their graphics chip (gaming card: 100% with shadows; built-in chip: 85% with shadows; phone, software or old Intel: 70%, no shadows). Players who already chose keep their choice. Still open: Auto only steps in under 30 fps. Is 30 the right line? And are the three starting levels right once friends test?
- **Picking things up when full (Dec 25):** picking up past a full stack or a full bag throws away the extra (berries past 20). Crafting no longer does this (fixed Dec 25, Chris said yes). Fix pickups the same way (leave the extra on the ground), or wait for the inventory rebuild?
- **Bow draw feel (Dec 25):** a full pull takes 0.8 s and you walk at about half speed while pulling. Too slow, too fast, or right? Should a pull held too long start to shake (most hunting games do), or stay steady?
- **Gun and arm models waiting (Dec 25):** five files sit in assets-library/leastconcern, not committed: arms, handgun, heavygun, hunting rifle, hunting rifle clean. Guns are on the "far later" list. Commit them to the repo now, or keep them off GitHub until guns are built?
- **Lake Fork is not a fork yet (Dec 26):** on this island the summit and harbour trails leave the lake on one shared path and only part about 20 m below the summit. Lake Fork's post names both ways (same arrow direction), and a second post stands at the real split. Keep it like this, or re-route the harbour trail so it leaves the lake on its own path? Re-routing moves a trail on every save.
- **Heron size (Dec 26):** the placeholder heron is about 1.9 m tall, a little over life size, so it shows over the lake reeds. Keep, or go life size once there is a real model?
- **Wildlife drawing (Dec 26):** CREDITS.md lists game/public/assets/resort-wildlife.png as made for the game and supplied by Chris. Who or what made it, to note there?
- **The fisherman (Dec 26):** Chris put a fisherman on the landing dock. He fishes, walks about and talks with his hands when you come up, but he says no words, and has no name or story; the story file does not mention him. Who is he (a resort worker who stayed, like the night guard, or someone who comes by boat)? Should E near him say something?
- **Gun and arms originals (Dec 26):** the other Meshy originals were committed like the earlier ones. The five gun and arms files (arms, handgun, heavygun, hunting rifle, hunting rifle clean: 32 to 57 MB each) are still not on GitHub. Guns are on the far-later list. Commit them, or keep them off GitHub until guns are built? (GitHub warns over 50 MB and refuses over 100 MB.)
- **Closed (Dec 26): the grey cabin's doorway was too high.** Chris asked for every cabin floor to be at dock height against one boardwalk; the door now opens straight onto the boardwalk, and you can walk in to the radio table.
- **The dock village (Dec 26):** built on Chris's word ahead of Phase 6 (the resort phase): four cabins, the fish market, the office. Only the grey cabin and the fisherman's house can be walked into; the two green cabins have shut doors (part of the model). Who lived in the green cabins, and should any of the market do something (sell, trade, cook) later? For now it is all scenery.

## Resort design reference — Dec 26, 2026

- **Closed:** resort setting/visual direction — fictional coastal Pacific Northwest resort inspired by, but distinctly different from, the research precedent; Chris approved the original concept image.
- **Open, needed before Phase 6 construction:** fictional resort name, precise siting and footprint on the existing island, final cabin count, floor-plan/room adjacency, approved blockout and damaged/restored visual states. Concept proportions are design references, not final measurements. The previous one-lodge/one-cabin/one-shed playable scope remains the phase baseline unless Chris explicitly expands it.
