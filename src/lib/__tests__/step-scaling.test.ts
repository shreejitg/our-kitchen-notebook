import { describe, expect, it } from 'vitest';
import { parseScaledStepSegments, stripStepTokens } from '../recipes/portion';

describe('inline step quantity scaling', () => {
  it('scales {{qty|unit}} tokens dynamically when servings change', () => {
    const step = 'Add {{1|cup}} rinsed masoor dal, {{0.5|tsp}} turmeric, and {{2.5|cups}} water.';
    const scaled = parseScaledStepSegments(step, 4, 6);

    expect(scaled).toEqual([
      { type: 'text', value: 'Add ' },
      { type: 'quantity', value: '1 ½ cup' },
      { type: 'text', value: ' rinsed masoor dal, ' },
      { type: 'quantity', value: '¾ tsp' },
      { type: 'text', value: ' turmeric, and ' },
      { type: 'quantity', value: '3 ¾ cups' },
      { type: 'text', value: ' water.' },
    ]);
  });

  it('handles unitless tokens and strips tokens cleanly to plain text', () => {
    const step = 'Place {{6|}} eggs on the trivet with {{0.5|cup}} water.';
    expect(stripStepTokens(step, 4, 2)).toBe('Place 3 eggs on the trivet with ¼ cup water.');
  });

  it('leaves plain steps without tokens unchanged', () => {
    const step = 'Pressure cook on High for 5 minutes.';
    expect(parseScaledStepSegments(step, 4, 8)).toEqual([
      { type: 'text', value: 'Pressure cook on High for 5 minutes.' },
    ]);
  });
});
