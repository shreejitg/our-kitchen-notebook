import type { SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import type {
  IngredientCooldown,
  RecipeRating,
  TasteProfile,
} from '@/types/recipe';
import { getGeminiModel } from '@/lib/supabase/config';
import { addDaysIso, getTodayDateEt } from './week-utils';
import { getEmailRecipients } from './editors';

const TRACKED_INGREDIENT_KEYWORDS = [
  'tofu',
  'tempeh',
  'paneer',
  'egg',
  'mushroom',
  'eggplant',
  'brinjal',
  'kale',
  'bitter gourd',
  'karela',
  'okra',
  'bhindi',
  'cauliflower',
  'broccoli',
  'zucchini',
  'chickpea',
  'chana',
  'rajma',
  'soy',
  'edamame',
  'coconut milk',
  'ash gourd',
  'bottle gourd',
];

const COOLDOWN_WINDOW_DAYS = 42; // 6-week lookback
const COOLDOWN_DURATION_DAYS = 42; // Temporary 6-week pause, NOT permanent
const REJECTION_THRESHOLD = 2;

export function extractTrackedIngredients(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const kw of TRACKED_INGREDIENT_KEYWORDS) {
    if (lower.includes(kw)) {
      found.add(kw);
    }
  }
  return Array.from(found);
}

export interface NegativeSignal {
  text: string;
  occurredAt: string; // ISO timestamp or YYYY-MM-DD
  reason?: string | null;
}

/**
 * Pure function that computes temporal ingredient cooldowns:
 *   - Drops expired cooldowns (`muted_until < today`)
 *   - Counts rejections & low ratings (<= 2 stars) in the last 42 days
 *   - Adds/refreshes a 42-day cooldown when count >= 2
 *   - Never permanently bans an ingredient so trimester taste shifts can re-open it!
 */
export function computeTemporalCooldowns(params: {
  signals: NegativeSignal[];
  existingCooldowns: IngredientCooldown[];
  now?: Date;
}): IngredientCooldown[] {
  const today = getTodayDateEt(params.now);
  const cutoffDate = addDaysIso(today, -COOLDOWN_WINDOW_DAYS);
  const mutedUntilDefault = addDaysIso(today, COOLDOWN_DURATION_DAYS);

  // Keep only non-expired manual or prior cooldowns
  const byIngredient = new Map<string, IngredientCooldown>();
  for (const existing of params.existingCooldowns || []) {
    if (existing.muted_until && existing.muted_until >= today) {
      byIngredient.set(existing.ingredient.toLowerCase(), existing);
    }
  }

  // Count recent negative signals per tracked ingredient
  const recentCounts = new Map<string, number>();
  for (const signal of params.signals) {
    const signalDate = (signal.occurredAt || '').slice(0, 10);
    if (!signalDate || signalDate < cutoffDate) continue;

    // Combine explicit rejection reason with recipe title/protein text
    const combined = [signal.reason, signal.text].filter(Boolean).join(' ');
    const matched = extractTrackedIngredients(combined);
    for (const ing of matched) {
      recentCounts.set(ing, (recentCounts.get(ing) ?? 0) + 1);
    }
  }

  for (const [ingredient, count] of recentCounts.entries()) {
    if (count >= REJECTION_THRESHOLD) {
      const prior = byIngredient.get(ingredient);
      const nextMutedUntil =
        prior && prior.muted_until > mutedUntilDefault
          ? prior.muted_until
          : mutedUntilDefault;

      byIngredient.set(ingredient, {
        ingredient,
        reason: `Paused temporarily after ${count} recent skips or low ratings`,
        muted_until: nextMutedUntil,
        rejections: count,
      });
    }
  }

  return Array.from(byIngredient.values()).sort((a, b) =>
    a.ingredient.localeCompare(b.ingredient)
  );
}

export async function getTasteProfile(supabase: SupabaseClient): Promise<TasteProfile> {
  const { data, error } = await supabase
    .from('taste_profile')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (!error && data) {
    return {
      ...(data as TasteProfile),
      ingredient_cooldowns: Array.isArray(data.ingredient_cooldowns)
        ? (data.ingredient_cooldowns as IngredientCooldown[])
        : [],
    };
  }

  // Default fallback if row is missing
  return {
    id: 'default',
    dietary_rules:
      'Vegetarian + eggs allowed. No meat or fish. Paneer is preferred; dairy, tempeh, and tofu are welcome to try and refine based on ratings. Prefer Instant Pot recipes (~35-45 min max) with moderate spice (gentle heat, not overly oily/greasy or raw salads).',
    nutrition_priorities:
      'High protein, high iron (pair leafy greens/lentils with Vitamin C like lemon, tomato, or tamarind for absorption), generous vegetables, high fiber, low cholesterol, and low sodium.',
    learned_summary:
      'Warm, comforting, moderately spiced South Indian lentil, egg, and vegetable dishes work well.',
    ingredient_cooldowns: [],
    updated_at: new Date().toISOString(),
  };
}

/**
 * Recomputes temporal cooldowns from the last 6 weeks of skips & low ratings,
 * and asks Gemini to refine `learned_summary` whenever recent feedback exists.
 */
export async function refreshTasteProfile(supabase: SupabaseClient): Promise<TasteProfile> {
  const profile = await getTasteProfile(supabase);

  const [{ data: ratingsData }, { data: rejectionsData }] = await Promise.all([
    supabase
      .from('recipe_ratings')
      .select('*, recipes(title, region, flavor_profile, nutrition_profile)')
      .order('updated_at', { ascending: false })
      .limit(40),
    supabase
      .from('weekly_plan_items')
      .select('rejection_reason, decided_at, recipes(title, nutrition_profile)')
      .eq('selection_status', 'rejected')
      .order('decided_at', { ascending: false })
      .limit(40),
  ]);

  const signals: NegativeSignal[] = [];

  for (const row of (ratingsData ?? []) as Array<
    RecipeRating & {
      recipes?: {
        title?: string;
        region?: string;
        flavor_profile?: string;
        nutrition_profile?: { primary_protein?: string };
      } | null;
    }
  >) {
    if (row.rating <= 2 || !row.would_make_again) {
      signals.push({
        text: `${row.recipes?.title || ''} ${row.recipes?.nutrition_profile?.primary_protein || ''} ${row.notes || ''}`,
        occurredAt: row.updated_at || row.created_at,
        reason: row.notes || 'Low rating',
      });
    }
  }

  for (const row of (rejectionsData ?? []) as Array<{
    rejection_reason?: string | null;
    decided_at?: string | null;
    recipes?: { title?: string; nutrition_profile?: { primary_protein?: string } } | null;
  }>) {
    signals.push({
      text: `${row.recipes?.title || ''} ${row.recipes?.nutrition_profile?.primary_protein || ''}`,
      occurredAt: row.decided_at || new Date().toISOString(),
      reason: row.rejection_reason,
    });
  }

  const nextCooldowns = computeTemporalCooldowns({
    signals,
    existingCooldowns: profile.ingredient_cooldowns,
  });

  let nextSummary = profile.learned_summary;
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (apiKey && (ratingsData?.length || rejectionsData?.length)) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const ratingLines = (ratingsData ?? []).slice(0, 20).map((r) => {
        const rr = r as RecipeRating & { recipes?: { title?: string } | null };
        return `- ${rr.recipes?.title || 'Recipe'} | ${rr.rating}/5 | spice: ${rr.spice_level} | again: ${rr.would_make_again} | by: ${rr.rated_by_email} | note: "${rr.notes}" | ${rr.updated_at.slice(0, 10)}`;
      });

      const skipLines = (rejectionsData ?? []).slice(0, 15).map((r) => {
        const sr = r as {
          rejection_reason?: string | null;
          decided_at?: string | null;
          recipes?: { title?: string } | null;
        };
        return `- Skipped ${sr.recipes?.title || 'Recipe'} (${sr.decided_at?.slice(0, 10) || ''}) — reason: "${sr.rejection_reason || 'not specified'}"`;
      });

      const recipients = await getEmailRecipients(supabase);
      const partnerDesc = recipients.partnerEmail
        ? `${recipients.partnerName}'s ratings (${recipients.partnerEmail})`
        : "the household's ratings";

      const prompt = `Summarize this household's current taste profile (prioritizing ${partnerDesc}, and weighting the last 60 days more heavily because pregnancy cravings shift across trimesters). Keep it to 2–4 concise, practical sentences.

Dietary guardrails: ${profile.dietary_rules}
Previous summary: ${profile.learned_summary}

Recent ratings:
${ratingLines.join('\n') || '(none yet)'}

Recent skips:
${skipLines.join('\n') || '(none yet)'}

Active temporary cooldowns: ${nextCooldowns.map((c) => `${c.ingredient} until ${c.muted_until}`).join(', ') || 'none'}`;

      const response = await ai.models.generateContent({
        model: getGeminiModel(),
        contents: prompt,
      });

      const generated = (response.text || '').trim();
      if (generated.length > 20) {
        nextSummary = generated.slice(0, 1000);
      }
    } catch {
      // Keep prior summary cleanly if Gemini fails
    }
  }

  const { data: updated, error } = await supabase
    .from('taste_profile')
    .update({
      learned_summary: nextSummary,
      ingredient_cooldowns: nextCooldowns,
    })
    .eq('id', 'default')
    .select('*')
    .single();

  if (error || !updated) {
    return {
      ...profile,
      learned_summary: nextSummary,
      ingredient_cooldowns: nextCooldowns,
    };
  }

  return updated as TasteProfile;
}
