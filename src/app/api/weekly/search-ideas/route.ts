import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireMutationAuth } from '@/lib/auth/guard';
import { searchCravingIdeas } from '@/lib/weekly/recommendations';

export const maxDuration = 60;

const SearchSchema = z.object({
  query: z.string().trim().min(2, 'Enter a craving or ingredient to search').max(200),
});

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const parsed = SearchSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter at least 2 characters to search.' },
        { status: 400 }
      );
    }

    const ideas = await searchCravingIdeas(auth.supabase, parsed.data.query);
    return NextResponse.json({ ok: true, ideas });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to search recipe ideas' },
      { status: 500 }
    );
  }
}
