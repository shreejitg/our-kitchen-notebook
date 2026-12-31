import type { Recipe } from '@/types/recipe';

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
  if (region && region !== 'All') {
    if (recipe.region.trim().toLowerCase() !== region.trim().toLowerCase()) {
      return false;
    }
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
    const trimmed = recipe.region.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}
