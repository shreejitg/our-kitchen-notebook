import { describe, expect, it } from 'vitest';
import {
  formatQuantity,
  formatScaleFactor,
  parseNumericQuantity,
  scaleQuantity,
} from '../recipes/portion';

describe('portion utilities', () => {
  it('scales numeric quantities and preserves null', () => {
    expect(scaleQuantity(1, 4, 2)).toBe(0.5);
    expect(scaleQuantity(1.5, 4, 6)).toBe(2.25);
    expect(scaleQuantity(null, 4, 8)).toBeNull();
  });

  it('formats quantities with clean Unicode fractions', () => {
    expect(formatQuantity(0.25)).toBe('¼');
    expect(formatQuantity(0.5)).toBe('½');
    expect(formatQuantity(0.75)).toBe('¾');
    expect(formatQuantity(1.5)).toBe('1 ½');
    expect(formatQuantity(1 / 3)).toBe('⅓');
    expect(formatQuantity(2)).toBe('2');
    expect(formatQuantity(null)).toBe('');
  });

  it('formats scale factor labels', () => {
    expect(formatScaleFactor(4, 4)).toBe('1× (Base)');
    expect(formatScaleFactor(4, 6)).toBe('1.5×');
    expect(formatScaleFactor(4, 2)).toBe('0.5×');
  });

  it('parses fractions and mixed numbers from text', () => {
    expect(parseNumericQuantity('1 1/2')).toBe(1.5);
    expect(parseNumericQuantity('3/4')).toBe(0.75);
    expect(parseNumericQuantity('½')).toBe(0.5);
    expect(parseNumericQuantity('2.5')).toBe(2.5);
    expect(parseNumericQuantity('to taste')).toBeNull();
  });
});
