import { redirect } from 'next/navigation';
import { PreferencesClient } from '@/components/PreferencesClient';
import { getEditorSession } from '@/lib/auth/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getTasteProfile } from '@/lib/weekly/taste-engine';

export const dynamic = 'force-dynamic';

export default async function PreferencesPage() {
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect('/login?next=/preferences');
  }

  const supabase = await createSupabaseServerClient();
  const profile = await getTasteProfile(supabase);

  return <PreferencesClient initialProfile={profile} />;
}
