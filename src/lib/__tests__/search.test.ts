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

  it('filters hierarchically by region and matches region aliases in search', () => {
    expect(filterRecipes(DEMO_RECIPES, '', 'India')).toHaveLength(4);
    expect(filterRecipes(DEMO_RECIPES, '', 'India > South Indian')).toHaveLength(2);
    expect(filterRecipes(DEMO_RECIPES, '', 'India > South Indian > Kerala')).toHaveLength(2);

    // Keyword search for "indian" matches Kerala recipes too
    expect(
      filterRecipes(DEMO_RECIPES, 'indian').some((r) => r.slug === 'instant-pot-raw-mango-rasam')
    ).toBe(true);

    expect(getDistinctRegions(DEMO_RECIPES)).toEqual([
      'India',
      'India > South Indian > Kerala',
    ]);
  });
});
