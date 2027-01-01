import { NextResponse } from 'next/server';
import {
  SyncPayloadSchema,
  type SourceType,
  type SyncItemResult,
  type SyncSummary,
} from '@/types/recipe';
import { requireMutationAuth } from '@/lib/auth/guard';
import { detectSourceType, parseAutomationDocMarkdown } from '@/lib/sync/doc-parser';
import {
  computeDocSyncHash,
  extractStructuredRecipe,
  isGeminiConfigured,
  testGeminiConnection,
} from '@/lib/extractor/gemini-extractor';
import { getGeminiModel } from '@/lib/supabase/config';
import {
  findExistingRecipeForSync,
  replaceKitchenTips,
  upsertSyncedRecipe,
} from '@/lib/recipes/service';

export const maxDuration = 60;

/**
 * Authenticated Gemini health check endpoint (Bearer SYNC_API_KEY or allowlisted session).
 */
export async function GET(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const gemini = await testGeminiConnection();
  return NextResponse.json({
    ok: gemini.ok,
    actor: auth.actor,
    gemini,
  });
}

interface NormalizedSyncCandidate {
  title: string;
  sourceUrl: string | null;
  sourceLabel: string | null;
  sourceType: SourceType;
  flavorProfile: string;
  region: string;
  whyToTry: string;
  notes: string;
  providedBaseServings?: number;
  providedPrepTime?: string;
  providedCookTime?: string;
  providedIngredients?: SyncRecipeCandidateIngredients;
  providedSteps?: SyncRecipeCandidateSteps;
}

type SyncRecipeCandidateIngredients = Array<{
  qty: number | null;
  unit: string;
  item: string;
  section?: string | null;
  modification?: string | null;
}>;

type SyncRecipeCandidateSteps = Array<{
  text: string;
  modification?: string | null;
}>;

export async function POST(request: Request) {
  const auth = await requireMutationAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = SyncPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid sync payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const force = parsed.data.force ?? false;
    let totalParsed = 0;
    let tips: string[] = [];
    let candidates: NormalizedSyncCandidate[] = [];

    if ('markdown' in parsed.data) {
      const doc = parseAutomationDocMarkdown(parsed.data.markdown);
      totalParsed = doc.rows.length;
      tips = doc.tips;
      candidates = doc.triedRows.map((row) => ({
        title: row.title,
        sourceUrl: row.sourceUrl,
        sourceLabel: row.sourceLabel,
        sourceType: row.sourceType,
        flavorProfile: row.flavorProfile,
        region: row.region,
        whyToTry: row.whyToTry,
        notes: row.notes,
      }));
    } else {
      totalParsed = parsed.data.recipes.length;
      tips = parsed.data.tips ?? [];
      candidates = parsed.data.recipes
        .filter((r) => r.tried)
        .map((r) => ({
          title: r.title,
          sourceUrl: r.source_url ?? null,
          sourceLabel: r.source_label ?? null,
          sourceType: r.source_type ?? detectSourceType(r.source_url ?? null, r.source_label ?? null),
          flavorProfile: r.flavor_profile,
          region: r.region,
          whyToTry: r.why_to_try,
          notes: r.notes,
          providedBaseServings: r.base_servings,
          providedPrepTime: r.prep_time,
          providedCookTime: r.cook_time,
          providedIngredients: r.ingredients,
          providedSteps: r.steps,
        }));
    }

    const summary: SyncSummary = {
      totalParsed,
      triedCount: candidates.length,
      created: 0,
      updated: 0,
      notesUpdated: 0,
      skipped: 0,
      failed: 0,
      tipsSynced: 0,
      geminiConfigured: isGeminiConfigured(),
      geminiModel: getGeminiModel(),
      results: [],
    };

    for (const candidate of candidates) {
      try {
        const hash = computeDocSyncHash({
          sourceUrl: candidate.sourceUrl,
          sourceLabel: candidate.sourceLabel,
          docNotes: candidate.notes,
        });

        const existing = await findExistingRecipeForSync(auth.supabase, {
          docTitle: candidate.title,
          sourceUrl: candidate.sourceUrl,
          sourceLabel: candidate.sourceLabel,
        });

        // Skip re-extracting unchanged tried recipes (fast & cheap on Sunday runs)
        if (existing && !force && existing.doc_sync_hash === hash) {
          summary.skipped += 1;
          summary.results.push({
            title: candidate.title,
            id: existing.id,
            slug: existing.slug,
            action: 'skipped',
            message: 'Unchanged since last sync',
          });
          continue;
        }

        let baseServings = candidate.providedBaseServings ?? 4;
        let prepTime = candidate.providedPrepTime ?? '';
        let cookTime = candidate.providedCookTime ?? '';
        let ingredients = candidate.providedIngredients ?? [];
        let steps = candidate.providedSteps ?? [];
        let extractionMethod: SyncItemResult['extractionMethod'] = 'provided';
        let extractionWarning: string | undefined;

        if (!candidate.providedIngredients || !candidate.providedSteps) {
          const extracted = await extractStructuredRecipe({
            title: candidate.title,
            sourceUrl: candidate.sourceUrl,
            sourceLabel: candidate.sourceLabel,
            sourceType: candidate.sourceType,
            docNotes: candidate.notes,
          });
          baseServings = extracted.baseServings;
          prepTime = extracted.prepTime;
          cookTime = extracted.cookTime;
          ingredients = extracted.ingredients;
          steps = extracted.steps;
          extractionMethod = extracted.method;
          extractionWarning = extracted.warning;
        }

        const { recipe, action } = await upsertSyncedRecipe(
          auth.supabase,
          existing,
          {
            docTitle: candidate.title,
            sourceUrl: candidate.sourceUrl,
            sourceLabel: candidate.sourceLabel,
            sourceType: candidate.sourceType,
            flavorProfile: candidate.flavorProfile,
            region: candidate.region,
            whyToTry: candidate.whyToTry,
            docNotes: candidate.notes,
            docSyncHash: hash,
            baseServings,
            prepTime,
            cookTime,
            ingredients,
            steps,
          },
          { force }
        );

        if (action === 'created') summary.created += 1;
        else if (action === 'updated') summary.updated += 1;
        else summary.notesUpdated += 1;

        summary.results.push({
          title: candidate.title,
          id: recipe.id,
          slug: recipe.slug,
          action,
          extractionMethod,
          ...(extractionWarning ? { warning: extractionWarning } : {}),
        });
      } catch (err) {
        summary.failed += 1;
        summary.results.push({
          title: candidate.title,
          action: 'failed',
          message: err instanceof Error ? err.message : 'Sync failed for recipe',
        });
      }
    }

    if (tips.length > 0) {
      summary.tipsSynced = await replaceKitchenTips(auth.supabase, tips);
    }

    return NextResponse.json({
      ok: true,
      actor: auth.actor,
      summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
