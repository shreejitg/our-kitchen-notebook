import { NextResponse } from 'next/server';
import { PantryCreateSchema } from '@/types/recipe';
import { requireMutationAuth } from '@/lib/auth/guard';

export async function GET(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.supabase
    .from('pantry_items')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ items: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = PantryCreateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from('pantry_items')
      .insert({
        name: parsed.data.name,
        aliases: parsed.data.aliases,
        category: parsed.data.category,
        in_stock: parsed.data.in_stock,
        is_bulk_staple: parsed.data.is_bulk_staple,
        last_ordered_at: parsed.data.last_ordered_at || null,
        updated_by_email: auth.actor,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, item: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create pantry item' },
      { status: 500 }
    );
  }
}
