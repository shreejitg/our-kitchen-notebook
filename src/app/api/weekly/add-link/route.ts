import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { extractStructuredRecipe } from '@/lib/extractor/gemini-extractor';
import { detectSourceType } from '@/lib/sync/doc-parser';
import { ensureUniqueSlug } from '@/lib/recipes/slug';
import { normalizeRegionTag } from '@/lib/recipes/regions';
import { getOrCreateWeeklyPlan } from '@/lib/weekly/recommendations';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';

export const maxDuration = 60;

const AddLinkSchema = z.object({
  url: z.string().trim().url('Please enter a valid http(s) recipe URL'),
  title: z.string().trim().max(200).optional(),
  source_label: z.string().trim().max(160).optional(),
  region: z.string().trim().max(120).optional(),
  flavor_profile: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional().default(''),
  target_servings: z.coerce.number().int().min(1).max(24).optional().default(4),
  appeal_reason: z.string().trim().max(400).optional(),
  whats_new: z.string().trim().max(400).optional(),
});

function deriveTitleFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const segment = u.pathname
      .split('/')
      .filter(Boolean)
      .pop() || u.hostname;
    return segment
      .replace(/\.(html|php)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .slice(0, 80);
  } catch {
    return 'Added Recipe';
  }
}

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = AddLinkSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a valid recipe URL.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { url, notes, target_servings, appeal_reason, whats_new, source_label, region, flavor_profile } =
      parsed.data;
    const protocol = new URL(url).protocol;
    if (protocol !== 'http:' && protocol !== 'https:') {
      return NextResponse.json({ error: 'Only http(s) URLs are allowed.' }, { status: 400 });
    }

    const title = parsed.data.title?.trim() || deriveTitleFromUrl(url);
    const sourceType = detectSourceType(url, null);
    const resolvedSourceLabel =
      source_label?.trim() || (sourceType === 'video' ? 'Video' : 'Recipe');
    const extracted = await extractStructuredRecipe({
      title,
      sourceUrl: url,
      sourceLabel: resolvedSourceLabel,
      sourceType,
      docNotes: notes,
    });

    const slug = await ensureUniqueSlug(auth.supabase, title);
    const { data: recipe, error: recipeErr } = await auth.supabase
      .from('recipes')
      .insert({
        slug,
        title,
        source_url: url,
        source_label: resolvedSourceLabel,
        source_type: sourceType,
        status: 'planned', // Private to editors until rated!
        flavor_profile: flavor_profile?.trim() || '',
        region: normalizeRegionTag(region),
        why_to_try: '',
        base_servings: extracted.baseServings,
        prep_time: extracted.prepTime,
        cook_time: extracted.cookTime,
        ingredients: extracted.ingredients,
        steps: extracted.steps,
        nutrition_profile: extracted.nutritionProfile ?? {},
        doc_notes: '',
        custom_notes: notes,
        is_manually_edited: false,
      })
      .select('*')
      .single();

    if (recipeErr || !recipe) {
      return NextResponse.json(
        { error: `Failed to save recipe: ${recipeErr?.message || 'unknown error'}` },
        { status: 500 }
      );
    }

    const plan = await getOrCreateWeeklyPlan(auth.supabase, getPlanningWeekStart());
    const { data: item, error: itemErr } = await auth.supabase
      .from('weekly_plan_items')
      .upsert(
        {
          plan_id: plan.id,
          recipe_id: recipe.id,
          slot_type: 'user_added',
          selection_status: 'selected',
          target_servings,
          appeal_reason: appeal_reason || 'Added directly from a link you wanted to try this week.',
          whats_new: whats_new || '',
          decided_by_email: auth.actor,
          decided_at: new Date().toISOString(),
        },
        { onConflict: 'plan_id,recipe_id' }
      )
      .select('*, recipe:recipes(*)')
      .single();

    if (itemErr) {
      return NextResponse.json({ error: itemErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      item,
      extractionMethod: extracted.method,
      ...(extracted.warning ? { warning: extracted.warning } : {}),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to extract recipe link' },
      { status: 500 }
    );
  }
}
