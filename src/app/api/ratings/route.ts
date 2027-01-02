import { NextResponse } from 'next/server';
import { RatingUpsertSchema } from '@/types/recipe';
import { requireMutationAuth } from '@/lib/auth/guard';
import { refreshTasteProfile } from '@/lib/weekly/taste-engine';
import { isUuid } from '@/lib/supabase/config';

export async function GET(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const recipeId = searchParams.get('recipeId');
  if (!recipeId || !isUuid(recipeId)) {
    return NextResponse.json({ error: 'Valid recipeId UUID required' }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('recipe_ratings')
    .select('*')
    .eq('recipe_id', recipeId)
    .order('updated_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ratings: data ?? [] });
}

/**
 * Saving a rating IS the graduation action:
 *   - 3–5 stars (or publish_to_cookbook=true) -> status = 'tried' (public Cookbook `/`)
 *   - 1–2 stars (unless publish_to_cookbook=true) -> status = 'archived' (hidden from public)
 *   - Updates temporal taste profile & cooldowns immediately.
 */
export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = RatingUpsertSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid rating payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { recipe_id, rating, spice_level, would_make_again, notes, publish_to_cookbook, plan_item_id } =
      parsed.data;

    const ratedBy = auth.mode === 'session' ? auth.actor : 'automation@local';

    const { data: savedRating, error: ratingErr } = await auth.supabase
      .from('recipe_ratings')
      .upsert(
        {
          recipe_id,
          rated_by_email: ratedBy,
          rating,
          spice_level,
          would_make_again,
          notes,
        },
        { onConflict: 'recipe_id,rated_by_email' }
      )
      .select('*')
      .single();

    if (ratingErr) {
      return NextResponse.json({ error: ratingErr.message }, { status: 500 });
    }

    // Graduate or archive recipe based on rating
    const shouldPublish =
      publish_to_cookbook !== undefined ? publish_to_cookbook : rating >= 3;
    const nextStatus = shouldPublish ? 'tried' : 'archived';

    await auth.supabase
      .from('recipes')
      .update({ status: nextStatus })
      .eq('id', recipe_id);

    if (plan_item_id) {
      await auth.supabase
        .from('weekly_plan_items')
        .update({ selection_status: 'cooked' })
        .eq('id', plan_item_id);
    } else {
      await auth.supabase
        .from('weekly_plan_items')
        .update({ selection_status: 'cooked' })
        .eq('recipe_id', recipe_id)
        .eq('selection_status', 'selected');
    }

    // Refresh temporal cooldowns & learned taste summary
    try {
      await refreshTasteProfile(auth.supabase);
    } catch {
      // Non-blocking
    }

    return NextResponse.json({
      ok: true,
      rating: savedRating,
      recipeStatus: nextStatus,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save rating' },
      { status: 500 }
    );
  }
}
