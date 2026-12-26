# Least Concern: Progress Tracker

**Updated:** Dec 25, 2026
**Game build:** 26% (23/90). Planning is counted separately.
**Now:** Dec 25 direction: hunting, fishing, hiking and scuba diving. Borrowed parts from the Frankenstein lab file: the "obvious first" list is done, and H2 bow draw is built.

**Built Dec 25, waiting for Chris to play-check before ticking:** pause menu, holiday Hollow night, supply cases (loot crates), carrots and potatoes, rain (Phase 5 "Weather"), level-up banner, fishing with 10 kinds of fish, fish log page, speed inspector (dev only, `?inspect`), sound with direction, footsteps by ground, hold C to crouch, animals that see and hear, graphics presets (Phase 1 "Low, medium and high graphics"), automatic tests (`pnpm test`), stand-in models from ChatGPT (circuit board, copper wire, scrap metal, berry seeds, fish trap), crafting refuses a craft that will not fit ("No room"), bow draw (hold to pull, let go to shoot). Note: the boxes below are behind the live game; many earlier features are built but not yet ticked.

| Phase | Done | Percent |
|---|---|---|
| Planning | 10/11 | 91% |
| Phase 0: Drop the world into ours | 9/9 | 100% |
| Phase 1: World assets | 10/13 | 77% |
| Phase 1B: Make the island ours (added Dec 21) | 1/6 | 17% |
| Phase 1C: HUD and menus (added Dec 21) | 3/7 | 43% |
| Phase 2: Inventory | 0/10 | 0% |
| Phase 3: Harvesting | 0/6 | 0% |
| Phase 4: Crafting | 0/7 | 0% |
| Phase 5: Survival depth | 0/8 | 0% |
| Phase 6: The resort | 0/5 | 0% |
| Phase 7: Rifle | 0/4 | 0% |
| Phase 8: Truck | 0/4 | 0% |
| Phase 9: Raiders | 0/6 | 0% |
| Phase 10: People and story | 0/5 | 0% |

Percent is finished tasks divided by all tasks. Tick a box only when it works in the game and Chris has seen it.

---

## Planning: 91% (10/11)

### Decisions: 83%

- [x] Pick the base game
- [x] Pick the name
- [x] Set the look
- [x] Set the setting: resort, raiders, no escape
- [x] Settle the raider boat problem
- [ ] Decide solo first or co-op from the start

### Documents: 100%

- [x] Build plan
- [x] Parts list
- [x] Art file
- [x] Story file
- [x] Feature map, tracker, questions, log and guide

## Phase 0: Drop the world into ours: 100% (9/9)

### Our own copy: 100%

- [x] New repo with the original code
- [x] License kept and credits started
- [x] Original author's hosting files removed
- [x] Title changed to Least Concern
- [x] Runs on port 3000

### Speed baseline: 100%

- [x] Speed test with 5 fixed spots
- [x] Measured on the gaming PC
- [x] Measured on the laptop
- [x] Results saved

## Phase 1: World assets: 77% (10/13)

### Groundwork: 100%

- [x] Three.js upgraded and pinned
- [x] Plants split into tiles and only drawn when seen

### New look: 80%

- [x] Held tools and weapons (Dec 25: all 17 tools rebuilt in code to match the world: knapped flint, real wood grain, cord lashing, forged iron, leather grips. Stone sickle added. Old Kenney and Quaternius models no longer used)
- [x] Ground (Dec 24 colour pass: golden dry grass, olive patches, grey stone on slopes and outcrops. Dec 24 texture pass: less repeat, ragged edges, bare earth patches, colour blotches)
- [x] Rocks (Dec 25: four broken boulder shapes with flat faces, real stone photo texture, moss on top, sunk into the ground)
- [x] Bushes, ferns, stumps and logs (Dec 24: bushes now leaf cards, ferns added near trees, both toned down to the ground's colours. Dec 25: old stumps, fallen logs, and chopped trees leave a stump)
- [x] Trees (Dec 24: far trees are bark and textured leaf cards, not cones; near and far trees share one graded look. Dec 25: rebuilt in code from photo bark and leaves)
- [x] Trails (Dec 25: dirt footpaths from the landing to the lake, summit and harbour cove, with marker posts)
- [ ] Water and beach
- [ ] Sky and time of day (golden-hour pass done Dec 24; laptop F9 still to run)
- [x] Building pieces (plank-grain wood texture; shapes unchanged. Sons of the Forest style still a later wish)
- [x] Grass, if it passes (Dec 24: grass tufts in the ground's colour, beach grass, lake reeds, wind sway. Laptop speed still to check)

### Settings: 0%

- [ ] Low, medium and high graphics (Dec 25: built. Settings has Auto, Low, Medium, High. Waiting for Chris to see it)

## Phase 1B: Make the island ours: 17% (1/6)

Added by Chris, Dec 21. The base island is the original author's. This makes it ours. Placement of the resort is Phase 6, not here.

- [ ] Walk the island and list what to keep, change or drop
- [x] Reshape terrain and coast so it is not the original map (Dec 24: inland hills and knolls; coast no longer round, six coves incl. resort bay and far-side harbour, shallow lake, rocky shore stretches with boulders)
- [ ] Landmarks: a few memorable places that are ours
- [ ] Trails and a sense of place (beach, forest, lake, highlands)
- [ ] Reuse our own world work from Chris's other projects, as parts only
- [ ] Same island still passes the speed limit

## Phase 1C: HUD and menus: 43% (3/7)

Added by Chris, Dec 21. The current HUD and menus are the original's and need to be much better. Look only. No new systems.

- [ ] Audit the current HUD and menus, with screenshots
- [x] Pick a look: type, colors, icons, spacing
- [x] Vitals (health, hunger, thirst, energy)
- [x] Hotbar, compass and prompts (HUD v3 rings layout, Dec 24)
- [ ] Title, pause and settings menus (Dec 25: title screen and story intro rebuilt in a cinematic style; intro expanded with the player's father and the island's isolation. Pause and settings still the old look)
- [ ] Works at laptop size and on a big monitor
- [ ] No fps loss

## Phase 2: Inventory: 0% (0/10)

### Rules: 0%

- [ ] Real slots and stacks
- [ ] Split, merge and swap
- [ ] Tool wear and repair
- [ ] Armor slots
- [ ] Full bag drops items on the ground
- [ ] Tests written (Dec 25: 60 automatic checks of today's bag, chests, crafting and bow. The inventory rebuild will need its own)

### Screens: 0%

- [x] M raises the hunting resort’s folded visitor map, with walking routes and guest activities.
- [ ] Map is 75% of the page, directory 25%, eight stops, wildlife drawing (Chris to see)
- [ ] North Cove sea fishing spot and sign (Chris to see)
- [ ] Highland Rock Shelter with its trail marker (Chris to see)
- [ ] Lake Fork signpost, second post where the summit and harbour trails part, Lakeside fishing sign (Chris to see)
- [ ] Old Harbour sign, gulls over the harbour, heron at the lake (Chris to see)
- [ ] Plastic bottles and tin cans wash up on the beach, two by where you wake up; a tin can boils water like a pot (Chris to see)
- [ ] Fires burn wood and cook over time: E opens the fire (wood, a pot place, 3 cooking stacks, a ready side); a fire with no wood goes out and stops keeping wolves away (Chris to see)
- [ ] A few more small rocks (60) and shrubs (70) across the island (Chris to see, and check speed on the laptop)
- [ ] Caught bluegill, flounder and northern pike are held up with real models (Chris to see)
- [ ] Boat landing uses real models: the dock and the grey cabin replace the box jetty and shed (radio table inside) (Chris to see)
- [ ] The landing becomes a dock village: one boardwalk at cabin-floor height from bank to bank, four cabins side by side against it (green, grey with the radio, the fisherman's house, green), the main dock out to the fisherman's office, a fish market deck with two cabanas (stall, cooking corner, table, drying rack), ramps to the beach both sides; you can walk into the grey cabin now (Chris to see)
- [ ] The fisherman is active: fishes by his office at the end of the dock under a cabana, walks or jogs to cook at the market, mind the stall, or go home to his bench, turns and talks with his hands when you walk up, stops for you in his way (Chris to see)

- [ ] Cloth still works as the main screen
- [ ] Hotbar the player sets
- [ ] Chest uses the same rules
- [ ] Old saves still load

## Phase 3: Harvesting: 0% (0/6)

### Gathering: 0%

- [ ] Resources on every hit
- [ ] Right tool matters
- [ ] Tool tiers
- [ ] Iron ore and coal
- [ ] Trees and rocks grow back

### Feel: 0%

- [ ] Chips, shake and falling trees

## Phase 4: Crafting: 0% (0/7)

### By hand: 0%

- [ ] Show every possible craft
- [ ] One-click recipe fill
- [ ] Craft several at once

### Benches: 0%

- [ ] Workbench
- [ ] Furnace with fuel
- [ ] Tanning rack
- [ ] Work continues over time and saves

## Phase 5: Survival depth: 0% (0/8)

### Depth: 0%

- [ ] Real sounds (Dec 25: sounds now come from a direction, and footsteps change with the ground. Still made in code, not recorded)
- [ ] Weather
- [ ] Warmth and clothing
- [ ] Cook pot, garden and fishing (Dec 25: rod fishing with bites and 10 kinds of fish, and a fish log. Waiting for Chris to play it)
- [ ] Building upgrades
- [ ] Animals walk around bases

### The big check: 0%

- [ ] Chris plays a full in-game week
- [ ] Laptop still passes

## Phase 6: The resort: 0% (0/5)

**Dec 26, 2026 (reference milestone only):** Chris approved the original coastal resort visual direction. See [LEAST_CONCERN_RESORT_MASTER_REFERENCE.md](./LEAST_CONCERN_RESORT_MASTER_REFERENCE.md). The concept is documented; no Phase 6 in-game checklist item is complete or counted yet.

### Home: 0%

- [ ] Site picked and leveled
- [ ] Lodge in place, damaged
- [ ] Cabin and shed
- [ ] Repair with normal building pieces
- [ ] Beds, storage and benches work inside

## Phase 7: Rifle: 0% (0/4)

### Shooting: 0%

- [ ] Rifle and ammo
- [ ] Hits stop at walls and hills
- [ ] Reload, recoil and sound
- [ ] Gun bench

## Phase 8: Truck: 0% (0/4)

### Driving: 0%

- [ ] Model measured while parked
- [ ] Dirt road loop
- [ ] Get in, drive and get out
- [ ] Position saves

## Phase 9: Raiders: 0% (0/6)

### Camp: 0%

- [ ] One camp that is fun
- [ ] Loot and claiming
- [ ] Three more camps

### Scouts: 0%

- [ ] Raiders roam on foot
- [ ] They react to noise
- [ ] They take cover, miss and cannot see through things

## Phase 10: People and story: 0% (0/5)

### People: 0%

- [ ] Three survivors at the resort
- [ ] Conversations

### Story: 0%

- [ ] Clues in the world
- [ ] The reveal
- [ ] The ending
