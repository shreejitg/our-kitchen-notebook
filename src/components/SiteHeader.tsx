'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Plus, RefreshCw, User } from 'lucide-react';
import type { EditorSession } from '@/lib/auth/guard';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { ThemeToggle } from './ThemeToggle';
import { BrandMark } from './BrandMark';

interface SiteHeaderProps {
  session: EditorSession;
}

export function SiteHeader({ session }: SiteHeaderProps) {
  const router = useRouter();

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push('/');
      router.refresh();
    } catch {
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm">
      <div className="max-w-5xl mx-auto px-5 sm:px-8 lg:px-10 py-4 flex items-center justify-between gap-4">
        <Link href="/" className="group flex items-center gap-3 min-w-0">
          <BrandMark />
          <div className="min-w-0">
            <div className="font-editorial text-2xl sm:text-[1.75rem] leading-none tracking-tight text-[var(--text)] group-hover:text-[var(--accent)] transition truncate">
              Our Kitchen Notebook
            </div>
            <p className="hidden sm:block text-xs text-[var(--muted)] mt-1">
              Tried recipes &amp; kitchen notes
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          {session.isEditor ? (
            <>
              <Link
                href="/sync"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sync</span>
              </Link>
              <Link
                href="/recipes/new"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Recipe</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                title={`Sign out (${session.email})`}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          ) : session.authenticated ? (
            <div className="flex items-center gap-2">
              <span
                title={session.email || ''}
                className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] text-xs text-[var(--muted)]"
              >
                View only
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition"
            >
              <User className="w-3.5 h-3.5" />
              <span>Sign in</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
