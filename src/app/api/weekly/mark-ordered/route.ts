import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import {
  buildSundayCartPlainText,
  formatPantryDisplayName,
  mapGroceryCategoryToPantryCategory,
  matchIngredientToPantryDeterministic,
} from '@/lib/weekly/groceries';
import { getTodayDateEt } from '@/lib/weekly/week-utils';
import type {
  GroceryItem,
  PantryItem,
  SkippedPantryItem,
  WeeklyPlanItem,
} from '@/types/recipe';

const MarkOrderedSchema = z.object({
  grocery_list_id: z.string().uuid(),
  override_add_pantry_id: z.string().uuid().optional(),
  mark_in_pantry: z
    .object({
      name: z.string().trim().min(1),
      qty_display: z.string().trim().optional().default(''),
      category: z.string().trim().optional().default('Other'),
      from_recipes: z.array(z.string()).optional().default([]),
      pantry_item_id: z.string().uuid().nullable().optional(),
    })
    .optional(),
});

async function rebuildEmailText(
  supabase: SupabaseClient,
  planId: string,
  storeName: string,
  items: GroceryItem[],
  skippedCount: number
): Promise<string> {
  const [{ data: plan }, { data: selectedItems }] = await Promise.all([
    supabase.from('weekly_plans').select('week_start').eq('id', planId).maybeSingle(),
    supabase
      .from('weekly_plan_items')
      .select('target_servings, recipe:recipes(title)')
      .eq('plan_id', planId)
      .eq('selection_status', 'selected'),
  ]);

  const meals = ((selectedItems ?? []) as unknown as WeeklyPlanItem[])
    .filter((i) => i.recipe?.title)
    .map((i) => ({
      title: i.recipe!.title,
      target_servings: i.target_servings,
    }));

  return buildSundayCartPlainText({
    weekStart: (plan?.week_start as string | undefined) || getTodayDateEt(),
    storeName,
    meals,
    items,
    skippedCount,
  });
}

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = MarkOrderedSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid grocery_list_id' }, { status: 400 });
    }

    const { data: list, error: fetchErr } = await auth.supabase
      .from('grocery_lists')
      .select('*')
      .eq('id', parsed.data.grocery_list_id)
      .maybeSingle();

    if (fetchErr || !list) {
      return NextResponse.json({ error: 'Grocery list not found' }, { status: 404 });
    }

    // Optional: mark a cart item as already In Pantry and remove it from this week's cart
    if (parsed.data.mark_in_pantry) {
      const payload = parsed.data.mark_in_pantry;
      const { data: pantryData, error: pantryLoadErr } = await auth.supabase
        .from('pantry_items')
        .select('*');

      if (pantryLoadErr) {
        return NextResponse.json({ error: pantryLoadErr.message }, { status: 500 });
      }

      const allPantry = (pantryData ?? []) as PantryItem[];
      const existing =
        (payload.pantry_item_id
          ? allPantry.find((p) => p.id === payload.pantry_item_id) ?? null
          : null) ?? matchIngredientToPantryDeterministic(payload.name, allPantry);

      let pantryRow: PantryItem;
      let createdPantryItem = false;

      if (existing) {
        const { data: updatedPantry, error: updatePantryErr } = await auth.supabase
          .from('pantry_items')
          .update({ in_stock: true, updated_by_email: auth.actor })
          .eq('id', existing.id)
          .select('*')
          .single();

        if (updatePantryErr || !updatedPantry) {
          return NextResponse.json(
            { error: updatePantryErr?.message || 'Failed to update pantry item' },
            { status: 500 }
          );
        }
        pantryRow = updatedPantry as PantryItem;
      } else {
        const { data: insertedPantry, error: insertPantryErr } = await auth.supabase
          .from('pantry_items')
          .insert({
            name: formatPantryDisplayName(payload.name),
            aliases: [payload.name.toLowerCase().trim()],
            category: mapGroceryCategoryToPantryCategory(payload.category),
            in_stock: true,
            is_bulk_staple: false,
            updated_by_email: auth.actor,
          })
          .select('*')
          .single();

        if (insertPantryErr || !insertedPantry) {
          return NextResponse.json(
            { error: insertPantryErr?.message || 'Failed to add pantry item' },
            { status: 500 }
          );
        }
        pantryRow = insertedPantry as PantryItem;
        createdPantryItem = true;
      }

      const items = Array.isArray(list.items) ? [...(list.items as GroceryItem[])] : [];
      const targetName = payload.name.trim().toLowerCase();
      let removeIndex = items.findIndex(
        (i) =>
          i.name.trim().toLowerCase() === targetName && i.category === payload.category
      );
      if (removeIndex === -1) {
        removeIndex = items.findIndex((i) => i.name.trim().toLowerCase() === targetName);
      }
      const nextItems =
        removeIndex === -1 ? items : items.filter((_, idx) => idx !== removeIndex);

      const skipped = Array.isArray(list.skipped_pantry_items)
        ? [...(list.skipped_pantry_items as SkippedPantryItem[])]
        : [];
      const ingredientDisplay = [payload.qty_display, payload.name]
        .filter(Boolean)
        .join(' ')
        .trim();
      const alreadySkipped = skipped.some(
        (s) =>
          s.pantry_item_id === pantryRow.id &&
          s.ingredient.trim().toLowerCase() === ingredientDisplay.toLowerCase()
      );
      const nextSkipped = alreadySkipped
        ? skipped
        : [
            ...skipped,
            {
              ingredient: ingredientDisplay,
              matched_pantry_name: pantryRow.name,
              pantry_item_id: pantryRow.id,
              from_recipes: payload.from_recipes,
            },
          ];

      const emailText = await rebuildEmailText(
        auth.supabase,
        list.plan_id,
        list.store_name,
        nextItems,
        nextSkipped.length
      );

      const { data: updated, error: updateListErr } = await auth.supabase
        .from('grocery_lists')
        .update({
          items: nextItems,
          skipped_pantry_items: nextSkipped,
          email_text: emailText,
        })
        .eq('id', list.id)
        .select('*')
        .single();

      if (updateListErr || !updated) {
        return NextResponse.json(
          { error: updateListErr?.message || 'Failed to update grocery list' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        groceryList: updated,
        pantryItem: pantryRow,
        createdPantryItem,
      });
    }

    // Optional: 1-tap override moving a skipped Pantry item into the Cart list
    if (parsed.data.override_add_pantry_id) {
      const pid = parsed.data.override_add_pantry_id;
      const skipped = Array.isArray(list.skipped_pantry_items)
        ? (list.skipped_pantry_items as SkippedPantryItem[])
        : [];
      const items = Array.isArray(list.items) ? [...(list.items as GroceryItem[])] : [];

      const moved = skipped.find((s) => s.pantry_item_id === pid);
      if (moved) {
        items.push({
          name: moved.matched_pantry_name || moved.ingredient,
          qty_display: '',
          category: 'Pantry & Canned',
          from_recipes: moved.from_recipes || [],
          checked: false,
          pantry_item_id: pid,
        });
      }
      const nextSkipped = skipped.filter((s) => s.pantry_item_id !== pid);

      // Mark pantry item out of stock too so it reflects reality
      await auth.supabase
        .from('pantry_items')
        .update({ in_stock: false, updated_by_email: auth.actor })
        .eq('id', pid);

      const emailText = await rebuildEmailText(
        auth.supabase,
        list.plan_id,
        list.store_name,
        items,
        nextSkipped.length
      );

      const { data: updated, error: updateListErr } = await auth.supabase
        .from('grocery_lists')
        .update({ items, skipped_pantry_items: nextSkipped, email_text: emailText })
        .eq('id', list.id)
        .select('*')
        .single();

      if (updateListErr || !updated) {
        return NextResponse.json(
          { error: updateListErr?.message || 'Failed to update grocery list' },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true, groceryList: updated });
    }

    // Mark ordered & update pantry `in_stock = true` + `last_ordered_at = today`
    const today = getTodayDateEt();
    const pantryIds = Array.from(
      new Set(
        ((list.items ?? []) as GroceryItem[])
          .map((i) => i.pantry_item_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    if (pantryIds.length > 0) {
      await auth.supabase
        .from('pantry_items')
        .update({
          in_stock: true,
          last_ordered_at: today,
          updated_by_email: auth.actor,
        })
        .in('id', pantryIds);
    }

    const { data: updatedList } = await auth.supabase
      .from('grocery_lists')
      .update({ ordered_at: new Date().toISOString() })
      .eq('id', list.id)
      .select('*')
      .single();

    return NextResponse.json({
      ok: true,
      groceryList: updatedList,
      updatedPantryCount: pantryIds.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update grocery list' },
      { status: 500 }
    );
  }
}
