'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  CalendarDays,
  LogOut,
  Plus,
  ShoppingCart,
  SlidersHorizontal,
  User,
  Warehouse,
} from 'lucide-react';
import type { EditorSession } from '@/lib/auth/guard';
import type { EditorNotification } from '@/types/recipe';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { ThemeToggle } from './ThemeToggle';
import { BrandMark } from './BrandMark';

interface SiteHeaderProps {
  session: EditorSession;
  notifications?: EditorNotification[];
}

export function SiteHeader({ session, notifications = [] }: SiteHeaderProps) {
  const router = useRouter();
  const [bellOpen, setBellOpen] = useState(false);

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
      <div className="max-w-5xl mx-auto px-5 sm:px-8 lg:px-10 py-3.5 flex items-center justify-between gap-3">
        <Link href="/" className="group flex items-center gap-3 min-w-0">
          <BrandMark />
          <div className="min-w-0">
            <div className="font-editorial text-xl sm:text-[1.65rem] leading-none tracking-tight text-[var(--text)] group-hover:text-[var(--accent)] transition truncate">
              Our Kitchen Notebook
            </div>
            <p className="hidden sm:block text-xs text-[var(--muted)] mt-1">
              Tried recipes &amp; kitchen notes
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {session.isEditor && (
            <div className="hidden md:flex items-center gap-1 mr-1 text-xs">
              <Link
                href="/plan"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] transition"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Plan
              </Link>
              <Link
                href="/pantry"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] transition"
              >
                <Warehouse className="w-3.5 h-3.5" />
                Pantry
              </Link>
              <Link
                href="/groceries"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] transition"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Cart
              </Link>
              <Link
                href="/preferences"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Taste
              </Link>
            </div>
          )}

          {/* Contextual Notification Bell (Editors only) */}
          {session.isEditor && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-lg p-3 space-y-2 z-50">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] px-1">
                    Reminders
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[var(--muted)] px-1 py-2">
                      You’re all caught up!
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.href}
                        onClick={() => setBellOpen(false)}
                        className="block rounded-xl bg-[var(--bg)] border border-[var(--border)] p-2.5 hover:border-[var(--accent)] transition"
                      >
                        <div className="text-xs font-semibold text-[var(--text)]">
                          {n.title}
                        </div>
                        <div className="text-[11px] text-[var(--muted)] mt-0.5 leading-snug">
                          {n.description}
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          <ThemeToggle />

          {session.isEditor ? (
            <>
              <Link
                href="/recipes/new"
                title="New Recipe"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">New Recipe</span>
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

      {/* Mobile secondary nav strip for signed-in editors */}
      {session.isEditor && (
        <div className="md:hidden border-t border-[var(--border)] px-4 py-2 flex items-center gap-1.5 overflow-x-auto text-xs">
          <Link href="/plan" className="shrink-0 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)]">
            Plan
          </Link>
          <Link href="/pantry" className="shrink-0 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)]">
            Pantry
          </Link>
          <Link href="/groceries" className="shrink-0 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)]">
            Cart
          </Link>
          <Link href="/preferences" className="shrink-0 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)]">
            Taste
          </Link>
          <Link href="/sync" className="shrink-0 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)]">
            Sync
          </Link>
        </div>
      )}
    </header>
  );
}
