import { NextResponse } from 'next/server';
import { RecipeCreateSchema } from '@/types/recipe';
import { requireMutationAuth } from '@/lib/auth/guard';
import { createRecipe, listRecipes } from '@/lib/recipes/service';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const region = searchParams.get('region');

    const { recipes, mode } = await listRecipes({ q, region });
    return NextResponse.json({
      recipes,
      count: recipes.length,
      mode,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to list recipes';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = RecipeCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const recipe = await createRecipe(auth.supabase, parsed.data);
    return NextResponse.json({ recipe }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create recipe';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
