import type { Ingredient, NutritionProfile, RecipeStep } from '@/types/recipe';

export const MAX_VOICE_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB (safe under Vercel 4.5 MB limit)
export const MAX_VOICE_DURATION_SECONDS = 180; // 3 minutes
export const VOICE_EDIT_DRAFT_STORAGE_PREFIX = 'okn-voice-draft-';

export const SUPPORTED_GEMINI_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/m4a',
  'audio/aac',
  'audio/wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/flac',
  'audio/opus',
]);

/**
 * Normalizes browser MediaRecorder MIME strings (including `;codecs=...` suffixes)
 * to Gemini-supported audio MIME types. Returns `null` for unsupported non-audio types.
 */
export function normalizeAudioMimeType(rawMime: string): string | null {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!base) return 'audio/webm';

  if (base === 'audio/mp4' || base === 'audio/x-m4a') return 'audio/m4a';
  if (base === 'video/webm') return 'audio/webm';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';

  if (SUPPORTED_GEMINI_AUDIO_MIMES.has(base)) {
    return base;
  }

  return null;
}

export interface VoiceEditProposal {
  transcript: string;
  changeSummary: string;
  noteToAppend: string;
  baseServings: number;
  prepTime: string;
  cookTime: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutritionProfile?: NutritionProfile;
}

export interface VoiceNewRecipeDraft {
  transcript: string;
  title: string;
  region: string;
  flavor_profile: string;
  why_to_try: string;
  base_servings: number;
  prep_time: string;
  cook_time: string;
  custom_notes: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutrition_profile?: NutritionProfile;
}

export interface StoredVoiceEditDraft {
  base_servings: number;
  prep_time: string;
  cook_time: string;
  custom_notes: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutrition_profile?: NutritionProfile;
  transcript: string;
  changeSummary: string;
}
