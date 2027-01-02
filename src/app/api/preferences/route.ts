import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { getTasteProfile } from '@/lib/weekly/taste-engine';

const PreferencesPatchSchema = z.object({
  dietary_rules: z.string().trim().min(1).max(3000).optional(),
  nutrition_priorities: z.string().trim().min(1).max(3000).optional(),
  learned_summary: z.string().trim().max(3000).optional(),
  ingredient_cooldowns: z
    .array(
      z.object({
        ingredient: z.string().trim().min(1),
        reason: z.string().trim(),
        muted_until: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
        rejections: z.coerce.number().int().min(0),
      })
    )
    .optional(),
});

export async function GET(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const profile = await getTasteProfile(auth.supabase);
  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = PreferencesPatchSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data, error } = await auth.supabase
      .from('taste_profile')
      .upsert(
        {
          id: 'default',
          ...parsed.data,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, profile: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update preferences' },
      { status: 500 }
    );
  }
}
