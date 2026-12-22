/**
 * Knowledge: the one list of everything a player can know (docs/KNOWLEDGE_SYSTEM.md).
 * Recipes are learned by doing on the tarp. Structures are known from the
 * start for now; later they can be gated behind found blueprints and
 * workspaces using the same ids.
 */
import type { GameState } from '../core/GameState';
import { BUILD_DEFS, type BuildDef } from '../building/pieces';
import { RECIPES, type Recipe } from './crafting';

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
