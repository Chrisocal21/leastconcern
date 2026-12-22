# Least Concern: Soundtrack Brief

Hand this whole file to ChatGPT. It is the brief for the score of a game.

## Your job

Write the music plan for **Least Concern**, a first-person survival game that runs in a web browser. Make:

1. A **cue sheet**: a table of every piece of music the game needs (name, when it plays, length, mood, loop or one-shot).
2. A **generator prompt** for each cue, ready to paste into an AI music tool such as Suno or Udio. Keep each prompt under 900 characters.
3. A short **style guide** (instruments to use, instruments to avoid, tempo and key rules) so every cue sounds like one score.

If you can only write text, that is fine. The prompts are the deliverable. Chris will generate the audio himself and check the license of each tool before shipping.

## The game in one minute

- By Probably Fine Studios. One island, one old resort, a world that went quiet.
- You were on a family vacation at a small island resort. Then the ships stopped. The phones went dead. Nobody said why. Someone you came with did not make it.
- The game's tagline is **"Nobody is coming."** You make the resort a home.
- You gather, craft, build, hunt, cook and survive. The island is ordinary: no magic, no monsters, no mystery powers.
- Raiders (modern scavengers and pirates) attack the base **every fifth night**.
- The player never sees a boat arrive. Raiders just appear from the island's edges.
- The title means: the people on this island are the least concern of a world with much bigger problems.

**Do not reveal or hint at anything beyond that.** The player does not learn what happened to the world. The music must not explain it, and it must not feel like a disaster movie or a zombie game. Do not invent story, characters or places.

## Feeling

Lonely, quiet and human. Grief that is held, not performed. Slow hope. The feeling of making a small warm light in a large cold place.

- Not heroic. Not epic. Not horror.
- Mostly sparse. Silence and space are part of the score.
- The look of the game is a **cold dusk blue** with a single **ember-orange** accent. The music should feel like that: cold air, one warm fire.

## Style guide

**Use:** solo piano (soft, close, a little imperfect), felt piano, acoustic guitar (fingerpicked, nylon or steel), low sustained strings, cello, warm analog pads, soft sine and sub tones, light hand percussion, field-recording textures (wind, water, wood, breath).

**Avoid:** big drums, trailers-style risers, choirs, electric guitar leads, dubstep or EDM, comedic or cartoon sounds, anything bright and bouncy, vocals with lyrics.

**Rules for the whole score**

- One home key family so cues can crossfade: **D minor / F major / A minor** area.
- Slow. 50 to 80 BPM for most cues, many with no strict beat.
- Leave room. Quiet gaps are fine. Nature sounds already play in the game (waves, birds, wind), so music must not mask them. Keep music well below them in the mix.
- Keep one short **motif** (3 to 5 notes, rising then falling back) that returns in several cues, quietly. Call it "the lantern motif". It is the sound of someone staying.

## Cue list to write

Write every row below, then add any cue you think is missing (explain why).

| # | Cue | When it plays | Length | Loop | Mood and notes |
|---|---|---|---|---|---|
| 1 | Title | Title screen, over a slow camera drift around the island | 2 to 3 min | Loop | Cold, wide, lonely. Piano and pad. The lantern motif appears once, late. |
| 2 | Intro | Four lines of text on black before play ("It was supposed to be one quiet week...") | 40 to 60 s | One-shot | Starts almost silent. A single held tone, piano enters at the last line ("Nobody is coming. So you make this place a home."). |
| 3 | Day, exploring | Walking, gathering, early game | 3 to 4 min | Loop | Calm, open, curious but guarded. Light guitar and piano. Plays only now and then, with long silences between. |
| 4 | Day, working | Building and crafting at the base | 3 min | Loop | Warmer and steadier. A gentle pulse is allowed. The first sign of "home". |
| 5 | Dusk | Sun going down | 2 min | Loop | Colors fade. Slow strings. Wistful, not sad. |
| 6 | Night, quiet | Ordinary nights | 3 to 4 min | Loop | Dark, still, small. Pad, low strings, a few piano notes far apart. Safe-ish. |
| 7 | Campfire | Standing near a fire, base at night | 2 to 3 min | Loop | The warmest cue. Fingerpicked guitar, soft cello. Closest and most intimate. |
| 8 | Raid night, approach | The fifth night begins | 2 min | Loop | Tension without drums. Low drones, held strings, slow breath. Dread that something is coming, nothing more. |
| 9 | Raid, under attack | Raiders are at the base | 2 min | Loop | Urgent but restrained. Low pulse, rising strings. Still no big drums or trailer hits. |
| 10 | Raid, survived | Dawn after a raid | 60 to 90 s | One-shot | Release. Exhausted relief. The lantern motif, played slowly. |
| 11 | Death | The player dies | 20 to 30 s | One-shot | Quiet, not punishing. Fades away. Then silence. |
| 12 | Discovery | Finding something important (a new place, a first tool) | 8 to 12 s | One-shot | A small bright moment. Two or three notes, then air. |
| 13 | Loss | A quiet story moment about the family member | 90 s | Loop | Grief held in one room. Solo piano only. Use sparingly. |

## How the music will be used (technical limits)

- Plays in a browser. Keep each file small: **under 3 MB each**, stereo, **Ogg Vorbis or MP3, around 96 to 128 kbps**.
- Loops must be **seamless**: the end must match the start with no click or gap. Ask for loop-friendly structure (no big ending, no fade-out) and tell Chris which cues need trimming.
- Cues will **crossfade** over 4 to 8 seconds, so open and close each loop on a sustained tone or quiet bar, not a hit.
- Ask for each cue as a **single stereo mix**. Stems are a bonus, not a requirement.
- Total score should stay **under 40 MB**.

## What to hand back

1. The style guide (one page).
2. The cue sheet table, filled in with tempo, key and instruments for each cue.
3. One generator prompt per cue, plus a note on how to extend or loop it in the tool.
4. A short list of any cue you would cut if the budget is small. The first four plus the campfire and the raid cues are the priority.
5. A list of risks: places where the generator will likely drift toward epic or cinematic, and the words that steer it back.

## Placeholder status

The game currently uses simple placeholder sound effects (soft clicks) and nature ambience. There is no music yet. Chris will replace placeholders with real audio later, so every file needs a clear name, for example `lc_title_loop.ogg`.
