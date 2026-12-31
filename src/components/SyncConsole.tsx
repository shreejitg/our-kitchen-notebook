'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, RefreshCw, Upload } from 'lucide-react';
import type { SyncSummary } from '@/types/recipe';

export function SyncConsole() {
  const [markdown, setMarkdown] = useState('');
  const [force, setForce] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SyncSummary | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMarkdown(text);
  }

  async function handleRunSync(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSummary(null);

    if (!markdown.trim()) {
      setError('Paste or upload the Markdown export from your Google Doc "Automation" tab.');
      return;
    }

    setRunning(true);
    try {
      const res = await fetch('/api/recipes/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markdown,
          source: 'manual-ui',
          force,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sync failed.');
      } else {
        setSummary(data.summary as SyncSummary);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during sync.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to recipes</span>
        </Link>
        <h1 className="font-editorial text-3xl sm:text-4xl text-[var(--text)]">
          Google Doc Sync Console
        </h1>
        <p className="text-sm text-[var(--muted)] leading-relaxed">
          Your Sunday Google Apps Script posts directly to{' '}
          <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--surface-subtle)]">
            POST /api/recipes/sync
          </code>
          . You can also run a manual one-way sync here by uploading or pasting a Markdown
          export of your doc (<strong>File → Download → Markdown (.md)</strong>).
        </p>
      </div>

      <form
        onSubmit={handleRunSync}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-xs font-medium text-[var(--muted)]">
            Automation Tab Markdown Export
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload .md file</span>
            <input
              type="file"
              accept=".md,.txt,text/markdown,text/plain"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        <textarea
          rows={10}
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          placeholder="Paste the Markdown export containing your # Recipes table (only rows with Tried? checked as [x] will be imported)..."
          className="w-full px-3.5 py-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] font-mono text-xs text-[var(--text)] placeholder:text-[var(--muted)]/70"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={force}
              onChange={(e) => setForce(e.target.checked)}
              className="rounded border-[var(--border)]"
            />
            <span>Force re-extract unchanged recipes (overwrites manual web edits)</span>
          </label>

          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
            <span>{running ? 'Syncing & extracting...' : 'Run Sync Now'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {summary && (
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--success)]">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Sync complete — {summary.triedCount} tried of {summary.totalParsed} parsed
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
            {[
              { label: 'Created', value: summary.created },
              { label: 'Updated', value: summary.updated },
              { label: 'Notes only', value: summary.notesUpdated },
              { label: 'Skipped', value: summary.skipped },
              { label: 'Failed', value: summary.failed },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3"
              >
                <div className="text-lg font-semibold tabular-nums text-[var(--text)]">
                  {stat.value}
                </div>
                <div className="text-[var(--muted)]">{stat.label}</div>
              </div>
            ))}
          </div>

          {summary.tipsSynced > 0 && (
            <p className="text-xs text-[var(--muted)]">
              Synced {summary.tipsSynced} general kitchen tip
              {summary.tipsSynced === 1 ? '' : 's'}.
            </p>
          )}

          {summary.results.length > 0 && (
            <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] overflow-hidden text-xs">
              {summary.results.map((item, idx) => (
                <li
                  key={`${item.title}-${idx}`}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg)]"
                >
                  <div className="min-w-0">
                    {item.slug ? (
                      <Link
                        href={`/recipes/${item.slug}`}
                        className="font-medium text-[var(--text)] hover:text-[var(--accent)]"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <span className="font-medium text-[var(--text)]">{item.title}</span>
                    )}
                    {item.message && (
                      <span className="block text-[var(--muted)] mt-0.5">{item.message}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.extractionMethod && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--muted)]">
                        {item.extractionMethod}
                      </span>
                    )}
                    <span className="uppercase tracking-wider font-medium text-[var(--accent-text)]">
                      {item.action}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
