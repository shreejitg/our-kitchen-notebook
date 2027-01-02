'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Mail,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import type { GroceryItem, GroceryList, WeeklyPlan } from '@/types/recipe';
import { formatReadableWeek } from '@/lib/weekly/week-utils';

interface GroceriesClientProps {
  plan: WeeklyPlan;
  meals: Array<{ title: string; target_servings: number }>;
  initialGroceryList: GroceryList | null;
}

export function GroceriesClient({
  plan,
  meals,
  initialGroceryList,
}: GroceriesClientProps) {
  const [list, setList] = useState<GroceryList | null>(initialGroceryList);
  const [busyItemKey, setBusyItemKey] = useState<string | null>(null);
  const [skippedOpen, setSkippedOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [markingOrdered, setMarkingOrdered] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, GroceryItem[]>();
    for (const item of list?.items ?? []) {
      const cat = item.category || 'Other';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    return Array.from(map.entries());
  }, [list]);

  async function regenerate(sendEmail: boolean) {
    if (sendEmail) setSendingEmail(true);
    else setRunning(true);
    setError(null);
    setToast(null);
    try {
      const res = await fetch('/api/weekly/stage-groceries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sendEmail, weekStart: plan.week_start }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate grocery list.');
      } else {
        setList(data.groceryList as GroceryList);
        setToast(
          sendEmail
            ? data.email?.sent
              ? 'Sunday cart email sent to your Gmail!'
              : `List updated (${data.email?.reason || 'email not configured'}).`
            : 'Grocery list consolidated against your current Pantry!'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setRunning(false);
      setSendingEmail(false);
    }
  }

  async function overrideAddPantry(pantryItemId: string, name: string) {
    if (!list) return;
    setError(null);
    const res = await fetch('/api/weekly/mark-ordered', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grocery_list_id: list.id,
        override_add_pantry_id: pantryItemId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not add item.');
    } else {
      setList(data.groceryList as GroceryList);
      setToast(`Added "${name}" to cart and marked Out of Stock in Pantry.`);
    }
  }

  async function handleMarkOrdered() {
    if (!list) return;
    setMarkingOrdered(true);
    setError(null);
    try {
      const res = await fetch('/api/weekly/mark-ordered', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grocery_list_id: list.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not mark ordered.');
      } else {
        setList(data.groceryList as GroceryList);
        setToast(
          `Marked ordered! Updated ${data.updatedPantryCount || 0} bulk pantry item(s) to In Stock.`
        );
      }
    } finally {
      setMarkingOrdered(false);
    }
  }

  async function copyList() {
    if (!list?.email_text) return;
    try {
      await navigator.clipboard.writeText(list.email_text);
      setToast('Copied plain-text grocery list to clipboard!');
    } catch {
      setError('Could not copy to clipboard.');
    }
  }

  async function markItemInPantry(item: GroceryItem, key: string) {
    if (!list) return;
    setBusyItemKey(key);
    setError(null);
    setToast(null);
    try {
      const res = await fetch('/api/weekly/mark-ordered', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grocery_list_id: list.id,
          mark_in_pantry: {
            name: item.name,
            qty_display: item.qty_display,
            category: item.category,
            from_recipes: item.from_recipes,
            pantry_item_id: item.pantry_item_id ?? null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not mark item as in pantry.');
      } else {
        setList(data.groceryList as GroceryList);
        setToast(
          `Marked "${data.pantryItem?.name || item.name}" as In Pantry and removed from this week's cart.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusyItemKey(null);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
            Week of {formatReadableWeek(plan.week_start)} · Narmada Indian Store
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl tracking-tight text-[var(--text)]">
            Sunday Groceries
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Automatically emailed to your Gmail Sunday 7:30–8:30 AM ET for your 9 AM Gemini
            Instacart automation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running || meals.length === 0}
            onClick={() => regenerate(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
            {running ? 'Consolidating...' : list ? 'Regenerate List' : 'Generate Preview'}
          </button>
          <button
            type="button"
            disabled={sendingEmail || meals.length === 0}
            onClick={() => regenerate(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5" />
            {sendingEmail ? 'Sending...' : 'Send Cart Email'}
          </button>
        </div>
      </header>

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

      {/* Selected Meals Context */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong className="text-[var(--text)]">Chosen meals ({meals.length}):</strong>{' '}
          <span className="text-[var(--muted)]">
            {meals.length > 0
              ? meals.map((m) => `${m.title} (${m.target_servings} serv)`).join(' · ')
              : 'None selected yet'}
          </span>
        </div>
        <Link href="/plan" className="text-[var(--accent-text)] font-medium hover:underline">
          Edit menu
        </Link>
      </section>

      {!list ? (
        <div className="rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center space-y-3">
          <ShoppingBag className="w-7 h-7 mx-auto text-[var(--muted)]" />
          <p className="text-sm text-[var(--muted)]">
            {meals.length === 0
              ? 'Choose at least one meal on This Week’s Plan first.'
              : 'Click “Generate Preview” above to sum your ingredients and filter out in-stock Pantry staples.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--muted)]">
              <strong className="text-[var(--text)]">{list.items.length}</strong> items to buy ·{' '}
              <strong className="text-[var(--text)]">
                {list.skipped_pantry_items.length}
              </strong>{' '}
              skipped (in pantry)
              {list.ordered_at && (
                <span className="ml-2 text-[var(--success)] font-medium">
                  · Ordered {new Date(list.ordered_at).toLocaleDateString()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy List
              </button>
              <button
                type="button"
                disabled={markingOrdered}
                onClick={handleMarkOrdered}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--text)] text-[var(--bg)] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {markingOrdered ? 'Updating...' : 'Mark Ordered (Update Pantry)'}
              </button>
            </div>
          </div>

          {/* Aisle-Grouped Items */}
          {list.items.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
              Everything needed for this week’s meals is already in your Pantry! Expand{' '}
              <strong className="text-[var(--text)]">Skipped — Already in Pantry</strong>{' '}
              below if you need to add anything back.
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-[var(--muted)]">
                Already have an item? Click{' '}
                <strong className="text-[var(--text)]">In Pantry</strong> to mark it in stock
                and remove it from this week’s cart (your recipes stay unchanged).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {grouped.map(([category, catItems]) => (
                  <section
                    key={category}
                    className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
                  >
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                      {category}
                    </h2>
                    <ul className="divide-y divide-[var(--border)]/60">
                      {catItems.map((item, idx) => {
                        const key = `${category}-${item.name}-${idx}`;
                        const isBusy = busyItemKey === key;
                        return (
                          <li
                            key={key}
                            className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm text-[var(--text)]">
                                {item.qty_display && (
                                  <strong className="font-semibold mr-1">
                                    {item.qty_display}
                                  </strong>
                                )}
                                {item.name}
                              </div>
                              {item.from_recipes.length > 0 && (
                                <p className="text-[11px] text-[var(--muted)] truncate">
                                  For: {item.from_recipes.join(', ')}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => markItemInPantry(item, key)}
                              title="Mark in stock in Pantry and remove from this week's cart"
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] text-xs font-medium text-[var(--text)] transition cursor-pointer disabled:opacity-50"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              {isBusy ? 'Saving...' : 'In Pantry'}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          )}

          {/* Skipped Pantry Items with 1-Tap Override */}
          {list.skipped_pantry_items.length > 0 && (
            <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface-subtle)] overflow-hidden">
              <button
                type="button"
                onClick={() => setSkippedOpen((p) => !p)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--muted)] cursor-pointer"
              >
                <span>Skipped — Already in Pantry ({list.skipped_pantry_items.length})</span>
                {skippedOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {skippedOpen && (
                <ul className="px-5 pb-4 divide-y divide-[var(--border)]/70">
                  {list.skipped_pantry_items.map((skip, idx) => (
                    <li
                      key={`${skip.pantry_item_id}-${idx}`}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span>
                        <strong className="text-[var(--text)]">{skip.ingredient}</strong>{' '}
                        <span className="text-[var(--muted)]">
                          (matched {skip.matched_pantry_name})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          overrideAddPantry(skip.pantry_item_id, skip.matched_pantry_name)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add anyway
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
