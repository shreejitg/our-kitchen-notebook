import { RecipeLibrary } from '@/components/RecipeLibrary';
import { getEditorSession } from '@/lib/auth/guard';
import { listKitchenTips, listRecipes } from '@/lib/recipes/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEditorNotifications } from '@/lib/weekly/notifications';
import type { EditorNotification } from '@/types/recipe';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [{ recipes, mode }, tips, session] = await Promise.all([
    listRecipes({ statuses: ['tried'] }),
    listKitchenTips(),
    getEditorSession(),
  ]);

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
    <RecipeLibrary
      recipes={recipes}
      tips={tips}
      mode={mode}
      isEditor={session.isEditor}
      notifications={notifications}
    />
  );
}
