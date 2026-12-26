# Least Concern: Meshy model list

Date: Dec 26, 2026. Written for the chat that makes Meshy models and adds them to the repo. Claude Code puts them into the game.

## How this list works

1. Pick a row marked **To make**. Do them in priority order, top to bottom.
2. Make it in Meshy with the prompt given. Use the style line below in front of every prompt.
3. Save the GLB to `assets-library/leastconcern/meshy-incoming/` with the exact file name in the row.
4. Change the row's status to **Made** and fill in the Notes column: triangle count, file size, the date, which Meshy plan made it, and anything that came out wrong.
5. Do not edit anything in `game/` or `CREDITS.md`. Claude Code copies the file into the game, fits it to the current placeholder, checks the speed, writes the credit, and marks the row **In game**.

Statuses: **To make**, **Made**, **In game**, **Redo** (Notes says why).

## Future resort art reference (not a new queue)

Chris approved the coastal resort concept on Dec 26, 2026. See [LEAST_CONCERN_RESORT_MASTER_REFERENCE.md](./LEAST_CONCERN_RESORT_MASTER_REFERENCE.md). It is a future architectural reference, not a GLB or permission to add resort rows now. Keep existing priorities, file naming, metre scale, +Y up, +Z forward, texture/triangle limits and the individual approval workflow. Build the resort shell from a modular dimensioned blockout rather than a single opaque Meshy mesh; use Meshy for individually approved modular props. Chris downloads/integrates the generated models under the existing workflow. No game code or CREDITS changes here.

## Rules for every model

- **Style line (put this in front of every prompt):** "Semi-realistic game asset for a grounded survival game on a temperate coastal island. Real-world proportions, weathered natural materials, muted natural colours, clean readable shape. No logos, no text, no cartoon, no low-poly faceting, no neon."
- **File type:** GLB, with textures packed inside.
- **Size:** in metres, at the size given in the row. Up is +Y. The model's base sits at Y = 0, centred in X and Z.
- **Facing:** the front faces +Z. Animals and fish have their head toward +Z.
- **Triangles:** at or under the budget in the row. When Meshy goes over, use its remesh option to bring it down.
- **Textures:** colour texture at 1024 px at most; small props at 512 px. No glow maps.
- **Rigging:** none, unless the row asks for it. The game moves birds and fish in code.
- **One object per file.** No ground plane, base, or backdrop.
- **Not allowed:** brand names, readable writing (the game paints sign text itself), guns, anything from another game.

## Priority 1: Fish (the fishing loop)

All ten fish already exist in the game as simple shape placeholders. One model each, with the body straight, the mouth closed, and the fins relaxed. Budget 2,000 triangles each. The game scales each catch by its weight, so make each at the length given.

| Status | File name | Fish | Length | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-fish-bluegill.glb | Bluegill (lake) | 0.20 m | "A bluegill sunfish, round flat body, olive back with faint vertical bars, orange-yellow belly, dark ear flap spot, side view pose, body straight." | |
| To make | lc-fish-rainbow-trout.glb | Rainbow trout (lake) | 0.45 m | "A rainbow trout, slim body, olive-green back with small black spots, pink-red stripe along the side, silver belly, body straight." | |
| To make | lc-fish-largemouth-bass.glb | Largemouth bass (lake) | 0.45 m | "A largemouth bass, deep green body with a dark broken stripe along the side, white belly, large mouth closed, body straight." | |
| To make | lc-fish-catfish.glb | Catfish (lake) | 0.60 m | "A channel catfish, smooth scaleless grey-brown skin, flat wide head with long whiskers, forked tail, body straight." | |
| To make | lc-fish-northern-pike.glb | Northern pike (lake, rare) | 0.80 m | "A northern pike, long torpedo body, dark green with rows of pale oval spots, long flat duck-bill snout, body straight." | |
| To make | lc-fish-mackerel.glb | Mackerel (sea) | 0.35 m | "An Atlantic mackerel, slim streamlined body, blue-green back with dark wavy stripes, silver-white belly, small finlets near the tail." | |
| To make | lc-fish-red-snapper.glb | Red snapper (sea) | 0.60 m | "A red snapper, deep pinkish-red body fading to pale belly, spiny dorsal fin, red eye, body straight." | |
| To make | lc-fish-flounder.glb | Flounder (sea) | 0.45 m | "A flounder, flat oval body lying on its side, both eyes on the upper side, mottled brown sandy top with pale spots, fins around the whole edge." | Lies flat: base is its white underside. |
| To make | lc-fish-sea-bass.glb | Sea bass (sea) | 0.55 m | "A European sea bass, silver-grey body with darker back, spiny dorsal fin, large scales, body straight." | |
| To make | lc-fish-yellowfin-tuna.glb | Yellowfin tuna (sea, rare) | 1.20 m | "A yellowfin tuna, thick torpedo body, dark blue back, silver sides with a yellow stripe, long yellow dorsal and anal fins, yellow finlets." | Budget 3,000. |

## Priority 2: Fish as food

These are inventory and crafting-tarp items. They already exist in the game but have no real model yet. Budget 800 triangles, 512 px texture.

| Status | File name | Item | Size | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-fish-raw.glb | Raw fish fillet | 0.25 m long | "A raw fish fillet, pale pink flesh with skin on one side, lying flat, fresh and moist." | |
| To make | lc-fish-cooked.glb | Cooked fish | 0.30 m long | "A whole small fish cooked over a campfire, browned crispy skin with grill char marks, lying flat." | |
| To make | lc-fish-dried.glb | Dried fish | 0.25 m long | "A split and sun-dried fish, flattened, dark amber colour, tied with a short piece of plant twine." | |
| To make | lc-plastic-bottle.glb | Plastic water bottle washed up on the beach | 0.22 m long | "An empty clear plastic water bottle with a blue screw cap, scuffed and sun-faded, a torn plain label, no writing." | Lies on its side on the sand. |
| To make | lc-tin-can.glb | Old tin can washed up on the beach, used as a pot | 0.11 m tall | "An old empty tin food can, open top with the lid gone, dented, patches of rust, no label." | Standing upright. |

## Priority 3: Birds (new, at Old Harbour and the lake)

The game flaps the wings and moves the birds in code, so each pose is a separate static model. Budget 3,000 triangles.

| Status | File name | Bird | Size | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-heron-standing.glb | Grey heron, standing in shallow water | 1.0 m tall | "A grey heron standing upright, long thin legs, S-curved neck, grey back, white neck, black stripe over the eye, long yellow beak." | Feet at Y = 0. |
| To make | lc-heron-flying.glb | Grey heron, flying | 1.8 m wingspan | "A grey heron in flight seen from the side, wide grey wings fully spread, neck tucked back in an S-shape, legs trailing straight behind." | Same bird as above. |
| To make | lc-gull-flying.glb | Herring gull, gliding | 1.4 m wingspan | "A herring gull gliding with wings fully spread, white body and head, pale grey wings with black tips, yellow beak, legs tucked." | |

## Priority 4: Signs and landmarks (new places on the island)

The game paints the words on the signs itself, so make the boards blank. Budget 1,500 triangles unless the row says more.

| Status | File name | Thing | Size | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-sign-board.glb | Small standing sign (North Cove, Lakeside fishing, Old Harbour) | Board 1.2 m wide, 0.62 m tall; top edge 1.4 m off the ground | "A small weathered wooden sign on two wooden legs, blank flat front board, sun-bleached grey wood, peeling paint edges, no writing." | Front of the board faces +Z. Leave the board face flat and blank. |
| To make | lc-signpost.glb | Trail signpost pole, no arms | 2.35 m tall | "A single weathered square wooden trail signpost pole with a small pointed cap on top, grey sun-bleached wood, no signs attached." | The game adds the arrow boards. |
| To make | lc-sign-arrow.glb | One arrow board for the signpost | 0.9 m long, 0.22 m tall | "A single weathered wooden arrow-shaped trail sign board, pointed at one end, blank on both faces, grey wood, no writing." | Point faces +X. Blank on both sides. |
| To make | lc-rock-overhang.glb | Rock roof over the Highland Rock Shelter cave mouth | 5.8 m wide, 4.2 m deep, 1.1 m thick | "A large flat slab of grey layered stone jutting out like a roof, rough natural edges, moss patches on top, underside darker." | Budget 2,500. It sits on top of a cave mouth. |
| To make | lc-fishing-bank.glb | Fishing spot marker: a few flat stones and a driftwood log | 2.5 m across | "A small group of flat shoreline stones with a weathered driftwood log beside them, a place to stand and fish." | Optional. Goes at North Cove and Lakeside fishing. |

## Priority 5: Items that still use simple shapes

These items are in the game now with no real model. Budget 1,000 triangles, 512 px texture, unless the row says more.

| Status | File name | Item | Size | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-club-wood.glb | Wooden club (held tool) | 0.65 m long | "A rough hand-carved wooden survival club, thick knotted end tapering to a worn handle wrapped in plant fibre." | Handle end at Y = 0. Budget 1,500. |
| To make | lc-arrow.glb | Crafted arrow | 0.75 m long | "A simple handmade arrow, straight wooden shaft, knapped stone point tied on with twine, three feather fletchings." | Point faces +Z. |
| To make | lc-shield-wood.glb | Wooden shield (held) | 0.6 m across | "A round shield made of lashed wooden planks with a rope-wrapped rim and a leather hand strap on the back." | Budget 1,500. |
| To make | lc-fish-hook.glb | Bone fish hook | 0.05 m | "A small handmade fish hook carved from pale bone, with a short length of twine tied at the top." | |
| To make | lc-berries.glb | Handful of wild berries | 0.08 m across | "A small handful of wild red and dark purple berries with a few green leaves, loose pile." | |
| To make | lc-herbs.glb | Bundle of herbs | 0.20 m long | "A small bundle of fresh wild green herbs tied with a strand of grass." | |
| To make | lc-resin.glb | Tree resin | 0.06 m | "A lump of amber-coloured sticky pine resin, translucent at the edges." | |
| To make | lc-charcoal.glb | Charcoal | 0.10 m | "A few chunks of black wood charcoal, cracked, matte." | |
| To make | lc-clay.glb | Lump of wet clay | 0.12 m | "A lump of wet grey-brown river clay, smooth with finger marks." | |
| To make | lc-clay-pot.glb | Fired clay pot | 0.20 m tall | "A simple handmade fired clay pot, round body, wide mouth, uneven rim, terracotta colour with fire darkening." | Raw (unfired) version can reuse this with a greyer colour. |
| To make | lc-hide.glb | Animal hide | 0.6 m across, folded | "A folded raw animal hide, brown fur on one side, pale on the other, rough edges." | |
| To make | lc-hide-vest.glb | Hide vest | 0.6 m tall | "A rough survival vest stitched from brown animal hide, fur trim, laced with leather cord, laid flat." | |
| To make | lc-hide-helmet.glb | Hide cap | 0.25 m | "A simple rounded cap made from stitched animal hide with a fur lining." | |
| To make | lc-leather-vest.glb | Leather vest | 0.6 m tall | "A practical brown leather vest with stitched panels and two front buckles, worn, laid flat." | |
| To make | lc-bone-needle.glb | Bone needle | 0.10 m | "A thin sewing needle carved from pale bone with an eye hole at one end." | |
| To make | lc-hammer-stone.glb | Stone hammer | 0.35 m | "A primitive hammer, rounded grey stone head lashed to a short wooden handle with twine." | Budget 1,500. |
| To make | lc-sickle-stone.glb | Stone sickle | 0.40 m | "A primitive curved sickle made of a sharp grey flint blade lashed into a bent wooden handle." | |
| To make | lc-machete.glb | Machete | 0.60 m | "A worn steel machete with a slightly rusted blade and a wrapped dark grip." | Budget 1,500. |
| To make | lc-paddle.glb | Wooden paddle | 1.5 m | "A simple carved wooden boat paddle, flat blade, long round handle, weathered." | |
| To make | lc-plank.glb | Wooden plank | 1.5 m long | "A single rough-sawn wooden plank, pale wood, a few knots." | |
| To make | lc-nails.glb | Handful of nails | 0.08 m | "A small loose pile of old iron nails, some bent and rusty." | |
| To make | lc-iron-ore.glb | Iron ore | 0.15 m | "A chunk of rough reddish-brown iron ore rock with rusty streaks." | |
| To make | lc-iron-ingot.glb | Iron ingot | 0.15 m long | "A small rough cast iron bar, dark grey with hammer marks." | |
| To make | lc-herbal-salve.glb | Herbal salve | 0.08 m | "A small round wooden tin with green herbal salve inside, lid set beside it." | |
| To make | lc-herbal-tea.glb | Herbal tea | 0.10 m | "A carved wooden cup of hot pale green herbal tea with a few leaves floating." | |
| To make | lc-hot-meal.glb | Hot meal | 0.20 m across | "A rough wooden bowl of cooked meat and vegetables, steaming, simple survival food." | Hearty meal can reuse it. |
| To make | lc-bandage.glb | Bandage roll | 0.08 m | "A rolled white cloth bandage, slightly frayed, loose end hanging." | |
| To make | lc-repair-kit.glb | Repair kit | 0.25 m | "A small canvas tool roll with a few hand tools, twine and patches, partly unrolled." | |
| To make | lc-solder-kit.glb | Solder kit | 0.20 m | "A small worn metal box holding a soldering iron and a coil of solder wire." | |
| To make | lc-antenna.glb | Antenna | 0.6 m | "A salvaged telescopic radio antenna with a cable and a small metal base." | |
| To make | lc-battery-bank.glb | Battery bank | 0.30 m | "Several old batteries strapped together with tape and wire into one pack, salvaged." | |
| To make | lc-circuit-board.glb | Circuit board (replaces the script-made stand-in) | 0.14 m | "A small salvaged green electronics circuit board with chips, capacitors and solder joints, dusty, no logos." | |
| To make | lc-copper-wire.glb | Copper wire (replaces the stand-in) | 0.12 m coil | "A loose coil of salvaged copper wire, some insulation stripped, slightly tarnished." | |
| To make | lc-scrap-metal.glb | Scrap metal (replaces the stand-in) | 0.25 m | "A few pieces of bent rusty sheet metal and a broken bracket, salvaged scrap." | |
| To make | lc-berry-seeds.glb | Berry seeds (replaces the stand-in) | 0.08 m | "A small folded leaf holding a pinch of tiny dark berry seeds." | |
| To make | lc-fish-trap.glb | Fish trap, placed piece (replaces the stand-in) | 1.0 m long | "A handwoven cone-shaped fish trap made of thin sticks and plant fibre, funnel opening at one end." | Budget 2,000. |
| To make | lc-sail.glb | Sail cloth | 0.5 m folded | "A folded weathered canvas sail with rope edges." | |

## Priority 6: The boat landing (later)

The jetty and shed at the boat landing are simple boxes today. They are bigger jobs, so do them after everything above.

| Status | File name | Thing | Size | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-jetty.glb | Wooden jetty | 3 m wide, 14 m long | "A weathered wooden jetty on round timber posts, grey boards with gaps, a rope coil and a cleat near the end." | Budget 4,000. Claude matches it to where the walking surface is now. |
| To make | lc-boat-shed.glb | Small boat shed by the jetty | 4 m wide, 5 m deep, 3 m tall | "A small weathered timber boat shed with a sloped corrugated metal roof, open front, a few crates inside." | Budget 4,000. |

## Priority 7: Hunting and scuba gear (for later)

None of this is in the game yet. Make it last, after priorities 1 to 6. Claude Code adds each one only when Chris says that gear goes in. Budget 1,500 triangles and 512 px textures unless the row says more. No guns.

| Status | File name | Thing | Size | Prompt (after the style line) | Notes |
|---|---|---|---|---|---|
| To make | lc-quiver.glb | Arrow quiver (worn on the back) | 0.65 m tall | "A worn brown leather back quiver with a shoulder strap, holding a few wooden arrows with feather fletchings." | |
| To make | lc-binoculars.glb | Binoculars | 0.15 m wide | "A pair of old field binoculars, dark green rubber armour, scuffed, with a worn neck strap." | No brand marks. |
| To make | lc-hunting-pack.glb | Hunting backpack | 0.55 m tall | "A practical canvas and leather hunting backpack, olive and brown, side pockets, worn straps." | |
| To make | lc-game-call.glb | Wooden animal call | 0.12 m | "A small hand-turned wooden animal call whistle on a leather cord." | |
| To make | lc-skinning-knife.glb | Skinning knife | 0.25 m | "A short curved steel skinning knife with a worn antler handle." | |
| To make | lc-hunting-blind.glb | Hunting blind (placed piece) | 2 m wide, 1.6 m tall | "A low hunting blind made of a stick frame covered with leafy branches and a weathered camouflage cloth, a gap to look through." | Budget 2,500. |
| To make | lc-dive-mask.glb | Dive mask | 0.18 m wide | "An old scuba dive mask with a single tempered glass lens, black rubber skirt and strap." | |
| To make | lc-snorkel.glb | Snorkel | 0.40 m | "A simple J-shaped snorkel with a black mouthpiece, faded yellow tube." | |
| To make | lc-fins.glb | Pair of swim fins | 0.60 m long | "A pair of worn rubber swim fins, black and faded blue, laid side by side." | |
| To make | lc-wetsuit.glb | Wetsuit, laid flat | 1.6 m tall | "A full-length black neoprene wetsuit with faded blue panels, laid flat, worn at the knees." | |
| To make | lc-dive-tank.glb | Air tank with regulator | 0.65 m tall | "A scratched aluminium scuba air tank with a black regulator, hose and pressure gauge attached." | Budget 2,000. |
| To make | lc-dive-light.glb | Dive torch | 0.20 m | "A chunky waterproof dive torch, yellow body, black rubber grip and wrist loop." | |
| To make | lc-catch-bag.glb | Mesh catch bag | 0.45 m | "A green mesh dive catch bag with a metal ring opening and a clip." | |

## Already made (do not make again)

These are in `assets-library/leastconcern/` already, and most are in the game: deer, rabbit, wolf, wild boar, chicken, logs, sticks, bones, cloth, leather, fibre, rope, sharp stone, raw and cooked meat, jerky, stew, coconut bowl, waterskin, carrot, potato, medkit, cloth bandage, batteries, campfire, tent, bedroll, storage box, workbench, drying rack, garden plot, carrot and potato plants, radio, stone and iron axe, knife and pickaxe, wood spear, fishing rod, bows, torch, flashlight, arrival lobby, supply drops.

## Not on this list yet

New animals are part of the plan, but not on this list. Ask Chris before adding them here.
