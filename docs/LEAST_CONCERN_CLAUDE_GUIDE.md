# Least Concern: Claude Code Guide

**Read this first, every session.** During Phase 0, copy it to the repo root as `CLAUDE.md`, replacing the original author's file. Move his to `docs/original/CLAUDE.md`.

## What this is

A first-person survival game in the browser, by Probably Fine Studios. Built on Island Survival (MIT). One island, one old resort, and a world that forgot about it.

## Which file answers what

| Question | File |
|---|---|
| What do I build, and when? | `ISLAND_FRANKENSTEIN_HANDOFF.md` |
| Where do parts come from? | `ISLAND_PARTS_BIN.md` |
| What is the story? | `LEAST_CONCERN_STORY.md` |
| What is the bigger world, for later? | `LEAST_CONCERN_STORY_AND_WORLD_HANDOFF.md` |
| What should it look like? | `LEAST_CONCERN_MASTER_ART_AND_STORY_HANDOFF.md` |
| What is the approved coastal resort design? | `LEAST_CONCERN_RESORT_MASTER_REFERENCE.md` (visual direction only; Phase 6 stays gated) |
| What is in the game? | `LEAST_CONCERN_FEATURE_MAP.md` |
| What is done? | `LEAST_CONCERN_PROGRESS_TRACKER.md` |
| What is undecided? | `LEAST_CONCERN_OPEN_QUESTIONS.md` |
| What happened, and why? | `LEAST_CONCERN_PROJECT_LOG.md` |

**If two files disagree:** what Chris says now wins, then the live code, then the handoff, then the story file, then the world file, then the art file. The world file describes expansions too. Co-op, helper characters, skills and AI modules in it are not approved to build. The art file's phase numbers are older than the handoff's. Tell Chris about any conflict you find.

## Rules that never bend

1. **One phase at a time.** Stop at the end and wait for Chris.
2. **Survival first.** Nothing from Phase 6 or later sneaks in early.
3. **It must stay fast.** Measure after every addition. The laptop is the judge.
4. **Do not break what works.** Say so before removing or changing a feature.
5. **Keep the license.** The original `LICENSE` stays. Every borrowed part goes in `CREDITS.md`.
6. **Do not invent story.** Only build what is marked APPROVED.
7. **Concept art is not a game asset.** Never say a model or texture exists until the file exists and opens.

## Working with Chris

- He has ADHD and is new to coding. Short replies. Answer first.
- One step at a time. One question at a time.
- No emojis. No HTML in documents.
- Explain a new word the first time it comes up, in one line.
- Put commit messages in a copy-paste box.
- End a step with a short tip about what is normal or why it matters.

## End of every session

1. Tick off finished work in the progress tracker
2. Add an entry to the project log: what changed, what broke, what is next
3. Add anything undecided to open questions
4. Give Chris a short summary he can paste back to the Forge
