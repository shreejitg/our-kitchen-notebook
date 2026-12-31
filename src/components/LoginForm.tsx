'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Mail, Sparkles } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

interface LoginFormProps {
  configured: boolean;
  nextPath: string;
  initialError?: string;
}

type EmailMode = 'magic_link' | 'password';

export function LoginForm({ configured, nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [emailMode, setEmailMode] = useState<EmailMode>('magic_link');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError || null);

  async function handleGoogleLogin() {
    if (!configured) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        setErrorMessage(error.message);
        setLoading(false);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start Google sign-in.');
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();

      if (emailMode === 'magic_link') {
        const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
        const { error } = await supabase.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            emailRedirectTo,
            shouldCreateUser: false,
          },
        });
        if (error) {
          setErrorMessage(error.message);
        } else {
          setStatusMessage(
            `Check ${normalizedEmail} for your sign-in link. Only pre-approved editor emails can sign in.`
          );
        }
      } else {
        if (!password) {
          setErrorMessage('Please enter your password.');
          setLoading(false);
          return;
        }
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) {
          setErrorMessage(error.message);
        } else {
          router.push(nextPath);
          router.refresh();
          return;
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-8 sm:py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-9 space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="font-editorial text-3xl text-[var(--text)]">Editor Sign In</h1>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Anyone can browse recipes without signing in. Sign in with Google or an approved
            email to add, edit, delete, or sync recipes.
          </p>
        </div>

        {!configured && (
          <div className="rounded-xl border border-[var(--accent-border)]/50 bg-[var(--accent-soft)] p-3.5 text-xs text-[var(--accent-text)]">
            Supabase is not configured yet. Add your project URL and keys to{' '}
            <code className="font-mono">.env.local</code> to activate Google &amp; Email login.
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3.5 text-xs text-[var(--danger)]">
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div className="rounded-xl border border-[var(--success)]/40 bg-[var(--success-soft)] p-3.5 text-xs text-[var(--success)]">
            {statusMessage}
          </div>
        )}

        {/* Option 1: Continue with Google */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={!configured || loading}
          className="w-full py-3 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)] text-sm font-medium text-[var(--text)] transition flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
          <div className="flex-1 h-px bg-[var(--border)]" />
          <span>or sign in with email</span>
          <div className="flex-1 h-px bg-[var(--border)]" />
        </div>

        {/* Option 2: Sign in with Email (Magic Link OR Password) */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                setEmailMode('magic_link');
                setErrorMessage(null);
                setStatusMessage(null);
              }}
              className={`py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                emailMode === 'magic_link'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Magic Link</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEmailMode('password');
                setErrorMessage(null);
                setStatusMessage(null);
              }}
              className={`py-1.5 rounded-lg text-xs font-medium transition inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                emailMode === 'password'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Password</span>
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70"
                />
              </div>
            </div>

            {emailMode === 'password' && (
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[var(--muted)] mb-1"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)] placeholder:text-[var(--muted)]/70"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={!configured || loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {loading
                ? 'Please wait...'
                : emailMode === 'magic_link'
                ? 'Send Magic Link'
                : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
