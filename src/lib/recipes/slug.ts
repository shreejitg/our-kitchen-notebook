import type { SupabaseClient } from '@supabase/supabase-js';

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return base || 'recipe';
}

export async function ensureUniqueSlug(
  supabase: SupabaseClient,
  title: string,
  excludeId?: string
): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  let counter = 2;

  while (counter < 100) {
    let query = supabase.from('recipes').select('id').eq('slug', candidate).limit(1);
    if (excludeId) {
      query = query.neq('id', excludeId);
    }
    const { data, error } = await query;
    if (error) {
      // If lookup fails unexpectedly, fall back to a short random suffix
      return `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }
    if (!data || data.length === 0) {
      return candidate;
    }
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return `${base}-${Date.now().toString(36)}`;
}
