import type { SupabaseClient } from '@supabase/supabase-js';
import type { EditorNotification } from '@/types/recipe';
import {
  getDayOfWeekEt,
  getPlanningWeekStart,
  getRatingPromptCutoffWeekStart,
} from './week-utils';

export interface DueUnratedRecipe {
  id: string;
  slug: string;
  title: string;
  region: string;
  flavor_profile: string;
  prep_time: string;
  cook_time: string;
  nutrition_profile?: { primary_protein?: string; highlights?: string[] };
  status?: string;
}

/**
 * Returns `status = 'planned'` recipes that belong to weekly plans whose
 * cooking week has reached next Friday (`week_start <= today - 5 days`)
 * and have not yet been rated by `userEmail`.
 */
export async function getDueUnratedPlannedRecipes(
  supabase: SupabaseClient,
  userEmail?: string | null
): Promise<DueUnratedRecipe[]> {
  const cutoffWeekStart = getRatingPromptCutoffWeekStart();

  const { data: duePlans, error: plansErr } = await supabase
    .from('weekly_plans')
    .select('id, week_start')
    .lte('week_start', cutoffWeekStart)
    .order('week_start', { ascending: false });

  if (plansErr || !duePlans || duePlans.length === 0) {
    return [];
  }

  const planWeekById = new Map<string, string>();
  const duePlanIds: string[] = [];
  for (const plan of duePlans) {
    planWeekById.set(plan.id as string, plan.week_start as string);
    duePlanIds.push(plan.id as string);
  }

  const { data: planItems, error: itemsErr } = await supabase
    .from('weekly_plan_items')
    .select(
      'plan_id, recipe:recipes(id, slug, title, region, flavor_profile, prep_time, cook_time, nutrition_profile, status)'
    )
    .in('plan_id', duePlanIds)
    .in('selection_status', ['selected', 'cooked']);

  if (itemsErr || !planItems || planItems.length === 0) {
    return [];
  }

  const sortedRows = (
    planItems as unknown as Array<{
      plan_id: string;
      recipe: DueUnratedRecipe | null;
    }>
  ).sort((a, b) => {
    const wa = planWeekById.get(a.plan_id) || '';
    const wb = planWeekById.get(b.plan_id) || '';
    return wb.localeCompare(wa);
  });

  const seenIds = new Set<string>();
  const candidates: DueUnratedRecipe[] = [];
  for (const row of sortedRows) {
    const recipe = row.recipe;
    if (!recipe || recipe.status !== 'planned' || seenIds.has(recipe.id)) {
      continue;
    }
    seenIds.add(recipe.id);
    candidates.push(recipe);
  }

  if (candidates.length === 0) {
    return [];
  }

  const normalizedEmail = userEmail?.trim().toLowerCase();
  if (!normalizedEmail) {
    return candidates;
  }

  const { data: myRatings } = await supabase
    .from('recipe_ratings')
    .select('recipe_id')
    .eq('rated_by_email', normalizedEmail)
    .in(
      'recipe_id',
      candidates.map((r) => r.id)
    );

  const ratedSet = new Set((myRatings ?? []).map((r) => r.recipe_id as string));
  return candidates.filter((r) => !ratedSet.has(r.id));
}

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

    // 2. Check unrated planned meals from past weeks ready for rating (Friday after week_start)
    const dueUnrated = await getDueUnratedPlannedRecipes(supabase, userEmail);
    const unratedCount = dueUnrated.length;

    if (unratedCount > 0) {
      notifications.push({
        id: 'unrated-meals',
        kind: 'unrated_meals',
        title: `${unratedCount} planned meal${unratedCount === 1 ? '' : 's'} ready to rate`,
        description: 'Rate meals you cooked to publish favorites to the Cookbook and tune Friday picks.',
        href: '/plan',
      });
    }
  } catch {
    // Gracefully return empty if migration 002 hasn't been applied yet
  }

  return notifications;
}
