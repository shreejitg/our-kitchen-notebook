import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Ingredient,
  KitchenTip,
  NutritionProfile,
  Recipe,
  RecipeCreateInput,
  RecipePatchInput,
  RecipeStatus,
  RecipeStep,
  SourceType,
} from '@/types/recipe';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DEMO_RECIPES, DEMO_TIPS } from './demo-data';
import { filterRecipes } from './search';
import { ensureUniqueSlug } from './slug';
import { normalizeRegionTag } from './regions';

export interface ListRecipesResult {
  recipes: Recipe[];
  mode: 'supabase' | 'demo';
}

export async function listRecipes(options?: {
  q?: string | null;
  region?: string | null;
  statuses?: RecipeStatus[];
  supabase?: SupabaseClient;
}): Promise<ListRecipesResult> {
  const targetStatuses: RecipeStatus[] = options?.statuses ?? ['tried'];

  if (!isSupabaseConfigured()) {
    const byStatus = DEMO_RECIPES.filter((r) =>
      targetStatuses.includes(r.status ?? 'tried')
    );
    return {
      recipes: filterRecipes(byStatus, options?.q, options?.region),
      mode: 'demo',
    };
  }

  const supabase = options?.supabase ?? (await createSupabaseServerClient());
  let query = supabase
    .from('recipes')
    .select('*')
    .order('updated_at', { ascending: false });

  if (targetStatuses.length > 0) {
    query = query.in('status', targetStatuses);
  }

  const { data, error } = await query;

  if (error) {
    // Graceful fallback if migration 002 hasn't been run yet
    if (error.message.includes('status') && error.message.includes('column')) {
      const retry = await supabase
        .from('recipes')
        .select('*')
        .order('updated_at', { ascending: false });
      if (retry.error) {
        throw new Error(`Failed to load recipes: ${retry.error.message}`);
      }
      return {
        recipes: filterRecipes((retry.data ?? []) as Recipe[], options?.q, options?.region),
        mode: 'supabase',
      };
    }
    throw new Error(`Failed to load recipes: ${error.message}`);
  }

  const all = (data ?? []) as Recipe[];
  return {
    recipes: filterRecipes(all, options?.q, options?.region),
    mode: 'supabase',
  };
}

export async function getRecipeById(
  id: string,
  supabase?: SupabaseClient
): Promise<Recipe | null> {
  if (!isSupabaseConfigured()) {
    return DEMO_RECIPES.find((r) => r.id === id) ?? null;
  }

  const client = supabase ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from('recipes')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load recipe by id: ${error.message}`);
  }
  return (data as Recipe | null) ?? null;
}

export async function getRecipeBySlug(
  slug: string,
  supabase?: SupabaseClient
): Promise<Recipe | null> {
  if (!isSupabaseConfigured()) {
    return DEMO_RECIPES.find((r) => r.slug === slug) ?? null;
  }

  const client = supabase ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from('recipes')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load recipe by slug: ${error.message}`);
  }
  return (data as Recipe | null) ?? null;
}

export async function createRecipe(
  supabase: SupabaseClient,
  input: RecipeCreateInput
): Promise<Recipe> {
  const slug = await ensureUniqueSlug(supabase, input.title);

  const { data, error } = await supabase
    .from('recipes')
    .insert({
      slug,
      title: input.title,
      doc_title: null,
      source_url: input.source_url ?? null,
      source_label: input.source_label ?? null,
      source_type: input.source_type ?? 'manual',
      flavor_profile: input.flavor_profile ?? '',
      region: normalizeRegionTag(input.region),
      why_to_try: input.why_to_try ?? '',
      base_servings: input.base_servings ?? 4,
      prep_time: input.prep_time ?? '',
      cook_time: input.cook_time ?? '',
      ingredients: input.ingredients ?? [],
      steps: input.steps ?? [],
      ...(input.nutrition_profile ? { nutrition_profile: input.nutrition_profile } : {}),
      doc_notes: input.doc_notes ?? '',
      custom_notes: input.custom_notes ?? '',
      is_manually_edited: true,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Failed to create recipe: ${error.message}`);
  }
  return data as Recipe;
}

/**
 * Updates a recipe by its immutable UUID `id`.
 * Keeps `slug` unchanged by default so shared browser bookmarks never break.
 */
export async function updateRecipeById(
  supabase: SupabaseClient,
  id: string,
  patch: RecipePatchInput
): Promise<Recipe | null> {
  const updatePayload: Record<string, unknown> = {};

  if (patch.title !== undefined) updatePayload.title = patch.title;
  if (patch.source_url !== undefined) updatePayload.source_url = patch.source_url;
  if (patch.source_label !== undefined) updatePayload.source_label = patch.source_label;
  if (patch.source_type !== undefined) updatePayload.source_type = patch.source_type;
  if (patch.flavor_profile !== undefined) updatePayload.flavor_profile = patch.flavor_profile;
  if (patch.region !== undefined) updatePayload.region = normalizeRegionTag(patch.region);
  if (patch.why_to_try !== undefined) updatePayload.why_to_try = patch.why_to_try;
  if (patch.base_servings !== undefined) updatePayload.base_servings = patch.base_servings;
  if (patch.prep_time !== undefined) updatePayload.prep_time = patch.prep_time;
  if (patch.cook_time !== undefined) updatePayload.cook_time = patch.cook_time;
  if (patch.ingredients !== undefined) updatePayload.ingredients = patch.ingredients;
  if (patch.steps !== undefined) updatePayload.steps = patch.steps;
  if (patch.nutrition_profile !== undefined) updatePayload.nutrition_profile = patch.nutrition_profile;
  if (patch.doc_notes !== undefined) updatePayload.doc_notes = patch.doc_notes;
  if (patch.custom_notes !== undefined) updatePayload.custom_notes = patch.custom_notes;

  // Mark as manually edited when modified through the editor API (unless explicitly cleared)
  updatePayload.is_manually_edited = patch.is_manually_edited ?? true;

  const { data, error } = await supabase
    .from('recipes')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update recipe: ${error.message}`);
  }
  return (data as Recipe | null) ?? null;
}

export async function deleteRecipeById(
  supabase: SupabaseClient,
  id: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('recipes')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to delete recipe: ${error.message}`);
  }
  return Boolean(data?.id);
}

/**
 * Resilient sync deduplication matching order:
 *   1. Exact case-insensitive match on `doc_title` (survives web title renames)
 *   2. Exact match on `(source_url, source_label)` pair (handles duplicate YouTube URLs
 *      like `zWB3oTcI8QM` with `Video (2:32)` vs `Video (10:24)`)
 */
export async function findExistingRecipeForSync(
  supabase: SupabaseClient,
  params: {
    docTitle: string;
    sourceUrl: string | null;
    sourceLabel: string | null;
  }
): Promise<Recipe | null> {
  const normalizedTitle = params.docTitle.trim();

  if (normalizedTitle) {
    const { data, error } = await supabase
      .from('recipes')
      .select('*')
      .ilike('doc_title', normalizedTitle)
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return data as Recipe;
    }
  }

  if (params.sourceUrl && params.sourceLabel) {
    const { data, error } = await supabase
      .from('recipes')
      .select('*')
      .eq('source_url', params.sourceUrl)
      .eq('source_label', params.sourceLabel)
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return data as Recipe;
    }
  }

  return null;
}

export interface UpsertSyncedRecipeInput {
  docTitle: string;
  sourceUrl: string | null;
  sourceLabel: string | null;
  sourceType: SourceType;
  flavorProfile: string;
  region: string;
  whyToTry: string;
  docNotes: string;
  docSyncHash: string;
  baseServings: number;
  prepTime: string;
  cookTime: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  nutritionProfile?: NutritionProfile;
}

export async function upsertSyncedRecipe(
  supabase: SupabaseClient,
  existing: Recipe | null,
  incoming: UpsertSyncedRecipeInput,
  options?: { force?: boolean }
): Promise<{ recipe: Recipe; action: 'created' | 'updated' | 'notes_updated' }> {
  const now = new Date().toISOString();

  if (!existing) {
    const slug = await ensureUniqueSlug(supabase, incoming.docTitle);
    const { data, error } = await supabase
      .from('recipes')
      .insert({
        slug,
        title: incoming.docTitle,
        doc_title: incoming.docTitle,
        source_url: incoming.sourceUrl,
        source_label: incoming.sourceLabel,
        source_type: incoming.sourceType,
        flavor_profile: incoming.flavorProfile,
        region: normalizeRegionTag(incoming.region),
        why_to_try: incoming.whyToTry,
        base_servings: incoming.baseServings,
        prep_time: incoming.prepTime,
        cook_time: incoming.cookTime,
        ingredients: incoming.ingredients,
        steps: incoming.steps,
        doc_notes: incoming.docNotes,
        custom_notes: '',
        doc_sync_hash: incoming.docSyncHash,
        is_manually_edited: false,
        last_synced_at: now,
      })
      .select('*')
      .single();

    if (error) {
      throw new Error(`Failed to insert synced recipe "${incoming.docTitle}": ${error.message}`);
    }
    return { recipe: data as Recipe, action: 'created' };
  }

  // Respect manual website edits: update doc metadata/notes without overwriting
  // user-curated title, ingredients, or steps (unless force=true).
  if (existing.is_manually_edited && !options?.force) {
    const { data, error } = await supabase
      .from('recipes')
      .update({
        doc_title: incoming.docTitle,
        doc_notes: incoming.docNotes,
        doc_sync_hash: incoming.docSyncHash,
        last_synced_at: now,
      })
      .eq('id', existing.id)
      .select('*')
      .single();

    if (error) {
      throw new Error(`Failed to update doc notes for "${incoming.docTitle}": ${error.message}`);
    }
    return { recipe: data as Recipe, action: 'notes_updated' };
  }

  const { data, error } = await supabase
    .from('recipes')
    .update({
      doc_title: incoming.docTitle,
      source_url: incoming.sourceUrl,
      source_label: incoming.sourceLabel,
      source_type: incoming.sourceType,
      flavor_profile: incoming.flavorProfile,
      region: normalizeRegionTag(incoming.region),
      why_to_try: incoming.whyToTry,
      base_servings: incoming.baseServings,
      prep_time: incoming.prepTime,
      cook_time: incoming.cookTime,
      ingredients: incoming.ingredients,
      steps: incoming.steps,
      doc_notes: incoming.docNotes,
      doc_sync_hash: incoming.docSyncHash,
      last_synced_at: now,
    })
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Failed to update synced recipe "${incoming.docTitle}": ${error.message}`);
  }
  return { recipe: data as Recipe, action: 'updated' };
}

export async function listKitchenTips(supabase?: SupabaseClient): Promise<KitchenTip[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_TIPS;
  }

  try {
    const client = supabase ?? (await createSupabaseServerClient());
    const { data, error } = await client
      .from('kitchen_tips')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) return [];
    return (data ?? []) as KitchenTip[];
  } catch {
    return [];
  }
}

export async function replaceKitchenTips(
  supabase: SupabaseClient,
  tips: string[]
): Promise<number> {
  const cleaned = tips.map((t) => t.trim()).filter(Boolean);
  if (cleaned.length === 0) return 0;

  const { error: deleteError } = await supabase
    .from('kitchen_tips')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');

  if (deleteError) {
    throw new Error(`Failed to clear kitchen tips: ${deleteError.message}`);
  }

  const rows = cleaned.map((content, index) => ({
    content,
    sort_order: index,
    updated_at: new Date().toISOString(),
  }));

  const { error: insertError } = await supabase.from('kitchen_tips').insert(rows);
  if (insertError) {
    throw new Error(`Failed to insert kitchen tips: ${insertError.message}`);
  }

  return rows.length;
}
