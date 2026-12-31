import { RecipeLibrary } from '@/components/RecipeLibrary';
import { getEditorSession } from '@/lib/auth/guard';
import { listKitchenTips, listRecipes } from '@/lib/recipes/service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [{ recipes, mode }, tips, session] = await Promise.all([
    listRecipes(),
    listKitchenTips(),
    getEditorSession(),
  ]);

  return (
    <RecipeLibrary
      recipes={recipes}
      tips={tips}
      mode={mode}
      isEditor={session.isEditor}
    />
  );
}
