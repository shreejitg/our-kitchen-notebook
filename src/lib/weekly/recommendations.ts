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
import { normalizeRegionTag, REGION_PROMPT_GUIDANCE } from '@/lib/recipes/regions';
import {
  formatVerifiedSourceLabel,
  scoreVerifiedRecipe,
  searchVerifiedWebRecipes,
  type VerifiedWebRecipe,
} from '@/lib/recipes/web-discovery';
import { getTasteProfile, refreshTasteProfile } from './taste-engine';
import { getPlanningWeekStart, getTodayDateEt } from './week-utils';

const SEARCH_QUERIES_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    queries: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 4 crisp 2-4 word dish search queries (e.g., "cabbage poriyal", "vegetable kurma", "beans thoran").',
    },
    fallbackQueries: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 broader 1-2 word Indian dish fallback queries (e.g., "poriyal", "kootu").',
    },
  },
  required: ['queries', 'fallbackQueries'],
};

/**
 * NOTE: There is intentionally NO `source_url` field in this schema!
 * Gemini can ONLY pick `candidateIndex` pointing into our live-verified HTTP-200
 * web candidates array, making hallucinated/404 links structurally impossible.
 */
const CANDIDATE_SELECTION_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      candidateIndex: {
        type: Type.INTEGER,
        description: 'Zero-based index of the chosen recipe from the provided VERIFIED CANDIDATES list.',
      },
      slot_type: {
        type: Type.STRING,
        description: 'One of: familiar, adjacent, discovery',
      },
      region: {
        type: Type.STRING,
        description: REGION_PROMPT_GUIDANCE,
      },
      flavor_profile: { type: Type.STRING },
      why_to_try: { type: Type.STRING },
      appeal_reason: {
        type: Type.STRING,
        description: 'Warm, personal 1-2 sentence explanation of why this might appeal based on the taste profile and craving.',
      },
      whats_new: {
        type: Type.STRING,
        description: 'Short 1-sentence note explaining what is new or exciting about this dish.',
      },
      primary_protein: { type: Type.STRING },
      nutrition_highlights: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    required: [
      'candidateIndex',
      'slot_type',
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

interface PersonalizedSelection {
  verified: VerifiedWebRecipe;
  slot_type: SlotType;
  region: string;
  flavor_profile: string;
  why_to_try: string;
  appeal_reason: string;
  whats_new: string;
  primary_protein: string;
  nutrition_highlights: string[];
}

/**
 * Stage 1 (Personalized query expansion):
 * Translates taste profile / craving into short concrete dish search queries.
 * Never asks Gemini for URLs.
 */
async function generatePersonalizedSearchQueries(params: {
  intent: string;
  dietaryRules: string;
  nutritionPriorities: string;
  learnedSummary: string;
  cooldowns: string[];
  recentFeedback?: string;
}): Promise<{ queries: string[]; fallbackQueries: string[] }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: `Translate this recipe search goal into concrete Indian/South Indian dish names to search on real recipe blogs.

GOAL:
${params.intent}

DIETARY RULES:
${params.dietaryRules}

NUTRITION PRIORITIES:
${params.nutritionPriorities}

LEARNED TASTE PROFILE:
${params.learnedSummary}

TEMPORARILY AVOID (active cooldowns):
${params.cooldowns.length > 0 ? params.cooldowns.join(', ') : 'None'}
${params.recentFeedback ? `\nRECENT RATINGS:\n${params.recentFeedback}` : ''}

Rules:
- Return 3-4 specific, widely blogged 2-4 word dish names in "queries" (e.g., "cabbage poriyal", "beans thoran", "mixed vegetable kurma", "dal palak", "chana masala", "paneer bhurji", "keerai kootu", "avial").
- Do NOT include adjectives like "mild", "umami", "healthy", or "steamed" in search queries — use the real dish names that bloggers title their posts with.
- Return 2 broader 1-2 word dish category terms in "fallbackQueries" (e.g., "poriyal", "kootu", "kurma", "dal").`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: SEARCH_QUERIES_SCHEMA,
    },
  });

  if (!response.text) {
    return { queries: [], fallbackQueries: [] };
  }

  const parsed = JSON.parse(response.text) as {
    queries?: unknown;
    fallbackQueries?: unknown;
  };

  const toCleanList = (raw: unknown): string[] =>
    Array.isArray(raw)
      ? raw.map((x) => String(x || '').trim()).filter((s) => s.length >= 2)
      : [];

  return {
    queries: toCleanList(parsed.queries),
    fallbackQueries: toCleanList(parsed.fallbackQueries),
  };
}

/**
 * Stage 2 (Real web discovery wrapper):
 * Runs primary verified queries first; if fewer than `minNeeded` real recipes
 * come back, automatically runs broader fallback queries and merges by rating score.
 */
async function discoverVerifiedPool(
  queries: string[],
  fallbackQueries: string[],
  options?: { excludeNormalizedUrls?: Set<string>; minNeeded?: number; vegetarianOnly?: boolean }
): Promise<VerifiedWebRecipe[]> {
  const minNeeded = options?.minNeeded ?? 3;
  const excludeUrls = options?.excludeNormalizedUrls;

  const filterAndDedupe = (list: VerifiedWebRecipe[]): VerifiedWebRecipe[] => {
    const seen = new Set<string>();
    const out: VerifiedWebRecipe[] = [];
    for (const item of list) {
      const key = item.url.toLowerCase().replace(/\/+$/, '');
      if (excludeUrls?.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out.sort((a, b) => scoreVerifiedRecipe(b) - scoreVerifiedRecipe(a));
  };

  let pool = filterAndDedupe(
    await searchVerifiedWebRecipes(queries, {
      vegetarianOnly: options?.vegetarianOnly ?? true,
      maxCandidatesToFetch: 16,
      maxResults: 10,
    })
  );

  if (pool.length < minNeeded && fallbackQueries.length > 0) {
    const extra = await searchVerifiedWebRecipes(fallbackQueries, {
      vegetarianOnly: options?.vegetarianOnly ?? true,
      maxCandidatesToFetch: 12,
      maxResults: 8,
    });
    pool = filterAndDedupe([...pool, ...extra]).slice(0, 12);
  }

  return pool;
}

/**
 * Stage 3 (Personalized selection & framing over strictly verified candidates):
 * Gemini picks indices into `verifiedPool` and writes taste-profile copy.
 * Every returned URL and title comes verbatim from the verified HTTP-200 recipe.
 */
async function selectAndPersonalizeVerifiedCandidates(
  verifiedPool: VerifiedWebRecipe[],
  params: {
    intent: string;
    dietaryRules: string;
    nutritionPriorities: string;
    learnedSummary: string;
    count: number;
  }
): Promise<PersonalizedSelection[]> {
  if (verifiedPool.length === 0) return [];

  const targetCount = Math.min(params.count, verifiedPool.length);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const candidateLines = verifiedPool
        .map((c, idx) => {
          const ratingStr =
            c.ratingValue !== null
              ? `${c.ratingValue.toFixed(1)}/5 (${c.ratingCount ?? 'count n/a'} ratings)`
              : 'no rating schema';
          const ingSample = c.ingredients.slice(0, 8).join('; ');
          return `[${idx}] "${c.title}" — ${c.domain} | Rating: ${ratingStr} | Instant Pot: ${c.hasInstantPotMethod ? 'yes' : 'no'} | Prep: ${c.prepTime || '?'} | Cook: ${c.cookTime || '?'} | Sample ingredients: ${ingSample}`;
        })
        .join('\n');

      const response = await ai.models.generateContent({
        model: getGeminiModel(),
        contents: `Select ${targetCount} DISTINCT recipes from the VERIFIED CANDIDATES list below by returning their exact candidateIndex numbers.

Selection criteria (in order):
1. Best fit for the goal/craving and taste profile.
2. Prefer candidates with higher real community ratings from MULTIPLE people (e.g., 4.8+ with 10+ ratings beats unrated or 1-rating posts).
3. Prefer candidates marked "Instant Pot: yes" when otherwise similar.

GOAL:
${params.intent}

DIETARY RULES: ${params.dietaryRules}
NUTRITION PRIORITIES: ${params.nutritionPriorities}
LEARNED TASTE PROFILE: ${params.learnedSummary}

VERIFIED CANDIDATES (choose candidateIndex ONLY from 0..${verifiedPool.length - 1}):
${candidateLines}

For each chosen candidateIndex, write warm, specific personalized metadata: slot_type (familiar/adjacent/discovery), region, flavor_profile, why_to_try, appeal_reason, whats_new, primary_protein, and 3-4 concise nutrition_highlights.
${REGION_PROMPT_GUIDANCE}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: CANDIDATE_SELECTION_SCHEMA,
        },
      });

      if (response.text) {
        const raw = JSON.parse(response.text) as unknown;
        if (Array.isArray(raw)) {
          const seenIdx = new Set<number>();
          const selections: PersonalizedSelection[] = [];
          for (const entry of raw) {
            if (!entry || typeof entry !== 'object') continue;
            const obj = entry as Record<string, unknown>;
            const idx = Number(obj.candidateIndex);
            if (!Number.isInteger(idx) || idx < 0 || idx >= verifiedPool.length) continue;
            if (seenIdx.has(idx)) continue;
            seenIdx.add(idx);

            selections.push({
              verified: verifiedPool[idx],
              slot_type: sanitizeSlotType(String(obj.slot_type || '')),
              region: normalizeRegionTag(String(obj.region || 'India > South Indian')),
              flavor_profile: String(obj.flavor_profile || '').trim(),
              why_to_try: String(obj.why_to_try || '').trim(),
              appeal_reason: String(obj.appeal_reason || '').trim(),
              whats_new: String(obj.whats_new || '').trim(),
              primary_protein: String(obj.primary_protein || '').trim(),
              nutrition_highlights: Array.isArray(obj.nutrition_highlights)
                ? obj.nutrition_highlights
                    .map((h) => String(h).trim())
                    .filter(Boolean)
                    .slice(0, 4)
                : [],
            });
            if (selections.length >= targetCount) break;
          }
          if (selections.length > 0) return selections;
        }
      }
    } catch {
      // Fall through to deterministic top-rated fallback below
    }
  }

  // Deterministic fallback: still 100% real verified top-rated candidates
  const slotOrder: SlotType[] = ['familiar', 'adjacent', 'discovery'];
  return verifiedPool.slice(0, targetCount).map((verified, i) => ({
    verified,
    slot_type: slotOrder[i] ?? 'adjacent',
    region: 'India > South Indian',
    flavor_profile: '',
    why_to_try: `Highly rated recipe from ${verified.domain}.`,
    appeal_reason: `Verified community recipe from ${verified.domain}${
      verified.ratingValue !== null
        ? ` rated ${verified.ratingValue.toFixed(1)}★${
            verified.ratingCount ? ` (${verified.ratingCount} ratings)` : ''
          }`
        : ''
    }.`,
    whats_new: verified.hasInstantPotMethod
      ? 'Includes Instant Pot pressure-cooker instructions.'
      : 'Authentic home-style recipe ready to adapt in the Instant Pot.',
    primary_protein: '',
    nutrition_highlights: verified.hasInstantPotMethod ? ['Instant Pot'] : [],
  }));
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

  const [{ data: existingRecipes }, { data: recentRatings }, { data: currentPlanItems }] =
    await Promise.all([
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
      supabase
        .from('weekly_plan_items')
        .select('selection_status, recipe:recipes(source_url)')
        .eq('plan_id', plan.id),
    ]);

  const excludeNormalizedUrls = new Set<string>();
  for (const pi of (currentPlanItems ?? []) as unknown as Array<{
    selection_status: string;
    recipe: { source_url: string | null } | null;
  }>) {
    if (
      (pi.selection_status === 'rejected' || pi.selection_status === 'selected') &&
      pi.recipe?.source_url
    ) {
      excludeNormalizedUrls.add(pi.recipe.source_url.toLowerCase().replace(/\/+$/, ''));
    }
  }

  const triedList = ((existingRecipes ?? []) as Recipe[]).filter(
    (r) => r.status === 'tried'
  );
  const recentFeedback = (recentRatings ?? [])
    .map(
      (r) =>
        `- recipe_id=${r.recipe_id}: ${r.rating}/5, spice=${r.spice_level}, again=${r.would_make_again}, note="${r.notes}"`
    )
    .join('\n');

  const intent = `Fill 3 weekly menu slots for week of ${weekStart}:
1. "familiar": A cozy, dependable South Indian lentil, egg, or paneer Instant Pot dish.
2. "adjacent": A fresh South Indian vegetarian/eggetarian dish close to flavors she enjoys (moderate spice, tangy/comforting).
3. "discovery": A nutritious South Indian dish exploring a different vegetable/protein combo (high protein + high iron + Vitamin C pairing + low sodium/cholesterol).
Already tried in cookbook: ${triedList.map((r) => r.title).join(', ') || 'none yet'}.`;

  // Stage 1: Generate personalized short dish search queries
  const { queries, fallbackQueries } = await generatePersonalizedSearchQueries({
    intent,
    dietaryRules: profile.dietary_rules,
    nutritionPriorities: profile.nutrition_priorities,
    learnedSummary: profile.learned_summary,
    cooldowns: activeCooldowns.map((c) => c.ingredient),
    recentFeedback,
  });

  // Stage 2: Decoupled live web discovery & rating verification
  const verifiedPool = await discoverVerifiedPool(
    queries.length > 0
      ? queries
      : ['palak paneer instant pot', 'vegetable kurma instant pot', 'keerai kootu', 'dal palak instant pot'],
    fallbackQueries.length > 0 ? fallbackQueries : ['sambar', 'poriyal', 'dal'],
    { excludeNormalizedUrls, minNeeded: 3, vegetarianOnly: true }
  );

  if (verifiedPool.length === 0) {
    throw new Error('Could not find live, verified recipe candidates from recipe blogs.');
  }

  // Stage 3: Select verified indices & personalize taste-profile copy
  const selections = await selectAndPersonalizeVerifiedCandidates(verifiedPool, {
    intent,
    dietaryRules: profile.dietary_rules,
    nutritionPriorities: profile.nutrition_priorities,
    learnedSummary: profile.learned_summary,
    count: 3,
  });

  if (selections.length === 0) {
    throw new Error('Could not generate valid verified recipe recommendations.');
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

  for (const selection of selections) {
    const { verified } = selection;
    let recipeId: string | null = null;

    const { data: byUrl } = await supabase
      .from('recipes')
      .select('id')
      .eq('source_url', verified.url)
      .limit(1)
      .maybeSingle();
    if (byUrl?.id) recipeId = byUrl.id;

    if (!recipeId) {
      const { data: byTitle } = await supabase
        .from('recipes')
        .select('id')
        .ilike('title', verified.title)
        .limit(1)
        .maybeSingle();
      if (byTitle?.id) recipeId = byTitle.id;
    }

    if (!recipeId) {
      const sourceLabel = formatVerifiedSourceLabel(
        verified.domain,
        verified.ratingValue,
        verified.ratingCount
      );
      const extracted = await extractStructuredRecipe({
        title: verified.title,
        sourceUrl: verified.url,
        sourceLabel,
        sourceType: 'website',
        docNotes: '',
      });
      const slug = await ensureUniqueSlug(supabase, verified.title);

      const { data: newRecipe, error: recipeErr } = await supabase
        .from('recipes')
        .insert({
          slug,
          title: verified.title,
          source_url: verified.url,
          source_label: sourceLabel,
          source_type: 'website',
          status: 'candidate',
          flavor_profile: selection.flavor_profile,
          region: selection.region,
          why_to_try: selection.why_to_try,
          base_servings: extracted.baseServings,
          prep_time: extracted.prepTime || verified.prepTime,
          cook_time: extracted.cookTime || verified.cookTime,
          ingredients: extracted.ingredients,
          steps: extracted.steps,
          nutrition_profile: {
            primary_protein:
              selection.primary_protein || extracted.nutritionProfile?.primary_protein || '',
            highlights:
              selection.nutrition_highlights.length > 0
                ? selection.nutrition_highlights
                : extracted.nutritionProfile?.highlights || [],
            dietary_tags:
              extracted.nutritionProfile?.dietary_tags || ['Vegetarian', 'Instant Pot'],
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
          slot_type: selection.slot_type,
          selection_status: 'recommended',
          target_servings: 4,
          appeal_reason: selection.appeal_reason,
          whats_new: selection.whats_new,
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

  // Stage 1: Translate craving + taste profile into concrete real dish search terms
  const { queries, fallbackQueries } = await generatePersonalizedSearchQueries({
    intent: `User craving: "${query}"`,
    dietaryRules: profile.dietary_rules,
    nutritionPriorities: profile.nutrition_priorities,
    learnedSummary: profile.learned_summary,
    cooldowns: activeCooldowns.map((c) => c.ingredient),
  });

  // Always include the user's own cleaned query as a fallback option
  const combinedQueries = queries.length > 0 ? queries : [query];
  const combinedFallbacks = Array.from(new Set([...fallbackQueries, query]));

  // Stage 2: Pure real web recipe discovery + live HTTP-200 & rating verification
  const verifiedPool = await discoverVerifiedPool(combinedQueries, combinedFallbacks, {
    minNeeded: 3,
    vegetarianOnly: true,
  });

  // Hard guarantee: never invent unverified links if no real recipes matched
  if (verifiedPool.length === 0) {
    return [];
  }

  // Stage 3: Personalized ranking & framing strictly over verified candidates
  const selections = await selectAndPersonalizeVerifiedCandidates(verifiedPool, {
    intent: `User craving: "${query}"`,
    dietaryRules: profile.dietary_rules,
    nutritionPriorities: profile.nutrition_priorities,
    learnedSummary: profile.learned_summary,
    count: 3,
  });

  return selections.map((s) => ({
    title: s.verified.title,
    source_url: s.verified.url,
    source_type: 'website',
    source_domain: s.verified.domain,
    rating_value: s.verified.ratingValue,
    rating_count: s.verified.ratingCount,
    region: s.region,
    flavor_profile: s.flavor_profile,
    why_to_try: s.why_to_try,
    appeal_reason: s.appeal_reason,
    whats_new: s.whats_new,
    prep_time: s.verified.prepTime,
    cook_time: s.verified.cookTime,
    primary_protein: s.primary_protein,
    nutrition_highlights: s.nutrition_highlights,
  }));
}
