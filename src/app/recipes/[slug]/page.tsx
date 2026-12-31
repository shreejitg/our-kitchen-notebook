import { notFound } from 'next/navigation';
import { RecipeDetailView } from '@/components/RecipeDetailView';
import { getEditorSession } from '@/lib/auth/guard';
import { getRecipeBySlug } from '@/lib/recipes/service';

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

  return <RecipeDetailView recipe={recipe} isEditor={session.isEditor} />;
}
