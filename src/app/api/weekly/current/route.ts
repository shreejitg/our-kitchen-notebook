import { NextResponse } from 'next/server';
import { requireMutationAuth } from '@/lib/auth/guard';
import { getOrCreateWeeklyPlan } from '@/lib/weekly/recommendations';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';
import { getTasteProfile } from '@/lib/weekly/taste-engine';

export async function GET(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const weekStart = getPlanningWeekStart();
    const plan = await getOrCreateWeeklyPlan(auth.supabase, weekStart);

    const [{ data: items }, { data: groceryList }, { data: unratedPlanned }, tasteProfile] =
      await Promise.all([
        auth.supabase
          .from('weekly_plan_items')
          .select('*, recipe:recipes(*)')
          .eq('plan_id', plan.id)
          .order('created_at', { ascending: true }),
        auth.supabase
          .from('grocery_lists')
          .select('*')
          .eq('plan_id', plan.id)
          .maybeSingle(),
        auth.supabase
          .from('recipes')
          .select('id, slug, title, region, flavor_profile, prep_time, cook_time, nutrition_profile, status')
          .eq('status', 'planned')
          .order('updated_at', { ascending: false }),
        getTasteProfile(auth.supabase),
      ]);

    return NextResponse.json({
      plan,
      items: items ?? [],
      groceryList: groceryList ?? null,
      unratedPlanned: unratedPlanned ?? [],
      tasteProfile,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load weekly plan' },
      { status: 500 }
    );
  }
}
