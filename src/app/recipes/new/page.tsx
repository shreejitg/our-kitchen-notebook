import { redirect } from 'next/navigation';
import { RecipeEditorForm } from '@/components/RecipeEditorForm';
import { getEditorSession } from '@/lib/auth/guard';

export const dynamic = 'force-dynamic';

export default async function NewRecipePage() {
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect('/login?next=/recipes/new');
  }

  return <RecipeEditorForm mode="create" />;
}
