/**
 * Trades: the skills a survivor levels up by doing (docs/KNOWLEDGE_SYSTEM.md).
 * Every recipe belongs to one trade and asks for a minimum level in it.
 * Practice (crafting, cooking, fishing...) and found manuals give XP.
 * Teachers (people at the resort) come with Phase 10.
 */
import type { GameState } from '../core/GameState';

export type TradeId =
  | 'survival' | 'cooking' | 'carpentry' | 'metalwork' | 'medicine'
  | 'farming' | 'fishing' | 'electronics' | 'boats';

export const TRADES: TradeId[] = [
  'survival', 'cooking', 'carpentry', 'metalwork', 'medicine',
  'farming', 'fishing', 'electronics', 'boats',
];

export const MAX_TRADE_LEVEL = 5;

/** Total XP needed to reach each level (index = level). Level 1 is free. */
const LEVEL_AT = [0, 0, 40, 120, 260, 480];

export function tradeXp(state: GameState, trade: TradeId): number {
  return state.trades[trade] ?? 0;
}

export function tradeLevel(state: GameState, trade: TradeId): number {
  const xp = tradeXp(state, trade);
  let level = 1;
  while (level < MAX_TRADE_LEVEL && xp >= LEVEL_AT[level + 1]) level++;
  return level;
}

/** Progress inside the current level, 0..1 (1 at max level). */
export function tradeProgress(state: GameState, trade: TradeId): number {
  const level = tradeLevel(state, trade);
  if (level >= MAX_TRADE_LEVEL) return 1;
  const xp = tradeXp(state, trade);
  return (xp - LEVEL_AT[level]) / (LEVEL_AT[level + 1] - LEVEL_AT[level]);
}

/** XP a found manual gives. */
export const MANUAL_XP = 50;

/** Practice XP for things done outside the tarp. */
export const PRACTICE_XP = {
  tree: 3,
  rock: 2,
  bush: 1,
  kill: 4,
  cook: 4,
  boil: 3,
  stew: 8,
  fish: 6,
  plant: 2,
  harvestPlot: 6,
  trap: 4,
  salvage: 2,
  heal: 3,
} as const;

/** Medicine level makes every heal stronger: +10% per level above 1. */
export function healFactor(state: GameState): number {
  return 1 + 0.1 * (tradeLevel(state, 'medicine') - 1);
}

/** Fishing level shortens the wait for a bite. Seconds. */
export function biteTime(state: GameState): number {
  return Math.max(2, 7 - tradeLevel(state, 'fishing'));
}

/** Farming level adds to every harvest. */
export function harvestBonus(state: GameState): number {
  return tradeLevel(state, 'farming') - 1;
}
