import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  Ingredient,
  NutritionProfile,
  Recipe,
  RecipeStep,
  SourceType,
} from '@/types/recipe';
import { getGeminiModel } from '@/lib/supabase/config';
import { parseNumericQuantity } from '@/lib/recipes/portion';
import { normalizeRegionTag, REGION_PROMPT_GUIDANCE } from '@/lib/recipes/regions';
import type { VoiceEditProposal, VoiceNewRecipeDraft } from '@/lib/recipes/voice';
import {
  extractJsonLdRecipeFromHtml,
  fetchPageHtml,
  formatInstructionsForPrompt,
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
  nutritionProfile?: NutritionProfile;
  method:
    | 'jsonld+gemini'
    | 'html+gemini'
    | 'jsonld'
    | 'video+gemini'
    | 'notes+gemini'
    | 'notes';
  warning?: string;
}

export interface GeminiHealthResult {
  configured: boolean;
  model: string;
  ok: boolean;
  error?: string;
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
            description:
              'Clear, concise cooking step instruction using inline {{qty|unit}} tokens for every ingredient measurement (e.g., "Add {{1|cup}} rinsed masoor dal and {{2.5|cups}} water").',
          },
        },
        required: ['text'],
      },
    },
    nutritionProfile: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        primary_protein: {
          type: Type.STRING,
          description: 'Main protein source (e.g. "Lentils", "Paneer", "Eggs", "Chickpeas", "Tofu").',
        },
        highlights: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Up to 4 short nutrition tags like "High Protein", "High Iron", "Vitamin C", "High Fiber", "Low Sodium", "Low Cholesterol".',
        },
        dietary_tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Short tags like "Vegetarian", "Instant Pot", "One-Pot", "Gluten-Free", "Contains Egg".',
        },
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
  nutritionProfile?: NutritionProfile;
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

  let nutritionProfile: NutritionProfile | undefined;
  if (obj.nutritionProfile && typeof obj.nutritionProfile === 'object') {
    const np = obj.nutritionProfile as Record<string, unknown>;
    nutritionProfile = {
      primary_protein:
        typeof np.primary_protein === 'string' ? np.primary_protein.trim() : '',
      highlights: Array.isArray(np.highlights)
        ? np.highlights.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 5)
        : [],
      dietary_tags: Array.isArray(np.dietary_tags)
        ? np.dietary_tags.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 5)
        : [],
    };
  }

  return {
    baseServings,
    prepTime: typeof obj.prepTime === 'string' ? obj.prepTime.trim() : '',
    cookTime: typeof obj.cookTime === 'string' ? obj.cookTime.trim() : '',
    ingredients,
    steps,
    ...(nutritionProfile ? { nutritionProfile } : {}),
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

/**
 * Splits notes into coherent sentences/clauses WITHOUT breaking inside parentheses
 * or truncating parenthetical meta-notes (e.g., `(IP adaptation; skip pressure cooking)`).
 */
export function splitNotesCoherently(docNotes: string): string[] {
  const cleaned = docNotes.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const parts: string[] = [];
  let current = '';
  let parenDepth = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;

    if (parenDepth === 0 && (ch === '\n' || ch === '.')) {
      if (ch === '.') {
        const next = cleaned[i + 1];
        // Don't split decimals (e.g., 2.5) or abbreviations followed by lowercase
        if (next && /\d/.test(next)) {
          current += ch;
          continue;
        }
        if (next && !/\s/.test(next)) {
          current += ch;
          continue;
        }
        current += ch;
      }
      const trimmed = current.trim();
      if (trimmed) parts.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) parts.push(tail);

  return parts;
}

export function buildNotesFallback(docNotes: string, warning?: string): ExtractionResult {
  const sentences = splitNotesCoherently(docNotes);

  return {
    baseServings: 4,
    prepTime: '',
    cookTime: '',
    ingredients: [],
    steps: sentences.map((text) => ({ text, modification: null })),
    method: 'notes',
    ...(warning ? { warning } : {}),
  };
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY;
  return Boolean(apiKey && apiKey.trim() && apiKey !== 'your-google-ai-studio-gemini-api-key');
}

function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
}

function formatError(err: unknown): string {
  if (err instanceof Error) return err.message.slice(0, 300);
  return String(err).slice(0, 300);
}

/**
 * Lightweight health check verifying GEMINI_API_KEY and configured model live.
 */
export async function testGeminiConnection(): Promise<GeminiHealthResult> {
  const model = getGeminiModel();
  const ai = getGeminiClient();
  if (!ai) {
    return {
      configured: false,
      model,
      ok: false,
      error: 'GEMINI_API_KEY is not set in environment variables.',
    };
  }

  try {
    const response = await ai.models.generateContent({
      model,
      contents: 'Reply with the single word OK.',
    });
    const text = (response.text || '').trim();
    return {
      configured: true,
      model,
      ok: Boolean(text),
      ...(text ? {} : { error: 'Gemini returned an empty response.' }),
    };
  } catch (err) {
    return {
      configured: true,
      model,
      ok: false,
      error: formatError(err),
    };
  }
}

const SHARED_INSTRUCTIONS = `You are structuring a home-cooked recipe for a clean, readable family cookbook.
- INGREDIENTS: Extract EVERY ingredient mentioned in the source AND in the user's Notes (especially for video/manual recipes). Use clean numeric quantities (qty) as decimals (e.g., 0.5 for 1/2, 1.5 for 1 1/2) so portion scaling works accurately. Use null only for "to taste" or unquantified garnish.
- INLINE STEP QUANTITY TOKENS (IMPORTANT): Whenever a preparation step mentions an ingredient quantity (matching the baseServings), wrap ONLY the number and unit in {{qty|unit}} so our website scales it live when the servings picker changes! Examples: "Add {{1|cup}} rinsed masoor dal, {{0.5|tsp}} turmeric, and {{2.5|cups}} water." / "Brown {{6|eggs}}." / "Heat {{1|tbsp}} coconut oil." Use decimals inside tokens (e.g. {{0.5|tsp}}, {{1.5|tbsp}}). Do NOT wrap cooking times or temperatures in {{...}}.
- INSTANT POT FIRST / SINGLE METHOD ONLY: Whenever a source provides multiple cooking methods (e.g., [Section: Stovetop / Saucepan / Skillet] AND [Section: Instant Pot / Pressure Cooker]), extract ONLY the Instant Pot / Pressure Cooker method and completely discard all stovetop, saucepan, or skillet steps. If the source is stovetop-only while the user's Notes provide an Instant Pot adaptation, follow the user's Instant Pot Notes as authoritative.
- APPLY NOTES DIRECTLY (SPECIFIC OVER BROAD): Layer ALL adjustments from the user's Notes directly into the canonical ingredient quantities/items and cooking steps. Specific explicit amounts override broad multipliers (e.g., if Notes say both "1/2 tsp chili powder keeps spice moderate" AND "1.5x spices", keep red chili powder at 0.5 tsp and scale the other spices 1.5x; if Notes say "Double ginger, garlic, tomato, onions, water", calculate and output the actual doubled quantities; if Notes say "Needed 2x salt", double the salt). Do NOT mention "originally", "tweaks", or "modifications".
- COHERENT, REFINED STEPS: Write crisp, readable, chronological cooking steps (prep -> temper/sauté -> pressure cook/simmer -> finish/serve) that preserve EVERY exact measurement, Instant Pot mode (e.g., Sauté Normal vs Sauté Low), lid/release timing, temperature cue, and practical tip from the user's Notes. Omit blog filler/promotional text.
- NO META FRAGMENTS AS STEPS: Never create a step out of meta-commentary like "~15-20 mins total (IP Sauté adaptation of Chef Ajay Chopra's recipe)". Put total time into prepTime/cookTime instead.
- NUTRITION PROFILE: Populate nutritionProfile with primary_protein, concise highlights (High Protein, High Iron, Vitamin C, High Fiber, Low Sodium, Low Cholesterol), and dietary_tags (Vegetarian, Contains Egg, Instant Pot, One-Pot, etc.).
- Return strictly valid JSON matching the schema.`;

/**
 * Extracts structured ingredients, portions, preparation steps, and personal
 * modifications from either a recipe website URL or a YouTube video URL.
 */
export async function extractStructuredRecipe(
  input: ExtractionInput
): Promise<ExtractionResult> {
  const ai = getGeminiClient();
  const model = getGeminiModel();
  const warnings: string[] = [];

  if (!ai) {
    warnings.push('GEMINI_API_KEY is not configured.');
  }

  // Case 1: Video link (e.g. YouTube)
  if (input.sourceType === 'video' && input.sourceUrl) {
    if (ai) {
      try {
        const prompt = `${SHARED_INSTRUCTIONS}

Target recipe title: "${input.title}"
Video link label / timestamp hint: "${input.sourceLabel || 'Video'}"
User's personal Notes (often contains exact Instant Pot adaptation): "${input.docNotes || 'None'}"

IMPORTANT: A single YouTube video may contain multiple recipes. Focus ONLY on "${input.title}" (around "${input.sourceLabel || 'the relevant segment'}"). Return the full structured ingredients and refined, coherent step-by-step instructions preserving every detail from the user's Notes.`;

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
            responseSchema: RECIPE_RESPONSE_SCHEMA,
          },
        });

        const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
        if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
          return { ...parsed, method: 'video+gemini' };
        }
        warnings.push('video+gemini returned empty ingredients/steps.');
      } catch (err) {
        warnings.push(`video+gemini failed: ${formatError(err)}`);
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
${formatInstructionsForPrompt(jsonLd)}

User's personal Notes from Google Doc:
"${input.docNotes || 'None'}"`;

            const response = await ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: RECIPE_RESPONSE_SCHEMA,
              },
            });

            const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
            if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
              return { ...parsed, method: 'jsonld+gemini' };
            }
            warnings.push('jsonld+gemini returned empty ingredients/steps.');
          } catch (err) {
            warnings.push(`jsonld+gemini failed: ${formatError(err)}`);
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
          ...(warnings.length ? { warning: warnings.join(' | ') } : {}),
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
              responseSchema: RECIPE_RESPONSE_SCHEMA,
            },
          });

          const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
          if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
            return { ...parsed, method: 'html+gemini' };
          }
          warnings.push('html+gemini returned empty ingredients/steps.');
        } catch (err) {
          warnings.push(`html+gemini failed: ${formatError(err)}`);
        }
      }
    }
  }

  // Case 3: Notes-only extraction (useful when a site blocks scraping or for video fallback)
  if (ai && input.docNotes.trim()) {
    try {
      const prompt = `${SHARED_INSTRUCTIONS}

We could not fetch the external source directly. Build the complete structured recipe using the title and the user's detailed Notes below. Extract every ingredient with numeric qty/unit, put total timing into prepTime/cookTime, and rewrite the Notes into refined, coherent, chronological cooking steps preserving every exact detail.

Recipe title: "${input.title}"
User's Notes:
"${input.docNotes}"`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: RECIPE_RESPONSE_SCHEMA,
        },
      });

      const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
      if (parsed && (parsed.ingredients.length > 0 || parsed.steps.length > 0)) {
        return {
          ...parsed,
          method: 'notes+gemini',
          ...(warnings.length ? { warning: warnings.join(' | ') } : {}),
        };
      }
      warnings.push('notes+gemini returned empty ingredients/steps.');
    } catch (err) {
      warnings.push(`notes+gemini failed: ${formatError(err)}`);
    }
  }

  return buildNotesFallback(input.docNotes, warnings.length ? warnings.join(' | ') : undefined);
}

/**
 * Applies a natural-language modification note directly onto an existing recipe's
 * canonical ingredients and `{{qty|unit}}`-tokenized steps via Gemini.
 */
export async function applyNoteToRecipeWithGemini(
  recipe: Pick<
    Recipe,
    'title' | 'base_servings' | 'prep_time' | 'cook_time' | 'ingredients' | 'steps' | 'doc_notes' | 'custom_notes'
  >,
  newNote: string
): Promise<{
  baseServings: number;
  prepTime: string;
  cookTime: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutritionProfile?: NutritionProfile;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const prompt = `${SHARED_INSTRUCTIONS}

You are updating an EXISTING recipe by applying the user's new kitchen note directly into its ingredients and steps (keeping everything else accurate and unchanged).

Existing recipe: "${recipe.title}"
Base servings: ${recipe.base_servings}
Prep time: ${recipe.prep_time}
Cook time: ${recipe.cook_time}
Ingredients:
${recipe.ingredients.map((i) => `- ${i.qty ?? ''} ${i.unit} ${i.item}`.trim()).join('\n')}
Steps:
${recipe.steps.map((s, idx) => `${idx + 1}. ${s.text}`).join('\n')}

NEW NOTE TO APPLY:
"${newNote}"`;

  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: RECIPE_RESPONSE_SCHEMA,
    },
  });

  const parsed = response.text ? sanitizeGeminiOutput(JSON.parse(response.text)) : null;
  if (!parsed || (parsed.ingredients.length === 0 && parsed.steps.length === 0)) {
    throw new Error('Gemini returned empty recipe data while applying note.');
  }

  return parsed;
}

const VOICE_CULINARY_CONTEXT = `Pay special attention to Indian and South Indian culinary terms and Instant Pot vocabulary (e.g., hing/asafoetida, jeera, rai/mustard seeds, toor/moong/masoor/urad dal, chana, tadka/tempering, amchur, kasuri methi, garam masala, sambar powder, rasam, keerai, thoran, kuzhambu, curry leaves, green chili, ginger-garlic paste, ghee, paneer, jaggery, tamarind, Instant Pot Sauté Normal/Low, Pressure Cook/Manual High, Natural Release (NR), Quick Release (QR)).`;

const VOICE_EDIT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'Accurate verbatim transcript of the spoken recipe modification.',
    },
    changeSummary: {
      type: Type.STRING,
      description: 'Crisp 1-2 sentence summary describing what changed in the recipe.',
    },
    noteToAppend: {
      type: Type.STRING,
      description: 'Short readable kitchen note capturing this tweak to save under Notes.',
    },
    ...RECIPE_RESPONSE_SCHEMA.properties,
  },
  required: [
    'transcript',
    'changeSummary',
    'noteToAppend',
    'baseServings',
    'prepTime',
    'cookTime',
    'ingredients',
    'steps',
  ],
};

const VOICE_NEW_RECIPE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description: 'Accurate verbatim transcript of the spoken recipe dictation.',
    },
    title: {
      type: Type.STRING,
      description: 'Clean cookbook recipe title.',
    },
    region: {
      type: Type.STRING,
      description: REGION_PROMPT_GUIDANCE,
    },
    flavorProfile: {
      type: Type.STRING,
      description: 'Short flavor description (e.g., "Warm, tangy, moderately spiced with garlic and curry leaves").',
    },
    whyToTry: {
      type: Type.STRING,
      description: 'Brief 1-sentence reason why this dish is worth making.',
    },
    notes: {
      type: Type.STRING,
      description: 'Any extra tips, serving suggestions, or storage notes mentioned.',
    },
    ...RECIPE_RESPONSE_SCHEMA.properties,
  },
  required: [
    'transcript',
    'title',
    'region',
    'flavorProfile',
    'whyToTry',
    'notes',
    'baseServings',
    'prepTime',
    'cookTime',
    'ingredients',
    'steps',
  ],
};

export type VoiceInput =
  | { audioBase64: string; mimeType: string }
  | { transcript: string; sourceKind?: 'voice' | 'text' };

/**
 * Listens to a spoken modification (or re-processes an edited transcript) with
 * the existing recipe in context and proposes updated canonical ingredients,
 * `{{qty|unit}}`-tokenized steps, summary, and note — without saving yet.
 */
export async function proposeRecipeEditFromVoice(
  recipe: Pick<
    Recipe,
    'title' | 'base_servings' | 'prep_time' | 'cook_time' | 'ingredients' | 'steps' | 'doc_notes' | 'custom_notes'
  >,
  input: VoiceInput
): Promise<VoiceEditProposal> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const inputInstruction =
    'audioBase64' in input
      ? '1. Transcribe the attached audio accurately into "transcript".'
      : `1. Preserve the user's edited transcript below in "transcript":\n"${input.transcript}"`;

  const prompt = `${SHARED_INSTRUCTIONS}
${VOICE_CULINARY_CONTEXT}

You are updating an EXISTING recipe from the user's spoken modification.
${inputInstruction}
2. Apply ONLY the requested modifications directly into the canonical ingredients and {{qty|unit}}-tokenized steps, keeping everything else accurate and unchanged.
3. Write a concise 1-2 sentence "changeSummary" explaining what changed, and a short "noteToAppend" suitable for the recipe's Notes section.

Existing recipe: "${recipe.title}"
Base servings: ${recipe.base_servings}
Prep time: ${recipe.prep_time}
Cook time: ${recipe.cook_time}
Ingredients:
${recipe.ingredients.map((i) => `- ${i.qty ?? ''} ${i.unit} ${i.item}`.trim()).join('\n') || '(none yet)'}
Steps:
${recipe.steps.map((s, idx) => `${idx + 1}. ${s.text}`).join('\n') || '(none yet)'}`;

  const contents =
    'audioBase64' in input
      ? [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: input.audioBase64,
                },
              },
            ],
          },
        ]
      : prompt;

  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents,
    config: {
      responseMimeType: 'application/json',
      responseSchema: VOICE_EDIT_RESPONSE_SCHEMA,
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned an empty response for voice edit.');
  }

  const raw = JSON.parse(response.text) as Record<string, unknown>;
  const sanitized = sanitizeGeminiOutput(raw);
  if (!sanitized || (sanitized.ingredients.length === 0 && sanitized.steps.length === 0)) {
    throw new Error('Gemini returned empty recipe data from the voice clip.');
  }

  const transcript =
    typeof raw.transcript === 'string' && raw.transcript.trim()
      ? raw.transcript.trim()
      : 'transcript' in input
        ? input.transcript.trim()
        : '';

  const changeSummary =
    typeof raw.changeSummary === 'string' && raw.changeSummary.trim()
      ? raw.changeSummary.trim()
      : 'Updated recipe based on your voice note.';

  const noteToAppend =
    typeof raw.noteToAppend === 'string' && raw.noteToAppend.trim()
      ? raw.noteToAppend.trim()
      : transcript;

  return {
    transcript,
    changeSummary,
    noteToAppend,
    ...sanitized,
  };
}

/**
 * Transcribes a spoken new-recipe dictation (or re-processes an edited transcript)
 * into a structured draft ready to populate `/recipes/new`.
 */
export async function draftNewRecipeFromVoice(
  input: VoiceInput
): Promise<VoiceNewRecipeDraft> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const inputInstruction =
    'audioBase64' in input
      ? 'Transcribe the attached audio accurately into "transcript", then build a complete structured recipe draft from what the speaker described.'
      : input.sourceKind === 'text'
        ? `Parse the raw pasted/typed recipe text below into a complete, well-formatted structured recipe draft (preserve a clean copy of the input in "transcript"):\n"${input.transcript}"`
        : `Use the edited transcript below (preserve it in "transcript") and build a complete structured recipe draft:\n"${input.transcript}"`;

  const prompt = `${SHARED_INSTRUCTIONS}
${VOICE_CULINARY_CONTEXT}

${inputInstruction}
- Infer sensible title, region, flavorProfile, whyToTry, baseServings (default 4 if unspecified), prepTime, cookTime, and nutritionProfile if clear from the speech.
${REGION_PROMPT_GUIDANCE}
- Put any extra tips, variations, or serving notes into "notes".
- Wrap ingredient quantities mentioned inside preparation steps in {{qty|unit}} tokens so live portion scaling works immediately.`;

  const contents =
    'audioBase64' in input
      ? [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: input.audioBase64,
                },
              },
            ],
          },
        ]
      : prompt;

  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents,
    config: {
      responseMimeType: 'application/json',
      responseSchema: VOICE_NEW_RECIPE_SCHEMA,
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned an empty response for voice draft.');
  }

  const raw = JSON.parse(response.text) as Record<string, unknown>;
  const sanitized = sanitizeGeminiOutput(raw);
  if (!sanitized) {
    throw new Error('Could not structure a recipe from that recording.');
  }

  const transcript =
    typeof raw.transcript === 'string' && raw.transcript.trim()
      ? raw.transcript.trim()
      : 'transcript' in input
        ? input.transcript.trim()
        : '';

  return {
    transcript,
    title: typeof raw.title === 'string' ? raw.title.trim() : '',
    region: normalizeRegionTag(typeof raw.region === 'string' ? raw.region : ''),
    flavor_profile: typeof raw.flavorProfile === 'string' ? raw.flavorProfile.trim() : '',
    why_to_try: typeof raw.whyToTry === 'string' ? raw.whyToTry.trim() : '',
    base_servings: sanitized.baseServings,
    prep_time: sanitized.prepTime,
    cook_time: sanitized.cookTime,
    custom_notes: typeof raw.notes === 'string' ? raw.notes.trim() : '',
    ingredients: sanitized.ingredients,
    steps: sanitized.steps,
    ...(sanitized.nutritionProfile ? { nutrition_profile: sanitized.nutritionProfile } : {}),
  };
}
