import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { getTodayDateEt } from '@/lib/weekly/week-utils';
import type { GroceryItem } from '@/types/recipe';

const MarkOrderedSchema = z.object({
  grocery_list_id: z.string().uuid(),
  override_add_pantry_id: z.string().uuid().optional(),
});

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

    // Optional: 1-tap override moving a skipped Pantry item into the Cart list
    if (parsed.data.override_add_pantry_id) {
      const pid = parsed.data.override_add_pantry_id;
      const skipped = Array.isArray(list.skipped_pantry_items)
        ? list.skipped_pantry_items
        : [];
      const items = Array.isArray(list.items) ? (list.items as GroceryItem[]) : [];

      const moved = skipped.find(
        (s: { pantry_item_id: string }) => s.pantry_item_id === pid
      );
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
      const nextSkipped = skipped.filter(
        (s: { pantry_item_id: string }) => s.pantry_item_id !== pid
      );

      // Mark pantry item out of stock too so it reflects reality
      await auth.supabase
        .from('pantry_items')
        .update({ in_stock: false, updated_by_email: auth.actor })
        .eq('id', pid);

      const { data: updated } = await auth.supabase
        .from('grocery_lists')
        .update({ items, skipped_pantry_items: nextSkipped })
        .eq('id', list.id)
        .select('*')
        .single();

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
