import { describe, expect, it } from 'vitest';
import {
  buildSundayCartPlainText,
  formatPantryDisplayName,
  mapGroceryCategoryToPantryCategory,
  matchIngredientToPantryDeterministic,
} from '../weekly/groceries';
import type { PantryItem } from '@/types/recipe';

const SAMPLE_PANTRY: PantryItem[] = [
  {
    id: 'p1',
    name: 'Red / Yellow Lentils (Dal)',
    aliases: ['toor dal', 'moong dal', 'masoor dal'],
    category: 'Grains & Lentils',
    in_stock: true,
    is_bulk_staple: true,
    last_ordered_at: '2026-12-20',
    updated_by_email: null,
    updated_at: '2026-12-20T00:00:00Z',
  },
  {
    id: 'p2',
    name: 'Turmeric Powder',
    aliases: ['turmeric', 'haldi'],
    category: 'Spices & Masalas',
    in_stock: true,
    is_bulk_staple: true,
    last_ordered_at: null,
    updated_by_email: null,
    updated_at: '2026-12-20T00:00:00Z',
  },
];

describe('pantry matcher and cart formatter', () => {
  it('matches Indian ingredient aliases to bulk pantry staples', () => {
    expect(matchIngredientToPantryDeterministic('1 cup masoor dal, rinsed', SAMPLE_PANTRY)?.id).toBe('p1');
    expect(matchIngredientToPantryDeterministic('haldi', SAMPLE_PANTRY)?.id).toBe('p2');
    expect(matchIngredientToPantryDeterministic('baby spinach', SAMPLE_PANTRY)).toBeNull();
    expect(matchIngredientToPantryDeterministic('hot water', SAMPLE_PANTRY)).toBeNull();
  });

  it('builds a clean plain-text Sunday cart email body for Gemini @Gmail parsing', () => {
    const text = buildSundayCartPlainText({
      weekStart: '2027-01-10',
      storeName: 'Narmada Indian Store',
      meals: [{ title: 'Spinach Dal', target_servings: 4 }],
      items: [
        {
          name: 'baby spinach',
          qty_display: '2 cups',
          category: 'Produce',
          from_recipes: ['Spinach Dal'],
          checked: false,
        },
      ],
      skippedCount: 5,
    });

    expect(text).toContain('Store: Narmada Indian Store');
    expect(text).toContain('- 2 cups baby spinach');
    expect(text).toContain('5 in-stock pantry items were automatically skipped');
  });

  it('maps grocery aisle categories to canonical pantry categories', () => {
    expect(mapGroceryCategoryToPantryCategory('Produce')).toBe('Produce Staples');
    expect(mapGroceryCategoryToPantryCategory('  lentils & grains ')).toBe('Grains & Lentils');
    expect(mapGroceryCategoryToPantryCategory('Spices & Masalas')).toBe('Spices & Masalas');
    expect(mapGroceryCategoryToPantryCategory('Pantry & Canned')).toBe('Pantry & Oils');
    expect(mapGroceryCategoryToPantryCategory('Dairy & Eggs')).toBe('Other');
    expect(mapGroceryCategoryToPantryCategory('Frozen')).toBe('Other');
    expect(mapGroceryCategoryToPantryCategory('Other')).toBe('Other');
  });

  it('formats raw grocery names cleanly for pantry display', () => {
    expect(formatPantryDisplayName('fresh lemon juice')).toBe('Fresh Lemon Juice');
    expect(formatPantryDisplayName('  baby   SPINACH  ')).toBe('Baby Spinach');
    expect(formatPantryDisplayName('cilantro')).toBe('Cilantro');
  });
});
