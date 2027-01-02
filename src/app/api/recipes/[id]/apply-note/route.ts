import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { isUuid } from '@/lib/supabase/config';
import { applyNoteToRecipeWithGemini } from '@/lib/extractor/gemini-extractor';
import type { Recipe } from '@/types/recipe';

export const maxDuration = 60;

const ApplyNoteSchema = z.object({
  note: z.string().trim().min(2, 'Enter a note').max(2000),
  apply_to_recipe: z.boolean().optional().default(true),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: 'Invalid recipe UUID' }, { status: 400 });
  }

  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = ApplyNoteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a valid note.', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data: existing, error: fetchErr } = await auth.supabase
      .from('recipes')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 });
    }

    const recipe = existing as Recipe;
    const { note, apply_to_recipe } = parsed.data;
    const mergedNotes = recipe.custom_notes
      ? `${recipe.custom_notes.trim()}\n• ${note}`
      : note;

    const updatePayload: Record<string, unknown> = {
      custom_notes: mergedNotes,
      is_manually_edited: true,
    };

    if (apply_to_recipe) {
      const updated = await applyNoteToRecipeWithGemini(recipe, note);
      updatePayload.ingredients = updated.ingredients;
      updatePayload.steps = updated.steps;
      if (updated.prepTime) updatePayload.prep_time = updated.prepTime;
      if (updated.cookTime) updatePayload.cook_time = updated.cookTime;
      if (updated.nutritionProfile) updatePayload.nutrition_profile = updated.nutritionProfile;
    }

    const { data: saved, error: updateErr } = await auth.supabase
      .from('recipes')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      appliedWithAi: apply_to_recipe,
      recipe: saved,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to apply note' },
      { status: 500 }
    );
  }
}
