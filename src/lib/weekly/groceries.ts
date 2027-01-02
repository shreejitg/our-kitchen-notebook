import type { SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  GroceryItem,
  GroceryList,
  PantryItem,
  SkippedPantryItem,
  WeeklyPlanItem,
} from '@/types/recipe';
import { getGeminiModel } from '@/lib/supabase/config';
import { formatQuantity, scaleQuantity } from '@/lib/recipes/portion';

export const DEFAULT_STORE_NAME = 'Narmada Indian Store';

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic alias/name matcher comparing an ingredient description against
 * known Pantry staples (e.g., "masoor dal" -> "Red / Yellow Lentils (Dal)").
 */
export function matchIngredientToPantryDeterministic(
  ingredientName: string,
  pantryItems: PantryItem[]
): PantryItem | null {
  const normalized = normalizeToken(ingredientName);
  if (!normalized) return null;

  // Water is never something to buy
  if (normalized === 'water' || normalized === 'hot water' || normalized === 'warm water') {
    return null;
  }

  for (const item of pantryItems) {
    const candidates = [item.name, ...(item.aliases || [])]
      .map(normalizeToken)
      .filter((c) => c.length >= 3);

    for (const candidate of candidates) {
      if (normalized === candidate) return item;
      const wordBoundary = new RegExp(`\\b${candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      if (wordBoundary.test(normalized)) {
        return item;
      }
    }
  }

  return null;
}

export function mapGroceryCategoryToPantryCategory(groceryCategory: string): string {
  switch (groceryCategory.trim().toLowerCase()) {
    case 'produce':
      return 'Produce Staples';
    case 'lentils & grains':
      return 'Grains & Lentils';
    case 'spices & masalas':
      return 'Spices & Masalas';
    case 'pantry & canned':
      return 'Pantry & Oils';
    default:
      return 'Other';
  }
}

export function formatPantryDisplayName(rawName: string): string {
  return rawName
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) =>
      word.length === 0 ? '' : word[0].toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(' ');
}

const GROCERY_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Clean store item name to search on Instacart.' },
          qty_display: { type: Type.STRING, description: 'Consolidated quantity & unit (e.g., "3 cups", "14 oz", "1 bunch").' },
          category: { type: Type.STRING, description: 'Aisle: Produce, Dairy & Eggs, Lentils & Grains, Spices & Masalas, Pantry & Canned, Frozen, or Other.' },
          from_recipes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['name', 'qty_display', 'category', 'from_recipes'],
      },
    },
    skipped_pantry_items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          ingredient: { type: Type.STRING },
          matched_pantry_name: { type: Type.STRING },
          pantry_item_id: { type: Type.STRING },
          from_recipes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['ingredient', 'matched_pantry_name', 'pantry_item_id', 'from_recipes'],
      },
    },
  },
  required: ['items', 'skipped_pantry_items'],
};

export function buildSundayCartPlainText(params: {
  weekStart: string;
  storeName: string;
  meals: Array<{ title: string; target_servings: number }>;
  items: GroceryItem[];
  skippedCount: number;
}): string {
  const lines: string[] = [
    `Our Kitchen Notebook — Sunday Instacart Cart (${params.weekStart})`,
    `Store: ${params.storeName}`,
    '',
    'Selected Meals:',
    ...params.meals.map((m) => `- ${m.title} (${m.target_servings} servings)`),
    '',
    `Items to Add to Cart (${params.items.length}):`,
  ];

  const grouped = new Map<string, GroceryItem[]>();
  for (const item of params.items) {
    const cat = item.category || 'Other';
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat)!.push(item);
  }

  for (const [category, catItems] of grouped.entries()) {
    lines.push('');
    lines.push(`[${category}]`);
    for (const item of catItems) {
      const qtyPart = item.qty_display ? `${item.qty_display} ` : '';
      lines.push(`- ${qtyPart}${item.name}`);
    }
  }

  lines.push('');
  lines.push(`(${params.skippedCount} in-stock pantry items were automatically skipped.)`);
  return lines.join('\n');
}

export async function consolidateWeeklyGroceries(
  supabase: SupabaseClient,
  planId: string,
  weekStart: string
): Promise<{ groceryList: GroceryList; meals: Array<{ title: string; target_servings: number }> }> {
  const [{ data: planItemsData, error: planErr }, { data: pantryData, error: pantryErr }] =
    await Promise.all([
      supabase
        .from('weekly_plan_items')
        .select('*, recipe:recipes(*)')
        .eq('plan_id', planId)
        .eq('selection_status', 'selected'),
      supabase.from('pantry_items').select('*').order('name', { ascending: true }),
    ]);

  if (planErr) throw new Error(`Failed to load selected meals: ${planErr.message}`);
  if (pantryErr) throw new Error(`Failed to load pantry items: ${pantryErr.message}`);

  const selectedItems = (planItemsData ?? []) as WeeklyPlanItem[];
  const pantryItems = (pantryData ?? []) as PantryItem[];
  const inStockPantry = pantryItems.filter((p) => p.in_stock);

  const meals = selectedItems
    .filter((i) => i.recipe)
    .map((i) => ({
      title: i.recipe!.title,
      target_servings: i.target_servings,
    }));

  // Build scaled raw ingredient lines
  const rawLines: Array<{ recipe: string; line: string; item: string }> = [];
  for (const pi of selectedItems) {
    const recipe = pi.recipe;
    if (!recipe) continue;
    const baseServings = recipe.base_servings || 4;
    for (const ing of recipe.ingredients || []) {
      const lower = ing.item.toLowerCase().trim();
      if (lower === 'water' || lower === 'hot water' || lower === 'warm water' || lower.startsWith('water for ')) {
        continue;
      }
      const scaled = scaleQuantity(ing.qty, baseServings, pi.target_servings);
      const qtyStr = formatQuantity(scaled);
      const line = [qtyStr, ing.unit, ing.item].filter(Boolean).join(' ').trim();
      rawLines.push({ recipe: recipe.title, line, item: ing.item });
    }
  }

  let items: GroceryItem[] = [];
  let skipped: SkippedPantryItem[] = [];

  if (rawLines.length > 0) {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const prompt = `Consolidate these scaled recipe ingredients into a clean Instacart shopping list for "${DEFAULT_STORE_NAME}".

Rules:
1. Merge duplicate ingredients across recipes and sum quantities cleanly (e.g., "1 cup onions" + "2 cups onions" => "3 cups yellow onions").
2. Skip water, ice, or tap items completely.
3. Match ingredients against the IN-STOCK PANTRY LIST below (understand Indian synonyms like masoor/toor/moong dal -> Red / Yellow Lentils, haldi -> Turmeric, dhania -> Coriander, jeera -> Cumin, rai -> Black Mustard Seeds, red chilli -> Red Chili Powder, ginger-garlic -> Ginger Garlic Paste, etc.).
   - If an ingredient is covered by an IN-STOCK pantry item, put it in "skipped_pantry_items" using the EXACT pantry_item_id.
   - If an ingredient is NOT in stock or not in the pantry list, put it in "items" grouped into crisp aisles: Produce, Dairy & Eggs, Lentils & Grains, Spices & Masalas, Pantry & Canned, Frozen, or Other.

SCALED RECIPE INGREDIENTS:
${rawLines.map((l) => `- [${l.recipe}] ${l.line}`).join('\n')}

IN-STOCK PANTRY ITEMS (skip these if matched):
${inStockPantry.map((p) => `- id="${p.id}" | name="${p.name}" | aliases=[${(p.aliases || []).join(', ')}]`).join('\n') || '(none marked in stock)'}`;

        const response = await ai.models.generateContent({
          model: getGeminiModel(),
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: GROCERY_RESPONSE_SCHEMA,
          },
        });

        if (response.text) {
          const parsed = JSON.parse(response.text) as {
            items?: Array<{
              name: string;
              qty_display: string;
              category: string;
              from_recipes: string[];
            }>;
            skipped_pantry_items?: Array<{
              ingredient: string;
              matched_pantry_name: string;
              pantry_item_id: string;
              from_recipes: string[];
            }>;
          };

          items = (parsed.items ?? []).map((it) => ({
            name: it.name.trim(),
            qty_display: (it.qty_display || '').trim(),
            category: (it.category || 'Other').trim(),
            from_recipes: Array.isArray(it.from_recipes) ? it.from_recipes : [],
            checked: false,
            pantry_item_id: matchIngredientToPantryDeterministic(it.name, pantryItems)?.id ?? null,
          }));

          skipped = (parsed.skipped_pantry_items ?? []).filter((s) =>
            inStockPantry.some((p) => p.id === s.pantry_item_id)
          );
        }
      } catch {
        // Fall through to deterministic fallback below
      }
    }

    // Deterministic fallback if Gemini is absent or failed
    if (items.length === 0 && skipped.length === 0) {
      for (const raw of rawLines) {
        const matched = matchIngredientToPantryDeterministic(raw.item, inStockPantry);
        if (matched) {
          skipped.push({
            ingredient: raw.line,
            matched_pantry_name: matched.name,
            pantry_item_id: matched.id,
            from_recipes: [raw.recipe],
          });
        } else {
          const anyPantry = matchIngredientToPantryDeterministic(raw.item, pantryItems);
          items.push({
            name: raw.item,
            qty_display: raw.line.replace(raw.item, '').trim(),
            category: anyPantry?.category || 'Produce',
            from_recipes: [raw.recipe],
            checked: false,
            pantry_item_id: anyPantry?.id ?? null,
          });
        }
      }
    }
  }

  const emailText = buildSundayCartPlainText({
    weekStart,
    storeName: DEFAULT_STORE_NAME,
    meals,
    items,
    skippedCount: skipped.length,
  });

  const { data: saved, error: saveErr } = await supabase
    .from('grocery_lists')
    .upsert(
      {
        plan_id: planId,
        store_name: DEFAULT_STORE_NAME,
        items,
        skipped_pantry_items: skipped,
        email_text: emailText,
      },
      { onConflict: 'plan_id' }
    )
    .select('*')
    .single();

  if (saveErr || !saved) {
    throw new Error(`Failed to save grocery list: ${saveErr?.message || 'unknown error'}`);
  }

  return { groceryList: saved as GroceryList, meals };
}
