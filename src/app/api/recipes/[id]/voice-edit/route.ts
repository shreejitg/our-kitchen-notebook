import { NextResponse } from 'next/server';
import { requireMutationAuth } from '@/lib/auth/guard';
import { isUuid } from '@/lib/supabase/config';
import {
  proposeRecipeEditFromVoice,
  type VoiceInput,
} from '@/lib/extractor/gemini-extractor';
import {
  MAX_VOICE_AUDIO_BYTES,
  normalizeAudioMimeType,
} from '@/lib/recipes/voice';
import type { Recipe } from '@/types/recipe';

export const maxDuration = 60;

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
    const formData = await request.formData();
    const audio = formData.get('audio');
    const transcriptRaw = formData.get('transcript');

    let voiceInput: VoiceInput;

    if (audio instanceof File) {
      if (audio.size === 0) {
        return NextResponse.json(
          { error: 'Recording was empty — please speak for a moment before stopping.' },
          { status: 400 }
        );
      }
      if (audio.size > MAX_VOICE_AUDIO_BYTES) {
        return NextResponse.json(
          { error: 'Audio clip is too large (max 4 MB). Try a shorter clip under 3 minutes.' },
          { status: 413 }
        );
      }
      const mimeType = normalizeAudioMimeType(audio.type);
      if (!mimeType) {
        return NextResponse.json(
          { error: `Unsupported audio format (${audio.type || 'unknown'}).` },
          { status: 400 }
        );
      }
      const arrayBuffer = await audio.arrayBuffer();
      voiceInput = {
        audioBase64: Buffer.from(arrayBuffer).toString('base64'),
        mimeType,
      };
    } else if (typeof transcriptRaw === 'string' && transcriptRaw.trim().length > 0) {
      const transcript = transcriptRaw.trim();
      if (transcript.length < 2 || transcript.length > 4000) {
        return NextResponse.json(
          { error: 'Transcript must be between 2 and 4,000 characters.' },
          { status: 400 }
        );
      }
      voiceInput = { transcript };
    } else {
      return NextResponse.json(
        { error: 'Provide either an audio recording or a transcript.' },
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

    const proposal = await proposeRecipeEditFromVoice(existing as Recipe, voiceInput);
    return NextResponse.json({ ok: true, proposal });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to process voice edit' },
      { status: 500 }
    );
  }
}
