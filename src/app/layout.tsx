import type { Metadata } from 'next';
import { Inter, Newsreader } from 'next/font/google';
import './globals.css';
import { SiteHeader } from '@/components/SiteHeader';
import { getEditorSession } from '@/lib/auth/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEditorNotifications } from '@/lib/weekly/notifications';
import type { EditorNotification } from '@/types/recipe';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  variable: '--font-newsreader',
  style: ['normal', 'italic'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Our Kitchen Notebook',
  description:
    'Tried family recipes and kitchen notes synced from our Google Doc.',
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem('okn-theme');
    if (stored === 'dark' || (!stored && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getEditorSession();
  let notifications: EditorNotification[] = [];
  if (session.isEditor && session.configured && session.email) {
    try {
      const supabase = await createSupabaseServerClient();
      notifications = await getEditorNotifications(supabase, session.email);
    } catch {
      notifications = [];
    }
  }

  return (
    <html
      lang="en"
      className={`${inter.variable} ${newsreader.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased flex flex-col">
        <SiteHeader session={session} notifications={notifications} />
        <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 lg:px-10 py-8 sm:py-12">
          {children}
        </main>
        <footer className="border-t border-[var(--border)] mt-12">
          <div className="max-w-5xl mx-auto px-5 sm:px-8 lg:px-10 py-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <span className="font-editorial italic text-sm text-[var(--text)]">
              Our Kitchen Notebook
            </span>
            <span>Tried recipes &amp; kitchen notes · Built for everyday cooking</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
