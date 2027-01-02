import { NextResponse } from 'next/server';
import { requireMutationAuth } from '@/lib/auth/guard';
import {
  draftNewRecipeFromVoice,
  type VoiceInput,
} from '@/lib/extractor/gemini-extractor';
import {
  MAX_VOICE_AUDIO_BYTES,
  normalizeAudioMimeType,
} from '@/lib/recipes/voice';

export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const formData = await request.formData();
    const audio = formData.get('audio');
    const transcriptRaw = formData.get('transcript');
    const textRaw = formData.get('text');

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
    } else if (typeof textRaw === 'string' && textRaw.trim().length > 0) {
      const text = textRaw.trim();
      if (text.length < 2 || text.length > 12000) {
        return NextResponse.json(
          { error: 'Recipe text must be between 2 and 12,000 characters.' },
          { status: 400 }
        );
      }
      voiceInput = { transcript: text, sourceKind: 'text' };
    } else if (typeof transcriptRaw === 'string' && transcriptRaw.trim().length > 0) {
      const transcript = transcriptRaw.trim();
      if (transcript.length < 2 || transcript.length > 12000) {
        return NextResponse.json(
          { error: 'Transcript must be between 2 and 12,000 characters.' },
          { status: 400 }
        );
      }
      voiceInput = { transcript, sourceKind: 'voice' };
    } else {
      return NextResponse.json(
        { error: 'Provide an audio recording, raw recipe text, or a transcript.' },
        { status: 400 }
      );
    }

    const draft = await draftNewRecipeFromVoice(voiceInput);
    return NextResponse.json({ ok: true, draft });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to process voice draft' },
      { status: 500 }
    );
  }
}
