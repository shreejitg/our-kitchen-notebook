import { z } from 'zod';

export const SourceTypeSchema = z.enum(['website', 'video', 'manual']);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const RecipeStatusSchema = z.enum(['tried', 'planned', 'candidate', 'archived']);
export type RecipeStatus = z.infer<typeof RecipeStatusSchema>;

export const NutritionProfileSchema = z.object({
  primary_protein: z.string().trim().optional().default(''),
  highlights: z.array(z.string().trim()).optional().default([]),
  dietary_tags: z.array(z.string().trim()).optional().default([]),
});
export type NutritionProfile = z.infer<typeof NutritionProfileSchema>;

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
  status?: RecipeStatus;
  nutrition_profile?: NutritionProfile;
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
  nutrition_profile: NutritionProfileSchema.optional(),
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
  nutrition_profile: NutritionProfileSchema.optional(),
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

// ---------------------------------------------------------------------------
// Phase 2: Weekly Planner, Ratings, Temporal Taste Profile, Pantry & Groceries
// ---------------------------------------------------------------------------

export interface IngredientCooldown {
  ingredient: string;
  reason: string;
  muted_until: string; // YYYY-MM-DD
  rejections: number;
}

export interface TasteProfile {
  id: string;
  dietary_rules: string;
  nutrition_priorities: string;
  learned_summary: string;
  ingredient_cooldowns: IngredientCooldown[];
  updated_at: string;
}

export type EditorRole = 'owner' | 'partner' | 'member';

export interface AllowedEditor {
  email: string;
  label: string | null;
  role: EditorRole;
  receive_friday_picks: boolean;
  receive_friday_cc: boolean;
  receive_sunday_cart: boolean;
  created_at?: string;
}

export const SpiceLevelSchema = z.enum(['too_mild', 'just_right', 'too_spicy']);
export type SpiceLevel = z.infer<typeof SpiceLevelSchema>;

export interface RecipeRating {
  id: string;
  recipe_id: string;
  rated_by_email: string;
  rating: number;
  spice_level: SpiceLevel;
  would_make_again: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export const RatingUpsertSchema = z.object({
  recipe_id: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  spice_level: SpiceLevelSchema.default('just_right'),
  would_make_again: z.boolean().default(true),
  notes: z.string().trim().max(2000).optional().default(''),
  publish_to_cookbook: z.boolean().optional(),
  plan_item_id: z.string().uuid().optional(),
});

export type SlotType = 'familiar' | 'adjacent' | 'discovery' | 'user_added' | 'cookbook';
export type SelectionStatus = 'recommended' | 'selected' | 'rejected' | 'cooked';

export interface WeeklyPlan {
  id: string;
  week_start: string; // YYYY-MM-DD (Sunday of target week)
  status: 'draft' | 'open' | 'staged' | 'completed';
  email_sent_at: string | null;
  staged_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WeeklyPlanItem {
  id: string;
  plan_id: string;
  recipe_id: string;
  slot_type: SlotType;
  selection_status: SelectionStatus;
  target_servings: number;
  appeal_reason: string;
  whats_new: string;
  rejection_reason: string | null;
  decided_by_email: string | null;
  decided_at: string | null;
  created_at: string;
  recipe?: Recipe;
}

export interface PantryItem {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  in_stock: boolean;
  is_bulk_staple: boolean;
  last_ordered_at: string | null;
  updated_by_email: string | null;
  updated_at: string;
}

export const PantryCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  aliases: z.array(z.string().trim().min(1)).optional().default([]),
  category: z.string().trim().min(1).max(80).optional().default('Pantry & Oils'),
  in_stock: z.boolean().optional().default(true),
  is_bulk_staple: z.boolean().optional().default(true),
  last_ordered_at: z.string().trim().nullable().optional(),
});

export const PantryPatchSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  aliases: z.array(z.string().trim().min(1)).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  in_stock: z.boolean().optional(),
  is_bulk_staple: z.boolean().optional(),
  last_ordered_at: z.string().trim().nullable().optional(),
});

export interface GroceryItem {
  name: string;
  qty_display: string;
  category: string;
  from_recipes: string[];
  checked: boolean;
  pantry_item_id?: string | null;
}

export interface SkippedPantryItem {
  ingredient: string;
  matched_pantry_name: string;
  pantry_item_id: string;
  from_recipes: string[];
}

export interface GroceryList {
  id: string;
  plan_id: string;
  store_name: string;
  items: GroceryItem[];
  skipped_pantry_items: SkippedPantryItem[];
  email_text: string;
  ordered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EditorNotification {
  id: string;
  kind: 'friday_picks' | 'pantry_check' | 'unrated_meals' | 'grocery_ready';
  title: string;
  description: string;
  href: string;
}

export interface CravingIdea {
  title: string;
  source_url: string;
  source_type: SourceType;
  source_domain?: string;
  rating_value?: number | null;
  rating_count?: number | null;
  region: string;
  flavor_profile: string;
  why_to_try: string;
  appeal_reason: string;
  whats_new: string;
  prep_time: string;
  cook_time: string;
  primary_protein: string;
  nutrition_highlights: string[];
}
