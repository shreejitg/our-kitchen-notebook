import { redirect } from 'next/navigation';
import { GroceriesClient } from '@/components/GroceriesClient';
import { getEditorSession } from '@/lib/auth/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getOrCreateWeeklyPlan } from '@/lib/weekly/recommendations';
import { getPlanningWeekStart } from '@/lib/weekly/week-utils';
import type { GroceryList, WeeklyPlanItem } from '@/types/recipe';

export const dynamic = 'force-dynamic';

export default async function GroceriesPage() {
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect('/login?next=/groceries');
  }

  const supabase = await createSupabaseServerClient();
  const plan = await getOrCreateWeeklyPlan(supabase, getPlanningWeekStart());

  const [{ data: selectedItems }, { data: groceryList }] = await Promise.all([
    supabase
      .from('weekly_plan_items')
      .select('target_servings, recipe:recipes(title)')
      .eq('plan_id', plan.id)
      .eq('selection_status', 'selected'),
    supabase
      .from('grocery_lists')
      .select('*')
      .eq('plan_id', plan.id)
      .maybeSingle(),
  ]);

  const meals = ((selectedItems ?? []) as unknown as WeeklyPlanItem[])
    .filter((i) => i.recipe?.title)
    .map((i) => ({
      title: i.recipe!.title,
      target_servings: i.target_servings,
    }));

  return (
    <GroceriesClient
      plan={plan}
      meals={meals}
      initialGroceryList={(groceryList as GroceryList | null) ?? null}
    />
  );
}
