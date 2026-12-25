/**
 * Knowledge: the one list of everything a player can know (docs/KNOWLEDGE_SYSTEM.md).
 * Recipes are learned by doing on the tarp. Structures are known from the
 * start for now; later they can be gated behind found blueprints and
 * workspaces using the same ids.
 */
import type { GameState } from '../core/GameState';
import { BUILD_DEFS, type BuildDef } from '../building/pieces';
import { RECIPES, countItem, type Recipe } from './crafting';
import { tradeLevel } from './trades';

export type KnowledgeEntry =
  | { id: string; kind: 'recipe'; recipe: Recipe }
  | { id: string; kind: 'structure'; def: BuildDef };

export const KNOWLEDGE: KnowledgeEntry[] = [
  ...RECIPES.map((recipe) => ({ id: recipe.id, kind: 'recipe' as const, recipe })),
  ...BUILD_DEFS.map((def) => ({ id: `build_${def.type}`, kind: 'structure' as const, def })),
];

export function isKnown(state: GameState, entry: KnowledgeEntry): boolean {
  return entry.kind === 'structure' || entry.id in state.knowledge;
}

export function knownEntries(state: GameState): KnowledgeEntry[] {
  return KNOWLEDGE.filter((e) => isKnown(state, e));
}

/** Held at some point (old saves have no seen list, so the bag counts too). */
function hasSeen(state: GameState, itemId: string): boolean {
  return !!state.seen?.[itemId] || countItem(state, itemId as never) > 0;
}

/**
 * A recipe not made yet, but every material has passed through the player's
 * hands and their trade level is high enough. The book shows it as a page to
 * try, so a new player is never stuck guessing the first tools.
 */
export function isHinted(state: GameState, entry: KnowledgeEntry): boolean {
  if (entry.kind !== 'recipe' || isKnown(state, entry)) return false;
  const r = entry.recipe;
  if (tradeLevel(state, r.trade) < r.level) return false;
  return r.ingredients.every((i) => hasSeen(state, i.itemId));
}

/** Known entries plus hinted recipes: everything the book lists. */
export function bookEntries(state: GameState): KnowledgeEntry[] {
  return KNOWLEDGE.filter((e) => isKnown(state, e) || isHinted(state, e));
}
