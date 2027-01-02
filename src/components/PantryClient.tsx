'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Plus, Search, Trash2, X } from 'lucide-react';
import type { PantryItem } from '@/types/recipe';

interface PantryClientProps {
  initialItems: PantryItem[];
}

const CATEGORIES = [
  'Grains & Lentils',
  'Spices & Masalas',
  'Pantry & Oils',
  'Produce Staples',
  'Other',
];

export function PantryClient({ initialItems }: PantryClientProps) {
  const [items, setItems] = useState<PantryItem[]>(initialItems);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'in_stock' | 'out'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Pantry & Oils');
  const [newAliases, setNewAliases] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'in_stock' && !item.in_stock) return false;
      if (filter === 'out' && item.in_stock) return false;
      if (!q) return true;
      return `${item.name} ${(item.aliases || []).join(' ')} ${item.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, query, filter]);

  const grouped = useMemo(() => {
    const map = new Map<string, PantryItem[]>();
    for (const item of filtered) {
      const cat = item.category || 'Other';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const inStockCount = items.filter((i) => i.in_stock).length;
  const outCount = items.length - inStockCount;

  async function toggleStock(item: PantryItem) {
    const next = !item.in_stock;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, in_stock: next } : i)));
    setError(null);
    try {
      const res = await fetch(`/api/pantry/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ in_stock: next }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Could not update stock.');
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, in_stock: item.in_stock } : i))
        );
      }
    } catch {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, in_stock: item.in_stock } : i))
      );
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/pantry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          category: newCategory,
          aliases: newAliases
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean),
          in_stock: false,
          is_bulk_staple: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not add pantry item.');
      } else if (data.item) {
        setItems((prev) => [...prev, data.item as PantryItem]);
        setNewName('');
        setNewAliases('');
        setShowAdd(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: PantryItem) {
    setError(null);
    const res = await fetch(`/api/pantry/${item.id}`, { method: 'DELETE' });
    if (res.ok) {
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    } else {
      const data = await res.json();
      setError(data.error || 'Could not delete item.');
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-editorial text-4xl sm:text-5xl tracking-tight text-[var(--text)]">
            Pantry Staples
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Toggle bulk staples before Sunday 7:30 AM ET — anything marked{' '}
            <strong>In Stock</strong> is skipped when staging Instacart items.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Staple
          </button>
          <Link
            href="/groceries"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)]"
          >
            Preview Cart <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddItem}
          className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl">New Pantry Staple</h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Name (e.g. Tamarind Paste)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Aliases (comma-separated, e.g. imli, tamarind extract)"
              value={newAliases}
              onChange={(e) => setNewAliases(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Save Item (Out of Stock)'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            placeholder="Search pantry staples or synonyms (e.g., haldi, toor dal)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {[
            { id: 'all', label: `All (${items.length})` },
            { id: 'in_stock', label: `In Stock (${inStockCount})` },
            { id: 'out', label: `Out (${outCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'all' | 'in_stock' | 'out')}
              className={`px-3 py-2 rounded-full border transition cursor-pointer ${
                filter === tab.id
                  ? 'bg-[var(--text)] text-[var(--bg)] border-transparent font-medium'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category Groups */}
      <div className="space-y-6">
        {grouped.map(([category, catItems]) => (
          <section key={category} className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              {category}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {catItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => toggleStock(item)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className={`w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center border transition ${
                        item.in_stock
                          ? 'bg-[var(--success)] border-[var(--success)] text-white'
                          : 'bg-[var(--bg)] border-[var(--border-strong)] text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text)] truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-[var(--muted)]">
                        {item.in_stock ? 'In stock' : 'Out of stock'}
                        {item.last_ordered_at ? ` · Last bought ${item.last_ordered_at}` : ''}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    title="Delete item"
                    className="p-1.5 rounded-full text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
