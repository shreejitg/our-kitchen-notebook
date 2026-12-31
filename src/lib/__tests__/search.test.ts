import { describe, expect, it } from 'vitest';
import { DEMO_RECIPES } from '../recipes/demo-data';
import { filterRecipes, getDistinctRegions } from '../recipes/search';

describe('recipe search', () => {
  it('matches keywords across title, ingredients, and notes', () => {
    expect(filterRecipes(DEMO_RECIPES, 'raw mango').map((r) => r.slug)).toEqual([
      'instant-pot-raw-mango-rasam',
    ]);
    // Ingredient match
    expect(filterRecipes(DEMO_RECIPES, 'masoor').map((r) => r.slug)).toEqual([
      'spinach-dal-instant-pot-dal-palak',
    ]);
    // Notes match across multiple words
    expect(filterRecipes(DEMO_RECIPES, 'double gravy').map((r) => r.slug)).toEqual([
      'instant-pot-egg-curry',
    ]);
  });

  it('filters by region and extracts distinct regions', () => {
    const kerala = filterRecipes(DEMO_RECIPES, '', 'South Indian (Kerala)');
    expect(kerala).toHaveLength(2);
    expect(getDistinctRegions(DEMO_RECIPES)).toEqual([
      'Indian',
      'South Indian (Kerala)',
    ]);
  });
});
