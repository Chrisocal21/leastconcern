/**
 * Knowledge: the one list of everything a player can know (docs/KNOWLEDGE_SYSTEM.md).
 * Today every entry is a tarp recipe, learned by doing. Later layers (found
 * manuals, taught skills, the library) add sources on the same ids.
 */
import type { GameState } from '../core/GameState';
import { RECIPES, type Recipe } from './crafting';

export interface KnowledgeEntry {
  id: string;
  kind: 'recipe';
  recipe: Recipe;
}

export const KNOWLEDGE: KnowledgeEntry[] = RECIPES.map((recipe) => ({
  id: recipe.id,
  kind: 'recipe' as const,
  recipe,
}));

export function isKnown(state: GameState, id: string): boolean {
  return id in state.knowledge;
}

export function knownEntries(state: GameState): KnowledgeEntry[] {
  return KNOWLEDGE.filter((e) => isKnown(state, e.id));
}
