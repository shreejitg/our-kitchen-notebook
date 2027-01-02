import type { SupabaseClient } from '@supabase/supabase-js';
import type { EditorNotification } from '@/types/recipe';
import { getDayOfWeekEt, getPlanningWeekStart } from './week-utils';

export async function getEditorNotifications(
  supabase: SupabaseClient,
  userEmail: string
): Promise<EditorNotification[]> {
  const notifications: EditorNotification[] = [];
  const weekStart = getPlanningWeekStart();
  const dayOfWeek = getDayOfWeekEt(); // 0=Sun, 5=Fri, 6=Sat

  try {
    // 1. Check current week's plan status
    const { data: plan } = await supabase
      .from('weekly_plans')
      .select('id, status, staged_at')
      .eq('week_start', weekStart)
      .maybeSingle();

    if (plan) {
      const { data: planItems } = await supabase
        .from('weekly_plan_items')
        .select('selection_status')
        .eq('plan_id', plan.id);

      const selectedCount = (planItems ?? []).filter(
        (i) => i.selection_status === 'selected'
      ).length;
      const recCount = (planItems ?? []).filter(
        (i) => i.selection_status === 'recommended'
      ).length;

      if (recCount > 0 && selectedCount === 0) {
        notifications.push({
          id: 'friday-picks-waiting',
          kind: 'friday_picks',
          title: `${recCount} recipes picked for this week`,
          description: 'Choose your menu or paste a recipe link before Sunday morning.',
          href: '/plan',
        });
      }

      if (selectedCount > 0 && (dayOfWeek === 6 || (dayOfWeek === 0 && !plan.staged_at))) {
        notifications.push({
          id: 'pantry-check-reminder',
          kind: 'pantry_check',
          title: 'Quick pantry check before Sunday 7:30 AM',
          description: `Confirm bulk staples are toggled before groceries stage for ${selectedCount} meal${selectedCount === 1 ? '' : 's'}.`,
          href: '/pantry',
        });
      }

      if (plan.staged_at && dayOfWeek === 0) {
        notifications.push({
          id: 'groceries-staged',
          kind: 'grocery_ready',
          title: 'Sunday cart list is ready',
          description: 'Review consolidated Narmada Indian Store items or mark ordered.',
          href: '/groceries',
        });
      }
    }

    // 2. Check unrated planned meals from ANY week
    const { data: plannedRecipes } = await supabase
      .from('recipes')
      .select('id')
      .eq('status', 'planned');

    if (plannedRecipes && plannedRecipes.length > 0) {
      const ids = plannedRecipes.map((r) => r.id);
      const { data: myRatings } = await supabase
        .from('recipe_ratings')
        .select('recipe_id')
        .eq('rated_by_email', userEmail.toLowerCase())
        .in('recipe_id', ids);

      const ratedSet = new Set((myRatings ?? []).map((r) => r.recipe_id));
      const unratedCount = ids.filter((id) => !ratedSet.has(id)).length;

      if (unratedCount > 0) {
        notifications.push({
          id: 'unrated-meals',
          kind: 'unrated_meals',
          title: `${unratedCount} planned meal${unratedCount === 1 ? '' : 's'} ready to rate`,
          description: 'Rate meals you cooked to publish favorites to the Cookbook and tune Friday picks.',
          href: '/plan',
        });
      }
    }
  } catch {
    // Gracefully return empty if migration 002 hasn't been applied yet
  }

  return notifications;
}
