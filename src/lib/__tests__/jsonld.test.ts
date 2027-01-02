import { describe, expect, it } from 'vitest';
import {
  extractJsonLdRecipeFromHtml,
  formatInstructionsForPrompt,
  formatIsoDuration,
  parseServingsFromYield,
} from '../extractor/jsonld';

describe('jsonld extractor', () => {
  it('extracts a Recipe node nested inside @graph with HowToSection instructions', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                { "@type": "WebPage", "name": "Blog" },
                {
                  "@type": ["Recipe"],
                  "name": "Dal Palak",
                  "recipeYield": ["4 servings"],
                  "prepTime": "PT10M",
                  "cookTime": "PT1H5M",
                  "recipeIngredient": ["1 cup lentils", "2 cups &amp; more spinach"],
                  "recipeInstructions": [
                    { "@type": "HowToStep", "text": "Rinse lentils thoroughly." },
                    {
                      "@type": "HowToSection",
                      "name": "Finish",
                      "itemListElement": [
                        { "@type": "HowToStep", "text": "Stir in spinach &amp; lemon." }
                      ]
                    }
                  ]
                }
              ]
            }
          </script>
        </head>
      </html>
    `;

    const extracted = extractJsonLdRecipeFromHtml(html);
    expect(extracted).not.toBeNull();
    expect(extracted?.name).toBe('Dal Palak');
    expect(extracted?.servings).toBe(4);
    expect(extracted?.prepTime).toBe('10 min');
    expect(extracted?.cookTime).toBe('1 hr 5 min');
    expect(extracted?.ingredients).toEqual(['1 cup lentils', '2 cups & more spinach']);
    expect(extracted?.instructions).toEqual([
      'Rinse lentils thoroughly.',
      'Stir in spinach & lemon.',
    ]);
    expect(extracted?.instructionSections).toEqual([
      { name: null, steps: ['Rinse lentils thoroughly.'] },
      { name: 'Finish', steps: ['Stir in spinach & lemon.'] },
    ]);
  });

  it('preserves multi-method section headers for Instant Pot vs Stovetop prompts', () => {
    const html = `
      <script type="application/ld+json">
        {
          "@type": "Recipe",
          "name": "Dal Palak",
          "recipeIngredient": ["1 cup lentils"],
          "recipeInstructions": [
            {
              "@type": "HowToSection",
              "name": "Stovetop Method",
              "itemListElement": [{ "@type": "HowToStep", "text": "Boil in a saucepan." }]
            },
            {
              "@type": "HowToSection",
              "name": "Instant Pot Method",
              "itemListElement": [{ "@type": "HowToStep", "text": "Pressure cook 8 min." }]
            }
          ]
        }
      </script>
    `;

    const extracted = extractJsonLdRecipeFromHtml(html)!;
    const formatted = formatInstructionsForPrompt(extracted);
    expect(formatted).toContain('[Section: Stovetop Method]');
    expect(formatted).toContain('[Section: Instant Pot Method]');
    expect(formatted).toContain('Pressure cook 8 min.');
  });

  it('formats ISO durations and parses servings safely', () => {
    expect(formatIsoDuration('PT25M')).toBe('25 min');
    expect(formatIsoDuration('PT2H')).toBe('2 hr');
    expect(parseServingsFromYield('Makes 6 bowls')).toBe(6);
    expect(parseServingsFromYield('Unknown')).toBeNull();
  });

  it('extracts aggregateRating with reviewCount fallback and handles missing ratings cleanly', () => {
    const withRatingCount = extractJsonLdRecipeFromHtml(`
      <script type="application/ld+json">
        {
          "@type": "Recipe",
          "name": "Cabbage Poriyal",
          "author": { "@type": "Person", "name": "Swasthi" },
          "recipeIngredient": ["1 cabbage", "2 tbsp coconut", "1 tsp mustard seeds"],
          "recipeInstructions": ["Temper mustard.", "Cook cabbage."],
          "aggregateRating": { "@type": "AggregateRating", "ratingValue": "4.9", "ratingCount": "142", "reviewCount": "18" }
        }
      </script>
    `);
    expect(withRatingCount?.ratingValue).toBe(4.9);
    expect(withRatingCount?.ratingCount).toBe(142);
    expect(withRatingCount?.author).toBe('Swasthi');

    const withReviewFallback = extractJsonLdRecipeFromHtml(`
      <script type="application/ld+json">
        {
          "@type": "Recipe",
          "name": "Beans Thoran",
          "recipeIngredient": ["beans", "coconut", "salt"],
          "recipeInstructions": ["Steam beans.", "Add coconut."],
          "aggregateRating": { "@type": "AggregateRating", "ratingValue": 4.75, "reviewCount": 27 }
        }
      </script>
    `);
    expect(withReviewFallback?.ratingValue).toBe(4.75);
    expect(withReviewFallback?.ratingCount).toBe(27);

    const withoutRating = extractJsonLdRecipeFromHtml(`
      <script type="application/ld+json">
        {
          "@type": "Recipe",
          "name": "Plain Dal",
          "recipeIngredient": ["dal", "water", "salt"],
          "recipeInstructions": ["Boil dal.", "Add salt."]
        }
      </script>
    `);
    expect(withoutRating?.ratingValue).toBeNull();
    expect(withoutRating?.ratingCount).toBeNull();
  });
});
