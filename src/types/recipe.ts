import { z } from 'zod';

export const SourceTypeSchema = z.enum(['website', 'video', 'manual']);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const IngredientSchema = z.object({
  qty: z.number().finite().positive().nullable().default(null),
  unit: z.string().trim().default(''),
  item: z.string().trim().min(1, 'Ingredient name is required'),
  section: z.string().trim().nullable().optional(),
  modification: z.string().trim().nullable().optional(),
});
export type Ingredient = z.infer<typeof IngredientSchema>;

export const RecipeStepSchema = z.object({
  text: z.string().trim().min(1, 'Step text is required'),
  modification: z.string().trim().nullable().optional(),
});
export type RecipeStep = z.infer<typeof RecipeStepSchema>;

export interface Recipe {
  id: string;
  slug: string;
  title: string;
  doc_title: string | null;
  source_url: string | null;
  source_label: string | null;
  source_type: SourceType;
  flavor_profile: string;
  region: string;
  why_to_try: string;
  base_servings: number;
  prep_time: string;
  cook_time: string;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  doc_notes: string;
  custom_notes: string;
  doc_sync_hash: string | null;
  is_manually_edited: boolean;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KitchenTip {
  id: string;
  content: string;
  sort_order: number;
  updated_at: string;
}

const optionalUrl = z
  .string()
  .trim()
  .transform((val) => (val === '' ? null : val))
  .refine(
    (val) => {
      if (val === null) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid http(s) URL' }
  )
  .nullable()
  .optional();

export const RecipeCreateSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  source_url: optionalUrl,
  source_label: z.string().trim().nullable().optional(),
  source_type: SourceTypeSchema.optional().default('manual'),
  flavor_profile: z.string().trim().max(500).optional().default(''),
  region: z.string().trim().max(120).optional().default(''),
  why_to_try: z.string().trim().max(1000).optional().default(''),
  base_servings: z.coerce.number().int().min(1).max(100).optional().default(4),
  prep_time: z.string().trim().max(80).optional().default(''),
  cook_time: z.string().trim().max(80).optional().default(''),
  ingredients: z.array(IngredientSchema).optional().default([]),
  steps: z.array(RecipeStepSchema).optional().default([]),
  doc_notes: z.string().trim().max(5000).optional().default(''),
  custom_notes: z.string().trim().max(5000).optional().default(''),
});
export type RecipeCreateInput = z.infer<typeof RecipeCreateSchema>;

export const RecipePatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  source_url: optionalUrl,
  source_label: z.string().trim().nullable().optional(),
  source_type: SourceTypeSchema.optional(),
  flavor_profile: z.string().trim().max(500).optional(),
  region: z.string().trim().max(120).optional(),
  why_to_try: z.string().trim().max(1000).optional(),
  base_servings: z.coerce.number().int().min(1).max(100).optional(),
  prep_time: z.string().trim().max(80).optional(),
  cook_time: z.string().trim().max(80).optional(),
  ingredients: z.array(IngredientSchema).optional(),
  steps: z.array(RecipeStepSchema).optional(),
  doc_notes: z.string().trim().max(5000).optional(),
  custom_notes: z.string().trim().max(5000).optional(),
  is_manually_edited: z.boolean().optional(),
});
export type RecipePatchInput = z.infer<typeof RecipePatchSchema>;

export const SyncRecipeItemSchema = z.object({
  title: z.string().trim().min(1),
  source_url: optionalUrl,
  source_label: z.string().trim().nullable().optional(),
  source_type: SourceTypeSchema.optional(),
  flavor_profile: z.string().trim().optional().default(''),
  region: z.string().trim().optional().default(''),
  why_to_try: z.string().trim().optional().default(''),
  tried: z.boolean(),
  notes: z.string().trim().optional().default(''),
  base_servings: z.coerce.number().int().min(1).max(100).optional(),
  prep_time: z.string().trim().optional(),
  cook_time: z.string().trim().optional(),
  ingredients: z.array(IngredientSchema).optional(),
  steps: z.array(RecipeStepSchema).optional(),
});
export type SyncRecipeItem = z.infer<typeof SyncRecipeItemSchema>;

export const SyncPayloadSchema = z.union([
  z.object({
    markdown: z.string().min(1, 'Markdown content is required'),
    source: z.string().optional(),
    force: z.boolean().optional().default(false),
  }),
  z.object({
    recipes: z.array(SyncRecipeItemSchema),
    tips: z.array(z.string().trim().min(1)).optional(),
    source: z.string().optional(),
    force: z.boolean().optional().default(false),
  }),
]);
export type SyncPayload = z.infer<typeof SyncPayloadSchema>;

export interface SyncItemResult {
  title: string;
  id?: string;
  slug?: string;
  action: 'created' | 'updated' | 'notes_updated' | 'skipped' | 'failed';
  extractionMethod?: 'jsonld+gemini' | 'html+gemini' | 'jsonld' | 'video+gemini' | 'notes+gemini' | 'notes' | 'provided';
  message?: string;
  warning?: string;
}

export interface SyncSummary {
  totalParsed: number;
  triedCount: number;
  created: number;
  updated: number;
  notesUpdated: number;
  skipped: number;
  failed: number;
  tipsSynced: number;
  geminiConfigured?: boolean;
  geminiModel?: string;
  results: SyncItemResult[];
}
