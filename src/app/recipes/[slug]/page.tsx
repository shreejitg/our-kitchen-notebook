import { notFound } from 'next/navigation';
import { RecipeDetailView } from '@/components/RecipeDetailView';
import { getEditorSession } from '@/lib/auth/guard';
import { getRecipeBySlug } from '@/lib/recipes/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { RecipeRating } from '@/types/recipe';

export const dynamic = 'force-dynamic';

interface RecipePageProps {
  params: Promise<{ slug: string }>;
}

export default async function RecipePage({ params }: RecipePageProps) {
  const { slug } = await params;
  const [recipe, session] = await Promise.all([
    getRecipeBySlug(slug),
    getEditorSession(),
  ]);

  if (!recipe) {
    notFound();
  }

  // Non-tried recipes (candidate/planned/archived) are strictly private to editors
  if (recipe.status && recipe.status !== 'tried' && !session.isEditor) {
    notFound();
  }

  let ratings: RecipeRating[] = [];
  if (session.isEditor && session.configured) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase
        .from('recipe_ratings')
        .select('*')
        .eq('recipe_id', recipe.id)
        .order('updated_at', { ascending: false });
      ratings = (data ?? []) as RecipeRating[];
    } catch {
      ratings = [];
    }
  }

  return (
    <RecipeDetailView
      recipe={recipe}
      isEditor={session.isEditor}
      currentUserEmail={session.email}
      initialRatings={ratings}
    />
  );
}
