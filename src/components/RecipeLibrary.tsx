'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Play,
  Search,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { EditorNotification, KitchenTip, Recipe } from '@/types/recipe';
import { filterRecipes } from '@/lib/recipes/search';
import {
  buildRegionFilterTree,
  formatRegionDisplay,
  parseRegionHierarchy,
} from '@/lib/recipes/regions';

interface RecipeLibraryProps {
  recipes: Recipe[];
  tips: KitchenTip[];
  mode: 'supabase' | 'demo';
  isEditor: boolean;
  notifications?: EditorNotification[];
}

function splitFlavorTags(flavorProfile: string): string[] {
  return flavorProfile
    .split(/[,;]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t.length <= 28)
    .slice(0, 4);
}

export function RecipeLibrary({
  recipes,
  tips,
  mode,
  isEditor,
  notifications = [],
}: RecipeLibraryProps) {
  const [query, setQuery] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('All');
  const [tipsOpen, setTipsOpen] = useState(false);

  const regionTree = useMemo(
    () => buildRegionFilterTree(recipes.map((r) => r.region)),
    [recipes]
  );
  const selectedParsed = useMemo(
    () => (selectedRegion === 'All' ? null : parseRegionHierarchy(selectedRegion)),
    [selectedRegion]
  );
  const filtered = useMemo(
    () => filterRecipes(recipes, query, selectedRegion),
    [recipes, query, selectedRegion]
  );

  const topNotice = isEditor ? notifications[0] : undefined;

  return (
    <div className="space-y-8">
      {/* Contextual reminder strip (signed-in editors ONLY) */}
      {topNotice && (
        <Link
          href={topNotice.href}
          className="block rounded-2xl border border-[var(--accent-border)]/50 bg-[var(--accent-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--accent-text)] hover:border-[var(--accent)] transition"
        >
          <strong className="font-semibold">{topNotice.title}:</strong>{' '}
          <span className="text-[var(--text)]">{topNotice.description}</span> →
        </Link>
      )}

      {/* Intro Heading */}
      <section className="space-y-2 max-w-2xl">
        <h1 className="font-editorial text-4xl sm:text-5xl tracking-tight text-[var(--text)] leading-[1.1]">
          Tried recipes, ready to cook.
        </h1>
        <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed">
          Every recipe we’ve loved &amp; rated, complete with live portion scaling in both
          ingredients and steps, plus our kitchen notes.
        </p>
      </section>

      {/* Local Preview Banner (shown only before Supabase env vars are configured) */}
      {mode === 'demo' && (
        <div className="rounded-2xl border border-[var(--accent-border)]/50 bg-[var(--accent-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--accent-text)] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Preview mode:</strong> Showing sample tried recipes from your doc. Connect
            Supabase in <code className="font-mono text-xs">.env.local</code> to enable live
            syncing, Google/Email login, and editing.
          </span>
        </div>
      )}

      {/* Search Bar & Region Filters */}
      <section className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, ingredient (e.g. spinach, toor dal, eggs), region, or note..."
            aria-label="Search recipes"
            className="w-full pl-11 pr-10 py-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)] placeholder:text-[var(--muted)]/80 focus:border-[var(--accent)] transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {/* Row 1: Countries (India first with granular drill-down; others at country level) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedRegion('All')}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                  selectedRegion === 'All'
                    ? 'bg-[var(--text)] text-[var(--bg)] border-transparent'
                    : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--border-strong)]'
                }`}
              >
                All
              </button>
              {regionTree.countries.map((country) => {
                const active = selectedParsed?.country === country;
                return (
                  <button
                    key={country}
                    type="button"
                    onClick={() => setSelectedRegion(country)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--text)] text-[var(--bg)] border-transparent'
                        : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {country}
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-[var(--muted)] tabular-nums shrink-0">
              {filtered.length} {filtered.length === 1 ? 'recipe' : 'recipes'}
            </span>
          </div>

          {/* Row 2: Indian Sub-Regions (only when India is active) */}
          {selectedParsed?.country === 'India' && regionTree.indiaSubregions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pl-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)] mr-1 shrink-0">
                India:
              </span>
              <button
                type="button"
                onClick={() => setSelectedRegion('India')}
                className={`shrink-0 px-3 py-1 rounded-full text-xs border transition cursor-pointer ${
                  !selectedParsed.subregion
                    ? 'bg-[var(--accent)] text-white border-transparent font-medium'
                    : 'bg-[var(--surface-subtle)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]'
                }`}
              >
                All India
              </button>
              {regionTree.indiaSubregions.map((sub) => {
                const path = `India > ${sub}`;
                const active = selectedParsed.subregion === sub;
                return (
                  <button
                    key={path}
                    type="button"
                    onClick={() => setSelectedRegion(path)}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent)] text-white border-transparent font-medium'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          )}

          {/* Row 3: Indian States / Regional Styles (only when an Indian sub-region is active) */}
          {selectedParsed?.country === 'India' &&
            selectedParsed.subregion &&
            (regionTree.indiaStatesBySubregion[selectedParsed.subregion]?.length ?? 0) > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pl-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted)] mr-1 shrink-0">
                  {selectedParsed.subregion}:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRegion(`India > ${selectedParsed.subregion}`)}
                  className={`shrink-0 px-3 py-1 rounded-full text-xs border transition cursor-pointer ${
                    !selectedParsed.state
                      ? 'bg-[var(--tag-bg)] text-[var(--tag-text)] border-[var(--accent)]/40 font-medium'
                      : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]'
                  }`}
                >
                  All {selectedParsed.subregion}
                </button>
                {regionTree.indiaStatesBySubregion[selectedParsed.subregion].map((st) => {
                  const path = `India > ${selectedParsed.subregion} > ${st}`;
                  const active = selectedParsed.state === st;
                  return (
                    <button
                      key={path}
                      type="button"
                      onClick={() => setSelectedRegion(path)}
                      className={`shrink-0 px-3 py-1 rounded-full text-xs border transition cursor-pointer ${
                        active
                          ? 'bg-[var(--tag-bg)] text-[var(--tag-text)] border-[var(--accent)]/40 font-medium'
                          : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            )}
        </div>
      </section>

      {/* Collapsible General Kitchen Tips (synced from `## General tips`) */}
      {tips.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setTipsOpen((prev) => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--surface)]/50 transition"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>General Kitchen Tips ({tips.length})</span>
            </div>
            {tipsOpen ? (
              <ChevronUp className="w-4 h-4 text-[var(--muted)]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--muted)]" />
            )}
          </button>
          {tipsOpen && (
            <ul className="px-5 pb-4 pt-1 space-y-2 border-t border-[var(--border)]/70">
              {tips.map((tip) => (
                <li
                  key={tip.id}
                  className="text-sm text-[var(--text)] leading-relaxed flex items-start gap-2.5 pt-2"
                >
                  <span className="text-[var(--accent)] mt-0.5">•</span>
                  <span>{tip.content}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Editorial 2-Column Recipe Card Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-12 text-center space-y-3">
          <UtensilsCrossed className="w-8 h-8 mx-auto text-[var(--muted)]" />
          <h2 className="font-editorial text-2xl text-[var(--text)]">No matching recipes</h2>
          <p className="text-sm text-[var(--muted)] max-w-md mx-auto">
            {recipes.length === 0
              ? 'No tried recipes have been synced yet. Check off “Tried?” in your Google Doc and run Sync.'
              : `No recipes matched "${query}"${selectedRegion !== 'All' ? ` in ${formatRegionDisplay(selectedRegion)}` : ''}.`}
          </p>
          {(query || selectedRegion !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedRegion('All');
              }}
              className="mt-2 px-4 py-2 rounded-full border border-[var(--border)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              Reset filters
            </button>
          )}
          {recipes.length === 0 && isEditor && (
            <div className="pt-2">
              <Link
                href="/sync"
                className="inline-flex px-4 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-medium"
              >
                Open Sync Console
              </Link>
            </div>
          )}
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((recipe) => {
            const tags = splitFlavorTags(recipe.flavor_profile);
            const timeLabel = [
              recipe.prep_time ? `${recipe.prep_time} prep` : null,
              recipe.cook_time ? `${recipe.cook_time} cook` : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <Link
                key={recipe.id}
                href={`/recipes/${recipe.slug}`}
                className="group rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 flex flex-col justify-between gap-5 hover:border-[var(--accent)] transition"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                    <span className="uppercase tracking-[0.08em] font-medium truncate">
                      {formatRegionDisplay(recipe.region) || 'Home Kitchen'}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {recipe.source_type === 'video' ? (
                        <>
                          <Play className="w-3 h-3" />
                          <span>{recipe.source_label || 'Video'}</span>
                        </>
                      ) : recipe.source_type === 'website' ? (
                        <>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>Web</span>
                        </>
                      ) : (
                        <span>Original</span>
                      )}
                    </span>
                  </div>

                  <h2 className="font-editorial text-2xl sm:text-[1.65rem] leading-snug text-[var(--text)] group-hover:text-[var(--accent)] transition">
                    {recipe.title}
                  </h2>

                  {recipe.why_to_try && (
                    <p className="text-sm text-[var(--muted)] leading-relaxed line-clamp-3">
                      {recipe.why_to_try}
                    </p>
                  )}

                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--tag-bg)] text-[var(--tag-text)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--muted)] tabular-nums">
                    {recipe.base_servings} {recipe.base_servings === 1 ? 'serving' : 'servings'}
                  </span>

                  {timeLabel && (
                    <span className="inline-flex items-center gap-1 text-[var(--muted)]">
                      <Clock className="w-3 h-3" />
                      {timeLabel}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}
