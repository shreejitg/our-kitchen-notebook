import { redirect } from 'next/navigation';
import { SyncConsole } from '@/components/SyncConsole';
import { getEditorSession } from '@/lib/auth/guard';

export const dynamic = 'force-dynamic';

export default async function SyncPage() {
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect('/login?next=/sync');
  }

  return <SyncConsole />;
}
