'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Mic, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import type { NutritionProfile, Recipe, SourceType } from '@/types/recipe';
import {
  VOICE_EDIT_DRAFT_STORAGE_PREFIX,
  type StoredVoiceEditDraft,
  type VoiceNewRecipeDraft,
} from '@/lib/recipes/voice';
import {
  buildRegionPath,
  INDIA_SUBREGIONS,
  OTHER_COUNTRIES,
  parseRegionHierarchy,
} from '@/lib/recipes/regions';
import { VoiceRecorderButton } from './VoiceRecorderButton';

interface IngredientDraft {
  qty: string;
  unit: string;
  item: string;
}

interface StepDraft {
  text: string;
}

interface RecipeEditorFormProps {
  mode: 'create' | 'edit';
  initialRecipe?: Recipe;
}

export function RecipeEditorForm({ mode, initialRecipe }: RecipeEditorFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initialRecipe?.title || '');
  const [region, setRegion] = useState(initialRecipe?.region || '');
  const [customCountryMode, setCustomCountryMode] = useState(() => {
    const parsed = parseRegionHierarchy(initialRecipe?.region);
    return Boolean(
      parsed.country &&
        parsed.country !== 'India' &&
        !OTHER_COUNTRIES.includes(parsed.country)
    );
  });
  const [flavorProfile, setFlavorProfile] = useState(initialRecipe?.flavor_profile || '');
  const [whyToTry, setWhyToTry] = useState(initialRecipe?.why_to_try || '');
  const [sourceUrl, setSourceUrl] = useState(initialRecipe?.source_url || '');
  const [sourceLabel, setSourceLabel] = useState(initialRecipe?.source_label || '');
  const [sourceType, setSourceType] = useState<SourceType>(
    initialRecipe?.source_type || 'manual'
  );
  const [baseServings, setBaseServings] = useState(
    String(initialRecipe?.base_servings || 4)
  );
  const [prepTime, setPrepTime] = useState(initialRecipe?.prep_time || '');
  const [cookTime, setCookTime] = useState(initialRecipe?.cook_time || '');
  const [docNotes, setDocNotes] = useState(initialRecipe?.doc_notes || '');
  const [customNotes, setCustomNotes] = useState(initialRecipe?.custom_notes || '');
  const [nutritionProfile, setNutritionProfile] = useState<NutritionProfile | undefined>(
    initialRecipe?.nutrition_profile
  );

  // Voice dictation & raw text formatting (create mode) + voice draft hydration (edit mode)
  const [voiceProcessing, setVoiceProcessing] = useState(false);
  const [textProcessing, setTextProcessing] = useState(false);
  const [rawRecipeText, setRawRecipeText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceDraftBanner, setVoiceDraftBanner] = useState<{
    changeSummary: string;
    transcript: string;
  } | null>(null);

  const [ingredients, setIngredients] = useState<IngredientDraft[]>(() =>
    initialRecipe?.ingredients?.length
      ? initialRecipe.ingredients.map((i) => ({
          qty: i.qty !== null && i.qty !== undefined ? String(i.qty) : '',
          unit: i.unit || '',
          item: i.item || '',
        }))
      : [{ qty: '', unit: '', item: '' }]
  );

  const [steps, setSteps] = useState<StepDraft[]>(() =>
    initialRecipe?.steps?.length
      ? initialRecipe.steps.map((s) => ({
          text: s.text || '',
        }))
      : [{ text: '' }]
  );

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'edit' || !initialRecipe) return;
    const key = VOICE_EDIT_DRAFT_STORAGE_PREFIX + initialRecipe.id;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const draft = JSON.parse(raw) as StoredVoiceEditDraft;
      sessionStorage.removeItem(key);

      if (draft.base_servings) setBaseServings(String(draft.base_servings));
      if (typeof draft.prep_time === 'string') setPrepTime(draft.prep_time);
      if (typeof draft.cook_time === 'string') setCookTime(draft.cook_time);
      if (typeof draft.custom_notes === 'string') setCustomNotes(draft.custom_notes);
      if (draft.nutrition_profile) setNutritionProfile(draft.nutrition_profile);
      if (Array.isArray(draft.ingredients) && draft.ingredients.length > 0) {
        setIngredients(
          draft.ingredients.map((i) => ({
            qty: i.qty !== null && i.qty !== undefined ? String(i.qty) : '',
            unit: i.unit || '',
            item: i.item || '',
          }))
        );
      }
      if (Array.isArray(draft.steps) && draft.steps.length > 0) {
        setSteps(draft.steps.map((s) => ({ text: s.text || '' })));
      }
      setVoiceDraftBanner({
        changeSummary: draft.changeSummary || 'Applied your voice modification draft.',
        transcript: draft.transcript || '',
      });
    } catch {
      // Ignore invalid or inaccessible sessionStorage
    }
  }, [mode, initialRecipe]);

  function revertToSavedRecipe() {
    if (!initialRecipe) return;
    setBaseServings(String(initialRecipe.base_servings || 4));
    setPrepTime(initialRecipe.prep_time || '');
    setCookTime(initialRecipe.cook_time || '');
    setCustomNotes(initialRecipe.custom_notes || '');
    setNutritionProfile(initialRecipe.nutrition_profile);
    setIngredients(
      initialRecipe.ingredients?.length
        ? initialRecipe.ingredients.map((i) => ({
            qty: i.qty !== null && i.qty !== undefined ? String(i.qty) : '',
            unit: i.unit || '',
            item: i.item || '',
          }))
        : [{ qty: '', unit: '', item: '' }]
    );
    setSteps(
      initialRecipe.steps?.length
        ? initialRecipe.steps.map((s) => ({ text: s.text || '' }))
        : [{ text: '' }]
    );
    setVoiceDraftBanner(null);
  }

  function applyVoiceNewDraft(draft: VoiceNewRecipeDraft, source: 'voice' | 'text') {
    if (draft.title) setTitle(draft.title);
    if (draft.region) {
      setRegion(draft.region);
      const parsed = parseRegionHierarchy(draft.region);
      setCustomCountryMode(
        Boolean(
          parsed.country &&
            parsed.country !== 'India' &&
            !OTHER_COUNTRIES.includes(parsed.country)
        )
      );
    }
    if (draft.flavor_profile) setFlavorProfile(draft.flavor_profile);
    if (draft.why_to_try) setWhyToTry(draft.why_to_try);
    if (draft.base_servings) setBaseServings(String(draft.base_servings));
    setPrepTime(draft.prep_time || '');
    setCookTime(draft.cook_time || '');
    setCustomNotes(draft.custom_notes || '');
    if (draft.nutrition_profile) setNutritionProfile(draft.nutrition_profile);
    if (Array.isArray(draft.ingredients) && draft.ingredients.length > 0) {
      setIngredients(
        draft.ingredients.map((i) => ({
          qty: i.qty !== null && i.qty !== undefined ? String(i.qty) : '',
          unit: i.unit || '',
          item: i.item || '',
        }))
      );
    }
    if (Array.isArray(draft.steps) && draft.steps.length > 0) {
      setSteps(draft.steps.map((s) => ({ text: s.text || '' })));
    }
    if (source === 'voice') {
      setVoiceTranscript(draft.transcript || '');
      setVoiceMsg(
        'Form filled from your recording — review or tweak any field below and click Create recipe.'
      );
    } else {
      setVoiceMsg(
        'Form formatted from your notes — review or tweak any field below and click Create recipe.'
      );
    }
  }

  async function requestVoiceDraft(formData: FormData, source: 'voice' | 'text') {
    if (source === 'voice') setVoiceProcessing(true);
    else setTextProcessing(true);
    setVoiceError(null);
    setVoiceMsg(null);
    try {
      const res = await fetch('/api/recipes/voice-draft', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setVoiceError(
          data.error ||
            (source === 'voice'
              ? 'Could not process voice dictation.'
              : 'Could not format recipe notes.')
        );
      } else {
        applyVoiceNewDraft(data.draft as VoiceNewRecipeDraft, source);
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      if (source === 'voice') setVoiceProcessing(false);
      else setTextProcessing(false);
    }
  }

  async function handleVoiceDraftAudio(blob: Blob, mimeType: string) {
    const formData = new FormData();
    const ext = mimeType.includes('mp4') || mimeType.includes('m4a')
      ? 'm4a'
      : mimeType.includes('ogg')
        ? 'ogg'
        : mimeType.includes('wav')
          ? 'wav'
          : 'webm';
    formData.append('audio', blob, `new-recipe.${ext}`);
    await requestVoiceDraft(formData, 'voice');
  }

  async function handleRefillFromTranscript() {
    if (!voiceTranscript.trim()) return;
    const formData = new FormData();
    formData.append('transcript', voiceTranscript.trim());
    await requestVoiceDraft(formData, 'voice');
  }

  async function handleFormatRawText() {
    if (!rawRecipeText.trim()) return;
    const formData = new FormData();
    formData.append('text', rawRecipeText.trim());
    await requestVoiceDraft(formData, 'text');
  }

  function updateIngredient(idx: number, field: keyof IngredientDraft, value: string) {
    setIngredients((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  }

  function updateStep(idx: number, field: keyof StepDraft, value: string) {
    setSteps((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const payload = {
      title: title.trim(),
      region: region.trim(),
      flavor_profile: flavorProfile.trim(),
      why_to_try: whyToTry.trim(),
      source_url: sourceUrl.trim() || null,
      source_label: sourceLabel.trim() || null,
      source_type: sourceType,
      base_servings: Math.max(1, Number(baseServings) || 4),
      prep_time: prepTime.trim(),
      cook_time: cookTime.trim(),
      doc_notes: docNotes.trim(),
      custom_notes: customNotes.trim(),
      ingredients: ingredients
        .filter((i) => i.item.trim().length > 0)
        .map((i) => {
          const num = i.qty.trim() ? Number(i.qty.trim()) : null;
          return {
            qty: num !== null && Number.isFinite(num) && num > 0 ? num : null,
            unit: i.unit.trim(),
            item: i.item.trim(),
            modification: null,
          };
        }),
      steps: steps
        .filter((s) => s.text.trim().length > 0)
        .map((s) => ({
          text: s.text.trim(),
          modification: null,
        })),
      ...(nutritionProfile ? { nutrition_profile: nutritionProfile } : {}),
    };

    try {
      // Mutate strictly by immutable UUID `id` on edit
      const url =
        mode === 'edit' && initialRecipe
          ? `/api/recipes/${initialRecipe.id}`
          : '/api/recipes';
      const method = mode === 'edit' ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save recipe.');
        setSaving(false);
        return;
      }

      const saved = data.recipe as Recipe;
      router.push(`/recipes/${saved.slug}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error saving recipe.');
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialRecipe) return;
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/recipes/${initialRecipe.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not delete recipe.');
        setDeleting(false);
        return;
      }
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error deleting recipe.');
      setDeleting(false);
    }
  }

  const backHref =
    mode === 'edit' && initialRecipe ? `/recipes/${initialRecipe.slug}` : '/';

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
          <h1 className="font-editorial text-3xl sm:text-4xl text-[var(--text)]">
            {mode === 'edit' ? 'Edit Recipe' : 'New Recipe'}
          </h1>
          {mode === 'edit' && initialRecipe && (
            <p className="text-xs text-[var(--muted)] font-mono">
              ID: {initialRecipe.id}
            </p>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {mode === 'edit' && voiceDraftBanner && (
        <section className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 px-5 py-4 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              <Sparkles className="w-3.5 h-3.5" />
              Loaded your voice-edited draft — tweak any field below and click Save changes.
            </p>
            <p className="text-sm text-[var(--text)]">{voiceDraftBanner.changeSummary}</p>
            {voiceDraftBanner.transcript && (
              <p className="text-xs text-[var(--muted)] italic">
                “{voiceDraftBanner.transcript}”
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={revertToSavedRecipe}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Revert to saved
          </button>
        </section>
      )}

      {mode === 'create' && (() => {
        const aiBusy = voiceProcessing || textProcessing;
        return (
          <section className="rounded-3xl border border-[var(--accent)]/30 bg-[var(--surface-subtle)] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl text-[var(--text)] inline-flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--accent)]" />
                Quick Fill with Gemini
              </h2>
              <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                Skip typing into every box — dictate your recipe or paste raw notes, and
                Gemini will populate the full form below.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Pane 1: Speak a Recipe */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[var(--text)] inline-flex items-center gap-2">
                    <Mic className="w-4 h-4 text-[var(--accent)]" />
                    Speak a Recipe
                  </h3>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    Talk through the dish, servings, ingredients, and steps out loud —
                    great while cooking.
                  </p>
                </div>

                <div className="space-y-3">
                  <VoiceRecorderButton
                    idleLabel="Start dictating"
                    processingLabel="Listening & filling form..."
                    stopLabel="Stop & Fill Form"
                    processing={voiceProcessing}
                    disabled={textProcessing}
                    variant="primary"
                    onAudioCaptured={handleVoiceDraftAudio}
                    onError={(msg) => setVoiceError(msg)}
                  />

                  {voiceTranscript && (
                    <div className="space-y-2 pt-3 border-t border-[var(--border)]">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        What Gemini heard
                      </label>
                      <textarea
                        rows={3}
                        value={voiceTranscript}
                        onChange={(e) => setVoiceTranscript(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={aiBusy || !voiceTranscript.trim()}
                          onClick={handleRefillFromTranscript}
                          className="px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
                        >
                          Re-fill from transcript
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Pane 2: Format Raw Notes */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[var(--text)] inline-flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                    Format Raw Notes
                  </h3>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    Paste rough notes, a message, or a full recipe blob — Gemini turns it
                    into clean ingredients and scaled steps.
                  </p>
                </div>

                <textarea
                  rows={4}
                  value={rawRecipeText}
                  onChange={(e) => setRawRecipeText(e.target.value)}
                  disabled={textProcessing}
                  placeholder={
                    "e.g., Amma's quick paneer bhurji for 3-4 servings. Heat 1 tbsp ghee, add jeera, 1 chopped onion, 1 tbsp ginger-garlic paste, 2 tomatoes, 1/2 tsp turmeric, 1/2 tsp red chili powder, crumble 200g paneer, finish with cilantro..."
                  }
                  className="w-full flex-1 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70 disabled:opacity-60"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={aiBusy || !rawRecipeText.trim()}
                    onClick={handleFormatRawText}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition cursor-pointer disabled:opacity-50"
                  >
                    {textProcessing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Formatting...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Format with Gemini</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {voiceError && (
              <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
                {voiceError}
              </div>
            )}

            {voiceMsg && (
              <p className="text-xs font-medium text-[var(--success)]">{voiceMsg}</p>
            )}
          </section>
        );
      })()}

      {/* Metadata */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <h2 className="font-editorial text-xl text-[var(--text)]">Details</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Recipe Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div className="sm:col-span-2 space-y-3">
            {(() => {
              const parsedRegion = parseRegionHierarchy(region);
              const selectedCountry = customCountryMode
                ? '__other__'
                : parsedRegion.country || '';
              const selectedSub =
                parsedRegion.country === 'India' ? parsedRegion.subregion || '' : '';
              const selectedState =
                parsedRegion.country === 'India' ? parsedRegion.state || '' : '';
              const availableStates = selectedSub
                ? INDIA_SUBREGIONS[selectedSub] || []
                : [];

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                        Country / Cuisine
                      </label>
                      <select
                        value={selectedCountry}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__other__') {
                            setCustomCountryMode(true);
                            if (
                              parsedRegion.country === 'India' ||
                              OTHER_COUNTRIES.includes(parsedRegion.country)
                            ) {
                              setRegion('');
                            }
                          } else {
                            setCustomCountryMode(false);
                            setRegion(val);
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                      >
                        <option value="">None specified</option>
                        <option value="India">India (granular regions)</option>
                        {OTHER_COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        <option value="__other__">Other country...</option>
                      </select>
                    </div>

                    {customCountryMode && (
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                          Custom Country
                        </label>
                        <input
                          type="text"
                          value={region}
                          onChange={(e) => setRegion(e.target.value)}
                          placeholder="e.g. Sri Lanka, Nepal, Morocco"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                        />
                      </div>
                    )}
                  </div>

                  {parsedRegion.country === 'India' && !customCountryMode && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-3 border-l-2 border-[var(--accent)]/40">
                      <div>
                        <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                          Indian Sub-Region
                        </label>
                        <select
                          value={selectedSub}
                          onChange={(e) =>
                            setRegion(buildRegionPath('India', e.target.value))
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                        >
                          <option value="">All / General India</option>
                          {Object.keys(INDIA_SUBREGIONS).map((sub) => (
                            <option key={sub} value={sub}>
                              {sub}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedSub && availableStates.length > 0 && (
                        <div>
                          <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                            State / Regional Style
                          </label>
                          <select
                            value={selectedState}
                            onChange={(e) =>
                              setRegion(
                                buildRegionPath('India', selectedSub, e.target.value)
                              )
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                          >
                            <option value="">General {selectedSub}</option>
                            {availableStates.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Base Servings
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={baseServings}
              onChange={(e) => setBaseServings(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              General Flavor Profile
            </label>
            <input
              type="text"
              value={flavorProfile}
              onChange={(e) => setFlavorProfile(e.target.value)}
              placeholder="Warm, comforting, moderately spiced, ginger, garlic"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Why to Try It
            </label>
            <textarea
              rows={2}
              value={whyToTry}
              onChange={(e) => setWhyToTry(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Prep Time
            </label>
            <input
              type="text"
              value={prepTime}
              onChange={(e) => setPrepTime(e.target.value)}
              placeholder="10 min"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Cook Time
            </label>
            <input
              type="text"
              value={cookTime}
              onChange={(e) => setCookTime(e.target.value)}
              placeholder="20 min"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Source URL (Website or YouTube)
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Source Type
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as SourceType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                <option value="website">Website</option>
                <option value="video">Video</option>
                <option value="manual">Manual</option>
              </select>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Source Label (e.g. Recipe or Video (2:32))
            </label>
            <input
              type="text"
              value={sourceLabel}
              onChange={(e) => setSourceLabel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
          </div>
        </div>
      </section>

      {/* Notes */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <h2 className="font-editorial text-xl text-[var(--text)]">Notes</h2>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">
            Notes from Google Doc
          </label>
          <textarea
            rows={3}
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">
            Extra Website Notes (never overwritten by Sunday sync)
          </label>
          <textarea
            rows={2}
            value={customNotes}
            onChange={(e) => setCustomNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
          />
        </div>
      </section>

      {/* Ingredients */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-xl text-[var(--text)]">Ingredients</h2>
          <button
            type="button"
            onClick={() =>
              setIngredients((prev) => [...prev, { qty: '', unit: '', item: '' }])
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add ingredient
          </button>
        </div>

        <div className="space-y-2.5">
          {ingredients.map((row, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3"
            >
              <input
                type="text"
                placeholder="Qty"
                value={row.qty}
                onChange={(e) => updateIngredient(idx, 'qty', e.target.value)}
                className="col-span-3 sm:col-span-2 px-2.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
              />
              <input
                type="text"
                placeholder="Unit"
                value={row.unit}
                onChange={(e) => updateIngredient(idx, 'unit', e.target.value)}
                className="col-span-4 sm:col-span-2 px-2.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
              />
              <input
                type="text"
                placeholder="Ingredient name"
                value={row.item}
                onChange={(e) => updateIngredient(idx, 'item', e.target.value)}
                className="col-span-10 sm:col-span-7 px-2.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  setIngredients((prev) => prev.filter((_, i) => i !== idx))
                }
                aria-label="Remove ingredient"
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Preparation Steps */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-xl text-[var(--text)]">Preparation Steps</h2>
          <button
            type="button"
            onClick={() => setSteps((prev) => [...prev, { text: '' }])}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add step
          </button>
        </div>

        <div className="space-y-2.5">
          {steps.map((row, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3"
            >
              <span className="mt-2 text-xs font-semibold text-[var(--muted)] w-5 shrink-0">
                {idx + 1}.
              </span>
              <textarea
                rows={2}
                placeholder="Describe this step..."
                value={row.text}
                onChange={(e) => updateStep(idx, 'text', e.target.value)}
                className="flex-1 px-2.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
              />
              <button
                type="button"
                onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                aria-label="Remove step"
                className="p-2 rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        {mode === 'edit' && initialRecipe ? (
          confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--danger)] font-medium">
                Delete permanently?
              </span>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-3.5 py-2 rounded-full bg-[var(--danger)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Confirm delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2 rounded-full border border-[var(--border)] text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 py-2 rounded-full border border-[var(--danger)]/50 text-[var(--danger)] text-xs font-medium hover:bg-[var(--danger-soft)] transition cursor-pointer"
            >
              Delete recipe
            </button>
          )
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2.5">
          <Link
            href={backHref}
            className="px-4 py-2.5 rounded-full border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : mode === 'edit' ? 'Save changes' : 'Create recipe'}
          </button>
        </div>
      </div>
    </form>
  );
}
