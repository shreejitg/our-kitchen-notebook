'use client';

import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { IngredientCooldown, TasteProfile } from '@/types/recipe';
import { addDaysIso, getTodayDateEt } from '@/lib/weekly/week-utils';

interface PreferencesClientProps {
  initialProfile: TasteProfile;
}

export function PreferencesClient({ initialProfile }: PreferencesClientProps) {
  const [dietaryRules, setDietaryRules] = useState(initialProfile.dietary_rules);
  const [nutritionPriorities, setNutritionPriorities] = useState(
    initialProfile.nutrition_priorities
  );
  const [learnedSummary, setLearnedSummary] = useState(initialProfile.learned_summary);
  const [cooldowns, setCooldowns] = useState<IngredientCooldown[]>(
    initialProfile.ingredient_cooldowns || []
  );
  const [newCooldown, setNewCooldown] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function saveProfile(nextCooldowns = cooldowns) {
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dietary_rules: dietaryRules,
          nutrition_priorities: nutritionPriorities,
          learned_summary: learnedSummary,
          ingredient_cooldowns: nextCooldowns,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save preferences.');
      } else {
        setCooldowns((data.profile?.ingredient_cooldowns as IngredientCooldown[]) || nextCooldowns);
        setSavedMsg('Taste profile saved! Friday picks will use these settings.');
      }
    } finally {
      setSaving(false);
    }
  }

  function addManualCooldown() {
    const ing = newCooldown.trim().toLowerCase();
    if (!ing) return;
    const mutedUntil = addDaysIso(getTodayDateEt(), 42);
    const next: IngredientCooldown[] = [
      ...cooldowns.filter((c) => c.ingredient.toLowerCase() !== ing),
      {
        ingredient: ing,
        reason: 'Manually paused for 6 weeks',
        muted_until: mutedUntil,
        rejections: 0,
      },
    ];
    setCooldowns(next);
    setNewCooldown('');
    void saveProfile(next);
  }

  function unmute(ingredient: string) {
    const next = cooldowns.filter((c) => c.ingredient !== ingredient);
    setCooldowns(next);
    void saveProfile(next);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <header className="space-y-1.5">
        <h1 className="font-editorial text-4xl sm:text-5xl tracking-tight text-[var(--text)]">
          Taste &amp; Nutrition Profile
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Guides Friday’s South Indian Instant Pot picks. Ingredient aversions are always
          temporary (6-week cooldown) so shifting cravings can bring ingredients back later.
        </p>
      </header>

      {savedMsg && (
        <div className="rounded-2xl border border-[var(--success)]/40 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Rules & Summary */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5">
            Dietary Rules
          </label>
          <textarea
            rows={3}
            value={dietaryRules}
            onChange={(e) => setDietaryRules(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5">
            Nutrition Priorities
          </label>
          <textarea
            rows={3}
            value={nutritionPriorities}
            onChange={(e) => setNutritionPriorities(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5">
            Learned Taste Summary (auto-updated from ratings &amp; skips)
          </label>
          <textarea
            rows={3}
            value={learnedSummary}
            onChange={(e) => setLearnedSummary(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveProfile()}
            className="px-5 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </section>

      {/* Temporal Cooldowns */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-editorial text-2xl text-[var(--text)]">
            Temporary Ingredient Cooldowns
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Triggered automatically after 2 skips or low ratings in 6 weeks — expires
            automatically so cravings can evolve across trimesters.
          </p>
        </div>

        {cooldowns.length === 0 ? (
          <p className="text-sm text-[var(--muted)] italic">
            No ingredients are paused right now.
          </p>
        ) : (
          <ul className="space-y-2">
            {cooldowns.map((c) => (
              <li
                key={c.ingredient}
                className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium capitalize text-[var(--text)]">
                    {c.ingredient}
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    {c.reason} · Paused until {c.muted_until}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => unmute(c.ingredient)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <X className="w-3 h-3" /> Unmute
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex gap-2 pt-2">
          <input
            type="text"
            placeholder="Temporarily pause an ingredient (e.g., tofu, mushroom)..."
            value={newCooldown}
            onChange={(e) => setNewCooldown(e.target.value)}
            className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <button
            type="button"
            onClick={addManualCooldown}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[var(--text)] text-[var(--bg)] text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Pause 6 Weeks
          </button>
        </div>
      </section>
    </div>
  );
}
