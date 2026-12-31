import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type { Ingredient, RecipeStep, SourceType } from '@/types/recipe';
import { getGeminiModel } from '@/lib/supabase/config';
import { parseNumericQuantity } from '@/lib/recipes/portion';
import {
  extractJsonLdRecipeFromHtml,
  fetchPageHtml,
  stripHtmlToReadableText,
} from './jsonld';

export interface ExtractionInput {
  title: string;
  sourceUrl: string | null;
  sourceLabel: string | null;
  sourceType: SourceType;
  docNotes: string;
}

export interface ExtractionResult {
  baseServings: number;
  prepTime: string;
  cookTime: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  method:
    | 'jsonld+gemini'
    | 'html+gemini'
    | 'jsonld'
    | 'video+gemini'
    | 'notes+gemini'
    | 'notes';
}

export function computeDocSyncHash(input: {
  sourceUrl: string | null;
  sourceLabel: string | null;
  docNotes: string;
}): string {
  const payload = JSON.stringify({
    sourceUrl: (input.sourceUrl || '').trim(),
    sourceLabel: (input.sourceLabel || '').trim(),
    docNotes: (input.docNotes || '').trim(),
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

const RECIPE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    baseServings: {
      type: Type.INTEGER,
      description: 'Number of base servings for this recipe (default 4 if unspecified).',
    },
    prepTime: {
      type: Type.STRING,
      description: 'Short prep time string like "10 min" or "" if unknown.',
    },
    cookTime: {
      type: Type.STRING,
      description: 'Short cook time string like "25 min" or "" if unknown.',
    },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          qty: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Numeric base quantity for scaling, or null for "to taste".',
          },
          unit: {
            type: Type.STRING,
            description: 'Unit like cup, tbsp, tsp, g, oz, cloves, whole, or empty string.',
          },
          item: {
            type: Type.STRING,
            description: 'Ingredient description without leading quantity/unit.',
          },
          section: {
            type: Type.STRING,
            nullable: true,
            description: 'Optional grouping label like "Tadka" or "For serving".',
          },
        },
        required: ['qty', 'unit', 'item'],
      },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: {
            type: Type.STRING,
            description: 'Clear, concise cooking step instruction.',
          },
        },
        required: ['text'],
      },
    },
  },
  required: ['baseServings', 'prepTime', 'cookTime', 'ingredients', 'steps'],
};

function sanitizeGeminiOutput(raw: unknown): {
  baseServings: number;
  prepTime: string;
  cookTime: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawServings = Number(obj.baseServings);
  const baseServings =
    Number.isInteger(rawServings) && rawServings >= 1 && rawServings <= 100
      ? rawServings
      : 4;

  const ingredients: Ingredient[] = Array.isArray(obj.ingredients)
    ? obj.ingredients
        .map((entry): Ingredient | null => {
          if (!entry || typeof entry !== 'object') return null;
          const e = entry as Record<string, unknown>;
          const item = typeof e.item === 'string' ? e.item.trim() : '';
          if (!item) return null;
          const qtyVal =
            typeof e.qty === 'number' && Number.isFinite(e.qty) && e.qty > 0
              ? e.qty
              : null;
          return {
            qty: qtyVal,
            unit: typeof e.unit === 'string' ? e.unit.trim() : '',
            item,
            section: typeof e.section === 'string' && e.section.trim() ? e.section.trim() : null,
            modification: null,
          };
        })
        .filter((x): x is Ingredient => x !== null)
    : [];

  const steps: RecipeStep[] = Array.isArray(obj.steps)
    ? obj.steps
        .map((entry): RecipeStep | null => {
          if (!entry || typeof entry !== 'object') return null;
          const e = entry as Record<string, unknown>;
          const text = typeof e.text === 'string' ? e.text.trim() : '';
          if (!text) return null;
          return {
            text,
            modification: null,
          };
        })
        .filter((x): x is RecipeStep => x !== null)
    : [];

  return {
    baseServings,
    prepTime: typeof obj.prepTime === 'string' ? obj.prepTime.trim() : '',
    cookTime: typeof obj.cookTime === 'string' ? obj.cookTime.trim() : '',
    ingredients,
    steps,
  };
}

/**
 * Best-effort deterministic parser for a single plain-text ingredient line when
 * Gemini API is not configured.
 */
function parseIngredientLineDeterministically(line: string): Ingredient {
  const cleaned = line.trim();
  const qtyMatch = cleaned.match(
    /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓½⅔¾⅞]|\d+\s*[⅛¼⅓½⅔¾⅞])\s*(cups?|tbsp\.?|tablespoons?|tsp\.?|teaspoons?|oz\.?|ounces?|lbs?\.?|pounds?|g|grams?|kg|ml|cloves?|cans?|whole|large|medium|small|stalks?|leaves|handfuls?|inch|pinch)?\s+(.*)$/i
  );

  if (qtyMatch) {
    const qty = parseNumericQuantity(qtyMatch[1]);
    return {
      qty,
      unit: (qtyMatch[2] || '').replace(/\.$/, '').trim(),
      item: qtyMatch[3].trim() || cleaned,
      modification: null,
    };
  }

  return { qty: null, unit: '', item: cleaned, modification: null };
}

function buildNotesFallback(docNotes: string): ExtractionResult {
  const sentences = docNotes
    .split(/(?<=[.;])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    baseServings: 4,
    prepTime: '',
    cookTime: '',
    ingredients: [],
    steps: sentences.map((text) => ({ text, modification: null })),
    method: 'notes',
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your-google-ai-studio-gemini-api-key') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

const SHARED_INSTRUCTIONS = `You are structuring a home-cooked recipe for a personal family cookbook.
- Keep all base ingredients with clean numeric quantities (qty) for portion scaling, using decimals (e.g., 0.5 for 1/2, 1.5 for 1 1/2). Use null only for "to taste".
- Apply ALL adjustments from the user's personal Notes directly into the final ingredient quantities/items and step-by-step instructions as if they were the canonical recipe (e.g., if Notes say "Needed 2x salt", put the doubled salt qty directly in the ingredient; if Notes say "Double onions, tomato, water and 1.5x spices", output the doubled/1.5x amounts directly; fold Instant Pot timing or thinning instructions straight into the step text).
- Do NOT frame anything as a "tweak", "modification", or comparison to the original recipe.
- Do not fabricate unrelated dishes. Return strictly valid JSON matching the schema.`;

/**
 * Extracts structured ingredients, portions, preparation steps, and personal
 * modifications from either a recipe website URL or a YouTube video URL.
 */
export async function extractStructuredRecipe(
  input: ExtractionInput
): Promise<ExtractionResult> {
  const ai = getGeminiClient();
  const model = getGeminiModel();

  // Case 1: Video link (e.g. YouTube)
  if (input.sourceType === 'video' && input.sourceUrl) {
    if (ai) {
      try {
        const prompt = `${SHARED_INSTRUCTIONS}

Target recipe title: "${input.title}"
Video link label / timestamp hint: "${input.sourceLabel || 'Video'}"
User's personal Notes (often contains exact Instant Pot adaptation): "${input.docNotes || 'None'}"

IMPORTANT: A single YouTube video may contain multiple recipes. Focus ONLY on "${input.title}" (around "${input.sourceLabel || 'the relevant segment'}"). Return the full structured ingredients and step-by-step instructions with the user's Notes folded directly into the recipe.`;

        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { fileData: { fileUri: input.sourceUrl } },
                { text: prompt },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseJsonSchema: RECIPE_RESPONSE_SCHEMA,
          },
        });

        const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
        if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
          return { ...parsed, method: 'video+gemini' };
        }
      } catch {
        // Fall through to notes-only extraction
      }
    }
  }

  // Case 2: Website URL -> try JSON-LD first, then HTML fallback
  if (input.sourceType === 'website' && input.sourceUrl) {
    const html = await fetchPageHtml(input.sourceUrl);
    if (html) {
      const jsonLd = extractJsonLdRecipeFromHtml(html);

      if (jsonLd && (jsonLd.ingredients.length > 0 || jsonLd.instructions.length > 0)) {
        if (ai) {
          try {
            const prompt = `${SHARED_INSTRUCTIONS}

Recipe title: "${input.title}"
Base recipe extracted from website JSON-LD:
- Servings: ${jsonLd.servings ?? 'unknown'}
- Prep time: ${jsonLd.prepTime || 'unknown'}
- Cook time: ${jsonLd.cookTime || 'unknown'}
- Ingredients:
${jsonLd.ingredients.map((i) => `  - ${i}`).join('\n')}
- Instructions:
${jsonLd.instructions.map((s, idx) => `  ${idx + 1}. ${s}`).join('\n')}

User's personal Notes from Google Doc:
"${input.docNotes || 'None'}"`;

            const response = await ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseJsonSchema: RECIPE_RESPONSE_SCHEMA,
              },
            });

            const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
            if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
              return { ...parsed, method: 'jsonld+gemini' };
            }
          } catch {
            // Fall through to deterministic JSON-LD result
          }
        }

        // Deterministic JSON-LD fallback (works even without GEMINI_API_KEY)
        return {
          baseServings: jsonLd.servings ?? 4,
          prepTime: jsonLd.prepTime,
          cookTime: jsonLd.cookTime,
          ingredients: jsonLd.ingredients.map(parseIngredientLineDeterministically),
          steps: jsonLd.instructions.map((text) => ({ text, modification: null })),
          method: 'jsonld',
        };
      }

      // No JSON-LD found on page — ask Gemini to extract from stripped page text
      if (ai) {
        try {
          const textExcerpt = stripHtmlToReadableText(html, 16000);
          const prompt = `${SHARED_INSTRUCTIONS}

Recipe title: "${input.title}"
User's personal Notes: "${input.docNotes || 'None'}"

Extract the base recipe from this webpage text:
${textExcerpt}`;

          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseJsonSchema: RECIPE_RESPONSE_SCHEMA,
            },
          });

          const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
          if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
            return { ...parsed, method: 'html+gemini' };
          }
        } catch {
          // Fall through to notes extraction
        }
      }
    }
  }

  // Case 3: Notes-only extraction (useful when a site blocks scraping or for video fallback)
  if (ai && input.docNotes.trim()) {
    try {
      const prompt = `${SHARED_INSTRUCTIONS}

We could not fetch the external source directly. Build the structured recipe using the title and the user's detailed Notes below (which often contain the full adapted ingredients & instructions).

Recipe title: "${input.title}"
User's Notes:
"${input.docNotes}"`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: RECIPE_RESPONSE_SCHEMA,
        },
      });

      const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
      if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
        return { ...parsed, method: 'notes+gemini' };
      }
    } catch {
      // Fall through to deterministic notes fallback
    }
  }

  return buildNotesFallback(input.docNotes);
}
