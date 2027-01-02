import type { SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  CravingIdea,
  Recipe,
  SlotType,
  WeeklyPlan,
  WeeklyPlanItem,
} from '@/types/recipe';
import { getGeminiModel } from '@/lib/supabase/config';
import { extractStructuredRecipe } from '@/lib/extractor/gemini-extractor';
import { ensureUniqueSlug } from '@/lib/recipes/slug';
import { getTasteProfile, refreshTasteProfile } from './taste-engine';
import { getPlanningWeekStart, getTodayDateEt } from './week-utils';

interface RawRecommendationCandidate {
  slot_type: SlotType;
  title: string;
  source_url: string;
  source_type: 'website' | 'video';
  region: string;
  flavor_profile: string;
  why_to_try: string;
  appeal_reason: string;
  whats_new: string;
  prep_time: string;
  cook_time: string;
  primary_protein: string;
  nutrition_highlights: string[];
  existing_recipe_id?: string | null;
}

const IDEAS_RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      slot_type: {
        type: Type.STRING,
        description: 'One of: familiar, adjacent, discovery',
      },
      title: { type: Type.STRING },
      source_url: { type: Type.STRING },
      source_type: { type: Type.STRING, description: 'website or video' },
      region: { type: Type.STRING },
      flavor_profile: { type: Type.STRING },
      why_to_try: { type: Type.STRING },
      appeal_reason: {
        type: Type.STRING,
        description: 'Warm, personal 1-2 sentence explanation of why this might appeal to Mounica based on her taste profile and ratings.',
      },
      whats_new: {
        type: Type.STRING,
        description: 'Short 1-sentence note explaining what is new or exciting about this dish (ingredient, flavor, or nutrition twist).',
      },
      prep_time: { type: Type.STRING },
      cook_time: { type: Type.STRING },
      primary_protein: { type: Type.STRING },
      nutrition_highlights: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      existing_recipe_id: { type: Type.STRING, nullable: true },
    },
    required: [
      'slot_type',
      'title',
      'source_url',
      'source_type',
      'region',
      'flavor_profile',
      'why_to_try',
      'appeal_reason',
      'whats_new',
      'primary_protein',
      'nutrition_highlights',
    ],
  },
};

function sanitizeSlotType(raw: string): SlotType {
  if (raw === 'familiar' || raw === 'adjacent' || raw === 'discovery') return raw;
  return 'adjacent';
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function discoverGroundedRecipesText(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');

  const ai = new GoogleGenAI({ apiKey });
  const model = getGeminiModel();

  // Step A: Use Google Search grounding in free-text mode (avoids API conflict
  // between `googleSearch` tool and strict `responseSchema` on some models).
  try {
    const grounded = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    const text = (grounded.text || '').trim();
    const chunks = grounded.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const groundedUrls = chunks
      .map((c) => c.web?.uri)
      .filter((u): u is string => Boolean(u && isSafeHttpUrl(u)));

    if (text) {
      return `${text}\n\nVerified search URLs:\n${groundedUrls.map((u) => `- ${u}`).join('\n')}`;
    }
  } catch {
    // Fallback without search tool if grounding isn't enabled on this key/tier
  }

  const fallback = await ai.models.generateContent({ model, contents: prompt });
  return (fallback.text || '').trim();
}

async function structureIdeasWithGemini(
  rawText: string,
  count: number
): Promise<RawRecommendationCandidate[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: `Convert the recipe recommendations below into a clean JSON array of exactly ${count} items matching the schema. Use ONLY real URLs present in the text (prefer reputable Indian food blogs like indianhealthyrecipes.com, pipingpotcurry.com, hebbarskitchen.com, vegrecipesofindia.com, profusioncurry.com, ministryofcurry.com, or YouTube). Keep appeal_reason and whats_new warm, concise, and specific.

SOURCE TEXT:
${rawText}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: IDEAS_RESPONSE_SCHEMA,
    },
  });

  if (!response.text) return [];
  const parsed = JSON.parse(response.text) as unknown;
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((obj) => ({
      slot_type: sanitizeSlotType(String(obj.slot_type || '')),
      title: String(obj.title || '').trim(),
      source_url: String(obj.source_url || '').trim(),
      source_type: obj.source_type === 'video' ? ('video' as const) : ('website' as const),
      region: String(obj.region || 'South Indian').trim(),
      flavor_profile: String(obj.flavor_profile || '').trim(),
      why_to_try: String(obj.why_to_try || '').trim(),
      appeal_reason: String(obj.appeal_reason || '').trim(),
      whats_new: String(obj.whats_new || '').trim(),
      prep_time: String(obj.prep_time || '').trim(),
      cook_time: String(obj.cook_time || '').trim(),
      primary_protein: String(obj.primary_protein || '').trim(),
      nutrition_highlights: Array.isArray(obj.nutrition_highlights)
        ? obj.nutrition_highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 4)
        : [],
      existing_recipe_id:
        typeof obj.existing_recipe_id === 'string' && obj.existing_recipe_id.trim()
          ? obj.existing_recipe_id.trim()
          : null,
    }))
    .filter((item) => item.title && isSafeHttpUrl(item.source_url));
}

export async function getOrCreateWeeklyPlan(
  supabase: SupabaseClient,
  weekStart = getPlanningWeekStart()
): Promise<WeeklyPlan> {
  const { data: existing } = await supabase
    .from('weekly_plans')
    .select('*')
    .eq('week_start', weekStart)
    .maybeSingle();

  if (existing) return existing as WeeklyPlan;

  const { data: created, error } = await supabase
    .from('weekly_plans')
    .insert({ week_start: weekStart, status: 'open' })
    .select('*')
    .single();

  if (error || !created) {
    throw new Error(`Failed to create weekly plan: ${error?.message || 'unknown error'}`);
  }
  return created as WeeklyPlan;
}

export async function generateWeeklyPicks(
  supabase: SupabaseClient,
  options?: { weekStart?: string; force?: boolean }
): Promise<{ plan: WeeklyPlan; items: WeeklyPlanItem[] }> {
  const weekStart = options?.weekStart || getPlanningWeekStart();
  const plan = await getOrCreateWeeklyPlan(supabase, weekStart);

  // If picks already exist and force isn't set, return existing items
  if (!options?.force) {
    const { data: existingItems } = await supabase
      .from('weekly_plan_items')
      .select('*, recipe:recipes(*)')
      .eq('plan_id', plan.id)
      .order('created_at', { ascending: true });
    if (existingItems && existingItems.length > 0) {
      return { plan, items: existingItems as WeeklyPlanItem[] };
    }
  }

  // Refresh temporal taste profile first so recent ratings/skips take effect
  const profile = await refreshTasteProfile(supabase);
  const today = getTodayDateEt();
  const activeCooldowns = profile.ingredient_cooldowns.filter(
    (c) => c.muted_until >= today
  );

  // Load existing cookbook recipes + recently recommended/selected recipes
  const [{ data: existingRecipes }, { data: recentRatings }] = await Promise.all([
    supabase
      .from('recipes')
      .select('id, title, region, flavor_profile, source_url, status, nutrition_profile')
      .in('status', ['tried', 'planned'])
      .order('updated_at', { ascending: false })
      .limit(30),
    supabase
      .from('recipe_ratings')
      .select('recipe_id, rating, spice_level, would_make_again, rated_by_email, notes')
      .order('updated_at', { ascending: false })
      .limit(20),
  ]);

  const triedList = ((existingRecipes ?? []) as Recipe[]).filter(
    (r) => r.status === 'tried'
  );
  const existingTitles = triedList.map((r) => `${r.title} (${r.region || 'Indian'}) [id:${r.id}]`);

  const searchPrompt = `Find 3 GREAT South Indian Instant Pot recipes for this week's menu (week of ${weekStart}).

DIETARY RULES (strict):
${profile.dietary_rules}

NUTRITION PRIORITIES (very important — pregnancy friendly):
${profile.nutrition_priorities}

LEARNED TASTE PROFILE:
${profile.learned_summary}

TEMPORARILY AVOID THESE INGREDIENTS (recent skips/aversions — cooldown active):
${activeCooldowns.length > 0 ? activeCooldowns.map((c) => `- ${c.ingredient} (paused until ${c.muted_until})`).join('\n') : '- None right now'}

EXISTING COOKBOOK RECIPES (you may pick ONE high-rated one for the "familiar" slot if it fits, otherwise find a fresh real URL):
${existingTitles.join('\n') || '- (none yet)'}

RECENT RATINGS:
${(recentRatings ?? []).map((r) => `- recipe_id=${r.recipe_id}: ${r.rating}/5, spice=${r.spice_level}, again=${r.would_make_again}, note="${r.notes}"`).join('\n') || '- (none yet)'}

SLOTS TO FILL:
1. "familiar": A cozy, dependable South Indian lentil, egg, or paneer Instant Pot favorite matching her taste profile.
2. "adjacent": A fresh South Indian vegetarian or eggetarian Instant Pot dish close to flavors she enjoys (moderate spice, tangy/comforting), with paneer or legumes preferred.
3. "discovery": A nutritious NEW South Indian Instant Pot recipe exploring a different vegetable/protein combo (high protein + high iron + Vitamin C pairing + low sodium/cholesterol).

For each recipe include: exact title, real public URL from search, region, flavor profile, why_to_try, warm personal appeal_reason ("why this might appeal to you"), concise whats_new, prep/cook time, primary_protein, and 3-4 nutrition_highlights.`;

  const rawText = await discoverGroundedRecipesText(searchPrompt);
  const candidates = await structureIdeasWithGemini(rawText, 3);

  if (candidates.length === 0) {
    throw new Error('Could not generate valid recipe recommendations with URLs.');
  }

  // If forcing regeneration, remove only still-unpicked `recommended` items
  if (options?.force) {
    await supabase
      .from('weekly_plan_items')
      .delete()
      .eq('plan_id', plan.id)
      .eq('selection_status', 'recommended');
  }

  const insertedItems: WeeklyPlanItem[] = [];

  for (const candidate of candidates) {
    let recipeId: string | null = null;

    // Reuse existing tried recipe if referenced and present
    if (candidate.existing_recipe_id) {
      const { data: match } = await supabase
        .from('recipes')
        .select('id')
        .eq('id', candidate.existing_recipe_id)
        .maybeSingle();
      if (match?.id) recipeId = match.id;
    }

    // Check by title to avoid duplicate candidate recipes
    if (!recipeId) {
      const { data: byTitle } = await supabase
        .from('recipes')
        .select('id')
        .ilike('title', candidate.title)
        .limit(1)
        .maybeSingle();
      if (byTitle?.id) recipeId = byTitle.id;
    }

    // Extract & store as `candidate` (hidden from public cookbook until rated!)
    if (!recipeId) {
      const extracted = await extractStructuredRecipe({
        title: candidate.title,
        sourceUrl: candidate.source_url,
        sourceLabel: candidate.source_type === 'video' ? 'Video' : 'Recipe',
        sourceType: candidate.source_type,
        docNotes: '',
      });
      const slug = await ensureUniqueSlug(supabase, candidate.title);

      const { data: newRecipe, error: recipeErr } = await supabase
        .from('recipes')
        .insert({
          slug,
          title: candidate.title,
          source_url: candidate.source_url,
          source_label: candidate.source_type === 'video' ? 'Video' : 'Recipe',
          source_type: candidate.source_type,
          status: 'candidate',
          flavor_profile: candidate.flavor_profile,
          region: candidate.region,
          why_to_try: candidate.why_to_try,
          base_servings: extracted.baseServings,
          prep_time: extracted.prepTime || candidate.prep_time,
          cook_time: extracted.cookTime || candidate.cook_time,
          ingredients: extracted.ingredients,
          steps: extracted.steps,
          nutrition_profile: {
            primary_protein:
              candidate.primary_protein || extracted.nutritionProfile?.primary_protein || '',
            highlights:
              candidate.nutrition_highlights.length > 0
                ? candidate.nutrition_highlights
                : extracted.nutritionProfile?.highlights || [],
            dietary_tags: extracted.nutritionProfile?.dietary_tags || ['Vegetarian', 'Instant Pot'],
          },
          doc_notes: '',
          custom_notes: '',
          is_manually_edited: false,
        })
        .select('*')
        .single();

      if (recipeErr || !newRecipe) {
        continue;
      }
      recipeId = newRecipe.id;
    }

    const { data: planItem } = await supabase
      .from('weekly_plan_items')
      .upsert(
        {
          plan_id: plan.id,
          recipe_id: recipeId,
          slot_type: candidate.slot_type,
          selection_status: 'recommended',
          target_servings: 4,
          appeal_reason: candidate.appeal_reason,
          whats_new: candidate.whats_new,
        },
        { onConflict: 'plan_id,recipe_id' }
      )
      .select('*, recipe:recipes(*)')
      .single();

    if (planItem) {
      insertedItems.push(planItem as WeeklyPlanItem);
    }
  }

  return { plan, items: insertedItems };
}

export async function searchCravingIdeas(
  supabase: SupabaseClient,
  query: string
): Promise<CravingIdea[]> {
  const profile = await getTasteProfile(supabase);
  const today = getTodayDateEt();
  const activeCooldowns = profile.ingredient_cooldowns.filter(
    (c) => c.muted_until >= today
  );

  const prompt = `Search for 3 real, reputable recipes matching this user craving: "${query}"

Respect these rules unless the user's craving explicitly asks otherwise:
- Dietary rules: ${profile.dietary_rules}
- Nutrition focus: ${profile.nutrition_priorities}
- Learned taste: ${profile.learned_summary}
- Temporary cooldowns: ${activeCooldowns.map((c) => c.ingredient).join(', ') || 'none'}

Prefer Instant Pot recipes with real URLs from trusted blogs (indianhealthyrecipes.com, pipingpotcurry.com, hebbarskitchen.com, vegrecipesofindia.com, profusioncurry.com, ministryofcurry.com) or YouTube. Provide warm personal appeal_reason and concise whats_new.`;

  const rawText = await discoverGroundedRecipesText(prompt);
  const structured = await structureIdeasWithGemini(rawText, 3);

  return structured.map((c) => ({
    title: c.title,
    source_url: c.source_url,
    source_type: c.source_type,
    region: c.region,
    flavor_profile: c.flavor_profile,
    why_to_try: c.why_to_try,
    appeal_reason: c.appeal_reason,
    whats_new: c.whats_new,
    prep_time: c.prep_time,
    cook_time: c.cook_time,
    primary_protein: c.primary_protein,
    nutrition_highlights: c.nutrition_highlights,
  }));
}
