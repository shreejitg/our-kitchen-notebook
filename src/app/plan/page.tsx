import { redirect } from 'next/navigation';
import { WeeklyPlanClient } from '@/components/WeeklyPlanClient';
import { getEditorSession } from '@/lib/auth/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getOrCreateWeeklyPlan } from '@/lib/weekly/recommendations';
import { getTasteProfile } from '@/lib/weekly/taste-engine';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';
import type { WeeklyPlanItem } from '@/types/recipe';

export const dynamic = 'force-dynamic';

export default async function PlanPage() {
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect('/login?next=/plan');
  }

  const supabase = await createSupabaseServerClient();
  const plan = await getOrCreateWeeklyPlan(supabase, getPlanningWeekStart());

  const [{ data: items }, { data: unratedPlanned }, { data: triedRecipes }, tasteProfile] =
    await Promise.all([
      supabase
        .from('weekly_plan_items')
        .select('*, recipe:recipes(*)')
        .eq('plan_id', plan.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('recipes')
        .select('id, slug, title, region, flavor_profile, prep_time, cook_time, nutrition_profile')
        .eq('status', 'planned')
        .order('updated_at', { ascending: false }),
      supabase
        .from('recipes')
        .select('id, slug, title, region, flavor_profile')
        .eq('status', 'tried')
        .order('title', { ascending: true }),
      getTasteProfile(supabase),
    ]);

  // Filter unratedPlanned to recipes NOT yet rated by the current user
  const plannedIds = (unratedPlanned ?? []).map((r) => r.id);
  let ratedByMe = new Set<string>();
  if (plannedIds.length > 0 && session.email) {
    const { data: myRatings } = await supabase
      .from('recipe_ratings')
      .select('recipe_id')
      .eq('rated_by_email', session.email)
      .in('recipe_id', plannedIds);
    ratedByMe = new Set((myRatings ?? []).map((r) => r.recipe_id));
  }

  const filteredUnrated = (unratedPlanned ?? []).filter((r) => !ratedByMe.has(r.id));

  return (
    <WeeklyPlanClient
      initialPlan={plan}
      initialItems={(items ?? []) as WeeklyPlanItem[]}
      initialUnrated={filteredUnrated}
      cookbookRecipes={triedRecipes ?? []}
      tasteProfile={tasteProfile}
    />
  );
}
