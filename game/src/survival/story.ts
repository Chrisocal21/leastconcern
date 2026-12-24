/**
 * Story stages (docs/CHAPTER_ONE.md). Each stage is a few main beats the
 * player works through in any order; the journal (J) shows them as plain
 * intentions. Beats read the same lifetime counters the old quests used.
 * Finishing a beat pays quiet skill XP (never shown as a number); finishing
 * every beat in a stage starts the next one.
 *
 * Text lives in the locale files under `story.stages.<stageId>`.
 */
import type { GameState } from '../core/GameState';
import type { TradeId } from './trades';

export type StageId = 'first_night';
export type BeatId = 'water' | 'fire' | 'hot_meal' | 'night';
/** A one-off scripted moment the UI plays when a beat completes. */
export type MomentId = 'first_morning';

export interface BeatDef {
  id: BeatId;
  counter: string;
  target: number;
  reward: { trade: TradeId; xp: number };
  moment?: MomentId;
}

export interface StageDef {
  id: StageId;
  beats: BeatDef[];
}

export const STAGES: StageDef[] = [
  {
    id: 'first_night',
    beats: [
      { id: 'water', counter: 'drink', target: 1, reward: { trade: 'survival', xp: 10 } },
      { id: 'fire', counter: 'campfire', target: 1, reward: { trade: 'survival', xp: 15 } },
      { id: 'hot_meal', counter: 'eat_hot', target: 1, reward: { trade: 'cooking', xp: 36 } },
      { id: 'night', counter: 'day', target: 2, reward: { trade: 'survival', xp: 15 }, moment: 'first_morning' },
    ],
  },
];

/** Foods that count as "something hot" for the first-night beat. */
export const HOT_FOODS = new Set(['meat_cooked', 'fish_cooked', 'stew', 'hearty_meal']);

/** The stage the player is on, or null once every written stage is done. */
export function currentStage(state: GameState): StageDef | null {
  return STAGES[state.story.stage] ?? null;
}

/** The last stage reached (the current one, or the final one when all are done). */
export function shownStage(state: GameState): StageDef {
  return STAGES[Math.min(state.story.stage, STAGES.length - 1)];
}

export function beatDone(state: GameState, beat: BeatId): boolean {
  return state.story.done.includes(beat);
}

/** First unfinished beat of the current stage: the HUD's current intention. */
export function nextBeat(state: GameState): BeatDef | null {
  const stage = currentStage(state);
  return stage?.beats.find((b) => !beatDone(state, b.id)) ?? null;
}

/**
 * Mark finished beats and advance the stage. Returns the rewards to pay so
 * the reducer can route them through its own trade-XP helper.
 */
export function advanceStory(state: GameState): BeatDef[] {
  const paid: BeatDef[] = [];
  let stage = currentStage(state);
  while (stage) {
    for (const b of stage.beats) {
      if (beatDone(state, b.id)) continue;
      if ((state.progress.counters[b.counter] ?? 0) >= b.target) {
        state.story.done.push(b.id);
        paid.push(b);
      }
    }
    if (!stage.beats.every((b) => beatDone(state, b.id))) break;
    state.story.stage++;
    stage = currentStage(state);
  }
  return paid;
}
