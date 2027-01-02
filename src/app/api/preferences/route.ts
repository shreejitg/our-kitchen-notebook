import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { getTasteProfile } from '@/lib/weekly/taste-engine';
import { listAllowedEditors } from '@/lib/weekly/editors';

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
  editor_update: z
    .object({
      email: z.string().trim().email(),
      label: z.string().trim().max(80).optional(),
      receive_friday_picks: z.boolean().optional(),
      receive_friday_cc: z.boolean().optional(),
      receive_sunday_cart: z.boolean().optional(),
    })
    .optional(),
});

export async function GET(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [profile, editors] = await Promise.all([
    getTasteProfile(auth.supabase),
    listAllowedEditors(auth.supabase),
  ]);
  return NextResponse.json({ profile, editors });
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

    const { editor_update, ...profileUpdates } = parsed.data;

    if (editor_update) {
      const { email, ...fields } = editor_update;
      const { error: editorErr } = await auth.supabase
        .from('allowed_editors')
        .update(fields)
        .eq('email', email.toLowerCase());

      if (editorErr) {
        return NextResponse.json({ error: editorErr.message }, { status: 500 });
      }
    }

    let profile;
    if (Object.keys(profileUpdates).length > 0) {
      const { data, error } = await auth.supabase
        .from('taste_profile')
        .upsert(
          {
            id: 'default',
            ...profileUpdates,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      profile = data;
    } else {
      profile = await getTasteProfile(auth.supabase);
    }

    const editors = await listAllowedEditors(auth.supabase);
    return NextResponse.json({ ok: true, profile, editors });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update preferences' },
      { status: 500 }
    );
  }
}
