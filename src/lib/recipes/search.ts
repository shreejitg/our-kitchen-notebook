import type { Recipe } from '@/types/recipe';
import {
  getRegionSearchTokens,
  matchesRegionFilter,
  normalizeRegionTag,
  parseRegionHierarchy,
} from './regions';

export function buildSearchHaystack(recipe: Recipe): string {
  const ingredientText = (recipe.ingredients || [])
    .map((ing) => [ing.item, ing.unit, ing.section, ing.modification].filter(Boolean).join(' '))
    .join(' ');

  const stepText = (recipe.steps || [])
    .map((step) => [step.text, step.modification].filter(Boolean).join(' '))
    .join(' ');

  return [
    recipe.title,
    recipe.doc_title,
    recipe.region,
    ...getRegionSearchTokens(recipe.region),
    recipe.flavor_profile,
    recipe.why_to_try,
    recipe.doc_notes,
    recipe.custom_notes,
    recipe.source_label,
    ingredientText,
    stepText,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function matchesRecipeQuery(
  recipe: Recipe,
  query?: string | null,
  region?: string | null
): boolean {
  if (!matchesRegionFilter(recipe.region, region)) {
    return false;
  }

  const normalizedQuery = (query || '').trim().toLowerCase();
  if (!normalizedQuery) return true;

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const haystack = buildSearchHaystack(recipe);

  // Every space-separated keyword must match somewhere in the recipe
  return terms.every((term) => haystack.includes(term));
}

export function filterRecipes(
  recipes: Recipe[],
  query?: string | null,
  region?: string | null
): Recipe[] {
  return recipes.filter((recipe) => matchesRecipeQuery(recipe, query, region));
}

export function getDistinctRegions(recipes: Recipe[]): string[] {
  const seen = new Map<string, string>();
  for (const recipe of recipes) {
    const normalized = normalizeRegionTag(recipe.region);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, normalized);
    }
  }
  return Array.from(seen.values()).sort((a, b) => {
    const pa = parseRegionHierarchy(a);
    const pb = parseRegionHierarchy(b);
    if (pa.country === 'India' && pb.country !== 'India') return -1;
    if (pb.country === 'India' && pa.country !== 'India') return 1;
    return a.localeCompare(b);
  });
}
