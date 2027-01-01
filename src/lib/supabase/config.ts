export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anonKey &&
      !url.includes('YOUR_PROJECT_REF') &&
      anonKey !== 'your-supabase-anon-key'
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    isSupabaseConfigured() &&
      serviceKey &&
      serviceKey !== 'your-supabase-service-role-key'
  );
}

export function getEnvAllowedEditorEmails(): string[] {
  const raw = process.env.ALLOWED_EDITOR_EMAILS || '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

const RETIRED_GEMINI_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.0-flash']);
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function getGeminiModel(): string {
  const configured = (process.env.GEMINI_MODEL || '').trim();
  if (!configured || RETIRED_GEMINI_MODELS.has(configured)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return configured;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
