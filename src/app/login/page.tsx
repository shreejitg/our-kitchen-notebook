import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { getEditorSession } from '@/lib/auth/guard';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const session = await getEditorSession();
  const nextPath =
    params.next && params.next.startsWith('/') && !params.next.startsWith('//')
      ? params.next
      : '/';

  if (session.isEditor) {
    redirect(nextPath);
  }

  let initialError: string | undefined;
  if (params.error === 'auth_callback_failed') {
    initialError = 'Could not complete sign-in. Please try again.';
  } else if (params.error === 'supabase_not_configured') {
    initialError = 'Supabase is not configured yet.';
  } else if (session.authenticated && !session.isEditor) {
    initialError = `You are signed in as ${session.email}, which is not on the editor allowlist.`;
  }

  return (
    <LoginForm
      configured={session.configured}
      nextPath={nextPath}
      initialError={initialError}
    />
  );
}
