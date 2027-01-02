import { describe, expect, it } from 'vitest';
import {
  formatVerifiedSourceLabel,
  isVegetarianSafeRecipe,
  scoreVerifiedRecipe,
} from '../recipes/web-discovery';

describe('verified web recipe discovery helpers', () => {
  it('ranks multi-rated high-score recipes above single-rating, unrated, and low-rated ones', () => {
    const popular = scoreVerifiedRecipe({
      ratingValue: 4.8,
      ratingCount: 85,
      hasInstantPotMethod: false,
      ingredients: ['a', 'b', 'c', 'd', 'e'],
    });
    const singleFive = scoreVerifiedRecipe({
      ratingValue: 5.0,
      ratingCount: 1,
      hasInstantPotMethod: false,
      ingredients: ['a', 'b', 'c', 'd', 'e'],
    });
    const unrated = scoreVerifiedRecipe({
      ratingValue: null,
      ratingCount: null,
      hasInstantPotMethod: false,
      ingredients: ['a', 'b', 'c', 'd', 'e'],
    });
    const lowRated = scoreVerifiedRecipe({
      ratingValue: 3.2,
      ratingCount: 12,
      hasInstantPotMethod: false,
      ingredients: ['a', 'b', 'c', 'd', 'e'],
    });

    expect(popular).toBeGreaterThan(singleFive);
    expect(singleFive).toBeGreaterThan(unrated);
    expect(unrated).toBeGreaterThan(lowRated);
  });

  it('gives an Instant Pot tie-break bonus', () => {
    const withIp = scoreVerifiedRecipe({
      ratingValue: 4.9,
      ratingCount: 25,
      hasInstantPotMethod: true,
      ingredients: ['a', 'b', 'c', 'd', 'e'],
    });
    const withoutIp = scoreVerifiedRecipe({
      ratingValue: 4.9,
      ratingCount: 25,
      hasInstantPotMethod: false,
      ingredients: ['a', 'b', 'c', 'd', 'e'],
    });
    expect(withIp).toBeGreaterThan(withoutIp);
  });

  it('filters out meat and seafood while allowing vegetarian and egg recipes', () => {
    expect(
      isVegetarianSafeRecipe('Instant Pot Dal Palak', ['masoor dal', 'spinach', 'vegetable broth'])
    ).toBe(true);
    expect(isVegetarianSafeRecipe('Instant Pot Egg Curry', ['6 eggs', 'onion', 'tomato'])).toBe(
      true
    );
    expect(isVegetarianSafeRecipe('Paneer Kurma', ['paneer', 'coconut milk', 'peas'])).toBe(true);

    expect(isVegetarianSafeRecipe('Chicken Curry', ['chicken thighs', 'onion'])).toBe(false);
    expect(isVegetarianSafeRecipe('Kerala Fish Moilee', ['fish fillets', 'coconut milk'])).toBe(
      false
    );
    expect(isVegetarianSafeRecipe('Prawn Fry', ['prawns', 'pepper'])).toBe(false);
    expect(isVegetarianSafeRecipe('Vegetable Soup', ['carrots', 'chicken stock'])).toBe(false);
  });

  it('formats verified source labels with domain and real community rating', () => {
    expect(formatVerifiedSourceLabel('indianhealthyrecipes.com', 4.9, 142)).toBe(
      'indianhealthyrecipes.com · 4.9★ (142)'
    );
    expect(formatVerifiedSourceLabel('www.cookwithmanali.com', 5, null)).toBe(
      'cookwithmanali.com · 5.0★'
    );
    expect(formatVerifiedSourceLabel('pipingpotcurry.com', null, null)).toBe(
      'pipingpotcurry.com'
    );
  });
});
