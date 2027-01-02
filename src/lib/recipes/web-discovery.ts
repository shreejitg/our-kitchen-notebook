import {
  extractJsonLdRecipeFromHtml,
  fetchPageWithFinalUrl,
  type ExtractedJsonLdRecipe,
} from '@/lib/extractor/jsonld';

export interface VerifiedWebRecipe {
  url: string;
  domain: string;
  title: string;
  ratingValue: number | null;
  ratingCount: number | null;
  prepTime: string;
  cookTime: string;
  servings: number | null;
  ingredients: string[];
  hasInstantPotMethod: boolean;
  author?: string;
  jsonLd: ExtractedJsonLdRecipe;
}

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const WP_RECIPE_SOURCES = [
  'https://pipingpotcurry.com',
  'https://ministryofcurry.com',
  'https://www.cookwithmanali.com',
  'https://hebbarskitchen.com',
  'https://profusioncurry.com',
  'https://carveyourcraving.com',
  'https://www.veganricha.com',
  'https://www.teaforturmeric.com',
  'https://www.indianveggiedelight.com',
];

const NON_RECIPE_PATH_PATTERNS = [
  '/feed/',
  '/wp-json/',
  '/recipes/',
  '/category/',
  '/tag/',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
  '/page/',
  '/author/',
  '/disclaimer',
  '/work-with',
];

const MEAT_AND_SEAFOOD_REGEX =
  /\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|sausage|turkey|duck|fish|salmon|tuna|shrimp|prawn|prawns|crab|lobster|anchovy|meat|keema|fish sauce|chicken broth|chicken stock|beef broth|beef stock)\b/i;

function normalizeRecipeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    u.search = '';
    const pathname = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.origin}${pathname}`.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

/**
 * Allows vegetarian + egg recipes; rejects meat, poultry, fish, seafood, and meat stocks.
 */
export function isVegetarianSafeRecipe(title: string, ingredients: string[]): boolean {
  const haystack = `${title}\n${ingredients.join('\n')}`;
  return !MEAT_AND_SEAFOOD_REGEX.test(haystack);
}

/**
 * Strongly rewards highly rated recipes reviewed by multiple people,
 * with bonuses for Instant Pot instructions and complete ingredient lists.
 */
export function scoreVerifiedRecipe(
  recipe: Pick<
    VerifiedWebRecipe,
    'ratingValue' | 'ratingCount' | 'hasInstantPotMethod' | 'ingredients'
  >
): number {
  let score = 0;

  if (recipe.ratingValue !== null && recipe.ratingCount !== null) {
    if (recipe.ratingCount >= 5 && recipe.ratingValue >= 4.0) {
      score +=
        60 + recipe.ratingValue * 10 + Math.min(Math.log10(recipe.ratingCount + 1) * 22, 45);
    } else if (recipe.ratingCount >= 2 && recipe.ratingValue >= 4.0) {
      score += 30 + recipe.ratingValue * 8 + Math.log10(recipe.ratingCount + 1) * 10;
    } else if (recipe.ratingValue >= 4.0) {
      score += 10 + recipe.ratingValue * 4;
    } else if (recipe.ratingValue < 3.8) {
      score -= 40;
    }
  } else if (recipe.ratingValue !== null) {
    if (recipe.ratingValue >= 4.0) {
      score += 10 + recipe.ratingValue * 4;
    } else if (recipe.ratingValue < 3.8) {
      score -= 40;
    }
  }

  if (recipe.hasInstantPotMethod) {
    score += 12;
  }

  if (recipe.ingredients.length >= 5) {
    score += 5;
  }

  return score;
}

/**
 * Formats a clean source label preserving the verified domain and real community rating.
 */
export function formatVerifiedSourceLabel(
  domain: string,
  ratingValue: number | null,
  ratingCount: number | null
): string {
  const cleanDomain = domain.replace(/^www\./i, '').trim();
  if (ratingValue !== null && ratingCount !== null && ratingCount > 0) {
    return `${cleanDomain} · ${ratingValue.toFixed(1)}★ (${ratingCount})`;
  }
  if (ratingValue !== null) {
    return `${cleanDomain} · ${ratingValue.toFixed(1)}★`;
  }
  return cleanDomain;
}

async function searchWordPressSite(baseUrl: string, query: string): Promise<string[]> {
  try {
    const endpoint = `${baseUrl}/wp-json/wp/v2/posts?search=${encodeURIComponent(
      query
    )}&per_page=3&_fields=link,title`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) return [];
    return data
      .map((entry) =>
        entry && typeof entry === 'object' ? (entry as Record<string, unknown>).link : null
      )
      .filter((link): link is string => typeof link === 'string' && /^https?:\/\//i.test(link));
  } catch {
    return [];
  }
}

async function searchSwasthiHtml(query: string): Promise<string[]> {
  try {
    const endpoint = `https://www.indianhealthyrecipes.com/?s=${encodeURIComponent(query)}`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = Array.from(
      html.matchAll(/href="(https:\/\/www\.indianhealthyrecipes\.com\/[a-z0-9-]+\/)"/gi)
    ).map((m) => m[1]);

    const seen = new Set<string>();
    const out: string[] = [];
    for (const url of matches) {
      const lower = url.toLowerCase();
      if (NON_RECIPE_PATH_PATTERNS.some((p) => lower.includes(p))) continue;
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(url);
      if (out.length >= 4) break;
    }
    return out;
  } catch {
    return [];
  }
}

function cleanQueries(rawQueries: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of rawQueries) {
    const trimmed = q.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * Decoupled real web recipe discovery:
 * Searches live Indian/South Indian/Instant Pot recipe blogs, fetches each
 * candidate URL, verifies HTTP 200 + `schema.org/Recipe` JSON-LD, extracts real
 * community ratings (`aggregateRating`), filters non-vegetarian entries, and
 * ranks strictly by community rating quality & review count.
 */
export async function searchVerifiedWebRecipes(
  queries: string[],
  options?: {
    vegetarianOnly?: boolean;
    maxCandidatesToFetch?: number;
    maxResults?: number;
  }
): Promise<VerifiedWebRecipe[]> {
  const activeQueries = cleanQueries(queries);
  if (activeQueries.length === 0) return [];

  const vegetarianOnly = options?.vegetarianOnly ?? true;
  const maxCandidatesToFetch = options?.maxCandidatesToFetch ?? 16;
  const maxResults = options?.maxResults ?? 10;

  // Step 1: Query all sources across queries in parallel (5s timeout each)
  const searchTasks: Array<Promise<string[]>> = [];
  for (const query of activeQueries) {
    searchTasks.push(searchSwasthiHtml(query));
    for (const site of WP_RECIPE_SOURCES) {
      searchTasks.push(searchWordPressSite(site, query));
    }
  }

  const settled = await Promise.allSettled(searchTasks);
  const buckets = settled
    .filter((r): r is PromiseFulfilledResult<string[]> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((list) => list.length > 0);

  // Round-robin across source/query buckets for blog diversity
  const seenCandidateKeys = new Set<string>();
  const candidateUrls: string[] = [];
  let depth = 0;
  let addedInPass = true;
  while (candidateUrls.length < maxCandidatesToFetch && addedInPass) {
    addedInPass = false;
    for (const bucket of buckets) {
      const url = bucket[depth];
      if (!url) continue;
      addedInPass = true;
      const key = normalizeRecipeUrl(url);
      if (seenCandidateKeys.has(key)) continue;
      seenCandidateKeys.add(key);
      candidateUrls.push(url);
      if (candidateUrls.length >= maxCandidatesToFetch) break;
    }
    depth += 1;
  }

  if (candidateUrls.length === 0) return [];

  // Step 2: Live-fetch & verify each candidate URL has valid JSON-LD Recipe
  const fetched = await Promise.allSettled(
    candidateUrls.map(async (url): Promise<VerifiedWebRecipe | null> => {
      const page = await fetchPageWithFinalUrl(url, 6500);
      if (!page) return null;

      const jsonLd = extractJsonLdRecipeFromHtml(page.html);
      if (!jsonLd) return null;
      if (jsonLd.ingredients.length < 3 || jsonLd.instructions.length < 2) return null;

      const title = (jsonLd.name || '').trim();
      if (!title) return null;

      if (vegetarianOnly && !isVegetarianSafeRecipe(title, jsonLd.ingredients)) {
        return null;
      }

      const sectionText = jsonLd.instructionSections.map((s) => s.name || '').join(' ');
      const methodHaystack = `${title}\n${sectionText}\n${jsonLd.instructions.join('\n')}`;
      const hasInstantPotMethod = /instant pot|pressure cook/i.test(methodHaystack);

      return {
        url: page.finalUrl,
        domain: extractDomain(page.finalUrl),
        title,
        ratingValue: jsonLd.ratingValue,
        ratingCount: jsonLd.ratingCount,
        prepTime: jsonLd.prepTime,
        cookTime: jsonLd.cookTime,
        servings: jsonLd.servings,
        ingredients: jsonLd.ingredients,
        hasInstantPotMethod,
        ...(jsonLd.author ? { author: jsonLd.author } : {}),
        jsonLd,
      };
    })
  );

  // Deduplicate by canonical finalUrl and sort by real rating quality
  const seenFinal = new Set<string>();
  const verified: VerifiedWebRecipe[] = [];
  for (const result of fetched) {
    if (result.status !== 'fulfilled' || !result.value) continue;
    const item = result.value;
    const key = normalizeRecipeUrl(item.url);
    if (seenFinal.has(key)) continue;
    seenFinal.add(key);
    verified.push(item);
  }

  verified.sort((a, b) => scoreVerifiedRecipe(b) - scoreVerifiedRecipe(a));
  return verified.slice(0, maxResults);
}
