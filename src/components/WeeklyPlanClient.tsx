'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Link2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Sparkles,
  Star,
  Trash2,
  Warehouse,
} from 'lucide-react';
import type {
  CravingIdea,
  SpiceLevel,
  TasteProfile,
  WeeklyPlan,
  WeeklyPlanItem,
} from '@/types/recipe';
import { formatReadableWeek } from '@/lib/weekly/week-utils';
import { formatRegionDisplay } from '@/lib/recipes/regions';

interface UnratedRecipeSummary {
  id: string;
  slug: string;
  title: string;
  region: string;
  flavor_profile: string;
  prep_time: string;
  cook_time: string;
  nutrition_profile?: { primary_protein?: string; highlights?: string[] };
}

interface WeeklyPlanClientProps {
  initialPlan: WeeklyPlan;
  initialItems: WeeklyPlanItem[];
  initialUnrated: UnratedRecipeSummary[];
  cookbookRecipes: Array<{
    id: string;
    slug: string;
    title: string;
    region: string;
    flavor_profile: string;
  }>;
  tasteProfile: TasteProfile;
}

const SLOT_META: Record<string, { label: string; tone: string }> = {
  familiar: { label: 'Familiar Match', tone: 'bg-[var(--tag-bg)] text-[var(--tag-text)]' },
  adjacent: { label: 'Adjacent Twist', tone: 'bg-[var(--accent-soft)] text-[var(--accent-text)]' },
  discovery: { label: 'Nutrition Discovery', tone: 'bg-[var(--success-soft)] text-[var(--success)]' },
  user_added: { label: 'Added Link', tone: 'bg-[var(--tag-bg)] text-[var(--tag-text)]' },
  cookbook: { label: 'Cookbook Favorite', tone: 'bg-[var(--tag-bg)] text-[var(--tag-text)]' },
};

const QUICK_SKIP_REASONS = [
  'Not craving tofu right now',
  'Not craving paneer right now',
  'Not craving eggs right now',
  'Too heavy / rich this week',
  'Already had something similar',
  'Just not feeling it this week',
];

export function WeeklyPlanClient({
  initialPlan,
  initialItems,
  initialUnrated,
  cookbookRecipes,
  tasteProfile,
}: WeeklyPlanClientProps) {
  const [items, setItems] = useState<WeeklyPlanItem[]>(initialItems);
  const [unrated, setUnrated] = useState<UnratedRecipeSummary[]>(initialUnrated);
  const [expandedIngredients, setExpandedIngredients] = useState<Set<string>>(new Set());
  const [skipOpenId, setSkipOpenId] = useState<string | null>(null);
  const [customSkip, setCustomSkip] = useState('');
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add-Another 3-tab state
  const [addTab, setAddTab] = useState<'link' | 'cookbook' | 'search'>('link');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkNotes, setLinkNotes] = useState('');
  const [linkServings, setLinkServings] = useState(4);
  const [addingLink, setAddingLink] = useState(false);
  const [cookbookQuery, setCookbookQuery] = useState('');
  const [cravingQuery, setCravingQuery] = useState('');
  const [searchingIdeas, setSearchingIdeas] = useState(false);
  const [hasSearchedIdeas, setHasSearchedIdeas] = useState(false);
  const [ideas, setIdeas] = useState<CravingIdea[]>([]);

  // Inline Quick Rating state
  const [ratingDrafts, setRatingDrafts] = useState<
    Record<
      string,
      { rating: number; spice: SpiceLevel; again: boolean; notes: string; publish: boolean }
    >
  >({});

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast((prev) => (prev === message ? null : prev)), 4500);
  }

  function getDraft(id: string) {
    return (
      ratingDrafts[id] || {
        rating: 4,
        spice: 'just_right' as SpiceLevel,
        again: true,
        notes: '',
        publish: true,
      }
    );
  }

  function updateDraft(
    id: string,
    patch: Partial<{ rating: number; spice: SpiceLevel; again: boolean; notes: string; publish: boolean }>
  ) {
    setRatingDrafts((prev) => {
      const current = getDraft(id);
      const next = { ...current, ...patch };
      if (patch.rating !== undefined) {
        next.publish = patch.rating >= 3;
        next.again = patch.rating >= 3;
      }
      return { ...prev, [id]: next };
    });
  }

  async function saveQuickRating(recipeId: string, title: string) {
    const draft = getDraft(recipeId);
    setBusyId(recipeId);
    setError(null);
    try {
      const res = await fetch('/api/ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipe_id: recipeId,
          rating: draft.rating,
          spice_level: draft.spice,
          would_make_again: draft.again,
          notes: draft.notes,
          publish_to_cookbook: draft.publish,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save rating.');
      } else {
        setUnrated((prev) => prev.filter((r) => r.id !== recipeId));
        showToast(
          draft.publish
            ? `Rated "${title}" ${draft.rating}★ & published to your Cookbook!`
            : `Rated "${title}" ${draft.rating}★ & updated your taste profile.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleGeneratePicks(force = false) {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/weekly/generate-picks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force, sendEmail: false, weekStart: initialPlan.week_start }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate weekly picks.');
      } else {
        setItems(data.items as WeeklyPlanItem[]);
        showToast('Fresh Friday picks generated based on your taste profile!');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setGenerating(false);
    }
  }

  async function mutateSelection(
    payload: {
      plan_item_id?: string;
      recipe_id?: string;
      action: 'select' | 'unselect' | 'reject' | 'remove' | 'set_servings' | 'add_cookbook';
      target_servings?: number;
      rejection_reason?: string;
    },
    successMsg?: string
  ) {
    setBusyId(payload.plan_item_id || payload.recipe_id || 'action');
    setError(null);
    try {
      const res = await fetch('/api/weekly/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update menu.');
        return;
      }

      if (payload.action === 'remove') {
        setItems((prev) => prev.filter((i) => i.id !== payload.plan_item_id));
      } else if (data.item) {
        const updated = data.item as WeeklyPlanItem;
        setItems((prev) => {
          const exists = prev.some((i) => i.id === updated.id);
          return exists
            ? prev.map((i) => (i.id === updated.id ? updated : i))
            : [...prev, updated];
        });
      }
      setSkipOpenId(null);
      setCustomSkip('');
      if (successMsg) showToast(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkUrl.trim()) return;
    setAddingLink(true);
    setError(null);
    try {
      const res = await fetch('/api/weekly/add-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: linkUrl.trim(),
          notes: linkNotes.trim(),
          target_servings: linkServings,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not extract recipe link.');
      } else if (data.item) {
        const added = data.item as WeeklyPlanItem;
        setItems((prev) => [
          ...prev.filter((i) => i.id !== added.id),
          added,
        ]);
        setLinkUrl('');
        setLinkNotes('');
        showToast(`Added "${added.recipe?.title || 'recipe'}" to This Week's Menu!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setAddingLink(false);
    }
  }

  async function handleSearchIdeas(e: React.FormEvent) {
    e.preventDefault();
    if (!cravingQuery.trim()) return;
    setSearchingIdeas(true);
    setError(null);
    try {
      const res = await fetch('/api/weekly/search-ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: cravingQuery.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not search ideas.');
      } else {
        setIdeas((data.ideas || []) as CravingIdea[]);
        setHasSearchedIdeas(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setSearchingIdeas(false);
    }
  }

  async function handleAddIdea(idea: CravingIdea) {
    setBusyId(idea.source_url);
    setError(null);
    const ratingSuffix =
      idea.rating_value !== null && idea.rating_value !== undefined
        ? idea.rating_count
          ? ` · ${idea.rating_value.toFixed(1)}★ (${idea.rating_count})`
          : ` · ${idea.rating_value.toFixed(1)}★`
        : '';
    const sourceLabel = idea.source_domain
      ? `${idea.source_domain}${ratingSuffix}`
      : undefined;
    try {
      const res = await fetch('/api/weekly/add-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: idea.source_url,
          title: idea.title,
          source_label: sourceLabel,
          region: idea.region,
          flavor_profile: idea.flavor_profile,
          target_servings: 4,
          appeal_reason: idea.appeal_reason,
          whats_new: idea.whats_new,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not add recipe.');
      } else if (data.item) {
        const added = data.item as WeeklyPlanItem;
        setItems((prev) => [...prev.filter((i) => i.id !== added.id), added]);
        showToast(`Added "${idea.title}" to This Week's Menu!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusyId(null);
    }
  }

  const selectedItems = items.filter((i) => i.selection_status === 'selected');
  const recommendedItems = items.filter((i) => i.selection_status === 'recommended');
  const rejectedItems = items.filter((i) => i.selection_status === 'rejected');

  const totalServings = selectedItems.reduce((sum, i) => sum + (i.target_servings || 4), 0);
  const proteinsSummary = Array.from(
    new Set(
      selectedItems
        .map((i) => i.recipe?.nutrition_profile?.primary_protein?.trim())
        .filter((p): p is string => Boolean(p))
    )
  );

  const filteredCookbook = cookbookRecipes.filter((r) => {
    const q = cookbookQuery.trim().toLowerCase();
    if (!q) return true;
    return `${r.title} ${r.region} ${r.flavor_profile}`.toLowerCase().includes(q);
  });

  function toggleIngPreview(id: string) {
    setExpandedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-10">
      {/* Page Title */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
            Week of {formatReadableWeek(initialPlan.week_start)}
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl tracking-tight text-[var(--text)]">
            This Week’s Plan
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Choose meals below, paste a link, or search cravings. Missing ingredients stage
            automatically Sunday 7:30–8:30 AM ET for Narmada Indian Store.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/pantry"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition"
          >
            <Warehouse className="w-3.5 h-3.5" />
            Check Pantry
          </Link>
          <Link
            href="/groceries"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--text)] text-[var(--bg)] text-xs font-medium hover:opacity-90 transition"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            Preview Cart
          </Link>
        </div>
      </header>

      {/* Toasts & Errors */}
      {toast && (
        <div className="rounded-2xl border border-[var(--success)]/40 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* 1. RATE LAST WEEK'S MEALS (Only visible when unrated planned meals exist) */}
      {unrated.length > 0 && (
        <section className="rounded-3xl border border-[var(--accent-border)]/60 bg-[var(--accent-soft)]/60 p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              <Star className="w-3.5 h-3.5" />
              <span>Rate Meals to Publish &amp; Tune Recommendations ({unrated.length})</span>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Rating a dish 3★+ graduates it to the public Cookbook. Lower ratings help us learn
              what to pause for now.
            </p>
          </div>

          <div className="space-y-3">
            {unrated.map((r) => {
              const draft = getDraft(r.id);
              return (
                <div
                  key={r.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/recipes/${r.slug}`}
                      className="font-editorial text-xl text-[var(--text)] hover:text-[var(--accent)]"
                    >
                      {r.title}
                    </Link>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => updateDraft(r.id, { rating: star })}
                          aria-label={`Rate ${star} stars`}
                          className="p-0.5 cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 transition ${
                              star <= draft.rating
                                ? 'fill-[var(--accent)] text-[var(--accent)]'
                                : 'text-[var(--border-strong)]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {(['too_mild', 'just_right', 'too_spicy'] as SpiceLevel[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => updateDraft(r.id, { spice: level })}
                        className={`px-3 py-1 rounded-full border transition cursor-pointer ${
                          draft.spice === level
                            ? 'bg-[var(--text)] text-[var(--bg)] border-transparent font-medium'
                            : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        {level === 'too_mild'
                          ? 'Too Mild'
                          : level === 'just_right'
                          ? 'Just Right'
                          : 'Too Spicy'}
                      </button>
                    ))}
                    <label className="ml-auto inline-flex items-center gap-1.5 text-[var(--muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.publish}
                        onChange={(e) => updateDraft(r.id, { publish: e.target.checked })}
                      />
                      Publish to Cookbook
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Quick note (optional — e.g. loved the tanginess, too oily, needed salt)"
                      value={draft.notes}
                      onChange={(e) => updateDraft(r.id, { notes: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                    />
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => saveQuickRating(r.id, r.title)}
                      className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {busyId === r.id ? 'Saving...' : 'Save Rating'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. THIS WEEK'S MENU (Rich Detail + Visual Confirmation) */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
          <div className="space-y-1">
            <h2 className="font-editorial text-2xl sm:text-3xl text-[var(--text)]">
              This Week’s Menu
            </h2>
            {selectedItems.length > 0 ? (
              <p className="text-xs sm:text-sm text-[var(--success)] font-medium flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                Saved! {selectedItems.length} {selectedItems.length === 1 ? 'meal' : 'meals'} ·{' '}
                {totalServings} servings
                {proteinsSummary.length > 0 ? ` · Proteins: ${proteinsSummary.join(', ')}` : ''}{' '}
                — queued for Sunday 7:30–8:30 AM Instacart staging.
              </p>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                No meals selected yet. Pick from Friday’s suggestions below, paste a link, or
                choose a Cookbook favorite.
              </p>
            )}
          </div>
        </div>

        {selectedItems.length > 0 && (
          <div className="space-y-4">
            {selectedItems.map((item) => {
              const r = item.recipe;
              if (!r) return null;
              const slot = SLOT_META[item.slot_type] || SLOT_META.user_added;
              const keyIngredients = (r.ingredients || [])
                .map((i) => i.item)
                .filter(Boolean)
                .slice(0, 6);
              const timeLabel = [r.prep_time && `${r.prep_time} prep`, r.cook_time && `${r.cook_time} cook`]
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`px-2.5 py-0.5 rounded-full font-medium ${slot.tone}`}>
                          {slot.label}
                        </span>
                        {r.region && (
                          <span className="text-[var(--muted)]">
                            {formatRegionDisplay(r.region)}
                          </span>
                        )}
                        {timeLabel && (
                          <span className="inline-flex items-center gap-1 text-[var(--muted)]">
                            <Clock className="w-3 h-3" />
                            {timeLabel}
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/recipes/${r.slug}`}
                        className="font-editorial text-2xl text-[var(--text)] hover:text-[var(--accent)] transition inline-block"
                      >
                        {r.title}
                      </Link>
                    </div>

                    {/* Servings Stepper */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() =>
                            mutateSelection({
                              plan_item_id: item.id,
                              action: 'set_servings',
                              target_servings: Math.max(1, item.target_servings - 1),
                            })
                          }
                          aria-label="Decrease servings"
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-semibold tabular-nums">
                          {item.target_servings} serv
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            mutateSelection({
                              plan_item_id: item.id,
                              action: 'set_servings',
                              target_servings: Math.min(20, item.target_servings + 1),
                            })
                          }
                          aria-label="Increase servings"
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          mutateSelection(
                            {
                              plan_item_id: item.id,
                              action: item.slot_type === 'cookbook' || item.slot_type === 'user_added'
                                ? 'remove'
                                : 'unselect',
                            },
                            `Removed "${r.title}" from this week's menu.`
                          )
                        }
                        title="Remove from this week"
                        className="p-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Flavor Profile & Nutrition Pills */}
                  {(r.flavor_profile || (r.nutrition_profile?.highlights || []).length > 0) && (
                    <div className="space-y-2">
                      {r.flavor_profile && (
                        <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                          <strong className="text-[var(--text)] font-medium">Flavor:</strong>{' '}
                          {r.flavor_profile}
                        </p>
                      )}
                      {(r.nutrition_profile?.highlights || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {(r.nutrition_profile?.highlights || []).map((h) => (
                            <span
                              key={h}
                              className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
                            >
                              {h}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Why It's on the Menu & What's New */}
                  {(item.appeal_reason || item.whats_new) && (
                    <div className="rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs space-y-1">
                      {item.appeal_reason && (
                        <p className="text-[var(--text)]">
                          <strong>Why it’s on the menu:</strong> {item.appeal_reason}
                        </p>
                      )}
                      {item.whats_new && (
                        <p className="text-[var(--muted)]">
                          <strong className="text-[var(--text)]">What’s new:</strong>{' '}
                          {item.whats_new}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Key Ingredients Preview */}
                  {keyIngredients.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--muted)]">
                      <span className="truncate">
                        <strong className="text-[var(--text)] font-medium">Key ingredients:</strong>{' '}
                        {keyIngredients.join(' · ')}
                      </span>
                      <Link
                        href={`/recipes/${r.slug}`}
                        className="shrink-0 inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline"
                      >
                        Open recipe <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/groceries"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)] hover:underline"
              >
                Preview Sunday Grocery List <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <span className="text-[var(--border-strong)]">·</span>
              <Link
                href="/pantry"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                Update Saturday Pantry <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 3. FRIDAY PICKS FOR MOUNICA */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-editorial text-2xl sm:text-3xl text-[var(--text)]">
              Friday Picks for Mounica
            </h2>
            <p className="text-xs text-[var(--muted)] max-w-2xl">
              {tasteProfile.learned_summary}
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={() => handleGeneratePicks(recommendedItems.length > 0)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>
              {generating
                ? 'Finding picks...'
                : recommendedItems.length > 0
                ? 'Refresh Picks'
                : 'Generate 3 Picks'}
            </span>
          </button>
        </div>

        {recommendedItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center space-y-2">
            <Sparkles className="w-6 h-6 mx-auto text-[var(--accent)]" />
            <p className="text-sm text-[var(--muted)]">
              {selectedItems.length > 0
                ? 'All picks have been decided! Refresh picks if you want more ideas.'
                : 'No recommendations generated yet for this week. Click “Generate 3 Picks” above to try it now!'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {recommendedItems.map((item) => {
              const r = item.recipe;
              if (!r) return null;
              const slot = SLOT_META[item.slot_type] || SLOT_META.adjacent;
              const ingOpen = expandedIngredients.has(item.id);
              const skipOpen = skipOpenId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`px-2.5 py-0.5 rounded-full font-medium ${slot.tone}`}>
                        {slot.label}
                      </span>
                      <span className="text-[var(--muted)] truncate">
                        {r.prep_time || r.cook_time
                          ? [r.prep_time, r.cook_time].filter(Boolean).join(' + ')
                          : formatRegionDisplay(r.region)}
                      </span>
                    </div>

                    <h3 className="font-editorial text-2xl leading-snug text-[var(--text)]">
                      {r.title}
                    </h3>

                    <p className="text-xs text-[var(--muted)]">{formatRegionDisplay(r.region)}</p>

                    {(r.nutrition_profile?.highlights || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(r.nutrition_profile?.highlights || []).map((h) => (
                          <span
                            key={h}
                            className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--tag-bg)] text-[var(--tag-text)]"
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                    )}

                    {r.flavor_profile && (
                      <p className="text-xs text-[var(--muted)] leading-relaxed">
                        <strong className="text-[var(--text)]">Flavor:</strong> {r.flavor_profile}
                      </p>
                    )}

                    {item.appeal_reason && (
                      <div className="rounded-xl bg-[var(--accent-soft)]/60 p-3 text-xs leading-relaxed text-[var(--text)]">
                        <strong className="text-[var(--accent-text)]">Why it might appeal:</strong>{' '}
                        {item.appeal_reason}
                      </div>
                    )}

                    {item.whats_new && (
                      <p className="text-xs text-[var(--muted)] leading-relaxed">
                        <strong className="text-[var(--text)]">What’s new:</strong> {item.whats_new}
                      </p>
                    )}

                    {/* Expandable Ingredients Preview */}
                    {(r.ingredients || []).length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleIngPreview(item.id)}
                          className="text-xs text-[var(--accent-text)] inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          {ingOpen ? (
                            <>
                              Hide ingredients <ChevronUp className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              Preview {r.ingredients.length} ingredients{' '}
                              <ChevronDown className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                        {ingOpen && (
                          <ul className="mt-2 space-y-1 text-xs text-[var(--muted)] pl-3 list-disc">
                            {r.ingredients.slice(0, 10).map((ing, idx) => (
                              <li key={idx}>
                                {[ing.qty, ing.unit, ing.item].filter(Boolean).join(' ')}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
                    <div className="flex items-center justify-between text-xs">
                      <Link
                        href={`/recipes/${r.slug}`}
                        className="text-[var(--muted)] hover:text-[var(--text)]"
                      >
                        Full recipe
                      </Link>
                      {r.source_url && (
                        <a
                          href={r.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--muted)] hover:text-[var(--accent)]"
                        >
                          Source <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() =>
                          mutateSelection(
                            { plan_item_id: item.id, action: 'select', target_servings: 4 },
                            `Added "${r.title}" to This Week's Menu!`
                          )
                        }
                        className="py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        + Pick
                      </button>
                      <button
                        type="button"
                        onClick={() => setSkipOpenId(skipOpen ? null : item.id)}
                        className="py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        Skip
                      </button>
                    </div>

                    {skipOpen && (
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 space-y-2">
                        <p className="text-[11px] text-[var(--muted)] font-medium">
                          Optional — helps us pause ingredients temporarily:
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {QUICK_SKIP_REASONS.map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() =>
                                mutateSelection(
                                  {
                                    plan_item_id: item.id,
                                    action: 'reject',
                                    rejection_reason: reason,
                                  },
                                  `Skipped "${r.title}".`
                                )
                              }
                              className="px-2 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            placeholder="Other reason..."
                            value={customSkip}
                            onChange={(e) => setCustomSkip(e.target.value)}
                            className="flex-1 px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              mutateSelection(
                                {
                                  plan_item_id: item.id,
                                  action: 'reject',
                                  rejection_reason: customSkip || 'Skipped this week',
                                },
                                `Skipped "${r.title}".`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--text)] text-[var(--bg)] text-xs cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {rejectedItems.length > 0 && (
          <p className="text-xs text-[var(--muted)]">
            Skipped this week:{' '}
            {rejectedItems.map((r) => r.recipe?.title).filter(Boolean).join(', ')}
          </p>
        )}
      </section>

      {/* 4. ADD ANOTHER RECIPE (3 Tabs) */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-2xl text-[var(--text)]">
            Add Another Recipe
          </h2>
          <div className="flex items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] text-xs">
            {[
              { id: 'link', label: 'Paste a Link', icon: Link2 },
              { id: 'cookbook', label: 'From Cookbook', icon: BookOpen },
              { id: 'search', label: 'Search Ideas', icon: Search },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = addTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAddTab(tab.id as 'link' | 'cookbook' | 'search')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {addTab === 'link' && (
          <form onSubmit={handleAddLink} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                required
                placeholder="Paste any recipe website or YouTube URL..."
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
              <select
                value={linkServings}
                onChange={(e) => setLinkServings(Number(e.target.value))}
                className="px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              >
                {[2, 4, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} servings
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={addingLink}
                className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium cursor-pointer disabled:opacity-50 shrink-0"
              >
                {addingLink ? 'Extracting...' : 'Extract & Add'}
              </button>
            </div>
            <input
              type="text"
              placeholder="Optional note (e.g., use Instant Pot mode, mild spice, double gravy)"
              value={linkNotes}
              onChange={(e) => setLinkNotes(e.target.value)}
              className="w-full px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
            />
          </form>
        )}

        {addTab === 'cookbook' && (
          <div className="space-y-3">
            <input
              type="search"
              placeholder="Search your tried Cookbook recipes..."
              value={cookbookQuery}
              onChange={(e) => setCookbookQuery(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
            />
            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] overflow-hidden">
              {filteredCookbook.length === 0 ? (
                <p className="p-4 text-xs text-[var(--muted)]">No matching recipes found.</p>
              ) : (
                filteredCookbook.map((r) => (
                  <div
                    key={r.id}
                    className="px-4 py-3 bg-[var(--bg)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text)] truncate">
                        {r.title}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate">
                        {formatRegionDisplay(r.region)}
                        {r.flavor_profile ? ` · ${r.flavor_profile}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() =>
                        mutateSelection(
                          { recipe_id: r.id, action: 'add_cookbook', target_servings: 4 },
                          `Added "${r.title}" from your Cookbook!`
                        )
                      }
                      className="shrink-0 px-3.5 py-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] text-xs font-medium cursor-pointer disabled:opacity-50"
                    >
                      + Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {addTab === 'search' && (
          <div className="space-y-4">
            <form onSubmit={handleSearchIdeas} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                placeholder='Describe a craving (e.g., "mild paneer spinach instant pot" or "tangy lentil soup")'
                value={cravingQuery}
                onChange={(e) => setCravingQuery(e.target.value)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
              />
              <button
                type="submit"
                disabled={searchingIdeas}
                className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium cursor-pointer disabled:opacity-50 shrink-0"
              >
                {searchingIdeas ? 'Searching...' : 'Find 3 Ideas'}
              </button>
            </form>

            {hasSearchedIdeas && !searchingIdeas && ideas.length === 0 && (
              <p className="text-xs text-[var(--muted)] rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg)] px-4 py-4">
                No verified recipes found for that phrasing — try a specific dish or ingredient
                like &ldquo;cabbage poriyal&rdquo; or &ldquo;paneer kurma&rdquo;.
              </p>
            )}

            {ideas.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {ideas.map((idea) => (
                  <div
                    key={idea.source_url}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <h4 className="font-editorial text-lg text-[var(--text)] leading-snug">
                        {idea.title}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                        <span>{formatRegionDisplay(idea.region)}</span>
                        {idea.rating_value !== null && idea.rating_value !== undefined && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)]/70 text-[var(--accent-text)] font-medium">
                            <Star className="w-3 h-3 fill-current" />
                            <span>
                              {idea.rating_value.toFixed(1)}
                              {idea.rating_count ? ` (${idea.rating_count} ratings)` : ''}
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {idea.nutrition_highlights.map((h) => (
                          <span
                            key={h}
                            className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--tag-bg)] text-[var(--tag-text)]"
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                      {idea.appeal_reason && (
                        <p className="text-xs text-[var(--text)] leading-relaxed">
                          {idea.appeal_reason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                      <a
                        href={idea.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[var(--muted)] hover:text-[var(--accent)] inline-flex items-center gap-1 truncate max-w-[65%]"
                        title={idea.source_url}
                      >
                        <span className="truncate">{idea.source_domain || 'Source'}</span>
                        <ArrowUpRight className="w-3 h-3 shrink-0" />
                      </a>
                      <button
                        type="button"
                        disabled={busyId === idea.source_url}
                        onClick={() => handleAddIdea(idea)}
                        className="px-3 py-1.5 rounded-full bg-[var(--accent)] text-white text-xs font-medium cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {busyId === idea.source_url ? 'Adding...' : '+ Pick'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
