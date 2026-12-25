# GLB Model Prompts

Paste a section into ChatGPT. Save each file with the exact name shown into `assets-library/leastconcern/`. Claude Code then shrinks it and puts it in the game.

**Updated:** Dec 25, 2026

**In the game:** deer, rabbit, wolf, chicken, raider_a, the arrival lobby, and the stone and iron axe, knife and pickaxe.

---

## Rules for every file

- Binary .glb, metres, Y up, base sitting on y = 0, centred
- Real scale: doors about 2.1 m tall, one floor about 3 m, people about 1.75 m
- One material and one texture per model, 2048 px or smaller (1024 for small props)
- Small props under 2,000 triangles, big props under 3,000, buildings under 10,000, characters under 15,000
- Anything the island has hundreds of (trees, bushes, rocks) needs two versions: a near one and a far one. See the budget under World models.
- Weathered by sun and salt. No logos, brand names or readable text.
- Nothing futuristic

---

## 1. Raiders (APPROVED characters)

Who: modern scavengers and pirates on a remote island, less than a year after the world went quiet. Ordinary people, not soldiers or movie pirates. Worn, mismatched, practical clothes: work boots, cargo pants, jackets, hoodies, rain gear, bandanas or face cloths, backpacks. Sun- and salt-worn. Tone: calm, real, a little off. Do not use any real person's face.

All four on ONE shared humanoid skeleton:

1. raider_a.glb - male, lean, hood and face cloth (DONE, in the game)
2. raider_b.glb - male, heavier build, cap and rain jacket
3. raider_c.glb - female, bandana, layered jacket, backpack
4. raider_d.glb - male, older, beard, worn work clothes

Animations in every file, same names, all in place (no root motion):

- Idle (loop)
- Walking (loop)
- Running (loop)
- Attack (one swing, about 0.8 s)
- Hit (flinch, about 0.4 s)
- Death (fall, ends lying still)

Character rules:

- Rigged and skinned
- About 1.75 m tall, varying a little per model
- Faces +Z, feet touch y = 0
- No props baked into the hands. Leave the right hand free for a weapon added later.

---

## 2. World models

### A. Nature

Received but not in the game yet: lc-coastal-pine-wind, lc-coastal-oak-wind, lc-coastal-shrub-wind, lc-coastal-rock-01, lc-coastal-boulder-01, lc-stone-pickup-01. They are too heavy for how many the island has: the whole island today is about 627,000 triangles, and the pine alone is 20,800 a tree (1,100 trees would be about 23 million).

Budget for nature, per file (the island has about 1,100 trees, 380 bushes and 660 rocks):

| Thing | Near version (close up, a dozen at once) | Far version (everywhere else) |
|---|---|---|
| Tree (pine, oak or olive) | under 2,000 triangles | under 400 triangles |
| Bush / shrub | under 400 triangles | under 150 triangles |
| Rock or boulder | under 400 triangles | the same file |

Name them with -near and -far, for example lc-coastal-pine-near.glb and lc-coastal-pine-far.glb. The far one must have the same outline and colours as the near one, so the swap does not show. Leaf cards should be fewer and bigger in the far one. No wind animation is needed: the game sways the leaves itself.

1. lc-olive-tree.glb - only if the olive stays (see open questions)
2. lc-stump.glb - old cut stump
3. lc-fallen-log.glb - about 4 m long
4. lc-cave-mouth.glb - rock crescent around a dark opening, about 6 m wide

### B. Coast and landing

5. lc-jetty-section.glb - wooden dock piece, 3 m long, repeats end to end
6. lc-landing-shed.glb - small wooden boat shed
7. lc-junk-pile.glb - washed-up crates, barrels, rope, plastic
8. lc-trail-post.glb - weathered wooden marker with a faded paint band

### C. Camp and crafting stations

9. lc-campfire.glb - stone ring and logs (the game adds the flames)
10. lc-tarp-shelter.glb
11. lc-workbench.glb
12. lc-chest.glb
13. lc-bed.glb
14. lc-drying-rack.glb
15. lc-forge.glb
16. lc-garden-plot.glb
17. lc-fish-trap.glb
18. lc-barricade.glb
19. lc-electronics-bench.glb
20. lc-radio.glb - old marine radio set

### D. Building pieces

Sizes must be exact so they snap together.

21. lc-foundation.glb - 3 m x 3 m
22. lc-wall.glb - 3 m wide x 2.6 m tall
23. lc-wall-door.glb - same size, with a doorway
24. lc-wall-window.glb - same size, with a window
25. lc-roof.glb - covers 3 m x 3 m
26. lc-floor.glb - 3 m x 3 m
27. lc-stairs.glb - fits 3 m x 3 m, rises 2.6 m

Left out on purpose: grass, ferns and reeds (cheap flat cards already work), and the supply boat (it never comes).

---

## 3. The resort (Phase 6, art prep only)

Chris's direction (Dec 25, 2026): a luxury tropical family resort, not a cabin camp. Placement and building count are not decided yet.

What it is: a high-end family resort on a remote tropical island, owned and run by a big international hotel company. It cost many millions to build. Think 5-star family holiday: open-air lobby, big pools, beach villas, kids' club, restaurants and bars. It was built to run itself because help was far away: off-grid, with solar panels and a solar water pump.

Less than a year ago the world went quiet and nobody came. Guests and staff are stranded. It is still beautiful and expensive-looking, but no one has kept it up: pools turning green, leaves and sand on the walkways, faded cushions, overgrown gardens, some storm damage. It should feel like paradise left on pause, not a ruin.

Look:

- Modern tropical luxury: dark hardwood, white render walls, natural stone, tall timber or thatch roofs, big glass doors, open sides
- Palms, frangipani and bougainvillea in planters and gardens
- Bright, warm and inviting colours, faded slightly by sun and salt
- The company is fictional: no logos, brand names or readable text
- No barricades or weapons
- Outside only for now: doors and windows closed or dark inside
- Keep forms modular so pieces can repeat

### Guest side

1. lc-resort-lobby.glb - open-air arrival pavilion, tall roof (DONE: "arrival lobby.glb", in the game inland from the boat landing)
2. lc-resort-restaurant.glb - main restaurant with an ocean terrace
3. lc-beach-bar.glb - thatched bar near the sand
4. lc-main-pool.glb - big free-form pool with a swim-up bar
5. lc-kids-pool.glb - shallow pool with a small slide
6. lc-family-suites.glb - 2-3 storey block of family rooms with balconies (repeats)
7. lc-beach-villa.glb - private villa with a plunge pool
8. lc-overwater-bungalow.glb - on stilts over the lagoon
9. lc-overwater-walkway.glb - 3 m timber walkway on stilts
10. lc-spa.glb - small calm spa pavilion
11. lc-kids-club.glb - bright play building and playground
12. lc-cabana.glb - poolside cabana with curtains
13. lc-sun-lounger.glb - lounger with a faded cushion
14. lc-beach-umbrella.glb - thatched or fabric parasol
15. lc-garden-path.glb - 3 m stone path piece with lights
16. lc-planter-palm.glb - stone planter with a palm

### Service yard

Behind the scenes, hidden by walls and plants.

17. lc-solar-array.glb - rows of solar panels
18. lc-water-plant.glb - tanks, pipes and the solar water pump
19. lc-generator-house.glb - small power building (skip if the generator is cut, see open questions)
20. lc-maintenance-workshop.glb - tool shop with a roll-up door
21. lc-boat-house.glb - for the resort's boats
22. lc-fuel-store.glb - locked fuel shed with drums
23. lc-warehouse.glb - storage with a loading door
24. lc-staff-housing.glb - plain staff accommodation block

### Old tuna cannery

On the far side of the island, separate from the resort. Closed long before the resort was built, with a small abandoned fishing village around it. This part stays rough and rusted, a contrast with the resort.

25. lc-cannery-hall.glb - big rusted corrugated-metal building
26. lc-cannery-machine.glb - rusted processing machine
27. lc-cannery-dock.glb - old concrete and timber dock
28. lc-village-house.glb - small abandoned fisher's house

---

## Open questions

- Does the whole island become tropical (palms instead of pine and oak), or stay temperate with a tropical-style resort?
- Generator house or solar only?
- Are the three survivors (maintenance worker, cook, the guest who counts the days) approved? If so, they get a character section here.
