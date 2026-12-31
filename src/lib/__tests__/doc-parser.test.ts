import { describe, expect, it } from 'vitest';
import {
  detectSourceType,
  extractLinkInfo,
  isTriedCellChecked,
  parseAutomationDocMarkdown,
} from '../sync/doc-parser';

describe('doc-parser', () => {
  it('parses the 9-column Recipes table with blank spacer column, duplicate YouTube URLs, and General tips', () => {
    const markdown = `# **Recipes**

| **Title** | **Link** | **General Flavor Profile** |  | **Region** | **Why to Try It** | **Schedule?** | **Tried?** | **Notes** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spinach Dal (Instant Pot Dal Palak) | [Recipe](https://profusioncurry.com/spinach-daal/) | Warm, comforting |  | Indian | High protein, 25 mins | - [ ] | - [x] | Needed 2x salt; thin with hot water |
| Instant Pot Egg Curry | [Recipe](https://profusioncurry.com/egg-curry/) | Rich, savory |  | Indian | High protein, 20 mins | - | - [ ] | Double onion & tomato |
| Instant Pot Raw Mango Rasam | [Video (2:32)](https://www.youtube.com/watch?v=zWB3oTcI8QM) | Tangy, bright |  | South Indian (Kerala) | Vitamin C + dal | - | [X] | IP adaptation of Chef Ajay Chopra |
| Instant Pot French Beans & Carrot Thoran | [Video (10:24)](https://www.youtube.com/watch?v=zWB3oTcI8QM) | Light, savory |  | South Indian (Kerala) | Fiber & veggies | - | YES | Sauté only, skip pressure cooking |

## **Scheduling**

| **Date** | **Title** | **Link** | **Ingredients** |
| --- | --- | --- | --- |
| 2026-12-20 | Should Be Ignored | [Recipe](https://example.com/ignored) | 1 cup rice |

## **Pantry (Multi-Week Items)**

| **Item** | **Have?** | **Last Bought** |
| --- | --- | --- |
| Basmati Rice | - [x] | 2026-12-20 |

## General tips

- Taste the salt at the end after the dish cools down.
- If a recipe calls for both ginger and garlic, replace them with ginger garlic paste.
`;

    const result = parseAutomationDocMarkdown(markdown);

    expect(result.rows).toHaveLength(4);
    expect(result.triedRows).toHaveLength(3);

    // Spinach Dal (checked with `- [x]`, spacer column handled)
    expect(result.rows[0]).toMatchObject({
      title: 'Spinach Dal (Instant Pot Dal Palak)',
      sourceUrl: 'https://profusioncurry.com/spinach-daal/',
      sourceLabel: 'Recipe',
      sourceType: 'website',
      region: 'Indian',
      flavorProfile: 'Warm, comforting',
      whyToTry: 'High protein, 25 mins',
      tried: true,
      notes: 'Needed 2x salt; thin with hot water',
    });

    // Egg Curry (unchecked)
    expect(result.rows[1].tried).toBe(false);

    // Duplicate YouTube URL rows retain distinct timestamp labels
    expect(result.rows[2]).toMatchObject({
      title: 'Instant Pot Raw Mango Rasam',
      sourceUrl: 'https://www.youtube.com/watch?v=zWB3oTcI8QM',
      sourceLabel: 'Video (2:32)',
      sourceType: 'video',
      tried: true,
    });
    expect(result.rows[3]).toMatchObject({
      title: 'Instant Pot French Beans & Carrot Thoran',
      sourceUrl: 'https://www.youtube.com/watch?v=zWB3oTcI8QM',
      sourceLabel: 'Video (10:24)',
      sourceType: 'video',
      tried: true,
    });

    // General tips captured cleanly
    expect(result.tips).toEqual([
      'Taste the salt at the end after the dish cools down.',
      'If a recipe calls for both ginger and garlic, replace them with ginger garlic paste.',
    ]);
  });

  it('recognizes checked and unchecked Tried? cell formats', () => {
    expect(isTriedCellChecked('[x]')).toBe(true);
    expect(isTriedCellChecked('- [X]')).toBe(true);
    expect(isTriedCellChecked('☑')).toBe(true);
    expect(isTriedCellChecked('✅')).toBe(true);
    expect(isTriedCellChecked('✓')).toBe(true);
    expect(isTriedCellChecked('yes')).toBe(true);
    expect(isTriedCellChecked('2026-12-27')).toBe(true);

    expect(isTriedCellChecked('')).toBe(false);
    expect(isTriedCellChecked('-')).toBe(false);
    expect(isTriedCellChecked('[ ]')).toBe(false);
    expect(isTriedCellChecked('- [ ]')).toBe(false);
    expect(isTriedCellChecked('No')).toBe(false);
    expect(isTriedCellChecked('☐')).toBe(false);
  });

  it('extracts links and detects video vs website source types', () => {
    expect(extractLinkInfo('[Video (2:32)](https://youtu.be/abc123)')).toEqual({
      label: 'Video (2:32)',
      url: 'https://youtu.be/abc123',
    });
    expect(detectSourceType('https://youtu.be/abc123', 'Video (2:32)')).toBe('video');
    expect(detectSourceType('https://profusioncurry.com/dal/', 'Recipe')).toBe('website');
    expect(detectSourceType(null, null)).toBe('manual');
  });
});
