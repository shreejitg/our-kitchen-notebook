import { redirect } from 'next/navigation';
import { WeeklyPlanClient } from '@/components/WeeklyPlanClient';
import { getEditorSession } from '@/lib/auth/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getDueUnratedPlannedRecipes } from '@/lib/weekly/notifications';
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

  const [{ data: items }, dueUnrated, { data: triedRecipes }, tasteProfile] =
    await Promise.all([
      supabase
        .from('weekly_plan_items')
        .select('*, recipe:recipes(*)')
        .eq('plan_id', plan.id)
        .order('created_at', { ascending: true }),
      getDueUnratedPlannedRecipes(supabase, session.email),
      supabase
        .from('recipes')
        .select('id, slug, title, region, flavor_profile')
        .eq('status', 'tried')
        .order('title', { ascending: true }),
      getTasteProfile(supabase),
    ]);

  return (
    <WeeklyPlanClient
      initialPlan={plan}
      initialItems={(items ?? []) as WeeklyPlanItem[]}
      initialUnrated={dueUnrated}
      cookbookRecipes={triedRecipes ?? []}
      tasteProfile={tasteProfile}
    />
  );
}
