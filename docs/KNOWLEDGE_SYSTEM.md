# Knowledge System: one design for recipes, blueprints, skills and who knows what

Status: DESIGN ONLY. Written for Chris to approve. Nothing here is built yet.
Source of the direction: the "Hybrid knowledge progression" section of
LEAST_CONCERN_STORY_AND_WORLD_HANDOFF.md (approved direction). The formats,
unlocks and timing below are proposals until Chris says yes.

## The one idea

Everything the player can know is one kind of thing: a **knowledge entry**.
A recipe, a building blueprint, a skill, a repair method. Same record, same
list, same save. Every screen reads that one list, so nothing disagrees.

    entry = { id, kind, name, text, needs, unlocks, sources[] }

- kind: recipe, structure, skill
- needs: what you must have in hand (items, nearby fire, a workbench)
- unlocks: the item, building piece or ability it gives
- sources: the ways a player can learn it (see below)

The player's save holds only this:

    knowledge: { entryId: { state, uses } }

- state: unknown, hinted, known
- uses: how many times it was done (this is hands-on experience)

## The four ways to learn (matches the approved table)

| Source | Entry state it creates | Example (placeholder, not story) |
|---|---|---|
| Start | known at new game | rope, stone axe, campfire |
| Hands-on | hinted, then known after doing it | place the right items in the cloth and it works, so you now know it |
| Found | known when read | a manual, diagram or blueprint item in the world |
| Taught | known after a person shows you | a survivor demonstrates a skill |
| Module | known when a recovered module is read | later phase, AI knowledge, needs the terminal |

Hands-on keeps the current backpack cloth exactly as it feels today.
Found, Taught and Module are later layers added on the same list.

## The three screens, one source of truth

1. **Crafting menu** (the cloth, nicer and cleaner). Shows only known entries
   as ready-to-make. Unknown ones appear as a silhouette with "?" only if the
   player has a hint.
2. **Recipe book** (inside the crafting menu). A readable page per entry:
   name, short how-to text, a drawing, the materials with
   have / missing counts, and where you learned it. Unknown entries do not
   show. Hinted entries show a half-written page.
   BUILT: a recipe is hinted once the player has held every material in it
   at some point and their trade level is high enough. It is listed under
   "Not made yet" (dimmed) with the full materials and the line "Not made
   yet. Lay these on the tarp to try it." Making it once moves it up.
   Chris approved this on 2026-12-24 (like Valheim: you see a recipe once
   you have its materials).
3. **Building menu**. Same entries where kind is structure. Same page style.

The pause screen gets one tab, "Knowledge", listing everything known,
grouped by kind, with the source ("Found in the old resort", "Taught by ...").

## Who has what (NPC side, later)

Same list, same ids. An NPC does not get a separate skill system.

    npc = { id, name, knows: [entryId, ...], teaches: [entryId, ...] }

- knows: what they can do themselves (this later drives help they give).
- teaches: the subset they will pass on, with a condition (trust, a favour,
  a material). Teaching = the game adds entryId to the player's knowledge.
- Solo rule from the world file: no one missing NPC may block the campaign.
  Every basic survival entry also has a Hands-on or Found route.
- No automation. An NPC knowing a skill never produces free resources.

A single "Who knows what" screen is just the pause Knowledge tab with a
second view: entry by entry, listing the player and each NPC that knows it.

## What the game must track (so it stays cohesive)

- One registry file: `survival/knowledge.ts` holds every entry. The current
  13 recipes move in as entries, nothing is lost.
- One action: `LEARN_KNOWLEDGE { id, source }` through the ActionBus, so save,
  toasts and the book all update from one place.
- One toast style: "Learned: Stone Axe" with the source line.
- World items that teach (manual, blueprint) are normal pickups whose use
  fires LEARN_KNOWLEDGE and is then consumed or kept as a readable book.

## Build order (small steps, each testable)

1. Registry plus save field, current recipes moved in. No visible change.
2. Recipe book page inside the crafting menu, plus the nicer cloth styling.
3. Hands-on learning: first successful craft marks the entry known and toasts.
4. Building menu reads the same registry (with Phase 1 building pieces).
5. Pause "Knowledge" tab.
6. Found items: manuals and blueprints (needs placed world items, needs your approval of what exists).
7. Taught and Module sources: ONLY after Chris approves NPCs, and after the
   solo or co-op decision. Not before Phase 2.

Steps 1 to 5 are inside the current phase. Steps 6 and 7 are not approved.

## Decided by Chris

- Nobody starts knowing recipes. Basic skills (rope, knife, axe, pickaxe,
  campfire, and many more) are made on the tarp and learned by doing.
  Guessing a right combination is fine; that is the intended way in.
- Advanced things (a bench, a gun) cannot be made on a tarp. They need a
  workspace or a found blueprint. How a workspace works is OPEN (below).

- The tarp is a combo mini game. A wrong combination says nothing. No hints,
  no "this feels close". Only a correct combo reacts. The existing hint code
  (`findHint` in `survival/crafting.ts`) gets switched off when the book is
  built. Once a combo works, it is written into the recipe book.

## Chris's idea: the resort library (his idea, location is his)

A small library room at the resort, just around the corner from the lobby
and the business lounge. It is the village's shared memory.

- Two layers of knowledge:
  - Personal: what you have learned. This is what lets you craft.
  - Library: what the village has shelved. Anyone can read it and learn it.
- Reading a found manual or blueprint teaches you. You can then shelve it
  in the library, which keeps it for everyone for good. This answers the
  "keep or consume" question: books are kept, and their home is the library.
- Combos you discover on the tarp can be written up and shelved too, so a
  later arrival or NPC does not have to guess again.
- DECIDED: shelving is by hand. A found book is an item that sits on the
  hotbar. You hold it, walk to the library, and place it on a shelf. Reading
  teaches you; placing it shelves it for everyone. A book you lose or drop
  is not shared until someone brings it. Shelves are the world placement
  spots, so each shelved book shows on the shelf.
- Library state is saved with the world, separate from personal knowledge:
  `library: [entryId, ...]`.
- Helping the village is the point: shelving is a contribution, not a chore
  with a timer. The recipe book then shows "In the library" on each entry.
- Single player works fully without anyone else. Joiners (co-op or NPC) are
  NOT approved yet; this only keeps the door open. No fps cost.
- Needs the resort map to place the room: still undone, so the library
  screen waits for Phase 1B/Phase 2 world work.

## Decisions needed from Chris (one at a time)

0. DECIDED (option C): advanced items need a workspace. Workspaces are
   found broken in the resort (workshop, kitchen, forge), repaired by the
   player, and each unlocks a type of crafting (metal, cooking, guns).
   Smaller buildable versions at the player's camp come later. The tarp
   stays for basic crafting. An entry's "needs" field names the workspace.
   Which workspaces exist is a proposal until Chris approves the list.
2. Is a wrong cloth combination silent (today) or does it give a small hint?
3. Are manuals and blueprints collectible books you keep and re-read?
4. Which NPC roles exist, and what each can teach. (World file lists proposals only.)
5. Can the player learn every skill, or do some need a specific person?

## Build log

- Steps 1 to 3 built (Dec 2026): `survival/knowledge.ts` list, `knowledge` field
  in the save, first successful craft writes the entry and shows "Learned: X",
  recipe book on K while the backpack is open (`ui/recipebook.ts`), tarp hints
  switched off. Notebook (B) and Help (H) no longer list recipes, they point
  to the book. Old saves start with an empty book.

## Decisions (Dec 22, 2026, Chris)

- Skills are learned as the game progresses, in step with the story ladder (pantry, scrounge, repair, defend, reconnect). Ways to learn: practice, teachers (staff and survivors), found manuals and books.
- Trades are not just unlocked once. The player levels the character in certain trades, and higher levels unlock better recipes.
- Which trades exist, and what each level unlocks, is still open. Not built.
