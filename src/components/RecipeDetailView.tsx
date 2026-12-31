'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Clock,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { Recipe } from '@/types/recipe';
import {
  formatQuantity,
  formatScaleFactor,
  scaleQuantity,
} from '@/lib/recipes/portion';

interface RecipeDetailViewProps {
  recipe: Recipe;
  isEditor: boolean;
}

interface StoredChecklist {
  ingredients: number[];
  steps: number[];
}

export function RecipeDetailView({ recipe, isEditor }: RecipeDetailViewProps) {
  const storageKey = `okn-checklist-${recipe.slug}`;
  const [servings, setServings] = useState(recipe.base_servings || 4);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(new Set());
  const [hydrated, setHydrated] = useState(false);

  // Restore saved ingredient & step checklist progress from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredChecklist;
        if (Array.isArray(parsed.ingredients)) {
          setCheckedIngredients(new Set(parsed.ingredients));
        }
        if (Array.isArray(parsed.steps)) {
          setCheckedSteps(new Set(parsed.steps));
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: StoredChecklist = {
        ingredients: Array.from(checkedIngredients),
        steps: Array.from(checkedSteps),
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [hydrated, checkedIngredients, checkedSteps, storageKey]);

  function toggleIngredient(index: number) {
    setCheckedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function toggleStep(index: number) {
    setCheckedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function resetChecklists() {
    setCheckedIngredients(new Set());
    setCheckedSteps(new Set());
  }

  const hasChecklistProgress = checkedIngredients.size > 0 || checkedSteps.size > 0;
  const completedStepsCount = checkedSteps.size;
  const totalStepsCount = recipe.steps.length;

  const syncedDateLabel = recipe.last_synced_at
    ? new Date(recipe.last_synced_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <article className="space-y-8">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>All recipes</span>
        </Link>

        <div className="flex items-center gap-2">
          {hasChecklistProgress && (
            <button
              type="button"
              onClick={resetChecklists}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset checklists</span>
            </button>
          )}
          {isEditor && (
            <Link
              href={`/recipes/${recipe.slug}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit recipe</span>
            </Link>
          )}
        </div>
      </div>

      {/* Editorial Header */}
      <header className="space-y-4 pb-7 border-b border-[var(--border)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--muted)]">
          {recipe.region && (
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--tag-bg)] text-[var(--tag-text)] font-medium uppercase tracking-wider">
              {recipe.region}
            </span>
          )}
          {recipe.flavor_profile && <span>{recipe.flavor_profile}</span>}
          {(recipe.prep_time || recipe.cook_time) && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {[recipe.prep_time && `${recipe.prep_time} prep`, recipe.cook_time && `${recipe.cook_time} cook`]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>

        <h1 className="font-editorial text-4xl sm:text-5xl leading-[1.12] tracking-tight text-[var(--text)]">
          {recipe.title}
        </h1>

        {recipe.why_to_try && (
          <p className="text-base text-[var(--muted)] max-w-3xl leading-relaxed">
            <strong className="font-medium text-[var(--text)]">Why to try it:</strong>{' '}
            {recipe.why_to_try}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
          {recipe.source_url && (
            <a
              href={recipe.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
            >
              {recipe.source_type === 'video' ? (
                <Play className="w-3 h-3" />
              ) : (
                <ArrowUpRight className="w-3.5 h-3.5" />
              )}
              <span>
                Original {recipe.source_type === 'video' ? 'video' : 'recipe'}
                {recipe.source_label ? ` — ${recipe.source_label}` : ''}
              </span>
            </a>
          )}
          {syncedDateLabel && (
            <span className="text-[var(--muted)]">Synced {syncedDateLabel}</span>
          )}
        </div>
      </header>

      {/* Kitchen Notes */}
      {(recipe.doc_notes || recipe.custom_notes) && (
        <section className="rounded-2xl border border-[var(--border)] border-l-4 border-l-[var(--accent)] bg-[var(--surface-subtle)] p-5 sm:p-6 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Notes
          </div>
          {recipe.doc_notes && (
            <p className="text-sm sm:text-[0.95rem] leading-relaxed text-[var(--text)]">
              {recipe.doc_notes}
            </p>
          )}
          {recipe.custom_notes && (
            <p className="text-sm sm:text-[0.95rem] leading-relaxed text-[var(--text)] pt-2 border-t border-[var(--border)]">
              <strong className="font-medium">Extra kitchen notes:</strong>{' '}
              {recipe.custom_notes}
            </p>
          )}
        </section>
      )}

      {/* Main 2-Column Sticky Cooking Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Sticky Left Column: Ingredients + Live Portion Switcher */}
        <aside className="md:col-span-5 md:sticky md:top-24 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <div>
              <h2 className="font-editorial text-2xl text-[var(--text)] leading-none">
                Ingredients
              </h2>
              <p className="text-xs text-[var(--muted)] mt-1 tabular-nums">
                {checkedIngredients.size} / {recipe.ingredients.length} checked
              </p>
            </div>

            {/* Servings Stepper */}
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-1.5 py-1">
              <button
                type="button"
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                aria-label="Decrease servings"
                className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-[var(--surface-subtle)] text-[var(--text)] transition cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-xs font-semibold tabular-nums text-[var(--text)]">
                {servings} serv
              </span>
              <button
                type="button"
                onClick={() => setServings((s) => Math.min(24, s + 1))}
                aria-label="Increase servings"
                className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:bg-[var(--surface-subtle)] text-[var(--text)] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Multiplier Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--muted)] mr-1">Scale:</span>
            {[0.5, 1, 1.5, 2].map((mult) => {
              const target = Math.max(1, Math.round((recipe.base_servings || 4) * mult));
              const active = servings === target;
              return (
                <button
                  key={mult}
                  type="button"
                  onClick={() => setServings(target)}
                  className={`px-2.5 py-1 rounded-full border transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[var(--text)] text-[var(--bg)] border-transparent font-medium'
                      : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {mult}×
                </button>
              );
            })}
            <span className="ml-auto text-xs text-[var(--muted)] tabular-nums">
              {formatScaleFactor(recipe.base_servings || 4, servings)}
            </span>
          </div>

          {/* Interactive Ingredient Checklist */}
          {recipe.ingredients.length === 0 ? (
            <p className="text-sm text-[var(--muted)] italic">
              No structured ingredients yet. Check the original link or notes above.
            </p>
          ) : (
            <ul className="space-y-2">
              {recipe.ingredients.map((ing, idx) => {
                const checked = checkedIngredients.has(idx);
                const scaled = scaleQuantity(
                  ing.qty,
                  recipe.base_servings || 4,
                  servings
                );
                const qtyText = formatQuantity(scaled);

                return (
                  <li key={`${idx}-${ing.item}`}>
                    <button
                      type="button"
                      onClick={() => toggleIngredient(idx)}
                      aria-pressed={checked}
                      className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                        checked
                          ? 'bg-[var(--surface-subtle)]/60 border-transparent opacity-60'
                          : 'border-transparent hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border shrink-0 inline-flex items-center justify-center transition ${
                          checked
                            ? 'bg-[var(--success)] border-[var(--success)] text-white'
                            : 'border-[var(--border-strong)] bg-[var(--surface)]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1 text-sm leading-snug">
                        <span className={checked ? 'line-through text-[var(--muted)]' : 'text-[var(--text)]'}>
                          {(qtyText || ing.unit) && (
                            <strong className="font-semibold tabular-nums mr-1">
                              {[qtyText, ing.unit].filter(Boolean).join(' ')}
                            </strong>
                          )}
                          <span>{ing.item}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right Column: Interactive Preparation Checklist */}
        <section className="md:col-span-7 space-y-5">
          <div className="flex items-end justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <h2 className="font-editorial text-2xl text-[var(--text)] leading-none">
              Preparation
            </h2>
            {totalStepsCount > 0 && (
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {completedStepsCount} / {totalStepsCount} steps done
              </span>
            )}
          </div>

          {totalStepsCount === 0 ? (
            <p className="text-sm text-[var(--muted)] italic">
              No structured preparation steps yet. Follow the original link or notes above.
            </p>
          ) : (
            <ol className="space-y-3.5">
              {recipe.steps.map((step, idx) => {
                const done = checkedSteps.has(idx);
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => toggleStep(idx)}
                      aria-pressed={done}
                      className={`w-full text-left rounded-2xl border p-4 sm:p-5 transition cursor-pointer ${
                        done
                          ? 'bg-[var(--surface-subtle)]/70 border-[var(--border)] opacity-60'
                          : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <span
                          className={`mt-0.5 w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center text-xs font-semibold transition ${
                            done
                              ? 'bg-[var(--success)] text-white'
                              : 'bg-[var(--surface-subtle)] text-[var(--text)] border border-[var(--border)]'
                          }`}
                        >
                          {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[0.95rem] leading-relaxed ${
                              done ? 'line-through text-[var(--muted)]' : 'text-[var(--text)]'
                            }`}
                          >
                            {step.text}
                          </p>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </article>
  );
}
