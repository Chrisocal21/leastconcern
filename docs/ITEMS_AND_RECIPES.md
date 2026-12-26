# Items and Recipes

One list of every item in the game and every recipe. Recipes may only use items on this list.

Status key: IN GAME means it exists now. PROPOSED means it is a suggestion and is not approved or built.

## 1. Raw materials (found in the world)

| Item | Where it comes from | Status |
|---|---|---|
| Log | Chop a tree (needs a held axe) | IN GAME |
| Stick | Trees and bushes | IN GAME |
| Stone | Rocks (double with a held pickaxe) | IN GAME |
| Fiber | Bushes | IN GAME |
| Berries | Bushes (they regrow) | IN GAME |
| Hide | Animal kills (double with a knife) | IN GAME |
| Raw meat | Animal kills | IN GAME |
| Fresh water | The lake (fill a waterskin) | IN GAME |
| Clay | Lake shore or riverbank | PROPOSED |
| Resin | Pine trees | PROPOSED |
| Bone | Animal kills | PROPOSED |
| Feather | Birds | PROPOSED |
| Cloth | Resort rooms and luggage | PROPOSED |
| Scrap metal | Resort ruins | PROPOSED |
| Empty bottle | Resort (bar, kitchen, rooms) | PROPOSED |
| Charcoal | Burnt at a campfire from logs | PROPOSED |

## 2. Made parts

| Item | Made from | Status |
|---|---|---|
| Rope | 3 fiber | IN GAME |
| Arrow (makes 3) | 1 stick, 1 stone, 1 fiber | IN GAME |
| Cooked meat | Raw meat at a campfire | IN GAME |
| Boiled water | Waterskin of water at a campfire | IN GAME |
| Fired clay pot | Clay, cooked at a campfire | PROPOSED |
| Cordage (strong rope) | Fiber plus resin | PROPOSED |

## 3. Tools and weapons

| Item | Recipe | Use | Status |
|---|---|---|---|
| Stone axe | 1 stick, 1 stone, 1 rope | Fells trees. Damage 30 | IN GAME |
| Stone pickaxe | 2 sticks, 2 stones, 1 rope | Rocks break twice as fast, double stone. Damage 16 | IN GAME |
| Stone knife | 1 stick, 2 stones | Double hide from kills. Damage 14 | IN GAME |
| Wooden club | 1 log, 3 fiber | Damage 20 | IN GAME |
| Wooden spear | 2 sticks, 1 stone, 2 fiber | Damage 24 | IN GAME |
| Wooden bow | 2 sticks, 2 rope | Ranged, needs arrows. Hold click to pull (0.8 s for full power), let go to shoot. Damage 26 at full pull | IN GAME |
| Torch | 1 stick, 2 fiber | Light, scares wolves | IN GAME |
| Wooden shield | 2 logs, 1 hide | Hold right-click to block | IN GAME |

**Crafting rule (Dec 25):** if the result will not fit in the bag (a second stone axe, rope past 20, or a full bag), the craft is refused, the ingredients stay, and the backpack says "No room in your bag for this."

## 4. Gear

| Item | Recipe | Use | Status |
|---|---|---|---|
| Hide vest | 4 hide, 2 rope | Takes 25 percent of every hit | IN GAME |
| Hide helmet | 2 hide, 1 rope | Takes 10 percent of every hit | IN GAME |

## 5. Containers, food, medicine

| Item | Recipe | Use | Status |
|---|---|---|---|
| Waterskin | 2 hide, 2 fiber | Carries water | IN GAME |
| Waterskin of water | Fill at the lake | Drink, risk of sickness | IN GAME |
| Boiled water | Boil at a campfire | Safe drink | IN GAME |
| Berries | Found | Small food and drink | IN GAME |
| Raw meat | Found | Small food, risk of sickness | IN GAME |
| Cooked meat | Cook at a campfire | Good food | IN GAME |
| Bandage | 3 fiber, 1 hide | Heals 35 | IN GAME |
| Campfire kit | 3 sticks, 3 stones | Placed, then lit | IN GAME |

## 6. Building pieces (build menu, not the tarp)

Foundation, wall, wall with door, wall with window, roof, floor, stairs, chest, bed. All cost logs and similar wood items. See the Building menu for exact costs.

## 7. Open questions

- Which PROPOSED materials do you want? Each one needs a place in the world where it is found.
- Is a clay pot better than a hide waterskin for the early game, or should both exist?
- Should hide and meat need a knife to collect, or only be doubled by it?

## 8. In-depth recipe plan (approved in principle by Chris: all suggested materials)

Rule: every recipe must pass the "would this work in real life" test. A thing is only made from parts that could physically make it.

### Stage 1: buildable now (the world already has what is needed)

New materials and where they come from:
- Clay: dig at the lake shore (E on the wet bank).
- Resin: a chance of 1 when you chop a tree.
- Bone: 1 from every animal kill.
- Charcoal: burn a log at a campfire.

New recipes and changes:
- Raw clay pot: 3 clay on the tarp. It is soft and cannot hold water yet.
- Clay pot: put a raw clay pot in a campfire to fire it. Only a fired pot can sit on a fire.
- Boiling: water must be in a clay pot to boil. A hide waterskin would burn. (Changes how boiling works today.)
- Waterskin: carries water but cannot go on the fire.
- Stew: cooked meat, berries and boiled water in a clay pot at a campfire. Feeds much more than meat alone.
- Bandage: 3 fiber and 1 resin (resin is a natural antiseptic). Replaces fiber and hide.
- Torch: 1 stick, 2 fiber and 1 resin. Resin makes it burn longer.
- Fish hook: 1 bone and 1 fiber. Needed for fishing later.
- Bone arrows: 1 stick, 1 bone, 1 feather-or-fiber. Hits harder than stone arrows.
- Bone needle: 1 bone. Needed to sew gear.
- Hide vest and helmet: need a bone needle as well as hide and rope (you cannot sew without one).

### Stage 2: needs things the world does not have yet

- Feather needs birds in the world.
- Cloth, empty bottle and scrap metal need lootable places in the resort (luggage, bar, kitchen, rooms). The game has no resort loot yet.
- Cloth bandage: cloth and resin. Heals more.
- Water bottle: an empty bottle, filled at the lake and boiled in a pot.
- Nails and metal knife: scrap metal at a repaired workshop (needs the workspace system from the knowledge design).

## 9. The resort is a supply source (added by Chris)

The resort is a whole building full of ready-made things. So some basic items are FOUND, not crafted, and many recipes use them as parts. The resort itself is Phase 6 and is not in the game yet. These are suggestions for what it holds, not approved.

Suggested resort finds, by room:
- Kitchen: knives, pots and pans, cans of food, bottled water, salt, string, matches.
- Bar and lounge: empty bottles, glasses, towels.
- Guest rooms: sheets, towels, blankets, clothes, luggage, sewing kit, first aid kit.
- Maintenance and workshop: nails, screws, tools (hammer, saw, wrench), rope, tape, scrap metal, a lighter or flint.
- Lobby and business lounge: books, manuals, maps, pens.

Effect on recipes:
- Cloth comes from sheets and towels. Cloth bandage: cloth and resin.
- A water bottle is found, not crafted. A found bottle can be refilled and boiled.
- A found knife is better than a stone knife. A found pot replaces the clay pot.
- Nails make real building pieces possible (cheaper or stronger walls).
- Early game still has to work with no resort items, so Stage 1 (island materials only) stays the base.

### Rule: loot first, craft when it runs out (decided by Chris)

- The resort and island have lootable, findable versions of common things (bottles, cloth, knives, pots, nails).
- Every common thing that can be looted also has a craft recipe from raw materials, so a player is never stuck when loot runs low.
- Crafted versions are slower or weaker than found ones (a stone knife is worse than a kitchen knife; a clay pot is rougher than a steel pot).
- Loot is limited. Raw materials on the island renew, so crafting is the long-term way to live.

## 10. Stage 1 build log (Dec 22, 2026)

Built: clay (dig at lake bank, look straight down, E), resin (60 percent chance when a tree falls), bone (every animal kill), raw clay pot, clay pot (fired at a campfire with E), boiling now needs a clay pot, stew (campfire: cooked meat, 2 berries, boiled water), resin bandage, fish hook, bone needle (not used up), hide vest and helmet need the needle.

Held back: charcoal and bone arrows (nothing uses them yet), resin in the torch (no burn-time system yet). Feather waits for birds.

## 11. Tool realism pass (Dec 22, 2026)

Rule: a hafted tool is a handle (stick or log), a head (sharp stone) and a binding (fiber or rope).

New item: sharp stone, made from 2 stones struck together. Raw stone stays for fire rings and building.

Changed: stone knife (1 stick, 1 sharp stone, 1 fiber), axe (1 stick, 1 sharp stone, 1 rope), pickaxe (2 stick, 2 sharp stone, 1 rope), spear (2 stick, 1 sharp stone, 2 fiber), club (1 log, 2 fiber), shield (2 log, 1 hide, 1 rope).

Not changed: arrows (still raw stone; feathers wait for birds) and torch (resin needs a burn-time system).

Approved story note: the resort has guns and ammo. Ammo is limited and grows by some after each raider attack. Not built.
