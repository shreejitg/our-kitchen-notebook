import { redirect } from 'next/navigation';
import { PantryClient } from '@/components/PantryClient';
import { getEditorSession } from '@/lib/auth/guard';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { PantryItem } from '@/types/recipe';

export const dynamic = 'force-dynamic';

export default async function PantryPage() {
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect('/login?next=/pantry');
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('pantry_items')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  return <PantryClient initialItems={(data ?? []) as PantryItem[]} />;
}
