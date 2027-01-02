import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { getOrCreateWeeklyPlan } from '@/lib/weekly/recommendations';
import { refreshTasteProfile } from '@/lib/weekly/taste-engine';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';

const SelectSchema = z.object({
  plan_item_id: z.string().uuid().optional(),
  recipe_id: z.string().uuid().optional(),
  action: z.enum(['select', 'unselect', 'reject', 'remove', 'set_servings', 'add_cookbook']),
  target_servings: z.coerce.number().int().min(1).max(24).optional(),
  rejection_reason: z.string().trim().max(300).optional(),
});

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = SelectSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { action, plan_item_id, recipe_id, target_servings, rejection_reason } = parsed.data;
    const now = new Date().toISOString();
    const actor = auth.actor;

    // Add an existing Cookbook recipe straight into This Week's Menu
    if (action === 'add_cookbook') {
      if (!recipe_id) {
        return NextResponse.json({ error: 'recipe_id is required' }, { status: 400 });
      }
      const plan = await getOrCreateWeeklyPlan(auth.supabase, getPlanningWeekStart());
      const { data: item, error } = await auth.supabase
        .from('weekly_plan_items')
        .upsert(
          {
            plan_id: plan.id,
            recipe_id,
            slot_type: 'cookbook',
            selection_status: 'selected',
            target_servings: target_servings ?? 4,
            appeal_reason: 'Chosen directly from your tried Cookbook favorites.',
            whats_new: '',
            decided_by_email: actor,
            decided_at: now,
          },
          { onConflict: 'plan_id,recipe_id' }
        )
        .select('*, recipe:recipes(*)')
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, item });
    }

    if (!plan_item_id) {
      return NextResponse.json({ error: 'plan_item_id is required' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await auth.supabase
      .from('weekly_plan_items')
      .select('*, recipe:recipes(id, status)')
      .eq('id', plan_item_id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Plan item not found' }, { status: 404 });
    }

    if (action === 'remove') {
      await auth.supabase.from('weekly_plan_items').delete().eq('id', plan_item_id);
      return NextResponse.json({ ok: true, removed: true, id: plan_item_id });
    }

    const updates: Record<string, unknown> = {
      decided_by_email: actor,
      decided_at: now,
    };

    if (action === 'select') {
      updates.selection_status = 'selected';
      updates.rejection_reason = null;
      if (target_servings) updates.target_servings = target_servings;
      // Promote candidate recipes to 'planned' (still private until rated!)
      if (existing.recipe?.status === 'candidate' || existing.recipe?.status === 'archived') {
        await auth.supabase
          .from('recipes')
          .update({ status: 'planned' })
          .eq('id', existing.recipe_id);
      }
    } else if (action === 'unselect') {
      updates.selection_status = 'recommended';
      if (existing.recipe?.status === 'planned') {
        await auth.supabase
          .from('recipes')
          .update({ status: 'candidate' })
          .eq('id', existing.recipe_id);
      }
    } else if (action === 'reject') {
      updates.selection_status = 'rejected';
      updates.rejection_reason = rejection_reason || 'Not craving this week';
    } else if (action === 'set_servings') {
      if (!target_servings) {
        return NextResponse.json({ error: 'target_servings is required' }, { status: 400 });
      }
      updates.target_servings = target_servings;
    }

    const { data: updated, error: updateErr } = await auth.supabase
      .from('weekly_plan_items')
      .update(updates)
      .eq('id', plan_item_id)
      .select('*, recipe:recipes(*)')
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    // Recompute temporal cooldowns asynchronously after a rejection
    if (action === 'reject') {
      try {
        await refreshTasteProfile(auth.supabase);
      } catch {
        // Non-blocking
      }
    }

    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update selection' },
      { status: 500 }
    );
  }
}
