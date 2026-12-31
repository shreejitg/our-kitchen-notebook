import { NextResponse } from 'next/server';
import { RecipePatchSchema } from '@/types/recipe';
import { requireMutationAuth } from '@/lib/auth/guard';
import { isUuid } from '@/lib/supabase/config';
import {
  deleteRecipeById,
  getRecipeById,
  updateRecipeById,
} from '@/lib/recipes/service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * All single-recipe API operations require the immutable UUID `id`
 * (2-step pattern: GET /api/recipes?q=... to discover `id`, then PATCH/DELETE by `id`).
 */
export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      { error: 'Invalid recipe id. Expected a UUID (use GET /api/recipes?q=... to look up ids).' },
      { status: 400 }
    );
  }

  try {
    const recipe = await getRecipeById(id);
    if (!recipe) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
    }
    return NextResponse.json({ recipe });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load recipe';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      { error: 'Invalid recipe id. Expected a UUID.' },
      { status: 400 }
    );
  }

  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = RecipePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateRecipeById(auth.supabase, id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
    }
    return NextResponse.json({ recipe: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update recipe';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      { error: 'Invalid recipe id. Expected a UUID.' },
      { status: 400 }
    );
  }

  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const deleted = await deleteRecipeById(auth.supabase, id);
    if (!deleted) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete recipe';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
