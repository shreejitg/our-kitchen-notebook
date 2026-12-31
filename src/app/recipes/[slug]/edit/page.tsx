import { notFound, redirect } from 'next/navigation';
import { RecipeEditorForm } from '@/components/RecipeEditorForm';
import { getEditorSession } from '@/lib/auth/guard';
import { getRecipeBySlug } from '@/lib/recipes/service';

export const dynamic = 'force-dynamic';

interface EditRecipePageProps {
  params: Promise<{ slug: string }>;
}

export default async function EditRecipePage({ params }: EditRecipePageProps) {
  const { slug } = await params;
  const session = await getEditorSession();
  if (!session.isEditor) {
    redirect(`/login?next=${encodeURIComponent(`/recipes/${slug}/edit`)}`);
  }

  const recipe = await getRecipeBySlug(slug);
  if (!recipe) {
    notFound();
  }

  return <RecipeEditorForm mode="edit" initialRecipe={recipe} />;
}
